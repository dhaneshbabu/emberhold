// Team games: four towns on one map, allies who don't fight each other, the defeat rules, handing a side over, snapshots for four,
// and full games between computer teams (each AI goes after the nearest enemy town; a fallen AI's army fights on).
const Sim = require('../src/sim.js');
const { MW, MH, TS, WATER } = Sim;
const res = []; const ok = (c, m) => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + m); };
const tcOf = (w, p) => [...w.ents.values()].find(e => !e.u && e.k === 'tc' && e.o === p);
const run = (w, n) => { for (let i = 0; i < n; i++) { Sim.step(w); w.events.length = 0; w.tchg.length = 0; } };

// ---- maps
for (const m of Sim.MAPS) {
  let sym = 0, adj = 0, sep = 0, bad = 0;
  for (let s = 1; s <= 60; s++) {
    const g = Sim.genMap(s * 7717, m, 4), t = g.tiles; let z = 0, mir = true;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const v = t[y * MW + x]; if (v) z++; if (v !== t[y * MW + MW - 1 - x] || v !== t[(MH - 1 - y) * MW + x]) mir = false; }
    if (!z) bad++; if (mir) sym++;
    const [a, b, c, d] = g.bases, same = (p, q) => p[0] === q[0] || p[1] === q[1];
    if (same(a, b) && same(c, d) && !same(a, d) && !same(b, c)) adj++;
    if (m === 'river') {   // water lies across every straight line from a town to the enemy town beside it
      const cross = (p, q) => { const steps = 64; for (let i = 0; i <= steps; i++) { const x = Math.round(p[0] + 1 + (q[0] - p[0]) * i / steps), y = Math.round(p[1] + 1 + (q[1] - p[1]) * i / steps); if (t[y * MW + x] === WATER) return true; } return false; };
      if (cross(a, c) || cross(a, d)) sep++;
    }
  }
  ok(!bad && sym === 60 && adj === 60 && (m !== 'river' || sep >= 55), m + ' with four towns: 60/60 mirrored both ways, allies in neighbouring corners in ' + adj + '/60' + (m === 'river' ? ', water between the teams in ' + sep + '/60' : ''));
}
const two = Sim.genMap(4242, 'river'); ok(two.bases.length === 2 && !two.n, 'two-player maps are untouched (2 bases)');

// ---- a team world
{
  const w = Sim.create(99, { n: 4, map: 'grass' });
  ok(w.players.length === 4 && w.team.join() === '0,0,1,1' && [0, 1, 2, 3].every(p => tcOf(w, p)), 'four players, teams 0+1 against 2+3, each with a Town Center');
  ok(!Sim.enemy(w, 0, 1) && Sim.enemy(w, 0, 2) && Sim.enemy(w, 1, 3) && !Sim.enemy(w, 2, 3), 'enemy(): allies are not enemies');
  // an archer beside an allied villager leaves it alone; beside an enemy villager it shoots
  const t1 = tcOf(w, 1), ar = Sim._addUnit(w, 'archer', 0, t1.x + 4 * TS, t1.y + 4 * TS); const v1 = Sim._addUnit(w, 'vil', 1, ar.x + 40, ar.y);
  run(w, 60); ok(ar.st !== 'atk' && w.ents.get(v1.id).hp === v1.hp, 'an archer ignores an allied villager next to it');
  Sim.cmd(w, 0, { c: 'attack', ids: [ar.id], t: v1.id }); run(w, 5); ok(ar.st !== 'atk', 'an order to attack an ally is refused');
  const v2 = Sim._addUnit(w, 'vil', 2, ar.x + 60, ar.y + 20); run(w, 80); ok(!w.ents.has(v2.id) || w.ents.get(v2.id).hp < 25, 'it shoots an enemy villager');
  ok(Sim.cmd(w, 3, { c: 'stop', ids: [] }) === undefined && !(() => { try { Sim.cmd(w, 4, { c: 'bell' }); return false; } catch (e) { return true; } })(), 'orders from players 2 and 3 are accepted, out-of-range players are ignored');
}

// ---- defeat rules
{
  const w = Sim.create(7, { n: 4, map: 'grass' });
  const P = w.players; P[0].res = [300, 400, 50]; const r1 = P[1].res.slice();
  const t0 = tcOf(w, 0), knight = Sim._addUnit(w, 'cav', 0, t0.x, t0.y + 6 * TS);
  const tw = Sim._addBld(w, 'tower', 0, t0.tx + 6, t0.ty, true), fnd = Sim._addBld(w, 'house', 0, t0.tx, t0.ty + 6, false);
  w.ents.delete(t0.id); Sim._addBld(w, 'house', 0, 0, 0, true); // keep ids moving
  // kill the TC the way the game does: through damage
  const tc0 = Sim._addBld(w, 'tc', 0, t0.tx, t0.ty, true); tc0.hp = 1;
  const foe = Sim._addUnit(w, 'sword', 2, tc0.x + 50, tc0.y); Sim.cmd(w, 2, { c: 'attack', ids: [foe.id], t: tc0.id }); run(w, 60);
  ok(!w.ents.has(tc0.id) && P[0].out === 1 && w.winner === -1, 'blue\'s Town Center falls: blue is out, the game goes on (winner ' + w.winner + ')');
  ok(P[0].res.every(v => v === 0) && P[1].res[0] >= r1[0] + 300 && P[1].res[1] >= r1[1] + 400, 'blue\'s resources went to red: ' + P[1].res.map(v => v | 0).join('/'));
  ok(!w.ents.has(fnd.id), 'blue\'s unfinished foundations are gone');
  ok(w.ents.has(knight.id) && w.ents.has(tw.id), 'blue keeps its army and its tower');
  const hq = Sim._addBld(w, 'barracks', 0, t0.tx + 10, t0.ty + 10, true); Sim.cmd(w, 0, { c: 'train', b: hq.id, u: 'spear' });
  ok(!hq.q.length, 'blue can no longer train');
  const pv = Sim._addUnit(w, 'vil', 0, knight.x, knight.y + 30); Sim.cmd(w, 0, { c: 'build', k: 'house', ids: [pv.id], tx: 30, ty: 30 });
  ok(![...w.ents.values()].some(e => e.k === 'house' && e.o === 0 && !e.done), 'blue can no longer build');
  const e2 = Sim._addUnit(w, 'vil', 2, tw.x + 60, tw.y); run(w, 120); ok(!w.ents.has(e2.id) || w.ents.get(e2.id).hp < 25, 'blue\'s tower still shoots');
  const e3 = Sim._addUnit(w, 'vil', 3, knight.x + 6 * TS, knight.y); Sim.cmd(w, 0, { c: 'attack', ids: [knight.id], t: e3.id }); run(w, 120); ok(!w.ents.has(e3.id), 'blue\'s knight still takes orders and fights');
  P[0].res[1] += 100; run(w, 1); ok(P[0].res[1] === 0, 'what a fallen player still gathers goes to the ally');
  const s = Sim.snapshot(w), m = Sim.mirror(7, 'grass', 4); Sim.applySnapshot(m, s, 1);
  ok(m.players.length === 4 && m.players[0].out === 1 && m.players[1].out === 0 && m.n === 4 && m.team.join() === '0,0,1,1', 'snapshots carry four players and who is out');
  const t1 = tcOf(w, 1); w.ents.delete(t1.id); const tc1 = Sim._addBld(w, 'tc', 1, t1.tx, t1.ty, true); tc1.hp = 1;
  const f2 = Sim._addUnit(w, 'sword', 3, tc1.x + 50, tc1.y); Sim.cmd(w, 3, { c: 'attack', ids: [f2.id], t: tc1.id }); run(w, 60);
  ok(w.winner === 1, 'both of the team\'s Town Centers down: the other team wins at once (winner team ' + w.winner + ')');
}

// ---- a computer player without a Town Center keeps fighting
{
  const w = Sim.create(31, { n: 4, map: 'grass', ai: [null, null, 'normal', 'normal'] });
  const t2 = tcOf(w, 2), army = []; for (let i = 0; i < 5; i++) army.push(Sim._addUnit(w, 'sword', 2, t2.x + (i - 2) * 30, t2.y + 4 * TS));
  w.ents.delete(t2.id); require('assert'); // remove without the fall rules, then let the AI notice
  w.players[2].out = 1;
  run(w, 20 * 40);
  const moved = army.filter(a => w.ents.has(a.id) && Math.hypot(a.x - t2.x, a.y - t2.y) > 10 * TS).length;
  ok(moved >= 3, 'a computer player with no Town Center sends its army at the enemy (' + moved + '/5 marched off)');
}

// ---- handing a side over
{
  const w = Sim.create(5, { n: 4, map: 'lakes' }), P = w.players;
  run(w, 200); const pop0 = P[0].pop, pop1 = P[1].pop, cap0 = P[0].cap, cap1 = P[1].cap, res1 = P[1].res.slice(), mine1 = [...w.ents.values()].filter(e => e.o === 1).length;
  Sim.handOver(w, 1, 0);
  ok(![...w.ents.values()].some(e => e.o === 1) && P[0].pop === pop0 + pop1 && P[0].cap === cap0 + cap1 && P[1].pop === 0 && P[1].gone === 1, 'red handed ' + mine1 + ' units and buildings to blue (pop ' + P[0].pop + ', cap ' + P[0].cap + ')');
  ok(P[0].res[0] >= res1[0] && P[1].res.every(v => v === 0), 'and its resources');
  const t1 = [...w.ents.values()].filter(e => e.k === 'tc' && e.o === 0).length; ok(t1 === 2 && !P[0].out, 'blue now holds both Town Centers');
  Sim.handOver(w, 2, 0); ok([...w.ents.values()].some(e => e.o === 2), 'a side can\'t be handed to an enemy');
}

// ---- full games: two computer teams
let speeds = [];
for (const [seed, map] of [[11, 'grass'], [12, 'river'], [13, 'forest'], [14, 'lakes']]) {
  const w = Sim.create(seed, { n: 4, map, ai: ['normal', 'normal', 'normal', 'normal'] });
  const first = {}, fallT = [];
  const t0 = Date.now(); let out = 0;
  const near = p => { let best = -1, bd = 1e18; const a = tcOf(w, p); for (let q = 0; q < 4; q++) { if (!Sim.enemy(w, p, q)) continue; const b = tcOf(w, q); const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2; if (d < bd) { bd = d; best = q; } } return best; };
  const want = [0, 1, 2, 3].map(near);
  for (let k = 0; k < 20 * 60 * 32 && w.winner < 0; k++) {
    Sim.step(w);
    for (const ev of w.events) if (ev.e === 'col' && ev.k === 'tc') fallT.push(ev.o + '@' + Math.round(w.tick / 20 / 60) + 'm');
    w.events.length = 0; w.tchg.length = 0;
    for (const ai of w.ais) if (ai.wave >= 1 && first[ai.p] == null) {
      // where did its army go: the enemy town nearest the soldiers' average position a minute after the wave set off
      first[ai.p] = { t: w.tick, p: ai.p };
    }
    for (const p in first) if (first[p].to == null && w.tick - first[p].t === 20 * 60) {
      const ar = [...w.ents.values()].filter(e => e.u && e.o === +p && e.k !== 'vil' && e.k !== 'monk'); if (!ar.length) { first[p].to = -2; continue; }
      let mx = 0, my = 0; for (const a of ar) { mx += a.x; my += a.y; } mx /= ar.length; my /= ar.length;
      let best = -1, bd = 1e18; for (let q = 0; q < 4; q++) { if (!Sim.enemy(w, +p, q)) continue; const b = tcOf(w, q) || { x: 1e9, y: 1e9 }; const d = (mx - b.x) ** 2 + (my - b.y) ** 2; if (d < bd) { bd = d; best = q; } }
      first[p].to = best;
    }
  }
  const ms = (Date.now() - t0) / w.tick; speeds.push(ms);
  const aims = [0, 1, 2, 3].map(p => first[p] ? first[p].to : null);
  const seen = aims.filter(a => a >= 0).length, right = aims.filter((a, p) => a >= 0 && a === want[p]).length;
  console.log('  ' + map.padEnd(7) + ' winner team ' + w.winner + ' at ' + Math.floor(w.tick / 20 / 60) + ':' + String(Math.floor(w.tick / 20 % 60)).padStart(2, '0') + '  TCs fell ' + (fallT.join(' ') || 'none') + '  first waves went for ' + aims.join(',') + ' (nearest ' + want.join(',') + ')  ' + ms.toFixed(2) + ' ms/tick');
  ok(seen >= 2 && right === seen, map + ': every first wave still alive a minute out heads for the nearest enemy town (' + right + '/' + seen + ')');
}
const avg = speeds.reduce((a, b) => a + b, 0) / speeds.length;
ok(avg < 25, 'four computer players simulate at ' + avg.toFixed(2) + ' ms per tick (a tick is 50 ms)');

// ---- 1v1 is unchanged
{ const w = Sim.create(77, { map: 'grass' }); ok(w.n === 2 && w.players.length === 2 && w.team.join() === '0,1', '1v1 worlds still have two players on two teams'); }
console.log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
