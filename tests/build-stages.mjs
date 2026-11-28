// Places several buildings at different stages of construction and photographs them.
export default async ({ page, shot, sleep, url, log }) => {
  await page.goto(url);
  await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 });
  await page.evaluate(() => {
    const g = window.__game; g.newGame({ mode: 'sp', seed: 777, diff: 'easy' }); g.hold(true); g.reveal(true);
    const W = g.W, P = W.players[0]; P.res = [5000, 5000, 5000];
    const tc = [...W.ents.values()].find(e => !e.u && e.k === 'tc' && e.o === 0);
    const v = [...W.ents.values()].find(e => e.u && e.o === 0);
    const want = [['house', .1], ['house', .38], ['house', .72], ['barracks', .45], ['barracks', .8], ['tower', .5], ['store', .62], ['range', .3]];
    const placed = [];
    for (const [k, prog] of want) {
      let done = false;
      for (let r = 4; r < 16 && !done; r++) for (let dy = -r; dy <= r && !done; dy++) for (let dx = -r; dx <= r && !done; dx++) {
        const x = tc.tx + 1 + dx, y = tc.ty + 1 + dy, d = Sim.BD[k];
        let ok = Sim.canPlace(W, k, x - 1, y - 1) && Sim.canPlace(W, k, x, y) && Sim.canPlace(W, k, x + 1, y + 1);
        if (ok) { g.issue({ c: 'build', k, ids: [v.id], tx: x, ty: y }); const b = [...W.ents.values()].find(e => !e.u && e.k === k && e.tx === x && e.ty === y); if (b) { b.prog = prog; placed.push(b); } done = true; }
      }
    }
    for (const e of W.ents.values()) if (e.u) e.st = 'idle';
    const cx = placed.reduce((a, b) => a + b.x, 0) / placed.length, cy = placed.reduce((a, b) => a + b.y, 0) / placed.length;
    g.R.view.zoom = 1.45; g.centerOn(cx, cy);
  });
  await sleep(2500);
  await shot('/tmp/eh/stages.png');
};
