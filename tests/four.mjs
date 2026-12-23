// 2v2 with four people in four tabs: the lobby (seats, moving, a third player turns 1v1 into 2v2), orders, shared vision, chat and pings to an ally,
// a dropped player who gets their seat back while everyone waits, going on without someone, a side that leaves altogether, and a rematch with
// computers in the empty seats. Usage: node tests/four.mjs [code|lan]   (both by default). "code" needs the local PeerServer like tests/online.mjs.
import { spawn } from 'node:child_process';
import { serve, launch, preparePage } from '../tools/pw.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms)), root = new URL('..', import.meta.url).pathname, res = [];
const ok = (c, m) => { res.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + m); };
async function play(kind) {
  console.log('--- ' + (kind === 'lan' ? 'through the LAN server' : 'with a room code')); const lan = kind === 'lan';
  const helper = lan ? spawn('node', [root + 'server/emberhold-server.js', '8393']) : spawn('/home/claude/tooling/node_modules/.bin/peerjs', ['--port', '9125', '--host', '127.0.0.1']);
  const srv = lan ? null : await serve(root), url = lan ? 'http://127.0.0.1:8393/' : 'http://127.0.0.1:' + srv.address().port + '/index.html?peerhost=127.0.0.1&peerport=9125'; await sleep(1500);
  const browser = await launch(['--disable-features=WebRtcHideLocalIpsWithMdns']), T = {}, errs = [];
  const tab = async name => {
    const t = await preparePage(browser, { w: 1000, h: 640 }); t.page.on('pageerror', e => errs.push(name + ': ' + e.message));
    await t.page.addInitScript(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 100); });
    await t.page.goto(url); await t.page.waitForFunction(() => window.__booted === 1, null, { timeout: 300000, polling: 300 });
    await t.page.evaluate(() => { const R = window.__game.R, f = R.frame; window.__draw = on => { R.frame = on ? f : () => { }; }; window.__draw(false); });   // four software-rendered tabs on one machine: the 3D view is drawn only for pictures
    await t.page.evaluate(n => { document.querySelector('[data-map="grass"]').click(); const i = document.getElementById('myName'); i.value = n; i.dispatchEvent(new Event('input')); }, name); t.name = name; T[name] = t; return t;
  };
  const ev = (n, f, a) => T[n].page.evaluate(f, a), until = (n, f, a, ms = 60000) => T[n].page.waitForFunction(f, a, { timeout: ms, polling: 200 });
  const text = (n, id) => ev(n, id => document.getElementById(id).textContent.replace(/\s+/g, ' '), id), room = n => ev(n, () => window.__game.room()), click = (n, sel) => ev(n, s => document.querySelector(s).click(), sel);
  const names = r => r.seats.map(x => x ? x.name : '-').join(' '), shot = async (n, f) => { await ev(n, () => window.__draw(true)); await sleep(2500); await T[n].page.screenshot({ path: '/tmp/eh/four-' + kind + '-' + f + '.png' }).catch(() => { }); await ev(n, () => window.__draw(false)); };
  let code = '';
  const join = async n => { if (lan) { await click(n, '#bLan'); return; } await click(n, '#bOnline'); await until(n, () => !!window.Peer); await ev(n, c => { document.getElementById('joinCode').value = c; document.getElementById('joinF').requestSubmit(); }, code); };
  const say = async (n, s, tabKey) => { await ev(n, ([s, t]) => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); const i = document.getElementById('chatIn'); if (t) i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); i.value = s; document.getElementById('chatF').requestSubmit(); }, [s, tabKey]); };
  const chats = async s => { const out = []; for (const n in T) if ((await room(n)).chat.some(l => l.includes(s))) out.push(n); return out.join(' '); };
  const seatsAre = (w, who = Object.keys(T)) => Promise.all(who.map(n => until(n, w => window.__game.room().seats.map(x => x ? x.name : '-').join(' ') === w, w))).then(() => true, () => false);
  try {
    await tab('Ana'); await tab('Ben'); await tab('Cal');
    if (lan) await click('Ana', '#bLan'); else { await click('Ana', '#bOnline'); await until('Ana', () => !!window.Peer); await click('Ana', '#bHost'); await until('Ana', () => document.getElementById('codeV').textContent.length === 4); code = await text('Ana', 'codeV'); }
    await until('Ana', () => !document.getElementById('mLobby').hidden);
    await join('Ben'); ok(await seatsAre('Ana Ben - -', ['Ana', 'Ben']) && (await room('Ana')).teamN === 2, 'two people: a 1v1 room');
    await join('Cal'); ok(await seatsAre('Ana Ben Cal -') && (await room('Ana')).teamN === 4 && await ev('Ana', () => document.querySelector('[data-team="2"]').disabled), 'a third person turns it into 2v2, with a computer in the free seat: "' + await text('Ana', 'seats') + '"');
    await shot('Ana', 'lobby3-host'); await shot('Cal', 'lobby3-guest');
    await click('Ben', '[data-seat="3"]'); ok(await seatsAre('Ana - Cal Ben'), 'Ben clicks Sit here and changes sides; everyone sees it');
    await click('Ana', '[data-seat="2"]'); await click('Ana', '[data-seat="1"]'); ok(await seatsAre('Ana Cal - Ben'), 'the host moves Cal next to her');
    await tab('Dee'); await join('Dee'); ok(await seatsAre('Ana Cal Dee Ben') && /All four players are here/.test(await text('Ana', 'bStartS')), 'Dee takes the last seat: "' + await text('Dee', 'seats') + '"');
    await ev('Ana', () => document.querySelector('#lobMaps [data-map="grass"]').click()); await shot('Ana', 'lobby4-host'); await shot('Dee', 'lobby4-guest');
    if (lan) {   // a fifth browser, played by a bare socket
      const got = await new Promise(r => { const v = /emberhold-version" content="([^"]+)/; fetch(url).then(x => x.text()).then(t => { const w = new WebSocket('ws://127.0.0.1:8393'); w.onmessage = m => { const d = JSON.parse(m.data); if (d.t === 'role') w.send(JSON.stringify({ t: 'hello', v: v.exec(t)[1], name: 'Eve', key: 'eve', tab: 'x' })); else if (d.t === 'full') { r(d.why); w.close(); } }; }); setTimeout(() => r('nothing'), 8000); });
      ok(got === 'room', 'a fifth player is told the room is full');
    }
    // the match
    await click('Ana', '#bStart'); for (const n of ['Ben', 'Cal', 'Dee']) await until(n, () => window.__game.mode === 'guest' && window.__game.W.ents.size >= 16, null, 180000);
    const st = {}; for (const n in T) st[n] = await ev(n, () => { const g = window.__game; return { me: g.state().me, n: g.W.n, seed: g.W.seed, side: document.getElementById('side').textContent }; });
    ok(st.Ana.me === 0 && st.Cal.me === 1 && st.Dee.me === 2 && st.Ben.me === 3 && Object.values(st).every(x => x.n === 4 && x.seed === st.Ana.seed), 'everyone plays their own side of the same map: ' + Object.entries(st).map(([n, x]) => n + ' ' + x.me).join(', '));
    ok(await ev('Ana', () => window.__game.W.ais.length) === 0, 'no computer players when all four seats are taken');
    const vil = {}; for (const n of ['Ben', 'Cal', 'Dee']) { vil[n] = await ev(n, () => { const g = window.__game, me = g.state().me, v = [...g.W.ents.values()].find(e => e.k === 'vil' && e.o === me), o = [...g.W.ents.values()].find(e => e.k === 'vil' && e.o === 0); const tx = v.x + (v.x < 1024 ? 128 : -128); g.issue({ c: 'move', ids: [v.id, o.id], x: tx, y: v.y }); return { id: v.id, x: v.x, y: v.y, ana: o.id, ax: o.x, ay: o.y }; }); }
    await sleep(5000); const mv = await ev('Ana', vs => Object.values(vs).map(v => { const W = window.__game.W, a = W.ents.get(v.id), b = W.ents.get(v.ana); return [Math.hypot(a.x - v.x, a.y - v.y), Math.hypot(b.x - v.ax, b.y - v.ay)]; }), vil);
    ok(mv.every(m => m[0] > 60 && m[1] < 5), 'all three guests move their own villagers and nobody else\'s (' + mv.map(m => m[0].toFixed(0)).join(', ') + ' px; Ana\'s 0)');
    const see = n => ev(n, () => { const g = window.__game; return [...g.W.ents.values()].filter(e => e.k === 'tc').sort((a, b) => a.o - b.o).map(e => g.vis[Math.floor(e.y / 32) * 64 + Math.floor(e.x / 32)]).join(''); });
    ok(await see('Cal') === '1100' && await see('Ben') === '0011', 'Cal sees Ana\'s town, Ben sees Dee\'s, and not the other team\'s');
    await until('Ana', () => (document.getElementById('side').textContent.match(/ ms/g) || []).length === 3, null, 30000).catch(() => { }); ok(/Cal \d+ ms.*Dee \d+ ms.*Ben \d+ ms/.test(await text('Ana', 'side')), 'the host sees each guest\'s round trip: "' + await text('Ana', 'side') + '"');
    // chat and pings
    await say('Ben', 'secret plan'); await until('Dee', () => window.__game.room().chat.some(l => /secret/.test(l))); await sleep(1500);
    ok(await chats('secret plan') === 'Ben Dee', 'an ally message from Ben reaches only Dee (seen by: ' + await chats('secret plan') + ')');
    await say('Cal', 'hello all', true); await sleep(2500); ok((await chats('hello all')).split(' ').length === 4, 'after Tab, Cal\'s message reaches everyone (' + await chats('hello all') + ')');
    await say('Ana', 'psst'); await sleep(2000); ok(await chats('psst') === 'Ana Cal', 'the host\'s ally message reaches only Cal'); await shot('Cal', 'chat');
    await ev('Ben', () => { const r = document.getElementById('mm').getBoundingClientRect(); document.getElementById('mm').dispatchEvent(new MouseEvent('mousedown', { button: 0, altKey: true, bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); });
    await until('Dee', () => window.__game.room().pings.some(p => p.o === 3), null, 10000).catch(() => { }); const pg = []; for (const n in T) if ((await room(n)).pings.some(p => p.o === 3)) pg.push(n);
    ok(pg.sort().join() === 'Ben,Dee', 'Ben\'s ping is seen by Ben and Dee only (' + pg.join() + ')');
    // a dropped player: everyone waits, they come back to their own seat
    await ev('Cal', () => window.__game.net.debugConn().close());
    await until('Ana', () => /Cal's connection dropped/.test(document.getElementById('netWaitT').textContent), null, 20000); await until('Dee', () => /Cal's connection dropped/.test(document.getElementById('netWaitT').textContent), null, 20000);
    const t1 = await ev('Ana', () => window.__game.W.tick); const other = await text('Dee', 'netWaitT'); await shot('Dee', 'waiting');
    for (const n of ['Cal', 'Ana', 'Dee', 'Ben']) await until(n, () => document.getElementById('netWait').hidden, null, 60000);
    ok((await ev('Cal', () => window.__game.state().me)) === 1 && await seatsAre('Ana Cal Dee Ben'), 'Cal drops, everyone is told ("' + other + '"), and Cal is back in the same seat by himself'); await until('Ana', t => window.__game.W.tick > t + 20, t1);
    // a closed tab and a fresh browser that types the code again: only the waiting seat is free
    await T.Dee.ctx.close(); delete T.Dee; await until('Ana', () => /Dee's connection/.test(document.getElementById('netWaitT').textContent), null, 40000);
    await tab('Dee'); await join('Dee'); await until('Dee', () => window.__game.mode === 'guest' && window.__game.state().me === 2 && window.__game.W.ents.size > 10, null, 90000); for (const n of ['Ana', 'Ben']) await until(n, () => document.getElementById('netWait').hidden, null, 30000);
    ok(true, 'Dee closed the tab, opened the game in a fresh browser and is back on her side');
    // go on without someone: the teammate gets the side
    await T.Dee.ctx.close(); delete T.Dee; await until('Ana', () => !document.getElementById('netWait').hidden && !document.getElementById('bNetEnd').hidden, null, 40000); const btn = await text('Ana', 'bNetEnd'); await click('Ana', '#bNetEnd');
    await until('Ben', () => window.__game.W.players[2].gone === 1, null, 20000); await until('Ben', () => /army and town are yours/.test(document.getElementById('msgs').textContent), null, 5000).catch(() => { });
    const g = await ev('Ana', () => { const W = window.__game.W, c = [0, 0, 0, 0]; for (const e of W.ents.values()) c[e.o]++; return { c, tcs: [...W.ents.values()].filter(e => e.k === 'tc' && e.o === 3).length, over: !document.getElementById('end').hidden, wait: !document.getElementById('netWait').hidden }; });
    ok(/Go on without Dee/.test(btn) && g.c[2] === 0 && g.tcs === 2 && !g.over && !g.wait, '"' + btn + '": Ben now runs both towns (' + g.c.join(' ') + ' pieces), told "' + (await text('Ben', 'msgs')).slice(-70) + '"');
    await tab('Dee'); await join('Dee'); await until('Dee', ([id]) => /already started/.test(document.getElementById(id).textContent), [lan ? 'lanText' : 'onText'], 60000); ok(true, 'Dee, too late, is told: "' + await text('Dee', lan ? 'lanText' : 'onText') + '"');
    // the rest of the side leaves: the others win
    await ev('Ben', () => { const q = document.getElementById('bQuit'); q.click(); q.click(); }); for (const n of ['Ana', 'Cal']) await until(n, () => !document.getElementById('end').hidden, null, 30000);
    ok(await text('Ana', 'endT') === 'Victory' && await text('Cal', 'endT') === 'Victory' && /other team has left/.test(await text('Cal', 'endS')), 'Ben leaves too: Ana and Cal win ("' + await text('Cal', 'endS') + '")'); await shot('Cal', 'end');
    // rematch with whoever is there; computers take the empty seats
    await click('Cal', '#bRematch'); await until('Ana', () => /Cal wants a rematch/.test(document.getElementById('endR').textContent)); await join('Dee'); await until('Ana', () => /Dee is back|Cal wants/.test(document.getElementById('endR').textContent) && window.__game.room().seats.filter(Boolean).length === 3); await click('Ana', '#bRematch');
    ok(await seatsAre('Ana Cal Dee -', ['Ana', 'Cal', 'Dee']), 'back in the room for a rematch: "' + await text('Ana', 'seats') + '"');
    await click('Ana', '#bStart'); for (const n of ['Cal', 'Dee']) await until(n, () => window.__game.mode === 'guest' && window.__game.W.ents.size >= 16 && document.getElementById('menu').hidden, null, 120000);
    ok((await ev('Ana', () => window.__game.W.ais.map(a => a.p).join())) === '3', 'three people and one computer, who plays the empty seat');
    // the host leaves: over for everyone; on the LAN server the next player hosts
    await ev('Ana', () => { const q = document.getElementById('bQuit'); q.click(); q.click(); }); for (const n of ['Cal', 'Dee']) await until(n, () => /host left/i.test(document.getElementById('endS').textContent) && !document.getElementById('end').hidden, null, 30000); ok(true, 'the host leaves: both guests are told');
    if (lan) { await until('Cal', () => window.__game.room().role === 'host' && window.__game.room().seats.filter(Boolean).length === 2, null, 20000); await click('Cal', '#bRematch'); ok(await seatsAre('Cal Dee - -', ['Cal', 'Dee']), 'Cal hosts now, and Dee is in his room'); await click('Ana', '#bLan'); ok(await seatsAre('Cal Dee Ana -', ['Cal', 'Dee', 'Ana']), 'Ana comes back as a guest'); }
  } catch (e) { ok(false, 'ERROR ' + e.message.split('\n')[0] + ' @ ' + ((e.stack || '').match(/four\.mjs:\d+/g) || []).join(' ')); for (const n in T) console.log('   ', n, JSON.stringify(await ev(n, () => ({ mode: window.__game.mode, r: { ...window.__game.room(), seeds: 0 }, w: document.getElementById('netWaitT').textContent, l: document.getElementById('lobText').textContent, o: document.getElementById('onText').textContent, la: document.getElementById('lanText').textContent, e: document.getElementById('endR').textContent }))).slice(0, 700)); }
  console.log('page errors:', errs.slice(0, 6).join(' | ') || 'none'); if (errs.length) res.push(false);
  await browser.close(); if (srv) srv.close(); helper.kill();
}
for (const k of process.argv[2] ? [process.argv[2]] : ['code', 'lan']) await play(k);
console.log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED'); process.exit(res.every(Boolean) ? 0 : 1);
