// Stances, queued orders and the saved game through the real interface: keys, Shift + right-click, Shift-placed buildings, reload, Continue.
export default async ({ page, shot, sleep, url, log }) => {
  const res = []; const ok = (c, m) => { res.push(c); log((c ? 'PASS ' : 'FAIL ') + m); };
  const boot = () => page.waitForFunction(() => window.__booted === 1, null, { timeout: 90000 });
  const adv = n => page.evaluate(n => window.__game.advance(n), n);
  await page.goto(url); await boot(); await page.evaluate(() => { localStorage.removeItem('emberhold.save'); }); await page.reload(); await boot(); await sleep(800);
  ok(await page.evaluate(() => document.getElementById('bCont').hidden), 'no saved game: no Continue button');
  await page.evaluate(() => { document.querySelector('[data-map="grass"]').click(); document.querySelector('[data-diff="easy"]').click(); document.getElementById('bPlay').click(); });
  await page.waitForFunction(() => window.__game.mode === 'sp'); await page.evaluate(() => window.__game.hold(true)); await sleep(1200);
  // two spearmen in open ground near the town
  const at = await page.evaluate(() => {
    const g = window.__game, W = g.W, tc = [...W.ents.values()].find(e => e.k === 'tc' && e.o === 0); W.players[0].res = [2000, 2000, 2000];
    const s = Math.sign(1024 - tc.x), t = Math.sign(1024 - tc.y); let best = null;
    for (let r = 4; r < 9 && !best; r++) for (const [a, b] of [[s, t], [s, 0], [0, t], [-s, t], [s, -t]]) { const x = tc.tx + 1 + a * r, y = tc.ty + 1 + b * r; let free = true; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (!Sim.canPlace(W, 'tower', x + i, y + j)) free = false; if (free) { best = [x, y]; break; } }
    const x = best[0] * 32 + 16, y = best[1] * 32 + 16; const ids = [0, 1].map(i => Sim._addUnit(W, 'spear', 0, x + i * 18, y).id); g.advance(5); g.centerOn(x, y); return { x, y, ids };
  }); await sleep(700);
  const scr = (x, y) => page.evaluate(([x, y]) => { const p = window.__game.R.toScreen(x, y, 0); return [p.x, p.y]; }, [x, y]);
  const [ax, ay] = await scr(at.x, at.y), [bx, by] = await scr(at.x + 18, at.y);
  await page.mouse.move(Math.min(ax, bx) - 25, Math.min(ay, by) - 45); await page.mouse.down(); await page.mouse.move(Math.max(ax, bx) + 25, Math.max(ay, by) + 15, { steps: 4 }); await page.mouse.up(); await sleep(500);
  const cmds = () => page.evaluate(() => [...document.querySelectorAll('#cmds .cb')].filter(b => b.getAttribute('aria-label')).map(b => (b.classList.contains('on') ? '*' : '') + b.querySelector('kbd').textContent + ' ' + b.getAttribute('aria-label')).join(', '));
  let c = await cmds(); ok(/\*A Aggressive/.test(c) && /S Stand Ground/.test(c) && /D Defensive/.test(c), 'soldiers show three stances, Aggressive on: ' + c);
  await page.keyboard.press('d'); await sleep(400); c = await cmds();
  ok(/\*D Defensive/.test(c) && await page.evaluate(ids => ids.every(i => window.__game.W.ents.get(i).stn === 1), at.ids), 'D sets Defensive on both');
  // Shift + right-click three spots
  await page.keyboard.down('Shift');
  for (const [dx, dy] of [[80, 0], [80, 80], [0, 80]]) { const p = await scr(at.x + dx, at.y + dy); await page.mouse.click(p[0], p[1], { button: 'right' }); await sleep(150); }
  await page.keyboard.up('Shift');
  const q = await page.evaluate(ids => ids.map(i => { const e = window.__game.W.ents.get(i); return e.st + '+' + (e.oq ? e.oq.length : 0); }).join(), at.ids); ok(q === 'move+2,move+2', 'Shift + right-click queues: ' + q);
  await sleep(600); await shot('/tmp/eh/queue.png');
  await adv(20 * 9); const end = await page.evaluate(([ids, x, y]) => ids.map(i => { const e = window.__game.W.ents.get(i); return Math.hypot(e.x - x, e.y - y); }), [at.ids, at.x, at.y + 80]); ok(end.every(d => d < 30), 'they end at the last stop');
  // villager: Shift-place two houses, then finish with a plain click on a third; all three are built in order
  await page.evaluate(() => { const g = window.__game; const v = [...g.W.ents.values()].find(e => e.k === 'vil' && e.o === 0); g.issue({ c: 'stop', ids: [v.id] }); }); await page.keyboard.press('.'); await sleep(500);
  await page.evaluate(([x, y]) => window.__game.centerOn(x, y), [at.x, at.y]); await sleep(500);
  await page.keyboard.press('q'); await sleep(200); const spots = [[-64, -64], [0, -64], [64, -64]];
  for (let i = 0; i < 3; i++) { const p = await scr(at.x - 16 + spots[i][0], at.y - 16 + spots[i][1]); if (i < 2) await page.keyboard.down('Shift'); else await page.keyboard.up('Shift'); await page.mouse.move(p[0], p[1]); await sleep(150); await page.mouse.down(); await page.mouse.up(); await sleep(150); }
  const hs = await page.evaluate(() => { const W = window.__game.W, v = [...W.ents.values()].find(e => e.k === 'vil' && e.o === 0 && e.st === 'build'); return { n: [...W.ents.values()].filter(e => e.k === 'house' && e.o === 0).length, q: v ? (v.oq || []).length : -1 }; });
  ok(hs.n === 3 && hs.q === 2, 'three houses laid out, the first under way and two queued (' + JSON.stringify(hs) + ')'); await sleep(400); await shot('/tmp/eh/queue-build.png');
  // the saved game: reload in the middle, Continue, same world, paused
  await adv(20 * 12); const before = await page.evaluate(() => { const g = window.__game; return { snap: JSON.stringify(Sim.snapshot(g.W)), tick: g.W.tick, view: g.state().view }; });
  await page.reload(); await boot(); await sleep(1000);
  const label = await page.evaluate(() => document.getElementById('bCont').hidden ? '' : document.getElementById('bCont').innerText.replace(/\s+/g, ' ')); ok(/Continue your game Easy on Grassland · \d+:\d\d played · saved just now/.test(label), 'after a reload the menu offers "' + label + '"');
  await shot('/tmp/eh/menu-continue.png');
  await page.evaluate(() => { window.__game.hold(true); document.getElementById('bCont').click(); }); await sleep(1500);
  const after = await page.evaluate(() => { const g = window.__game; return { mode: g.mode, snap: JSON.stringify(Sim.snapshot(g.W)), tick: g.W.tick, view: g.state().view, paused: !document.getElementById('pause').hidden, btn: document.getElementById('bPause').textContent, seen: [...g.vis].filter(Boolean).length }; });
  ok(after.mode === 'sp' && after.snap === before.snap && after.tick === before.tick, 'Continue brings back exactly the same world (tick ' + after.tick + ')');
  ok(after.paused && after.btn === 'Resume' && Math.hypot(after.view.x - before.view.x, after.view.z - before.view.z) < 2 && after.seen > 50, 'paused, with the same view'); await shot('/tmp/eh/continued.png');
  await page.keyboard.press('p'); await page.evaluate(() => window.__game.hold(false)); await page.waitForFunction(t => window.__game.W.tick > t + 10, after.tick, { timeout: 30000 }); ok(true, 'P resumes it');
  // leaving keeps it; losing or winning removes it; a broken save is dropped with a note
  await page.evaluate(() => { const b = document.getElementById('bQuit'); b.click(); b.click(); }); await sleep(800); ok(await page.evaluate(() => window.__game.mode === 'demo' && !document.getElementById('bCont').hidden), 'leaving the game keeps it');
  await page.evaluate(() => document.getElementById('bCont').click()); await sleep(1000); await page.evaluate(() => { const g = window.__game; g.W.winner = 0; g.advance(1); }); await sleep(400);
  ok(await page.evaluate(() => localStorage.getItem('emberhold.save') === null && !document.getElementById('end').hidden), 'a finished game is no longer offered');
  await page.evaluate(() => document.getElementById('bAgain').click()); await sleep(600); ok(await page.evaluate(() => document.getElementById('bCont').hidden), 'the menu is back without Continue');
  await page.evaluate(() => localStorage.setItem('emberhold.save', JSON.stringify({ info: { tick: 500, map: 'grass', diff: 'easy', at: Date.now() }, world: { f: 1 } }))); await page.reload(); await boot(); await sleep(500);
  await page.evaluate(() => document.getElementById('bCont').click()); await sleep(500); ok(await page.evaluate(() => window.__game.mode === 'demo' && !document.getElementById('saveNote').hidden && localStorage.getItem('emberhold.save') === null), 'a broken save is removed with a note');
  log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
};
