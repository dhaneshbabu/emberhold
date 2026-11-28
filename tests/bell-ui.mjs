// Town bell through the real interface: select the TC, press B, check shelter + HUD, then all clear.
export default async ({ page, shot, sleep, url, log }) => {
  await page.goto(url);
  await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 });
  await page.evaluate(() => { window.__game.newGame({ mode: 'sp', seed: 4242, diff: 'easy' }); });
  await sleep(500);
  // put the villagers on wood, let them work
  await page.evaluate(() => {
    const g = window.__game, W = g.W; const vils = [...W.ents.values()].filter(e => e.u && e.o === 0);
    const tc = [...W.ents.values()].find(e => !e.u && e.k === 'tc' && e.o === 0);
    let best = null, bd = 1e9; for (let i = 0; i < 4096; i++) if (W.tiles[i] === Sim.TREE) { const x = i % 64, y = (i / 64) | 0, d = Math.hypot(x - tc.tx, y - tc.ty); if (d < bd) { bd = d; best = [x, y]; } }
    g.issue({ c: 'gather', ids: vils.map(v => v.id), tx: best[0], ty: best[1] });
    for (let i = 0; i < 20 * 15; i++) Sim.step(W);
    g.centerOn(tc.x, tc.y);
  });
  await sleep(800);
  await page.keyboard.press('h');           // select TC
  await sleep(400);
  await page.keyboard.press('b');           // ring the bell
  await page.evaluate(() => { const W = window.__game.W; for (let i = 0; i < 20 * 20; i++) Sim.step(W); });
  await sleep(1200);
  const st = await page.evaluate(() => { const W = window.__game.W, tc = [...W.ents.values()].find(e => !e.u && e.k === 'tc' && e.o === 0); return { inside: tc.gar.length, bell: W.players[0].bell, btn: !document.getElementById('bBell').hidden, info: document.getElementById('info').innerText.replace(/\s+/g, ' ').slice(0, 160), slots: [...document.querySelectorAll('#cmds .cb')].map(b => b.getAttribute('aria-label')).filter(Boolean) }; });
  log('after bell', JSON.stringify(st));
  await shot('/tmp/eh/bell.png');
  await page.keyboard.press('b');           // all clear
  await page.evaluate(() => { const W = window.__game.W; for (let i = 0; i < 20 * 2; i++) Sim.step(W); });
  await sleep(600);
  const st2 = await page.evaluate(() => { const W = window.__game.W; return { bell: W.players[0].bell, states: [...W.ents.values()].filter(e => e.u && e.o === 0).map(e => e.st + e.gr), btn: !document.getElementById('bBell').hidden }; });
  log('after clear', JSON.stringify(st2));
};
