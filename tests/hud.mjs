// Interface portraits: select an idle villager, then a knight.
export default async ({ page, shot, sleep, url, log }) => {
  await page.goto(url);
  await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 });
  await page.evaluate(() => { const g = window.__game; g.newGame({ mode: 'sp', seed: 99, diff: 'easy' }); });
  await sleep(800); await page.keyboard.press('.'); await sleep(900);
  await shot('/tmp/eh/hud-vil.png', { x: 0, y: 700, width: 1440, height: 200 });
  await page.evaluate(() => { const g = window.__game, W = g.W; g.hold(true); const v = [...W.ents.values()].find(e => e.u && e.o === 0); const k = { id: 77001, k: 'cav', o: 0, u: 1, x: v.x + 40, y: v.y + 40, px: v.x + 40, py: v.y + 40, hp: 120, st: 'idle', act: 1, face: Math.PI / 4 + 1.2, gar: 0, carry: 0, ct: 0 }; W.ents.set(k.id, k); g.R.view.zoom = 7; g.centerOn(k.x, k.y); window.__k = k; setInterval(() => { k.px = k.x; k.py = k.y; }, 16); });
  await sleep(1800); await shot('/tmp/eh/knight.png', { x: 420, y: 120, width: 600, height: 520 });
};
