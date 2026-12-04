// Two browsers play through the built LAN server: the lobby and Start, a guest order reaching the host, snapshots, chat and the round trip
// through the relay, a rematch, and the guest leaving.
import { spawn } from 'node:child_process';
import { launch, preparePage } from '../tools/pw.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 8391, srv = spawn('node', [new URL('../server/emberhold-server.js', import.meta.url).pathname, String(port)]);
let out = ''; srv.stdout.on('data', d => out += d); srv.stderr.on('data', d => out += d);
await sleep(600);
const browser = await launch();
const A = await preparePage(browser, { w: 1280, h: 800 }), B = await preparePage(browser, { w: 1280, h: 800 });
const res = []; const ok = (c, m) => { res.push(c); console.log((c ? 'PASS ' : 'FAIL ') + m); };
const text = (P, id) => P.page.evaluate(id => document.getElementById(id).textContent, id);
const startFromLobby = async () => {
  await A.page.waitForFunction(() => !document.getElementById('bStart').disabled, null, { timeout: 30000 });
  await A.page.evaluate(() => document.getElementById('bStart').click());
  await A.page.waitForFunction(() => window.__game.mode === 'host', null, { timeout: 15000 });
  await B.page.waitForFunction(() => window.__game.mode === 'guest' && window.__game.W && window.__game.W.ents.size > 0, null, { timeout: 30000 });
};
try {
  for (const [P, n] of [[A, 'Ana'], [B, 'Ben']]) { await P.page.goto('http://127.0.0.1:' + port + '/'); await P.page.waitForFunction(() => window.__booted === 1, null, { timeout: 60000 }); await P.page.evaluate(n => { document.querySelector('[data-map="grass"]').click(); const i = document.getElementById('myName'); i.value = n; i.dispatchEvent(new Event('input')); }, n); }
  await A.page.evaluate(() => document.getElementById('bLan').click());
  await A.page.waitForFunction(() => !document.getElementById('mLobby').hidden, null, { timeout: 15000 });
  ok(/open/.test(await text(A, 'lobText')) && await A.page.evaluate(() => document.getElementById('codeBox').hidden), 'host lobby explains how to join: "' + await text(A, 'lobText') + '"');
  await B.page.evaluate(() => document.getElementById('bLan').click());
  await B.page.waitForFunction(() => !document.getElementById('mLobby').hidden && /Ana/.test(document.getElementById('seats').textContent), null, { timeout: 30000 });
  await A.page.waitForFunction(() => /Ben/.test(document.getElementById('seats').textContent), null, { timeout: 30000 });
  await B.page.screenshot({ path: '/tmp/eh/lan-lobby-guest.png' });
  ok(await B.page.evaluate(() => !document.getElementById('bStart').offsetParent) && await A.page.evaluate(() => !!document.getElementById('bStart').offsetParent), 'only the host sees the Start button');
  ok(true, 'both lobbies list both players: "' + (await text(A, 'seats')).replace(/\s+/g, ' ') + '"');
  await startFromLobby();
  ok(true, 'match started on both after the host pressed Start');
  const vil = await B.page.evaluate(() => { const v = [...window.__game.W.ents.values()].find(e => e.u && e.o === 1); return { id: v.id, x: v.x, y: v.y }; });
  const t0 = await A.page.evaluate(() => window.__game.W.tick);
  await B.page.evaluate(v => window.__game.issue({ c: 'move', ids: [v.id], x: v.x - 96, y: v.y - 96 }), vil);
  await A.page.waitForFunction(t0 => window.__game.W.tick > t0 + 60, t0, { timeout: 60000 }); await sleep(1500);
  const moved = await A.page.evaluate(v => { const e = window.__game.W.ents.get(v.id); return e ? Math.hypot(e.x - v.x, e.y - v.y) : -1; }, vil);
  ok(moved > 40, 'guest order moved its villager on the host (' + moved.toFixed(0) + ' px)');
  const seen = await B.page.evaluate(v => { const e = window.__game.W.ents.get(v.id); return e ? Math.hypot(e.x - v.x, e.y - v.y) : -1; }, vil);
  ok(seen > 40, 'guest sees the move through snapshots (' + seen.toFixed(0) + ' px)');
  await B.page.keyboard.press('Enter'); await B.page.waitForFunction(() => document.activeElement && document.activeElement.id === 'chatIn', null, { timeout: 20000 });
  await B.page.keyboard.insertText('over the network'); await B.page.keyboard.press('Enter');
  await A.page.waitForFunction(() => window.__game.room().chat.includes('Ben:over the network'), null, { timeout: 20000 });
  await A.page.waitForFunction(() => /\d+ ms/.test(document.getElementById('side').textContent), null, { timeout: 20000 });
  const sps = await B.page.evaluate(() => new Promise(r => { const n0 = window.__game.room().snaps, t0 = performance.now(); setTimeout(() => r((window.__game.room().snaps - n0) / ((performance.now() - t0) / 1000)), 5000); }));
  ok(/Through the LAN server · \d+ ms/.test(await text(A, 'side')) && sps > 15, 'chat through the relay; host shows "' + await text(A, 'side') + '"; guest receives ' + sps.toFixed(1) + ' snapshots/s');
  await A.page.evaluate(() => { const g = window.__game; g.hold(true); if (g.W.tick % 2 === 1) g.advance(1); g.W.winner = 1; g.advance(1); g.hold(false); });   // ends on an odd tick
  await B.page.waitForFunction(() => !document.getElementById('end').hidden && !document.getElementById('bRematch').hidden, null, { timeout: 30000 });
  await A.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 30000 });
  await A.page.evaluate(() => document.getElementById('bRematch').click());
  await B.page.waitForFunction(() => !document.getElementById('menu').hidden && !document.getElementById('mLobby').hidden, null, { timeout: 30000 });
  await startFromLobby();
  ok(await A.page.evaluate(() => window.__game.W.tick) < 400, 'rematch through the lobby started a fresh game');
  await B.page.evaluate(() => { const b = document.getElementById('bQuit'); b.click(); b.click(); });
  await A.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 8000 });
  ok(await text(A, 'endT') === 'Victory', 'host gets Victory when the guest leaves: "' + await text(A, 'endS') + '"');
} catch (e) { ok(false, 'ERROR ' + e.message.split('\n')[0]); }
console.log('page errors:', [...A.errs, ...B.errs].slice(0, 6).join(' | ') || 'none');
console.log('server log:\n' + out.trim().split('\n').map(l => '  ' + l).join('\n'));
console.log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
await browser.close(); srv.kill();
