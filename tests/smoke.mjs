// Loads the page, waits for boot, starts a single-player game, fast-forwards and takes screenshots.
export default async ({ page, shot, sleep, url, log }) => {
  await page.goto(url);
  await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 });
  await sleep(1500);
  await shot('/tmp/eh/menu.png');
  const info = await page.evaluate(() => {
    const g = window.__game; g.newGame({ mode: 'sp', seed: 12345, diff: 'normal' });
    const W = g.W; for (let i = 0; i < 20 * 60 * 6; i++) Sim.step(W);
    W.events.length = 0; W.tchg.length = 0;
    let tc = null; for (const e of W.ents.values()) if (!e.u && e.k === 'tc' && e.o === 0) tc = e;
    g.centerOn(tc.x, tc.y);
    const n = { u: 0, b: 0 }; for (const e of W.ents.values()) e.u ? n.u++ : n.b++;
    return { tick: W.tick, units: n.u, blds: n.b, res: W.players[0].res };
  });
  log('state', JSON.stringify(info));
  await sleep(2500);
  await shot('/tmp/eh/game.png');
};
