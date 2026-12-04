/* Emberhold people and horses: jointed bodies from lofted shapes, posed every frame. */
const UNITS3 = (() => {
'use strict';
const { GB } = MDL3, { cyl, blob, tbox, prism } = MDL3.helpers;
const WH = [1, 1, 1], gr = k => [k, k, k], lin = MDL3.lin;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const M4 = () => new THREE.Matrix4(), _r = new THREE.Matrix4();
const RZ = a => M4().makeRotationZ(a), RX = a => M4().makeRotationX(a), RY = a => M4().makeRotationY(a), TT = (x, y, z) => M4().makeTranslation(x, y, z);

/* ---------- geometry helpers ---------- */
function tri(g, p0, p1, p2, n0, n1, n2, u0, u1, u2, c0, c1, c2) {
  const fn = cross(sub(p1, p0), sub(p2, p0)), an = [n0[0] + n1[0] + n2[0], n0[1] + n1[1] + n2[1], n0[2] + n1[2] + n2[2]];
  if (dot(fn, an) < 0) { g.vtx(p0, n0, u0, c0); g.vtx(p2, n2, u2, c2); g.vtx(p1, n1, u1, c1); }
  else { g.vtx(p0, n0, u0, c0); g.vtx(p1, n1, u1, c1); g.vtx(p2, n2, u2, c2); }
}
/* Smooth tube through rounded-rectangle rings stacked along y. Ring: { y, hx, hz, x, z, n, c }. */
const GIRTH = 1.09, LIMB = 1.13;
const girth = rings => rings.map(r => Object.assign({}, r, { hx: r.hx * GIRTH, hz: r.hz * GIRTH, x: (r.x || 0) * GIRTH }));
function loft(g, rings, seg, col, caps) {
  seg = seg || 10; const nr = rings.length;
  const pt = (r, j) => { const a = j / seg * 6.2832, c = Math.cos(a), s = Math.sin(a), n = r.n || 2.4; return [(r.x || 0) + Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * r.hx, r.y, (r.z || 0) + Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * r.hz]; };
  const P = rings.map(r => { const a = []; for (let j = 0; j < seg; j++) a.push(pt(r, j)); return a; });
  const C = rings.map((r, i) => r.c || (typeof col === 'function' ? col(i / (nr - 1), r) : col || WH));
  const N = P.map((ring, i) => ring.map((p, j) => {
    const t1 = sub(ring[(j + 1) % seg], ring[(j - 1 + seg) % seg]), t2 = sub(P[Math.min(nr - 1, i + 1)][j], P[Math.max(0, i - 1)][j]);
    let n = nrm(cross(t1, t2)); const rad = [p[0] - (rings[i].x || 0), 0, p[2] - (rings[i].z || 0)];
    if (dot(n, rad) < 0) n = [-n[0], -n[1], -n[2]]; return n;
  }));
  const vA = [0]; for (let i = 1; i < nr; i++) vA.push(vA[i - 1] + Math.hypot(rings[i].y - rings[i - 1].y, (rings[i].hx - rings[i - 1].hx)));
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < seg; j++) {
    const j1 = (j + 1) % seg, uA = j / seg * 3, uB = (j + 1) / seg * 3, va = vA[i] / 3, vb = vA[i + 1] / 3;
    tri(g, P[i][j], P[i + 1][j], P[i + 1][j1], N[i][j], N[i + 1][j], N[i + 1][j1], [uA, va], [uA, vb], [uB, vb], C[i], C[i + 1], C[i + 1]);
    tri(g, P[i][j], P[i + 1][j1], P[i][j1], N[i][j], N[i + 1][j1], N[i][j1], [uA, va], [uB, vb], [uB, va], C[i], C[i + 1], C[i]);
  }
  if (caps) for (const end of caps) {
    const i = end === 'a' ? 0 : nr - 1, o = end === 'a' ? 1 : nr - 2, r = rings[i], n = [0, Math.sign(r.y - rings[o].y) || 1, 0], c = [r.x || 0, r.y, r.z || 0];
    for (let j = 0; j < seg; j++) tri(g, c, P[i][j], P[i][(j + 1) % seg], n, n, n, [.5, .5], [0, 0], [1, 0], C[i], C[i], C[i]);
  }
  return g;
}
/* Limb segment hanging from a joint at the origin down to y = -L, with a ball over the joint. */
function limb(g, L, r0, r1, col, bulge, ball) {
  const b = bulge || 1.06; r0 *= LIMB; r1 *= LIMB;
  loft(g, [{ y: .1, hx: r0 * .96, hz: r0 * .96, n: 2 }, { y: -L * .3, hx: r0 * b, hz: r0 * b * .96, n: 2 }, { y: -L * .72, hx: (r0 + r1) * .5, hz: (r0 + r1) * .48, n: 2 }, { y: -L, hx: r1, hz: r1, n: 2 }], 9, col);
  blob(g, 0, 0, 0, r0 * (ball || 1.03), r0 * (ball || 1.03), r0 * (ball || 1.03), 1, col);
  return g;
}
const along = (g, src, m) => g.append(src, m);

/* ---------- body measurements ---------- */
const FOOT_H = 1.0, SHIN = 5.3, THIGH = 5.1, HIPZ = 1.0, WAIST = 1.6, SH_Y = 4.55, UA = 3.9, FA = 3.45, NECK_Y = 5.55, HEAD_Y = 1.0;
const SHZ = [2.06 * GIRTH, 1.84 * GIRTH];

/* ---------- parts ---------- */
function parts() {
  const P = {}, add = (k, mat, n, fn) => { const g = new GB(); fn(g); P[k] = { geo: g.geo(), mat, n }; };
  const chestRings = f => f
    ? [{ y: -.05, hx: .95, hz: 1.32 }, { y: 1.3, hx: 1.0, hz: 1.42 }, { y: 2.6, hx: 1.28, hz: 1.62, x: .12 }, { y: 3.5, hx: 1.22, hz: 1.78, x: .05 }, { y: 4.45, hx: 1.02, hz: 1.98 }, { y: 5.05, hx: .84, hz: 1.8 }, { y: 5.55, hx: .64, hz: .95 }, { y: 5.85, hx: .55, hz: .58 }]
    : [{ y: -.05, hx: 1.02, hz: 1.5 }, { y: 1.4, hx: 1.1, hz: 1.66 }, { y: 2.8, hx: 1.28, hz: 1.98 }, { y: 3.9, hx: 1.28, hz: 2.22 }, { y: 4.6, hx: 1.12, hz: 2.3 }, { y: 5.15, hx: .9, hz: 2.0 }, { y: 5.6, hx: .7, hz: 1.05 }, { y: 5.9, hx: .58, hz: .62 }];
  const pelvisRings = f => f
    ? [{ y: -1.05, hx: .9, hz: 1.5 }, { y: -.35, hx: 1.18, hz: 1.95 }, { y: .65, hx: 1.12, hz: 1.78 }, { y: 1.65, hx: .96, hz: 1.34 }]
    : [{ y: -1.05, hx: .95, hz: 1.32 }, { y: -.3, hx: 1.18, hz: 1.7 }, { y: .7, hx: 1.14, hz: 1.66 }, { y: 1.65, hx: 1.03, hz: 1.52 }];
  // body
  add('foot', 'plain', 2, g => { g.box(-.75, -1.0, -.55, .65, .1, .55, WH); g.box(.65, -1.0, -.52, 1.95, -.38, .52, gr(.95)); g.box(-.8, -1.02, -.58, 2.0, -.86, .58, gr(.6)); });
  add('shin', 'plain', 2, g => limb(g, SHIN, .66, .44, WH, 1.12));
  add('thigh', 'plain', 2, g => limb(g, THIGH, .98, .7, WH, 1.04, 1.0));
  add('pelvisM', 'plain', 1, g => loft(g, girth(pelvisRings(0)), 12, WH, 'a'));
  add('pelvisF', 'plain', 1, g => loft(g, girth(pelvisRings(1)), 12, WH, 'a'));
  add('chestM', 'plain', 1, g => loft(g, girth(chestRings(0)), 14, WH, 'b'));
  add('chestF', 'plain', 1, g => loft(g, girth(chestRings(1)), 14, WH, 'b'));
  add('chestMail', 'mail', 1, g => loft(g, girth(chestRings(0)), 14, WH, 'b'));
  add('neck', 'plain', 1, g => loft(g, [{ y: -.3, hx: .6, hz: .6, n: 2 }, { y: 1.3, hx: .54, hz: .54, n: 2 }], 8, WH));
  add('head', 'plain', 1, g => {
    blob(g, .1, 1.72, 0, 1.5, 1.8, 1.42, 2, WH); blob(g, .5, .95, 0, 1.08, .92, 1.1, 1, WH);
    g.box(1.42, 1.15, -.22, 1.92, 1.82, .22, gr(.93));
    for (const z of [-1.4, 1.4]) blob(g, -.05, 1.6, z, .3, .45, .24, 0, gr(.88));
    for (const z of [-.46, .46]) blob(g, 1.36, 1.98, z, .17, .17, .17, 0, gr(.12));
    g.box(1.38, 2.24, -.72, 1.56, 2.36, -.22, gr(.45)); g.box(1.38, 2.24, .22, 1.56, 2.36, .72, gr(.45));
  });
  add('uarm', 'plain', 2, g => limb(g, UA, .68, .52, WH, 1.05, 1.12));
  add('uarmMail', 'mail', 2, g => limb(g, UA, .7, .54, WH, 1.05, 1.12));
  add('farm', 'plain', 2, g => limb(g, FA, .53, .42, WH, 1.08));
  add('hand', 'plain', 2, g => { blob(g, .12, -.48, 0, .42, .56, .34, 1, WH); blob(g, .42, -.28, 0, .2, .32, .2, 0, WH); });
  // clothes
  add('tunic', 'plain', 1, g => loft(g, girth([{ y: 1.75, hx: 1.12, hz: 1.6 }, { y: .5, hx: 1.3, hz: 1.86 }, { y: -2.0, hx: 1.62, hz: 2.06 }, { y: -4.3, hx: 1.98, hz: 2.3, c: gr(.82) }]), 12, WH));
  add('tunicMail', 'mail', 1, g => loft(g, girth([{ y: 1.75, hx: 1.12, hz: 1.6 }, { y: .5, hx: 1.3, hz: 1.86 }, { y: -2.0, hx: 1.62, hz: 2.06 }, { y: -4.0, hx: 1.95, hz: 2.26 }]), 12, WH));
  add('dress', 'plain', 1, g => loft(g, girth([{ y: 1.75, hx: 1.0, hz: 1.36 }, { y: .4, hx: 1.24, hz: 1.86 }, { y: -3.0, hx: 1.56, hz: 2.08 }, { y: -7.0, hx: 2.0, hz: 2.38 }, { y: -9.6, hx: 2.32, hz: 2.6, c: gr(.84) }]), 14, WH));
  add('apron', 'plain', 1, g => {
    const rows = [[1.3, 1.08, 1.0], [-1.0, 1.42, 1.25], [-4.5, 1.76, 1.35], [-8.4, 2.25, 1.4]].map(r => [r[0], r[1] * GIRTH, r[2] * GIRTH]);
    for (let i = 0; i < rows.length - 1; i++) { const [y0, x0, w0] = rows[i], [y1, x1, w1] = rows[i + 1]; g.poly([[x0 + .1, y0, w0], [x0 + .1, y0, -w0], [x1 + .1, y1, -w1], [x1 + .1, y1, w1]], WH); }
  });
  add('belt', 'plain', 1, g => { loft(g, girth([{ y: 1.12, hx: 1.16, hz: 1.62 }, { y: 1.88, hx: 1.13, hz: 1.58 }]), 12, WH); g.box(1.12 * GIRTH, 1.18, -.3, 1.32 * GIRTH, 1.82, .3, gr(1.25)); });
  add('cape', 'plain', 1, g => loft(g, girth([{ y: 6.0, hx: .7, hz: .76 }, { y: 5.35, hx: 1.12, hz: 1.66 }, { y: 4.55, hx: 1.4, hz: 2.42 }, { y: 3.85, hx: 1.46, hz: 2.52, c: gr(.8) }]), 14, WH));
  add('surcoat', 'plain', 1, g => {
    loft(g, girth([{ y: 4.95, hx: 1.34, hz: 2.0 }, { y: 3.2, hx: 1.38, hz: 2.06 }, { y: .1, hx: 1.14, hz: 1.64 }, { y: -2.4, hx: 1.46, hz: 1.86 }, { y: -5.3, hx: 1.8, hz: 1.98, c: gr(.82) }]), 12, WH);
    g.box(1.3 * GIRTH, -4.6, -.5, 1.56 * GIRTH, 4.2, .5, gr(1.6)); g.box(1.26 * GIRTH, 1.6, -1.45, 1.52 * GIRTH, 2.6, 1.45, gr(1.6));
  });
  // hair and hats (head frame)
  const hairCap = g => blob(g, -.12, 2.06, 0, 1.64, 1.62, 1.54, 1, WH, .1, 3, d => d[1] > -.05 || d[0] < -.4);
  add('hairShort', 'plain', 1, g => hairCap(g));
  add('hairLong', 'plain', 1, g => { hairCap(g); tbox(g, -1.6, 1.9, .5, 1.42, .66, 1.48, WH, -1.0, 0); });
  add('hairBun', 'plain', 1, g => { hairCap(g); blob(g, -1.5, 2.35, 0, .78, .74, .74, 1, WH); });
  add('beard', 'plain', 1, g => blob(g, .56, .82, 0, 1.06, .96, 1.2, 1, WH, .18, 5, d => d[0] > -.12 && d[1] < .5));
  add('strawHat', 'plain', 1, g => { cyl(g, -.05, 2.42, 0, 1.72, 1.42, 1.32, 12, WH, 32, 't', gr(1.05)); cyl(g, -.05, 2.3, 0, 3.25, 1.72, .5, 16, gr(.9), 32, 'b', gr(.62)); cyl(g, -.05, 2.5, 0, 1.76, 1.74, .32, 12, gr(.55)); });
  add('feltCap', 'plain', 1, g => { blob(g, -.12, 2.32, 0, 1.8, 1.4, 1.72, 1, WH, .08, 2, d => d[1] > -.12); g.box(1.2, 2.2, -1.0, 2.2, 2.4, 1.0, gr(.82)); });
  add('coif', 'plain', 1, g => { blob(g, -.06, 1.9, 0, 1.68, 1.92, 1.6, 1, WH, 0, 0, d => d[1] > -.1 && (d[0] < .35 || d[1] > .62)); });
  add('kerchief', 'plain', 1, g => { blob(g, -.12, 2.1, 0, 1.72, 1.78, 1.64, 1, WH, .06, 4, d => d[0] < .42 && d[1] > -.45); tbox(g, -.4, 1.6, .2, 1.0, .25, 1.3, gr(.88), -1.55, 0); });
  add('hood', 'plain', 1, g => { blob(g, -.22, 1.82, 0, 1.88, 2.08, 1.78, 1, WH, .08, 6, d => d[0] < .55); loft(g, [{ y: .55, hx: 1.25, hz: 1.4 }, { y: -.5, hx: 1.55, hz: 2.2 }, { y: -1.4, hx: 1.62, hz: 2.5, c: gr(.82) }], 12, WH); tbox(g, 2.4, 3.6, .55, .5, .2, .2, gr(.9), -1.85, 0); });
  add('kettle', 'metal', 1, g => { blob(g, -.05, 2.25, 0, 1.78, 1.5, 1.74, 1, WH, 0, 0, d => d[1] > -.05); cyl(g, -.05, 1.98, 0, 2.95, 1.8, .55, 16, gr(.9), 32, 'b', gr(.55)); });
  add('nasal', 'metal', 1, g => { cyl(g, 0, 2.15, 0, 1.78, 0, 2.55, 12, WH); cyl(g, 0, 1.85, 0, 1.82, 1.8, .45, 12, gr(.82), 32, ''); g.box(1.62, .85, -.14, 1.9, 2.25, .14, gr(.9)); });
  add('mailCoif', 'mail', 1, g => { blob(g, -.1, 1.82, 0, 1.76, 2.02, 1.68, 1, WH, 0, 0, d => d[0] < .5 || d[1] > .62); loft(g, [{ y: .55, hx: 1.2, hz: 1.32 }, { y: -.6, hx: 1.52, hz: 2.15 }, { y: -1.6, hx: 1.6, hz: 2.45 }], 12, WH); });
  add('knightHelm', 'metal', 1, g => { blob(g, 0, 1.98, 0, 1.84, 2.1, 1.74, 1, WH, 0, 0, d => d[0] < .4 || d[1] > .45); g.box(.4, .55, 1.2, 1.5, 1.7, 1.55, gr(.88)); g.box(.4, .55, -1.55, 1.5, 1.7, -1.2, gr(.88)); g.box(-.6, 3.6, -.16, 1.2, 4.15, .16, gr(1.1)); g.box(1.55, 2.2, -1.1, 1.85, 2.45, 1.1, gr(.8)); });
  add('tonsure', 'plain', 1, g => blob(g, -.2, 1.86, 0, 1.6, 1.4, 1.52, 1, WH, .12, 7, d => d[1] < .42 && d[1] > -.32 && d[0] < .42));
  add('cowl', 'plain', 1, g => { loft(g, girth([{ y: 6.05, hx: .78, hz: .84 }, { y: 5.55, hx: 1.3, hz: 1.86 }, { y: 4.85, hx: 1.52, hz: 2.36 }, { y: 4.2, hx: 1.42, hz: 2.2, c: gr(.78) }]), 14, WH); blob(g, -1.25, 5.6, 0, .8, .95, 1.2, 1, gr(.86), .1, 3); });
  add('plume', 'plain', 1, g => { const t = new GB(); blob(t, 0, 0, 0, .75, 1.9, .5, 1, WH, .2, 3); along(g, t, TT(-.9, 4.7, 0).multiply(RZ(.55))); });
  // gear (item space: grip at the origin, pointing +x)
  add('shieldR', 'plain', 1, g => { const t = new GB(); cyl(t, 0, 0, 0, 3.6, 3.6, .55, 16, gr(.5), 32, 'tb', WH); blob(t, 0, .75, 0, .9, .45, .9, 1, gr(.6)); cyl(t, 0, .5, 0, 3.7, 3.6, .12, 16, gr(.45)); along(g, t, RX(-Math.PI / 2)); });
  add('shieldK', 'plain', 1, g => { prism(g, [[-2.9, 3.9], [2.9, 3.9], [3.15, 1.0], [2.1, -2.6], [0, -6.4], [-2.1, -2.6], [-3.15, 1.0]], -.3, .3, WH, gr(.55), gr(.5)); g.box(-.6, -5, -.42, .6, 3.7, -.3, gr(1.7)); g.box(-2.7, .3, -.42, 2.7, 1.5, -.3, gr(1.7)); });
  add('spear', 'metal', 1, g => { const t = new GB(); cyl(t, 0, -8, 0, .3, .3, 24, 5, lin(0x6e4c2c)); cyl(t, 0, 16, 0, .8, 0, 3.6, 5, gr(1.15)); cyl(t, 0, 15.6, 0, .45, .45, .6, 5, gr(.6)); along(g, t, RZ(-Math.PI / 2)); });
  add('sword', 'metal', 1, g => { const t = new GB(); cyl(t, 0, -1.4, 0, .34, .34, 1.8, 5, lin(0x3b2a1c)); t.box(-.26, .3, -1.7, .26, .82, 1.7, gr(.75)); t.box(-.48, .82, -.13, .48, 9.2, .13, gr(1.3)); blob(t, 0, -1.7, 0, .52, .52, .52, 0, gr(.8)); along(g, t, RZ(-Math.PI / 2)); });
  add('bow', 'plain', 1, g => {
    const R0 = 8.2, br = lin(0x6b4423), n = 8;
    for (let i = 0; i < n; i++) { const a0 = -1.05 + i * 2.1 / n, a1 = a0 + 2.1 / n, p0 = [R0 * Math.sin(a0), R0 * (1 - Math.cos(a0))], p1 = [R0 * Math.sin(a1), R0 * (1 - Math.cos(a1))], L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), b = new GB(); b.box(-L / 2 - .1, -.3, -.3, L / 2 + .1, .3, .3, br); along(g, b, TT((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 0).multiply(RZ(Math.atan2(p1[1] - p0[1], p1[0] - p0[0])))); }
    const ty = R0 * (1 - Math.cos(1.05)), tx = R0 * Math.sin(1.05); g.box(-tx, ty - .07, -.07, tx, ty + .07, .07, gr(1.1));
  });
  add('arrowN', 'plain', 1, g => { cyl(g, 0, 0, 0, .18, .18, 9, 4, lin(0x8a6a40)); cyl(g, 0, 9, 0, .45, 0, 1.4, 4, gr(.7)); g.box(-.6, .2, -.05, .6, 2.0, .05, lin(0xe8e0cc)); });
  add('quiver', 'plain', 1, g => { cyl(g, 0, 0, 0, 1.1, 1.2, 6.6, 7, lin(0x6b4423), 32, 'b'); for (let i = 0; i < 5; i++) g.box(-.7 + (i % 3) * .6, 6.6, -.5 + (i >> 1) * .45, -.35 + (i % 3) * .6, 8.2, -.25 + (i >> 1) * .45, lin(0xe8e0cc)); });
  add('pike', 'metal', 1, g => { const t = new GB(); cyl(t, 0, -12, 0, .3, .3, 36, 5, lin(0x6e4c2c)); cyl(t, 0, 24, 0, .75, 0, 5.2, 5, gr(1.15)); cyl(t, 0, 23.4, 0, .5, .5, .8, 5, gr(.6)); along(g, t, RZ(-Math.PI / 2)); });
  add('longsword', 'metal', 1, g => { const t = new GB(); cyl(t, 0, -2.6, 0, .34, .34, 3, 5, lin(0x3b2a1c)); t.box(-.26, .3, -2.0, .26, .82, 2.0, gr(.75)); t.box(-.46, .82, -.13, .46, 12.6, .13, gr(1.3)); blob(t, 0, -2.9, 0, .55, .55, .55, 0, gr(.8)); along(g, t, RZ(-Math.PI / 2)); });
  add('xbow', 'plain', 1, g => {
    g.box(-5.2, -.55, -.42, 4.4, .45, .42, lin(0x6b4423)); g.box(-6.4, -1.6, -.5, -4.6, .3, .5, lin(0x5a381c)); g.box(-1.4, -1.2, -.2, -.4, -.5, .2, gr(.35));
    for (const s2 of [-1, 1]) { const b = new GB(); b.box(-.25, -.25, 0, .25, .25, 4.6, gr(.55)); along(g, b, TT(4.0, 0, 0).multiply(RY(s2 > 0 ? -.32 : Math.PI + .32))); }
    g.box(1.2, .38, -3.9, 1.35, .52, 3.9, gr(1.1)); g.box(-1.6, .45, -.08, 4.6, .65, .08, lin(0xd8d0bc));
  });
  add('staff', 'plain', 1, g => {
    const t = new GB(), wd = lin(0x7a5532); cyl(t, 0, -10, 0, .36, .32, 25, 6, wd);
    for (let i = 0; i < 6; i++) { const a0 = i / 6 * Math.PI * 1.1, a1 = (i + 1) / 6 * Math.PI * 1.1, r = 1.7, p0 = [r - r * Math.cos(a0), 15 + r * Math.sin(a0)], p1 = [r - r * Math.cos(a1), 15 + r * Math.sin(a1)], L2 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), b = new GB(); b.box(-.32, -L2 / 2 - .05, -.32, .32, L2 / 2 + .05, .32, wd); along(t, b, TT((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 0).multiply(RZ(-Math.atan2(p1[0] - p0[0], p1[1] - p0[1])))); }
    along(g, t, RZ(-Math.PI / 2));
  });
  add('axe', 'metal', 1, g => { const t = new GB(); cyl(t, 0, -1.5, 0, .3, .3, 10.5, 5, lin(0x6e4c2c)); along(g, t, RZ(-Math.PI / 2)); g.box(7.2, -2.8, -.26, 9.3, .35, .26, gr(1.1)); });
  add('pick', 'metal', 1, g => { const t = new GB(); cyl(t, 0, -1.5, 0, .3, .3, 10.5, 5, lin(0x6e4c2c)); along(g, t, RZ(-Math.PI / 2)); g.box(8.2, -3.5, -.32, 9.2, 3.5, .32, gr(1)); });
  add('hammer', 'metal', 1, g => { const t = new GB(); cyl(t, 0, -1, 0, .3, .3, 8.4, 5, lin(0x6e4c2c)); along(g, t, RZ(-Math.PI / 2)); g.box(6.4, -1.2, -1.1, 9.4, 1.2, 1.1, gr(.85)); });
  add('hoe', 'metal', 1, g => { const t = new GB(); cyl(t, 0, -4, 0, .28, .28, 15, 5, lin(0x6e4c2c)); along(g, t, RZ(-Math.PI / 2)); g.box(10.2, -3, -1.1, 11.3, 0, 1.1, gr(1)); });
  add('basket', 'plain', 1, g => { cyl(g, 0, -2.8, 0, 1.6, 2.1, 2.5, 8, lin(0xa47c46), 32, 'b'); blob(g, 0, -.4, 0, 1.7, .8, 1.7, 1, lin(0xb3263c)); });
  add('carryLogs', 'plain', 1, g => { const t = new GB(); for (const [y, z] of [[0, 0], [1.6, .3], [.6, 1.5]]) cyl(t, y, -4.6, z, .9, .9, 9.2, 7, lin(0x7a5232), 16, 'tb', lin(0xd1aa72)); along(g, t, RZ(-Math.PI / 2)); });
  add('carrySack', 'plain', 1, g => { blob(g, 0, 0, 0, 1.6, 2.3, 1.9, 1, WH, .2, 3); blob(g, .2, 2.2, 0, .7, .5, .7, 0, gr(.8)); });
  add('carryBasket', 'plain', 1, g => { cyl(g, 0, -1.6, 0, 1.7, 2.2, 3.0, 9, lin(0xa47c46), 32, 'b'); blob(g, 0, 1.3, 0, 1.9, .9, 1.9, 1, lin(0xb3263c)); });
  add('bones', 'plain', 1, g => {
    const C0 = lin(0xe9e0c8), C1 = lin(0xc9bea2);
    blob(g, 9.6, 1.0, 0, 1.25, 1.05, 1.1, 1, C0); blob(g, 10.6, .7, 0, .7, .5, .75, 0, C1);
    for (let i = 0; i < 6; i++) { const x = 6.5 - i * .9; for (const s of [-1, 1]) { const b = new GB(); cyl(b, 0, 0, 0, .16, .14, 2.3, 4, C0); along(g, b, TT(x, .55, s * .2).multiply(RX(s * 1.25))); } }
    for (let i = 0; i < 9; i++) blob(g, 7.4 - i * .75, .35, 0, .32, .26, .3, 0, C1);
    blob(g, 1.8, .45, 0, 1.0, .45, 1.25, 0, C0);
    for (const s of [-1, 1]) { const a = new GB(); cyl(a, 0, 0, 0, .2, .18, 4.6, 4, C0); along(g, a, TT(1.2, .3, s * .9).multiply(RZ(Math.PI / 2 + .12)).multiply(RX(s * .1))); const b = new GB(); cyl(b, 0, 0, 0, .18, .16, 4.4, 4, C1); along(g, b, TT(-3.3, .3, s * 1.2).multiply(RZ(Math.PI / 2 + .05))); const c = new GB(); cyl(c, 0, 0, 0, .17, .15, 3.6, 4, C0); along(g, c, TT(6.7, .3, s * 2.6).multiply(RZ(-Math.PI / 2 + .3)).multiply(RX(s * .9))); }
  });
  add('horseBones', 'plain', 1, g => {
    const C0 = lin(0xe9e0c8), C1 = lin(0xc9bea2);
    const sk = new GB(); blob(sk, 0, 0, 0, 3.0, 1.2, 1.2, 1, C0); along(g, sk, TT(14, 1.1, 0).multiply(RY(.2)));
    for (let i = 0; i < 9; i++) { const x = 6 - i * 1.25; for (const s of [-1, 1]) { const b = new GB(); cyl(b, 0, 0, 0, .25, .2, 4.2, 4, C0); along(g, b, TT(x, .8, s * .3).multiply(RX(s * 1.3))); } }
    for (let i = 0; i < 14; i++) blob(g, 9 - i * 1.25, .45, 0, .45, .35, .4, 0, C1);
    blob(g, -8.5, .7, 0, 1.6, .7, 1.8, 0, C0);
    for (const [x, z, a] of [[3, 3.4, .4], [1, -3.6, -.3], [-9, 3.2, .2], [-11, -3.0, -.5]]) { const b = new GB(); cyl(b, 0, 0, 0, .3, .26, 8, 4, C1); along(g, b, TT(x, .35, z).multiply(RY(a)).multiply(RZ(Math.PI / 2))); }
  });
  // horse (frame at ground under the barrel, facing +x)
  add('hBody', 'plain', 1, g => {
    const t = new GB();
    loft(t, [{ y: -9.6, hx: 2.1, hz: 1.9, x: -.4, c: gr(.88) }, { y: -8.6, hx: 3.6, hz: 3.25, x: -.5 }, { y: -6.0, hx: 4.0, hz: 3.55, x: -.2 }, { y: -2.0, hx: 4.15, hz: 3.65 }, { y: 2.5, hx: 4.0, hz: 3.4, x: .3 }, { y: 6.2, hx: 3.9, hz: 3.0, x: -.4 }, { y: 8.4, hx: 3.1, hz: 2.4, x: -.8 }, { y: 9.4, hx: 1.6, hz: 1.4, x: -.9 }], 14, WH);
    along(g, t, TT(0, 13.1, 0).multiply(RZ(-Math.PI / 2)));
  });
  add('hNeck', 'plain', 1, g => { loft(g, [{ y: -.6, hx: 2.6, hz: 2.1, x: -.4 }, { y: 2.2, hx: 2.1, hz: 1.7, x: .5 }, { y: 5.2, hx: 1.7, hz: 1.35, x: 1.2 }, { y: 7.6, hx: 1.45, hz: 1.15, x: 1.6 }], 12, WH); });
  add('hMane', 'plain', 1, g => { loft(g, [{ y: -.2, hx: .5, hz: .45, x: -2.6 }, { y: 2.6, hx: .55, hz: .5, x: -1.7 }, { y: 5.6, hx: .5, hz: .45, x: -.6 }, { y: 8.4, hx: .45, hz: .4, x: .0 }], 6, WH); });
  add('hHead', 'plain', 1, g => {
    const t = new GB();
    loft(t, [{ y: 0, hx: 1.45, hz: 1.3 }, { y: 2.2, hx: 1.35, hz: 1.12 }, { y: 4.4, hx: 1.05, hz: .9 }, { y: 5.6, hx: .95, hz: .82, c: gr(.75) }, { y: 6.2, hx: .7, hz: .66, c: gr(.62) }], 10, WH, 'b');
    along(g, t, RZ(-Math.PI / 2 - .95));
    for (const z of [-.65, .65]) { const e = new GB(); cyl(e, 0, 0, 0, .38, 0, 1.6, 4, gr(.85)); along(g, e, TT(-.6, 1.1, z).multiply(RZ(.3)).multiply(RX(z > 0 ? -.25 : .25))); blob(g, .9, .55, z * 1.75, .22, .22, .16, 0, gr(.1)); }
    g.box(-.2, -1.2, -1.36, .2, .9, 1.36, gr(.32)); g.box(1.5, -2.2, -1.0, 1.75, -1.0, 1.0, gr(.3));
  });
  add('hUpper', 'plain', 4, g => limb(g, 4.6, 1.05, .62, WH, 1.08, 1.0));
  add('hThigh', 'plain', 2, g => limb(g, 5.2, 1.45, .7, WH, 1.05, 1.0));
  add('hLower', 'plain', 4, g => { limb(g, 4.4, .55, .46, WH, 1.0, 1.15); blob(g, 0, -4.4, 0, .62, .6, .6, 0, gr(.9)); cyl(g, .25, -5.9, 0, .72, .6, 1.25, 8, gr(.2), 32, 'b'); });
  add('hTail', 'plain', 1, g => loft(g, [{ y: .4, hx: .55, hz: .5 }, { y: -1.8, hx: .85, hz: .7 }, { y: -5.5, hx: 1.05, hz: .8 }, { y: -8.6, hx: .45, hz: .4 }], 7, WH, 'b'));
  add('hCapar', 'plain', 1, g => {
    const side = s => { const t = new GB(), q = [[-7.6, 9.0, 0], [7.4, 9.0, 0], [7.8, 15.8, 0], [-8.0, 15.8, 0]]; t.poly(s > 0 ? q : q.slice().reverse(), WH); return t; };
    for (const s of [-1, 1]) { const t = side(s); along(g, t, TT(0, 0, s * 3.75).multiply(RX(s * -.12))); g.box(-7.6, 9.0, s * 3.9 - .12, 7.4, 9.9, s * 3.9 + .12, gr(1.55)); }
    g.box(-5.2, 16.9, -3.4, 4.0, 17.4, 3.4, gr(.95)); g.box(7.1, 10.5, -3.1, 8.2, 14.6, 3.1, gr(.9));
  });
  add('hSaddle', 'plain', 1, g => { g.box(-3.0, 17.0, -2.6, 2.6, 18.1, 2.6, lin(0x5a3a22)); g.box(1.8, 17.4, -1.5, 3.1, 19.3, 1.5, lin(0x4a2e1a)); g.box(-3.4, 17.4, -1.6, -2.4, 18.8, 1.6, lin(0x4a2e1a)); for (const s of [-1, 1]) g.box(-.3, 12.0, s * 3.85 - .1, .3, 17.2, s * 3.85 + .1, lin(0x3a2616)); });
  return P;
}

/* ---------- looks ---------- */
const col = h => new THREE.Color(h), cols = a => a.map(col);
const SKIN = cols([0xf1c9a5, 0xe2b48c, 0xc99068, 0xa06c48, 0x7a523a]);
const HAIR = cols([0x2b1d14, 0x4a3020, 0x6e4524, 0x9c6a32, 0xc8a060, 0x1c1714, 0x7f2f1a, 0x8d877e]);
const TUNIC = cols([0xcbbb94, 0x7b4a2b, 0xa47d3c, 0x6a6a3c, 0x8a8377, 0x553d29, 0x7c8461, 0x9b6a45]);
const TROUSER = cols([0x5a4633, 0x6d665c, 0x3f352b, 0x84704f, 0x4d4a3e]);
const DRESS = cols([0xcfc09b, 0x7e4c30, 0x5f6a3d, 0x7a756b, 0x8f4b37, 0x9d7b3e, 0x6b5a44]);
const APRON = cols([0xe2d8bd, 0xcdbf9d, 0xd8cfb4]);
const FELT = cols([0x5a4430, 0x6b6a58, 0x4c5a3a, 0x7a5236]), KERCH = cols([0xd9cfb3, 0xa8813e, 0x7d4a2e, 0x8a8a78]), HOODC = cols([0x5b4532, 0x55603c, 0x6f6a5e, 0x7d5a3a]);
const C = { straw: col(0xd6bb76), coif: col(0xd9cfb6), shoe: col(0x3a2a1d), leather: col(0x5e3e24), metal: col(0xd2d7dd), mail: col(0xb4b9c0), gambeson: col(0xb59a6a), quilt: col(0x9d8456), archer: col(0x5c6a3c), archerLeg: col(0x4f4636), hose: col(0x5d5244), white: col(1, 1, 1), sackW: col(0xcdb38a), sackG: col(0xe8c25a) };
const COAT = cols([0x6b3f22, 0x8a4f26, 0x2e241d, 0xbdb5a8, 0xa08250]), MANE = cols([0x221812, 0x5a2e14, 0x151110, 0xd8d2c8, 0x4a3a22]), ROBE = cols([0x6e4a2a, 0x5c4630, 0x7b5b36, 0x6a5a48]);
function lookFor(e) {
  const r = Sim.rng32(Math.imul(e.id + 7, 2654435761) ^ (e.o * 977)), pick = a => a[(r() * a.length) | 0];
  const L = { f: false, skin: pick(SKIN), hairC: pick(HAIR), hair: 'hairShort', beard: false, hat: null, hatC: C.white, scale: 1.05, sleeveSkin: false };
  if (e.k === 'vil') {
    L.f = r() < .5;
    if (L.f) { L.scale = 1.0; L.dress = pick(DRESS); L.apron = r() < .7 ? pick(APRON) : null; L.hair = pick(['hairLong', 'hairBun', 'hairLong', 'hairShort']); L.hat = pick([null, 'kerchief', 'coif', 'kerchief', null, 'strawHat']); }
    else { L.tunic = pick(TUNIC); L.leg = pick(TROUSER); L.hair = pick(['hairShort', 'hairShort', null]); L.beard = r() < .45; L.hat = pick([null, 'strawHat', 'feltCap', 'hood', 'coif', null, 'feltCap']); L.sleeveSkin = r() < .3; }
    L.hatC = L.hat === 'strawHat' ? C.straw : L.hat === 'coif' ? C.coif : L.hat === 'kerchief' ? pick(KERCH) : L.hat === 'hood' ? pick(HOODC) : pick(FELT);
    if (L.hairC === HAIR[7] && r() < .6) L.hairC = HAIR[1];
  } else if (e.k === 'monk') { L.dress = pick(ROBE); L.hair = 'tonsure'; L.beard = r() < .45; if (L.hairC === HAIR[5]) L.hairC = HAIR[1]; L.scale = 1.03; }
  else { L.beard = r() < .5; L.hair = 'hairShort'; }
  return L;
}

/* ---------- pose ---------- */
const P = { pY: 0, px: 0, pz: 0, pP: 0, pR: 0, pYaw: 0, sP: 0, sYaw: 0, sR: 0, hP: 0, hYaw: 0, seated: false, lift: 0, legs: [{}, {}], arms: [{}, {}], hands: [null, null], back: null };
function rest() {
  P.px = P.pz = P.pP = P.pR = P.pYaw = 0; P.sP = .03; P.sYaw = P.sR = 0; P.hP = 0; P.hYaw = 0; P.seated = false; P.lift = 0; P.pY = 0;
  for (const l of P.legs) { l.p = 0; l.a = .03; l.k = .06; l.f = null; }
  for (const a of P.arms) { a.p = .06; a.a = .08; a.y = 0; a.e = .18; a.w = 0; }
  P.hands[0] = P.hands[1] = null; P.back = null;
}
const frac = x => x - Math.floor(x), sm = x => x * x * (3 - 2 * x);
function strike(u, hi, lo) { if (u < .58) { const k = u / .58; return lo + (hi - lo) * (1 - (1 - k) * (1 - k)); } if (u < .7) return hi - (hi - lo) * sm((u - .58) / .12); return lo; }
function walk(ph, amp, armAmp) {
  for (let i = 0; i < 2; i++) { const q = ph + i * Math.PI, l = P.legs[i]; l.p = amp * Math.sin(q); l.k = .1 + 1.05 * Math.pow(Math.max(0, Math.cos(q + .6)), 1.5); }
  const s = Math.sin(ph);
  P.arms[0].p = -armAmp * s + .04; P.arms[1].p = armAmp * s + .04; P.arms[0].e = .22 + Math.max(0, -s) * .35; P.arms[1].e = .22 + Math.max(0, s) * .35;
  P.pYaw = -.1 * s; P.sYaw = .13 * s; P.pR = .03 * Math.cos(ph * 2); P.sP = .07;
}
function idle(t, id) {
  const k = t * .5 + id * 1.7; P.pz = .16 * Math.sin(k); P.pR = -.025 * Math.sin(k); P.legs[0].k = .06 + .06 * Math.max(0, Math.sin(k)); P.legs[1].k = .06 + .06 * Math.max(0, -Math.sin(k));
  P.sP = .03 + .012 * Math.sin(t * 1.8 + id); P.hYaw = .45 * Math.sin(t * .37 + id) * Math.max(0, Math.sin(t * .21 + id * 2.3)); P.hP = .05 * Math.sin(t * .29 + id);
}
const stance = () => { P.legs[0].a = .2; P.legs[1].a = .2; P.legs[0].p = .22; P.legs[1].p = -.18; P.legs[0].k = P.legs[1].k = .3; };

/* ---------- emit ---------- */
const Pm = M4(), Cm = M4(), Hm = M4(), A = M4(), K = M4(), F = M4(), S = M4(), E = M4(), Hd = M4(), I = M4(), tmp = M4(), rootS = M4();
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _q2 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
const tr = (m, x, y, z) => m.multiply(tmp.makeTranslation(x, y, z)), rx = (m, a) => m.multiply(tmp.makeRotationX(a)), ry = (m, a) => m.multiply(tmp.makeRotationY(a)), rz = (m, a) => m.multiply(tmp.makeRotationZ(a));
function legLow(l) { const kneeY = -THIGH * Math.cos(l.p) * Math.cos(l.a), ankY = kneeY - SHIN * Math.cos(l.p - l.k) * Math.cos(l.a); return Math.min(kneeY - .66, ankY - FOOT_H); }
function emitHuman(ps, root, L, c, fade) {
  const put = (k, m, cl) => ps.put(k, m, cl, fade);
  const py = P.seated ? P.pY : -Math.min(legLow(P.legs[0]), legLow(P.legs[1])) + P.lift;
  Pm.copy(root); if (L.scale !== 1) Pm.scale(_s.set(L.scale, L.scale, L.scale));
  tr(Pm, P.px, py, P.pz); ry(Pm, P.pYaw); rx(Pm, P.pR); rz(Pm, -P.pP);
  const dress = !!L.dress;
  put(L.f ? 'pelvisF' : 'pelvisM', Pm, dress ? L.dress : c.leg);
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, l = P.legs[i];
    A.copy(Pm); tr(A, 0, 0, s * HIPZ); rx(A, -s * l.a); rz(A, l.p);
    K.copy(A); tr(K, 0, -THIGH, 0); rz(K, -l.k);
    F.copy(K); tr(F, 0, -SHIN, 0); rz(F, l.f == null ? -(l.p - l.k) * .85 : l.f);
    if (!dress) { put('thigh', A, c.leg); put('shin', K, c.shin || c.leg); }
    put('foot', F, C.shoe);
  }
  if (dress) { tmp.makeRotationZ(-P.legs[0].p * .12 + P.legs[1].p * .12); A.copy(Pm).multiply(tmp); put('dress', A, L.dress); if (L.apron) put('apron', A, L.apron); }
  if (c.skirt) put(c.skirtMail ? 'tunicMail' : 'tunic', Pm, c.skirt);
  if (c.belt) put('belt', Pm, c.belt);
  Cm.copy(Pm); tr(Cm, 0, WAIST, 0); ry(Cm, P.sYaw); rx(Cm, P.sR); rz(Cm, -P.sP);
  put(c.mail ? 'chestMail' : (L.f ? 'chestF' : 'chestM'), Cm, c.chest);
  if (c.surcoat) put('surcoat', Cm, c.surcoat);
  if (c.cape) put('cape', Cm, c.cape);
  if (c.cowl) put('cowl', Cm, c.cowl);
  if (c.quiver) { A.copy(Cm); tr(A, -1.5, 1.2, -.9); rx(A, -.35); rz(A, -.25); put('quiver', A); }
  if (P.back) { A.copy(Cm); tr(A, P.back.x, P.back.y, P.back.z); if (P.back.r) rz(A, P.back.r); put(P.back.k, A, P.back.c); }
  Hm.copy(Cm); tr(Hm, 0, NECK_Y, 0); put('neck', Hm, L.skin);
  tr(Hm, 0, HEAD_Y, 0); ry(Hm, P.hYaw); rz(Hm, -P.hP);
  put('head', Hm, L.skin);
  if (c.helm !== 'mailCoif' && L.hair && !(c.helm && c.helm !== 'hood' && L.hair !== 'hairLong')) put(L.hair, Hm, L.hairC);
  if (L.beard && c.helm !== 'mailCoif') put('beard', Hm, L.hairC);
  if (c.coif) put('mailCoif', Hm, C.mail);
  if (c.helm) put(c.helm, Hm, c.helmC || C.white); else if (L.hat) put(L.hat, Hm, L.hatC);
  if (c.plume) put('plume', Hm, c.plume);
  const shz = SHZ[L.f ? 1 : 0];
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, a = P.arms[i];
    S.copy(Cm); tr(S, 0, SH_Y, s * shz); ry(S, a.y); rx(S, -s * a.a); rz(S, a.p);
    put(c.mail ? 'uarmMail' : 'uarm', S, c.sleeve);
    E.copy(S); tr(E, 0, -UA, 0); rz(E, a.e); put('farm', E, c.fore || c.sleeve);
    Hd.copy(E); tr(Hd, 0, -FA, 0); rz(Hd, a.w); put('hand', Hd, c.glove || L.skin);
    const h = P.hands[i];
    if (h) {
      if (h.up != null) { Hd.decompose(_p, _q, _s); rootS.copy(root); rootS.decompose(_s, _q2, _s); I.compose(_p, _q2, ONE); tr(I, h.dx || 0, h.dy || 0, h.dz || 0); ry(I, h.yaw || 0); rz(I, h.up); if (h.roll) rx(I, h.roll); }
      else { I.copy(Hd); tr(I, .2, -.62, 0); rz(I, h.rot || 0); if (h.roll) rx(I, h.roll); }
      put(h.k, I, h.c);
    }
    if (i === 0 && c.shield) { I.copy(E); tr(I, .25, -1.9, -.8); ry(I, c.shield === 'shieldR' ? -.25 : -.15); put(c.shield, I, c.shieldC); }
  }
}

/* ---------- horse ---------- */
const H0 = M4(), HN = M4(), HL = M4(), HK = M4(), RS = M4();
const LEGS = [{ x: 6.6, z: -1.75, f: 1 }, { x: 6.6, z: 1.75, f: 1 }, { x: -6.7, z: -1.85, f: 0 }, { x: -6.7, z: 1.85, f: 0 }];
function emitHorse(ps, root, coat, mane, pc, gait, ph, t, id, fade) {
  const put = (k, m, cl) => ps.put(k, m, cl, fade);
  const off = gait === 2 ? [1.7, 2.3, 0, .7] : gait === 1 ? [0, Math.PI, Math.PI, 0] : [Math.PI / 2, Math.PI * 1.5, 0, Math.PI];
  const amp = gait === 2 ? .62 : gait === 1 ? .45 : gait ? .3 : 0, bob = gait === 2 ? .7 * Math.sin(ph * 2 + .6) : gait === 1 ? .35 * Math.abs(Math.sin(ph)) : 0;
  const pitch = gait === 2 ? .05 * Math.sin(ph + 1.2) : 0;
  H0.copy(root); tr(H0, 0, bob, 0); rz(H0, pitch);
  put('hBody', H0, coat);
  const graze = gait ? 0 : Math.max(0, Math.sin(t * .23 + id * 1.3) * 2.2 - 1.2), headDown = Math.min(1, graze);
  for (let i = 0; i < 4; i++) {
    const L = LEGS[i], q = ph + off[i], sw = gait ? Math.sin(q) : 0, lift = gait ? Math.max(0, Math.cos(q + .4)) : 0;
    HL.copy(H0); tr(HL, L.x, L.f ? 10.6 : 11.8, L.z);
    if (L.f) { rz(HL, amp * sw - .02); put('hUpper', HL, coat); HK.copy(HL); tr(HK, 0, -4.6, 0); rz(HK, -(gait ? .15 + 1.25 * lift * amp / .62 : .04)); }
    else { rz(HL, amp * .8 * sw - .32); put('hThigh', HL, coat); HK.copy(HL); tr(HK, 0, -5.2, 0); rz(HK, .42 + (gait ? .7 * lift * amp / .62 : 0)); }
    put('hLower', HK, coat);
  }
  const nod = gait ? .07 * Math.sin(ph * 2 + .3) : .03 * Math.sin(t * 1.3 + id);
  HN.copy(H0); tr(HN, 7.6, 14.2, 0); rz(HN, -.62 + nod - headDown * 1.0); put('hNeck', HN, coat); put('hMane', HN, mane);
  tr(HN, 1.6, 7.4, 0); rz(HN, .25 - nod * .5 + headDown * .25); put('hHead', HN, coat);
  A.copy(H0); tr(A, -9.6, 14.2, 0); rz(A, -.25 + (gait ? .25 + .1 * Math.sin(ph * 2) : .05 * Math.sin(t * 2.1 + id))); rx(A, gait ? 0 : .18 * Math.sin(t * 1.7 + id * 3)); put('hTail', A, mane);
  if (pc) put('hCapar', H0, pc);
  put('hSaddle', H0);
  RS.copy(H0); tr(RS, -.4, 18.0, 0); return RS;
}

/* ---------- units ---------- */
const TEAMDIM = [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()];
const CL = { leg: null, shin: null, chest: null, sleeve: null, fore: null, glove: null, skirt: null, skirtMail: false, belt: null, surcoat: null, cape: null, cowl: null, helm: null, helmC: null, coif: false, plume: null, shield: null, shieldC: null, mail: false, quiver: false };
function clothes() { for (const k in CL) CL[k] = null; CL.skirtMail = CL.coif = CL.mail = CL.quiver = false; return CL; }
const hand = (k, rot, roll) => ({ k, rot, roll }), handUp = (k, up, yaw, dx, dy, dz) => ({ k, up, yaw, dx, dy, dz });
const H_SPEAR_UP = handUp('spear', Math.PI / 2, 0, 0, -3.4, 0), H_SPEAR_FWD = handUp('spear', -.08, 0, -6, 0, 0), H_SPEAR_SH = handUp('spear', .55, 0, -4, -2, 0);
const H_PIKE_UP = handUp('pike', Math.PI / 2, 0, 0, -3.4, 0), H_PIKE_SH = handUp('pike', .62, 0, -6, -2, 0), H_STAFF = handUp('staff', Math.PI / 2, 0, 0, -2.6, 0);
const UPB = { spear: 11, sword: 12, archer: 13 };   // tech bits of the unit-line upgrades (Pikeman, Long Swordsman, Crossbowman)
/* Draw one unit. s: render state { t, walk, look }; dead: { fall, fade } or null; ctx: { farm, pc } */
function draw(ps, e, x, z, rot, s, dead, ctx) {
  const k = e.k, act = dead ? 0 : (e.act || 0), moving = act === 1, t = s.t, id = e.id || 0, pc = ctx.pc, fade = dead ? dead.fade : 1;
  const L = s.look || (s.look = lookFor(e)), upg = UPB[k] != null && ((ctx.up || 0) >> UPB[k] & 1) === 1;
  rest(); const c = clothes();
  const root = ROOT.makeTranslation(x, .3, z); ry(root, rot);
  if (dead) { const back = id & 1, a = dead.fall * Math.PI / 2 * (back ? 1 : -1); tr(root, 0, dead.fall * 1.25, 0); rz(root, a); }
  if (k === 'cav') {
    const gait = dead ? 0 : moving ? 2 : 0, coat = COAT[id % COAT.length], mane = MANE[id % COAT.length];
    let hr = root;
    if (dead) { H.copy(ROOT.makeTranslation(x, .3, z)); ry(H, rot); tr(H, 0, dead.fall * 3.2, 0); rx(H, dead.fall * 1.45); hr = H; }
    const saddle = emitHorse(ps, hr, coat, mane, pc, gait, s.walk, t, id, fade);
    P.seated = true; P.pY = 0;
    for (let i = 0; i < 2; i++) { const l = P.legs[i]; l.p = 1.2; l.a = .55; l.k = 1.5; l.f = -.1; }
    c.leg = C.mail; c.shin = C.leather; c.chest = C.mail; c.mail = true; c.sleeve = C.mail; c.fore = C.leather; c.glove = C.leather; c.surcoat = pc; c.belt = C.leather; c.helm = 'knightHelm'; c.helmC = C.metal; c.plume = pc; c.shield = 'shieldK'; c.shieldC = pc;
    P.arms[0].p = .7; P.arms[0].e = 1.2; P.arms[0].a = .15;
    if (act === 2) { const u = frac(t / Sim.UD.cav.rof); P.arms[1].p = strike(u, 2.7, .3); P.arms[1].a = .35 - u * .25; P.arms[1].e = strike(u, 1.2, .25); P.sYaw = strike(u, .35, -.3); P.hands[1] = hand('sword', -1.15); }
    else { P.arms[1].p = .45 + (moving ? Math.sin(s.walk * 2) * .06 : 0); P.arms[1].e = .9; P.hands[1] = hand('sword', -.25); }
    if (moving) { P.sP = .12 + .05 * Math.sin(s.walk * 2 + .6); }
    if (dead) { const rr = ROOT2.makeTranslation(x, .3, z); ry(rr, rot); tr(rr, -3.5, dead.fall * 1.25, 4.5); rz(rr, dead.fall * Math.PI / 2); P.seated = false; for (const l of P.legs) { l.p = .2; l.a = .1; l.k = .4; } emitHuman(ps, rr, L, c, fade); }
    else emitHuman(ps, saddle, L, c, fade);
    return;
  }
  if (moving) walk(s.walk, k === 'monk' ? .4 : .52, k === 'monk' ? .2 : .42); else idle(t, id);
  if (k === 'vil') {
    if (L.f) { c.chest = L.dress; c.sleeve = L.dress; } else { c.leg = L.leg; c.chest = L.tunic; c.sleeve = L.tunic; c.skirt = L.tunic; c.fore = L.sleeveSkin ? L.skin : null; }
    c.belt = pc; c.cape = TEAMDIM[e.o];
    if (act === 4) {
      const u = frac(t / .7), kneel = id % 3 === 0;
      if (kneel) { P.legs[0].p = 1.35; P.legs[0].k = 1.45; P.legs[1].p = -.15; P.legs[1].k = 1.85; P.legs[1].f = .5; P.sP = .22; } else { stance(); P.sP = .32; }
      P.arms[1].p = strike(u, 2.25, .55); P.arms[1].e = strike(u, 1.5, .55); P.hands[1] = hand('hammer', -.35);
      P.arms[0].p = .85; P.arms[0].e = .7; P.hP = .25;
    } else if (act === 3 && (e.ct === 1 || e.ct === 2)) {
      const u = frac(t / (e.ct === 1 ? .95 : 1.05)), sw = strike(u, 1, 0); stance();
      for (let i = 0; i < 2; i++) { const a = P.arms[i]; a.p = .55 + sw * (e.ct === 2 ? 2.45 : 2.3); a.e = .2 + sw * .95 + (i ? 0 : .15); a.a = .05; a.y = i ? -.25 : .3; }
      P.sP = .3 - sw * .42 + (e.ct === 2 ? .12 : 0); P.sYaw = sw * .22 - .08; P.hP = .15;
      P.hands[1] = hand(e.ct === 1 ? 'axe' : 'pick', -1.25);
    } else if (act === 3 && ctx.farm) {
      const u = frac(t / 1.15), sw = Math.max(0, Math.sin(u * 6.283)); stance(); P.sP = .45 - sw * .15;
      for (let i = 0; i < 2; i++) { const a = P.arms[i]; a.p = .55 + sw * .85; a.e = .55 + sw * .3; a.y = i ? -.2 : .25; }
      P.hands[1] = hand('hoe', -.75); P.hP = .2;
    } else if (act === 3) {
      const u = t * 2.6; P.sP = .38; P.legs[0].p = .15; P.legs[0].k = .35; P.legs[1].k = .3;
      P.arms[1].p = 1.25 + Math.sin(u) * .25; P.arms[1].e = .55 + Math.sin(u + 1) * .3; P.arms[1].y = -.1;
      P.arms[0].p = .45; P.arms[0].e = 1.55; P.arms[0].a = .25; P.hands[0] = hand('basket', -1.4); P.hP = .3;
    }
    if (e.carry && act !== 3 && act !== 4) {
      if (e.ct === 1) { P.arms[1].p = 2.75; P.arms[1].a = .3; P.arms[1].e = 2.3; P.back = CARRY.logs; }
      else if (e.ct === 2) { P.arms[1].p = 2.6; P.arms[1].e = 2.4; P.arms[1].a = .12; P.back = CARRY.gold; }
      else { P.arms[0].p = P.arms[1].p = .75; P.arms[0].e = P.arms[1].e = 1.35; P.arms[0].y = .2; P.arms[1].y = -.2; P.back = CARRY.food; }
    }
  } else if (k === 'spear') {
    c.leg = C.hose; c.shin = C.leather; c.chest = C.gambeson; c.sleeve = C.gambeson; c.skirt = C.quilt; c.surcoat = pc; c.belt = C.leather; c.helm = 'kettle'; c.helmC = C.metal; c.shield = 'shieldR'; c.shieldC = pc;
    if (upg) { c.coif = true; c.sleeve = C.mail; c.mail = true; c.chest = C.mail; c.shield = null; }   // Pikeman: mail, a long pike in both hands, no shield
    P.arms[0].p = .7; P.arms[0].e = 1.25; P.arms[0].a = .12;
    if (act === 2) {
      const u = frac(t / Sim.UD.spear.rof), ext = u < .5 ? 0 : u < .6 ? sm((u - .5) / .1) : 1 - sm((u - .6) / .4);
      stance(); P.legs[0].p = .45; P.legs[0].k = .45; P.legs[1].p = -.3;
      P.arms[1].p = .25 + ext * 1.05; P.arms[1].e = 1.55 - ext * 1.35; P.arms[1].y = -.15; P.sYaw = -.25 + ext * .4; P.sP = .1 + ext * .12;
      if (upg) { P.arms[0].p = .55 + ext * .8; P.arms[0].e = 1.1 - ext * .6; P.arms[0].y = .3; }
      P.hands[1] = { k: upg ? 'pike' : 'spear', up: -.04, yaw: 0, dx: (upg ? -9 : -5) + ext * 2, dy: 0, dz: 0 };
    } else if (moving) { P.arms[1].p = .5; P.arms[1].e = 1.3; P.hands[1] = upg ? H_PIKE_SH : H_SPEAR_SH; }
    else { P.arms[1].p = .22; P.arms[1].e = 1.05; P.arms[1].a = .12; P.hands[1] = upg ? H_PIKE_UP : H_SPEAR_UP; }
  } else if (k === 'sword') {
    c.leg = C.mail; c.shin = C.leather; c.chest = C.mail; c.mail = true; c.sleeve = C.mail; c.fore = C.leather; c.glove = C.leather; c.skirt = C.mail; c.skirtMail = true; c.surcoat = pc; c.belt = C.leather; c.coif = true; c.helm = upg ? 'knightHelm' : 'nasal'; c.helmC = C.metal; c.shield = 'shieldK'; c.shieldC = pc;
    const blade = upg ? 'longsword' : 'sword';   // Long Swordsman: great helm and a longer blade
    P.arms[0].p = .75; P.arms[0].e = 1.35; P.arms[0].a = .1;
    if (act === 2) { const u = frac(t / Sim.UD.sword.rof); stance(); P.arms[1].p = strike(u, 2.65, .35); P.arms[1].a = .45 - strike(u, .45, .05); P.arms[1].e = strike(u, 1.25, .2); P.sYaw = strike(u, .42, -.35); P.sP = .08 + (u > .58 && u < .8 ? .16 : 0); P.hands[1] = hand(blade, -1.2); }
    else { P.arms[1].p = .3 + (moving ? Math.sin(s.walk) * .2 : 0); P.arms[1].e = .55; P.hands[1] = hand(blade, -.55); }
  } else if (k === 'archer' && upg) {
    // Crossbowman: kettle hat and team surcoat, aims the crossbow from the shoulder
    c.leg = C.archerLeg; c.shin = C.leather; c.chest = C.gambeson; c.sleeve = C.archer; c.skirt = C.quilt; c.surcoat = pc; c.belt = C.leather; c.helm = 'kettle'; c.helmC = C.metal; c.quiver = true; c.glove = C.leather;
    if (act === 2) {
      const u = frac(t / Sim.UD.archer.rof), aim = u < .55 ? 1 - sm(u / .2) * (u < .2 ? 1 : 0) : 1, kick = u < .08 ? 1 - u / .08 : 0, low = u > .2 && u < .55 ? sm(Math.min(1, (u - .2) / .1)) * (1 - sm(Math.max(0, (u - .45) / .1))) : 0;
      P.legs[0].p = .28; P.legs[0].a = .14; P.legs[1].p = -.22; P.legs[1].a = .14; P.sYaw = -.2; P.hYaw = .12; P.hP = .12 - kick * .06;
      P.arms[0].p = 1.35 - low * .7 - kick * .12; P.arms[0].y = .25; P.arms[0].e = .45 + low * .5; P.arms[1].p = 1.05 - low * .6; P.arms[1].y = -.1; P.arms[1].e = 1.45 - low * .2; P.arms[1].a = .1;
      P.hands[0] = { k: 'xbow', up: low * -.5 - kick * .1, yaw: .12, dx: 0, dy: 0, dz: 0 }; void aim;
    } else { P.arms[0].p = .28 + (moving ? -Math.sin(s.walk) * .2 : 0); P.arms[0].e = .6; P.hands[0] = hand('xbow', -1.1 + P.arms[0].p * .3); }
  } else if (k === 'monk') {
    // Monk: long robe, rope belt and a cowl in team colours, a crook staff
    c.chest = L.dress; c.sleeve = L.dress; c.fore = L.dress; c.belt = pc; c.cowl = TEAMDIM[e.o];
    P.arms[0].p = .45; P.arms[0].e = .9; P.arms[0].a = .1; P.hands[0] = H_STAFF;
    if (act === 7) { const b = Math.sin(t * 2.4); P.arms[1].p = 1.25 + b * .08; P.arms[1].e = .25; P.arms[1].a = .12; P.arms[1].w = -.9; P.sP = .14; P.hP = .18; }
    else if (act === 8) { const sw = Math.sin(t * 3.1); P.arms[1].p = 2.75 + sw * .12; P.arms[1].e = .35; P.arms[1].a = .3; P.arms[0].p = 2.35 - sw * .1; P.arms[0].e = .4; P.arms[0].a = .22; P.sP = -.08 + sw * .03; P.hP = -.28; P.pz = sw * .25; }
    else { P.arms[1].p = .12 + (moving ? Math.sin(s.walk) * .14 : 0); P.arms[1].e = .7; P.arms[1].y = -.2; }
  } else if (k === 'archer') {
    c.leg = C.archerLeg; c.shin = C.leather; c.chest = C.archer; c.sleeve = C.archer; c.skirt = C.archer; c.belt = C.leather; c.helm = 'hood'; c.helmC = TEAMDIM[e.o]; c.quiver = true; c.glove = C.leather;
    if (act === 2) {
      const u = frac(t / Sim.UD.archer.rof), dr = u < .62 ? sm(u / .62) : u < .72 ? 1 : 1 - sm((u - .72) / .28);
      P.legs[0].p = .25; P.legs[0].a = .14; P.legs[1].p = -.2; P.legs[1].a = .14; P.sYaw = -.55; P.hYaw = .5;
      P.arms[0].p = 1.55; P.arms[0].y = .55; P.arms[0].e = .05; P.hands[0] = { k: 'bow', up: Math.PI / 2, yaw: .0, dx: 0, dy: 0, dz: 0, roll: 0 };
      P.arms[1].p = 1.45; P.arms[1].y = .35 + dr * .35; P.arms[1].e = .8 + dr * 1.6; P.arms[1].a = .1;
      if (u < .72) P.hands[1] = hand('arrowN', -1.6 + dr * .2);
    } else { P.arms[0].p = .18 + (moving ? -Math.sin(s.walk) * .3 : 0); P.arms[0].e = .3; P.hands[0] = hand('bow', 1.42 - P.arms[0].p); }
  }
  if (dead) { for (const a of P.arms) { a.a = .5 * dead.fall + .1; a.e = .4; } P.legs[0].k = .5 * dead.fall; P.hands[0] = P.hands[1] = null; c.shield = null; c.quiver = false; }
  emitHuman(ps, root, L, c, fade);
}
const ROOT = M4(), ROOT2 = M4(), H = M4();
/* Carried loads ride on the chest frame, so they follow the body. */
const CARRY = { logs: { k: 'carryLogs', x: .1, y: 5.7, z: 1.7, c: null }, gold: { k: 'carrySack', x: -1.75, y: 3.4, z: .3, c: C.sackG }, food: { k: 'carryBasket', x: 2.1, y: .7, z: 0, c: null } };
function bonesAt(ps, k, x, z, rot, fade) { ROOT.makeTranslation(x, .15, z); ry(ROOT, rot + Math.PI); if (k === 'cav') { ps.put('horseBones', ROOT, null, fade); tr(ROOT, -3.5, 0, 4.5); } ps.put('bones', ROOT, null, fade); }
function setTeam(pcs) { pcs.forEach((p, i) => TEAMDIM[i].copy(p).multiplyScalar(.82)); }
return { parts, draw, bonesAt, setTeam, lookFor, LOOK: { SKIN, HAIR } };
})();
