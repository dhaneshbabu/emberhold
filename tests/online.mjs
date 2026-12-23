// Online play end to end with a local PeerServer and three browser tabs:
// host a room, join by code, the lobby (names, map, Start), the host's game clock at a low frame rate, the round-trip readout, chat, map pings,
// orders and snapshots, a third player refused, a stalled guest, a dropped link that rejoins by itself, a guest who closes the tab and comes back
// with the same code, a rematch through the lobby, and leaving.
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
const tab = async name => {
  const T = await preparePage(browser, { w: 900, h: 560, logs: !!process.env.LOGS }); await T.page.goto(url); await T.page.waitForFunction(() => window.__booted === 1, null, { timeout: 300000 });
  await T.page.evaluate(n => { document.querySelector('[data-map="grass"]').click(); const i = document.getElementById('myName'); i.value = n; i.dispatchEvent(new Event('input')); }, name || '');
  return T;
};
const click = (T, id) => T.page.evaluate(id => document.getElementById(id).click(), id);
const joinAs = async (T, code) => { await click(T, 'bOnline'); await T.page.waitForFunction(() => !!window.Peer, null, { timeout: 15000 }); await T.page.evaluate(c => { document.getElementById('joinCode').value = c; document.getElementById('joinF').requestSubmit(); }, code); };
const tick = T => T.page.evaluate(() => window.__game.W ? window.__game.W.tick : -1);
const waitTicks = async (T, n, ms = 90000) => { const t0 = await tick(T); await T.page.waitForFunction(([t0, n]) => window.__game.W.tick >= t0 + n, [t0, n], { timeout: ms }); };
const waitHidden = (T, sel, hidden, ms) => T.page.waitForFunction(([s, h]) => document.querySelector(s).hidden === h, [sel, hidden], { timeout: ms });
const vilOf = (T, o) => T.page.evaluate(o => { const v = [...window.__game.W.ents.values()].find(e => e.u && e.o === o && e.k === 'vil' && !e.gar); return v && { id: v.id, x: v.x, y: v.y }; }, o);
const dist = (T, v) => T.page.evaluate(v => { const e = window.__game.W.ents.get(v.id); return e ? Math.hypot(e.x - v.x, e.y - v.y) : -1; }, v);
const room = T => T.page.evaluate(() => window.__game.room());
const text = (T, id) => T.page.textContent('#' + id);
const shot = (T, name) => T.page.screenshot({ path: '/tmp/eh/online-' + name + '.png' }).catch(() => { });
let A, B, C, D;
try {
  A = await tab('Ana'); B = await tab('Ben');
  await click(A, 'bOnline'); await A.page.waitForFunction(() => !!window.Peer, null, { timeout: 15000 }); await click(A, 'bHost');
  await A.page.waitForFunction(() => document.getElementById('codeV').textContent.length === 4, null, { timeout: 60000 });
  const code = await A.page.textContent('#codeV'); ok(/^[A-HJ-NP-Z]{4}$/.test(code), 'room code shown in the lobby: ' + code);
  ok(await A.page.evaluate(() => document.getElementById('bStart').disabled), 'Start waits for a friend: "' + await text(A, 'bStartS') + '"');

  // The lobby: the host sees who joined and starts when ready; the guest sees the map the host picks
  await joinAs(B, code.toLowerCase());
  await A.page.waitForFunction(() => !document.getElementById('bStart').disabled, null, { timeout: 180000 });
  const seatsA = (await text(A, 'seats')).replace(/\s+/g, ' ');
  ok(/Ana/.test(seatsA) && /Ben/.test(seatsA), 'host lobby lists both players: "' + seatsA + '"');
  await B.page.waitForFunction(() => !document.getElementById('mLobby').hidden && /Grassland/.test(document.getElementById('lobMapG').textContent), null, { timeout: 60000 });
  ok(/Ana/.test(await text(B, 'seats')) && await B.page.evaluate(() => !document.getElementById('bStart').offsetParent && !document.getElementById('lobMaps').offsetParent) && await A.page.evaluate(() => !!document.getElementById('bStart').offsetParent), 'guest lobby shows the host and the map, with no Start button or map choice on screen');
  await shot(A, 'lobby-host'); await shot(B, 'lobby-guest');
  await A.page.evaluate(() => document.querySelector('#lobMaps [data-map="lakes"]').click());
  await B.page.waitForFunction(() => /Lakes/.test(document.getElementById('lobMapG').textContent), null, { timeout: 60000 });
  ok(true, 'guest sees the host change the map: "' + await text(B, 'lobMapG') + '"');
  // The room's layout: the guest's picture and backdrop show the host's seed for the picked map, and the match starts on it
  const lay = async () => { const a = await room(A), b = await room(B); return { hostSeed: a.seeds.lakes, guestSeed: b.lobbySeed, a: a.demoSig, b: b.demoSig, wa: await A.page.evaluate(() => window.__game.W.seed), wb: await B.page.evaluate(() => window.__game.W.seed) }; };
  await B.page.waitForFunction(s => window.__game.room().demoSig === s, 'lakes:' + (await room(A)).seeds.lakes, { timeout: 120000 });
  const L1 = await lay();
  ok(L1.hostSeed === L1.guestSeed && L1.a === 'lakes:' + L1.hostSeed && L1.a === L1.b && L1.wa === L1.wb, 'both tabs show the same Lakes layout in the backdrop (seed ' + L1.hostSeed + ')');
  ok(await B.page.evaluate(s => window.__game.room().lobbySeed === s, L1.hostSeed) && await B.page.evaluate(() => { const c = document.querySelector('#lobMapG canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n / (c.width * c.height) > .4; }) && await B.page.evaluate(() => !!document.querySelector('#lobMapG canvas').offsetParent), 'the guest sees the host\'s map picture in the room');
  await shot(A, 'lobby-lakes-host'); await shot(B, 'lobby-lakes-guest');
  await A.page.evaluate(() => document.querySelector('#lobMaps [data-map="grass"]').click());
  await B.page.waitForFunction(() => /Grassland/.test(document.getElementById('lobMapG').textContent), null, { timeout: 60000 });
  const roomSeed = (await room(A)).seeds.grass;
  await B.page.waitForFunction(s => window.__game.room().lobbySeed === s, roomSeed, { timeout: 60000 });
  await sleep(1500);
  ok(await A.page.evaluate(() => window.__game.mode) === 'demo' && await B.page.evaluate(() => window.__game.mode) === 'demo', 'nothing starts until the host presses Start');
  await click(A, 'bStart');
  await A.page.waitForFunction(() => window.__game.mode === 'host', null, { timeout: 120000 });
  await B.page.waitForFunction(() => window.__game.mode === 'guest' && window.__game.W.ents.size > 5, null, { timeout: 180000 });
  ok(await A.page.evaluate(() => window.__game.W.map) === 'grass', 'match started on both tabs, on Grassland');
  ok(await A.page.evaluate(() => window.__game.W.seed) === roomSeed && await B.page.evaluate(() => window.__game.W.seed) === roomSeed, 'both tabs started on the seed the room showed (' + roomSeed + ')');
  ok((await room(A)).seeds.grass !== roomSeed, 'the host rolled fresh land for a rematch on Grassland');
  const seed1 = await A.page.evaluate(() => window.__game.W.seed);

  // The host's game clock keeps up with the wall clock although SwiftShader draws under 2 frames a second
  const rate = await A.page.evaluate(() => new Promise(r => { const W = window.__game.W, k0 = W.tick, t0 = performance.now(); setTimeout(() => r((W.tick - k0) / ((performance.now() - t0) / 1000)), 6000); }));
  const fps = await A.page.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); }));
  ok(rate > 17, 'host simulation runs at ' + rate.toFixed(1) + ' ticks/s (full speed is 20) while drawing ' + fps.toFixed(1) + ' fps');
  // Both tabs share this computer, so the link counts as local: the host sends a snapshot every tick, and the guest's delay adapts
  await A.page.waitForFunction(() => window.__game.room().snapEvery === 1, null, { timeout: 30000 });
  const sps = await B.page.evaluate(() => new Promise(r => { const n0 = window.__game.room().snaps, t0 = performance.now(); setTimeout(() => r((window.__game.room().snaps - n0) / ((performance.now() - t0) / 1000)), 5000); }));
  const pd = (await room(B)).playDelay;
  ok(sps > 15 && pd >= 40 && pd <= 500, 'local link: guest receives ' + sps.toFixed(1) + ' snapshots/s (20 at full speed); its playback delay adapted to ' + pd + ' ms for this host\'s bursts');

  // Link type and round trip in the top bar
  await A.page.waitForFunction(() => /\d+ ms/.test(document.getElementById('side').textContent), null, { timeout: 30000 });
  await B.page.waitForFunction(() => /\d+ ms/.test(document.getElementById('side').textContent), null, { timeout: 30000 });
  ok(true, 'host shows "' + await text(A, 'side') + '", guest shows "' + await text(B, 'side') + '"');

  // Chat: Enter opens the box, Enter sends; both sides see the line with the sender's name
  await A.page.keyboard.press('Enter'); await A.page.waitForFunction(() => document.activeElement && document.activeElement.id === 'chatIn', null, { timeout: 20000 });
  await A.page.keyboard.press('b');   // typing must not ring the town bell
  await A.page.keyboard.insertText('ello from Ana'); await A.page.keyboard.press('Enter');
  await B.page.waitForFunction(() => window.__game.room().chat.some(l => l === 'Ana:bello from Ana'), null, { timeout: 30000 });
  ok(!(await A.page.evaluate(() => window.__game.W.players[0].bell)) && !(await B.page.evaluate(() => document.getElementById('chat').hidden)), 'guest got the host\'s chat line (and typing "b" did not ring the bell)');
  await shot(B, 'chat-guest');
  await B.page.keyboard.press('Enter'); await B.page.waitForFunction(() => document.activeElement && document.activeElement.id === 'chatIn', null, { timeout: 20000 });
  await B.page.keyboard.insertText('<b>hi</b> from Ben'); await B.page.keyboard.press('Enter');
  await A.page.waitForFunction(() => window.__game.room().chat.some(l => l === 'Ben:<b>hi</b> from Ben'), null, { timeout: 30000 });
  ok(await A.page.evaluate(() => !document.querySelector('#chatLog b b')), 'host got the guest\'s reply, shown as plain text');

  // Map pings: Option-click on the map and on the minimap
  await B.page.keyboard.down('Alt'); await B.page.mouse.click(450, 200); await B.page.keyboard.up('Alt');
  await A.page.waitForFunction(() => window.__game.room().pings.some(p => p.o === 1), null, { timeout: 30000 });
  const [rb, ra] = await Promise.all([room(B), room(A)]), pb = rb.pings.find(p => p.o === 1), pa = ra.pings.find(p => p.o === 1);
  await Promise.all([shot(A, 'ping-host-sees-guest'), shot(B, 'ping-guest-own')]);
  ok(pb && pa && Math.abs(pa.x - pb.x) <= 1 && Math.abs(pa.y - pb.y) <= 1, 'guest\'s Option-click pinged the same spot on both screens (' + (pa && pa.x) + ', ' + (pa && pa.y) + ')');
  const mmBox = await A.page.evaluate(() => { const r = document.getElementById('mm').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await A.page.keyboard.down('Alt'); await A.page.mouse.click(mmBox.x, mmBox.y); await A.page.keyboard.up('Alt');
  await B.page.waitForFunction(() => window.__game.room().pings.some(p => p.o === 0), null, { timeout: 30000 });
  const pm = (await room(B)).pings.find(p => p.o === 0);
  await shot(B, 'ping-guest-sees-host');
  ok(pm && Math.abs(pm.x - 1024) < 80 && Math.abs(pm.y - 1024) < 80, 'host\'s Option-click on the minimap centre pinged mid-map (' + (pm && pm.x) + ', ' + (pm && pm.y) + ')');

  // Orders from the guest reach the host and come back in snapshots
  let v = await vilOf(B, 1);
  await B.page.evaluate(v => window.__game.issue({ c: 'move', ids: [v.id], x: v.x - 96, y: v.y - 96 }), v);
  await waitTicks(A, 60); await sleep(1500);
  ok(await dist(A, v) > 40 && await dist(B, v) > 40, 'guest order moved its villager on host and guest');

  // A third player can't join a match under way, and the match carries on
  D = await tab('Dee'); await joinAs(D, code);
  await D.page.waitForFunction(() => /already started/.test(document.getElementById('onText').textContent), null, { timeout: 120000 });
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
  C = await tab('Ben'); await joinAs(C, code);
  await C.page.waitForFunction(() => window.__game.mode === 'guest' && window.__game.W.ents.size > 5, null, { timeout: 180000 });
  await waitHidden(A, '#netWait', true, 15000); await sleep(1500);
  const same = await C.page.evaluate(t => Array.from(window.__game.W.tiles).join('') === t, tilesBefore);
  const tickGap = Math.abs(await tick(A) - await tick(C));
  ok(same && tickGap < 80, 'a fresh tab rejoined the same match (tiles match, tick gap ' + tickGap + ')');

  // The match ends with both still connected: the guest asks for a rematch, the host takes both back to the room, changes the map and starts
  // The game ends on an odd tick, which carries no regular snapshot: the result must still reach the guest
  const endTick = await A.page.evaluate(() => { const g = window.__game; g.hold(true); if (g.W.tick % 2 === 1) g.advance(1); g.W.winner = 0; g.advance(1); g.hold(false); return g.W.tick; });
  await A.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 30000 });
  await C.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 30000 });
  ok(endTick % 2 === 1 && await A.page.evaluate(() => !document.getElementById('bRematch').hidden) && await C.page.evaluate(() => !document.getElementById('bRematch').hidden), 'game ended on odd tick ' + endTick + ' and both end screens offer a rematch ("' + await text(A, 'endT') + '" / "' + await text(C, 'endT') + '")');
  await click(C, 'bRematch');
  await A.page.waitForFunction(() => /wants a rematch/.test(document.getElementById('endR').textContent), null, { timeout: 30000 });
  ok(/Waiting for Ana/.test(await text(C, 'endR')), 'host told: "' + await text(A, 'endR') + '"; guest: "' + await text(C, 'endR') + '"');
  await shot(A, 'end-host'); await shot(C, 'end-guest');
  await A.page.keyboard.press('Enter'); await A.page.waitForFunction(() => document.activeElement && document.activeElement.id === 'chatIn', null, { timeout: 20000 });
  await A.page.keyboard.insertText('gg'); await A.page.keyboard.press('Enter');
  await C.page.waitForFunction(() => window.__game.room().chat.some(l => l === 'Ana:gg'), null, { timeout: 30000 });
  ok(true, 'chat still works on the end screen');
  await click(A, 'bRematch');
  await A.page.waitForFunction(() => !document.getElementById('menu').hidden && !document.getElementById('mLobby').hidden, null, { timeout: 30000 });
  await C.page.waitForFunction(() => !document.getElementById('menu').hidden && !document.getElementById('mLobby').hidden, null, { timeout: 60000 });
  ok(/rematch/.test(await text(C, 'lobText')) && !(await A.page.evaluate(() => document.getElementById('bStart').disabled)), 'both back in the room: guest sees "' + await text(C, 'lobText') + '"');
  await shot(A, 'rematch-lobby-host');
  await A.page.evaluate(() => document.querySelector('#lobMaps [data-map="river"]').click());
  await C.page.waitForFunction(() => /River/.test(document.getElementById('lobMapG').textContent), null, { timeout: 60000 });
  await click(A, 'bStart');
  await A.page.waitForFunction(() => window.__game.mode === 'host' && document.getElementById('menu').hidden, null, { timeout: 120000 });
  await C.page.waitForFunction(() => window.__game.mode === 'guest' && window.__game.W.ents.size > 5, null, { timeout: 180000 });
  const m2 = await A.page.evaluate(() => ({ map: window.__game.W.map, seed: window.__game.W.seed })), cm = await C.page.evaluate(() => window.__game.W.map);
  ok(m2.map === 'river' && cm === 'river' && m2.seed !== seed1, 'rematch started on River with a new seed on both tabs');
  v = await vilOf(C, 1);
  await C.page.evaluate(v => window.__game.issue({ c: 'move', ids: [v.id], x: v.x - 80, y: v.y - 80 }), v);
  await waitTicks(A, 60); await sleep(1500);
  ok(await dist(A, v) > 30, 'guest orders work in the rematch');

  // Leaving ends the match for the other side
  await C.page.evaluate(() => { const b = document.getElementById('bQuit'); b.click(); b.click(); });
  await A.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 10000 });
  ok(await A.page.textContent('#endS') === 'Your friend left the game.' && await A.page.evaluate(() => document.getElementById('bRematch').hidden), 'host told: "' + await A.page.textContent('#endS') + '", and no rematch offered');
} catch (e) { ok(false, 'ERROR ' + e.message.split('\n')[0]); }
const errs = [A, B, C, D].filter(Boolean).flatMap(T => T.errs);
console.log('page errors:', errs.slice(0, 8).join(' | ') || 'none');
console.log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
await browser.close(); srv.close(); ps.kill();
