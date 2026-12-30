// CyflexWave Studio - Simulatore fisico completo per SCM Cyflex F900
// Taglio progressivo reale da pannello piano + timeline lineare senza teletrasporto + forature 5 facce
window.CyflexSim = (function () {
  "use strict";

  const MACHINE_SPEC = {
    name: "SCM Cyflex F900",
    maxYAxis: 923,
    minYAxis: 0,
    clampDimX: 153,
    clampGripY: 64,
    clampSafetyY: 125,
    optMinDX: 575,
    optMaxDX: 1000,
    maxDischargeDX: 1250,
    maxPanelDX: 2500,
    optMinDY: 200,
    slatWidthY: 80,
    drillsF1: [4.5, 6, 8, 10, 14],
    drillsHorizontal: [8],
    sawTool: 182,
    sawDia: 120,
    sawThick: 3.2,
    sawMaxCorona: 12,
  };

  // Parametri termici / usura reali per lama HM Ø120 × 3.2 mm su legno
  // (stima euristica del carico termico, NON un termometro in °C)
  const MATERIAL_THERMAL = {
    betulla: { label: "Multistrato Betulla", maxFullPassZ: 4.0, feedMin: 2.0, feedOpt: 3.0, feedMax: 4.5, heatFactor: 1.0, coolEveryM: 22, coolPauseSec: 60 },
    mdf: { label: "MDF / Valchromat", maxFullPassZ: 3.5, feedMin: 2.2, feedOpt: 3.0, feedMax: 4.5, heatFactor: 1.35, coolEveryM: 16, coolPauseSec: 90 },
    rovere: { label: "Rovere / Noce (massello duro)", maxFullPassZ: 3.0, feedMin: 1.8, feedOpt: 2.5, feedMax: 4.0, heatFactor: 1.45, coolEveryM: 14, coolPauseSec: 90 },
    abete: { label: "Abete / Pino (tenero)", maxFullPassZ: 5.0, feedMin: 2.2, feedOpt: 3.5, feedMax: 5.0, heatFactor: 0.85, coolEveryM: 26, coolPauseSec: 45 },
    nobilitato: { label: "Nobilitato / Truciolare", maxFullPassZ: 3.5, feedMin: 2.0, feedOpt: 2.8, feedMax: 4.2, heatFactor: 1.3, coolEveryM: 16, coolPauseSec: 75 },
  };

  const MIRROR_LABELS = {
    norm: "Normale (X=X, Y=Y)",
    mirror_x: "Specchia X in export (SX <-> DX)",
    mirror_y: "Specchia Y in export (Alto <-> Basso)",
    mirror_xy: "Specchia X + Y (180 deg / FIELDS.CFG -B)",
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function simulatePanel(cfg, depthTargetFn, boresList = []) {
    const dx = clamp(Number(cfg.dx) || 800, 100, MACHINE_SPEC.maxPanelDX);
    const dy = clamp(Number(cfg.dy) || 400, 80, 1200);
    const dz = clamp(Number(cfg.dz) || 20, 4, 60);

    const bladeDia = clamp(Number(cfg.bladeDia) || MACHINE_SPEC.sawDia, 60, 200);
    const R = bladeDia * 0.5;
    const bladeThick = clamp(Number(cfg.bladeThick) || MACHINE_SPEC.sawThick, 1.0, 10.0);
    const halfW = bladeThick * 0.5;
    const maxCorona = clamp(Number(cfg.maxCorona) || MACHINE_SPEC.sawMaxCorona, 3, 25);
    const autoSafe = cfg.autoSafe !== false;
    const sawMaterial = cfg.sawMaterial || "betulla";
    const matInfo = MATERIAL_THERMAL[sawMaterial] || MATERIAL_THERMAL.betulla;
    const rawMaxStepZ = clamp(Number(cfg.maxStepZ) || matInfo.maxFullPassZ, 0.5, maxCorona);
    const maxStepZ = autoSafe ? Math.min(rawMaxStepZ, matInfo.maxFullPassZ) : rawMaxStepZ;
    const rawFeedRate = clamp(Number(cfg.feedRate) || matInfo.feedOpt, 0.2, 12);
    const feedRateMMin = autoSafe ? clamp(rawFeedRate, matInfo.feedMin, matInfo.feedMax) : rawFeedRate;
    const feedMmSec = (feedRateMMin * 1000) / 60;
    const rapidMmSec = 420; // ~25 m/min rapid travel for smooth playback
    const rawStepY = clamp(Number(cfg.stepY) || 2.0, 0.5, 40.0);
    const stepY = autoSafe ? Math.max(1.5, rawStepY) : rawStepY;
    const autoFixes = [];
    if (autoSafe && rawMaxStepZ > matInfo.maxFullPassZ + 1e-4) {
      autoFixes.push(`Passata Z ridotta a ${matInfo.maxFullPassZ.toFixed(1)} mm (${matInfo.label}: anti-surriscaldamento)`);
    }
    if (autoSafe && rawFeedRate < matInfo.feedMin - 1e-4) {
      autoFixes.push(`Feed alzato a ${matInfo.feedMin.toFixed(1)} m/min (troppo lento brucia/scalda la lama!)`);
    } else if (autoSafe && rawFeedRate > matInfo.feedMax + 1e-4) {
      autoFixes.push(`Feed limitato a ${matInfo.feedMax.toFixed(1)} m/min (anti-sovraccarico motore)`);
    }
    if (autoSafe && rawStepY < 1.5 - 1e-6) {
      autoFixes.push(`Step Y alzato da ${rawStepY.toFixed(1)} a 1.5 mm (anti-bruciatura/tempi)`);
    }

    const gcodeMode = cfg.gcodeMode || "LONG";
    const gougePct = Math.max(0, Number(cfg.gougePct) || 0);
    const exportMirrorMode = cfg.exportMirrorMode || "norm";
    const flipX = exportMirrorMode === "mirror_x" || exportMirrorMode === "mirror_xy";
    const flipY = exportMirrorMode === "mirror_y" || exportMirrorMode === "mirror_xy";
    const bidirectional = Boolean(cfg.bidirectional);
    const enableSaw = cfg.enableSaw !== false;

    const marginLeft = clamp(Number(cfg.marginLeft) || 0, 0, dx * 0.45);
    const marginRight = clamp(Number(cfg.marginRight) || 0, 0, dx * 0.45);
    let marginBottom = clamp(Number(cfg.marginBottom) || 0, 0, dy * 0.45);
    let marginTop = clamp(Number(cfg.marginTop) || 0, 0, dy * 0.45);
    let clampKeepoutY = Math.max(0, Number(cfg.clampKeepoutY) || 0);

    if (autoSafe) {
      const safeCap = Math.max(0, dy - 40);
      const safePinza = Math.min(125, safeCap);
      if (clampKeepoutY < 125) clampKeepoutY = 125;
      if (!flipY && marginBottom < safePinza) {
        marginBottom = safePinza;
        autoFixes.push(`Margine Inf. Y alzato a ${safePinza.toFixed(0)} mm (sicurezza pinza long.pgm)`);
      }
      if (flipY && marginTop < safePinza) {
        marginTop = safePinza;
        autoFixes.push(`Margine Sup. Y alzato a ${safePinza.toFixed(0)} mm (pinza dopo specchio Y)`);
      }
    }

    const maxSafeZ = autoSafe ? Math.max(0.5, Math.min(maxCorona, dz - 3.0)) : dz - 0.5;
    const x0 = marginLeft;
    const x1 = Math.max(x0 + 10, dx - marginRight);
    const yStart = marginBottom + halfW;
    const yEnd = Math.max(yStart, dy - marginTop - halfW);

    const nx = 280;
    const ny = 180;
    const depthGrid = new Float32Array(nx * ny);
    const cellDx = dx / (nx - 1);
    const cellDy = dy / (ny - 1);

    const passes = [];
    const xSamplesPerPass = gcodeMode === "G1Z" ? (gougePct > 0 ? 72 : 50) : 2;
    let totalCutLengthMm = 0;
    let totalPassesCount = 0;
    let clampViolation = false;
    let flangeViolation = false;
    const axisYViolation = dy > MACHINE_SPEC.maxYAxis;
    const longPanelNote = dx > MACHINE_SPEC.maxDischargeDX;
    let maxDepthActual = 0;

    function computeRowEnvelope(passPts) {
      const rowEnv = new Float32Array(nx);
      const maxReach = Math.sqrt(Math.max(0, 2 * R * maxCorona - maxCorona * maxCorona)) + cellDx;
      if (gcodeMode !== "G1Z") {
        const z = passPts[0].z;
        const ramp = Math.sqrt(Math.max(0, R * R - (R - z) * (R - z)));
        const ixMin = Math.max(0, Math.floor((x0 - ramp) / cellDx));
        const ixMax = Math.min(nx - 1, Math.ceil((x1 + ramp) / cellDx));
        for (let ix = ixMin; ix <= ixMax; ix++) {
          const xx = ix * cellDx;
          let d = 0;
          if (xx >= x0 && xx <= x1) d = z;
          else {
            const dist = xx < x0 ? x0 - xx : xx - x1;
            if (dist < R) d = z - (R - Math.sqrt(R * R - dist * dist));
          }
          if (d > rowEnv[ix]) rowEnv[ix] = d;
        }
      } else {
        const jxStart = Math.max(0, Math.ceil(x0 / cellDx));
        const jxEnd = Math.min(nx - 1, Math.floor(x1 / cellDx));
        const denseZ = new Float32Array(nx);
        const segLen = (x1 - x0) / Math.max(1, passPts.length - 1);
        for (let jx = jxStart; jx <= jxEnd; jx++) {
          const xx = jx * cellDx;
          const tSeg = clamp((xx - x0) / Math.max(1e-5, segLen), 0, passPts.length - 1);
          const s0 = Math.min(passPts.length - 2, Math.floor(tSeg));
          const fracS = tSeg - s0;
          denseZ[jx] = passPts[s0].z + (passPts[s0 + 1].z - passPts[s0].z) * fracS;
        }
        const reachCols = Math.ceil(maxReach / cellDx);
        const ixStart = Math.max(0, Math.floor((x0 - maxReach) / cellDx));
        const ixEnd = Math.min(nx - 1, Math.ceil((x1 + maxReach) / cellDx));
        for (let ix = ixStart; ix <= ixEnd; ix++) {
          const xx = ix * cellDx;
          const jFrom = Math.max(jxStart, ix - reachCols);
          const jTo = Math.min(jxEnd, ix + reachCols);
          let best = 0;
          for (let jx = jFrom; jx <= jTo; jx++) {
            const dist = Math.abs(xx - jx * cellDx);
            if (dist >= R) continue;
            const drop = R - Math.sqrt(R * R - dist * dist);
            const cutD = denseZ[jx] - drop;
            if (cutD > best) best = cutD;
          }
          rowEnv[ix] = best;
        }
      }
      return rowEnv;
    }

    let crestFixedRows = 0;
    let clippedDepthRows = 0;
    let naivePassesCount = 0;
    let savedPassesCount = 0;

    if (enableSaw) {
      const rows = [];
      for (let y = yStart; y <= yEnd + 1e-4; y += stepY) {
        const yy = Math.min(y, yEnd);
        // Evita due passate quasi sullo stesso Y (es. resto 0.05 mm alla fine del pannello!)
        if (rows.length > 0 && Math.abs(yy - rows[rows.length - 1]) < 0.6) {
          rows[rows.length - 1] = yy;
          continue;
        }
        rows.push(yy);
      }
      if (rows.length === 0) rows.push(dy * 0.5);

      // 1) Campionamento profilo grezzo di tutte le righe Y
      const rawRowPts = new Array(rows.length);
      const rawPeaks = new Float32Array(rows.length);
      for (let r = 0; r < rows.length; r++) {
        const y = rows[r];
        const rowPts = [];
        let rowPeakZ = 0;
        if (gcodeMode !== "G1Z") {
          let sum = 0;
          const samples = 24;
          for (let s = 0; s < samples; s++) {
            const xx = x0 + ((x1 - x0) * s) / (samples - 1);
            sum += clamp(depthTargetFn(xx, y, dx, dy), 0, dz - 0.5);
          }
          const rawZ = sum / samples;
          const zConst = autoSafe && rawZ > maxSafeZ ? (clippedDepthRows++, maxSafeZ) : rawZ;
          rowPeakZ = zConst;
          rowPts.push({ x: x0, z: zConst }, { x: x1, z: zConst });
        } else {
          for (let s = 0; s < xSamplesPerPass; s++) {
            const xx = x0 + ((x1 - x0) * s) / (xSamplesPerPass - 1);
            const rawZ = clamp(depthTargetFn(xx, y, dx, dy), 0, dz - 0.5);
            const zz = autoSafe && rawZ > maxSafeZ ? maxSafeZ : rawZ;
            if (autoSafe && rawZ > maxSafeZ) clippedDepthRows++;
            if (zz > rowPeakZ) rowPeakZ = zz;
            rowPts.push({ x: xx, z: zz });
          }
        }
        rawRowPts[r] = rowPts;
        rawPeaks[r] = rowPeakZ;
      }

      if (autoSafe && clippedDepthRows > 0) {
        autoFixes.push(`Prof. Z limitata a ${maxSafeZ.toFixed(1)} mm (corona ${maxCorona} / fondo ≥3 mm)`);
      }

      // 2) Filtro anti-cresta sottile (< 5 mm) tramite apertura morfologica su h(y)=dz-z
      //    Elimina SOLO picchi stretti e fragili lasciando intatti i gradini netti dei bordi larghi!
      //    (Se l'utente attiva la texture procedurale "sgorbiato", preserva le micro-creste volute!)
      const safePeaks = new Float32Array(rawPeaks);
      if (autoSafe && gougePct <= 0.5 && rows.length >= 3 && gcodeMode !== "G1Z") {
        const nR = rows.length;
        const halfK = Math.max(1, Math.round(2.5 / stepY));
        const hArr = new Float32Array(nR);
        for (let r = 0; r < nR; r++) hArr[r] = dz - rawPeaks[r];

        const eroded = new Float32Array(nR);
        for (let r = 0; r < nR; r++) {
          let mn = Infinity;
          for (let j = r - halfK; j <= r + halfK; j++) {
            const val = j < 0 || j >= nR ? dz : hArr[j];
            if (val < mn) mn = val;
          }
          eroded[r] = mn;
        }
        for (let r = 0; r < nR; r++) {
          let mxH = -Infinity;
          for (let j = r - halfK; j <= r + halfK; j++) {
            const jj = j < 0 ? 0 : j >= nR ? nR - 1 : j;
            if (eroded[jj] > mxH) mxH = eroded[jj];
          }
          const newZ = clamp(dz - mxH, 0, maxSafeZ);
          if (newZ > rawPeaks[r] + 0.2) {
            safePeaks[r] = newZ;
            crestFixedRows++;
          }
        }
        if (crestFixedRows > 0) {
          autoFixes.push(`${crestFixedRows} righe di cresta fragile (<5 mm) smussate`);
        }
      } else if (gougePct > 0.5) {
        autoFixes.push(`Texture sgorbiata (${Math.round(gougePct)}%): micro-creste preservate (evita truciolare fragile)`);
      }

      // 3) Generazione passate con Sgrosso Intelligente (niente 3 passate inutili su righe sovrapposte!)
      let prevFinalZ = 0;
      for (let r = 0; r < rows.length; r++) {
        const y = rows[r];
        if (clampKeepoutY > 0 && y - halfW < clampKeepoutY) {
          clampViolation = true;
        }

        const rowPts = rawRowPts[r];
        let rowPeakZ = safePeaks[r];
        if (autoSafe && gcodeMode !== "G1Z" && Math.abs(rowPeakZ - rawPeaks[r]) > 1e-4) {
          rowPts[0].z = rowPeakZ;
          rowPts[1].z = rowPeakZ;
        }

        if (rowPeakZ <= 0.05) {
          prevFinalZ = 0;
          continue;
        }
        if (rowPeakZ > maxCorona + 0.01) flangeViolation = true;

        const iyMin = Math.max(0, Math.floor((y - halfW) / cellDy));
        const iyMax = Math.min(ny - 1, Math.ceil((y + halfW) / cellDy));

        const fullEnv = computeRowEnvelope(rowPts);
        const naiveN = Math.max(1, Math.ceil(rowPeakZ / maxStepZ));
        naivePassesCount += naiveN;

        let zLevels;
        if (autoSafe && stepY < bladeThick * 0.98 && r > 0 && prevFinalZ > 0) {
          const excess = rowPeakZ - prevFinalZ;
          if (excess <= maxStepZ + 1e-4) {
            zLevels = [rowPeakZ];
          } else {
            const nExtra = Math.ceil(excess / maxStepZ);
            zLevels = [];
            for (let k = 1; k <= nExtra; k++) {
              zLevels.push(prevFinalZ + (excess * k) / nExtra);
            }
          }
        } else {
          zLevels = [];
          for (let k = 1; k <= naiveN; k++) {
            zLevels.push((rowPeakZ * k) / naiveN);
          }
        }
        prevFinalZ = rowPeakZ;
        const reverse = bidirectional && r % 2 === 1;

        for (let zp = 0; zp < zLevels.length; zp++) {
          const targetZ = zLevels[zp];
          const frac = rowPeakZ > 1e-5 ? targetZ / rowPeakZ : 1;
          const passPts = rowPts.map((p) => ({
            x: p.x,
            z: Number((p.z * frac).toFixed(2)),
          }));
          const passEnv = zp === zLevels.length - 1
            ? fullEnv
            : fullEnv.map((v) => Math.max(0, v * frac));

          passes.push({
            rowIdx: r,
            y: Number(y.toFixed(2)),
            zLevel: Number(targetZ.toFixed(2)),
            isFinalZ: zp === zLevels.length - 1,
            points: reverse ? passPts.slice().reverse() : passPts,
            x0,
            x1,
            reverse,
            iyMin,
            iyMax,
            rowEnv: passEnv,
          });
          totalCutLengthMm += x1 - x0;
          totalPassesCount++;
        }

        if (iyMax >= iyMin) {
          for (let iy = iyMin; iy <= iyMax; iy++) {
            const rowOff = iy * nx;
            for (let ix = 0; ix < nx; ix++) {
              const d = fullEnv[ix];
              if (d > depthGrid[rowOff + ix]) {
                depthGrid[rowOff + ix] = d;
                if (d > maxDepthActual) maxDepthActual = d;
              }
            }
          }
        }
      }
      savedPassesCount = Math.max(0, naivePassesCount - totalPassesCount);
      if (autoSafe && savedPassesCount > 0) {
        autoFixes.push(`Sgrosso smart: ${totalPassesCount} passate invece di ${naivePassesCount} (-${savedPassesCount})`);
      }
    }

    // Validate vertical & horizontal bores (dedup, real UL caps, Ø35 warning & mirror clamp check!)
    const REAL_F1_UL = { 4.5: 30, 6: 30, 8: 30, 10: 40, 14: 35 };
    const validBores = [];
    const f1Bores = [];
    let dupBoresSkipped = 0;
    let missingD35Bores = 0;
    let flatThroughBores = 0;
    let boreClampAfterMirror = 0;
    const mirrorFlipY = exportMirrorMode === "mirror_y" || exportMirrorMode === "mirror_xy";
    for (const rawB of boresList) {
      if (rawB.x < 0 || rawB.x > dx || rawB.y < 0 || rawB.y > dy) continue;
      const b = { ...rawB };
      if (b.f === 1) {
        const r = (Number(b.d) || 8) * 0.5;
        // Deduplica fori sovrapposti
        let dup = false;
        if (autoSafe) {
          for (const prev of f1Bores) {
            const minDist = r + (Number(prev.d) || 8) * 0.5 + 0.5;
            if (Math.hypot(prev.x - b.x, prev.y - b.y) < minDist) {
              dup = true;
              break;
            }
          }
        }
        if (dup) { dupBoresSkipped++; continue; }
        const ul = REAL_F1_UL[Number(b.d)] || 30;
        if (Number(b.d) === 35) missingD35Bores++;
        if (autoSafe && b.z > ul) b.z = ul;
        if (Number(b.d) !== 10 && b.z > dz - 0.5) flatThroughBores++;
        const expBy = mirrorFlipY ? dy - b.y : b.y;
        if (clampKeepoutY > 0 && expBy - r < clampKeepoutY) boreClampAfterMirror++;
        if (clampKeepoutY > 0 && b.y - r < clampKeepoutY) clampViolation = true;
        f1Bores.push(b);
      }
      validBores.push(b);
    }
    if (dupBoresSkipped > 0) autoFixes.push(`${dupBoresSkipped} fori sovrapposti/duplicati rimossi`);
    if (missingD35Bores > 0) autoFixes.push(`ATTENZIONE: ${missingD35Bores} sedi Ø35 NON assegnate in def.tlg 2014`);
    if (flatThroughBores > 0) autoFixes.push(`ATTENZIONE: ${flatThroughBores} fori passanti con punta piatta (rischio scheggiatura)`);
    if (boreClampAfterMirror > 0) clampViolation = true;

    // Build continuous linear-motion timeline (no teleporting!)
    const timeline = [];
    let curT = 0;
    let curX = 0;
    let curY = yStart;
    let curZ = -22; // parked above board

    function addSeg(type, xA, yA, zA, xB, yB, zB, speed, passIdx, boreIdx) {
      const dist = Math.hypot(xB - xA, yB - yA, zB - zA);
      const dur = Math.max(0.03, dist / Math.max(10, speed));
      const seg = {
        type,
        x0: xA, y0: yA, z0: zA,
        x1: xB, y1: yB, z1: zB,
        t0: curT,
        t1: curT + dur,
        passIdx,
        boreIdx,
      };
      timeline.push(seg);
      curT += dur;
      curX = xB;
      curY = yB;
      curZ = zB;
    }

    for (let pi = 0; pi < passes.length; pi++) {
      const p = passes[pi];
      const pts = p.points;
      const sx = pts[0].x;
      const sz = pts[0].z;
      const ex = pts[pts.length - 1].x;
      const ez = pts[pts.length - 1].z;

      // Rapid over to pass start (above panel)
      addSeg("rapid", curX, curY, -18, sx, p.y, -18, rapidMmSec, pi - 1, -1);
      // Plunge down into wood
      addSeg("plunge", sx, p.y, -18, sx, p.y, sz, 95, pi - 1, -1);
      // Linear G1 cut segments along X
      for (let k = 0; k < pts.length - 1; k++) {
        addSeg("cut", pts[k].x, p.y, pts[k].z, pts[k + 1].x, p.y, pts[k + 1].z, feedMmSec, pi, -1);
      }
      // Retract above panel
      addSeg("retract", ex, p.y, ez, ex, p.y, -18, 140, pi, -1);
    }

    for (let bi = 0; bi < f1Bores.length; bi++) {
      const b = f1Bores[bi];
      addSeg("rapid", curX, curY, -18, b.x, b.y, -18, rapidMmSec, passes.length - 1, bi - 1);
      addSeg("bore", b.x, b.y, -18, b.x, b.y, b.z, 90, passes.length - 1, bi);
      addSeg("retract", b.x, b.y, b.z, b.x, b.y, -18, 160, passes.length - 1, bi);
    }

    const totalTimelineSec = Math.max(0.01, curT);

    // Calcola ponte minimo tra fori F=1 adiacenti
    let minBridgeMm = Infinity;
    if (f1Bores.length >= 2 && f1Bores.length <= 2500) {
      for (let i = 0; i < f1Bores.length; i++) {
        const a = f1Bores[i];
        const ra = a.d * 0.5;
        for (let j = i + 1; j < f1Bores.length; j++) {
          const c = f1Bores[j];
          if (Math.abs(c.y - a.y) > 80) continue;
          const dist = Math.hypot(c.x - a.x, c.y - a.y);
          const gap = dist - (ra + c.d * 0.5);
          if (gap < minBridgeMm) minBridgeMm = gap;
        }
      }
    }
    const fragileBridge = Number.isFinite(minBridgeMm) && minBridgeMm < 5.0;

    const cutSeconds = (totalCutLengthMm / 1000 / feedRateMMin) * 60;
    const rapidSeconds = totalPassesCount * 1.35 + validBores.length * 0.8;
    const estimatedSeconds = Math.round(cutSeconds + rapidSeconds);

    if (maxDepthActual > maxCorona + 0.15) {
      flangeViolation = true;
    }

    const totalCutM = totalCutLengthMm / 1000;
    const rubbingRisk = rawFeedRate < matInfo.feedMin - 0.05;
    const overloadRisk = rawFeedRate > matInfo.feedMax + 0.05;
    const deepRatio = maxStepZ / Math.max(1, matInfo.maxFullPassZ);
    const dutyRatio = totalCutM / Math.max(1, matInfo.coolEveryM);
    const coolBreaks = totalCutM > matInfo.coolEveryM ? Math.floor(totalCutM / matInfo.coolEveryM) : 0;
    const heatRaw =
      (deepRatio * 34 +
        (rubbingRisk ? 28 : 0) +
        (overloadRisk ? 26 : 0) +
        Math.min(1.6, dutyRatio) * 26 +
        (rawStepY < 1.5 ? 18 : 0)) *
      matInfo.heatFactor;
    const thermalScore = Math.round(clamp(heatRaw, 0, 100));
    const thermalLevel = thermalScore >= 75 ? "hot" : thermalScore >= 52 ? "warm" : thermalScore >= 28 ? "ok" : "low";
    const thermalNotes = [];
    if (rubbingRisk) thermalNotes.push(`Feed ${rawFeedRate.toFixed(1)} m/min troppo lento: sfrega e scalda la lama (meglio ${matInfo.feedOpt.toFixed(1)} m/min)`);
    if (overloadRisk) thermalNotes.push(`Feed ${rawFeedRate.toFixed(1)} m/min alto per ${matInfo.label}`);
    if (rawMaxStepZ > matInfo.maxFullPassZ + 0.1) thermalNotes.push(`Passata Z ${rawMaxStepZ.toFixed(1)} mm pesante su ${matInfo.label}`);
    if (coolBreaks > 0) thermalNotes.push(`Consigliate ${coolBreaks} pause raffreddamento da ${matInfo.coolPauseSec}s (ogni ~${matInfo.coolEveryM} m di taglio)`);
    const thermal = {
      material: sawMaterial,
      materialLabel: matInfo.label,
      score: thermalScore,
      level: thermalLevel,
      effectiveMaxStepZ: maxStepZ,
      effectiveFeedRate: feedRateMMin,
      recommendedFeed: matInfo.feedOpt,
      coolEveryM: matInfo.coolEveryM,
      coolPauseSec: matInfo.coolPauseSec,
      coolBreaks,
      rubbingRisk,
      overloadRisk,
      notes: thermalNotes,
    };

    const usableYMin = Math.max(marginBottom, clampKeepoutY);
    const usableYMax = Math.min(dy - marginTop, MACHINE_SPEC.maxYAxis);
    const workAreaWidth = Math.max(0, x1 - x0);
    const workAreaHeight = Math.max(0, usableYMax - usableYMin);

    const mx = (v) => (flipX ? dx - v : v);
    const my = (v) => (flipY ? dy - v : v);

    // Verifica anticollisione reale estratta da C:\Scm Group\Xilog Plus\Fxc\Cyflex\long.pgm
    let sawClampCollisionCount = 0;
    let sawClampCollisionAfterMirror = 0;
    function simplifyG1Segment(segPts, eps = 0.08) {
      if (segPts.length <= 2) return segPts;
      const keep = new Uint8Array(segPts.length);
      keep[0] = 1;
      keep[segPts.length - 1] = 1;
      const stack = [[0, segPts.length - 1]];
      while (stack.length > 0) {
        const [a, b] = stack.pop();
        if (b - a <= 1) continue;
        const pA = segPts[a], pB = segPts[b];
        const dX = pB.x - pA.x, dZ = pB.z - pA.z;
        const len = Math.hypot(dX, dZ) || 1;
        let maxD = -1, idx = -1;
        for (let i = a + 1; i < b; i++) {
          const dist = Math.abs(dZ * segPts[i].x - dX * segPts[i].z + pB.x * pA.z - pB.z * pA.x) / len;
          if (dist > maxD) { maxD = dist; idx = i; }
        }
        if (maxD > eps && idx >= 0) {
          keep[idx] = 1;
          stack.push([a, idx], [idx, b]);
        }
      }
      const out = [];
      for (let i = 0; i < segPts.length; i++) if (keep[i]) out.push(segPts[i]);
      return out;
    }

    if (enableSaw && passes.length > 0) {
      for (const p of passes) {
        const zPk = p.zLevel;
        if (p.y < 100 || (p.y < 105 && zPk > 3) || (p.y < 125 && zPk > 10)) sawClampCollisionCount++;
        const expY = my(p.y);
        if (expY < 100 || (expY < 105 && zPk > 3) || (expY < 125 && zPk > 10)) sawClampCollisionAfterMirror++;
      }
    }

    const xxlLines = [
      `H DX=${dx.toFixed(2)} DY=${dy.toFixed(2)} DZ=${dz.toFixed(2)} -B C=0 V70 T=1073741824 R=1 *MM /"def.tlg"`,
      `; Generato da CyflexWave Studio - SCM Cyflex F900 (reale macro LONG / T=182)`,
      `; Modalita': ${gcodeMode} | Export: ${exportMirrorMode} | Passate: ${totalPassesCount} (${(totalCutLengthMm / 1000).toFixed(2)} m) | Fori F1..F5: ${validBores.length}`,
    ];

    if (enableSaw && passes.length > 0) {
      if (gcodeMode !== "G1Z") {
        for (const p of passes) {
          const expY = my(p.y);
          const xa = mx(p.x0);
          const xb = mx(p.x1);
          const loX = Math.min(xa, xb);
          const hiX = Math.max(xa, xb);
          const isFullPass = p.x0 <= 10 && p.x1 >= dx - 10;
          // In long.pgm: G=1 vai ENDX->STARTX, G=2 vai STARTX->ENDX
          const dir = p.reverse ? (flipX ? 2 : 1) : (flipX ? 1 : 2);
          if (isFullPass && dir === 1) {
            xxlLines.push(`LONG Y=${expY.toFixed(2)} Z=${p.zLevel.toFixed(2)}`);
          } else if (isFullPass) {
            xxlLines.push(`LONG X=-10.00 Y=${expY.toFixed(2)} Z=${p.zLevel.toFixed(2)} x=${(dx + 10).toFixed(2)} a=1 G=${dir}`);
          } else {
            xxlLines.push(`LONG X=${loX.toFixed(2)} Y=${expY.toFixed(2)} Z=${p.zLevel.toFixed(2)} x=${hiX.toFixed(2)} a=1 G=${dir}`);
          }
        }
      } else {
        for (let idx = 0; idx < passes.length; idx++) {
          const p = passes[idx];
          const expY = my(p.y);
          const pts = p.points;
          // Spezza automaticamente in tratti distinti dove Z > 0.05 cosi' le zone piatte intatte (Z=0) non vengono sfiorate dalla lama!
          let sStart = -1;
          for (let k = 0; k <= pts.length; k++) {
            const active = k < pts.length && pts[k].z > 0.05;
            if (active && sStart < 0) sStart = k;
            if (!active && sStart >= 0) {
              const sEnd = k - 1;
              if (sEnd >= sStart) {
                const rawSeg = pts.slice(sStart, sEnd + 1);
                const simp = simplifyG1Segment(rawSeg, 0.08);
                const first = simp[0];
                xxlLines.push(`F1`);
                xxlLines.push(
                  `G0 X=${mx(first.x).toFixed(2)} Y=${expY.toFixed(2)} Z=${first.z.toFixed(2)} T=182`
                );
                for (let j = 1; j < simp.length; j++) {
                  xxlLines.push(
                    `G1 X=${mx(simp[j].x).toFixed(2)} Y=${expY.toFixed(2)} Z=${simp[j].z.toFixed(2)}`
                  );
                }
              }
              sStart = -1;
            }
          }
        }
      }
    }

    for (const b of validBores) {
      // Sintassi reale verificata su SCM Cyflex F900 (def.tlg: solo D=10 e' lancia "L")
      const tip = b.f === 1 && Number(b.d) === 10 ? "L" : "P";
      const dStr = Number.isInteger(Number(b.d)) ? String(Number(b.d)) : Number(b.d).toFixed(1);
      if (b.f === 1) {
        xxlLines.push(
          `XBO X=${mx(b.x).toFixed(2)} Y=${my(b.y).toFixed(2)} Z=${b.z.toFixed(2)} D=${dStr} R=1# x=0 y=0 N="${tip}" F=1 K=0 P=0`
        );
      } else if (b.f === 2 || b.f === 3) {
        const expF = flipX ? (b.f === 2 ? 3 : 2) : b.f;
        xxlLines.push(
          `XBO X=${b.zThickness.toFixed(2)} Y=${my(b.y).toFixed(2)} Z=${b.depth.toFixed(2)} D=8 R=1# x=0 y=0 N="P" F=${expF} K=0 P=0`
        );
      } else {
        const expF = flipY ? (b.f === 4 ? 5 : 4) : b.f;
        xxlLines.push(
          `XBO X=${mx(b.x).toFixed(2)} Y=${b.zThickness.toFixed(2)} Z=${b.depth.toFixed(2)} D=8 R=1# x=0 y=0 N="P" F=${expF} K=0 P=0`
        );
      }
    }

    const xxlText = xxlLines.join("\r\n") + "\r\n";
    let estBytes = 600;
    for (let i = 3; i < xxlLines.length; i++) {
      const ln = xxlLines[i];
      if (ln.startsWith("XBO ") || ln.startsWith("XB ")) estBytes += 148;
      else if (ln.startsWith("LONG ")) estBytes += 64;
      else if (ln.startsWith("G1 ")) estBytes += 72;
      else if (ln.startsWith("G0 ")) estBytes += 96;
      else if (ln === "F1") estBytes += 24;
      else estBytes += 110;
    }
    const pgmParts = Math.max(1, Math.ceil(estBytes / 54000));

    return {
      dx,
      dy,
      dz,
      nx,
      ny,
      cellDx,
      cellDy,
      bladeDia,
      bladeThick,
      maxCorona,
      clampKeepoutY,
      usableYMin,
      usableYMax,
      x0,
      x1,
      workAreaWidth,
      workAreaHeight,
      depthGrid,
      passes,
      bores: validBores,
      f1Bores,
      timeline,
      totalTimelineSec,
      totalPassesCount,
      totalCutLengthM: totalCutLengthMm / 1000,
      estimatedSeconds,
      maxDepthActual,
      minBridgeMm: Number.isFinite(minBridgeMm) ? minBridgeMm : null,
      fragileBridge,
      pgmParts,
      clampViolation: clampViolation || sawClampCollisionCount > 0 || sawClampCollisionAfterMirror > 0,
      sawClampCollisionCount,
      sawClampCollisionAfterMirror,
      boreClampAfterMirror,
      dupBoresSkipped,
      missingD35Bores,
      flatThroughBores,
      isEmptyJob: passes.length === 0 && validBores.length === 0,
      thermal,
      exportMirrorMode,
      gcodeMode,
      autoSafe,
      autoFixes,
      crestFixedRows,
      clippedDepthRows,
      savedPassesCount,
      effectiveStepY: stepY,
      effectiveMarginBottom: marginBottom,
      effectiveMarginTop: marginTop,
      flangeViolation,
      axisYViolation,
      longPanelNote,
      xxlText,
    };
  }

  /**
   * Restituisce posizione lineare continua della testa (x, y, z) al tempo normalizzato u (0..1)
   * e riempie outGrid con il materiale EFFETTIVAMENTE gia' asportato dal pannello nuovo piano fino a quel momento.
   */
  function sampleSimulationAt(sim, u, outGrid) {
    u = clamp(u, 0, 1);
    const { nx, ny, dx, dz, cellDx, bladeDia, passes, f1Bores, timeline, totalTimelineSec } = sim;
    const R = bladeDia * 0.5;

    if (u >= 0.9999 || timeline.length === 0) {
      outGrid.set(sim.depthGrid);
      const lastP = passes[passes.length - 1];
      return {
        x: lastP ? lastP.points[lastP.points.length - 1].x : dx * 0.5,
        y: lastP ? lastP.y : sim.dy * 0.5,
        z: -22,
        passIdx: passes.length,
        boreIdx: f1Bores.length,
        type: "done",
      };
    }

    const tTarget = u * totalTimelineSec;
    // Binary search active segment
    let lo = 0, hi = timeline.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (timeline[mid].t1 < tTarget) lo = mid + 1;
      else hi = mid;
    }
    const seg = timeline[lo];
    const alpha = clamp((tTarget - seg.t0) / Math.max(1e-5, seg.t1 - seg.t0), 0, 1);
    const bx = seg.x0 + (seg.x1 - seg.x0) * alpha;
    const by = seg.y0 + (seg.y1 - seg.y0) * alpha;
    const bz = seg.z0 + (seg.z1 - seg.z0) * alpha;

    // Start from brand-new flat uncut board!
    outGrid.fill(0);

    // 1. Apply all completed saw passes
    const fullPassCount = seg.type === "cut" ? seg.passIdx : seg.passIdx + 1;
    for (let pi = 0; pi < fullPassCount && pi < passes.length; pi++) {
      const p = passes[pi];
      if (p.iyMax < p.iyMin) continue;
      for (let iy = p.iyMin; iy <= p.iyMax; iy++) {
        const off = iy * nx;
        for (let ix = 0; ix < nx; ix++) {
          const d = p.rowEnv[ix];
          if (d > outGrid[off + ix]) outGrid[off + ix] = d;
        }
      }
    }

    // 2. Apply partial active cut right up to the live spinning blade position bx!
    if (seg.type === "cut" && seg.passIdx >= 0 && seg.passIdx < passes.length) {
      const p = passes[seg.passIdx];
      if (p.iyMax >= p.iyMin) {
        const reach = Math.sqrt(Math.max(0, R * R - Math.max(0, R - Math.max(0, bz)) ** 2));
        for (let iy = p.iyMin; iy <= p.iyMax; iy++) {
          const off = iy * nx;
          for (let ix = 0; ix < nx; ix++) {
            const xx = ix * cellDx;
            const behind = p.reverse ? xx >= bx : xx <= bx;
            let d = 0;
            if (behind) {
              d = p.rowEnv[ix];
            } else {
              const distFront = Math.abs(xx - bx);
              if (distFront < reach && bz > 0) {
                const arcD = bz - (R - Math.sqrt(R * R - distFront * distFront));
                if (arcD > 0) d = Math.min(p.rowEnv[ix], arcD);
              }
            }
            if (d > outGrid[off + ix]) outGrid[off + ix] = d;
          }
        }
      }
    }

    // Returns doneBores count for the 1024px progressive hole renderer
    const doneBores = seg.type === "bore" ? (alpha > 0.7 ? seg.boreIdx + 1 : seg.boreIdx) : seg.boreIdx + 1;

    return {
      x: bx,
      y: by,
      z: bz,
      passIdx: Math.max(0, seg.passIdx + 1),
      boreIdx: Math.max(0, doneBores),
      type: seg.type,
    };
  }

  return { MACHINE_SPEC, MATERIAL_THERMAL, MIRROR_LABELS, simulatePanel, sampleSimulationAt, clamp };
})();
