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
  monk:   { n: 'Monk',      hp: 30,  atk: 0,  rng: 5.5 * TS, rof: 1,   spd: 44, cost: [0, 0, 100], time: 24, los: 9, cls: 'monk', ma: 0, pa: 0, r: 7 },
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
  smith:    { n: 'Blacksmith',    w: 3, h: 3, hp: 900,  cost: [0, 150, 0], time: 25, los: 5 },
  monastery:{ n: 'Monastery',     w: 3, h: 3, hp: 1100, cost: [0, 175, 0], time: 30, train: ['monk'], age: 1, los: 6 },
  wall:     { n: 'Wall',          w: 1, h: 1, hp: 450,  cost: [0, 6, 0],   time: 4,  los: 2 },
  gate:     { n: 'Gate',          w: 1, h: 1, hp: 500,  cost: [0, 30, 0],  time: 8,  gate: 1, los: 3 },
};
for (const k in BD) { BD[k].cls = 'bld'; BD[k].ma = 0; BD[k].pa = 4; }
const UK = Object.keys(UD), BK = Object.keys(BD);
/* Research. Bit i of a player's tech mask is set once TECH[k].i is learned. Second Blacksmith tiers and the unit upgrades need the Castle Age. */
const TECH = {
  castle:  { i: 0,  n: 'Castle Age',            at: 'tc',       cost: [500, 0, 200], time: 60 },
  forge:   { i: 1,  n: 'Forging',               at: 'smith',    cost: [150, 0, 0],   time: 30, slot: 0, eff: '+1 attack for infantry and cavalry' },
  iron:    { i: 2,  n: 'Iron Casting',          at: 'smith',    cost: [220, 0, 120], time: 40, slot: 0, age: 1, req: 'forge', eff: 'Another +1 attack for infantry and cavalry' },
  fletch:  { i: 3,  n: 'Fletching',             at: 'smith',    cost: [100, 0, 50],  time: 30, slot: 1, eff: '+1 attack and range for archers, towers and the Town Center' },
  bodkin:  { i: 4,  n: 'Bodkin Arrow',          at: 'smith',    cost: [200, 0, 100], time: 40, slot: 1, age: 1, req: 'fletch', eff: 'Another +1 attack and range for archers, towers and the Town Center' },
  scale:   { i: 5,  n: 'Scale Mail',            at: 'smith',    cost: [100, 0, 0],   time: 30, slot: 2, eff: '+1 melee and arrow armour for infantry' },
  chain:   { i: 6,  n: 'Chain Mail',            at: 'smith',    cost: [200, 0, 100], time: 40, slot: 2, age: 1, req: 'scale', eff: 'Another +1 melee and arrow armour for infantry' },
  padded:  { i: 7,  n: 'Padded Archer Armour',  at: 'smith',    cost: [100, 0, 0],   time: 30, slot: 3, eff: '+1 melee and arrow armour for archers' },
  leather: { i: 8,  n: 'Leather Archer Armour', at: 'smith',    cost: [150, 0, 100], time: 40, slot: 3, age: 1, req: 'padded', eff: 'Another +1 melee and arrow armour for archers' },
  sbard:   { i: 9,  n: 'Scale Barding',         at: 'smith',    cost: [150, 0, 0],   time: 30, slot: 4, eff: '+1 melee and arrow armour for Knights' },
  cbard:   { i: 10, n: 'Chain Barding',         at: 'smith',    cost: [250, 0, 150], time: 40, slot: 4, age: 1, req: 'sbard', eff: 'Another +1 melee and arrow armour for Knights' },
  pike:    { i: 11, n: 'Pikeman',               at: 'barracks', cost: [160, 0, 90],  time: 35, age: 1, up: 'spear', eff: 'Spearmen become Pikemen: 70 health, 5 attack' },
  longsw:  { i: 12, n: 'Long Swordsman',        at: 'barracks', cost: [200, 0, 65],  time: 35, age: 1, up: 'sword', eff: 'Swordsmen become Long Swordsmen: 90 health, 10 attack' },
  xbow:    { i: 13, n: 'Crossbowman',           at: 'range',    cost: [125, 0, 75],  time: 35, age: 1, up: 'archer', eff: 'Archers become Crossbowmen: 42 health, 6 attack, half a tile more range' },
};
const TK = Object.keys(TECH), CASTLE_REQ = ['barracks', 'range', 'stable', 'smith'], AGES = ['Feudal Age', 'Castle Age'];
const has = (bits, t) => ((bits >> TECH[t].i) & 1) === 1;
/* Unit and building stats for one player's research. Unit-line upgrades rename the unit. */
function calcStats(bits) {
  const u = {}, b = {};
  for (const k of UK) { u[k] = Object.assign({}, UD[k]); if (UD[k].bonus) u[k].bonus = Object.assign({}, UD[k].bonus); }
  if (has(bits, 'pike')) Object.assign(u.spear, { n: 'Pikeman', hp: 70, atk: 5 });
  if (has(bits, 'longsw')) Object.assign(u.sword, { n: 'Long Swordsman', hp: 90, atk: 10 });
  if (has(bits, 'xbow')) Object.assign(u.archer, { n: 'Crossbowman', hp: 42, atk: 6, rng: UD.archer.rng + .5 * TS });
  const n = (a, c) => (has(bits, a) ? 1 : 0) + (has(bits, c) ? 1 : 0);
  const melee = n('forge', 'iron'), arrow = n('fletch', 'bodkin'), inf = n('scale', 'chain'), arc = n('padded', 'leather'), cav = n('sbard', 'cbard');
  for (const k of ['spear', 'sword', 'cav']) u[k].atk += melee;
  u.archer.atk += arrow; u.archer.rng += arrow * TS; u.archer.los += arrow;
  for (const k of ['spear', 'sword']) { u[k].ma += inf; u[k].pa += inf; }
  u.archer.ma += arc; u.archer.pa += arc; u.cav.ma += cav; u.cav.pa += cav;
  for (const k of BK) b[k] = BD[k];
  for (const k of ['tc', 'tower']) b[k] = Object.assign({}, BD[k], { atk: BD[k].atk + arrow, rng: BD[k].rng + arrow * TS, los: BD[k].los + arrow });
  return { u, b };
}
const FAITH_T = 40, HEAL = 3;            // seconds for a monk's faith to recover; health a monk restores per second
/* Computer players. v villagers (+vAge in the Castle Age), t0 first attack, w0/wg wave size, iv think interval in ticks, cap army size,
   q training queue, gm gather speed, age when to advance (s), smithV villagers before a Blacksmith, monks, raid interval (s), res research depth,
   smart: picks counters, pulls back from lost fights and rings its town bell. Easy stays simple on purpose. */
const DIFF = {
  easy:   { v: 10, vAge: 2, t0: 780, w0: 3, wg: 2, iv: 40, cap: 14, q: 1, gm: 0.85, age: 1080, smithV: 0,  monks: 0, raid: 0,   res: 0, resGap: 0,  smart: 0 },
  normal: { v: 17, vAge: 3, t0: 560, w0: 5, wg: 3, iv: 20, cap: 26, q: 1, gm: 1,    age: 720,  smithV: 15, monks: 2, raid: 110, res: 2, resGap: 60, smart: 1 },
  hard:   { v: 24, vAge: 4, t0: 400, w0: 7, wg: 4, iv: 10, cap: 40, q: 2, gm: 1.15, age: 570,  smithV: 13, monks: 3, raid: 75,  res: 3, resGap: 35, smart: 1 },
};

function rng32(a) { const f = function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.state = () => a; return f; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/* Stances: how far a soldier follows an enemy it picked by itself (nobody ordered the attack) from the spot where it stood, before it gives up
   and walks back. Aggressive 10 tiles, Defensive 5; Stand Ground never takes a step and fights only what it can reach from there.
   An enemy it gave up on is left alone for IGNORE ticks unless it comes close, so a rider can't lead an army around the map. */
const STANCES = ['Aggressive', 'Defensive', 'Stand Ground'], LEASH = [10 * TS, 5 * TS, 0], IGNORE = 8 * TPS, QMAX = 20;

/* ---------- map ---------- */
const MAPS = ['grass', 'forest', 'lakes', 'river'], MAPN = { grass: 'Grassland', forest: 'Black Forest', lakes: 'Lakes', river: 'River', random: 'Random' };
function mapStyle(seed, style) { return MAPS.indexOf(style) >= 0 ? style : MAPS[(rng32(seed ^ 0x51ed27)() * MAPS.length) | 0]; }
/* Every map is drawn with the towns in the top-left and bottom-right corners and is point-symmetric, so both sides get the same land.
   Then it may be mirrored left to right and the towns swapped, which puts each player in any of the four corners. */
function genMap(seed, style, n) {
  if (n === 4) return genMap4(seed, style);
  style = mapStyle(seed, style);
  let t = null; for (let i = 0; i < 60 && !t; i++) t = tryGen(seed + i * 7919, style);
  if (!t) t = new Uint8Array(N);
  const c = (rng32(seed ^ 0x2545f491)() * 4) | 0, flip = c >= 2;
  if (flip) { const f = new Uint8Array(N); for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) f[y * MW + x] = t[y * MW + MW - 1 - x]; t = f; }
  const A = flip ? [MW - 11, 8] : [8, 8], B = flip ? [8, MH - 11] : [MW - 11, MH - 11];
  return { tiles: t, bases: c & 1 ? [B, A] : [A, B], style };
}
/* Four towns: the map is drawn for the top-left town and mirrored left to right and top to bottom, so all four get the same land.
   Allies hold neighbouring corners: players 0 and 1 along one side, 2 and 3 along the other. On River the water runs between the teams.
   The map may be turned a quarter (the teams face each other left and right instead of top and bottom) and the corners shuffled. */
function genMap4(seed, style) {
  style = mapStyle(seed, style);
  let t = null; for (let i = 0; i < 60 && !t; i++) t = tryGen(seed + i * 7919, style, true);
  if (!t) t = new Uint8Array(N);
  const c = (rng32(seed ^ 0x3c6ef372)() * 8) | 0;
  if (c & 1) { const f = new Uint8Array(N); for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) f[y * MW + x] = t[x * MW + y]; t = f; }
  const lo = 8, hi = MW - 11, corner = (a, b) => c & 1 ? [b, a] : [a, b];   // a runs along the shared side, b picks the side
  let A = [corner(lo, lo), corner(hi, lo)], B = [corner(lo, hi), corner(hi, hi)];
  if (c & 2) [A, B] = [B, A];
  if (c & 4) { A = [A[1], A[0]]; B = [B[1], B[0]]; }
  return { tiles: t, bases: [A[0], A[1], B[0], B[1]], style, n: 4 };
}
function tryGen(seed, style, four) {
  const r = rng32(seed), t = new Uint8Array(N), BX = 9.5, BY = 9.5, CX = MW / 2 - .5, CY = MH / 2 - .5;
  let guard = false;   // when set, nothing but water may replace water
  const dB = four ? (x, y) => Math.hypot(Math.min(x + .5, MW - x - .5) - BX, Math.min(y + .5, MH - y - .5) - BY)
    : (x, y) => Math.min(Math.hypot(x + .5 - BX, y + .5 - BY), Math.hypot(MW - x - .5 - BX, MH - y - .5 - BY));
  const put = (i, v) => { if (!(guard && v !== WATER && t[i] === WATER)) t[i] = v; };
  const set = four
    ? (x, y, v, minD) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= MW || y >= MH || dB(x, y) < minD) return; const X = MW - 1 - x, Y = MH - 1 - y; put(y * MW + x, v); put(y * MW + X, v); put(Y * MW + x, v); put(Y * MW + X, v); }
    : (x, y, v, minD) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= MW || y >= MH || dB(x, y) < minD) return; const i = y * MW + x; if (guard && v !== WATER && t[i] === WATER) return; t[i] = v; t[(MH - 1 - y) * MW + (MW - 1 - x)] = v; };
  const half = k => four ? Math.max(1, Math.round(k / 2)) : k;   // four mirrored copies instead of two: half as many features
  const blob = (cx, cy, n, v, minD, R) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R * (0.35 + 0.65 * r()); set(cx + Math.cos(a) * d, cy + Math.sin(a) * d, v, minD); } };
  const disc = (cx, cy, R, v, minD) => { for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= R * R) set(x, y, v, minD || 0); };
  const at = (a, d) => [BX - .5 + Math.cos(a) * d, BY - .5 + Math.sin(a) * d];
  const lake = (cx, cy, R, minD) => { disc(cx, cy, R, WATER, minD); for (let i = 0, n = 2 + (r() * 3 | 0); i < n; i++) { const a = r() * 6.283, d = R * (.45 + r() * .4); disc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * (.45 + r() * .35), WATER, minD); } };
  const woods = (n, minD) => { for (let i = 0; i < n; i++) { const k = 40 + r() * 70; blob(2 + r() * 60, 2 + r() * 60, k, TREE, minD, Math.sqrt(k) * 0.62); } };
  // the town's own wood line, berries and gold, then gold and berries further out
  const home = (a0, extra) => {
    let p = at(a0, 10.5); blob(p[0], p[1], 70, TREE, 6.5, 3.6);
    p = at(0.785 + 1.2 + r() * .4, 15); blob(p[0], p[1], 50, TREE, 8.5, 3.2);
    p = at(a0 + 2.1, 6.5); blob(p[0], p[1], 16, BERRY, 4.6, 1.3);
    p = at(a0 + 4.2, 7); blob(p[0], p[1], 14, GOLD, 4.8, 1.25);
    p = at(0.785 + (r() - .5), 15.5); blob(p[0], p[1], 14, GOLD, 9, 1.3);
    if (extra !== false && !four) { blob(24 + r() * 6, 34 + r() * 6, 16, GOLD, 14, 1.4); blob(18 + r() * 26, 18 + r() * 26, 14, BERRY, 13, 1.3); }
    if (four) { blob(24 + r() * 5, 14 + r() * 6, 14, GOLD, 12, 1.3); blob(13 + r() * 8, 22 + r() * 6, 12, BERRY, 12, 1.2); }   // toward the ally and toward the enemy
  };
  if (style === 'forest') {
    // Black Forest: woods everywhere but the towns, some glades, and roads that wind from each town to the middle
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) set(x, y, TREE, 8.4);
    for (let i = 0, n = half(46); i < n; i++) disc(2 + r() * 60, 2 + r() * 60, 1.4 + r() * 2.5, GRASS);
    const ac = Math.atan2(CY - BY, CX - BX), roads = four ? 2 : 2 + (r() < .55 ? 1 : 0), stops = [];
    for (let k = 0; k < roads; k++) {
      const off = (k - (roads - 1) / 2) * 1.05; let h = ac + off, x = BX + Math.cos(h) * 6, y = BY + Math.sin(h) * 6;
      for (let st = 0; st < 90; st++) {
        disc(x, y, 1.45 + r() * .5, GRASS); if (st === 12 + k * 5) stops.push([x, y, h]);
        let dh = Math.atan2(CY - y, CX - x) - h; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        h += dh * .13 + (r() - .5) * .5; x += Math.cos(h); y += Math.sin(h);
        if (Math.hypot(x - CX, y - CY) < 1.5 || x < 1 || y < 1 || x > MW - 2 || y > MH - 2) break;
      }
    }
    const a0 = r() * 6.283;
    for (const [aa, d, v, n, R, m] of [[a0 + 2.1, 6.5, BERRY, 16, 1.3, 4.6], [a0 + 4.2, 7, GOLD, 14, 1.25, 4.8]]) { const p = at(aa, d); disc(p[0], p[1], R + 2.2, GRASS); blob(p[0], p[1], n, v, m, R); }
    // gold and berries in clearings beside the roads, so they can be reached
    stops.forEach(([x, y, h], i) => { const s = i % 2 ? 1 : -1, gx = x + Math.cos(h + s * 1.57) * 3.4, gy = y + Math.sin(h + s * 1.57) * 3.4; disc((x + gx) / 2, (y + gy) / 2, 2.2, GRASS); disc(gx, gy, 2.4, GRASS); blob(gx, gy, 12, i === 1 ? BERRY : GOLD, 9, 1.2); });
  } else if (style === 'lakes') {
    // Lakes: two big lakes and a few ponds, with lighter woods
    for (let i = 0, n = four ? 1 : 2; i < n; i++) lake(16 + r() * 32, 16 + r() * 32, 3.6 + r() * 1.6, 13);
    for (let i = 0, n = half(3); i < n; i++) lake(4 + r() * 56, 4 + r() * 56, 1.6 + r() * 1.2, 12);
    woods(half(8), 8.5); guard = true; home(r() * 6.283);
  } else if (style === 'river' && four) {
    // River with four towns: it runs across the middle between the teams, with a ford near each end and one in the middle
    const amp = .5 + r() * .7, f1 = .14 + r() * .08, ph = r() * 6.283;
    for (let x = 0; x <= CX + .5; x += .5) disc(x, CY + amp * Math.sin(f1 * x + ph), 1.7 + .35 * Math.sin(x * .37), WATER, 8);
    guard = true; woods(half(9), 8.5); home(r() * 6.283);   // woods never dam the river
    for (let x = 4; x < CX - 2; x += 2.6) { if (r() < .45) continue; blob(x, CY - 4 - r() * 2.4, 9, TREE, 8.5, 1.7); }
    guard = false;
    for (const x of [14 + r() * 5, CX]) disc(x, CY, 2.5, GRASS);   // fords between the towns and the middle, not straight across from a town
  } else if (style === 'river') {
    // River: it runs corner to corner between the towns, with a ford in the middle and one on each side
    const amp = (1.6 + r() * 1.8) * (r() < .5 ? -1 : 1), f1 = .1 + r() * .08, amp2 = (r() - .5) * 1.6, f2 = .21 + r() * .06, L = Math.hypot(CX, CY) + 3;
    const path = s0 => { const o = amp * Math.sin(f1 * s0) + amp2 * Math.sin(f2 * s0); return [CX - s0 * Math.SQRT1_2 + o * Math.SQRT1_2, CY + s0 * Math.SQRT1_2 + o * Math.SQRT1_2]; };
    for (let s0 = 0; s0 <= L; s0 += .5) { const p = path(s0); disc(p[0], p[1], 1.55 + .35 * Math.sin(s0 * .37), WATER, 8); }
    woods(9, 8.5); guard = true; home(r() * 6.283);
    for (let s0 = 3; s0 < L - 2; s0 += 2.6) { if (r() < .45) continue; const p = path(s0), sd = r() < .5 ? 1 : -1, d = 3.4 + r() * 2.4; blob(p[0] + sd * d * Math.SQRT1_2, p[1] + sd * d * Math.SQRT1_2, 9, TREE, 8.5, 1.7); }
    guard = false;
    const fs = 15 + r() * 8; for (const s0 of [0, fs]) { const p = path(s0); disc(p[0], p[1], 2.5, GRASS); }
  } else {
    // Grassland: open ground, scattered woods and two ponds
    for (let i = 0, n = four ? 1 : 2; i < n; i++) blob(10 + r() * 44, 10 + r() * 44, 45, WATER, 14, 3.2);
    woods(half(12), 8.5); home(r() * 6.283);
  }
  // both towns must be connected, and each needs food, gold and wood it can actually walk to
  const sx = 9, sy = 12, goal = (MH - 13) * MW + (MW - 10), q = [sy * MW + sx], seen = new Uint8Array(N);
  if (t[q[0]] || t[goal]) return null; seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) { const c = q[h], x = c % MW, y = (c / MW) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, n = ny * MW + nx; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || seen[n] || t[n]) continue; seen[n] = 1; q.push(n); } }
  if (!seen[goal]) return null;
  if (four && !seen[sy * MW + (MW - 10)]) return null;   // the neighbouring ally can be reached too
  let nb = 0, ng = 0, nt = 0;
  for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
    const i = y * MW + x, v = t[i]; if (v !== BERRY && v !== GOLD && v !== TREE) continue;
    if (!((x > 0 && seen[i - 1]) || (x < MW - 1 && seen[i + 1]) || (y > 0 && seen[i - MW]) || (y < MH - 1 && seen[i + MW]))) continue;
    const d = Math.hypot(x - 9, y - 9); if (v === BERRY && d < 10.5) nb++; if (v === GOLD && d < 10.5) ng++; if (v === TREE && d < 15) nt++;
  }
  return nb >= 4 && ng >= 4 && nt >= 12 ? t : null;
}

/* ---------- world ---------- */
const newPlayer = () => ({ res: [0, 0, 0], pop: 0, cap: 0, kills: 0, lost: 0, razed: 0, alert: -999, housed: -999, gm: 1, bell: 0, tech: 0, age: 0, st: calcStats(0) });
/* Players and teams: 1v1 is players 0 and 1 on teams 0 and 1. A team game has four players, 0 and 1 against 2 and 3. */
const teamsFor = n => n === 4 ? [0, 0, 1, 1] : [0, 1];
const enemy = (w, a, b) => w.team[a] !== w.team[b];
function create(seed, opts) {
  opts = opts || {};
  const n = opts.n === 4 ? 4 : 2, g = genMap(seed, opts.map, n), tiles = g.tiles;
  const w = { seed, map: g.style, n, team: teamsFor(n), tick: 0, tiles, amt: new Float32Array(N), occ: new Int32Array(N), blk: new Uint8Array(N), ents: new Map(), nid: 1, players: [], proj: [], events: [], tchg: [], winner: -1, ais: [], pb: 0, r: rng32(seed ^ 0x5bd1e995) };
  for (let i = 0; i < N; i++) { w.amt[i] = AMT0[tiles[i]]; w.blk[i] = tiles[i] ? 1 : 0; }
  for (let p = 0; p < n; p++) { const P = newPlayer(); P.res = [200, 260, 100]; w.players.push(P); }
  for (let p = 0; p < n; p++) {
    const [tx, ty] = g.bases[p], down = ty < MH / 2; addBld(w, 'tc', p, tx, ty, true);
    for (let i = 0; i < 3; i++) { const v = addUnit(w, 'vil', p, (tx + 0.5 + i) * TS, (down ? ty + 3.6 : ty - 0.6) * TS); v.face = down ? Math.PI / 2 : -Math.PI / 2; }
  }
  (opts.ai || []).forEach((d, p) => { if (d && DIFF[d]) { w.ais.push({ p, D: DIFF[d], mode: 0, wave: 0, next: DIFF[d].t0, hx: (g.bases[p][0] + 1.5) * TS, hy: (g.bases[p][1] + 1.5) * TS }); w.players[p].gm = DIFF[d].gm; } });
  return w;
}
function mirror(seed, map, n) {
  n = n === 4 ? 4 : 2; const g = genMap(seed, map, n), players = []; for (let p = 0; p < n; p++) players.push(newPlayer());
  return { seed, map: g.style, n, team: teamsFor(n), tick: 0, tiles: g.tiles, amt: null, occ: new Int32Array(N), ents: new Map(), players, winner: -1 };
}
function addUnit(w, k, o, x, y) {
  const e = { id: w.nid++, k, o, u: 1, x, y, px: x, py: y, hp: w.players[o].st.u[k].hp, st: 'idle', act: 0, face: o ? Math.PI : 0, cd: 0, carry: 0, ct: 0, gr: -1, gx: 0, gy: 0, gb: 0, tgt: 0, path: null, pi: 0, gk: null, rp: 0, rpc: 0, part: false, bd: 0, bt: 0, am: null, dx: 0, dy: 0, anch: false, hit: -999, gs: 0, gar: 0, prev: null, faith: 100, cv: 0, stn: 0, post: null, auto: 0, ord: 0, ign: 0, ignT: 0, oq: null };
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
function damage(w, a, t, ranged) { const S = w.players[t.o].st, td = t.u ? S.u[t.k] : S.b[t.k]; let d = a.atk; if (a.bonus && a.bonus[td.cls]) d *= a.bonus[td.cls]; d -= ranged ? td.pa : td.ma; return d < 1 ? 1 : d; }
function hurt(w, t, dm, src, so) {
  if (!w.ents.has(t.id) || (t.u && t.gar)) return;
  t.hp -= dm; t.hit = w.tick;
  const P = w.players[t.o];
  if (w.tick - P.alert > 160) { P.alert = w.tick; w.events.push({ e: 'alert', o: t.o, x: t.x | 0, y: t.y | 0 }); }
  if (t.hp <= 0) { kill(w, t, so); return; }
  if (t.u && t.k !== 'vil' && t.k !== 'monk' && src && src.u && w.ents.has(src.id)) {
    if (t.st === 'idle' || t.st === 'back') { if (mayFight(w, t, src)) engage(t, src); }
    else if (t.st === 'atk' && t.tgt !== src.id) {
      const c = w.ents.get(t.tgt);
      if (c && !c.u && !BD[c.k].atk && mayFight(w, t, src)) { const was = t.auto ? 0 : t.tgt; engage(t, src); if (was) t.ord = was; }   // then back to the building it was told to attack
    }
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
    if (t.k === 'tc') fallen(w, t.o);
  }
}
/* A player whose Town Center falls is out: their army fights on and their towers keep shooting, but they can't build or train, and what
   they gather goes to an ally who still has a Town Center. A team loses once all its Town Centers are down; w.winner is the winning team. */
const hasTC = (w, p) => { for (const e of w.ents.values()) if (!e.u && e.k === 'tc' && e.o === p) return true; return false; };
function fallen(w, p) {
  if (w.n === 2) { if (w.winner < 0) w.winner = 1 - p; return; }   // 1v1: the game ends at once, as it always has
  if (hasTC(w, p)) return;
  const P = w.players[p]; P.out = 1; P.bell = 0;
  for (const e of Array.from(w.ents.values())) if (e.o === p && !e.u) { if (!e.done) kill(w, e, -1); else if (e.q && e.q.length) { e.q.length = 0; e.qt = 0; } }
  giveRes(w, p);
  if (w.winner >= 0) return;
  const tm = w.team[p]; for (let q = 0; q < w.n; q++) if (w.team[q] === tm && hasTC(w, q)) return;
  w.winner = 1 - tm;
}
function allyUp(w, p) { for (let q = 0; q < w.n; q++) if (q !== p && w.team[q] === w.team[p] && !w.players[q].out) return q; return -1; }
function giveRes(w, p) { const a = allyUp(w, p); if (a < 0) return; const R = w.players[p].res, A = w.players[a].res; for (let i = 0; i < 3; i++) if (R[i] > 0) { A[i] += R[i]; R[i] = 0; } }
/* A player who leaves a team game for good hands everything they have to a teammate. */
function handOver(w, from, to) {
  if (from === to || w.team[from] !== w.team[to]) return;
  const F = w.players[from], T = w.players[to];
  for (const e of w.ents.values()) {
    if (e.o !== from) continue; e.o = to;
    if (e.u) { F.pop--; T.pop++; const mx = T.st.u[e.k].hp; if (e.hp > mx) e.hp = mx; }
    else if (e.done && BD[e.k].pop) { F.cap -= BD[e.k].pop; T.cap += BD[e.k].pop; }
  }
  for (const pr of w.proj) if (pr.o === from) pr.o = to;
  for (let i = 0; i < 3; i++) { T.res[i] += F.res[i]; F.res[i] = 0; }
  F.out = 1; F.gone = 1; F.bell = 0; if (hasTC(w, to)) T.out = 0;
  w.ais = w.ais.filter(a => a.p !== from);
}
function fire(w, e, t, d) {
  const dm = damage(w, d, t, d.rng > 0);
  if (d.rng > 0) {
    const T = Math.max(0.12, Math.hypot(t.x - e.x, t.y - e.y) / 280);
    w.proj.push({ tid: t.id, dmg: dm, t: T, src: e.id, o: e.o });
    w.events.push({ e: 'arrow', x: e.x | 0, y: (e.y - (e.u ? 10 : 28)) | 0, tid: t.id, T: +T.toFixed(2), s: e.id });
  } else { hurt(w, t, dm, e, e.o); w.events.push({ e: 'hit', x: t.x | 0, y: t.y | 0, b: t.u ? 0 : 1 }); }
}
/* Distance from a unit to the edge of its target, and how close it must be to strike: the same measures approach() uses. */
function gapTo(e, t) { const R = rectOf(t); return Math.hypot(clamp(e.x, R.x0, R.x1) - e.x, clamp(e.y, R.y0, R.y1) - e.y); }
const reachOf = (d, t) => d.rng > 0 ? d.rng : 10 + (t.u ? UD[t.k].r : 0);
const holds = e => e.stn === 2 && !e.am;
/* May this soldier take on t by itself? Stand Ground: only within reach. Otherwise t must be near enough to the spot the soldier guards. */
function mayFight(w, e, t) {
  const d = w.players[e.o].st.u[e.k]; if (holds(e)) return gapTo(e, t) <= reachOf(d, t);
  const L = (e.am ? LEASH[0] : LEASH[e.stn | 0]) + d.rng + (t.u ? 0 : BD[t.k].w * TS * .5), P = e.post;
  return Math.hypot(t.x - (P ? P[0] : e.x), t.y - (P ? P[1] : e.y)) <= L;
}
/* Take on an enemy the soldier picked itself. The spot it stands on now is where it returns to, unless it is already away from one. */
function engage(e, t) { if (!e.post) e.post = [e.x, e.y]; e.auto = 1; e.tgt = t.id; e.st = 'atk'; e.gk = null; e.path = null; }
function acquire(w, e, rad, inclB) {
  let best = null, bd = rad * rad, bestB = null, bbd = bd;
  const ign = w.tick < e.ignT ? e.ign : 0;
  for (const t of w.ents.values()) {
    if (!enemy(w, t.o, e.o) || (t.u && t.gar)) continue;
    const dx = t.x - e.x, dy = t.y - e.y, d2 = dx * dx + dy * dy;
    if (t.id === ign && d2 > (3.5 * TS) ** 2) continue;
    if (t.u) { if (d2 < bd && mayFight(w, e, t)) { bd = d2; best = t; } }
    else if (inclB && t.k !== 'wall' && t.k !== 'gate') { const s = BD[t.k].w * TS * 0.5, dd = Math.max(0, Math.sqrt(d2) - s); if (dd * dd < bbd && mayFight(w, e, t)) { bbd = dd * dd; bestB = t; } }
  }
  return best || bestB;
}
function nearEnemyBld(w, e, rad) {
  let best = null, bd = rad * rad;
  for (const t of w.ents.values()) { if (!enemy(w, t.o, e.o) || t.u) continue; const dx = t.x - e.x, dy = t.y - e.y, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = t; } }
  return best;
}

/* ---------- units ---------- */
function reset(w, e) {
  if (e.gb) { const f = w.ents.get(e.gb); if (f && f.worker === e.id) f.worker = 0; }
  e.path = null; e.gk = null; e.am = null; e.tgt = 0; e.gb = 0; e.gr = -1; e.rp = 0; e.gs = 0; e.post = null; e.auto = 0; e.ord = 0; e.st = 'idle';
}
/* ---------- queued orders (Shift) ---------- */
const queued = e => !!(e.oq && e.oq.length);
/* Does the unit have something to finish before a queued order starts? Gathering has no end and a fight it picked itself doesn't count, so those give way at once. */
const busy = e => queued(e) || e.st === 'move' || e.st === 'amove' || e.st === 'build' || e.st === 'conv' || (e.st === 'atk' && (!e.auto || !!e.am));
/* Start one order for one unit. Orders name what they need (a point, a tile, an id), so they still make sense when their turn comes; one that no longer does is skipped. */
function begin(w, e, o) {
  reset(w, e);
  if (o.c === 'move') { e.st = 'move'; e.dx = o.x; e.dy = o.y; e.gs = o.gs; }
  else if (o.c === 'amove') { e.st = 'amove'; e.am = [o.x, o.y]; e.gs = o.gs; }
  else if (o.c === 'attack') {
    const t = w.ents.get(o.t); if (!t || !enemy(w, t.o, e.o)) return;
    if (e.k !== 'monk') { e.st = 'atk'; e.tgt = t.id; } else if (t.u && t.k !== 'monk' && e.faith >= 100) { e.st = 'conv'; e.tgt = t.id; e.cv = 0; }
  } else if (o.c === 'build') {
    const b = w.ents.get(o.b); if (b && !b.u && b.o === e.o) { e.st = 'build'; e.tgt = b.id; }
  } else if (o.c === 'gather') {
    if (o.b) { const f = w.ents.get(o.b); if (!f || f.o !== e.o || f.k !== 'farm') return; e.gb = f.id; }
    else { e.gx = o.gx; e.gy = o.gy; }
    e.st = 'gather'; e.gr = o.gr; if (e.ct !== o.gr) e.carry = 0; e.ct = o.gr;
  }
}
/* Give a unit an order now, or after what it is doing. Nothing can follow gathering, so a later order takes its place in the queue. */
function give(w, e, o, q) {
  if (!q || !busy(e)) { e.oq = null; begin(w, e, o); return; }
  if (!e.oq) e.oq = []; if (e.oq.length && e.oq[e.oq.length - 1].c === 'gather') e.oq.pop();
  if (e.oq.length < QMAX) e.oq.push(o);
}
/* Where a unit with queued orders will go: [x, y, kind, ...] with kind 0 move, 1 fight, 2 work. The guest's copy comes in the snapshot. */
function waypoints(w, e) {
  if (e.wp !== undefined) return e.wp; if (!queued(e)) return null;
  const out = [], put = (x, y, k) => out.push(Math.round(x), Math.round(y), k), at = (id, k) => { const t = w.ents.get(id); if (t) put(t.x, t.y, k); };
  if (e.am) put(e.am[0], e.am[1], 1); else if (e.st === 'move') put(e.dx, e.dy, 0); else if (e.st === 'atk' || e.st === 'conv') at(e.tgt, 1); else if (e.st === 'build') at(e.tgt, 2);
  for (const o of e.oq) { if (o.c === 'move' || o.c === 'amove') put(o.x, o.y, o.c === 'move' ? 0 : 1); else if (o.c === 'attack') at(o.t, 1); else if (o.b) at(o.b, 2); else put(o.gx * TS + 16, o.gy * TS + 16, 2); }
  return out;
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
const othersOn = (w, b, e) => { for (const v of w.ents.values()) if (v.u && v.id !== e.id && v.o === e.o && v.st === 'build' && v.tgt === b.id) return true; return false; };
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
  if (queued(e)) { reset(w, e); return; }
  let best = null, bd = (12 * TS) ** 2;
  for (const b of w.ents.values()) { if (b.u || b.o !== e.o || b.done) continue; const d = (b.x - e.x) ** 2 + (b.y - e.y) ** 2; if (d < bd) { bd = d; best = b; } }
  if (best) { e.tgt = best.id; e.gk = null; e.path = null; } else reset(w, e);
}
function afterTarget(w, e) {
  e.tgt = 0; e.gk = null; e.path = null;
  if (e.ord) { const o = w.ents.get(e.ord); e.ord = 0; if (o && enemy(w, o.o, e.o)) { e.tgt = o.id; e.st = 'atk'; e.auto = 0; e.post = null; return; } }
  if (e.am) { e.st = 'amove'; e.auto = 0; e.post = null; return; }
  if (e.k !== 'vil' && e.k !== 'monk' && !queued(e)) {
    const t = acquire(w, e, w.players[e.o].st.u[e.k].los * TS + 16, true); if (t) { engage(e, t); return; }
    const P = e.post; if (P && e.stn !== 2 && Math.hypot(P[0] - e.x, P[1] - e.y) > 24) { e.st = 'back'; e.auto = 0; return; }
  }
  reset(w, e);
}
/* ---------- monks ---------- */
const tileKey = t => Math.floor(t.x / TS) + Math.floor(t.y / TS) * MW;
function hurtFriend(w, e, rad) {
  let best = null, bd = rad * rad;
  for (const t of w.ents.values()) { if (!t.u || enemy(w, t.o, e.o) || t.gar || t.id === e.id || t.hp >= w.players[t.o].st.u[t.k].hp) continue; const d2 = (t.x - e.x) ** 2 + (t.y - e.y) ** 2; if (d2 < bd) { bd = d2; best = t; } }
  return best;
}
/* A converted unit simply changes sides where it stands. */
function convert(w, t, m) {
  const from = t.o, to = m.o, Pf = w.players[from], Pt = w.players[to];
  reset(w, t); t.prev = null; t.oq = null; t.cd = 0; t.cv = 0;
  Pf.pop--; Pf.lost++; Pt.pop++; Pt.kills++;
  t.o = to; t.hp = Math.min(t.hp, Pt.st.u[t.k].hp); t.hit = w.tick;
  m.faith = 0; m.cv = 0; reset(w, m);
  w.events.push({ e: 'conv', id: t.id, o: to, from, k: t.k, x: t.x | 0, y: t.y | 0 });
}
/* ---------- research ---------- */
function techQueued(w, p, t) { for (const e of w.ents.values()) if (!e.u && e.o === p && e.q && e.q.indexOf(t) >= 0) return true; return false; }
function castleNeeds(w, p) { const got = new Set(); for (const e of w.ents.values()) if (!e.u && e.o === p && e.done && CASTLE_REQ.indexOf(e.k) >= 0) got.add(e.k); return Math.max(0, 2 - got.size); }
/* Why a technology can't be researched right now, or '' if it can. */
function techBlock(w, p, t) {
  const T = TECH[t], P = w.players[p]; if (!T) return 'Unknown';
  if (has(P.tech, t)) return 'Already researched';
  if (techQueued(w, p, t)) return 'Already being researched';
  if (T.age && P.age < T.age) return 'Requires the Castle Age';
  if (T.req && !has(P.tech, T.req)) return 'Requires ' + TECH[T.req].n;
  if (t === 'castle' && castleNeeds(w, p) > 0) return 'Requires two of: Barracks, Archery Range, Stable, Blacksmith';
  return '';
}
function learn(w, p, t) {
  const P = w.players[p], old = P.st;
  P.tech |= 1 << TECH[t].i; if (t === 'castle') P.age = 1;
  P.st = calcStats(P.tech);
  for (const e of w.ents.values()) if (e.u && e.o === p) { const dh = P.st.u[e.k].hp - old.u[e.k].hp; if (dh > 0) e.hp += dh; }
  w.events.push({ e: t === 'castle' ? 'age' : 'tech', o: p, t });
}
function unitTick(w, e) {
  const d = w.players[e.o].st.u[e.k]; e.act = e.st === 'idle' ? 0 : 5; if (e.cd > 0) e.cd -= DT;
  if (e.k === 'monk' && e.faith < 100) e.faith = Math.min(100, e.faith + DT * 100 / FAITH_T);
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
      if (queued(e)) { begin(w, e, e.oq.shift()); e.act = 1; break; }
      if (e.k === 'monk') { if ((w.tick + e.id) % 8 === 0) { const t = hurtFriend(w, e, d.los * TS); if (t) { e.st = 'heal'; e.tgt = t.id; e.gk = null; } } }
      else if (e.k !== 'vil' && (w.tick + e.id) % 6 === 0) { const t = acquire(w, e, d.los * TS + 16, true); if (t) engage(e, t); }
      break;
    case 'back': {   // to the spot it left to chase someone
      if ((w.tick + e.id) % 6 === 0) { const t = acquire(w, e, d.los * TS + 16, true); if (t) { engage(e, t); break; } }
      const P = e.post; if (!P || approach(w, e, { x0: P[0], y0: P[1], x1: P[0], y1: P[1] }, 2, 'm' + P[0] + ',' + P[1], 0)) reset(w, e);
      break;
    }
    case 'heal': {
      const t = w.ents.get(e.tgt);
      if (!t || !t.u || enemy(w, t.o, e.o) || t.gar || t.hp >= w.players[t.o].st.u[t.k].hp) { reset(w, e); const n = hurtFriend(w, e, d.los * TS); if (n) { e.st = 'heal'; e.tgt = n.id; } break; }
      const r = approach(w, e, rectOf(t), 50, 'h' + t.id + ':' + tileKey(t), 0);
      if (r === 1) { e.act = 7; e.face = Math.atan2(t.y - e.y, t.x - e.x); t.hp = Math.min(w.players[t.o].st.u[t.k].hp, t.hp + HEAL * DT); if ((w.tick + e.id) % TPS === 0) w.events.push({ e: 'heal', id: t.id, x: t.x | 0, y: t.y | 0 }); }
      else if (r === 2) reset(w, e);
      break;
    }
    case 'conv': {
      const t = w.ents.get(e.tgt);
      if (!t || !t.u || !enemy(w, t.o, e.o) || t.gar || t.k === 'monk' || e.faith < 100) { reset(w, e); break; }
      const r = approach(w, e, rectOf(t), d.rng, 'c' + t.id + ':' + tileKey(t), 0);
      if (r === 1) {
        e.act = 8; e.face = Math.atan2(t.y - e.y, t.x - e.x); e.cv += DT;
        // after four seconds of chanting, a 30% chance each second; never longer than ten
        if (e.cv >= 4 && (w.tick + e.id) % TPS === 0 && (e.cv >= 10 || w.r() < .3)) convert(w, t, e);
      } else { e.cv = Math.max(0, e.cv - DT * 2); if (r === 2) reset(w, e); }
      break;
    }
    case 'move': {
      const r = approach(w, e, { x0: e.dx, y0: e.dy, x1: e.dx, y1: e.dy }, 2, 'm' + e.dx + ',' + e.dy, 0);
      if (r) reset(w, e); break;
    }
    case 'amove': {
      if (e.k !== 'monk' && (w.tick + e.id) % 6 === 0) { const t = acquire(w, e, d.los * TS + 16, true); if (t) { engage(e, t); break; } }
      const r = approach(w, e, { x0: e.am[0], y0: e.am[1], x1: e.am[0], y1: e.am[1] }, 3, 'm' + e.am[0] + ',' + e.am[1], 0);
      if (r === 1) reset(w, e);
      else if (r === 2) { const t = nearEnemyBld(w, e, 6 * TS); if (t) { e.tgt = t.id; e.st = 'atk'; e.gk = null; e.path = null; } else reset(w, e); }
      break;
    }
    case 'atk': {
      const t = w.ents.get(e.tgt);
      if (!t || !enemy(w, t.o, e.o)) { afterTarget(w, e); break; }
      const R = rectOf(t), reach = reachOf(d, t);
      if (e.auto && holds(e) && gapTo(e, t) > reach) { afterTarget(w, e); break; }
      const key = t.u ? 'a' + t.id + ':' + (Math.floor(t.x / TS) + Math.floor(t.y / TS) * MW) : 'a' + t.id;
      const r = approach(w, e, R, reach, key, t.u ? 0 : 1);
      if (r === 1) {
        e.act = 2; e.face = Math.atan2(t.y - e.y, t.x - e.x);
        if (e.cd <= 0) { e.cd = d.rof; fire(w, e, t, d); }
      } else if (r === 2) {
        const o = nearEnemyBld(w, e, 4 * TS); e.ign = e.tgt; e.ignT = w.tick + IGNORE;
        if (o && o.id !== e.tgt) { e.tgt = o.id; e.gk = null; e.path = null; } else { if (e.am) { e.am = null; e.post = null; } afterTarget(w, e); }
      } else if (e.auto && e.post && Math.hypot(e.x - e.post[0], e.y - e.post[1]) > (e.am ? LEASH[0] : LEASH[e.stn | 0]) + TS) { e.ign = e.tgt; e.ignT = w.tick + IGNORE; afterTarget(w, e); }   // far enough: let it go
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
        // one builder stays to work a new farm; with more buildings queued, only if someone else is here to go on with them
        const stay = b.k === 'farm' && !farmBusy(w, b, e) && (!queued(e) || (e.oq.every(o => o.c === 'build') && othersOn(w, b, e)));
        if (stay) { give(w, e, { c: 'gather', b: b.id, gr: 0 }); b.worker = e.id; }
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
  const rx = b.rx >= 0 ? b.rx : b.x, ry = b.rx >= 0 ? b.ry : b.y + (b.y < MH * TS / 2 ? 1000 : -1000);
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
  const P = w.players[b.o], d = P.st.b[b.k];
  if (!b.done) return;
  if (b.q.length) {
    const T = TECH[b.q[0]];
    if (!T && P.pop >= Math.min(P.cap, MAXPOP)) { if (w.tick - P.housed > 300) { P.housed = w.tick; msg(w, b.o, P.cap >= MAXPOP ? 'Population limit reached' : 'Build more houses to train more units'); } }
    else if (T) { b.qt += DT; if (b.qt >= T.time) { const t = b.q.shift(); b.qt = 0; learn(w, b.o, t); } }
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
      for (const t of w.ents.values()) { if (!t.u || !enemy(w, t.o, b.o) || t.gar) continue; const dd = (t.x - b.x) ** 2 + (t.y - b.y) ** 2; if (dd < r2) list.push([dd, t]); }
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
  if (!c || !(p >= 0 && p < w.n)) return;
  if (w.players[p].out && (c.c === 'build' || c.c === 'assist' || c.c === 'train' || c.c === 'research' || c.c === 'bell')) { msg(w, p, 'Your Town Center has fallen: you can no longer build or train'); return; }
  const own = ids => (Array.isArray(ids) ? ids : []).map(i => w.ents.get(i)).filter(e => e && e.o === p);
  const q = !!c.q, units = () => own(c.ids).filter(e => e.u && !e.gar).map(e => { e.prev = null; if (!q) e.oq = null; return e; });
  switch (c.c) {
    case 'move': case 'amove': {
      const us = units(); if (!us.length || !isFinite(c.x) || !isFinite(c.y)) return;
      const f = formation(w, p, us, c.x, c.y), m = matchSlots(us, f), gs = us.length > 1 ? Math.min(...us.map(e => UD[e.k].spd)) : 0;
      us.forEach((e, i) => { const s = f[m[i]]; give(w, e, { c: c.c, x: s[0], y: s[1], gs }, q); });
      break;
    }
    case 'attack': {
      const t = w.ents.get(c.t); if (!t || !enemy(w, t.o, p)) return;
      const us = units(), monks = us.filter(e => e.k === 'monk' && !(q && busy(e)));
      us.forEach(e => { if (e.k !== 'monk' || (q && busy(e))) give(w, e, { c: 'attack', t: t.id }, q); });
      if (monks.length && t.u) {
        if (t.k === 'monk') { msg(w, p, 'Monks cannot convert other monks'); return; }
        const ready = monks.filter(m => m.faith >= 100);
        if (!ready.length) { msg(w, p, 'Your monk needs to rest before converting again'); return; }
        ready.forEach(m => { reset(w, m); m.st = 'conv'; m.tgt = t.id; m.cv = 0; });
      } else if (monks.length) msg(w, p, 'Monks can only convert units');
      break;
    }
    case 'heal': {
      const t = w.ents.get(c.t); if (!t || !t.u || enemy(w, t.o, p)) return;
      units().filter(e => e.k === 'monk' && e.id !== t.id).forEach(e => { reset(w, e); e.st = 'heal'; e.tgt = t.id; });
      break;
    }
    case 'research': {
      const b = w.ents.get(c.b), T = TECH[c.t]; if (!b || b.u || b.o !== p || !b.done || !T || T.at !== b.k || b.q.length >= 8) return;
      const why = techBlock(w, p, c.t); if (why) { msg(w, p, why); return; }
      if (pay(w, p, T.cost)) b.q.push(c.t);
      break;
    }
    case 'gather': {
      const vs = units().filter(e => e.k === 'vil'); if (!vs.length) return;
      if (c.b) { const f = w.ents.get(c.b); if (!f || f.o !== p || f.k !== 'farm') return; vs.forEach(e => give(w, e, { c: 'gather', b: f.id, gr: 0 }, q)); return; }
      const tx = c.tx | 0, ty = c.ty | 0; if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return;
      const type = w.tiles[ty * MW + tx], gr = RES_OF[type]; if (gr < 0) return;
      let list = resList(w, tx, ty, type, 3); if (!list.length) { const n = findRes(w, tx, ty, type, 10); if (!n) return; list = [n]; }
      const span = Math.min(list.length, Math.max(1, Math.ceil(vs.length / 1.5)));
      vs.forEach((e, i) => { const s = list[i % span]; give(w, e, { c: 'gather', gx: s[0], gy: s[1], gr }, q); });
      break;
    }
    case 'build': {
      const d = BD[c.k]; if (!d || c.k === 'tc' || c.k === 'wall' || c.k === 'gate') return;
      if (d.age && w.players[p].age < d.age) { msg(w, p, 'The ' + d.n + ' needs the Castle Age'); return; }
      const vs = units().filter(e => e.k === 'vil'); if (!vs.length) return;
      const tiles = (Array.isArray(c.tiles) && c.tiles.length ? c.tiles : [[c.tx, c.ty]]).slice(0, 80);
      let first = null;
      for (const t of tiles) { const tx = t[0] | 0, ty = t[1] | 0; if (!canPlace(w, c.k, tx, ty)) continue; if (!pay(w, p, d.cost)) break; const b = addBld(w, c.k, p, tx, ty, false); if (!first) first = b; }
      if (first) vs.forEach(e => give(w, e, { c: 'build', b: first.id }, q));
      break;
    }
    case 'assist': {
      const b = w.ents.get(c.b); if (!b || b.u || b.o !== p) return;
      units().filter(e => e.k === 'vil').forEach(e => give(w, e, { c: 'build', b: b.id }, q));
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
      const i = c.i >= 0 && c.i < b.q.length ? c.i | 0 : b.q.length - 1, k = b.q.splice(i, 1)[0], cost = TECH[k] ? TECH[k].cost : UD[k].cost;
      for (let j = 0; j < 3; j++) w.players[p].res[j] += cost[j];
      if (i === 0) b.qt = 0;
      break;
    }
    case 'rally': { const b = w.ents.get(c.b); if (!b || b.u || b.o !== p) return; b.rx = clamp(c.x | 0, 0, MW * TS - 1); b.ry = clamp(c.y | 0, 0, MH * TS - 1); break; }
    case 'stance': {
      const s = c.s | 0; if (s < 0 || s > 2) return;
      own(c.ids).forEach(e => { if (!e.u || e.k === 'vil' || e.k === 'monk') return; e.stn = s; if (s === 2 && e.st === 'back') reset(w, e); });
      break;
    }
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
const uval = e => { const c = UD[e.k].cost; return (c[0] + c[1] + c[2] + 20) * Math.max(.2, e.hp / UD[e.k].hp); };
/* What to research next, most useful first, given the units this player is using. */
function researchPlan(D, mix, age) {
  const melee = mix.spear + mix.sword + mix.cav, plan = ['fletch', 'forge'];
  if (D.res >= 2) {
    const arm = [['scale', mix.spear + mix.sword], ['padded', mix.archer], ['sbard', mix.cav]].sort((a, b) => b[1] - a[1]);
    for (const [k, n] of arm) if (n >= 2) plan.push(k);
    if (age) {
      for (const [k, n] of [['pike', mix.spear], ['longsw', mix.sword], ['xbow', mix.archer]].sort((a, b) => b[1] - a[1])) if (n >= 3) plan.push(k);
      if (melee >= 3) plan.push('iron'); plan.push('bodkin');
      if (D.res >= 3) for (const [k, n] of [['chain', mix.spear + mix.sword], ['leather', mix.archer], ['cbard', mix.cav]]) if (n >= 3) plan.push(k);
    }
  }
  return plan;
}
function aiThink(w, ai) {
  const p = ai.p, P = w.players[p], D = ai.D, t = w.tick / TPS;
  if (w.winner >= 0) return;
  const vils = [], army = [], monks = [], B = {}, foes = [], fb = [], etcs = []; let tc = null, etc = null;
  for (const e of w.ents.values()) {
    if (e.o === p) { if (e.u) (e.k === 'vil' ? vils : e.k === 'monk' ? monks : army).push(e); else { (B[e.k] || (B[e.k] = [])).push(e); if (e.k === 'tc') tc = e; } }
    else if (!enemy(w, e.o, p)) continue;
    else if (e.u) foes.push(e); else { fb.push(e); if (e.k === 'tc') etcs.push(e); }
  }
  if (tc) ai.hx = tc.x, ai.hy = tc.y;
  // the enemy town it goes after is the nearest one still standing
  { let bd = 1e18; for (const b of etcs) { const d = (b.x - ai.hx) ** 2 + (b.y - ai.hy) ** 2; if (d < bd) { bd = d; etc = b; } } }
  if (!etc) return;
  if (!tc) { aiFallen(w, ai, army, fb, foes); return; }
  const cnt = k => B[k] ? B[k].length : 0, pend = k => B[k] ? B[k].filter(b => !b.done).length : 0;
  const can = c => P.res[0] >= c[0] && P.res[1] >= c[1] && P.res[2] >= c[2];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ctx = tc.tx + 1, cty = tc.ty + 1, dirx = Math.sign(etc.x - tc.x) || 1, diry = Math.sign(etc.y - tc.y) || 1;
  const tot = vils.length, vT = D.v + (P.age ? D.vAge : 0);
  // after the first wave, save food and gold for the Castle Age a couple of minutes before it is due
  const saving = !P.age && D.age > 0 && ai.wave >= 1 && t >= D.age - 120, CC = TECH.castle.cost;
  let hold = null;   // a research cost being put aside
  const spare = c => can(c) && (!saving || (P.res[0] - c[0] >= CC[0] && P.res[2] - c[2] >= CC[2])) && (!hold || (P.res[0] - c[0] >= hold[0] && P.res[1] - c[1] >= hold[1] && P.res[2] - c[2] >= hold[2]));
  const build = (k, cx, cy, r0, r1, who) => {
    if (!can(BD[k].cost)) return false;
    const m = k === 'farm' ? 0 : 1;   // crowded towns (Black Forest) fall back to any open ground near the Town Center
    const s = findSpot(w, k, cx, cy, r0, r1, m) || findSpot(w, k, ctx, cty, 3, 22, m) || (m ? findSpot(w, k, ctx, cty, 3, 22, 0) : null); if (!s) return false;
    let bv = who || null, bd = 1e18;
    if (!bv) for (const v of vils) { if (v.st === 'build' || v.gar) continue; const d = (v.x - s[0] * TS) ** 2 + (v.y - s[1] * TS) ** 2; if (d < bd) { bd = d; bv = v; } }
    if (!bv) return false;
    cmd(w, p, { c: 'build', k, ids: [bv.id], tx: s[0], ty: s[1] }); return true;
  };
  // villagers and houses
  if (tot + tc.q.filter(k => k === 'vil').length < vT && tc.q.length < 2 && can(UD.vil.cost)) cmd(w, p, { c: 'train', b: tc.id, u: 'vil' });
  let queued = 0; for (const k in B) for (const b of B[k]) queued += b.q.filter(k2 => !TECH[k2]).length;
  if (P.cap < MAXPOP && P.cap - P.pop - queued <= 2 && pend('house') < 1) build('house', ctx, cty, 4, 15);
  // foundations nobody is working on
  for (const k in B) for (const b of B[k]) {
    if (b.done || vils.some(v => v.st === 'build' && v.tgt === b.id)) continue;
    let bv = null, bd = 1e18; for (const v of vils) { if (v.st === 'build' || v.gar) continue; const d = (v.x - b.x) ** 2 + (v.y - b.y) ** 2; if (d < bd) { bd = d; bv = v; } }
    if (bv) cmd(w, p, { c: 'assist', ids: [bv.id], b: b.id });
  }
  // put idle villagers to work
  const n = [0, 0, 0], idle = [];
  for (const v of vils) { if ((v.st === 'gather' || v.st === 'return') && v.gr >= 0) n[v.gr]++; else if (v.st === 'idle') idle.push(v); }
  const want = saving ? [.5, .22, .28] : P.age && D.smart ? [.4, .3, .3] : tot < 7 ? [.6, .4, 0] : tot < 12 ? [.48, .4, .12] : [.42, .38, .2];
  const assign = (v, type) => {
    const jx = ctx + Math.round((w.r() - .5) * 6), jy = cty + Math.round((w.r() - .5) * 6);
    if (type === 0) {
      const r = findRes(w, jx, jy, BERRY, 13); if (r) { cmd(w, p, { c: 'gather', ids: [v.id], tx: r[0], ty: r[1] }); return true; }
      const f = freeFarm(w, v); if (f) { cmd(w, p, { c: 'gather', ids: [v.id], b: f.id }); return true; }
      if (pend('farm') < 2 && cnt('farm') < 12) return build('farm', ctx, cty, 3, 11, v);
      return false;
    }
    const r = findRes(w, jx, jy, type === 1 ? TREE : GOLD, 26); if (!r) return false;
    cmd(w, p, { c: 'gather', ids: [v.id], tx: r[0], ty: r[1] }); return true;
  };
  for (const v of idle) {
    const order = [0, 1, 2].sort((a, b) => (want[b] * tot - n[b]) - (want[a] * tot - n[a]));
    for (const ty of order) if (assign(v, ty)) { n[ty]++; break; }
  }
  // rebalance: move one gatherer from a piled-up resource to a scarce one; smarter players also steer toward the split they want
  ai.k = (ai.k || 0) + 1;
  { let hi = 0, lo = 0; for (let i = 1; i < 3; i++) { if (P.res[i] > P.res[hi]) hi = i; if (P.res[i] < P.res[lo]) lo = i; }
    if (P.res[hi] > 350 && P.res[lo] < 90 && hi !== lo) { const v = vils.find(x => x.st === 'gather' && x.gr === hi && !x.gb); if (v && assign(v, lo)) { n[hi]--; n[lo]++; } }
    else if (D.smart && ai.k % 4 === 0) {
      let over = -1, under = -1, ov = 1.5, un = -1.5;
      for (let i = 0; i < 3; i++) { const dl = n[i] - want[i] * tot; if (dl > ov) { ov = dl; over = i; } if (dl < un) { un = dl; under = i; } }
      if (over >= 0 && under >= 0) { const v = vils.find(x => (x.st === 'gather' || x.st === 'return') && x.gr === over && !x.gb && x.carry < 3); if (v && assign(v, under)) { n[over]--; n[under]++; } }
    } }
  // storehouses near distant wood and gold
  if (tot >= 7 && cnt('store') < 3 && !pend('store')) {
    for (const type of [TREE, GOLD]) {
      const r = findRes(w, ctx, cty, type, 26); if (!r) continue;
      let near = 1e9; for (const k of ['tc', 'store']) for (const b of (B[k] || [])) near = Math.min(near, Math.hypot(b.x / TS - r[0], b.y / TS - r[1]));
      if (near > 7) { build('store', r[0], r[1], 1.5, 6); break; }
    }
  }
  // buildings
  let save = false;
  const pm = pend('barracks') + pend('range') + pend('stable') + pend('tower') + pend('smith') + pend('monastery');
  let need = null;
  if (tot >= 6 && !cnt('barracks')) need = 'barracks'; else if (tot >= 10 && !cnt('range')) need = 'range'; else if (tot >= 13 && !cnt('stable')) need = 'stable';
  else if (D.smithV && tot >= D.smithV && ai.wave >= 1 && !cnt('smith')) need = 'smith';
  else if (D.q > 1 && t > 420 && cnt('barracks') < 2) need = 'barracks'; else if (D.cap > 20 && t > 300 && cnt('tower') < 1) need = 'tower';
  else if (P.age && D.monks && !cnt('monastery')) need = 'monastery'; else if (P.age && D.q > 1 && cnt('stable') < 2 && t > 760) need = 'stable';
  if (need && !pm && !build(need, ctx + dirx * 5, cty + diry * 5, 3, 14)) save = true;
  // mix of our army and theirs
  const mix = { spear: 0, sword: 0, archer: 0, cav: 0 }, fm = { inf: 0, arc: 0, cav: 0, monk: 0 }; let fN = 0;
  for (const a of army) mix[a.k]++;
  for (const f of foes) { if (f.k === 'vil') continue; fm[UD[f.k].cls]++; fN++; }
  // research: the Castle Age first, then upgrades for the units in use, without delaying the age
  if (!P.age && D.age > 0 && ai.wave >= 1 && t >= D.age && !techBlock(w, p, 'castle') && can(CC)) cmd(w, p, { c: 'research', b: tc.id, t: 'castle' });
  if (D.res && !saving && ai.wave >= 1) {
    // every so often the next useful technology is due; until it can be paid for, units leave its cost aside
    let next = null;
    for (const tk of researchPlan(D, mix, P.age)) { if (techBlock(w, p, tk)) continue; const b = (B[TECH[tk].at] || []).find(x => x.done && !x.q.length); if (b) { next = [tk, b]; break; } }
    if (next && t >= (ai.resAt || 0)) {
      const T = TECH[next[0]];
      if (can(T.cost)) { cmd(w, p, { c: 'research', b: next[1].id, t: next[0] }); ai.resAt = t + D.resGap; } else hold = T.cost;
    }
  }
  // army: each building trains what the army lacks most against what the enemy fields
  let milQ = 0; for (const k of ['barracks', 'range', 'stable', 'monastery']) for (const b of (B[k] || [])) milQ += b.q.filter(k2 => !TECH[k2]).length;
  let room = D.cap - army.length - monks.length - milQ;
  const sh = k => fN ? fm[k] / fN : 0, wt = { spear: .25 + 1.6 * sh('cav'), sword: .25 + .35 * sh('arc'), archer: .25 + 1.3 * sh('inf'), cav: .25 + 1.3 * sh('arc') + .9 * sh('monk') };
  const wsum = wt.spear + wt.sword + wt.archer + wt.cav, aN = Math.max(1, army.length), lack = k => wt[k] / wsum - mix[k] / aN;
  const prod = [];
  for (const k of ['barracks', 'range', 'stable']) for (const b of (B[k] || [])) {
    if (!b.done) continue;
    if (b.rx < 0) { const f = nearFree(w, clamp(ctx + dirx * 6, 1, MW - 2), clamp(cty + diry * 6, 1, MH - 2), p, 6); if (f) cmd(w, p, { c: 'rally', b: b.id, x: f[0] * TS + 16, y: f[1] * TS + 16 }); }
    if (b.q.length >= D.q) continue;
    const u = k !== 'barracks' ? (k === 'range' ? 'archer' : 'cav') : !D.smart ? (fm.cav >= 2 || P.res[2] < 25 || w.r() < .4 ? 'spear' : 'sword') : (P.res[2] < 25 || lack('spear') > lack('sword') ? 'spear' : 'sword');
    prod.push([D.smart ? lack(u) : 0, b, u]);
  }
  if (D.smart) prod.sort((a, b) => b[0] - a[0]);
  for (const [, b, u] of prod) {
    if (room <= 0) break; const c = UD[u].cost;
    if ((save && c[1] > 0) || (tot < vT && c[0] > 0 && P.res[0] < c[0] + 20)) continue;
    if (spare(c)) { cmd(w, p, { c: 'train', b: b.id, u }); room--; }
  }
  if (P.age && D.monks && monks.length < D.monks) for (const b of (B.monastery || [])) if (b.done && !b.q.length && spare(UD.monk.cost)) { cmd(w, p, { c: 'train', b: b.id, u: 'monk' }); break; }
  // monks convert the most valuable enemy in reach, otherwise keep a little behind the army
  const field = army.filter(a => dist(a, tc) > 15 * TS);
  let cx = 0, cy = 0; for (const a of field) { cx += a.x; cy += a.y; } if (field.length) { cx /= field.length; cy /= field.length; }
  for (const m of monks) {
    if (m.st === 'conv') continue;
    if (m.faith >= 100) {
      let best = null, bv = 0;
      for (const f of foes) { if (f.k === 'monk' || f.k === 'vil' || f.gar) continue; const d = dist(m, f); if (d > 7 * TS) continue; const v = (f.k === 'cav' ? 3 : f.k === 'sword' ? 1.6 : 1.2) * (1.3 - d / (10 * TS)); if (v > bv) { bv = v; best = f; } }
      if (best) { cmd(w, p, { c: 'attack', ids: [m.id], t: best.id }); continue; }
    }
    if (m.st === 'idle' && field.length >= 2) { const bx = cx - dirx * 2.5 * TS, by = cy - diry * 2.5 * TS; if (Math.hypot(m.x - bx, m.y - by) > 4 * TS) cmd(w, p, { c: 'move', ids: [m.id], x: bx, y: by }); }
  }
  // town bell when a big force is at the Town Center and the army can't hold it; all clear once it has gone
  const raiders = foes.filter(f => f.k !== 'vil' && f.k !== 'monk' && dist(f, tc) < 12 * TS), guards = army.filter(a => dist(a, tc) < 14 * TS).length;
  if (D.smart) {
    const close = raiders.filter(f => dist(f, tc) < 10 * TS).length;
    if (!P.bell) { if (close >= 4 && close > guards * 1.3 && t - (ai.bellOff || -99) > 40) { cmd(w, p, { c: 'bell' }); ai.calm = 0; ai.bellOn = t; } }
    else {
      ai.calm = close > 1 ? 0 : (ai.calm || 0) + D.iv;
      // the bell never lasts long: villagers can't hide forever while raiders wait outside the arrows
      if (ai.calm >= 6 * TPS || t - ai.bellOn > 35) { cmd(w, p, { c: 'clear' }); ai.bellOff = t; }
    }
  }
  // defend
  let threat = null, td = (13 * TS) ** 2;
  for (const f of foes) { const d = (f.x - tc.x) ** 2 + (f.y - tc.y) ** 2; if (d < td) { td = d; threat = f; } }
  if (threat) {
    const ids = army.filter(a => a.st !== 'atk' && dist(a, tc) < 28 * TS).map(a => a.id);
    if (ids.length) cmd(w, p, { c: 'amove', ids, x: threat.x, y: threat.y });
    ai.raid = null; return;
  }
  // raids: a few riders go after villagers working far from their Town Center, then come home
  const rset = new Set(ai.raid || []), party = army.filter(a => rset.has(a.id));
  if (ai.raid && (party.length < 2 || t - ai.raidT > 50)) { if (party.length) cmd(w, p, { c: 'move', ids: party.map(a => a.id), x: ctx * TS + dirx * 5 * TS, y: cty * TS + diry * 5 * TS }); ai.raid = null; rset.clear(); }
  else if (ai.raid) for (const a of party) if (a.st === 'idle') { let tv = null, bd = (10 * TS) ** 2; for (const f of foes) { if (f.k !== 'vil' || f.gar) continue; const d = (f.x - a.x) ** 2 + (f.y - a.y) ** 2; if (d < bd) { bd = d; tv = f; } } if (tv) cmd(w, p, { c: 'attack', ids: [a.id], t: tv.id }); }
  if (D.raid && !ai.raid && ai.wave >= 1 && ai.mode === 0 && t >= (ai.raidAt || 0)) {
    const riders = army.filter(a => a.k === 'cav' && a.st === 'idle' && dist(a, tc) < 16 * TS);
    if (riders.length >= 3) {
      let tv = null, best = 8 * TS; for (const f of foes) { if (f.k !== 'vil' || f.gar) continue; const d = dist(f, etc); if (d > best) { best = d; tv = f; } }
      if (tv) { const ids = riders.slice(0, 4).map(a => a.id); cmd(w, p, { c: 'amove', ids, x: tv.x, y: tv.y }); ai.raid = ids; ai.raidT = t; ids.forEach(i => rset.add(i)); }
      ai.raidAt = t + D.raid;
    }
  }
  // attack in waves, pull back when clearly outmatched
  const fighters = army.filter(a => !rset.has(a.id)), needArmy = Math.min(D.w0 + D.wg * ai.wave, Math.min(28, D.cap - 2));
  const home = [], away = []; for (const a of fighters) { const far = dist(a, tc) > 15 * TS; if (far) away.push(a); else if (a.st === 'idle') home.push(a); }
  if (ai.mode === 0) {
    if (t >= ai.next && fighters.length >= needArmy) { ai.mode = 1; ai.wave++; cmd(w, p, { c: 'amove', ids: fighters.map(a => a.id), x: etc.x, y: etc.y }); }
  } else {
    if (D.smart && away.length) {
      let mx = 0, my = 0; for (const a of away) { mx += a.x; my += a.y; } mx /= away.length; my /= away.length;
      let ours = 0, theirs = 0; for (const a of away) ours += uval(a);
      for (const f of foes) if (f.k !== 'vil' && Math.hypot(f.x - mx, f.y - my) < 9 * TS) theirs += uval(f);
      for (const b of fb) if ((b.k === 'tc' || b.k === 'tower') && b.done && Math.hypot(b.x - mx, b.y - my) < 8 * TS) theirs += b.k === 'tc' ? 260 + 70 * (b.gar ? b.gar.length : 0) : 140;
      if (theirs > 0 && ours < theirs * .55) {
        cmd(w, p, { c: 'move', ids: away.map(a => a.id), x: ctx * TS + dirx * 4 * TS, y: cty * TS + diry * 4 * TS });
        ai.mode = 0; ai.next = t + 55; return;
      }
    }
    for (const a of away) {
      if (a.st !== 'idle') continue;
      let tb = etc, bd = 1e18; for (const b of fb) { if (b.k === 'wall' || b.k === 'gate') continue; const d = (b.x - a.x) ** 2 + (b.y - a.y) ** 2; if (d < bd) { bd = d; tb = b; } }
      cmd(w, p, { c: 'amove', ids: [a.id], x: tb.x, y: tb.y });
    }
    if (home.length >= Math.max(3, needArmy >> 1)) cmd(w, p, { c: 'amove', ids: home.map(a => a.id), x: etc.x, y: etc.y });
    if (away.length === 0 && fighters.length < 3) { ai.mode = 0; ai.next = t + 45; }
  }
}

/* A computer player whose Town Center has fallen keeps fighting with what is left: idle soldiers go for the nearest enemy building. */
function aiFallen(w, ai, army, fb, foes) {
  for (const a of army) {
    if (a.st !== 'idle') continue;
    let tb = null, bd = 1e18;
    for (const f of foes) { if (f.gar) continue; const d = (f.x - a.x) ** 2 + (f.y - a.y) ** 2; if (d < (8 * TS) ** 2 && d < bd) { bd = d; tb = f; } }
    if (!tb) for (const b of fb) { const d = (b.x - a.x) ** 2 + (b.y - a.y) ** 2; if (d < bd) { bd = d; tb = b; } }
    if (tb) cmd(w, ai.p, { c: 'amove', ids: [a.id], x: tb.x, y: tb.y });
  }
}

/* ---------- tick ---------- */
function step(w) {
  w.tick++; w.pb = 14;
  for (const e of w.ents.values()) if (e.u) { e.px = e.x; e.py = e.y; }
  for (const ai of w.ais) if ((w.tick + ai.p * 7) % ai.D.iv === 0) aiThink(w, ai);
  if (w.n > 2) for (let p = 0; p < w.n; p++) if (w.players[p].out) giveRes(w, p);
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
    if (x.u) {
      const a = [x.id, UK.indexOf(x.k), x.o, Math.round(x.x), Math.round(x.y), Math.ceil(x.hp), x.act, Math.round(x.face * 100), (x.ct | 0) + (x.carry >= 1 ? 3 : 0), x.gar | 0, x.k === 'monk' ? x.faith | 0 : 100], wp = waypoints(w, x);
      if (x.stn || wp) a.push(x.stn | 0); if (wp) a.push(wp);   // most units have neither, and their entries stay short
      e.push(a);
    }
    else e.push([x.id, 10 + BK.indexOf(x.k), x.o, x.tx, x.ty, Math.ceil(x.hp), x.done ? 100 : Math.min(99, Math.floor(x.prog * 100)), x.q.map(k => TECH[k] ? 100 + TECH[k].i : UK.indexOf(k)), Math.round(x.qt * 10) / 10, x.rx | 0, x.ry | 0, Math.ceil(x.food || 0), x.gar ? x.gar.length : 0]);
  }
  return { k: w.tick, pl: w.players.map(p => [p.res[0] | 0, p.res[1] | 0, p.res[2] | 0, p.pop, p.cap, p.kills, p.lost, p.razed, p.bell | 0, p.tech, p.age, (p.out | 0) + (p.gone ? 2 : 0)]), e, win: w.winner };
}
function applySnapshot(m, s, alpha) {
  const seen = new Set(); m.occ.fill(0);
  for (const a of s.e) {
    const id = a[0]; seen.add(id); let e = m.ents.get(id);
    if (a[1] < 10) {
      if (!e) { e = { id, k: UK[a[1]], o: a[2], u: 1, x: a[3], y: a[4], px: a[3], py: a[4] }; m.ents.set(id, e); }
      else { e.px += (e.x - e.px) * alpha; e.py += (e.y - e.py) * alpha; e.x = a[3]; e.y = a[4]; }
      e.o = a[2]; e.hp = a[5]; e.act = a[6]; e.face = a[7] / 100; e.carry = a[8] >= 3 ? 1 : 0; e.ct = a[8] % 3; e.gar = a[9] || 0; e.faith = a[10] == null ? 100 : a[10]; e.stn = a[11] | 0; e.wp = a[12] || null;
    } else {
      const k = BK[a[1] - 10], d = BD[k];
      if (!e) { e = { id, k, o: a[2], u: 0, tx: a[3], ty: a[4], x: (a[3] + d.w / 2) * TS, y: (a[4] + d.h / 2) * TS }; e.px = e.x; e.py = e.y; m.ents.set(id, e); }
      e.o = a[2]; e.hp = a[5]; e.prog = a[6] / 100; e.done = a[6] >= 100; e.q = a[7].map(i => i >= 100 ? TK[i - 100] : UK[i]); e.qt = a[8]; e.rx = a[9]; e.ry = a[10]; e.food = a[11] || 0; e.garN = a[12] || 0;
      for (let y = e.tx >= 0 ? e.ty : 0; y < e.ty + d.h; y++) for (let x = e.tx; x < e.tx + d.w; x++) m.occ[y * MW + x] = id;
    }
  }
  for (const id of Array.from(m.ents.keys())) if (!seen.has(id)) m.ents.delete(id);
  s.pl.forEach((a, i) => { const P = m.players[i]; P.res = [a[0], a[1], a[2]]; P.pop = a[3]; P.cap = a[4]; P.kills = a[5]; P.lost = a[6]; P.razed = a[7]; P.bell = a[8] || 0; P.age = a[10] || 0; P.out = (a[11] | 0) & 1; P.gone = (a[11] | 0) >> 1; if ((a[9] | 0) !== P.tech) { P.tech = a[9] | 0; P.st = calcStats(P.tech); } });
  m.tick = s.k; m.winner = s.win;
}

/* ---------- saved games ---------- */
/* The whole world as plain JSON. Loading it goes on exactly as the game would have, luck included. Everything that follows from the rest
   (stats, which tiles are blocked) is worked out again on loading. */
const SAVE = 1;
function save(w) {
  return { f: SAVE, seed: w.seed, map: w.map, n: w.n, tick: w.tick, nid: w.nid, winner: w.winner, r: w.r.state(), tiles: Array.from(w.tiles).join(''), amt: Array.from(w.amt),
    ents: Array.from(w.ents.values()), players: w.players.map(P => Object.assign({}, P, { st: undefined })), proj: w.proj,
    ais: w.ais.map(a => Object.assign({}, a, { D: Object.keys(DIFF).find(k => DIFF[k] === a.D) })) };
}
function load(s) {
  if (typeof s === 'string') s = JSON.parse(s);
  if (!s || s.f !== SAVE || (s.n !== 2 && s.n !== 4) || typeof s.tiles !== 'string' || s.tiles.length !== N || !Array.isArray(s.amt) || s.amt.length !== N || !Array.isArray(s.ents) || !Array.isArray(s.players) || s.players.length !== s.n) throw new Error('not a saved game');
  const w = { seed: s.seed, map: s.map, n: s.n, team: teamsFor(s.n), tick: s.tick, tiles: Uint8Array.from(s.tiles, Number), amt: Float32Array.from(s.amt), occ: new Int32Array(N), blk: new Uint8Array(N), ents: new Map(), nid: s.nid, players: [], proj: s.proj || [], events: [], tchg: [], winner: s.winner, ais: [], pb: 0, r: rng32(s.r) };
  for (let i = 0; i < N; i++) w.blk[i] = w.tiles[i] ? 1 : 0;
  for (const P of s.players) w.players.push(Object.assign(newPlayer(), P, { st: calcStats(P.tech | 0) }));
  for (const e of s.ents) {
    if (!(e.u ? UD : BD)[e.k] || !(e.o >= 0 && e.o < s.n)) throw new Error('not a saved game');
    w.ents.set(e.id, e); if (e.u) continue;
    const d = BD[e.k]; for (let y = e.ty; y < e.ty + d.h; y++) for (let x = e.tx; x < e.tx + d.w; x++) { const i = y * MW + x; w.occ[i] = e.id; w.blk[i] = d.walk ? 0 : d.gate ? 2 + e.o : 1; }
  }
  for (const a of s.ais || []) { if (!DIFF[a.D]) throw new Error('not a saved game'); w.ais.push(Object.assign({}, a, { D: DIFF[a.D] })); }
  return w;
}

const Sim = { TS, MW, MH, TPS, DT, MAXPOP, GRASS, TREE, GOLD, BERRY, WATER, RES_OF, UD, BD, UK, BK, RNAME, FARM_FOOD, RESEED, GAR, TC_ARROWS, TECH, TK, AGES, MAPS, MAPN, FAITH_T, CASTLE_REQ,
  create, mirror, genMap, mapStyle, enemy, teamsFor, handOver, hasTC, step, cmd, canPlace, snapshot, applySnapshot, save, load, waypoints, STANCES, LEASH, rng32, has, calcStats, techBlock, castleNeeds,
  ust: (w, e) => w.players[e.o].st.u[e.k], bst: (w, e) => w.players[e.o].st.b[e.k], _addUnit: addUnit, _addBld: addBld };
if (typeof module !== 'undefined' && module.exports) module.exports = Sim; else root.Sim = Sim;
})(typeof window !== 'undefined' ? window : globalThis);
