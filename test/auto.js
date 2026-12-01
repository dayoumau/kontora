/* Autoplay harness for balance and crash testing. Load it in the page console:
   await import('/test/auto.js')  — then  __auto(20, { pick: 0, hire: [...], move: true })
   Each row: day profit income money rep mood staff weekVerdict events weather away stage */
window.__auto = function (days, opts) {
  opts = opts || {};
  const { G, Sim, UI } = window.__game; const out = []; let err = null;
  const stuck = new Map();
  try {
    for (let d = 0; d < days && !G.over; d++) {
      let guard = 0; G.paused = false;
      while (!G.summary || G.summary.day !== G.day) {
        Sim.step(0.25); guard++;
        if (guard % 40 === 0) {
          for (const dec of G.decisions) if (dec.state === 'new') resolveDecision(dec, opts.pick != null ? Math.min(opts.pick, dec.opts.length - 1) : Math.floor(Math.random() * dec.opts.length));
          for (const r of G.reports.slice()) {
            if (opts.check && r.state === 'new' && r.task.reward > 300) checkReport(r, true);
            else if (r.state === 'checked' && r.found) reworkReport(r);
            else if (r.state === 'new' || r.state === 'checked') acceptReport(r);
          }
          if (opts.hire) {
            const role = opts.hire.find(r => !canHire(r) && (staff(r).length < ((opts.max && opts.max[r]) || 1)));
            if (role && G.money > 2500) { const v = openVacancy(role); if (typeof v !== 'string') { genCandidates(v); hire(v, 0); } }
          }
          if (opts.chaos) {
            const w = G.workers[Math.floor(Math.random() * G.workers.length)], a = ['praise', 'scold', 'bonus', 'fine', 'raise', 'summon', 'dismiss', 'dayoff', 'vacation', 'remote', 'course', 'promote'][Math.floor(Math.random() * 12)];
            if (w && Math.random() < 0.3) Boss[a](w);
            if (Math.random() < 0.02 && G.workers.length > 3) Boss.fire(G.workers[Math.floor(Math.random() * G.workers.length)]);
            if (Math.random() < 0.05) [orderPizza, bossMeeting, bossRant, shortDay, adCampaign][Math.floor(Math.random() * 5)]();
          }
          // stuck detector: same step and position for 80 game minutes while walking or queueing
          for (const w of G.workers) {
            if (w.state !== 'in' || !w.step || w.step.k === 'do') { stuck.delete(w.id); continue; }
            const key = w.step.k + ':' + w.x.toFixed(1) + ':' + w.z.toFixed(1), s = stuck.get(w.id);
            if (s && s.key === key) { if (G.minute - s.m > 80 && !s.rep) { s.rep = true; out.push('STUCK ' + w.first + ' ' + w.label + ' @' + key + ' d' + G.day); } } else stuck.set(w.id, { key, m: G.minute });
          }
          for (const w of G.workers) if (!isFinite(w.x) || !isFinite(w.mood) || !isFinite(w.needs.energy)) { err = 'NaN in ' + w.name; }
          if (!isFinite(G.money) || !isFinite(G.rep)) err = 'NaN money/rep';
        }
        if (err) break;
        if (guard > 6000) { err = 'day did not end d=' + G.day + ' m=' + G.minute + ' in=' + G.workers.filter(w => w.state === 'in').map(w => w.first + ':' + w.label).join(','); break; }
      }
      if (err) break;
      const s = G.summary;
      out.push([s.day, Math.round(s.profit), Math.round(s.income), Math.round(s.money), Math.round(s.rep), s.mood, G.workers.length, s.week ? (s.week.met ? 'MET' : 'FAIL') + ' ' + Math.round(s.week.profit) + '/' + s.week.target : '-', G.events.map(e => e.key).join(',') || '-', G.weather[0], G.workers.filter(w => w.away).length, G.stage].join(' '));
      if (opts.night) for (let i = 0; i < 200; i++) Sim.night(0.25);
      UI.closeModal(); if (G.over) break;
      if (opts.force && opts.force[G.day] != null) { G.moveTo = opts.force[G.day]; G.money += 0; }
      else if (opts.move && G.moveTo == null && STAGE_INFO[G.stage + 1] && G.money > STAGE_INFO[G.stage + 1].price + 2000 && G.rep >= STAGE_INFO[G.stage + 1].rep) orderMove();
      nextDay();
    }
  } catch (e) { err = e.stack.slice(0, 900); }
  return { err, over: G.over && G.overWhy, stage: G.stage, strikes: G.strikes, tickets: Math.round(G.tickets), rival: Math.round(G.rival.power), proj: G.stats.projects, grown: G.stats.grown, out };
};
