/* ================= SCENE: static geometry builder ================= */
const _col = new THREE.Color();
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v3 = new THREE.Vector3(), _s3 = new THREE.Vector3(), _n3 = new THREE.Matrix3();
const nonIdx = g => g.index ? g.toNonIndexed() : g;
const UBOX = nonIdx(new THREE.BoxGeometry(1, 1, 1));
const UCYL = nonIdx(new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
const UTAP = nonIdx(new THREE.CylinderGeometry(0.5, 0.36, 1, 12));
const UCONE = nonIdx(new THREE.CylinderGeometry(0.12, 0.5, 1, 12));
const UICO = nonIdx(new THREE.IcosahedronGeometry(0.5, 1));
const USPH = nonIdx(new THREE.SphereGeometry(0.5, 14, 10));
const UCAP = nonIdx(new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.52));

class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(src, hex, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
    _col.setHex(hex);
    _m4.compose(_v3.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s3.set(sx, sy, sz));
    _n3.getNormalMatrix(_m4);
    const P = src.attributes.position.array, Nn = src.attributes.normal.array, m = _m4.elements, n = _n3.elements;
    for (let i = 0; i < P.length; i += 3) {
      const px = P[i], py = P[i + 1], pz = P[i + 2];
      this.p.push(m[0] * px + m[4] * py + m[8] * pz + m[12], m[1] * px + m[5] * py + m[9] * pz + m[13], m[2] * px + m[6] * py + m[10] * pz + m[14]);
      const nx = Nn[i], ny = Nn[i + 1], nz = Nn[i + 2];
      let ax = n[0] * nx + n[3] * ny + n[6] * nz, ay = n[1] * nx + n[4] * ny + n[7] * nz, az = n[2] * nx + n[5] * ny + n[8] * nz;
      const l = Math.hypot(ax, ay, az) || 1;
      this.n.push(ax / l, ay / l, az / l);
      this.c.push(_col.r, _col.g, _col.b);
    }
    return this;
  }
  box(x, y, z, sx, sy, sz, hex, ry, rx, rz) { return this.add(UBOX, hex, x, y, z, sx, sy, sz, ry || 0, rx || 0, rz || 0); }
  cyl(x, y0, z, r, h, hex, src) { return this.add(src || UCYL, hex, x, y0 + h / 2, z, r * 2, h, r * 2); }
  ball(x, y, z, r, hex, sy) { return this.add(UICO, hex, x, y, z, r * 2, r * 2 * (sy || 1), r * 2); }
  quad(x0, z0, x1, z1, y, hex) {
    _col.setHex(hex);
    const v = [x0, z0, x0, z1, x1, z1, x0, z0, x1, z1, x1, z0];
    for (let i = 0; i < 12; i += 2) { this.p.push(v[i], y, v[i + 1]); this.n.push(0, 1, 0); this.c.push(_col.r, _col.g, _col.b); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}

let _seed = 12345;
const srand = () => { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; };
const spick = a => a[Math.floor(srand() * a.length)];

const FLOORS = {
  open: [0x66749a, 0x5f6d92], meet: [0x3f8a8c, 0x3a8183], boss: [0xb9824f, 0xaa7545], lobby: [0xd8d2ca, 0xc6bfb6],
  canteen: [0xefe7d6, 0x7dbdb0], kitchen: [0xd9dde2, 0xc6ccd3], break: [0xcf9f68, 0xc29259], wc: [0xc3dae3, 0xadc9d4],
  server: [0x414758, 0x393e4e], store: [0x97949a, 0x8b888e],
};
const WALL_H = 3.0, WIN_Y0 = 0.7, WIN_Y1 = 2.65;

function buildStatic() {
  const L = {};                                     // layers: base + upgrades, each {g: lit, e: emissive}
  ['base', 'chairsA', 'chairsB', 'plants', 'kicker', 'vending', 'server', 'coffee2', 'aircon', 'cctv', 'stove'].forEach(k => L[k] = { g: new Geo(), e: new Geo() });
  const win = new Geo(), lampG = new Geo(), snow = new Geo(), screens = [], doorList = [], spots = {}; let board = null;
  const SE = SEASONS[G.season || 0];
  let g = L.base.g, e = L.base.e;
  const use = k => { g = L[k].g; e = L[k].e; };
  const W = World, C = CELL;
  const rc = f => ({ cx: (f.x0 + f.x1 + 1) / 2 * C, cz: (f.z0 + f.z1 + 1) / 2 * C, sx: (f.x1 - f.x0 + 1) * C, sz: (f.z1 - f.z0 + 1) * C });

  /* ---- island slab + floors ---- */
  _seed = 12345;
  const M = W.meta, B = M.bounds, BL = M.bld, bw = (B.x1 - B.x0 + 1) * C, bd = (B.z1 - B.z0 + 1) * C;
  g.box(B.x0 * C + bw / 2, -0.36, B.z0 * C + bd / 2, bw, 0.7, bd, 0x15121c);
  for (let z = B.z0; z <= B.z1; z++) for (let x = B.x0; x <= B.x1; x++) {
    const i = W.I(x, z); let col;
    if (W.wall[i]) continue;
    const r = W.roomOf[i];
    if (W.door[i]) col = 0x3a3446;
    else if (r >= 0) {
      const id = W.ROOMS[r].id, pal = FLOORS[id];
      let k;
      if (id === 'boss' || id === 'break') k = (z % 2);                               // planks
      else if (id === 'lobby') k = ((x >> 1) + (z >> 1)) & 1;                          // big tiles
      else if (id === 'open' || id === 'meet') k = ((x >> 1) + (z >> 1)) & 1;
      else k = (x + z) & 1;
      col = pal[k];
    } else {
      const inB = x > BL.x0 && x < BL.x1 && z > BL.z0 && z < BL.z1;
      if (inB) col = 0x3a3446;
      else { col = M.ground(x, z); if (!col) { col = SE.grass[((x >> 1) + (z >> 1)) & 1]; snow.quad(x * C, z * C, (x + 1) * C, (z + 1) * C, 0.012, 0xffffff); } }                 // paving or grass
    }
    g.quad(x * C, z * C, (x + 1) * C, (z + 1) * C, 0, col);
  }
  for (const [x, z] of M.parkingLines) g.box(x, 0.006, z, 0.06, 0.01, 4.4, 0xe9e4da);

  /* ---- walls ---- */
  const isW = (x, z) => W.inb(x, z) && W.wall[W.I(x, z)] > 0;
  for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
    const k = W.wall[W.I(x, z)]; if (!k) continue;
    const hx = isW(x - 1, z) || isW(x + 1, z), hz = isW(x, z - 1) || isW(x, z + 1);
    const sx = hx ? C : 0.3, sz = hz ? C : 0.3, cx = (x + 0.5) * C, cz = (z + 0.5) * C;
    if (k === 1) {
      const winN = z === 2 && W.isWinN(x), winW = x === 2 && W.isWinW(z);
      g.box(cx, WIN_Y0 / 2, cz, sx, WIN_Y0, sz, 0xcfc7ba);
      if (winN || winW) {
        g.box(cx, (WIN_Y1 + WALL_H) / 2, cz, sx, WALL_H - WIN_Y1, sz, 0xefe9e0);
        if (winN) { win.box(cx, (WIN_Y0 + WIN_Y1) / 2, cz, C, WIN_Y1 - WIN_Y0, 0.05, 0xffffff); g.box(cx, WIN_Y0 + 0.02, cz, C, 0.05, 0.36, INK); }
        else { win.box(cx, (WIN_Y0 + WIN_Y1) / 2, cz, 0.05, WIN_Y1 - WIN_Y0, C, 0xffffff); g.box(cx, WIN_Y0 + 0.02, cz, 0.36, 0.05, C, INK); }
      } else g.box(cx, (WIN_Y0 + WALL_H) / 2, cz, sx, WALL_H - WIN_Y0, sz, 0xefe9e0);
      g.box(cx, WALL_H + 0.04, cz, sx + 0.06, 0.08, sz + 0.06, INK);
    } else {
      const h = k === 2 ? 0.4 : 0.72;
      g.box(cx, h / 2, cz, sx, h, sz, k === 2 ? 0xcfc7ba : 0xe9e3d9);
      g.box(cx, h + 0.03, cz, sx + 0.05, 0.06, sz + 0.05, INK);
    }
  }
  // window mullions
  for (const [a, b] of W.WIN_N) for (const x of [a, (a + b + 1) / 2, b + 1]) g.box(x * C, (WIN_Y0 + WIN_Y1) / 2, 1.25, 0.06, WIN_Y1 - WIN_Y0, 0.12, INK);
  for (const [a, b] of W.WIN_W) for (const z of [a, (a + b + 1) / 2, b + 1]) g.box(1.25, (WIN_Y0 + WIN_Y1) / 2, z * C, 0.12, WIN_Y1 - WIN_Y0, 0.06, INK);

  /* ---- furniture ---- */
  const plant = (cx, cz, big) => {
    const s = big ? 1.25 : 1;
    g.cyl(cx, 0, cz, 0.17 * s, 0.32 * s, spick([0xe8e2d6, 0xc8553d, 0x2f2a3a]), UTAP);
    const gr = [0x3fa34d, 0x2f8f46, 0x57b85f];
    g.cyl(cx, 0.3 * s, cz, 0.025, 0.35 * s, 0x5a4632);
    g.ball(cx, 0.78 * s, cz, 0.24 * s, spick(gr), 1.2);
    g.ball(cx + 0.14 * s, 0.6 * s, cz + 0.06, 0.17 * s, spick(gr));
    g.ball(cx - 0.12 * s, 0.66 * s, cz - 0.08, 0.16 * s, spick(gr));
    g.ball(cx + 0.02, 1.02 * s, cz - 0.03, 0.15 * s, spick(gr), 1.3);
  };
  const chair = (f, G2, col, ergo) => {
    const cx = (f.x0 + 0.5) * C, cz = (f.z0 + 0.5) * C, bx = cx - Math.sin(f.face) * 0.21, bz = cz - Math.cos(f.face) * 0.21;
    G2.box(cx, 0.44, cz, 0.42, 0.07, 0.42, col);
    G2.box(bx, ergo ? 0.78 : 0.72, bz, 0.42, ergo ? 0.6 : 0.46, 0.06, col, f.face);
    if (ergo) G2.box(bx, 1.16, bz, 0.26, 0.12, 0.07, 0x0f766e, f.face);
    G2.cyl(cx, 0.04, cz, 0.035, 0.38, INK);
    G2.box(cx, 0.04, cz, 0.42, 0.04, 0.06, INK); G2.box(cx, 0.04, cz, 0.06, 0.04, 0.42, INK);
  };
  for (const f of W.furn) {
    const { cx, cz, sx, sz } = rc(f);
    use('base');
    switch (f.t) {
      case 'desk': {
        const sg = f.side === 'N' ? 1 : -1, dc = DEPTS[f.dept].color;
        g.box(cx, 0.72, cz, 1.44, 0.05, 0.92, WHITE);
        g.box(cx - 0.68, 0.35, cz, 0.05, 0.7, 0.8, INK); g.box(cx + 0.68, 0.35, cz, 0.05, 0.7, 0.8, INK);
        g.box(cx, 0.97, cz + sg * 0.47, 1.46, 0.46, 0.04, dc);
        const mz = cz + sg * 0.22;
        g.box(cx, 0.79, mz, 0.1, 0.1, 0.08, INK); g.box(cx, 1.02, mz, 0.54, 0.33, 0.04, INK);
        srand(); screens.push({ x: cx, y: 1.02, z: mz - sg * 0.024, sg, key: f.key, i: screens.length, dz: cz });
        g.box(cx, 0.757, cz - sg * 0.12, 0.36, 0.02, 0.12, 0x2a2633);
        g.box(cx + 0.28, 0.757, cz - sg * 0.12, 0.06, 0.02, 0.09, 0x2a2633);
        const r = srand();
        if (r < 0.5) g.box(cx - 0.45, 0.765, cz - sg * 0.05, 0.2, 0.03 + srand() * 0.05, 0.28, 0xffffff, srand() * 0.6 - 0.3);
        if (r > 0.3) g.cyl(cx + 0.5, 0.745, cz + sg * 0.05, 0.045, 0.1, spick([0xffd60a, 0xff2d6f, 0x27d3f5, 0xffffff]));
        if (r > 0.75) { g.cyl(cx - 0.52, 0.745, cz + sg * 0.25, 0.06, 0.09, 0xc8553d, UTAP); g.ball(cx - 0.52, 0.9, cz + sg * 0.25, 0.09, 0x3fa34d, 1.3); }
        break;
      }
      case 'chair':
        if (f.kind === 'office') { chair(f, L.chairsA.g, 0x2f2a3a, false); chair(f, L.chairsB.g, 0x14b8a6, true); }
        else if (f.kind === 'canteen') chair(f, g, 0xf2b705, false);
        else if (f.kind === 'meet') chair(f, g, 0x3a3550, false);
        else if (f.kind === 'plain') chair(f, g, 0x2f2a3a, false);
        break;
      case 'sofa': {
        const dx = Math.round(Math.sin(f.face)), dz = Math.round(Math.cos(f.face)), col = f.col;
        const alongX = dz !== 0, len = alongX ? sx : sz;
        const bx = cx + dx * 0.25, bz = cz + dz * 0.25;
        g.box(bx, 0.21, bz, alongX ? len : 1.0, 0.42, alongX ? 1.0 : len, col);
        g.box(cx - dx * 0.1, 0.62, cz - dz * 0.1, alongX ? len : 0.26, 0.5, alongX ? 0.26 : len, col);
        for (const s of [-1, 1]) g.box(bx + (alongX ? s * (len / 2 - 0.08) : 0), 0.5, bz + (alongX ? 0 : s * (len / 2 - 0.08)), alongX ? 0.16 : 0.9, 0.3, alongX ? 0.9 : 0.16, col);
        g.box(bx + dx * 0.1, 0.45, bz + dz * 0.1, alongX ? len - 0.36 : 0.7, 0.06, alongX ? 0.7 : len - 0.36, 0xf3efe8);
        break;
      }
      case 'ctable': g.box(cx, 0.34, cz, sx - 0.1, 0.05, sz + 0.2, DWOOD); g.box(cx, 0.16, cz, sx - 0.5, 0.3, 0.2, INK); g.box(cx - 0.3, 0.39, cz, 0.3, 0.03, 0.22, 0xff2d6f, 0.3); break;
      case 'printer':
        spots.printer = [cx, cz];
        g.box(cx, 0.36, cz, 0.9, 0.72, 0.8, 0xd9dde2); g.box(cx, 0.78, cz, 0.84, 0.12, 0.74, 0x3a3550);
        g.box(cx, 0.5, cz + 0.45, 0.6, 0.04, 0.3, 0xffffff); e.box(cx + 0.3, 0.845, cz + 0.2, 0.16, 0.012, 0.1, 0x7cf7c0);
        break;
      case 'shelf':
        g.box(cx, 0.8, cz, 0.42, 1.6, sz, 0x4a3b52); g.box(cx, 1.62, cz, 0.46, 0.05, sz + 0.04, INK);
        for (let k = 0; k < 6; k++) g.box(cx, 1.76, cz - sz / 2 + 0.4 + k * 0.8 + srand() * 0.2, 0.34, 0.22 + srand() * 0.1, 0.42, spick([0xc79a63, 0xb98558, 0xd9dde2]));
        break;
      case 'cooler': g.box(cx, 0.5, cz, 0.34, 1.0, 0.34, WHITE); g.cyl(cx, 1.0, cz, 0.13, 0.36, 0x6ec6ff); e.box(cx, 0.72, cz - 0.175, 0.1, 0.05, 0.01, 0x7cf7c0); break;
      case 'board': {
        const z = 1.43;
        g.box(cx, 1.55, z, sx + 0.5, 0.95, 0.05, INK); g.box(cx, 1.55, z + 0.03, sx + 0.4, 0.85, 0.02, 0xffffff);
        if (!board) board = { x: cx, z: z + 0.046 };
        break;
      }
      case 'plant': plant(cx, cz, true); break;
      case 'bin': g.cyl(cx, 0, cz, 0.13, 0.32, 0x2f2a3a, UTAP); break;
      case 'mtable':
        g.box(cx, 0.72, cz, sx - 0.2, 0.06, sz - 0.2, 0x4a3b52); g.box(cx, 0.35, cz, 0.5, 0.7, 0.5, INK);
        g.box(cx - 0.5, 0.77, cz - 0.3, 0.3, 0.02, 0.22, 0xffffff, 0.3); g.box(cx + 0.4, 0.77, cz + 0.4, 0.3, 0.02, 0.22, 0xffffff, -0.4);
        g.cyl(cx, 0.75, cz, 0.12, 0.05, 0x2a2633); e.box(cx, 0.805, cz, 0.06, 0.01, 0.06, 0xff2d6f);
        break;
      case 'flip': g.box(cx, 1.2, cz, 0.06, 1.0, 0.7, 0xffffff, 0.5); g.cyl(cx, 0, cz, 0.03, 1.0, INK); g.box(cx, 1.2, cz, 0.02, 0.5, 0.4, 0xff2d6f, 0.5); break;
      case 'bossdesk':
        g.box(cx, 0.75, cz, 2.0, 0.07, 1.0, 0x7a4a2e); g.box(cx, 0.36, cz + 0.42, 1.9, 0.72, 0.08, 0x4a2c1e);
        g.box(cx - 0.93, 0.36, cz, 0.08, 0.72, 0.9, 0x4a2c1e); g.box(cx + 0.93, 0.36, cz, 0.08, 0.72, 0.9, 0x4a2c1e);
        g.box(cx, 0.82, cz + 0.36, 0.5, 0.09, 0.05, 0xd9a400);                             // nameplate
        g.box(cx + 0.55, 0.8, cz - 0.05, 0.3, 0.03, 0.4, 0xffffff, 0.2); g.box(cx + 0.6, 0.83, cz - 0.02, 0.3, 0.03, 0.4, 0xf0e9dc, -0.2);
        g.cyl(cx - 0.7, 0.78, cz + 0.2, 0.08, 0.03, INK); g.cyl(cx - 0.7, 0.8, cz + 0.2, 0.015, 0.4, INK); lampG.add(UCONE, 0xffffff, cx - 0.7, 1.26, cz + 0.2, 0.34, 0.2, 0.34);
        g.box(cx - 0.1, 0.8, cz - 0.1, 0.5, 0.02, 0.32, 0x2a2633); g.box(cx - 0.1, 0.97, cz + 0.07, 0.5, 0.32, 0.02, 0x2a2633, 0, 0.2); e.box(cx - 0.1, 0.97, cz + 0.05, 0.44, 0.26, 0.01, 0xbfd7ff, 0, 0.2);
        g.cyl(cx + 0.2, 0.785, cz + 0.2, 0.05, 0.1, 0xff2d6f);
        // boss chair
        g.box(cx, 0.44, cz - 0.75, 0.56, 0.1, 0.52, 0xb5173c); g.box(cx, 0.95, cz - 1.0, 0.56, 1.0, 0.09, 0xb5173c); g.cyl(cx, 0.04, cz - 0.75, 0.05, 0.36, INK); g.box(cx, 0.04, cz - 0.75, 0.5, 0.05, 0.5, INK);
        break;
      case 'bshelf':
        g.box(cx, 0.9, cz, 0.42, 1.8, sz, 0x4a2c1e);
        for (let k = 0; k < 4; k++) { const z = cz - sz / 2 + 0.3 + k * 0.6; g.cyl(cx, 1.8, z, 0.06, 0.05, INK); g.cyl(cx, 1.85, z, 0.035, 0.16, 0xd9a400); g.ball(cx, 2.07, z, 0.08, 0xffd60a); }
        break;
      case 'rug': g.box(cx, 0.008, cz, sx, 0.016, sz, 0x8c1c3f); g.box(cx, 0.012, cz, sx - 0.3, 0.016, sz - 0.3, 0xa82a52); g.box(cx, 0.016, cz, sx - 0.7, 0.016, sz - 0.7, 0x8c1c3f); break;
      case 'guarddesk': g.box(cx, 0.5, cz, sx, 1.0, 0.44, 0x2f2a3a); g.box(cx, 1.02, cz, sx + 0.06, 0.05, 0.5, INK); g.box(cx - 0.2, 1.2, cz + 0.05, 0.36, 0.26, 0.04, INK, 0.2); e.box(cx - 0.2, 1.2, cz + 0.025, 0.3, 0.2, 0.01, 0x9fe3ff, 0.2); break;
      case 'reception':
        g.box(cx, 0.52, cz, sx, 1.04, sz, WHITE); g.box(cx + 0.02, 0.78, cz, sx + 0.04, 0.16, sz + 0.04, 0xffd60a); g.box(cx, 1.07, cz, sx + 0.1, 0.06, sz + 0.1, INK);
        g.box(cx + 0.02, 0.4, cz, sx + 0.03, 0.08, sz + 0.03, INK);
        g.box(cx - 0.3, 1.26, cz + 0.4, 0.04, 0.3, 0.46, INK); e.box(cx - 0.325, 1.26, cz + 0.4, 0.01, 0.24, 0.4, 0xbfd7ff);
        g.cyl(cx + 0.1, 1.1, cz - 0.8, 0.07, 0.16, 0xe8e2d6, UTAP); g.ball(cx + 0.1, 1.36, cz - 0.8, 0.12, 0xff5fa2, 1.2);
        break;
      case 'mat':
        g.box(cx, 0.008, cz, sx, 0.016, sz, INK);
        for (let k = 0; k < 6; k++) g.box(cx - sx / 2 + 0.08 + k * 0.17, 0.012, cz, 0.07, 0.016, sz - 0.1, 0xffd60a);
        break;
      case 'kitchenette':
        spots.coffee = [cx - 0.05, cz - 1.25];
        g.box(cx, 0.45, cz - 0.5, 1.0, 0.9, sz - 1.0, 0x3a3550); g.box(cx + 0.02, 0.92, cz - 0.5, 1.04, 0.05, sz - 1.0, WHITE);
        g.box(cx, 0.95, cz + sz / 2 - 0.5, 0.96, 1.9, 0.96, 0xf3f6f8); g.box(cx + 0.49, 1.2, cz + sz / 2 - 0.2, 0.03, 0.5, 0.05, STEEL);   // fridge
        g.box(cx - 0.05, 1.2, cz - 1.25, 0.4, 0.5, 0.45, INK); g.box(cx + 0.16, 1.05, cz - 1.25, 0.08, 0.1, 0.3, 0xd7263d); e.box(cx + 0.16, 1.36, cz - 1.25, 0.02, 0.05, 0.2, 0xff2d6f); // coffee machine at z cells 35..36
        g.box(cx - 0.05, 1.1, cz + 0.25, 0.42, 0.3, 0.55, 0xcfd3d6); g.box(cx + 0.165, 1.1, cz + 0.18, 0.02, 0.22, 0.36, 0x2a2633);   // microwave
        g.box(cx - 0.1, 0.97, cz - 1.8, 0.5, 0.04, 0.4, STEEL);                                                                       // sink
        for (let k = 0; k < 4; k++) g.cyl(cx + 0.25, 0.945, cz - 0.8 + k * 0.12, 0.04, 0.1, spick([0xffffff, 0xffd60a, 0x27d3f5]));
        use('coffee2'); g.box(cx - 0.02, 1.27, cz - 1.25, 0.5, 0.64, 0.56, 0xd7263d); g.box(cx + 0.24, 1.3, cz - 1.25, 0.04, 0.4, 0.4, STEEL); g.cyl(cx - 0.02, 1.59, cz - 1.25, 0.14, 0.18, 0x2a2633); e.box(cx + 0.262, 1.46, cz - 1.25, 0.01, 0.06, 0.26, 0xffd60a);
        break;
      case 'htable': g.cyl(cx, 1.02, cz, 0.62, 0.05, WHITE); g.cyl(cx, 0, cz, 0.06, 1.02, INK); g.cyl(cx, 0, cz, 0.3, 0.04, INK); g.cyl(cx + 0.2, 1.07, cz - 0.1, 0.045, 0.1, 0xffd60a); g.box(cx - 0.2, 1.08, cz + 0.15, 0.22, 0.03, 0.16, 0xff2d6f, 0.4); break;
      case 'counter':
        g.box(cx, 0.45, cz, sx, 0.9, 0.5, 0xe9e4da); g.box(cx, 0.92, cz, sx + 0.04, 0.05, 0.58, STEEL); g.box(cx, 0.6, cz - 0.27, sx, 0.1, 0.04, 0xff7a45);
        g.box(cx, 0.86, cz - 0.42, sx - 0.4, 0.03, 0.26, STEEL);
        for (let k = 0; k < 9; k++) { const x = cx - sx / 2 + 0.6 + k * 0.75; g.box(x, 0.98, cz, 0.5, 0.08, 0.36, 0x8d949c); g.box(x, 1.0, cz, 0.44, 0.07, 0.3, [0xc8553d, 0xf2b705, 0x62a84f, 0x8b5a2b, 0xf3efe8, 0xd9603b, 0xf6ad55, 0x7dbdb0, 0xb5452e][k]); }
        g.box(cx + sx / 2 - 0.5, 1.07, cz, 0.36, 0.26, 0.34, 0x2a2633); e.box(cx + sx / 2 - 0.5, 1.12, cz - 0.175, 0.24, 0.1, 0.01, 0x7cf7c0);
        break;
      case 'table': g.box(cx, 0.72, cz, 1.4, 0.05, 0.9, WHITE); g.cyl(cx, 0, cz, 0.06, 0.72, INK); g.box(cx, 0.03, cz, 0.8, 0.05, 0.5, INK); g.cyl(cx, 0.745, cz, 0.05, 0.1, 0xff2d6f); g.cyl(cx + 0.1, 0.745, cz + 0.05, 0.03, 0.08, 0xffffff); break;
      case 'stove':
        g.box(cx, 0.45, cz, 0.96, 0.9, sz, STEEL); g.box(cx, 0.92, cz, 1.0, 0.04, sz, 0x2a2633);
        for (let k = 0; k < 4; k++) { const z = cz - sz / 2 + 0.4 + k * 0.6; g.cyl(cx + 0.05, 0.94, z, 0.17, 0.02, INK); if (k !== 2) { g.cyl(cx + 0.05, 0.96, z, 0.15, 0.18, k === 1 ? 0xd7263d : 0x8d949c); g.cyl(cx + 0.05, 1.14, z, 0.16, 0.02, 0x5c6168); } }
        g.box(cx - 0.3, 1.7, cz, 0.5, 0.4, sz, STEEL);
        use('stove'); g.box(cx + 0.49, 0.5, cz, 0.03, 0.5, sz - 0.2, 0xd7263d); e.box(cx + 0.51, 0.82, cz, 0.01, 0.05, sz - 0.6, 0xffd60a);
        break;
      case 'island':
        g.box(cx, 0.45, cz, sx, 0.9, sz - 0.1, STEEL); g.box(cx, 0.92, cz, sx + 0.04, 0.04, sz, 0xd9dde2);
        g.box(cx - 0.6, 0.96, cz, 0.5, 0.04, 0.34, WOOD); g.box(cx - 0.6, 0.99, cz, 0.2, 0.04, 0.1, 0x62a84f); g.cyl(cx + 0.3, 0.94, cz, 0.16, 0.12, 0xffffff, UTAP); g.cyl(cx + 0.8, 0.94, cz + 0.1, 0.12, 0.1, 0xd7263d, UTAP);
        break;
      case 'fridge': g.box(cx, 1.0, cz, sx - 0.06, 2.0, sz - 0.06, 0xdfe6ea); g.box(cx - 0.2, 1.1, cz - sz / 2, 0.04, 0.6, 0.05, STEEL); break;
      case 'sink': g.box(cx, 0.45, cz, sx, 0.9, 0.5, STEEL); g.box(cx - 0.5, 0.91, cz, 0.7, 0.03, 0.36, 0x5c6168); for (let k = 0; k < 5; k++) g.cyl(cx + 0.3 + k * 0.03, 0.9 + k * 0.025, cz, 0.13, 0.02, 0xffffff); break;
      case 'toilet': g.box(cx, 0.22, cz - 0.02, 0.36, 0.44, 0.44, 0xffffff); g.box(cx, 0.55, cz + 0.17, 0.4, 0.5, 0.14, 0xffffff); break;
      case 'wcwall': g.box(cx, 0.75, cz, 0.08, 1.5, sz, 0x7fa9b8); g.box(cx, 1.52, cz, 0.12, 0.05, sz + 0.04, INK); break;
      case 'wsink': g.box(cx, 0.8, cz, 0.4, 0.14, sz - 0.1, 0xffffff); g.box(cx, 0.4, cz, 0.12, 0.8, 0.12, 0xdfe6ea); break;
      case 'rack':
        for (let k = 0; k < 5; k++) {
          const z = cz - sz / 2 + 0.35 + k * 0.7;
          g.box(cx, 1.0, z, 0.9, 2.0, 0.64, 0x15121c); g.box(cx + 0.455, 1.0, z, 0.02, 1.8, 0.54, 0x2a2633);
          for (let j = 0; j < 14; j++) if (srand() < 0.8) e.box(cx + 0.47, 0.25 + Math.floor(j / 2) * 0.24 + 0.1, z - 0.18 + (j % 2) * 0.22 + srand() * 0.08, 0.01, 0.03, 0.06, spick([0x35e08c, 0x35e08c, 0x27d3f5, 0xffd60a, 0xff2d6f]));
        }
        break;
      case 'sshelf':
        g.box(cx, 0.9, cz, 0.9, 0.05, sz, 0x8d949c); g.box(cx, 1.5, cz, 0.9, 0.05, sz, 0x8d949c); g.box(cx, 0.3, cz, 0.9, 0.05, sz, 0x8d949c);
        for (const z of [cz - sz / 2 + 0.03, cz, cz + sz / 2 - 0.03]) g.box(cx, 0.8, z, 0.9, 1.6, 0.05, 0x5c6168);
        for (let k = 0; k < 9; k++) g.box(cx, [0.5, 1.1, 1.7][k % 3], cz - sz / 2 + 0.4 + k * 0.33, 0.6, 0.3, 0.28, spick([0xc79a63, 0xb98558, 0x3182ce, 0xffd60a]));
        break;
      case 'cart': g.box(cx, 0.45, cz, 0.8, 0.7, 0.6, 0x3182ce); g.cyl(cx + 0.2, 0.8, cz, 0.16, 0.3, 0xffd60a, UTAP); g.cyl(cx - 0.25, 0.8, cz, 0.02, 1.1, WOOD); for (const s of [-1, 1]) g.cyl(cx + s * 0.3, 0, cz, 0.06, 0.12, INK); break;
      case 'urn': g.cyl(cx, 0, cz, 0.16, 0.75, 0x8d949c); g.cyl(cx, 0.75, cz, 0.18, 0.04, INK); break;
      case 'bench': g.box(cx, 0.42, cz, sx, 0.07, 0.42, WOOD); g.box(cx, 0.75, cz - 0.2, sx, 0.3, 0.06, WOOD); for (const s of [-1, 1]) g.box(cx + s * (sx / 2 - 0.2), 0.2, cz, 0.08, 0.4, 0.4, INK); break;
      case 'tree': {
        const h = 1.2 + srand() * 0.8, c1 = spick(SE.trees), s = (0.8 + srand() * 0.5) * SE.crown;
        g.cyl(cx, 0, cz, 0.11, h, 0x5a4632);
        if (SE.bare) { g.box(cx + 0.25, h + 0.25, cz, 0.06, 0.8, 0.06, 0x5a4632, 0, 0, -0.6); g.box(cx - 0.22, h + 0.3, cz + 0.05, 0.06, 0.7, 0.06, 0x5a4632, 0, 0, 0.55); g.cyl(cx, h, cz, 0.07, 0.7, 0x5a4632); }
        g.ball(cx, h + 0.5 * s, cz, 0.85 * s, c1); g.ball(cx + 0.4 * s, h + 0.2, cz + 0.2, 0.55 * s, c1); g.ball(cx - 0.3 * s, h + 1.0 * s, cz - 0.1, 0.55 * s, c1);
        break;
      }
      case 'car':
        g.box(cx, 0.55, cz, 1.7, 0.55, 3.7, f.col); g.box(cx, 1.05, cz - 0.2, 1.5, 0.5, 1.9, 0x1b1722); g.box(cx, 1.32, cz - 0.2, 1.4, 0.05, 1.7, f.col);
        for (const sx2 of [-1, 1]) for (const sz2 of [-1, 1]) g.add(UCYL, INK, cx + sx2 * 0.82, 0.3, cz + sz2 * 1.2, 0.6, 0.22, 0.6, 0, 0, Math.PI / 2);
        e.box(cx - 0.55, 0.62, cz + 1.86, 0.3, 0.14, 0.02, 0xfff3c4); e.box(cx + 0.55, 0.62, cz + 1.86, 0.3, 0.14, 0.02, 0xfff3c4);
        break;
      case 'lamp': g.cyl(cx, 0, cz, 0.05, 3.2, INK); g.box(cx - 0.25, 3.2, cz, 0.6, 0.06, 0.1, INK); lampG.box(cx - 0.45, 3.12, cz, 0.3, 0.1, 0.2, 0xffffff); break;
    }
  }
  /* ---- pendant lamps ---- */
  for (const [x, z] of M.lamps) { g.box(x, 2.72, z, 0.02, 0.5, 0.02, INK); g.add(UCONE, INK, x, 2.4, z, 0.5, 0.22, 0.5); lampG.cyl(x, 2.24, z, 0.19, 0.06, 0xffffff); }

  /* ---- door frames (the leaves are separate meshes, they swing) ---- */
  use('base');
  for (const d of W.doors) {
    const h = d.len / 2;
    if (d.horiz) { g.box(d.x - h - 0.03, 1.04, d.z, 0.08, 2.08, 0.16, INK); g.box(d.x + h + 0.03, 1.04, d.z, 0.08, 2.08, 0.16, INK); g.box(d.x, 2.1, d.z, d.len + 0.14, 0.08, 0.16, INK); }
    else { g.box(d.x, 1.04, d.z - h - 0.03, 0.16, 2.08, 0.08, INK); g.box(d.x, 1.04, d.z + h + 0.03, 0.16, 2.08, 0.08, INK); g.box(d.x, 2.1, d.z, 0.16, 0.08, d.len + 0.14, INK); }
    doorList.push(d);
  }
  const out = { L, win, lampG, snow, screens, doors: doorList, board, spots };

  /* ---- upgrades: where each one stands depends on the layout (the training branch has none) ---- */
  const U = M.up; if (!U) return out;
  use('plants'); for (const r of World.UPG_BLOCK.plants || []) plant((r[0] + 0.5) * C, (r[1] + 0.5) * C, true);
  for (const [a, b] of W.WIN_N) if (a < 40) { g.box((a + b + 1) / 2 * C, WIN_Y0 + 0.12, 1.5, 1.4, 0.14, 0.18, 0x7a4a2e); for (let k = 0; k < 4; k++) g.ball((a + 0.6 + k * 1.0) * C, WIN_Y0 + 0.3, 1.5, 0.12, spick([0x3fa34d, 0x57b85f, 0xff5fa2]), 1.2); }
  if (U.kicker) { use('kicker'); const cx = U.kicker[0], cz = U.kicker[1]; g.box(cx, 0.75, cz, 1.4, 0.24, 0.8, 0x2f2a3a); g.box(cx, 0.88, cz, 1.3, 0.02, 0.7, 0x2e9d6a); for (const s of [-1, 1]) for (const t of [-1, 1]) g.box(cx + s * 0.6, 0.32, cz + t * 0.3, 0.08, 0.64, 0.08, INK); for (let k = 0; k < 4; k++) { g.box(cx - 0.45 + k * 0.3, 0.98, cz, 0.02, 0.02, 1.1, STEEL); g.box(cx - 0.45 + k * 0.3, 0.94, cz + (k % 2 ? 0.15 : -0.15), 0.05, 0.1, 0.05, k % 2 ? 0xd7263d : 0x2a9fd6); } }
  if (U.vending) { use('vending'); const cx = U.vending[0], cz = U.vending[1]; g.box(cx, 0.95, cz, 0.96, 1.9, 0.44, 0xff2d6f); e.box(cx - 0.12, 1.15, cz - 0.225, 0.56, 1.1, 0.01, 0xfff3c4); g.box(cx + 0.33, 1.1, cz - 0.23, 0.14, 0.3, 0.02, INK); for (let k = 0; k < 9; k++) g.box(cx - 0.3 + (k % 3) * 0.18, 0.8 + Math.floor(k / 3) * 0.3, cz - 0.235, 0.1, 0.14, 0.01, spick([0xffd60a, 0x27d3f5, 0x62d96b, 0xff7a45])); }
  if (U.server) { use('server'); const cx = U.server[0], cz = U.server[1]; g.box(cx, 1.0, cz, 0.9, 2.0, 0.9, 0x15121c); g.box(cx, 1.0, cz + 0.455, 0.8, 1.8, 0.02, 0x2a2633); for (let j = 0; j < 18; j++) e.box(cx - 0.25 + (j % 3) * 0.25, 0.3 + Math.floor(j / 3) * 0.26, cz + 0.47, 0.08, 0.03, 0.01, spick([0x35e08c, 0x27d3f5, 0xffd60a])); for (let j = 0; j < 8; j++) e.box(cx - 0.3 + j * 0.08, 2.01, cz + 0.3, 0.04, 0.01, 0.04, 0x35e08c); }
  use('aircon'); for (const x of U.aircon || []) { g.box(x, 2.78, 1.52, 1.0, 0.3, 0.24, 0xffffff); g.box(x, 2.66, 1.62, 0.9, 0.04, 0.06, 0xcfd3d6); e.box(x + 0.4, 2.84, 1.645, 0.05, 0.03, 0.01, 0x35e08c); }
  use('cctv'); for (const [x, z, r] of U.cctv || []) { g.box(x, 2.82, z, 0.14, 0.14, 0.3, 0x2a2633, r, 0.35); e.box(x + Math.sin(r) * 0.16, 2.77, z + Math.cos(r) * 0.16, 0.05, 0.05, 0.02, 0xff2d6f, r, 0.35); }
  return out;
}
