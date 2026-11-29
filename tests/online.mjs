// Online play end to end with a local PeerServer and three browser tabs:
// host a room, join by code, orders and snapshots, a third player refused, a stalled guest, a dropped link that rejoins by itself,
// a guest who closes the tab and comes back with the same code, and leaving.
import { spawn } from 'node:child_process';
import { serve, launch, preparePage } from '../tools/pw.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const root = new URL('..', import.meta.url).pathname;
const peerPort = 9123, ps = spawn('/home/claude/tooling/node_modules/.bin/peerjs', ['--port', String(peerPort), '--host', '127.0.0.1']);
let plog = ''; ps.stdout.on('data', d => plog += d); ps.stderr.on('data', d => plog += d);
const srv = await serve(root), url = 'http://127.0.0.1:' + srv.address().port + '/index.html?peerhost=127.0.0.1&peerport=' + peerPort;
await sleep(1500);
const browser = await launch(['--disable-features=WebRtcHideLocalIpsWithMdns']);
const res = []; const ok = (c, m) => { res.push(c); console.log((c ? 'PASS ' : 'FAIL ') + m); };
const tab = async () => { const T = await preparePage(browser, { w: 900, h: 560, logs: !!process.env.LOGS }); await T.page.goto(url); await T.page.waitForFunction(() => window.__booted === 1, null, { timeout: 300000 }); await T.page.evaluate(() => document.querySelector('[data-map="grass"]').click()); return T; };
const click = (T, id) => T.page.evaluate(id => document.getElementById(id).click(), id);
const joinAs = async (T, code) => { await click(T, 'bOnline'); await T.page.waitForFunction(() => !!window.Peer, null, { timeout: 15000 }); await T.page.evaluate(c => { document.getElementById('joinCode').value = c; document.getElementById('joinF').requestSubmit(); }, code); };
const tick = T => T.page.evaluate(() => window.__game.W ? window.__game.W.tick : -1);
const waitTicks = async (T, n, ms = 90000) => { const t0 = await tick(T); await T.page.waitForFunction(([t0, n]) => window.__game.W.tick >= t0 + n, [t0, n], { timeout: ms }); };
const waitHidden = (T, sel, hidden, ms) => T.page.waitForFunction(([s, h]) => document.querySelector(s).hidden === h, [sel, hidden], { timeout: ms });
const vilOf = (T, o) => T.page.evaluate(o => { const v = [...window.__game.W.ents.values()].find(e => e.u && e.o === o && e.k === 'vil' && !e.gar); return v && { id: v.id, x: v.x, y: v.y }; }, o);
const dist = (T, v) => T.page.evaluate(v => { const e = window.__game.W.ents.get(v.id); return e ? Math.hypot(e.x - v.x, e.y - v.y) : -1; }, v);
let A, B, C, D;
try {
  A = await tab(); B = await tab();
  await click(A, 'bOnline'); await A.page.waitForFunction(() => !!window.Peer, null, { timeout: 15000 }); await click(A, 'bHost');
  await A.page.waitForFunction(() => document.getElementById('codeV').textContent.length === 4, null, { timeout: 60000 });
  const code = await A.page.textContent('#codeV'); ok(/^[A-HJ-NP-Z]{4}$/.test(code), 'room code shown: ' + code);
  await joinAs(B, code.toLowerCase());
  await A.page.waitForFunction(() => window.__game.mode === 'host', null, { timeout: 120000 });
  await B.page.waitForFunction(() => window.__game.mode === 'guest' && window.__game.W.ents.size > 5, null, { timeout: 180000 });
  ok(true, 'match started on both tabs');
  await sleep(3000);
  ok(/·/.test(await B.page.textContent('#side')), 'guest shows link type: "' + await B.page.textContent('#side') + '"');
  ok(/·/.test(await A.page.textContent('#side')), 'host shows link type: "' + await A.page.textContent('#side') + '"');
  const snapsPerSec = await B.page.evaluate(() => new Promise(r => { const W = window.__game.W, k0 = W.tick; setTimeout(() => r((W.tick - k0) / 2 / 3), 3000); }));
  console.log('  guest world advances ~' + snapsPerSec.toFixed(1) + ' snapshots/s (host is slow under SwiftShader)');

  // Orders from the guest reach the host and come back in snapshots
  let v = await vilOf(B, 1);
  await B.page.evaluate(v => window.__game.issue({ c: 'move', ids: [v.id], x: v.x - 96, y: v.y - 96 }), v);
  await waitTicks(A, 60); await sleep(1500);
  ok(await dist(A, v) > 40 && await dist(B, v) > 40, 'guest order moved its villager on host and guest');

  // A third player is told the room is full, and the match carries on
  D = await tab(); await joinAs(D, code);
  await D.page.waitForFunction(() => /two players/.test(document.getElementById('onText').textContent), null, { timeout: 120000 });
  ok(true, 'third tab told: ' + await D.page.textContent('#onText'));
  ok(await A.page.evaluate(() => document.getElementById('netWait').hidden), 'host unaffected by the third tab');
  await D.ctx.close(); D = null;

  // A guest that goes silent (frozen tab) pauses the host, which resumes by itself when it is heard again
  const freeze = B.page.evaluate(() => { const t = performance.now(); while (performance.now() - t < 7500); });
  await waitHidden(A, '#netWait', false, 9000);
  const pausedText = await A.page.textContent('#netWaitT'), tk1 = await tick(A); await sleep(1500); const tk2 = await tick(A);
  ok(/stalled/.test(pausedText) && tk2 === tk1, 'host paused while the guest was silent: "' + pausedText + '"');
  await freeze; await waitHidden(A, '#netWait', true, 15000); await waitTicks(A, 10, 30000);
  ok(true, 'host resumed on its own once the guest was heard again');

  // The link drops: both sides notice, the guest redials by itself, and play continues
  await B.page.evaluate(() => window.__game.net.debugConn().close());
  await waitHidden(A, '#netWait', false, 8000); await waitHidden(B, '#netWait', false, 8000);
  ok(/dropped/.test(await A.page.textContent('#netWaitT')), 'host saw the drop: "' + await A.page.textContent('#netWaitT') + '"');
  await waitHidden(B, '#netWait', true, 45000); await waitHidden(A, '#netWait', true, 10000);
  ok(true, 'guest rejoined by itself and both overlays cleared');
  v = await vilOf(B, 1);
  await B.page.evaluate(v => window.__game.issue({ c: 'move', ids: [v.id], x: v.x + 96, y: v.y + 64 }), v);
  await waitTicks(A, 60); await sleep(1500);
  ok(await dist(A, v) > 40, 'guest orders work after rejoining');

  // The guest closes the tab, opens the game again and types the same code
  const tilesBefore = await A.page.evaluate(() => Array.from(window.__game.W.tiles).join(''));
  await B.ctx.close(); B = null;
  await waitHidden(A, '#netWait', false, 15000);
  C = await tab(); await joinAs(C, code);
  await C.page.waitForFunction(() => window.__game.mode === 'guest' && window.__game.W.ents.size > 5, null, { timeout: 180000 });
  await waitHidden(A, '#netWait', true, 15000); await sleep(1500);
  const same = await C.page.evaluate(t => Array.from(window.__game.W.tiles).join('') === t, tilesBefore);
  const tickGap = Math.abs(await tick(A) - await tick(C));
  ok(same && tickGap < 80, 'a fresh tab rejoined the same match (tiles match, tick gap ' + tickGap + ')');

  // Leaving ends the match for the other side
  await C.page.evaluate(() => { const b = document.getElementById('bQuit'); b.click(); b.click(); });
  await A.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 10000 });
  ok(await A.page.textContent('#endS') === 'Your friend left the game.', 'host told: "' + await A.page.textContent('#endS') + '"');
} catch (e) { ok(false, 'ERROR ' + e.message.split('\n')[0]); }
const errs = [A, B, C, D].filter(Boolean).flatMap(T => T.errs);
console.log('page errors:', errs.slice(0, 8).join(' | ') || 'none');
console.log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
await browser.close(); srv.close(); ps.kill();
