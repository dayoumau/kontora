/* ================= UI ================= */
const UI = (() => {
  const $ = id => document.getElementById(id);
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  let panel = null, refreshT = 0, hover = null, dlg = null, modal = null, ptrDown = false, lastHud = '', tagEls = new Map(), keys = {}, assignCtx = null, stampT = 0, staffFilter = 'all', staffSort = 'dept';
  const NAV = { goals: 'Цели', tasks: 'Задачи', staff: 'Люди', inbox: 'Входящие', orders: 'Приказы', shop: 'Закупки', log: 'Журнал' };
  const app = () => $('app');

  /* ---------- toasts ---------- */
  function toast(text, type, who) {
    if (!G.started) return;
    const box = $('toasts'), el = document.createElement('button');
    el.className = 'toast ' + (type || 'info'); el.textContent = text; el.type = 'button';
    if (who && who.id) { el.dataset.act = 'sel'; el.dataset.id = who.id; }
    box.prepend(el);
    while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, type === 'bad' || type === 'warn' ? 9000 : 6000);
  }
  function note(text) { if (text) toast(text, 'info'); }

  /* ---------- portrait ---------- */
  function drawPortrait(cv, w) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, L = w.look, u = W / 100;
    const skin = hex(SKINS[L.skin] || SKINS[0]), hair = hex(L.hair), acc = L.acc || [], m = w.mood == null ? 60 : w.mood;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    c.fillStyle = w.dept ? DEPTS[w.dept].css : '#ffd60a'; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(14,11,20,.2)'; for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) { const r = (x + y) * 0.22 * u; if (r > 0.3) { c.beginPath(); c.arc((x * 9 + (y % 2) * 4.5) * u, (y * 9) * u, Math.min(r, 3.6 * u), 0, 7); c.fill(); } }
    c.fillStyle = 'rgba(14,11,20,.9)'; c.beginPath(); c.moveTo(0, H); c.lineTo(0, 78 * u); c.lineTo(W, 62 * u); c.lineTo(W, H); c.fill();
    c.scale(u, u);
    // shoulders
    c.fillStyle = hex(L.shirt); c.strokeStyle = '#0e0b14'; c.lineWidth = 3; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(14, 104); c.lineTo(20, 78); c.lineTo(40, 70); c.lineTo(60, 70); c.lineTo(80, 78); c.lineTo(86, 104); c.closePath(); c.fill(); c.stroke();
    if (acc.includes('apron')) { c.fillStyle = '#fff'; c.fillRect(36, 76, 28, 30); c.strokeRect(36, 76, 28, 30); }
    if (acc.includes('tie') || (G.policies.dressCode && w.seat)) { c.fillStyle = '#d7263d'; c.beginPath(); c.moveTo(46, 72); c.lineTo(54, 72); c.lineTo(56, 100); c.lineTo(50, 104); c.lineTo(44, 100); c.closePath(); c.fill(); c.stroke(); }
    c.fillStyle = skin; c.fillRect(43, 60, 14, 14); c.strokeRect(43, 60, 14, 14);
    // back hair
    c.fillStyle = hair;
    if (L.hs === 'long') { c.fillRect(22, 30, 56, 48); c.strokeRect(22, 30, 56, 48); }
    if (L.hs === 'bob' || L.hs === 'scarf') { c.fillRect(22, 28, 56, 34); c.strokeRect(22, 28, 56, 34); }
    if (L.hs === 'pony') { c.beginPath(); c.moveTo(72, 30); c.lineTo(90, 40); c.lineTo(84, 66); c.lineTo(74, 50); c.closePath(); c.fill(); c.stroke(); }
    if (L.hs === 'bun') { c.beginPath(); c.arc(50, 10, 9, 0, 7); c.fill(); c.stroke(); }
    // head
    c.fillStyle = skin; c.beginPath(); c.moveTo(28, 26); c.quadraticCurveTo(50, 8, 72, 26); c.lineTo(72, 50); c.quadraticCurveTo(50, 74, 28, 50); c.closePath(); c.fill(); c.stroke();
    // hair top
    c.fillStyle = hair;
    if (L.hs !== 'bald' && L.hs !== 'cap') {
      c.beginPath();
      if (L.hs === 'flat') { c.moveTo(25, 30); c.lineTo(25, 10); c.lineTo(75, 10); c.lineTo(75, 30); c.lineTo(68, 24); c.lineTo(32, 24); }
      else if (L.hs === 'spiky') { c.moveTo(25, 32); c.lineTo(28, 10); c.lineTo(38, 20); c.lineTo(44, 4); c.lineTo(54, 18); c.lineTo(64, 6); c.lineTo(68, 20); c.lineTo(76, 14); c.lineTo(75, 32); c.lineTo(66, 24); c.lineTo(34, 25); }
      else { c.moveTo(25, 34); c.quadraticCurveTo(24, 10, 50, 10); c.quadraticCurveTo(76, 10, 75, 34); c.lineTo(68, 26); c.quadraticCurveTo(50, 20, 34, 27); }
      c.closePath(); c.fill(); c.stroke();
    } else if (L.hs === 'bald') { c.fillRect(25, 34, 5, 12); c.fillRect(70, 34, 5, 12); }
    if (L.hs === 'cap') { c.fillStyle = hex(L.cap || 0x23263a); c.beginPath(); c.moveTo(25, 28); c.quadraticCurveTo(50, 2, 75, 28); c.closePath(); c.fill(); c.stroke(); c.fillRect(22, 26, 62, 6); c.strokeRect(22, 26, 62, 6); }
    if (acc.includes('chefhat')) { c.fillStyle = '#fff'; c.beginPath(); c.arc(38, 6, 12, 0, 7); c.arc(50, 2, 13, 0, 7); c.arc(62, 6, 12, 0, 7); c.fill(); c.stroke(); c.fillRect(32, 8, 36, 16); c.strokeRect(32, 8, 36, 16); }
    // face
    const ey = 40; c.fillStyle = '#0e0b14';
    if (acc.includes('glasses')) { c.fillStyle = '#e8f4ff'; c.fillRect(31, ey - 6, 15, 12); c.fillRect(54, ey - 6, 15, 12); c.strokeRect(31, ey - 6, 15, 12); c.strokeRect(54, ey - 6, 15, 12); c.beginPath(); c.moveTo(46, ey); c.lineTo(54, ey); c.stroke(); c.fillStyle = '#0e0b14'; }
    const tired = w.needs && w.needs.energy < 25;
    if (tired) { c.fillRect(35, ey, 8, 2.5); c.fillRect(57, ey, 8, 2.5); } else { c.fillRect(36.5, ey - 4, 5, 8); c.fillRect(58.5, ey - 4, 5, 8); }
    c.lineWidth = 3; c.beginPath();
    if (m < 35) { c.moveTo(33, ey - 12); c.lineTo(44, ey - 8); c.moveTo(67, ey - 12); c.lineTo(56, ey - 8); } else if (m > 70) { c.moveTo(33, ey - 9); c.quadraticCurveTo(38, ey - 13, 44, ey - 10); c.moveTo(56, ey - 10); c.quadraticCurveTo(62, ey - 13, 67, ey - 9); }
    c.stroke();
    c.beginPath(); const my = 55;
    if (m > 65) { c.moveTo(41, my - 2); c.quadraticCurveTo(50, my + 7, 59, my - 2); } else if (m < 35) { c.moveTo(42, my + 3); c.quadraticCurveTo(50, my - 4, 58, my + 3); } else { c.moveTo(43, my); c.lineTo(57, my); }
    c.stroke();
    if (acc.includes('mustache')) { c.fillStyle = hair; c.fillRect(40, 48, 20, 5); }
    if (acc.includes('headset')) { c.fillStyle = '#0e0b14'; c.fillRect(22, 32, 7, 16); c.fillRect(71, 32, 7, 16); c.beginPath(); c.moveTo(74, 46); c.lineTo(62, 58); c.stroke(); }
  }

  /* ---------- small html helpers ---------- */
  const bar = (v, col, cls) => '<span class="bar ' + (cls || '') + '"><i style="width:' + clamp(Math.round(v), 0, 100) + '%;background:' + col + '"></i></span>';
  const btn = (label, act, data, cls, dis) => '<button type="button" class="btn ' + (cls || '') + '" data-act="' + act + '"' + Object.keys(data || {}).map(k => ' data-' + k + '="' + data[k] + '"').join('') + (dis ? ' disabled' : '') + '>' + label + '</button>';
  const moodCol = m => m > 65 ? 'var(--ok)' : m > 38 ? 'var(--hot)' : 'var(--punch)';
  const dl = t => { const d = Math.floor(t.deadline / 1440) - G.day; return d <= 0 ? '<b class="bad">сегодня до 18:00</b>' : d === 1 ? 'завтра' : 'через ' + d + ' дн.'; };
  const stateLabel = w => w.away && G.day >= w.away.from && w.state !== 'in' ? AWAY_LABEL[w.away.kind] + ' по ' + dayName(w.away.until) : w.remote && w.absent ? 'Работает из дома' + (w.task ? ': «' + w.task.title + '»' : '') : w.state === 'in' ? (w.label || '...') : w.absent ? 'Выйдет завтра' : w.state === 'gone' ? 'Ушёл домой|Ушла домой' : 'Ещё не пришёл|Ещё не пришла';
  const chipBtn = (label, act, v, on) => '<button type="button" class="fchip' + (on ? ' on' : '') + '" data-act="' + act + '" data-v="' + v + '" aria-pressed="' + !!on + '">' + label + '</button>';

  /* ---------- panels ---------- */
  /* ---------- charts for the goals panel: one measure per chart, one axis, values on hover ---------- */
  const CW = 372;
  function barChart(rows, fmt) {
    const H = 104, top = 16, bot = 16, n = rows.length, slot = CW / Math.max(n, 5), max = Math.max(1, ...rows.map(r => Math.abs(r.v))), neg = rows.some(r => r.v < 0);
    const y0 = neg ? top + (H - top - bot) / 2 : H - bot, k = (neg ? (H - top - bot) / 2 : H - top - bot) / max;
    const best = rows.reduce((a, r, i) => Math.abs(r.v) > Math.abs(rows[a].v) ? i : a, 0);
    let g = '<line x1="0" x2="' + CW + '" y1="' + y0 + '" y2="' + y0 + '" class="ax"/>';
    rows.forEach((r, i) => {
      const hgt = Math.max(2, Math.abs(r.v) * k), x = i * slot + 2, w = Math.max(4, Math.min(slot - 4, 30)), xx = x + (slot - 4 - w) / 2, y = r.v >= 0 ? y0 - hgt : y0;
      g += '<rect x="' + xx.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hgt.toFixed(1) + '" rx="3" class="' + (r.v >= 0 ? 'pos' : 'neg') + '"/>';
      if (i === n - 1 || i === best) g += '<text x="' + (xx + w / 2).toFixed(1) + '" y="' + (r.v >= 0 ? y - 4 : y + hgt + 11).toFixed(1) + '" class="val">' + fmt(r.v) + '</text>';
      g += '<text x="' + (xx + w / 2).toFixed(1) + '" y="' + (H - 3) + '" class="lab">' + r.l + '</text><rect x="' + (i * slot).toFixed(1) + '" y="0" width="' + slot.toFixed(1) + '" height="' + H + '" class="hit"><title>' + r.t + ': ' + fmt(r.v) + '</title></rect>';
    });
    return '<svg class="ch" viewBox="0 0 ' + CW + ' ' + H + '" role="img">' + g + '</svg>';
  }
  function lineChart(rows, fmt, lo, hi) {
    const H = 92, top = 16, bot = 16, n = rows.length, vs = rows.map(r => r.v), mn = lo != null ? lo : Math.min(...vs), mx = hi != null ? hi : Math.max(...vs), span = (mx - mn) || 1;
    const X = i => 8 + (n < 2 ? 0 : i * (CW - 70) / (n - 1)), Y = v => top + (1 - (v - mn) / span) * (H - top - bot);
    let g = '<line x1="0" x2="' + CW + '" y1="' + (H - bot) + '" y2="' + (H - bot) + '" class="ax"/>';
    if (mn < 0 && mx > 0) g += '<line x1="0" x2="' + CW + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '" class="ax zero"/>';
    g += '<polyline class="ln" points="' + rows.map((r, i) => X(i).toFixed(1) + ',' + Y(r.v).toFixed(1)).join(' ') + '"/>';
    const lx = X(n - 1), ly = Y(vs[n - 1]);
    g += '<circle cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="4.5" class="dot"/><text x="' + (lx + 9).toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '" class="val start">' + fmt(vs[n - 1]) + '</text>';
    rows.forEach((r, i) => { const w = (CW - 70) / Math.max(1, n - 1); g += (i === 0 || i === n - 1 || n <= 6 ? '<text x="' + X(i).toFixed(1) + '" y="' + (H - 3) + '" class="lab">' + r.l + '</text>' : '') + '<rect x="' + (X(i) - w / 2).toFixed(1) + '" y="0" width="' + w.toFixed(1) + '" height="' + H + '" class="hit"><title>' + r.t + ': ' + fmt(r.v) + '</title></rect>'; });
    return '<svg class="ch" viewBox="0 0 ' + CW + ' ' + H + '" role="img">' + g + '</svg>';
  }
  function charts() {
    const hs = G.history.slice(-10); if (!hs.length) return '<p class="mut">Графики появятся после первого вечера.</p>';
    const lab = x => ({ l: 'д' + (x.d + 1), t: 'День ' + (x.d + 1) + ', ' + WEEKDAYS[x.d % 5].toLowerCase() });
    let h = '<figure class="fig"><figcaption>Прибыль по дням</figcaption>' + barChart(hs.map(x => Object.assign(lab(x), { v: x.income - x.expense })), fmtMoney) + '</figure>';
    if (hs.length > 1) {
      h += '<figure class="fig"><figcaption>Касса на конец дня</figcaption>' + lineChart(hs.map(x => Object.assign(lab(x), { v: x.money })), fmtMoney) + '</figure>';
      h += '<figure class="fig"><figcaption>Средний настрой, из 100</figcaption>' + lineChart(hs.map(x => Object.assign(lab(x), { v: x.mood })), v => String(Math.round(v)), 0, 100) + '</figure>';
    }
    const wk = G.history.slice(-5), out = {}; for (const x of wk) for (const d in x.out) out[d] = (out[d] || 0) + x.out[d];
    const ds = Object.keys(out).filter(d => out[d] > 1).sort((a, b) => out[b] - out[a]), mx = Math.max(1, ...ds.map(d => out[d]));
    if (ds.length) h += '<figure class="fig"><figcaption>Выработка отделов за ' + wk.length + ' ' + plural(wk.length, 'день', 'дня', 'дней') + ', в часах чистой работы</figcaption><div class="hb">' + ds.map(d => '<div class="hbr" title="' + DEPTS[d].name + ': ' + Math.round(out[d] / 60) + ' ч"><span>' + DEPTS[d].name + '</span><i><b style="width:' + Math.max(2, out[d] / mx * 100).toFixed(1) + '%;background:' + DEPTS[d].css + '"></b></i><em>' + Math.round(out[d] / 60) + '</em></div>').join('') + '</div></figure>';
    return h;
  }
  const P_ = {
    goals() {
      const g = G.goal, st = STAGE_INFO[G.stage];
      if (!g) return '<p class="empty">В учебном филиале планов нет. Тренируйся спокойно.</p>';
      const left = 5 - (G.day % 5), met = g.profit >= g.target, sal = Math.round(G.workers.reduce((s, w) => s + w.salary / 22, 0)), mm = marketMult();
      let h = '<div class="goal"><i>План недели от учредителей</i><b class="' + (met ? 'ok' : '') + '">' + fmtMoney(g.profit) + '<small> из ' + fmtMoney(g.target) + ' прибыли</small></b>' + bar(clamp(g.profit / g.target * 100, 0, 100), met ? 'var(--ok)' : 'var(--hot)')
        + '<p>' + (met ? 'План выполнен. До вечера пятницы главное — не уйти обратно в минус.' : 'До вечера пятницы ' + left + ' ' + plural(left, 'рабочий день', 'рабочих дня', 'рабочих дней') + '. Прибыль дня засчитывается вечером, после зарплат и аренды.') + '</p></div>';
      h += '<div class="warns">' + [0, 1, 2].map(i => '<span class="' + (i < G.strikes ? 'on' : '') + '">' + (i < G.strikes ? 'Провал' : 'Чисто') + '</span>').join('') + '</div><p class="mut">Три проваленные недели — и учредители меняют директора. Две удачные подряд снимают одно предупреждение.</p>';
      if (G.events.length) h += '<h3>Сейчас происходит</h3>' + G.events.map(e => '<div class="row" style="--c:var(--punch)"><div class="rt"><b>' + EVENT_NAMES[e.key] + '</b>' + (e.until < 99 + e.from ? '<span class="chip">по ' + dayName(e.until) + '</span>' : '') + '</div><div class="rs">' + EVENT_HINT[e.key] + '</div></div>').join('');
      h += '<h3>Каждый день из кассы</h3><div class="kv"><span>Зарплаты</span><b>' + fmtMoney(sal) + '</b></div><div class="kv"><span>Аренда (дорожает на 3% в неделю)</span><b>' + fmtMoney(rentNow()) + '</b></div><div class="kv"><span>Банкротство при долге больше</span><b class="bad">' + fmtMoney(debtLimit()) + '</b></div>';
      h += '<h3>Конкурент ' + RIVAL + '</h3><div class="vs"><label>Твоя репутация<b>' + Math.round(G.rep) + '</b>' + bar(G.rep, 'var(--cyan)') + '</label><label>Их влияние<b>' + Math.round(G.rival.power) + '</b>' + bar(G.rival.power, 'var(--punch)') + '</label></div><p class="mut">' + (mm < 0.99 ? 'Они сильнее: новые заказы для тебя дешевле на ' + Math.round((1 - mm) * 100) + '%. Помогают реклама и выполненные планы.' : mm > 1.01 ? 'Ты сильнее: клиенты платят на ' + Math.round((mm - 1) * 100) + '% больше.' : 'Силы равны. Каждую неделю они понемногу растут.') + '</p>';
      h += '<h3>Офис</h3><div class="kv"><span>' + st.name + '</span><b>' + G.workers.length + ' чел.</b></div><div class="kv"><span>Сезон и погода</span><b>' + SEASONS[G.season].name + ', ' + WX_NAMES[G.weather] + '</b></div>' + (STAGE_INFO[G.stage + 1] ? '<p class="mut">Следующий офис — ' + STAGE_INFO[G.stage + 1].name.toLowerCase() + ': ' + fmtMoney(STAGE_INFO[G.stage + 1].price) + ' и репутация ' + STAGE_INFO[G.stage + 1].rep + '. Смотри «Закупки».</p>' : '');
      return h + '<h3>Графики</h3>' + charts();
    },
    tasks() {
      const act = G.tasks.filter(t => t.status === 'active'), back = G.tasks.filter(t => t.status === 'backlog').sort((a, b) => (b.urgent - a.urgent) || (a.deadline - b.deadline)), rev = G.tasks.filter(t => t.status === 'report' || t.status === 'review');
      const row = t => {
        const w = byId(t.assignee), col = DEPTS[GROUP_DEPT[t.group]].css;
        return '<div class="row" style="--c:' + col + '"><div class="rt"><b>' + t.title + '</b>' + (t.urgent ? '<span class="chip bad">срочно</span>' : t.proj ? '<span class="chip">проект</span>' : '') + '</div>'
          + '<div class="rs">' + GROUP_NAMES[t.group] + ' · ' + t.client + ' · ' + fmtMoney(t.reward) + ' · ' + dl(t) + '</div>'
          + (t.status !== 'backlog' ? bar(t.done / t.need * 100, col) : '')
          + '<div class="ra">' + (w ? '<button type="button" class="lnk" data-act="sel" data-id="' + w.id + '">' + w.name + '</button>' : '<span class="mut">исполнителя нет</span>')
          + (t.status === 'backlog' || t.status === 'active' ? btn(w ? 'Передать' : 'Назначить', 'assign', { id: t.id }, 'sm') + btn(t.urgent ? 'Не срочно' : 'Срочно!', 'urgent', { id: t.id }, 'sm ' + (t.urgent ? 'ghost' : 'hot')) : '<span class="mut">' + (t.status === 'report' ? 'несёт отчёт' : 'ждёт твоей приёмки') + '</span>') + '</div></div>';
      };
      let h = '';
      if (G.incident) h += '<div class="alert">ПРОД ЛЕЖИТ' + bar(G.incident.done / G.incident.need * 100, 'var(--paper)') + '<small>Вся разработка чинит. Тикеты летят, репутация падает.</small></div>';
      const projs = G.projects.filter(p => p.status === 'active');
      if (projs.length) h += '<h3>Проекты · ' + projs.length + '</h3>' + projs.map(p => {
        const t = G.tasks.find(t => t.id === p.taskId), w = t && byId(t.assignee), part = t ? (t.status === 'backlog' || t.status === 'active' ? Math.min(1, t.done / t.need) : 1) : 0;
        const chain = p.chain.map((g, i) => '<span class="stg' + (i < p.cur ? ' ok' : i === p.cur ? ' cur' : '') + '">' + (i < p.cur ? '✓ ' : '') + STAGE_TITLES[g] + '</span>').join('');
        const hold = !t ? '' : t.status === 'review' || t.status === 'report' ? 'Этап сдан и ждёт твоей приёмки во «Входящих».' : w ? 'Этап держит ' + w.name + ': ' + Math.round(part * 100) + '%.' + (w.state !== 'in' && !w.remote ? ' Сейчас не на месте.' : '') : G.workers.some(o => o.group === t.group) ? 'Этап ждёт свободные руки: ' + GROUP_NAMES[t.group].toLowerCase() + '.' : 'Этап делать некому: ' + GROUP_NAMES[t.group].toLowerCase() + '. Нанимай, или проект сгорит.';
        return '<div class="row proj" style="--c:var(--hot)"><div class="rt"><b>' + p.title + '</b><span class="price">' + fmtMoney(p.value) + '</span></div><div class="rs">' + p.client + ' · сдать ' + dl(p) + '</div><div class="chain">' + chain + '</div>' + bar((p.cur + part) / p.chain.length * 100, 'var(--hot)') + '<div class="rs">' + hold + '</div></div>'; }).join('');
      h += '<div class="kv"><span>Тикеты поддержки в очереди</span><b class="' + (G.tickets > 30 ? 'bad' : '') + '">' + Math.ceil(G.tickets) + '</b></div>';
      h += '<h3>В работе · ' + act.length + '</h3>' + (act.map(row).join('') || '<p class="mut">Никто ничего не делает. Тревожный знак.</p>');
      h += '<h3>В очереди · ' + back.length + '</h3>' + (back.map(row).join('') || '<p class="mut">Очередь пуста.</p>');
      if (rev.length) h += '<h3>Сделано, ждёт приёмки · ' + rev.length + '</h3>' + rev.map(row).join('');
      return h;
    },
    staff() {
      let h = '';
      if (G.vacancies.length) h += '<h3>Вакансии · ' + G.vacancies.length + '</h3>' + G.vacancies.map(v => '<div class="row" style="--c:var(--punch)"><div class="rt"><b>' + ROLES[v.role].t + '</b></div><div class="rs">Место пустует. Работа отдела стоит или буксует.</div><div class="ra">' + btn('Смотреть кандидатов', 'hire', { id: v.id }, 'sm hot') + '</div></div>').join('');
      const desks = Object.keys(World.seats).length, free = freeDesks().length;
      h += '<div class="kv"><span>Занято столов</span><b>' + (desks - free) + ' из ' + desks + '</b></div><div class="ra">' + btn('Нанять сотрудника', 'hireOpen', {}, 'hot sm') + (free ? '' : '<span class="mut">Столы кончились: офисных сажать некуда.</span>') + '</div>';
      const F = { all: ['Все', () => true], slack: ['Филонят', w => w.day.slacked > 20 || !!(w.step && w.step.slack)], sad: ['Несчастны', w => w.mood < 40], tired: ['Вымотаны', w => w.needs.energy < 30 || w.needs.stress > 65],
        away: ['Не на месте', w => w.state !== 'in'], idle: ['Без задачи', w => !!w.group && !w.task && !w.pendingReport && (w.state === 'in' || w.remote)], grow: ['Ждут роста', w => (w.skill >= 6 && promoOptions(w).length > 0) || w.salary < expectedSalary(w) * 0.9] };
      const SO = { dept: ['По отделам'], mood: ['Настрой', w => w.mood, w => Math.round(w.mood)], skill: ['Навык', w => -w.skill, w => w.skill + '/10'], out: ['Выработка', w => -w.day.output, w => Math.round(w.day.output)], slack: ['Безделье', w => -w.day.slacked, w => fmtDur(w.day.slacked)], sal: ['Зарплата', w => -w.salary, w => fmtMoney(w.salary)] };
      h += '<div class="fbar" role="group" aria-label="Фильтр">' + Object.keys(F).map(k => chipBtn(F[k][0] + (k === 'all' ? '' : ' ' + G.workers.filter(F[k][1]).length), 'staffFilter', k, staffFilter === k)).join('') + '</div>';
      h += '<div class="fbar sort" role="group" aria-label="Сортировка"><i>Порядок</i>' + Object.keys(SO).map(k => chipBtn(SO[k][0], 'staffSort', k, staffSort === k)).join('') + '</div>';
      const list = G.workers.filter(F[staffFilter][1]);
      const prow = (w, extra) => '<button type="button" class="row prow' + (G.selected === w ? ' on' : '') + '" style="--c:' + DEPTS[w.dept].css + '" data-act="sel" data-id="' + w.id + '"><span class="pn"><b>' + w.name + (extra != null ? '<em>' + extra + '</em>' : '') + '</b><i>' + roleTitle(w) + ' · ' + gradeOf(w).toLowerCase() + ', навык ' + w.skill + '</i></span><span class="pl' + (w.state !== 'in' ? ' mut' : '') + '">' + gtext(w, stateLabel(w)) + '</span>' + bar(w.mood, moodCol(w.mood), 'thin') + '</button>';
      if (!list.length) h += '<p class="empty">Таких сейчас нет.</p>';
      else if (staffSort === 'dept') { for (const d in DEPTS) { const ws = list.filter(w => w.dept === d); if (!ws.length) continue; h += '<h3>' + DEPTS[d].name + ' · ' + ws.length + '</h3>' + ws.map(w => prow(w)).join(''); } }
      else h += '<h3>' + SO[staffSort][0] + ' · ' + list.length + '</h3>' + list.slice().sort((a, b) => SO[staffSort][1](a) - SO[staffSort][1](b)).map(w => prow(w, SO[staffSort][2](w))).join('');
      return h;
    },
    inbox() {
      const decs = G.decisions.filter(d => d.state === 'new'), reps = G.reports.filter(r => r.state !== 'closed'), old = G.decisions.filter(d => d.state === 'done').slice(0, 4);
      let h = '';
      if (!decs.length && !reps.length) h += '<p class="empty">Входящих нет. Подозрительно тихо.</p>';
      if (decs.length) h += '<h3>Нужно решение · ' + decs.length + '</h3>' + decs.map(d => '<div class="row dec" style="--c:var(--punch)"><div class="rt"><b>' + d.title + '</b></div><p>' + d.text + '</p><div class="ra col">' + d.opts.map((o, i) => btn(o[0], 'dec', { id: d.id, i }, 'wide')).join('') + '</div></div>').join('');
      if (reps.length) h += '<h3>Отчёты на приёмку · ' + reps.length + '</h3>' + reps.map(r => {
        const t = r.task, q = t.quality, ql = q > 85 ? 'на вид аккуратно' : q > 65 ? 'на вид нормально' : 'на вид сыровато';
        let body;
        if (r.state === 'checking') body = '<div class="rs">Ты ' + (r.deep ? 'вникаешь в отчёт' : 'листаешь отчёт') + '... ещё ' + Math.max(1, Math.ceil(r.until - T())) + ' мин.</div>';
        else body = '<div class="ra">' + btn('Принять', 'rep', { id: r.id, v: 'ok' }, 'sm hot') + btn('Принять и похвалить', 'rep', { id: r.id, v: 'praise' }, 'sm') + (!r.depth ? btn('Пролистать (6 мин)', 'rep', { id: r.id, v: 'skim' }, 'sm ghost') : '') + ((r.depth || 0) < 2 ? btn('Вникнуть (25 мин)', 'rep', { id: r.id, v: 'check' }, 'sm ghost') : '') + btn('На доработку', 'rep', { id: r.id, v: 'rework' }, 'sm ghost') + '</div>';
        const a = byId(r.who), rec = a ? 'Автор: навык ' + a.skill + ', сдано отчётов ' + a.total.reports + (a.total.complaints ? ', жалоб клиентов ' + a.total.complaints : ', жалоб не было') + (a.total.rework ? ', возвратов на доработку ' + a.total.rework : '') + (a.has('klutz') ? '. Растяпа: стоит вникнуть.' : a.has('perfect') || a.has('strict') ? '. Аккуратист: обычно чисто.' : '.') : 'Автор у нас больше не работает.';
        const res = r.state !== 'checked' ? '' : '<span class="chip ' + (r.found ? 'bad' : 'ok') + '">' + (r.found ? 'косяков: ' + r.found + (r.depth < 2 ? ' или больше' : '') : r.depth < 2 ? 'на первый взгляд чисто' : 'чисто') + '</span>';
        return '<div class="row" style="--c:' + DEPTS[GROUP_DEPT[t.group]].css + '"><div class="rt"><b>' + t.title + '</b>' + res + '</div><div class="rs">' + r.name + ' · ' + t.client + ' · до ' + fmtMoney(t.reward) + (t.proj ? ' · этап проекта' : '') + ' · ' + ql + '</div><div class="rs">' + rec + '</div>' + body + '</div>';
      }).join('');
      if (old.length) h += '<h3>Решено</h3>' + old.map(d => '<div class="row done"><div class="rt"><b>' + d.title + '</b></div><div class="rs">' + d.choice + ' → ' + d.result + '</div></div>').join('');
      return h;
    },
    orders() {
      let h = '<h3>Разовые приказы</h3><div class="grid2">';
      const A = [['pizza', 'Заказать пиццу', '$250. Все бросают работу на 10 минут и добреют на полдня.', G.pizzaToday], ['meeting', 'Созвать планёрку', 'Руководители 20 минут в переговорке. +8% к работе на день.', G.buffs.plan],
        ['rant', 'Устроить разнос', '+12% к скорости на три часа, −6 к настроению. Раз в день.', G.rantToday], ['bonusall', 'Премия всем', fmtMoney(G.workers.length * 300) + '. +10 к настроению на сутки.', false], ['shortday', 'Короткий день', 'После полудня. Все уходят домой счастливыми.', G.shortToday], ['ad', 'Рекламная кампания', fmtMoney(900 + G.stage * 700) + '. Репутация +2,5, конкурент слабеет. Раз в пять дней.', G.day - G.adDay < 5]];
      h += A.map(a => '<button type="button" class="tile' + (a[3] ? ' used' : '') + '" data-act="order" data-v="' + a[0] + '"><b>' + a[1] + '</b><span>' + a[2] + '</span></button>').join('') + '</div>';
      h += '<h3>Правила офиса</h3>' + POLICIES.map(p => '<button type="button" class="row pol' + (G.policies[p.id] ? ' on' : '') + '" role="switch" aria-checked="' + !!G.policies[p.id] + '" data-act="policy" data-v="' + p.id + '"><span class="sw"></span><span class="pn"><b>' + p.name + '</b><i>' + p.desc + '</i></span></button>').join('');
      return h;
    },
    shop() {
      const nx = STAGE_INFO[G.stage + 1]; let h = '<h3>Офис</h3>';
      if (G.moveTo != null) h += '<div class="row shop" style="--c:var(--ok)"><div class="rt"><b>Переезд: ' + STAGE_INFO[G.moveTo].name + '</b><span class="price">этой ночью</span></div><div class="rs">Договор подписан. Утром все выходят уже в новый офис.</div></div>';
      else if (nx) h += '<div class="row shop" style="--c:var(--punch)"><div class="rt"><b>Переезд: ' + nx.name + '</b><span class="price">' + fmtMoney(nx.price) + '</span></div><div class="rs">' + nx.desc + ' Аренда ' + fmtMoney(nx.rent) + ' в день вместо ' + fmtMoney(STAGE_INFO[G.stage].rent) + '. Нужна репутация ' + nx.rep + (G.rep < nx.rep ? ' (сейчас ' + Math.round(G.rep) + ').' : ' — есть.') + ' План недели вырастет.</div><div class="ra">' + btn('Переехать ночью', 'move', {}, 'sm hot', G.money < nx.price || G.rep < nx.rep) + '</div></div>';
      else h += '<div class="row shop done" style="--c:var(--ok)"><div class="rt"><b>' + STAGE_INFO[G.stage].name + '</b><span class="price">предел</span></div><div class="rs">Расти больше некуда. Теперь главное — не развалить.</div></div>';
      return h + '<h3>Техника и мебель</h3><p class="mut">Покупки сразу появляются в офисе и переезжают вместе с вами.</p>' + UPGRADES.map(u => { const own = G.upgrades[u.id], fits = upgradeFits(u.id);
        return '<div class="row shop' + (own || !fits ? ' done' : '') + '" style="--c:' + (own ? 'var(--ok)' : 'var(--hot)') + '"><div class="rt"><b>' + u.name + '</b><span class="price">' + (own ? 'куплено' : fmtMoney(u.price)) + '</span></div><div class="rs">' + u.desc + (fits ? '' : ' В этом офисе ставить некуда: нужен офис побольше.') + '</div>' + (own || !fits ? '' : '<div class="ra">' + btn('Купить', 'buy', { v: u.id }, 'sm hot', G.money < u.price) + '</div>') + '</div>'; }).join('');
    },
    log() {
      return G.log.slice(0, 80).map(l => '<' + (l.who ? 'button type="button" data-act="sel" data-id="' + l.who + '"' : 'div') + ' class="lg ' + l.type + '"><time>' + (l.d !== G.day ? 'д' + (l.d + 1) + ' ' : '') + fmtTime(l.m) + '</time><span>' + l.text + '</span></' + (l.who ? 'button' : 'div') + '>').join('') || '<p class="empty">Пока ничего не случилось.</p>';
    },
  };
  function openPanel(id) {
    if (panel === id || !id) { panel = null; $('panel').hidden = true; } else { panel = id; $('panel').hidden = false; $('pTitle').textContent = NAV[id]; renderPanel(true); $('pBody').scrollTop = 0; }
    document.querySelectorAll('#nav button[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === panel));
    app().classList.toggle('has-panel', !!panel);
  }
  let lastPanelHtml = '';
  function renderPanel(force) { if (!panel) return; const h = P_[panel](); if (h !== lastPanelHtml || force) { lastPanelHtml = h; $('pBody').innerHTML = h; } }

  /* ---------- worker card ---------- */
  let lastCardHtml = '';
  function renderCard(force) {
    const w = G.selected, el = $('card');
    if (!w || !G.workers.includes(w)) { if (!el.hidden) { el.hidden = true; lastCardHtml = ''; } G.selected = null; app().classList.remove('has-card'); return; }
    el.hidden = false; app().classList.add('has-card');
    const n = w.needs, d = w.day, th = thoughts(w).sort((a, b) => Math.abs(b.val) - Math.abs(a.val)).slice(0, 7), t = w.task, here = w.state === 'in';
    const tr = w.traits.map(k => '<span class="chip" title="' + TRAITS[k][2] + '">' + TRAITS[k][w.g === 'f' ? 1 : 0] + '</span>').join('');
    let h = '<div class="chead"><canvas id="port" width="168" height="168"></canvas><div class="cn"><h2>' + w.name + '</h2><p class="role" style="color:' + DEPTS[w.dept].css + '">' + roleTitle(w) + '</p><p class="act">' + gtext(w, stateLabel(w)) + '</p></div><button type="button" class="x" data-act="closeCard" aria-label="Закрыть">×</button></div>';
    h += '<div class="bars"><label>Настрой' + bar(w.mood, moodCol(w.mood)) + '<b>' + Math.round(w.mood) + '</b></label><label>Энергия' + bar(n.energy, 'var(--cyan)') + '<b>' + Math.round(n.energy) + '</b></label><label>Сытость' + bar(100 - n.hunger, 'var(--cyan)') + '<b>' + Math.round(100 - n.hunger) + '</b></label><label>Стресс' + bar(n.stress, 'var(--punch)') + '<b>' + Math.round(n.stress) + '</b></label><label>Лояльность' + bar(w.loyalty, 'var(--ok)') + '<b>' + Math.round(w.loyalty) + '</b></label><label>Страх' + bar(w.fear, '#b48cff') + '<b>' + Math.round(w.fear) + '</b></label></div>';
    if (t) h += '<div class="ctask"><i>Задача</i><b>' + t.title + '</b>' + bar(t.done / t.need * 100, DEPTS[w.dept].css) + '<small>' + Math.round(t.done / t.need * 100) + '% · ' + dl(t) + ' · ' + fmtMoney(t.reward) + '</small></div>';
    const exp = expectedSalary(w), rs = relSummary(w);
    h += '<div class="facts"><span>Навык <b>' + w.skill + '/10 · ' + gradeOf(w) + '</b></span><span>Зарплата <b>' + fmtMoney(w.salary) + '</b>' + (Math.abs(w.salary - exp) > 120 ? ' (рынок ' + fmtMoney(exp) + ')' : '') + '</span><span>Стаж <b>' + w.total.days + ' дн.</b></span></div>';
    if (w.skill < 10) h += '<div class="xp"><span>Опыт до навыка ' + (w.skill + 1) + '</span>' + bar(w.xp / xpNeed(w.skill) * 100, 'var(--hot)', 'thin') + '</div>';
    h += '<div class="chips">' + tr + '</div>';
    const rel = [rs.love ? 'Роман: <b>' + rs.love.first + '</b>' : '', rs.friends.length ? 'Дружит: <b>' + rs.friends.map(o => o.first).join(', ') + '</b>' : '', rs.enemies.length ? 'Не выносит: <b>' + rs.enemies.map(o => o.first).join(', ') + '</b>' : ''].filter(Boolean).join(' · ');
    if (rel) h += '<div class="today">' + rel + '</div>';
    if (w.sick > 0 && here) h += '<p class="warnline">Болеет, но ' + gw(w, 'пришёл', 'пришла') + ' на работу: трудится вполсилы и заражает отдел. «Отпустить домой» отправит на больничный.</p>';
    if (w.sabUntil > T()) h += '<p class="warnline">Саботирует: злится из-за увольнения друга. Пройдёт через пару дней.</p>';
    if (w.striking) h += '<p class="warnline">Бастует и не работает. Требования лежат во «Входящих».</p>';
    if (w.away && G.day < w.away.from) h += '<p class="warnline">С завтрашнего дня: ' + AWAY_LABEL[w.away.kind].toLowerCase() + ' по ' + dayName(w.away.until) + '.</p>'; else if (w.remoteNext) h += '<p class="warnline">Завтра работает из дома.</p>';
    h += '<div class="today">Сегодня: работа <b>' + fmtDur(d.worked) + '</b> · безделье <b>' + fmtDur(d.slacked) + '</b> · перерывы <b>' + fmtDur(d.breaks) + '</b>' + (d.mistakes ? ' · косяков <b>' + d.mistakes + '</b>' : '') + (d.late > 3 ? ' · опоздание <b>' + d.late + ' мин</b>' : '') + '</div>';
    if (th.length) h += '<ul class="th">' + th.map(x => '<li><b class="' + (x.val > 0 ? 'ok' : 'bad') + '">' + (x.val > 0 ? '+' : '−') + Math.abs(x.val) + '</b>' + x.label + '</li>').join('') + '</ul>';
    const carpet = w.flags.summon;
    if (w.flags.fired) h += '<div class="acts"><span class="stamp">Уволен' + gw(w, '', 'а') + '</span></div>';
    else h += '<div class="acts">' + btn('Поговорить', 'talk', {}, 'hot big', !here) + btn('Похвалить', 'boss', { v: 'praise' }, '', !here) + btn('Выговор', 'boss', { v: 'scold' }, '', !here) + btn('Премия $500', 'boss', { v: 'bonus' }, '') + btn('Штраф $200', 'boss', { v: 'fine' }, '')
      + btn('ЗП +10%', 'boss', { v: 'raise' }, 'ghost') + btn('ЗП −10%', 'boss', { v: 'cut' }, 'ghost') + btn(carpet ? 'Свободен' + gw(w, '', 'а') : 'На ковёр', 'boss', { v: carpet ? 'dismiss' : 'summon' }, 'ghost', !here) + btn('Отпустить домой', 'boss', { v: 'dayoff' }, 'ghost', !here || w.leaving)
      + (w.group ? btn('Дать задачу', 'assignW', {}, 'ghost') : '') + btn(R.cam.follow === w ? 'Не следить' : 'Следить', 'follow', {}, 'ghost', !here)
      + (promoOptions(w).length ? btn('Повысить: ' + ROLES[promoOptions(w)[0]].t.toLowerCase(), 'boss', { v: 'promote' }, 'ghost', w.skill < 6) : '') + btn('Отпуск на 3 дня', 'boss', { v: 'vacation' }, 'ghost', !!w.away)
      + (needsDesk(w.role) ? btn(w.remoteNext ? 'Отменить удалёнку' : 'Удалёнка завтра', 'boss', { v: 'remote' }, 'ghost', !!w.away) : '') + btn('Курсы $600', 'boss', { v: 'course' }, 'ghost', !!w.away || w.skill >= 10) + btn('Уволить', 'fire', {}, 'bad') + '</div>';
    if (h !== lastCardHtml || force) { lastCardHtml = h; el.innerHTML = h; }
    const cv = $('port'); if (cv) drawPortrait(cv, w);
  }
  function select(w, focus) {
    G.selected = w || null; lastCardHtml = ''; renderCard(true);
    if (w && focus && w.state === 'in') { const v = Math.min(R.cam.viewH, 15), off = window.innerWidth < 760 ? v * 0.26 : 0; R.focus(w.x + off, w.z + off, v); }
    if (!w) R.cam.follow = null;
    if (w && panel && window.innerWidth < (G.tutorial ? 1100 : 760)) openPanel(null);
  }

  /* ---------- dialogue ---------- */
  function openDialog(w) {
    if (dlg || !w || w.state !== 'in') return;
    dlg = { w, lines: [], li: 0, shown: 0, mode: 'line', after: null, wasPaused: G.paused, face: w.face };
    G.paused = true; app().classList.add('talking'); $('dialog').hidden = false;
    $('dName').textContent = w.name; $('dRole').textContent = roleTitle(w);
    if (!w.sitting) w.face = Math.PI / 4;
    R.cam.follow = null; { const ph = window.innerWidth < 760; R.focus(w.x + (ph ? 2.6 : 1.2), w.z + (ph ? 2.6 : 1.2), ph ? 11 : 9.5); }
    if (T() - w.talkT > 120) { w.day.talks++; if (w.day.talks > 3) addMod(w, 'talk', 'Босс отвлекает разговорами', -3, 180); else if (!w.has('introvert')) addMod(w, 'talk', 'Босс интересуется делами', 3, 180); w.needs.social = Math.max(0, w.needs.social - 20); }
    w.talkT = T();
    drawPortrait($('dPort'), w);
    say([Talk.greet(w)], 'topics');
  }
  function say(lines, after) { dlg.lines = lines.filter(Boolean); dlg.li = 0; dlg.shown = 0; dlg.mode = 'line'; dlg.after = after; $('dChoices').innerHTML = ''; $('dText').textContent = ''; $('dNext').hidden = true; }
  function showTopics() {
    dlg.mode = 'topics';
    $('dChoices').innerHTML = Talk.topics(dlg.w).map(t => '<button type="button" data-act="topic" data-v="' + t.id + '"' + (t.id === 'bye' ? ' class="bye"' : '') + '>' + t.t + '</button>').join('');
    $('dNext').hidden = true;
  }
  function dialogClick() {
    if (!dlg || dlg.mode !== 'line') return;
    const line = dlg.lines[dlg.li] || '';
    if (dlg.shown < line.length) { dlg.shown = line.length; return; }
    dlg.li++; dlg.shown = 0;
    if (dlg.li >= dlg.lines.length) { if (dlg.after === 'close') closeDialog(); else showTopics(); }
  }
  function closeDialog() {
    if (!dlg) return;
    const w = dlg.w; if (!w.sitting && w.state === 'in') w.face = dlg.face;
    G.paused = dlg.wasPaused; dlg = null; app().classList.remove('talking'); $('dialog').hidden = true; lastCardHtml = ''; renderCard(true);
  }

  /* ---------- modals ---------- */
  function openModal(kind, html) { modal = kind; $('mBox').innerHTML = html; $('mBox').className = 'mbox ' + kind; $('modal').className = kind === 'summary' && G.night ? 'night' : ''; $('modal').hidden = false; }
  function hireRoleModal() {
    const rows = HIRE_ORDER.map(role => { const why = canHire(role), r = ROLES[role];
      return '<button type="button" class="row prow' + (why ? ' off' : '') + '" style="--c:' + DEPTS[r.dept].css + '" data-act="hireRole" data-v="' + role + '"' + (why ? ' disabled' : '') + '><span class="pn"><b>' + r.t + '<em>от ' + fmtMoney(Math.round(r.sal * 0.88 / 50) * 50) + '</em></b><i>' + ROLE_WHY[role] + '</i></span>' + (why ? '<span class="pl mut">' + why + '</span>' : '') + '</button>'; }).join('');
    openModal('assign', '<h2>Кого ищем?</h2><p>Офисным нужен свободный стол, остальным — место в штате этого офиса. Оформление стоит $300, зарплата зависит от навыка.</p>' + rows + '<div class="ra">' + btn('Отмена', 'closeModal', {}, 'ghost') + '</div>');
  }
  function closeModal() { modal = null; $('modal').hidden = true; assignCtx = null; }
  function showSummary() {
    if (!G.started) return;
    if (dlg) closeDialog();
    const s = G.summary, plus = s.profit >= 0, fri = s.day % 5 === 4;
    const exp = Object.keys(s.exp).sort((a, b) => s.exp[b] - s.exp[a]).map(k => '<div class="kv"><span>' + k + '</span><b>−' + fmtMoney(s.exp[k]).replace('−', '') + '</b></div>').join('');
    let h = '<div class="sumhead"><h2>Итоги дня ' + (s.day + 1) + '</h2><p>' + WEEKDAYS[s.day % 5] + '</p><span class="stamp ' + (plus ? 'ok' : '') + '">' + (plus ? 'В плюсе' : 'В минусе') + '</span></div>';
    h += '<div class="sumbig ' + (plus ? 'ok' : 'bad') + '">' + (plus ? '+' : '') + fmtMoney(s.profit) + '</div>';
    h += '<div class="cols"><div><h3>Деньги</h3><div class="kv"><span>Заработано</span><b class="ok">+' + fmtMoney(s.income) + '</b></div>' + exp + '<div class="kv tot"><span>В кассе</span><b>' + fmtMoney(s.money) + '</b></div></div>';
    h += '<div><h3>Работа</h3><div class="kv"><span>Задач принято</span><b>' + s.done + '</b></div><div class="kv"><span>Сорвано дедлайнов</span><b class="' + (s.failed ? 'bad' : '') + '">' + s.failed + '</b></div><div class="kv"><span>Жалоб клиентов</span><b class="' + (s.complaints ? 'bad' : '') + '">' + s.complaints + '</b></div><div class="kv"><span>Сделок с клиентами</span><b>' + s.deals + '</b></div><div class="kv"><span>Репутация</span><b>' + Math.round(s.rep) + '</b></div><div class="kv"><span>Средний настрой</span><b>' + s.mood + '</b></div></div></div>';
    h += '<div class="awards">' + (s.best ? '<div><i>Работник дня</i><b>' + s.best.name + '</b><span>' + fmtDur(s.best.day.worked) + ' чистой работы</span></div>' : '') + (s.slacker ? '<div class="bad"><i>Халтурщик дня</i><b>' + s.slacker.name + '</b><span>' + fmtDur(s.slacker.day.slacked) + ' безделья</span></div>' : '') + (s.late.length ? '<div><i>Опоздали</i><b>' + s.late.length + '</b><span>' + s.late.join(', ') + '</span></div>' : '') + '</div>';
    if (s.goal) { const met = s.week ? s.week.met : s.goal.profit >= s.goal.target, g = s.week ? { profit: s.week.profit, target: s.week.target } : s.goal;
      h += '<div class="goal"><i>План недели</i><b class="' + (met ? 'ok' : '') + '">' + fmtMoney(g.profit) + '<small> из ' + fmtMoney(g.target) + '</small></b>' + bar(clamp(g.profit / g.target * 100, 0, 100), met ? 'var(--ok)' : 'var(--hot)')
        + (s.week ? '<p><b class="' + (s.week.met ? 'ok' : 'bad') + '">' + s.week.text + '</b> План на следующую неделю: ' + fmtMoney(s.week.next) + '.</p>' : '') + '</div>'; }
    if (s.grew && s.grew.length) h += '<p class="warnline good">Выросли в навыке: ' + s.grew.join(', ') + '. Рыночная зарплата у них теперь выше.</p>';
    for (const nt of s.notes || []) h += '<p class="warnline">' + nt + '</p>';
    if (s.move) h += '<p class="warnline good">Ночью переезд: ' + s.move.toLowerCase() + '.</p>';
    if (s.pending) h += '<p class="warnline">Во «Входящих» лежит отчётов: ' + s.pending + '. Деньги за них придут только после приёмки.</p>';
    if (G.over) h += '<p class="warnline">' + (G.overWhy === 'board' ? 'Три проваленные недели. Учредители собрались без тебя и нашли нового директора. <b>Ты уволен.</b>' : 'Долг больше ' + fmtMoney(debtLimit()) + '. Банк забирает офис. <b>Ты банкрот.</b>') + '</p><div class="ra">' + btn('Начать заново', 'restart', {}, 'hot big') + '</div>';
    else h += '<div class="ra">' + (s.saved ? '<span class="mut">Игра сохранена.</span>' : '') + btn(fri ? 'Выходные → понедельник' : 'Следующий день', 'nextday', {}, 'hot big') + '</div>';
    openModal('summary', h);
  }
  function confirmFire(w) {
    openModal('fire', '<h2>Уволить?</h2><p><b>' + w.name + '</b>, ' + roleLow(w) + '. Выходное пособие ' + fmtMoney(w.salary * 0.5) + '. Отдел расстроится, остальные испугаются, место опустеет.</p><div class="ra">' + btn('Уволить', 'fireYes', {}, 'bad big') + btn('Передумал', 'closeModal', {}, 'ghost big') + '</div><span class="stamp" id="fireStamp" hidden>Уволен' + gw(w, '', 'а') + '</span>');
  }
  function assignModal(task, worker) {
    assignCtx = { task, worker };
    let h;
    if (task) {
      const ws = G.workers.filter(w => w.group === task.group);
      h = '<h2>Кому поручить?</h2><p>«' + task.title + '» · ' + GROUP_NAMES[task.group] + ' · ' + fmtMoney(task.reward) + '</p>' + (ws.map(w => '<button type="button" class="row prow" style="--c:' + DEPTS[w.dept].css + '" data-act="assignPick" data-id="' + w.id + '"><span class="pn"><b>' + w.name + '</b><i>' + roleTitle(w) + ' · навык ' + w.skill + '</i></span><span class="pl">' + (w.task ? 'Занят' + gw(w, '', 'а') + ': «' + w.task.title + '» (' + Math.round(w.task.done / w.task.need * 100) + '%)' : 'Свобод' + gw(w, 'ен', 'на')) + '</span></button>').join('') || '<p class="empty">В этом отделе никого нет. Нанимай.</p>');
    } else {
      const ts = G.tasks.filter(t => t.group === worker.group && (t.status === 'backlog' || (t.status === 'active' && t.assignee !== worker.id)));
      h = '<h2>Что поручить?</h2><p>' + worker.name + ' · ' + roleTitle(worker) + (worker.task ? ' · сейчас: «' + worker.task.title + '»' : '') + '</p>' + (ts.map(t => '<button type="button" class="row prow" style="--c:' + DEPTS[worker.dept].css + '" data-act="assignPick" data-id="' + t.id + '"><span class="pn"><b>' + t.title + '</b><i>' + t.client + ' · ' + fmtMoney(t.reward) + '</i></span><span class="pl">' + (t.assignee && byId(t.assignee) ? 'Сейчас у: ' + byId(t.assignee).first : 'Свободна') + ' · срок ' + dl(t) + '</span></button>').join('') || '<p class="empty">Подходящих задач в очереди нет.</p>');
    }
    openModal('assign', h + '<div class="ra">' + btn('Отмена', 'closeModal', {}, 'ghost') + '</div>');
  }
  function hireModal(v) {
    if (!v.cands) genCandidates(v);
    assignCtx = { vac: v };
    openModal('hire', '<h2>Кандидаты</h2><p>' + ROLES[v.role].t + '. Оформление стоит $300. ' + (staff('hr').length ? 'HR отобрала лучших.' : 'Без HR выбор так себе.') + '</p><div class="cands">' + v.cands.map((c, i) => '<div class="cand"><canvas width="120" height="120" data-cand="' + i + '"></canvas><b>' + c.n + '</b><span>Навык ' + c.skill + '/10</span><span>Просит ' + fmtMoney(c.ask) + '</span><div class="chips">' + c.tr.map(k => '<span class="chip" title="' + TRAITS[k][2] + '">' + TRAITS[k][c.g === 'f' ? 1 : 0] + '</span>').join('') + '</div>' + btn('Нанять', 'hirePick', { i }, 'hot sm') + '</div>').join('') + '</div><div class="ra">' + btn('Позже', 'closeModal', {}, 'ghost') + '</div>');
    document.querySelectorAll('#mBox canvas[data-cand]').forEach(cv => { const c = v.cands[+cv.dataset.cand]; drawPortrait(cv, { look: c.look, dept: ROLES[v.role].dept, mood: 62, seat: null }); });
  }
  function helpModal() {
    openModal('help', '<h2>Как тут рулить</h2><ul class="help"><li><b>Мышь:</b> тяни, чтобы двигать камеру. Колесо приближает. Клик по человеку открывает досье.</li><li><b>Клавиши:</b> пробел — пауза, 1/2/3 — скорость, WASD — камера, Esc — закрыть.</li><li><b>Задачи</b> делают отделы. Готовую работу тебе приносят на подпись: смотри «Входящие».</li><li><b>Принял не глядя</b> — рискуешь: клиент найдёт косяк, вернёт деньги и испортит репутацию.</li><li><b>Настроение</b> решает всё: довольные работают быстрее, злые филонят и увольняются.</li><li><b>Выговор за дело</b> дисциплинирует. Выговор просто так — убивает лояльность.</li><li><b>План недели</b> ставят учредители. Три провала — и тебя снимают. Смотри «Цели».</li><li><b>Офис растёт:</b> начинаешь в каморке, копишь деньги и репутацию, переезжаешь через «Закупки».</li><li><b>Слишком большой долг</b> — банкротство. Предел написан в «Целях».</li></ul>'
      + '<h3>Графика</h3><div class="ra">' + R.QUAL.map((q, i) => btn(q.name, 'quality', { v: i }, 'sm ' + (R.quality === i ? 'hot' : 'ghost'))).join('') + '</div><div class="ra">' + [[30, '30 кадров в секунду'], [60, '60 кадров'], [0, 'Без лимита']].map(o => btn(o[1], 'fps', { v: o[0] }, 'sm ' + (R.fpsCap === o[0] ? 'hot' : 'ghost'))).join('') + '</div><p class="mut">Если компьютер греется или шумит, ставь «Экономную» и 30 кадров. Картинка станет проще, зато видеокарта отдохнёт.</p>'
      + '<h3>Сохранение</h3><p class="mut">Игра сохраняется сама каждую ночь, после итогов дня. Загрузка возвращает к утру следующего дня. Сохранение лежит в этом браузере.</p><div class="ra">' + btn('Стереть сохранение', 'wipe', {}, 'ghost sm', !Save.info()) + btn('Пройти обучение', 'tutorial', {}, 'ghost sm') + btn('Понятно', 'closeModal', {}, 'hot big') + '</div>');
  }

  /* ---------- actions ---------- */
  function enterGame(mode) {
    closeModal(); if (dlg) closeDialog(); openPanel(null); select(null);
    const save = mode === 'load' ? Save.read() : null; if (mode === 'load' && !save) mode = 'new';
    $('toasts').innerHTML = ''; G.started = true; resetGame(mode, save); G.paused = false; G.speed = 1; $('title').hidden = true; lastPanelHtml = lastCardHtml = ''; staffFilter = 'all'; staffSort = 'dept';
    if (mode === 'mini') Tutorial.start();
    else { Tutorial.stop(); toast(mode === 'load' ? 'С возвращением, босс. Утро дня ' + (G.day + 1) + ', касса ' + fmtMoney(G.money) + '.' : 'Ты начинаешь в съёмной каморке на шесть столов. Выполняй план недели, копи на офис побольше. Загляни в «Цели» и «Люди».', 'info'); }
  }
  function act(a, ds, el) {
    const w = G.selected;
    Tutorial.onAct(a, ds);
    switch (a) {
      case 'start': enterGame('new'); break;
      case 'continue': enterGame('load'); break;
      case 'hireOpen': hireRoleModal(); break;
      case 'hireRole': { const v = openVacancy(ds.v); if (typeof v === 'string') note(v); else hireModal(v); renderPanel(true); break; }
      case 'staffFilter': staffFilter = ds.v; renderPanel(true); break;
      case 'staffSort': staffSort = ds.v; renderPanel(true); break;
      case 'move': note(orderMove()); renderPanel(true); break;
      case 'fps': R.setFps(+ds.v); helpModal(); break;
      case 'wipe': Save.clear(); helpModal(); titleButtons(); note('Сохранение стёрто.'); break;
      case 'tutorial': enterGame('mini'); break;
      case 'nav': openPanel(ds.v); break;
      case 'closePanel': openPanel(null); break;
      case 'closeCard': select(null); break;
      case 'help': helpModal(); break;
      case 'speed': { const v = +ds.v; if (v === 0) G.paused = !G.paused; else { G.speed = v; G.paused = false; } break; }
      case 'sel': { const o = byId(+ds.id); if (o) select(o, true); break; }
      case 'talk': if (w) openDialog(w); break;
      case 'topic': { if (!dlg) break; const id = ds.v; if (id === 'bye') say([Talk.bye(dlg.w)], 'close'); else say(Talk.answer(dlg.w, id), 'topics'); break; }
      case 'dnext': dialogClick(); break;
      case 'boss': if (w) { note(Boss[ds.v](w)); lastCardHtml = ''; renderCard(true); } break;
      case 'follow': if (w) { R.cam.follow = R.cam.follow === w ? null : w; renderCard(true); } break;
      case 'fire': if (w) confirmFire(w); break;
      case 'fireYes': if (w) { const st = $('fireStamp'); st.hidden = false; const ww = w; el.disabled = true; setTimeout(() => { Boss.fire(ww); closeModal(); renderCard(true); }, 850); } break;
      case 'closeModal': closeModal(); break;
      case 'assign': { const t = G.tasks.find(t => t.id === +ds.id); if (t) assignModal(t, null); break; }
      case 'assignW': if (w) assignModal(null, w); break;
      case 'assignPick': { if (!assignCtx) break; const t = assignCtx.task || G.tasks.find(t => t.id === +ds.id), ww = assignCtx.worker || byId(+ds.id); if (t && ww) assignTask(t, ww, true); closeModal(); renderPanel(true); renderCard(true); break; }
      case 'urgent': { const t = G.tasks.find(t => t.id === +ds.id); if (t) { t.urgent = !t.urgent; const o = byId(t.assignee); if (o && t.urgent) { o.needs.stress = clamp(o.needs.stress + 8, 0, 100); bubble(o, 'Срочно так срочно...'); } renderPanel(true); } break; }
      case 'rep': { const r = G.reports.find(r => r.id === +ds.id); if (!r) break; if (ds.v === 'ok') acceptReport(r); else if (ds.v === 'praise') acceptReport(r, false, true); else if (ds.v === 'check') note(checkReport(r, true)); else if (ds.v === 'skim') note(checkReport(r, false)); else reworkReport(r); if (ds.v === 'ok' || ds.v === 'praise') stampFx('Принято'); else if (ds.v === 'rework') stampFx('Переделать', true); renderPanel(true); break; }
      case 'dec': { const d = G.decisions.find(d => d.id === +ds.id); if (d) { const res = resolveDecision(d, +ds.i); toast(res, 'info'); stampFx('Решено'); renderPanel(true); } break; }
      case 'policy': { const id = ds.v; G.policies[id] = !G.policies[id]; const p = POLICIES.find(p => p.id === id); logEv('Приказ: «' + p.name + '» — ' + (G.policies[id] ? 'действует' : 'отменён') + '.', 'info', null, true);
        if (id === 'overtime') for (const o of G.workers) if (o.seat && o.state !== 'gone') o.leaveAt += G.policies.overtime ? 120 : -120;
        if (id === 'strictLunch' && G.policies.strictLunch) for (const o of G.workers) if (!o.hadLunch && o.role !== 'cleaner') o.lunchAt = Math.max(780, G.minute) + RND(0, 3);
        renderPanel(true); break; }
      case 'order': { const f = { pizza: orderPizza, meeting: bossMeeting, rant: bossRant, bonusall: bonusAll, shortday: shortDay, ad: adCampaign }[ds.v]; if (f) note(f()); renderPanel(true); break; }
      case 'buy': note(buyUpgrade(ds.v)); renderPanel(true); break;
      case 'quality': R.setQuality(+ds.v); helpModal(); break;
      case 'hire': { const v = G.vacancies.find(v => v.id === +ds.id); if (v) hireModal(v); break; }
      case 'hirePick': { if (!assignCtx || !assignCtx.vac) break; const r = hire(assignCtx.vac, +ds.i); if (typeof r === 'string') note(r); else { closeModal(); select(r); } renderPanel(true); break; }
      case 'nextday': closeModal(); nextDay(); break;
      case 'restart': enterGame('new'); break;
    }
    hud(true);
  }
  function stampFx(text, bad) { const s = $('fxStamp'); s.textContent = text; s.className = 'stamp fx' + (bad ? '' : ' ok'); s.hidden = false; void s.offsetWidth; s.classList.add('go'); stampT = 1.1; }

  /* ---------- hud + overlays ---------- */
  function hud(force) {
    const mood = G.workers.length ? Math.round(G.workers.reduce((s, w) => s + w.mood, 0) / G.workers.length) : 0;
    const inbox = G.decisions.filter(d => d.state === 'new').length + G.reports.filter(r => r.state !== 'closed').length;
    const plan = G.goal ? Math.round(G.goal.profit / G.goal.target * 100) : null;
    const key = [Math.floor(G.minute), G.day, Math.round(G.money), Math.round(G.rep), mood, inbox, G.paused, G.speed, G.vacancies.length, plan, G.weather, G.strikes, G.events.length].join('|');
    if (key === lastHud && !force) return; lastHud = key;
    $('clock').textContent = fmtTime(G.minute);
    $('dayLbl').textContent = 'День ' + (G.day + 1) + ' · ' + WEEKDAYS[G.day % 5] + (G.tutorial ? '' : ' · ' + SEASONS[G.season].low + ', ' + WX_NAMES[G.weather]);
    $('stPlan').textContent = plan == null ? '—' : plan + '%'; $('stPlan').className = plan != null && plan >= 100 ? 'ok' : plan != null && plan < 0 ? 'bad' : '';
    const bg = $('bdGoals'), gn = G.strikes + G.events.length; bg.hidden = !gn; bg.textContent = gn;
    $('stMoney').textContent = fmtMoney(G.money); $('stMoney').className = G.money < 0 ? 'bad' : '';
    $('stRep').textContent = Math.round(G.rep); $('stMood').textContent = mood + '%'; $('stMood').style.color = moodCol(mood);
    const b = $('bdInbox'); b.hidden = !inbox; b.textContent = inbox;
    const bs = $('bdStaff'); bs.hidden = !G.vacancies.length; bs.textContent = G.vacancies.length;
    [['sp0', G.paused], ['sp1', !G.paused && G.speed === 1], ['sp2', !G.paused && G.speed === 3], ['sp3', !G.paused && G.speed === 8]].forEach(([id, on]) => $(id).setAttribute('aria-pressed', !!on));
  }
  function tags(dt) {
    const box = $('tags'), seen = new Set();
    const list = G.started ? G.workers.concat(G.npcs) : [];
    for (const w of list) {
      if (w.state !== 'in') continue;
      if (w.bubble) { w.bubble.ttl -= dt; if (w.bubble.ttl <= 0) w.bubble = null; }
      if (w.flash) { w.flash.ttl -= dt; if (w.flash.ttl <= 0) w.flash = null; }
      const st = w.flash ? w.flash.text : w.tag, nm = (w === G.selected || w === hover) && !dlg ? (w.npc ? w.name : w.first) : '', bb = w.bubble && !dlg ? w.bubble.text : '';
      if (!st && !nm && !bb) continue;
      seen.add(w.id);
      let el = tagEls.get(w.id);
      if (!el) { el = document.createElement('div'); el.className = 'wt'; el.innerHTML = '<div class="bub" hidden></div><div class="st" hidden></div><div class="nm" hidden></div>'; box.appendChild(el); tagEls.set(w.id, el); el._b = el._s = el._n = ''; }
      const [b, s, n] = el.children;
      if (el._b !== bb) { el._b = bb; b.hidden = !bb; b.textContent = bb; }
      if (el._s !== (st || '')) { el._s = st || ''; s.hidden = !st; s.textContent = st || ''; s.className = 'st' + (st === '▼' ? ' arrow' : st === 'УВОЛЕН' || st === 'ОЙ!' || st === '!' || st === 'БАСТУЮ' ? ' bad' : ''); }
      if (el._n !== nm) { el._n = nm; n.hidden = !nm; n.textContent = nm; }
      const p = R.project(w.x, w.sitting ? 1.5 : 1.72, w.z);
      el.style.left = p.x.toFixed(1) + 'px'; el.style.top = p.y.toFixed(1) + 'px';
    }
    for (const [id, el] of tagEls) if (!seen.has(id)) { el.remove(); tagEls.delete(id); }
  }
  function pickAt(x, y) {
    let best = null, bd = Math.max(20, R.ppm() * 0.5);
    for (const w of G.workers) { if (w.state !== 'in') continue; const p = R.project(w.x, w.sitting ? 0.85 : 0.8, w.z), d = Math.hypot(p.x - x, (p.y - y) * 0.7); if (d < bd) { bd = d; best = w; } }
    return best;
  }

  function init() {
    document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && !el.disabled) act(el.dataset.act, el.dataset, el); });
    document.addEventListener('pointerdown', () => { ptrDown = true; }, true);
    document.addEventListener('pointerup', () => { setTimeout(() => { ptrDown = false; }, 60); }, true);
    const cv = $('gl'), pts = new Map(); let moved = 0, pinch = 0;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; if (pts.size === 2) { const a = [...pts.values()]; pinch = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); } });
    cv.addEventListener('pointermove', e => {
      const r = cv.getBoundingClientRect(), p = pts.get(e.pointerId);
      if (!p) { if (!dlg && G.started) { hover = pickAt(e.clientX - r.left, e.clientY - r.top); cv.style.cursor = hover ? 'pointer' : 'grab'; } return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (dlg) return;
      if (pts.size === 2) { const a = [...pts.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); if (pinch > 0) R.zoom(pinch / d); pinch = d; moved = 99; return; }
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 5) { R.pan(dx, dy); cv.style.cursor = 'grabbing'; }
    });
    const up = e => {
      const had = pts.has(e.pointerId); pts.delete(e.pointerId); pinch = 0;
      if (!had || dlg || !G.started) return;
      if (moved <= 5 && e.type === 'pointerup') { const r = cv.getBoundingClientRect(), w = pickAt(e.clientX - r.left, e.clientY - r.top); if (w) select(w, false); else if (window.innerWidth >= 760) select(null); }
      cv.style.cursor = 'grab';
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { hover = null; });
    cv.addEventListener('dblclick', e => { const r = cv.getBoundingClientRect(), w = pickAt(e.clientX - r.left, e.clientY - r.top); if (w) { select(w, true); R.cam.follow = w; } });
    cv.addEventListener('wheel', e => { e.preventDefault(); if (!dlg) R.zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
    $('dBox').addEventListener('click', dialogClick);
    window.addEventListener('keydown', e => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      keys[e.code] = true;
      if (!G.started) return;
      if (e.code === 'Space' || e.code === 'Enter') { if (dlg) { e.preventDefault(); dialogClick(); } else if (e.code === 'Space' && !modal) { e.preventDefault(); G.paused = !G.paused; hud(true); } }
      else if (e.code === 'Escape') { if (dlg) closeDialog(); else if (modal && modal !== 'summary') closeModal(); else if (panel) openPanel(null); else select(null); }
      else if (!dlg && !modal && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) { G.speed = { Digit1: 1, Digit2: 3, Digit3: 8 }[e.code]; G.paused = false; hud(true); }
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });
    window.addEventListener('blur', () => { keys = {}; });
    hud(true); titleButtons();
  }
  function titleButtons() {
    const s = Save.info(), b = $('contBtn'); if (!b) return;
    b.hidden = !s; if (s) b.textContent = 'Продолжить: день ' + (s.day + 1);
    $('startBtn').textContent = s ? 'Новая игра' : 'Начать смену'; $('startBtn').classList.toggle('hot', !s);
    $('saveNote').hidden = !s; if (s) $('saveNote').textContent = 'Сохранение: ' + STAGE_INFO[s.stage].name.toLowerCase() + ', ' + s.n + ' чел., касса ' + fmtMoney(s.money) + '. Новая игра сотрёт его после первой ночи.';
  }
  function frame(dt) {
    if (G.started && !dlg && !modal) {
      const k = 520 * dt, dx = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0), dy = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      if (dx || dy) R.pan(dx * k, dy * k);
    }
    Tutorial.frame(dt); hud(false); tags(dt);
    if (stampT > 0) { stampT -= dt; if (stampT <= 0) $('fxStamp').hidden = true; }
    if (dlg && dlg.mode === 'line') {
      const line = dlg.lines[dlg.li] || '';
      if (dlg.shown < line.length) dlg.shown = Math.min(line.length, dlg.shown + dt * 55);
      const txt = line.slice(0, Math.floor(dlg.shown)); if ($('dText').textContent !== txt) $('dText').textContent = txt;
      $('dNext').hidden = dlg.shown < line.length;
    }
    refreshT -= dt;
    if (refreshT <= 0 && !ptrDown) { refreshT = 0.5; renderPanel(false); renderCard(false); }
  }
  return { init, frame, toast, showSummary, select, openPanel, refresh() { renderPanel(true); renderCard(true); }, get panel() { return panel; }, get modal() { return modal; }, get hover() { return hover; }, get talking() { return !!dlg; }, get blocked() { return !!modal && modal !== 'help' ? true : false; }, closeDialog, closeModal };
})();
