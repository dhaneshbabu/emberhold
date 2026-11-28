// Headless Chrome harness (SwiftShader WebGL). Serves the repo locally, routes three.js to the npm copy.
// Usage: node tools/pw.mjs <script.mjs>   where the script default-exports async ({ page, shot, sleep, url, log }) => {}
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, extname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire('/opt/npm-tools/node_modules/');
const { chromium } = require('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const THREE_PATH = '/home/claude/tooling/node_modules/three/build/three.module.min.js';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.txt': 'text/plain' };
export function serve(dir, port) {
  return new Promise(res => {
    const s = createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = join(dir, p); if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end('nf'); return; }
      r.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
    });
    s.listen(port || 0, '127.0.0.1', () => res(s));
  });
}
export async function launch(extra = []) {
  return chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...extra] });
}
export async function preparePage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.w || 1440, height: opts.h || 900 }, deviceScaleFactor: opts.dpr || 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/GPU stall|favicon|fonts\.g/.test(m.text())) errs.push('console: ' + m.text()); if (opts.logs) console.log('[page]', m.text()); });
  await page.route('**/cdn.jsdelivr.net/npm/three@0.160.0/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: readFileSync(THREE_PATH) }));
  await page.route('**/fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/fonts.gstatic.com/**', r => r.fulfill({ status: 404, body: '' }));
  return { ctx, page, errs };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const script = process.argv[2]; if (!script) { console.log('usage: node tools/pw.mjs scenario.mjs'); process.exit(1); }
  const srv = await serve(root), port = srv.address().port, url = 'http://127.0.0.1:' + port + '/index.html';
  const browser = await launch();
  const { page, errs } = await preparePage(browser, { logs: !!process.env.LOGS });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const shot = async (p, clip) => { await page.screenshot({ path: p, clip }); console.log('shot', p); };
  const t0 = Date.now();
  try {
    const mod = await import(pathToFileURL(resolve(script)).href);
    await mod.default({ page, shot, sleep, url, log: (...a) => console.log(...a), browser, port, errs });
  } catch (e) { console.log('SCENARIO ERROR', e.stack || e); }
  console.log('errors:', errs.length ? '\n  ' + errs.slice(0, 12).join('\n  ') : 'none', ' (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
  await browser.close(); srv.close();
}
