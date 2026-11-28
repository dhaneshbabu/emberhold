// A real AI-vs-AI economy a few minutes in, viewed at normal play zoom. MIN=minutes ZOOM=zoom SIDE=0|1 FOCUS=tc|army|wood|farm
export default async ({ page, shot, sleep, url, log }) => {
  await page.goto(url);
  await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 });
  const MIN = +(process.env.MIN || 7), ZOOM = +(process.env.ZOOM || 1.7), SIDE = +(process.env.SIDE || 0), FOCUS = process.env.FOCUS || 'tc', SEED = +(process.env.SEED || 2024);
  const info = await page.evaluate(([MIN, SIDE, FOCUS, SEED]) => {
    const g = window.__game; g.newGame({ mode: 'sp', seed: SEED, diff: 'normal' });
    const W = g.W; W.ais.push(Object.assign({}, W.ais[0], { p: 0, mode: 0, wave: 0 })); W.players[0].gm = W.players[1].gm;
    for (let i = 0; i < MIN * 60 * 20; i++) { Sim.step(W); W.events.length = 0; for (const c of W.tchg) g.R.tile(c[0], c[1]); W.tchg.length = 0; }
    g.reveal(true);
    const mine = [...W.ents.values()].filter(e => e.o === SIDE);
    let f = mine.find(e => !e.u && e.k === 'tc');
    if (FOCUS === 'army') { const a = mine.filter(e => e.u && e.k !== 'vil'); if (a.length) f = a[0]; }
    if (FOCUS === 'wood') { const a = mine.filter(e => e.u && e.k === 'vil' && e.ct === 1 && e.act === 3); if (a.length) f = a[0]; }
    if (FOCUS === 'farm') { const a = mine.filter(e => !e.u && e.k === 'farm'); if (a.length) f = a[0]; }
    if (FOCUS === 'build') { const a = mine.filter(e => !e.u && !e.done); if (a.length) f = a[0]; }
    g.centerOn(f.x, f.y);
    const n = {}; for (const e of mine) n[e.k] = (n[e.k] || 0) + 1; return n;
  }, [MIN, SIDE, FOCUS, SEED]);
  await page.evaluate(z => { window.__game.R.view.zoom = z; }, ZOOM);
  log('side', SIDE, JSON.stringify(info));
  await sleep(2500);
  await shot(process.env.OUT || '/tmp/eh/scene.png');
};
