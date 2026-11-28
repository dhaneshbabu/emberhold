// AI-vs-AI timing check: when each AI launches its first wave and when it reaches the enemy base.
// Usage: node tests/ai-timing.cjs [path/to/sim.js] [seeds] [maxMinutes]
const path = require('path');
const Sim = require(path.resolve(process.argv[2] || path.join(__dirname, '../src/sim.js')));
const SEEDS = +(process.argv[3] || 6), MAXMIN = +(process.argv[4] || 16);
const { TS, TPS } = Sim;
const fmt = s => s == null ? '  -  ' : (Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0')).padStart(5);
const out = {};
for (const d of ['easy', 'normal', 'hard']) {
  const launches = [], arrivals = [];
  for (let s = 1; s <= SEEDS; s++) {
    const w = Sim.create(s * 7717 + 3, { ai: [d, d] });
    const launch = [null, null], arrive = [null, null];
    const max = MAXMIN * 60 * TPS;
    for (let t = 0; t < max && w.winner < 0; t++) {
      Sim.step(w); w.events.length = 0; w.tchg.length = 0;
      for (const ai of w.ais) if (launch[ai.p] == null && ai.wave > 0) launch[ai.p] = w.tick / TPS;
      if (t % 10 === 0) {
        const tcs = []; for (const e of w.ents.values()) if (!e.u && e.k === 'tc') tcs[e.o] = e;
        for (const e of w.ents.values()) {
          if (!e.u || e.k === 'vil' || arrive[e.o] != null) continue;
          const tc = tcs[1 - e.o]; if (tc && Math.hypot(e.x - tc.x, e.y - tc.y) < 13 * TS) arrive[e.o] = w.tick / TPS;
        }
      }
      if (launch[0] != null && launch[1] != null && arrive[0] != null && arrive[1] != null) break;
    }
    launches.push(...launch); arrivals.push(...arrive);
  }
  const avg = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; };
  out[d] = { launch: avg(launches), arrive: avg(arrivals), min: Math.min(...arrivals.filter(x => x != null)), max: Math.max(...arrivals.filter(x => x != null)), missing: arrivals.filter(x => x == null).length };
  console.log(d.padEnd(7), 'launch', fmt(out[d].launch), ' arrive', fmt(out[d].arrive), ' (range', fmt(out[d].min), '-', fmt(out[d].max) + ')', out[d].missing ? ' no-arrival:' + out[d].missing : '');
}
