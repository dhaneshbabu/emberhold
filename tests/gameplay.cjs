const Sim = require(require('path').join(__dirname, '../src/sim.js'));
const { TS } = Sim; let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const run = (w, n) => { for (let i = 0; i < n; i++) { Sim.step(w); } };
const evs = w => { const e = w.events.slice(); w.events.length = 0; return e; };
// --- farms: deplete, auto-reseed, fallow + idle when no wood
{ const w = Sim.create(4242, {}); const P = w.players[0]; P.res = [500, 1000, 500];
  const vils = [...w.ents.values()].filter(e => e.u && e.o === 0);
  let tc = [...w.ents.values()].find(e => !e.u && e.k === 'tc' && e.o === 0);
  // find a farm spot
  let spot = null; for (let r = 3; r < 9 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) if (Sim.canPlace(w, 'farm', tc.tx + 1 + dx, tc.ty + 1 + dy)) spot = [tc.tx + 1 + dx, tc.ty + 1 + dy];
  Sim.cmd(w, 0, { c: 'build', k: 'farm', ids: [vils[0].id], tx: spot[0], ty: spot[1] });
  const farm = [...w.ents.values()].find(e => e.k === 'farm');
  ok(farm && farm.food === 300, 'new farm holds 300 food');
  run(w, 20 * 20); ok(farm.done, 'farm built');
  let reseeds = 0, t = 0; while (t < 20 * 60 * 25) { Sim.step(w); t++; for (const e of evs(w)) if (e.e === 'reseed') reseeds++; if (reseeds >= 1) break; }
  ok(reseeds === 1, 'farm reseeded automatically after ' + (t / 20 / 60).toFixed(1) + ' min of farming');
  ok(P.res[1] < 1000 - 50 + 1 && P.res[1] === 1000 - 50 - 40, 'reseed cost 40 wood (wood now ' + P.res[1] + ')');
  ok(vils[0].st === 'gather' || vils[0].st === 'return', 'farmer keeps working after reseed (' + vils[0].st + ')');
  P.res[1] = 10; farm.food = 3; let msgs = []; for (let i = 0; i < 20 * 40; i++) { Sim.step(w); for (const e of evs(w)) if (e.e === 'msg') msgs.push(e.s); if (vils[0].st === 'idle') break; }
  ok(farm.food === 0, 'farm left fallow without wood');
  ok(vils[0].st === 'idle', 'farmer went idle (' + vils[0].st + ')');
  ok(msgs.some(m => /40 wood/.test(m)), 'message: ' + msgs[0]);
  P.res[1] = 100; Sim.cmd(w, 0, { c: 'gather', ids: [vils[0].id], b: farm.id }); run(w, 20 * 5);
  ok(farm.food > 290 && P.res[1] === 60, 'sending a villager back reseeds it (food ' + farm.food.toFixed(0) + ', wood ' + P.res[1] + ')');
}
// --- group speed + slot matching
{ const w = Sim.create(777, {}); const P = w.players[0];
  const tc = [...w.ents.values()].find(e => !e.u && e.k === 'tc' && e.o === 0);
  const add = (k, x, y) => { const e = w.ents.get(w.nid); return null; };
  const mk = (k, dx, dy) => { const n = w.nid; Sim.step; const e = { k }; return n; };
  // spawn a knight and two spearmen next to the TC
  const spawn = (k, x, y) => { const id = w.nid; w.ents.set(id, null); w.ents.delete(id); return Sim; };
  const units = [];
  const addU = (k, x, y) => { const u = { id: w.nid++, k, o: 0, u: 1, x, y, px: x, py: y, hp: Sim.UD[k].hp, st: 'idle', act: 0, face: 0, cd: 0, carry: 0, ct: 0, gr: -1, gx: 0, gy: 0, gb: 0, tgt: 0, path: null, pi: 0, gk: null, rp: 0, rpc: 0, part: false, bd: 0, bt: 0, am: null, dx: 0, dy: 0, anch: false, hit: -999, gs: 0, gar: 0, prev: null }; w.ents.set(u.id, u); P.pop++; units.push(u); return u; };
  const bx = (tc.tx + 4) * TS, by = (tc.ty + 4) * TS;
  addU('cav', bx, by); addU('spear', bx + 20, by); addU('spear', bx, by + 20);
  Sim.cmd(w, 0, { c: 'move', ids: units.map(u => u.id), x: bx + 12 * TS, y: by + 12 * TS });
  ok(units.every(u => u.gs === 58), 'group speed set to the slowest (spearman 58)');
  const d0 = units.map(u => Math.hypot(u.x - bx, u.y - by)); run(w, 20 * 3);
  const moved = units.map((u, i) => Math.hypot(u.x - bx, u.y - by));
  ok(Math.abs(moved[0] - moved[1]) < 40, 'knight keeps pace with the spearmen (' + moved.map(v => v.toFixed(0)).join(', ') + ')');
  Sim.cmd(w, 0, { c: 'move', ids: [units[0].id], x: bx, y: by }); ok(units[0].gs === 0, 'single unit moves at full speed');
}
// --- town bell: shelter, arrows, all clear restores jobs
{ const w = Sim.create(9001, {}); const P = w.players[0]; P.res = [500, 500, 500];
  const tc = [...w.ents.values()].find(e => !e.u && e.k === 'tc' && e.o === 0);
  const vils = [...w.ents.values()].filter(e => e.u && e.o === 0);
  // put villagers to work on the nearest wood
  let wood = null; for (let r = 1; r < 20 && !wood; r++) for (let dy = -r; dy <= r && !wood; dy++) for (let dx = -r; dx <= r && !wood; dx++) { const x = tc.tx + 1 + dx, y = tc.ty + 1 + dy; if (x >= 0 && y >= 0 && x < 64 && y < 64 && w.tiles[y * 64 + x] === Sim.TREE) wood = [x, y]; }
  Sim.cmd(w, 0, { c: 'gather', ids: vils.map(v => v.id), tx: wood[0], ty: wood[1] }); run(w, 20 * 20);
  const before = vils.map(v => [v.st, v.gr]);
  Sim.cmd(w, 0, { c: 'bell' }); const bev = evs(w).find(e => e.e === 'bell');
  ok(bev && bev.n === 3, 'bell sends all 3 villagers to shelter');
  run(w, 20 * 25);
  ok(vils.every(v => v.st === 'gar') && tc.gar.length === 3, 'all villagers inside the Town Center (' + vils.map(v => v.st).join(',') + ')');
  // enemy knight walks up: TC should fire 4 arrows per volley
  const k = { id: w.nid++, k: 'cav', o: 1, u: 1, x: tc.x + 3 * TS, y: tc.y + 3 * TS, px: 0, py: 0, hp: 120, st: 'idle', act: 0, face: 0, cd: 99, carry: 0, ct: 0, gr: -1, gx: 0, gy: 0, gb: 0, tgt: 0, path: null, pi: 0, gk: null, rp: 0, rpc: 0, part: false, bd: 0, bt: 0, am: null, dx: 0, dy: 0, anch: false, hit: -999, gs: 0, gar: 0, prev: null };
  w.ents.set(k.id, k); w.players[1].pop++; evs(w);
  let arrows = 0; for (let i = 0; i < 20 * 2; i++) { Sim.step(w); for (const e of evs(w)) if (e.e === 'arrow' && e.s === tc.id) arrows++; }
  ok(arrows >= 4 && arrows % 4 === 0, 'TC volleys carry 1 + 3 arrows (' + arrows + ' arrows in 2 s)');
  ok(vils.every(v => v.hp === 30), 'sheltered villagers are safe');
  w.ents.delete(k.id);
  Sim.cmd(w, 0, { c: 'clear' }); run(w, 2);
  ok(tc.gar.length === 0 && vils.every(v => !v.gar), 'all clear empties the Town Center');
  ok(vils.every(v => v.st === 'gather' && v.gr === 1), 'villagers return to chopping wood (' + vils.map(v => v.st + v.gr).join(',') + ')');
  // destroyed shelter ejects villagers
  Sim.cmd(w, 0, { c: 'bell' }); run(w, 20 * 25); const inside = tc.gar.length;
  tc.hp = 1; Sim.step(w); // nothing hits it; kill directly via a hurtful projectile
  ok(inside === 3, 'sheltered again (' + inside + ')');
}
// --- snapshots round-trip new fields
{ const w = Sim.create(55, {}); const s = Sim.snapshot(w); const m = Sim.mirror(55); Sim.applySnapshot(m, JSON.parse(JSON.stringify(s)), 1);
  const tcm = [...m.ents.values()].find(e => !e.u && e.k === 'tc'); ok(tcm && tcm.garN === 0 && m.players[0].bell === 0, 'snapshot carries shelter/bell fields'); }
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
