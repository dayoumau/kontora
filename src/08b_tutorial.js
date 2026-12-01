/* ================= TUTORIAL: a guided shift in the five-person training branch ================= */
const TUT_CAST = [['Лиза Воронцова', 'd1'], ['Тимур Алиев', 'd2'], ['Диана Ковач', 'd3'], ['Стас Мельник', 'd4'], ['Фатима Рашидова', null]];
const tutorialCast = () => TUT_CAST.map(([n, seat]) => Object.assign({}, CAST.find(c => c.n === n), { seat }));

const Tutorial = (() => {
  const $ = id => document.getElementById(id);
  let active = false, i = -1, st = null, flags = {}, doneT = 0, checkT = 0, ctx = {};
  const named = n => G.workers.find(w => w.first === n && !w.flags.fired);
  const anyDesk = () => G.workers.find(w => w.seat && w.group && !w.flags.fired);
  const q = sel => document.querySelector(sel);
  const navOr = (panel, sel) => UI.panel === panel ? q(sel) : q('#nav button[data-v=' + panel + ']');
  const report = () => G.reports.find(r => r.task === ctx.repTask);

  const STEPS = [
    { t: 'Осмотрись', p: 'Это учебный филиал: пять человек, один принтер и ты. Потяни мышью (или пальцем), чтобы подвинуть камеру. Колесо или щипок приближают.',
      enter() { ctx.cam = { x: R.cam.tx, z: R.cam.tz, v: R.cam.viewH }; },
      done: () => Math.abs(R.cam.tx - ctx.cam.x) + Math.abs(R.cam.tz - ctx.cam.z) > 1.2 || Math.abs(R.cam.viewH - ctx.cam.v) > 1.2 },
    { t: 'Время и скорость', p: 'Наверху часы. Кнопка II или пробел ставят паузу. Нажми ▶▶, чтобы промотать время, пока народ идёт на работу.',
      target: () => q('#sp2'),
      done: () => flags.fast && G.workers.every(w => w.state === 'in' && !(w.step && w.step.k === 'go' && w.label === 'Заходит в офис')),
      leave() { G.speed = 1; G.paused = false; } },
    { t: 'Досье', p: 'Все на месте, скорость снова обычная. Кликни по любому человечку: откроется досье с настроением, силами, задачей и тем, что у него на душе.',
      who: () => G.workers.filter(w => w.state === 'in'),
      done: () => !!G.selected },
    { t: 'Разговор', p: 'В досье нажми «Поговорить». Спроси «Как дела?» или «Что по задаче?», потом попрощайся. Ответы настоящие: люди говорят о том, что реально происходит в офисе.',
      target: () => G.selected ? q('#card [data-act=talk]') : null, who: () => G.selected ? [] : G.workers.filter(w => w.state === 'in'),
      done: () => flags.asked && !UI.talking },
    { t: 'Задачи', p: 'Обычно люди сами разбирают очередь. Но одна задача лежит без исполнителя. Открой «Задачи», найди «Починить корзину», нажми «Назначить» и выбери, кому её отдать.',
      enter() { const t = genTask('dev', { title: 'Починить корзину', days: 2 }); t.hold = true; ctx.holdTask = t; UI.select(null); },
      target: () => UI.modal ? null : navOr('tasks', '#pBody [data-act=assign][data-id="' + ctx.holdTask.id + '"]'),
      done: () => !!ctx.holdTask.assignee || ctx.holdTask.status !== 'backlog' },
    { t: 'Дисциплина', p: 'Стас вместо работы залип в телефоне. Кликни по нему и объяви выговор. Выговор за дело дисциплинирует. Выговор без повода бьёт по лояльности, так что не увлекайся.',
      enter() {
        const w = ctx.lazy = named('Стас') || anyDesk(); if (!w) return;
        UI.openPanel(null); UI.select(null);
        if (w.state === 'in') { w.leaving = false; interrupt(w, [P.go(w.seat), P.do({ anim: 'phone', sit: true, prop: 'phone', t: 900, label: 'Залипает в телефоне', slack: true })]); R.focus(w.seat.x * CELL + 1.5, w.seat.z * CELL + 1.5, 12); }
        st.p = st.p.replace('Стас', w.first);
      },
      who: () => ctx.lazy && G.selected !== ctx.lazy ? [ctx.lazy] : [],
      target: () => ctx.lazy && G.selected === ctx.lazy ? q('#card [data-act=boss][data-v=scold]') : null,
      done: () => !ctx.lazy || flags.scolded || !G.workers.includes(ctx.lazy) },
    { t: 'Отчёты', p: 'Лиза закончила задачу. Она распечатает отчёт и принесёт его тебе в кабинет. Дождись её (можно промотать время) и открой «Входящие».',
      enter() {
        const w = ctx.rep = named('Лиза') || anyDesk(); if (!w) return;
        UI.select(null); st.p = st.p.replace('Лиза', w.first).replace('Она', gw(w, 'Он', 'Она')).replace('её (', gw(w, 'его', 'её') + ' (');
        let t = w.task && w.task.status === 'active' ? w.task : null;
        if (!t) { t = genTask(w.group, {}); assignTask(t, w); }
        t.reward = Math.max(t.reward, 900); t.bugs = 1; t.culprits = [w.id]; t.quality = 78; t.done = t.need; ctx.repTask = t;
        finishTask(w, t); w.leaving = false; interrupt(w, []);
      },
      who: () => ctx.rep && !report() ? [ctx.rep] : [],
      target: () => report() ? q('#nav button[data-v=inbox]') : null,
      done: () => !ctx.rep || (!!report() && UI.panel === 'inbox') || (ctx.repTask && ctx.repTask.status === 'done') },
    { t: 'Проверка', p: 'Принять можно и не глядя, но в работе бывают косяки. Нажми «Вникнуть (25 мин)» и подожди, пока дочитаешь. «Пролистать» быстрее, но половину косяков пропустит.',
      target: () => { const r = report(); return r && r.state === 'new' ? navOr('inbox', '#pBody [data-act=rep][data-v=check][data-id="' + r.id + '"]') : null; },
      done: () => { const r = report(); return !r || r.state === 'checked' || r.state === 'closed'; } },
    { t: 'Твоё решение', p: 'Нашёлся косяк. «На доработку» — исполнитель всё исправит. «Принять» — деньги придут сразу, но клиент может найти ошибку и вернуть часть с жалобой. Выбирай сам.',
      target: () => { const r = report(); return r && r.state === 'checked' ? navOr('inbox', '#pBody [data-act=rep][data-v=rework][data-id="' + r.id + '"]') : null; },
      done: () => { const r = report(); return !r || r.state === 'closed'; } },
    { t: 'Кнут был, теперь пряник', p: 'Выбери любого сотрудника и нажми «Похвалить» или «Премия $500». Довольные люди работают быстрее, реже филонят и не пишут заявления.',
      enter() { UI.openPanel(null); },
      who: () => G.selected ? [] : G.workers.filter(w => w.state === 'in'),
      target: () => G.selected ? q('#card [data-act=boss][data-v=praise]') : null,
      done: () => flags.praised },
    { t: 'Почта босса', p: 'Иногда офису нужно твоё решение: скидка клиенту, спор за окно, чья-то прибавка. Оно уже лежит во «Входящих». Открой и выбери любой вариант.',
      enter() { UI.select(null); const tpl = DECISIONS.find(d => d.key === 'discount'); pushDecision(tpl.make(), 'discount'); ctx.dec = G.decisions[0]; },
      target: () => navOr('inbox', '#pBody [data-act=dec][data-id="' + ctx.dec.id + '"]'),
      done: () => ctx.dec.state !== 'new' },
    { t: 'Приказы и закупки', p: 'В «Приказах» лежат разовые команды и правила офиса, в «Закупках» — техника и мебель. Открой «Приказы» и закажи офису пиццу.',
      enter() { G.money = Math.max(G.money, 5000); UI.select(null); },
      target: () => navOr('orders', '#pBody [data-act=order][data-v=pizza]'),
      done: () => !!G.pizzaToday },
    { t: 'Ты готов', p: 'Курьер уже едет, сейчас все сбегутся в кофе-поинт. Настоящую игру ты начнёшь в такой же каморке. Дальше сам: нанимай людей, выполняй план недели в «Целях», бери проекты, копи на офис побольше. Люди растут, дружат, ссорятся, болеют и уходят в отпуск. Игра сохраняется каждую ночь.',
      final: true },
  ];

  function render() {
    $('coachN').textContent = 'Обучение · ' + (i + 1) + ' из ' + STEPS.length;
    $('coachT').textContent = st.t; $('coachP').textContent = st.p;
    $('coachB').innerHTML = st.final ? '<button type="button" class="btn hot" data-act="start">Начать настоящую смену</button><button type="button" class="btn ghost" data-act="tutStay">Побыть тут ещё</button>' : '';
    $('coachSkip').hidden = !!st.final; $('coachOk').hidden = true; $('coach').hidden = false; $('coach').classList.remove('mini');
  }
  function go(n) {
    if (st && st.leave) st.leave();
    i = n; st = STEPS[i]; flags = {}; doneT = 0; checkT = 0;
    if (st.enter) st.enter();
    render();
  }
  function start() {
    active = true; ctx = {}; st = null; $('app').classList.add('tut');
    G.minute = 8 * 60 + 50; G.money = 20000;
    G.workers.forEach((w, k) => { w.arriveAt = G.minute + 0.4 + k * 1.5; w.leaveAt = 99999; w.ownLunch = true; w.needs.bladder = 5; });
    go(0);
  }
  function stop() { active = false; st = null; $('coach').hidden = true; $('tutMark').hidden = true; $('app').classList.remove('tut'); }
  function onAct(a, ds) {
    if (!active) return;
    if (a === 'speed' && +ds.v >= 3) flags.fast = true;
    if (a === 'topic' && ds.v !== 'bye') flags.asked = true;
    if (a === 'boss' && (ds.v === 'scold' || ds.v === 'fine') && G.selected === ctx.lazy) flags.scolded = true;
    if (a === 'boss' && (ds.v === 'praise' || ds.v === 'bonus' || ds.v === 'raise')) flags.praised = true;
    if (a === 'topic' && ds.v === 'praise') flags.praised = true;
    if (a === 'topic' && ds.v === 'scold' && G.selected === ctx.lazy) flags.scolded = true;
    if (a === 'tutStay') { $('coach').classList.add('mini'); $('coachP').textContent = 'Офис в твоём распоряжении. Наиграешься — начинай настоящую смену.'; $('coachB').innerHTML = '<button type="button" class="btn hot" data-act="start">Начать настоящую смену</button>'; }
  }
  function mark(el) {
    const m = $('tutMark');
    if (!el || UI.talking || el.offsetParent === null) { m.hidden = true; return; }
    const a = $('app').getBoundingClientRect(); let r = el.getBoundingClientRect();
    // a target inside a scrolling panel: bring it into view once, then hide the frame whenever it is scrolled away
    const sc = $('pBody').contains(el) ? $('pBody') : $('card').contains(el) ? $('card') : null;
    if (sc) {
      const pr = sc.getBoundingClientRect();
      const cy = (r.top + r.bottom) / 2;
      if (cy < pr.top + 6 || cy > pr.bottom - 6) {
        const key = i + ':' + (el.dataset.id || el.dataset.v || '');
        if (flags.scrolled === key) { m.hidden = true; return; }
        flags.scrolled = key; sc.scrollTop += r.top - pr.top - pr.height / 2; r = el.getBoundingClientRect();
      }
    }
    if (r.width < 2 || r.bottom < a.top || r.top > a.bottom) { m.hidden = true; return; }
    m.hidden = false; m.style.left = (r.left - a.left - 5) + 'px'; m.style.top = (r.top - a.top - 5) + 'px'; m.style.width = (r.width + 10) + 'px'; m.style.height = (r.height + 10) + 'px';
  }
  function frame(dt) {
    if (!active || !st) return;
    if (G.speed >= 3 && !G.paused) flags.fast = true;
    // an open report check finishes in a couple of real seconds, whatever the clock does
    const r = ctx.repTask && report();
    if (r && r.state === 'checking') { checkT += dt; if (checkT > 2.5) { r.until = T(); finishChecks(); if (typeof UI !== 'undefined') UI.refresh(); } }
    if (doneT > 0) { doneT -= dt; mark(null); if (doneT <= 0) { if (i + 1 < STEPS.length) go(i + 1); } return; }
    if (st.who && !UI.talking) for (const w of st.who()) if (w.state === 'in') w.flash = { text: '▼', ttl: 0.3 };
    mark(st.target ? st.target() : null);
    if (st.done && st.done()) { doneT = 0.9; const ok = $('coachOk'); ok.hidden = false; ok.classList.remove('go'); void ok.offsetWidth; ok.classList.add('go'); }
  }
  return { start, stop, frame, onAct, get active() { return active; }, get step() { return i; }, steps: STEPS.length };
})();
