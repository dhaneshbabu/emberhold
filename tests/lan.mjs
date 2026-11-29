// Two browsers play through the built LAN server: start, guest order reaches the host, snapshots flow, leaving ends the match.
import { spawn } from 'node:child_process';
import { launch, preparePage } from '../tools/pw.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 8391, srv = spawn('node', [new URL('../server/emberhold-server.js', import.meta.url).pathname, String(port)]);
let out = ''; srv.stdout.on('data', d => out += d); srv.stderr.on('data', d => out += d);
await sleep(600);
const browser = await launch();
const A = await preparePage(browser, { w: 1280, h: 800 }), B = await preparePage(browser, { w: 1280, h: 800 });
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
try {
  for (const P of [A, B]) { await P.page.goto('http://127.0.0.1:' + port + '/'); await P.page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 }); await P.page.evaluate(() => document.querySelector('[data-map="grass"]').click()); }
  await A.page.evaluate(() => document.getElementById('bLan').click()); await sleep(500); await B.page.evaluate(() => document.getElementById('bLan').click());
  await A.page.waitForFunction(() => window.__game.mode === 'host', null, { timeout: 15000 });
  await B.page.waitForFunction(() => window.__game.mode === 'guest' && window.__game.W && window.__game.W.ents.size > 0, null, { timeout: 15000 });
  ok(true, 'match started on both');
  const vil = await B.page.evaluate(() => { const v = [...window.__game.W.ents.values()].find(e => e.u && e.o === 1); return { id: v.id, x: v.x, y: v.y }; });
  const t0 = await A.page.evaluate(() => window.__game.W.tick);
  await B.page.evaluate(v => window.__game.issue({ c: 'move', ids: [v.id], x: v.x - 96, y: v.y - 96 }), vil);
  await A.page.waitForFunction(t0 => window.__game.W.tick > t0 + 60, t0, { timeout: 60000 }); await sleep(1500);
  const moved = await A.page.evaluate(v => { const e = window.__game.W.ents.get(v.id); return e ? Math.hypot(e.x - v.x, e.y - v.y) : -1; }, vil);
  ok(moved > 40, 'guest order moved its villager on the host (' + moved.toFixed(0) + ' px)');
  const seen = await B.page.evaluate(v => { const e = window.__game.W.ents.get(v.id); return e ? Math.hypot(e.x - v.x, e.y - v.y) : -1; }, vil);
  ok(seen > 40, 'guest sees the move through snapshots (' + seen.toFixed(0) + ' px)');
  await B.page.evaluate(() => { const b = document.getElementById('bQuit'); b.click(); b.click(); });
  await A.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 8000 });
  ok(await A.page.textContent('#endT') === 'Victory', 'host gets Victory when the guest leaves');
} catch (e) { console.log('ERROR', e.message); }
console.log('page errors:', [...A.errs, ...B.errs].slice(0, 6).join(' | ') || 'none');
console.log('server log:\n' + out.trim().split('\n').map(l => '  ' + l).join('\n'));
await browser.close(); srv.kill();
