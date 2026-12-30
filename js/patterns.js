// CyflexWave Studio - Generatori di superfici, curva 2D, ritratti halftone da immagine e forature 5 facce
window.CyflexPatterns = (function () {
  "use strict";

  const PRESETS = {
    boiserie: {
      name: "Onda Boiserie",
      dx: 800,
      dy: 400,
      dz: 20,
      zMin: 1.5,
      zMax: 9.0,
      wavesY: 2.5,
      waveAngle: 0,
      waveSkew: 0.0,
      stepY: 2.0,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 15,
      gcodeMode: "LONG",
    },
    dune: {
      name: "Dune Asimmetriche",
      dx: 800,
      dy: 450,
      dz: 22,
      zMin: 1.0,
      zMax: 10.5,
      wavesY: 3.5,
      waveAngle: 0,
      waveSkew: 0.55,
      stepY: 2.0,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 15,
      gcodeMode: "LONG",
    },
    dogato: {
      name: "Dogato Ritmico",
      dx: 800,
      dy: 420,
      dz: 20,
      zMin: 2.0,
      zMax: 9.5,
      wavesY: 5.0,
      waveAngle: 0,
      waveSkew: -0.35,
      stepY: 9.5,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 15,
      gcodeMode: "LONG",
    },
    kerf: {
      name: "Pannello Curvabile",
      dx: 800,
      dy: 380,
      dz: 14,
      zMin: 11.0,
      zMax: 11.0,
      wavesY: 1.0,
      waveAngle: 0,
      waveSkew: 0.0,
      stepY: 10.0,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 20,
      gcodeMode: "LONG",
    },
    led: {
      name: "Sede LED Doppia",
      dx: 900,
      dy: 320,
      dz: 20,
      zMin: 2.5,
      zMax: 10.0,
      wavesY: 1.0,
      waveAngle: 0,
      waveSkew: 0.0,
      stepY: 2.8,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 20,
      gcodeMode: "LONG",
      customMode: "led",
    },
    wave3d: {
      name: "Onda 3D X+Y",
      dx: 900,
      dy: 420,
      dz: 20,
      zMin: 1.5,
      zMax: 9.5,
      wavesY: 2.0,
      waveAngle: 35,
      waveSkew: 0.0,
      stepY: 2.0,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 15,
      gcodeMode: "G1Z",
    },
    sommerse: {
      name: "Onde Sommerse (Piano Liscio)",
      dx: 800,
      dy: 480,
      dz: 20,
      zMin: 0.0,
      zMax: 10.5,
      surfaceCutMm: 4.5,
      gougePct: 0,
      gougeMode: "flute",
      wavesY: 3.0,
      waveAngle: 0,
      waveSkew: 0.2,
      stepY: 2.0,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 15,
      gcodeMode: "LONG",
    },
    sgorbiato_long: {
      name: "Sgorbiato Rigato (LONG)",
      dx: 800,
      dy: 480,
      dz: 20,
      zMin: 1.0,
      zMax: 5.5,
      surfaceCutMm: 0,
      gougePct: 75,
      gougeMode: "flute",
      wavesY: 2.0,
      waveAngle: 0,
      waveSkew: 0.15,
      stepY: 4.5,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 15,
      gcodeMode: "LONG",
    },
    sgorbiato_3d: {
      name: "Sgorbiato a Mano (3D G1Z)",
      dx: 800,
      dy: 480,
      dz: 20,
      zMin: 0.0,
      zMax: 4.8,
      surfaceCutMm: 0,
      gougePct: 100,
      gougeMode: "chisel",
      wavesY: 1.5,
      waveAngle: 0,
      waveSkew: 0.0,
      stepY: 5.0,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 15,
      gcodeMode: "G1Z",
    },
    onde_piane: {
      name: "Doppio Piano (Righe + Onda)",
      dx: 800,
      dy: 480,
      dz: 20,
      zMin: 1.5,
      zMax: 9.5,
      surfaceCutMm: 0,
      gougePct: 0,
      gougeMode: "flute",
      wavesY: 2.0,
      waveAngle: 0,
      waveSkew: 0.0,
      stepY: 2.0,
      wavesX: 0.0,
      phaseShift: 0,
      marginLeft: 0,
      marginRight: 0,
      marginBottom: 125,
      marginTop: 15,
      gcodeMode: "LONG",
      customMode: "banded_wave",
    },
  };

  function hash1D(n, seed) {
    let x = Math.imul((n | 0) ^ (seed | 0), 0x45d9f3b);
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    x = x ^ (x >>> 16);
    return (x >>> 0) / 4294967296;
  }

  function hash2D(ix, iy, seed) {
    let x = Math.imul((ix | 0) * 374761393 + (iy | 0) * 668265263 + (seed | 0) * 1442695041, 0x27d4eb2d);
    x = x ^ (x >>> 15);
    return (x >>> 0) / 4294967296;
  }

  /**
   * Decoratore procedurale "sgorbiato":
   *  - "flute"  : variazioni organiche di profondita' tra righe Y (100% nativo LONG!)
   *  - "chisel" : colpi curvi a cucchiaio sfalsati su X e Y (modalita' 3D G1Z, usa curva naturale disco Ø120!)
   */
  function applyGougeTexture(baseFn, cfg) {
    const pct = Math.max(0, Math.min(100, Number(cfg.gougePct) || 0));
    if (pct <= 0.5) return baseFn;
    const strength = pct / 100;
    const mode = cfg.gougeMode || "flute";
    const seed = Number(cfg.gougeSeed) || 1337;
    const stepY = Math.max(1.5, Number(cfg.stepY) || 4.0);
    const amp = Math.max(1.5, Math.min(5.0, (Math.max(Number(cfg.zMax) || 5, 3) * 0.55) * strength + 0.8 * strength));

    return (x, y, dx, dy) => {
      const zBase = baseFn(x, y, dx, dy);
      if (mode === "flute") {
        // Sgorbiato rigato lungo Y: creste irregolari + onde fini organiche
        const rowBucket = Math.floor(y / stepY);
        const rndRow = hash1D(rowBucket, seed) * 2 - 1;
        const slowWave = Math.sin(y * 0.14 + seed * 0.1) * 0.5 + Math.cos(y * 0.37 - seed * 0.3) * 0.5;
        const delta = (rndRow * 0.65 + slowWave * 0.35) * amp;
        return Math.max(0, zBase + delta * 0.9);
      }
      // "chisel": veri colpi di sgorbia / scaglie curve sfalsate lungo X e Y
      const laneH = Math.max(6.0, stepY * 1.6);
      const lane = Math.floor(y / laneH);
      const cellW = 78; // lunghezza naturale ~78 mm per colpo disco Ø120
      const staggerX = (hash1D(lane, seed + 17) * 0.8 + (lane & 1) * 0.5) * cellW;
      const sx = x + staggerX;
      const cxIdx = Math.floor(sx / cellW);
      const localU = (sx - (cxIdx + 0.5) * cellW) / (cellW * 0.5); // -1..+1
      const localV = (y - (lane + 0.5) * laneH) / (laneH * 0.5); // -1..+1
      const jitterD = 0.45 + 0.55 * hash2D(cxIdx, lane, seed + 91);
      const scoop = Math.max(0, 1 - localU * localU * 1.12) * Math.max(0, 1 - localV * localV * 0.45);
      const zScoop = amp * 1.35 * jitterD * scoop;
      // Quando la base e' piatta/bassa fa veri colpi isolati; altrimenti li somma all'onda!
      return Math.max(0, zBase * (1 - 0.55 * strength) + zScoop);
    };
  }

  function createWaveFunction(cfg) {
    const zMin = Number(cfg.zMin) || 0;
    const zMax = Math.max(zMin, Number(cfg.zMax) || 8);
    const wavesY = Number(cfg.wavesY) || 2;
    const waveAngle = Number(cfg.waveAngle) || 0;
    const skew = Number(cfg.waveSkew) || 0;
    const wavesX = Number(cfg.wavesX) || 0;
    const phaseShift = ((Number(cfg.phaseShift) || 0) * Math.PI) / 180;

    const rad = (waveAngle * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);

    if (cfg.customMode === "led") {
      return (x, y, dx, dy) => {
        const cy = dy * 0.55;
        const dist = Math.abs(y - cy);
        if (dist <= 6.5) return zMax;
        if (dist <= 13.0) return zMin;
        return 0;
      };
    }

    if (cfg.customMode === "banded_wave") {
      // Effetto "Barre dritte regolari + Onda":
      // ogni 24 mm: barra piana intatta in cima (~12 mm, Z=0, saltata dalla lama)
      // + cava quadrata a fondo PIATTO (~12 mm) la cui profondita' segue l'onda tra una cava e l'altra.
      const mBot = Math.max(0, Number(cfg.marginBottom) || 0);
      const mTop = Math.max(0, Number(cfg.marginTop) || 0);
      const ribPitch = 24.0;   // passo regolare (barra + cava)
      const grooveMask = 8.4;  // con lama 3.2mm -> cava piatta ~11.6mm e barra piana ~12.4mm!

      return (x, y, dx, dy) => {
        const workH = Math.max(10, dy - mBot - mTop);
        let uNorm = x / Math.max(1, dx);
        let coordY = y - mBot;
        if (Math.abs(waveAngle) > 0.1) {
          const cx = x - dx * 0.5;
          const cy = y - dy * 0.5;
          const rx = cx * cosA + cy * sinA;
          const ry = -cx * sinA + cy * cosA;
          uNorm = rx / Math.max(1, dx) + 0.5;
          coordY = ry + dy * 0.5;
        }

        const slotIdx = Math.floor(coordY / ribPitch);
        const local = coordY - slotIdx * ribPitch;
        // Zona barra piana intatta: Z = 0 (la lama NON passa qui!)
        if (local < (ribPitch - grooveMask) * 0.5 || local > (ribPitch + grooveMask) * 0.5) {
          return 0;
        }

        // Valuta l'onda al CENTRO della cava -> fondo perfettamente PIATTO e squadrato dentro ogni cava!
        const slotCenterY = (slotIdx + 0.5) * ribPitch;
        const vNorm = Math.abs(waveAngle) > 0.1 ? slotCenterY / Math.max(1, dy) : slotCenterY / workH;
        const baseArgY = vNorm * wavesY * Math.PI * 2 + uNorm * (phaseShift / 180) * Math.PI * wavesY;
        const warpedY = baseArgY + skew * Math.sin(baseArgY);
        const wy = 0.5 - 0.5 * Math.cos(warpedY);

        let depth = zMin + (zMax - zMin) * wy;
        if (wavesX > 0.01) {
          const argX = uNorm * wavesX * Math.PI * 2 + vNorm * (phaseShift * 2);
          const wx = 0.5 - 0.5 * Math.cos(argX);
          depth = zMin + (zMax - zMin) * (0.5 * wy + 0.5 * wx);
        }
        return depth;
      };
    }

    return (x, y, dx, dy) => {
      const cx = x - dx * 0.5;
      const cy = y - dy * 0.5;
      const rx = cx * cosA + cy * sinA;
      const ry = -cx * sinA + cy * cosA;

      const u = rx / Math.max(1, dx) + 0.5;
      const v = ry / Math.max(1, dy) + 0.5;

      const baseArgY = v * wavesY * Math.PI * 2 + u * phaseShift * wavesY;
      const warpedY = baseArgY + skew * Math.sin(baseArgY);
      const wy = 0.5 - 0.5 * Math.cos(warpedY);

      if (wavesX <= 0.01) {
        return zMin + (zMax - zMin) * wy;
      }

      const argX = u * wavesX * Math.PI * 2 + v * (phaseShift * 2);
      const wx = 0.5 - 0.5 * Math.cos(argX);
      const blend = 0.5 * wy + 0.5 * wx;
      const norm = Math.max(0, Math.min(1, blend));
      return zMin + (zMax - zMin) * norm;
    };
  }

  /**
   * Genera un'immagine di ritratto dimostrativa chiara (viso artistico ad alto contrasto)
   * cosi l'utente vede subito l'effetto Halftone LED anche prima di caricare una foto.
   */
  function generateDemoPortrait(w = 320, h = 200) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    // Sfondo scuro per far risaltare soggetto illuminato
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, "#242424");
    bg.addColorStop(1, "#050505");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Spalle
    const shGrad = ctx.createLinearGradient(0, h * 0.65, w, h);
    shGrad.addColorStop(0, "#555");
    shGrad.addColorStop(0.5, "#d8d8d8");
    shGrad.addColorStop(1, "#222");
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 1.05, w * 0.28, h * 0.34, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Testa illuminata lateralmente (chiaroscuro forte ideale per halftone)
    const headGrad = ctx.createRadialGradient(w * 0.44, h * 0.40, 8, w * 0.50, h * 0.46, h * 0.34);
    headGrad.addColorStop(0, "#ffffff");
    headGrad.addColorStop(0.55, "#c6c6c6");
    headGrad.addColorStop(0.88, "#3e3e3e");
    headGrad.addColorStop(1, "#121212");
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.45, h * 0.23, h * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();

    // Occhi e bocca in ombra per riconoscibilita' nitida nel retino fori
    ctx.fillStyle = "#181818";
    ctx.beginPath();
    ctx.ellipse(w * 0.45, h * 0.41, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.55, h * 0.41, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(w * 0.50, h * 0.57, 13, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Luce su zigomo/fronte
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.beginPath();
    ctx.ellipse(w * 0.46, h * 0.31, 16, 10, -0.2, 0, Math.PI * 2);
    ctx.fill();

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = new Uint8Array(w * h);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.round(
        0.299 * imgData.data[i * 4] +
          0.587 * imgData.data[i * 4 + 1] +
          0.114 * imgData.data[i * 4 + 2]
      );
    }
    return { width: w, height: h, data, canvas };
  }

  /**
   * Genera tutte le forature 5 facce compatibili con def.tlg della Cyflex F900,
   * incluso il generatore Ritratto Halftone da immagine con punte suggerite.
   */
  function generateBores(cfg, depthFn, imgData) {
    const bores = [];
    const dx = Number(cfg.dx) || 800;
    const dy = Number(cfg.dy) || 400;
    const dz = Number(cfg.dz) || 20;
    const clampY = Math.max(0, Number(cfg.clampKeepoutY) || 0);
    const ySafeMin = Math.max(25, clampY + 15);
    const ySafeMax = Math.max(ySafeMin + 20, dy - 25);

    const boreMode = cfg.boreMode || "none";
    const drillDia = Number(cfg.boreDia) || 8;
    const drillDepth = Math.min(dz + 3, Number(cfg.boreDepth) || 12);
    const step = Math.max(12, Number(cfg.borePitch) || 32);

    if (boreMode === "portrait" && imgData) {
      // RITRATTO HALFTONE CON ASPECT RATIO REALE + SPOSTAMENTO OFFSET X/Y E SCALA
      const strategy = cfg.portraitStrategy || "passante_pl";
      const pitch = Math.max(11, Number(cfg.portraitPitch) || 20);
      const frame = Math.max(20, Number(cfg.portraitFrame) || 45);
      const stagger = Boolean(cfg.portraitStagger);
      const invert = Boolean(cfg.imgInvert);
      const mirrorX = Boolean(cfg.imgMirrorX);
      const contrast = Number(cfg.portraitContrast) || 1.25;
      const threshold = Number(cfg.portraitThreshold) || 0.14;
      const offX = Number(cfg.portraitOffsetX) || 0;
      const offY = Number(cfg.portraitOffsetY) || 0;
      const scale = Math.max(0.25, (Number(cfg.portraitScale) || 100) / 100);

      const xMin = frame;
      const xMax = Math.max(xMin + 20, dx - frame);
      const yMin = Math.max(frame, clampY + 12);
      const yMax = Math.max(yMin + 20, dy - frame);

      const boxW = xMax - xMin;
      const boxH = yMax - yMin;
      const boxCx = (xMin + xMax) * 0.5;
      const boxCy = (yMin + yMax) * 0.5;

      const { width, height, data } = imgData;
      const imgAspect = width / Math.max(1, height);
      let fitW = boxW;
      let fitH = boxH;
      if (boxW / Math.max(1, boxH) > imgAspect) {
        fitH = boxH;
        fitW = fitH * imgAspect;
      } else {
        fitW = boxW;
        fitH = fitW / Math.max(0.05, imgAspect);
      }
      const drawW = fitW * scale;
      const drawH = fitH * scale;
      const left = boxCx - drawW * 0.5 + offX;
      const bottom = boxCy - drawH * 0.5 + offY;

      const throughZ = Number((dz + 2.0).toFixed(1));

      let rowIdx = 0;
      for (let y = yMin; y <= yMax + 0.1; y += pitch) {
        const shift = stagger && rowIdx % 2 === 1 ? pitch * 0.5 : 0;
        for (let x = xMin + shift; x <= xMax + 0.1; x += pitch) {
          let u = (x - left) / Math.max(1, drawW);
          const v = 1 - (y - bottom) / Math.max(1, drawH);
          if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          if (mirrorX) u = 1 - u;

          const px = Math.min(width - 1, Math.max(0, Math.round(u * (width - 1))));
          const py = Math.min(height - 1, Math.max(0, Math.round(v * (height - 1))));

          let lum = data[py * width + px] / 255;
          if (invert) lum = 1 - lum;
          lum = Math.max(0, Math.min(1, (lum - 0.5) * contrast + 0.5));

          if (lum < threshold) continue;

          const norm = (lum - threshold) / Math.max(1e-4, 1 - threshold);

          if (strategy === "passante_pl") {
            const d = norm < 0.52 ? 4.5 : 10;
            const tip = d === 10 ? "L" : "P";
            bores.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), z: throughZ, d, f: 1, tip });
          } else if (strategy === "passante_multi") {
            const levels = [
              { d: 4.5, tip: "P" },
              { d: 6, tip: "P" },
              { d: 8, tip: "P" },
              { d: 10, tip: "L" },
              { d: 14, tip: "P" },
            ];
            const idx = Math.min(levels.length - 1, Math.floor(norm * levels.length));
            bores.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), z: throughZ, d: levels[idx].d, f: 1, tip: levels[idx].tip });
          } else {
            const maxBlindZ = Math.min(11.0, Math.max(4.0, dz - 3.0));
            const zDepth = 1.5 + norm * (maxBlindZ - 1.5);
            bores.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), z: Number(zDepth.toFixed(2)), d: 10, f: 1, tip: "L" });
          }
        }
        rowIdx++;
      }
    } else if (boreMode === "halftone") {
      const realDias = [
        { d: 4.5, tip: "P" },
        { d: 6, tip: "P" },
        { d: 8, tip: "P" },
        { d: 10, tip: "L" },
        { d: 14, tip: "P" },
      ];
      const modByWave = Boolean(cfg.boreModWave);
      const isThrough = Boolean(cfg.boreThrough);
      for (let y = ySafeMin; y <= ySafeMax; y += step) {
        const rowShift = Math.round((y - ySafeMin) / step) % 2 === 1 && cfg.boreStagger ? step * 0.5 : 0;
        for (let x = 40 + rowShift; x <= dx - 40; x += step) {
          let d = drillDia;
          let tip = d === 10 ? "L" : "P";
          let z = isThrough ? Number((dz + 2).toFixed(1)) : Math.min(dz - 1, drillDepth);
          if (modByWave && depthFn) {
            const wZ = depthFn(x, y, dx, dy);
            const t = Math.max(0, Math.min(1, wZ / 12));
            const picked = realDias[Math.min(realDias.length - 1, Math.floor(t * realDias.length))];
            d = picked.d;
            tip = picked.tip;
            if (!isThrough) z = Math.min(dz - 1, Math.max(3, 3 + t * (drillDepth - 3)));
          }
          bores.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), z: Number(z.toFixed(2)), d, f: 1, tip });
        }
      }
    } else if (boreMode === "passo32") {
      const insetX = 37;
      for (let y = Math.max(ySafeMin, 64); y <= ySafeMax; y += 32) {
        bores.push({ x: insetX, y, z: Math.min(dz - 2, drillDepth), d: drillDia, f: 1, tip: "P" });
        bores.push({ x: dx - insetX, y, z: Math.min(dz - 2, drillDepth), d: drillDia, f: 1, tip: "P" });
      }
    } else if (boreMode === "cerniere") {
      const cupY = 22.5;
      const positions = [Math.max(90, clampY + 30), Math.min(dy - 90, dy * 0.85)];
      if (dy > 900) positions.splice(1, 0, dy * 0.5);
      for (const py of positions) {
        if (py < clampY + 25 || py > dy - 40) continue;
        // Nota: D=35 non e' assegnata ai mandrini in def.tlg (backup 2014), solo in Tools.cfg
        bores.push({ x: cupY, y: py, z: Math.min(dz - 2, 12.5), d: 35, f: 1, tip: "P" });
        bores.push({ x: cupY + 9.5, y: py - 22.5, z: 10, d: 4.5, f: 1, tip: "P" });
        bores.push({ x: cupY + 9.5, y: py + 22.5, z: 10, d: 4.5, f: 1, tip: "P" });
      }
    } else if (boreMode === "barrot") {
      const cx = dx * 0.5;
      const cy = Math.max(ySafeMin + 60, (ySafeMin + ySafeMax) * 0.5);
      const rRing = Math.max(30, Math.min((dx - 80) * 0.35, (ySafeMax - ySafeMin) * 0.38));
      const count = Math.max(6, Math.round((2 * Math.PI * rRing) / Math.max(24, step)));
      const isThrough = Boolean(cfg.boreThrough);
      const z = isThrough ? Number((dz + 2).toFixed(1)) : Math.min(dz - 1, drillDepth);
      const tip = drillDia === 10 ? "L" : "P";
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        bores.push({
          x: Number((cx + Math.cos(a) * rRing).toFixed(2)),
          y: Number((cy + Math.sin(a) * rRing).toFixed(2)),
          z,
          d: drillDia,
          f: 1,
          tip,
        });
      }
    }

    // Fori orizzontali sui 4 bordi (F=2,3,4,5) - punte reali D=8 L=55 da def.tlg
    const zMid = Number((dz * 0.5).toFixed(2));
    const edgeDepth = 20;
    const edgePitch = Math.max(32, Number(cfg.edgePitch) || 64);

    if (cfg.edgeF2) {
      for (let y = ySafeMin; y <= ySafeMax; y += edgePitch) {
        bores.push({ x: 0, y: Number(y.toFixed(2)), z: edgeDepth, zThickness: zMid, depth: edgeDepth, d: 8, f: 2, tip: "P" });
      }
    }
    if (cfg.edgeF3) {
      for (let y = ySafeMin; y <= ySafeMax; y += edgePitch) {
        bores.push({ x: dx, y: Number(y.toFixed(2)), z: edgeDepth, zThickness: zMid, depth: edgeDepth, d: 8, f: 3, tip: "P" });
      }
    }
    if (cfg.edgeF4) {
      for (let x = 50; x <= dx - 50; x += edgePitch) {
        bores.push({ x: Number(x.toFixed(2)), y: 0, z: edgeDepth, zThickness: zMid, depth: edgeDepth, d: 8, f: 4, tip: "P" });
      }
    }
    if (cfg.edgeF5) {
      for (let x = 50; x <= dx - 50; x += edgePitch) {
        bores.push({ x: Number(x.toFixed(2)), y: dy, z: edgeDepth, zThickness: zMid, depth: edgeDepth, d: 8, f: 5, tip: "P" });
      }
    }

    return bores;
  }

  function createCurveEditor(canvas, onChange) {
    const ctx = canvas.getContext("2d");
    let points = [
      { v: 0.0, t: 0.15 },
      { v: 0.2, t: 0.85 },
      { v: 0.45, t: 0.2 },
      { v: 0.72, t: 0.95 },
      { v: 1.0, t: 0.15 },
    ];
    let smooth = true;
    let dragIdx = -1;

    function evalCurve(v) {
      v = Math.max(0, Math.min(1, v));
      const pts = points.slice().sort((a, b) => a.v - b.v);
      if (pts.length === 0) return 0;
      if (v <= pts[0].v) return pts[0].t;
      if (v >= pts[pts.length - 1].v) return pts[pts.length - 1].t;

      let i = 0;
      while (i < pts.length - 2 && pts[i + 1].v < v) i++;
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[Math.min(pts.length - 1, i + 1)];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const span = Math.max(1e-5, p2.v - p1.v);
      const s = (v - p1.v) / span;

      if (!smooth) return p1.t + (p2.t - p1.t) * s;
      const s2 = s * s;
      const s3 = s2 * s;
      const val =
        0.5 *
        (2 * p1.t +
          (-p0.t + p2.t) * s +
          (2 * p0.t - 5 * p1.t + 4 * p2.t - p3.t) * s2 +
          (-p0.t + 3 * p1.t - 3 * p2.t + p3.t) * s3);
      return Math.max(0, Math.min(1, val));
    }

    function draw() {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      ctx.strokeStyle = "#1e2633";
      ctx.lineWidth = 1;
      for (let g = 1; g < 4; g++) {
        const yy = (h * g) / 4;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(w, yy);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 3) {
        const t = evalCurve(x / w);
        const y = 14 + t * (h - 28);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = "rgba(224, 138, 46, 0.16)";
      ctx.fill();

      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const t = evalCurve(x / w);
        const y = 14 + t * (h - 28);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "#f3a847";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      for (let i = 0; i < points.length; i++) {
        const px = points[i].v * w;
        const py = 14 + points[i].t * (h - 28);
        ctx.beginPath();
        ctx.arc(px, py, i === dragIdx ? 7 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.strokeStyle = "#e08a2e";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.fillStyle = "#93a1b5";
      ctx.font = "10px Segoe UI";
      ctx.fillText("Superficie (Z=0)", 8, 11);
      ctx.fillText("Fondo taglio (Z Max)", 8, h - 5);
    }

    function getPos(ev) {
      const r = canvas.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / r.width) * canvas.width;
      const y = ((ev.clientY - r.top) / r.height) * canvas.height;
      return {
        v: Math.max(0, Math.min(1, x / canvas.width)),
        t: Math.max(0, Math.min(1, (y - 14) / (canvas.height - 28))),
        px: x,
        py: y,
      };
    }

    canvas.addEventListener("pointerdown", (ev) => {
      const p = getPos(ev);
      let best = -1;
      let bestD = 18;
      for (let i = 0; i < points.length; i++) {
        const dx = points[i].v * canvas.width - p.px;
        const dy = 14 + points[i].t * (canvas.height - 28) - p.py;
        const d = Math.hypot(dx, dy);
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best >= 0) {
        dragIdx = best;
        canvas.setPointerCapture(ev.pointerId);
        draw();
      }
    });

    canvas.addEventListener("pointermove", (ev) => {
      if (dragIdx < 0) return;
      const p = getPos(ev);
      if (dragIdx === 0) points[dragIdx].v = 0;
      else if (dragIdx === points.length - 1) points[dragIdx].v = 1;
      else points[dragIdx].v = Math.max(0.02, Math.min(0.98, p.v));
      points[dragIdx].t = p.t;
      draw();
      onChange();
    });

    canvas.addEventListener("pointerup", () => { dragIdx = -1; draw(); });

    canvas.addEventListener("dblclick", (ev) => {
      const p = getPos(ev);
      for (let i = 1; i < points.length - 1; i++) {
        const dx = points[i].v * canvas.width - p.px;
        const dy = 14 + points[i].t * (canvas.height - 28) - p.py;
        if (Math.hypot(dx, dy) < 14 && points.length > 3) {
          points.splice(i, 1);
          draw();
          onChange();
          return;
        }
      }
      points.push({ v: p.v, t: p.t });
      points.sort((a, b) => a.v - b.v);
      draw();
      onChange();
    });

    draw();

    return {
      draw,
      toggleSmooth() { smooth = !smooth; draw(); onChange(); return smooth; },
      reset() {
        points = [
          { v: 0.0, t: 0.1 },
          { v: 0.25, t: 0.9 },
          { v: 0.5, t: 0.25 },
          { v: 0.75, t: 0.95 },
          { v: 1.0, t: 0.1 },
        ];
        draw();
        onChange();
      },
      getFunction(zMin, zMax, waveAngle = 0) {
        const rad = (waveAngle * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        return (x, y, dx, dy) => {
          const cx = x - dx * 0.5;
          const cy = y - dy * 0.5;
          const ry = -cx * sinA + cy * cosA;
          const span = Math.max(1, Math.abs(dx * sinA) + Math.abs(dy * cosA));
          const t = evalCurve(ry / span + 0.5);
          return zMin + (zMax - zMin) * t;
        };
      },
    };
  }

  return { PRESETS, createWaveFunction, applyGougeTexture, generateDemoPortrait, generateBores, createCurveEditor };
})();
