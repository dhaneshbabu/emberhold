// Version checks when two browsers meet, against a local PeerServer:
// 1. a page from before version checks (commit 5790302) joins a new host: the host is told the friend must refresh, and the seat is freed;
// 2. a new guest still gets in afterwards;
// 3. an out-of-date page meets an up-to-date host: each side is told who has to refresh, after asking the site which version is current;
// 4. a new guest joins an old host: the guest is told the host must refresh, and the old host's game ends instead of hanging.
// Scenarios 1 and 4 need commit 5790302 in the local git history (a shallow clone of a later commit lacks it) and are skipped without it.
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { launch, preparePage } from '../tools/pw.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const root = new URL('..', import.meta.url).pathname;
let OLD = null; try { OLD = execFileSync('git', ['-C', root, 'show', '5790302:index.html'], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { }
const fresh = readFileSync(root + 'index.html', 'utf8'), ver = /name="emberhold-version" content="([^"]+)"/.exec(fresh)[1];
const stale = fresh.replace('name="emberhold-version" content="' + ver + '"', 'name="emberhold-version" content="deadbeef"');
const peerPort = 9124, ps = spawn('/home/claude/tooling/node_modules/.bin/peerjs', ['--port', String(peerPort), '--host', '127.0.0.1']);
/* Every page comes from a real local server (pages injected by the test harness would count as public sites, and Chrome would block their
   requests to the local PeerServer). /old.html is the page from before version checks; /index.html?stale=1 is the current page with a
   different version stamp, while the page's own check (?check=) still gets the current one, as it would from the real site after an update. */
const srv = createServer((rq, rs) => {
  const u = new URL(rq.url, 'http://x'), send = (body, type) => { rs.writeHead(200, { 'Content-Type': type || 'text/html', 'Cache-Control': 'no-store' }); rs.end(body); };
  if (u.pathname === '/old.html' && OLD) return send(OLD);
  if (u.pathname === '/index.html') return send(u.searchParams.has('stale') && !u.searchParams.has('check') ? stale : fresh);
  const f = join(root, decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) { rs.writeHead(404); rs.end('nf'); return; }
  send(readFileSync(f), f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + srv.address().port, q = '?peerhost=127.0.0.1&peerport=' + peerPort;
await sleep(1500);
const browser = await launch(['--disable-features=WebRtcHideLocalIpsWithMdns']);
const res = []; const ok = (c, m) => { res.push(c); console.log((c ? 'PASS ' : 'FAIL ') + m); };
const tab = async (kind, name) => {
  const T = await preparePage(browser, { w: 900, h: 560, logs: !!process.env.LOGS });
  await T.page.goto(base + (kind === 'old' ? '/old.html' : '/index.html') + q + (kind === 'stale' ? '&stale=1' : ''));
  await T.page.waitForFunction(() => window.__booted === 1, null, { timeout: 300000 });
  await T.page.evaluate(n => { document.querySelector('[data-map="grass"]').click(); const i = document.getElementById('myName'); if (i) { i.value = n; i.dispatchEvent(new Event('input')); } }, name || '');
  return T;
};
const click = (T, id) => T.page.evaluate(id => document.getElementById(id).click(), id);
const online = async T => { await click(T, 'bOnline'); await T.page.waitForFunction(() => !!window.Peer, null, { timeout: 15000 }); };
const joinAs = async (T, code) => { await online(T); await T.page.evaluate(c => { document.getElementById('joinCode').value = c; document.getElementById('joinF').requestSubmit(); }, code); };
const hostRoom = async T => { await online(T); await click(T, 'bHost'); await T.page.waitForFunction(() => document.getElementById('codeV').textContent.length === 4, null, { timeout: 60000 }); return T.page.textContent('#codeV'); };
const text = (T, id) => T.page.evaluate(id => document.getElementById(id).textContent, id);
const tabs = [];
try {
  const A = await tab('new', 'Ana'); tabs.push(A);
  const code = await hostRoom(A);
  ok(/^[A-Z]{4}$/.test(code), 'new host opened room ' + code + ' (version ' + ver + ')');

  if (OLD) {
    const O = await tab('old'); tabs.push(O);
    await joinAs(O, code);
    await A.page.waitForFunction(() => /older version/.test(document.getElementById('lobText').textContent), null, { timeout: 120000 });
    ok(/refresh the page/.test(await text(A, 'lobText')) && new RegExp(code).test(await text(A, 'lobText')), 'host told: "' + await text(A, 'lobText') + '"');
    await O.page.waitForFunction(() => /closed the room/.test(document.getElementById('onText').textContent), null, { timeout: 60000 });
    ok(true, 'the old page was let go: "' + await text(O, 'onText') + '"');
    ok(await A.page.evaluate(() => document.getElementById('bStart').disabled && window.__game.mode === 'demo'), 'no game started with the old page');
    await O.ctx.close(); tabs.splice(tabs.indexOf(O), 1);
  } else console.log('SKIP old page joins a new host (commit 5790302 is not in this clone)');

  const B = await tab('new', 'Ben'); tabs.push(B);
  await joinAs(B, code);
  await A.page.waitForFunction(() => !document.getElementById('bStart').disabled, null, { timeout: 120000 });
  ok(/Ben/.test(await text(A, 'seats')), 'a guest with the same version gets in: "' + (await text(A, 'seats')).replace(/\s+/g, ' ') + '"');
  await click(B, 'bLobBack');
  await A.page.waitForFunction(() => document.getElementById('bStart').disabled, null, { timeout: 60000 });
  ok(/left the room/.test(await text(A, 'lobText')), 'guest left the lobby; host told: "' + await text(A, 'lobText') + '"');
  await B.ctx.close(); tabs.splice(tabs.indexOf(B), 1);

  const S = await tab('stale', 'Sam'); tabs.push(S);
  ok(await S.page.evaluate(() => document.querySelector('meta[name="emberhold-version"]').content) === 'deadbeef', 'out-of-date page loaded (version deadbeef)');
  await joinAs(S, code);
  await S.page.waitForFunction(() => /out of date/.test(document.getElementById('onText').textContent), null, { timeout: 120000 });
  ok(/This page is out of date/.test(await text(S, 'onText')), 'out-of-date guest told: "' + await text(S, 'onText') + '"');
  await A.page.waitForFunction(() => /out of date/.test(document.getElementById('lobText').textContent), null, { timeout: 60000 });
  ok(/Your friend's page is out of date/.test(await text(A, 'lobText')), 'host told: "' + await text(A, 'lobText') + '"');
  await S.ctx.close(); tabs.splice(tabs.indexOf(S), 1);
  await A.ctx.close(); tabs.splice(tabs.indexOf(A), 1);

  if (OLD) {
    const OH = await tab('old'); tabs.push(OH);
    await online(OH); await click(OH, 'bHost');
    await OH.page.waitForFunction(() => document.getElementById('codeV').textContent.length === 4, null, { timeout: 60000 });
    const ocode = await OH.page.textContent('#codeV');
    const N = await tab('new', 'Nia'); tabs.push(N);
    await joinAs(N, ocode);
    await N.page.waitForFunction(() => /older version/.test(document.getElementById('onText').textContent), null, { timeout: 120000 });
    ok(/host the game again/.test(await text(N, 'onText')) && await N.page.evaluate(() => window.__game.mode === 'demo'), 'new guest told: "' + await text(N, 'onText') + '"');
    await OH.page.waitForFunction(() => !document.getElementById('end').hidden, null, { timeout: 120000 });
    ok(true, 'the old host\'s game ended instead of waiting: "' + await text(OH, 'endS') + '"');
  } else console.log('SKIP new guest joins an old host (commit 5790302 is not in this clone)');
} catch (e) { ok(false, 'ERROR ' + e.message.split('\n')[0]); }
const errs = tabs.flatMap(T => T.errs);
console.log('page errors:', errs.slice(0, 8).join(' | ') || 'none');
console.log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
await browser.close(); srv.close(); ps.kill();
