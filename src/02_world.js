/* ================= WORLD: grid, rooms, furniture, spots, pathfinding ================= */
/* Two layouts live here: 'main' (the full office) and 'mini' (the five-person training branch). */
const World = (() => {
  const N = GW * GH;
  const blocked = new Uint8Array(N);          // 0 free, 1 wall / off-map, 2 furniture
  const cost = new Float32Array(N).fill(1);
  const roomOf = new Int8Array(N).fill(-1);
  const wall = new Uint8Array(N);             // 0 none, 1 far (tall), 2 near (low), 3 interior
  const door = new Uint8Array(N);
  const I = (x, z) => z * GW + x;
  const inb = (x, z) => x >= 0 && z >= 0 && x < GW && z < GH;
  const wc = c => (c + 0.5) * CELL;
  const ROOMS = [], WIN_N = [], WIN_W = [], furn = [], PATROL = [], seats = {}, S = {}, UPG_BLOCK = {}, meta = {};
  const isWinN = x => WIN_N.some(r => x >= r[0] && x <= r[1]);
  const isWinW = z => WIN_W.some(r => z >= r[0] && z <= r[1]);

  /* ---------- builders shared by the layouts ---------- */
  const spot = (x, z, face, extra) => Object.assign({ x, z, face, user: null }, extra || {});
  const block = (x0, z0, x1, z1) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) blocked[I(x, z)] = 2; };
  const add = (t, x0, z0, x1, z1, o) => { if (x1 === undefined) { x1 = x0; z1 = z0; } block(x0, z0, x1, z1); const f = Object.assign({ t, x0, z0, x1, z1 }, o || {}); furn.push(f); return f; };
  const deco = (t, x0, z0, x1, z1, o) => { const f = Object.assign({ t, x0, z0, x1: x1 === undefined ? x0 : x1, z1: z1 === undefined ? z0 : z1 }, o || {}); furn.push(f); return f; };
  const seatSpot = (x, z, face, kind) => { const s = spot(x, z, face, { sit: true }); cost[I(Math.floor(x), z)] = 7; furn.push({ t: 'chair', x0: x, z0: z, x1: x, z1: z, face, kind: kind || 'plain' }); return s; };
  function desk(x, z, side, dept, key) {
    add('desk', x, z, x + 2, z + 1, { side, dept, key });
    const s = side === 'N' ? seatSpot(x + 1, z - 1, FS, 'office') : seatSpot(x + 1, z + 2, FN, 'office');
    s.desk = true; s.key = key; s.dept = dept; s.owner = null; seats[key] = s; return s;
  }
  function structure(rooms, walls, doors, winN, winW) {
    rooms.forEach(r => { ROOMS.push(r); const i = ROOMS.length - 1; for (let z = r.z0; z <= r.z1; z++) for (let x = r.x0; x <= r.x1; x++) roomOf[I(x, z)] = i; });
    for (const [x0, z0, x1, z1, k] of walls)
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = I(x, z); if (!wall[i] || k < wall[i]) wall[i] = k; blocked[i] = 1; }
    for (const [x, z] of doors) { const i = I(x, z); wall[i] = 0; blocked[i] = 0; door[i] = 1; }
    winN.forEach(r => WIN_N.push(r)); winW.forEach(r => WIN_W.push(r));
  }

  const LAYOUTS = {
    /* ================= the full office ================= */
    main() {
      structure([
        { id: 'open',    name: 'Опенспейс',     x0: 3,  z0: 3,  x1: 43, z1: 24 },
        { id: 'meet',    name: 'Переговорка',   x0: 45, z0: 3,  x1: 53, z1: 15 },
        { id: 'boss',    name: 'Кабинет босса', x0: 55, z0: 3,  x1: 62, z1: 15 },
        { id: 'lobby',   name: 'Ресепшен',      x0: 45, z0: 17, x1: 62, z1: 32 },
        { id: 'lobby',   name: 'Ресепшен',      x0: 40, z0: 26, x1: 44, z1: 32 },
        { id: 'canteen', name: 'Столовая',      x0: 3,  z0: 26, x1: 24, z1: 35 },
        { id: 'kitchen', name: 'Кухня',         x0: 3,  z0: 36, x1: 24, z1: 42 },
        { id: 'break',   name: 'Кофе-поинт',    x0: 26, z0: 26, x1: 38, z1: 42 },
        { id: 'wc',      name: 'Туалет',        x0: 40, z0: 34, x1: 46, z1: 42 },
        { id: 'server',  name: 'Серверная',     x0: 48, z0: 34, x1: 54, z1: 42 },
        { id: 'store',   name: 'Подсобка',      x0: 56, z0: 34, x1: 62, z1: 42 },
      ], [
        [2, 2, 63, 2, 1], [2, 2, 2, 43, 1], [63, 2, 63, 43, 2], [2, 43, 63, 43, 2],
        [44, 2, 44, 25, 3], [2, 25, 44, 25, 3], [54, 2, 54, 16, 3], [44, 16, 63, 16, 3],
        [25, 25, 25, 43, 3], [39, 25, 39, 43, 3], [39, 33, 63, 33, 3], [47, 33, 47, 43, 3], [55, 33, 55, 43, 3],
      ], [[44, 19], [44, 20], [44, 21], [41, 25], [42, 25], [12, 25], [13, 25], [14, 25], [31, 25], [32, 25], [33, 25],
        [25, 29], [25, 30], [39, 28], [39, 29], [63, 21], [63, 22], [63, 23], [48, 16], [49, 16], [58, 16], [59, 16],
        [42, 33], [43, 33], [50, 33], [51, 33], [58, 33], [59, 33]],
      [[5, 8], [11, 14], [17, 20], [23, 26], [29, 32], [35, 38], [40, 42], [47, 51], [56, 60]],
      [[5, 8], [11, 14], [17, 20], [28, 31], [37, 40]]);
      // --- open space ---
      desk(6, 7, 'N', 'dev', 'teamlead'); desk(9, 7, 'N', 'dev', 'backend'); desk(12, 7, 'N', 'dev', 'frontend');
      desk(6, 9, 'S', 'dev', 'junior'); desk(9, 9, 'S', 'dev', 'qa'); desk(12, 9, 'S', 'dev', 'analyst');
      desk(19, 7, 'N', 'prod', 'pm'); desk(22, 7, 'N', 'prod', 'designer'); desk(19, 9, 'S', 'prod', 'marketer'); desk(22, 9, 'S', 'prod', 'smm');
      desk(6, 16, 'N', 'sales', 'saleshead'); desk(9, 16, 'N', 'sales', 'sales1'); desk(12, 16, 'N', 'sales', 'sales2');
      desk(6, 18, 'S', 'support', 'support1'); desk(9, 18, 'S', 'support', 'support2'); desk(12, 18, 'S', 'support', 'spare1');
      desk(19, 16, 'N', 'fin', 'chiefacc'); desk(22, 16, 'N', 'fin', 'accountant'); desk(25, 16, 'N', 'admin', 'hr');
      desk(19, 18, 'S', 'admin', 'lawyer'); desk(22, 18, 'S', 'admin', 'office'); desk(25, 18, 'S', 'admin', 'spare2');
      add('printer', 34, 3, 35, 4);
      add('shelf', 43, 4, 43, 13);
      add('sofa', 31, 13, 35, 13, { face: FS, col: 0x3d7ea6 }); add('sofa', 31, 19, 35, 19, { face: FN, col: 0x3d7ea6 });
      add('ctable', 32, 16, 34, 16);
      add('cooler', 38, 24);
      deco('board', 15, 3, 16, 3);
      [[3, 3], [28, 3], [43, 3], [3, 24], [43, 24]].forEach(p => add('plant', p[0], p[1]));
      add('bin', 16, 9); add('bin', 16, 18); add('bin', 29, 17);
      // --- meeting ---
      add('mtable', 47, 7, 51, 11);
      add('flip', 53, 4);
      // --- boss ---
      add('bossdesk', 57, 6, 60, 7);
      add('bshelf', 62, 8, 62, 12);
      add('plant', 62, 3); add('plant', 55, 3);
      add('sofa', 55, 9, 55, 12, { face: FE, col: 0x5a2d3c });
      deco('rug', 57, 9, 61, 13);
      // --- lobby ---
      add('guarddesk', 60, 20, 61, 20);
      add('reception', 55, 25, 56, 29);
      add('sofa', 45, 32, 48, 32, { face: FN, col: 0xd9a400 });
      add('plant', 62, 17); add('plant', 45, 17); add('plant', 62, 32);
      deco('mat', 61, 21, 62, 23);
      // --- break room ---
      add('kitchenette', 26, 34, 27, 41);
      add('htable', 33, 29, 35, 30);
      add('sofa', 38, 35, 38, 40, { face: FW, col: 0xc2452f });
      add('plant', 38, 26); add('plant', 26, 42);
      // --- canteen + kitchen ---
      add('counter', 6, 35, 21, 35);
      add('stove', 3, 37, 4, 41);
      add('island', 9, 39, 13, 40);
      add('fridge', 23, 41, 24, 42);
      add('sink', 15, 42, 19, 42);
      // --- wc ---
      add('toilet', 41, 41); add('toilet', 43, 41); add('toilet', 45, 41);
      add('wcwall', 42, 40, 42, 42); add('wcwall', 44, 40, 44, 42);
      add('wsink', 40, 35, 40, 36);
      // --- server ---
      add('rack', 48, 35, 49, 41);
      desk(51, 39, 'N', 'admin', 'sysadmin');
      // --- storage ---
      add('sshelf', 61, 35, 62, 41);
      add('cart', 56, 41, 57, 42);
      // --- yard ---
      add('urn', 71, 12);
      add('bench', 69, 8, 73, 8);
      [[67, 4], [76, 5], [78, 16], [66, 40], [78, 44], [66, 29], [1, 46], [0, 0], [79, 1]].forEach(p => add('tree', p[0], p[1]));
      add('car', 69, 30, 72, 37, { col: 0xd7263d }); add('car', 74, 30, 77, 37, { col: 0x2a9fd6 });
      add('lamp', 67, 18); add('lamp', 67, 26);

      Object.assign(S, {
        bossSeat: spot(58.5, 5, FS, { sit: true }),
        bossQ: [spot(58, 9, FN), spot(58, 11, FN), spot(60, 11, FN), spot(60, 13, FN), spot(57, 14, FE)],
        summon: spot(60, 9, FN),
        printerQ: [spot(35, 5, FN), spot(35, 7, FN), spot(37, 7, FW), spot(39, 7, FW)],
        printerFix: spot(33, 5, FN),
        lounge: [seatSpot(32, 14, FS, 'none'), seatSpot(34, 14, FS, 'none'), seatSpot(32, 18, FN, 'none'), seatSpot(34, 18, FN, 'none')],
        cooler: [spot(38, 23, FS), spot(36, 23, FE)],
        board: spot(15, 4, FN),
        windows: [spot(9, 4, FN), spot(21, 4, FN), spot(27, 4, FN), spot(31, 4, FN), spot(4, 10, FW), spot(4, 13, FW), spot(4, 22, FW)],
        meeting: [seatSpot(48, 6, FS, 'meet'), seatSpot(50, 6, FS, 'meet'), seatSpot(48, 12, FN, 'meet'), seatSpot(50, 12, FN, 'meet'),
          seatSpot(46, 8, FE, 'meet'), seatSpot(46, 10, FE, 'meet'), seatSpot(52, 8, FW, 'meet'), seatSpot(52, 10, FW, 'meet')],
        guardPost: seatSpot(61, 19, FS, 'plain'),
        receptionSeat: seatSpot(54, 27, FE, 'office'),
        receptionFront: [spot(58, 27, FW), spot(58, 25, FW)],
        lobbySofa: [seatSpot(46, 31, FN, 'none'), seatSpot(48, 31, FN, 'none')],
        hostWait: spot(47, 29, FS),
        entrance: spot(60, 22, FW),
        exit: spot(79, 22, FE),
        coffeeQ: [spot(28, 35, FW), spot(28, 33, FS), spot(28, 31, FS), spot(30, 31, FW)],
        coffeeFix: spot(28, 36, FW),
        microQ: [spot(28, 38, FW), spot(30, 38, FW), spot(30, 40, FW)],
        breakTable: [spot(32, 29, FE), spot(36, 29, FW), spot(34, 28, FS), spot(34, 31, FN)],
        breakSofa: [seatSpot(37, 36, FW, 'none'), seatSpot(37, 38, FW, 'none'), seatSpot(37, 40, FW, 'none')],
        kicker: [spot(33, 38, FS), spot(33, 41, FN)],
        vending: spot(29, 41, FS),
        canteenQ: [spot(19, 34, FS), spot(17, 34, FE), spot(15, 34, FE), spot(13, 34, FE), spot(11, 34, FE), spot(9, 34, FE), spot(7, 34, FE)],
        canteenSeats: [],
        chefStove: spot(5, 39, FW), chefPrep: spot(11, 38, FS), cookPrep: spot(12, 41, FN), cookServe: spot(19, 36, FN), cookWash: spot(17, 41, FS),
        wc: [spot(41, 40, FN), spot(43, 40, FN), spot(45, 40, FN)],
        wcFix: spot(43, 38, FS),
        store: [spot(57, 37, FS), spot(59, 37, FS)],
        smoke: [spot(70, 12, FE), spot(72, 12, FW), spot(71, 11, FS), spot(71, 13, FN), spot(73, 13, FW)],
        plantSpots: [spot(4, 4, FN), spot(29, 4, FN), spot(42, 4, FN), spot(4, 23, FS), spot(42, 23, FS)],
      });
      for (const x of [4, 8, 16, 20]) {
        add('table', x, 28, x + 2, 29);
        S.canteenSeats.push(seatSpot(x, 27, FS, 'canteen'), seatSpot(x + 2, 27, FS, 'canteen'), seatSpot(x, 30, FN, 'canteen'), seatSpot(x + 2, 30, FN, 'canteen'));
      }
      [[50, 24], [40, 21], [28, 13], [17, 13], [5, 13], [13, 23], [13, 31], [23, 32], [32, 28], [41, 29], [55, 22]].forEach(p => PATROL.push(p));
      Object.assign(UPG_BLOCK, {
        kicker: [[32, 39, 34, 40]], vending: [[29, 42, 30, 42]], server: [[53, 35, 54, 36]],
        plants: [[16, 6], [16, 21], [29, 9], [29, 22], [45, 30], [53, 14], [24, 26], [3, 13], [36, 3]].map(p => [p[0], p[1], p[0], p[1]]),
      });
      Object.assign(meta, {
        mini: false, stage: 2, title: 'Штаб-квартира', slots: { cleaner: 2, guard: 1, reception: 1, chef: 1, cook: 1 },
        up: { kicker: [16.75, 20.0], vending: [15.0, 21.25], server: [27.0, 18.0], stove: true, aircon: [5, 11, 17.5, 24.5], cctv: [[1.55, 1.55, 0.8], [21.6, 1.5, -0.6], [1.5, 12.0, 1.2], [31.3, 1.5, -0.7], [22.6, 8.6, 0.8]] },
        bounds: { x0: 0, z0: 0, x1: 79, z1: 47 }, bld: { x0: 2, z0: 2, x1: 63, z1: 43 }, cam: { x: 17.5, z: 12.2, v: 27 },
        lamps: [[5.25, 4.5], [11, 4.5], [5.25, 9], [11.75, 9], [16.5, 8], [18, 3.6], [24.6, 4.6], [29.5, 4.5], [27, 11.5], [22, 14.5], [29, 14.5],
          [4, 14.4], [10, 14.4], [6, 19.6], [16, 15.2], [16.5, 19.2], [21.7, 19], [25.6, 19], [29.6, 19]],
        labels: [['ОПЕНСПЕЙС', 14.5, 12.0, 5.2], ['СТОЛОВАЯ', 6.5, 16.2, 3.2], ['КОФЕ-ПОИНТ', 16.4, 16.6, 2.6], ['ПЕРЕГОВОРКА', 24.6, 7.0, 2.3], ['БОСС', 29.6, 7.1, 2.4], ['РЕСЕПШЕН', 26.5, 15.2, 3.4], ['КУРИЛКА', 35.6, 7.0, 2.2], ['КУХНЯ', 9.5, 21.2, 2.4]],
        ground(x, z) {
          if (x >= 64 && z >= 19 && z <= 25) return ((x >> 1) + (z >> 1)) & 1 ? 0x938d9b : 0x89838f;        // entrance plaza
          if (x >= 67 && x <= 75 && z >= 7 && z <= 15) return (x + z) & 1 ? 0x7c7684 : 0x746e7c;            // smoking patio
          if (x >= 68 && z >= 28 && z <= 39) return 0x3f3c48;                                               // parking
          if (x >= 64 && x <= 66) return 0x6d6777;                                                          // sidewalk along the facade
          return 0;
        },
        parkingLines: [[34.02, 16.9], [36.52, 16.9], [39.02, 16.9]],
      });
    },

    /* ================= stage 2: a rented floor, a dozen desks, its own little canteen ================= */
    mid() {
      structure([
        { id: 'open',    name: 'Опенспейс',     x0: 3,  z0: 3,  x1: 31, z1: 18 },
        { id: 'meet',    name: 'Переговорка',   x0: 33, z0: 3,  x1: 40, z1: 12 },
        { id: 'boss',    name: 'Кабинет босса', x0: 42, z0: 3,  x1: 48, z1: 12 },
        { id: 'lobby',   name: 'Ресепшен',      x0: 33, z0: 14, x1: 48, z1: 22 },
        { id: 'break',   name: 'Кофе-поинт',    x0: 3,  z0: 20, x1: 14, z1: 32 },
        { id: 'canteen', name: 'Столовая',      x0: 16, z0: 20, x1: 31, z1: 26 },
        { id: 'kitchen', name: 'Кухня',         x0: 16, z0: 27, x1: 31, z1: 32 },
        { id: 'wc',      name: 'Туалет',        x0: 33, z0: 24, x1: 38, z1: 32 },
        { id: 'server',  name: 'Серверная',     x0: 40, z0: 24, x1: 48, z1: 32 },
      ], [
        [2, 2, 49, 2, 1], [2, 2, 2, 33, 1], [49, 2, 49, 33, 2], [2, 33, 49, 33, 2],
        [32, 2, 32, 33, 3], [41, 2, 41, 13, 3], [32, 13, 49, 13, 3], [2, 19, 32, 19, 3], [15, 19, 15, 33, 3], [32, 23, 49, 23, 3], [39, 23, 39, 33, 3],
      ], [[32, 15], [32, 16], [32, 17], [8, 19], [9, 19], [22, 19], [23, 19], [24, 19], [15, 23], [15, 24], [36, 13], [37, 13], [44, 13], [45, 13],
        [49, 17], [49, 18], [49, 19], [35, 23], [36, 23], [43, 23], [44, 23], [32, 20], [32, 21]],
      [[5, 8], [11, 14], [17, 20], [23, 26], [34, 38], [43, 46]],
      [[5, 8], [11, 14], [20, 22]]);
      // --- open space ---
      desk(6, 7, 'N', 'dev', 'm1'); desk(9, 7, 'N', 'dev', 'm2'); desk(12, 7, 'N', 'dev', 'm3');
      desk(6, 9, 'S', 'dev', 'm4'); desk(9, 9, 'S', 'prod', 'm5'); desk(12, 9, 'S', 'prod', 'm6');
      desk(19, 7, 'N', 'sales', 'm7'); desk(22, 7, 'N', 'sales', 'm8'); desk(25, 7, 'N', 'support', 'm9');
      desk(19, 9, 'S', 'fin', 'm10'); desk(22, 9, 'S', 'admin', 'm11'); desk(25, 9, 'S', 'admin', 'm12');
      add('printer', 29, 3, 30, 4);
      add('sofa', 10, 14, 14, 14, { face: FS, col: 0x3d7ea6 });
      add('ctable', 11, 17, 13, 17);
      add('cooler', 31, 12);
      deco('board', 15, 3, 16, 3);
      [[3, 3], [31, 3], [3, 18], [31, 18]].forEach(p => add('plant', p[0], p[1]));
      add('bin', 16, 9); add('bin', 28, 9);
      // --- meeting ---
      add('mtable', 35, 6, 38, 9);
      add('flip', 40, 4);
      // --- boss ---
      add('bossdesk', 44, 6, 47, 7);
      add('bshelf', 48, 8, 48, 11);
      add('plant', 48, 3); add('plant', 42, 3);
      deco('rug', 43, 9, 47, 12);
      // --- lobby ---
      add('guarddesk', 46, 15, 47, 15);
      add('reception', 40, 17, 41, 20);
      add('sofa', 48, 20, 48, 22, { face: FW, col: 0xd9a400 });
      add('plant', 33, 22); add('plant', 48, 14); add('plant', 33, 14);
      deco('mat', 47, 17, 48, 19);
      // --- break room ---
      add('kitchenette', 3, 24, 4, 31);
      add('htable', 9, 23, 11, 24);
      add('sofa', 14, 27, 14, 31, { face: FW, col: 0xc2452f });
      add('plant', 14, 20); add('plant', 3, 32);
      // --- canteen + kitchen ---
      add('counter', 18, 26, 30, 26);
      add('stove', 16, 28, 17, 32);
      add('island', 21, 29, 25, 30);
      add('fridge', 30, 31, 31, 32);
      add('sink', 26, 32, 29, 32);
      // --- wc ---
      add('toilet', 34, 32); add('toilet', 36, 32); add('toilet', 38, 32);
      add('wcwall', 35, 31, 35, 32); add('wcwall', 37, 31, 37, 32);
      add('wsink', 33, 25, 33, 26);
      // --- server + storage ---
      add('rack', 40, 25, 41, 31);
      desk(44, 29, 'N', 'admin', 'sysadmin');
      add('sshelf', 47, 27, 48, 32);
      add('cart', 42, 32, 43, 32);
      // --- yard ---
      add('urn', 57, 8);
      add('bench', 55, 5, 59, 5);
      [[52, 3], [61, 4], [62, 12], [52, 36], [61, 37], [1, 36], [0, 0], [63, 0], [20, 36], [36, 37]].forEach(p => add('tree', p[0], p[1]));
      add('car', 54, 25, 57, 32, { col: 0xd7263d }); add('car', 59, 25, 62, 32, { col: 0x2a9fd6 });
      add('lamp', 52, 14); add('lamp', 52, 22);

      Object.assign(S, {
        bossSeat: spot(45.5, 5, FS, { sit: true }),
        bossQ: [spot(45, 9, FN), spot(45, 11, FN), spot(47, 11, FN), spot(43, 11, FN), spot(43, 9, FE)],
        summon: spot(47, 9, FN),
        printerQ: [spot(30, 5, FN), spot(30, 7, FN), spot(30, 9, FN), spot(30, 11, FN)],
        printerFix: spot(28, 5, FE),
        lounge: [seatSpot(11, 15, FS, 'none'), seatSpot(13, 15, FS, 'none')],
        cooler: [spot(31, 11, FS), spot(29, 12, FE)],
        board: spot(15, 4, FN),
        windows: [spot(9, 4, FN), spot(21, 4, FN), spot(27, 4, FN), spot(4, 12, FW), spot(4, 16, FW)],
        meeting: [seatSpot(35, 5, FS, 'meet'), seatSpot(38, 5, FS, 'meet'), seatSpot(35, 10, FN, 'meet'), seatSpot(38, 10, FN, 'meet'), seatSpot(34, 8, FE, 'meet'), seatSpot(39, 8, FW, 'meet')],
        guardPost: seatSpot(47, 14, FS, 'plain'),
        receptionSeat: seatSpot(39, 18, FE, 'office'),
        receptionFront: [spot(43, 18, FW), spot(43, 20, FW)],
        lobbySofa: [seatSpot(47, 20, FW, 'none'), seatSpot(47, 22, FW, 'none')],
        hostWait: spot(45, 21, FE),
        entrance: spot(47, 18, FW),
        exit: spot(63, 18, FE),
        coffeeQ: [spot(5, 25, FW), spot(5, 23, FS), spot(5, 21, FS), spot(7, 21, FW)],
        coffeeFix: spot(5, 26, FW),
        microQ: [spot(5, 28, FW), spot(7, 28, FW), spot(7, 30, FW)],
        breakTable: [spot(8, 23, FE), spot(12, 23, FW), spot(10, 22, FS), spot(10, 25, FN)],
        breakSofa: [seatSpot(13, 27, FW, 'none'), seatSpot(13, 29, FW, 'none'), seatSpot(13, 31, FW, 'none')],
        kicker: [spot(9, 28, FS), spot(9, 31, FN)],
        vending: spot(6, 31, FS),
        canteenQ: [spot(29, 25, FS), spot(27, 25, FE), spot(25, 25, FE), spot(23, 25, FE), spot(21, 25, FE), spot(19, 25, FE)],
        canteenSeats: [],
        chefStove: spot(18, 30, FW), chefPrep: spot(23, 28, FS), cookPrep: spot(24, 31, FN), cookServe: spot(29, 27, FN), cookWash: spot(27, 31, FS),
        wc: [spot(34, 31, FN), spot(36, 31, FN), spot(38, 31, FN)],
        wcFix: spot(36, 28, FS),
        store: [spot(42, 27, FW)],
        smoke: [spot(56, 8, FE), spot(58, 8, FW), spot(57, 7, FS), spot(57, 9, FN)],
        plantSpots: [spot(4, 4, FN), spot(30, 17, FE)],
      });
      for (const x of [17, 22, 27]) {
        add('table', x, 22, x + 2, 23);
        S.canteenSeats.push(seatSpot(x, 21, FS, 'canteen'), seatSpot(x + 2, 21, FS, 'canteen'), seatSpot(x, 24, FN, 'canteen'), seatSpot(x + 2, 24, FN, 'canteen'));
      }
      [[40, 21], [28, 13], [10, 12], [10, 22], [21, 20], [36, 27], [44, 20]].forEach(p => PATROL.push(p));
      Object.assign(UPG_BLOCK, {
        kicker: [[8, 29, 10, 30]], vending: [[6, 32, 7, 32]], server: [[45, 25, 46, 26]],
        plants: [[16, 6], [16, 12], [29, 16], [20, 13], [37, 21], [47, 12]].map(p => [p[0], p[1], p[0], p[1]]),
      });
      Object.assign(meta, {
        mini: false, stage: 1, title: 'Этаж в бизнес-центре', slots: { cleaner: 1, guard: 1, reception: 1, chef: 1, cook: 1 },
        up: { kicker: [4.75, 15.0], vending: [3.5, 16.25], server: [23.0, 13.0], stove: true, aircon: [4, 9, 13.5], cctv: [[1.55, 1.55, 0.8], [15.6, 1.5, -0.6], [1.5, 9.0, 1.2], [24.0, 1.5, -0.7]] },
        bounds: { x0: 0, z0: 0, x1: 63, z1: 39 }, bld: { x0: 2, z0: 2, x1: 49, z1: 33 }, cam: { x: 13.5, z: 9.5, v: 23 },
        lamps: [[4.2, 4.5], [8.3, 4.6], [12.5, 4.5], [4.2, 8.2], [9.5, 8.4], [14, 7.6], [18.4, 3.6], [22.8, 4.6], [20, 9.2], [4.6, 12.6], [5.6, 15.2], [10.5, 11.8], [14, 11.8]],
        labels: [['ОПЕНСПЕЙС', 8.5, 6.2, 4.4], ['КОФЕ-ПОИНТ', 4.8, 10.6, 2.2], ['СТОЛОВАЯ', 12.2, 10.25, 2.2], ['ПЕРЕГОВОРКА', 18.4, 5.75, 2.0], ['БОСС', 22.8, 5.6, 2.0], ['РЕСЕПШЕН', 18.8, 11.0, 2.6], ['КУРИЛКА', 28.4, 5.1, 2.0], ['КУХНЯ', 10.4, 14.0, 1.8]],
        ground(x, z) {
          if (x >= 50 && z >= 15 && z <= 21) return ((x >> 1) + (z >> 1)) & 1 ? 0x938d9b : 0x89838f;
          if (x >= 53 && x <= 60 && z >= 4 && z <= 11) return (x + z) & 1 ? 0x7c7684 : 0x746e7c;
          if (x >= 53 && z >= 24 && z <= 33) return 0x3f3c48;
          if (x >= 50 && x <= 52) return 0x6d6777;
          return 0;
        },
        parkingLines: [[26.77, 14.4], [29.27, 14.4], [31.77, 14.4]],
      });
    },

    /* ================= stage 1: six desks and one printer. The same rooms without the two extra desks are the training branch ================= */
    small() { LAYOUTS.mini(true); },
    mini(full) {
      structure([
        { id: 'open',  name: 'Опенспейс',     x0: 3,  z0: 3,  x1: 24, z1: 14 },
        { id: 'boss',  name: 'Кабинет босса', x0: 26, z0: 3,  x1: 34, z1: 14 },
        { id: 'break', name: 'Кофе-поинт',    x0: 3,  z0: 16, x1: 14, z1: 24 },
        { id: 'lobby', name: 'Холл',          x0: 16, z0: 16, x1: 34, z1: 18 },
        { id: 'lobby', name: 'Холл',          x0: 22, z0: 19, x1: 34, z1: 24 },
        { id: 'wc',    name: 'Туалет',        x0: 16, z0: 20, x1: 20, z1: 24 },
      ], [
        [2, 2, 35, 2, 1], [2, 2, 2, 25, 1], [35, 2, 35, 25, 2], [2, 25, 35, 25, 2],
        [25, 2, 25, 15, 3], [2, 15, 35, 15, 3], [15, 15, 15, 25, 3], [15, 19, 21, 19, 3], [21, 19, 21, 25, 3],
      ], [[8, 15], [9, 15], [20, 15], [21, 15], [22, 15], [29, 15], [30, 15], [17, 19], [18, 19], [15, 16], [15, 17], [35, 19], [35, 20], [35, 21]],
      [[5, 8], [16, 19], [21, 23], [28, 32]],
      [[5, 8], [11, 13], [18, 21]]);
      // --- open space ---
      desk(6, 7, 'N', 'dev', 'd1'); desk(9, 7, 'N', 'dev', 'd2'); desk(6, 9, 'S', 'sales', 'd3'); desk(9, 9, 'S', 'prod', 'd4');
      if (full) { desk(12, 7, 'N', 'fin', 'd5'); desk(12, 9, 'S', 'admin', 'd6'); }
      add('printer', 17, 3, 18, 4);
      add('sofa', 15, 10, 19, 10, { face: FS, col: 0x3d7ea6 });
      add('cooler', 23, 14);
      deco('board', 12, 3, 13, 3);
      [[3, 3], [24, 3], [3, 14]].forEach(p => add('plant', p[0], p[1]));
      add('bin', full ? 16 : 13, 8);
      // --- boss ---
      add('bossdesk', 28, 6, 31, 7);
      add('bshelf', 34, 8, 34, 12);
      add('plant', 34, 3); add('plant', 26, 3);
      deco('rug', 28, 9, 32, 13);
      // --- coffee point ---
      add('kitchenette', 3, 17, 4, 24);
      add('htable', 9, 19, 11, 20);
      add('sofa', 14, 19, 14, 24, { face: FW, col: 0xc2452f });
      add('plant', 12, 16);
      // --- hall + wc ---
      add('sofa', 24, 24, 27, 24, { face: FN, col: 0xd9a400 });
      add('plant', 34, 16); add('plant', 34, 24); add('plant', 22, 24);
      add('cart', 31, 24, 32, 24);
      deco('mat', 33, 19, 34, 21);
      add('toilet', 17, 24); add('toilet', 19, 24);
      add('wcwall', 18, 23, 18, 24);
      add('wsink', 16, 20, 16, 21);
      // --- yard ---
      add('urn', 41, 9);
      add('bench', 39, 6, 43, 6);
      [[38, 3], [45, 4], [46, 13], [38, 27], [46, 29], [1, 29], [0, 0], [47, 0], [12, 29], [24, 28]].forEach(p => add('tree', p[0], p[1]));
      add('car', 41, 23, 44, 30, { col: 0xd7263d });
      add('lamp', 37, 16); add('lamp', 37, 24);

      Object.assign(S, {
        bossSeat: spot(29.5, 5, FS, { sit: true }),
        bossQ: [spot(29, 9, FN), spot(29, 11, FN), spot(31, 11, FN), spot(31, 13, FN), spot(28, 13, FE)],
        summon: spot(31, 9, FN),
        printerQ: [spot(18, 5, FN), spot(18, 7, FN), spot(20, 7, FW), spot(22, 7, FW)],
        printerFix: spot(16, 5, FN),
        lounge: [seatSpot(16, 11, FS, 'none'), seatSpot(18, 11, FS, 'none')],
        cooler: [spot(23, 13, FS), spot(21, 13, FE)],
        board: spot(12, 4, FN),
        windows: [spot(14, 4, FN), spot(22, 4, FN), spot(4, 12, FW)],
        meeting: [],
        guardPost: spot(32, 18, FS),
        receptionSeat: spot(26, 18, FE),
        receptionFront: [spot(28, 20, FW), spot(27, 18, FS)],
        lobbySofa: [seatSpot(25, 23, FN, 'none'), seatSpot(27, 23, FN, 'none')],
        hostWait: spot(26, 21, FS),
        entrance: spot(33, 20, FW),
        exit: spot(47, 20, FE),
        coffeeQ: [spot(5, 18, FW), spot(6, 17, FW), spot(7, 18, FW), spot(7, 20, FN)],
        coffeeFix: spot(5, 19, FW),
        microQ: [spot(5, 21, FW), spot(7, 21, FW), spot(7, 23, FW)],
        breakTable: [spot(8, 19, FE), spot(12, 19, FW), spot(10, 18, FS), spot(10, 21, FN)],
        breakSofa: [seatSpot(13, 20, FW, 'none'), seatSpot(13, 22, FW, 'none'), seatSpot(13, 24, FW, 'none')],
        kicker: [], vending: spot(6, 24, FS),
        canteenQ: [], canteenSeats: [],
        chefStove: spot(6, 23, FW), chefPrep: spot(6, 23, FW), cookPrep: spot(6, 23, FW), cookServe: spot(6, 24, FW), cookWash: spot(6, 23, FW),
        wc: [spot(17, 23, FN), spot(19, 23, FN)],
        wcFix: spot(18, 21, FS),
        store: [spot(30, 23, FS)],
        smoke: [spot(40, 9, FE), spot(42, 9, FW), spot(41, 10, FN)],
        plantSpots: [spot(4, 4, FN), spot(23, 4, FN)],
      });
      [[20, 17], [10, 12]].forEach(p => PATROL.push(p));
      if (full) { S.vending = spot(9, 23, FS); Object.assign(UPG_BLOCK, { vending: [[9, 24, 10, 24]], plants: [[16, 7], [20, 12], [5, 13]].map(p => [p[0], p[1], p[0], p[1]]) }); }
      Object.assign(meta, {
        mini: !full, stage: 0, title: 'Съёмная каморка', slots: { cleaner: 1, guard: 0, reception: 0, chef: 0, cook: 0 },
        up: full ? { vending: [5.0, 12.25], aircon: [4, 8.5], cctv: [[1.55, 1.55, 0.8], [12.0, 1.5, -0.6]] } : null,
        bounds: { x0: 0, z0: 0, x1: 47, z1: 31 }, bld: { x0: 2, z0: 2, x1: 35, z1: 25 }, cam: { x: 10.5, z: 8.2, v: 19 },
        lamps: [[4.5, 4.5], [8.75, 5.6], [15, 3.6], [4.6, 10.2], [10, 8.6], [14.5, 10.6]],
        labels: [['ОПЕНСПЕЙС', 8.6, 6.9, 3.4], ['КОФЕ-ПОИНТ', 5.2, 8.9, 2.4], ['КУРИЛКА', 20.6, 6.0, 1.9], ['ХОЛЛ', 14.2, 8.75, 1.5]],
        ground(x, z) {
          if (x >= 36 && z >= 17 && z <= 23) return ((x >> 1) + (z >> 1)) & 1 ? 0x938d9b : 0x89838f;
          if (x >= 38 && x <= 44 && z >= 5 && z <= 12) return (x + z) & 1 ? 0x7c7684 : 0x746e7c;
          if (x >= 40 && z >= 22) return 0x3f3c48;
          if (x >= 36 && x <= 38) return 0x6d6777;
          return 0;
        },
        parkingLines: [],
      });
    },
  };

  function load(name) {
    blocked.fill(0); cost.fill(1); roomOf.fill(-1); wall.fill(0); door.fill(0);
    ROOMS.length = 0; WIN_N.length = 0; WIN_W.length = 0; furn.length = 0; PATROL.length = 0;
    for (const o of [seats, S, UPG_BLOCK, meta]) for (const k in o) delete o[k];
    LAYOUTS[name]();
    S.seats = seats; meta.name = name;
    const b = meta.bounds;
    for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) blocked[I(x, z)] = 1;
    // doorways: runs of door cells, used by the renderer for frames and swinging leaves
    doors.length = 0;
    const seen = new Uint8Array(N), B = meta.bld;
    for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
      const i = I(x, z); if (!door[i] || seen[i]) continue;
      let x1 = x, z1 = z;
      while (x1 + 1 < GW && door[I(x1 + 1, z)]) x1++;
      if (x1 === x) while (z1 + 1 < GH && door[I(x, z1 + 1)]) z1++;
      for (let zz = z; zz <= z1; zz++) for (let xx = x; xx <= x1; xx++) seen[I(xx, zz)] = 1;
      const horiz = x1 > x || (wall[I(x - 1, z)] > 0 && wall[I(x + 1, z)] > 0);
      doors.push({ x: (x + x1 + 1) / 2 * CELL, z: (z + z1 + 1) / 2 * CELL, len: (horiz ? x1 - x + 1 : z1 - z + 1) * CELL, horiz, ext: x === B.x0 || x === B.x1 || z === B.z0 || z === B.z1 });
    }
  }
  const doors = [];
  function applyUpgrade(id) { (UPG_BLOCK[id] || []).forEach(r => block(r[0], r[1], r[2], r[3])); }

  /* ---------- pathfinding (A*, 8-neighbour, no corner cutting) ---------- */
  const gScore = new Float32Array(N), fScore = new Float32Array(N), came = new Int32Array(N), state = new Uint8Array(N);
  const heap = [];
  const hpush = n => { heap.push(n); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (fScore[heap[p]] <= fScore[heap[i]]) break; const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
  const hpop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && fScore[heap[l]] < fScore[heap[m]]) m = l; if (r < heap.length && fScore[heap[r]] < fScore[heap[m]]) m = r; if (m === i) break; const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } } return top; };
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  function findPath(sx, sz, tx, tz) {
    sx = clamp(Math.floor(sx), 0, GW - 1); sz = clamp(Math.floor(sz), 0, GH - 1); tx = Math.floor(tx); tz = Math.floor(tz);
    if (!inb(tx, tz)) return null;
    const start = I(sx, sz), goal = I(tx, tz);
    if (start === goal) return [{ x: wc(tx), z: wc(tz) }];
    gScore.fill(Infinity); state.fill(0); heap.length = 0;
    gScore[start] = 0; fScore[start] = 0; came[start] = -1; hpush(start);
    let found = false;
    while (heap.length) {
      const cur = hpop();
      if (cur === goal) { found = true; break; }
      if (state[cur] === 2) continue; state[cur] = 2;
      const cx = cur % GW, cz = (cur / GW) | 0;
      for (const d of DIRS) {
        const nx = cx + d[0], nz = cz + d[1];
        if (!inb(nx, nz)) continue;
        const ni = I(nx, nz);
        if (state[ni] === 2) continue;
        if (blocked[ni] && ni !== goal) continue;
        if (d[0] && d[1] && (blocked[I(cx + d[0], cz)] || blocked[I(cx, cz + d[1])])) continue;
        const ng = gScore[cur] + d[2] * (ni === goal ? 1 : cost[ni]);
        if (ng < gScore[ni]) {
          gScore[ni] = ng; came[ni] = cur;
          const dx = Math.abs(nx - tx), dz = Math.abs(nz - tz);
          fScore[ni] = ng + (dx + dz) + (1.414 - 2) * Math.min(dx, dz);
          hpush(ni);
        }
      }
    }
    if (!found) return null;
    const cells = []; let c = goal;
    while (c !== -1) { cells.push(c); c = came[c]; }
    cells.reverse();
    // string pulling
    const out = []; let a = 0;
    while (a < cells.length - 1) {
      let b = cells.length - 1;
      while (b > a + 1 && !los(cells[a], cells[b], b === cells.length - 1)) b--;
      out.push({ x: wc(cells[b] % GW), z: wc((cells[b] / GW) | 0) });
      a = b;
    }
    return out;
  }
  function solid(x, z) { x = Math.floor(x); z = Math.floor(z); if (!inb(x, z)) return true; const i = I(x, z); return blocked[i] !== 0 || cost[i] > 3; }
  function los(a, b, bIsGoal) {
    const ax = a % GW + 0.5, az = ((a / GW) | 0) + 0.5, bx = b % GW + 0.5, bz = ((b / GW) | 0) + 0.5;
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), n = Math.ceil(len / 0.25);
    const px = -dz / len * 0.32, pz = dx / len * 0.32;
    const endN = bIsGoal ? n - 3 : n;
    for (let k = 1; k <= endN; k++) {
      const t = k / n, x = ax + dx * t, z = az + dz * t;
      if (solid(x, z) || solid(x + px, z + pz) || solid(x - px, z - pz)) return false;
    }
    return true;
  }
  function nearFree(cx, cz, maxR) {
    cx = Math.floor(cx); cz = Math.floor(cz);
    for (let r = 0; r <= (maxR || 4); r++) {
      const opts = [];
      for (let z = cz - r; z <= cz + r; z++) for (let x = cx - r; x <= cx + r; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r) continue;
        if (inb(x, z) && !blocked[I(x, z)] && cost[I(x, z)] < 3 && !door[I(x, z)]) opts.push({ x, z });
      }
      if (opts.length) return pick(opts);
    }
    return { x: cx, z: cz };
  }
  function randCell(roomId) {
    let rs = ROOMS.filter(r => r.id === roomId); if (!rs.length) rs = ROOMS;
    const r = pick(rs);
    for (let k = 0; k < 40; k++) { const x = RI(r.x0, r.x1), z = RI(r.z0, r.z1); const i = I(x, z); if (!blocked[i] && cost[i] < 3) return { x, z }; }
    return nearFree((r.x0 + r.x1) >> 1, (r.z0 + r.z1) >> 1, 6);
  }
  function roomAt(wx, wz) { const x = Math.floor(wx / CELL), z = Math.floor(wz / CELL); if (!inb(x, z)) return null; const r = roomOf[I(x, z)]; return r < 0 ? null : ROOMS[r]; }

  load('main');
  return { blocked, cost, roomOf, wall, door, doors, I, inb, wc, ROOMS, WIN_N, WIN_W, isWinN, isWinW, furn, seats, S, PATROL, UPG_BLOCK, meta, load, applyUpgrade, findPath, nearFree, randCell, roomAt, block, STAGES: ['small', 'mid', 'main'] };
})();
