// Saved games: a loaded world goes on exactly like the one that was saved, whatever was happening at the time.
const Sim = require(require('path').join(__dirname, '../src/sim.js')); let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const run = (w, n) => { for (let i = 0; i < n && w.winner < 0; i++) { Sim.step(w); w.events.length = 0; w.tchg.length = 0; } };
const sig = w => JSON.stringify([Sim.snapshot(w), Array.from(w.tiles), Array.from(w.amt), Array.from(w.blk), Array.from(w.occ)]);
let big = 0;
for (const [map, n, mins] of [['grass', 2, 4], ['forest', 2, 11], ['lakes', 2, 16], ['river', 2, 20], ['grass', 4, 14]]) {
  const w = Sim.create(n * 1000 + mins, { map, n, ai: Array(n).fill('hard') }); run(w, mins * 1200 + 7);
  const text = JSON.stringify(Sim.save(w)), l = Sim.load(text); big = Math.max(big, text.length);
  const same0 = sig(w) === sig(l), arrows = w.proj.length; run(w, 5 * 1200); run(l, 5 * 1200);
  ok(same0 && sig(w) === sig(l), map + (n === 4 ? ' with four players' : '') + ', saved at ' + mins + ' min (' + (text.length / 1024).toFixed(0) + ' KB, ' + arrows + ' arrows in the air): identical when loaded and after 5 more minutes');
}
ok(big < 1.5e6, 'the largest save is ' + (big / 1024).toFixed(0) + ' KB (browsers keep about 5 MB)');
{ const w = Sim.create(7, { ai: [null, 'easy'] }), v = [...w.ents.values()].find(e => e.k === 'vil' && e.o === 0), s = Sim._addUnit(w, 'spear', 0, v.x, v.y); Sim.cmd(w, 0, { c: 'stance', ids: [s.id], s: 1 });
  for (const d of [90, 180]) Sim.cmd(w, 0, { c: 'move', ids: [v.id], x: v.x + d, y: v.y, q: 1 }); const l = Sim.load(JSON.stringify(Sim.save(w)));
  ok(l.ents.get(s.id).stn === 1 && l.ents.get(v.id).oq.length === 1, 'stances and queued orders are kept'); }
const bad = t => { try { Sim.load(t); return false; } catch (e) { return true; } };
ok(['', '{', 'null', '{}', '{"f":99}', JSON.stringify(Object.assign(Sim.save(Sim.create(1, {})), { tiles: 'x' }))].every(bad), 'broken or foreign saves are refused');
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
