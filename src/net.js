/* Emberhold networking: one small interface over two transports, PeerJS room codes and the LAN relay server.
   PeerJS's free public server only introduces the two browsers; game traffic then flows directly between them,
   or through PeerJS's free relay when a network blocks direct connections. */
const NET = (() => {
'use strict';
const PREFIX = 'emberhold-v1-', ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ', PEER_SRC = 'vendor/peerjs-1.5.5.min.js';
/* The build stamps a fingerprint of the page into a meta tag. Both sides send it when they meet, and play only when it matches. */
const VER_RE = /<meta name="emberhold-version" content="([^"]*)"/;
const VER = typeof document !== 'undefined' && (document.querySelector('meta[name="emberhold-version"]') || {}).content || 'dev';
/* The version the site serves right now, read past every cache. It tells an out-of-date page apart from an up-to-date one; null if it can't be checked. */
async function latestVersion() {
  try { const r = await fetch(location.pathname + '?check=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; return (VER_RE.exec(await r.text()) || [])[1] || null; } catch (e) { return null; }
}
const randomCode = () => Array.from({ length: 4 }, () => ALPHA[(Math.random() * ALPHA.length) | 0]).join('');
const cleanCode = s => (s || '').toUpperCase().split('').filter(c => ALPHA.indexOf(c) >= 0).join('').slice(0, 4);
let loading = null;
function loadPeer() {
  if (window.Peer) return Promise.resolve();
  if (loading) return loading;
  return loading = new Promise((res, rej) => {
    const s = document.createElement('script'), t = setTimeout(() => { loading = null; rej(new Error('timeout')); }, 9000);
    s.src = PEER_SRC; s.onload = () => { clearTimeout(t); window.Peer ? res() : (loading = null, rej(new Error('missing'))); }; s.onerror = () => { clearTimeout(t); loading = null; rej(new Error('blocked')); };
    document.head.appendChild(s);
  });
}
function peerOptions() {
  const q = new URLSearchParams(location.search), o = { debug: q.has('peerdebug') ? 2 : 0 };
  if (q.get('peerhost')) Object.assign(o, { host: q.get('peerhost'), port: Number(q.get('peerport') || 9000), path: q.get('peerpath') || '/', secure: q.get('peersecure') === '1', key: 'peerjs' });
  return o;
}
/* 'lan' (same Wi-Fi), 'direct', 'relay' or 'unknown', from the connection's selected ICE candidate pair. */
async function linkKind(conn) {
  const pc = conn && conn.peerConnection; if (!pc || !pc.getStats) return 'unknown';
  try {
    const stats = await pc.getStats(), byId = new Map(); let pair = null;
    stats.forEach(r => byId.set(r.id, r));
    stats.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = byId.get(r.selectedCandidatePairId); });
    if (!pair) stats.forEach(r => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = pair || r; });
    if (!pair) return 'unknown';
    const types = [byId.get(pair.localCandidateId), byId.get(pair.remoteCandidateId)].map(c => c && c.candidateType);
    if (types.includes('relay')) return 'relay';
    if (types.every(t => t === 'host' || t === 'prflx')) return 'lan';
    return 'direct';
  } catch (e) { return 'unknown'; }
}
const LINK_TEXT = { lan: 'Direct over Wi-Fi', server: 'Through the LAN server', direct: 'Direct connection', relay: 'Relayed (may lag)', unknown: 'Connected' };
/* Links that stay inside the local network: the host sends snapshots twice as often on these. */
const LOCAL = { lan: 1, server: 1 };

/* The guest shows each snapshot a little after the host's clock says it happened, so snapshots that arrive unevenly still play smoothly.
   How long it waits adapts to how unevenly they arrive: the lateness 95% of recent snapshots stay within, plus a 25 ms margin, from 40 ms
   up to 500 ms. On a quiet local network that is about 40 ms; over a jittery internet link, or when a slow host sends snapshots in bursts,
   it grows. It grows quickly and shrinks gently, so play doesn't lurch. at(k, now) gives the time (ms, the guest's clock) at which to show
   the snapshot of host tick k that arrived at now. */
function playback() {
  const offs = [], lates = []; let delay = 110;
  return {
    get delay() { return delay; },
    reset() { offs.length = 0; lates.length = 0; delay = 110; },
    at(k, now) {
      const hostT = k * 50, o = now - hostT;
      let off = Infinity; for (const v of offs) if (v < off) off = v;
      if (offs.length && Math.abs(o - off) > 1500) { offs.length = 0; lates.length = 0; off = Infinity; }   // the host paused or the guest froze: start the estimate over
      offs.push(o); if (offs.length > 100) offs.shift(); if (o < off) off = o;
      lates.push(o - off); if (lates.length > 100) lates.shift();
      const s = lates.slice().sort((a, b) => a - b), p95 = s[Math.min(s.length - 1, Math.floor(s.length * .95))];
      const target = Math.max(40, Math.min(500, p95 + 25));
      delay += (target - delay) * (target > delay ? .5 : .04);
      return hostT + off + delay;
    },
  };
}
const ERR_TEXT = { 'peer-unavailable': 'No game found with that code. Check the letters on your friend\'s screen.', network: 'Could not reach the matchmaking server. Check your internet connection.', 'server-error': 'The matchmaking server is not responding. Try again in a minute.', 'socket-error': 'Lost contact with the matchmaking server.', 'socket-closed': 'Lost contact with the matchmaking server.', 'browser-incompatible': 'This browser cannot make peer-to-peer connections.', timeout: 'Your friend\'s game did not answer. Check the code and try again.', blocked: 'Online play needs the web version of Emberhold.', missing: 'Online play needs the web version of Emberhold.' };

/* Messages travel as JSON text over a 'raw' channel: PeerJS's own JSON mode refuses anything over 16 KB, which a big battle could reach.
   Both sides send a heartbeat every second. quiet() is how long the other side has been silent; after DEAD ms the link is closed and treated as dropped.
   Each heartbeat carries the sender's clock and comes straight back ('hp'), which gives the round-trip time shown next to the link type. It travels
   behind any snapshots already queued, so it shows the delay players actually feel. */
const HB = 1000, DEAD = 12000, MAXLINKS = 8;
const put = (c, m) => { try { c.send(JSON.stringify(m)); } catch (e) { } };
const dec = d => { if (typeof d !== 'string') return d && typeof d === 'object' ? d : null; try { return JSON.parse(d); } catch (e) { return null; } };
function rttMeter() {   // median of the last five round trips, in ms
  const a = [];
  return { add(v) { if (v >= 0 && v < 60000) { a.push(v); if (a.length > 5) a.shift(); } }, get() { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; }, reset() { a.length = 0; } };
}
function keeper(list) {   // list(): the connections to keep alive
  let last = performance.now(), hbAt = 0;
  return setInterval(() => {
    const now = performance.now(), cs = list(), frozen = now - last > 2500, beat = now - hbAt >= HB - 50; last = now; if (beat) hbAt = now;
    for (const c of cs) {
      if (frozen) c.rx = now;   // this tab was frozen (sleep, a long load): give the other side a fresh grace period
      if (!c.open) continue;
      if (beat) put(c, { t: 'hb', s: Math.round(now) });
      if (now - c.rx > DEAD) try { c.close(); } catch (e) { }   // emits 'close', which reports the drop
    }
  }, 500);
}
function wireConn(c, isCur, onData, onOpen, meter) {
  c.rx = performance.now();
  c.on('open', () => { c.rx = performance.now(); onOpen(); });
  c.on('data', d => {
    c.rx = performance.now(); const m = dec(d); if (!m) return;
    if (m.t === 'hb') { if (typeof m.s === 'number') put(c, { t: 'hp', s: m.s }); return; }
    if (m.t === 'hp') { if (isCur() && typeof m.s === 'number') meter.add(performance.now() - m.s); return; }
    if (isCur()) onData(m);
  });
  c.on('error', () => { });
}
function reconnector(get, isClosed) {
  let wait = 1500, t = 0;
  return {
    ok() { wait = 1500; },
    lost() { clearTimeout(t); t = setTimeout(() => { const p = get(); if (!isClosed() && p && p.disconnected && !p.destroyed) try { p.reconnect(); } catch (e) { } }, wait); wait = Math.min(10000, wait * 2); },
    stop() { clearTimeout(t); },
  };
}

/* Hosting: register PREFIX + code and wait. Up to MAXLINKS browsers may connect; who gets a seat is the game's business, not decided here.
   Each has a number (pid). h: { code(c), data(msg, pid), drop(pid), error(type) } */
function host(h) {
  let peer = null, closed = false, code = null, registered = false, lastPid = 0;
  const links = new Map();   // pid -> { c, meter }
  const at = pid => pid == null ? links.values().next().value : links.get(pid), up = pid => { const l = at(pid); return l && l.c.open ? l : null; };
  const S = {
    kind: 'p2p', role: 'host', get code() { return code; }, ready: pid => !!up(pid),
    send: (m, pid) => { const l = up(pid); if (l) put(l.c, m); },
    sendTo: (pids, m) => { const t = JSON.stringify(m); for (const pid of pids) { const l = pid != null && up(pid); if (l) try { l.c.send(t); } catch (e) { } } },
    quiet: pid => { const l = up(pid); return l ? performance.now() - l.c.rx : 0; }, link: pid => linkKind((at(pid) || {}).c), rtt: pid => { const l = up(pid); return l ? l.meter.get() : null; },
    kick, close, debugConn: pid => (at(pid) || {}).c };
  const ka = keeper(() => Array.from(links.values(), l => l.c)), rc = reconnector(() => peer, () => closed);
  function attach(c) {
    if (links.size >= MAXLINKS) { c.on('open', () => { put(c, { t: 'full', why: 'room' }); setTimeout(() => { try { c.close(); } catch (e) { } }, 500); }); return; }
    const pid = ++lastPid, l = { c, meter: rttMeter() }, cur = () => links.get(pid) === l; links.set(pid, l);
    wireConn(c, cur, m => h.data(m, pid), () => { }, l.meter);
    c.on('close', () => { if (cur() && !closed) { links.delete(pid); h.drop(pid); } });
    setTimeout(() => { if (cur() && !c.open) { links.delete(pid); try { c.close(); } catch (e) { } } }, 30000);   // it never got through
  }
  /* Let a browser go without reporting a drop: a different version, no free seat, or one replaced by the same player's new connection. */
  function kick(pid) { const l = links.get(pid); links.delete(pid); if (l) try { l.c.close(); } catch (e) { } }
  function open() {
    code = randomCode(); registered = false;
    const p = peer = new window.Peer(PREFIX + code, peerOptions());
    p.on('open', () => { if (p !== peer || closed) return; rc.ok(); if (!registered) { registered = true; h.code(code); } });
    p.on('connection', attach);
    p.on('disconnected', () => { if (p === peer && !closed && !p.destroyed) rc.lost(); });
    p.on('error', e => {
      if (p !== peer || closed) return;
      if (e.type === 'unavailable-id') { if (!registered) { p.destroy(); open(); } return; }   // after registering, keep the same code and let the reconnect retry
      if (registered && (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed')) return;
      h.error(e.type);
    });
  }
  function close() { closed = true; clearInterval(ka); rc.stop(); for (const l of links.values()) try { l.c.close(); } catch (e) { } links.clear(); try { if (peer) peer.destroy(); } catch (e) { } }
  loadPeer().then(() => { if (!closed) open(); }, e => h.error(e.message));
  return S;
}
/* Joining: connect to a host's code; rejoin() tries again after a drop. h: { connect(), data(msg), drop(), error(type) } */
function join(codeIn, h) {
  const code = cleanCode(codeIn); let peer = null, conn = null, closed = false, timer = 0, dialAt = 0;
  const meter = rttMeter();
  const S = { kind: 'p2p', role: 'guest', code, ready: () => !!(conn && conn.open), send: m => { if (conn && conn.open) put(conn, m); }, quiet: () => conn && conn.open ? performance.now() - conn.rx : 0, link: () => linkKind(conn), rtt: () => conn && conn.open ? meter.get() : null, close, rejoin, debugConn: () => conn };
  const ka = keeper(() => conn ? [conn] : []), rc = reconnector(() => peer, () => closed);
  function dial() {
    if (closed || !peer || peer.destroyed) return;
    if (peer.disconnected) { rc.lost(); return; }   // 'open' fires again after reconnecting, and dials then
    const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'raw' }); conn = c; dialAt = performance.now(); meter.reset();
    clearTimeout(timer); timer = setTimeout(() => { if (c === conn && !c.open && !closed) h.error('timeout'); }, 12000);
    wireConn(c, () => c === conn, m => h.data(m), () => { if (c !== conn) { try { c.close(); } catch (e) { } return; } clearTimeout(timer); S.wasConnected = true; h.connect(); }, meter);
    c.on('close', () => { if (c === conn && !closed) { conn = null; h.drop(); } });
  }
  function rejoin() {
    if (closed || (conn && conn.open)) return;
    if (conn && performance.now() - dialAt < 10000) return;   // the last attempt may still get through
    if (conn) { const c = conn; conn = null; try { c.close(); } catch (e) { } }
    dial();
  }
  function close() { closed = true; clearTimeout(timer); clearInterval(ka); rc.stop(); try { if (conn) conn.close(); } catch (e) { } try { if (peer) peer.destroy(); } catch (e) { } }
  loadPeer().then(() => {
    if (closed) return;
    const p = peer = new window.Peer(peerOptions());
    p.on('open', () => { rc.ok(); if (!closed && (!conn || (!conn.open && performance.now() - dialAt > 10000))) dial(); });
    p.on('disconnected', () => { if (!closed && !p.destroyed) rc.lost(); });
    p.on('error', e => { if (closed) return; if (S.wasConnected && (e.type === 'peer-unavailable' || e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed')) return; h.error(e.type); });
  }, e => h.error(e.message));
  return S;
}
/* LAN relay server: the first browser to connect hosts, the others join; if the host leaves, the server makes the next browser the host.
   The host's messages carry the numbers of the browsers they are for ("2,3|{...}", or * for all) and arrive with the sender's number, so the
   server passes them on without reading them. h: { role(r, urls), gone(), full(), data(msg, pid), drop(pid) }: for a host, drop(pid) is a browser
   that went away; drop() without a number means the server itself can't be reached. gone() tells a guest that the host went away. */
function lan(h) {
  let ws = null, closed = false, role = null, hostRx = performance.now(); const links = new Map();   // host: pid -> { rx, meter }
  const mine = rttMeter(), link = pid => pid == null ? links.values().next().value : links.get(pid);
  const raw = t => { if (ws && ws.readyState === 1) ws.send(t); }, out = (m, pid) => raw((role === 'host' ? (pid == null ? '*' : pid) + '|' : '') + JSON.stringify(m));
  let last = performance.now();
  const iv = setInterval(() => {
    const now = performance.now(); if (now - last > 2500) { hostRx = now; for (const l of links.values()) l.rx = now; } last = now;
    if (role) out({ t: 'hb', s: Math.round(now) });   // the server drops it while nobody else is connected
  }, HB);
  const S = {
    kind: 'lan', get role() { return role; }, ready: pid => !!(ws && ws.readyState === 1) && (role !== 'host' || pid == null || links.has(pid)), send: out,
    sendTo: (pids, m) => { const p = pids.filter(x => links.has(x)); if (p.length) raw(p.join(',') + '|' + JSON.stringify(m)); },
    quiet: pid => { if (!ws || ws.readyState !== 1) return 0; if (role !== 'host') return performance.now() - hostRx; const l = link(pid); return l ? performance.now() - l.rx : 0; },
    link: async () => 'server', rtt: pid => { if (role !== 'host') return mine.get(); const l = link(pid); return l ? l.meter.get() : null; },
    kick: pid => { links.delete(pid); if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'kick', id: pid })); },
    rejoin: () => { if (!closed && (!ws || ws.readyState > 1)) dial(); }, close: () => { closed = true; clearInterval(iv); try { ws.onclose = null; ws.close(); } catch (e) { } }, debugConn: () => ws };
  function dial() {
    let w; try { w = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); } catch (e) { setTimeout(() => { if (!closed) h.drop(); }, 0); return; }
    w.onmessage = m => {
      if (w !== ws || closed) return; let t = m.data, pid = null;
      if (typeof t !== 'string') return;
      if (t[0] !== '{') { const i = t.indexOf('|'); pid = +t.slice(0, i); t = t.slice(i + 1); }
      let d; try { d = JSON.parse(t); } catch (e) { return; }
      if (pid != null) { const l = links.get(pid); if (!l) return; l.rx = performance.now(); } else hostRx = performance.now();
      const meter = pid != null ? links.get(pid).meter : mine;
      if (d.t === 'hb') { if (typeof d.s === 'number') out({ t: 'hp', s: d.s }, pid); return; }
      if (d.t === 'hp') { if (typeof d.s === 'number') meter.add(performance.now() - d.s); return; }
      if (pid != null) { h.data(d, pid); return; }
      if (d.t === 'role') { role = d.role; links.clear(); mine.reset(); for (const id of d.ids || []) links.set(id, { rx: performance.now(), meter: rttMeter() }); h.role(d.role, d.urls); }
      else if (d.t === 'peer') { if (d.on) links.set(d.id, { rx: performance.now(), meter: rttMeter() }); else if (links.delete(d.id)) h.drop(d.id); }
      else if (d.t === 'gone') h.gone(); else if (d.t === 'srvfull') h.full(); else h.data(d);
    };
    w.onclose = () => { if (w !== ws || closed) return; links.clear(); h.drop(); };
  }
  dial(); return S;
}
return { host, join, lan, cleanCode, LINK_TEXT, LOCAL, ERR_TEXT, loadPeer, VER, latestVersion, playback };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = NET;   // for the Node tests; in the page this file is part of a module script
