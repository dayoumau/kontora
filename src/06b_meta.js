/* ================= META: weather, goals and pressure, growth, relationships, absences, projects, long events, night, saves ================= */

/* ---------- weather & seasons ---------- */
const wet = () => G.weather === 'rain' || G.weather === 'snow';
const quiet = () => G.tutorial || G.attract;            // the training branch and the title-screen demo skip the meta game
function rollWeather() {
  const season = Math.floor(G.day / SEASON_DAYS) % 4, changed = season !== G.season, first = G.season < 0;
  G.season = season; G.weather = 'clear';
  if (!G.tutorial && !G.attract) {
    const wx = SEASONS[season].wx; let sum = 0; for (const k in wx) sum += wx[k];
    let r = Math.random() * sum; for (const k in wx) { r -= wx[k]; if (r < 0) { G.weather = k; break; } }
  }
  if (changed) { R.rebuild(true); if (G.day > 0 && !first) logEv('Наступила ' + SEASONS[season].low + '. ' + ['Листья желтеют, дожди зачастили.', 'Двор замело, люди чаще болеют.', 'Всё цветёт, работать не хочется.', 'Жара. Без кондиционера будет тяжело.'][season], 'info'); }
  const hw = hasEvent('heatwave');
  if (!G.upgrades.aircon && !quiet() && ((hw && (!hw.data.fans || chance(0.4))) || (season === 3 && G.weather === 'clear' && chance(0.15)))) { G.heat = true; logEv('В офисе жара: все устают быстрее и работают медленнее.', 'warn', null, true); }
}

/* ---------- long events ---------- */
const EVENT_NAMES = { audit: 'Налоговая проверка', strike: 'Забастовка', dumping: 'Конкурент демпингует', flu: 'Эпидемия гриппа', heatwave: 'Аномальная жара' };
const EVENT_HINT = {
  audit: 'Каждый день бухгалтерии падает срочная задача с документами. Не сдали к 18:00 — штраф.', strike: 'Недовольные стоят с плакатами и не работают. Каждый день −1 к репутации. Ответ ждёт во «Входящих».',
  dumping: 'Новые заказы на 15% дешевле, пока ' + RIVAL + ' сбивает цены.', flu: 'Люди заболевают в несколько раз чаще.', heatwave: 'Без кондиционера в офисе жара: усталость и −10% к работе.' };
const hasEvent = key => G.events.find(e => e.key === key);
function addEvent(key, days, data) { endEvent(key); const e = { key, from: G.day, until: G.day + days - 1, data: data || {} }; G.events.push(e); G.eventDay = G.day; return e; }
function endEvent(key) { G.events = G.events.filter(e => e.key !== key); }
function eventOver(e) {
  endEvent(e.key); G.eventDay = G.day; G.lastEvent = e.key;
  if (e.key === 'audit') { if (!e.data.fails) { addRep(3); logEv('Налоговая проверка закрыта без замечаний. Репутация +3.', 'good'); } else logEv('Налоговая проверка закончилась. Штрафов набежало на ' + fmtMoney(e.data.fines || 0) + '.', 'warn'); }
  else if (e.key === 'flu') logEv('Эпидемия гриппа пошла на спад.', 'good');
  else if (e.key === 'dumping') logEv(RIVAL + ' выдохлись и вернули обычные цены.', 'good');
  else if (e.key === 'heatwave') logEv('Жара спала.', 'good');
}
function spawnInspector() {
  const v = mkNpc('client'); v.name = 'Инспектор'; v.kind = 'inspector'; v.look.shirt = 0x2d3748; v.look.acc = ['tie', 'glasses'];
  const sp = takeSpot(S.meeting.length ? S.meeting : S.lobbySofa, v);
  const sit = P.do({ anim: 'read', sit: !!(sp && sp.sit), t: 16.6 * 60 - G.minute, label: 'Листает документы', tag: 'ИНСПЕКТОР', prop: 'paper', spot: sp, tick: (v, dt) => { if (Math.random() < 0.006 * dt) bubble(v, pick(BUB.inspector)); } });
  v.plan = sp ? [P.go(sp, { label: 'Идёт проверять документы' }), sit] : [P.go(S.hostWait, { label: 'Идёт проверять документы' }), sit];
}
const EVENT_START = {
  audit() { return { title: 'Налоговая проверка', text: 'Инспектор будет сидеть у вас три дня и каждый день требовать документы. Бухгалтерии придётся бросить всё остальное.', opts: [
    ['Встретить как есть', () => { addEvent('audit', 3, { fails: 0, fines: 0 }); auditMorning(true); return 'Проверка началась. Три дня бухгалтерия живёт в режиме «срочно».'; }],
    ['Нанять консультанта (−$1 200)', () => { spend(1200, 'Консультанты'); addEvent('audit', 3, { fails: 0, fines: 0, consult: true }); auditMorning(true); return 'Консультант берёт на себя половину бумаг. Бухгалтерии станет вдвое легче.'; }],
    ['«Решить вопрос» (−$2 000)', () => { spend(2000, 'Прочее'); if (chance(0.5)) return 'Инспектор закрыл папку и ушёл. Проверки не будет.'; spend(3000, 'Штрафы и возвраты'); addRep(-7); addEvent('audit', 3, { fails: 1, fines: 3000 }); auditMorning(true); return 'Инспектор оказался принципиальным. Штраф $3 000, репутация −7, и проверка всё равно идёт.'; }]] }; },
  dumping() { if (G.rival.power < G.rep - 20) return null; const cost = 900 + G.stage * 700; return { title: 'Конкурент демпингует', text: RIVAL + ' на три дня обрушили цены. Клиенты торгуются и требуют скидок.', opts: [
    ['Ответить рекламой (−' + fmtMoney(cost) + ')', () => { if (G.money < cost) { addEvent('dumping', 3); return 'Денег на рекламу нет. Придётся терпеть.'; } spend(cost, 'Реклама'); G.rival.power = Math.max(10, G.rival.power - 4); addRep(1); return 'Рекламная кампания перебила демпинг. Цены держатся.'; }],
    ['Переждать', () => { addEvent('dumping', 3); return 'Три дня новые заказы будут дешевле на 15%.'; }]] }; },
  flu() { if (G.season > 1 && chance(0.6)) return null; return { title: 'В городе грипп', text: 'Полгорода чихает. В ближайшие четыре дня люди будут заболевать в разы чаще.', opts: [
    ['Всех на удалёнку на три дня', () => { addEvent('flu', 4, { masks: true }); let n = 0; for (const w of G.workers) if (needsDesk(w.role) && !w.away) { setAway(w, 'remote', 3, true); n++; } return n + ' ' + plural(n, 'человек', 'человека', 'человек') + ' с завтрашнего дня работают из дома. Медленнее, зато здоровые.'; }],
    ['Купить маски и витамины (−$300)', () => { spend(300, 'Хозрасходы'); addEvent('flu', 4, { masks: true }); return 'Болеть будут реже. Но всё равно будут.'; }],
    ['Само пройдёт', () => { addEvent('flu', 4, {}); return 'Готовь больничные листы.'; }]] }; },
  heatwave() { if (G.season !== 3 || G.upgrades.aircon) return null; return { title: 'Аномальная жара', text: 'Синоптики обещают три дня пекла. Кондиционера у вас нет.', opts: [
    ['Купить вентиляторы (−$500)', () => { spend(500, 'Хозрасходы'); addEvent('heatwave', 3, { fans: true }); return 'Вентиляторы гоняют горячий воздух. Уже легче.'; }],
    ['Потерпят', () => { addEvent('heatwave', 3, {}); return 'Три дня в офисе баня.'; }]] }; },
};
function auditMorning(late) {
  const au = hasEvent('audit'); if (!au) return;
  const k = G.day - au.from + 1;
  if (G.workers.some(w => w.group === 'fin' && !w.absent)) {
    const t = genTask('fin', { title: 'Документы для проверки, день ' + k, urgent: true, days: 0, mult: 0.35 });
    t.need = Math.round(t.need * (au.data.consult ? 0.4 : 0.75) * (late ? 0.6 : 1)); t.audit = true;
  } else if (!au.data.consult) { spend(700, 'Штрафы и возвраты'); au.data.fails++; au.data.fines += 700; logEv('Инспектору некому отвечать: бухгалтерии нет на месте. Штраф $700.', 'bad'); }
  if (!late) G.sched.push({ at: 9 * 60 + 20, fn: spawnInspector }); else spawnInspector();
}

/* ---------- strike ---------- */
function checkUnrest() {
  if (quiet() || hasEvent('strike')) return;
  const ws = G.workers.filter(w => !w.away); if (ws.length < 4) return;
  const avg = ws.reduce((s, w) => s + w.mood, 0) / ws.length;
  G.unrest = avg < 37 ? G.unrest + 1 : 0;
  if (G.unrest >= 2) { G.unrest = 0; addEvent('strike', 99, { days: 0 }); G.today.notes.push('Терпение лопнуло: завтра часть людей выйдет бастовать.'); }
}
function strikeMorning() {
  const ev = hasEvent('strike'); if (!ev) return;
  ev.data.days++;
  const ws = G.workers.filter(w => !w.absent && w.role !== 'guard').sort((a, b) => a.mood - b.mood), min = Math.ceil(ws.length * 0.4);
  ws.forEach((w, i) => { w.striking = i < min || w.mood < 45; });
  if (!G.decisions.some(d => d.key === 'strike' && d.state === 'new')) G.sched.push({ at: 9 * 60 + 25, fn: () => { if (hasEvent('strike')) pushDecision(strikeDecision(), 'strike'); } });
}
function endStrike(text) { endEvent('strike'); for (const w of G.workers) w.striking = false; logEv('Забастовка окончена. ' + text, 'good'); }
function strikeDecision() {
  const st = G.workers.filter(w => w.striking), n = st.length, lead = st.slice().sort((a, b) => a.loyalty - b.loyalty)[0];
  const pay = Math.round(G.workers.reduce((s, w) => s + w.salary, 0) * 0.08 / 22);
  return { who: lead || null, title: 'Забастовка', text: n + ' ' + plural(n, 'человек стоит', 'человека стоят', 'человек стоят') + ' с плакатами и не ' + plural(n, 'работает', 'работают', 'работают') + '. Требуют уважения, денег и чтобы на них не орали.', opts: [
    ['Поднять всем зарплату на 8% (+' + fmtMoney(pay) + ' в день)', () => { for (const w of G.workers) { w.salary = Math.round(w.salary * 1.08 / 10) * 10; addMod(w, 'strike', 'Добились прибавки', 10, 2880); w.loyalty = clamp(w.loyalty + 8, 0, 100); } endStrike('Все получили +8% к зарплате.'); return 'Плакаты свернули. Фонд оплаты труда вырос.'; }],
    ['Премия $400 каждому бастующему', () => { const cost = n * 400; if (G.money < cost) return 'В кассе нет ' + fmtMoney(cost) + '. Бастующие это видят.'; spend(cost, 'Премии'); for (const w of st) addMod(w, 'strike', 'Откупились премией', 8, 1440); endStrike('Премии розданы.'); return 'Люди вернулись за столы. Надолго ли — вопрос.'; }],
    ['Пообещать разобраться', () => { if (chance(0.4)) { for (const w of st) addMod(w, 'strike', 'Босс пообещал перемены', 4, 1440); endStrike('Тебе поверили на слово.'); return 'Тебе поверили. В этот раз.'; } for (const w of st) w.loyalty = clamp(w.loyalty - 5, 0, 100); return 'Обещаниям никто не поверил. Забастовка продолжается.'; }],
    ['Уволить зачинщика', () => { if (!lead) return 'Зачинщика не нашли.'; Boss.fire(lead); if (chance(0.5)) { for (const w of G.workers) { w.fear = clamp(w.fear + 30, 0, 100); addMod(w, 'strike', 'Забастовку задавили', -8, 2880); } endStrike('Остальные испугались.'); return lead.first + ' ' + pa(lead, 'уволен') + ', остальные молча разошлись по местам. Запомнят надолго.'; } for (const w of st) w.loyalty = clamp(w.loyalty - 10, 0, 100); return lead.first + ' ' + pa(lead, 'уволен') + ', но бастующих это только разозлило.'; }]] };
}
function planStrike(w) {
  const c = World.nearFree(S.entrance.x - RI(2, 5), S.entrance.z + RI(-3, 3), 3);
  w.plan = [P.go(c, { label: 'Идёт бастовать', prop: 'sign' }), P.do({ anim: 'protest', prop: 'sign', t: RND(25, 45), label: 'Бастует', tag: 'БАСТУЮ', brk: true, begin: w => { w.face = FE; },
    tick: (w, dt) => { if (!w.striking) return true; if (Math.random() < 0.012 * dt) bubble(w, pick(BUB.strike)); } })];
}

/* ---------- office party: a scene, not a button ---------- */
function scheduleParty() {
  const today = G.minute < 15.5 * 60; G.partyAt = today ? G.day : G.day + 1;
  if (today) { G.sched.push({ at: 16.5 * 60, fn: startParty }); G.sched.sort((a, b) => a.at - b.at); }
  return today ? 'Сегодня в 16:30 работа заканчивается и начинается банкет.' : 'Сегодня уже поздно. Банкет завтра в 16:30.';
}
function startParty() {
  G.partyOn = true; G.hungover = true; G.partyAt = -1;
  logEv('Корпоратив! Работа на сегодня закончена, столы сдвинуты.', 'good');
  for (const w of G.workers) { if (!present(w) || w.flags.fired || w.role === 'guard') continue; w.partying = true; w.striking = false; w.leaveAt = WORK_END + RND(15, 50); w.flags.summon = false; interrupt(w, []); }
}
function planParty(w) {
  const rooms = ['canteen', 'break', 'open'].filter(id => World.ROOMS.some(r => r.id === id)), c = World.randCell(rooms[0] === 'canteen' || chance(0.6) ? rooms[0] : pick(rooms));
  const an = pick(['dance', 'dance', 'talk', 'drink', 'cheer']);
  w.plan = [P.go(c, { label: 'Идёт веселиться', prop: 'glass' }), P.do({ anim: an, prop: 'glass', t: RND(5, 11), label: an === 'dance' ? 'Танцует на корпоративе' : 'Гуляет на корпоративе', brk: true,
    tick: (w, dt) => { if (Math.random() < 0.03 * dt) bubble(w, pick(BUB.party)); }, end: w => { bondNear(w, o => o.partying, RND(2, 6)); w.needs.stress = Math.max(0, w.needs.stress - 10); w.needs.social = 0; w.needs.hunger = Math.max(0, w.needs.hunger - 20); } })];
}

/* ---------- absences: sick leave, vacations, courses, remote work ---------- */
const AWAY_LABEL = { sick: 'На больничном', vacation: 'В отпуске', course: 'На курсах', remote: 'Работает из дома' };
const dayName = d => ['пн', 'вт', 'ср', 'чт', 'пт'][((d % 5) + 5) % 5];
function dropTask(w) { if (w.task && w.task.status === 'active') { w.task.status = 'backlog'; w.task.assignee = null; } w.task = null; }
function setAway(w, kind, days, fromTomorrow) {
  const from = G.day + (fromTomorrow ? 1 : 0); w.away = { kind, from, until: from + days - 1 };
  if (kind !== 'remote' && !fromTomorrow) dropTask(w);
}
function comeBack(w, a) {
  if (a.kind === 'vacation') { addMod(w, 'vac', 'Вернулся из отпуска|Вернулась из отпуска', 10, 4320); w.needs.stress = 0; w.sinceVac = 0; w.rested = true; logEv(w.name + ' ' + gw(w, 'вернулся', 'вернулась') + ' из отпуска.', 'info', w, true); }
  else if (a.kind === 'sick') { addMod(w, 'sick', 'Выздоровел|Выздоровела', 3, 720); logEv(w.name + ' ' + gw(w, 'вышел', 'вышла') + ' с больничного.', 'info', w, true); }
  else if (a.kind === 'course') { addMod(w, 'course', 'Прошёл курсы|Прошла курсы', 6, 2880); addXp(w, xpNeed(w.skill) * 0.55); }
}
function absenceInit(w) {
  w.remote = false; w.striking = false; w.partying = false;
  const a = w.away;
  if (a && G.day > a.until) { w.away = null; comeBack(w, a); }
  if (w.away && G.day >= w.away.from) { w.absent = true; if (w.away.kind === 'remote') w.remote = true; else dropTask(w); return; }
  if (w.remoteNext) { w.remoteNext = false; if (needsDesk(w.role)) { w.remote = true; w.absent = true; addMod(w, 'remote', 'День из дома', 5, 1440); } }
  else if (G.policies.remoteFri && G.day % 5 === 4 && needsDesk(w.role)) { w.remote = true; w.absent = true; addMod(w, 'remote', 'Удалёнка по пятницам', 6, 1440); }
  if (!w.absent || w.remote) w.sinceVac++;
  if (G.hungover && !w.absent && chance(0.35)) { w.needs.energy = Math.min(w.needs.energy, RND(40, 55)); w.arriveAt += RND(8, 28); w.hang = true; addMod(w, 'hang', 'Похмелье после корпоратива', -3, 420); } else w.hang = false;
}
function healthMorning() {
  if (quiet() || G.day === 0) return;
  const flu = hasEvent('flu');
  for (const w of G.workers) {
    if (w.sick > 0) w.sick--;
    if (w.away) continue;
    let p = 0.01 * (G.season === 1 ? 1.7 : G.season === 0 ? 1.25 : 1) * (w.needs.stress > 70 ? 1.6 : 1);
    if (flu) p *= flu.data.masks ? 2.2 : 4.5;
    if (!w.caught && !chance(p)) continue;
    w.caught = false;
    const days = RI(1, 3);
    if (w.has('workaholic') && chance(0.6)) { w.sick = days; logEv(w.name + ' ' + pa(w, 'заболел') + ', но всё равно ' + gw(w, 'пришёл', 'пришла') + ' на работу. Чихает на соседей.', 'warn', w, true); continue; }
    setAway(w, 'sick', days);
    logEv(w.name + ' на больничном до ' + dayName(w.away.until) + ' включительно.', 'warn', w, true);
    G.today.notes.push(w.first + ' на больничном');
  }
}
function contagion() { for (const w of G.workers) if (w.sick > 0 && w.day.worked > 60) for (const o of G.workers) if (o !== w && o.dept === w.dept && !o.away && o.sick <= 0 && chance(0.12)) o.caught = true; }
function vacationDecision(w) {
  return { who: w, title: 'Просьба об отпуске', text: w.name + ': «Я без отпуска уже ' + w.sinceVac + ' ' + plural(w.sinceVac, 'рабочий день', 'рабочих дня', 'рабочих дней') + '. Отпустите на три дня?»', opts: [
    ['Отпустить с завтрашнего дня', () => { setAway(w, 'vacation', 3, true); w.loyalty = clamp(w.loyalty + 6, 0, 100); addMod(w, 'vacask', 'Отпуск согласован', 6, 1440); return w.first + ' уже гуглит билеты. Три дня без ' + gw(w, 'него', 'неё') + '.'; }],
    ['Попросить подождать недельку', () => { w.sinceVac = Math.max(0, w.sinceVac - 5); w.loyalty = clamp(w.loyalty - 5, 0, 100); addMod(w, 'vacask', 'Отпуск отложили', -5, 1440); return w.first + ' вздыхает и возвращается к работе.'; }],
    ['Отказать', () => { w.sinceVac = 8; w.loyalty = clamp(w.loyalty - 12, 0, 100); addMod(w, 'vacask', 'Отказали в отпуске', -11, 2880); return w.first + ' молча уходит. Это ' + gw(w, 'он', 'она') + ' запомнит.'; }]] };
}
function remoteTick(dt) {
  const m = G.minute; if (m < WORK_START + 10 || m > WORK_END || (m > 780 && m < 830)) return;
  for (const w of G.workers) {
    if (!w.remote || !w.absent) continue;
    let t = w.task; if (t && t.status !== 'active') { w.task = null; t = null; }
    if (!t && w.group) t = pickTask(w);
    if (w.role === 'support') G.tickets = Math.max(0, G.tickets - efficiency(w) * dt * 0.06);
    if (!t) continue;
    const e = efficiency(w, t) * (w.has('lazy') ? 0.6 : w.has('introvert') ? 1.05 : 0.85);
    t.done += e * dt; w.day.worked += dt; w.day.output += e * dt;
    if (Math.random() < 0.0006 * dt * ((12 - w.skill) / 6)) { t.bugs++; t.culprits.push(w.id); t.quality = Math.max(20, t.quality - RI(6, 14)); w.day.mistakes++; w.total.mistakes++; }
    if (t.done >= t.need) { finishTask(w, t); submitReport(w, t, true); }
  }
}

/* ---------- growth ---------- */
const xpNeed = s => 1200 + s * s * 110;
const gradeOf = w => GRADES[clamp(w.skill, 0, 10)];
function addXp(w, v) {
  if (w.skill >= 10 || v <= 0) return;
  w.xp += v; let up = false;
  while (w.skill < 10 && w.xp >= xpNeed(w.skill)) { w.xp -= xpNeed(w.skill); w.skill++; up = true; }
  if (!up) return;
  G.stats.grown++; addMod(w, 'grow', 'Профессиональный рост', 6, 2880); w.emo = { k: 'happy', ttl: 6 };
  if (G.today) G.today.grew.push(w.first + ' → ' + w.skill);
  logEv(w.name + ' ' + gw(w, 'вырос', 'выросла') + ': навык ' + w.skill + '/10, ' + gradeOf(w).toLowerCase() + '. Рыночная зарплата теперь ' + fmtMoney(expectedSalary(w)) + '.', 'good', w, true);
}
function growthEvening() {
  for (const w of G.workers) {
    if (w.absent && !w.remote) continue;
    let v = needsDesk(w.role) ? w.day.output : w.day.worked * 0.9;
    if (G.workers.some(o => o !== w && o.group && o.group === w.group && o.skill >= w.skill + 3 && !o.absent)) v *= 1.25;   // there is someone to learn from
    addXp(w, v);
  }
}
const promoOptions = w => (PROMO[w.role] || []).filter(r => !(UNIQUE_ROLES.includes(r) && staff(r).length));

/* ---------- relationships ---------- */
const relOf = (a, b) => a.rel[b.id] || 0;
function relAdd(a, b, v) { if (a === b || a.npc || b.npc || !a.rel || !b.rel) return; const n = clamp(relOf(a, b) + v, -100, 100); a.rel[b.id] = n; b.rel[a.id] = n; }
function bondNear(w, pred, v) { for (const o of G.workers) if (o !== w && o.state === 'in' && pred(o) && dist(o, w) < 3.4) relAdd(w, o, v * 0.5); }
const friendsOf = w => G.workers.filter(o => o !== w && relOf(w, o) >= 45);
const enemiesOf = w => G.workers.filter(o => o !== w && relOf(w, o) <= -40);
function seedRelations(n) {
  const ws = G.workers; if (ws.length < 3) return;
  for (let k = 0; k < n; k++) { const a = pick(ws), b = pick(ws.filter(o => o !== a)); if (relOf(a, b)) continue; relAdd(a, b, chance(0.65) ? RND(40, 70) : -RND(42, 65)); }
}
function relMinute() {
  for (const w of G.workers) {
    let b = 0, foe = null;
    if (w.state === 'in') for (const id in w.rel) { const v = w.rel[id]; if (v < 45 && v > -40) continue; const o = byId(+id); if (!o || o.state !== 'in') continue; if (v >= 45) b++; else if (o.dept === w.dept || dist(o, w) < 3) foe = o.first; }
    w.buddies = b; w.foe = foe;
  }
}
function relEvening() {
  for (const w of G.workers) { for (const id in w.rel) if (!byId(+id)) delete w.rel[id]; if (w.love && !byId(w.love)) w.love = null; }
  for (const w of G.workers) {
    const p = w.love && byId(w.love);
    if (p && relOf(w, p) < 45) { w.love = null; p.love = null; addMod(w, 'love', 'Расставание', -10, 4320); addMod(p, 'love', 'Расставание', -10, 4320); logEv('Говорят, ' + w.name + ' и ' + p.name + ' больше не вместе. Оба ходят мрачные.', 'info', w, true); }
    if (w.love) continue;
    const c = G.workers.find(o => o !== w && !o.love && relOf(w, o) >= 80);
    if (c && chance(0.3)) { w.love = c.id; c.love = w.id; logEv('По офису шепчутся: у ' + w.first + ' и ' + c.first + ' служебный роман.', 'info', w, true); }
  }
}
function relOnLeave(w, fired) {
  for (const o of G.workers) {
    if (o === w) continue; const v = relOf(o, w);
    if (v >= 45) { addMod(o, 'friendgone', fired ? 'Уволили друга: ' + w.first : 'Ушёл друг: ' + w.first, fired ? -12 : -6, 4320); o.loyalty = clamp(o.loyalty - (fired ? 10 : 5), 0, 100);
      if (fired && v >= 55) { o.sabUntil = T() + 2880; logEv(o.name + ' в ярости из-за увольнения: ' + w.first + '. Два дня будет работать спустя рукава.', 'warn', o, true); } }
    else if (v <= -40) addMod(o, 'friendgone', 'Наконец-то ' + w.first + ' здесь не работает', 5, 1440);
  }
}
function relOnReward(w) { for (const o of enemiesOf(w)) addMod(o, 'envy', 'Любимчик босса: ' + w.first, -3, 600); }
function relSummary(w) {
  const f = friendsOf(w).sort((a, b) => relOf(w, b) - relOf(w, a)).slice(0, 3), e = enemiesOf(w).slice(0, 2), p = w.love && byId(w.love);
  return { friends: f, enemies: e, love: p || null };
}

/* ---------- goals, rent, the rival ---------- */
const weekOf = d => Math.floor(d / 5);
const rentNow = () => Math.round(STAGE_INFO[G.stage].rent * (1 + 0.03 * weekOf(G.day)) / 10) * 10;
const marketMult = () => (1 - clamp((G.rival.power - G.rep) / 250, -0.08, 0.2)) * (hasEvent('dumping') ? 0.85 : 1);
function newGoal(grace) {
  const wk = weekOf(G.day), st = STAGE_INFO[G.stage];
  if (G.stageWeek == null) G.stageWeek = wk;
  G.goal = { week: wk, target: Math.round(st.plan * (1 + 0.1 * Math.min(wk - G.stageWeek, 6)) * (grace ? 0.5 : 1) / 100) * 100, profit: 0, grace: !!grace };
}
function goalEvening(profit) {
  if (quiet()) return null;
  if (!G.goal) newGoal();
  G.goal.profit += profit;
  if (G.day % 5 !== 4) return null;
  const g = G.goal, met = g.profit >= g.target, res = { met, target: g.target, profit: g.profit };
  if (met) { G.streak++; addRep(2); res.text = 'Учредители довольны: план недели выполнен. Репутация +2.'; if (G.streak >= 2 && G.strikes > 0) { G.strikes--; G.streak = 0; res.text += ' Одно предупреждение снято.'; } }
  else if (g.grace) { res.text = 'План не выполнен, но это неделя переезда: учредители закрывают глаза.'; }
  else { G.strikes++; G.streak = 0; addRep(-2); res.text = 'План недели провален. Учредители выносят предупреждение: ' + G.strikes + ' из 3.'; if (G.strikes >= 3) { G.over = true; G.overWhy = 'board'; } }
  G.rival.power = clamp(G.rival.power + RND(1.5, 4) + (met ? -0.5 : 3) + G.stage * 0.5, 10, 95);
  const day0 = G.day; G.day++; newGoal(); G.day = day0; res.next = G.goal.target;
  return res;
}
function adCampaign() {
  const cost = 900 + G.stage * 700;
  if (G.day - G.adDay < 5) return 'Рекламу недавно уже крутили. Следующая — через ' + (5 - (G.day - G.adDay)) + ' дн.';
  if (G.money < cost) return 'На рекламу не хватает ' + fmtMoney(cost - G.money) + '.';
  spend(cost, 'Реклама'); G.adDay = G.day; G.rival.power = Math.max(10, G.rival.power - 5); addRep(2.5); endEvent('dumping');
  logEv('Запущена рекламная кампания. Репутация +2,5, ' + RIVAL + ' теряют клиентов.', 'good');
  return 'Баннеры висят по всему городу. Конкурент нервничает.';
}

/* ---------- office expansion ---------- */
function orderMove() {
  const next = STAGE_INFO[G.stage + 1];
  if (!next) return 'Расти больше некуда: это уже штаб-квартира.';
  if (G.moveTo != null) return 'Переезд уже назначен на эту ночь.';
  if (G.rep < next.rep) return 'С репутацией ' + Math.round(G.rep) + ' туда не пустят. Нужно ' + next.rep + '.';
  if (G.money < next.price) return 'Не хватает ' + fmtMoney(next.price - G.money) + '.';
  spend(next.price, 'Переезд'); G.moveTo = G.stage + 1;
  logEv('Договор подписан: ' + next.name.toLowerCase() + '. Переезд сегодня ночью.', 'good');
  return 'Грузчики приедут ночью. Утром все выходят уже в новый офис.';
}
function applyLayout(layout) {
  for (const id in G.upgrades) R.setUpgrade(id, false);
  World.load(layout);
  for (const id in G.upgrades) if (G.upgrades[id]) World.applyUpgrade(id);
  R.rebuild(); rebindQ();
}
function doMove() {
  G.stage = G.moveTo; G.moveTo = null;
  applyLayout(STAGE_INFO[G.stage].layout);
  for (const w of G.workers) { w.seat = null; w.seatKey = null; w.spots = []; }
  for (const w of G.workers) assignSeat(w);
  G.dirt = []; G.jobs = []; G.broken = { printer: false, coffee: false, wc: false, pc: {} }; G.vacancies = [];
  if (G.boss) { G.boss.x = World.wc(S.bossSeat.x); G.boss.z = World.wc(S.bossSeat.z); }
  G.stageWeek = weekOf(G.day); const keep = G.goal ? G.goal.profit : 0; newGoal(true); G.goal.profit = Math.max(0, Math.min(keep, G.goal.target * 0.5));
  for (const w of G.workers) addMod(w, 'move', 'Новый офис', 7, 4320);
  logEv('Контора переехала: ' + STAGE_INFO[G.stage].name.toLowerCase() + '. Свободных столов: ' + freeDesks().length + '. Аренда теперь ' + fmtMoney(rentNow()) + ' в день.', 'good');
}

/* ---------- long projects: stages that block each other ---------- */
const projChain = tpl => tpl.chain.filter(g => G.workers.some(w => w.group === g));
function projectDraft(mult) {
  const pool = PROJECTS.map(t => ({ t, chain: projChain(t) })).filter(o => o.chain.length >= 2);
  if (!pool.length) return null;
  const o = pick(pool), needs = o.chain.map(g => Math.round(RND(TASKS[g].size[0], TASKS[g].size[1]) * 1.15 / 10) * 10);
  let val = 0; o.chain.forEach((g, i) => { val += needs[i] * TASKS[g].pp; });
  val = Math.round(val * 1.6 * ECON * (0.85 + G.rep / 400) * marketMult() * (mult || 1) / 50) * 50;
  const sum = needs.reduce((a, b) => a + b, 0), days = Math.ceil(sum / 290) + 1 + (o.chain.length > 3 ? 1 : 0);
  return { title: o.t.t, client: pick(CLIENTS), chain: o.chain, needs, value: val, days };
}
function startProject(d) {
  const stagePay = Math.round(d.value * 0.1 / 10) * 10;
  const p = { id: G.uid++, title: d.title, client: d.client, chain: d.chain, needs: d.needs, cur: 0, taskId: null, value: d.value, stagePay, reward: d.value - stagePay * d.chain.length,
    deadline: (G.day + d.days) * 1440 + WORK_END, status: 'active', q: [], born: G.day };
  G.projects.push(p); spawnStage(p);
  logEv('Новый проект: «' + p.title + '» для ' + p.client + '. Этапов: ' + p.chain.length + ', всего ' + fmtMoney(p.value) + ', срок ' + d.days + ' дн.', 'good');
  return p;
}
function spawnStage(p) {
  const g = p.chain[p.cur], prevQ = p.q.length ? p.q[p.q.length - 1] : 100, rough = prevQ < 70;
  const t = genTask(g, { title: p.title + ': ' + STAGE_TITLES[g].toLowerCase(), client: p.client });
  t.need = t.base = Math.round(p.needs[p.cur] * (rough ? 1.2 : 1)); t.reward = p.stagePay; t.deadline = p.deadline; t.proj = p.id; t.stage = p.cur; t.rough = rough;
  p.taskId = t.id;
}
function projectAdvance(t) {
  const p = G.projects.find(p => p.id === t.proj); if (!p || p.status !== 'active') return;
  p.q.push(t.quality); p.cur++;
  if (p.cur < p.chain.length) { spawnStage(p); logEv('Проект «' + p.title + '»: этап ' + p.cur + ' из ' + p.chain.length + ' принят. Дальше — ' + GROUP_NAMES[p.chain[p.cur]].toLowerCase() + (t.quality < 70 ? '. Этап сдан сырым: следующим придётся разгребать.' : '.'), 'info'); return; }
  const q = p.q.reduce((a, b) => a + b, 0) / p.q.length, pay = Math.round(p.reward * (0.5 + 0.5 * q / 100));
  p.status = 'done'; p.doneDay = G.day; earn(pay); addRep(q > 82 ? 1.5 : q > 62 ? 0.7 : -1); G.stats.projects++;
  logEv('Проект «' + p.title + '» сдан! Финальный платёж ' + fmtMoney(pay) + (q > 82 ? ', клиент в восторге.' : q > 62 ? ', клиент доволен.' : ', но клиент кривится: сыровато.'), 'good');
}
function failProject(t) {
  const p = G.projects.find(p => p.id === t.proj); if (!p || p.status !== 'active') return;
  p.status = 'failed'; p.doneDay = G.day; const pen = Math.round(p.value * 0.2); spend(pen, 'Штрафы и возвраты'); addRep(-4);
  logEv('Проект «' + p.title + '» сорван на этапе «' + STAGE_TITLES[p.chain[p.cur]] + '». Неустойка ' + fmtMoney(pen) + ', репутация −4.', 'bad');
}
function projectDecision() {
  const d = projectDraft(); if (!d) return null;
  const chain = d.chain.map(g => STAGE_TITLES[g].toLowerCase()).join(' → ');
  return { title: 'Предложение: проект', text: d.client + ' хочет «' + d.title + '». Этапы идут по очереди: ' + chain + '. Каждый следующий ждёт, пока сдадут предыдущий. Всего ' + fmtMoney(d.value) + ', срок ' + d.days + ' ' + plural(d.days, 'рабочий день', 'рабочих дня', 'рабочих дней') + '. Сорвём — неустойка 20%.', opts: [
    ['Берём', () => { startProject(d); return 'Проект в работе. Первый этап уже в очереди: ' + GROUP_NAMES[d.chain[0]].toLowerCase() + '.'; }],
    ['Торговаться: +20% и два лишних дня', () => { if (chance(0.5 + G.rep / 300)) { d.value = Math.round(d.value * 1.2 / 50) * 50; d.days += 2; startProject(d); return 'Клиент поворчал и согласился: ' + fmtMoney(d.value) + '.'; } addRep(-1); return 'Клиент обиделся и ушёл к ' + RIVAL + '. Репутация −1.'; }],
    ['Отказаться', () => 'Клиент ушёл. Зато никаких дедлайнов.']] };
}

/* ---------- schedule hooks ---------- */
function metaSchedule(at, rt) {
  if (quiet()) return;
  for (const e of G.events.slice()) if (G.day > e.until) eventOver(e);
  auditMorning(false); strikeMorning();
  if (G.partyAt === G.day) at(16.5 * 60, startParty);
  // a vacation request, a project offer, a new long event
  const tired = G.workers.filter(w => !w.away && !w.absent && (w.sinceVac > 17 || w.needs.stress > 80)).sort((a, b) => b.sinceVac - a.sinceVac)[0];
  if (tired && chance(0.4)) at(rt(9.6, 12), () => { if (G.workers.includes(tired) && !tired.away) pushDecision(vacationDecision(tired), 'vacation'); });
  const active = G.projects.filter(p => p.status === 'active').length;
  if (active < 1 + G.stage && (G.day === 1 || (G.day - G.projDay >= 3 && chance(0.55)))) { G.projDay = G.day; at(rt(9.5, 11.5), () => pushDecision(projectDecision(), 'project')); }
  if (G.day >= 3 && !G.events.length && G.day - G.eventDay >= 5 && chance(0.28)) {
    const keys = Object.keys(EVENT_START).filter(k => !(k === 'audit' && G.day < 6) && k !== G.lastEvent);
    for (let i = 0; i < 4; i++) { const k = pick(keys), d = EVENT_START[k](); if (d) { G.eventDay = G.day; G.lastEvent = k; at(rt(9.4, 10.5), () => pushDecision(d, k)); break; } }
  }
}

/* ---------- night watch ---------- */
function nightStart() {
  G.night = true; if (G.boss) G.boss.state = 'gone';
  const g = G.workers.find(w => w.role === 'guard' && !w.absent);
  if (g) { g.state = 'in'; g.leaving = false; g.step = null; g.plan = []; g.prop = 'flash'; g.sitting = false; g.label = 'Ночной обход'; g.bubble = null; }
}
function nightPlan(w) {
  if (w.role !== 'guard') { w.plan = [P.do({ anim: 'idle', t: 99 })]; return; }
  const pts = World.PATROL.slice(); if (chance(0.5)) pts.reverse();
  w.plan = pts.map(c => P.go({ x: c[0], z: c[1] }, { label: 'Ночной обход', prop: 'flash' }));
  w.plan.push(P.do({ anim: 'idle', prop: 'flash', t: RND(2, 4), label: 'Прислушивается', begin: w => { if (chance(0.35)) bubble(w, pick(BUB.night), 3); } }));
}

/* ---------- history for the charts ---------- */
function pushHistory() {
  const out = {}; for (const w of G.workers) out[w.dept] = (out[w.dept] || 0) + w.day.output;
  const td = G.today;
  G.history.push({ d: G.day, income: Math.round(td.income), expense: Math.round(td.expense), money: Math.round(G.money), rep: Math.round(G.rep), mood: Math.round(G.workers.reduce((s, w) => s + w.mood, 0) / Math.max(1, G.workers.length)), n: G.workers.length, done: td.done, out });
  if (G.history.length > 40) G.history.shift();
}

/* ---------- saves: written every night, loaded as the morning of the next day ---------- */
const Save = {
  KEY: 'kontora.save.v2',
  info() { const s = R.store.get(Save.KEY); return s && s.v === 2 && s.G ? { day: s.G.day, money: s.G.money, stage: s.G.stage, n: s.workers.length } : null; },
  clear() { try { localStorage.removeItem(Save.KEY); } catch (e) { /* storage may be blocked */ } },
  write() {
    if (quiet() || G.over) return false;
    const keys = ['lastEvent', 'moveTo', 'money', 'rep', 'tickets', 'beans', 'policies', 'upgrades', 'usedDec', 'stage', 'projects', 'events', 'history', 'strikes', 'streak', 'unrest', 'goal', 'rival', 'adDay', 'eventDay', 'projDay', 'partyAt', 'hungover', 'stats', 'stageWeek', 'dirt'];
    const g = { day: G.day + 1 }; for (const k of keys) g[k] = G[k];
    const W = w => ({ id: w.id, name: w.name, g: w.g, role: w.role, skill: w.skill, traits: w.traits, look: w.look, life: w.life, seatKey: w.seatKey, needs: w.needs, mood: w.mood, loyalty: w.loyalty, fear: w.fear, mods: w.mods, salary: w.salary, total: w.total,
      xp: w.xp, rel: w.rel, love: w.love, away: w.away, sinceVac: w.sinceVac, remoteNext: w.remoteNext, sick: w.sick, sabUntil: w.sabUntil, caught: !!w.caught, wantQuit: !!w.flags.wantQuit });
    const open = G.tasks.filter(t => t.status !== 'done' && t.status !== 'failed');
    const data = { v: 2, at: Date.now(), uid: G.uid, G: g, workers: G.workers.filter(w => !w.flags.fired && !w.flags.quit).map(W), tasks: open, gone: G.gone.map(w => w.name),
      reports: G.reports.filter(r => r.state !== 'closed').map(r => Object.assign({}, r, { task: r.task.id, state: r.state === 'checking' ? 'new' : r.state })),
      pending: G.pending.map(p => ({ at: p.at, kind: p.kind, task: p.task.id, t: p.task })), vacancies: G.vacancies.map(v => v.role), log: G.log.slice(0, 60), broken: { printer: G.broken.printer, coffee: G.broken.coffee, wc: G.broken.wc } };
    try { localStorage.setItem(Save.KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
  },
  read() { const s = R.store.get(Save.KEY); return s && s.v === 2 && s.G && Array.isArray(s.workers) ? s : null; },
  apply(s) {
    Object.assign(G, s.G); G.policies = Object.assign(freshState().policies, s.G.policies); G.uid = s.uid;
    G.workers = [];
    for (const d of s.workers) {
      const w = mkWorker({ n: d.name, g: d.g, role: d.role, skill: d.skill, tr: d.traits, look: d.look, life: d.life });
      Object.assign(w, { id: d.id, needs: d.needs, mood: d.mood, moodT: d.mood, loyalty: d.loyalty, fear: d.fear, mods: d.mods || [], salary: d.salary, total: Object.assign(w.total, d.total), xp: d.xp || 0, rel: d.rel || {}, love: d.love || null, away: d.away || null,
        sinceVac: d.sinceVac || 0, remoteNext: !!d.remoteNext, sick: d.sick || 0, sabUntil: d.sabUntil || -1, caught: !!d.caught });
      w.flags.wantQuit = !!d.wantQuit; G.workers.push(w); w._seat = d.seatKey;
    }
    for (const w of G.workers) { assignSeat(w, w._seat); delete w._seat; }
    G.uid = s.uid; G.gone = (s.gone || []).map(n => ({ name: n, char: null }));
    G.tasks = s.tasks || []; const byT = {}; for (const t of G.tasks) byT[t.id] = t;
    for (const t of G.tasks) { if (t.status === 'report') t.status = 'review'; if (t.status === 'active') { const w = byId(t.assignee); if (w && !w.task) w.task = t; else { t.status = 'backlog'; t.assignee = null; } } }
    G.reports = (s.reports || []).filter(r => byT[r.task]).map(r => Object.assign(r, { task: byT[r.task] }));
    for (const t of G.tasks) if (t.status === 'review' && !G.reports.some(r => r.task === t)) G.reports.push({ id: G.uid++, task: t, who: t.doneBy, name: (byId(t.doneBy) || {}).name || 'Сотрудник', d: G.day - 1, m: WORK_END, state: 'new', mail: true, found: 0, until: 0 });
    G.pending = (s.pending || []).map(p => ({ at: p.at, kind: p.kind, task: byT[p.task] || p.t })).filter(p => p.task);
    G.vacancies = (s.vacancies || []).map(role => ({ id: G.uid++, role, cands: null }));
    G.log = s.log || []; G.broken = Object.assign({ printer: false, coffee: false, wc: false, pc: {} }, s.broken || {});
    if (G.broken.printer) addJob('printer'); if (G.broken.coffee) addJob('coffee'); if (G.broken.wc) addJob('clog');
    for (const id in G.upgrades) if (G.upgrades[id]) { World.applyUpgrade(id); R.setUpgrade(id, true); }
    G.season = -1;                                                       // force the scenery to match the saved date
  },
};

/* ---------- more boss powers: promotions, vacations, remote days, courses ---------- */
Object.assign(Boss, {
  promote(w, role) {
    const opts = promoOptions(w); role = role || opts[0];
    if (!role || !opts.includes(role)) return 'Повышать некуда: должность занята или потолок достигнут.';
    if (w.skill < 6) return w.first + ' ещё не ' + gw(w, 'готов', 'готова') + ': нужен навык 6, сейчас ' + w.skill + '.';
    const was = roleLow(w), nr = ROLES[role];
    if (nr.group !== w.group) dropTask(w);
    w.role = role; w.dept = nr.dept; w.group = nr.group;
    if (role === 'chef' && !w.look.acc.includes('chefhat')) { w.look = Object.assign({}, w.look, { acc: w.look.acc.concat(['chefhat']) }); R.removeChar(w.char); w.char = null; }
    w.salary = Math.max(Math.round(w.salary * 1.08 / 10) * 10, expectedSalary(w)); w.loyalty = clamp(w.loyalty + 15, 0, 100);
    addMod(w, 'promo', 'Повышение', 14, 5760); w.emo = { k: 'happy', ttl: 10 }; bubble(w, 'Я не подведу!'); relOnReward(w);
    logEv('Повышение: ' + w.name + ', ' + was + ' → ' + roleLow(w) + '. Зарплата ' + fmtMoney(w.salary) + '.', 'good', w, true);
    return w.first + ' теперь ' + roleLow(w) + '. Зарплата ' + fmtMoney(w.salary) + ', лояльность +15.';
  },
  vacation(w) {
    if (w.away) return w.first + ' и так не на работе.';
    setAway(w, 'vacation', 3, true); w.loyalty = clamp(w.loyalty + 5, 0, 100); addMod(w, 'vacask', 'Босс сам отправил в отпуск', 7, 1440); if (present(w)) bubble(w, 'Отпуск?! Серьёзно?');
    logEv('Ты отправил в отпуск на три дня: ' + w.name + '.', 'info', w, true);
    return w.first + ' с завтрашнего дня в отпуске на три дня. Вернётся без стресса и с настроением +10.';
  },
  remote(w) {
    if (!needsDesk(w.role)) return 'Эту работу из дома не сделаешь.';
    if (w.away) return w.first + ' и так не в офисе.';
    w.remoteNext = !w.remoteNext;
    return w.remoteNext ? w.first + ' завтра работает из дома: настроение +5, выработка поменьше.' : w.first + ' завтра всё-таки приходит в офис.';
  },
  course(w) {
    if (w.skill >= 10) return w.first + ' сам' + gw(w, '', 'а') + ' может вести эти курсы.';
    if (w.away) return w.first + ' сейчас не на работе.';
    if (G.money < 600) return 'На курсы нет $600.';
    spend(600, 'Обучение'); setAway(w, 'course', 1, true); addMod(w, 'course', 'Фирма оплатила курсы', 5, 1440); if (present(w)) bubble(w, 'Учиться? С радостью!');
    logEv('Ты отправил на курсы: ' + w.name + '. Завтра ' + gw(w, 'его', 'её') + ' не будет.', 'info', w, true);
    return w.first + ' завтра на курсах. Вернётся заметно умнее: больше половины пути до следующего уровня навыка.';
  },
});
