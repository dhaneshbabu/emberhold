// Chase limit, stances and queued (Shift) orders.
const Sim = require(require('path').join(__dirname, '../src/sim.js'));
const { TS } = Sim; let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const run = (w, n) => { for (let i = 0; i < n; i++) { Sim.step(w); w.events.length = 0; } };
const far = (a, x, y) => Math.hypot(a.x - x, a.y - y) / TS;
/* An open field with both towns at opposite corners. */
function field() {
  const w = Sim.create(4242, { map: 'grass' }); for (const P of w.players) P.res = [5000, 5000, 5000];
  for (let i = 0; i < w.tiles.length; i++) if (w.tiles[i]) { w.tiles[i] = 0; w.amt[i] = 0; if (!w.occ[i]) w.blk[i] = 0; }
  const tcs = [...w.ents.values()].filter(e => e.k === 'tc').sort((a, b) => a.o - b.o), home = tcs[0], foe = tcs[1];
  return { w, home, foe, sx: Math.sign(foe.x - home.x), sy: Math.sign(foe.y - home.y) };
}
const C = 32 * TS;   // the middle of the map

// --- a knight rides past and away: how far does the guard follow, and does it come home?
for (const [stn, name, max] of [[0, 'Aggressive', 11.5], [1, 'Defensive', 6.5], [2, 'Stand Ground', .6]]) {
  const { w, foe } = field(), g = Sim._addUnit(w, 'spear', 0, C, C), k = Sim._addUnit(w, 'cav', 1, C + 3 * TS, C);
  k.hp = 9999; Sim.cmd(w, 0, { c: 'stance', ids: [g.id], s: stn });
  Sim.cmd(w, 1, { c: 'move', ids: [k.id], x: foe.x, y: foe.y - 5 * TS });
  let m = 0; for (let i = 0; i < 20 * 40; i++) { run(w, 1); m = Math.max(m, far(g, C, C)); }
  ok(m <= max && (stn === 2 || m > 1) && far(g, C, C) < 1 && g.st === 'idle', name + ': followed ' + m.toFixed(1) + ' tiles at most, then back at its post (' + far(g, C, C).toFixed(1) + ' away)');
}
// --- a kiter that keeps coming back can't walk a guard across the map
{ const { w } = field(), g = Sim._addUnit(w, 'spear', 0, C, C), k = Sim._addUnit(w, 'cav', 1, C + 4 * TS, C); k.hp = 1e6; let m = 0;
  for (let i = 0; i < 20 * 90; i++) { if (i % 10 === 0) Sim.cmd(w, 1, { c: 'move', ids: [k.id], x: Math.min(62 * TS, g.x + 4 * TS), y: g.y }); run(w, 1); m = Math.max(m, far(g, C, C)); }
  ok(m <= 11.5, 'a rider dangling itself in front of the guard for 90 s leads it ' + m.toFixed(1) + ' tiles at most'); }
// --- stand ground still fights what reaches it; archers shoot without moving
{ const { w } = field(), g = Sim._addUnit(w, 'spear', 0, C, C), k = Sim._addUnit(w, 'cav', 1, C + 3 * TS, C);
  Sim.cmd(w, 0, { c: 'stance', ids: [g.id], s: 2 }); Sim.cmd(w, 1, { c: 'attack', ids: [k.id], t: g.id }); run(w, 20 * 6);
  ok(k.hp < 120 && far(g, C, C) < .6, 'Stand Ground spearman hits the knight that attacks it (knight ' + Math.ceil(k.hp) + '/120) and stays put');
  const a = Sim._addUnit(w, 'archer', 0, C, C + 12 * TS), v = Sim._addUnit(w, 'vil', 1, C + 4 * TS, C + 12 * TS), v2 = Sim._addUnit(w, 'vil', 1, C, C + 18 * TS);
  Sim.cmd(w, 0, { c: 'stance', ids: [a.id], s: 2 }); run(w, 20 * 15);
  ok(!w.ents.has(v.id) && w.ents.has(v2.id) && v2.hp === 30 && far(a, C, C + 12 * TS) < .6, 'Stand Ground archer shoots what is in range, ignores what is not, and stays put'); }
// --- a direct order has no chase limit, whatever the stance
{ const { w, foe } = field(), g = Sim._addUnit(w, 'cav', 0, C, C), t = Sim._addUnit(w, 'spear', 1, C + 2 * TS, C); t.hp = 1e6;
  Sim.cmd(w, 0, { c: 'stance', ids: [g.id], s: 2 }); Sim.cmd(w, 1, { c: 'move', ids: [t.id], x: C, y: 60 * TS }); Sim.cmd(w, 0, { c: 'attack', ids: [g.id], t: t.id }); run(w, 20 * 18);
  ok(far(g, C, C) > 14 && g.st === 'atk', 'an ordered attack follows its target all the way (' + far(g, C, C).toFixed(0) + ' tiles)'); }
// --- told to attack a building, a soldier deals with an attacker and then goes back to the building
{ const { w, foe } = field(), b = Sim._addBld(w, 'house', 1, 32, 32, true), g = Sim._addUnit(w, 'sword', 0, 31 * TS, 32 * TS);
  b.hp = b.hp; Sim.cmd(w, 0, { c: 'attack', ids: [g.id], t: b.id }); run(w, 40); const e = Sim._addUnit(w, 'archer', 1, 31 * TS, 35 * TS); let turned = false;
  for (let i = 0; i < 20 * 14; i++) { run(w, 1); if (g.tgt === e.id) turned = true; }
  ok(turned && !w.ents.has(e.id) && g.tgt === b.id && !g.auto, 'attacked while razing a house: kills the archer, then returns to the house'); }
// --- attack-move goes on to its destination after a chase
{ const { w } = field(), g = Sim._addUnit(w, 'spear', 0, C, C), k = Sim._addUnit(w, 'cav', 1, C + 3 * TS, C + 4 * TS); k.hp = 1e6;
  Sim.cmd(w, 1, { c: 'move', ids: [k.id], x: C + 2 * TS, y: 62 * TS }); Sim.cmd(w, 0, { c: 'amove', ids: [g.id], x: C + 18 * TS, y: C }); run(w, 20 * 40);
  ok(far(g, C + 18 * TS, C) < 1, 'attack-move reaches its destination although a knight rode past (' + far(g, C + 18 * TS, C).toFixed(1) + ' tiles off)'); }

// --- queue: move, move, move
{ const { w } = field(), g = Sim._addUnit(w, 'cav', 0, C, C), P = [[C + 5 * TS, C], [C + 5 * TS, C + 5 * TS], [C, C + 5 * TS]];
  P.forEach(([x, y]) => Sim.cmd(w, 0, { c: 'move', ids: [g.id], x, y, q: 1 }));
  ok(g.st === 'move' && g.oq.length === 2, 'the first queued order starts at once, two wait');
  const wp = Sim.waypoints(w, g); ok(wp.length === 9 && wp[0] === P[0][0] && wp[8] === 0, 'waypoints list all three stops');
  const m = Sim.mirror(4242, 'grass'); Sim.applySnapshot(m, JSON.parse(JSON.stringify(Sim.snapshot(w))), 1); ok(JSON.stringify(Sim.waypoints(m, m.ents.get(g.id))) === JSON.stringify(wp), 'the guest sees the same waypoints');
  const near = [9, 9, 9]; for (let i = 0; i < 20 * 15; i++) { run(w, 1); P.forEach(([x, y], j) => { if (j === 0 || near[j - 1] < .3) near[j] = Math.min(near[j], far(g, x, y)); }); }
  ok(near.every(v => v < .3) && g.st === 'idle', 'it visits every stop in order');
  P.forEach(([x, y]) => Sim.cmd(w, 0, { c: 'move', ids: [g.id], x, y, q: 1 })); Sim.cmd(w, 0, { c: 'move', ids: [g.id], x: C, y: C }); ok(!g.oq, 'an order without Shift clears the queue');
  Sim.cmd(w, 0, { c: 'move', ids: [g.id], x: C, y: C + 99, q: 1 }); Sim.cmd(w, 0, { c: 'stop', ids: [g.id] }); ok(!g.oq && g.st === 'idle', 'Stop clears the queue');
  for (let i = 0; i < 50; i++) Sim.cmd(w, 0, { c: 'move', ids: [g.id], x: C, y: C + i, q: 1 }); ok(g.oq.length === 20, 'at most 20 orders wait'); }
// --- queue: house, house, then chop wood
{ const { w, home } = field(), v = [...w.ents.values()].find(e => e.k === 'vil' && e.o === 0), tx = home.tx + (home.tx < 32 ? 8 : -6), ty = home.ty, i = (ty + 5) * 64 + tx; w.tiles[i] = Sim.TREE; w.amt[i] = 100; w.blk[i] = 1;
  Sim.cmd(w, 0, { c: 'build', k: 'house', ids: [v.id], tx, ty, q: 1 }); Sim.cmd(w, 0, { c: 'build', k: 'house', ids: [v.id], tx, ty: ty + 2, q: 1 }); Sim.cmd(w, 0, { c: 'gather', ids: [v.id], tx, ty: ty + 5, q: 1 });
  const hs = [...w.ents.values()].filter(e => e.k === 'house'); let first = null; for (let n = 0; n < 20 * 60; n++) { run(w, 1); if (!first && hs.some(h => h.done)) first = hs.findIndex(h => h.done); }
  ok(hs.length === 2 && hs.every(h => h.done) && first === 0, 'both houses built, in the order placed'); ok((v.st === 'gather' || v.st === 'return') && v.gr === 1, 'then it chops wood (' + v.st + ')');
  Sim.cmd(w, 0, { c: 'move', ids: [v.id], x: C, y: C, q: 1 }); ok(v.st === 'move', 'gathering has no end, so a queued order after it starts at once'); }
// --- three villagers, three farms placed with Shift: everyone ends up on a farm
{ const { w, home } = field(), vs = [...w.ents.values()].filter(e => e.k === 'vil' && e.o === 0), tx = home.tx + (home.tx < 32 ? 5 : -4);
  for (let i = 0; i < 3; i++) Sim.cmd(w, 0, { c: 'build', k: 'farm', ids: vs.map(v => v.id), tx, ty: home.ty + i * 2 - 1, q: 1 });
  run(w, 20 * 45); const farms = [...w.ents.values()].filter(e => e.k === 'farm');
  ok(farms.length === 3 && farms.every(f => f.done) && new Set(vs.map(v => v.gb)).size === 3 && vs.every(v => v.gb && (v.st === 'gather' || v.st === 'return')), 'three farms, three farmers (' + vs.map(v => v.st).join(', ') + ')'); }
// --- queued attack on something already gone is skipped; a converted unit forgets its queue
{ const { w } = field(), g = Sim._addUnit(w, 'cav', 0, C, C), t = Sim._addUnit(w, 'vil', 1, C + 20 * TS, C);
  Sim.cmd(w, 0, { c: 'move', ids: [g.id], x: C + 3 * TS, y: C }); Sim.cmd(w, 0, { c: 'attack', ids: [g.id], t: t.id, q: 1 }); Sim.cmd(w, 0, { c: 'move', ids: [g.id], x: C, y: C, q: 1 });
  Sim.cmd(w, 1, { c: 'del', ids: [t.id] }); run(w, 20 * 6); ok(far(g, C, C) < .3 && g.st === 'idle', 'a queued attack on a unit that is gone is skipped'); }
// --- the town bell interrupts a queue, all clear picks it up again
{ const { w, home } = field(), v = [...w.ents.values()].find(e => e.k === 'vil' && e.o === 0), s = home.tx < 32 ? 1 : -1, X = home.x + s * 6 * TS, Y = home.y;
  Sim.cmd(w, 0, { c: 'move', ids: [v.id], x: X, y: Y }); Sim.cmd(w, 0, { c: 'move', ids: [v.id], x: X, y: Y + 3 * TS, q: 1 }); run(w, 10);
  Sim.cmd(w, 0, { c: 'bell' }); run(w, 20 * 8); const inside = v.st === 'gar'; Sim.cmd(w, 0, { c: 'clear' }); run(w, 20 * 15);
  ok(inside && far(v, X, Y + 3 * TS) < .5, 'after the bell and all clear the villager finishes its queued route'); }
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
