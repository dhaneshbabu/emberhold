// Batch 2 rules: research, Castle Age, unit upgrades, monks, snapshots, map styles and start corners.
const Sim = require(require('path').join(__dirname, '../src/sim.js'));
const { TS, MW, MH } = Sim; let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const run = (w, n) => { for (let i = 0; i < n; i++) Sim.step(w); };
const evs = w => { const e = w.events.slice(); w.events.length = 0; return e; };
const tcOf = (w, o) => [...w.ents.values()].find(e => !e.u && e.k === 'tc' && e.o === o);
function spotNear(w, k, tc, r0) { for (let r = r0 || 4; r < 16; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = tc.tx + 1 + dx, y = tc.ty + 1 + dy; if (Sim.canPlace(w, k, x - 1, y - 1) && Sim.canPlace(w, k, x - 2, y - 2)) return [x - 1, y - 1]; } return null; }
const bld = (w, k, o) => { const tc = tcOf(w, o), s = spotNear(w, k, tc); return Sim._addBld(w, k, o, s[0], s[1], true); };

// --- Blacksmith research: cost, effect on damage, no double queue, cancel refunds, tier 2 needs Castle Age
{ const w = Sim.create(11, {}); const P = w.players[0]; P.res = [2000, 2000, 2000];
  const sm = bld(w, 'smith', 0);
  Sim.cmd(w, 0, { c: 'research', b: sm.id, t: 'iron' }); evs(w);
  ok(sm.q.length === 0, 'Iron Casting refused before Forging and the Castle Age');
  Sim.cmd(w, 0, { c: 'research', b: sm.id, t: 'forge' }); Sim.cmd(w, 0, { c: 'research', b: sm.id, t: 'forge' });
  ok(sm.q.length === 1 && P.res[0] === 1850, 'Forging queued once and paid once (food ' + P.res[0] + ')');
  Sim.cmd(w, 0, { c: 'research', b: sm.id, t: 'fletch' }); Sim.cmd(w, 0, { c: 'cancel', b: sm.id, i: 1 });
  ok(sm.q.length === 1 && P.res[0] === 1850 && P.res[2] === 2000, 'cancelled Fletching refunded');
  const sp0 = Sim.calcStats(0).u.spear.atk; run(w, 20 * 31); const e = evs(w);
  ok(Sim.has(P.tech, 'forge') && e.some(x => x.e === 'tech' && x.t === 'forge'), 'Forging finished after 30 s');
  ok(P.st.u.spear.atk === sp0 + 1 && P.st.u.cav.atk === Sim.UD.cav.atk + 1 && P.st.u.archer.atk === Sim.UD.archer.atk, 'Forging: +1 attack for infantry and cavalry only');
  ok(w.players[1].st.u.spear.atk === sp0, 'the other player is unaffected');
}
// --- Castle Age: needs two of the four buildings, unlocks the Monastery and tier 2, then a unit upgrade lifts existing units
{ const w = Sim.create(23, {}); const P = w.players[0]; P.res = [3000, 3000, 3000]; const tc = tcOf(w, 0);
  const vil = [...w.ents.values()].find(e => e.u && e.o === 0);
  Sim.cmd(w, 0, { c: 'research', b: tc.id, t: 'castle' }); const m0 = evs(w).filter(x => x.e === 'msg').map(x => x.s);
  ok(!tc.q.length && /two of/.test(m0[0] || ''), 'Castle Age refused without the buildings: "' + m0[0] + '"');
  bld(w, 'barracks', 0); const rg = bld(w, 'range', 0);
  ok(Sim.castleNeeds(w, 0) === 0, 'Barracks and Archery Range meet the requirement');
  const s = spotNear(w, 'monastery', tc, 6); Sim.cmd(w, 0, { c: 'build', k: 'monastery', ids: [vil.id], tx: s[0], ty: s[1] });
  ok(![...w.ents.values()].some(e => e.k === 'monastery'), 'Monastery cannot be placed in the Feudal Age');
  Sim.cmd(w, 0, { c: 'research', b: tc.id, t: 'castle' }); Sim.cmd(w, 0, { c: 'train', b: tc.id, u: 'vil' });
  ok(tc.q[0] === 'castle' && P.res[0] === 2450 && P.res[2] === 2800, 'Castle Age queued for 500 food and 200 gold');
  run(w, 20 * 30); ok(P.age === 0 && [...w.ents.values()].filter(e => e.u && e.o === 0).length === 3, 'no villager trains while the age research runs');
  run(w, 20 * 31); const e = evs(w);
  ok(P.age === 1 && e.some(x => x.e === 'age' && x.o === 0), 'Castle Age reached after 60 s');
  Sim.cmd(w, 0, { c: 'build', k: 'monastery', ids: [vil.id], tx: s[0], ty: s[1] });
  ok([...w.ents.values()].some(e => e.k === 'monastery'), 'Monastery can be placed in the Castle Age');
  const ar = Sim._addUnit(w, 'archer', 0, rg.x, rg.y + 60); ar.hp = 20;
  Sim.cmd(w, 0, { c: 'research', b: rg.id, t: 'xbow' }); run(w, 20 * 36); evs(w);
  ok(P.st.u.archer.n === 'Crossbowman' && ar.hp === 27 && P.st.u.archer.rng === Sim.UD.archer.rng + TS / 2, 'Crossbowman upgrade: name, +7 health to an existing archer (' + ar.hp + '), +½ range');
}
// --- Monks heal friends and convert enemies; faith must recover first; monks are immune
{ const w = Sim.create(31, {}); const tc = tcOf(w, 0), x0 = tc.x + 5 * TS, y0 = tc.y + 5 * TS;
  const monk = Sim._addUnit(w, 'monk', 0, x0, y0), hurt = Sim._addUnit(w, 'spear', 0, x0 + 40, y0); hurt.hp = 20;
  run(w, 20 * 6); ok(hurt.hp > 30 && monk.act === 7, 'an idle monk heals a wounded spearman nearby (' + hurt.hp.toFixed(0) + ' hp)');
  run(w, 20 * 15); ok(hurt.hp === Sim.UD.spear.hp && monk.st !== 'heal', 'healed to full, then stops');
  const foe = Sim._addUnit(w, 'cav', 1, x0 + 120, y0 + 60), pop0 = [w.players[0].pop, w.players[1].pop];
  foe.st = 'idle'; const keep = () => { foe.st = 'idle'; foe.tgt = 0; };   // keep the knight from charging, to test conversion alone
  Sim.cmd(w, 0, { c: 'attack', ids: [monk.id], t: foe.id }); ok(monk.st === 'conv', 'right-click on an enemy unit starts a conversion');
  let conv = null, t = 0; for (; t < 20 * 14 && !conv; t++) { keep(); Sim.step(w); for (const e of evs(w)) if (e.e === 'conv') conv = e; }
  ok(conv && foe.o === 0, 'knight converted after ' + (t / 20).toFixed(1) + ' s');
  ok(w.players[0].pop === pop0[0] + 1 && w.players[1].pop === pop0[1] - 1 && monk.faith === 0, 'population moved across and the monk\'s faith is spent');
  const foe2 = Sim._addUnit(w, 'archer', 1, x0 + 100, y0 - 40); Sim.cmd(w, 0, { c: 'attack', ids: [monk.id], t: foe2.id });
  const m = evs(w).filter(x => x.e === 'msg').map(x => x.s); ok(monk.st !== 'conv' && /rest/.test(m[0] || ''), 'a tired monk cannot convert: "' + m[0] + '"');
  monk.faith = 100; const em = Sim._addUnit(w, 'monk', 1, x0 + 80, y0 + 20); Sim.cmd(w, 0, { c: 'attack', ids: [monk.id], t: em.id });
  ok(monk.st !== 'conv', 'monks cannot convert monks');
  run(w, 20 * Sim.FAITH_T * .5); ok(monk.faith === 100, 'faith recovers (full again)');
  // monks never attack, and the converted knight now fights for its new side
  const sp = Sim._addUnit(w, 'spear', 1, x0 + 60, y0 + 60); run(w, 20 * 3);
  ok(monk.st !== 'atk' && foe.st === 'atk' && foe.tgt, 'the converted knight attacks its old side; the monk does not fight');
}
// --- Snapshots carry research, age, queued research, monk faith and conversions
{ const w = Sim.create(47, {}); const P = w.players[0]; P.res = [3000, 3000, 3000]; const sm = bld(w, 'smith', 0);
  Sim.cmd(w, 0, { c: 'research', b: sm.id, t: 'scale' }); run(w, 20 * 31); Sim.cmd(w, 0, { c: 'research', b: sm.id, t: 'padded' });
  const mk = Sim._addUnit(w, 'monk', 0, sm.x, sm.y + 70); mk.faith = 37; run(w, 2);
  const m = Sim.mirror(w.seed, w.map), s = JSON.parse(JSON.stringify(Sim.snapshot(w))); Sim.applySnapshot(m, s, 1);
  const msm = m.ents.get(sm.id), mmk = m.ents.get(mk.id);
  ok(Sim.has(m.players[0].tech, 'scale') && m.players[0].st.u.sword.ma === Sim.UD.sword.ma + 1, 'guest knows the research and recomputes armour');
  ok(msm.q[0] === 'padded' && mmk.faith === 37, 'guest sees queued research and monk faith');
  ok(m.tiles.every((v, i) => v === w.tiles[i]), 'guest regenerates the same ' + w.map + ' map');
}
// --- Map styles: valid, symmetric, reachable, every corner used
{ const corners = {}, trees = {}; let bad = 0, fallback = 0;
  for (const style of Sim.MAPS) {
    trees[style] = [];
    for (let seed = 1; seed <= 150; seed++) {
      const g = Sim.genMap(seed * 7717, style), t = g.tiles; if (g.style !== style) bad++;
      if (!t.some(v => v)) { fallback++; continue; }
      let sym = true; for (let i = 0; i < t.length; i++) if (t[i] !== t[t.length - 1 - i]) { sym = false; break; }
      if (!sym) bad++;
      for (const [tx, ty] of g.bases) { for (let y = ty - 1; y <= ty + 4; y++) for (let x = tx; x < tx + 3; x++) if (t[y * MW + x]) bad++; }
      corners[g.bases[0].join(',')] = (corners[g.bases[0].join(',')] || 0) + 1;
      trees[style].push(t.filter(v => v === Sim.TREE).length);
      if (seed <= 40) { const w = Sim.create(seed * 7717, { map: style }); if (w.ents.size !== 8) bad++; }
    }
  }
  ok(!bad && !fallback, 'all styles: symmetric, town sites clear (' + bad + ' problems, ' + fallback + ' fallbacks in 600 maps)');
  ok(Object.keys(corners).length === 4, 'player 1 started in all four corners: ' + JSON.stringify(corners));
  for (const k in trees) { const a = trees[k].sort((x, y) => x - y); console.log('  ' + k + ' trees: min ' + a[0] + ', median ' + a[a.length >> 1] + ', max ' + a[a.length - 1]); }
  const r = Sim.genMap(99, 'random'); ok(Sim.MAPS.includes(r.style) && Sim.genMap(99, 'random').style === r.style, 'Random picks a style from the seed (' + r.style + ')');
}
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
