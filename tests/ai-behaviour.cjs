// What the computer players actually do over a long game: Castle Age, research, monks, conversions, bells, raids, retreats, who wins.
// Usage: node tests/ai-behaviour.cjs [difficulty] [games] [maxMinutes]
const Sim = require(require('path').join(__dirname, '../src/sim.js'));
const { TPS } = Sim, d = process.argv[2] || 'hard', G = +(process.argv[3] || 6), MAXM = +(process.argv[4] || 30);
const fmt = s => s == null ? '  -  ' : (Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0')).padStart(5);
const sum = { age: [], techs: [], monks: 0, conv: 0, bells: 0, raids: 0, retreats: 0, wins: [0, 0, 0], len: [] };
for (let g = 1; g <= G; g++) {
  const w = Sim.create(g * 104729 + 5, { ai: [d, d] }), age = [null, null], monks = [0, 0], conv = [0, 0], bells = [0, 0], raids = [0, 0], ret = [0, 0];
  const lastRaid = [null, null], lastMode = [0, 0];
  for (let t = 0; t < MAXM * 60 * TPS && w.winner < 0; t++) {
    Sim.step(w);
    for (const e of w.events) { if (e.e === 'age') age[e.o] = w.tick / TPS; if (e.e === 'spawn' && e.k === 'monk') monks[e.o]++; if (e.e === 'conv') conv[e.o]++; if (e.e === 'bell') bells[e.o]++; }
    w.events.length = 0; w.tchg.length = 0;
    for (const ai of w.ais) { if (ai.raid && ai.raid !== lastRaid[ai.p]) raids[ai.p]++; lastRaid[ai.p] = ai.raid; if (lastMode[ai.p] === 1 && ai.mode === 0 && ai.next - w.tick / TPS > 50) ret[ai.p]++; lastMode[ai.p] = ai.mode; }
  }
  const techs = w.players.map(P => Sim.TK.filter(k => Sim.has(P.tech, k)));
  console.log(('game ' + g + ' ' + w.map).padEnd(18), 'castle', fmt(age[0]), fmt(age[1]), ' techs', techs.map(x => x.length).join('/'), ' monks', monks.join('/'), ' conv', conv.join('/'), ' bells', bells.join('/'), ' raids', raids.join('/'), ' retreats', ret.join('/'), ' winner', w.winner, 'at', fmt(w.tick / TPS));
  age.forEach(a => a != null && sum.age.push(a)); sum.techs.push(...techs.map(x => x.length)); sum.monks += monks[0] + monks[1]; sum.conv += conv[0] + conv[1]; sum.bells += bells[0] + bells[1]; sum.raids += raids[0] + raids[1]; sum.retreats += ret[0] + ret[1]; sum.wins[w.winner + 1]++; sum.len.push(w.tick / TPS);
  if (g === 1) console.log('  game 1 research:', techs.map(x => x.join(',')).join(' | '));
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
console.log(d + ': Castle Age avg', fmt(avg(sum.age)), '(' + sum.age.length + '/' + 2 * G + ' players), techs avg', avg(sum.techs).toFixed(1), ', monks', sum.monks, ', conversions', sum.conv, ', bells', sum.bells, ', raids', sum.raids, ', retreats', sum.retreats, ', results (draw/p0/p1)', sum.wins.join('/'), ', avg length', fmt(avg(sum.len)));
