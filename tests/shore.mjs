// Finds a lake and photographs its shoreline.
export default async ({ page, shot, sleep, url, log }) => {
  await page.goto(url);
  await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 });
  const r = await page.evaluate((z) => {
    const g = window.__game; g.newGame({ mode: 'sp', seed: +(z.seed), diff: 'easy' }); g.hold(true); g.reveal(true);
    const W = g.W; let sx = 0, sy = 0, n = 0; for (let i = 0; i < 4096; i++) if (W.tiles[i] === Sim.WATER) { sx += i % 64; sy += (i / 64) | 0; n++; }
    // first lake: take the water tile closest to the mean of the first cluster
    let fi = -1; for (let i = 0; i < 4096; i++) if (W.tiles[i] === Sim.WATER) { fi = i; break; }
    const x = (fi % 64) * 32 + 64, y = ((fi / 64) | 0) * 32 + 64; g.R.view.zoom = z.zoom; g.centerOn(x, y); return { n };
  }, { zoom: +(process.env.ZOOM || 2.2), seed: process.env.SEED || 2024 });
  log('water tiles', r.n);
  await sleep(2500); await shot('/tmp/eh/shore.png');
};
