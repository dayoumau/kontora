/* ================= SIM CORE: state, workers, steps, everyday plans ================= */
const freshState = () => ({
  day: 0, minute: DAY_START, speed: 1, paused: true, over: false, overWhy: '', money: START_MONEY, rep: 40,
  workers: [], npcs: [], gone: [], tasks: [], reports: [], decisions: [], log: [], dirt: [], jobs: [], pending: [], sched: [], vacancies: [],
  tickets: 3, beans: 40, incident: null, heat: false, boss: null, selected: null,
  policies: { autoAssign: true, autoAccept: true, freeCoffee: true, freeLunch: false, smokeBan: false, strictLunch: false, dressCode: false, overtime: false, remoteFri: false },
  upgrades: {}, buffs: { plan: false, sync: false, rant: -1 },
  kitchen: { progress: 0, ready: false, quality: 60, menu: [], served: 0 },
  broken: { printer: false, coffee: false, wc: false, pc: {} },
  today: null, summary: null, usedDec: [], patrols: [], mail: 0, tutorial: false,
  stage: 0, season: 0, weather: 'clear', night: false, projects: [], events: [], history: [], strikes: 0, streak: 0, unrest: 0,
  goal: null, rival: { power: 28 }, adDay: -9, eventDay: 0, projDay: -9, partyAt: -1, hungover: false, stats: { earned: 0, hired: 0, fired: 0, grown: 0, projects: 0 },
});
const G = Object.assign({ started: false, uid: 1 }, freshState());
const S = World.S;
const T = () => G.day * 1440 + G.minute;
const newToday = () => ({ income: 0, expense: 0, exp: {}, done: 0, failed: 0, complaints: 0, visitors: 0, deals: 0, coffee: 0, late: [], fired: 0, incidents: 0, grew: [], notes: [] });
const byId = id => G.workers.find(w => w.id === id);
const present = w => w.state === 'in' && !w.leaving;
const staff = role => G.workers.filter(w => w.role === role);
const inRole = role => G.workers.find(w => w.role === role && present(w));
const wcx = w => Math.floor(w.x / CELL), wcz = w => Math.floor(w.z / CELL);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function logEv(text, type, who, quiet) {
  G.log.unshift({ d: G.day, m: G.minute, text, type: type || 'info', who: who ? who.id : null });
  if (G.log.length > 220) G.log.pop();
  if (!quiet && typeof UI !== 'undefined') UI.toast(text, type || 'info', who);
}
function bubble(w, text, ttl) { if (!w || w.state !== 'in' || !text) return; if (!ttl) { let n = 0; for (const o of G.workers) if (o.bubble) n++; if (n >= 6) return; } w.bubble = { text: gtext(w, text), ttl: ttl || 3.4 }; }
function spend(amount, label) { G.money -= amount; G.today.expense += amount; G.today.exp[label] = (G.today.exp[label] || 0) + amount; }
function earn(amount) { G.money += amount; G.today.income += amount; }
function addRep(v) { G.rep = clamp(G.rep + v, 0, 100); }

/* ---------- workers ---------- */
const expectedSalary = w => Math.round(ROLES[w.role].sal * (0.7 + w.skill * 0.06) / 50) * 50;
function mkWorker(def) {
  const role = ROLES[def.role];
  const w = {
    id: G.uid++, name: def.n, first: def.n.split(' ')[0], g: def.g, role: def.role, dept: role.dept, group: role.group, skill: def.skill, traits: def.tr.slice(), look: def.look, life: def.life || [],
    seat: null, seatKey: null,
    x: World.wc(S.exit.x), z: World.wc(S.exit.z), face: FW, walked: 0, state: 'away', plan: [], step: null, path: null, pathI: 0, spots: [],
    anim: 'idle', prop: null, fx: null, label: 'Ещё в пути', sitting: false, tag: null, bubble: null, char: null,
    needs: { energy: 90, hunger: 20, coffee: 30, bladder: 10, nicotine: 30, social: 30, stress: 10 }, mood: 62, moodT: 62, loyalty: 60, fear: 0, mods: [], flags: {},
    task: null, pendingReport: null, day: null, total: { done: 0, mistakes: 0, days: 0, reports: 0, complaints: 0, rework: 0 },
    xp: 0, rel: {}, love: null, away: null, sinceVac: RI(0, 9), remote: false, remoteNext: false, sick: 0, striking: false, sabUntil: -1, emo: null, buddies: 0, foe: null, lastSlackT: -9999, lastPraiseT: -9999, discT: -1, blameT: -9999, talkT: -9999,
    arriveAt: 0, leaveAt: WORK_END, lunchAt: 780, hadLunch: false, ownLunch: false, absent: false, leaving: false, npc: false, dayMood: 0,
  };
  w.has = t => w.traits.includes(t);
  w.smoker = w.has('smoker');
  w.salary = expectedSalary(w);
  w.day = newDayStats();
  return w;
}
const newDayStats = () => ({ worked: 0, slacked: 0, breaks: 0, mistakes: 0, late: 0, output: 0, talks: 0, idle: 0, blamed: false, sneaked: false });
/* ---------- desks: nobody owns a named desk any more, people take whatever is free ---------- */
const needsDesk = role => !!ROLES[role].group;
const freeDesks = () => Object.values(World.seats).filter(s => !s.owner || !byId(s.owner));
function assignSeat(w, prefKey) {
  if (w.seat && w.seat.owner === w.id) w.seat.owner = null;
  w.seat = null; w.seatKey = null;
  if (w.role === 'reception') { if (S.receptionSeat.sit) w.seat = S.receptionSeat; return; }
  if (!needsDesk(w.role)) return;
  const free = freeDesks(), common = free.filter(s => s.key !== 'sysadmin');
  const s = (prefKey && free.find(x => x.key === prefKey)) || (w.role === 'sysadmin' && free.find(x => x.key === 'sysadmin')) || common.find(x => x.key === w.role) || common.find(x => x.dept === w.dept) || common[0] || free[0];
  if (s) { w.seat = s; w.seatKey = s.key; s.owner = w.id; }
}
function canHire(role) {
  if (role === 'reception') return S.receptionSeat.sit && !staff(role).length ? '' : (S.receptionSeat.sit ? 'Секретарь уже есть.' : 'В этом офисе нет стойки ресепшена.');
  if (needsDesk(role)) { if (UNIQUE_ROLES.includes(role) && staff(role).length) return 'Такой сотрудник уже есть.'; return freeDesks().length ? '' : 'Нет свободных столов. Нужен офис побольше.'; }
  const cap = (World.meta.slots || {})[role] || 0;
  return staff(role).length < cap ? '' : (cap ? 'Штат заполнен.' : 'В этом офисе для него нет места.');
}
function mkNpc(kind) {
  const look = kind === 'courier' ? { skin: RI(0, 4), hair: pick(HAIRS), hs: 'cap', cap: 0xffd60a, shirt: 0xffd60a, pants: 0x1a1d2b, acc: [] }
    : { skin: RI(0, 4), hair: pick(HAIRS), hs: pick(HSTYLES), shirt: pick([0x2d3748, 0x4a5568, 0x7b341e, 0x234e52, 0xf7fafc]), pants: 0x1f2430, acc: chance(0.6) ? ['tie'] : [] };
  const g = chance(0.5) ? 'm' : 'f';
  const v = mkWorker({ n: kind === 'courier' ? 'Курьер' : 'Клиент', g, role: 'guard', skill: 5, tr: [], look, seat: null });
  v.npc = true; v.kind = kind; v.seat = null; v.state = 'in'; v.label = '';
  v.x = World.wc(S.exit.x); v.z = World.wc(S.exit.z);
  G.npcs.push(v); return v;
}
function removeNpc(v) { v.state = 'gone'; releaseSpots(v); R.removeChar(v.char); v.char = null; G.npcs = G.npcs.filter(n => n !== v); }

/* ---------- mood ---------- */
function addMod(w, id, label, val, ttl) {
  if (w.npc) return;
  if (w.has('hothead')) val = Math.round(val * 1.4);
  label = gtext(w, label);
  const m = w.mods.find(m => m.id === id);
  if (m) { m.label = label; m.val = val; m.until = T() + ttl; } else w.mods.push({ id, label, val, until: T() + ttl });
}
function thoughts(w) {
  const out = [], n = w.needs, now = T();
  w.mods = w.mods.filter(m => m.until > now);
  for (const m of w.mods) out.push({ label: m.label, val: m.val });
  if (n.hunger > 78) out.push({ label: 'Голод', val: -8 });
  if (n.energy < 25) out.push({ label: 'Нет сил', val: -8 });
  if (n.coffee > 88) out.push({ label: 'Хочется кофе', val: -5 });
  if (w.smoker && n.nicotine > 85) out.push(G.policies.smokeBan ? { label: 'Запретили курить', val: -10 } : { label: 'Хочется курить', val: -6 });
  if (n.stress > 70) out.push({ label: 'Стресс', val: -10 });
  if (n.bladder > 92) out.push({ label: 'Срочно в туалет', val: -6 });
  if (w.fear > 45) out.push({ label: 'Боится босса', val: -Math.round(w.fear / 9) });
  const wd = G.day % 5;
  if (wd === 0) out.push({ label: 'Понедельник', val: -4 }); if (wd === 4) out.push({ label: 'Пятница!', val: 5 });
  if (G.dirt.length > 22) out.push({ label: 'В офисе грязно', val: -8 }); else if (G.dirt.length > 11) out.push({ label: 'В офисе грязновато', val: -4 });
  if (G.upgrades.plants) out.push({ label: 'Зелень в офисе', val: 3 });
  if (G.upgrades.aircon) out.push({ label: 'Свежий воздух', val: 2 });
  if (w.seat) {
    if (G.upgrades.cctv) out.push({ label: 'Камеры следят', val: -3 });
    if (G.policies.dressCode) out.push({ label: 'Дресс-код', val: -3 });
    if (G.policies.overtime) out.push({ label: 'Сверхурочные', val: -8 });
  }
  if (G.heat) out.push({ label: 'В офисе жара', val: -6 });
  if ((G.broken.coffee || G.beans <= 0) && w.has('coffee')) out.push({ label: 'Кофемашина не работает', val: -6 });
  if (G.broken.wc) out.push({ label: 'Туалет засорился', val: -3 });
  if (G.broken.pc[w.id]) out.push({ label: 'Сломался компьютер', val: -5 });
  const fair = Math.round(clamp((w.salary / expectedSalary(w) - 1) * 40, -12, 10));
  if (Math.abs(fair) >= 2) out.push({ label: fair > 0 ? 'Хорошая зарплата' : 'Маленькая зарплата', val: fair });
  if (w.has('kind')) out.push({ label: 'Лёгкий характер', val: 4 });
  if (w.buddies) out.push({ label: 'Рядом друзья', val: Math.min(5, 2 + w.buddies) });
  if (w.foe) out.push({ label: 'Не выносит: ' + w.foe, val: -4 });
  if (w.love && byId(w.love) && byId(w.love).state === 'in') out.push({ label: 'Служебный роман', val: 6 });
  if (w.sick > 0) out.push({ label: 'Болеет, но на работе', val: -7 });
  if (w.sinceVac > 22) out.push({ label: 'Давно не было отпуска', val: -Math.min(10, Math.round((w.sinceVac - 20) / 2)) });
  if (w.seat || w.state === 'in') { if (G.weather === 'rain') out.push({ label: 'За окном дождь', val: -2 }); else if (G.weather === 'snow') out.push({ label: 'За окном снег', val: 1 }); else if (G.weather === 'clear' && G.season >= 2) out.push({ label: 'Солнечный день', val: 2 }); }
  if (G.strikes >= 2 && w.seat) out.push({ label: 'Ходят слухи, что контору закроют', val: -3 });
  if (hasEvent('audit') && w.dept === 'fin') out.push({ label: 'Налоговая проверка', val: -6 });
  if (w.dayMood) out.push({ label: w.dayMood > 0 ? 'Хороший день' : 'День не задался', val: w.dayMood });
  return out;
}
function moodTarget(w) { let s = 60; for (const t of thoughts(w)) s += t.val; return clamp(s, 0, 100); }
function updateNeeds(w, dt) {
  const n = w.needs, s = w.step, working = s && s.work;
  n.hunger += dt * 0.15; n.bladder += dt * 0.16;
  n.social += dt * (w.has('chatty') ? 0.2 : w.has('introvert') ? 0.045 : 0.1);
  n.coffee += dt * (w.has('coffee') ? 0.4 : 0.19) * (G.policies.freeCoffee ? 1 : 0.6);
  if (w.smoker) n.nicotine += dt * 0.6;
  n.energy -= dt * (working ? 0.105 * (G.upgrades.chairs ? 0.8 : 1) : 0.04) * (G.heat ? 1.25 : 1);
  let st = working ? 0.075 : -0.02;
  if (working) { const t = G.incident && w.group === 'dev' ? G.incident : w.task; if (t && t.urgent) st += 0.05; if (G.minute > WORK_END) st += 0.04; }
  if (w.fear > 50) st += 0.02;
  if (st > 0) { if (w.has('calm')) st *= 0.5; if (G.upgrades.aircon) st *= 0.85; }
  n.stress += dt * st;
  for (const k in n) n[k] = clamp(n[k], 0, 100);
  w.fear = Math.max(0, w.fear - dt * 0.07);
  w.mood += (w.moodT - w.mood) * Math.min(1, dt * 0.06);
  w.loyalty = clamp(w.loyalty + (w.mood - 50) * 0.0005 * dt, 0, 100);
}

/* ---------- spots & queues ---------- */
function takeSpot(list, w) { const free = list.filter(s => !s.user); if (!free.length) return null; const s = pick(free); s.user = w; w.spots.push(s); return s; }
function claim(s, w) { if (s.user && s.user !== w) return false; s.user = w; if (!w.spots.includes(s)) w.spots.push(s); return true; }
function freeSpot(w, s) { if (s.user === w) s.user = null; w.spots = w.spots.filter(x => x !== s); }
function releaseSpots(w) { for (const s of w.spots) if (s.user === w) s.user = null; w.spots.length = 0; }
const mkQ = (slots, blocked) => ({ slots, m: [], blocked });
const Q = {
  printer: mkQ(S.printerQ, () => G.broken.printer),
  boss: mkQ(S.bossQ, null),
  coffee: mkQ(S.coffeeQ, () => G.broken.coffee || G.beans <= 0),
  micro: mkQ(S.microQ, null),
  canteen: mkQ(S.canteenQ, () => !canteenServing()),
};
function rebindQ() { Q.printer.slots = S.printerQ; Q.boss.slots = S.bossQ; Q.coffee.slots = S.coffeeQ; Q.micro.slots = S.microQ; Q.canteen.slots = S.canteenQ; for (const k in Q) Q[k].m.length = 0; }
const leaveQ = (w, q) => { const i = q.m.indexOf(w); if (i >= 0) q.m.splice(i, 1); };
const canteenServing = () => G.kitchen.ready && G.workers.some(w => w.step && w.step.serve && w.state === 'in');

/* ---------- plan steps ---------- */
const P = {
  go: (sp, o) => Object.assign({ k: 'go', x: sp.x, z: sp.z, face: sp.face }, o || {}),
  do: o => Object.assign({ k: 'do', t: 1 }, o),
  q: (q, o) => Object.assign({ k: 'q', q, t: 1 }, o),
  fn: f => ({ k: 'fn', f }),
};
const CARRY = { paper: 1, tray: 1, box: 1 };
function setPath(w, cx, cz) {
  const p = World.findPath(wcx(w), wcz(w), cx, cz);
  if (!p) { w.path = [{ x: World.wc(Math.floor(cx)), z: World.wc(Math.floor(cz)) }]; w.pathI = 0; w.x = w.path[0].x; w.z = w.path[0].z; return false; }
  w.path = p; w.pathI = 0; return true;
}
function moveAlong(w, dt, run) {
  if (!w.path || w.pathI >= w.path.length) return true;
  let d = SPEED * (run ? 1.6 : 1) * dt;
  while (d > 0 && w.pathI < w.path.length) {
    const p = w.path[w.pathI], dx = p.x - w.x, dz = p.z - w.z, l = Math.hypot(dx, dz);
    if (l > 1e-4) w.face = Math.atan2(dx, dz);
    if (l <= d) { w.x = p.x; w.z = p.z; d -= l; w.pathI++; w.walked += l; }
    else { w.x += dx / l * d; w.z += dz / l * d; w.walked += d; d = 0; }
  }
  return w.pathI >= w.path.length;
}
function beginStep(w, s) {
  w.fx = null;
  if (s.k === 'go') {
    if (s.prop !== undefined) w.prop = s.prop;
    w.anim = s.anim || (w.prop && CARRY[w.prop] ? 'carry' : 'walk'); w.sitting = false;
    w.label = s.label || (w.seat && s.x === w.seat.x && s.z === w.seat.z ? 'Идёт на рабочее место' : w.npc ? (w.label || 'Идёт') : 'Идёт по делам');
    if (s.tag !== undefined) w.tag = s.tag;
    setPath(w, s.x, s.z);
  } else if (s.k === 'do') {
    w.anim = s.anim || 'idle'; w.prop = s.prop || null; w.sitting = !!s.sit; w.fx = s.fx || null;
    w.label = typeof s.label === 'function' ? s.label(w) : (s.label || '');
    if (s.tag !== undefined) w.tag = s.tag;
    if (s.begin && !s.begun) { s.begun = true; s.begin(w, s); }
  } else if (s.k === 'q') {
    if (!s.q.m.includes(w)) s.q.m.push(w);
    s.idx = -1; s.arr = false; s.wait = s.wait || 0; w.sitting = false; w.prop = s.prop || null; w.label = s.goLabel || s.waitLabel || 'Идёт в очередь';
  }
}
function endStep(w, s) { w.step = null; w.tag = null; w.fx = null; if (s.spot) freeSpot(w, s.spot); if (s.end) s.end(w, s); }
function interrupt(w, plan) {
  const s = w.step;
  if (s) { if (s.k === 'q') leaveQ(w, s.q); if (s.abort) s.abort(w, s); }
  w.step = null; w.tag = null; w.fx = null; w.prop = null; releaseSpots(w); w.plan = plan || [];
}
function insertStep(w, step) {
  const s = w.step;
  if (s) { if (s.k === 'q') leaveQ(w, s.q); w.plan.unshift(s); }
  w.step = null; w.plan.unshift(step);
}
const softEnd = w => { const s = w.step; if (s && s.k === 'do' && (s.work || s.idle || s.slack)) s.t = 0; };
const interruptible = w => present(w) && w.step && w.step.k === 'do' && (w.step.work || w.step.idle || w.step.slack || w.step.duty) && !w.step.serve;

function tickStep(w, dt) {
  let s = w.step;
  if (!s) {
    s = w.plan.shift();
    if (!s) { releaseSpots(w); w.prop = null; decide(w); s = w.plan.shift(); if (!s) return; }
    w.step = s; beginStep(w, s);
  }
  if (s.k === 'fn') { w.step = null; s.f(w); return; }
  if (s.k === 'go') {
    if (s.tick) s.tick(w, dt, s);
    if (moveAlong(w, dt, s.run)) { if (s.face != null) w.face = s.face; if (w.step === s) { w.step = null; if (s.end) s.end(w, s); } }
    return;
  }
  if (s.k === 'do') {
    if (s.slack) { w.day.slacked += dt; w.lastSlackT = T(); }
    if (s.brk) w.day.breaks += dt;
    if (s.chat && Math.random() < 0.012 * dt) bubble(w, pick(s.lunch ? BUB.lunch : BUB.chat));
    if (s.tick && s.tick(w, dt, s) === true) { if (w.step === s) endStep(w, s); return; }
    if (w.step !== s) return;
    s.t -= dt; if (s.t <= 0) endStep(w, s);
    return;
  }
  if (s.k === 'q') {
    const q = s.q; let idx = q.m.indexOf(w);
    if (idx < 0) { q.m.push(w); idx = q.m.length - 1; }
    if (idx !== s.idx) { s.idx = idx; const sl = q.slots[Math.min(idx, q.slots.length - 1)]; setPath(w, sl.x, sl.z); s.face = sl.face; s.arr = false; w.anim = w.prop && CARRY[w.prop] ? 'carry' : 'walk'; }
    if (!s.arr) { if (moveAlong(w, dt)) { s.arr = true; w.face = s.face; w.anim = 'idle'; w.label = s.waitLabel || 'Стоит в очереди'; } return; }
    s.wait += dt;
    const fail = () => { leaveQ(w, q); w.step = null; w.plan = []; if (s.fail) s.fail(w, s); };
    if (idx === 0) {
      if (q.blocked && q.blocked()) { s.blockedFor = (s.blockedFor || 0) + dt; w.anim = 'idle'; if (s.blockedFor > (s.patience || 14)) fail(); return; }
      w.anim = s.anim || 'idle'; if (s.label) w.label = s.label;
      s.t -= dt; if (s.t <= 0) { leaveQ(w, q); w.step = null; if (s.end) s.end(w, s); }
    } else if (s.wait > (s.patience || 14) * 3) fail();
  }
}

/* ================= decisions of a worker ================= */
function decide(w) {
  if (w.npc) { w.plan = [P.go(S.exit), P.fn(removeNpc)]; return; }
  const m = G.minute;
  if (G.night) return nightPlan(w);
  if (w.flags.fired) return planLeave(w, true);
  if (w.flags.goHome || m >= w.leaveAt) return planLeave(w);
  if (w.flags.summon) return planSummon(w);
  if (w.partying) return planParty(w);
  if (planNeeds(w)) return;
  if (w.striking) return planStrike(w);
  if (w.pendingReport) return planReport(w);
  switch (w.role) {
    case 'chef': if (dutyChef(w)) return; break;
    case 'cook': if (dutyCook(w)) return; break;
    case 'cleaner': return dutyCleaner(w);
    case 'guard': return dutyGuard(w);
    case 'reception': return dutyReception(w);
  }
  const j = takeJob(w); if (j) return planJob(w, j);
  if (w.role === 'office' && G.upgrades.plants && chance(0.12)) { const sp = pick(S.plantSpots); w.plan = [P.go(sp, { label: 'Идёт поливать цветы' }), P.do({ anim: 'fix', t: RND(2, 3), label: 'Поливает цветы', work: true, tick: (w, dt) => { w.day.worked += dt; } })]; return; }
  if (w.role === 'hr' && chance(0.22) && planOneOnOne(w)) return;
  if (w.role === 'pm' && chance(0.14)) { w.plan = [P.go(S.board, { label: 'Идёт к доске задач' }), P.do({ anim: 'fix', t: RND(3, 5), label: 'Двигает стикеры на доске', work: true, tick: (w, dt) => { w.day.worked += dt; } })]; return; }
  planWork(w);
}

function planNeeds(w) {
  const n = w.needs, m = G.minute;
  if (n.bladder > 78) return planWC(w);
  if (!w.hadLunch && m >= w.lunchAt && m < LUNCH_TO + 40 && w.role !== 'chef' && w.role !== 'cook') return planLunch(w);
  if (n.hunger > 90 && G.upgrades.vending) return planSnack(w);
  if (w.smoker && n.nicotine > 70) {
    const ban = G.policies.smokeBan;
    if (!ban || (w.has('rebel') && n.nicotine > 80) || (n.nicotine > 97 && chance(0.25))) return planSmoke(w, ban);
  }
  if (n.coffee > 70) return planCoffee(w);
  if (w.seat && (n.energy < 18 || (n.energy < 48 && w.hadLunch && G.minute < 16 * 60 && chance(w.has('lazy') || w.has('owl') ? 0.2 : 0.05)))) return planNap(w);
  if (n.social > 82) return planChat(w);
  if (n.stress > 72 || (n.stress > 45 && chance(0.07))) { if (G.upgrades.kicker && chance(0.6) && planKicker(w)) return true; return planVent(w); }
  if (G.upgrades.kicker && n.stress > 45 && chance(0.06) && planKicker(w)) return true;
  return false;
}
function planWC(w) {
  const sp = takeSpot(S.wc, w);
  if (!sp) { const c = World.nearFree(S.wcFix.x, S.wcFix.z, 2); w.plan = [P.go(c), P.do({ anim: 'nervous', t: 2, label: 'Ждёт, пока освободится туалет', brk: true })]; return true; }
  w.plan = [P.go(sp, { label: 'Идёт в туалет' }), P.do({ anim: 'idle', t: RND(3, 5), label: 'В туалете', brk: true, spot: sp, end: w => { w.needs.bladder = 0; } })];
  return true;
}
function planCoffee(w) {
  if (G.broken.coffee || G.beans <= 0) { w.needs.coffee = 52; addMod(w, 'nocoffee', 'Остался без кофе|Осталась без кофе', -5, 150); return planCooler(w); }
  const turbo = G.upgrades.coffee2;
  w.plan = [P.q(Q.coffee, { t: turbo ? 1.4 : 2.8, anim: 'fix', label: 'Варит кофе', goLabel: 'Идёт за кофе', waitLabel: 'Стоит в очереди за кофе', patience: 12,
    end(w) {
      G.beans--; G.today.coffee++; w.needs.coffee = 0; w.needs.energy = clamp(w.needs.energy + (turbo ? 16 : 9), 0, 100); w.needs.bladder += 14;
      if (G.policies.freeCoffee) spend(2, 'Кофе'); else addMod(w, 'paycoffee', 'Кофе за свои деньги', -3, 240);
      if (turbo) addMod(w, 'goodcoffee', 'Отличный кофе', 4, 200);
      if (G.beans === 8) addJob('beans');
      if (chance(0.035) && !G.broken.coffee && !G.tutorial) breakDevice('coffee');
      if (chance(0.3)) bubble(w, pick(BUB.coffee));
      const here = chance(0.5) || !w.seat, sp = here ? takeSpot(S.breakTable.concat(S.breakSofa), w) : null;
      if (sp) w.plan.unshift(P.go(sp, { prop: 'mug', label: 'Несёт кофе' }), P.do({ anim: sp.sit ? 'sitDrink' : 'drink', sit: sp.sit, t: RND(4, 7), label: 'Пьёт кофе и отдыхает', prop: 'mug', brk: true, chat: true, spot: sp, end: w => { w.needs.social = Math.max(0, w.needs.social - 35); w.needs.stress = Math.max(0, w.needs.stress - 6); } }));
      else if (w.seat) w.plan.unshift(P.go(w.seat, { prop: 'mug', label: 'Несёт кофе на рабочее место', tick: (w, dt) => { if (Math.random() < 0.006 * dt) spawnDirt(w.x, w.z); } }), P.do({ anim: 'sitDrink', sit: true, t: RND(2, 4), label: 'Пьёт кофе за столом', prop: 'mug', brk: true }));
    },
    fail(w) { addMod(w, 'queue', 'Не дождался кофе|Не дождалась кофе', -4, 120); w.needs.coffee = 50; } })];
  return true;
}
function planCooler(w) {
  const sp = takeSpot(S.cooler, w); if (!sp) return false;
  w.plan = [P.go(sp, { label: 'Идёт к кулеру' }), P.do({ anim: 'drink', t: RND(2, 4), label: 'Пьёт воду у кулера', prop: 'mug', brk: true, chat: true, spot: sp, end: w => { w.needs.bladder += 6; w.needs.social = Math.max(0, w.needs.social - 15); } })];
  return true;
}
function planSmoke(w, sneak) {
  const sp = takeSpot(S.smoke, w); if (!sp) return false;
  if (sneak) w.day.sneaked = true;
  w.plan = [P.go(sp, { label: sneak ? 'Крадётся на перекур' : 'Идёт на перекур' }), P.do({ anim: 'smoke', t: RND(5, 7), label: sneak ? 'Курит втихаря' : 'Курит', prop: 'cig', fx: 'smoke', brk: true, slack: !!sneak, chat: true, spot: sp,
    begin: w => { if (chance(0.3)) bubble(w, pick(BUB.smoke)); },
    end: w => { w.needs.nicotine = 0; w.needs.stress = Math.max(0, w.needs.stress - 12); w.needs.social = Math.max(0, w.needs.social - 25); bondNear(w, o => o.anim === 'smoke', 4); } })];
  return true;
}
function planLunch(w) {
  const done = (w, kind) => {
    w.hadLunch = true; w.needs.hunger = 0; w.needs.energy = clamp(w.needs.energy + 5, 0, 100); w.needs.stress = Math.max(0, w.needs.stress - 10); w.needs.social = Math.max(0, w.needs.social - 40);
    if (kind === 'own') addMod(w, 'lunch', 'Домашняя еда', 3, 300);
    else { const q = G.kitchen.quality; addMod(w, 'lunch', q >= 72 ? 'Вкусный обед' : q <= 42 ? 'Обед был ужасен' : 'Нормальный обед', q >= 72 ? 6 : q <= 42 ? -6 : 2, 360); if (G.policies.freeLunch) addMod(w, 'freelunch', 'Обед за счёт фирмы', 5, 480); }
    if (chance(0.14)) spawnDirt(w.x + RND(-0.3, 0.3), w.z + RND(-0.3, 0.3));
    bondNear(w, o => o.step && o.step.lunch, 3);
  };
  const eat = (w, pool, prop, kind) => {
    const sp = takeSpot(pool, w) || takeSpot(S.canteenSeats.concat(S.breakSofa, S.lounge), w);
    const st = P.do({ anim: sp ? 'sitEat' : 'eat', sit: !!sp, t: RND(15, 22), label: 'Обедает', prop, brk: true, chat: true, lunch: true, spot: sp, begin: w => { if (chance(0.3)) bubble(w, pick(BUB.lunch)); }, end: w => done(w, kind) });
    if (sp) w.plan.unshift(P.go(sp, { prop, label: 'Несёт обед' }), st); else w.plan.unshift(st);
  };
  if (w.ownLunch || !S.canteenQ.length) {
    w.plan = [P.q(Q.micro, { t: 2.5, anim: 'idle', label: 'Греет обед в микроволновке', goLabel: 'Идёт греть обед', waitLabel: 'Ждёт микроволновку', patience: 15, end: w => eat(w, S.breakTable.length ? S.breakSofa : S.breakSofa, 'tray', 'own'), fail: w => { w.ownLunch = false; } })];
    return true;
  }
  w.plan = [P.q(Q.canteen, { t: 1.1, anim: 'hand', label: 'Берёт обед', goLabel: 'Идёт в столовую', waitLabel: 'Стоит в очереди в столовой', patience: 16,
    end(w) { G.kitchen.served++; if (G.policies.freeLunch) spend(7, 'Обеды'); eat(w, S.canteenSeats, 'tray', 'canteen'); },
    fail(w) {
      w.lunchAt = G.minute + 40; w.lunchFails = (w.lunchFails || 0) + 1;
      if (w.lunchFails >= 2 || G.minute > LUNCH_TO) { w.hadLunch = true; addMod(w, 'lunch', 'Остался без обеда|Осталась без обеда', -9, 360); if (G.upgrades.vending) planSnack(w); }
    } })];
  return true;
}
function planSnack(w) {
  w.plan = [P.go(S.vending, { label: 'Идёт к автомату со снеками' }), P.do({ anim: 'fix', t: 1.5, label: 'Покупает снек', brk: true }), P.do({ anim: 'eat', t: 3, label: 'Жуёт батончик', brk: true, end: w => { w.needs.hunger = Math.max(0, w.needs.hunger - 40); earn(1.5); } })];
  return true;
}
function planNap(w) {
  w.plan = [P.go(w.seat), P.do({ anim: 'sleep', sit: true, t: RND(14, 26), label: 'Спит на рабочем месте', slack: true, sleep: true, tag: 'Zzz', end: w => { w.needs.energy = clamp(w.needs.energy + 28, 0, 100); } })];
  return true;
}
function planVent(w) {
  const sp = takeSpot(S.windows.concat(S.lounge), w); if (!sp) return false;
  w.plan = [P.go(sp, { label: 'Идёт проветриться' }), P.do({ anim: sp.sit ? 'sit' : 'idle', sit: sp.sit, t: RND(6, 9), label: sp.sit ? 'Сидит на диване и смотрит в пустоту' : 'Смотрит в окно и думает о жизни', brk: true, spot: sp, begin: w => { if (chance(0.5)) bubble(w, pick(BUB.window)); }, end: w => { w.needs.stress = Math.max(0, w.needs.stress - 26); } })];
  return true;
}
function planKicker(w) {
  const sp = takeSpot(S.kicker, w); if (!sp) return false;
  w.plan = [P.go(sp, { label: 'Идёт играть в кикер' }), P.do({ anim: 'fix', t: RND(7, 10), label: 'Рубится в настольный футбол', slack: true, chat: true, spot: sp, end: w => { w.needs.stress = Math.max(0, w.needs.stress - 28); w.needs.social = Math.max(0, w.needs.social - 40); addMod(w, 'kicker', 'Сыграл в кикер|Сыграла в кикер', 4, 180); bondNear(w, o => o.step && o.step.slack && o.anim === 'fix', 5); } })];
  return true;
}
function chatLines(a, b, dur, pool) {
  return (w, dt, s) => { s.ct = (s.ct || 0) + dt; if (s.ct > 2.2) { s.ct = 0; s.flip = !s.flip; bubble(s.flip ? a : b, pick(pool || BUB.chat), 2.6); } };
}
function planChat(w) {
  const cands = G.workers.filter(c => c !== w && c.seat && interruptible(c) && c.step.sit && !c.step.sleep && dist(c, w) < 14 && T() - c.talkT > 60);
  if (!cands.length) { w.needs.social = 60; return planCooler(w); }
  const pals = cands.filter(c => relOf(w, c) >= 40), okc = cands.filter(c => relOf(w, c) > -40), same = okc.filter(c => c.dept === w.dept);
  const c = pick(pals.length && chance(0.6) ? pals : same.length && chance(0.7) ? same : okc.length ? okc : cands);
  const row = relOf(w, c) < -25 ? chance(0.5) : chance((w.has('hothead') || c.has('hothead') ? 0.12 : 0.04) + (w.mood < 30 ? 0.1 : 0));
  const cell = World.nearFree(wcx(c), wcz(c), 2), dur = RND(4, 8);
  c.talkT = T() + 30;
  w.plan = [P.go({ x: cell.x, z: cell.z }, { label: 'Идёт поболтать: ' + c.first }), P.fn(w => {
    if (!interruptible(c)) { w.needs.social = 55; return; }
    w.face = Math.atan2(c.x - w.x, c.z - w.z); c.talkT = T();
    insertStep(c, P.do({ anim: 'sitTalk', sit: true, t: dur, label: 'Болтает: ' + w.first, brk: true, end: c => { c.needs.social = Math.max(0, c.needs.social - 50); addMod(c, 'chat', c.has('introvert') ? 'Отвлекли болтовнёй' : 'Поболтал с коллегой|Поболтала с коллегой', c.has('introvert') ? -3 : 3, 180); } }));
    if (row) {
      w.emo = { k: 'angry', ttl: dur }; c.emo = { k: 'angry', ttl: dur };
      c.step && (c.step.label = 'Ругается: ' + w.first, c.label = c.step.label);
      w.plan.unshift(P.do({ anim: 'talk', t: dur, label: 'Ругается: ' + c.first, slack: true, tick: chatLines(w, c, 0, BUB.quarrel), end: w => { w.needs.social = 0; w.needs.stress = clamp(w.needs.stress + 12, 0, 100); c.needs.stress = clamp(c.needs.stress + 12, 0, 100); relAdd(w, c, -RND(10, 18)); addMod(w, 'chat', 'Поругался с коллегой|Поругалась с коллегой', -5, 240); addMod(c, 'chat', 'Поругался с коллегой|Поругалась с коллегой', -5, 240); logEv(w.name + ' и ' + c.name + ' поругались на весь опенспейс.', 'info', w, true); } }));
      return;
    }
    w.plan.unshift(P.do({ anim: 'talk', t: dur, label: 'Болтает: ' + c.first, slack: true, tick: chatLines(w, c), end: w => { w.needs.social = 0; relAdd(w, c, RND(3, 7) + (c.has('kind') || w.has('kind') ? 2 : 0)); addMod(w, 'chat', 'Поболтал с коллегой|Поболтала с коллегой', 3 + (c.has('kind') ? 2 : 0), 180); } }));
  })];
  return true;
}
function planOneOnOne(w) {
  const c = G.workers.filter(c => c !== w && c.seat && interruptible(c) && c.step.sit && !c.step.sleep && c.mood < 46).sort((a, b) => a.mood - b.mood)[0];
  if (!c) return false;
  const cell = World.nearFree(wcx(c), wcz(c), 2), dur = RND(6, 9);
  w.plan = [P.go({ x: cell.x, z: cell.z }, { label: 'Идёт поговорить по душам: ' + c.first }), P.fn(w => {
    if (!interruptible(c)) return;
    w.face = Math.atan2(c.x - w.x, c.z - w.z);
    insertStep(c, P.do({ anim: 'sitTalk', sit: true, t: dur, label: 'Жалуется HR на жизнь', brk: true, end: c => { addMod(c, 'hr', 'Поговорил с HR|Поговорила с HR', 7, 420); c.needs.stress = Math.max(0, c.needs.stress - 15); } }));
    w.plan.unshift(P.do({ anim: 'talk', t: dur, label: 'Проводит беседу один на один: ' + c.first, work: true, tick: (w, dt) => { w.day.worked += dt; } }));
  })];
  return true;
}

/* ---------- work ---------- */
function efficiency(w, t) {
  let e = 0.45 + w.skill * 0.11;
  e *= clamp(0.5 + w.mood / 105, 0.5, 1.4);
  if (w.needs.energy < 22) e *= 0.7;
  if (w.fear > 40) e *= 1.08;
  if (w.has('perfect')) e *= 0.9; if (w.has('workaholic')) e *= 1.08;
  if (t && t.urgent) e *= 1.18;
  if (G.buffs.plan) e *= 1.08;
  if (G.buffs.sync && w.dept === 'dev') e *= 1.06;
  if (G.buffs.rant > T()) e *= 1.12;
  if (G.upgrades.server && (w.dept === 'dev' || w.group === 'it')) e *= 1.12;
  if (G.heat) e *= 0.9;
  if (w.sick > 0) e *= 0.7;
  if (w.buddies) e *= 1.03; if (w.foe) e *= 0.96;
  if (w.sabUntil > T()) e *= 0.75;
  return e;
}
function slackChance(w) {
  let p = w.has('lazy') ? 0.3 : w.has('workaholic') ? 0.02 : (w.has('strict') || w.has('perfect')) ? 0.05 : 0.11;
  if (w.mood < 35) p *= 1.6; if (w.fear > 40) p *= 0.45;
  if (G.upgrades.cctv) p *= 0.55; if (G.buffs.rant > T()) p *= 0.3; if (w.discT > T()) p *= 0.3;
  if (w.sabUntil > T()) p = Math.max(p * 2.4, 0.3);
  return p;
}
const WORK_ANIM = { sales: ['sitCall', 'phone'], support: ['sitCall', null], legal: ['read', null] };
function workTick(w, dt, s) {
  if (G.broken.pc[w.id]) { w.label = 'Сидит без компьютера и ждёт сисадмина'; w.anim = 'sit'; w.day.idle += dt; return; }
  const inc = G.incident && w.dept === 'dev' && w.group !== 'pm' ? G.incident : null;
  const t = inc || w.task;
  if (!t || (!inc && t.status !== 'active')) return true;
  const e = efficiency(w, t);
  t.done += e * dt; w.day.worked += dt; w.day.output += e * dt;
  if (w.role === 'support') G.tickets = Math.max(0, G.tickets - e * dt * 0.07);          // the support desk answers tickets alongside its tasks
  if (s.va > 0) { s.va -= dt; if (s.va <= 0) w.anim = s.an0; }
  else if (Math.random() < 0.012 * dt) { s.va = RND(2.5, 4.5); s.an0 = s.an0 || w.anim; w.anim = w.sick > 0 ? 'sneeze' : w.needs.energy < 35 ? 'stretch' : pick(['think', 'think', 'stretch']); if (w.sick > 0) bubble(w, pick(BUB.sick)); }
  let p = 0.0008 * dt * (1 + (100 - w.needs.energy) / 70) * (1 + w.needs.stress / 90) * ((12 - w.skill) / 6);
  if (w.has('klutz')) p *= 2.3; if (w.has('perfect') || w.has('strict')) p *= 0.45; if (t.urgent) p *= 1.3;
  if (w.sick > 0) p *= 1.6; if (w.sabUntil > T()) p *= 1.8; if (t.rough) p *= 1.5;
  if (!inc && !G.tutorial && Math.random() < p) mistake(w, t);
  if (Math.random() < 0.004 * dt) bubble(w, pick(inc ? BUB.incident : (BUB[w.group] || BUB.dev)));
  if (t.done >= t.need) { if (inc) resolveIncident(w); else finishTask(w, t); return true; }
}
function planWork(w) {
  if (!w.seat) { w.plan = [P.do({ anim: 'idle', t: 4, label: 'Ждёт указаний', idle: true })]; return; }
  if (Math.random() < slackChance(w)) {
    w.plan = [P.go(w.seat), P.do({ anim: 'phone', sit: true, prop: 'phone', t: RND(6, 14), label: pick(SLACK_LABELS), slack: true, begin: w => { if (chance(0.25)) bubble(w, pick(BUB.slack)); } })];
    return;
  }
  let t = w.task;
  if (t && t.status !== 'active') { w.task = null; t = null; }
  if (!t && w.group) t = pickTask(w);
  const inc = G.incident && w.dept === 'dev' && w.group !== 'pm';
  if (!t && !inc) {
    if (w.role === 'support' && G.tickets > 0.5) {
      w.plan = [P.go(w.seat), P.do({ anim: 'sitCall', sit: true, t: RND(20, 35), work: true, label: () => 'Разгребает тикеты (в очереди: ' + Math.ceil(G.tickets) + ')',
        tick: (w, dt, s) => { const e = efficiency(w); G.tickets = Math.max(0, G.tickets - e * dt * 0.11); w.day.worked += dt; w.day.output += e * dt * 0.5; w.label = 'Разгребает тикеты (в очереди: ' + Math.ceil(G.tickets) + ')'; if (Math.random() < 0.004 * dt) bubble(w, pick(BUB.support)); if (G.tickets <= 0) return true; } })];
      return;
    }
    w.plan = [P.go(w.seat), P.do({ anim: 'sit', sit: true, t: RND(5, 10), label: w.group ? 'Сидит без задач' : 'Скучает', idle: true, tag: w.group ? '?' : null, tick: (w, dt) => { w.day.idle += dt; } })];
    return;
  }
  const an = WORK_ANIM[w.group] || ['type', null];
  w.plan = [P.go(w.seat), P.do({ anim: an[0], prop: an[1], sit: true, t: RND(25, 50), work: true, tick: workTick,
    label: w => (G.incident && w.dept === 'dev' && w.group !== 'pm') ? 'Поднимает упавший прод' : ROLES[w.role].verb + ': «' + (w.task ? w.task.title : '') + '»' })];
}
function planReport(w) {
  const t = w.pendingReport;
  w.plan = [
    P.q(Q.printer, { t: 1.5, anim: 'fix', label: 'Печатает отчёт', goLabel: 'Идёт печатать отчёт', waitLabel: 'Ждёт у принтера', patience: 22, end: w => { if (chance(0.02) && !G.tutorial) breakDevice('printer'); }, fail: w => submitReport(w, t, true) }),
    P.q(Q.boss, { t: 2, anim: 'hand', prop: 'paper', label: 'Сдаёт отчёт боссу', goLabel: 'Несёт отчёт боссу', waitLabel: 'Ждёт у стола босса с отчётом', patience: 30, end: w => submitReport(w, t), fail: w => submitReport(w, t, true) }),
  ];
}
function planSummon(w) {
  if (!claim(S.summon, w)) { w.flags.summon = false; return planWork(w); }
  w.plan = [P.go(S.summon, { label: 'Идёт на ковёр к боссу', run: true }), P.do({ anim: 'nervous', t: 45, label: 'Стоит на ковре у босса', carpet: true, tag: '!', spot: S.summon,
    tick: w => { if (!w.flags.summon) return true; }, end: w => { w.flags.summon = false; } })];
}
function planLeave(w, fired) {
  w.leaving = true; w.flags.summon = false;
  if (fired) {
    const pl = [];
    if (w.seat) pl.push(P.go(w.seat, { label: 'Идёт собирать вещи', tag: 'УВОЛЕН' }), P.do({ anim: 'fix', t: 3, label: 'Собирает вещи в коробку', tag: 'УВОЛЕН' }));
    pl.push(P.go(S.exit, { prop: 'box', label: 'Уходит с коробкой', tag: 'УВОЛЕН' }), P.fn(removeWorker));
    w.plan = pl; return;
  }
  if (w.pendingReport) submitReport(w, w.pendingReport, true);
  if (chance(0.3)) bubble(w, pick(BUB.bye));
  w.plan = [P.go(S.entrance, { label: w.flags.goHome ? 'Уходит домой пораньше' : 'Идёт домой' }), P.go(S.exit, { label: w.flags.goHome ? 'Уходит домой пораньше' : 'Идёт домой', prop: wet() ? 'umbrella' : null }), P.fn(w => { w.state = 'gone'; w.label = 'Дома'; w.prop = null; releaseSpots(w); })];
}

/* ---------- service roles ---------- */
function lunchReady(by) {
  const K = G.kitchen, chef = inRole('chef'), c = chef || by;
  K.ready = true;
  K.quality = clamp((chef ? 35 + chef.skill * 5 : 22 + c.skill * 4) + (c.mood - 50) * 0.3 + (G.upgrades.stove ? 12 : 0) + RND(-5, 5), 10, 100);
  logEv('Обед готов: ' + K.menu.join(', ') + '.', 'info', by);
}
function dutyChef(w) {
  const K = G.kitchen, m = G.minute, wk = (w, dt) => { w.day.worked += dt; };
  if (!K.ready) {
    const st = chance(0.55), sp = st ? S.chefStove : S.chefPrep;
    w.plan = [P.go(sp), P.do({ anim: 'cook', t: RND(10, 18), fx: st ? 'steam' : null, duty: true, label: st ? pick(['Варит суп', 'Жарит котлеты', 'Помешивает соус']) : pick(['Шинкует капусту', 'Режет лук и не плачет', 'Отбивает мясо']),
      tick: (w, dt) => { w.day.worked += dt; K.progress += dt * (0.25 + w.skill * 0.04) * (0.6 + w.mood / 150); if (Math.random() < 0.004 * dt) bubble(w, pick(BUB.chef)); if (K.progress >= 100 && !K.ready) lunchReady(w); } })];
    return true;
  }
  if (m < LUNCH_TO && !inRole('cook') && claim(S.cookServe, w)) { w.plan = [P.go(S.cookServe), P.do({ anim: 'idle', t: RND(15, 25), label: 'Сам стоит на раздаче', serve: true, duty: true, spot: S.cookServe, tick: wk })]; return true; }
  if (m < LUNCH_TO) { w.plan = [P.go(S.chefStove), P.do({ anim: 'cook', t: RND(12, 20), label: 'Готовит добавку', fx: 'steam', duty: true, tick: wk })]; return true; }
  w.plan = [P.go(chance(0.5) ? S.chefStove : S.chefPrep), P.do({ anim: 'fix', t: RND(10, 16), label: pick(['Драит плиту', 'Составляет меню на завтра', 'Точит ножи']), duty: true, tick: wk })];
  return true;
}
function dutyCook(w) {
  const K = G.kitchen, m = G.minute, wk = (w, dt) => { w.day.worked += dt; };
  if (K.ready && m < LUNCH_TO && claim(S.cookServe, w)) {
    w.plan = [P.go(S.cookServe), P.do({ anim: 'idle', t: RND(15, 25), label: 'Стоит на раздаче', serve: true, duty: true, spot: S.cookServe,
      tick: (w, dt) => { w.day.worked += dt; w.anim = Q.canteen.m.length ? 'cook' : 'idle'; if (Q.canteen.m.length && Math.random() < 0.01 * dt) bubble(w, pick(BUB.cook)); } })];
    return true;
  }
  if (!K.ready) {
    w.plan = [P.go(S.cookPrep), P.do({ anim: 'cook', t: RND(10, 16), label: pick(['Чистит картошку', 'Режет салат', 'Лепит котлеты']), duty: true,
      tick: (w, dt) => { w.day.worked += dt; K.progress += dt * (inRole('chef') ? 0.18 : 0.42); if (K.progress >= 100 && !K.ready) lunchReady(w); } })];
    return true;
  }
  w.plan = [P.go(S.cookWash), P.do({ anim: 'fix', t: RND(10, 16), label: pick(['Моет посуду', 'Протирает подносы', 'Убирает кухню']), duty: true, tick: wk })];
  return true;
}
function dutyCleaner(w) {
  const wk = (w, dt) => { w.day.worked += dt; };
  const j = takeJob(w); if (j) return planJob(w, j);
  const free = G.dirt.filter(d => !d.by || !byId(d.by) || !present(byId(d.by)));
  if (free.length) {
    const d = free.sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z))[0]; d.by = w.id;
    const c = World.nearFree(d.x / CELL, d.z / CELL, 2);
    w.plan = [P.go(c, { prop: 'mop', anim: 'walk', label: 'Идёт убирать' }), P.do({ anim: 'mop', prop: 'mop', t: RND(2, 3.5), label: 'Оттирает пятно', duty: true, tick: wk, begin: w => { if (chance(0.2)) bubble(w, pick(BUB.cleaner)); }, end: () => { G.dirt = G.dirt.filter(x => x !== d); } })];
    return;
  }
  if (chance(0.25)) { const sp = takeSpot(S.store, w); if (sp) { w.plan = [P.go(sp, { label: 'Идёт в подсобку' }), P.do({ anim: 'idle', t: RND(5, 9), label: 'Переводит дух в подсобке', brk: true, spot: sp })]; return; } }
  const room = pick(['open', 'open', 'lobby', 'canteen', 'break', 'meet', 'wc', 'kitchen'].filter(id => World.ROOMS.some(r => r.id === id))), c = World.randCell(room), name = World.ROOMS.find(r => r.id === room).name.toLowerCase();
  w.plan = [P.go(c, { prop: 'mop', anim: 'walk', label: 'Идёт мыть пол' }), P.do({ anim: 'mop', prop: 'mop', t: RND(3, 5), label: 'Моет пол: ' + name, duty: true, tick: wk })];
}
function dutyGuard(w) {
  const due = G.patrols.find(p => !p.done && G.minute >= p.at);
  if (due) {
    due.done = true;
    const wake = (g) => { for (const o of G.workers) if (o.step && o.step.sleep && present(o) && dist(o, g) < 2.6) { o.step.t = 0; o.fear += 10; bubble(g, 'Не спать!'); setTimeout(() => bubble(o, pick(BUB.wake)), 900); } };
    w.plan = World.PATROL.map(c => P.go({ x: c[0], z: c[1] }, { label: 'Обходит офис', tick: wake }));
    return;
  }
  w.plan = [P.go(S.guardPost), P.do({ anim: chance(0.35) ? 'read' : 'sit', sit: true, t: RND(15, 30), label: pick(['Следит за входом', 'Смотрит в мониторы', 'Разгадывает сканворд']), duty: true, tick: (w, dt) => { w.day.worked += dt; if (Math.random() < 0.002 * dt) bubble(w, pick(BUB.guard)); } })];
}
function dutyReception(w) {
  const j = takeJob(w); if (j) return planJob(w, j);
  if (G.mail > 0 && !Q.boss.m.includes(w)) { G.mail = 0; w.plan = [P.q(Q.boss, { t: 1.2, anim: 'hand', prop: 'paper', label: 'Отдаёт почту боссу', waitLabel: 'Несёт почту боссу', patience: 20 })]; return; }
  const r = Math.random(), wk = (w, dt) => { w.day.worked += dt; if (Math.random() < 0.003 * dt) bubble(w, pick(BUB.reception)); };
  if (r < 0.1 && slackChance(w) > 0.08) { w.plan = [P.go(S.receptionSeat), P.do({ anim: 'phone', sit: true, prop: 'phone', t: RND(5, 10), label: 'Листает ленту', slack: true })]; return; }
  const v = r < 0.45 ? ['Отвечает на звонки', 'sitCall', 'phone'] : r < 0.8 ? ['Разбирает почту', 'type', null] : ['Записывает посетителей', 'type', null];
  w.plan = [P.go(S.receptionSeat), P.do({ anim: v[1], sit: true, prop: v[2], t: RND(12, 24), label: v[0], duty: true, work: true, tick: wk })];
}

/* ---------- repair / errand jobs ---------- */
const JOBS = {
  printer: { roles: ['sysadmin', 'office'], spot: () => S.printerFix, dur: 9, label: 'Чинит принтер', done: () => { G.broken.printer = false; logEv('Принтер снова печатает.', 'good'); } },
  coffee:  { roles: ['sysadmin', 'office'], spot: () => S.coffeeFix, dur: 12, label: 'Чинит кофемашину', done: () => { G.broken.coffee = false; logEv('Кофемашина починена. Офис спасён.', 'good'); } },
  beans:   { roles: ['office', 'reception', 'sysadmin'], spot: () => S.coffeeFix, dur: 3, label: 'Засыпает зёрна в кофемашину', done: () => { G.beans = 45; spend(60, 'Кофе'); } },
  clog:    { roles: ['cleaner'], spot: () => S.wcFix, dur: 10, label: 'Пробивает засор', done: () => { G.broken.wc = false; logEv('Засор в туалете устранён.', 'good'); } },
  pc:      { roles: ['sysadmin'], dur: 10, label: 'Чинит компьютер', done: j => { delete G.broken.pc[j.target]; const o = byId(j.target); if (o) logEv('Компьютер починен: ' + o.name + ' снова в строю.', 'good', o); } },
};
function addJob(kind, target) { if (G.jobs.some(j => j.kind === kind && j.target === target)) return; G.jobs.push({ kind, target, by: null }); }
function takeJob(w) { const j = G.jobs.find(j => !j.by && JOBS[j.kind].roles.includes(w.role)); if (j) j.by = w.id; return j; }
function planJob(w, j) {
  const d = JOBS[j.kind]; let sp;
  if (j.kind === 'pc') { const o = byId(j.target); if (!o || !o.seat) { G.jobs = G.jobs.filter(x => x !== j); delete G.broken.pc[j.target]; return planWork(w); } const c = World.nearFree(o.seat.x, o.seat.z, 2); sp = { x: c.x, z: c.z, face: Math.atan2(o.seat.x - c.x, o.seat.z - c.z) }; }
  else sp = d.spot();
  w.plan = [P.go(sp, { label: 'Идёт: ' + d.label.toLowerCase(), run: true }), P.do({ anim: 'fix', t: d.dur * (1.5 - w.skill * 0.06), label: d.label, work: true, tick: (w, dt) => { w.day.worked += dt; },
    abort: () => { j.by = null; }, end: () => { G.jobs = G.jobs.filter(x => x !== j); d.done(j); } })];
}
function breakDevice(kind, target) {
  if (kind === 'printer') { if (G.broken.printer) return; G.broken.printer = true; addJob('printer'); logEv('Принтер зажевал бумагу. Отчёты не распечатать, пока его не починят.', 'warn'); }
  else if (kind === 'coffee') { if (G.broken.coffee) return; G.broken.coffee = true; addJob('coffee'); logEv('Кофемашина сломалась! Кофеманы на грани.', 'bad'); }
  else if (kind === 'clog') { if (G.broken.wc) return; G.broken.wc = true; addJob('clog'); logEv('В туалете засор. Нужен уборщик.', 'warn'); }
  else if (kind === 'pc') { const o = target || pick(G.workers.filter(w => w.seat && present(w) && w.group)); if (!o || G.broken.pc[o.id]) return; G.broken.pc[o.id] = true; addJob('pc', o.id); logEv('У сотрудника сломался компьютер: ' + o.name + '.', 'warn', o); }
}
function spawnDirt(x, z) { if (G.dirt.length >= 46) return; G.dirt.push({ x, z, r: RND(0.16, 0.3), rot: RND(0, 6), by: null }); }
