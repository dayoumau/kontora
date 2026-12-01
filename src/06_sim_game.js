/* ================= SIM GAME: tasks, reports, incidents, visitors, boss powers, day cycle ================= */
const plural = (n, a, b, c) => { const k = Math.abs(n) % 100, j = k % 10; return k > 10 && k < 20 ? c : j === 1 ? a : j >= 2 && j <= 4 ? b : c; };

/* ---------- tasks ---------- */
function genTask(group, o) {
  o = o || {}; const def = TASKS[group];
  const need = Math.round(RND(def.size[0], def.size[1]) * (o.big ? 1.5 : 1) / 10) * 10;
  const open = G.tasks.filter(t => t.status !== 'done' && t.status !== 'failed').map(t => t.title);
  let title = pick(def.titles); for (let k = 0; k < 8 && open.includes(title); k++) title = pick(def.titles);
  const days = o.days != null ? o.days : Math.max(1, Math.ceil(need / 320)) + RI(0, 2);
  const t = { id: G.uid++, group, title: o.title || title, client: o.client || pick(CLIENTS), need, base: need, done: 0, quality: 100, bugs: 0, culprits: [],
    reward: Math.round(need * def.pp * ECON * marketMult() * (0.85 + G.rep / 400) * (o.mult || 1) / 10) * 10, deadline: (G.day + days) * 1440 + WORK_END,
    status: 'backlog', assignee: null, prefer: null, urgent: !!o.urgent, lead: !!def.lead, born: T() };
  G.tasks.push(t); return t;
}
/* New client orders go to the production group with the most spare capacity; when everybody is swamped, sales hold the order back. */
function orderGroup() {
  let best = null, load = 2.2;
  for (const g of ['dev', 'design', 'mkt']) { const m = G.workers.filter(w => w.group === g && !(w.away && w.away.kind !== 'remote')).length; if (!m) continue; const l = openTasks(g).length / m; if (l < load) { load = l; best = g; } }
  return best;
}
const openTasks = g => G.tasks.filter(t => t.group === g && (t.status === 'backlog' || t.status === 'active'));
function refillBacklog() {
  for (const g in TASKS) {
    const members = G.workers.filter(w => w.group === g).length; if (!members) continue;
    const add = clamp(Math.ceil(members * 1.7) - openTasks(g).length, 0, members + 1);
    for (let i = 0; i < add; i++) genTask(g);
  }
}
function pickTask(w) {
  const c = G.tasks.filter(t => t.status === 'backlog' && !t.hold && t.group === w.group && (G.policies.autoAssign ? (!t.prefer || t.prefer === w.id || !byId(t.prefer)) : t.prefer === w.id));
  if (!c.length) return null;
  c.sort((a, b) => ((b.prefer === w.id) - (a.prefer === w.id)) || (b.urgent - a.urgent) || (!!b.proj - !!a.proj) || (a.deadline - b.deadline));
  assignTask(c[0], w); return c[0];
}
function assignTask(t, w, byBoss) {
  if (w.task && w.task !== t && w.task.status === 'active') { w.task.status = 'backlog'; w.task.assignee = null; }
  if (t.assignee && t.assignee !== w.id) { const o = byId(t.assignee); if (o && o.task === t) { o.task = null; softEnd(o); } }
  t.status = 'active'; t.assignee = w.id; t.prefer = null; t.hold = false; w.task = t;
  if (byBoss) { softEnd(w); bubble(w, 'Понял, босс|Поняла, босс'); logEv('Ты назначил задачу «' + t.title + '»: ' + w.name + '.', 'info', w, true); }
}
function mistake(w, t) {
  w.day.mistakes++; w.total.mistakes++; w.emo = { k: 'shock', ttl: 3 };
  const pool = (MISTAKES[w.group] || []).concat(MISTAKES.any), s = pick(pool), sp = s.indexOf(' '), txt = pa(w, s.slice(0, sp)) + s.slice(sp), r = Math.random();
  if (r < 0.55) { t.bugs++; t.culprits.push(w.id); t.quality = Math.max(20, t.quality - RI(6, 14)); return; }
  w.blameT = T();
  if (r < 0.9) {
    t.quality = Math.max(20, t.quality - RI(3, 8)); t.done = Math.max(0, t.done - RND(10, 30));
    bubble(w, pick(BUB.oops)); w.flash = { text: 'ОЙ!', ttl: 4 };
    logEv(w.name + ' ' + txt + '.', 'info', w, true);
    if (s.includes('кофе')) spawnDirt(w.x + 0.3, w.z);
    return;
  }
  if ((w.group === 'dev' || w.group === 'it') && !G.incident && G.day > 0 && chance(0.6)) return startIncident(w);
  t.bugs++; t.culprits.push(w.id); addRep(-1); w.flash = { text: 'ОЙ!', ttl: 4 };
  const s2 = pick(MISTAKES[w.group] || ['отправил письмо не тому адресату']), sp2 = s2.indexOf(' ');
  logEv(w.name + ' ' + pa(w, s2.slice(0, sp2)) + s2.slice(sp2) + '. Клиент в шоке, репутация −1.', 'warn', w);
}
function finishTask(w, t) {
  t.status = 'report'; t.assignee = w.id; t.doneBy = w.id; w.task = null; w.total.done++; w.lastDoneT = T();
  if (w.has('perfect')) t.quality = Math.min(100, t.quality + 6);
  if (t.group === 'dev' && t.bugs > 0) {
    const qa = inRole('qa');
    if (qa) { let c = 0; for (let i = 0; i < t.bugs; i++) if (chance(0.3 + qa.skill * 0.04)) c++; if (c) { if (qa !== w) relAdd(qa, w, -2 * c); t.bugs -= c; t.quality = Math.min(100, t.quality + c * 6); logEv(qa.name + ' ' + pa(qa, 'поймал') + ' ' + c + ' ' + plural(c, 'баг', 'бага', 'багов') + ' в «' + t.title + '» до релиза.', 'info', qa, true); } }
  }
  w.pendingReport = t; bubble(w, 'Готово!');
}
function submitReport(w, t, byMail) {
  w.pendingReport = null; if (w.prop === 'paper') w.prop = null;
  if (t.status !== 'report') return;
  const r = { id: G.uid++, task: t, who: w.id, name: w.name, d: G.day, m: G.minute, state: 'new', mail: !!byMail, found: 0, until: 0, depth: 0 };
  t.status = 'review'; w.total.reports++;
  if (G.policies.autoAccept && t.reward < AUTO_ACCEPT && !t.proj && !t.audit) return acceptReport(r, true);
  G.reports.unshift(r);
  logEv(w.name + ' ' + pa(w, 'сдал') + ' отчёт: «' + t.title + '»' + (byMail ? ' (по почте)' : '') + '.', 'info', w);
}
function acceptReport(r, auto, praise) {
  const t = r.task, w = byId(r.who); t.status = 'done'; r.state = 'closed';
  const pay = Math.round(t.reward * (0.55 + 0.45 * t.quality / 100)); earn(pay); G.today.done++;
  addRep(t.quality > 85 ? 0.08 : t.quality > 60 ? 0.02 : -0.4);
  if (t.bugs > 0 && chance(1 - Math.pow(0.45, t.bugs))) G.pending.push({ at: T() + RND(50, 260), kind: 'complaint', task: t });
  if (t.lead && chance(0.75)) { const og = orderGroup(); if (og) { const nt = genTask(og, { mult: 1.25 }); logEv('Продажи принесли новый заказ от ' + nt.client + ': «' + nt.title + '».', 'good', w, true); } }
  if (w && praise) Boss.praise(w, true);
  logEv('Отчёт принят: «' + t.title + '», в кассу ' + fmtMoney(pay) + (auto ? ' (автоматически)' : '') + '.', 'good', w, auto);
  if (t.proj) projectAdvance(t);
  return pay;
}
/* Checking a report takes the boss's own time: one report at a time. A skim is quick but misses things, a close read finds everything. */
const AUTO_ACCEPT = 250;
function checkReport(r, deep) {
  if (r.state !== 'new' && !(r.state === 'checked' && deep && r.depth < 2)) return '';
  const busy = G.reports.find(o => o.state === 'checking'); if (busy) return 'Ты уже читаешь отчёт «' + busy.task.title + '». Два сразу не выйдет.';
  r.state = 'checking'; r.deep = !!deep; r.until = T() + (deep ? 25 : 6); return '';
}
function reworkReport(r) {
  const t = r.task, w = byId(r.who); r.state = 'closed'; if (w) w.total.rework++;
  const real = t.bugs > 0 || t.quality < 75;
  t.need = t.done + t.base * 0.25; t.bugs = 0; t.culprits = []; t.quality = Math.min(100, t.quality + 18); t.status = 'backlog'; t.urgent = true; t.assignee = null;
  if (w) { t.prefer = w.id; addMod(w, 'rework', real ? 'Отчёт вернули на доработку' : 'Босс придирается к отчёту', real ? -2 : -8, 300); if (!w.task) softEnd(w); bubble(w, real ? 'Исправлю...' : 'Да там всё нормально было!'); }
  logEv('Отчёт «' + t.title + '» отправлен на доработку.', 'info', w, true);
}
function complaint(t) {
  const big = t.reward >= AUTO_ACCEPT, pen = Math.round(t.reward * 0.35); spend(pen, 'Штрафы и возвраты'); addRep(big ? -3 : -1); G.tickets += big ? 5 : 2; G.today.complaints++;
  const cnt = {}; let id = t.doneBy, best = 0; for (const c of t.culprits) { cnt[c] = (cnt[c] || 0) + 1; if (cnt[c] > best) { best = cnt[c]; id = c; } }
  const w = byId(id); if (w) { w.day.blamed = true; w.blameT = T(); w.total.complaints++; }
  logEv('Клиент ' + t.client + ' нашёл косяк в «' + t.title + '»: возврат ' + fmtMoney(pen) + ', репутация −' + (big ? 3 : 1) + '.' + (w ? ' Исполнитель: ' + w.name + '.' : ''), 'bad', w);
}
function failTask(t) {
  t.status = 'failed'; G.today.failed++; const pen = Math.round(t.reward * 0.25); spend(pen, 'Штрафы и возвраты'); addRep(-2);
  const w = byId(t.assignee); if (w && w.task === t) { w.task = null; softEnd(w); w.needs.stress = clamp(w.needs.stress + 10, 0, 100); }
  if (t.proj) return failProject(t);
  if (t.audit) { const au = hasEvent('audit'); spend(600, 'Штрафы и возвраты'); if (au) { au.data.fails++; au.data.fines += 600; } logEv('Инспектор не получил документы вовремя. Штраф $600.', 'bad', w); return; }
  logEv('Сорван дедлайн: «' + t.title + '» для ' + t.client + '. Неустойка ' + fmtMoney(pen) + ', репутация −2.', 'bad', w);
}

/* ---------- incident: production is down ---------- */
function startIncident(culprit) {
  if (G.incident) return;
  G.incident = { title: 'ПРОД ЛЕЖИТ', need: RND(140, 250), done: 0, urgent: true, status: 'active', startT: T(), quality: 100, bugs: 0, culprits: [] };
  G.today.incidents++;
  if (culprit) { culprit.blameT = T(); culprit.day.blamed = true; }
  logEv(culprit ? culprit.name + ' ' + pa(culprit, 'уронил') + ' прод! Разработка бросает задачи и чинит.' : 'Прод упал сам по себе. Разработка бросает задачи и чинит.', 'bad', culprit);
  for (const w of G.workers) if (w.dept === 'dev' && w.group !== 'pm' && present(w)) { w.needs.stress = clamp(w.needs.stress + 15, 0, 100); softEnd(w); bubble(w, pick(BUB.incident)); }
}
function resolveIncident(w) {
  const inc = G.incident; if (!inc) return; G.incident = null;
  logEv('Прод подняли за ' + fmtDur(T() - inc.startT) + '. Клиенты выдохнули.', 'good', w);
  for (const o of G.workers) if (o.dept === 'dev' && o.group !== 'pm' && present(o)) { softEnd(o); addMod(o, 'hero', 'Починили прод', 4, 240); }
}

/* ---------- visitors, pizza, meetings ---------- */
function spawnVisitor() {
  if (G.minute > 17 * 60) return;
  const v = mkNpc('client'); G.today.visitors++;
  const leaveAngry = why => { v.left = true; addRep(-1.5); logEv('Клиент ушёл недовольным: ' + why + ' Репутация −1,5.', 'warn'); interrupt(v, [P.go(S.exit, { label: 'Уходит недовольным' }), P.fn(removeNpc)]); };
  v.plan = [P.go(S.receptionFront[0], { label: 'Идёт на ресепшен' }), P.do({ anim: 'talk', t: 2, label: 'Представляется на ресепшене',
    tick: (v, dt, s) => { if (!S.receptionSeat.sit) return; const r = inRole('reception'); if (!(r && r.step && r.step.sit && dist(r, { x: World.wc(S.receptionSeat.x), z: World.wc(S.receptionSeat.z) }) < 0.6)) { s.t += dt; s.w8 = (s.w8 || 0) + dt; if (s.w8 > 25) { leaveAngry('на ресепшене никого не было.'); return true; } } },
    end: v => {
      if (v.left) return;
      bubble(v, pick(BUB.client));
      const host = pick(G.workers.filter(w => (w.role === 'sales' || w.role === 'saleshead') && present(w) && !w.hosting && !w.flags.summon));
      const sofa = takeSpot(S.lobbySofa, v);
      const wait = P.do({ anim: sofa ? 'sit' : 'idle', sit: !!sofa, t: 40, label: 'Ждёт менеджера', tick: v => v.hostHere === true, end: v => { if (!v.hostHere && !v.left) leaveAngry('к нему так никто и не вышел.'); } });
      v.plan = sofa ? [P.go(sofa), wait] : [wait];
      if (!host) return;
      host.hosting = true;
      interrupt(host, [P.go(S.hostWait, { label: 'Идёт встречать клиента', run: true }), P.fn(h => {
        if (v.left || v.state !== 'in') { h.hosting = false; return; }
        v.hostHere = true; bubble(h, 'Здравствуйте! Пройдёмте');
        const free = S.meeting.filter(s => !s.user), sa = free.find(s => s.face === FE) || free[0], sb = free.find(s => s.face === FW && s !== sa) || free.find(s => s !== sa);
        const outcome = h => {
          h.hosting = false;
          const p = 0.28 + h.skill * 0.05 + (h.mood - 50) / 200 + (G.policies.dressCode ? 0.1 : 0) + G.rep / 400;
          const og = orderGroup(), gs = og ? [og] : [], pd = !quiet() && chance(0.4) && G.projects.filter(x => x.status === 'active').length < 2 + G.stage ? projectDraft(1.15) : null;
          const win = chance(p);
          if (win && pd) { G.today.deals++; addRep(1); addMod(h, 'deal', 'Закрыл сделку|Закрыла сделку', 10, 480); addXp(h, 120); logEv(h.name + ' ' + pa(h, 'продал') + ' целый проект.', 'good', h, true); startProject(pd); }
          else if (win && gs.length) { const nt = genTask(pick(gs), { mult: 1.5, big: true }); G.today.deals++; addRep(1); addMod(h, 'deal', 'Закрыл сделку|Закрыла сделку', 8, 480); addXp(h, 60); logEv(h.name + ' ' + pa(h, 'закрыл') + ' сделку: ' + nt.client + ' заказывает «' + nt.title + '» за ' + fmtMoney(nt.reward) + '.', 'good', h); }
          else logEv('Клиент после встречи «ушёл подумать». ' + h.name + ' ' + pa(h, 'сделал') + ' что ' + gw(h, 'мог', 'могла') + '.', 'info', h, true);
        };
        if (!sa || !sb) {
          interrupt(v, [P.do({ anim: 'talk', t: 14, label: 'Говорит с менеджером в холле' }), P.go(S.exit, { label: 'Уходит' }), P.fn(removeNpc)]);
          h.plan = [P.do({ anim: 'talk', t: 14, label: 'Переговорка занята: беседует с клиентом в холле', work: true, tick: chatLines(h, v, 0, BUB.sales.concat(BUB.client)) }), P.fn(outcome)];
          return;
        }
        sa.user = v; v.spots.push(sa); sb.user = h; h.spots.push(sb);
        const st = v.step; v.step = null; v.tag = null; v.plan = [P.go(sa, { label: 'Идёт в переговорку' }), P.do({ anim: 'sitTalk', sit: true, t: 22, label: 'На встрече' }), P.fn(v => freeSpot(v, sa)), P.go(S.exit, { label: 'Уходит' }), P.fn(removeNpc)];
        h.plan = [P.go(sb, { label: 'Ведёт клиента в переговорку' }), P.do({ anim: 'sitTalk', sit: true, t: 24, label: 'Проводит встречу с клиентом', work: true, tick: (w, dt, s) => { w.day.worked += dt; chatLines(h, v, 0, BUB.sales.concat(BUB.client))(w, dt, s); } }), P.fn(h => { freeSpot(h, sb); outcome(h); })];
      })]);
    } })];
}
function orderPizza() {
  if (G.pizzaToday) return 'Пиццу сегодня уже заказывали. Вторая будет завтра.';
  if (G.money < 250) return 'В кассе нет денег даже на пиццу.';
  G.pizzaToday = true; spend(250, 'Пицца');
  const c = mkNpc('courier'); c.prop = 'box';
  c.plan = [P.go(S.receptionFront[1], { prop: 'box', label: 'Несёт пиццу' }), P.do({ anim: 'hand', prop: 'box', t: 1.5, label: 'Отдаёт пиццу' }), P.fn(() => {
    logEv('Пицца приехала! Офис сбегается в кофе-поинт.', 'good');
    for (const w of G.workers) {
      if (!present(w) || w.flags.fired || w.flags.summon || w.hosting || (w.step && w.step.serve)) continue;
      const cell = World.randCell('break');
      interrupt(w, [P.go(cell, { label: 'Бежит за пиццей', run: true }), P.do({ anim: 'eat', prop: 'pizza', t: RND(8, 12), label: 'Ест пиццу за счёт фирмы', brk: true, chat: true, begin: w => { if (chance(0.4)) bubble(w, pick(BUB.pizza)); }, end: w => { w.needs.hunger = Math.max(0, w.needs.hunger - 45); addMod(w, 'pizza', 'Пицца от босса', 8, 600); w.needs.social = 0; } })]);
    }
  }), P.go(S.exit, { label: 'Уходит' }), P.fn(removeNpc)];
  logEv('Заказана пицца на весь офис. Курьер уже едет.', 'info', null, true);
  return 'Курьер выехал. Через несколько минут работа встанет, зато все будут счастливы.';
}
function callMeeting(list, dur, label, onEach) {
  let n = 0;
  for (const w of list) {
    if (!present(w) || w.flags.fired || w.flags.summon || w.hosting) continue;
    const sp = S.meeting.find(s => !s.user); if (!sp) break;
    interrupt(w, []); sp.user = w; w.spots.push(sp);
    w.plan = [P.go(sp, { label: 'Идёт на планёрку' }), P.do({ anim: 'sitTalk', sit: true, t: dur, label, spot: sp, chat: false, tick: (w, dt) => { if (Math.random() < 0.01 * dt) bubble(w, pick(BUB.meeting)); }, end: onEach })];
    n++;
  }
  return n;
}
function standup() {
  const list = G.workers.filter(w => w.dept === 'dev' || w.role === 'pm');
  if (S.meeting.some(s => s.user)) return;
  if (callMeeting(list, 14, 'Стендап: рассказывает, что делал вчера', null) > 2) { G.buffs.sync = true; logEv('Разработка ушла на утренний стендап.', 'info', null, true); }
}
function bossMeeting() {
  if (G.buffs.plan) return 'Планёрка сегодня уже была. Ещё одна — и они взвоют.';
  if (S.meeting.some(s => s.user)) return 'Переговорка занята. Подожди, пока освободится.';
  const heads = ['teamlead', 'pm', 'saleshead', 'chiefacc', 'hr', 'office', 'lawyer', 'qa'].map(inRole).filter(Boolean);
  if (heads.length < 2) return 'Собирать некого: руководители ещё не пришли.';
  const n = callMeeting(heads, 20, 'Сидит на планёрке у босса', w => addMod(w, 'meeting', 'Ещё одна планёрка', -2, 240));
  G.buffs.plan = true; logEv('Планёрка: ' + n + ' ' + plural(n, 'руководитель', 'руководителя', 'руководителей') + ' в переговорке. Сегодня все работают на 8% слаженнее.', 'info');
  return 'Руководители идут в переговорку. Двадцать минут слов — и +8% к работе на весь день.';
}
function bossRant() {
  if (G.rantToday) return 'Ты уже орал сегодня. Второй раз не сработает, только охрипнешь.';
  G.rantToday = true; G.buffs.rant = T() + 180;
  for (const w of G.workers) if (present(w) && w.seat) { w.fear = clamp(w.fear + 22, 0, 100); addMod(w, 'rant', 'Общий разнос от босса', w.has('rebel') ? -10 : -6, 360); w.needs.stress = clamp(w.needs.stress + 10, 0, 100); if (w.step && (w.step.slack || w.step.sleep)) w.step.t = 0; if (chance(0.25)) w.flash = { text: '!', ttl: 3 }; }
  logEv('Ты устроил общий разнос. Три часа все работают как заведённые, но настроение упало.', 'warn');
  return 'В офисе гробовая тишина и стук клавиш. +12% к скорости на три часа, −6 к настроению.';
}
function bonusAll() {
  const n = G.workers.length, cost = n * 300;
  if (G.money < cost) return 'В кассе не хватает ' + fmtMoney(cost - G.money) + ' на премию всем.';
  spend(cost, 'Премии');
  for (const w of G.workers) { addMod(w, 'bonusall', 'Премия всему офису', 10, 1440); w.loyalty = clamp(w.loyalty + 4, 0, 100); if (present(w) && chance(0.3)) bubble(w, 'Ура, премия!'); }
  logEv('Ты выписал премию всему офису: ' + fmtMoney(cost) + '.', 'good');
  return 'Каждый получил по $300. Настроение +10 на сутки, лояльность подросла.';
}
function shortDay() {
  if (G.shortToday) return 'Короткий день уже объявлен.';
  if (G.minute < 12 * 60) return 'Рановато. Объяви после полудня, иначе это просто выходной.';
  G.shortToday = true;
  for (const w of G.workers) { if (w.role === 'guard') continue; w.leaveAt = Math.min(w.leaveAt, G.minute + RND(4, 14)); addMod(w, 'short', 'Отпустили пораньше', 10, 900); }
  logEv('Ты объявил короткий день. Офис пустеет на глазах.', 'good');
  return 'Все собираются домой. Работа встала, зато завтра придут довольные.';
}

/* ---------- decisions that need the boss ---------- */
const officeFolk = () => G.workers.filter(w => w.seat && !w.flags.fired);
const DECISIONS = [
  { key: 'discount', make() { const c = pick(CLIENTS); return { title: 'Клиент просит скидку', text: c + ' просит скидку 20% на текущий проект и намекает, что конкуренты сговорчивее.', opts: [
    ['Дать скидку (−$800)', () => { spend(800, 'Скидки клиентам'); addRep(4); return 'Клиент доволен и обещал рассказать о вас знакомым. Репутация +4.'; }],
    ['Отказать', () => { if (chance(0.5)) { addRep(-3); return 'Клиент обиделся. Репутация −3.'; } return 'Клиент поворчал и согласился на полную цену.'; }]] }; } },
  { key: 'aircon', make() { const f = officeFolk(); if (f.length < 2) return null; const a = pick(f), b = pick(f.filter(x => x !== a)); return { who: a, title: 'Война за окно', text: a.name + ' и ' + b.name + ' поругались: одному душно, другому дует. Оба требуют твоего решения.', opts: [
    [gw(a, 'Прав ', 'Права ') + a.first, () => { relAdd(a, b, -25); addMod(a, 'war', 'Босс встал на мою сторону', 8, 600); addMod(b, 'war', 'Босс встал не на мою сторону', -10, 600); return a.first + ' торжествует, ' + b.first + ' дуется.'; }],
    [gw(b, 'Прав ', 'Права ') + b.first, () => { relAdd(a, b, -25); addMod(b, 'war', 'Босс встал на мою сторону', 8, 600); addMod(a, 'war', 'Босс встал не на мою сторону', -10, 600); return b.first + ' торжествует, ' + a.first + ' дуется.'; }],
    ['Купить вентилятор и плед (−$120)', () => { spend(120, 'Хозрасходы'); relAdd(a, b, 6); addMod(a, 'war', 'Босс решил спор', 4, 600); addMod(b, 'war', 'Босс решил спор', 4, 600); return 'Мир восстановлен. Оба довольны.'; }]] }; } },
  { key: 'raise', make() { const w = pick(officeFolk().filter(w => w.skill >= 5)); if (!w) return null; return { who: w, title: 'Просьба о прибавке', text: w.name + ' просит прибавку 15%: «Конкуренты зовут, а я вам верен|верна».'.replace('верен|верна', gw(w, 'верен', 'верна')), opts: [
    ['Поднять на 15%', () => { w.salary = Math.round(w.salary * 1.15 / 10) * 10; addMod(w, 'raise', 'Прибавка к зарплате', 15, 2880); w.loyalty = clamp(w.loyalty + 20, 0, 100); return w.first + ' счастлив' + gw(w, '', 'а') + '. Новая зарплата: ' + fmtMoney(w.salary) + '.'; }],
    ['Отказать', () => { addMod(w, 'raise', 'Отказали в прибавке', -12, 1440); w.loyalty = clamp(w.loyalty - 15, 0, 100); return w.first + ' молча кивает. Лояльность упала.'; }],
    ['Пообещать «после квартала»', () => { addMod(w, 'raise', 'Обещали прибавку. Когда-нибудь', 2, 600); w.loyalty = clamp(w.loyalty - 5, 0, 100); return w.first + ' делает вид, что верит.'; }]] }; } },
  { key: 'tax', make() { if (G.stage === 0 && !quiet()) return null; return { title: 'Запрос из налоговой', text: 'Пришло письмо: налоговая требует документы за прошлый год. Срок — два дня.', opts: [
    ['Поручить бухгалтерии', () => { if (!staff('chiefacc').length && !staff('accountant').length) { spend(2500, 'Штрафы и возвраты'); return 'Бухгалтерии у тебя нет. Штраф $2 500.'; } genTask('fin', { title: 'Документы для налоговой', urgent: true, days: 1, mult: 0.4 }); return 'Срочная задача ушла в бухгалтерию. Сорвут срок — будет штраф.'; }],
    ['Проигнорировать', () => { if (chance(0.5)) { spend(2500, 'Штрафы и возвраты'); addRep(-3); return 'Не прокатило. Штраф $2 500, репутация −3.'; } return 'Про вас, кажется, забыли. Повезло.'; }]] }; } },
  { key: 'party', make() { return { title: 'Коллектив хочет праздник', text: 'По офису ходят слухи о корпоративе. HR уже присмотрела ресторан.', opts: [
    ['Устроить банкет в офисе (−' + fmtMoney(300 + G.workers.length * 60) + ')', () => { spend(300 + G.workers.length * 60, 'Корпоративы'); return scheduleParty() + ' Настроение +10 на два дня, люди сдружатся, а утром кое-кто придёт с похмелья.'; }],
    ['Чай с тортом (−$150)', () => { spend(150, 'Корпоративы'); for (const w of G.workers) addMod(w, 'party', 'Чай с тортом', 4, 1440); return 'Скромно, но душевно. Настроение +4.'; }],
    ['Работать надо', () => { for (const w of G.workers) addMod(w, 'party', 'Босс зажал корпоратив', -4, 1440); return 'Слухи о корпоративе сменились слухами о жадности.'; }]] }; } },
  { key: 'heat', make() { if (G.upgrades.aircon) return null; return { title: 'В офисе жара', text: 'Отопление жарит на полную, в опенспейсе как в бане. Люди плавятся.', opts: [
    ['Вызвать мастера (−$400)', () => { spend(400, 'Хозрасходы'); return 'Мастер приехал, покрутил вентиль. Жить можно.'; }],
    ['Потерпят', () => { G.heat = true; return 'До вечера все устают быстрее и работают на 10% медленнее.'; }]] }; } },
  { key: 'poach', make() { const w = pick(officeFolk().filter(w => w.skill >= 7)); if (!w) return null; return { who: w, title: 'Сотрудника переманивают', text: 'Говорят, ' + w.name + ' ' + pa(w, 'получил') + ' предложение от конкурентов. Зарплата там на четверть выше.', opts: [
    ['Контр-оффер: +20%', () => { w.salary = Math.round(w.salary * 1.2 / 10) * 10; w.loyalty = clamp(w.loyalty + 25, 0, 100); addMod(w, 'raise', 'Босс перебил оффер', 12, 2880); return w.first + ' остаётся. Зарплата теперь ' + fmtMoney(w.salary) + '.'; }],
    ['Поговорить по душам', () => { if (chance(0.3 + w.loyalty / 200)) { w.loyalty = clamp(w.loyalty + 10, 0, 100); return w.first + ' остаётся: «Привык' + gw(w, '', 'ла') + ' я к вам».'; } w.flags.goHome = true; w.flags.quit = true; return w.first + ' уходит к конкурентам. Сегодня последний день.'; }],
    ['Отпустить с миром', () => { w.flags.goHome = true; w.flags.quit = true; return w.first + ' собирает вещи. Место свободно.'; }]] }; } },
  { key: 'bigdeal', make() { const c = pick(CLIENTS); if (!staff('teamlead').length && staff('backend').length + staff('frontend').length < 1) return null; return { title: 'Срочный жирный заказ', text: c + ' предлагает проект за двойную цену. Условие одно: сдать завтра к вечеру.', opts: [
    ['Берём!', () => { const t = genTask('dev', { mult: 2, big: true, urgent: true, days: 1, client: c }); return 'Задача «' + t.title + '» в очереди разработки: ' + fmtMoney(t.reward) + ', дедлайн завтра в 18:00.'; }],
    ['Отказаться', () => 'Клиент ушёл к другим. Зато никто не поседел.']] }; } },
  { key: 'fire', make() { return { title: 'Пожарная инспекция', text: 'Инспектор обнаружил просроченные огнетушители и грозит штрафом.', opts: [
    ['Купить новые (−$350)', () => { spend(350, 'Хозрасходы'); return 'Огнетушители сияют. Инспектор доволен.'; }],
    ['Пусть разбирается юрист', () => { if (!staff('lawyer').length) { spend(1500, 'Штрафы и возвраты'); return 'Юриста у тебя нет. Штраф $1 500.'; } genTask('legal', { title: 'Обжаловать предписание пожарных', urgent: true, days: 1, mult: 0.5 }); return 'Юрист получил срочную задачу. Отобьётся — обойдёмся без штрафа.'; }],
    ['Проигнорировать', () => { if (chance(0.45)) { spend(1500, 'Штрафы и возвраты'); return 'Штраф $1 500. Инспектор обещал вернуться.'; } return 'Инспектор не вернулся. Пока.'; }]] }; } },
  { key: 'stove', make() { const w = staff('chef')[0]; if (!w || G.upgrades.stove) return null; return { who: w, title: 'Шеф требует плиту', text: w.name + ': «Эта плита готовит как ей вздумается! Или она, или я!»', opts: [
    ['Купить плиту (−$900)', () => { if (G.money < 900) return 'Денег нет. Шеф смотрит на тебя с укором.'; buyUpgrade('stove'); addMod(w, 'stove', 'Новая плита', 12, 2880); return 'Шеф гладит новую плиту и напевает. Обеды станут вкуснее.'; }],
    ['Отказать', () => { addMod(w, 'stove', 'Отказали в новой плите', -10, 1440); return 'Шеф гремит кастрюлями громче обычного.'; }]] }; } },
  { key: 'fish', make() { const w = pick(officeFolk()); if (!w) return null; return { who: w, title: 'Рыба в микроволновке', text: 'Кто-то снова греет рыбу в кофе-поинте. По запаху вычислили: ' + w.name + '. Офис на грани бунта.', opts: [
    ['Запретить рыбу приказом', () => { for (const o of G.workers) if (o !== w) addMod(o, 'fish', 'Запретили рыбу в микроволновке', 2, 600); addMod(w, 'fish', 'Запретили любимую рыбу', -6, 600); return 'Приказ №1 по офису подписан. Воздух спасён.'; }],
    ['Не вмешиваться', () => { for (const o of G.workers) if (o !== w) addMod(o, 'fish', 'В офисе воняет рыбой', -3, 300); return 'Запах выветрится к вечеру. Осадок останется.'; }]] }; } },
  { key: 'bday', make() { const w = pick(G.workers); if (!w) return null; return { who: w, title: 'День рождения', text: 'Сегодня день рождения: ' + w.name + ', ' + roleLow(w) + '.', opts: [
    ['Торт за счёт фирмы (−$80)', () => { spend(80, 'Корпоративы'); addMod(w, 'bday', 'Поздравили с днём рождения', 12, 1440); for (const o of G.workers) if (o !== w) addMod(o, 'cake', 'Торт в честь коллеги', 2, 300); return w.first + ' растроган' + gw(w, '', 'а') + '. Всему офису досталось по кусочку.'; }],
    ['Поздравить в общем чате', () => { addMod(w, 'bday', 'Босс поздравил в чате', 4, 720); return w.first + ' ставит лайк.'; }],
    ['Забыть', () => { addMod(w, 'bday', 'Босс забыл про день рождения', -6, 1440); return 'Никто не заметил. Кроме именинника.'; }]] }; } },
];
function resignDecision(w) {
  return { who: w, title: 'Заявление об уходе', text: w.name + ' ' + gw(w, 'принёс', 'принесла') + ' заявление по собственному: «Я так больше не могу».', opts: [
    ['Удержать: +20% к зарплате', () => { if (w.loyalty < 8) { w.flags.goHome = true; w.flags.quit = true; return 'Поздно. ' + w.first + ' уже всё ' + pa(w, 'решил') + '.'; } w.salary = Math.round(w.salary * 1.2 / 10) * 10; w.loyalty = clamp(w.loyalty + 30, 0, 100); addMod(w, 'raise', 'Уговорили остаться', 14, 2880); return w.first + ' рвёт заявление. Зарплата: ' + fmtMoney(w.salary) + '.'; }],
    ['Подписать', () => { w.flags.goHome = true; w.flags.quit = true; return w.first + ' дорабатывает сегодня и уходит.'; }]] };
}
function pushDecision(d, key) {
  if (!d) return;
  const dec = { id: G.uid++, key, title: d.title, text: d.text, who: d.who ? d.who.id : null, opts: d.opts, state: 'new', d: G.day, m: G.minute, result: '' };
  G.decisions.unshift(dec); G.mail++;
  logEv('Нужно твоё решение: ' + d.title + '. Загляни во «Входящие».', 'warn', d.who || null);
}
function randomDecision() {
  const pool = DECISIONS.filter(d => !G.usedDec.includes(d.key));
  for (let k = 0; k < 6; k++) { const tpl = pick(pool.length ? pool : DECISIONS), d = tpl.make(); if (d) { G.usedDec.push(tpl.key); if (G.usedDec.length > 7) G.usedDec.shift(); return pushDecision(d, tpl.key); } }
}
function resolveDecision(dec, i) { if (dec.state !== 'new') return ''; const res = dec.opts[i][1](); dec.state = 'done'; dec.result = res; dec.choice = dec.opts[i][0]; logEv('Решение «' + dec.title + '»: ' + res, 'info', null, true); return res; }

/* ---------- boss powers ---------- */
const Boss = {
  justified(w) { const now = T(); return now - w.lastSlackT < 25 || (w.day.late > 3 && !w.day.lateDone) || now - w.blameT < 240 || (w.day.sneaked && !w.day.sneakDone) || !!(w.step && (w.step.slack || w.step.sleep)); },
  clearGuilt(w) { w.lastSlackT = -9999; w.blameT = -9999; w.day.lateDone = true; w.day.sneakDone = true; },
  praise(w, silent) {
    const cd = T() - w.lastPraiseT < 120, deserved = w.day.output > 60 || T() - (w.lastDoneT || -9999) < 120;
    let v = cd ? 2 : deserved ? 9 : 5; if (w.has('suckup')) v = Math.round(v * 1.6);
    addMod(w, 'praise', 'Похвала босса', v, 240); if (!cd) w.loyalty = clamp(w.loyalty + 2, 0, 100); w.lastPraiseT = T(); w.emo = { k: 'happy', ttl: 6 }; bubble(w, pick(BUB.praised));
    if (!silent) logEv('Ты похвалил сотрудника: ' + w.name + '.', 'info', w, true);
    return cd ? w.first + ' вежливо кивает: хвалили совсем недавно.' : deserved ? w.first + ' сияет. Настроение +' + v + '.' : w.first + ' не понимает, за что, но приятно. Настроение +' + v + '.';
  },
  scold(w) {
    const j = Boss.justified(w), carpet = !!(w.step && w.step.carpet);
    let v = j ? -5 : -14; if (w.has('rebel')) v -= 5; if (carpet) v += 2;
    // a dressing-down in the open space has an audience; behind the closed door of the boss's room it stays between the two of you
    const room = World.roomAt(w.x, w.z), wit = carpet ? [] : G.workers.filter(o => o !== w && present(o) && dist(o, w) < 6.5 && World.roomAt(o.x, o.z) === room), pub = wit.length > 0;
    if (pub) v -= 4;
    addMod(w, 'scold', j ? (pub ? 'Отчитали при всех (за дело)' : 'Выговор (за дело)') : (pub ? 'Несправедливо отчитали при всех' : 'Несправедливый выговор'), v, 300);
    w.fear = clamp(w.fear + (j ? 25 : 20) + (carpet ? 10 : 0), 0, 100); w.needs.stress = clamp(w.needs.stress + 12, 0, 100);
    if (!j) w.loyalty = clamp(w.loyalty - 8, 0, 100); else w.discT = T() + 200;
    if (pub) w.loyalty = clamp(w.loyalty - 3, 0, 100);
    if (w.step && (w.step.slack || w.step.sleep)) w.step.t = 0;
    w.emo = { k: j ? 'sad' : 'angry', ttl: 8 };
    bubble(w, w.has('rebel') && !j ? 'Сами попробуйте так работать!' : pick(j ? BUB.scolded : BUB.unjust));
    for (const o of wit) {
      o.fear = clamp(o.fear + 8, 0, 100); const r = relOf(o, w);
      if (r >= 45) { addMod(o, 'witness', 'Босс при всех отчитал друга: ' + w.first, -5, 300); o.loyalty = clamp(o.loyalty - 3, 0, 100); }
      else if (r <= -40) addMod(o, 'witness', 'Босс отчитал того, кого не выносит', 3, 240);
      else if (!j) { addMod(o, 'witness', 'Босс орёт на людей без повода', -3, 240); o.loyalty = clamp(o.loyalty - 2, 0, 100); }
      if (j) { o.discT = Math.max(o.discT, T() + 90); if (o.step && o.step.slack && !o.step.brk) o.step.t = 0; }
    }
    Boss.clearGuilt(w);
    logEv('Ты объявил выговор: ' + w.name + (j ? ' (за дело' : ' (несправедливо') + (pub ? ', при свидетелях).' : ').'), 'info', w, true);
    const tail = pub ? ' Это слышали ' + wit.length + ' ' + plural(wit.length, 'человек', 'человека', 'человек') + (j ? ': бездельники рядом притихли, но ' + gw(w, 'ему', 'ей') + ' теперь стыдно вдвойне.' : ': им это не понравилось.') + ' В кабинете было бы тише.' : carpet ? ' За закрытой дверью никто не слышал.' : '';
    return (j ? w.first + ' ' + pa(w, 'понял') + ' намёк и ' + gw(w, 'взялся', 'взялась') + ' за работу. Страх вырос, настроение ' + v + '.' : w.first + ' в шоке: повода не было. Настроение ' + v + ', лояльность −8.') + tail;
  },
  fine(w) {
    const j = Boss.justified(w); G.money += 200; G.today.income += 200;
    addMod(w, 'fine', j ? 'Штраф (за дело)' : 'Несправедливый штраф', j ? -10 : -20, 720); w.fear = clamp(w.fear + 15, 0, 100); w.loyalty = clamp(w.loyalty - (j ? 4 : 12), 0, 100);
    if (j) w.discT = T() + 300; if (w.step && (w.step.slack || w.step.sleep)) w.step.t = 0;
    bubble(w, j ? 'Ну вот...' : 'Да за что штраф-то?!'); Boss.clearGuilt(w);
    logEv('Ты оштрафовал на $200: ' + w.name + '.', 'info', w, true);
    return j ? '$200 вернулись в кассу. ' + w.first + ' ' + pa(w, 'запомнил') + ' урок.' : '$200 в кассе, но ' + w.first + ' считает это грабежом. Лояльность −12.';
  },
  bonus(w) {
    if (G.money < 500) return 'В кассе нет $500 на премию.';
    spend(500, 'Премии'); relOnReward(w); w.emo = { k: 'happy', ttl: 8 }; addMod(w, 'bonus', 'Личная премия', 16, 2880); w.loyalty = clamp(w.loyalty + 8, 0, 100); bubble(w, 'Вот это да! Спасибо!');
    logEv('Ты выписал премию $500: ' + w.name + '.', 'info', w, true);
    return w.first + ' пересчитывает нули. Настроение +16 на два дня, лояльность +8.';
  },
  raise(w) {
    w.salary = Math.round(w.salary * 1.1 / 10) * 10; relOnReward(w); addMod(w, 'raise', 'Прибавка к зарплате', 14, 4320); w.loyalty = clamp(w.loyalty + 15, 0, 100); bubble(w, 'Спасибо, босс!');
    logEv('Ты поднял зарплату: ' + w.name + ', теперь ' + fmtMoney(w.salary) + '.', 'info', w, true);
    return 'Новая зарплата: ' + fmtMoney(w.salary) + ' в месяц. Лояльность +15.';
  },
  cut(w) {
    w.salary = Math.round(w.salary * 0.9 / 10) * 10; addMod(w, 'raise', 'Урезали зарплату', -16, 4320); w.loyalty = clamp(w.loyalty - 18, 0, 100); bubble(w, '...');
    logEv('Ты урезал зарплату: ' + w.name + ', теперь ' + fmtMoney(w.salary) + '.', 'info', w, true);
    return 'Новая зарплата: ' + fmtMoney(w.salary) + '. Лояльность −18. Жди заявление.';
  },
  dayoff(w) {
    if (!present(w)) return w.first + ' и так не на месте.';
    w.flags.goHome = true; w.rested = true; addMod(w, 'dayoff', 'Босс отпустил домой', 10, 1500); interrupt(w, []); bubble(w, 'Правда можно? Спасибо!');
    if (w.sick > 0) { const d = w.sick; w.sick = 0; setAway(w, 'sick', d, true); logEv('Ты отправил лечиться: ' + w.name + '. Больничный до ' + dayName(w.away.until) + '.', 'info', w, true); return w.first + ' идёт домой болеть. Вернётся здоров' + gw(w, 'ым', 'ой') + ' и никого не заразит.'; }
    logEv('Ты отпустил домой: ' + w.name + '.', 'info', w, true);
    return w.first + ' уходит домой. Завтра вернётся отдохнувш' + gw(w, 'им', 'ей') + '.';
  },
  summon(w) {
    if (!present(w)) return w.first + ' не в офисе.';
    if (S.summon.user && S.summon.user !== w) return 'На ковре уже стоит ' + S.summon.user.name + '. Сначала отпусти.';
    w.flags.summon = true; interrupt(w, []); w.flash = { text: '!', ttl: 3 };
    return w.first + ' бросает всё и идёт в твой кабинет.';
  },
  dismiss(w) { w.flags.summon = false; return w.first + ' возвращается к работе.'; },
  fire(w) {
    if (w.flags.fired) return '';
    w.flags.fired = true; w.flags.summon = false; w.leaving = true; w.striking = false; w.partying = false; G.today.fired++; G.stats.fired++; relOnLeave(w, true);
    if (w.task) { w.task.status = 'backlog'; w.task.assignee = null; w.task = null; }
    if (w.pendingReport) { w.pendingReport.status = 'backlog'; w.pendingReport.done = w.pendingReport.need * 0.9; w.pendingReport = null; }
    const sev = Math.round(w.salary * 0.5); spend(sev, 'Выходные пособия');
    if (present(w) || w.state === 'in') { interrupt(w, []); w.emo = { k: 'angry', ttl: 20 }; bubble(w, pick(BUB.fired), 4); } else removeWorker(w);
    for (const o of G.workers) { if (o === w) continue; if (o.dept === w.dept) addMod(o, 'fired', 'Уволили коллегу', -6, 1440); o.fear = clamp(o.fear + 12, 0, 100); }
    G.vacancies.push({ id: G.uid++, role: w.role, cands: null });
    logEv('Ты уволил сотрудника: ' + w.name + ', ' + roleLow(w) + '. Выходное пособие ' + fmtMoney(sev) + '.', 'bad', w);
    return 'Уволен.';
  },
};
function removeWorker(w) {
  w.state = 'gone'; releaseSpots(w); for (const k in Q) leaveQ(w, Q[k]);
  if (w.seat && w.seat.owner === w.id) w.seat.owner = null;
  for (const p of G.workers) if (p.love === w.id) p.love = null;
  G.workers = G.workers.filter(x => x !== w); G.gone.push(w); R.removeChar(w.char); w.char = null;
  for (const t of G.tasks) if (t.assignee === w.id && t.status === 'active') { t.status = 'backlog'; t.assignee = null; }
  for (const j of G.jobs) if (j.by === w.id) j.by = null;
  delete G.broken.pc[w.id]; G.jobs = G.jobs.filter(j => !(j.kind === 'pc' && j.target === w.id));
  if (G.selected === w) G.selected = null;
  if (w.flags.quit && !w.flags.fired) { relOnLeave(w, false); G.vacancies.push({ id: G.uid++, role: w.role, cands: null }); logEv(w.name + ' ' + gw(w, 'уволился', 'уволилась') + '. Вакансия открыта.', 'bad'); }
}
function openVacancy(role) {
  const why = canHire(role); if (why) return why;
  let v = G.vacancies.find(v => v.role === role);
  if (!v) { v = { id: G.uid++, role, cands: null }; G.vacancies.push(v); }
  return v;
}
function genCandidates(v) {
  const hrOn = staff('hr').length > 0;
  // the named cast shows up among the candidates until somebody hires them
  const named = CAST.filter(c => c.role === v.role && !G.workers.some(w => w.name === c.n) && !G.gone.some(w => w.name === c.n)).filter(() => chance(hrOn ? 0.9 : 0.65)).slice(0, 1)
    .map(c => ({ n: c.n, g: c.g, skill: c.skill, tr: c.tr.slice(), look: c.look, life: c.life, ask: Math.round(ROLES[c.role].sal * (0.7 + c.skill * 0.06) * RND(1.0, 1.14) / 50) * 50 }));
  v.cands = named.concat([0, 1, 2].map(() => {
    const g = chance(0.5) ? 'm' : 'f', skill = clamp(RI(3, 8) + (hrOn ? RI(0, 1) : -1), 1, 10);
    const tr = []; const keys = Object.keys(TRAITS); while (tr.length < RI(1, 2)) { const k = pick(keys); if (!tr.includes(k) && !(k === 'lazy' && tr.includes('workaholic')) && !(k === 'workaholic' && tr.includes('lazy'))) tr.push(k); }
    const role = ROLES[v.role], base = Math.round(role.sal * (0.7 + skill * 0.06) / 50) * 50;
    const acc = []; if (v.role === 'chef') acc.push('chefhat', 'apron'); if (v.role === 'cook') acc.push('apron'); if (v.role === 'support') acc.push('headset'); if (chance(0.25)) acc.push('glasses');
    const look = { skin: RI(0, 4), hair: pick(HAIRS), hs: (v.role === 'guard') ? 'cap' : pick(HSTYLES.concat(g === 'm' ? ['bald', 'short', 'short'] : ['long', 'bob'])), cap: 0x15171f,
      shirt: v.role === 'chef' || v.role === 'cook' ? 0xfdfdfd : v.role === 'cleaner' ? 0x3182ce : v.role === 'guard' ? 0x23263a : pick([0x2b6cb0, 0xe85d9a, 0x48bb78, 0x805ad5, 0xf6ad55, 0x38b2ac, 0xe53e3e, 0x718096, 0xecc94b]), pants: pick([0x2d3142, 0x3b4252, 0x1f2430]), acc };
    return { n: pick(g === 'm' ? FIRST_M : FIRST_F) + ' ' + pick(LASTS), g, skill, tr, look, ask: Math.round(base * RND(0.92, 1.18) / 50) * 50, life: [pick(HOBBIES)] };
  })).slice(0, 3);
}
function hire(v, i) {
  const c = v.cands[i], fee = 300, why = canHire(v.role);
  if (why) return why;
  if (G.money < fee) return 'Нет денег даже на оформление.';
  spend(fee, 'Найм');
  const w = mkWorker({ n: c.n, g: c.g, role: v.role, skill: c.skill, tr: c.tr, look: c.look, life: c.life });
  w.salary = c.ask; w.loyalty = 55; G.workers.push(w); assignSeat(w); G.stats.hired++; G.vacancies = G.vacancies.filter(x => x !== v);
  initDay(w); w.total.days = 0;
  if (G.minute < 16 * 60) w.arriveAt = G.minute + RND(20, 40); else w.absent = true;
  addMod(w, 'new', 'Новая работа', 8, 4320);
  logEv('Нанят новый сотрудник: ' + w.name + ', ' + roleLow(w) + '. ' + (w.absent ? 'Выйдет завтра.' : 'Уже едет в офис.'), 'good', w);
  return w;
}
const upgradeFits = id => { const up = World.meta.up; return !!up && (!['kicker', 'vending', 'server', 'stove'].includes(id) || !!up[id]); };
function buyUpgrade(id) {
  const u = UPGRADES.find(u => u.id === id);
  if (!u || G.upgrades[id]) return 'Уже куплено.';
  if (!upgradeFits(id)) return 'В этом офисе для этого нет места. Нужен офис побольше.';
  if (G.money < u.price) return 'Не хватает ' + fmtMoney(u.price - G.money) + '.';
  spend(u.price, 'Закупки'); G.upgrades[id] = true; World.applyUpgrade(id); R.setUpgrade(id, true);
  logEv('Куплено: ' + u.name + '.', 'good');
  return '';
}

/* ---------- day cycle ---------- */
function initDay(w) {
  w.day = newDayStats(); w.state = 'away'; w.leaving = false; w.plan = []; w.step = null; w.spots = []; w.absent = false; w.hosting = false;
  w.flags.summon = false; w.flags.goHome = false;
  w.hadLunch = false; w.lunchFails = 0; w.ownLunch = chance(0.22); w.prop = null; w.tag = null; w.fx = null; w.label = 'Ещё в пути'; w.bubble = null; w.flash = null;
  w.x = World.wc(S.exit.x); w.z = World.wc(S.exit.z); w.face = FW; w.total.days++;
  const n = w.needs, r = w.role;
  n.energy = w.has('owl') ? RND(55, 70) : RND(82, 98); n.hunger = RND(10, 30); n.coffee = w.has('coffee') ? RND(60, 75) : RND(25, 45); n.bladder = RND(5, 20); n.nicotine = RND(45, 68); n.social = RND(15, 45); n.stress *= 0.45;
  if (w.rested) { n.energy = 100; n.stress = 0; w.rested = false; }
  w.fear *= 0.5; w.dayMood = w.has('hothead') ? RI(-7, 7) : (chance(0.2) ? RI(-4, 4) : 0);
  let a;
  if (r === 'guard') a = DAY_START - 1; else if (r === 'chef' || r === 'cook') a = DAY_START + RND(0, 5); else if (r === 'cleaner') a = DAY_START + RND(0, 10);
  else { a = w.has('owl') ? RND(538, 572) : (w.has('strict') || w.has('workaholic')) ? RND(505, 524) : w.has('lazy') ? RND(527, 543) : RND(510, 533); if (chance(0.07)) a += RND(10, 35); }
  w.arriveAt = a;
  w.leaveAt = r === 'guard' ? 99999 : (r === 'chef' || r === 'cook') ? 16 * 60 + RND(20, 35) : r === 'cleaner' ? WORK_END + RND(10, 25)
    : WORK_END + (G.policies.overtime ? 120 : 0) + (w.has('workaholic') ? RND(25, 70) : w.has('lazy') ? RND(0, 2) : RND(1, 12));
  w.lunchAt = G.policies.strictLunch ? 780 + RND(0, 3) : RND(725, 830);
  if (r === 'cleaner') w.lunchAt = RND(690, 715); if (r === 'guard') { w.ownLunch = true; w.lunchAt = RND(740, 800); }
  if (wet() && r !== 'guard' && chance(0.25)) w.arriveAt += RND(3, 14);
  absenceInit(w);
  w.moodT = moodTarget(w);
}
const dayEnd = () => DAY_END + (G.policies.overtime ? 75 : 0);
function buildSchedule() {
  if (G.tutorial) { G.sched = []; return; }
  const sc = []; const at = (m, fn) => sc.push({ at: m, fn }), rt = (a, b) => RND(a * 60, b * 60);
  if (S.meeting.length) at(10 * 60, standup);
  const sellers = G.workers.some(w => (w.role === 'sales' || w.role === 'saleshead') && !w.absent);
  const nv = !sellers ? 0 : (G.stage > 0 || chance(0.7) ? 1 : 0) + (G.rep > 60 ? 1 : 0) + (G.stage > 0 && chance(0.4) ? 1 : 0) - (G.rival.power > G.rep + 15 && chance(0.5) ? 1 : 0); for (let i = 0; i < nv; i++) at(chance(0.45) ? rt(10.2, 12.1) : rt(14.1, 16.4), spawnVisitor);
  if (G.day === 0) at(10 * 60 + 25, randomDecision); else { if (chance(0.8)) at(rt(9.7, 13), randomDecision); if (chance(0.4)) at(rt(13, 16), randomDecision); }
  const wear = quiet() ? 1 : [0.45, 0.75, 1][G.stage];                 // fewer people, fewer breakdowns
  if (chance(0.25 * wear)) at(rt(9.5, 16.5), () => breakDevice('printer'));
  if (chance(0.12 * wear)) at(rt(9.5, 16.5), () => breakDevice('coffee'));
  if (chance(0.22 * wear)) at(rt(9.5, 16.5), () => breakDevice('pc'));
  if (chance(0.1 * wear)) at(rt(9.5, 16.5), () => breakDevice('clog'));
  if (G.day > 0 && G.workers.filter(w => w.group === 'dev').length >= 2 && chance(G.upgrades.server ? 0.07 : 0.14)) at(rt(10, 16), () => startIncident(null));
  at(13 * 60 + 30, () => { const gs = Object.keys(TASKS).filter(g => G.workers.some(w => w.group === g)); for (let i = 0; i < RI(1, 2); i++) if (gs.length) genTask(pick(gs)); });
  for (const w of G.workers) if (w.flags.wantQuit) { w.flags.wantQuit = false; at(9 * 60 + 45, () => { if (G.workers.includes(w)) pushDecision(resignDecision(w), 'resign'); }); }
  G.sched = sc; metaSchedule(at, rt);
  sc.sort((a, b) => a.at - b.at);
}
function startDay() {
  G.minute = DAY_START; G._lm = -1; G.today = newToday(); G.heat = false; G.night = false; G.partyOn = false; G.buffs = { plan: false, sync: false, rant: -1 };
  rollWeather(); healthMorning();
  if (!G.goal && !quiet()) newGoal();
  G.pizzaToday = G.rantToday = G.shortToday = false; G.mail = 0; G.ticketWarn = false;
  G.kitchen = { progress: 0, ready: false, quality: 60, menu: [pick(DISH_SOUP), pick(DISH_MAIN), pick(DISH_EXTRA)], served: 0 };
  G.patrols = [{ at: 11 * 60, done: false }, { at: 14 * 60 + 30, done: false }, { at: 17 * 60 + 15, done: false }];
  for (const k in Q) Q[k].m.length = 0;
  for (const n of G.npcs.slice()) removeNpc(n);
  for (const key in S) { const v = S[key]; if (Array.isArray(v)) v.forEach(s => s.user = null); else if (v && typeof v === 'object' && 'user' in v) v.user = null; }
  for (const k in S.seats) S.seats[k].user = null;
  for (const j of G.jobs) j.by = null;
  for (const w of G.workers) initDay(w);
  G.hungover = false; G.projects = G.projects.filter(p => p.status === 'active' || G.day - (p.doneDay || 0) < 3);
  const g = G.workers.find(w => w.role === 'guard' && !w.absent); if (g) { g.state = 'in'; g.x = World.wc(S.guardPost.x); g.z = World.wc(S.guardPost.z); g.face = FS; }
  const now = T();
  G.tasks = G.tasks.filter(t => (t.status !== 'done' && t.status !== 'failed') || now - t.born < 4320);
  G.reports = G.reports.filter(r => r.state !== 'closed'); G.decisions = G.decisions.filter(d => d.state === 'new' || G.day - d.d < 2);
  refillBacklog(); buildSchedule();
  if (G.boss) { G.boss.state = 'in'; G.boss.anim = 'type'; G.boss.prop = null; }
}
const inRoleAny = role => G.workers.find(w => w.role === role);
function arrive(w) {
  w.state = 'in'; w.x = World.wc(S.exit.x); w.z = World.wc(S.exit.z); w.label = 'Идёт на работу';
  w.plan = [P.go(S.entrance, { label: 'Заходит в офис', prop: wet() ? 'umbrella' : null }), P.fn(w => {
    const m = G.minute; w.prop = null;
    if (wet() && chance(0.3)) spawnDirt(w.x + RND(-0.5, 0.5), w.z + RND(-0.5, 0.5));
    if (w.hang) bubble(w, pick(BUB.hungover)); else if (wet() && chance(0.15)) bubble(w, pick(G.weather === 'rain' ? BUB.rain : BUB.snow));
    if (w.seat && m > WORK_START + 5) {
      const late = Math.round(m - WORK_START); w.day.late = late; G.today.late.push(w.id); bubble(w, pick(BUB.late));
      logEv(w.name + ' ' + pa(w, 'опоздал') + ' на ' + late + ' мин.', late > 20 ? 'warn' : 'info', w, late <= 20);
    } else if (chance(0.3)) { bubble(w, pick(BUB.hello)); w.plan.unshift(P.do({ anim: 'wave', t: 0.9, label: 'Здоровается' })); }
    if (chance(0.07)) spawnDirt(w.x + RND(-0.5, 0.5), w.z + RND(-0.5, 0.5));
  })];
}
function endDay() {
  G.paused = true;
  for (const w of G.workers.slice()) {
    if (w.pendingReport) submitReport(w, w.pendingReport, true);
    if (w.flags.fired || w.flags.quit) { removeWorker(w); continue; }
    if (w.state === 'in') { interrupt(w, []); w.state = 'gone'; }
  }
  for (const n of G.npcs.slice()) removeNpc(n);
  if (G.incident) { G.incident = null; addRep(-5); logEv('Прод пролежал до ночи. Репутация −5.', 'bad', null, true); }
  const sal = Math.round(G.workers.reduce((s, w) => s + w.salary / 22, 0)); spend(sal, 'Зарплаты'); spend(G.attract || G.tutorial ? 450 : rentNow(), 'Аренда');
  if (G.kitchen.served) spend(G.kitchen.served * 3, 'Продукты для столовой');
  if (G.upgrades.vending) earn(40);
  for (const t of G.tasks) if ((t.status === 'backlog' || t.status === 'active') && t.deadline <= T() + 1) failTask(t);
  const office = G.workers.filter(w => w.seat);
  const best = office.slice().sort((a, b) => b.day.output - a.day.output)[0], sl = office.slice().sort((a, b) => b.day.slacked - a.day.slacked)[0];
  const quits = [];
  for (const w of G.workers) if (w.mood < 24 && w.loyalty < 30 && chance(0.45)) { w.flags.wantQuit = true; quits.push(w.name); }
  const td = G.today;
  if (G.partyOn) { G.partyOn = false; for (const w of G.workers) addMod(w, 'party', 'Отличный корпоратив', 10, 2880); td.notes.push('Корпоратив удался. Утром кое-кто придёт с больной головой.'); }
  let week = null;
  if (!quiet()) {
    growthEvening(); contagion(); relEvening(); checkUnrest();
    if (hasEvent('strike')) { addRep(-1); td.notes.push('Забастовка продолжается: репутация −1.'); }
    if (G.rep > 50) addRep(-(G.rep - 50) * 0.05);                          // fame fades unless you keep earning it
    pushHistory(); week = goalEvening(td.income - td.expense);
    G.stats.earned += td.income;
  }
  G.summary = { day: G.day, income: td.income, expense: td.expense, exp: td.exp, profit: td.income - td.expense, done: td.done, failed: td.failed, complaints: td.complaints, deals: td.deals, incidents: td.incidents,
    late: td.late.map(id => byId(id)).filter(Boolean).map(w => w.first), best: best && best.day.output > 30 ? best : null, slacker: sl && sl.day.slacked > 15 ? sl : null,
    mood: Math.round(G.workers.reduce((s, w) => s + w.mood, 0) / Math.max(1, G.workers.length)), money: G.money, rep: G.rep, pending: G.reports.filter(r => r.state !== 'closed').length,
    week, goal: G.goal ? { target: G.goal.target, profit: G.goal.profit } : null, grew: td.grew, notes: td.notes, strikes: G.strikes, move: G.moveTo != null ? STAGE_INFO[G.moveTo].name : null, saved: false };
  if (G.money < -debtLimit()) { G.over = true; G.overWhy = 'debt'; }
  if (!quiet()) { if (G.over) Save.clear(); else G.summary.saved = Save.write(); nightStart(); }
  if (typeof UI !== 'undefined') UI.showSummary();
}
const debtLimit = () => quiet() ? 15000 : [5000, 9000, 15000][G.stage];
function nextDay() {
  const weekend = G.day % 5 === 4;
  G.day++; G.night = false;
  if (G.moveTo != null) doMove();
  if (weekend) for (const w of G.workers) { w.needs.stress *= 0.3; addMod(w, 'weekend', 'Отдохнул за выходные|Отдохнула за выходные', 4, 500); w.rested = true; }
  startDay(); G.paused = false;
  logEv((weekend ? 'Выходные позади. ' : '') + 'Начался день ' + (G.day + 1) + ': ' + WEEKDAYS[G.day % 5].toLowerCase() + '.', 'info', null, true);
}
const mkBoss = () => ({ npc: true, boss: true, state: 'in', x: World.wc(S.bossSeat.x), z: World.wc(S.bossSeat.z), face: FS, anim: 'type', prop: null, fx: null, walked: 0, char: null, mood: 70,
  look: { skin: 1, hair: 0x2b2118, hs: 'short', shirt: 0x15121c, pants: 0x15121c, acc: ['tie', 'glasses'] } });
function initGame() {
  G.today = newToday();
  const cast = G.tutorial ? tutorialCast() : G.attract ? CAST : START_CAST.map(n => CAST.find(c => c.n === n));
  for (const def of cast) { const w = mkWorker(def); G.workers.push(w); assignSeat(w, def.seat); }
  if (!G.tutorial) seedRelations(G.attract ? 8 : 2);
  G.boss = mkBoss();
  startDay();
  logEv('Добро пожаловать в «Рога и Копыта». Ты здесь главный.', 'info', null, true);
}
function finishChecks() {
  const now = T();
  for (const r of G.reports) if (r.state === 'checking' && now >= r.until) {
    const t = r.task; let found = 0;
    if (r.deep) found = t.bugs; else for (let i = 0; i < t.bugs; i++) if (chance(0.5)) found++;
    r.state = 'checked'; r.found = Math.max(r.found || 0, found); r.depth = r.deep ? 2 : Math.max(r.depth || 0, 1);
    logEv((r.deep ? 'Ты вник в отчёт' : 'Ты пролистал отчёт') + ' «' + t.title + '»: ' + (r.found ? 'найдено ' + r.found + ' ' + plural(r.found, 'косяк', 'косяка', 'косяков') + '.' : r.deep ? 'всё чисто.' : 'на первый взгляд чисто.'), r.found ? 'warn' : 'good', byId(r.who));
  }
}
function minuteTick() {
  const now = T();
  for (const w of G.workers) w.moodT = moodTarget(w);
  for (const t of G.tasks) if ((t.status === 'backlog' || t.status === 'active') && t.deadline <= now) failTask(t);
  finishChecks(); relMinute();
  // nobody on staff can fix it: a contractor comes and bills the office
  for (const j of G.jobs.slice()) { if (j.by) continue; const d = JOBS[j.kind]; if (G.workers.some(w => d.roles.includes(w.role) && !w.absent)) continue; j.wait = (j.wait || 0) + 1; if (j.wait > (j.kind === 'beans' ? 15 : 50)) { G.jobs = G.jobs.filter(x => x !== j); if (j.kind !== 'beans') { spend(140, 'Ремонт и мастера'); logEv('Чинить некому: вызвали мастера за $140.', 'info', null, true); } d.done(j); } }
  for (const p of G.pending.slice()) if (now >= p.at) { G.pending = G.pending.filter(x => x !== p); if (p.kind === 'complaint') complaint(p.task); }
  const mm = Math.floor(G.minute);
  if (mm > WORK_START && mm < WORK_END - 45 && mm % 40 === 0) for (const g in TASKS) { const mem = G.workers.filter(w => w.group === g).length; if (!mem) continue; const free = G.tasks.filter(t => t.group === g && t.status === 'backlog').length; if (free < (mem >= 3 ? 2 : 1)) genTask(g); }
  if (mm > WORK_START && mm < WORK_END && chance(0.045)) { const o = pick(G.workers.filter(present)); if (o && World.roomAt(o.x, o.z)) spawnDirt(o.x + RND(-0.4, 0.4), o.z + RND(-0.4, 0.4)); }
  if (G.tickets > 30 && !G.ticketWarn) { G.ticketWarn = true; logEv('Поддержка не справляется: больше 30 тикетов в очереди. Репутация падает.', 'warn'); }
  if (G.tickets < 20) G.ticketWarn = false;
  const b = G.boss; if (b) { const chk = G.reports.some(r => r.state === 'checking'); if (chk) { b.anim = 'read'; b.prop = 'paper'; } else if (Math.floor(G.minute) % 20 === 0) { b.anim = pick(['type', 'type', 'sitCall', 'sit', 'read']); b.prop = b.anim === 'sitCall' ? 'phone' : null; } else if (b.prop === 'paper') { b.anim = 'type'; b.prop = null; } }
}
const Sim = {
  tick(dt) {
    while (dt > 0 && !G.paused) { const d = Math.min(dt, 0.25); dt -= d; Sim.step(d); }
  },
  step(dt) {
    G.minute += dt; if (G.tutorial && G.minute > 17 * 60) G.minute = 17 * 60;
    const m = G.minute;
    for (const w of G.workers) if (w.state === 'away' && !w.absent && m >= w.arriveAt) arrive(w);
    for (const w of G.workers.slice()) if (w.state === 'in') { updateNeeds(w, dt); tickStep(w, dt); }
    for (const v of G.npcs.slice()) if (v.state === 'in') tickStep(v, dt);
    while (G.sched.length && G.sched[0].at <= m) G.sched.shift().fn();
    G.tickets += dt * 0.055 * (G.incident ? 4.5 : 1) * (quiet() ? 1 : [0.15, 0.5, 1][G.stage]);
    if (!staff('support').length) G.tickets = Math.max(0, G.tickets - dt * Math.min(0.02, 0.0035 * G.workers.filter(w => w.seat && w.state === 'in').length));   // no support desk: people answer clients between tasks, up to a point
    remoteTick(dt);
    if (G.incident) addRep(-0.012 * dt);
    if (G.tickets > 30) addRep(-0.008 * dt);
    if (Math.floor(m) !== G._lm) { G._lm = Math.floor(m); minuteTick(); }
    if (m >= dayEnd() || (m > WORK_END + 25 && G.workers.every(w => w.state !== 'in' || w.role === 'guard') && !G.npcs.length)) endDay();
  },
  night(dt) { for (const w of G.workers) if (w.state === 'in' && w.role === 'guard') tickStep(w, dt); },
  fast(mins) { const p = G.paused; G.paused = false; let n = 0; while (n < mins && !G.paused) { Sim.step(0.25); n += 0.25; } if (!G.summary || G.minute < dayEnd() - 1) G.paused = p; return fmtTime(G.minute); },
};
