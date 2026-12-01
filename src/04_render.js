/* ================= RENDERER: lights, sun, weather, night, characters, comic post-process ================= */
const R = (() => {
  let renderer, scene, camera, sun, hemi, amb, colorRT, normRT, postScene, postCam, postMat, normalMat;
  let winMat, lampMat, shaftMesh, shaftMat, poolMat, streetMat, flashMat, flashMesh, ring, hoverRing, puffs, puffMat, dirtPool = [], labelMeshes = [];
  const upMeshes = {};
  const cam = { tx: 17.5, tz: 12.2, viewH: 27, follow: null };
  const CAM_DIR = new THREE.Vector3(1, 0.92, 1).normalize();
  const RIGHT = new THREE.Vector3(1, 0, -1).normalize(), FWD = new THREE.Vector3(-1, 0, -1).normalize();
  const SIN_EL = CAM_DIR.y;
  let ssCur = 1, W = 1, H = 1, dpr = 1, slowFrames = 0, frameN = 0, time = 0;
  const sunDir = new THREE.Vector3(1, -0.5, 0.3).normalize();
  let sunI = 1, lampOn = 0, overcast = 0, nightK = 0;
  const tmpV = new THREE.Vector3();

  /* Quality presets. The old build rendered every frame at up to 2x supersampling with a 4096 shadow map and no frame cap,
     which is what cooked weaker video cards. Now: capped pixel budget, throttled shadows, cheaper post on the lower presets. */
  const QUAL = [
    { name: 'Экономная', dprMax: 1,   scale: 0.8, ss: 1,   shadow: 1024, shadowEvery: 3, samples: 1, glow: 0, maxPx: 1.3e6, parts: 140 },
    { name: 'Средняя',   dprMax: 1.5, scale: 1,   ss: 1,   shadow: 2048, shadowEvery: 2, samples: 2, glow: 4, maxPx: 3.0e6, parts: 300 },
    { name: 'Красивая',  dprMax: 2,   scale: 1,   ss: 1.5, shadow: 4096, shadowEvery: 1, samples: 4, glow: 8, maxPx: 6.5e6, parts: 460 },
  ];
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage may be blocked */ } } };
  const saved = store.get('kontora.gfx') || {};
  let quality = saved.q === 0 || saved.q === 1 || saved.q === 2 ? saved.q : 1, fpsCap = saved.fps === 30 || saved.fps === 0 ? saved.fps : 60, autoQ = saved.q == null;
  const saveGfx = () => store.set('kontora.gfx', { q: quality, fps: fpsCap });

  const VC = new THREE.MeshLambertMaterial({ vertexColors: true });
  const VCB = new THREE.MeshBasicMaterial({ vertexColors: true });
  const FACE_M = new THREE.MeshBasicMaterial({ color: 0x17131d, side: THREE.DoubleSide });

  function init(canvas) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: quality === 0 ? 'low-power' : 'default' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 1);
    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 260);
    amb = new THREE.AmbientLight(0xffffff, 0.5); scene.add(amb);
    hemi = new THREE.HemisphereLight(0xdfe6ff, 0x4a3f55, 0.5); hemi.position.set(0.55, 1, 0.35); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff0d8, 2.2); sun.castShadow = true;
    sun.shadow.camera.left = -27; sun.shadow.camera.right = 27; sun.shadow.camera.top = 27; sun.shadow.camera.bottom = -27; sun.shadow.camera.near = 5; sun.shadow.camera.far = 160;
    sun.shadow.mapSize.set(QUAL[quality].shadow, QUAL[quality].shadow); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025;
    sun.target.position.set(20, 0, 12); scene.add(sun); scene.add(sun.target);

    /* persistent materials; the office itself is (re)built by rebuild() for the current World layout */
    winMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8 }); lampMat = new THREE.MeshBasicMaterial({ color: 0x4a4458 });
    roofMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    snowMat = new THREE.MeshBasicMaterial({ color: 0xf2f6fb, transparent: true, opacity: 0, depthWrite: false });
    makeFxMaterials(); buildDecals(); buildPuffs(); buildWeather(); rebuild();

    /* render targets + post */
    colorRT = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });
    normRT = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat });
    normRT.depthTexture = new THREE.DepthTexture(4, 4); normRT.depthTexture.type = THREE.UnsignedIntType;
    normalMat = new THREE.MeshNormalMaterial();
    postScene = new THREE.Scene(); postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    postMat = new THREE.ShaderMaterial({
      defines: { SAMPLES: QUAL[quality].samples, GLOW: QUAL[quality].glow },
      uniforms: { tColor: { value: colorRT.texture }, tNormal: { value: normRT.texture }, tDepth: { value: normRT.depthTexture }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uSS: { value: 1 },
        uTime: { value: 0 }, uAccent: { value: new THREE.Color(0xffd60a) }, uBgA: { value: new THREE.Color(0x15121c) }, uBgB: { value: new THREE.Color(0x2a1d3a) }, uGrade: { value: new THREE.Color(1, 1, 1) }, uDark: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: POST_FRAG, depthTest: false, depthWrite: false,
    });
    postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
    resize(); setTime(DAY_START);
  }

  const POST_FRAG = `
    precision highp float;
    uniform sampler2D tColor, tNormal, tDepth; uniform vec2 uRes; uniform float uPx, uTime, uDark, uSS; uniform vec3 uAccent, uBgA, uBgB, uGrade;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float dots(vec2 fc, float size, float r){ vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * fc / size; return smoothstep(r, r - 0.12, length(fract(g) - 0.5)); }
    vec3 backdrop(vec2 uv){
      vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y);
      float d = p.x * 0.55 + p.y;
      vec3 c = mix(uBgA, uBgB, smoothstep(0.2, 1.9, d));
      float band = p.y - p.x * 0.42;                                   // slanted bands
      float t = uTime * 0.01;
      float s1 = smoothstep(0.012, 0.0, abs(band - 0.52 - t * 0.2) - 0.07);
      float s2 = smoothstep(0.01, 0.0, abs(band + 0.33) - 0.018);
      float s3 = smoothstep(0.01, 0.0, abs(band + 0.41) - 0.006);
      c = mix(c, uAccent, s1 * 0.92);
      c = mix(c, uAccent, (s2 + s3) * 0.55);
      float fade = smoothstep(0.75, -0.25, band + 0.1);
      float dt = dots(gl_FragCoord.xy, 13.0 * uPx, 0.08 + 0.36 * fade);
      c = mix(c, mix(uBgB * 1.9 + 0.04, uAccent, 0.18), dt * 0.55 * (1.0 - s1));
      c = mix(c, vec3(0.05, 0.04, 0.08), s1 * dots(gl_FragCoord.xy + 40.0, 9.0 * uPx, 0.34 * smoothstep(0.0, 1.6, p.x)));
      return c;
    }
    void main(){
      vec2 px = 1.0 / uRes;
      vec3 col = vec3(0.0); float edge = 0.0, bgm = 0.0;
      for (int i = 0; i < SAMPLES; i++) {
        #if SAMPLES == 1
        vec2 o = vec2(0.0);
        #elif SAMPLES == 2
        vec2 o = (float(i) - 0.5) * px * uSS * 0.5;
        #else
        vec2 o = (vec2(mod(float(i), 2.0), floor(float(i) / 2.0)) - 0.5) * px * uSS * 0.5;
        #endif
        vec2 uv = vUv + o;
        float d = texture2D(tDepth, uv).x;
        vec2 e = px * uSS * uPx * 0.6;
        float dn = texture2D(tDepth, uv + vec2(0.0, e.y)).x, ds = texture2D(tDepth, uv - vec2(0.0, e.y)).x, de = texture2D(tDepth, uv + vec2(e.x, 0.0)).x, dw = texture2D(tDepth, uv - vec2(e.x, 0.0)).x;
        float lap = abs(dn + ds + de + dw - 4.0 * d);
        float ed = smoothstep(0.0006, 0.0016, lap);
        vec3 n = texture2D(tNormal, uv).xyz;
        float nd = max(max(length(n - texture2D(tNormal, uv + vec2(0.0, e.y)).xyz), length(n - texture2D(tNormal, uv - vec2(0.0, e.y)).xyz)),
                       max(length(n - texture2D(tNormal, uv + vec2(e.x, 0.0)).xyz), length(n - texture2D(tNormal, uv - vec2(e.x, 0.0)).xyz)));
        float en = smoothstep(0.32, 0.6, nd);
        float isBg = step(0.99999, d);
        edge += max(ed, en * (1.0 - isBg));
        bgm += isBg;
        col += texture2D(tColor, uv).rgb;
      }
      col /= float(SAMPLES); edge /= float(SAMPLES); bgm /= float(SAMPLES);
      #if GLOW > 0
      // soft glow around sunlit patches and lamps
      vec3 glow = vec3(0.0);
      for (int i = 0; i < GLOW; i++) { float a = float(i) * 6.2832 / float(GLOW); vec2 o = vec2(cos(a), sin(a)) * px * 8.0 * uSS * uPx; glow += max(texture2D(tColor, vUv + o).rgb - 0.92, 0.0) + 0.5 * max(texture2D(tColor, vUv + o * 2.2).rgb - 0.92, 0.0); }
      col += glow * 0.88 / float(GLOW);
      #endif
      // filmic shoulder
      vec3 x = max(col - 0.72, 0.0) / 0.28; col = min(col, 0.72) + 0.28 * (1.0 - exp(-x));
      col *= uGrade;
      // halftone in the dark tones
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float ht = dots(gl_FragCoord.xy, 5.0 * uPx, clamp((0.34 - lum) * 1.7, 0.0, 0.46));
      col *= 1.0 - 0.3 * ht;
      col = mix(col, col * vec3(0.72, 0.7, 0.9), uDark * 0.5);
      // ink outline
      col = mix(col, vec3(0.055, 0.043, 0.078), clamp(edge * 1.15, 0.0, 1.0) * 0.92);
      vec3 bg = backdrop(vUv);
      col = mix(col, bg, bgm * (1.0 - clamp(edge * 1.2, 0.0, 1.0)));
      // vignette + grain
      vec2 q = vUv - 0.5; col *= 1.0 - dot(q, q) * 0.55;
      col += (hash(gl_FragCoord.xy + uTime) - 0.5) * 0.018;
      gl_FragColor = vec4(col, 1.0);
    }`;

  /* ---------- light shafts from windows ---------- */
  let shaftPos, shaftFade, shaftWins = [], roofMat, snowMat, worldObjs = [];
  const POOL_G = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function makeFxMaterials() {
    shaftMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(1, 0.9, 0.7) }, uK: { value: 0.1 } },
      vertexShader: 'attribute vec2 fade; varying vec2 vF; void main(){ vF = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uK; varying vec2 vF; void main(){ float a = pow(1.0 - vF.x, 1.4) * vF.y * uK; gl_FragColor = vec4(uColor * a, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const pool = (r, g, b) => new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(r, g, b) }, uK: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uK; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; float a = pow(max(1.0 - r, 0.0), 1.7) * uK; gl_FragColor = vec4(uColor * a, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    poolMat = pool(1.0, 0.78, 0.46); streetMat = pool(1.0, 0.8, 0.5); flashMat = pool(1.0, 0.95, 0.75);
  }
  /* Builds every mesh that depends on the office layout. Safe to call again after World.load() or a season change. */
  let doors = [], screens = [], screenMesh = null, screenCol = null, stickMesh = null, stickSig = '', clutter = [], brokenSpots = {}, bld = null;
  function rebuild(keepCam) {
    for (const o of worldObjs) { scene.remove(o); if (o.geometry && o.geometry !== POOL_G && !o.userData.shared) o.geometry.dispose(); if (o.userData.tex) { o.userData.tex.dispose(); o.material.dispose(); } }
    worldObjs = []; labelMeshes = []; doors = []; clutter = [];
    for (const k in upMeshes) delete upMeshes[k];
    const M = World.meta, st = buildStatic();
    const mk = (geo, mat, cast, recv) => { const m = new THREE.Mesh(geo.geometry ? geo.geometry() : geo, mat); m.castShadow = cast; m.receiveShadow = recv; m.matrixAutoUpdate = false; scene.add(m); worldObjs.push(m); return m; };
    for (const k in st.L) {
      const lit = st.L[k].g.p.length ? mk(st.L[k].g, VC, true, true) : null, em = st.L[k].e.p.length ? mk(st.L[k].e, VCB, false, false) : null;
      upMeshes[k] = [lit, em].filter(Boolean);
      if (k !== 'base' && k !== 'chairsA') upMeshes[k].forEach(m => m.visible = false);
    }
    mk(st.win, winMat, false, false); mk(st.lampG, lampMat, false, false);
    // invisible roof: only casts shadow, so sunlight gets in through the windows and nowhere else
    const x0 = M.bld.x0 * CELL + 0.07, z0 = M.bld.z0 * CELL + 0.07, x1 = (M.bld.x1 + 1) * CELL + 0.37, z1 = (M.bld.z1 + 1) * CELL + 0.37;
    bld = { x0: M.bld.x0 * CELL - 0.3, z0: M.bld.z0 * CELL - 0.3, x1: (M.bld.x1 + 1) * CELL + 0.3, z1: (M.bld.z1 + 1) * CELL + 0.3 };
    const roof = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.1, z1 - z0), roofMat);
    roof.position.set((x0 + x1) / 2, WALL_H + 0.02, (z0 + z1) / 2); roof.castShadow = true; roof.layers.set(1); scene.add(roof); worldObjs.push(roof);
    // snow / wet ground overlay on the grass
    if (st.snow.p.length) { const m = mk(st.snow, snowMat, false, false); m.layers.set(1); m.renderOrder = 1; }
    buildShafts(); buildPools(); buildLabels(); buildDoors(st); buildScreens(st); buildStickers(st); buildClutter(st);
    brokenSpots = st.spots;
    const b = M.bounds; sun.target.position.set((b.x0 + b.x1 + 1) * CELL / 2, 0, (b.z0 + b.z1 + 1) * CELL / 2);
    const half = Math.max(b.x1 - b.x0, b.z1 - b.z0) * CELL * 0.72 + 4; sun.shadow.camera.left = -half; sun.shadow.camera.right = half; sun.shadow.camera.top = half; sun.shadow.camera.bottom = -half; sun.shadow.camera.updateProjectionMatrix();
    if (!keepCam) { cam.tx = M.cam.x; cam.tz = M.cam.z; cam.viewH = M.cam.v; cam.follow = null; cam.goal = null; }
    for (const id in G.upgrades) if (G.upgrades[id]) setUpgrade(id, true);
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }
  function buildShafts() {
    shaftWins = [];
    for (const [a, b] of World.WIN_N) shaftWins.push({ n: true, a: a * CELL, b: (b + 1) * CELL, c: 1.42 });
    for (const [a, b] of World.WIN_W) shaftWins.push({ n: false, a: a * CELL, b: (b + 1) * CELL, c: 1.42 });
    const nV = shaftWins.length * 24;
    shaftPos = new Float32Array(nV * 3); shaftFade = new Float32Array(nV * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(shaftPos, 3)); g.setAttribute('fade', new THREE.BufferAttribute(shaftFade, 2));
    shaftMesh = new THREE.Mesh(g, shaftMat); shaftMesh.frustumCulled = false; shaftMesh.layers.set(1); scene.add(shaftMesh); worldObjs.push(shaftMesh);
  }
  function updateShafts() {
    let o = 0, f = 0;
    const d = sunDir;
    const put = (p, t, k) => { shaftPos[o++] = p[0]; shaftPos[o++] = p[1]; shaftPos[o++] = p[2]; shaftFade[f++] = t; shaftFade[f++] = k; };
    for (const w of shaftWins) {
      const into = w.n ? d.z : d.x, k = clamp(into * 2.2, 0, 1);
      const P = (u, y) => w.n ? [u, y, w.c] : [w.c, y, u];
      const X = (p) => { const L = p[1] / -d.y; return [p[0] + d.x * L, 0.01, p[2] + d.z * L]; };
      const A = P(w.a, WIN_Y0), B = P(w.b, WIN_Y0), C = P(w.b, WIN_Y1), D = P(w.a, WIN_Y1);
      const A2 = X(A), B2 = X(B), C2 = X(C), D2 = X(D);
      const quad = (p, q, q2, p2) => { put(p, 0, k); put(q, 0, k); put(q2, 1, k); put(p, 0, k); put(q2, 1, k); put(p2, 1, k); };
      quad(D, C, C2, D2); quad(A, B, B2, A2); quad(A, D, D2, A2); quad(B, C, C2, B2);
    }
    shaftMesh.geometry.attributes.position.needsUpdate = true; shaftMesh.geometry.attributes.fade.needsUpdate = true;
  }
  /* ---------- lamp light pools ---------- */
  function buildPools() {
    const pool = (x, z, s, mat) => { const m = new THREE.Mesh(POOL_G, mat); m.position.set(x, 0.03, z); m.scale.set(s, 1, s); m.layers.set(1); m.userData.shared = true; scene.add(m); worldObjs.push(m); return m; };
    for (const [x, z] of World.meta.lamps) pool(x, z, 6.4, poolMat);
    for (const f of World.furn) if (f.t === 'lamp') pool((f.x0 + 0.5) * CELL - 0.45, (f.z0 + 0.5) * CELL, 8, streetMat);
    flashMesh = pool(0, 0, 4.2, flashMat); flashMesh.visible = false;
  }
  /* ---------- doors: frames are baked, the leaves swing when somebody walks through ---------- */
  function buildDoors(st) {
    for (const d of st.doors) {
      const two = d.len > 1.2, L = two ? d.len / 2 : d.len;
      const leafG = new Geo(), col = d.ext ? 0x8fd0e8 : 0xe9e3d9, bar = d.ext ? 0x1b1722 : 0x5a4632;
      // a "glass" door drawn as a frame: solid kick panel + thin bars, so it never hides the people behind it
      leafG.box(L / 2, 0.36, 0, L - 0.04, 0.72, 0.05, col).box(L / 2, 1.98, 0, L - 0.04, 0.07, 0.05, bar).box(0.03, 1.35, 0, 0.05, 1.3, 0.05, bar).box(L - 0.03, 1.35, 0, 0.05, 1.3, 0.05, bar).box(L - 0.12, 1.02, 0.04, 0.05, 0.14, 0.05, 0xffd60a);
      const geo = leafG.geometry();
      const leaf = (hx, hz, base, dir) => { const m = new THREE.Mesh(geo, VC); m.castShadow = true; m.receiveShadow = true; m.position.set(hx, 0, hz); m.rotation.y = base; m.userData.shared = true; scene.add(m); worldObjs.push(m); return { m, base, dir }; };
      const leaves = [];
      if (d.horiz) { leaves.push(leaf(d.x - d.len / 2, d.z, 0, -1)); if (two) leaves.push(leaf(d.x + d.len / 2, d.z, Math.PI, 1)); }
      else { leaves.push(leaf(d.x, d.z - d.len / 2, -Math.PI / 2, -1)); if (two) leaves.push(leaf(d.x, d.z + d.len / 2, Math.PI / 2, 1)); }
      worldObjs.push({ geometry: geo, userData: {}, isDummy: true });
      doors.push({ x: d.x, z: d.z, r: d.len / 2 + 0.9, open: 0, leaves });
    }
  }
  function updateDoors(dt, list) {
    for (const d of doors) {
      let near = 0;
      for (const w of list) { if (w.state !== 'in') continue; const dx = w.x - d.x, dz = w.z - d.z; if (dx * dx + dz * dz < d.r * d.r) { near = 1; break; } }
      const o = d.open + (near - d.open) * Math.min(1, dt * (near ? 9 : 4));
      if (Math.abs(o - d.open) < 0.0005) continue; d.open = o;
      for (const l of d.leaves) l.m.rotation.y = l.base + l.dir * o * 1.35;
    }
  }
  /* ---------- live monitors: one mesh, colours animated by what the owner of the desk is doing ---------- */
  const SCR_OFF = [0.07, 0.075, 0.1];
  function buildScreens(st) {
    screens = st.screens; screenMesh = null; if (!screens.length) return;
    const p = [], n = [], c = [];
    for (const s of screens) for (let k = 0; k < 3; k++) {
      const y0 = s.y - 0.135 + k * 0.09, y1 = y0 + 0.09, x0 = s.x - 0.24, x1 = s.x + 0.24, z = s.z, f = -s.sg;
      const v = f > 0 ? [x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1] : [x1, y0, x0, y0, x0, y1, x1, y0, x0, y1, x1, y1];
      for (let i = 0; i < 12; i += 2) { p.push(v[i], v[i + 1], z); n.push(0, 0, f); c.push(SCR_OFF[0], SCR_OFF[1], SCR_OFF[2]); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    screenCol = new THREE.Float32BufferAttribute(c, 3); g.setAttribute('color', screenCol);
    screenMesh = new THREE.Mesh(g, VCB); screenMesh.matrixAutoUpdate = false; scene.add(screenMesh); worldObjs.push(screenMesh);
  }
  const SCR_PAL = { work: [[0.62, 0.89, 1], [0.66, 0.94, 0.85], [0.75, 0.84, 1], [0.95, 0.97, 1], [0.35, 0.5, 0.7]], slack: [[1, 0.37, 0.64], [1, 0.84, 0.04], [0.15, 0.83, 0.96], [1, 0.6, 0.2]], idle: [[0.55, 0.62, 0.78]] };
  function updateScreens(list) {
    if (!screenMesh) return;
    const by = {}; for (const w of list) if (w.seat && w.seat.key && w.state === 'in' && w.sitting) by[w.seat.key] = w;
    const a = screenCol.array; let o = 0;
    for (const s of screens) {
      const w = by[s.key], st = w && w.step; let pal = null, solid = null;
      if (nightK > 0.5) solid = s.i % 5 === 0 ? [0.08, 0.1, 0.2 + 0.06 * Math.sin(time * 1.3 + s.i)] : SCR_OFF;
      else if (!w || Math.hypot(w.x - World.wc(w.seat.x), w.z - World.wc(w.seat.z)) > 0.5) solid = SCR_OFF;
      else if (G.broken.pc[w.id]) solid = [0.12, 0.25, 0.95];
      else if (st && st.sleep) solid = [0.1, 0.12, 0.22 + 0.07 * Math.sin(time * 2 + s.i)];
      else if (st && st.slack) pal = SCR_PAL.slack; else if (st && st.work) pal = SCR_PAL.work; else pal = SCR_PAL.idle;
      for (let k = 0; k < 3; k++) {
        const col = solid || pal[(s.i * 7 + k * 3 + Math.floor(time * (pal === SCR_PAL.slack ? 3 : 1.4) + s.i * 0.37 + k * 0.5)) % pal.length];
        for (let v = 0; v < 6; v++) { a[o++] = col[0]; a[o++] = col[1]; a[o++] = col[2]; }
      }
    }
    screenCol.needsUpdate = true;
  }
  /* ---------- task board: one sticker per open task ---------- */
  const STICK_N = 24;
  function buildStickers(st) {
    stickMesh = null; stickSig = ''; if (!st.board) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(STICK_N * 18), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(STICK_N * 18).fill(0).map((v, i) => i % 3 === 2 ? 1 : 0), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(STICK_N * 18), 3));
    stickMesh = new THREE.Mesh(g, VCB); stickMesh.frustumCulled = false; stickMesh.matrixAutoUpdate = false; stickMesh.userData.board = st.board; scene.add(stickMesh); worldObjs.push(stickMesh);
  }
  const _sc = new THREE.Color();
  function updateStickers() {
    if (!stickMesh) return;
    const ts = G.tasks.filter(t => t.status === 'backlog' || t.status === 'active').slice(0, STICK_N);
    const sig = ts.map(t => t.id + (t.status === 'active' ? 'a' : 'b')).join(',');
    if (sig === stickSig) return; stickSig = sig;
    const b = stickMesh.userData.board, p = stickMesh.geometry.attributes.position.array, c = stickMesh.geometry.attributes.color.array;
    for (let i = 0; i < STICK_N; i++) {
      const t = ts[i], o = i * 18;
      if (!t) { for (let k = 0; k < 18; k++) p[o + k] = k % 3 === 1 ? -50 : 0; continue; }
      const col = i % 8, row = Math.floor(i / 8), x = b.x - 0.63 + col * 0.18 + (t.status === 'active' ? 0.02 : 0), y = 1.84 - row * 0.25 - ((t.id * 7) % 5) * 0.008, z = b.z, s = 0.07;
      const v = [x - s, y - s, x + s, y - s, x + s, y + s, x - s, y - s, x + s, y + s, x - s, y + s];
      for (let k = 0; k < 6; k++) { p[o + k * 3] = v[k * 2]; p[o + k * 3 + 1] = v[k * 2 + 1]; p[o + k * 3 + 2] = z; }
      _sc.setHex(t.urgent ? 0xff2d6f : DEPTS[GROUP_DEPT[t.group]].color); if (t.status === 'backlog') _sc.lerp(_sc.clone().setHex(0xffffff), 0.35);
      for (let k = 0; k < 6; k++) { c[o + k * 3] = _sc.r; c[o + k * 3 + 1] = _sc.g; c[o + k * 3 + 2] = _sc.b; }
    }
    stickMesh.geometry.attributes.position.needsUpdate = true; stickMesh.geometry.attributes.color.needsUpdate = true;
  }
  /* ---------- desk clutter of slackers and klutzes ---------- */
  let clutterG = null;
  function buildClutter(st) {
    if (!clutterG) { const g = new Geo(); g.ball(-0.32, 0.03, 0.02, 0.045, 0xffffff).ball(-0.2, 0.03, -0.1, 0.04, 0xf0e9dc).ball(0.36, 0.03, 0.1, 0.045, 0xffffff).cyl(0.2, 0, -0.14, 0.04, 0.09, 0xc8553d).cyl(0.3, 0, -0.05, 0.04, 0.09, 0x8d949c).box(-0.42, 0.02, -0.16, 0.2, 0.04, 0.2, 0xd9a35c, 0.4).box(0.05, 0.012, 0.14, 0.16, 0.012, 0.1, 0xff2d6f, -0.3); clutterG = g.geometry(); }
    for (const s of st.screens) { const m = new THREE.Mesh(clutterG, VC); m.castShadow = true; m.position.set(s.x, 0.745, s.dz); m.rotation.y = s.sg > 0 ? 0 : Math.PI; m.visible = false; m.userData.shared = true; m.userData.key = s.key; scene.add(m); worldObjs.push(m); clutter.push(m); }
  }
  function updateClutter(list) {
    const by = {}; for (const w of list) if (w.seat && w.seat.key && !w.npc) by[w.seat.key] = w;
    for (const m of clutter) { const w = by[m.userData.key]; m.visible = !!w && (w.has('lazy') || w.has('klutz') || (w.day && w.day.slacked > 45)); }
  }
  /* ---------- decals: selection rings, dirt ---------- */
  function buildDecals() {
    const rg = new THREE.RingGeometry(0.34, 0.44, 28); rg.rotateX(-Math.PI / 2);
    ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.95, depthWrite: false })); ring.layers.set(1); ring.visible = false; scene.add(ring);
    hoverRing = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false })); hoverRing.layers.set(1); hoverRing.visible = false; scene.add(hoverRing);
    const dg = new THREE.CircleGeometry(0.5, 9); dg.rotateX(-Math.PI / 2);
    const dm = new THREE.MeshBasicMaterial({ color: 0x3b2a1e, transparent: true, opacity: 0.55, depthWrite: false });
    for (let i = 0; i < 48; i++) { const m = new THREE.Mesh(dg, dm); m.layers.set(1); m.visible = false; scene.add(m); dirtPool.push(m); }
  }
  /* ---------- smoke / steam puffs ---------- */
  const PUFFS = 110; let puffPos, puffData = [], puffI = 0;
  const softDot = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d'); const gr = c.createRadialGradient(16, 16, 2, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(cv); };
  function buildPuffs() {
    puffPos = new Float32Array(PUFFS * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(puffPos, 3));
    puffMat = new THREE.PointsMaterial({ map: softDot(), size: 14, sizeAttenuation: false, transparent: true, opacity: 0.5, depthWrite: false, color: 0xe9e4f0 });
    puffs = new THREE.Points(g, puffMat); puffs.frustumCulled = false; puffs.layers.set(1); scene.add(puffs);
    for (let i = 0; i < PUFFS; i++) { puffData.push({ life: 0, vx: 0, vz: 0, vy: 0.42 }); puffPos[i * 3 + 1] = -50; }
  }
  function puff(x, y, z, life, vy) { const i = puffI = (puffI + 1) % PUFFS; puffPos[i * 3] = x; puffPos[i * 3 + 1] = y; puffPos[i * 3 + 2] = z; puffData[i].life = life || 2.2; puffData[i].vy = vy || 0.42; puffData[i].vx = RND(-0.08, 0.14); puffData[i].vz = RND(-0.08, 0.08); }
  function updatePuffs(dt) {
    for (let i = 0; i < PUFFS; i++) { const p = puffData[i]; if (p.life <= 0) continue; p.life -= dt; puffPos[i * 3] += p.vx * dt; puffPos[i * 3 + 1] += p.vy * dt; puffPos[i * 3 + 2] += p.vz * dt; if (p.life <= 0) puffPos[i * 3 + 1] = -50; }
    puffs.geometry.attributes.position.needsUpdate = true;
  }
  /* ---------- weather: rain and snow fall outside the building only ---------- */
  const WX_MAX = 460; let wxPts, wxPos, wxMat, wxRainTex, wxSnowTex, wxKind = '', wxN = 0, wxK = 0;
  function buildWeather() {
    wxPos = new Float32Array(WX_MAX * 3).fill(-50);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(wxPos, 3));
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 32; const c = cv.getContext('2d'); const gr = c.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.95)'); c.fillStyle = gr; c.fillRect(3, 0, 2, 32);
    wxRainTex = new THREE.CanvasTexture(cv); wxSnowTex = softDot();
    wxMat = new THREE.PointsMaterial({ map: wxRainTex, size: 16, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, color: 0xcfe2ff });
    wxPts = new THREE.Points(g, wxMat); wxPts.frustumCulled = false; wxPts.layers.set(1); wxPts.visible = false; scene.add(wxPts);
  }
  function wxSpawn(i, top) {
    const b = World.meta.bounds; let x = 0, z = 0;
    for (let k = 0; k < 6; k++) { x = RND(b.x0, b.x1 + 1) * CELL; z = RND(b.z0, b.z1 + 1) * CELL; if (!bld || x < bld.x0 || x > bld.x1 || z < bld.z0 || z > bld.z1) break; }
    wxPos[i * 3] = x; wxPos[i * 3 + 1] = top ? RND(7, 9) : RND(0, 9); wxPos[i * 3 + 2] = z;
  }
  function updateWeather(dt) {
    const wx = G.night ? G.weather : G.weather, kind = wx === 'rain' || wx === 'snow' ? wx : '';
    wxK += ((kind ? 1 : 0) - wxK) * Math.min(1, dt * 1.5);
    if (kind && kind !== wxKind) { wxKind = kind; wxN = QUAL[quality].parts; wxMat.map = kind === 'rain' ? wxRainTex : wxSnowTex; wxMat.needsUpdate = true; for (let i = 0; i < WX_MAX; i++) { if (i < wxN) wxSpawn(i, false); else wxPos[i * 3 + 1] = -50; } }
    wxPts.visible = wxK > 0.02; if (!wxPts.visible) { if (!kind) wxKind = ''; return; }
    const rain = wxKind === 'rain', vy = rain ? 11 : 1.3;
    wxMat.opacity = wxK * (rain ? 0.8 : 0.95); wxMat.size = (rain ? 22 : 7) * dpr * ssCur;
    for (let i = 0; i < wxN; i++) {
      const o = i * 3; wxPos[o + 1] -= vy * dt;
      if (rain) { wxPos[o] += 0.9 * dt; } else { wxPos[o] += Math.sin(time * 0.9 + i) * 0.35 * dt; wxPos[o + 2] += Math.cos(time * 0.7 + i * 1.7) * 0.3 * dt; }
      const x = wxPos[o], z = wxPos[o + 2];
      if (wxPos[o + 1] < 0.05 || (wxPos[o + 1] < WALL_H && x > bld.x0 && x < bld.x1 && z > bld.z0 && z < bld.z1)) { if (rain && wxPos[o + 1] < 0.05 && i % 9 === 0 && wxK > 0.6) puff(x, 0.05, z, 0.35, 0.25); wxSpawn(i, true); }
    }
    wxPts.geometry.attributes.position.needsUpdate = true;
  }
  /* ---------- floor labels ---------- */
  function drawLabels() { for (const l of labelMeshes) { const c = l.cv.getContext('2d'); c.clearRect(0, 0, 1024, 160); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '120px "Dela Gothic One", "Arial Black", sans-serif'; c.fillText(l.text, 512, 86, 1000); l.tex.needsUpdate = true; } }
  function buildLabels() {
    for (const [text, x, z, w] of World.meta.labels) {
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 160;
      const tex = new THREE.CanvasTexture(cv);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 160 / 1024).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.2, depthWrite: false }));
      m.position.set(x, 0.02, z); m.layers.set(1); m.userData.tex = tex; scene.add(m); worldObjs.push(m); labelMeshes.push({ cv, tex, text });
    }
    drawLabels(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawLabels); setTimeout(drawLabels, 2500);
  }

  /* ---------- time of day, weather and night ---------- */
  const cA = new THREE.Color(), cB = new THREE.Color();
  const mix3 = (out, a, b, t) => out.setRGB(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
  function setTime(minute, dt) {
    const k = dt ? Math.min(1, dt * 1.2) : 1;
    const wantOver = G.weather === 'rain' || G.weather === 'snow' ? 1 : G.weather === 'cloudy' ? 0.7 : 0;
    overcast += (wantOver - overcast) * k; nightK += ((G.night ? 1 : 0) - nightK) * k;
    const u = clamp((minute - 420) / 720, 0, 1), hgt = Math.sin(Math.PI * u);
    const az = lerp(lerp(14, 78, u), 42, nightK) * Math.PI / 180, el = lerp(10 + 17 * hgt, 34, nightK) * Math.PI / 180;
    sunDir.set(Math.cos(az) * Math.cos(el), -Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    sunI = smooth(0.0, 0.07, u) * smooth(1.0, 0.94, u) * (1 - 0.82 * overcast);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, -90);
    const warm = (1 - smooth(0.15, 0.75, hgt)) * (1 - overcast);
    mix3(sun.color, [1.0, 0.92, 0.74], [1.0, 0.6, 0.3], warm); cB.setRGB(0.5, 0.62, 1.0); sun.color.lerp(cB, nightK);
    sun.intensity = lerp(2.9 * sunI * (0.85 + 0.15 * hgt), 0.62, nightK);
    lampOn = Math.max(smooth(17.2 * 60, 18.6 * 60, minute), 1 - smooth(7.2 * 60, 8.2 * 60, minute), overcast * 0.6) * (1 - nightK);
    const dusk = Math.max(1 - smooth(0.0, 0.07, u) * smooth(1.0, 0.94, u), nightK);
    mix3(cA, [0.9, 0.92, 1.0], [0.56, 0.5, 0.82], dusk); cB.setRGB(0.72, 0.78, 0.9); cA.lerp(cB, overcast * (1 - dusk));
    mix3(amb.color, [cA.r, cA.g, cA.b], [1.0, 0.82, 0.62], lampOn * 0.6); cB.setRGB(0.32, 0.38, 0.7); amb.color.lerp(cB, nightK);
    amb.intensity = lerp(lerp(0.56, 0.36, dusk) + lampOn * 0.16 - overcast * 0.05 * (1 - dusk), 0.2, nightK);
    hemi.intensity = lerp(lerp(0.52, 0.3, dusk) + lampOn * 0.1 + overcast * 0.04 * (1 - dusk), 0.16, nightK);
    mix3(winMat.color, [1.0, 0.985, 0.9], [1.0, 0.66, 0.4], warm); cB.setRGB(0.66, 0.72, 0.8); winMat.color.lerp(cB, overcast); cB.setRGB(0.2, 0.2, 0.46); winMat.color.lerp(cB, smooth(0.25, 1, dusk)); cB.setRGB(0.09, 0.11, 0.26); winMat.color.lerp(cB, nightK);
    mix3(lampMat.color, [0.3, 0.27, 0.36], [1.0, 0.86, 0.55], lampOn);
    poolMat.uniforms.uK.value = lampOn * 0.34; streetMat.uniforms.uK.value = Math.max(lampOn * 0.34, nightK * 0.5);
    shaftMat.uniforms.uColor.value.copy(sun.color); shaftMat.uniforms.uK.value = lerp(0.2 * sunI * (1 - overcast * 0.6), 0.07, nightK);
    const U = postMat.uniforms;
    mix3(U.uAccent.value, [1.0, 0.84, 0.04], [1.0, 0.36, 0.2], smooth(0.5, 1, warm) * (u > 0.5 ? 1 : 0.35)); cB.setRGB(1.0, 0.18, 0.5); U.uAccent.value.lerp(cB, smooth(0.3, 1, dusk)); cB.setRGB(0.36, 0.3, 0.75); U.uAccent.value.lerp(cB, nightK * 0.8);
    mix3(U.uBgA.value, [0.082, 0.07, 0.11], [0.05, 0.04, 0.09], dusk); mix3(U.uBgB.value, [0.17, 0.12, 0.24], [0.12, 0.07, 0.2], dusk);
    mix3(U.uGrade.value, [1.0, 1.0, 1.0], [1.04, 0.97, 0.92], warm * (1 - dusk)); cB.setRGB(0.93, 0.97, 1.04); U.uGrade.value.lerp(cB, overcast * (1 - dusk) * 0.8);
    U.uDark.value = Math.max(dusk * (1 - lampOn * 0.75), nightK * 0.9, overcast * 0.3);
    // snow cover in winter, wet dark ground in the rain
    const snow = G.season === 1 ? 0.86 : G.weather === 'snow' ? 0.7 : 0, wet = G.weather === 'rain' ? 0.3 : 0;
    const so = snowMat.opacity + (Math.max(snow, wet) - snowMat.opacity) * (dt ? Math.min(1, dt * 0.5) : 1); snowMat.opacity = so; snowMat.visible = so > 0.01;
    if (snow) snowMat.color.setRGB(0.95 - nightK * 0.45, 0.96 - nightK * 0.4, 0.98 - nightK * 0.2); else snowMat.color.setRGB(0.1, 0.13, 0.2);
  }

  /* ================= characters ================= */
  const P0 = () => ({ ll: 0, lr: 0, al: 0, ar: 0, alz: 0, arz: 0, lean: 0, hx: 0, hy: 0, hz: 0, tw: 0, tz: 0, bob: 0 });
  const mkFace = (g) => g.geometry();
  const EYES_G = mkFace(new Geo().box(-0.075, 0, 0, 0.042, 0.062, 0.014, 0x17131d).box(0.075, 0, 0, 0.042, 0.062, 0.014, 0x17131d));
  const BROW_G = mkFace(new Geo().box(0, 0, 0, 0.078, 0.02, 0.014, 0x17131d));
  const MOUTH_G = mkFace(new Geo().box(0, 0, 0, 0.07, 0.02, 0.014, 0x17131d).box(-0.045, 0.012, 0, 0.03, 0.02, 0.014, 0x17131d).box(0.045, 0.012, 0, 0.03, 0.02, 0.014, 0x17131d));
  function makeChar(look) {
    const skin = SKINS[look.skin] || SKINS[0], acc = look.acc || [];
    const root = new THREE.Group(), hip = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
    hip.position.y = 0.5; root.add(hip); hip.add(torso); head.position.y = 0.7; torso.add(head);
    const part = (geo, parent, x, y, z) => { const m = new THREE.Mesh(geo.geometry(), VC); m.castShadow = true; m.receiveShadow = true; m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; };
    const leg = () => new Geo().box(0, -0.24, 0, 0.14, 0.48, 0.15, look.pants).box(0, -0.465, 0.03, 0.15, 0.07, 0.22, 0x1b1722);
    const legL = part(leg(), hip, -0.09), legR = part(leg(), hip, 0.09);
    const tg = new Geo().box(0, 0.25, 0, 0.38, 0.5, 0.23, look.shirt).box(0, 0.5, 0, 0.14, 0.06, 0.12, skin);
    if (acc.includes('apron')) tg.box(0, 0.2, 0.12, 0.3, 0.42, 0.02, 0xffffff).box(0, 0.44, 0.12, 0.2, 0.08, 0.02, 0xffffff);
    part(tg, torso);
    const tie = part(new Geo().box(0, 0.33, 0.121, 0.07, 0.3, 0.02, 0xd7263d).box(0, 0.47, 0.121, 0.09, 0.05, 0.025, 0xd7263d), torso); tie.visible = acc.includes('tie');
    const arm = () => new Geo().box(0, -0.19, 0, 0.11, 0.4, 0.11, look.shirt).box(0, -0.42, 0, 0.1, 0.09, 0.1, skin);
    const armL = part(arm(), torso, -0.25, 0.46), armR = part(arm(), torso, 0.25, 0.46);
    // head (the face is separate so that it can blink, frown and talk)
    const hg = new Geo().add(USPH, skin, 0, 0, 0, 0.44, 0.42, 0.42);
    const hc = look.hair, hs = look.hs;
    const cap = (sc, rx, col) => hg.add(UCAP, col || hc, 0, 0.015, -0.012, 0.47 * sc, 0.47 * sc, 0.47 * sc, 0, rx);
    if (hs === 'short') cap(1, -0.42);
    else if (hs === 'bob') { cap(1.04, -0.3); hg.box(0, -0.06, -0.09, 0.47, 0.24, 0.26, hc); }
    else if (hs === 'long') { cap(1.04, -0.3); hg.box(0, -0.16, -0.13, 0.45, 0.46, 0.18, hc); }
    else if (hs === 'bun') { cap(1, -0.36); hg.ball(0, 0.25, -0.06, 0.095, hc); }
    else if (hs === 'pony') { cap(1, -0.36); hg.box(0, 0.0, -0.27, 0.1, 0.32, 0.1, hc, 0, 0.35); }
    else if (hs === 'flat') { cap(1, -0.4); hg.box(0, 0.19, -0.01, 0.36, 0.1, 0.36, hc); }
    else if (hs === 'spiky') { cap(1, -0.4); hg.add(UCONE, hc, 0, 0.26, 0.02, 0.26, 0.2, 0.26, 0, 0.25); hg.add(UCONE, hc, 0.1, 0.22, -0.06, 0.18, 0.16, 0.18, 0, -0.3, -0.4); }
    else if (hs === 'scarf') { cap(1.08, -0.2); hg.box(0, -0.1, -0.11, 0.48, 0.3, 0.24, hc); }
    else if (hs === 'cap') { hg.cyl(0, 0.1, 0, 0.225, 0.13, look.cap || 0x23263a); hg.box(0, 0.115, 0.22, 0.3, 0.03, 0.16, look.cap || 0x23263a); hg.box(0, -0.02, -0.12, 0.44, 0.16, 0.2, hc); }
    else if (hs === 'bald') hg.box(0, -0.04, -0.12, 0.45, 0.12, 0.2, hc);
    if (acc.includes('glasses')) hg.box(-0.08, 0, 0.205, 0.12, 0.1, 0.02, 0xdfefff).box(0.08, 0, 0.205, 0.12, 0.1, 0.02, 0xdfefff).box(0, 0.01, 0.206, 0.36, 0.02, 0.02, 0x1b1722);
    if (acc.includes('mustache')) hg.box(0, -0.06, 0.21, 0.16, 0.03, 0.03, hc);
    if (acc.includes('chefhat')) { hg.cyl(0, 0.14, 0, 0.17, 0.2, 0xffffff); hg.ball(0, 0.4, 0, 0.21, 0xffffff, 0.75); }
    if (acc.includes('headset')) hg.box(-0.225, 0, 0, 0.05, 0.14, 0.12, 0x1b1722).box(0.225, 0, 0, 0.05, 0.14, 0.12, 0x1b1722).box(0, 0.21, 0, 0.46, 0.04, 0.05, 0x1b1722).box(0.16, -0.09, 0.15, 0.03, 0.03, 0.14, 0x1b1722);
    part(hg, head);
    const fpart = (g, x, y, z) => { const m = new THREE.Mesh(g, FACE_M); m.position.set(x, y, z); m.layers.set(1); head.add(m); return m; };
    const eyes = fpart(EYES_G, 0, -0.005, 0.219), browL = fpart(BROW_G, -0.075, 0.066, 0.214), browR = fpart(BROW_G, 0.075, 0.066, 0.214), mouth = fpart(MOUTH_G, 0, -0.1, 0.198);
    const shadow = new THREE.Mesh(BLOB_G, BLOB_M); shadow.position.y = 0.02; shadow.layers.set(1); root.add(shadow);
    const c = { root, hip, torso, head, legL, legR, armL, armR, tie, eyes, browL, browR, mouth, props: {}, cur: P0(), tgt: P0(), t: Math.random() * 10, face: 0, baseTie: acc.includes('tie'), puffT: 0,
      blinkT: RND(1, 4), fe: 1, fb: 0, fby: 0, fmx: 1, fmy: 0.4, wasSit: false, sitT: 0 };
    scene.add(root);
    return c;
  }
  const BLOB_G = new THREE.CircleGeometry(0.3, 14).rotateX(-Math.PI / 2), BLOB_M = new THREE.MeshBasicMaterial({ color: 0x0d0a14, transparent: true, opacity: 0.26, depthWrite: false });
  function prop(c, name) {
    if (c.props[name]) return c.props[name];
    const g = new Geo(); let parent = c.armR, x = 0, y = -0.44, z = 0.06;
    if (name === 'mug') g.cyl(0, -0.02, 0, 0.05, 0.11, 0xffd60a);
    else if (name === 'cig') g.box(0, 0, 0.06, 0.02, 0.02, 0.12, 0xffffff).box(0, 0, 0.125, 0.022, 0.022, 0.02, 0xff7a45);
    else if (name === 'phone') g.box(0, 0.02, 0.02, 0.09, 0.16, 0.02, 0x1b1722).box(0, 0.02, 0.031, 0.07, 0.13, 0.005, 0x9fe3ff);
    else if (name === 'paper') { parent = c.torso; x = 0; y = 0.3; z = 0.36; g.box(0, 0, 0, 0.24, 0.02, 0.32, 0xffffff).box(0, 0.012, -0.05, 0.16, 0.005, 0.02, 0x8d879c).box(0, 0.012, 0.02, 0.16, 0.005, 0.02, 0x8d879c); }
    else if (name === 'tray') { parent = c.torso; x = 0; y = 0.26; z = 0.38; g.box(0, 0, 0, 0.42, 0.025, 0.3, 0xff7a45).cyl(-0.09, 0.012, 0, 0.09, 0.03, 0xffffff).cyl(-0.09, 0.04, 0, 0.065, 0.02, 0xc8553d).cyl(0.12, 0.012, 0.04, 0.035, 0.09, 0xffffff); }
    else if (name === 'box') { parent = c.torso; x = 0; y = 0.3; z = 0.34; g.box(0, 0, 0, 0.42, 0.3, 0.32, 0xc79a63).box(0, 0.2, 0.05, 0.12, 0.14, 0.1, 0x3fa34d).box(-0.12, 0.18, -0.05, 0.1, 0.1, 0.02, 0xffffff); }
    else if (name === 'mop') { parent = c.root; x = 0.2; y = 0; z = 0.42; g.box(0, 0.62, -0.12, 0.035, 1.3, 0.035, WOOD, 0, 0.22).box(0, 0.04, 0.02, 0.34, 0.06, 0.14, 0x9fb3c8); }
    else if (name === 'pizza') g.box(0, 0, 0.05, 0.16, 0.02, 0.18, 0xf2b705).box(0, 0.012, 0.05, 0.12, 0.01, 0.14, 0xd7263d);
    else if (name === 'umbrella') { parent = c.torso; x = 0.2; y = 0.5; z = 0.12; g.cyl(0, 0, 0, 0.012, 0.75, 0x1b1722).add(UCONE, c.umb || 0xff2d6f, 0, 0.82, 0, 1.1, 0.26, 1.1); }
    else if (name === 'sign') { parent = c.torso; x = 0.24; y = 0.4; z = 0.12; g.cyl(0, 0, 0, 0.015, 0.95, WOOD).box(0, 1.08, 0, 0.62, 0.42, 0.03, 0xffffff).box(0, 1.14, 0.018, 0.46, 0.06, 0.01, 0xff2d6f).box(0, 1.03, 0.018, 0.46, 0.06, 0.01, 0x1b1722); }
    else if (name === 'flash') g.cyl(0, -0.03, 0.06, 0.03, 0.14, 0x2a2633).cyl(0, -0.03, 0.14, 0.04, 0.03, 0xfff3c4);
    else if (name === 'glass') g.cyl(0, -0.02, 0, 0.035, 0.12, 0xbfe6ff).cyl(0, -0.02, 0, 0.03, 0.07, 0xff7a45);
    const m = new THREE.Mesh(g.geometry(), VC); m.castShadow = true; m.position.set(x, y, z); parent.add(m); c.props[name] = m; return m;
  }
  function removeChar(c) { if (!c) return; scene.remove(c.root); c.root.traverse(o => { if (o.isMesh && o.geometry !== BLOB_G && o.geometry !== EYES_G && o.geometry !== BROW_G && o.geometry !== MOUTH_G) o.geometry.dispose(); }); }

  function poseFor(anim, t, ph, p) {
    p.ll = p.lr = p.al = p.ar = p.alz = p.arz = p.lean = p.hx = p.hy = p.hz = p.tw = p.tz = p.bob = 0; let sit = false;
    const s = Math.sin, c = Math.cos, up = v => Math.max(0, v);
    switch (anim) {
      case 'walk': p.ll = s(ph) * 0.75; p.lr = -p.ll; p.al = -s(ph) * 0.6; p.ar = s(ph) * 0.6; p.bob = Math.abs(c(ph)) * 0.035; p.tw = s(ph) * 0.1; p.lean = 0.04; p.hy = -s(ph) * 0.06; break;
      case 'run': p.ll = s(ph) * 1.05; p.lr = -p.ll; p.al = -1.0 - s(ph) * 0.8; p.ar = -1.0 + s(ph) * 0.8; p.bob = Math.abs(c(ph)) * 0.06; p.tw = s(ph) * 0.16; p.lean = 0.2; break;
      case 'walkMug': p.ll = s(ph) * 0.6; p.lr = -p.ll; p.al = -s(ph) * 0.4; p.ar = -1.05; p.bob = Math.abs(c(ph)) * 0.02; p.hx = 0.12; break;
      case 'walkUmb': p.ll = s(ph) * 0.75; p.lr = -p.ll; p.al = -s(ph) * 0.5; p.ar = -0.9; p.bob = Math.abs(c(ph)) * 0.03; p.lean = 0.08; break;
      case 'carry': p.ll = s(ph) * 0.75; p.lr = -p.ll; p.al = p.ar = -1.15; p.bob = Math.abs(c(ph)) * 0.03; break;
      case 'sit': sit = true; p.al = p.ar = -0.55; p.hy = s(t * 0.5) * 0.25; break;
      case 'type': sit = true; p.al = -1.15 + s(t * 15) * 0.07; p.ar = -1.15 + c(t * 13) * 0.07; p.hx = 0.12; p.lean = 0.07; p.hy = s(t * 0.4) * 0.05; break;
      case 'read': sit = true; p.al = p.ar = -1.25; p.hx = 0.32 + s(t * 0.8) * 0.04; p.lean = 0.1; break;
      case 'think': sit = true; p.al = -0.6; p.ar = -2.1; p.arz = -0.5; p.hx = 0.08; p.hz = 0.14; p.hy = s(t * 0.35) * 0.2; break;
      case 'stretch': sit = true; p.al = p.ar = -3.0 + s(t * 2) * 0.1; p.alz = 0.3; p.arz = -0.3; p.lean = -0.18; p.hx = -0.3; break;
      case 'phone': sit = true; p.ar = -1.95; p.arz = -0.28; p.al = -0.5; p.hx = 0.36; p.hy = 0.12; break;
      case 'sleep': sit = true; p.lean = 1.02; p.al = p.ar = -2.15; p.hx = 0.3; p.hz = 0.25; p.bob = s(t * 1.4) * 0.008; break;
      case 'sitDrink': sit = true; p.al = -0.55; p.ar = -1.0 - up(s(t * 1.3)) * 1.05; p.hx = -up(s(t * 1.3)) * 0.15; break;
      case 'drink': p.ar = -0.95 - up(s(t * 1.3)) * 1.1; p.al = s(t) * 0.05; p.hx = -up(s(t * 1.3)) * 0.15; break;
      case 'smoke': p.ar = -0.5 - up(s(t * 1.0)) * 1.7; p.arz = -0.12; p.hx = -0.08; p.tz = 0.05; break;
      case 'talk': p.al = -0.35 + s(t * 3.1) * 0.28; p.ar = -0.45 + c(t * 2.3) * 0.32; p.hy = s(t * 1.1) * 0.22; p.hx = s(t * 2.2) * 0.06; p.tz = s(t * 0.9) * 0.04; break;
      case 'sitTalk': sit = true; p.al = -0.7 + s(t * 3.1) * 0.25; p.ar = -0.8 + c(t * 2.3) * 0.3; p.hy = s(t * 1.1) * 0.3; break;
      case 'sitEat': sit = true; p.al = -0.95; p.ar = -1.0 - up(s(t * 2.4)) * 0.95; p.hx = 0.16; break;
      case 'eat': p.ar = -1.0 - up(s(t * 2.4)) * 0.95; p.al = -0.5; break;
      case 'mop': p.al = p.ar = -1.0 + s(t * 3.2) * 0.25; p.lean = 0.25 + s(t * 3.2) * 0.07; p.hx = 0.2; p.tw = s(t * 3.2) * 0.2; break;
      case 'cook': p.al = -1.0; p.ar = -1.15 + s(t * 5) * 0.2; p.arz = c(t * 5) * 0.22; p.hx = 0.22; break;
      case 'call': p.ar = -2.5; p.arz = -0.4; p.hy = 0.2 + s(t * 0.7) * 0.1; p.al = s(t * 2) * 0.1; break;
      case 'sitCall': sit = true; p.ar = -2.5; p.arz = -0.4; p.hy = 0.2 + s(t * 0.7) * 0.15; p.al = -0.9 + s(t * 2.4) * 0.15; break;
      case 'hand': p.ar = -1.45 + s(t * 2) * 0.06; p.al = -1.45; p.hx = 0.1; break;
      case 'fix': p.al = -1.3 + s(t * 6) * 0.16; p.ar = -1.5 + c(t * 7) * 0.16; p.lean = 0.36; p.hx = 0.2; break;
      case 'cheer': p.al = p.ar = -2.9 + s(t * 9) * 0.16; p.bob = Math.abs(s(t * 6)) * 0.06; break;
      case 'dance': p.al = -1.6 + s(t * 6) * 0.9; p.ar = -1.6 - s(t * 6) * 0.9; p.alz = 0.4; p.arz = -0.4; p.bob = Math.abs(s(t * 6)) * 0.07; p.tw = s(t * 3) * 0.5; p.tz = s(t * 6) * 0.12; p.ll = s(t * 6) * 0.25; p.lr = -p.ll; p.hz = s(t * 3) * 0.2; break;
      case 'wave': p.ar = -2.7; p.arz = -0.3 + s(t * 10) * 0.35; p.hz = 0.1; break;
      case 'protest': p.ar = -2.4 + s(t * 4) * 0.25; p.al = -0.3; p.bob = Math.abs(s(t * 4)) * 0.04; p.hx = -0.1; break;
      case 'facepalm': p.ar = -2.5; p.arz = -0.75; p.hx = 0.35; p.lean = 0.1; break;
      case 'sneeze': { const k = up(s(t * 1.7)); p.al = p.ar = -1.7 * k; p.alz = 0.4 * k; p.arz = -0.4 * k; p.hx = 0.45 * k * k; p.lean = 0.2 * k * k; break; }
      case 'nervous': p.al = p.ar = -0.1; p.alz = -0.1; p.arz = 0.1; p.hx = 0.2; p.bob = s(t * 9) * 0.005; p.hy = s(t * 1.7) * 0.3; break;
      case 'patrol': p.ll = s(ph) * 0.6; p.lr = -p.ll; p.al = -s(ph) * 0.4; p.ar = -1.25; p.bob = Math.abs(c(ph)) * 0.03; p.hy = s(t * 0.8) * 0.5; break;
      default: p.bob = s(t * 2) * 0.007; p.al = s(t * 1.3) * 0.05; p.ar = -p.al; p.hy = s(t * 0.6) * 0.2; p.tz = s(t * 0.5) * 0.02;
    }
    if (sit) { p.ll = p.lr = -1.57; }
    return sit;
  }
  const TALKING = { talk: 1, sitTalk: 1, call: 1, sitCall: 1, cheer: 1, protest: 1 }, EATING = { eat: 1, sitEat: 1 };
  function updateFace(w, c, dtR, anim) {
    const st = w.step || {}, n = w.needs, mood = w.mood == null ? 60 : w.mood;
    let emo = w.emo && w.emo.ttl > 0 ? w.emo.k : null;
    if (w.emo && w.emo.ttl > 0) w.emo.ttl -= dtR;
    if (!emo) emo = st.sleep ? 'sleep' : w.fear > 60 ? 'scared' : mood > 70 ? 'happy' : mood < 26 ? 'angry' : mood < 40 ? 'sad' : 'calm';
    let eye = 1, brow = 0, by = 0, mx = 1, my = 0.4;
    if (emo === 'happy') { by = 0.012; mx = 1.25; my = 1; } else if (emo === 'sad') { brow = 0.45; mx = 0.8; my = -0.8; } else if (emo === 'angry') { brow = -0.5; by = -0.012; mx = 0.9; my = -0.7; }
    else if (emo === 'scared' || emo === 'shock') { brow = 0.3; by = 0.022; mx = 0.55; my = 2.2; eye = 1.25; } else if (emo === 'sleep') { eye = 0.1; mx = 0.5; my = 1.4; }
    if (n && n.energy < 25 && emo !== 'sleep') eye = Math.min(eye, 0.5);
    if (TALKING[anim]) { my = 0.5 + Math.abs(Math.sin(c.t * 9)) * 1.7; mx = Math.min(mx, 0.85); } else if (EATING[anim]) { my = 0.4 + Math.abs(Math.sin(c.t * 7)) * 0.9; mx = 0.7; }
    c.blinkT -= dtR; if (c.blinkT < 0) c.blinkT = RND(2.2, 5.5); if (c.blinkT < 0.11) eye = Math.min(eye, 0.1);
    const k = Math.min(1, dtR * 14);
    c.fe += (eye - c.fe) * Math.min(1, dtR * 30); c.fb += (brow - c.fb) * k; c.fby += (by - c.fby) * k; c.fmx += (mx - c.fmx) * k; c.fmy += (my - c.fmy) * k;
    c.eyes.scale.y = c.fe; c.browL.rotation.z = -c.fb; c.browR.rotation.z = c.fb; c.browL.position.y = c.browR.position.y = 0.066 + c.fby;
    c.mouth.scale.set(c.fmx, Math.abs(c.fmy) < 0.25 ? (c.fmy < 0 ? -0.25 : 0.25) : c.fmy, 1);
  }
  function updateChar(w, dtR, dtS, detail) {
    let c = w.char; if (!c) c = w.char = makeChar(w.look);
    const vis = w.state === 'in'; c.root.visible = vis; if (!vis) return;
    c.t += dtS + dtR * 0.15;
    const ph = (w.walked || 0) * 5.4;
    let anim = w.anim;
    if (anim === 'walk') { if (w.step && w.step.run) anim = 'run'; else if (w.prop === 'mug') anim = 'walkMug'; else if (w.prop === 'umbrella') anim = 'walkUmb'; else if (w.prop === 'flash') anim = 'patrol'; }
    const sit = poseFor(anim, c.t, ph, c.tgt);
    if (sit !== c.wasSit) { c.wasSit = sit; c.sitT = 0.4; }
    if (c.sitT > 0) c.sitT -= dtR;
    const k = Math.min(1, dtR * 13), a = c.cur, b = c.tgt;
    for (const key in a) a[key] += (b[key] - a[key]) * k;
    let df = w.face - c.face; while (df > Math.PI) df -= Math.PI * 2; while (df < -Math.PI) df += Math.PI * 2; c.face += df * Math.min(1, dtR * 11);
    c.root.position.set(w.x, 0, w.z); c.root.rotation.y = c.face;
    const dip = c.sitT > 0 ? Math.sin(Math.PI * c.sitT / 0.4) : 0;
    c.hip.position.y = 0.5 + a.bob - dip * 0.07;
    c.legL.rotation.x = a.ll; c.legR.rotation.x = a.lr;
    c.armL.rotation.x = a.al; c.armR.rotation.x = a.ar; c.armL.rotation.z = a.alz; c.armR.rotation.z = a.arz;
    c.torso.rotation.set(a.lean + dip * 0.22, a.tw, a.tz); c.torso.scale.y = 1 + Math.sin(c.t * 1.7) * 0.012;
    c.head.rotation.set(a.hx, a.hy, a.hz);
    c.tie.visible = c.baseTie || (G.policies.dressCode && !!w.seat);
    c.browL.visible = c.browR.visible = c.mouth.visible = detail; if (detail) updateFace(w, c, dtR, anim); else c.eyes.scale.y = w.step && w.step.sleep ? 0.1 : 1;
    for (const n in c.props) c.props[n].visible = false;
    if (w.prop) prop(c, w.prop).visible = true;
    c.puffT -= dtS;
    if (c.puffT <= 0) {
      const fx = Math.sin(c.face), fz = Math.cos(c.face);
      if (w.fx === 'steam') { c.puffT = 0.5; puff(w.x + fx * 0.6 + RND(-0.2, 0.2), 1.25, w.z + fz * 0.6 + RND(-0.2, 0.2)); }
      else if (w.fx) { c.puffT = 1.1; puff(w.x + fx * 0.3, 1.3, w.z + fz * 0.3); }
      else if (w.prop === 'mug' && (anim === 'sitDrink' || anim === 'drink')) { c.puffT = 1.6; puff(w.x + fx * 0.32, sit ? 1.05 : 1.2, w.z + fz * 0.32, 0.9, 0.3); }
      else if (w.sick && w.sick > 0 && Math.random() < 0.3) { c.puffT = 3; puff(w.x + fx * 0.25, 1.4, w.z + fz * 0.25, 0.5, 0.2); }
      else c.puffT = 0.4;
    }
  }

  /* ================= camera / frame ================= */
  function resize() {
    const cv = renderer.domElement, Q = QUAL[quality]; W = cv.clientWidth || 800; H = cv.clientHeight || 600;
    dpr = Math.min(window.devicePixelRatio || 1, Q.dprMax) * Q.scale;
    const ss = Q.ss > 1 && dpr < 1.5 ? Q.ss : 1;
    const px = W * H * dpr * dpr * ss * ss; if (px > Q.maxPx) dpr *= Math.sqrt(Q.maxPx / px);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    const rw = Math.max(4, Math.round(W * dpr * ss)), rh = Math.max(4, Math.round(H * dpr * ss));
    colorRT.setSize(rw, rh); normRT.setSize(rw, rh);
    postMat.uniforms.uRes.value.set(rw, rh); postMat.uniforms.uPx.value = Math.max(0.75, dpr); postMat.uniforms.uSS.value = ss; ssCur = ss;
    if (postMat.defines.SAMPLES !== Q.samples || postMat.defines.GLOW !== Q.glow) { postMat.defines.SAMPLES = Q.samples; postMat.defines.GLOW = Q.glow; postMat.needsUpdate = true; }
    if (sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    renderer.shadowMap.needsUpdate = true; wxKind = '';
  }
  function setQuality(q, auto) { quality = clamp(q, 0, 2); if (!auto) { autoQ = false; saveGfx(); } slowFrames = 0; resize(); }
  function setFps(v) { fpsCap = v; saveGfx(); }
  function applyCamera() {
    const bb = World.meta.bounds; cam.tx = clamp(cam.tx, bb.x0 * CELL, (bb.x1 + 1) * CELL); cam.tz = clamp(cam.tz, bb.z0 * CELL, (bb.z1 + 1) * CELL); cam.viewH = clamp(cam.viewH, 6, 44);
    const asp = W / H, hh = cam.viewH / 2;
    camera.left = -hh * asp; camera.right = hh * asp; camera.top = hh; camera.bottom = -hh; camera.updateProjectionMatrix();
    camera.position.set(cam.tx, 0.9, cam.tz).addScaledVector(CAM_DIR, 120); camera.lookAt(cam.tx, 0.9, cam.tz); camera.updateMatrixWorld();
  }
  function project(x, y, z) { tmpV.set(x, y, z).project(camera); return { x: (tmpV.x * 0.5 + 0.5) * W, y: (-tmpV.y * 0.5 + 0.5) * H }; }
  const ppm = () => H / cam.viewH;
  function pan(dxPx, dyPx) { const k = 1 / ppm(); cam.tx += (-RIGHT.x * dxPx - FWD.x * dyPx / SIN_EL * -1) * k; cam.tz += (-RIGHT.z * dxPx - FWD.z * dyPx / SIN_EL * -1) * k; cam.follow = null; }
  function zoom(f) { cam.viewH = clamp(cam.viewH * f, 6, 44); }
  function focus(x, z, viewH) { cam.goal = { x, z, v: viewH || null }; }
  function setUpgrade(id, on) {
    if (id === 'chairs') { if (upMeshes.chairsA) upMeshes.chairsA.forEach(m => m.visible = !on); if (upMeshes.chairsB) upMeshes.chairsB.forEach(m => m.visible = on); return; }
    (upMeshes[id] || []).forEach(m => m.visible = on);
  }

  let brokeT = 0, slowT = 0;
  function frame(dtR, dtS, list, sel, hov) {
    time += dtR; frameN++;
    if (cam.follow && cam.follow.state === 'in') { cam.tx += (cam.follow.x - cam.tx) * Math.min(1, dtR * 5); cam.tz += (cam.follow.z - cam.tz) * Math.min(1, dtR * 5); }
    else if (cam.goal) { const g = cam.goal, k = Math.min(1, dtR * 6); cam.tx += (g.x - cam.tx) * k; cam.tz += (g.z - cam.tz) * k; if (g.v) cam.viewH += (g.v - cam.viewH) * k; if (Math.abs(g.x - cam.tx) + Math.abs(g.z - cam.tz) < 0.03) cam.goal = null; }
    applyCamera();
    setTime(G.minute, dtR); updateShafts(); updatePuffs(Math.max(dtS, dtR * 0.4)); updateWeather(dtR);
    const detail = ppm() * dpr > 46;
    for (const w of list) updateChar(w, dtR, dtS, detail);
    updateDoors(dtR, list);
    if (frameN % 8 === 0) updateScreens(list);
    if (frameN % 45 === 0) { updateStickers(); updateClutter(list); }
    // smoke from broken devices
    brokeT -= dtR; if (brokeT <= 0) { brokeT = 0.6; const bs = brokenSpots; if (G.broken.printer && bs.printer) puff(bs.printer[0], 1.0, bs.printer[1], 1.6); if (G.broken.coffee && bs.coffee) puff(bs.coffee[0], 1.5, bs.coffee[1], 1.6); }
    // night watch: the guard's flashlight
    const g = G.night ? list.find(w => w.prop === 'flash' && w.state === 'in') : null;
    flashMesh.visible = !!g; if (g) { flashMesh.position.set(g.x + Math.sin(g.char.face) * 1.5, 0.035, g.z + Math.cos(g.char.face) * 1.5); flashMat.uniforms.uK.value = 0.5 * nightK; }
    const place = (r, w, s) => { if (w && w.state === 'in') { r.visible = true; r.position.set(w.x, 0.035, w.z); r.scale.setScalar(s); } else r.visible = false; };
    place(ring, sel, 1 + Math.sin(time * 5) * 0.06); place(hoverRing, hov && hov !== sel ? hov : null, 0.92);
    for (let i = 0; i < dirtPool.length; i++) { const d = G.dirt[i], m = dirtPool[i]; if (d) { m.visible = true; m.position.set(d.x, 0.022 + i * 0.0002, d.z); m.scale.set(d.r * 2, 1, d.r * 1.5); m.rotation.y = d.rot; } else m.visible = false; }
    puffMat.size = clamp(ppm() * 0.2, 5, 30) * dpr * ssCur;
    postMat.uniforms.uTime.value = time;
    // pass 1: normals + depth (opaque layer only)
    camera.layers.set(0); scene.overrideMaterial = normalMat;
    renderer.setRenderTarget(normRT); renderer.render(scene, camera);
    // pass 2: lit colour with shadows (the shadow map is refreshed every Nth frame on the cheaper presets)
    scene.overrideMaterial = null; camera.layers.enableAll(); if (frameN % QUAL[quality].shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(colorRT); renderer.render(scene, camera);
    // pass 3: comic composite
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
    // auto quality: only steps down, and only until the player picks a preset by hand
    if (autoQ && frameN > 40) { slowT = dtR > (fpsCap === 30 ? 0.05 : 0.03) ? slowT + dtR : Math.max(0, slowT - dtR * 2); if (slowT > 2.5 && quality > 0) { slowT = 0; setQuality(quality - 1, true); } }
  }
  return { dbg: () => ({ scene, sun, renderer, camera, upMeshes, postMat, amb, hemi, doors, screens }), init, rebuild, frame, resize, project, pan, zoom, focus, cam, ppm, setUpgrade, removeChar, setQuality, setFps, QUAL, store,
    get quality() { return quality; }, get fpsCap() { return fpsCap; }, get size() { return { W, H }; } };
})();
