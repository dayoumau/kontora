/* ================= MAIN ================= */
/* mode: 'new' (a fresh game in the small office), 'mini' (the training branch), 'attract' (the title-screen demo: the full HQ), 'load' (continue from the save) */
function resetGame(mode, save) {
  for (const w of G.workers.concat(G.npcs, G.gone)) { R.removeChar(w.char); w.char = null; }
  if (G.boss) R.removeChar(G.boss.char);
  for (const id in G.upgrades) R.setUpgrade(id, false);
  Object.assign(G, freshState());
  G.attract = mode === 'attract'; G.moveTo = null; G.stageWeek = null; G.partyOn = false;
  G.stage = mode === 'attract' ? 2 : mode === 'load' ? save.G.stage : 0;
  World.load(mode === 'mini' ? 'mini' : STAGE_INFO[G.stage].layout); R.rebuild(); rebindQ();
  G.tutorial = !!World.meta.mini;
  if (G.attract) { G.money = 50000; G.rep = 55; }
  if (mode === 'load') {
    Save.apply(save); G.today = newToday(); G.boss = mkBoss();
    if (G.moveTo != null) doMove();
    startDay();
    logEv('Игра загружена: день ' + (G.day + 1) + ', ' + STAGE_INFO[G.stage].name.toLowerCase() + '.', 'info', null, true);
  } else initGame();
}
(function boot() {
  const canvas = document.getElementById('gl');
  try { R.init(canvas); }
  catch (err) {
    document.getElementById('titleMsg').textContent = 'Не получилось запустить 3D-графику (WebGL). Открой страницу в свежем Chrome, Edge или Firefox.';
    document.querySelectorAll('#title .tbtns button').forEach(b => { b.hidden = true; }); console.error(err); return;
  }
  resetGame('attract');
  UI.init();
  // attract mode behind the title screen: a living office around 10:40
  const demo = () => { G.paused = false; Sim.fast(130); G.paused = false; };
  demo();
  let last = performance.now(), lastDraw = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    // Frame limiter. Nothing here needs more than 60 fps, and a paused game or the title screen is fine at 30:
    // without a cap a 144-240 Hz monitor made the video card render several times more frames than anyone could see.
    const calm = !G.started || G.paused || UI.blocked, cap = Math.min(R.fpsCap || 999, calm ? 30 : 999);
    if (cap < 999 && now - lastDraw < 1000 / cap - 2.5) return;
    lastDraw = now;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    let simDt = 0;
    if (!G.started) { simDt = dt * 0.8; G.paused = false; Sim.tick(simDt); if (G.minute > 16.5 * 60 || G.summary) { G.summary = null; resetGame('attract'); demo(); } }
    else if (G.night) { simDt = dt * 1.4; Sim.night(simDt); }
    else if (!G.paused && !UI.blocked && !UI.talking) { simDt = dt * G.speed; Sim.tick(simDt); }
    R.frame(dt, Math.min(simDt, dt * 3), G.workers.concat(G.npcs, G.boss ? [G.boss] : []), G.selected, UI.hover);
    UI.frame(dt);
  }
  requestAnimationFrame(loop);
  window.addEventListener('resize', () => R.resize());
  window.__game = { G, World, R, Sim, UI, Boss, S, Q, Tutorial, Save };
})();
