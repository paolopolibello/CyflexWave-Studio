// CyflexWave Studio - Controller Applicazione
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  let activeTab = "waves";
  let activePreset = "boiserie";
  let sliceAxis = "y";
  let currentUnit = "mm"; // "mm" | "cm"
  let lastSim = null;
  let progGrid = null;
  let loadedImgData = null; // { width, height, data, _img }
  let animPlaying = false;
  let animRafId = null;
  let lastFrameMs = 0;
  let gougeSeed = 1337;

  // Campi di lunghezza da convertire automaticamente tra mm e cm
  const LENGTH_INPUTS = [
    "dx", "dy", "dz", "zMin", "zMax", "surfaceCutMm", "ribPitch", "stepY",
    "marginLeft", "marginRight", "marginBottom", "marginTop",
    "portraitPitch", "portraitFrame", "portraitOffsetX", "portraitOffsetY",
    "boreDepth", "borePitch", "edgePitch",
    "bladeDia", "bladeThick", "maxCorona", "maxStepZ", "clampKeepoutY"
  ];

  // Conserva i valori originali min/max/step in mm per evitare errori di arrotondamento
  const BASE_ATTRS_MM = {};
  for (const id of LENGTH_INPUTS) {
    const el = $(id);
    if (!el) continue;
    BASE_ATTRS_MM[id] = {
      min: el.min !== "" ? Number(el.min) : null,
      max: el.max !== "" ? Number(el.max) : null,
      step: el.step !== "" ? Number(el.step) : null,
    };
  }

  function unitScale() {
    return currentUnit === "cm" ? 0.1 : 1.0;
  }

  function fmtLen(mmVal, decimals) {
    const val = mmVal * unitScale();
    const d = decimals !== undefined ? decimals : currentUnit === "cm" ? 2 : 1;
    return `${Number(val.toFixed(d))} ${currentUnit}`;
  }

  function readMm(id, fallbackMm = 0) {
    const el = $(id);
    if (!el) return fallbackMm;
    const raw = Number(el.value);
    if (Number.isNaN(raw)) return fallbackMm;
    return currentUnit === "cm" ? raw * 10 : raw;
  }

  function writeMm(id, mmVal) {
    const el = $(id);
    if (!el) return;
    const s = unitScale();
    const d = currentUnit === "cm" ? 2 : 2;
    el.value = String(Number((mmVal * s).toFixed(d)));
  }

  function switchUnit(nextUnit) {
    if (nextUnit === currentUnit) return;
    // Prima salva i valori correnti in mm
    const mmValues = {};
    for (const id of LENGTH_INPUTS) {
      mmValues[id] = readMm(id, 0);
    }
    currentUnit = nextUnit;
    const s = unitScale();

    for (const id of LENGTH_INPUTS) {
      const el = $(id);
      if (!el) continue;
      const base = BASE_ATTRS_MM[id];
      if (base.min !== null) el.min = String(Number((base.min * s).toFixed(3)));
      if (base.max !== null) el.max = String(Number((base.max * s).toFixed(3)));
      if (base.step !== null) el.step = String(Number((base.step * s).toFixed(3)));
      el.value = String(Number((mmValues[id] * s).toFixed(currentUnit === "cm" ? 2 : 1)));
    }

    $("btnUnitMm").classList.toggle("active", currentUnit === "mm");
    $("btnUnitCm").classList.toggle("active", currentUnit === "cm");
    document.querySelectorAll(".unit-lbl").forEach((el) => { el.textContent = currentUnit; });
    rebuild();
  }

  const glCanvas = $("glCanvas");
  const viewer = CyflexGLViewer.createViewer(glCanvas, null);

  const curveEditor = CyflexPatterns.createCurveEditor($("curveCanvas"), () => {
    if (activeTab === "curve") rebuild();
  });

  function readConfig() {
    return {
      dx: readMm("dx", 800),
      dy: readMm("dy", 400),
      dz: readMm("dz", 20),
      zMin: readMm("zMin", 1.5),
      zMax: readMm("zMax", 9.0),
      surfaceCutMm: readMm("surfaceCutMm", 0),
      ribPitch: readMm("ribPitch", 0),
      ribFlatPct: $("ribFlatPct") ? Number($("ribFlatPct").value) || 50 : 50,
      gougePct: $("gougePct") ? Number($("gougePct").value) || 0 : 0,
      gougeMode: $("gougeMode") ? $("gougeMode").value : "flute",
      gougeSeed,
      wavesY: Number($("wavesY").value),
      waveAngle: Number($("waveAngle").value) || 0,
      waveSkew: Number($("waveSkew").value),
      stepY: readMm("stepY", 1.5),
      wavesX: Number($("wavesX").value),
      phaseShift: Number($("phaseShift").value),
      marginLeft: readMm("marginLeft", 0),
      marginRight: readMm("marginRight", 0),
      marginBottom: readMm("marginBottom", 125),
      marginTop: readMm("marginTop", 15),
      bladeDia: readMm("bladeDia", 120),
      bladeThick: readMm("bladeThick", 3.2),
      maxCorona: readMm("maxCorona", 12),
      maxStepZ: readMm("maxStepZ", 4.0),
      feedRate: Number($("feedRate").value) || 3.0,
      sawMaterial: $("sawMaterial") ? $("sawMaterial").value : "betulla",
      clampKeepoutY: readMm("clampKeepoutY", 125),
      gcodeMode: $("gcodeMode").value,
      exportMirrorMode: $("exportMirrorMode") ? $("exportMirrorMode").value : "norm",
      autoSafe: $("autoSafe") ? $("autoSafe").checked : true,
      bidirectional: $("bidirectional").checked,
      enableSaw: $("enableSaw").checked,
      boreMode: $("boreMode").value,
      boreDia: Number($("boreDia").value) || 8,
      boreDepth: readMm("boreDepth", 14),
      borePitch: readMm("borePitch", 32),
      boreModWave: $("boreModWave").checked,
      boreStagger: $("boreStagger").checked,
      boreThrough: $("boreThrough").checked,
      portraitStrategy: $("portraitStrategy").value,
      portraitPitch: readMm("portraitPitch", 20),
      portraitFrame: readMm("portraitFrame", 45),
      portraitOffsetX: readMm("portraitOffsetX", 0),
      portraitOffsetY: readMm("portraitOffsetY", 0),
      portraitScale: Number($("portraitScale").value) || 100,
      portraitContrast: Number($("portraitContrast").value) || 1.3,
      portraitThreshold: Number($("portraitThreshold").value) || 0.15,
      portraitStagger: $("portraitStagger").checked,
      imgInvert: $("imgInvert").checked,
      imgMirrorX: $("imgMirrorX").checked,
      edgeF2: $("edgeF2").checked,
      edgeF3: $("edgeF3").checked,
      edgeF4: $("edgeF4").checked,
      edgeF5: $("edgeF5").checked,
      edgePitch: readMm("edgePitch", 64),
      customMode: activeTab === "waves" ? (CyflexPatterns.PRESETS[activePreset] && CyflexPatterns.PRESETS[activePreset].customMode) || null : null,
    };
  }

  function updateLabels(cfg) {
    const zLo = Math.min(cfg.zMin, cfg.zMax);
    const zHi = Math.max(cfg.zMin, cfg.zMax);
    $("lblDepthRange").textContent = `${(zLo * unitScale()).toFixed(currentUnit === "cm" ? 2 : 1)} – ${fmtLen(zHi)}`;
    const cutVal = cfg.surfaceCutMm || 0;
    if ($("lblSurfaceCut")) {
      $("lblSurfaceCut").textContent = cutVal > 0.01 ? `${fmtLen(cutVal)} (lascia piano!)` : `0 ${currentUnit} (Off)`;
    }
    if ($("lblRibPitch")) {
      const rp = cfg.ribPitch || 0;
      $("lblRibPitch").textContent = rp >= 6 ? fmtLen(rp, currentUnit === "cm" ? 1 : 0) : "Off";
    }
    if ($("lblRibFlatPct")) {
      $("lblRibFlatPct").textContent = `${Math.round(cfg.ribFlatPct || 50)}%`;
    }
    if ($("lblGougePct")) {
      $("lblGougePct").textContent = `${cfg.gougePct || 0}%`;
    }
    $("lblWavesY").textContent = `${cfg.wavesY.toFixed(2)} cicli`;
    $("lblWaveAngle").textContent = `${cfg.waveAngle.toFixed(0)}°`;
    $("lblSkew").textContent = cfg.waveSkew.toFixed(2);
    $("lblStepY").textContent =
      ($("autoSafe") ? $("autoSafe").checked : true) && cfg.stepY < 1.5
        ? `${fmtLen(cfg.stepY)} → ${fmtLen(1.5)} (auto)`
        : fmtLen(cfg.stepY);
    $("lblWavesX").textContent = `${cfg.wavesX.toFixed(2)} cicli`;
    $("lblPhaseShift").textContent = `${cfg.phaseShift}°`;
    $("lblPortraitPitch").textContent = fmtLen(cfg.portraitPitch, currentUnit === "cm" ? 1 : 0);
    $("lblPortraitFrame").textContent = fmtLen(cfg.portraitFrame, currentUnit === "cm" ? 1 : 0);
    $("lblPortraitOffX").textContent = fmtLen(cfg.portraitOffsetX, currentUnit === "cm" ? 1 : 0);
    $("lblPortraitOffY").textContent = fmtLen(cfg.portraitOffsetY, currentUnit === "cm" ? 1 : 0);
    $("lblPortraitScale").textContent = `${cfg.portraitScale.toFixed(0)}%`;
    $("lblPortraitContrast").textContent = cfg.portraitContrast.toFixed(2);
    $("lblPortraitThreshold").textContent = cfg.portraitThreshold.toFixed(2);
    $("secBladeDia").textContent = cfg.bladeDia.toFixed(0);
    $("lblSlicePos").textContent = `${$("slicePos").value}%`;
  }

  function getActiveDepthFn(cfg) {
    const zLo = Math.min(cfg.zMin, cfg.zMax);
    const zHi = Math.max(cfg.zMin, cfg.zMax);
    const cut = Math.max(0, Number(cfg.surfaceCutMm) || 0);
    const wrapSurfaceCut = (fn) => {
      const decorated = (cfg.gougePct || 0) > 0.5 && cfg.customMode !== "led"
        ? CyflexPatterns.applyGougeTexture(fn, cfg)
        : fn;
      const cutFn = cut <= 0.01 || cfg.customMode === "led"
        ? decorated
        : (x, y, dx, dy) => {
            const z = decorated(x, y, dx, dy);
            return z <= cut ? 0 : z - cut;
          };
      return cfg.customMode === "led" ? cutFn : CyflexPatterns.applyRibMask(cutFn, cfg);
    };

    if (activeTab === "curve") {
      return wrapSurfaceCut(curveEditor.getFunction(zLo, zHi, cfg.waveAngle));
    }
    if (activeTab === "image" && loadedImgData) {
      const invert = $("imgInvert").checked;
      const mirrorX = $("imgMirrorX").checked;
      const { width, height, data } = loadedImgData;
      const imgAspect = width / Math.max(1, height);
      const scale = Math.max(0.25, cfg.portraitScale / 100);
      let fitW = cfg.dx, fitH = cfg.dy;
      if (cfg.dx / Math.max(1, cfg.dy) > imgAspect) {
        fitH = cfg.dy; fitW = fitH * imgAspect;
      } else {
        fitW = cfg.dx; fitH = fitW / Math.max(0.05, imgAspect);
      }
      const drawW = fitW * scale;
      const drawH = fitH * scale;
      const left = cfg.dx * 0.5 - drawW * 0.5 + cfg.portraitOffsetX;
      const bottom = cfg.dy * 0.5 - drawH * 0.5 + cfg.portraitOffsetY;

      return wrapSurfaceCut((x, y) => {
        let u = (x - left) / Math.max(1, drawW);
        const v = 1 - (y - bottom) / Math.max(1, drawH);
        if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
        if (mirrorX) u = 1 - u;
        const px = Math.min(width - 1, Math.floor(u * (width - 1)));
        const py = Math.min(height - 1, Math.floor(v * (height - 1)));
        let lum = data[py * width + px] / 255;
        if (invert) lum = 1 - lum;
        return zLo + (zHi - zLo) * lum;
      });
    }
    return wrapSurfaceCut(CyflexPatterns.createWaveFunction(cfg));
  }

  // Disegna l'anteprima proporzionale sul pannello + cornice trascinabile
  function drawImagePreviewCanvas() {
    const canvas = $("imgPreviewCanvas");
    const ctx = canvas.getContext("2d");
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    const cfg = readConfig();
    const pad = 10;
    const boardAspect = cfg.dx / Math.max(1, cfg.dy);
    let bw = cw - pad * 2;
    let bh = ch - pad * 2;
    if (bw / bh > boardAspect) {
      bw = bh * boardAspect;
    } else {
      bh = bw / boardAspect;
    }
    const bx = (cw - bw) * 0.5;
    const by = (ch - bh) * 0.5;

    // Rettangolo pannello di legno
    ctx.fillStyle = "#181d26";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = "#4b5563";
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);

    if (loadedImgData && loadedImgData._srcCanvas) {
      const pxPerMm = bw / Math.max(1, cfg.dx);
      const xMin = cfg.portraitFrame;
      const xMax = Math.max(xMin + 20, cfg.dx - cfg.portraitFrame);
      const yMin = Math.max(cfg.portraitFrame, cfg.clampKeepoutY + 12);
      const yMax = Math.max(yMin + 20, cfg.dy - cfg.portraitFrame);
      const boxW = xMax - xMin;
      const boxH = yMax - yMin;
      const boxCx = (xMin + xMax) * 0.5;
      const boxCy = (yMin + yMax) * 0.5;

      const imgAspect = loadedImgData.width / Math.max(1, loadedImgData.height);
      let fitW = boxW, fitH = boxH;
      if (boxW / Math.max(1, boxH) > imgAspect) {
        fitH = boxH; fitW = fitH * imgAspect;
      } else {
        fitW = boxW; fitH = fitW / Math.max(0.05, imgAspect);
      }
      const scale = Math.max(0.25, cfg.portraitScale / 100);
      const drawW = fitW * scale;
      const drawH = fitH * scale;
      const leftMm = boxCx - drawW * 0.5 + cfg.portraitOffsetX;
      const bottomMm = boxCy - drawH * 0.5 + cfg.portraitOffsetY;

      // Clip all'area utile pannello
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx + xMin * pxPerMm, by + (cfg.dy - yMax) * pxPerMm, boxW * pxPerMm, boxH * pxPerMm);
      ctx.clip();

      const destX = bx + leftMm * pxPerMm;
      const destY = by + (cfg.dy - (bottomMm + drawH)) * pxPerMm;
      if ($("imgMirrorX").checked) {
        ctx.save();
        ctx.translate(destX + drawW * pxPerMm, destY);
        ctx.scale(-1, 1);
        ctx.drawImage(loadedImgData._srcCanvas, 0, 0, drawW * pxPerMm, drawH * pxPerMm);
        ctx.restore();
      } else {
        ctx.drawImage(loadedImgData._srcCanvas, destX, destY, drawW * pxPerMm, drawH * pxPerMm);
      }
      ctx.restore();

      // Riquadro verde zona stampabile sicura
      ctx.strokeStyle = "rgba(56, 193, 114, 0.7)";
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(
        bx + xMin * pxPerMm,
        by + (cfg.dy - yMax) * pxPerMm,
        boxW * pxPerMm,
        boxH * pxPerMm
      );
      ctx.setLineDash([]);
    }
  }

  function drawSection(sim) {
    const canvas = $("sectionCanvas");
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(80, Math.floor(rect.height));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const frac = Number($("slicePos").value) / 100;
    const { nx, ny, dx, dy, dz, maxCorona } = sim;
    const activeGrid = progGrid || sim.depthGrid;

    const padL = 48, padR = 16, padT = 16, padB = 20;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    ctx.fillStyle = "#121720";
    ctx.fillRect(padL, padT, pw, ph);

    const samples = sliceAxis === "y" ? ny : nx;
    const fixedCoord = sliceAxis === "y" ? frac * dx : frac * dy;

    ctx.beginPath();
    ctx.moveTo(padL, padT + ph);
    for (let i = 0; i < samples; i++) {
      let d = 0;
      if (sliceAxis === "y") {
        const ix = Math.min(nx - 1, Math.round(frac * (nx - 1)));
        d = activeGrid[i * nx + ix];
      } else {
        const iy = Math.min(ny - 1, Math.round(frac * (ny - 1)));
        d = activeGrid[iy * nx + i];
      }
      const x = padL + (i / (samples - 1)) * pw;
      const topY = padT + (d / dz) * ph;
      ctx.lineTo(x, topY);
    }
    ctx.lineTo(padL + pw, padT + ph);
    ctx.closePath();
    ctx.fillStyle = "rgba(210, 165, 110, 0.32)";
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < samples; i++) {
      let d = 0;
      if (sliceAxis === "y") {
        const ix = Math.min(nx - 1, Math.round(frac * (nx - 1)));
        d = activeGrid[i * nx + ix];
      } else {
        const iy = Math.min(ny - 1, Math.round(frac * (ny - 1)));
        d = activeGrid[iy * nx + i];
      }
      const x = padL + (i / (samples - 1)) * pw;
      const topY = padT + (d / dz) * ph;
      if (i === 0) ctx.moveTo(x, topY);
      else ctx.lineTo(x, topY);
    }
    ctx.strokeStyle = "#f3a847";
    ctx.lineWidth = 2;
    ctx.stroke();

    if (maxCorona < dz) {
      const cy = padT + (maxCorona / dz) * ph;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(239, 68, 68, 0.65)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, cy);
      ctx.lineTo(padL + pw, cy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = "#93a1b5";
    ctx.font = "10px Segoe UI";
    ctx.fillText(`0 ${currentUnit}`, 6, padT + 9);
    ctx.fillText(fmtLen(dz, currentUnit === "cm" ? 1 : 0), 6, padT + ph);
    ctx.fillText(
      sliceAxis === "y"
        ? `Y: 0 → ${fmtLen(dy, currentUnit === "cm" ? 1 : 0)} (sezione X=${fmtLen(fixedCoord, currentUnit === "cm" ? 1 : 0)})`
        : `X: 0 → ${fmtLen(dx, currentUnit === "cm" ? 1 : 0)} (sezione Y=${fmtLen(fixedCoord, currentUnit === "cm" ? 1 : 0)})`,
      padL,
      h - 5
    );
  }

  function formatDuration(totalSec) {
    const s = Math.max(0, Math.round(totalSec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
    return `${m} min ${String(sec).padStart(2, "0")} s`;
  }

  function updateMetrics(sim) {
    const s = unitScale();
    const d = currentUnit === "cm" ? 1 : 0;
    $("mArea").textContent = `${(sim.workAreaWidth * s).toFixed(d)} × ${(sim.workAreaHeight * s).toFixed(d)} ${currentUnit}`;
    $("mPasses").textContent = `${sim.totalPassesCount} / ${sim.bores.length}`;
    $("mLength").textContent = `${sim.totalCutLengthM.toFixed(1)} m`;
    $("mTime").textContent = formatDuration(sim.estimatedSeconds);

    const pill = $("mSafetyPill");
    pill.classList.remove("status-ok", "status-warn", "status-err");
    if (sim.isEmptyJob) {
      pill.classList.add("status-warn");
      $("mSafety").textContent = "Vuoto (0 lavoraz.)";
    } else if (sim.axisYViolation) {
      pill.classList.add("status-err");
      $("mSafety").textContent = `DY > ${fmtLen(923, 1)}!`;
    } else if (sim.flangeViolation) {
      pill.classList.add("status-err");
      $("mSafety").textContent = `Flangia > ${fmtLen(sim.maxCorona, 1)}!`;
    } else if (sim.fragileBridge) {
      pill.classList.add("status-warn");
      $("mSafety").textContent = `Ponte ${fmtLen(sim.minBridgeMm, 1)} (<${fmtLen(5, 1)})`;
    } else if (sim.sawClampCollisionAfterMirror > 0 || sim.boreClampAfterMirror > 0) {
      pill.classList.add("status-err");
      const nBad = (sim.sawClampCollisionAfterMirror || 0) + (sim.boreClampAfterMirror || 0);
      $("mSafety").textContent = `Pinza specch. (${nBad}!)`;
    } else if (sim.missingD35Bores > 0) {
      pill.classList.add("status-warn");
      $("mSafety").textContent = `Ø35 no def.tlg (${sim.missingD35Bores})`;
    } else if (sim.clampViolation) {
      pill.classList.add("status-warn");
      $("mSafety").textContent = "Rischio Pinza";
    } else if (sim.longPanelNote) {
      pill.classList.add("status-warn");
      $("mSafety").textContent = `OK (> ${fmtLen(1250, 0)} scarico)`;
    } else {
      pill.classList.add("status-ok");
      $("mSafety").textContent = `OK (max ${fmtLen(sim.maxDepthActual, currentUnit === "cm" ? 2 : 1)})`;
    }

    const ph = $("portraitHealth");
    if (ph) {
      const bridgeTxt = sim.minBridgeMm !== null ? fmtLen(sim.minBridgeMm, currentUnit === "cm" ? 2 : 1) : "—";
      const pgmTxt = sim.pgmParts === 1 ? "1 solo .PGM" : `${sim.pgmParts} parti .PGM`;
      ph.textContent = `Fori: ${sim.bores.length} | Ponte min: ${bridgeTxt} | ${pgmTxt}`;
      ph.classList.toggle("warn", sim.fragileBridge || sim.pgmParts > 1);
    }

    const th = sim.thermal;
    const thBadge = th
      ? `Termico [${th.materialLabel}]: ${th.level === "hot" ? "CALDO!" : th.level === "warm" ? "MEDIO-ALTO" : th.level === "ok" ? "OK" : "BASSO"} (${th.score}/100, feed eff. ${th.effectiveFeedRate.toFixed(1)} m/min, step Z≤${th.effectiveMaxStepZ.toFixed(1)} mm${th.coolBreaks > 0 ? `, ${th.coolBreaks} pause ${th.coolPauseSec}s` : ""})`
      : "";
    const safeTxt = !sim.autoSafe
      ? `ATTENZIONE: Sicurezza disattivata. ${thBadge}`
      : sim.autoFixes && sim.autoFixes.length
      ? `${thBadge} • Auto: ${sim.autoFixes.join(" • ")}`
      : `✓ Tutto sicuro sulla Cyflex F900. ${thBadge}`;
    const safeWarn = !sim.autoSafe || (th && (th.level === "hot" || th.level === "warm")) || (sim.autoFixes && (sim.crestFixedRows > 0 || sim.clippedDepthRows > 0 || sim.missingD35Bores > 0 || sim.flatThroughBores > 0));
    ["autoSafeStatus", "curveSafeStatus"].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.textContent = safeTxt;
      el.classList.toggle("warn", Boolean(safeWarn));
    });
  }

  function applyProgressState(updateMeshGeometry = true) {
    if (!lastSim) {
      viewer.setBladePose({ active: false, hasSaw: false, isDrill: false, x: 0, y: 0, z: 0, dia: 120, thick: 3.2 });
      return;
    }
    const u = Number($("animProgress").value) / 1000;
    if (!progGrid || progGrid.length !== lastSim.depthGrid.length) {
      progGrid = new Float32Array(lastSim.depthGrid.length);
    }

    const head = CyflexSim.sampleSimulationAt(lastSim, u, progGrid);
    if (updateMeshGeometry) {
      viewer.updateProgressiveGrid(lastSim, progGrid, head.boreIdx);
    }

    const hasSaw = lastSim.totalPassesCount > 0;
    const isDrill = head.type === "bore" || (!hasSaw && lastSim.f1Bores.length > 0 && u < 0.999);
    const activeTool = u < 0.999 || hasSaw;

    viewer.setBladePose({
      active: activeTool && (hasSaw || isDrill),
      hasSaw,
      isDrill,
      x: head.x,
      y: head.y,
      z: head.z,
      dia: lastSim.bladeDia,
      thick: lastSim.bladeThick,
    });

    if (u >= 0.999) {
      $("animLabel").textContent = "Finito (100%)";
    } else if (head.type === "bore") {
      $("animLabel").textContent = `Foro ${head.boreIdx}/${lastSim.f1Bores.length}`;
    } else if (lastSim.totalPassesCount > 0) {
      $("animLabel").textContent = `Taglio ${head.passIdx}/${lastSim.totalPassesCount}`;
    } else {
      $("animLabel").textContent = `${Math.round(u * 100)}%`;
    }
  }

  function stopAnim() {
    animPlaying = false;
    if (animRafId !== null) {
      cancelAnimationFrame(animRafId);
      animRafId = null;
    }
    $("btnPlayAnim").textContent = "▶ Simula Disco";
  }

  function rebuild() {
    if (activeTab === "image" || $("boreMode").value === "portrait") {
      ensurePortraitImage();
    }
    const cfg = readConfig();
    updateLabels(cfg);
    drawImagePreviewCanvas();
    const fn = getActiveDepthFn(cfg);
    const bores = CyflexPatterns.generateBores(cfg, fn, loadedImgData);
    lastSim = CyflexSim.simulatePanel(cfg, fn, bores);
    progGrid = new Float32Array(lastSim.depthGrid);
    viewer.updateMesh(lastSim);
    viewer.setOptions({
      wire: $("chkWire").checked,
      clamp: $("showClamp").checked,
      blade: $("chkShowBlade").checked,
      machineArea: $("chkMachineArea").checked,
      holeLook: Number($("holeLookSelect").value) || 0,
      dark: $("chkDarkRoom").checked,
      ledRgb: LED_COLORS[$("ledColor").value] || LED_COLORS.warm,
    });
    updateMetrics(lastSim);
    applyProgressState(false);
    drawSection(lastSim);
  }

  const LED_COLORS = {
    warm: [1.0, 0.84, 0.52],
    neutral: [0.94, 0.97, 1.0],
    amber: [1.0, 0.55, 0.16],
    blue: [0.35, 0.72, 1.0],
  };

  function buildSrcCanvasFromImage(img, blurPx) {
    const maxW = 360;
    const aspect = (img.naturalWidth || img.width) / Math.max(1, img.naturalHeight || img.height);
    const w = aspect >= 1 ? maxW : Math.max(64, Math.round(maxW * aspect));
    const h = aspect >= 1 ? Math.max(64, Math.round(maxW / aspect)) : maxW;
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const ctx = off.getContext("2d");
    ctx.filter = blurPx > 0 ? `blur(${blurPx}px)` : "none";
    ctx.drawImage(img, 0, 0, w, h);
    ctx.filter = "none";
    const imgData = ctx.getImageData(0, 0, w, h);
    const lum = new Uint8Array(w * h);
    for (let i = 0; i < lum.length; i++) {
      lum[i] = Math.round(
        0.299 * imgData.data[i * 4] +
        0.587 * imgData.data[i * 4 + 1] +
        0.114 * imgData.data[i * 4 + 2]
      );
    }
    return { width: w, height: h, data: lum, _img: img, _srcCanvas: off };
  }

  function ensurePortraitImage() {
    if (!loadedImgData) {
      const demo = CyflexPatterns.generateDemoPortrait(260, 260);
      loadedImgData = buildSrcCanvasFromImage(demo.canvas, Number($("imgBlur").value) || 0);
    }
  }

  function applyForceLongLock() {
    const lock = $("forceLongF900") ? $("forceLongF900").checked : false;
    const angEl = $("waveAngle");
    const wxEl = $("wavesX");
    const gModeEl = $("gougeMode");
    if (lock) {
      if (angEl) { angEl.value = "0"; angEl.disabled = true; }
      if (wxEl) { wxEl.value = "0"; wxEl.disabled = true; }
      if (gModeEl && gModeEl.value === "chisel") gModeEl.value = "flute";
      $("gcodeMode").value = "LONG";
    } else {
      if (angEl) angEl.disabled = false;
      if (wxEl) wxEl.disabled = false;
    }
  }

  function applyPreset(name) {
    const p = CyflexPatterns.PRESETS[name];
    if (!p) return;
    activePreset = name;
    document.querySelectorAll(".preset-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === name);
    });
    if ($("forceLongF900")) {
      $("forceLongF900").checked = p.gcodeMode !== "G1Z";
    }
    writeMm("dx", p.dx);
    writeMm("dy", p.dy);
    writeMm("dz", p.dz);
    writeMm("zMin", p.zMin);
    writeMm("zMax", p.zMax);
    if ($("surfaceCutMm")) writeMm("surfaceCutMm", p.surfaceCutMm || 0);
    if ($("ribPitch")) writeMm("ribPitch", p.ribPitch || 0);
    if ($("ribFlatPct")) $("ribFlatPct").value = String(p.ribFlatPct || 50);
    if ($("gougePct")) $("gougePct").value = String(p.gougePct || 0);
    if ($("gougeMode")) $("gougeMode").value = p.gougeMode || "flute";
    $("wavesY").value = p.wavesY;
    $("waveAngle").value = p.waveAngle || 0;
    $("waveSkew").value = p.waveSkew;
    writeMm("stepY", p.stepY);
    $("wavesX").value = p.wavesX;
    $("phaseShift").value = p.phaseShift;
    writeMm("marginLeft", p.marginLeft);
    writeMm("marginRight", p.marginRight);
    writeMm("marginBottom", p.marginBottom);
    writeMm("marginTop", p.marginTop);
    $("gcodeMode").value = p.gcodeMode;
    applyForceLongLock();
    rebuild();
    viewer.setCameraPreset("iso");
  }

  $("btnUnitMm").addEventListener("click", () => switchUnit("mm"));
  $("btnUnitCm").addEventListener("click", () => switchUnit("cm"));

  // Tabs
  document.querySelectorAll(".tab").forEach((t) => {
    t.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((x) => x.classList.remove("active"));
      t.classList.add("active");
      activeTab = t.dataset.tab;
      $(`tab-${activeTab}`).classList.add("active");
      if (activeTab === "image") ensurePortraitImage();
      rebuild();
    });
  });

  document.querySelectorAll(".preset-btn").forEach((b) => {
    b.addEventListener("click", () => applyPreset(b.dataset.preset));
  });

  function syncAutoMode() {
    if ($("forceLongF900") && $("forceLongF900").checked) {
      applyForceLongLock();
      return;
    }
    const wx = Number($("wavesX").value) || 0;
    const ang = Number($("waveAngle").value) || 0;
    const gPct = $("gougePct") ? Number($("gougePct").value) || 0 : 0;
    const gChisel = gPct > 0.5 && $("gougeMode") && $("gougeMode").value === "chisel";
    if ((wx > 0 || Math.abs(ang) > 0.1 || gChisel) && $("gcodeMode").value === "LONG") {
      $("gcodeMode").value = "G1Z";
    } else if (wx === 0 && Math.abs(ang) < 0.1 && !gChisel && $("gcodeMode").value === "G1Z" && activeTab === "waves") {
      $("gcodeMode").value = "LONG";
    }
  }
  if ($("forceLongF900")) {
    $("forceLongF900").addEventListener("change", () => {
      applyForceLongLock();
      rebuild();
    });
  }
  applyForceLongLock();
  $("wavesX").addEventListener("input", syncAutoMode);
  $("waveAngle").addEventListener("input", syncAutoMode);
  if ($("gougeMode")) $("gougeMode").addEventListener("change", syncAutoMode);
  if ($("gougePct")) $("gougePct").addEventListener("input", syncAutoMode);
  if ($("btnGougeSeed")) {
    $("btnGougeSeed").addEventListener("click", () => {
      gougeSeed = Math.floor(1 + Math.random() * 99990);
      rebuild();
    });
  }

  const inputIds = [
    "dx", "dy", "dz", "zMin", "zMax", "surfaceCutMm", "ribPitch", "ribFlatPct", "gougePct", "gougeMode", "wavesY", "waveAngle", "waveSkew", "stepY",
    "wavesX", "phaseShift", "marginLeft", "marginRight", "marginBottom", "marginTop",
    "bladeDia", "bladeThick", "maxCorona", "maxStepZ", "feedRate", "sawMaterial", "clampKeepoutY",
    "gcodeMode", "exportMirrorMode", "autoSafe", "showClamp", "bidirectional", "enableSaw",
    "boreMode", "boreDia", "boreDepth", "borePitch", "boreModWave", "boreStagger", "boreThrough",
    "portraitStrategy", "portraitPitch", "portraitFrame", "portraitOffsetX", "portraitOffsetY",
    "portraitScale", "portraitContrast", "portraitThreshold", "portraitStagger", "imgMirrorX",
    "edgeF2", "edgeF3", "edgeF4", "edgeF5", "edgePitch"
  ];
  inputIds.forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener("input", rebuild);
    el.addEventListener("change", rebuild);
  });

  // Dragging directly inside imgPreviewCanvas to move portrait offset cleanly!
  let imgDragging = false;
  let imgLastX = 0, imgLastY = 0;
  $("imgPreviewCanvas").style.cursor = "grab";
  $("imgPreviewCanvas").addEventListener("pointerdown", (e) => {
    imgDragging = true;
    imgLastX = e.clientX;
    imgLastY = e.clientY;
    $("imgPreviewCanvas").setPointerCapture(e.pointerId);
    $("imgPreviewCanvas").style.cursor = "grabbing";
  });
  $("imgPreviewCanvas").addEventListener("pointermove", (e) => {
    if (!imgDragging) return;
    const dxPx = e.clientX - imgLastX;
    const dyPx = e.clientY - imgLastY;
    imgLastX = e.clientX;
    imgLastY = e.clientY;
    const curDx = readMm("dx", 800);
    const mmPerPx = curDx / 280;
    const nextOffX = Math.max(-300, Math.min(300, readMm("portraitOffsetX", 0) + dxPx * mmPerPx));
    const nextOffY = Math.max(-200, Math.min(200, readMm("portraitOffsetY", 0) - dyPx * mmPerPx));
    writeMm("portraitOffsetX", nextOffX);
    writeMm("portraitOffsetY", nextOffY);
    rebuild();
  });
  $("imgPreviewCanvas").addEventListener("pointerup", () => {
    imgDragging = false;
    $("imgPreviewCanvas").style.cursor = "grab";
  });

  // HUD controls
  document.querySelectorAll("[data-cam]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-cam]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      viewer.setCameraPreset(btn.dataset.cam);
    });
  });

  function selectMaterialBtn(matName) {
    document.querySelectorAll("[data-mat]").forEach((b) => {
      b.classList.toggle("active", b.dataset.mat === matName);
    });
    viewer.setMaterial(matName);
  }

  document.querySelectorAll("[data-mat]").forEach((btn) => {
    btn.addEventListener("click", () => selectMaterialBtn(btn.dataset.mat));
  });

  const updateLight = () => viewer.setLight(Number($("lightAzimuth").value), Number($("lightElev").value));
  $("lightAzimuth").addEventListener("input", updateLight);
  $("lightElev").addEventListener("input", updateLight);

  $("chkWire").addEventListener("change", () => viewer.setOptions({ wire: $("chkWire").checked }));
  $("chkShowBlade").addEventListener("change", () => viewer.setOptions({ blade: $("chkShowBlade").checked }));
  $("chkMachineArea").addEventListener("change", () => viewer.setOptions({ machineArea: $("chkMachineArea").checked }));
  $("holeLookSelect").addEventListener("change", () => {
    viewer.setOptions({ holeLook: Number($("holeLookSelect").value) || 0 });
  });
  $("chkDarkRoom").addEventListener("change", () => viewer.setOptions({ dark: $("chkDarkRoom").checked }));
  $("ledColor").addEventListener("change", () => viewer.setOptions({ ledRgb: LED_COLORS[$("ledColor").value] || LED_COLORS.warm }));

  document.querySelectorAll("[data-slice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-slice]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      sliceAxis = btn.dataset.slice;
      if (lastSim) drawSection(lastSim);
    });
  });
  $("slicePos").addEventListener("input", () => {
    $("lblSlicePos").textContent = `${$("slicePos").value}%`;
    if (lastSim) drawSection(lastSim);
  });

  $("btnCurveSmooth").addEventListener("click", () => {
    const isSmooth = curveEditor.toggleSmooth();
    $("btnCurveSmooth").textContent = isSmooth ? "Morbida (Spline)" : "Lineare (Spezzata)";
  });
  $("btnCurveReset").addEventListener("click", () => curveEditor.reset());

  $("imgInput").addEventListener("change", (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      loadedImgData = buildSrcCanvasFromImage(img, Number($("imgBlur").value) || 0);
      $("boreMode").value = "portrait";
      $("enableSaw").checked = false;
      rebuild();
    };
    img.src = URL.createObjectURL(file);
  });
  $("imgBlur").addEventListener("input", () => {
    if (loadedImgData && loadedImgData._img) {
      loadedImgData = buildSrcCanvasFromImage(loadedImgData._img, Number($("imgBlur").value) || 0);
      rebuild();
    }
  });
  $("imgInvert").addEventListener("change", rebuild);

  $("btnLoadDemoPortrait").addEventListener("click", () => {
    const demo = CyflexPatterns.generateDemoPortrait(260, 260);
    loadedImgData = buildSrcCanvasFromImage(demo.canvas, Number($("imgBlur").value) || 0);
    rebuild();
  });

  $("btnResetPortraitPos").addEventListener("click", () => {
    writeMm("portraitOffsetX", 0);
    writeMm("portraitOffsetY", 0);
    $("portraitScale").value = "100";
    rebuild();
  });

  $("btnBigFramePreset").addEventListener("click", () => {
    ensurePortraitImage();
    writeMm("dx", 1000);
    writeMm("dy", 700);
    writeMm("dz", 18);
    writeMm("portraitPitch", 20);
    writeMm("portraitFrame", 50);
    writeMm("portraitOffsetX", 0);
    writeMm("portraitOffsetY", 0);
    $("portraitScale").value = "100";
    $("enableSaw").checked = false;
    $("boreMode").value = "portrait";
    rebuild();
    viewer.setCameraPreset("iso");
  });

  $("btnApplyPortraitLed").addEventListener("click", () => {
    ensurePortraitImage();
    $("enableSaw").checked = false;
    $("boreMode").value = "portrait";
    $("imgInvert").checked = false;
    $("holeLookSelect").value = "1";
    $("chkDarkRoom").checked = true;
    rebuild();
    viewer.setCameraPreset("iso");
  });

  $("btnApplyPortraitDark").addEventListener("click", () => {
    ensurePortraitImage();
    $("enableSaw").checked = false;
    $("boreMode").value = "portrait";
    $("imgInvert").checked = true;
    $("holeLookSelect").value = "2";
    $("chkDarkRoom").checked = false;
    selectMaterialBtn("lightwood");
    rebuild();
    viewer.setCameraPreset("iso");
  });

  // Scrubber & Linear requestAnimationFrame Progressive Carving Playback!
  $("animProgress").addEventListener("input", () => {
    stopAnim();
    applyProgressState(true);
    viewer.render();
    if (lastSim) drawSection(lastSim);
  });

  function animStep(nowMs) {
    if (!animPlaying) return;
    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    // Complete tour in ~14 seconds cleanly at linear speed
    const progressStep = (dtSec / 14.0) * 1000;
    let cur = Number($("animProgress").value) + progressStep;
    if (cur >= 1000) {
      cur = 1000;
      $("animProgress").value = "1000";
      applyProgressState(true);
      viewer.render();
      if (lastSim) drawSection(lastSim);
      stopAnim();
      return;
    }
    $("animProgress").value = String(cur);
    applyProgressState(true);
    viewer.render();
    if (lastSim) drawSection(lastSim);
    animRafId = requestAnimationFrame(animStep);
  }

  $("btnPlayAnim").addEventListener("click", () => {
    if (animPlaying) {
      stopAnim();
      return;
    }
    if (Number($("animProgress").value) >= 995) {
      $("animProgress").value = "0";
    }
    animPlaying = true;
    $("btnPlayAnim").textContent = "⏸ Pausa";
    lastFrameMs = performance.now();
    animRafId = requestAnimationFrame(animStep);
  });

  function openModal(title, statusHtml, isWarn, xxlText) {
    $("modalTitle").textContent = title;
    const st = $("exportStatus");
    st.innerHTML = statusHtml;
    st.classList.toggle("warn", Boolean(isWarn));
    $("xxlCodeBox").textContent = xxlText;
    $("xxlModal").hidden = false;
  }

  $("btnCloseModal").addEventListener("click", () => { $("xxlModal").hidden = true; });
  $("btnViewXxl").addEventListener("click", () => {
    if (!lastSim) return;
    openModal(
      "Anteprima Codice Xilog (.XXL - sempre in mm per Cyflex)",
      `Modalità: <strong>${$("gcodeMode").value}</strong> • Utensile: <strong>LONG / T=182 + Fori 5F</strong> • Specchio: <strong>${CyflexSim.MIRROR_LABELS[lastSim.exportMirrorMode] || lastSim.exportMirrorMode}</strong> • Passate: <strong>${lastSim.totalPassesCount}</strong>`,
      lastSim.flangeViolation || lastSim.clampViolation,
      lastSim.xxlText
    );
  });

  function downloadWaveOfflineZip(fname) {
    const parts = window.WaveZipExport.splitXxl(lastSim.xxlText, fname, 54000);
    const report = [
      "REPORT CYFLEXWAVE STUDIO - SCM CYFLEX F900",
      "==========================================",
      `Lavoro: ${fname}`,
      `Pannello: ${lastSim.dx} x ${lastSim.dy} x ${lastSim.dz} mm`,
      `Modalita' lama: ${lastSim.gcodeMode} (macro reale LONG / T=182)`,
      `Orientamento export: ${lastSim.exportMirrorMode}`,
      `Passate lama: ${lastSim.totalPassesCount} (${lastSim.totalCutLengthM.toFixed(2)} m)`,
      `Fori 5 facce: ${lastSim.bores.length}`,
      `Collisioni pinza long.pgm (dopo specchio): ${lastSim.sawClampCollisionAfterMirror || 0}`,
      `Carico termico stimato (NON sensorizzato): ${lastSim.thermal ? `${lastSim.thermal.score}/100 (${lastSim.thermal.level}) su ${lastSim.thermal.materialLabel}` : "-"}`,
      `Avanzamento / Passata Z effettivi: ${lastSim.thermal ? `${lastSim.thermal.effectiveFeedRate.toFixed(1)} m/min | Z<=${lastSim.thermal.effectiveMaxStepZ.toFixed(1)} mm` : "-"}`,
      `Pause raffreddamento consigliate: ${lastSim.thermal && lastSim.thermal.coolBreaks > 0 ? `${lastSim.thermal.coolBreaks} x ${lastSim.thermal.coolPauseSec}s (ogni ~${lastSim.thermal.coolEveryM} m, aspirazione SEMPRE accesa!)` : "nessuna obbligatoria (aspirazione accesa)"}`,
      `Parti .XXL generate: ${parts.length} (split ottimizzato <= 54 KB stimati per restare < 64 KB .PGM)`,
      "",
      "ISTRUZIONI:",
      "1) Estrai lo ZIP su Windows con Xilog Plus.",
      "2) Doppio clic su COMPILA_TUTTI_IN_PGM.bat per creare i file .PGM.",
      "3) Con G1Z (Z variabile lungo X), testa SEMPRE prima a vuoto / senza legno!",
      "",
    ].join("\r\n");
    const entries = parts.map((p) => ({ name: p.filename, content: p.text }));
    entries.push({ name: "REPORT.txt", content: report });
    entries.push({ name: "COMPILA_TUTTI_IN_PGM.bat", content: window.WaveZipExport.buildCompileBat() });
    const blob = window.WaveZipExport.buildZipBlob(entries);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${fname}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    return parts;
  }

  $("btnExportPgm").addEventListener("click", async () => {
    if (!lastSim) return;
    const fname = `cyflex_${activePreset}_${Math.round(lastSim.dx)}x${Math.round(lastSim.dy)}`.replace(/\./g, "_");
    const isRemoteWeb = window.location.protocol !== "file:" &&
      !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
    if (isRemoteWeb && window.WaveZipExport) {
      const parts = downloadWaveOfflineZip(fname);
      openModal(
        `Pacchetto ZIP scaricato (${parts.length} file .XXL pronti)`,
        `Scaricato <code>${fname}.zip</code> con <strong>${parts.length}</strong> file <code>.XXL</code> (&lt;58 KB dopo compilazione), <code>REPORT.txt</code> e <code>COMPILA_TUTTI_IN_PGM.bat</code> (compatibile Windows XP/7/10/11).<br>Modalità: <strong>${lastSim.gcodeMode} (T=182)</strong> • Orientamento: <strong>${CyflexSim.MIRROR_LABELS[lastSim.exportMirrorMode] || lastSim.exportMirrorMode}</strong>.`,
        lastSim.flangeViolation || lastSim.clampViolation,
        lastSim.xxlText
      );
      return;
    }
    try {
      const resp = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: fname, xxl: lastSim.xxlText }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const res = await resp.json();
      if (res.pgmCreated) {
        const listHtml = res.parts > 1
          ? `<br><strong>Parti generate (${res.parts}, divise per limite 64KB Xilog):</strong><br>${res.pgmPaths.map((p) => `<code>${p}</code>`).join("<br>")}`
          : `<br><strong>PGM:</strong> <code>${res.pgmPath}</code><br><strong>XXL:</strong> <code>${res.xxlPath}</code>`;
        openModal(
          "Esportazione .PGM + .XXL Completata",
          `File compilato pronto per Xilog Plus!${listHtml}`,
          false,
          lastSim.xxlText
        );
      } else {
        openModal(
          "Salvato .XXL (WinXiso non eseguito)",
          `<strong>XXL salvato:</strong> <code>${res.xxlPath}</code><br>Nota WinXiso: ${res.message || "convertibile manualmente in WinXiso"}`,
          true,
          lastSim.xxlText
        );
      }
    } catch (_err) {
      if (window.WaveZipExport) {
        const parts = downloadWaveOfflineZip(fname);
        openModal(
          `Server locale offline — ZIP scaricato (${parts.length} .XXL)`,
          `Scaricato <code>${fname}.zip</code> pronto per <code>COMPILA_TUTTI_IN_PGM.bat</code>. Per compilare direttamente dal browser avvia <code>AVVIA_CYFLEX_WAVE.bat</code>.`,
          true,
          lastSim.xxlText
        );
      } else {
        openModal(
          "Server locale non attivo — Scarica .XXL",
          `Avvia con <code>AVVIA_CYFLEX_WAVE.bat</code> per compilare automaticamente in <code>.PGM</code> tramite WinXiso, oppure scarica subito il file <code>.XXL</code> qui sotto.`,
          true,
          lastSim.xxlText
        );
      }
    }
  });

  $("btnDownloadXxl").addEventListener("click", () => {
    if (!lastSim) return;
    const blob = new Blob([lastSim.xxlText], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cyflex_${activePreset}_${Math.round(lastSim.dx)}x${Math.round(lastSim.dy)}.xxl`;
    a.click();
  });

  $("btnCopyXxl").addEventListener("click", async () => {
    if (!lastSim) return;
    await navigator.clipboard.writeText(lastSim.xxlText);
    $("btnCopyXxl").textContent = "Copiato!";
    setTimeout(() => { $("btnCopyXxl").textContent = "Copia Codice"; }, 1400);
  });

  window.addEventListener("resize", () => {
    viewer.render();
    if (lastSim) drawSection(lastSim);
  });

  // Ripristina orientamento export anti-specchio salvato (default verificato su F900: mirror_x!)
  try {
    const savedMirror = localStorage.getItem("cyflexwave_mirror_v2") || "mirror_x";
    if ($("exportMirrorMode")) $("exportMirrorMode").value = savedMirror;
  } catch {}
  if ($("exportMirrorMode")) {
    $("exportMirrorMode").addEventListener("change", () => {
      try { localStorage.setItem("cyflexwave_mirror_v2", $("exportMirrorMode").value); } catch {}
    });
  }

  applyPreset("boiserie");
})();
