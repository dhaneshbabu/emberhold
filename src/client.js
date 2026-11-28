/* Emberhold client: camera, input, interface, sound and network around the 3D renderer. */
(function () {
'use strict';
const { TS, MW, MH, UD, BD, UK, BK } = Sim, N = MW * MH, WPX = MW * TS, COS30 = Math.cos(Math.PI / 6);
const $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const COL = [{ m: '#3f82e0', d: '#234f96', l: '#9cc3f7', n: 'Blue' }, { m: '#dc4c3e', d: '#8f271f', l: '#f6a79e', n: 'Red' }];
const HUD_TOP = 38, HUD_BOT = 190;
const BARH = { tc: 98, tower: 106, house: 50, barracks: 64, range: 46, stable: 54, store: 36, farm: 10 };
const BUILDS = ['house', 'farm', 'store', 'barracks', 'range', 'stable', 'tower'], HOT = 'QWERASDFZXCV';
const DESC = { house: 'Raises your population limit by 5 and shelters 5 villagers when the town bell rings.', farm: 'Grows 300 food for one villager, then reseeds itself for 40 wood. Without the wood it lies fallow until you send a villager back.', store: 'A drop-off point for food, wood and gold. Build it next to what you gather.', barracks: 'Trains Spearmen and Swordsmen.', range: 'Trains Archers.', stable: 'Trains Knights.', tower: 'Shoots arrows at enemies in range.',
  vil: 'Gathers resources, builds and repairs.', spear: 'Cheap infantry. Strong against Knights.', sword: 'Armoured infantry. Strong against buildings and Spearmen.', archer: 'Ranged. Strong against infantry, weak against Knights.', cav: 'Fast heavy cavalry. Strong against Archers and Swordsmen.' };
const ACT = ['Idle', 'Moving', 'Fighting', 'Gathering', 'Building', 'Working', 'Sheltering'];
const garN = b => b.gar ? (Array.isArray(b.gar) ? b.gar.length : 0) : (b.garN || 0);

let R = null, W = null, mode = 'demo', demo = true, me = 0, running = false, paused = false, over = false, reveal = true;
let dpr = 1, acc = 0, alpha = 1, last = 0, snapAt = 0, needCenter = false, demoAim = null, simHold = false;
let sel = [], selSet = new Set(), groups = {}, placing = null, cmdMode = null, panning = null, rdown = null, mmDrag = false, lastClick = { t: 0, k: '' };
const mouse = { x: 0, y: 0, wx: 0, wy: 0, in: false, down: false, sx: 0, sy: 0, drag: false };
const keys = {};
const vis = new Uint8Array(N), expl = new Uint8Array(N);
const PAGES_URL = 'https://dhaneshbabu.github.io/emberhold/';
let net = null, lost = null, retryT = 0, snapQ = [], offs = [], lastPlay = 0, linkText = '', leaving = false;
let ghosts = new Map(), pings = [], lastAlert = null, role = null, netEv = [], netTc = [], idleIdx = 0, soundOn = true, rallyNow = [];
const mmSmall = document.createElement('canvas'); mmSmall.width = MW; mmSmall.height = MH; const mmSCtx = mmSmall.getContext('2d'), mmImg = mmSCtx.createImageData(MW, MH);
const mm = $('mm'), mmCtx = mm.getContext('2d');
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const line = (c, x0, y0, x1, y1) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };

/* ---------- sound ---------- */
let AC = null; const sfxLast = {};
function initAudio() { if (AC || !soundOn) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
function tone(f, d, type, v, slide, delay) {
  if (!AC || !soundOn) return; try {
    const t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v || .05, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02);
  } catch (e) { }
}
function noise(d, v, fq) {
  if (!AC || !soundOn) return; try {
    const n = Math.floor(AC.sampleRate * d), b = AC.createBuffer(1, n, AC.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = fq; g.gain.value = v;
    s.connect(f); f.connect(g); g.connect(AC.destination); s.start();
  } catch (e) { }
}
function sfx(name) {
  const now = performance.now(); if (now - (sfxLast[name] || 0) < 70) return; sfxLast[name] = now;
  switch (name) {
    case 'sel': tone(700, .05, 'triangle', .04); break;
    case 'ack': tone(420, .06, 'triangle', .05); tone(560, .07, 'triangle', .04, 0, .05); break;
    case 'err': tone(150, .14, 'square', .035); break;
    case 'clang': noise(.07, .09, 2600); tone(900 + Math.random() * 500, .05, 'square', .012); break;
    case 'thud': noise(.08, .1, 500); break;
    case 'bow': tone(340, .09, 'sawtooth', .02, -220); break;
    case 'die': tone(200, .18, 'sawtooth', .03, -120); break;
    case 'done': tone(523, .1, 'triangle', .05); tone(784, .18, 'triangle', .05, 0, .09); break;
    case 'spawn': tone(620, .06, 'sine', .04); break;
    case 'col': noise(.5, .14, 180); break;
    case 'horn': tone(196, .55, 'sawtooth', .05); tone(147, .6, 'sawtooth', .04, 0, .02); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, .3, 'triangle', .06, 0, i * .14)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, .4, 'sawtooth', .04, 0, i * .2)); break;
    case 'bell': for (let i = 0; i < 4; i++) { tone(988, 1.1, 'sine', .07, 0, i * .42); tone(1976, .6, 'sine', .025, 0, i * .42); tone(658, 1.3, 'triangle', .03, 0, i * .42 + .02); } break;
    case 'clear': tone(784, .5, 'sine', .06); tone(1047, .7, 'sine', .05, 0, .22); break;
  }
}

/* ---------- camera ---------- */
const scale = () => R3.BASE * R.view.zoom;
const playCY = () => HUD_TOP + (innerHeight - HUD_TOP - HUD_BOT) / 2;
function focusOff() { return demo ? 0 : (playCY() - innerHeight / 2) / (Math.SQRT1_2 * scale()); }
function centerOn(x, z) { const d = focusOff(); R.view.x = x - d; R.view.z = z - d; clampCam(); }
function clampCam() { const d = focusOff(), fx = R.view.x + d, fz = R.view.z + d; R.view.x += clamp(fx, 0, WPX) - fx; R.view.z += clamp(fz, 0, WPX) - fz; }
function panPx(dx, dy) { const s = scale(); R.view.x += (Math.SQRT1_2 * dx + Math.SQRT2 * dy) / s; R.view.z += (-Math.SQRT1_2 * dx + Math.SQRT2 * dy) / s; clampCam(); }
function refreshMouse() { const g = R.toGround(mouse.x, mouse.y); mouse.wx = g.x; mouse.wy = g.z; }
function setMouse(ev) { mouse.x = ev.clientX; mouse.y = ev.clientY; mouse.in = true; refreshMouse(); }
function resize() { dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); R.resize(innerWidth, innerHeight, dpr); clampCam(); }
function myTC() { for (const e of W.ents.values()) if (!e.u && e.o === me && e.k === 'tc') return e; return null; }
const ix = e => e.px + (e.x - e.px) * alpha, iz = e => e.py + (e.y - e.py) * alpha;
function onScreen(x, y) { const p = R.toScreen(x, y, 0); return p.x > -40 && p.y > -60 && p.x < innerWidth + 40 && p.y < innerHeight + 40; }

/* ---------- fog of war ---------- */
function uVis(e) { if (e.u && e.gar) return false; return reveal || e.o === me || vis[Math.floor(e.y / TS) * MW + Math.floor(e.x / TS)] === 1; }
function bVis(e) { if (reveal || e.o === me) return true; const d = BD[e.k]; for (let y = e.ty; y < e.ty + d.h; y++) for (let x = e.tx; x < e.tx + d.w; x++) if (vis[y * MW + x]) return true; return false; }
function seen(x, y) { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return reveal || (tx >= 0 && ty >= 0 && tx < MW && ty < MH && vis[ty * MW + tx] === 1); }
function updateFog() {
  if (reveal) { vis.fill(1); expl.fill(1); return; }
  vis.fill(0);
  for (const e of W.ents.values()) {
    if (e.o !== me || (e.u && e.gar)) continue;
    const r = e.u ? UD[e.k].los : (e.done ? BD[e.k].los : 2), cx = Math.floor(e.x / TS), cy = Math.floor(e.y / TS), r2 = (r + .5) * (r + .5);
    for (let y = Math.max(0, cy - r); y <= Math.min(MH - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(MW - 1, cx + r); x++) if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r2) { vis[y * MW + x] = 1; expl[y * MW + x] = 1; }
  }
  for (const e of W.ents.values()) if (!e.u && e.o !== me && bVis(e)) ghosts.set(e.id, { id: e.id, k: e.k, o: e.o, tx: e.tx, ty: e.ty, x: e.x, y: e.y, done: e.done, u: 0 });
  for (const g of ghosts.values()) if (!W.ents.has(g.id) && bVis(g)) ghosts.delete(g.id);
}

/* ---------- game lifecycle ---------- */
function newGame(o) {
  mode = o.mode; demo = mode === 'demo'; me = mode === 'guest' ? 1 : 0; reveal = demo; paused = false; over = false;
  sel = []; selSet = new Set(); groups = {}; placing = null; cmdMode = null; pings = []; ghosts = new Map(); netEv = []; netTc = []; lastAlert = null; needCenter = false; demoAim = null;
  snapQ = []; offs = []; lastPlay = 0; lost = null; netWait('');
  vis.fill(reveal ? 1 : 0); expl.fill(reveal ? 1 : 0);
  if (mode === 'guest') { W = Sim.mirror(o.seed); needCenter = true; }
  else {
    W = Sim.create(o.seed, { ai: demo ? ['normal', 'normal'] : mode === 'sp' ? [null, o.diff] : [] });
    if (demo) { for (let i = 0; i < 6400 && W.winner < 0; i++) { Sim.step(W); W.events.length = 0; } W.tchg.length = 0; }
  }
  R.load(W, o.seed, { reveal });
  running = true; acc = 0; alpha = 1;
  document.body.className = demo ? 'demo' : 'play';
  R.view.zoom = demo ? 1.2 : (innerWidth > 1700 ? 1.7 : 1.55);
  if (demo) centerOn(WPX / 2, WPX / 2); else if (mode !== 'guest') { const t = myTC(); if (t) centerOn(t.x, t.y); }
  $('menu').hidden = !demo; $('end').hidden = true; $('pause').hidden = true;
  $('bPause').hidden = mode !== 'sp'; sideLabel(); $('side').style.color = COL[me].l;
  updateFog(); hudSig = ''; cmdSig = ''; updateHud(true);
}
function startDemo() { newGame({ mode: 'demo', seed: (Math.random() * 1e9) | 0 }); }
function sideLabel() { $('side').textContent = mode === 'sp' || demo ? '' : 'You are ' + COL[me].n + (linkText ? ' · ' + linkText : ''); }
function closeNet() { if (net) { const n = net; net = null; try { n.close(); } catch (e) { } } linkText = ''; }
function toMenu() { if (net && running && !demo && !over) { try { net.send({ t: 'bye' }); } catch (e) { } const n = net; net = null; setTimeout(() => { try { n.close(); } catch (e) { } }, 300); } else closeNet(); netWait(''); showMenu('mMain'); startDemo(); }
function showMenu(id) { for (const k of ['mMain', 'mLan', 'mOnline', 'mHow']) $(k).hidden = k !== id; }
function netWait(text, canEnd) { $('netWait').hidden = !text; if ($('netWaitT').textContent !== (text || '')) $('netWaitT').textContent = text || ''; $('bNetEnd').hidden = !canEnd; }
function endGame(winner, title, sub) {
  if (over) return; over = true; lost = null; netWait('');
  if (demo) { setTimeout(() => { if (demo) startDemo(); }, 4000); return; }
  reveal = true; updateFog(); placing = null; cmdMode = null;
  const won = winner === me, P = W.players, t = W.tick / Sim.TPS;
  $('endT').textContent = title || (won ? 'Victory' : 'Defeat');
  $('endS').textContent = sub || (won ? 'The enemy Town Center has fallen.' : 'Your Town Center has fallen.');
  $('endK').textContent = 'Skirmish over after ' + Math.floor(t / 60) + ' min ' + Math.floor(t % 60) + ' s';
  const row = (n, a, b) => '<tr><th>' + n + '</th><td>' + a + '</td><td>' + b + '</td></tr>';
  $('endStats').innerHTML = '<tr><th></th><th style="color:' + COL[me].l + '">You</th><th style="color:' + COL[1 - me].l + '">Opponent</th></tr>' + row('Units killed', P[me].kills, P[1 - me].kills) + row('Units lost', P[me].lost, P[1 - me].lost) + row('Buildings destroyed', P[me].razed, P[1 - me].razed);
  $('end').hidden = false; sfx(won ? 'win' : 'lose');
}
function issue(c) { if (demo || over) return; if (mode === 'guest') { if (net && net.ready()) net.send({ t: 'cmd', c }); } else Sim.cmd(W, me, c); }
function onEvent(ev) {
  R.event(ev);
  const here = ev.x !== undefined && !demo && onScreen(ev.x, ev.y) && seen(ev.x, ev.y);
  switch (ev.e) {
    case 'arrow': if (here) sfx('bow'); break;
    case 'hit': if (here) sfx(ev.b ? 'thud' : 'clang'); break;
    case 'die': if (here) sfx('die'); break;
    case 'col': if (here) sfx('col'); break;
    case 'done': if (ev.o === me && !demo) { sfx('done'); showMsg(BD[ev.k].n + ' finished', 'ok'); } break;
    case 'spawn': if (ev.o === me && !demo) sfx('spawn'); break;
    case 'msg': if (ev.o === me && !demo) { showMsg(ev.s, ''); sfx('err'); } break;
    case 'bell': if (ev.o === me && !demo) { sfx('bell'); showMsg(ev.left ? 'Town bell! No room for ' + ev.left + ' villager' + (ev.left > 1 ? 's' : '') + ': build more houses' : 'Town bell! Villagers are taking shelter', ev.left ? 'bad' : 'ok'); hudSig = ''; cmdSig = ''; } break;
    case 'clear': if (ev.o === me && !demo) { sfx('clear'); showMsg('All clear. Back to work', 'ok'); hudSig = ''; cmdSig = ''; } break;
    case 'alert': if (ev.o === me && !demo) { lastAlert = { x: ev.x, y: ev.y }; pings.push({ x: ev.x, y: ev.y, t: 0 }); if (!onScreen(ev.x, ev.y)) { showMsg('You are under attack. Press Space to look.', 'bad'); sfx('horn'); } } break;
  }
}
function stepSim() {
  Sim.step(W);
  if (W.events.length) { for (const ev of W.events) onEvent(ev); if (mode === 'host') netEv.push(...W.events); W.events.length = 0; }
  if (W.tchg.length) { for (const c of W.tchg) R.tile(c[0], c[1]); if (mode === 'host') netTc.push(...W.tchg); W.tchg.length = 0; }
  if (W.tick % 5 === 0) updateFog();
  if (mode === 'host' && W.tick % 2 === 0) { if (net && net.ready()) { const s = Sim.snapshot(W); s.t = 'snap'; s.ev = netEv; s.tc = netTc; net.send(s); } netEv = []; netTc = []; }
  if (W.winner >= 0) endGame(W.winner);
}
/* The guest plays snapshots back on the host's own clock, about 110 ms behind, so uneven arrival doesn't make units stutter. */
function onSnap(s) {
  if (mode !== 'guest' || !W) return;
  const now = performance.now(), hostT = s.k * 50; offs.push(now - hostT); if (offs.length > 50) offs.shift();
  let off = Infinity; for (const v of offs) if (v < off) off = v;
  s.playAt = hostT + off + 110; snapQ.push(s);
  if (snapQ.length > 12) while (snapQ.length > 3) applySnap(snapQ.shift(), now);
}
function playSnaps(now) { while (snapQ.length && snapQ[0].playAt <= now) applySnap(snapQ.shift(), now); }
function applySnap(s, now) {
  const a = Math.min(1, Math.max(0, (now - lastPlay) / 100)); lastPlay = Math.max(s.playAt || now, lastPlay); snapAt = lastPlay;
  for (const c of s.tc || []) { W.tiles[c[0]] = c[1]; R.tile(c[0], c[1]); }
  Sim.applySnapshot(W, s, a);
  for (const ev of s.ev || []) onEvent(ev);
  if (needCenter) { const t = myTC(); if (t) { centerOn(t.x, t.y); needCenter = false; } }
  if (s.k % 6 === 0 || !expl.some(v => v)) updateFog();
  if (s.win >= 0) endGame(s.win);
}

/* ---------- picking and orders ---------- */
function hull(pts) {
  pts.sort((a, b) => a.x - b.x || a.y - b.y);
  const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop(); return lo.concat(up);
}
function inPoly(P, x, y) { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x); if (c !== 0) { if (!s) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } } return true; }
function bHit(e, px, py) {
  const d = BD[e.k], x0 = e.tx * TS, z0 = e.ty * TS, x1 = x0 + d.w * TS, z1 = z0 + d.h * TS, H = (BARH[e.k] || 40) * .82, pts = [];
  for (const [a, b] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) pts.push(R.toScreen(a, b, 0), R.toScreen(a, b, H));
  return inPoly(hull(pts), px, py);
}
function uHit(e, px, py) {
  const cav = e.k === 'cav', s = scale(), f = R.toScreen(ix(e), iz(e), 0), hw = (cav ? 11 : 7) * s * .95 + 3, hh = (cav ? 31 : 24) * s * COS30 + 3;
  if (px < f.x - hw || px > f.x + hw || py > f.y + 5 || py < f.y - hh) return -1;
  return Math.hypot(px - f.x, py - (f.y - hh / 2));
}
function pickAt(px, py) {
  let best = null, bd = 1e9;
  for (const e of W.ents.values()) { if (!e.u || !uVis(e)) continue; const d = uHit(e, px, py); if (d >= 0 && d < bd) { bd = d; best = e; } }
  if (best) return best;
  let bb = null, bz = -1e9;
  for (const e of W.ents.values()) if (!e.u && bVis(e) && e.x + e.y > bz && bHit(e, px, py)) { bz = e.x + e.y; bb = e; }
  if (!bb) for (const g of ghosts.values()) { const live = W.ents.get(g.id); if (live && bVis(live)) continue; if (g.x + g.y > bz && bHit(g, px, py)) { bz = g.x + g.y; bb = live || g; } }
  return bb;
}
function resTileAt(px, py) {
  const s = scale();
  for (const off of [0, 10, 20, 30, 40, 50]) {
    const g = R.toGround(px, py + off * s * COS30), tx = Math.floor(g.x / TS), ty = Math.floor(g.z / TS);
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
    const i = ty * MW + tx, t = W.tiles[i]; if (!expl[i]) continue;
    if (Sim.RES_OF[t] >= 0 && (off === 0 || t === Sim.TREE || (off <= 10 && t !== Sim.WATER))) return [tx, ty];
  }
  return null;
}
function selEnts() { const out = []; for (const id of sel) { const e = W.ents.get(id); if (e) out.push(e); } return out; }
function setSel(ids, quiet) { sel = ids.slice(0, 60); selSet = new Set(sel); placing = null; cmdMode = null; if (!quiet && sel.length) sfx('sel'); updateHud(true); }
function mark(x, y, hex) { R.mark(x, y, hex); }
function smart(px, py, alt) {
  const es = selEnts().filter(e => e.o === me); if (!es.length) return;
  const g = R.toGround(px, py), wx = g.x, wy = g.z, us = es.filter(e => e.u);
  if (!us.length) { let any = false; for (const b of es) if (BD[b.k].train) { issue({ c: 'rally', b: b.id, x: wx | 0, y: wy | 0 }); any = true; } if (any) { mark(wx, wy, 0xffffff); sfx('ack'); } return; }
  const ids = us.map(e => e.id), vids = us.filter(e => e.k === 'vil').map(e => e.id), mids = us.filter(e => e.k !== 'vil').map(e => e.id);
  const t = pickAt(px, py); sfx('ack');
  if (t && t.o !== me) { issue({ c: 'attack', ids, t: t.id }); mark(t.x, t.y, 0xff5a4a); return; }
  if (t && !t.u && vids.length && alt && t.o === me && t.done && Sim.GAR[t.k]) { issue({ c: 'garrison', ids: vids, b: t.id }); mark(t.x, t.y, 0xf2c94c); return; }
  if (t && !t.u && vids.length) {
    if (!t.done || t.hp < BD[t.k].hp) issue({ c: 'assist', ids: vids, b: t.id });
    else if (t.k === 'farm') issue({ c: 'gather', ids: vids, b: t.id });
    else if (BD[t.k].drop) issue({ c: 'ret', ids: vids });
    else issue({ c: 'move', ids: vids, x: wx | 0, y: wy | 0 });
    if (mids.length) issue({ c: 'move', ids: mids, x: wx | 0, y: wy | 0 });
    mark(t.x, t.y, 0xf2c94c); return;
  }
  const rt = vids.length ? resTileAt(px, py) : null;
  if (rt) { issue({ c: 'gather', ids: vids, tx: rt[0], ty: rt[1] }); if (mids.length) issue({ c: 'move', ids: mids, x: wx | 0, y: wy | 0 }); mark(rt[0] * TS + 16, rt[1] * TS + 16, 0xf2c94c); return; }
  issue({ c: 'move', ids, x: wx | 0, y: wy | 0 }); mark(wx, wy, 0x7dd56f);
}
function onScreenEnt(e) { const p = R.toScreen(e.x, e.y, 10); return p.x > 0 && p.x < innerWidth && p.y > HUD_TOP && p.y < innerHeight - HUD_BOT; }
function clickSelect(shift) {
  const t = pickAt(mouse.x, mouse.y), now = performance.now();
  if (!t) { if (!shift) setSel([], true); return; }
  if (t.o === me && now - lastClick.t < 350 && lastClick.k === t.k) { const ids = []; for (const e of W.ents.values()) if (e.o === me && e.k === t.k && !(e.u && e.gar) && onScreenEnt(e)) ids.push(e.id); setSel(ids); return; }
  lastClick = { t: now, k: t.k };
  const cur = selEnts();
  if (shift && t.o === me && cur.length && cur[0].o === me && !!cur[0].u === !!t.u && (t.u || cur[0].k === t.k)) { setSel(selSet.has(t.id) ? sel.filter(i => i !== t.id) : sel.concat(t.id)); return; }
  setSel([t.id]);
}
function boxSelect(shift) {
  const ax = Math.min(mouse.sx, mouse.x) - 4, bx = Math.max(mouse.sx, mouse.x) + 4, ay = Math.min(mouse.sy, mouse.y) - 4, by = Math.max(mouse.sy, mouse.y) + 4, ids = [];
  for (const e of W.ents.values()) { if (!e.u || e.o !== me || e.gar) continue; const p = R.toScreen(ix(e), iz(e), 11); if (p.x >= ax && p.x <= bx && p.y >= ay && p.y <= by) ids.push(e.id); }
  const cur = selEnts();
  if (shift && cur.length && cur[0].o === me && cur[0].u) setSel(Array.from(new Set(sel.concat(ids)))); else if (ids.length || !shift) setSel(ids, !ids.length);
}
function afford(cost) { const P = W.players[me].res; return P[0] >= cost[0] && P[1] >= cost[1] && P[2] >= cost[2]; }
const lacking = cost => 'Not enough ' + Sim.RNAME[cost.findIndex((v, i) => W.players[me].res[i] < v)];
function placeTile() { const d = BD[placing.k]; return [Math.round(mouse.wx / TS - d.w / 2), Math.round(mouse.wy / TS - d.h / 2)]; }
function placeOk(k, tx, ty) { if (!Sim.canPlace(W, k, tx, ty)) return false; const d = BD[k]; for (let y = ty; y < ty + d.h; y++) for (let x = tx; x < tx + d.w; x++) if (!expl[y * MW + x]) return false; return true; }
function tryPlace(keep) {
  const k = placing.k, d = BD[k], vids = selEnts().filter(e => e.o === me && e.k === 'vil').map(e => e.id), t = placeTile();
  if (!vids.length) { placing = null; return; }
  if (!placeOk(k, t[0], t[1])) { showMsg('You cannot build there', ''); sfx('err'); return; }
  if (!afford(d.cost)) { showMsg(lacking(d.cost), ''); sfx('err'); return; }
  issue({ c: 'build', k, ids: vids, tx: t[0], ty: t[1] }); sfx('ack');
  if (!keep) placing = null; cmdSig = '';
}
function slots() {
  const S = []; if (!W || demo || over) return S; const es = selEnts(); if (!es.length || es[0].o !== me) return S;
  const us = es.filter(e => e.u);
  if (us.length) {
    if (us.every(e => e.k === 'vil')) BUILDS.forEach((k, i) => S[i] = { t: 'build', k, name: 'Build ' + BD[k].n, cost: BD[k].cost, desc: DESC[k], ic: 'ic-' + k + '-' + me });
    else S[0] = { t: 'amove', k: '', name: 'Attack-move', desc: 'Then click the ground: the units go there and fight anything on the way.', ic: 'ic-amove' };
    S[11] = { t: 'stop', k: '', name: 'Stop', desc: 'Drop the current order.', ic: 'ic-stop' };
  } else {
    const b = es[0]; if (b.done) (BD[b.k].train || []).forEach((u, i) => S[i] = { t: 'train', k: u, name: 'Train ' + UD[u].n, cost: UD[u].cost, desc: DESC[u], ic: 'ic-' + u + '-' + me });
    if (b.done && b.k === 'tc') S[4] = W.players[me].bell ? { t: 'clear', k: '', name: 'All clear', desc: 'Send the sheltering villagers back to the work they left. (B)', ic: 'ic-clear' } : { t: 'bell', k: '', name: 'Ring the town bell', desc: 'Every villager runs to the Town Center or a house. Each villager inside the Town Center adds an arrow, up to ' + Sim.TC_ARROWS + '. (B)', ic: 'ic-bell' };
    if (b.done && Sim.GAR[b.k] && garN(b)) S[b.k === 'tc' ? 5 : 0] = { t: 'release', k: '', name: 'Let villagers out', desc: 'The villagers inside go back to what they were doing.', ic: 'ic-release' };
    if (b.k !== 'tc') S[11] = { t: 'del', k: '', name: 'Demolish', desc: 'Destroy this building.', ic: 'ic-del' };
  }
  return S;
}
function runSlot(s) {
  if (!s) return;
  if (s.t === 'build') { if (!afford(s.cost)) { showMsg(lacking(s.cost), ''); sfx('err'); return; } placing = { k: s.k }; cmdMode = null; sfx('sel'); }
  else if (s.t === 'train') { let best = null; for (const b of selEnts()) if (!b.u && b.o === me && b.done && (BD[b.k].train || []).indexOf(s.k) >= 0 && (!best || b.q.length < best.q.length)) best = b; if (best) { if (!afford(s.cost)) { showMsg(lacking(s.cost), ''); sfx('err'); } else { issue({ c: 'train', b: best.id, u: s.k }); sfx('sel'); } } }
  else if (s.t === 'amove') { cmdMode = 'amove'; placing = null; sfx('sel'); }
  else if (s.t === 'stop') { issue({ c: 'stop', ids: sel }); sfx('ack'); }
  else if (s.t === 'del') { issue({ c: 'del', ids: sel }); setSel([], true); }
  else if (s.t === 'bell' || s.t === 'clear') { toggleBell(); }
  else if (s.t === 'release') { const b = selEnts()[0]; if (b) { issue({ c: 'release', b: b.id }); sfx('ack'); } }
  cmdSig = ''; updateHud(true);
}
function toggleBell() { if (!W || demo || over) return; issue({ c: W.players[me].bell ? 'clear' : 'bell' }); hudSig = ''; cmdSig = ''; }
function idleVils() { const out = []; for (const e of W.ents.values()) if (e.u && e.o === me && e.k === 'vil' && e.act === 0) out.push(e); return out; }
function nextIdle() { const l = idleVils(); if (!l.length) { showMsg('No idle villagers', ''); return; } const e = l[idleIdx++ % l.length]; setSel([e.id]); centerOn(e.x, e.y); }

/* ---------- drawing on top of the 3D view ---------- */
function drawOverlay() {
  const c = ctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight);
  if (!W || demo) return;
  const zs = clamp(R.view.zoom / 1.55, .75, 1.35);
  if (rallyNow.length) { c.setLineDash([5, 5]); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.2; for (const r of rallyNow) { const a = R.toScreen(r.bx, r.bz, 0), b = R.toScreen(r.x, r.z, 0); line(c, a.x, a.y, b.x, b.y); } c.setLineDash([]); }
  for (const e of W.ents.values()) {
    const s = selSet.has(e.id), d = e.u ? UD[e.k] : BD[e.k], f = e.hp / d.hp;
    if (!s && (f >= 1 || (!e.u && !e.done))) continue;
    if (e.u ? !uVis(e) : !bVis(e)) continue;
    const p = R.toScreen(e.u ? ix(e) : e.x, e.u ? iz(e) : e.y, e.u ? (e.k === 'cav' ? 34 : 27.5) : (BARH[e.k] || 50));
    if (p.x < -40 || p.y < -20 || p.x > innerWidth + 40 || p.y > innerHeight + 20) continue;
    const w = (e.u ? 18 : 26 + d.w * 12) * zs;
    c.fillStyle = 'rgba(0,0,0,.72)'; c.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 5);
    c.fillStyle = f > .6 ? '#74c365' : f > .3 ? '#e8b84a' : '#e2574c'; c.fillRect(p.x - w / 2, p.y, w * Math.max(0, f), 3);
  }
  if (placing && !over) {
    const d = BD[placing.k], t = placeTile(), ok = placeOk(placing.k, t[0], t[1]);
    const pts = [[t[0], t[1]], [t[0] + d.w, t[1]], [t[0] + d.w, t[1] + d.h], [t[0], t[1] + d.h]].map(q => R.toScreen(q[0] * TS, q[1] * TS, 0));
    c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)); c.closePath();
    c.fillStyle = ok ? 'rgba(116,195,101,.2)' : 'rgba(226,87,76,.28)'; c.fill(); c.strokeStyle = ok ? '#8fe07c' : '#ff6a5a'; c.lineWidth = 1.5; c.stroke();
  }
  if (mouse.down && mouse.drag) { const bx = Math.min(mouse.sx, mouse.x), by = Math.min(mouse.sy, mouse.y), bw = Math.abs(mouse.x - mouse.sx), bh = Math.abs(mouse.y - mouse.sy); c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(bx, by, bw, bh); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1; c.strokeRect(bx + .5, by + .5, bw, bh); }
}
const MMC = [[84, 138, 62], [38, 84, 42], [236, 198, 72], [200, 70, 105], [63, 124, 176]];
function mmXY(x, z) { const k = mm.width / (2 * WPX); return [(x - z) * k + mm.width / 2, (x + z) * k / 2]; }
function mmWorld(mx, my) { const k = mm.width / (2 * WPX), a = (mx - mm.width / 2) / k, b = 2 * my / k; return [clamp((a + b) / 2, 0, WPX), clamp((b - a) / 2, 0, WPX)]; }
function drawMinimap() {
  if (!W) return; const d = mmImg.data;
  for (let i = 0; i < N; i++) { const cl = MMC[W.tiles[i]], f = reveal ? 1 : !expl[i] ? 0 : vis[i] ? 1 : .55, j = i * 4; d[j] = 12 + (cl[0] - 12) * f; d[j + 1] = 10 + (cl[1] - 10) * f; d[j + 2] = 8 + (cl[2] - 8) * f; d[j + 3] = 255; }
  mmSCtx.putImageData(mmImg, 0, 0);
  const m = mmCtx, MWp = mm.width, MHp = mm.height, k = MWp / (2 * MW);
  m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, MWp, MHp);
  m.save(); m.setTransform(k, k / 2, -k, k / 2, MWp / 2, 0); m.imageSmoothingEnabled = false; m.drawImage(mmSmall, 0, 0);
  const drawB = e => { const b = BD[e.k]; m.fillStyle = COL[e.o].m; m.fillRect(e.tx, e.ty, Math.max(1.6, b.w), Math.max(1.6, b.h)); };
  for (const g of ghosts.values()) { const live = W.ents.get(g.id); if (!(live && bVis(live))) drawB(g); }
  for (const e of W.ents.values()) if (!e.u && bVis(e)) drawB(e);
  m.restore();
  for (const e of W.ents.values()) { if (!e.u || !uVis(e)) continue; const [x, y] = mmXY(e.x, e.y); m.fillStyle = selSet.has(e.id) ? '#ffffff' : COL[e.o].l; m.fillRect(x - 3, y - 2.5, 6, 5); }
  for (let i = pings.length - 1; i >= 0; i--) { const p = pings[i]; p.t += .2; if (p.t > 6) { pings.splice(i, 1); continue; } const [x, y] = mmXY(p.x, p.y), r = 8 + (p.t % 1.2) * 18; m.strokeStyle = 'rgba(255,90,74,' + (1 - (p.t % 1.2) / 1.2) + ')'; m.lineWidth = 3; m.beginPath(); m.ellipse(x, y, r, r / 2, 0, 0, 6.2832); m.stroke(); }
  const cs = [[0, HUD_TOP], [innerWidth, HUD_TOP], [innerWidth, innerHeight - HUD_BOT], [0, innerHeight - HUD_BOT]].map(([px, py]) => { const g = R.toGround(px, py); return mmXY(g.x, g.z); });
  m.save(); m.beginPath(); m.moveTo(MWp / 2, 0); m.lineTo(MWp, MHp / 2); m.lineTo(MWp / 2, MHp); m.lineTo(0, MHp / 2); m.closePath(); m.clip();
  m.strokeStyle = '#ffffff'; m.lineWidth = 2.5; m.beginPath(); cs.forEach((p, i) => i ? m.lineTo(p[0], p[1]) : m.moveTo(p[0], p[1])); m.closePath(); m.stroke(); m.restore();
  m.strokeStyle = '#c99a42'; m.lineWidth = 3; m.beginPath(); m.moveTo(MWp / 2, 1.5); m.lineTo(MWp - 1.5, MHp / 2); m.lineTo(MWp / 2, MHp - 1.5); m.lineTo(1.5, MHp / 2); m.closePath(); m.stroke();
}

/* ---------- interface ---------- */
let hudSig = '', cmdSig = '', hudT = 0, quitArmed = 0, fpsN = 0, fpsT = 0;
function showMsg(s, cls) { const m = $('msgs'); if (m.lastChild && m.lastChild.textContent === s && performance.now() - (m.lastT || 0) < 1500) return; m.lastT = performance.now(); const d = document.createElement('div'); d.className = 'msg ' + (cls || ''); d.textContent = s; m.appendChild(d); while (m.children.length > 4) m.removeChild(m.firstChild); setTimeout(() => d.remove(), 3400); }
function costHTML(cost) { const p = []; for (let i = 0; i < 3; i++) if (cost[i]) p.push(cost[i] + ' ' + Sim.RNAME[i]); return p.join(' · '); }
function barHTML(f, cls) { return '<div class="bar ' + (cls || (f > .6 ? '' : f > .3 ? 'mid' : 'low')) + '"><i style="width:' + Math.round(clamp(f, 0, 1) * 100) + '%"></i></div>'; }
function infoHTML() {
  const es = selEnts();
  if (!es.length) return '<div class="hint"><b>Destroy the enemy Town Center to win.</b><br>Select your villagers to gather and build. Train soldiers at the Barracks, Archery Range and Stable. Watch Towers help you hold the first raids. Hold the right mouse button and drag to look around.</div>';
  if (es.length === 1) {
    const e = es[0], d = e.u ? UD[e.k] : BD[e.k], own = e.o === me; let h = '<div class="port ic-' + e.k + '-' + e.o + '"></div><div class="meta"><h3>' + d.n + '<small style="color:' + COL[e.o].l + '">' + (own ? 'Yours' : 'Enemy') + '</small></h3>' + barHTML(e.hp / d.hp) + '<div class="stat"><b>' + Math.max(0, Math.ceil(e.hp)) + '</b> / ' + d.hp + ' health</div>';
    if (e.u) { h += '<div class="stat">Attack <b>' + d.atk + '</b> · Armour <b>' + d.ma + '/' + d.pa + '</b>' + (d.rng ? ' · Range <b>' + (d.rng / TS).toFixed(1) + '</b>' : '') + '</div>'; if (own) h += '<div class="stat">' + ACT[e.act || 0] + (e.carry ? ' · carrying ' + Sim.RNAME[e.ct] : '') + '</div>'; }
    else if (!e.done) h += barHTML(e.prog || 0, 'prog') + '<div class="stat">Under construction, <b>' + Math.round((e.prog || 0) * 100) + '%</b></div>';
    else if (e.k === 'farm') h += (e.food > 0 ? barHTML(e.food / Sim.FARM_FOOD, 'prog') + '<div class="stat"><b>' + Math.ceil(e.food) + '</b> / ' + Sim.FARM_FOOD + ' food left</div>' : '<div class="stat"><b>Fallow.</b> Send a villager to reseed it for 40 wood.</div>');
    else if (own && e.q && e.q.length) h += barHTML(e.qt / UD[e.q[0]].time, 'prog') + '<div class="queue">' + e.q.map((k, i) => '<button class="qi ic-' + k + '-' + e.o + '" data-cancel="' + i + '" title="Cancel ' + UD[k].n + '"></button>').join('') + '</div>';
    else if (own && d.train) h += '<div class="stat">Right-click the map to set where new units gather.</div>';
    else if (d.atk) h += '<div class="stat">Attack <b>' + d.atk + '</b> · Range <b>' + (d.rng / TS).toFixed(1) + '</b></div>';
    else if (own) h += '<div class="stat">' + esc(DESC[e.k] || '') + '</div>';
    if (!e.u && e.done && Sim.GAR[e.k] && own) h += '<div class="stat">Sheltering <b>' + garN(e) + '</b> / ' + Sim.GAR[e.k] + ' villagers' + (e.k === 'tc' && garN(e) ? ' · ' + Math.min(Sim.TC_ARROWS, 1 + garN(e)) + ' arrows' : '') + '</div>';
    return h + '</div>';
  }
  let h = '<div class="multi">'; for (const e of es.slice(0, 30)) { const d = e.u ? UD[e.k] : BD[e.k]; h += '<button class="mi ic-' + e.k + '-' + e.o + '" data-pick="' + e.id + '" title="' + d.n + '"><i><u style="width:' + Math.round(Math.max(0, e.hp / d.hp) * 100) + '%"></u></i></button>'; }
  return h + '</div>';
}
function updateHud(force) {
  if (!W || demo) return;
  const now = performance.now(); if (!force && now - hudT < 200) return; hudT = now;
  const gone = id => { const e = W.ents.get(id); return !e || (e.u && e.gar); };
  if (sel.some(gone)) { sel = sel.filter(id => !gone(id)); selSet = new Set(sel); }
  const P = W.players[me];
  for (let i = 0; i < 3; i++) $('r' + i).textContent = P.res[i] | 0;
  $('rp').textContent = P.pop + '/' + Math.min(P.cap, Sim.MAXPOP); $('rwp').classList.toggle('low', P.pop >= Math.min(P.cap, Sim.MAXPOP));
  const t = W.tick / Sim.TPS; $('clock').textContent = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  $('idleN').textContent = idleVils().length;
  const ih = infoHTML(); if (ih !== hudSig) { hudSig = ih; $('info').innerHTML = ih; }
  const S = slots(); let sig = (placing ? placing.k : '') + (cmdMode || '') + '|';
  for (let i = 0; i < 12; i++) { const s = S[i]; sig += s ? s.t + s.k + (s.cost && !afford(s.cost) ? '0' : '1') + ',' : ','; }
  $('bBell').hidden = !W.players[me].bell;
  if (sig !== cmdSig) {
    cmdSig = sig; let h = '';
    for (let i = 0; i < 12; i++) { const s = S[i]; if (!s) { h += '<button class="cb empty" tabindex="-1"></button>'; continue; } const on = (s.t === 'build' && placing && placing.k === s.k) || (s.t === 'amove' && cmdMode === 'amove'); h += '<button class="cb ' + s.ic + (s.cost && !afford(s.cost) ? ' na' : '') + (on ? ' on' : '') + '" data-i="' + i + '" aria-label="' + esc(s.name) + '"><kbd>' + HOT[i] + '</kbd></button>'; }
    $('cmds').innerHTML = h; $('tip').style.display = 'none';
  }
  if (!rdown && !panning) cv.style.cursor = placing || cmdMode ? 'crosshair' : 'default';
}
function makeIcons() {
  let css = '';
  for (let o = 0; o < 2; o++) {
    for (const k of UK) css += '.ic-' + k + '-' + o + '{background-image:url(' + R.icon('u', k, o) + ')}';
    for (const k of BK) if (k !== 'wall' && k !== 'gate') css += '.ic-' + k + '-' + o + '{background-image:url(' + R.icon('b', k, o) + ')}';
  }
  const add = (name, fn) => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); fn(x); css += '.' + name + '{background-image:url(' + c.toDataURL() + ')}'; };
  add('ic-amove', x => { x.lineCap = 'round'; x.strokeStyle = '#e4e8ee'; x.lineWidth = 7; line(x, 26, 26, 70, 70); line(x, 70, 26, 26, 70); x.strokeStyle = '#d6ab4f'; x.lineWidth = 6; line(x, 20, 62, 34, 76); line(x, 76, 62, 62, 76); });
  add('ic-stop', x => { x.fillStyle = '#e2574c'; x.beginPath(); x.roundRect ? x.roundRect(28, 28, 40, 40, 6) : x.rect(28, 28, 40, 40); x.fill(); });
  add('ic-bell', x => { const g = x.createLinearGradient(30, 20, 66, 70); g.addColorStop(0, '#f6d27a'); g.addColorStop(1, '#a8741e'); x.fillStyle = g; x.beginPath(); x.moveTo(48, 18); x.bezierCurveTo(30, 18, 30, 40, 28, 58); x.lineTo(22, 66); x.lineTo(74, 66); x.lineTo(68, 58); x.bezierCurveTo(66, 40, 66, 18, 48, 18); x.fill(); x.fillStyle = '#6b4a14'; x.beginPath(); x.arc(48, 70, 6, 0, 7); x.fill(); x.strokeStyle = '#fbe6a6'; x.lineWidth = 3; x.beginPath(); x.moveTo(40, 26); x.quadraticCurveTo(35, 38, 35, 52); x.stroke(); });
  add('ic-clear', x => { x.fillStyle = '#74c365'; x.beginPath(); x.arc(48, 48, 26, 0, 7); x.fill(); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#10200c'; x.lineWidth = 8; x.beginPath(); x.moveTo(35, 49); x.lineTo(45, 59); x.lineTo(63, 38); x.stroke(); });
  add('ic-release', x => { x.fillStyle = '#5b3d25'; x.fillRect(22, 22, 30, 52); x.fillStyle = '#231912'; x.fillRect(26, 26, 22, 48); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#efe4c8'; x.lineWidth = 6; x.beginPath(); x.moveTo(44, 48); x.lineTo(76, 48); x.moveTo(65, 37); x.lineTo(76, 48); x.lineTo(65, 59); x.stroke(); });
  add('ic-del', x => { x.lineCap = 'round'; x.strokeStyle = '#e2574c'; x.lineWidth = 9; line(x, 30, 30, 66, 66); line(x, 66, 30, 30, 66); });
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
}
function hudTextures() {
  try {
    const stone = TEX3.panel(31), wood = TEX3.planks(37), rw = document.createElement('canvas'); rw.width = rw.height = 256;
    const g = rw.getContext('2d'); g.translate(128, 128); g.rotate(Math.PI / 2); g.drawImage(wood, -128, -128);
    document.documentElement.style.setProperty('--tex-stone', 'url(' + stone.toDataURL('image/jpeg', .82) + ')');
    document.documentElement.style.setProperty('--tex-wood', 'url(' + rw.toDataURL('image/jpeg', .82) + ')');
  } catch (e) { }
}

/* ---------- input ---------- */
document.addEventListener('contextmenu', e => { if (!e.target.closest('.note')) e.preventDefault(); });
cv.addEventListener('mousedown', e => {
  if (demo || !running || over) return; initAudio(); setMouse(e);
  if (e.button === 1) { panning = { x: e.clientX, y: e.clientY, vx: R.view.x, vz: R.view.z }; e.preventDefault(); return; }
  const right = e.button === 2 || (e.button === 0 && e.ctrlKey);
  if (right) { if (placing || cmdMode) { placing = null; cmdMode = null; cmdSig = ''; updateHud(true); } else rdown = { x: e.clientX, y: e.clientY, vx: R.view.x, vz: R.view.z, moved: false, btn: e.button }; return; }
  if (e.button !== 0) return;
  if (placing) { tryPlace(e.shiftKey); updateHud(true); return; }
  if (cmdMode === 'amove') { const ids = selEnts().filter(u => u.u && u.o === me).map(u => u.id), t = pickAt(mouse.x, mouse.y); if (t && t.o !== me) issue({ c: 'attack', ids, t: t.id }); else issue({ c: 'amove', ids, x: mouse.wx | 0, y: mouse.wy | 0 }); mark(mouse.wx, mouse.wy, 0xff5a4a); sfx('ack'); cmdMode = null; cmdSig = ''; updateHud(true); return; }
  mouse.down = true; mouse.sx = e.clientX; mouse.sy = e.clientY; mouse.drag = false;
});
window.addEventListener('mousemove', e => {
  setMouse(e);
  const drag = rdown || panning;
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (rdown && !rdown.moved && Math.hypot(dx, dy) > 6) { rdown.moved = true; cv.style.cursor = 'grabbing'; }
    if (panning || rdown.moved) { R.view.x = drag.vx; R.view.z = drag.vz; panPx(-dx, -dy); refreshMouse(); }
  }
  if (mouse.down && Math.hypot(e.clientX - mouse.sx, e.clientY - mouse.sy) > 5) mouse.drag = true;
  if (mmDrag) mmMove(e);
});
window.addEventListener('mouseup', e => {
  if (rdown && e.button === rdown.btn) { const r = rdown; rdown = null; cv.style.cursor = placing || cmdMode ? 'crosshair' : 'default'; if (!r.moved && running && !demo && !over) smart(r.x, r.y, e.altKey); return; }
  if (e.button === 1) panning = null; mmDrag = false; if (e.button !== 0) return;
  if (!mouse.down) return; mouse.down = false; if (mouse.drag) boxSelect(e.shiftKey); else clickSelect(e.shiftKey); mouse.drag = false;
});
document.addEventListener('mouseleave', () => { mouse.in = false; });
window.addEventListener('blur', () => { mouse.in = false; rdown = null; panning = null; for (const k in keys) keys[k] = false; });
cv.addEventListener('wheel', e => {
  e.preventDefault(); if (demo) return;
  const g0 = R.toGround(e.clientX, e.clientY);
  R.view.zoom = clamp(R.view.zoom * Math.exp(-clamp(e.deltaY, -60, 60) * .0022), .75, 2.6);
  const g1 = R.toGround(e.clientX, e.clientY); R.view.x += g0.x - g1.x; R.view.z += g0.z - g1.z; clampCam(); refreshMouse();
}, { passive: false });
window.addEventListener('keydown', e => {
  keys[e.code] = true; if (demo || !running || over) return;
  if (e.code.indexOf('Arrow') === 0 || e.code === 'Space') e.preventDefault();
  if (e.key === 'Escape') { if (placing || cmdMode) { placing = null; cmdMode = null; cmdSig = ''; updateHud(true); } else setSel([], true); return; }
  if (e.code.indexOf('Digit') === 0 && !e.metaKey) {
    const n = e.code.slice(5);
    if (e.ctrlKey || e.altKey) { const own = selEnts().filter(u => u.o === me).map(u => u.id); if (own.length) { groups[n] = own; showMsg('Group ' + n + ' saved', 'ok'); } }
    else if (groups[n]) { const ids = groups[n].filter(id => W.ents.has(id)); if (ids.length) { if (ids.length === sel.length && ids.every(i => selSet.has(i))) { const u = W.ents.get(ids[0]); centerOn(u.x, u.y); } setSel(ids); } }
    e.preventDefault(); return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { const ids = selEnts().filter(u => u.o === me).map(u => u.id); if (ids.length) { issue({ c: 'del', ids }); setSel([], true); } e.preventDefault(); return; }
  if (e.key === '.' || e.key === ',') { nextIdle(); return; }
  if (e.key === 'h' || e.key === 'H') { const t = myTC(); if (t) { setSel([t.id]); centerOn(t.x, t.y); } return; }
  if (e.key === 'p' || e.key === 'P') { togglePause(); return; }
  if (e.key === 'b' || e.key === 'B') { toggleBell(); return; }
  if (e.key === 'g' || e.key === 'G') { $('fps').hidden = !$('fps').hidden; return; }
  if (e.code === 'Space') { const es = selEnts(); if (es.length) centerOn(es[0].x, es[0].y); else if (lastAlert) centerOn(lastAlert.x, lastAlert.y); return; }
  const i = HOT.indexOf(e.key.toUpperCase()); if (i >= 0) runSlot(slots()[i]);
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('resize', () => resize());
function mmEvent(e) { const r = mm.getBoundingClientRect(); return mmWorld((e.clientX - r.left) / r.width * mm.width, (e.clientY - r.top) / r.height * mm.height); }
function mmMove(e) { const [x, z] = mmEvent(e); centerOn(x, z); refreshMouse(); }
mm.addEventListener('mousedown', e => {
  if (demo) return; const [x, z] = mmEvent(e);
  if (e.button === 2 || e.ctrlKey) { const ids = selEnts().filter(u => u.u && u.o === me).map(u => u.id); if (ids.length) { issue({ c: 'move', ids, x: x | 0, y: z | 0 }); mark(x, z, 0x7dd56f); sfx('ack'); } }
  else if (e.button === 0) { mmDrag = true; mmMove(e); }
  e.preventDefault();
});
for (const el of [$('top'), $('bot')]) el.addEventListener('mousedown', e => e.stopPropagation());
$('cmds').addEventListener('mousedown', e => { const b = e.target.closest('.cb'); if (!b || b.dataset.i === undefined || e.button !== 0) return; initAudio(); runSlot(slots()[+b.dataset.i]); e.preventDefault(); });
$('cmds').addEventListener('mouseover', e => { const b = e.target.closest('.cb'), tip = $('tip'); if (!b || b.dataset.i === undefined) { tip.style.display = 'none'; return; } const s = slots()[+b.dataset.i]; if (!s) return; tip.innerHTML = '<b>' + esc(s.name) + '</b> <span class="stat">(' + HOT[+b.dataset.i] + ')</span>' + (s.cost ? '<div class="cost' + (afford(s.cost) ? '' : ' na') + '">' + costHTML(s.cost) + '</div>' : '') + '<p>' + esc(s.desc) + '</p>'; tip.style.display = 'block'; });
$('cmds').addEventListener('mouseleave', () => { $('tip').style.display = 'none'; });
$('info').addEventListener('mousedown', e => {
  const q = e.target.closest('[data-cancel]'), p = e.target.closest('[data-pick]');
  if (q) { const b = selEnts()[0]; if (b) issue({ c: 'cancel', b: b.id, i: +q.dataset.cancel }); updateHud(true); }
  else if (p) setSel([+p.dataset.pick]);
});
function togglePause() { if (mode !== 'sp' || over) return; paused = !paused; $('pause').hidden = !paused; $('bPause').textContent = paused ? 'Resume' : 'Pause'; }
$('bIdle').addEventListener('click', nextIdle);
$('bBell').addEventListener('click', toggleBell);
$('bPause').addEventListener('click', togglePause);
$('bSound').addEventListener('click', () => { soundOn = !soundOn; $('bSound').textContent = 'Sound: ' + (soundOn ? 'on' : 'off'); if (soundOn) initAudio(); });
$('bFull').addEventListener('click', () => { try { if (document.fullscreenElement) document.exitFullscreen(); else { const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => showMsg('Full screen is not available here', '')); } } catch (e) { showMsg('Full screen is not available here', ''); } });
$('bQuit').addEventListener('click', () => { const now = performance.now(); if (now - quitArmed < 3000) { quitArmed = 0; $('bQuit').textContent = 'Leave game'; toMenu(); } else { quitArmed = now; $('bQuit').textContent = 'Click again to leave'; setTimeout(() => { $('bQuit').textContent = 'Leave game'; }, 3000); } });
$('bAgain').addEventListener('click', toMenu);
$('bView').addEventListener('click', () => { $('end').hidden = true; });
document.querySelectorAll('[data-diff]').forEach(b => b.addEventListener('click', () => { initAudio(); newGame({ mode: 'sp', seed: (Math.random() * 1e9) | 0, diff: b.dataset.diff }); sfx('done'); }));
$('bHow').addEventListener('click', () => showMenu('mHow'));
$('bHowBack').addEventListener('click', () => showMenu('mMain'));
$('bLanBack').addEventListener('click', () => { closeNet(); showMenu('mMain'); });

/* ---------- playing with a friend ---------- */
function lanText(html) { $('lanText').innerHTML = html; }
function onText(html) { $('onText').innerHTML = html; }
function codeBox(c) { $('codeBox').hidden = !c; $('codeV').textContent = c || ''; }
function setLink() { if (!net) return; setTimeout(async () => { if (!net) return; linkText = NET.LINK_TEXT[await net.link()] || ''; sideLabel(); }, 1800); }
const tilesStr = () => { let t = ''; for (let i = 0; i < N; i++) t += W.tiles[i]; return t; };
function startHost() { const seed = (Math.random() * 1e9) | 0; net.send({ t: 'start', seed }); newGame({ mode: 'host', seed }); setLink(); }
function resumeHost() { net.send({ t: 'resume', seed: W.seed, tiles: tilesStr() }); lost = null; netWait(''); showMsg('Your friend is back', 'ok'); sfx('done'); setLink(); }
function hostMsg(d) {
  switch (d.t) {
    case 'hello': if (running && !demo && mode === 'host' && !over) resumeHost(); else startHost(); break;
    case 'cmd': if (mode === 'host' && W && !over) Sim.cmd(W, 1, d.c); break;
    case 'bye': if (running && !demo && !over) { closeNet(); endGame(me, 'Victory', 'Your friend left the game.'); } break;
  }
}
function guestMsg(d) {
  switch (d.t) {
    case 'start': newGame({ mode: 'guest', seed: d.seed }); setLink(); break;
    case 'resume': // also reaches a guest who reloaded the page and typed the same code again
      if (mode !== 'guest' || !W || over || W.seed !== d.seed) newGame({ mode: 'guest', seed: d.seed });
      for (let i = 0; i < N; i++) { const v = +d.tiles[i]; if (W.tiles[i] !== v) { W.tiles[i] = v; R.tile(i, v); } }
      snapQ = []; offs = []; lost = null; netWait(''); showMsg('Reconnected', 'ok'); setLink(); break;
    case 'snap': onSnap(d); break;
    case 'full': if (!lost) { onText('That room already has two players.'); closeNet(); } break;   // while rejoining, keep trying: the host frees a silent seat after a few seconds
    case 'bye': if (running && !demo && !over) { closeNet(); endGame(me, 'Victory', 'The host left the game.'); } break;
  }
}
const offline = () => onText('Online play needs the web version: <a href="' + PAGES_URL + '" target="_blank" rel="noopener">' + PAGES_URL.replace('https://', '') + '</a>. This preview inside Claude cannot open connections to other computers.');
$('bOnline').addEventListener('click', () => { initAudio(); showMenu('mOnline'); codeBox(null); onText(''); NET.loadPeer().catch(offline); });
$('bOnBack').addEventListener('click', () => { closeNet(); codeBox(null); showMenu('mMain'); });
$('bHost').addEventListener('click', () => {
  closeNet(); codeBox(null); onText('Opening a room…');
  net = NET.host({
    code: c => { codeBox(c); onText('Send this code to your friend. They open <b>' + PAGES_URL.replace('https://', '') + '</b>, choose <b>Online with a room code</b> and type it in. The match starts as soon as they join.'); },
    connect: () => { },
    data: hostMsg,
    drop: () => { if (running && !demo && mode === 'host' && !over) { if (!lost) { lost = { why: 'drop', at: performance.now() }; sfx('err'); } else lost.why = 'drop'; } else onText('Your friend disconnected. The room is still open.'); },
    error: t => { if (t === 'blocked' || t === 'missing') offline(); else onText(NET.ERR_TEXT[t] || 'Connection problem (' + esc(t) + ').'); },
  });
});
$('joinF').addEventListener('submit', e => {
  e.preventDefault(); initAudio();
  const c = NET.cleanCode($('joinCode').value); $('joinCode').value = c;
  if (c.length !== 4) { onText('Room codes have 4 letters.'); return; }
  closeNet(); codeBox(null); onText('Connecting to room <b>' + c + '</b>…');
  net = NET.join(c, {
    connect: () => { if (running && mode === 'guest' && !over) net.send({ t: 'hello', rejoin: 1 }); else { net.send({ t: 'hello' }); onText('Connected. Starting the match…'); } },
    data: guestMsg,
    drop: () => { if (running && mode === 'guest' && !over) { if (!lost) lost = { why: 'drop', at: performance.now() }; else lost.why = 'drop'; retryT = performance.now(); } else onText('The host closed the room.'); },
    error: t => { if (lost) return; if (t === 'blocked' || t === 'missing') offline(); else onText(NET.ERR_TEXT[t] || 'Connection problem (' + esc(t) + ').'); },
  });
});
$('joinCode').addEventListener('input', e => { const v = NET.cleanCode(e.target.value); if (v !== e.target.value) e.target.value = v; });
$('bNetEnd').addEventListener('click', () => { if (running && !over) { closeNet(); endGame(me, 'Victory', 'You ended the game while your friend was away.'); } });
$('bLan').addEventListener('click', () => {
  initAudio(); showMenu('mLan');
  if (!window.LAN) { lanText('This page cannot open a connection between two computers by itself. One of you needs to run the small game server:<br><br>1. Save the file <code>emberhold-server.js</code> on a computer that has Node.js.<br>2. In Terminal, run <code>node emberhold-server.js</code><br>3. It prints an address such as <code>http://192.168.1.20:8080</code>. Both players open that address in a browser on the same Wi-Fi and choose this option again.'); return; }
  lanText('Connecting to the game server…'); closeNet(); role = null;
  net = NET.lan({
    role: (r, urls) => { role = r; lanText(r === 'host' ? 'Waiting for the second player. On the other computer, open <code>' + esc((urls && urls[0]) || location.origin) + '</code> and choose <b>Two players on this network</b>.' : 'Connected. Starting the match…'); },
    peer: on => { if (on && role === 'host') { const seed = (Math.random() * 1e9) | 0; net.send({ t: 'start', seed }); newGame({ mode: 'host', seed }); } else if (!on && running && !demo && !over) { showMsg('The other player left the game', 'bad'); endGame(me); } },
    full: () => lanText('Two players are already connected to this server.'),
    data: d => { if (d.t === 'start' && role === 'guest') newGame({ mode: 'guest', seed: d.seed }); else if (d.t === 'snap') onSnap(d); else if (d.t === 'cmd' && mode === 'host' && W) Sim.cmd(W, 1, d.c); else if (d.t === 'bye' && running && !demo && !over) endGame(me, 'Victory', 'Your friend left the game.'); },
    drop: () => { if (running && !demo && !over && mode !== 'sp') { showMsg('Connection to the other player was lost', 'bad'); endGame(me); } else if (demo) lanText('Could not reach the game server. Check that it is still running.'); },
  });
});
/* Online links: the host pauses and the guest waits while the other side is silent; a real drop is rejoined; after 90 s it's over. */
function netCheck(now) {
  if (!running || demo || over || !net || net.kind !== 'p2p' || (mode !== 'host' && mode !== 'guest')) return;
  if (!lost && net.ready() && net.quiet() > 4000) { lost = { why: 'quiet', at: now }; if (mode === 'host') sfx('err'); }
  if (lost && lost.why === 'quiet') { if (!net.ready()) lost.why = 'drop'; else if (net.quiet() < 1500) { lost = null; netWait(''); return; } }
  if (!lost) return;
  const left = Math.max(0, Math.ceil(90 - (now - lost.at) / 1000));
  if (mode === 'host') {
    netWait(lost.why === 'quiet' ? 'Your friend\'s connection stalled. Waiting for it to recover… ' + left + ' s' : 'Your friend\'s connection dropped. Waiting for them to rejoin with code ' + net.code + '… ' + left + ' s', true);
    if (left <= 0) { closeNet(); endGame(me, 'Victory', 'Your friend did not come back.'); }
  } else {
    netWait('Connection to the host was lost. Reconnecting… ' + left + ' s', false);
    if (lost.why === 'drop' && now - retryT > 3000 && net.rejoin) { retryT = now; net.rejoin(); }
    if (left <= 0) { closeNet(); endGame(-1, 'Disconnected', 'The connection to the host could not be restored.'); }
  }
}
/* A host closing the tab takes the game with it, so tell the guest at once instead of leaving them waiting. */
addEventListener('pagehide', () => { if (net && net.kind === 'p2p' && running && !demo && !over && mode === 'host') net.send({ t: 'bye' }); });
/* Hosts keep the game running while their tab is in the background, so the guest doesn't freeze. */
let hidT = 0;
try {
  const tw = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},50)'], { type: 'text/javascript' })));
  tw.onmessage = () => {
    if (document.hidden) netCheck(performance.now());
    if (!document.hidden || !running || mode !== 'host' || paused || over || lost || simHold) { hidT = 0; return; }
    const now = performance.now(); if (!hidT) { hidT = now; return; }
    acc += now - hidT; hidT = now; let n = 0; while (acc >= 50 && n < 10) { stepSim(); acc -= 50; n++; } if (n === 10) acc = 0;
  };
} catch (e) { }

/* ---------- main loop ---------- */
function frame(now) {
  const dtm = Math.min(100, now - last || 16); last = now; const dt = dtm / 1000;
  if (running && W) {
    if (mode !== 'guest') {
      if (!paused && !over && !simHold && !lost) { acc += dtm; let n = 0; while (acc >= 50 && n < 4) { stepSim(); acc -= 50; n++; if (over) break; } if (n === 4) acc = 0; }
      alpha = paused || over || lost ? 1 : Math.min(1, acc / 50);
      netCheck(now);
    } else {
      playSnaps(now); alpha = Math.min(1, Math.max(0, (now - snapAt) / 100));
      netCheck(now);
    }
    if (demo) {
      let fx = 0, fz = 0, n = 0; for (const e of W.ents.values()) if (e.u && e.act === 2) { fx += e.x; fz += e.y; n++; }
      const a = now / 40000, tg = n > 3 ? { x: fx / n, z: fz / n } : { x: WPX / 2 + Math.cos(a) * WPX * .26, z: WPX / 2 + Math.sin(a) * WPX * .26 };
      if (!demoAim) demoAim = { x: tg.x, z: tg.z };
      demoAim.x += (tg.x - demoAim.x) * Math.min(1, dt * .35); demoAim.z += (tg.z - demoAim.z) * Math.min(1, dt * .35);
      centerOn(demoAim.x, demoAim.z); panPx(-innerWidth * .17, 0);
    } else {
      const sp = 900 * dt; let mx = 0, my = 0;
      if (keys.ArrowLeft) mx--; if (keys.ArrowRight) mx++; if (keys.ArrowUp) my--; if (keys.ArrowDown) my++;
      if (mouse.in && !panning && !rdown && !mouse.down && !mmDrag) { if (mouse.x < 18) mx--; else if (mouse.x > innerWidth - 18) mx++; if (mouse.y < 6) my--; else if (mouse.y > innerHeight - 6) my++; }
      if (mx || my) { panPx(mx * sp, my * sp); refreshMouse(); }
    }
    rallyNow = [];
    if (!demo) for (const id of sel) { const b = W.ents.get(id); if (b && !b.u && b.o === me && b.rx >= 0) rallyNow.push({ bx: b.x, bz: b.y, x: b.rx, z: b.ry, o: b.o }); }
    let ghost = null;
    if (placing && !over && !demo) { const t = placeTile(); ghost = { k: placing.k, tx: t[0], ty: t[1], ok: placeOk(placing.k, t[0], t[1]) }; }
    R.frame({ W, t: now / 1000, dt, freeze: paused || over, alpha, me, reveal, vis, expl, sel: demo ? null : selSet, rally: rallyNow, ghost });
    fpsN++; if (now - fpsT > 500) { if (!$('fps').hidden) $('fps').textContent = Math.round(fpsN * 1000 / (now - fpsT)) + ' fps'; fpsN = 0; fpsT = now; }
    drawOverlay();
    if (!demo) { updateHud(false); if ((now / 200 | 0) !== ((now - dtm) / 200 | 0)) drawMinimap(); }
  }
  requestAnimationFrame(frame);
}
function boot() {
  try { R = R3.create($('gl')); }
  catch (e) { $('bootmsg').textContent = 'This browser could not start 3D graphics (WebGL). Try the latest Chrome, Safari or Firefox.'; return; }
  hudTextures(); resize(); makeIcons(); startDemo();
  $('boot').hidden = true; window.__booted = 1;
  requestAnimationFrame(frame);
}
window.__game = { get W() { return W; }, get R() { return R; }, get net() { return net; }, get mode() { return mode; }, newGame, issue, centerOn, hold: v => { simHold = !!v; }, reveal: v => { reveal = !!v; updateFog(); }, advance: n => { for (let i = 0; i < n && !over; i++) stepSim(); }, state: () => ({ mode, me, over, sel, zoom: R.view.zoom, view: { x: R.view.x, z: R.view.z }, placing, paused }) };
setTimeout(boot, 30);
})();
