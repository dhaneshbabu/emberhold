// Lines up every unit type and pose on open ground at full zoom for a visual check.
// GALLERY=units|vils|cav  SHOTS=n
export default async ({ page, shot, sleep, url, log }) => {
  await page.goto(url);
  await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 });
  const which = process.env.GALLERY || 'units', ZOOM = +(process.env.ZOOM || 2.6), ROW = process.env.ROW == null ? -1 : +process.env.ROW;
  await page.evaluate(([which, ZOOM, ROW]) => {
    const g = window.__game; g.newGame({ mode: 'sp', seed: 777, diff: 'easy' }); g.hold(true);
    const W = g.W, TS = Sim.TS;
    for (const e of [...W.ents.values()]) if (e.u) W.ents.delete(e.id);
    // find an open patch of grass near the map centre
    let cx = 32, cy = 32, best = -1;
    for (let y = 14; y < 50; y++) for (let x = 14; x < 50; x++) { let n = 0; for (let j = -4; j <= 4; j++) for (let i = -5; i <= 5; i++) if (W.tiles[(y + j) * 64 + x + i] === 0 && !W.occ[(y + j) * 64 + x + i]) n++; if (n > best) { best = n; cx = x; cy = y; } }
    const X = cx * TS + 16, Y = cy * TS + 16, s = 1.414 * ZOOM, k = ZOOM / 2.6;
    const at = (u, v) => { const A = u / (s * .7071), B = v / (s * .3536); return [X + (A + B) / 2, Y + (B - A) / 2]; };
    let nid = 90000;
    const add = (k, o, u, v, props) => { const [x, y] = at(u, v); const e = Object.assign({ id: nid++, k, o, u: 1, x, y, px: x, py: y, hp: Sim.UD[k].hp, st: 'idle', act: 0, face: Math.PI / 4, carry: 0, ct: 0, gar: 0 }, props || {}); W.ents.set(e.id, e); return e; };
    if (which === 'b2') { const P = W.players[0]; P.tech = (1 << 11) | (1 << 12) | (1 << 13) | 1; P.age = 1; P.st = Sim.calcStats(P.tech); }
    const rows = which === 'b2'
      ? [[['monk', {}], ['monk', { act: 1 }], ['monk', { act: 7 }], ['monk', { act: 8 }], ['monk', { o: 1 }], ['monk', { o: 1, act: 8, face: Math.PI * .75 }]],
         [['spear', {}], ['spear', { act: 1 }], ['spear', { act: 2 }], ['sword', {}], ['sword', { act: 1 }], ['sword', { act: 2 }]],
         [['archer', {}], ['archer', { act: 1 }], ['archer', { act: 2 }], ['archer', { act: 2, face: -Math.PI / 4 }], ['spear', { o: 1 }], ['sword', { o: 1 }]]]
      : which === 'vils'
      ? [[['vil', {}], ['vil', {}], ['vil', {}], ['vil', {}], ['vil', {}], ['vil', {}], ['vil', {}], ['vil', {}]],
         [['vil', { act: 1 }], ['vil', { act: 1, carry: 1, ct: 1 }], ['vil', { act: 1, carry: 1, ct: 2 }], ['vil', { act: 1, carry: 1, ct: 0 }], ['vil', { act: 3, ct: 1 }], ['vil', { act: 3, ct: 2 }], ['vil', { act: 3, ct: 0 }], ['vil', { act: 4 }]],
         [['vil', { act: 4, id: 90900 }], ['vil', { act: 1, face: -Math.PI / 4 }], ['vil', { act: 3, ct: 1, face: Math.PI * .75 }], ['vil', { act: 3, ct: 2, face: -Math.PI / 4 }], ['vil', { act: 4, face: Math.PI * .75 }], ['vil', { act: 1, face: Math.PI * .75 }], ['vil', {}], ['vil', {}]]]
      : [[['spear', {}], ['spear', { act: 1 }], ['spear', { act: 2 }], ['sword', {}], ['sword', { act: 1 }], ['sword', { act: 2 }]],
         [['archer', {}], ['archer', { act: 1 }], ['archer', { act: 2 }], ['spear', { o: 1 }], ['sword', { o: 1, act: 2, face: Math.PI * .75 }], ['archer', { o: 1, act: 2, face: -Math.PI / 4 }]],
         [['cav', {}], ['cav', { act: 1 }], ['cav', { act: 2 }], ['cav', { o: 1, act: 1, face: Math.PI * .75 }], ['cav', { o: 1 }]]];
    rows.forEach((r, j) => { if (ROW >= 0 && j !== ROW) return; r.forEach(([kk, p], i) => add(kk, p.o != null ? p.o : 0, (i - (r.length - 1) / 2) * (which === 'vils' ? 150 : 210) * k, (ROW >= 0 ? 0 : (j - 1) * 230 + 40) * k + (ROW >= 0 ? 60 : 0), p)); });
    g.reveal(true); g.R.view.zoom = ZOOM; g.centerOn(X, Y); window.__galleryAt = [X, Y];
    // reveal around
    for (let y = cy - 10; y <= cy + 10; y++) for (let x = cx - 12; x <= cx + 12; x++) if (x >= 0 && y >= 0 && x < 64 && y < 64) { /* explored */ }
  }, [which, ZOOM, ROW]);
  // keep walking units moving in place by nudging their position each frame
  await page.evaluate(() => { const W = window.__game.W; setInterval(() => { for (const e of W.ents.values()) if (e.u && e.act === 1) { e.px = e.x; e.py = e.y; e.x += Math.cos(e.face) * 0.9; e.y += Math.sin(e.face) * 0.9; if (!e.ox) { e.ox = e.x; e.oy = e.y; } if (Math.hypot(e.x - e.ox, e.y - e.oy) > 1) { e.x = e.ox; e.y = e.oy; e.px = e.x; e.py = e.y; } } }, 16); });
  const n = +(process.env.SHOTS || 2);
  for (let i = 0; i < n; i++) { await sleep(i ? 330 : 1500); await shot('/tmp/eh/gal-' + which + '-' + i + '.png'); }
};
