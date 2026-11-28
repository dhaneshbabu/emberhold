/* Emberhold simulation: pure logic, no DOM. Runs in the browser and in Node. */
(function (root) {
'use strict';
const TS = 32, MW = 64, MH = 64, N = MW * MH, TPS = 20, DT = 1 / TPS, MAXPOP = 60;
const GRASS = 0, TREE = 1, GOLD = 2, BERRY = 3, WATER = 4;
const RES_OF = [-1, 1, 2, 0, -1];          // tile type -> resource index (0 food, 1 wood, 2 gold)
const TILE_OF = [BERRY, TREE, GOLD];
const AMT0 = [0, 100, 450, 150, 0];
const RATE = [0.62, 0.58, 0.5], FARM_RATE = 0.5, CARRY = 10;
const FARM_FOOD = 300, RESEED = [0, 40, 0];            // food per sowing, cost to reseed
const GAR = { tc: 15, house: 5 }, TC_ARROWS = 6;         // villagers sheltered, most arrows a full Town Center fires
const RNAME = ['food', 'wood', 'gold'];

const UD = {
  vil:    { n: 'Villager',  hp: 30,  atk: 3,  rng: 0,        rof: 1.5, spd: 56, cost: [50, 0, 0],  time: 13, los: 5, cls: 'vil', ma: 0, pa: 0, r: 7 },
  spear:  { n: 'Spearman',  hp: 55,  atk: 4,  rng: 0,        rof: 1.4, spd: 58, cost: [35, 25, 0], time: 11, los: 5, cls: 'inf', ma: 0, pa: 0, r: 7, bonus: { cav: 3.5 } },
  sword:  { n: 'Swordsman', hp: 75,  atk: 8,  rng: 0,        rof: 1.5, spd: 54, cost: [55, 0, 25], time: 12, los: 5, cls: 'inf', ma: 1, pa: 1, r: 7, bonus: { bld: 2 } },
  archer: { n: 'Archer',    hp: 35,  atk: 5,  rng: 4.5 * TS, rof: 1.7, spd: 58, cost: [0, 30, 40], time: 13, los: 7, cls: 'arc', ma: 0, pa: 0, r: 7, bonus: { inf: 1.4 } },
  cav:    { n: 'Knight',    hp: 120, atk: 10, rng: 0,        rof: 1.6, spd: 90, cost: [70, 0, 65], time: 17, los: 6, cls: 'cav', ma: 2, pa: 2, r: 9 },
};
const BD = {
  tc:       { n: 'Town Center',   w: 3, h: 3, hp: 2400, cost: [0, 0, 0],   time: 60, pop: 10, drop: 1, train: ['vil'], atk: 9, rng: 6 * TS, rof: 1.6, los: 8 },
  house:    { n: 'House',         w: 2, h: 2, hp: 400,  cost: [0, 30, 0],  time: 12, pop: 5, los: 3 },
  farm:     { n: 'Farm',          w: 2, h: 2, hp: 200,  cost: [0, 50, 0],  time: 8,  walk: 1, los: 2 },
  store:    { n: 'Storehouse',    w: 2, h: 2, hp: 500,  cost: [0, 70, 0],  time: 14, drop: 1, los: 4 },
  barracks: { n: 'Barracks',      w: 3, h: 3, hp: 900,  cost: [0, 140, 0], time: 22, train: ['spear', 'sword'], los: 5 },
  range:    { n: 'Archery Range', w: 3, h: 3, hp: 800,  cost: [0, 150, 0], time: 22, train: ['archer'], los: 5 },
  stable:   { n: 'Stable',        w: 3, h: 3, hp: 800,  cost: [0, 150, 0], time: 22, train: ['cav'], los: 5 },
  tower:    { n: 'Watch Tower',   w: 1, h: 1, hp: 600,  cost: [0, 60, 70], time: 25, atk: 6, rng: 6.5 * TS, rof: 1.5, los: 8 },
  wall:     { n: 'Wall',          w: 1, h: 1, hp: 450,  cost: [0, 6, 0],   time: 4,  los: 2 },
  gate:     { n: 'Gate',          w: 1, h: 1, hp: 500,  cost: [0, 30, 0],  time: 8,  gate: 1, los: 3 },
};
for (const k in BD) { BD[k].cls = 'bld'; BD[k].ma = 0; BD[k].pa = 4; }
const UK = Object.keys(UD), BK = Object.keys(BD);
const DIFF = {
  easy:   { v: 10, t0: 780, w0: 3, wg: 2, iv: 40, cap: 14, q: 1, gm: 0.85 },
  normal: { v: 17, t0: 560, w0: 5, wg: 3, iv: 20, cap: 26, q: 1, gm: 1 },
  hard:   { v: 24, t0: 400, w0: 7, wg: 4, iv: 10, cap: 40, q: 2, gm: 1.15 },
};

function rng32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* ---------- map ---------- */
function genMap(seed) {
  for (let i = 0; i < 40; i++) { const t = tryGen(seed + i * 7919); if (t) return t; }
  return new Uint8Array(N);
}
function tryGen(seed) {
  const r = rng32(seed), t = new Uint8Array(N), BX = 9.5, BY = 9.5;
  const dB = (x, y) => Math.min(Math.hypot(x + .5 - BX, y + .5 - BY), Math.hypot(MW - x - .5 - BX, MH - y - .5 - BY));
  const set = (x, y, v, minD) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= MW || y >= MH || dB(x, y) < minD) return; t[y * MW + x] = v; t[(MH - 1 - y) * MW + (MW - 1 - x)] = v; };
  const blob = (cx, cy, n, v, minD, R) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R * (0.35 + 0.65 * r()); set(cx + Math.cos(a) * d, cy + Math.sin(a) * d, v, minD); } };
  const at = (a, d) => [BX - .5 + Math.cos(a) * d, BY - .5 + Math.sin(a) * d];
  for (let i = 0; i < 2; i++) blob(10 + r() * 44, 10 + r() * 44, 45, WATER, 14, 3.2);
  for (let i = 0; i < 12; i++) { const n = 40 + r() * 70; blob(2 + r() * 60, 2 + r() * 60, n, TREE, 8.5, Math.sqrt(n) * 0.62); }
  const a0 = r() * 6.283;
  let p = at(a0, 10.5); blob(p[0], p[1], 70, TREE, 6.5, 3.6);
  p = at(0.785 + 1.2 + r() * .4, 15); blob(p[0], p[1], 50, TREE, 8.5, 3.2);
  p = at(a0 + 2.1, 6.5); blob(p[0], p[1], 16, BERRY, 4.6, 1.3);
  p = at(a0 + 4.2, 7); blob(p[0], p[1], 14, GOLD, 4.8, 1.25);
  p = at(0.785 + (r() - .5), 15.5); blob(p[0], p[1], 14, GOLD, 9, 1.3);
  blob(24 + r() * 6, 34 + r() * 6, 16, GOLD, 14, 1.4);
  blob(18 + r() * 26, 18 + r() * 26, 14, BERRY, 13, 1.3);
  // resources near the base must exist
  let nb = 0, ng = 0, nt = 0;
  for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) { const v = t[y * MW + x], d = Math.hypot(x - 9, y - 9); if (v === BERRY && d < 10) nb++; if (v === GOLD && d < 10) ng++; if (v === TREE && d < 15) nt++; }
  if (nb < 5 || ng < 5 || nt < 25) return null;
  // bases must be connected
  const seen = new Uint8Array(N), q = [12 * MW + 9]; seen[q[0]] = 1; const goal = (MH - 13) * MW + (MW - 10);
  if (t[q[0]] || t[goal]) return null;
  for (let h = 0; h < q.length; h++) { const c = q[h], x = c % MW, y = (c / MW) | 0; if (c === goal) return t;
    if (x > 0 && !seen[c - 1] && !t[c - 1]) { seen[c - 1] = 1; q.push(c - 1); } if (x < MW - 1 && !seen[c + 1] && !t[c + 1]) { seen[c + 1] = 1; q.push(c + 1); }
    if (y > 0 && !seen[c - MW] && !t[c - MW]) { seen[c - MW] = 1; q.push(c - MW); } if (y < MH - 1 && !seen[c + MW] && !t[c + MW]) { seen[c + MW] = 1; q.push(c + MW); } }
  return null;
}

/* ---------- world ---------- */
function create(seed, opts) {
  opts = opts || {};
  const tiles = genMap(seed);
  const w = { seed, tick: 0, tiles, amt: new Float32Array(N), occ: new Int32Array(N), blk: new Uint8Array(N), ents: new Map(), nid: 1, players: [], proj: [], events: [], tchg: [], winner: -1, ais: [], pb: 0, r: rng32(seed ^ 0x5bd1e995) };
  for (let i = 0; i < N; i++) { w.amt[i] = AMT0[tiles[i]]; w.blk[i] = tiles[i] ? 1 : 0; }
  for (let p = 0; p < 2; p++) w.players.push({ res: [200, 260, 100], pop: 0, cap: 0, kills: 0, lost: 0, razed: 0, alert: -999, housed: -999, gm: 1, bell: 0 });
  const tcs = [[8, 8], [MW - 11, MH - 11]];
  for (let p = 0; p < 2; p++) {
    const [tx, ty] = tcs[p]; addBld(w, 'tc', p, tx, ty, true);
    for (let i = 0; i < 3; i++) addUnit(w, 'vil', p, (tx + 0.5 + i) * TS, (p ? ty - 0.6 : ty + 3.6) * TS);
  }
  (opts.ai || []).forEach((d, p) => { if (d && DIFF[d]) { w.ais.push({ p, D: DIFF[d], mode: 0, wave: 0, next: DIFF[d].t0 }); w.players[p].gm = DIFF[d].gm; } });
  return w;
}
function mirror(seed) {
  return { seed, tick: 0, tiles: genMap(seed), amt: null, occ: new Int32Array(N), ents: new Map(), players: [0, 1].map(() => ({ res: [0, 0, 0], pop: 0, cap: 0, kills: 0, lost: 0, razed: 0, bell: 0 })), winner: -1 };
}
function addUnit(w, k, o, x, y) {
  const d = UD[k];
  const e = { id: w.nid++, k, o, u: 1, x, y, px: x, py: y, hp: d.hp, st: 'idle', act: 0, face: o ? Math.PI : 0, cd: 0, carry: 0, ct: 0, gr: -1, gx: 0, gy: 0, gb: 0, tgt: 0, path: null, pi: 0, gk: null, rp: 0, rpc: 0, part: false, bd: 0, bt: 0, am: null, dx: 0, dy: 0, anch: false, hit: -999, gs: 0, gar: 0, prev: null };
  w.ents.set(e.id, e); w.players[o].pop++; return e;
}
function addBld(w, k, o, tx, ty, done) {
  const d = BD[k];
  const e = { id: w.nid++, k, o, u: 0, tx, ty, x: (tx + d.w / 2) * TS, y: (ty + d.h / 2) * TS, hp: done ? d.hp : Math.max(1, d.hp * 0.05), prog: done ? 1 : 0, done: !!done, q: [], qt: 0, rx: -1, ry: -1, cd: 0, worker: 0, hit: -999, food: k === 'farm' ? FARM_FOOD : 0, gar: [] };
  e.px = e.x; e.py = e.y;
  for (let y = ty; y < ty + d.h; y++) for (let x = tx; x < tx + d.w; x++) { const i = y * MW + x; w.occ[i] = e.id; w.blk[i] = d.walk ? 0 : d.gate ? 2 + o : 1; }
  w.ents.set(e.id, e); if (done && d.pop) w.players[o].cap += d.pop; return e;
}
function rectOf(e) {
  if (e.u) return { x0: e.x, y0: e.y, x1: e.x, y1: e.y };
  const d = BD[e.k]; return { x0: e.tx * TS, y0: e.ty * TS, x1: (e.tx + d.w) * TS, y1: (e.ty + d.h) * TS };
}
function areaFree(w, tx, ty, bw, bh) {
  if (tx < 0 || ty < 0 || tx + bw > MW || ty + bh > MH) return false;
  for (let y = ty; y < ty + bh; y++) for (let x = tx; x < tx + bw; x++) { const i = y * MW + x; if (w.tiles[i] !== GRASS || w.occ[i]) return false; }
  return true;
}
function canPlace(w, k, tx, ty) { const d = BD[k]; return !!d && areaFree(w, tx, ty, d.w, d.h); }
function blkPx(w, x, y, p) {
  const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return true;
  const v = w.blk[ty * MW + tx]; return v !== 0 && v !== 2 + p;
}
function nearFree(w, tx, ty, p, maxR) {
  for (let r = 0; r <= (maxR || 8); r++) {
    let best = null, bd = 1e9;
    for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
      if (Math.max(Math.abs(x - tx), Math.abs(y - ty)) !== r || x < 0 || y < 0 || x >= MW || y >= MH) continue;
      const v = w.blk[y * MW + x]; if (v !== 0 && v !== 2 + p) continue;
      const d = (x - tx) * (x - tx) + (y - ty) * (y - ty); if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) return best;
  }
  return null;
}
function setTile(w, i, v) { w.tiles[i] = v; w.amt[i] = 0; if (!w.occ[i]) w.blk[i] = v ? 1 : 0; w.tchg.push([i, v]); }
function msg(w, p, s) { w.events.push({ e: 'msg', o: p, s }); }

/* ---------- pathfinding ---------- */
const _g = new Float32Array(N), _from = new Int32Array(N), _st = new Uint32Array(N), _cl = new Uint32Array(N);
let _gen = 0; const hI = [], hF = [];
function hpush(i, f) { let n = hI.length; hI.push(i); hF.push(f); while (n > 0) { const p = (n - 1) >> 1; if (hF[p] <= f) break; hI[n] = hI[p]; hF[n] = hF[p]; n = p; } hI[n] = i; hF[n] = f; }
function hpop() {
  const top = hI[0], li = hI.pop(), lf = hF.pop(), len = hI.length;
  if (len) { let n = 0; for (;;) { let c = 2 * n + 1; if (c >= len) break; if (c + 1 < len && hF[c + 1] < hF[c]) c++; if (hF[c] >= lf) break; hI[n] = hI[c]; hF[n] = hF[c]; n = c; } hI[n] = li; hF[n] = lf; }
  return top;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function findPath(w, sx, sy, x0, y0, x1, y1, p) {
  _gen++; hI.length = 0; hF.length = 0;
  const blk = w.blk, pv = 2 + p;
  const hf = (x, y) => { const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0; return dx + dy - 0.5858 * (dx < dy ? dx : dy); };
  const s = sy * MW + sx; _g[s] = 0; _st[s] = _gen; _from[s] = -1; hpush(s, hf(sx, sy));
  let best = s, bestH = hf(sx, sy), goal = -1;
  while (hI.length) {
    const c = hpop(); if (_cl[c] === _gen) continue; _cl[c] = _gen;
    const cx = c % MW, cy = (c / MW) | 0, hc = hf(cx, cy);
    if (hc === 0) { goal = c; break; }
    if (hc < bestH) { bestH = hc; best = c; }
    for (let d = 0; d < 8; d++) {
      const nx = cx + DIRS[d][0], ny = cy + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      const ni = ny * MW + nx, v = blk[ni]; if (v !== 0 && v !== pv) continue;
      if (d > 3) { const a = blk[cy * MW + nx], b = blk[ny * MW + cx]; if ((a !== 0 && a !== pv) || (b !== 0 && b !== pv)) continue; }
      const ng = _g[c] + (d > 3 ? 1.4142 : 1);
      if (_st[ni] !== _gen || ng < _g[ni]) { _st[ni] = _gen; _g[ni] = ng; _from[ni] = c; hpush(ni, ng + hf(nx, ny)); }
    }
  }
  const pts = []; let c = goal >= 0 ? goal : best;
  while (c !== s && c >= 0) { pts.push([(c % MW) * TS + 16, ((c / MW) | 0) * TS + 16]); c = _from[c]; }
  pts.reverse(); return { pts, partial: goal < 0 };
}
function clearLine(w, x0, y0, x1, y1, p) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy); if (d < 1) return true;
  const n = Math.ceil(d / 8), ox = -dy / d * 7, oy = dx / d * 7;
  for (let i = 0; i <= n; i++) { const x = x0 + dx * i / n, y = y0 + dy * i / n; if (blkPx(w, x, y, p) || blkPx(w, x + ox, y + oy, p) || blkPx(w, x - ox, y - oy, p)) return false; }
  return true;
}
function smooth(w, e, pts) {
  const out = []; let cx = e.x, cy = e.y, i = 0;
  while (i < pts.length) {
    let j = Math.min(pts.length - 1, i + 14);
    while (j > i && !clearLine(w, cx, cy, pts[j][0], pts[j][1], e.o)) j--;
    out.push(pts[j]); cx = pts[j][0]; cy = pts[j][1]; i = j + 1;
  }
  return out;
}
function tryPos(w, e, nx, ny) {
  if (!blkPx(w, nx, ny, e.o) || blkPx(w, e.x, e.y, e.o)) { e.x = nx; e.y = ny; return true; }
  if (!blkPx(w, nx, e.y, e.o)) { e.x = nx; return true; }
  if (!blkPx(w, e.x, ny, e.o)) { e.y = ny; return true; }
  return false;
}
function stepTo(w, e, tx, ty) {   // 1 arrived, 0 moving, -1 blocked
  const sp = UD[e.k].spd, dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy), s = (e.gs && (e.st === 'move' || e.st === 'amove') ? Math.min(sp, e.gs) : sp) * DT;
  if (d < 0.01) return 1;
  e.face = Math.atan2(dy, dx);
  if (d <= s) return tryPos(w, e, tx, ty) ? 1 : -1;
  return tryPos(w, e, e.x + dx / d * s, e.y + dy / d * s) ? 0 : -1;
}
/* Walk toward a rectangle until within reach. 1 = in reach, 0 = on the way, 2 = cannot get there. */
function approach(w, e, R, reach, key, exp) {
  const cx = e.x < R.x0 ? R.x0 : e.x > R.x1 ? R.x1 : e.x, cy = e.y < R.y0 ? R.y0 : e.y > R.y1 ? R.y1 : e.y;
  const d = Math.hypot(cx - e.x, cy - e.y);
  if (d <= reach) return 1;
  if (e.rpc > 0) e.rpc--;
  if (!e.path || (e.gk !== key && e.rpc <= 0)) {
    if (e.rp > 0) { e.rp--; return 0; }
    if (w.pb <= 0) return 0; w.pb--;
    const sx = clamp(Math.floor(e.x / TS), 0, MW - 1), sy = clamp(Math.floor(e.y / TS), 0, MH - 1);
    const res = findPath(w, sx, sy, Math.floor(R.x0 / TS) - exp, Math.floor(R.y0 / TS) - exp, Math.floor(Math.max(R.x0, R.x1 - 0.01) / TS) + exp, Math.floor(Math.max(R.y0, R.y1 - 0.01) / TS) + exp, e.o);
    e.path = smooth(w, e, res.pts); e.pi = 0; e.gk = key; e.part = res.partial; e.rpc = 10; e.bd = 1e9; e.bt = 0;
  }
  e.act = 1;
  if (e.pi < e.path.length) {
    const pt = e.path[e.pi], r = stepTo(w, e, pt[0], pt[1]);
    if (r === 1) { e.pi++; e.bt = 0; } else if (r === -1) { if (++e.bt > 6) { e.path = null; e.rp = 4; e.bt = 0; } } else e.bt = 0;
    return 0;
  }
  if (e.part) return 2;
  stepTo(w, e, cx, cy);
  if (d < e.bd - 0.5) { e.bd = d; e.bt = 0; } else if (++e.bt > 20) { e.path = null; e.rp = 4; return 2; }
  return 0;
}

/* ---------- combat ---------- */
function damage(a, t, ranged) { const td = t.u ? UD[t.k] : BD[t.k]; let d = a.atk; if (a.bonus && a.bonus[td.cls]) d *= a.bonus[td.cls]; d -= ranged ? td.pa : td.ma; return d < 1 ? 1 : d; }
function hurt(w, t, dm, src, so) {
  if (!w.ents.has(t.id) || (t.u && t.gar)) return;
  t.hp -= dm; t.hit = w.tick;
  const P = w.players[t.o];
  if (w.tick - P.alert > 160) { P.alert = w.tick; w.events.push({ e: 'alert', o: t.o, x: t.x | 0, y: t.y | 0 }); }
  if (t.hp <= 0) { kill(w, t, so); return; }
  if (t.u && t.k !== 'vil' && src && src.u && w.ents.has(src.id)) {
    if (t.st === 'idle') { t.st = 'atk'; t.tgt = src.id; t.gk = null; }
    else if (t.st === 'atk' && t.tgt !== src.id) { const c = w.ents.get(t.tgt); if (c && !c.u && !BD[c.k].atk) { t.tgt = src.id; t.gk = null; } }
  }
}
function kill(w, t, by) {
  if (!w.ents.has(t.id)) return;
  w.ents.delete(t.id); const P = w.players[t.o];
  if (t.u) {
    P.pop--; P.lost++; if (by >= 0 && by !== t.o) w.players[by].kills++;
    if (t.gb) { const f = w.ents.get(t.gb); if (f && f.worker === t.id) f.worker = 0; }
    if (t.gar) { const b = w.ents.get(t.gar); if (b && b.gar) { const i = b.gar.indexOf(t.id); if (i >= 0) b.gar.splice(i, 1); } }
    w.events.push({ e: 'die', x: t.x | 0, y: t.y | 0, k: t.k, o: t.o, f: +t.face.toFixed(2), id: t.id });
  } else {
    const d = BD[t.k];
    for (let y = t.ty; y < t.ty + d.h; y++) for (let x = t.tx; x < t.tx + d.w; x++) { const i = y * MW + x; w.occ[i] = 0; w.blk[i] = w.tiles[i] ? 1 : 0; }
    if (t.done && d.pop) P.cap -= d.pop;
    if (t.gar && t.gar.length) ejectAll(w, t, false);
    if (by >= 0 && by !== t.o) w.players[by].razed++;
    w.events.push({ e: 'col', x: t.x | 0, y: t.y | 0, k: t.k, o: t.o, w: d.w });
    if (t.k === 'tc' && w.winner < 0) w.winner = 1 - t.o;
  }
}
function fire(w, e, t, d) {
  const dm = damage(d, t, d.rng > 0);
  if (d.rng > 0) {
    const T = Math.max(0.12, Math.hypot(t.x - e.x, t.y - e.y) / 280);
    w.proj.push({ tid: t.id, dmg: dm, t: T, src: e.id, o: e.o });
    w.events.push({ e: 'arrow', x: e.x | 0, y: (e.y - (e.u ? 10 : 28)) | 0, tid: t.id, T: +T.toFixed(2), s: e.id });
  } else { hurt(w, t, dm, e, e.o); w.events.push({ e: 'hit', x: t.x | 0, y: t.y | 0, b: t.u ? 0 : 1 }); }
}
function acquire(w, e, rad, inclB) {
  let best = null, bd = rad * rad, bestB = null, bbd = bd;
  for (const t of w.ents.values()) {
    if (t.o === e.o || (t.u && t.gar)) continue;
    const dx = t.x - e.x, dy = t.y - e.y, d2 = dx * dx + dy * dy;
    if (t.u) { if (d2 < bd) { bd = d2; best = t; } }
    else if (inclB && t.k !== 'wall' && t.k !== 'gate') { const s = BD[t.k].w * TS * 0.5, dd = Math.max(0, Math.sqrt(d2) - s); if (dd * dd < bbd) { bbd = dd * dd; bestB = t; } }
  }
  return best || bestB;
}
function nearEnemyBld(w, e, rad) {
  let best = null, bd = rad * rad;
  for (const t of w.ents.values()) { if (t.o === e.o || t.u) continue; const dx = t.x - e.x, dy = t.y - e.y, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = t; } }
  return best;
}

/* ---------- units ---------- */
function reset(w, e) {
  if (e.gb) { const f = w.ents.get(e.gb); if (f && f.worker === e.id) f.worker = 0; }
  e.path = null; e.gk = null; e.am = null; e.tgt = 0; e.gb = 0; e.gr = -1; e.rp = 0; e.gs = 0; e.st = 'idle';
}
function findRes(w, cx, cy, type, maxR) {
  let best = null, bd = 1e9;
  const x0 = Math.max(0, cx - maxR), x1 = Math.min(MW - 1, cx + maxR), y0 = Math.max(0, cy - maxR), y1 = Math.min(MH - 1, cy + maxR);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * MW + x; if (w.tiles[i] !== type) continue;
    const d = (x - cx) * (x - cx) + (y - cy) * (y - cy); if (d >= bd) continue;
    if ((x > 0 && !w.blk[i - 1]) || (x < MW - 1 && !w.blk[i + 1]) || (y > 0 && !w.blk[i - MW]) || (y < MH - 1 && !w.blk[i + MW])) { bd = d; best = [x, y]; }
  }
  return best;
}
function resList(w, cx, cy, type, R) {
  const out = [];
  for (let y = Math.max(0, cy - R); y <= Math.min(MH - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(MW - 1, cx + R); x++) {
    const i = y * MW + x; if (w.tiles[i] !== type) continue;
    if ((x > 0 && !w.blk[i - 1]) || (x < MW - 1 && !w.blk[i + 1]) || (y > 0 && !w.blk[i - MW]) || (y < MH - 1 && !w.blk[i + MW])) out.push([x, y, (x - cx) * (x - cx) + (y - cy) * (y - cy)]);
  }
  out.sort((a, b) => a[2] - b[2]); return out;
}
function farmBusy(w, f, e) { if (!f.worker || f.worker === e.id) return false; const o = w.ents.get(f.worker); return !!(o && o.gb === f.id && (o.st === 'gather' || o.st === 'return')); }
function freeFarm(w, e) {
  const ok = w.players[e.o].res[1] >= RESEED[1]; let best = null, bd = 1e18;
  for (const f of w.ents.values()) {
    if (f.u || f.o !== e.o || f.k !== 'farm' || !f.done || farmBusy(w, f, e) || (f.food <= 0 && !ok)) continue;
    const d = (f.x - e.x) ** 2 + (f.y - e.y) ** 2 + (f.food <= 0 ? 1e9 : 0); if (d < bd) { bd = d; best = f; }
  }
  return best;
}
/* An exhausted farm sows itself again for 40 wood, if the owner has it. */
function reseed(w, f) {
  const R = w.players[f.o].res; if (R[1] < RESEED[1]) return false;
  R[1] -= RESEED[1]; f.food = FARM_FOOD; w.events.push({ e: 'reseed', o: f.o, x: f.x | 0, y: f.y | 0 }); return true;
}
/* ---------- shelter: Town Center and houses ---------- */
function incoming(w, b) { let n = 0; for (const u of w.ents.values()) if (u.u && u.st === 'enter' && u.tgt === b.id) n++; return n; }
function roomIn(w, b) { return b.done && GAR[b.k] ? GAR[b.k] - b.gar.length - incoming(w, b) : 0; }
function shelterFor(w, e, skip) {
  let best = null, bd = 1e18;
  for (const b of w.ents.values()) { if (b.u || b.o !== e.o || b.id === skip || roomIn(w, b) <= 0) continue; const d = (b.x - e.x) ** 2 + (b.y - e.y) ** 2; if (d < bd) { bd = d; best = b; } }
  return best;
}
function enterB(w, e, b) {
  const P = w.players[e.o];
  if (BD[b.k].drop && e.carry >= 1) { P.res[e.ct] += Math.round(e.carry); e.carry = 0; }
  if (e.gb) { const f = w.ents.get(e.gb); if (f && f.worker === e.id) f.worker = 0; }
  b.gar.push(e.id); e.gar = b.id; e.st = 'gar'; e.path = null; e.gk = null; e.x = e.px = b.x; e.y = e.py = b.y;
}
function savePrev(e) { if (e.st !== 'enter' && e.st !== 'gar' && !e.prev) e.prev = { st: e.st, gr: e.gr, gx: e.gx, gy: e.gy, gb: e.gb, tgt: e.tgt, dx: e.dx, dy: e.dy }; }
/* Back to whatever the villager was doing before the bell. */
function restoreTask(w, u) {
  const p = u.prev; u.prev = null; reset(w, u); if (!p) return;
  if (p.st === 'gather' || p.st === 'return') {
    if (p.gb) { const f = w.ents.get(p.gb); if (f && f.o === u.o && f.k === 'farm') { u.st = 'gather'; u.gb = f.id; u.gr = 0; if (u.ct !== 0) u.carry = 0; u.ct = 0; } return; }
    if (p.gr < 0) return;
    const type = TILE_OF[p.gr]; let gx = p.gx, gy = p.gy;
    if (w.tiles[gy * MW + gx] !== type) { const nt = findRes(w, gx, gy, type, 9); if (!nt) return; gx = nt[0]; gy = nt[1]; }
    u.st = 'gather'; u.gr = p.gr; u.gx = gx; u.gy = gy; if (u.ct !== p.gr) u.carry = 0; u.ct = p.gr; return;
  }
  if (p.st === 'build') { const b = w.ents.get(p.tgt); if (b && b.o === u.o && !b.u && (!b.done || b.hp < BD[b.k].hp)) { u.st = 'build'; u.tgt = b.id; } return; }
  if (p.st === 'move') { u.st = 'move'; u.dx = p.dx; u.dy = p.dy; }
}
function ejectAll(w, b, restore) {
  const P = w.players[b.o], ids = b.gar.slice(); b.gar.length = 0;
  for (const id of ids) {
    const u = w.ents.get(id); if (!u) continue;
    const sp = spawnPos(w, b); u.gar = 0; u.st = 'idle'; u.x = u.px = sp[0] + ((u.id * 7) % 9) - 4; u.y = u.py = sp[1] + ((u.id * 13) % 9) - 4;
    if (restore) restoreTask(w, u);
    else if (P.bell) { const s = shelterFor(w, u); if (s) { u.st = 'enter'; u.tgt = s.id; } }
  }
}
/* Town bell: every villager heads for the nearest shelter with room, nearest first. */
function ringBell(w, p) {
  const P = w.players[p]; P.bell = 1;
  const vs = [], bs = [];
  for (const e of w.ents.values()) { if (e.o !== p) continue; if (e.u) { if (e.k === 'vil' && !e.gar && e.st !== 'enter') vs.push(e); } else if (e.done && GAR[e.k]) bs.push(e); }
  const room = new Map(bs.map(b => [b.id, roomIn(w, b)])), pairs = [];
  for (let i = 0; i < vs.length; i++) for (const b of bs) pairs.push([(b.x - vs[i].x) ** 2 + (b.y - vs[i].y) ** 2, i, b]);
  pairs.sort((a, b) => a[0] - b[0]);
  const done = new Uint8Array(vs.length); let n = 0;
  for (const [, i, b] of pairs) { if (done[i] || room.get(b.id) <= 0) continue; done[i] = 1; room.set(b.id, room.get(b.id) - 1); const e = vs[i]; savePrev(e); reset(w, e); e.st = 'enter'; e.tgt = b.id; n++; }
  w.events.push({ e: 'bell', o: p, n, left: vs.length - n });
}
function allClear(w, p) {
  const P = w.players[p]; P.bell = 0;
  for (const e of Array.from(w.ents.values())) {
    if (e.o !== p) continue;
    if (!e.u && e.gar && e.gar.length) ejectAll(w, e, true);
    else if (e.u && e.st === 'enter' && e.prev) restoreTask(w, e);
  }
  w.events.push({ e: 'clear', o: p });
}
function nearestDrop(w, e) {
  let best = null, bd = 1e18;
  for (const b of w.ents.values()) { if (b.u || b.o !== e.o || !b.done || !BD[b.k].drop) continue; const d = (b.x - e.x) ** 2 + (b.y - e.y) ** 2; if (d < bd) { bd = d; best = b; } }
  return best;
}
function nextBuild(w, e) {
  let best = null, bd = (12 * TS) ** 2;
  for (const b of w.ents.values()) { if (b.u || b.o !== e.o || b.done) continue; const d = (b.x - e.x) ** 2 + (b.y - e.y) ** 2; if (d < bd) { bd = d; best = b; } }
  if (best) { e.tgt = best.id; e.gk = null; e.path = null; } else reset(w, e);
}
function afterTarget(w, e) {
  e.tgt = 0; e.gk = null; e.path = null;
  if (e.am) { e.st = 'amove'; return; }
  if (e.k !== 'vil') { const t = acquire(w, e, UD[e.k].los * TS + 16, true); if (t) { e.tgt = t.id; e.st = 'atk'; return; } }
  reset(w, e);
}
function unitTick(w, e) {
  const d = UD[e.k]; e.act = e.st === 'idle' ? 0 : 5; if (e.cd > 0) e.cd -= DT;
  switch (e.st) {
    case 'gar': e.act = 6; if (e.hp < d.hp && (w.tick + e.id) % TPS === 0) e.hp = Math.min(d.hp, e.hp + 1); break;
    case 'enter': {
      const b = w.ents.get(e.tgt);
      if (!b || b.o !== e.o || !b.done || !GAR[b.k] || b.gar.length >= GAR[b.k]) { const s = shelterFor(w, e, b ? b.id : 0); if (s) { e.tgt = s.id; e.gk = null; e.path = null; } else if (e.prev) restoreTask(w, e); else reset(w, e); break; }
      const r = approach(w, e, rectOf(b), 10, 'e' + b.id, 1);
      if (r === 1) enterB(w, e, b); else if (r === 2) { const s = shelterFor(w, e, b.id); if (s) { e.tgt = s.id; e.gk = null; e.path = null; } else if (e.prev) restoreTask(w, e); else reset(w, e); }
      break;
    }
    case 'idle':
      if (e.k !== 'vil' && (w.tick + e.id) % 6 === 0) { const t = acquire(w, e, d.los * TS + 16, true); if (t) { e.tgt = t.id; e.st = 'atk'; e.gk = null; } }
      break;
    case 'move': {
      const r = approach(w, e, { x0: e.dx, y0: e.dy, x1: e.dx, y1: e.dy }, 2, 'm' + e.dx + ',' + e.dy, 0);
      if (r) reset(w, e); break;
    }
    case 'amove': {
      if ((w.tick + e.id) % 6 === 0) { const t = acquire(w, e, d.los * TS + 16, true); if (t) { e.tgt = t.id; e.st = 'atk'; e.gk = null; e.path = null; break; } }
      const r = approach(w, e, { x0: e.am[0], y0: e.am[1], x1: e.am[0], y1: e.am[1] }, 3, 'm' + e.am[0] + ',' + e.am[1], 0);
      if (r === 1) reset(w, e);
      else if (r === 2) { const t = nearEnemyBld(w, e, 6 * TS); if (t) { e.tgt = t.id; e.st = 'atk'; e.gk = null; e.path = null; } else reset(w, e); }
      break;
    }
    case 'atk': {
      const t = w.ents.get(e.tgt);
      if (!t || t.o === e.o) { afterTarget(w, e); break; }
      const R = rectOf(t), reach = d.rng > 0 ? d.rng : 10 + (t.u ? UD[t.k].r : 0);
      const key = t.u ? 'a' + t.id + ':' + (Math.floor(t.x / TS) + Math.floor(t.y / TS) * MW) : 'a' + t.id;
      const r = approach(w, e, R, reach, key, t.u ? 0 : 1);
      if (r === 1) {
        e.act = 2; e.face = Math.atan2(t.y - e.y, t.x - e.x);
        if (e.cd <= 0) { e.cd = d.rof; fire(w, e, t, d); }
      } else if (r === 2) {
        const o = nearEnemyBld(w, e, 4 * TS);
        if (o && o.id !== e.tgt) { e.tgt = o.id; e.gk = null; e.path = null; } else { const am = e.am; e.am = null; afterTarget(w, e); if (e.st === 'idle' && am) e.am = null; }
      }
      break;
    }
    case 'gather': {
      if (e.carry >= CARRY) { e.carry = CARRY; e.st = 'return'; e.gk = null; e.path = null; break; }
      if (e.gb) {
        const f = w.ents.get(e.gb);
        if (!f) { reset(w, e); break; }
        if (!f.done) { e.st = 'build'; e.tgt = f.id; e.gk = null; break; }
        if (farmBusy(w, f, e)) { const nf = freeFarm(w, e); if (nf) { e.gb = nf.id; e.gk = null; e.path = null; } else reset(w, e); break; }
        if (f.food <= 0 && !reseed(w, f)) { msg(w, e.o, 'Not enough wood to reseed the farm (40 wood)'); if (e.carry >= 1) { e.gr = -1; e.st = 'return'; e.gk = null; e.path = null; } else reset(w, e); break; }
        f.worker = e.id;
        const R = rectOf(f); R.x0 += 12; R.y0 += 12; R.x1 -= 12; R.y1 -= 12;
        const r = approach(w, e, R, 1, 'f' + f.id, 0);
        if (r === 1) {
          e.act = 3; const a = Math.min(FARM_RATE * w.players[e.o].gm * DT, f.food); e.carry += a; f.food -= a;
          if (f.food <= 0.001) { f.food = 0; if (!reseed(w, f)) { msg(w, e.o, 'A farm ran out. It needs 40 wood to reseed'); if (e.carry >= 1) { e.gr = -1; e.st = 'return'; e.gk = null; e.path = null; } else reset(w, e); } }
        } else if (r === 2) reset(w, e);
        break;
      }
      const ti = e.gy * MW + e.gx, type = TILE_OF[e.gr];
      if (w.tiles[ti] !== type) {
        const nt = findRes(w, e.gx, e.gy, type, 9);
        if (nt) { e.gx = nt[0]; e.gy = nt[1]; e.gk = null; e.path = null; }
        else if (e.carry > 0) { e.st = 'return'; e.gk = null; e.path = null; }
        else reset(w, e);
        break;
      }
      const R = { x0: e.gx * TS, y0: e.gy * TS, x1: (e.gx + 1) * TS, y1: (e.gy + 1) * TS };
      const r = approach(w, e, R, 9, 'g' + ti, 1);
      if (r === 1) {
        e.act = 3; e.face = Math.atan2(R.y0 + 16 - e.y, R.x0 + 16 - e.x);
        const a = Math.min(RATE[e.gr] * w.players[e.o].gm * DT, w.amt[ti]); e.carry += a; w.amt[ti] -= a;
        if (w.amt[ti] <= 0.001) setTile(w, ti, GRASS);
      } else if (r === 2) {
        const nt = findRes(w, Math.floor(e.x / TS), Math.floor(e.y / TS), type, 6);
        if (nt && (nt[0] !== e.gx || nt[1] !== e.gy)) { e.gx = nt[0]; e.gy = nt[1]; e.gk = null; e.path = null; } else reset(w, e);
      }
      break;
    }
    case 'return': {
      const b = nearestDrop(w, e);
      if (!b) { reset(w, e); break; }
      const r = approach(w, e, rectOf(b), 10, 'd' + b.id, 1);
      if (r === 1) {
        w.players[e.o].res[e.ct] += Math.round(e.carry); e.carry = 0; e.gk = null; e.path = null;
        if (e.gr >= 0) e.st = 'gather'; else reset(w, e);
      } else if (r === 2) reset(w, e);
      break;
    }
    case 'build': {
      const b = w.ents.get(e.tgt);
      if (!b || b.o !== e.o) { nextBuild(w, e); break; }
      const bd = BD[b.k];
      if (b.done && b.hp >= bd.hp) {
        if (b.k === 'farm' && !farmBusy(w, b, e)) { reset(w, e); e.st = 'gather'; e.gb = b.id; e.gr = 0; if (e.ct !== 0) e.carry = 0; e.ct = 0; }
        else nextBuild(w, e);
        break;
      }
      const r = approach(w, e, rectOf(b), 10, 'b' + b.id, bd.walk ? 0 : 1);
      if (r === 1) {
        e.act = 4; e.face = Math.atan2(b.y - e.y, b.x - e.x);
        if (!b.done) {
          b.prog += DT / bd.time; b.hp = Math.min(bd.hp, b.hp + bd.hp * 0.95 * DT / bd.time);
          if (b.prog >= 1) { b.prog = 1; b.done = true; b.hp = bd.hp; if (bd.pop) w.players[b.o].cap += bd.pop; w.events.push({ e: 'done', o: b.o, k: b.k, x: b.x | 0, y: b.y | 0 }); }
        } else b.hp = Math.min(bd.hp, b.hp + bd.hp * DT / (bd.time * 1.5));
      } else if (r === 2) nextBuild(w, e);
      break;
    }
  }
  e.anch = e.act >= 2 && e.act <= 4;
}
function spawnPos(w, b) {
  const d = BD[b.k]; let best = null, bd = 1e18;
  const rx = b.rx >= 0 ? b.rx : b.x, ry = b.rx >= 0 ? b.ry : b.y + (b.o ? -1000 : 1000);
  for (let ring = 1; ring <= 3 && !best; ring++)
    for (let y = b.ty - ring; y < b.ty + d.h + ring; y++) for (let x = b.tx - ring; x < b.tx + d.w + ring; x++) {
      if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
      if (x > b.tx - ring && x < b.tx + d.w + ring - 1 && y > b.ty - ring && y < b.ty + d.h + ring - 1) continue;
      const v = w.blk[y * MW + x]; if (v !== 0 && v !== 2 + b.o) continue;
      const px = x * TS + 16, py = y * TS + 16, dd = (px - rx) ** 2 + (py - ry) ** 2; if (dd < bd) { bd = dd; best = [px, py]; }
    }
  return best || [b.x, b.y];
}
function bldTick(w, b) {
  const d = BD[b.k], P = w.players[b.o];
  if (!b.done) return;
  if (b.q.length) {
    if (P.pop >= Math.min(P.cap, MAXPOP)) { if (w.tick - P.housed > 300) { P.housed = w.tick; msg(w, b.o, P.cap >= MAXPOP ? 'Population limit reached' : 'Build more houses to train more units'); } }
    else {
      b.qt += DT;
      if (b.qt >= UD[b.q[0]].time) {
        const k = b.q.shift(); b.qt = 0; const sp = spawnPos(w, b), u = addUnit(w, k, b.o, sp[0], sp[1]);
        w.events.push({ e: 'spawn', o: b.o, k });
        if (b.rx >= 0) {
          const tx = clamp(Math.floor(b.rx / TS), 0, MW - 1), ty = clamp(Math.floor(b.ry / TS), 0, MH - 1), i = ty * MW + tx, tb = w.occ[i] && w.ents.get(w.occ[i]);
          if (k === 'vil' && RES_OF[w.tiles[i]] >= 0) cmd(w, b.o, { c: 'gather', ids: [u.id], tx, ty });
          else if (k === 'vil' && tb && tb.o === b.o && (tb.k === 'farm' || !tb.done)) cmd(w, b.o, { c: 'assist', ids: [u.id], b: tb.id });
          else cmd(w, b.o, { c: 'move', ids: [u.id], x: b.rx, y: b.ry });
        }
      }
    }
  }
  if (d.atk) {
    if (b.cd > 0) b.cd -= DT;
    else if ((w.tick + b.id) % 4 === 0) {
      const n = b.k === 'tc' ? Math.min(TC_ARROWS, 1 + b.gar.length) : 1, r2 = d.rng * d.rng, list = [];
      for (const t of w.ents.values()) { if (!t.u || t.o === b.o || t.gar) continue; const dd = (t.x - b.x) ** 2 + (t.y - b.y) ** 2; if (dd < r2) list.push([dd, t]); }
      if (list.length) { list.sort((p, q) => p[0] - q[0]); b.cd = d.rof; for (let i = 0; i < n; i++) fire(w, b, list[i % Math.min(list.length, 3)][1], d); }
    }
  }
}

/* ---------- commands ---------- */
const SLOTS = (() => { const a = []; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) a.push([x, y]); a.sort((p, q) => (p[0] * p[0] + p[1] * p[1]) - (q[0] * q[0] + q[1] * q[1])); return a; })();
function formation(w, p, us, x, y) {
  x = clamp(x, 8, MW * TS - 8); y = clamp(y, 8, MH * TS - 8);
  if (blkPx(w, x, y, p)) { const n = nearFree(w, Math.floor(x / TS), Math.floor(y / TS), p, 10); if (n) { x = n[0] * TS + 16; y = n[1] * TS + 16; } }
  const out = []; let si = 0; const sp = us.length > 1 ? 21 : 0;
  for (let i = 0; i < us.length; i++) {
    let px = x, py = y;
    while (si < SLOTS.length) { const s = SLOTS[si++], qx = x + s[0] * sp, qy = y + s[1] * sp; if (!blkPx(w, qx, qy, p)) { px = qx; py = qy; break; } }
    out.push([Math.round(px), Math.round(py)]);
  }
  return out;
}
/* Give each unit the slot that keeps its place in the group, so nobody crosses through the others. */
function matchSlots(us, slots) {
  const n = us.length; if (n < 2) return [0];
  let cx = 0, cy = 0, sx = 0, sy = 0; for (let i = 0; i < n; i++) { cx += us[i].x; cy += us[i].y; sx += slots[i][0]; sy += slots[i][1]; } cx /= n; cy /= n; sx /= n; sy /= n;
  let rU = 1, rS = 1; for (let i = 0; i < n; i++) { rU = Math.max(rU, Math.hypot(us[i].x - cx, us[i].y - cy)); rS = Math.max(rS, Math.hypot(slots[i][0] - sx, slots[i][1] - sy)); }
  const k = Math.min(1, rS / rU), pairs = [];
  for (let i = 0; i < n; i++) { const dx = sx + (us[i].x - cx) * k, dy = sy + (us[i].y - cy) * k; for (let j = 0; j < n; j++) pairs.push([(slots[j][0] - dx) ** 2 + (slots[j][1] - dy) ** 2, i, j]); }
  pairs.sort((a, b) => a[0] - b[0]);
  const out = new Array(n).fill(-1), used = new Uint8Array(n); let left = n;
  for (const q of pairs) { if (out[q[1]] >= 0 || used[q[2]]) continue; out[q[1]] = q[2]; used[q[2]] = 1; if (!--left) break; }
  return out;
}
function pay(w, p, cost) {
  const R = w.players[p].res;
  for (let i = 0; i < 3; i++) if (R[i] < cost[i]) { msg(w, p, 'Not enough ' + RNAME[i]); return false; }
  for (let i = 0; i < 3; i++) R[i] -= cost[i]; return true;
}
function cmd(w, p, c) {
  if (!c || (p !== 0 && p !== 1)) return;
  const own = ids => (Array.isArray(ids) ? ids : []).map(i => w.ents.get(i)).filter(e => e && e.o === p);
  const units = () => own(c.ids).filter(e => e.u && !e.gar).map(e => { e.prev = null; return e; });
  switch (c.c) {
    case 'move': case 'amove': {
      const us = units(); if (!us.length || !isFinite(c.x) || !isFinite(c.y)) return;
      const f = formation(w, p, us, c.x, c.y), m = matchSlots(us, f), gs = us.length > 1 ? Math.min(...us.map(e => UD[e.k].spd)) : 0;
      us.forEach((e, i) => { if (e.gar) return; e.prev = null; reset(w, e); const q = f[m[i]]; if (c.c === 'move') { e.st = 'move'; e.dx = q[0]; e.dy = q[1]; } else { e.st = 'amove'; e.am = q; } e.gs = gs; });
      break;
    }
    case 'attack': {
      const t = w.ents.get(c.t); if (!t || t.o === p) return;
      units().forEach(e => { reset(w, e); e.st = 'atk'; e.tgt = t.id; });
      break;
    }
    case 'gather': {
      const vs = units().filter(e => e.k === 'vil'); if (!vs.length) return;
      if (c.b) { const f = w.ents.get(c.b); if (!f || f.o !== p || f.k !== 'farm') return; vs.forEach(e => { reset(w, e); e.st = 'gather'; e.gb = f.id; e.gr = 0; if (e.ct !== 0) e.carry = 0; e.ct = 0; }); return; }
      const tx = c.tx | 0, ty = c.ty | 0; if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return;
      const type = w.tiles[ty * MW + tx], gr = RES_OF[type]; if (gr < 0) return;
      let list = resList(w, tx, ty, type, 3); if (!list.length) { const n = findRes(w, tx, ty, type, 10); if (!n) return; list = [n]; }
      const span = Math.min(list.length, Math.max(1, Math.ceil(vs.length / 1.5)));
      vs.forEach((e, i) => { reset(w, e); const s = list[i % span]; e.st = 'gather'; e.gr = gr; e.gx = s[0]; e.gy = s[1]; if (e.ct !== gr) e.carry = 0; e.ct = gr; });
      break;
    }
    case 'build': {
      const d = BD[c.k]; if (!d || c.k === 'tc' || c.k === 'wall' || c.k === 'gate') return;
      const vs = units().filter(e => e.k === 'vil'); if (!vs.length) return;
      const tiles = (Array.isArray(c.tiles) && c.tiles.length ? c.tiles : [[c.tx, c.ty]]).slice(0, 80);
      let first = null;
      for (const t of tiles) { const tx = t[0] | 0, ty = t[1] | 0; if (!canPlace(w, c.k, tx, ty)) continue; if (!pay(w, p, d.cost)) break; const b = addBld(w, c.k, p, tx, ty, false); if (!first) first = b; }
      if (first) vs.forEach(e => { reset(w, e); e.st = 'build'; e.tgt = first.id; });
      break;
    }
    case 'assist': {
      const b = w.ents.get(c.b); if (!b || b.u || b.o !== p) return;
      units().filter(e => e.k === 'vil').forEach(e => { reset(w, e); e.st = 'build'; e.tgt = b.id; });
      break;
    }
    case 'ret': units().filter(e => e.k === 'vil' && e.carry > 0).forEach(e => { const gr = e.gr, gx = e.gx, gy = e.gy; reset(w, e); e.st = 'return'; }); break;
    case 'train': {
      const b = w.ents.get(c.b); if (!b || b.u || b.o !== p || !b.done) return;
      const d = BD[b.k]; if (!d.train || d.train.indexOf(c.u) < 0 || b.q.length >= 8) return;
      if (pay(w, p, UD[c.u].cost)) b.q.push(c.u);
      break;
    }
    case 'cancel': {
      const b = w.ents.get(c.b); if (!b || b.u || b.o !== p || !b.q.length) return;
      const i = c.i >= 0 && c.i < b.q.length ? c.i | 0 : b.q.length - 1, k = b.q.splice(i, 1)[0];
      for (let j = 0; j < 3; j++) w.players[p].res[j] += UD[k].cost[j];
      if (i === 0) b.qt = 0;
      break;
    }
    case 'rally': { const b = w.ents.get(c.b); if (!b || b.u || b.o !== p) return; b.rx = clamp(c.x | 0, 0, MW * TS - 1); b.ry = clamp(c.y | 0, 0, MH * TS - 1); break; }
    case 'stop': units().forEach(e => reset(w, e)); break;
    case 'bell': if (!w.players[p].bell) ringBell(w, p); break;
    case 'clear': if (w.players[p].bell) allClear(w, p); break;
    case 'garrison': {
      const b = w.ents.get(c.b); if (!b || b.u || b.o !== p || !b.done || !GAR[b.k]) return;
      units().filter(e => e.k === 'vil').forEach(e => { reset(w, e); e.st = 'enter'; e.tgt = b.id; });
      break;
    }
    case 'release': { const b = w.ents.get(c.b); if (b && !b.u && b.o === p && b.gar && b.gar.length) ejectAll(w, b, true); break; }
    case 'del': own(c.ids).forEach(e => { if (e.k !== 'tc') kill(w, e, -1); }); break;
  }
}

/* ---------- computer player ---------- */
function findSpot(w, k, cx, cy, r0, r1, m) {
  const d = BD[k]; let best = null, bd = 1e9;
  for (let ty = Math.floor(cy - r1); ty <= cy + r1; ty++) for (let tx = Math.floor(cx - r1); tx <= cx + r1; tx++) {
    const dist = Math.hypot(tx + d.w / 2 - cx - .5, ty + d.h / 2 - cy - .5);
    if (dist < r0 || dist > r1 || dist >= bd) continue;
    if (areaFree(w, tx - m, ty - m, d.w + 2 * m, d.h + 2 * m)) { bd = dist; best = [tx, ty]; }
  }
  return best;
}
function aiThink(w, ai) {
  const p = ai.p, P = w.players[p], D = ai.D, t = w.tick / TPS;
  const vils = [], army = [], B = {}, foes = [], fb = []; let tc = null, etc = null;
  for (const e of w.ents.values()) {
    if (e.o === p) { if (e.u) (e.k === 'vil' ? vils : army).push(e); else { (B[e.k] || (B[e.k] = [])).push(e); if (e.k === 'tc') tc = e; } }
    else if (e.u) foes.push(e); else { fb.push(e); if (e.k === 'tc') etc = e; }
  }
  if (!tc || !etc) return;
  const cnt = k => B[k] ? B[k].length : 0, pend = k => B[k] ? B[k].filter(b => !b.done).length : 0;
  const can = c => P.res[0] >= c[0] && P.res[1] >= c[1] && P.res[2] >= c[2];
  const ctx = tc.tx + 1, cty = tc.ty + 1, dirx = Math.sign(etc.x - tc.x) || 1, diry = Math.sign(etc.y - tc.y) || 1;
  const tot = vils.length;
  const build = (k, cx, cy, r0, r1, who) => {
    if (!can(BD[k].cost)) return false;
    const s = findSpot(w, k, cx, cy, r0, r1, k === 'farm' ? 0 : 1); if (!s) return false;
    let bv = who || null, bd = 1e18;
    if (!bv) for (const v of vils) { if (v.st === 'build') continue; const d = (v.x - s[0] * TS) ** 2 + (v.y - s[1] * TS) ** 2; if (d < bd) { bd = d; bv = v; } }
    if (!bv) return false;
    cmd(w, p, { c: 'build', k, ids: [bv.id], tx: s[0], ty: s[1] }); return true;
  };
  // villagers and houses
  if (tot + tc.q.length < D.v && tc.q.length < 2 && can(UD.vil.cost)) cmd(w, p, { c: 'train', b: tc.id, u: 'vil' });
  let queued = 0; for (const k in B) for (const b of B[k]) queued += b.q.length;
  if (P.cap < MAXPOP && P.cap - P.pop - queued <= 2 && pend('house') < 1) build('house', ctx, cty, 4, 15);
  // foundations nobody is working on
  for (const k in B) for (const b of B[k]) {
    if (b.done || vils.some(v => v.st === 'build' && v.tgt === b.id)) continue;
    let bv = null, bd = 1e18; for (const v of vils) { if (v.st === 'build') continue; const d = (v.x - b.x) ** 2 + (v.y - b.y) ** 2; if (d < bd) { bd = d; bv = v; } }
    if (bv) cmd(w, p, { c: 'assist', ids: [bv.id], b: b.id });
  }
  // put idle villagers to work
  const n = [0, 0, 0], idle = [];
  for (const v of vils) { if ((v.st === 'gather' || v.st === 'return') && v.gr >= 0) n[v.gr]++; else if (v.st === 'idle') idle.push(v); }
  const want = tot < 7 ? [.6, .4, 0] : tot < 12 ? [.48, .4, .12] : [.42, .38, .2];
  const assign = (v, type) => {
    const jx = ctx + Math.round((w.r() - .5) * 6), jy = cty + Math.round((w.r() - .5) * 6);
    if (type === 0) {
      const r = findRes(w, jx, jy, BERRY, 13); if (r) { cmd(w, p, { c: 'gather', ids: [v.id], tx: r[0], ty: r[1] }); return true; }
      const f = freeFarm(w, v); if (f) { cmd(w, p, { c: 'gather', ids: [v.id], b: f.id }); return true; }
      if (pend('farm') < 2 && cnt('farm') < 10) return build('farm', ctx, cty, 3, 11, v);
      return false;
    }
    const r = findRes(w, jx, jy, type === 1 ? TREE : GOLD, 26); if (!r) return false;
    cmd(w, p, { c: 'gather', ids: [v.id], tx: r[0], ty: r[1] }); return true;
  };
  for (const v of idle) {
    const order = [0, 1, 2].sort((a, b) => (want[b] * tot - n[b]) - (want[a] * tot - n[a]));
    for (const ty of order) if (assign(v, ty)) { n[ty]++; break; }
  }
  // rebalance: move one gatherer from a piled-up resource to a scarce one
  { let hi = 0, lo = 0; for (let i = 1; i < 3; i++) { if (P.res[i] > P.res[hi]) hi = i; if (P.res[i] < P.res[lo]) lo = i; }
    if (P.res[hi] > 350 && P.res[lo] < 90 && hi !== lo) { const v = vils.find(x => x.st === 'gather' && x.gr === hi && !x.gb); if (v) assign(v, lo); } }
  // storehouses near distant wood and gold
  if (tot >= 7 && cnt('store') < 3 && !pend('store')) {
    for (const type of [TREE, GOLD]) {
      const r = findRes(w, ctx, cty, type, 26); if (!r) continue;
      let near = 1e9; for (const k of ['tc', 'store']) for (const b of (B[k] || [])) near = Math.min(near, Math.hypot(b.x / TS - r[0], b.y / TS - r[1]));
      if (near > 7) { build('store', r[0], r[1], 1.5, 6); break; }
    }
  }
  // military buildings
  let save = false;
  const pm = pend('barracks') + pend('range') + pend('stable') + pend('tower');
  let need = null;
  if (tot >= 6 && !cnt('barracks')) need = 'barracks'; else if (tot >= 10 && !cnt('range')) need = 'range'; else if (tot >= 13 && !cnt('stable')) need = 'stable';
  else if (D.q > 1 && t > 420 && cnt('barracks') < 2) need = 'barracks'; else if (D.cap > 20 && t > 300 && cnt('tower') < 1) need = 'tower';
  if (need && !pm && !build(need, ctx + dirx * 5, cty + diry * 5, 3, 14)) save = true;
  // army
  let milQ = 0; for (const k of ['barracks', 'range', 'stable']) for (const b of (B[k] || [])) milQ += b.q.length;
  let room = D.cap - army.length - milQ;
  const ecav = foes.filter(f => f.k === 'cav').length;
  for (const k of ['barracks', 'range', 'stable']) for (const b of (B[k] || [])) {
    if (!b.done) continue;
    if (b.rx < 0) { const f = nearFree(w, clamp(ctx + dirx * 6, 1, MW - 2), clamp(cty + diry * 6, 1, MH - 2), p, 6); if (f) cmd(w, p, { c: 'rally', b: b.id, x: f[0] * TS + 16, y: f[1] * TS + 16 }); }
    if (b.q.length >= D.q || room <= 0) continue;
    const u = k === 'barracks' ? ((ecav >= 2 || P.res[2] < 25 || w.r() < 0.4) ? 'spear' : 'sword') : k === 'range' ? 'archer' : 'cav';
    const c = UD[u].cost;
    if ((save && c[1] > 0) || (tot < D.v && c[0] > 0 && P.res[0] < c[0] + 20)) continue;
    if (can(c)) { cmd(w, p, { c: 'train', b: b.id, u }); room--; }
  }
  // defend, then attack in waves
  let threat = null, td = (13 * TS) ** 2;
  for (const f of foes) { const d = (f.x - tc.x) ** 2 + (f.y - tc.y) ** 2; if (d < td) { td = d; threat = f; } }
  if (threat) {
    const ids = army.filter(a => a.st !== 'atk' && Math.hypot(a.x - tc.x, a.y - tc.y) < 28 * TS).map(a => a.id);
    if (ids.length) cmd(w, p, { c: 'amove', ids, x: threat.x, y: threat.y });
    return;
  }
  const needArmy = Math.min(D.w0 + D.wg * ai.wave, Math.min(28, D.cap - 2));
  const home = [], field = []; let away = 0;
  for (const a of army) { const far = Math.hypot(a.x - tc.x, a.y - tc.y) > 15 * TS; if (far) away++; if (a.st === 'idle') (far ? field : home).push(a); }
  if (ai.mode === 0) {
    if (t >= ai.next && army.length >= needArmy) { ai.mode = 1; ai.wave++; cmd(w, p, { c: 'amove', ids: army.map(a => a.id), x: etc.x, y: etc.y }); }
  } else {
    for (const a of field) {
      let tb = etc, bd = 1e18; for (const b of fb) { if (b.k === 'wall' || b.k === 'gate') continue; const d = (b.x - a.x) ** 2 + (b.y - a.y) ** 2; if (d < bd) { bd = d; tb = b; } }
      cmd(w, p, { c: 'amove', ids: [a.id], x: tb.x, y: tb.y });
    }
    if (home.length >= Math.max(3, needArmy >> 1)) cmd(w, p, { c: 'amove', ids: home.map(a => a.id), x: etc.x, y: etc.y });
    if (away === 0 && army.length < 3) { ai.mode = 0; ai.next = t + 45; }
  }
}

/* ---------- tick ---------- */
function step(w) {
  w.tick++; w.pb = 14;
  for (const e of w.ents.values()) if (e.u) { e.px = e.x; e.py = e.y; }
  for (const ai of w.ais) if ((w.tick + ai.p * 7) % ai.D.iv === 0) aiThink(w, ai);
  const list = Array.from(w.ents.values()), us = [];
  for (const e of list) { if (!w.ents.has(e.id)) continue; if (e.u) { unitTick(w, e); us.push(e); } else bldTick(w, e); }
  for (let i = w.proj.length - 1; i >= 0; i--) {
    const pr = w.proj[i]; pr.t -= DT;
    if (pr.t <= 0) { w.proj.splice(i, 1); const t = w.ents.get(pr.tid); if (t) hurt(w, t, pr.dmg, w.ents.get(pr.src) || null, pr.o); }
  }
  for (let i = 0; i < us.length; i++) {
    const a = us[i]; if (!w.ents.has(a.id) || a.gar) continue; const ra = UD[a.k].r;
    for (let j = i + 1; j < us.length; j++) {
      const b = us[j]; if ((a.anch && b.anch) || b.gar) continue;
      const rr = ra + UD[b.k].r; let dx = b.x - a.x, dy = b.y - a.y;
      if (dx > rr || dx < -rr || dy > rr || dy < -rr) continue;
      let d2 = dx * dx + dy * dy; if (d2 >= rr * rr || !w.ents.has(b.id)) continue;
      let d = Math.sqrt(d2); if (d < 0.01) { const an = ((a.id * 7 + b.id * 13) % 628) / 100; dx = Math.cos(an); dy = Math.sin(an); d = 1; }
      const ov = Math.min(2, (rr - d) * 0.5), nx = dx / d, ny = dy / d, wa = a.anch ? 0 : b.anch ? 1 : 0.5, wb = b.anch ? 0 : a.anch ? 1 : 0.5;
      if (wa) tryPos(w, a, a.x - nx * ov * wa, a.y - ny * ov * wa);
      if (wb) tryPos(w, b, b.x + nx * ov * wb, b.y + ny * ov * wb);
    }
  }
}

/* ---------- network snapshots ---------- */
function snapshot(w) {
  const e = [];
  for (const x of w.ents.values()) {
    if (x.u) e.push([x.id, UK.indexOf(x.k), x.o, Math.round(x.x), Math.round(x.y), Math.ceil(x.hp), x.act, Math.round(x.face * 100), (x.ct | 0) + (x.carry >= 1 ? 3 : 0), x.gar | 0]);
    else e.push([x.id, 10 + BK.indexOf(x.k), x.o, x.tx, x.ty, Math.ceil(x.hp), x.done ? 100 : Math.min(99, Math.floor(x.prog * 100)), x.q.map(k => UK.indexOf(k)), Math.round(x.qt * 10) / 10, x.rx | 0, x.ry | 0, Math.ceil(x.food || 0), x.gar ? x.gar.length : 0]);
  }
  return { k: w.tick, pl: w.players.map(p => [p.res[0] | 0, p.res[1] | 0, p.res[2] | 0, p.pop, p.cap, p.kills, p.lost, p.razed, p.bell | 0]), e, win: w.winner };
}
function applySnapshot(m, s, alpha) {
  const seen = new Set(); m.occ.fill(0);
  for (const a of s.e) {
    const id = a[0]; seen.add(id); let e = m.ents.get(id);
    if (a[1] < 10) {
      if (!e) { e = { id, k: UK[a[1]], o: a[2], u: 1, x: a[3], y: a[4], px: a[3], py: a[4] }; m.ents.set(id, e); }
      else { e.px += (e.x - e.px) * alpha; e.py += (e.y - e.py) * alpha; e.x = a[3]; e.y = a[4]; }
      e.hp = a[5]; e.act = a[6]; e.face = a[7] / 100; e.carry = a[8] >= 3 ? 1 : 0; e.ct = a[8] % 3; e.gar = a[9] || 0;
    } else {
      const k = BK[a[1] - 10], d = BD[k];
      if (!e) { e = { id, k, o: a[2], u: 0, tx: a[3], ty: a[4], x: (a[3] + d.w / 2) * TS, y: (a[4] + d.h / 2) * TS }; e.px = e.x; e.py = e.y; m.ents.set(id, e); }
      e.hp = a[5]; e.prog = a[6] / 100; e.done = a[6] >= 100; e.q = a[7].map(i => UK[i]); e.qt = a[8]; e.rx = a[9]; e.ry = a[10]; e.food = a[11] || 0; e.garN = a[12] || 0;
      for (let y = e.tx >= 0 ? e.ty : 0; y < e.ty + d.h; y++) for (let x = e.tx; x < e.tx + d.w; x++) m.occ[y * MW + x] = id;
    }
  }
  for (const id of Array.from(m.ents.keys())) if (!seen.has(id)) m.ents.delete(id);
  s.pl.forEach((a, i) => { const P = m.players[i]; P.res = [a[0], a[1], a[2]]; P.pop = a[3]; P.cap = a[4]; P.kills = a[5]; P.lost = a[6]; P.razed = a[7]; P.bell = a[8] || 0; });
  m.tick = s.k; m.winner = s.win;
}

const Sim = { TS, MW, MH, TPS, DT, MAXPOP, GRASS, TREE, GOLD, BERRY, WATER, RES_OF, UD, BD, UK, BK, RNAME, FARM_FOOD, RESEED, GAR, TC_ARROWS, create, mirror, genMap, step, cmd, canPlace, snapshot, applySnapshot, rng32 };
if (typeof module !== 'undefined' && module.exports) module.exports = Sim; else root.Sim = Sim;
})(typeof window !== 'undefined' ? window : globalThis);
