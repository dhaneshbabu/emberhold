// The guest's adaptive playback delay (NET.playback) fed with made-up arrival patterns: a quiet local network, a jittery internet link,
// a host whose frame rate has dropped to 4 fps (snapshots in bursts), Wi-Fi with frequent spikes, and a host that pauses and resumes.
// For each: the delay it settles on, and how many snapshots arrive after the moment they were due (each one is a small hitch).
const NET = require(require('path').join(__dirname, '../src/net.js'));
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
const res = []; const ok = (c, m) => { res.push(c); console.log((c ? 'PASS ' : 'FAIL ') + m); };

// sends: list of [tick, hostSendTime] in order; lat(i) gives the network delay of the i-th send. Returns the delay at the end and the late share after warm-up.
function run(sends, lat, warm = 200) {
  const p = NET.playback(), clock = 987654;   // the guest's clock is unrelated to the host's
  let late = 0, n = 0, last = -Infinity, back = 0;
  sends.forEach(([k, t], i) => {
    const arrive = Math.max(last, clock + t + lat(i)); last = arrive;   // a reliable channel delivers in order
    const at = p.at(k, arrive);
    if (i >= warm) { n++; if (at < arrive) late++; }
    back = at - arrive;
  });
  return { delay: Math.round(p.delay), late: n ? late / n : 0 };
}
const steady = (secs, every) => { const s = []; for (let k = every; k <= secs * 20; k += every) s.push([k, k * 50]); return s; };

// 1. Quiet local network: 20 snapshots a second, 3-7 ms in transit
let r = run(steady(30, 1), () => 3 + rnd() * 4);
ok(r.delay <= 45 && r.late < .02, 'quiet local network: settles at ' + r.delay + ' ms (was a fixed 110), ' + (r.late * 100).toFixed(1) + '% late');

// 2. Internet link: 10 a second, 80 ms plus up to 40 ms of jitter, and 3% of packets held up 120 ms more
r = run(steady(60, 2), () => 80 + rnd() * 40 + (rnd() < .03 ? 120 : 0));
ok(r.delay >= 55 && r.delay <= 110 && r.late < .05, 'jittery internet link: ' + r.delay + ' ms, ' + (r.late * 100).toFixed(1) + '% late');

// 3. Host drawing 4 frames a second: each frame runs 5 ticks and its snapshots leave together at the end of the frame
const burst = []; for (let f = 0; f < 240; f++) for (let j = 1; j <= 5; j++) { const k = f * 5 + j; burst.push([k, (f + 1) * 250]); }
r = run(burst, () => 3 + rnd() * 3);
ok(r.delay >= 200 && r.delay <= 260 && r.late < .05, 'host at 4 fps, snapshots in bursts: ' + r.delay + ' ms, ' + (r.late * 100).toFixed(1) + '% late (a fixed 110 ms would leave ' + (() => { let l = 0, n = 0, off = Infinity; burst.forEach(([k, t], i) => { const a = t + 3; off = Math.min(off, a - k * 50); if (i > 200) { n++; if (k * 50 + off + 110 < a) l++; } }); return Math.round(100 * l / n); })() + '% late)');

// 4. Wi-Fi where 10% of packets are held up 60 ms
r = run(steady(30, 1), () => 4 + rnd() * 4 + (rnd() < .1 ? 60 : 0));
ok(r.delay >= 80 && r.delay <= 110 && r.late < .06, 'Wi-Fi with frequent 60 ms spikes: ' + r.delay + ' ms, ' + (r.late * 100).toFixed(1) + '% late');

// 5. The host pauses for 6 s (a stalled guest) and carries on from the same tick: the estimate starts over instead of sticking at the maximum
const paused = steady(10, 1).concat(steady(10, 1).map(([k, t]) => [k + 200, t + 10000 + 6000]));
const p = NET.playback(); let i = 0, after = null;
for (const [k, t] of paused) { const arrive = 555 + t + 4; p.at(k, arrive); if (++i === 200 + 60) after = Math.round(p.delay); }
ok(after <= 60 && p.delay <= 45, 'after a 6 s pause: ' + after + ' ms three seconds later, ' + Math.round(p.delay) + ' ms after ten');

console.log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
