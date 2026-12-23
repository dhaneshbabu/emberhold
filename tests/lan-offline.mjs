// A network without internet access: every request that leaves the LAN server fails, and the page still has to boot and reach the lobby.
import { spawn } from 'node:child_process';
import { launch } from '../tools/pw.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 8392, srv = spawn('node', [new URL('../server/emberhold-server.js', import.meta.url).pathname, String(port)]); await sleep(800);
const browser = await launch(), res = []; const ok = (c, m) => { res.push(c); console.log((c ? 'PASS ' : 'FAIL ') + m); };
try {
  for (const [name, kill] of [['requests refused', r => r.abort('internetdisconnected')], ['requests never answered', () => { }]]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await ctx.newPage(), out = [];
    await page.route(u => u.hostname !== '127.0.0.1' && u.protocol.startsWith('http'), r => { out.push(new URL(r.request().url()).hostname); return kill(r); });
    const t0 = Date.now(); await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__booted === 1, null, { timeout: 40000 }).catch(() => { });
    ok(await page.evaluate(() => window.__booted === 1), name + ': the game loads in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s (blocked: ' + ([...new Set(out)].join(', ') || 'nothing') + ')');
    await page.evaluate(() => document.getElementById('bLan').click()); await page.waitForFunction(() => !document.getElementById('mLobby').hidden, null, { timeout: 15000 }).catch(() => { });
    ok(await page.evaluate(() => !document.getElementById('mLobby').hidden), name + ': the LAN lobby opens'); await ctx.close(); await sleep(500);
  }
} catch (e) { ok(false, 'ERROR ' + e.message.split('\n')[0]); }
console.log(res.every(Boolean) ? 'ALL PASS' : 'SOME FAILED'); await browser.close(); srv.kill(); process.exit(res.every(Boolean) ? 0 : 1);
