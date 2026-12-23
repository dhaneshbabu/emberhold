#!/usr/bin/env node
/* Emberhold LAN server: serves the game page and relays messages between the browsers of up to four players on the same network.
   The first browser hosts the room (lobby, map, Start); if it leaves, the next one becomes the host.
   Usage: node emberhold-server.js [port]     No other files or packages are needed. */
'use strict';
const http = require('http'), crypto = require('crypto'), os = require('os');
const PORT = +(process.argv[2] || process.env.PORT || 8080);
/* The page as the website serves it, except that everything it needs comes from this server, so a network without internet access is enough:
   the 3D engine is embedded below, and the web fonts load without holding the page up (without them it uses the computer's own fonts). */
const THREE = Buffer.from("__THREE__"), ENGINE = '/three-0.160.0.module.min.js';
const PAGE = Buffer.from("__PAGE__".replace('<script>', '<script>window.LAN=1;</script><script>')
  .replace('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js', ENGINE)
  .replace('display=swap" rel="stylesheet">', 'display=swap" rel="stylesheet" media="print" onload="this.media=\'all\'">'));
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const urls = () => { const out = []; for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push('http://' + a.address + ':' + PORT); return out.length ? out : ['http://localhost:' + PORT]; };

const server = http.createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (req.method === 'GET' && (path === '/' || path === '/index.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(PAGE); return; }
  if (req.method === 'GET' && path === ENGINE) { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=31536000, immutable' }); res.end(THREE); return; }
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
});

/* ---------- a minimal WebSocket server (text frames, ping/pong, close) ---------- */
function frame(text, op) {
  const data = Buffer.from(text || ''), n = data.length; let head;
  if (n < 126) { head = Buffer.alloc(2); head[1] = n; }
  else if (n < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  head[0] = 0x80 | (op || 1); return Buffer.concat([head, data]);
}
class Client {
  constructor(socket) { this.s = socket; this.buf = Buffer.alloc(0); this.parts = []; this.open = true; this.role = null; }
  send(obj) { if (this.open) try { this.s.write(frame(typeof obj === 'string' ? obj : JSON.stringify(obj))); } catch (e) { } }
  close() { if (!this.open) return; this.open = false; try { this.s.write(frame('', 8)); this.s.end(); } catch (e) { } }
  feed(chunk, onText) {
    this.buf = Buffer.concat([this.buf, chunk]);
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80; let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
      if (len > 8 * 1024 * 1024) { this.s.destroy(); return; }
      const need = off + (masked ? 4 : 0) + len; if (b.length < need) return;
      let data = b.subarray(off + (masked ? 4 : 0), need);
      if (masked) { const m = b.subarray(off, off + 4), u = Buffer.alloc(len); for (let i = 0; i < len; i++) u[i] = data[i] ^ m[i & 3]; data = u; }
      this.buf = b.subarray(need);
      if (op === 8) { this.close(); return; }
      if (op === 9) { try { this.s.write(frame(data.toString(), 10)); } catch (e) { } continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2 || op === 0) { this.parts.push(data); if (fin) { const msg = Buffer.concat(this.parts).toString('utf8'); this.parts = []; onText(msg); } }
    }
  }
}

/* ---------- one host, any number of guests up to MAX ----------
   Guests talk only to the host. A guest's message reaches the host as "id|message"; the host writes "id,id|message" (or "*|message" for all
   guests), and the server passes the message on as it is. Who may play is decided by the host's browser. */
const MAX = 8, guests = new Map(); let hostC = null, lastId = 0;
const roleMsg = c => c === hostC ? { t: 'role', role: 'host', ids: [...guests.keys()], urls: urls() } : { t: 'role', role: 'guest', urls: urls() };
function fromHost(msg) {
  if (msg[0] === '{') { let d; try { d = JSON.parse(msg); } catch (e) { return; } if (d.t === 'kick') { const g = guests.get(d.id); if (g) { guests.delete(d.id); g.close(); } } return; }
  const i = msg.indexOf('|'); if (i < 1) return; const to = msg.slice(0, i), f = frame(msg.slice(i + 1));   // one frame, written to each
  for (const g of to === '*' ? guests.values() : to.split(',').map(x => guests.get(+x))) if (g && g.open) try { g.s.write(f); } catch (e) { }
}
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade).toLowerCase() !== 'websocket') { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true); socket.setKeepAlive(true, 5000);
  const c = new Client(socket); c.id = ++lastId;
  if (guests.size >= MAX) { c.send({ t: 'srvfull' }); setTimeout(() => c.close(), 200); return; }
  if (!hostC) hostC = c; else guests.set(c.id, c);
  c.send(roleMsg(c));
  console.log(c === hostC ? 'First player connected (hosting).' : 'Player ' + (guests.size + 1) + ' connected.');
  if (c !== hostC) hostC.send({ t: 'peer', on: true, id: c.id });
  socket.on('data', d => c.feed(d, msg => { if (c === hostC) fromHost(msg); else if (hostC && guests.get(c.id) === c) hostC.send(c.id + '|' + msg); }));
  const gone = () => {
    c.open = false;
    if (c === hostC) {
      hostC = null; const next = guests.values().next().value; console.log('Host disconnected.' + (next ? ' The next player is now the host.' : ''));
      if (!next) return; for (const g of guests.values()) g.send({ t: 'gone' });
      guests.delete(next.id); hostC = next; hostC.send(roleMsg(hostC)); for (const g of guests.values()) g.send(roleMsg(g));
    } else if (guests.get(c.id) === c) { guests.delete(c.id); console.log('A player disconnected.'); if (hostC) hostC.send({ t: 'peer', on: false, id: c.id }); }
  };
  socket.on('close', gone); socket.on('error', gone);
});

server.listen(PORT, () => {
  console.log('Emberhold server is running. Every player opens one of these addresses in a browser on this network:');
  for (const u of urls()) console.log('  ' + u);
  console.log('Then choose "Players on this network". Press Ctrl+C to stop.');
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'Port ' + PORT + ' is busy. Try: node emberhold-server.js 8081' : e.message); process.exit(1); });
