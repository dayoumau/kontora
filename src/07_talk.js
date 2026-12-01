/* ================= TALK: short dialogues built from the live simulation ================= */
const ROLE_TOPIC = {
  teamlead: 'Как дела в разработке?', qa: 'Много багов?', analyst: 'Что говорят цифры?', pm: 'Что со сроками?', saleshead: 'Как продажи?', sales: 'Как продажи?',
  support: 'Что говорят клиенты?', chiefacc: 'Что с деньгами?', accountant: 'Что с деньгами?', hr: 'Как настроение в коллективе?', lawyer: 'Есть риски?', office: 'Всего хватает?',
  reception: 'Кто приходил?', sysadmin: 'Как техника?', chef: 'Что сегодня в меню?', cook: 'Как прошёл обед?', cleaner: 'Чисто в офисе?', guard: 'Кто сегодня опоздал?',
};
const Talk = {
  greet(w) {
    const s = w.step || {};
    if (s.sleep) return 'Хр-р... А?! Босс! Я не сплю, я обдумываю задачу!';
    if (s.slack && w.prop === 'phone') return 'Ой! Босс! Это... по работе. Честно.';
    if (s.carpet) return w.fear > 40 ? 'В-вызывали, босс?' : 'Вызывали, босс?';
    if (w.anim === 'smoke') return w.day.sneaked ? 'Кхм! Босс! А я тут... воздухом дышу.' : 'О, босс. Тоже на перекур?';
    if (s.lunch) return 'Босс! Приятного мне аппетита. Присаживайтесь.';
    if (w.fear > 60) return 'Д-да, босс? Я работаю, работаю!';
    if (w.has('suckup')) return 'Шеф! Вы сегодня прекрасно выглядите!';
    if (w.mood > 75) return gtext(w, pick(['О, босс! Рад вас видеть!|О, босс! Рада вас видеть!', 'Босс! Отличный день, правда?']));
    if (w.mood < 30) return pick(['Чего вам, босс?', 'Да. Слушаю.']);
    if (w.has('rebel')) return 'Ну? Чего надо, босс?';
    if (w.has('introvert')) return '...Здравствуйте.';
    return pick(['Здравствуйте, босс.', 'Да, босс?', 'Слушаю, босс.']);
  },
  topics(w) {
    const t = [{ id: 'how', t: 'Как дела?' }, { id: 'task', t: w.group || w.seat ? 'Что по задаче?' : 'Чем занят' + gw(w, '', 'а') + '?' }, { id: 'gossip', t: 'Что нового в офисе?' }, { id: 'life', t: 'Как жизнь вне работы?' }];
    t.push({ id: 'role', t: ROLE_TOPIC[w.role] || 'Чего не хватает для работы?' });
    t.push({ id: 'praise', t: 'Молодец, так держать' }, { id: 'scold', t: 'Мне не нравится, как ты работаешь' }, { id: 'bye', t: 'Ладно, работай' });
    return t;
  },
  bye(w) { return w.fear > 50 ? 'Д-да, босс. Уже бегу.' : w.mood > 65 ? 'Хорошего дня, босс!' : w.has('rebel') ? 'Ага.' : 'Хорошо, босс.'; },
  answer(w, id) {
    if (id === 'how') return Talk.how(w);
    if (id === 'task') return Talk.task(w);
    if (id === 'gossip') return Talk.gossip(w);
    if (id === 'life') return [pick(w.life.length ? w.life : HOBBIES)];
    if (id === 'role') return (Talk.role[w.role] || Talk.wish)(w);
    if (id === 'praise') { const r = Boss.praise(w); return [pick(['Спасибо, босс! Это приятно.', 'Стараюсь. Рад' + gw(w, '', 'а') + ', что заметили.', 'Ого. Запишу этот день в календарь.']), '(' + r + ')']; }
    if (id === 'scold') { const j = Boss.justified(w), r = Boss.scold(w); return [j ? pick(['Виноват' + gw(w, '', 'а') + ', босс. Исправлюсь.', 'Да, было дело. Больше не повторится.']) : pick(['За что?! Я же нормально работаю!', 'Это несправедливо, босс.']), '(' + r + ')']; }
    return ['...'];
  },
  how(w) {
    const m = w.mood;
    const line = m > 75 ? pick(['Отлично, босс! Сегодня прямо прёт.', 'Лучше не бывает.', 'Огонь! Всё получается.'])
      : m > 52 ? pick(['Нормально, работаем.', 'Потихоньку. Жаловаться грех.', 'В рабочем режиме.'])
      : m > 32 ? pick(['Так себе, если честно.', 'Бывало и лучше...', 'Держусь.'])
      : pick(['Честно? Хочется всё бросить.', 'Плохо. И вы знаете почему.', 'Не спрашивайте.']);
    const th = thoughts(w).filter(t => t.label !== 'Лёгкий характер' && t.label !== 'Понедельник' && t.label !== 'Пятница!').sort((a, b) => Math.abs(b.val) - Math.abs(a.val));
    const neg = th.find(t => t.val < 0), pos = th.find(t => t.val > 0);
    const out = [line];
    if (m <= 52 && neg) out.push('Главная беда: ' + neg.label.toLowerCase() + '.');
    else if (pos && m > 52) out.push('Особенно радует: ' + pos.label.toLowerCase() + '.' + (neg ? ' А вот ' + neg.label.toLowerCase() + ' — не очень.' : ''));
    else if (neg) out.push('Только вот ' + neg.label.toLowerCase() + '.');
    if (w.needs.energy < 25) out.push('И спать хочу так, что клавиатура кажется подушкой.');
    return out;
  },
  task(w) {
    if (G.broken.pc[w.id]) return ['Компьютер сломался. Сижу, жду сисадмина, считаю плитки на потолке.'];
    if (G.incident && w.dept === 'dev' && w.group !== 'pm') return ['Прод лежит! Починили примерно на ' + Math.round(G.incident.done / G.incident.need * 100) + '%.', 'Не до разговоров, босс.'];
    if (w.pendingReport) return ['«' + w.pendingReport.title + '» — готово. Несу вам отчёт.'];
    const t = w.task;
    if (t) {
      const pct = Math.round(t.done / t.need * 100), left = (t.need - t.done) / Math.max(0.3, efficiency(w, t)), toDl = t.deadline - T();
      const out = ['«' + t.title + '» для ' + t.client + ': готово на ' + pct + '%.'];
      const d = Math.floor(t.deadline / 1440) - G.day;
      const workLeft = Math.max(0, WORK_END - G.minute) + Math.max(0, d) * 480;
      out.push(left > workLeft * 0.8 ? 'К дедлайну, боюсь, не успею. Или снимайте с меня другое, или молитесь.' : left < 60 ? 'Осталось меньше часа работы.' : 'Ещё примерно ' + fmtDur(left) + ' чистой работы. Успеваю.');
      if (t.urgent) out.push('И да, я помню, что это срочно.');
      return out;
    }
    if (w.group && G.policies.autoAssign && G.tasks.some(t => t.group === w.group && t.status === 'backlog')) return ['Только что ' + gw(w, 'освободился', 'освободилась') + '. Сейчас возьму следующую задачу из очереди.'];
    if (w.group) return [G.policies.autoAssign ? 'Задач в очереди нет. Дайте что-нибудь, а то усну.' : 'Сижу без задачи. Вы же сами хотели назначать вручную.'];
    return ['Сейчас: ' + (w.label || 'жду указаний').toLowerCase() + '.'];
  },
  gossip(w) {
    if (w.has('introvert') && chance(0.5)) return ['Я за другими не слежу. У меня таблицы.'];
    const others = G.workers.filter(o => o !== w), facts = [];
    const sl = others.filter(o => o.day.slacked > 20).sort((a, b) => b.day.slacked - a.day.slacked)[0];
    if (sl) facts.push(sl.name + ' сегодня уже ' + Math.round(sl.day.slacked) + ' минут бездельничает. Но я вам этого не говорил' + gw(w, '', 'а') + '.');
    const sleeper = others.find(o => o.step && o.step.sleep);
    if (sleeper) facts.push('Прямо сейчас ' + sleeper.name + ' спит за столом. Сходите полюбуйтесь.');
    const sad = others.filter(o => o.mood < 34).sort((a, b) => a.mood - b.mood)[0];
    if (sad) facts.push(sad.name + ' ходит мрачнее тучи. Как бы заявление не ' + gw(sad, 'написал', 'написала') + '.');
    const kl = others.filter(o => o.day.mistakes >= 2).sort((a, b) => b.day.mistakes - a.day.mistakes)[0];
    if (kl) facts.push(kl.name + ' сегодня косячит раз за разом. Уже ' + kl.day.mistakes + ' ' + plural(kl.day.mistakes, 'раз', 'раза', 'раз') + '.');
    const late = others.filter(o => o.day.late > 5).sort((a, b) => b.day.late - a.day.late)[0];
    if (late) facts.push(late.name + ' ' + pa(late, 'опоздал') + ' на ' + late.day.late + ' минут. Охранник всё записал.');
    const sn = others.find(o => o.day.sneaked);
    if (sn) facts.push(sn.name + ' бегает курить, хотя вы запретили.');
    const lv = others.filter(o => o.loyalty < 25).sort((a, b) => a.loyalty - b.loyalty)[0];
    if (lv) facts.push('Между нами: ' + lv.name + ' ' + pa(lv, 'обновил') + ' резюме.');
    const hero = others.filter(o => o.seat && o.day.output > 120).sort((a, b) => b.day.output - a.day.output)[0];
    if (hero) facts.push(hero.name + ' пашет как трактор. Вот кому бы премию.');
    if (!facts.length) return [pick(['В бухгалтерии опять кто-то съел чужой йогурт.', 'Говорят, в соседнем офисе дают бесплатные обеды.', 'Кулер булькает как-то подозрительно.', 'Все гадают, кто паркуется на вашем месте.', 'Тихо всё. Даже скучно.'])];
    const a = pick(facts), rest = facts.filter(f => f !== a);
    return rest.length && chance(0.5) ? [a, 'И ещё. ' + pick(rest)] : [a];
  },
  wish(w) {
    const opts = [];
    if (!G.upgrades.chairs) opts.push('Спина отваливается. Нормальные кресла бы.');
    if (!G.upgrades.coffee2) opts.push('Наша кофемашина варит что-то между кофе и обидой.');
    if (!G.upgrades.server && w.dept === 'dev') opts.push('Сборка идёт вечность. Нужен новый сервер.');
    if (!G.upgrades.aircon) opts.push('Душно. Кондиционер бы.');
    if (!G.upgrades.plants) opts.push('Хоть бы цветок какой поставили. Серо.');
    if (!G.upgrades.kicker) opts.push('В нормальных офисах есть настольный футбол. Я просто говорю.');
    const neg = thoughts(w).filter(t => t.val < 0 && t.label !== 'Понедельник').sort((a, b) => a.val - b.val)[0];
    if (neg && chance(0.5)) return ['Мешает одно: ' + neg.label.toLowerCase() + '.'];
    return [opts.length ? pick(opts) : 'Всего хватает, босс. Даже странно.'];
  },
  role: {
    teamlead(w) {
      const act = G.tasks.filter(t => t.group === 'dev' && t.status === 'active'), back = G.tasks.filter(t => t.group === 'dev' && t.status === 'backlog'), bugs = act.reduce((s, t) => s + t.bugs, 0);
      const out = [G.incident ? 'Прод лежит, все чинят. Остальное подождёт.' : 'В работе ' + act.length + ' ' + plural(act.length, 'задача', 'задачи', 'задач') + ', в очереди ещё ' + back.length + '.'];
      out.push(bugs ? 'В коде чую ' + bugs + ' ' + plural(bugs, 'недоделку', 'недоделки', 'недоделок') + '. Проверяйте отчёты, прежде чем принимать.' : 'Код пока чистый. Стучу по дереву.');
      const weak = G.workers.filter(o => o.group === 'dev' && o.day.mistakes > 0).sort((a, b) => b.day.mistakes - a.day.mistakes)[0];
      if (weak && weak !== w) out.push('Больше всех сегодня ошибается ' + weak.name + '.');
      return out;
    },
    qa(w) {
      const ts = G.tasks.filter(t => t.group === 'dev' && (t.status === 'active' || t.status === 'review' || t.status === 'report')), bugs = ts.reduce((s, t) => s + t.bugs, 0);
      const worst = ts.filter(t => t.bugs).sort((a, b) => b.bugs - a.bugs)[0];
      return bugs ? ['Сейчас в задачах сидит ' + bugs + ' ' + plural(bugs, 'баг', 'бага', 'багов') + ', которых я ещё не ' + gw(w, 'поймал', 'поймала') + '.', worst ? 'Самая грязная задача: «' + worst.title + '».' : ''].filter(Boolean) : ['Багов не вижу. Значит, плохо ищу.'];
    },
    analyst(w) {
      const best = G.workers.filter(o => o.seat).sort((a, b) => b.day.output - a.day.output)[0];
      return ['Сегодня в кассу пришло ' + fmtMoney(G.today.income) + ', ушло ' + fmtMoney(G.today.expense) + '. Зарплаты спишутся вечером.', best && best.day.output > 20 ? 'Самый продуктивный сегодня: ' + best.name + '.' : 'День только начался, цифр мало.'];
    },
    pm(w) {
      const open = G.tasks.filter(t => t.status === 'active' || t.status === 'backlog'), today = open.filter(t => Math.floor(t.deadline / 1440) === G.day), free = open.filter(t => t.status === 'backlog').length;
      const out = [today.length ? 'Сегодня до 18:00 надо сдать ' + today.length + ' ' + plural(today.length, 'задачу', 'задачи', 'задач') + '.' : 'На сегодня дедлайнов нет. Редкий день.'];
      const risk = today.filter(t => (t.need - t.done) > Math.max(0, WORK_END - G.minute) * 1.1)[0];
      if (risk) out.push('Под угрозой «' + risk.title + '». Поставьте «срочно» или отдайте кому-то посильнее.');
      out.push('В очереди без исполнителя: ' + free + '.');
      return out;
    },
    saleshead(w) { return Talk.role.sales(w); },
    sales(w) {
      const leads = G.tasks.filter(t => t.group === 'sales' && (t.status === 'active' || t.status === 'backlog')).length;
      return ['Сегодня было ' + G.today.visitors + ' ' + plural(G.today.visitors, 'клиент', 'клиента', 'клиентов') + ' в офисе, закрыто сделок: ' + G.today.deals + '.', 'В работе ' + leads + ' ' + plural(leads, 'лид', 'лида', 'лидов') + '. Репутация ' + Math.round(G.rep) + ': ' + (G.rep > 65 ? 'клиенты идут сами.' : G.rep > 40 ? 'продаём, но с боем.' : 'нас уже знают. К сожалению.')];
    },
    support(w) {
      const n = Math.ceil(G.tickets);
      return ['В очереди ' + n + ' ' + plural(n, 'тикет', 'тикета', 'тикетов') + '. ' + (n > 30 ? 'Мы тонем, босс!' : n > 12 ? 'Разгребаем.' : 'Тишина и покой.'), G.today.complaints ? 'Жалоб сегодня: ' + G.today.complaints + '. Клиенты находят косяки в принятой работе.' : 'Серьёзных жалоб сегодня не было.'];
    },
    chiefacc(w) {
      const burn = Math.round(G.workers.reduce((s, o) => s + o.salary / 22, 0)) + 450, run = G.money / burn;
      return ['Каждый день офис съедает около ' + fmtMoney(burn) + ': зарплаты и аренда.', G.money < 0 ? 'Мы в минусе. Ещё немного — и банкротство.' : 'Денег в кассе хватит на ' + Math.floor(run) + ' ' + plural(Math.floor(run), 'день', 'дня', 'дней') + ', если ничего не заработаем.'];
    },
    accountant(w) { return Talk.role.chiefacc(w); },
    hr(w) {
      const all = G.workers, avg = Math.round(all.reduce((s, o) => s + o.mood, 0) / all.length), sad = all.filter(o => o !== w).sort((a, b) => a.mood - b.mood).slice(0, 2), risk = all.filter(o => o.mood < 30 && o.loyalty < 35);
      const out = ['Среднее настроение — ' + avg + ' из 100. ' + (avg > 65 ? 'Коллектив доволен.' : avg > 45 ? 'Терпимо.' : 'Атмосфера тяжёлая.')];
      if (sad.length && sad[0].mood < 50) out.push('Хуже всех сейчас: ' + sad.filter(o => o.mood < 50).map(o => o.name).join(' и ') + '.');
      out.push(risk.length ? 'Могут уйти: ' + risk.map(o => o.first).join(', ') + '. Премия или разговор по душам помогли бы.' : 'Увольняться пока никто не собирается.');
      return out;
    },
    lawyer(w) {
      const n = G.decisions.filter(d => d.state === 'new').length;
      return [n ? 'У вас во входящих ' + n + ' ' + plural(n, 'нерешённый вопрос', 'нерешённых вопроса', 'нерешённых вопросов') + '. Чем дольше лежат, тем дороже.' : 'С бумагами порядок. Насколько это вообще возможно.', G.today.complaints ? 'Сегодня были возвраты клиентам. Проверяйте отчёты перед приёмкой.' : 'Претензий сегодня не поступало.'];
    },
    office(w) {
      const br = [G.broken.printer && 'принтер', G.broken.coffee && 'кофемашина', G.broken.wc && 'туалет'].filter(Boolean);
      return ['Кофе осталось чашек на ' + G.beans + '. ' + (G.beans < 10 ? 'Сейчас досыплю.' : 'Хватит.'), br.length ? 'Сломано: ' + br.join(', ') + '. Ждём, пока починят.' : 'Всё работает, канцелярии хватает.', G.dirt.length > 11 ? 'И грязновато у нас. Уборщики не успевают.' : 'В офисе чисто.'];
    },
    reception(w) { return ['Сегодня ' + pa(w, 'записал') + ' посетителей: ' + G.today.visitors + '.', G.decisions.some(d => d.state === 'new') ? 'И у вас во «Входящих» лежит почта. Я ' + pa(w, 'приносил') + '.' : 'Почты для вас пока нет.']; },
    sysadmin(w) {
      const pcs = Object.keys(G.broken.pc).map(id => byId(+id)).filter(Boolean).map(o => o.first), br = [G.broken.printer && 'принтер', G.broken.coffee && 'кофемашина'].filter(Boolean);
      if (!pcs.length && !br.length) return ['Всё работает. Не трогайте — и будет работать дальше.', G.upgrades.server ? 'Новый сервер — песня. Спасибо.' : 'Сервер старше джуна. Купите новый, пока этот не умер.'];
      return ['Сломано: ' + br.concat(pcs.map(n => 'компьютер (' + n + ')')).join(', ') + '.', 'Чиню по очереди. Я один, а их много.'];
    },
    chef(w) {
      const K = G.kitchen;
      return ['Сегодня: ' + K.menu.join(', ').toLowerCase() + '.', K.ready ? (K.quality >= 72 ? 'Получилось божественно. Сам бы ел и ел.' : K.quality <= 42 ? 'Вышло... съедобно. С таким оборудованием чудес не ждите.' : 'Вышло достойно.') : 'Будет готово, когда будет готово. Примерно ' + Math.round(K.progress) + '%.', G.upgrades.stove ? '' : 'А плиту мне всё-таки купите.'].filter(Boolean);
    },
    cook(w) { const K = G.kitchen; return [K.ready ? 'Накормили уже ' + K.served + ' ' + plural(K.served, 'человека', 'человек', 'человек') + '.' : 'Ещё готовим. Раздача откроется ближе к полудню.', Q.canteen.m.length > 3 ? 'Очередь видите? Некогда болтать!' : 'Берут в основном второе. Суп недооценён.']; },
    cleaner(w) {
      const n = G.dirt.length, by = {}; for (const d of G.dirt) { const r = World.roomAt(d.x, d.z); if (r) by[r.name] = (by[r.name] || 0) + 1; }
      const worst = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
      return [n > 15 ? 'Грязи — ' + n + ' ' + plural(n, 'пятно', 'пятна', 'пятен') + '. Не успеваем, босс.' : n > 4 ? 'Есть ' + n + ' ' + plural(n, 'пятно', 'пятна', 'пятен') + ', убираем.' : 'Чисто. Хоть с пола ешь.', worst ? 'Больше всего свинячат тут: ' + worst.toLowerCase() + '.' : 'Только кофе пусть носят аккуратнее.'];
    },
    guard(w) {
      const late = G.today.late.map(byId).filter(Boolean), sn = G.workers.filter(o => o.day.sneaked);
      const out = [late.length ? 'Опоздали: ' + late.map(o => o.first + ' (+' + o.day.late + ' мин)').join(', ') + '.' : 'Сегодня все пришли вовремя. Сам удивлён.'];
      if (sn.length) out.push('На перекур вопреки запрету бегали: ' + sn.map(o => o.first).join(', ') + '.');
      const sl = G.workers.filter(o => o.step && o.step.sleep).map(o => o.first);
      if (sl.length) out.push('Прямо сейчас спят: ' + sl.join(', ') + '. Разбудить?');
      return out;
    },
  },
};
