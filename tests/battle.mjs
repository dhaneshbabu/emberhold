// Two small armies meet on open ground: fighting poses, deaths, corpses fading to bones.
export default async ({ page, shot, sleep, url, log }) => {
  await page.goto(url);
  await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 });
  await page.evaluate(() => {
    const g = window.__game; g.newGame({ mode: 'sp', seed: 777, diff: 'easy' }); g.reveal(true);
    const W = g.W; W.ais.length = 0; const TS = Sim.TS;
    let cx = 32, cy = 32, best = -1;
    for (let y = 16; y < 48; y++) for (let x = 16; x < 48; x++) { let n = 0; for (let j = -4; j <= 4; j++) for (let i = -6; i <= 6; i++) if (W.tiles[(y + j) * 64 + x + i] === 0) n++; if (n > best) { best = n; cx = x; cy = y; } }
    const X = cx * TS, Y = cy * TS; let nid = 50000;
    const add = (k, o, x, y) => { const e = { id: nid++, k, o, u: 1, x, y, px: x, py: y, hp: Sim.UD[k].hp, st: 'idle', act: 0, face: o ? Math.PI : 0, cd: 0, carry: 0, ct: 0, gr: -1, gx: 0, gy: 0, gb: 0, tgt: 0, path: null, pi: 0, gk: null, rp: 0, rpc: 0, part: false, bd: 0, bt: 0, am: null, dx: 0, dy: 0, anch: false, hit: -999, gs: 0, gar: 0, prev: null }; W.ents.set(e.id, e); W.players[o].pop++; return e; };
    const a = [], b = [];
    const mix = ['sword', 'sword', 'spear', 'archer', 'archer', 'cav', 'spear', 'sword'];
    mix.forEach((k, i) => { a.push(add(k, 0, X - 3.5 * TS + (i % 2) * 20, Y - 60 + i * 16)); b.push(add(mix[(i + 3) % 8], 1, X + 3.5 * TS - (i % 2) * 20, Y - 60 + i * 16)); });
    g.issue({ c: 'amove', ids: a.map(e => e.id), x: X + 3 * TS, y: Y });
    Sim.cmd(W, 1, { c: 'amove', ids: b.map(e => e.id), x: X - 3 * TS, y: Y });
    g.R.view.zoom = 2.3; g.centerOn(X, Y); window.__bx = [X, Y];
  });
  const adv = n => page.evaluate(n => window.__game.advance(n), n);
  await adv(20 * 9); await sleep(1200); await shot('/tmp/eh/battle1.png');
  await adv(20 * 6); await sleep(1500); await shot('/tmp/eh/battle2.png');
  await page.evaluate(() => { window.__game.hold(true); window.__game.R._dbg.DBG.ff = 12; }); await sleep(2500); await shot('/tmp/eh/battle3.png'); await sleep(1600); await shot('/tmp/eh/battle4.png');
  const n = await page.evaluate(() => { let c = [0, 0]; for (const e of window.__game.W.ents.values()) if (e.u) c[e.o]++; return c; });
  log('alive', n);
};
