// CyflexWave Studio - Visualizzatore 3D WebGL2 ad Alta Nitidezza
// Maschera fori 1024x1024 pixel-perfect + retroilluminazione LED + taglio progressivo lineare
window.CyflexGLViewer = (function () {
  "use strict";

  const VS_BOARD = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPos;
    layout(location = 1) in vec3 aNorm;
    layout(location = 2) in float aDepth;

    uniform mat4 uMVP;
    out vec3 vPos;
    out vec3 vNorm;
    out float vDepth;

    void main() {
      vPos = aPos;
      vNorm = aNorm;
      vDepth = aDepth;
      gl_Position = uMVP * vec4(aPos, 1.0);
    }
  `;

  const FS_BOARD = `#version 300 es
    precision highp float;
    in vec3 vPos;
    in vec3 vNorm;
    in float vDepth;

    uniform vec3 uLightDir;
    uniform vec3 uEyePos;
    uniform int uMatMode;      // 0=plywood, 1=mdf, 2=oak, 3=heat, 4=lightwood
    uniform float uDx;
    uniform float uDy;
    uniform float uDz;
    uniform float uMaxCorona;
    uniform float uClampY;
    uniform int uShowClamp;
    uniform int uHoleLook;     // 0=naturale, 1=led retroilluminato, 2=fori scuri/neri
    uniform int uDarkRoom;
    uniform vec3 uLedColor;
    uniform sampler2D uHoleTex;

    out vec4 fragColor;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    vec3 heatColor(float t) {
      vec3 c0 = vec3(0.92, 0.85, 0.65);
      vec3 c1 = vec3(0.95, 0.66, 0.20);
      vec3 c2 = vec3(0.88, 0.28, 0.14);
      vec3 c3 = vec3(0.55, 0.08, 0.35);
      if (t < 0.33) return mix(c0, c1, t / 0.33);
      if (t < 0.66) return mix(c1, c2, (t - 0.33) / 0.33);
      return mix(c2, c3, (t - 0.66) / 0.34);
    }

    void main() {
      vec3 N = normalize(vNorm);
      float bx = vPos.x + uDx * 0.5;
      float bz = uDy * 0.5 - vPos.z;
      float heightFromBottom = vPos.y;
      vec2 holeUv = vec2(clamp(bx / uDx, 0.0, 1.0), clamp(bz / uDy, 0.0, 1.0));
      vec4 hSample = texture(uHoleTex, holeUv);
      float holeMask = hSample.r;     // 0..1 normalized depth
      float holeThrough = hSample.b;  // 0..1 (>0.72 inside through-hole)
      float holeDepthMm = holeMask * uDz;

      bool isTopFace = (N.y > 0.35 && heightFromBottom > 0.35);
      bool isBottomFace = (N.y < -0.5);

      // Fori passanti reali: apri nettamente cerchi perfetti 1024px sia sopra che sotto
      if (uHoleLook != 2 && holeThrough > 0.72 && (isTopFace || isBottomFace)) {
        discard;
      }

      // Calcola inclinazione reale della parete/cono del foro per un effetto 3D nitido
      if (isTopFace && holeMask > 0.01) {
        float eps = 1.0 / 1024.0;
        float hL = texture(uHoleTex, holeUv - vec2(eps, 0.0)).r * uDz;
        float hR = texture(uHoleTex, holeUv + vec2(eps, 0.0)).r * uDz;
        float hD = texture(uHoleTex, holeUv - vec2(0.0, eps)).r * uDz;
        float hU = texture(uHoleTex, holeUv + vec2(0.0, eps)).r * uDz;
        float stepX = (uDx / 1024.0) * 2.0;
        float stepY = (uDy / 1024.0) * 2.0;
        float gradX = (hR - hL) / max(0.05, stepX);
        float gradY = (hU - hD) / max(0.05, stepY);
        // Normale verso l'interno del foro (+X / -Z nel nostro spazio board)
        N = normalize(N + vec3(gradX * 0.9, 0.0, -gradY * 0.9));
      }

      float effDepth = max(vDepth, holeDepthMm);
      float effHeight = max(0.0, heightFromBottom - holeDepthMm);

      vec3 L = normalize(uLightDir);
      vec3 V = normalize(uEyePos - vPos);
      vec3 H = normalize(L + V);

      vec3 albedo = vec3(0.75, 0.62, 0.45);
      float specStrength = 0.12;
      float shininess = 24.0;

      if (uMatMode == 0) {
        float ply = fract(effHeight / 1.85);
        float glue = smoothstep(0.0, 0.14, ply) * (1.0 - smoothstep(0.86, 1.0, ply));
        float grain = noise(vec2(bx * 0.03, bz * 0.35)) * 0.08;
        vec3 lightBirch = vec3(0.86, 0.75, 0.58) - grain;
        vec3 darkGlue = vec3(0.52, 0.39, 0.25);
        albedo = mix(darkGlue, lightBirch, glue);
        specStrength = 0.14;
      } else if (uMatMode == 1) {
        float fine = (noise(vec2(bx * 0.4, bz * 0.4)) - 0.5) * 0.04;
        albedo = vec3(0.69, 0.54, 0.38) + fine;
        specStrength = 0.06;
        shininess = 12.0;
      } else if (uMatMode == 2) {
        float ring = sin(bz * 0.22 + noise(vec2(bx * 0.015, bz * 0.09)) * 7.5);
        float g = 0.5 + 0.5 * ring;
        albedo = mix(vec3(0.49, 0.34, 0.20), vec3(0.73, 0.54, 0.35), g);
        specStrength = 0.20;
        shininess = 32.0;
      } else if (uMatMode == 4) {
        float grain = sin(bz * 0.14 + noise(vec2(bx * 0.015, bz * 0.06)) * 5.0) * 0.035;
        float fine = (noise(vec2(bx * 0.2, bz * 0.5)) - 0.5) * 0.025;
        albedo = vec3(0.93, 0.87, 0.76) + grain + fine;
        specStrength = 0.10;
        shininess = 20.0;
      } else {
        float t = clamp(effDepth / max(1.0, uMaxCorona), 0.0, 1.0);
        albedo = heatColor(t);
        specStrength = 0.15;
      }

      if (uShowClamp == 1 && bz <= uClampY && heightFromBottom > uDz - 0.25) {
        albedo = mix(albedo, vec3(0.92, 0.18, 0.18), 0.32);
      }

      // Effetto Fori Scuri / Neri: buchi nitidi color carbone/nero opaco
      if (uHoleLook == 2 && holeMask > 0.05) {
        float darkF = smoothstep(0.05, 0.32, holeMask);
        albedo = mix(albedo, vec3(0.022, 0.022, 0.026), darkF);
        specStrength *= (1.0 - darkF);
      }

      float roomAmb = uDarkRoom == 1 ? 0.05 : 0.26;
      float roomDiff = uDarkRoom == 1 ? 0.14 : 0.76;

      float diff = max(dot(N, L), 0.0);
      float rim = max(dot(N, normalize(vec3(-L.x, 0.4, -L.z))), 0.0) * (uDarkRoom == 1 ? 0.04 : 0.14);
      float ao = 1.0 - clamp(effDepth / max(1.0, uDz) * 0.34, 0.0, 0.42);
      float spec = pow(max(dot(N, H), 0.0), shininess) * specStrength * (uDarkRoom == 1 ? 0.25 : 1.0);

      vec3 col = albedo * (roomAmb * ao + roomDiff * diff + rim) + vec3(1.0, 0.96, 0.90) * spec;

      // LED Retroilluminato: bordo interno foro illuminato + bagliore su fondo sottile
      if (uHoleLook == 1 && holeMask > 0.08) {
        float remThick = max(0.0, uDz - effDepth);
        float wallRim = smoothstep(0.15, 0.75, holeMask) * 0.65;
        float thinGlow = (remThick < 2.5) ? pow(1.0 - remThick / 2.5, 2.0) * 0.65 : 0.0;
        col += uLedColor * (wallRim + thinGlow);
      }

      fragColor = vec4(col, 1.0);
    }
  `;

  const VS_LED = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPos;
    layout(location = 1) in vec2 aUv;
    uniform mat4 uMVP;
    out vec2 vUv;
    void main() {
      vUv = aUv;
      gl_Position = uMVP * vec4(aPos, 1.0);
    }
  `;

  const FS_LED = `#version 300 es
    precision highp float;
    in vec2 vUv;
    uniform vec3 uLedColor;
    out vec4 fragColor;
    void main() {
      vec2 d = abs(vUv - 0.5) * 2.0;
      float edge = smoothstep(1.0, 0.82, max(d.x, d.y));
      vec3 glow = uLedColor * (0.95 + 0.35 * edge);
      fragColor = vec4(glow, 1.0);
    }
  `;

  const VS_LINE = `#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPos;
    uniform mat4 uMVP;
    void main() {
      gl_Position = uMVP * vec4(aPos, 1.0);
    }
  `;

  const FS_LINE = `#version 300 es
    precision highp float;
    uniform vec4 uColor;
    out vec4 fragColor;
    void main() {
      fragColor = uColor;
    }
  `;

  function mat4Mul(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }
  function mat4Perspective(fovyRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovyRad * 0.5);
    const nf = 1.0 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }
  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1,
    ]);
  }

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    return p;
  }

  function createViewer(canvas, onHover) {
    const gl = canvas.getContext("webgl2", { antialias: true });
    if (!gl) throw new Error("WebGL2 non supportato dal browser.");

    const progBoard = createProgram(gl, VS_BOARD, FS_BOARD);
    const progLed = createProgram(gl, VS_LED, FS_LED);
    const progLine = createProgram(gl, VS_LINE, FS_LINE);

    const boardVao = gl.createVertexArray();
    const boardPosBuf = gl.createBuffer();
    const boardNormBuf = gl.createBuffer();
    const boardDepthBuf = gl.createBuffer();
    const boardIdxBuf = gl.createBuffer();

    const ledVao = gl.createVertexArray();
    const ledPosBuf = gl.createBuffer();
    const ledUvBuf = gl.createBuffer();

    // 1024x1024 pixel-perfect offscreen raster canvas for circular & conical holes
    const HOLE_TEX_SIZE = 1024;
    const holeCanvas = document.createElement("canvas");
    holeCanvas.width = HOLE_TEX_SIZE;
    holeCanvas.height = HOLE_TEX_SIZE;
    const holeCtx = holeCanvas.getContext("2d");
    const holeTex = gl.createTexture();

    const wireVao = gl.createVertexArray();
    const wireBuf = gl.createBuffer();
    const gridVao = gl.createVertexArray();
    const gridBuf = gl.createBuffer();
    const bladeVao = gl.createVertexArray();
    const bladeBuf = gl.createBuffer();
    const drillVao = gl.createVertexArray();
    const drillBuf = gl.createBuffer();
    const clampVao = gl.createVertexArray();
    const clampBuf = gl.createBuffer();
    const machineVao = gl.createVertexArray();
    const machineBuf = gl.createBuffer();
    const workRectVao = gl.createVertexArray();
    const workRectBuf = gl.createBuffer();
    const limitLineVao = gl.createVertexArray();
    const limitLineBuf = gl.createBuffer();
    const edgeBoresVao = gl.createVertexArray();
    const edgeBoresBuf = gl.createBuffer();

    let boardIndexCount = 0;
    let totalVertexCount = 0;
    let posDataF32 = null;
    let normDataF32 = null;
    let depthDataF32 = null;
    let lastRasterizedBoreCount = -1;

    let wireVertexCount = 0;
    let gridVertexCount = 0;
    let bladeVertexCount = 0;
    let drillVertexCount = 0;
    let clampVertexCount = 0;
    let machineVertexCount = 0;
    let workRectVertexCount = 0;
    let limitLineVertexCount = 0;
    let edgeBoresVertexCount = 0;

    let yaw = -0.50;
    let pitch = 0.62;
    let dist = 920;
    let target = [0, 10, 0];

    let matMode = 0;
    let lightAz = 35;
    let lightEl = 26;
    let showWire = false;
    let showClamp = true;
    let showBlade = true;
    let showMachineArea = true;
    let holeLook = 0;
    let darkRoom = false;
    let ledColor = [1.0, 0.84, 0.52];

    let currentSim = null;
    let bladeState = { active: false, type: "done", x: 0, y: 0, z: 0, dia: 120, thick: 3.2 };

    function setLineVao(vao, buf, pts) {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      return pts.length / 3;
    }

    /**
     * Disegna esattamente `count` fori F=1 con cerchi perfetti 1024x1024 (niente triangoli poligonali!)
     */
    function rasterizeHoles(sim, count) {
      const f1 = sim.f1Bores || [];
      const limit = Math.min(f1.length, count === undefined ? f1.length : count);
      const { dx, dy, dz } = sim;

      holeCtx.globalCompositeOperation = "source-over";
      holeCtx.clearRect(0, 0, HOLE_TEX_SIZE, HOLE_TEX_SIZE);

      const sx = HOLE_TEX_SIZE / Math.max(1, dx);
      const sy = HOLE_TEX_SIZE / Math.max(1, dy);

      // Usa lighter/lighten per combinare correttamente fori sovrapposti
      holeCtx.globalCompositeOperation = "lighten";

      for (let i = 0; i < limit; i++) {
        const b = f1[i];
        const isThrough = b.z >= dz - 0.1;
        const isConical = !isThrough && b.tip === "L";
        const radMm = isConical
          ? Math.min(b.d * 0.5, Math.max(0.9, b.z * 0.65))
          : b.d * 0.5;
        const dByte = isThrough ? 255 : Math.min(254, Math.max(12, Math.round((b.z / dz) * 255)));
        const tByte = isThrough ? 255 : 0;

        holeCtx.save();
        holeCtx.translate(b.x * sx, b.y * sy);
        holeCtx.scale(sx, sy);

        const grad = holeCtx.createRadialGradient(0, 0, 0, 0, 0, radMm);
        if (isConical) {
          grad.addColorStop(0.0, `rgb(${dByte}, 255, 0)`);
          grad.addColorStop(0.7, `rgb(${Math.round(dByte * 0.45)}, 140, 0)`);
          grad.addColorStop(1.0, `rgb(0, 0, 0)`);
        } else {
          // Cilindro netto con smusso parete ultra-fine sul bordo esterno
          grad.addColorStop(0.0, `rgb(${dByte}, 255, ${tByte})`);
          grad.addColorStop(0.84, `rgb(${dByte}, 255, ${tByte})`);
          grad.addColorStop(0.94, `rgb(${Math.round(dByte * 0.7)}, 180, ${tByte})`);
          grad.addColorStop(1.0, `rgb(0, 0, 0)`);
        }
        holeCtx.fillStyle = grad;
        holeCtx.beginPath();
        holeCtx.arc(0, 0, radMm, 0, Math.PI * 2);
        holeCtx.fill();
        holeCtx.restore();
      }
      holeCtx.globalCompositeOperation = "source-over";

      gl.bindTexture(gl.TEXTURE_2D, holeTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, holeCanvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      lastRasterizedBoreCount = limit;
    }

    function fillTopAndWallVertices(sim, grid) {
      const { nx, ny, dx, dy, dz } = sim;
      const cellDx = dx / (nx - 1);
      const cellDy = dy / (ny - 1);

      let pOff = 0, dOff = 0;
      for (let iy = 0; iy < ny; iy++) {
        const wz = dy * 0.5 - iy * cellDy;
        for (let ix = 0; ix < nx; ix++) {
          const wx = ix * cellDx - dx * 0.5;
          const d = grid[iy * nx + ix];
          const wy = Math.max(0.0, dz - d);
          posDataF32[pOff] = wx;
          posDataF32[pOff + 1] = wy;
          posDataF32[pOff + 2] = wz;
          depthDataF32[dOff] = d;

          const dL = grid[iy * nx + Math.max(0, ix - 1)];
          const dR = grid[iy * nx + Math.min(nx - 1, ix + 1)];
          const dD = grid[Math.max(0, iy - 1) * nx + ix];
          const dU = grid[Math.min(ny - 1, iy + 1) * nx + ix];
          const hx = ((dz - dR) - (dz - dL)) / (2 * cellDx);
          const hz = ((dz - dU) - (dz - dD)) / (2 * cellDy);
          let nX = -hx, nY = 1.0, nZ = hz;
          const l = Math.hypot(nX, nY, nZ) || 1;
          normDataF32[pOff] = nX / l;
          normDataF32[pOff + 1] = nY / l;
          normDataF32[pOff + 2] = nZ / l;

          pOff += 3;
          dOff++;
        }
      }

      function fillWall(count, getSample, nX, nY, nZ) {
        for (let i = 0; i < count; i++) {
          const s = getSample(i);
          posDataF32[pOff] = s.wx;
          posDataF32[pOff + 1] = s.topY;
          posDataF32[pOff + 2] = s.wz;
          normDataF32[pOff] = nX;
          normDataF32[pOff + 1] = nY;
          normDataF32[pOff + 2] = nZ;
          depthDataF32[dOff] = s.d;
          pOff += 3;
          dOff++;

          posDataF32[pOff] = s.wx;
          posDataF32[pOff + 1] = 0;
          posDataF32[pOff + 2] = s.wz;
          normDataF32[pOff] = nX;
          normDataF32[pOff + 1] = nY;
          normDataF32[pOff + 2] = nZ;
          depthDataF32[dOff] = 0;
          pOff += 3;
          dOff++;
        }
      }

      fillWall(nx, (ix) => {
        const d = grid[ix];
        return { wx: ix * cellDx - dx * 0.5, wz: dy * 0.5, topY: Math.max(0, dz - d), d };
      }, 0, 0, 1);
      fillWall(nx, (ix) => {
        const d = grid[(ny - 1) * nx + ix];
        return { wx: ix * cellDx - dx * 0.5, wz: -dy * 0.5, topY: Math.max(0, dz - d), d };
      }, 0, 0, -1);
      fillWall(ny, (iy) => {
        const d = grid[iy * nx];
        return { wx: -dx * 0.5, wz: dy * 0.5 - iy * cellDy, topY: Math.max(0, dz - d), d };
      }, -1, 0, 0);
      fillWall(ny, (iy) => {
        const d = grid[iy * nx + (nx - 1)];
        return { wx: dx * 0.5, wz: dy * 0.5 - iy * cellDy, topY: Math.max(0, dz - d), d };
      }, 1, 0, 0);
    }

    function updateProgressiveGrid(sim, grid, doneBoresCount) {
      if (!currentSim || !posDataF32) return;
      fillTopAndWallVertices(sim, grid);
      gl.bindBuffer(gl.ARRAY_BUFFER, boardPosBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, posDataF32);
      gl.bindBuffer(gl.ARRAY_BUFFER, boardNormBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, normDataF32);
      gl.bindBuffer(gl.ARRAY_BUFFER, boardDepthBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, depthDataF32);
      if (doneBoresCount !== undefined && doneBoresCount !== lastRasterizedBoreCount) {
        rasterizeHoles(sim, doneBoresCount);
      }
    }

    function buildLedPlane(dx, dy) {
      const hx = Math.max(40, dx * 0.5 - 12);
      const hz = Math.max(40, dy * 0.5 - 12);
      const ly = -5.5;
      const verts = new Float32Array([
        -hx,ly,-hz,  hx,ly,-hz,  -hx,ly,hz,
         hx,ly,-hz,  hx,ly,hz,   -hx,ly,hz,
      ]);
      const uvs = new Float32Array([0,0, 1,0, 0,1, 1,0, 1,1, 0,1]);
      gl.bindVertexArray(ledVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, ledPosBuf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, ledUvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    }

    function buildGrid(dx, dy) {
      const verts = [];
      const halfX = Math.ceil((Math.max(dx, 1300) * 0.7) / 50) * 50;
      const halfZ = Math.ceil((Math.max(dy, 950) * 0.75) / 50) * 50;
      for (let x = -halfX; x <= halfX; x += 50) verts.push(x, -8.5, -halfZ, x, -8.5, halfZ);
      for (let z = -halfZ; z <= halfZ; z += 50) verts.push(-halfX, -8.5, z, halfX, -8.5, z);
      gridVertexCount = setLineVao(gridVao, gridBuf, verts);
    }

    function buildMachineEnvelope(sim) {
      const { dx, dy, dz, x0, x1, usableYMin, usableYMax } = sim;
      const hx = dx * 0.5, hz = dy * 0.5;
      const maxY = CyflexSim.MACHINE_SPEC.maxYAxis;
      const bedLenX = Math.max(1250, dx + 80);

      const bedPts = [];
      const bx0 = -hx - 40, bx1 = bx0 + bedLenX;
      const bz0 = hz, bz1 = hz - maxY;
      bedPts.push(
        bx0,-7.5,bz0, bx1,-7.5,bz0,  bx1,-7.5,bz0, bx1,-7.5,bz1,
        bx1,-7.5,bz1, bx0,-7.5,bz1,  bx0,-7.5,bz1, bx0,-7.5,bz0
      );
      for (let sx = bx0 + 80; sx < bx1; sx += 80) bedPts.push(sx, -7.5, bz0, sx, -7.5, bz1);
      machineVertexCount = setLineVao(machineVao, machineBuf, bedPts);

      const limPts = [
        -hx - 30, 0.2, hz,    -hx + bedLenX - 40, 0.2, hz,
        -hx, 0.2, hz + 30,    -hx, 0.2, bz1,
        bx0, 0.2, bz1,        bx1, 0.2, bz1,
      ];
      limitLineVertexCount = setLineVao(limitLineVao, limitLineBuf, limPts);

      const wx0 = x0 - hx, wx1 = x1 - hx;
      const wy0 = hz - usableYMin, wy1 = hz - usableYMax;
      const ry = dz + 0.5;
      const wPts = wy1 < wy0 ? [
        wx0,ry,wy0, wx1,ry,wy0,  wx1,ry,wy0, wx1,ry,wy1,
        wx1,ry,wy1, wx0,ry,wy1,  wx0,ry,wy1, wx0,ry,wy0,
      ] : [];
      workRectVertexCount = setLineVao(workRectVao, workRectBuf, wPts);
    }

    function buildEdgeBoresLines(sim) {
      const { dx, dy, dz, bores } = sim;
      const hx = dx * 0.5, hz = dy * 0.5;
      const pts = [];
      for (const b of bores) {
        if (b.f === 1) continue;
        const r = b.d * 0.5, cy = dz - b.zThickness, depth = b.depth || 20, segs = 12;
        if (b.f === 2 || b.f === 3) {
          const ex = b.f === 2 ? -hx - 0.5 : hx + 0.5, dir = b.f === 2 ? 1 : -1, cz = hz - b.y;
          for (let i = 0; i < segs; i++) {
            const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
            pts.push(ex, cy + Math.sin(a0) * r, cz + Math.cos(a0) * r, ex, cy + Math.sin(a1) * r, cz + Math.cos(a1) * r);
          }
          pts.push(ex, cy, cz, ex + dir * depth, cy, cz);
        } else {
          const ez = b.f === 4 ? hz + 0.5 : -hz - 0.5, dir = b.f === 4 ? -1 : 1, cx = b.x - hx;
          for (let i = 0; i < segs; i++) {
            const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
            pts.push(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, ez, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, ez);
          }
          pts.push(cx, cy, ez, cx, cy, ez + dir * depth);
        }
      }
      edgeBoresVertexCount = setLineVao(edgeBoresVao, edgeBoresBuf, pts);
    }

    function buildBladeAndDrillGeometry(dia, thick) {
      const r = dia * 0.5, hw = thick * 0.5, segs = 48;
      const verts = [];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r;
        const x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r;
        verts.push(0,0,hw, x0,y0,hw, x1,y1,hw);
        verts.push(0,0,-hw, x1,y1,-hw, x0,y0,-hw);
        verts.push(x0,y0,hw, x0,y0,-hw, x1,y1,hw);
        verts.push(x1,y1,hw, x0,y0,-hw, x1,y1,-hw);
      }
      bladeVertexCount = setLineVao(bladeVao, bladeBuf, verts);

      // Punta verticale stilizzata (cilindro + punta conica verso Y=0)
      const dr = 5.0, dh = 55;
      const dVerts = [];
      for (let i = 0; i < 16; i++) {
        const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 1) / 16) * Math.PI * 2;
        const x0 = Math.cos(a0) * dr, z0 = Math.sin(a0) * dr;
        const x1 = Math.cos(a1) * dr, z1 = Math.sin(a1) * dr;
        dVerts.push(0,0,0, x0,10,z0, x1,10,z1);
        dVerts.push(x0,10,z0, x0,dh,z0, x1,10,z1);
        dVerts.push(x1,10,z1, x0,dh,z0, x1,dh,z1);
      }
      drillVertexCount = setLineVao(drillVao, drillBuf, dVerts);
    }

    function buildClampLines(dx, dy, dz, clampY) {
      const x0 = -153 * 0.5, x1 = 153 * 0.5;
      const z0 = dy * 0.5, z1 = dy * 0.5 - clampY;
      const y0 = dz, y1 = dz + 28;
      const pts = [
        x0,y0,z0, x1,y0,z0,  x1,y0,z0, x1,y0,z1,  x1,y0,z1, x0,y0,z1,  x0,y0,z1, x0,y0,z0,
        x0,y1,z0, x1,y1,z0,  x1,y1,z0, x1,y1,z1,  x1,y1,z1, x0,y1,z1,  x0,y1,z1, x0,y1,z0,
        x0,y0,z0, x0,y1,z0,  x1,y0,z0, x1,y1,z0,  x1,y0,z1, x1,y1,z1,  x0,y0,z1, x0,y1,z1,
      ];
      clampVertexCount = setLineVao(clampVao, clampBuf, pts);
    }

    function updateMesh(sim) {
      currentSim = sim;
      const { nx, ny, dx, dy } = sim;
      const topCount = nx * ny;
      const wallVerts = (nx * 2) * 2 + (ny * 2) * 2;
      totalVertexCount = topCount + wallVerts + 4;

      if (!posDataF32 || posDataF32.length !== totalVertexCount * 3) {
        posDataF32 = new Float32Array(totalVertexCount * 3);
        normDataF32 = new Float32Array(totalVertexCount * 3);
        depthDataF32 = new Float32Array(totalVertexCount);
      }

      fillTopAndWallVertices(sim, sim.depthGrid);

      const botStart = topCount + wallVerts;
      const hx = dx * 0.5, hz = dy * 0.5;
      const botCoords = [-hx,0,-hz, hx,0,-hz, -hx,0,hz, hx,0,hz];
      for (let k = 0; k < 4; k++) {
        posDataF32[(botStart + k) * 3] = botCoords[k * 3];
        posDataF32[(botStart + k) * 3 + 1] = botCoords[k * 3 + 1];
        posDataF32[(botStart + k) * 3 + 2] = botCoords[k * 3 + 2];
        normDataF32[(botStart + k) * 3] = 0;
        normDataF32[(botStart + k) * 3 + 1] = -1;
        normDataF32[(botStart + k) * 3 + 2] = 0;
        depthDataF32[botStart + k] = 0;
      }

      const idx = [];
      for (let iy = 0; iy < ny - 1; iy++) {
        for (let ix = 0; ix < nx - 1; ix++) {
          const a = iy * nx + ix, b = a + 1, c = (iy + 1) * nx + ix, d = c + 1;
          idx.push(a, b, c, b, d, c);
        }
      }
      function pushWallIdx(base, count, flip) {
        for (let i = 0; i < count - 1; i++) {
          const t0 = base + i * 2, b0 = t0 + 1, t1 = t0 + 2, b1 = t0 + 3;
          if (flip) idx.push(t0, t1, b0, b0, t1, b1);
          else idx.push(t0, b0, t1, b0, b1, t1);
        }
      }
      let wBase = topCount;
      pushWallIdx(wBase, nx, false); wBase += nx * 2;
      pushWallIdx(wBase, nx, true);  wBase += nx * 2;
      pushWallIdx(wBase, ny, true);  wBase += ny * 2;
      pushWallIdx(wBase, ny, false);
      idx.push(botStart, botStart + 1, botStart + 2, botStart + 1, botStart + 3, botStart + 2);

      gl.bindVertexArray(boardVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, boardPosBuf);
      gl.bufferData(gl.ARRAY_BUFFER, posDataF32, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, boardNormBuf);
      gl.bufferData(gl.ARRAY_BUFFER, normDataF32, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, boardDepthBuf);
      gl.bufferData(gl.ARRAY_BUFFER, depthDataF32, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, boardIdxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.DYNAMIC_DRAW);
      boardIndexCount = idx.length;

      rasterizeHoles(sim, (sim.f1Bores || []).length);
      buildLedPlane(dx, dy);

      const wirePts = [];
      for (const p of sim.passes) {
        if (!p.isFinalZ) continue;
        const wz = dy * 0.5 - p.y;
        for (let i = 0; i < p.points.length - 1; i++) {
          const a = p.points[i], b = p.points[i + 1];
          wirePts.push(a.x - dx * 0.5, sim.dz - a.z + 0.35, wz);
          wirePts.push(b.x - dx * 0.5, sim.dz - b.z + 0.35, wz);
        }
      }
      wireVertexCount = setLineVao(wireVao, wireBuf, wirePts);

      buildGrid(dx, dy);
      buildMachineEnvelope(sim);
      buildEdgeBoresLines(sim);
      buildBladeAndDrillGeometry(sim.bladeDia, sim.bladeThick);
      buildClampLines(dx, dy, sim.dz, sim.clampKeepoutY);
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    function getEye() {
      const cy = Math.cos(pitch);
      return [
        target[0] + dist * cy * Math.sin(yaw),
        target[1] + dist * Math.sin(pitch),
        target[2] + dist * cy * Math.cos(yaw),
      ];
    }

    function drawLineBatch(vao, count, mvp, r, g, b, a) {
      if (count <= 0) return;
      gl.useProgram(progLine);
      gl.uniformMatrix4fv(gl.getUniformLocation(progLine, "uMVP"), false, mvp);
      gl.uniform4f(gl.getUniformLocation(progLine, "uColor"), r, g, b, a);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.LINES, 0, count);
    }

    function render() {
      resize();
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (darkRoom) gl.clearColor(0.012, 0.014, 0.022, 1.0);
      else gl.clearColor(0.055, 0.070, 0.092, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);

      if (!currentSim || boardIndexCount === 0) return;

      const aspect = canvas.width / Math.max(1, canvas.height);
      const proj = mat4Perspective((42 * Math.PI) / 180, aspect, 5, 12000);
      const eye = getEye();
      const view = mat4LookAt(eye, target, [0, 1, 0]);
      const mvp = mat4Mul(proj, view);

      drawLineBatch(gridVao, gridVertexCount, mvp, darkRoom ? 0.05 : 0.13, darkRoom ? 0.06 : 0.17, darkRoom ? 0.09 : 0.23, 1.0);

      if (showMachineArea && !darkRoom) {
        drawLineBatch(machineVao, machineVertexCount, mvp, 0.24, 0.38, 0.55, 1.0);
        drawLineBatch(limitLineVao, limitLineVertexCount, mvp, 0.96, 0.72, 0.20, 1.0);
      }

      if (holeLook === 1) {
        gl.useProgram(progLed);
        gl.uniformMatrix4fv(gl.getUniformLocation(progLed, "uMVP"), false, mvp);
        gl.uniform3fv(gl.getUniformLocation(progLed, "uLedColor"), ledColor);
        gl.bindVertexArray(ledVao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      const az = (lightAz * Math.PI) / 180;
      const el = (lightEl * Math.PI) / 180;
      const lDir = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];

      gl.useProgram(progBoard);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, holeTex);
      gl.uniform1i(gl.getUniformLocation(progBoard, "uHoleTex"), 0);
      gl.uniformMatrix4fv(gl.getUniformLocation(progBoard, "uMVP"), false, mvp);
      gl.uniform3fv(gl.getUniformLocation(progBoard, "uLightDir"), lDir);
      gl.uniform3fv(gl.getUniformLocation(progBoard, "uEyePos"), eye);
      gl.uniform1i(gl.getUniformLocation(progBoard, "uMatMode"), matMode);
      gl.uniform1f(gl.getUniformLocation(progBoard, "uDx"), currentSim.dx);
      gl.uniform1f(gl.getUniformLocation(progBoard, "uDy"), currentSim.dy);
      gl.uniform1f(gl.getUniformLocation(progBoard, "uDz"), currentSim.dz);
      gl.uniform1f(gl.getUniformLocation(progBoard, "uMaxCorona"), currentSim.maxCorona);
      gl.uniform1f(gl.getUniformLocation(progBoard, "uClampY"), currentSim.clampKeepoutY);
      gl.uniform1i(gl.getUniformLocation(progBoard, "uShowClamp"), showClamp ? 1 : 0);
      gl.uniform1i(gl.getUniformLocation(progBoard, "uHoleLook"), holeLook);
      gl.uniform1i(gl.getUniformLocation(progBoard, "uDarkRoom"), darkRoom ? 1 : 0);
      gl.uniform3fv(gl.getUniformLocation(progBoard, "uLedColor"), ledColor);

      gl.bindVertexArray(boardVao);
      gl.drawElements(gl.TRIANGLES, boardIndexCount, gl.UNSIGNED_INT, 0);

      if (showMachineArea && !darkRoom) {
        drawLineBatch(workRectVao, workRectVertexCount, mvp, 0.22, 0.88, 0.52, 1.0);
      }

      drawLineBatch(edgeBoresVao, edgeBoresVertexCount, mvp, 0.20, 0.85, 0.98, 1.0);

      if (showWire) {
        drawLineBatch(wireVao, wireVertexCount, mvp, 0.22, 0.82, 0.95, 0.85);
      }

      if (showClamp && currentSim.clampKeepoutY > 0 && !darkRoom) {
        drawLineBatch(clampVao, clampVertexCount, mvp, 0.96, 0.25, 0.25, 0.95);
      }

      // Mostra il disco 120mm solo per passate lama; usa punta verticale se stiamo simulando fori
      if (showBlade && bladeState.active && !darkRoom) {
        const bx = bladeState.x - currentSim.dx * 0.5;
        const bz = currentSim.dy * 0.5 - bladeState.y;
        if (bladeState.isDrill) {
          const by = currentSim.dz - bladeState.z;
          const trans = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, bx,by,bz,1]);
          gl.useProgram(progLine);
          gl.uniformMatrix4fv(gl.getUniformLocation(progLine, "uMVP"), false, mat4Mul(mvp, trans));
          gl.uniform4f(gl.getUniformLocation(progLine, "uColor"), 0.25, 0.85, 0.98, 0.95);
          gl.bindVertexArray(drillVao);
          gl.drawArrays(gl.TRIANGLES, 0, drillVertexCount);
        } else if (bladeState.hasSaw && bladeVertexCount > 0) {
          const by = currentSim.dz - bladeState.z + bladeState.dia * 0.5;
          const trans = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, bx,by,bz,1]);
          gl.useProgram(progLine);
          gl.uniformMatrix4fv(gl.getUniformLocation(progLine, "uMVP"), false, mat4Mul(mvp, trans));
          gl.uniform4f(gl.getUniformLocation(progLine, "uColor"), 0.98, 0.58, 0.14, 0.92);
          gl.bindVertexArray(bladeVao);
          gl.drawArrays(gl.TRIANGLES, 0, bladeVertexCount);
        }
      }
    }

    let dragging = false;
    let panMode = false;
    let lastX = 0, lastY = 0;

    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (e) => {
      dragging = true;
      panMode = e.button === 2 || e.shiftKey;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener("pointermove", (e) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (panMode) {
          const s = dist * 0.0014;
          const rx = Math.cos(yaw), rz = -Math.sin(yaw);
          target[0] -= dx * rx * s;
          target[2] -= dx * rz * s;
          target[1] += dy * s;
        } else {
          yaw -= dx * 0.007;
          pitch = Math.max(0.06, Math.min(1.52, pitch + dy * 0.007));
        }
        render();
      } else if (onHover && currentSim) {
        onHover(e);
      }
    });

    canvas.addEventListener("pointerup", () => { dragging = false; });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      dist = Math.max(180, Math.min(4500, dist * (e.deltaY > 0 ? 1.1 : 0.9)));
      render();
    }, { passive: false });

    function setCameraPreset(preset) {
      target = [0, (currentSim ? currentSim.dz : 20) * 0.4, 0];
      const baseDist = currentSim ? Math.max(currentSim.dx, currentSim.dy) * 1.25 : 920;
      if (preset === "iso") { yaw = -0.50; pitch = 0.62; dist = baseDist; }
      else if (preset === "top") { yaw = 0.0; pitch = 1.51; dist = baseDist * 1.15; }
      else if (preset === "front") { yaw = 0.0; pitch = 0.16; dist = baseDist * 0.95; }
      else if (preset === "side") { yaw = Math.PI * 0.5; pitch = 0.14; dist = baseDist * 0.85; }
      else if (preset === "machine") {
        target = [0, 0, 180];
        yaw = -0.52;
        pitch = 0.62;
        dist = 1550;
      }
      render();
    }

    return {
      updateMesh,
      updateProgressiveGrid,
      render,
      setCameraPreset,
      setMaterial(modeStr) {
        matMode =
          modeStr === "plywood" ? 0
          : modeStr === "mdf" ? 1
          : modeStr === "oak" ? 2
          : modeStr === "lightwood" ? 4
          : 3;
        render();
      },
      setLight(az, el) { lightAz = az; lightEl = el; render(); },
      setOptions({ wire, clamp, blade, machineArea, holeLook: hl, dark, ledRgb }) {
        if (wire !== undefined) showWire = wire;
        if (clamp !== undefined) showClamp = clamp;
        if (blade !== undefined) showBlade = blade;
        if (machineArea !== undefined) showMachineArea = machineArea;
        if (hl !== undefined) holeLook = hl;
        if (dark !== undefined) darkRoom = dark;
        if (ledRgb !== undefined) ledColor = ledRgb;
        render();
      },
      setBladePose(state) { bladeState = state; render(); },
    };
  }

  return { createViewer };
})();
