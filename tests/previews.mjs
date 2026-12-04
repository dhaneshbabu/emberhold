// The main menu: every map button has a picture drawn from its layout (Random its own), the pictured layout matches the map Sim.genMap
// makes from that seed, and the menu backdrop follows the pick (Random keeps Grassland). Against the computer, picking a difficulty only
// selects it (remembered); Start game or Enter starts on the pictured layout, and that map rolls fresh land for next time.
// The online room's shared layout is covered in tests/online.mjs.
export default async ({ page, shot, sleep, url, log }) => {
  const res = []; const ok = (c, m) => { res.push(c); log((c ? 'PASS ' : 'FAIL ') + m); };
  await page.goto(url);
  await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 });
  await sleep(1500);
  // every picture has drawn something: count distinct colours and the share of the diamond that is filled
  const pics = await page.evaluate(() => [...document.querySelectorAll('#maps [data-map]')].map(b => {
    const c = b.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, cols = new Set(); let filled = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { filled++; cols.add(d[i] >> 4 << 8 | d[i + 1] >> 4 << 4 | d[i + 2] >> 4); }
    return { map: b.dataset.map, fill: filled / (c.width * c.height), cols: cols.size, w: c.getBoundingClientRect().width };
  }));
  for (const p of pics) ok(p.fill > .4 && p.fill < .6 && p.cols >= 4 && p.w >= 60, 'picture for ' + p.map + ': ' + Math.round(p.fill * 100) + '% filled (a diamond is 50%), ' + p.cols + ' colours, ' + Math.round(p.w) + ' px wide');
  // town markers sit where genMap puts the bases, in team colours (sampled at the marker centres)
  const marks = await page.evaluate(() => {
    const g = window.__game, out = [];
    for (const m of Sim.MAPS) {
      const c = document.querySelector('#maps [data-map="' + m + '"] canvas'), x = c.getContext('2d'), k = c.width / (2 * Sim.MW), lay = Sim.genMap(g.room().seeds[m], m);
      lay.bases.forEach(([tx, ty], o) => { const cx = tx + 1.5, cy = ty + 1.5, px = Math.round((cx - cy) * k + c.width / 2), py = Math.round((cx + cy) * k / 2), d = x.getImageData(px, py, 1, 1).data; out.push({ m, o, rgb: [d[0], d[1], d[2]] }); });
    }
    return out;
  });
  const near = (a, hex) => { const b = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return a.every((v, i) => Math.abs(v - b[i]) < 30); };
  ok(marks.every(k => near(k.rgb, ['#3f82e0', '#dc4c3e'][k.o])), 'town markers in team colours at the generated bases: ' + marks.map(k => k.m + k.o + ' ' + k.rgb.join(',')).join(' · '));
  await shot('/tmp/eh/previews-menu.png');
  await shot('/tmp/eh/previews-maps.png', await page.evaluate(() => { const r = document.getElementById('maps').getBoundingClientRect(); return { x: r.x - 8, y: r.y - 8, width: r.width + 16, height: r.height + 16 }; }));
  // the backdrop follows the pick, on the pictured seed
  for (const m of ['forest', 'lakes', 'river', 'grass', 'random']) {
    await page.evaluate(m => document.querySelector('#maps [data-map="' + m + '"]').click(), m);
    await sleep(1200);
    const s = await page.evaluate(() => { const g = window.__game, r = g.room(); return { mode: g.mode, map: g.W.map, seed: g.W.seed, seeds: r.seeds, pick: localStorage.getItem('emberhold.map') }; });
    const want = m === 'random' ? 'grass' : m;
    ok(s.mode === 'demo' && s.map === want && s.seed === s.seeds[m] && s.pick === m, 'picking ' + m + ' puts ' + want + ' behind the menu on the pictured seed ' + s.seed);
    if (m !== 'random') await shot('/tmp/eh/previews-backdrop-' + m + '.png');
  }
  // against the computer: picking a difficulty only selects it; Start game (or Enter) starts on the pictured layout
  await page.evaluate(() => document.querySelector('#maps [data-map="lakes"]').click()); await sleep(800);
  await page.evaluate(() => document.querySelector('[data-diff="hard"]').click()); await sleep(1500);
  const pick = await page.evaluate(() => ({ mode: window.__game.mode, on: [...document.querySelectorAll('[data-diff]')].filter(b => b.classList.contains('on')).map(b => b.dataset.diff), label: document.getElementById('bPlay').textContent, saved: localStorage.getItem('emberhold.diff') }));
  ok(pick.mode === 'demo' && pick.on.join() === 'hard' && pick.saved === 'hard', 'clicking Hard selects it and starts nothing (still ' + pick.mode + ')');
  ok(/Start game\s*Hard on Lakes/.test(pick.label), 'the Start button names the pick: "' + pick.label + '"');
  await shot('/tmp/eh/menu-start.png');
  await page.reload(); await page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 }); await sleep(1500);
  const kept = await page.evaluate(() => ({ on: [...document.querySelectorAll('[data-diff]')].filter(b => b.classList.contains('on')).map(b => b.dataset.diff).join(), map: [...document.querySelectorAll('#maps [data-map]')].filter(b => b.classList.contains('on')).map(b => b.dataset.map).join(), label: document.getElementById('bPlayS').textContent }));
  ok(kept.on === 'hard' && kept.map === 'lakes' && kept.label === 'Hard on Lakes', 'after a reload the menu still has Hard on Lakes picked');
  const want = await page.evaluate(() => ({ seed: window.__game.room().seeds.lakes, t0: Sim.create(1, { ai: [null, 'hard'] }).ais[0].D.t0 }));
  await page.evaluate(() => document.getElementById('bPlay').click()); await sleep(1000);
  const sp = await page.evaluate(() => { const g = window.__game, W = g.W; return { mode: g.mode, map: W.map, seed: W.seed, ais: W.ais.map(a => a.p + ':' + a.D.t0).join(), next: g.room().seeds.lakes }; });
  ok(sp.mode === 'sp' && sp.map === 'lakes' && sp.seed === want.seed && sp.ais === '1:' + want.t0, 'Start game starts Hard on the pictured Lakes layout (seed ' + sp.seed + ')');
  ok(sp.next !== want.seed, 'Lakes rolled fresh land for the next game');
  // back to the menu: Enter starts the next one, but not while typing a name
  await page.evaluate(() => { const q = document.getElementById('bQuit'); q.click(); q.click(); }); await sleep(1500);
  await page.focus('#myName'); await page.keyboard.press('Enter'); await sleep(800);
  ok(await page.evaluate(() => window.__game.mode) === 'demo', 'Enter in the name field doesn\'t start a game');
  await page.evaluate(() => { document.activeElement.blur(); document.querySelector('[data-diff="easy"]').click(); document.querySelector('[data-diff="easy"]').focus(); });
  const seedE = await page.evaluate(() => window.__game.room().seeds.lakes);
  await page.keyboard.press('Enter'); await sleep(1000);
  const sp2 = await page.evaluate(() => ({ mode: window.__game.mode, seed: window.__game.W.seed, t0: window.__game.W.ais[0] && window.__game.W.ais[0].D.t0, want: Sim.create(1, { ai: [null, 'easy'] }).ais[0].D.t0 }));
  ok(sp2.mode === 'sp' && sp2.seed === seedE && sp2.t0 === sp2.want, 'Enter (with the Easy button still focused) starts Easy on the new pictured layout');
  log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
};
