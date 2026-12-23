// Team game in an online room: the host and a friend together against two computers.
// The room's game type and four-town map picture, both tabs on the same layout, shared vision with the ally, ally units shown but not
// commandable, a fallen Town Center (army fights on, no building, resources to the ally), the end screen for four, and a friend who leaves
// handing their side to the host. Needs the local PeerServer like tests/online.mjs.
import { spawn } from 'node:child_process';
import { serve, launch, preparePage } from '../tools/pw.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const root = new URL('..', import.meta.url).pathname;
const peerPort = 9124, ps = spawn('/home/claude/tooling/node_modules/.bin/peerjs', ['--port', String(peerPort), '--host', '127.0.0.1']);
const srv = await serve(root), url = 'http://127.0.0.1:' + srv.address().port + '/index.html?peerhost=127.0.0.1&peerport=' + peerPort;
await sleep(1500);
const browser = await launch(['--disable-features=WebRtcHideLocalIpsWithMdns']);
const res = []; const ok = (c, m) => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + m); };
const errs = [];
const tab = async name => {
  const T = await preparePage(browser, { w: 900, h: 560, logs: !!process.env.LOGS }); T.page.on('pageerror', e => errs.push(name + ': ' + e.message));
  await T.page.goto(url); await T.page.waitForFunction(() => window.__booted === 1, null, { timeout: 300000 });
  await T.page.evaluate(n => { document.querySelector('[data-map="grass"]').click(); const i = document.getElementById('myName'); i.value = n; i.dispatchEvent(new Event('input')); }, name);
  return T;
};
const click = (T, id) => T.page.evaluate(id => document.getElementById(id).click(), id);
const room = T => T.page.evaluate(() => window.__game.room());
const text = (T, id) => T.page.textContent('#' + id);
const shot = (T, name) => T.page.screenshot({ path: '/tmp/eh/coop-' + name + '.png' }).catch(() => { });
const ev = (T, f, a) => T.page.evaluate(f, a);
let A, B;
try {
  A = await tab('Ana'); B = await tab('Ben');
  await click(A, 'bOnline'); await A.page.waitForFunction(() => !!window.Peer, null, { timeout: 15000 }); await click(A, 'bHost');
  await A.page.waitForFunction(() => document.getElementById('codeV').textContent.length === 4, null, { timeout: 60000 });
  const code = await A.page.textContent('#codeV');
  await click(B, 'bOnline'); await B.page.waitForFunction(() => !!window.Peer, null, { timeout: 15000 });
  await ev(B, c => { document.getElementById('joinCode').value = c; document.getElementById('joinF').requestSubmit(); }, code);
  await A.page.waitForFunction(() => !document.getElementById('bStart').disabled, null, { timeout: 180000 });
  await B.page.waitForFunction(() => !document.getElementById('mLobby').hidden, null, { timeout: 60000 });

  // the host picks the team game and River; the guest's room follows
  await ev(A, () => { document.querySelector('[data-team="4"]').click(); document.querySelector('#lobMaps [data-map="river"]').click(); });
  await B.page.waitForFunction(() => /2 v 2, with two computers/.test(document.getElementById('lobTeamG').textContent) && /River/.test(document.getElementById('lobMapG').textContent), null, { timeout: 60000 });
  const seatsA = (await text(A, 'seats')).replace(/\s+/g, ' '), seatsB = (await text(B, 'seats')).replace(/\s+/g, ' ');
  ok(/Your team.*Ana.*Ben.*Against you.*Computer.*Green.*Standard.*Computer.*Yellow/.test(seatsA) && /Computer.*Yellow/.test(seatsB), 'both rooms list the teams: "' + seatsA + '"');
  ok(await ev(A, () => !document.getElementById('lobDiff').hidden && document.querySelector('[data-tdiff="normal"]').classList.contains('on')), 'the host can pick the computers\' difficulty, Standard (suggested) by default');
  const rs = (await room(A)).seeds.river;
  await B.page.waitForFunction(s => window.__game.room().demoSig === 'river:' + s + ':4', rs, { timeout: 180000 });
  const bd = await Promise.all([A, B].map(T => ev(T, () => ({ n: window.__game.W.n, seed: window.__game.W.seed, tcs: [...window.__game.W.ents.values()].filter(e => e.k === 'tc' && !e.u).length }))));
  ok(bd[0].n === 4 && bd[1].n === 4 && bd[0].seed === bd[1].seed, 'both backdrops play the four-town River layout (seed ' + bd[0].seed + ', ' + bd[0].tcs + ' TCs left standing in the demo)');
  // the pictures show four town markers in four colours
  const marks = await Promise.all([[A, '#lobMaps [data-map="river"] canvas'], [B, '#lobMapG canvas']].map(([T, sel]) => ev(T, ([sel, seed]) => {
    const c = document.querySelector(sel), x = c.getContext('2d'), k = c.width / (2 * Sim.MW), g = Sim.genMap(seed, 'river', 4);
    return g.bases.map(([tx, ty]) => { const cx = tx + 1.5, cy = ty + 1.5, d = x.getImageData(Math.round((cx - cy) * k + c.width / 2), Math.round((cx + cy) * k / 2), 1, 1).data; return [d[0], d[1], d[2]].join(','); });
  }, [sel, rs])));
  const want = ['63,130,224', '220,76,62', '63,174,84', '226,189,44'], near = (s, h) => s.split(',').every((v, i) => Math.abs(+v - +h.split(',')[i]) < 30);
  ok(marks.every(m => m.every((s, i) => near(s, want[i]))), 'host\'s and guest\'s pictures mark four towns in blue, red, green and yellow: ' + marks.map(m => m.join(' ')).join(' / '));
  await shot(A, 'lobby-host'); await shot(B, 'lobby-guest');

  // start: both on the room's seed, four players, the guest is Red on the host's team
  await click(A, 'bStart');
  await A.page.waitForFunction(() => window.__game.mode === 'host', null, { timeout: 120000 });
  await B.page.waitForFunction(() => window.__game.mode === 'guest' && window.__game.W.ents.size > 12, null, { timeout: 180000 });
  const g0 = await ev(A, () => { const W = window.__game.W; return { n: W.n, seed: W.seed, map: W.map, ais: W.ais.map(a => a.p + ':' + a.D.t0), team: W.team.join() }; });
  const g1 = await ev(B, () => { const W = window.__game.W; return { n: W.n, seed: W.seed, map: W.map, team: W.team.join() }; });
  ok(g0.n === 4 && g1.n === 4 && g0.seed === rs && g1.seed === rs && g0.map === 'river' && g0.team === '0,0,1,1', 'match started for four on the room\'s River layout (seed ' + rs + ')');
  ok(g0.ais.length === 2 && g0.ais[0].startsWith('2:') && g0.ais[1].startsWith('3:'), 'the host runs two computer players, Green and Yellow (' + g0.ais.join(' ') + ')');
  await sleep(4000);
  // shared vision: the guest sees the host's Town Center area; the enemy towns stay hidden
  const vis = await ev(B, () => {
    const g = window.__game, W = g.W, tcs = [...W.ents.values()].filter(e => e.k === 'tc'), at = e => g.vis[Math.floor(e.y / Sim.TS) * Sim.MW + Math.floor(e.x / Sim.TS)];
    return tcs.map(e => e.o + ':' + at(e)).sort().join(' ');
  });
  ok(vis === '0:1 1:1 2:0 3:0', 'guest sees its own town and the host\'s, not the computers\' (' + vis + ')');
  // ally units: shown as "Ally", no buttons, and orders for them do nothing
  const ally = await ev(B, () => { const g = window.__game, W = g.W, v = [...W.ents.values()].find(e => e.u && e.o === 0 && e.k === 'vil'); g.centerOn(v.x, v.y); return { id: v.id, x: v.x, y: v.y }; });
  await ev(B, id => { const g = window.__game; g.issue({ c: 'move', ids: [id], x: 100, y: 100 }); }, ally.id);
  await sleep(3000);
  const moved = await ev(A, a => { const e = window.__game.W.ents.get(a.id); return Math.hypot(e.x - 100, e.y - 100) < Math.hypot(a.x - 100, a.y - 100) - 40; }, ally);
  ok(!moved, 'the guest\'s order for the host\'s villager is ignored');
  await shot(B, 'guest-game');

  // the guest's Town Center falls: the army stays, building stops, resources flow to the host
  await ev(A, () => { const W = window.__game.W; W.players[1].res = [500, 500, 100]; });
  const before = await ev(A, () => window.__game.W.players[0].res.slice());
  const seenHost = A.page.waitForFunction(() => /Ben's Town Center has fallen/.test(document.getElementById('msgs').textContent), null, { timeout: 60000, polling: 100 }).then(() => A.page.evaluate(() => document.getElementById('msgs').textContent)).catch(() => '');
  await ev(A, () => { const W = window.__game.W, tc = [...W.ents.values()].find(e => e.k === 'tc' && e.o === 1); const s = Sim._addUnit(W, 'knight' in Sim.UD ? 'knight' : 'cav', 2, tc.x + 60, tc.y); tc.hp = 1; Sim.cmd(W, 2, { c: 'attack', ids: [s.id], t: tc.id }); });
  await B.page.waitForFunction(() => window.__game.W.players[1].out === 1, null, { timeout: 120000 });
  await B.page.waitForFunction(() => /Town Center has fallen/.test(document.getElementById('msgs').textContent), null, { timeout: 20000 }).catch(() => { });
  const fallMsg = await ev(B, () => document.getElementById('msgs').textContent);
  await shot(B, 'guest-fallen');
  const hostMsg = await seenHost;
  ok(/Your Town Center has fallen\. Your army fights on, and your resources now go to Ana/.test(fallMsg) && /Ben's Town Center has fallen/.test(hostMsg), 'both are told: guest "' + fallMsg.slice(-90) + '"');
  const noBtns = await ev(B, () => { const g = window.__game, W = g.W, v = [...W.ents.values()].find(e => e.u && e.o === 1 && e.k === 'vil'); return document.querySelectorAll('#cmds .cb:not(.empty)').length; });
  ok(noBtns === 0, 'the fallen guest has no build or train buttons');
  await sleep(1000);
  const after = await ev(A, () => ({ r0: window.__game.W.players[0].res.slice(), r1: window.__game.W.players[1].res.slice(), win: window.__game.W.winner }));
  ok(after.win === -1 && after.r1.every(v => v === 0) && after.r0[0] >= before[0] + 450, 'guest\'s Town Center fell: the game goes on and its resources went to the host (' + after.r0.map(v => v | 0).join('/') + ')');
  const gs = await ev(B, () => { const g = window.__game, W = g.W, v = [...W.ents.values()].find(e => e.u && e.o === 1 && e.k === 'vil'); g.setSel ? 0 : 0; return { msg: document.getElementById('msg') ? document.getElementById('msg').textContent : '', v: v && v.id }; });
  if (gs.v) {
    await ev(B, id => { const g = window.__game; g.issue({ c: 'build', k: 'house', ids: [id], tx: 30, ty: 30 }); }, gs.v);
    await sleep(2500);
    ok(!(await ev(A, () => [...window.__game.W.ents.values()].some(e => e.k === 'house' && e.o === 1))), 'the fallen guest can\'t build');
  }

  // the computers' Town Centers fall: Victory for both, with a table for four
  await ev(A, () => { const W = window.__game.W; for (const tc of [...W.ents.values()].filter(e => e.k === 'tc' && e.o >= 2)) { const s = Sim._addUnit(W, 'cav', 0, tc.x + 60, tc.y); tc.hp = 1; Sim.cmd(W, 0, { c: 'attack', ids: [s.id], t: tc.id }); } });
  await A.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 120000 });
  await B.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 120000 });
  const endA = await text(A, 'endT'), endB = await text(B, 'endT'), cols = await ev(B, () => document.querySelectorAll('#endStats tr:first-child th').length);
  ok(endA === 'Victory' && endB === 'Victory' && cols === 5, 'both get Victory, with stats for four players ("' + (await text(B, 'endS')) + '")');
  await shot(B, 'end');

  // rematch, then the friend leaves mid-game: the host takes over their side
  await ev(B, () => document.getElementById('bRematch') && document.getElementById('bRematch').click());
  await sleep(1500);
  await ev(A, () => { const b = document.getElementById('bRematch'); if (b) b.click(); });
  await A.page.waitForFunction(() => !document.getElementById('mLobby').hidden, null, { timeout: 60000 });
  await B.page.waitForFunction(() => !document.getElementById('mLobby').hidden, null, { timeout: 60000 });
  ok((await room(A)).seeds.river !== rs && /2 v 2, with two computers/.test(await text(B, 'lobTeamG')), 'back in the room: still a team game, on fresh land');
  await click(A, 'bStart');
  await B.page.waitForFunction(() => window.__game.mode === 'guest' && window.__game.W.ents.size > 12 && !window.__game.W.players[1].out, null, { timeout: 180000 });
  await sleep(3000);
  const mine1 = await ev(A, () => [...window.__game.W.ents.values()].filter(e => e.o === 1).length);
  await ev(B, () => { const q = document.getElementById('bQuit'); q.click(); q.click(); });
  await A.page.waitForFunction(() => window.__game.W.players[1].gone === 1, null, { timeout: 60000 });
  const took = await ev(A, () => ({ wait: !document.getElementById('netWait').hidden, red: [...window.__game.W.ents.values()].filter(e => e.o === 1).length, tcs: [...window.__game.W.ents.values()].filter(e => e.k === 'tc' && e.o === 0).length, over: !document.getElementById('end').hidden, mode: window.__game.mode }));
  await sleep(6000); took.wait = await ev(A, () => !document.getElementById('netWait').hidden);
  ok(took.red === 0 && took.tcs === 2 && !took.over && took.mode === 'host' && !took.wait, 'the friend left: the host took over their ' + mine1 + ' units and buildings, both Town Centers, and the game goes on without waiting for them');
  await sleep(1500); await shot(A, 'host-takeover');
} catch (e) { console.log('SCENARIO ERROR', e.stack || e); res.push(false); }
function log2(s) { console.log('  ' + s); }
console.log('page errors:', errs.slice(0, 8).join(' | ') || 'none');
console.log(res.every(Boolean) && !errs.length ? 'ALL PASS' : 'SOME FAILED');
await browser.close(); srv.close(); ps.kill();
