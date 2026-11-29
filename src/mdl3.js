/* Emberhold models: buildings, units, trees and props, built from simple shapes. */
const MDL3 = (() => {
'use strict';
const WH = [1, 1, 1], gr = k => [k, k, k];
const _c = new THREE.Color();
const lin = (hex, k) => { _c.setHex(hex); k = k == null ? 1 : k; return [_c.r * k, _c.g * k, _c.b * k]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function newell(p) { let x = 0, y = 0, z = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); } return nrm([x, y, z]); }
const M4 = () => new THREE.Matrix4();
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _n3 = new THREE.Matrix3();
const T = (x, y, z) => M4().makeTranslation(x, y, z);

class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  vtx(p, n, u, c) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u[0], u[1]); this.c.push(c[0], c[1], c[2]); }
  poly(pts, col, s, uo) {
    s = s || 32; col = col || WH; const n = newell(pts), a = pts[0]; let U = null;
    for (let i = 1; i < pts.length && !U; i++) { const d = sub(pts[i], a); if (Math.hypot(d[0], d[1], d[2]) > 1e-5) U = nrm(d); }
    if (!U) return this;
    const V = cross(n, U), ox = uo ? uo[0] : 0, oy = uo ? uo[1] : 0, uv = q => { const d = sub(q, a); return [dot(d, U) / s + ox, dot(d, V) / s + oy]; };
    for (let i = 1; i < pts.length - 1; i++) { this.vtx(a, n, uv(a), col); this.vtx(pts[i], n, uv(pts[i]), col); this.vtx(pts[i + 1], n, uv(pts[i + 1]), col); }
    return this;
  }
  box(x0, y0, z0, x1, y1, z1, col, s, skip) {
    skip = skip || '';
    if (skip.indexOf('e') < 0) this.poly([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], col, s);
    if (skip.indexOf('w') < 0) this.poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], col, s);
    if (skip.indexOf('s') < 0) this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col, s);
    if (skip.indexOf('n') < 0) this.poly([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], col, s);
    if (skip.indexOf('t') < 0) this.poly([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], col, s);
    if (skip.indexOf('b') < 0) this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], col, s);
    return this;
  }
  append(o, m) {
    const e = m.elements; _n3.getNormalMatrix(m); const q = _n3.elements, P = o.p, Nn = o.n;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const a = Nn[i], b = Nn[i + 1], c = Nn[i + 2], nx = q[0] * a + q[3] * b + q[6] * c, ny = q[1] * a + q[4] * b + q[7] * c, nz = q[2] * a + q[5] * b + q[8] * c, l = Math.hypot(nx, ny, nz) || 1;
      this.n.push(nx / l, ny / l, nz / l);
    }
    for (let i = 0; i < o.u.length; i++) this.u.push(o.u[i]);
    for (let i = 0; i < o.c.length; i++) this.c.push(o.c[i]);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
/* Upright cylinder or cone with smooth sides. caps: 't', 'b' or both. */
function cyl(g, cx, y0, cz, r0, r1, h, seg, col, s, caps, capCol) {
  s = s || 32; col = col || WH; const y1 = y0 + h, L = Math.max(1e-6, Math.hypot(h, r0 - r1)), ny = (r0 - r1) / L, nh = h / L, circ = Math.PI * (r0 + r1);
  for (let i = 0; i < seg; i++) {
    const a0 = -i / seg * 6.2832, a1 = -(i + 1) / seg * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const p00 = [cx + c0 * r0, y0, cz + s0 * r0], p10 = [cx + c1 * r0, y0, cz + s1 * r0], p11 = [cx + c1 * r1, y1, cz + s1 * r1], p01 = [cx + c0 * r1, y1, cz + s0 * r1];
    const n0 = [c0 * nh, ny, s0 * nh], n1 = [c1 * nh, ny, s1 * nh], u0 = i / seg * circ / s, u1 = (i + 1) / seg * circ / s, v1 = h / s;
    g.vtx(p00, n0, [u0, 0], col); g.vtx(p10, n1, [u1, 0], col); g.vtx(p11, n1, [u1, v1], col);
    if (r1 > 0) { g.vtx(p00, n0, [u0, 0], col); g.vtx(p11, n1, [u1, v1], col); g.vtx(p01, n0, [u0, v1], col); }
  }
  if (caps) for (let i = 0; i < seg; i++) {
    const a0 = -i / seg * 6.2832, a1 = -(i + 1) / seg * 6.2832;
    if (caps.indexOf('t') >= 0 && r1 > 0) g.poly([[cx, y1, cz], [cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1], [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1]], capCol || col, s);
    if (caps.indexOf('b') >= 0 && r0 > 0) g.poly([[cx, y0, cz], [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0], [cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0]], capCol || col, s);
  }
  return g;
}
const ICO = [0, 1, 2].map(d => new THREE.IcosahedronGeometry(1, d).attributes.position.array);
/* Lumpy ellipsoid; colFn(dir, pos) can shade it, keep(dir) can drop triangles. */
function blob(g, cx, cy, cz, rx, ry, rz, det, col, amp, seed, keep, colFn, s) {
  const P = ICO[det]; amp = amp || 0; seed = seed || 0; s = s || 24;
  const disp = d => 1 + (TEX3.vn(d[0] * 2.3 + seed * 1.7, d[1] * 2.3 + d[2] * 1.9, seed) - .5) * amp;
  for (let i = 0; i < P.length; i += 9) {
    const ds = [0, 1, 2].map(j => nrm([P[i + j * 3], P[i + j * 3 + 1], P[i + j * 3 + 2]]));
    if (keep && !keep([(ds[0][0] + ds[1][0] + ds[2][0]) / 3, (ds[0][1] + ds[1][1] + ds[2][1]) / 3, (ds[0][2] + ds[1][2] + ds[2][2]) / 3])) continue;
    const ps = ds.map(d => { const f = disp(d); return [cx + d[0] * rx * f, cy + d[1] * ry * f, cz + d[2] * rz * f]; });
    const fn = newell(ps), ax = Math.abs(fn[0]), ay = Math.abs(fn[1]), az = Math.abs(fn[2]);
    for (let j = 0; j < 3; j++) {
      const d = ds[j], p = ps[j], n = nrm([d[0] / rx, d[1] / ry, d[2] / rz]);
      const uv = ay >= ax && ay >= az ? [p[0] / s, p[2] / s] : ax >= az ? [p[2] / s, p[1] / s] : [p[0] / s, p[1] / s];
      g.vtx(p, n, uv, colFn ? colFn(d, p) : col);
    }
  }
  return g;
}
function tbox(g, y0, y1, hx0, hz0, hx1, hz1, col, cx, cz) {
  cx = cx || 0; cz = cz || 0;
  const b = [[cx - hx0, y0, cz - hz0], [cx + hx0, y0, cz - hz0], [cx + hx0, y0, cz + hz0], [cx - hx0, y0, cz + hz0]];
  const t = [[cx - hx1, y1, cz - hz1], [cx + hx1, y1, cz - hz1], [cx + hx1, y1, cz + hz1], [cx - hx1, y1, cz + hz1]];
  g.poly([b[2], b[1], t[1], t[2]], col); g.poly([b[0], b[3], t[3], t[0]], col); g.poly([b[3], b[2], t[2], t[3]], col);
  g.poly([b[1], b[0], t[0], t[1]], col); g.poly([t[3], t[2], t[1], t[0]], col); g.poly([b[0], b[1], b[2], b[3]], col);
  return g;
}
function prism(g, pts, z0, z1, cF, cB, cS) {
  const F = pts.map(p => [p[0], p[1], z0]), B = pts.map(p => [p[0], p[1], z1]);
  g.poly(F.slice().reverse(), cF); g.poly(B, cB);
  for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; g.poly([F[i], F[j], B[j], B[i]], cS); }
  return g;
}
function coneJag(g, cx, y0, cz, r, h, seg, seed) {
  const rad = i => r * (.82 + TEX3.h2(i % seg, seed, 3) * .34), drop = i => -1.8 * TEX3.h2(i % seg, seed, 9), apex = [cx, y0 + h, cz];
  for (let i = 0; i < seg; i++) {
    const a0 = -i / seg * 6.2832, a1 = -(i + 1) / seg * 6.2832, r0 = rad(i), r1 = rad(i + 1);
    const p0 = [cx + Math.cos(a0) * r0, y0 + drop(i), cz + Math.sin(a0) * r0], p1 = [cx + Math.cos(a1) * r1, y0 + drop(i + 1), cz + Math.sin(a1) * r1];
    const n0 = nrm([Math.cos(a0) * h, r, Math.sin(a0) * h]), n1 = nrm([Math.cos(a1) * h, r, Math.sin(a1) * h]), na = nrm([n0[0] + n1[0], 2, n0[2] + n1[2]]);
    g.vtx(p0, n0, [a0 * r / 18, 0], gr(.55)); g.vtx(p1, n1, [a1 * r / 18, 0], gr(.55)); g.vtx(apex, na, [(a0 + a1) * r / 36, h / 18], gr(1.12));
    g.vtx([cx, y0 + 1.2, cz], [0, -1, 0], [0, 0], gr(.3)); g.vtx(p1, [0, -1, 0], [0, 0], gr(.3)); g.vtx(p0, [0, -1, 0], [0, 0], gr(.3));
  }
  return g;
}
const MATS = ['stone', 'plaster', 'thatch', 'tile', 'slate', 'wood', 'dirt', 'field', 'straw', 'metal', 'dark', 'plain', 'crop', 'decal', 'rock', 'gold', 'leaf', 'bark', 'cloth', 'glow'];
const newSet = () => { const o = {}; for (const k of MATS) o[k] = new GB(); return o; };
const toParts = G => { const out = []; for (const k of MATS) if (G[k].p.length) out.push({ m: k, geo: G[k].geo() }); return out; };

/* ---------- building parts ---------- */
function fbox(G, mat, ax, f, a0, a1, b0, b1, y0, y1, col) { if (ax === 'z') G[mat].box(a0, y0, f + b0, a1, y1, f + b1, col); else G[mat].box(f + b0, y0, a0, f + b1, y1, a1, col); }
function door(G, ax, f, c, y0, w, h) {
  const D = gr(.48), hw = w / 2;
  fbox(G, 'dark', ax, f, c - hw, c + hw, -.3, .25, y0, y0 + h, WH);
  fbox(G, 'wood', ax, f, c - hw + .3, c + hw - .3, .2, .6, y0, y0 + h - .5, gr(.74));
  fbox(G, 'wood', ax, f, c - hw - 1.3, c - hw, 0, 1.3, y0, y0 + h + 1.3, D);
  fbox(G, 'wood', ax, f, c + hw, c + hw + 1.3, 0, 1.3, y0, y0 + h + 1.3, D);
  fbox(G, 'wood', ax, f, c - hw - 1.3, c + hw + 1.3, 0, 1.5, y0 + h, y0 + h + 1.5, D);
}
function win(G, ax, f, c, cy, w, h, shut) {
  const D = gr(.48), hw = w / 2, hh = h / 2;
  fbox(G, 'dark', ax, f, c - hw, c + hw, -.3, .2, cy - hh, cy + hh, WH);
  fbox(G, 'wood', ax, f, c - hw - .9, c - hw, 0, .9, cy - hh, cy + hh, D);
  fbox(G, 'wood', ax, f, c + hw, c + hw + .9, 0, .9, cy - hh, cy + hh, D);
  fbox(G, 'wood', ax, f, c - hw - 1.4, c + hw + 1.4, 0, 1.6, cy - hh - 1.2, cy - hh, D);
  fbox(G, 'wood', ax, f, c - hw - .9, c + hw + .9, 0, .9, cy + hh, cy + hh + 1, D);
  fbox(G, 'wood', ax, f, c - .3, c + .3, 0, .5, cy - hh, cy + hh, D);
  if (shut) { fbox(G, 'wood', ax, f, c - hw - .9 - hw, c - hw - .9, .1, .7, cy - hh, cy + hh, gr(.66)); fbox(G, 'wood', ax, f, c + hw + .9, c + hw + .9 + hw, .1, .7, cy - hh, cy + hh, gr(.66)); }
}
/* Gable roof: ridge along x (or z), slopes into R, gable triangles into Wg. */
function gable(R, Wg, cx, cz, sx, sz, top, rh, o, ax, wcol, s, rcol) {
  const tr = new GB(), tw = new GB(), hx = sx / 2, hz = sz / 2, e = hz + o, yE = top - rh * o / e, yR = yE + rh, xa = -hx - o, xb = hx + o, th = 1.6, rc = rcol || WH, ec = rcol ? [rc[0] * .6, rc[1] * .6, rc[2] * .6] : gr(.58);
  tr.poly([[xa, yE, e], [xb, yE, e], [xb, yR, 0], [xa, yR, 0]], rc, s);
  tr.poly([[xb, yE, -e], [xa, yE, -e], [xa, yR, 0], [xb, yR, 0]], rc, s);
  tr.poly([[xa, yE - th, e], [xb, yE - th, e], [xb, yE, e], [xa, yE, e]], ec, s);
  tr.poly([[xb, yE - th, -e], [xa, yE - th, -e], [xa, yE, -e], [xb, yE, -e]], ec, s);
  tr.poly([[xb, yE - th, e], [xb, yR - th, 0], [xb, yR, 0], [xb, yE, e]], ec, s);
  tr.poly([[xb, yR - th, 0], [xb, yE - th, -e], [xb, yE, -e], [xb, yR, 0]], ec, s);
  tr.poly([[xa, yR - th, 0], [xa, yE - th, e], [xa, yE, e], [xa, yR, 0]], ec, s);
  tr.poly([[xa, yE - th, -e], [xa, yR - th, 0], [xa, yR, 0], [xa, yE, -e]], ec, s);
  tr.poly([[xa, yE - th, -e], [xb, yE - th, -e], [xb, yR - th, 0], [xa, yR - th, 0]], gr(.35), s);
  tr.poly([[xb, yE - th, e], [xa, yE - th, e], [xa, yR - th, 0], [xb, yR - th, 0]], gr(.35), s);
  tr.poly([[xa, yR - .3, 1], [xb, yR - .3, 1], [xb, yR + 1.2, 0], [xa, yR + 1.2, 0]], [rc[0] * .72, rc[1] * .72, rc[2] * .72], s);
  tr.poly([[xb, yR - .3, -1], [xa, yR - .3, -1], [xa, yR + 1.2, 0], [xb, yR + 1.2, 0]], [rc[0] * .72, rc[1] * .72, rc[2] * .72], s);
  tw.poly([[hx, top, hz], [hx, top, -hz], [hx, yR, 0]], wcol || WH, s);
  tw.poly([[-hx, top, -hz], [-hx, top, hz], [-hx, yR, 0]], wcol || WH, s);
  const m = T(cx, 0, cz); if (ax === 'z') m.multiply(_m.makeRotationY(-Math.PI / 2));
  R.append(tr, m); Wg.append(tw, m);
}
function hip(R, cx, cz, sx, sz, yE, rh, o, s) {
  const ex = sx / 2 + o, ez = sz / 2 + o, yR = yE + rh, th = 1.4;
  if (ex >= ez) {
    const rx = ex - ez;
    R.poly([[cx - ex, yE, cz + ez], [cx + ex, yE, cz + ez], [cx + rx, yR, cz], [cx - rx, yR, cz]], WH, s);
    R.poly([[cx + ex, yE, cz - ez], [cx - ex, yE, cz - ez], [cx - rx, yR, cz], [cx + rx, yR, cz]], WH, s);
    R.poly([[cx + ex, yE, cz + ez], [cx + ex, yE, cz - ez], [cx + rx, yR, cz]], WH, s);
    R.poly([[cx - ex, yE, cz - ez], [cx - ex, yE, cz + ez], [cx - rx, yR, cz]], WH, s);
  } else {
    const rz = ez - ex;
    R.poly([[cx - ex, yE, cz + ez], [cx + ex, yE, cz + ez], [cx, yR, cz + rz]], WH, s);
    R.poly([[cx + ex, yE, cz - ez], [cx - ex, yE, cz - ez], [cx, yR, cz - rz]], WH, s);
    R.poly([[cx + ex, yE, cz + ez], [cx + ex, yE, cz - ez], [cx, yR, cz - rz], [cx, yR, cz + rz]], WH, s);
    R.poly([[cx - ex, yE, cz - ez], [cx - ex, yE, cz + ez], [cx, yR, cz + rz], [cx, yR, cz - rz]], WH, s);
  }
  R.poly([[cx - ex, yE - th, cz + ez], [cx + ex, yE - th, cz + ez], [cx + ex, yE, cz + ez], [cx - ex, yE, cz + ez]], gr(.55), s);
  R.poly([[cx + ex, yE - th, cz + ez], [cx + ex, yE - th, cz - ez], [cx + ex, yE, cz - ez], [cx + ex, yE, cz + ez]], gr(.55), s);
  R.poly([[cx - ex, yE - th, cz - ez], [cx + ex, yE - th, cz - ez], [cx + ex, yE - th, cz + ez], [cx - ex, yE - th, cz + ez]], gr(.35), s);
}
function froof(R, cx, cz, ex, ez, yE, tx, tz, yT, s) {
  R.poly([[cx - ex, yE, cz + ez], [cx + ex, yE, cz + ez], [cx + tx, yT, cz + tz], [cx - tx, yT, cz + tz]], WH, s);
  R.poly([[cx + ex, yE, cz - ez], [cx - ex, yE, cz - ez], [cx - tx, yT, cz - tz], [cx + tx, yT, cz - tz]], WH, s);
  R.poly([[cx + ex, yE, cz + ez], [cx + ex, yE, cz - ez], [cx + tx, yT, cz - tz], [cx + tx, yT, cz + tz]], WH, s);
  R.poly([[cx - ex, yE, cz - ez], [cx - ex, yE, cz + ez], [cx - tx, yT, cz + tz], [cx - tx, yT, cz - tz]], WH, s);
  R.poly([[cx - tx, yT, cz + tz], [cx + tx, yT, cz + tz], [cx + tx, yT, cz - tz], [cx - tx, yT, cz - tz]], gr(.7), s);
  R.poly([[cx - ex, yE - 1.4, cz + ez], [cx + ex, yE - 1.4, cz + ez], [cx + ex, yE, cz + ez], [cx - ex, yE, cz + ez]], gr(.55), s);
  R.poly([[cx + ex, yE - 1.4, cz + ez], [cx + ex, yE - 1.4, cz - ez], [cx + ex, yE, cz - ez], [cx + ex, yE, cz + ez]], gr(.55), s);
  R.poly([[cx - ex, yE - 1.4, cz - ez], [cx + ex, yE - 1.4, cz - ez], [cx + ex, yE - 1.4, cz + ez], [cx - ex, yE - 1.4, cz + ez]], gr(.35), s);
}
function flag(G, x, z, y0, ph, fw, fh) {
  cyl(G.wood, x, y0, z, .55, .42, ph, 6, gr(.5));
  blob(G.metal, x, y0 + ph + .5, z, .9, .9, .9, 0, lin(0xd8b040));
  const t = new GB(), top = y0 + ph - .5;
  t.box(.4, top - fh, -.2, .4 + fw * .6, top, .2, WH);
  t.box(.4 + fw * .6, top - fh * .8, -.2, .4 + fw, top, .2, WH);
  t.box(.4 + fw * .15, top - fh * .62, -.24, .4 + fw * .45, top - fh * .3, .24, gr(1.8));
  G.cloth.append(t, T(x, 0, z).multiply(_m.makeRotationY(Math.PI / 4)));
}
function banner(G, ax, f, c, yTop, w, h) {
  fbox(G, 'wood', ax, f, c - w / 2 - 1, c + w / 2 + 1, .3, 1.4, yTop, yTop + .9, gr(.45));
  fbox(G, 'cloth', ax, f, c - w / 2, c + w / 2, .4, .9, yTop - h, yTop, WH);
  fbox(G, 'cloth', ax, f, c - w / 4, c + w / 4, .4, .9, yTop - h - 2.2, yTop - h, WH);
  fbox(G, 'cloth', ax, f, c - w * .22, c + w * .22, .85, 1.05, yTop - h * .62, yTop - h * .28, gr(1.9));
}
function logs(G, x, z, len) {
  const t = new GB();
  for (const [ox, oy] of [[-3.4, 1.7], [0, 1.7], [3.4, 1.7], [-1.7, 4.6], [1.7, 4.6], [0, 7.5]]) cyl(t, ox, -len / 2, oy, 1.6, 1.6, len, 7, gr(.6), 16, 'tb', lin(0xc9a26b));
  G.wood.append(t, T(x, 0, z).multiply(_m.makeRotationX(-Math.PI / 2)));
}
function decal(G, sx, sz) { sz = sz || sx; G.decal.poly([[-sx / 2, .12, sz / 2], [sx / 2, .12, sz / 2], [sx / 2, .12, -sz / 2], [-sx / 2, .12, -sz / 2]], WH, sx, [0, 0]); }
function target(G, x, z, r) {
  const D = gr(.5), m = T(x, 0, z).multiply(_m.makeRotationY(Math.PI / 4)), w = new GB(), s = new GB(), p = new GB();
  w.box(-5.2, 0, -3.4, -4.1, 13.5, -2.3, D); w.box(4.1, 0, -3.4, 5.2, 13.5, -2.3, D); w.box(-.6, 0, -9, .6, 1.2, -2.6, D);
  cyl(s, 0, 0, 0, r, r, 2.4, 14, WH, 16, 'tb');
  const cols = [lin(0xf0e6d0), lin(0xb83028), lin(0xf0e6d0), lin(0xb83028)];
  [1, .72, .46, .2].forEach((k, i) => cyl(p, 0, 2.4 + i * .12, 0, r * k, r * k, .12, 16, cols[i], 16, 't'));
  const dm = M4().copy(m).multiply(T(0, 9.5, -1.4)).multiply(_m.makeRotationX(Math.PI / 2));
  G.wood.append(w, m); G.straw.append(s, dm); G.plain.append(p, dm);
}
const BUILD = {
  house(G) {
    decal(G, 80);
    const D = gr(.5);
    G.stone.box(-25, 0, -21, 25, 5, 21, gr(.82));
    G.plaster.box(-22, 5, -18, 22, 23.4, 18, WH, 32, 'tb');
    for (const x of [-22, 22]) for (const z of [-18, 18]) G.wood.box(x - 1.3, 5, z - 1.3, x + 1.3, 23.6, z + 1.3, D);
    G.wood.box(-23.2, 22, 17, 23.2, 23.8, 19.2, D); G.wood.box(-23.2, 22, -19.2, 23.2, 23.8, -17, D);
    G.wood.box(21, 22, -19.2, 23.2, 23.8, 19.2, D); G.wood.box(-23.2, 22, -19.2, -21, 23.8, 19.2, D);
    G.wood.box(-22.6, 5, 17.3, 22.6, 6.6, 18.9, D); G.wood.box(21.3, 5, -18.6, 22.9, 6.6, 18.6, D);
    gable(G.thatch, G.plaster, 0, 0, 44, 36, 23.6, 17, 5, 'x');
    door(G, 'z', 18, -6, 5, 8, 11.5);
    win(G, 'z', 18, 11, 13.5, 6, 6, true); win(G, 'x', 22, -7, 13.5, 6, 6, true); win(G, 'x', 22, 8, 13.5, 6, 6, true);
    G.stone.box(-15, 24, -11, -9, 46, -5, gr(.92)); G.stone.box(-15.8, 45, -11.8, -8.2, 47, -4.2, gr(.7));
    logs(G, 27, 12, 12);
    flag(G, -27, 27, 0, 28, 9, 6);
    return 47;
  },
  tc(G) {
    decal(G, 136);
    const D = gr(.5);
    G.stone.box(-46, 0, -46, 46, 4, 46, gr(.78));
    G.stone.box(-12, 0, 46, 12, 2.2, 51, gr(.8));
    G.stone.box(-37, 4, -37, 37, 27, 37, WH, 32, 'tb');
    for (const x of [-37, 37]) for (const z of [-37, 37]) { G.stone.box(x - 5.5, 4, z - 5.5, x + 5.5, 31, z + 5.5, gr(.9)); hip(G.slate, x, z, 11, 11, 31, 9, 1); }
    G.plaster.box(-34, 27, -34, 34, 42, 34, WH, 32, 'tb');
    G.wood.box(-35, 26, 33, 35, 28, 35.2, D); G.wood.box(33, 26, -35, 35.2, 28, 35, D);
    for (const a of [-17, 0, 17]) { G.wood.box(a - 1.1, 27, 33.8, a + 1.1, 42, 35, D); G.wood.box(33.8, 27, a - 1.1, 35, 42, a + 1.1, D); }
    froof(G.tile, 0, 0, 40, 40, 41.5, 17, 17, 56);
    G.stone.box(-15, 42, -15, 15, 86, 15, WH, 32, 'b');
    G.stone.box(-16.5, 84, -16.5, 16.5, 86.5, 16.5, gr(.8));
    for (let i = 0; i < 4; i++) { const a = -11.25 + i * 7.5; G.stone.box(a - 2, 86.5, 12.5, a + 2, 91, 15.5, gr(.9)); G.stone.box(12.5, 86.5, a - 2, 15.5, 91, a + 2, gr(.9)); G.stone.box(a - 2, 86.5, -15.5, a + 2, 91, -12.5, gr(.9)); G.stone.box(-15.5, 86.5, a - 2, -12.5, 91, a + 2, gr(.9)); }
    hip(G.slate, 0, 0, 26, 26, 91, 22, 1.5);
    flag(G, 0, 0, 112, 16, 13, 8);
    win(G, 'z', 15, 0, 68, 5, 9); win(G, 'x', 15, 0, 68, 5, 9);
    G.stone.box(-10.5, 4, 37, 10.5, 25, 41, gr(.95));
    door(G, 'z', 41, 0, 4, 10, 15);
    G.stone.box(-11.5, 23, 37, 11.5, 25.5, 42, gr(.75));
    banner(G, 'z', 37, -23, 24, 7, 14); banner(G, 'z', 37, 23, 24, 7, 14); banner(G, 'x', 37, -23, 24, 7, 14); banner(G, 'x', 37, 23, 24, 7, 14);
    for (const a of [-25, -9, 9, 25]) { win(G, 'z', 34, a, 35, 5, 6); win(G, 'x', 34, a, 35, 5, 6); }
    for (const [x, z] of [[43, 41], [39.6, 43.6]]) cyl(G.wood, x, 4, z, 2.3, 2.3, 5, 8, gr(.7), 16, 't', gr(.9));
    return 130;
  },
  barracks(G) {
    decal(G, 132);
    const D = gr(.5);
    G.stone.box(-42, 0, -42, 42, 4, 16, gr(.78));
    G.stone.box(-40, 4, -40, 40, 17, 14, WH, 32, 'tb');
    G.plaster.box(-40, 17, -40, 40, 30, 14, WH, 32, 'tb');
    for (const x of [-40, 40]) for (const z of [-40, 14]) G.wood.box(x - 1.3, 17, z - 1.3, x + 1.3, 30.2, z + 1.3, D);
    G.wood.box(-41.2, 16.2, 13, 41.2, 18, 15.2, D); G.wood.box(39, 16.2, -41.2, 41.2, 18, 15.2, D);
    G.wood.box(-41.2, 28.6, 13, 41.2, 30.4, 15.2, D); G.wood.box(39, 28.6, -41.2, 41.2, 30.4, 15.2, D);
    gable(G.slate, G.plaster, 0, -13, 80, 54, 30.2, 20, 5, 'x');
    door(G, 'z', 14, 0, 4, 14, 15); G.dark.box(-.3, 4, 14.4, .3, 18.6, 15.1, WH);
    const em = new GB(); cyl(em, 0, 0, 0, 5, 5, .8, 12, gr(.7), 32, 'tb', WH);
    G.cloth.append(em, T(0, 24.4, 15).multiply(_m.makeRotationX(Math.PI / 2)));
    for (const s of [-1, 1]) { const w = new GB(); w.box(-6, -.45, -.2, 6, .45, .2, gr(1.15)); w.box(-7.6, -.55, -.3, -6, .55, .3, gr(.45)); w.box(-6.2, -1.6, -.3, -5.6, 1.6, .3, gr(.8)); G.metal.append(w, T(0, 24.4, 16.1).multiply(_m.makeRotationZ(s * .78))); }
    win(G, 'z', 14, -26, 23.5, 6, 6, true); win(G, 'z', 14, 26, 23.5, 6, 6, true); win(G, 'x', 40, -28, 23.5, 6, 6, true); win(G, 'x', 40, -2, 23.5, 6, 6, true);
    banner(G, 'x', 40, -15, 15, 6, 8); banner(G, 'x', 40, 9, 15, 6, 8);
    G.wood.box(-34, 0, 29, -32, 12, 31, D); G.wood.box(-20, 0, 29, -18, 12, 31, D); G.wood.box(-35, 9.5, 29.2, -17, 10.7, 30.8, D);
    for (let i = 0; i < 4; i++) { const sp = new GB(); cyl(sp, 0, 0, 0, .35, .35, 15, 5, lin(0x6b4a2b)); cyl(sp, 0, 15, 0, .8, 0, 3, 5, gr(1.2)); G.metal.append(sp, T(-31.5 + i * 3.8, 0, 32.4).multiply(_m.makeRotationX(-.2))); }
    G.wood.box(22.8, 0, 31.2, 24.2, 17, 32.6, D); G.wood.box(18, 12.2, 31.4, 29, 13.4, 32.4, D);
    blob(G.straw, 23.5, 9, 31.9, 3.2, 4.6, 3, 1, WH, .2, 3); blob(G.straw, 23.5, 15.8, 31.9, 2, 2.2, 2, 1, WH, .15, 5);
    return 62;
  },
  range(G) {
    decal(G, 132);
    const D = gr(.5), P = gr(.86);
    G.wood.box(-41, 0, -41, 41, 26, -37, P);
    G.wood.box(-41, 0, -37, -38, 26, -7, P); G.wood.box(38, 0, -37, 41, 26, -7, P);
    for (const x of [-39.5, -20, 0, 20, 39.5]) G.wood.box(x - 1.5, 0, -9, x + 1.5, 26.2, -6, D);
    G.wood.box(-41.5, 23.5, -9.6, 41.5, 26.4, -5.4, D);
    gable(G.thatch, G.wood, 0, -23.5, 82, 35, 26.4, 15, 5, 'x', P);
    G.dirt.box(-38, 0, -37, 38, .3, -9, gr(.5));
    for (const x of [-26, -8, 10, 28]) { G.wood.box(x - .5, 14, -36.8, x + .5, 22, -36, gr(.4)); }
    target(G, -22, 24, 7.5); target(G, 14, 31, 7.5);
    G.straw.box(26, 0, 2, 36, 6, 10); G.straw.box(28, 6, 3, 35, 11, 9);
    flag(G, -40, 40, 0, 30, 10, 7);
    return 44;
  },
  stable(G) {
    decal(G, 132);
    const D = gr(.5), red = [.95, .72, .62];
    G.stone.box(-40, 0, -42, 40, 3, 12, gr(.75));
    G.wood.box(-38, 3, -40, 38, 25, 10, red, 32, 'tb');
    for (const x of [-38, 38]) for (const z of [-40, 10]) G.wood.box(x - 1.3, 3, z - 1.3, x + 1.3, 25.2, z + 1.3, D);
    G.wood.box(-39.2, 23.6, 9, 39.2, 25.4, 11.2, D); G.wood.box(37, 23.6, -41.2, 39.2, 25.4, 11.2, D);
    gable(G.thatch, G.wood, 0, -15, 76, 50, 25.4, 20, 5, 'x', red);
    G.dark.box(-11, 3, 10, 11, 21, 10.4, WH);
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -10.5 : .5, x1 = s < 0 ? -.5 : 10.5;
      G.wood.box(x0, 3, 10.3, x1, 20.4, 11, gr(.7));
      const b = new GB(); b.box(-6.6, -.6, -.25, 6.6, .6, .25, D); G.wood.append(b, T((x0 + x1) / 2, 11.7, 11.1).multiply(_m.makeRotationZ(s * 1.05)));
    }
    G.wood.box(-12.3, 3, 10, -11, 22.5, 11.4, D); G.wood.box(11, 3, 10, 12.3, 22.5, 11.4, D); G.wood.box(-12.3, 21, 10, 12.3, 22.5, 11.6, D);
    G.dark.box(38, 30, -19, 38.4, 37, -11, WH); G.straw.box(38.2, 30, -18.5, 40, 31.5, -11.5, WH);
    for (let x = -44; x <= 44; x += 11) G.wood.box(x - .8, 0, 37.2, x + .8, 9, 38.8, D);
    for (let z = 15; z < 38; z += 11.5) { G.wood.box(-44.8, 0, z - .8, -43.2, 9, z + .8, D); G.wood.box(43.2, 0, z - .8, 44.8, 9, z + .8, D); }
    for (const y of [4, 7.4]) { G.wood.box(-44.5, y, 37.5, 44.5, y + 1, 38.5, gr(.6)); G.wood.box(-44.5, y, 13, -43.5, y + 1, 38, gr(.6)); G.wood.box(43.5, y, 13, 44.5, y + 1, 38, gr(.6)); }
    blob(G.straw, 29, 2, 24, 8, 5.5, 7, 1, WH, .25, 7);
    G.wood.box(-33, 0, 20, -19, 4.2, 25.5, gr(.68)); G.plain.box(-32.3, 3.4, 20.7, -19.7, 3.9, 24.8, lin(0x3d6f8a));
    return 52;
  },
  store(G) {
    decal(G, 82);
    const D = gr(.5);
    for (const x of [-20, 20]) for (const z of [-15, 15]) G.wood.box(x - 1.4, 0, z - 1.4, x + 1.4, 20.2, z + 1.4, D);
    G.wood.box(-20, 0, -16.5, 20, 18, -14, gr(.82));
    gable(G.wood, G.wood, 0, 0, 40, 30, 20.2, 11, 4, 'x', gr(.82), 32, gr(.58));
    logs(G, -10, -4, 13);
    blob(G.rock, 9, 2, -6, 6, 3.6, 5, 1, WH, .3, 11);
    const r = Sim.rng32(41); for (let i = 0; i < 8; i++) blob(G.gold, 9 + (r() - .5) * 8, 3.6 + r() * 2, -6 + (r() - .5) * 6, 1.2, 1, 1.2, 0, WH, .3, i);
    blob(G.plain, 12, 2.8, 8, 2.6, 3, 2.4, 1, lin(0xcbb08a), .15, 3); blob(G.plain, 7.5, 2.6, 10, 2.4, 2.8, 2.3, 1, lin(0xc2a47c), .15, 4);
    G.wood.box(-4, 0, 7, 3, 6, 13, gr(.75));
    G.cloth.box(-19, 15.2, 15.6, 19, 18.4, 16.2, WH);
    return 34;
  },
  tower(G) {
    decal(G, 50);
    const D = gr(.5);
    G.stone.box(-14, 0, -14, 14, 6, 14, gr(.78));
    G.stone.box(-11, 6, -11, 11, 67, 11, WH, 32, 'tb');
    for (const y of [28, 46]) { G.dark.box(-.8, y, 10.8, .8, y + 6, 11.3, WH); G.dark.box(10.8, y, -.8, 11.3, y + 6, .8, WH); }
    door(G, 'z', 11, 0, 6, 5.5, 9);
    G.wood.box(-15, 67, -15, 15, 70, 15, D);
    for (const a of [-14, 0, 14]) for (const b of [-14, 14]) { G.wood.box(a - .7, 70, b - .7, a + .7, 75, b + .7, D); G.wood.box(b - .7, 70, a - .7, b + .7, 75, a + .7, D); }
    G.wood.box(-14.7, 74, 13.3, 14.7, 75.2, 14.7, gr(.6)); G.wood.box(13.3, 74, -14.7, 14.7, 75.2, 14.7, gr(.6)); G.wood.box(-14.7, 74, -14.7, 14.7, 75.2, -13.3, gr(.6)); G.wood.box(-14.7, 74, -14.7, -13.3, 75.2, 14.7, gr(.6));
    for (const x of [-14, 14]) for (const z of [-14, 14]) G.wood.box(x - .9, 70, z - .9, x + .9, 83, z + .9, D);
    hip(G.slate, 0, 0, 30, 30, 83, 17, 2);
    flag(G, 0, 0, 99, 13, 9, 6);
    return 114;
  },
  /* Castle Age Town Center: all stone, round corner towers, a gatehouse and a taller keep. */
  tc2(G) {
    decal(G, 140);
    const D = gr(.5);
    G.stone.box(-46, 0, -46, 46, 4, 46, gr(.74));
    G.stone.box(-12, 0, 46, 12, 2.2, 51, gr(.78));
    G.stone.box(-37, 4, -37, 37, 30, 37, WH, 32, 'tb');
    for (const x of [-37, 37]) for (const z of [-37, 37]) { cyl(G.stone, x, 4, z, 7.6, 6.9, 40, 12, gr(.92)); cyl(G.stone, x, 43.4, z, 8.2, 8.2, 2.6, 12, gr(.74), 32, 'tb'); cyl(G.slate, x, 46, z, 8.8, 0, 15, 12, WH); }
    G.stone.box(-35, 29, -35, 35, 31.6, 35, gr(.72));
    G.stone.box(-33, 31.6, -33, 33, 46, 33, gr(.95), 32, 'tb');
    for (let i = 0; i < 6; i++) { const a = -27.5 + i * 11; for (const [x0, z0, x1, z1] of [[a - 2.4, 33, a + 2.4, 35.6], [33, a - 2.4, 35.6, a + 2.4]]) G.stone.box(x0, 31.6, z0, x1, 35.4, z1, gr(.86)); }
    froof(G.tile, 0, 0, 36, 36, 45.6, 16, 16, 58);
    G.stone.box(-17, 46, -17, 17, 102, 17, WH, 32, 'b');
    G.stone.box(-19, 99.6, -19, 19, 103, 19, gr(.76));
    for (let i = 0; i < 4; i++) { const a = -13.5 + i * 9; G.stone.box(a - 2.2, 103, 15.6, a + 2.2, 108, 19, gr(.9)); G.stone.box(15.6, 103, a - 2.2, 19, 108, a + 2.2, gr(.9)); G.stone.box(a - 2.2, 103, -19, a + 2.2, 108, -15.6, gr(.9)); G.stone.box(-19, 103, a - 2.2, -15.6, 108, a + 2.2, gr(.9)); }
    hip(G.slate, 0, 0, 30, 30, 108, 24, 1.6);
    flag(G, 0, 0, 132, 18, 15, 9);
    win(G, 'z', 17, 0, 84, 5, 10); win(G, 'x', 17, 0, 84, 5, 10); win(G, 'z', 17, 0, 62, 4, 7); win(G, 'x', 17, 0, 62, 4, 7);
    for (const y of [12, 20]) for (const a of [-26, -16, 16, 26]) { G.dark.box(a - .8, y, 36.9, a + .8, y + 5, 37.4, WH); G.dark.box(36.9, y, a - .8, 37.4, y + 5, a + .8, WH); }
    G.stone.box(-12.5, 4, 37, 12.5, 32, 43, gr(.95));
    for (const a of [-10, -3.5, 3, 9.5]) G.stone.box(a - 1.6, 32, 40, a + 1.6, 35.6, 43, gr(.88));
    door(G, 'z', 43, 0, 4, 11, 16);
    banner(G, 'z', 37, -24, 28, 8, 16); banner(G, 'z', 37, 24, 28, 8, 16); banner(G, 'x', 37, -14, 28, 8, 16); banner(G, 'x', 37, 14, 28, 8, 16);
    for (const [x, z] of [[44, 42], [40.6, 44.6]]) cyl(G.wood, x, 4, z, 2.3, 2.3, 5, 8, gr(.7), 16, 't', gr(.9));
    return 150;
  },
  /* Blacksmith: a timber workshop with a big chimney, an open forge shed, anvil, quench barrel and a rack of shields. */
  smith(G) {
    decal(G, 128);
    const D = gr(.5);
    G.stone.box(-42, 0, -42, 42, 3, 24, gr(.76));
    G.stone.box(-38, 3, -40, 38, 13, -6, WH, 32, 'tb');
    G.plaster.box(-38, 13, -40, 38, 27, -6, WH, 32, 'tb');
    for (const x of [-38, -13, 13, 38]) for (const z of [-40, -6]) G.wood.box(x - 1.3, 13, z - 1.3, x + 1.3, 27.2, z + 1.3, D);
    G.wood.box(-39.2, 12.4, -7.2, 39.2, 14, -4.8, D); G.wood.box(36.8, 12.4, -41.2, 39.2, 14, -4.8, D);
    gable(G.tile, G.plaster, 0, -23, 76, 34, 27.4, 15, 4, 'x');
    win(G, 'x', 38, -23, 20, 6, 6, true); win(G, 'z', -6, 30, 20, 6, 6, true);
    // forge shed under a lean-to
    for (const x of [-36, -10, 16]) G.wood.box(x - 1.4, 3, 18, x + 1.4, 19.4, 20.8, D);
    G.wood.box(-38, 17.8, 17.6, 18, 19.8, 21.2, D);
    G.tile.poly([[-40, 19.2, 24], [20, 19.2, 24], [20, 27.6, -5.4], [-40, 27.6, -5.4]], WH);
    G.wood.poly([[20, 19.2, 24], [-40, 19.2, 24], [-40, 18.2, 24], [20, 18.2, 24]], D);
    G.wood.poly([[20, 18.2, 24], [20, 27, -5.4], [20, 27.6, -5.4], [20, 19.2, 24]], D);
    G.stone.box(-32, 3, -6, -14, 11, 8, gr(.82)); G.glow.box(-30, 11, -4, -16, 11.8, 6, WH);
    blob(G.glow, -23, 12, 1, 4, 1.2, 3, 1, WH, .3, 4);
    G.stone.box(-33, 15, -6, -13, 17, 9, gr(.7)); G.stone.box(-28, 17, -6, -18, 22, 4, gr(.8));
    G.stone.box(-28, 3, -12, -18, 60, -4, gr(.9)); G.stone.box(-29, 58, -13, -17, 61, -3, gr(.7)); G.dark.box(-26.5, 60.6, -10.5, -19.5, 61.3, -5.5, WH);
    // anvil on a stump, quench barrel, coal heap
    cyl(G.wood, 2, 3, 10, 3.6, 3.3, 6, 10, gr(.72), 16, 't', lin(0xc9a26b));
    G.metal.box(-1.8, 9, 8.4, 6.2, 11, 11.6, gr(.42)); G.metal.box(.4, 7.6, 9, 4, 9, 11, gr(.36)); G.metal.box(-5, 9.6, 9.2, -1.8, 10.6, 10.8, gr(.42));
    cyl(G.wood, 12, 3, 12, 3.8, 3.4, 7.6, 10, gr(.62), 16, 't'); cyl(G.plain, 12, 10.4, 12, 3.1, 3.1, .25, 10, lin(0x3d6f8a), 16, 't');
    blob(G.plain, -36, 3, 13, 4.6, 2.8, 4, 1, gr(.16), .35, 6);
    // shields and spears on the workshop wall
    for (let i = 0; i < 2; i++) { const sh = new GB(); cyl(sh, 0, 0, 0, 3.1, 3.1, .6, 12, gr(.55), 32, 'tb', WH); blob(sh, 0, .6, 0, .8, .4, .8, 1, gr(.6)); G.cloth.append(sh, T(26 + i * 8, 16, -5.6).multiply(_m.makeRotationX(Math.PI / 2))); }
    for (let i = 0; i < 3; i++) { const sp = new GB(); cyl(sp, 0, 0, 0, .3, .3, 15, 5, lin(0x6b4a2b)); cyl(sp, 0, 15, 0, .7, 0, 2.6, 5, gr(1.2)); G.metal.append(sp, T(23 + i * 6, 3, -4.6).multiply(_m.makeRotationX(-.12))); }
    return 62;
  },
  /* Monastery: a stone church with an apse and bell tower, and a walled herb garden with a well. */
  monastery(G) {
    decal(G, 134);
    const D = gr(.5);
    G.stone.box(-44, 0, -42, 30, 3, 8, gr(.74));
    G.stone.box(-36, 3, -30, 18, 32, 4, WH, 32, 'tb');
    gable(G.slate, G.stone, -9, -13, 54, 34, 32, 18, 3, 'x');
    cyl(G.stone, -36, 3, -13, 12.5, 12.5, 25, 14, WH); cyl(G.slate, -36, 27.6, -13, 14.2, 0, 12, 14, WH, 32, 'b', gr(.5));
    for (const x of [-30, -17, -4, 9]) { G.stone.box(x - 1.8, 3, 4, x + 1.8, 21, 7.4, gr(.84)); G.stone.box(x - 1.8, 21, 4, x + 1.8, 23, 5.6, gr(.78)); }
    for (const x of [-23.5, -10.5, 2.5]) { G.dark.box(x - 1.9, 12, 3.8, x + 1.9, 25, 4.4, WH); G.dark.box(x - 1.2, 25, 3.8, x + 1.2, 26.4, 4.4, WH); }
    door(G, 'x', 18, -13, 3, 9, 14);
    { const rw = new GB(); cyl(rw, 0, 0, 0, 3.4, 3.4, .6, 14, WH, 32, 't'); G.dark.append(rw, T(18.3, 24.5, -13).multiply(_m.makeRotationZ(-Math.PI / 2))); const rr = new GB(); cyl(rr, 0, 0, 0, 4.4, 4.4, .5, 14, gr(.8), 32, 't'); G.stone.append(rr, T(18.1, 24.5, -13).multiply(_m.makeRotationZ(-Math.PI / 2))); }
    banner(G, 'x', 18, -24, 25, 5, 10); banner(G, 'x', 18, -2, 25, 5, 10);
    // bell tower
    G.stone.box(21, 3, -41, 37, 66, -25, WH, 32, 'tb');
    for (const y of [24, 38]) { G.dark.box(28.2, y, -25.2, 29.8, y + 6, -24.6, WH); G.dark.box(36.8, y, -33.8, 37.4, y + 6, -32.2, WH); }
    G.dark.box(24.5, 50, -25.3, 33.5, 61, -24.6, WH); G.dark.box(36.9, 50, -37.5, 37.5, 61, -28.5, WH);
    blob(G.gold, 29, 54.5, -33, 2.8, 3.2, 2.8, 1, WH); cyl(G.gold, 29, 51, -33, 3.2, 3.6, 1, 10, WH);
    G.stone.box(20, 64, -42, 38, 67, -24, gr(.76));
    hip(G.slate, 29, -33, 18, 18, 67, 22, 1.4);
    cyl(G.gold, 29, 89, -33, .6, .35, 5, 6, WH); blob(G.gold, 29, 94.5, -33, 1.1, 1.1, 1.1, 0, WH);
    // walled garden with herb beds and a well
    for (const [x0, z0, x1, z1] of [[-40, 10, -37.6, 42], [-40, 39.6, -8, 42], [4, 39.6, 22, 42], [19.6, 10, 22, 42]]) G.stone.box(x0, 0, z0, x1, 5, z1, gr(.86));
    for (const [x0, x1] of [[-34, -14], [-6, 14]]) { G.dirt.box(x0, 0, 16, x1, 1.3, 24, gr(.62)); for (let i = 0; i < 5; i++) blob(G.leaf, x0 + 2 + i * (x1 - x0 - 4) / 4, 2, 20, 1.6, 1.4, 1.8, 0, WH, .2, i); }
    cyl(G.stone, -24, 0, 33, 4, 4, 4.4, 12, gr(.84), 16, 't'); cyl(G.dark, -24, 4.3, 33, 3, 3, .2, 12, WH, 16, 't');
    G.wood.box(-28.6, 4, 32.4, -27.6, 12.5, 33.6, D); G.wood.box(-20.4, 4, 32.4, -19.4, 12.5, 33.6, D); G.wood.box(-29, 12, 32.2, -19, 13, 33.8, D);
    return 95;
  },
  farm(G) {
    G.field.poly([[-31, .3, 31], [31, .3, 31], [31, .3, -31], [-31, .3, -31]], WH, 64, [.5, .5]);
    G.dirt.box(-32, 0, 30, 32, 1.1, 32, gr(.8)); G.dirt.box(30, 0, -32, 32, 1.1, 32, gr(.8)); G.dirt.box(-32, 0, -32, 32, 1.1, -30, gr(.8)); G.dirt.box(-32, 0, -32, -30, 1.1, 32, gr(.8));
    cropsInto(G.crop, 3);
    return 8;
  },
};
/* Farm crops by how much food is left: 3 full, 2 half, 1 stubble, 0 bare tilled soil. */
function cropsInto(g, level) {
  if (!level) { g.box(-.1, .25, -.1, .1, .3, .1, gr(.3)); return g; }
  const r = Sim.rng32(5), hk = [0, .32, .62, 1][level], ripe = [0, .9, .55, .25][level];
  for (let row = 0; row < 7; row++) for (let i = 0; i < 9; i++) {
    const x = -26 + i * 6.5 + (r() - .5) * 1.6, z = -22 + row * 8 + (r() - .5);
    for (let k = 0; k < 3; k++) {
      const h = (4 + r() * 3) * hk, a = r() * 6.28, sk = r();
      if (level === 1 && sk < .45) continue;
      const cg = [0.44 + ripe * .3, 0.54 + ripe * .08, 0.16 + ripe * .02];
      cyl(g, x + Math.cos(a) * .9, .3, z + Math.sin(a) * .9, .75, 0, h, 4, cg, 16);
      if (level === 3 && sk > .5) blob(g, x + Math.cos(a) * .9, .3 + h * .86, z + Math.sin(a) * .9, .42, .9, .42, 0, lin(0xc9a84a));
    }
  }
  return g;
}
const cropGeo = {};
function farmCrops(level) { return cropGeo[level] || (cropGeo[level] = cropsInto(new GB(), level).geo()); }
const BH = {};
const cache = {};
function building(k) {
  if (cache[k]) return cache[k];
  const G = newSet(), H = BUILD[k](G); BH[k] = H;
  return cache[k] = { H, parts: toParts(G) };
}
/* Construction: footings and stakes, then a timber frame sized to each building's walls and roof. */
const FRAME = { house: [0, 0, 44, 36, 23.6, 17, 'x'], tc: [0, 0, 74, 74, 42, 0, 'tc'], barracks: [0, -13, 80, 54, 30, 20, 'x'], range: [0, -24, 82, 34, 26, 15, 'x'], stable: [0, -15, 76, 50, 25, 20, 'x'], store: [0, 0, 40, 30, 20.2, 11, 'x'], tower: [0, 0, 24, 24, 70, 0, 'tower'], smith: [0, -23, 76, 34, 27.4, 15, 'x'], monastery: [-9, -13, 54, 34, 32, 18, 'x'] };
const conCache = {};
function construct(k) {
  if (conCache[k]) return conCache[k];
  const f = FRAME[k]; if (!f) return conCache[k] = null;
  const [cx, cz, sx, sz, h, rh, kind] = f, hx = sx / 2, hz = sz / 2, G = newSet(), fr = new GB(), D = gr(.95), L = gr(1.12), r = Sim.rng32(k.length * 31 + 7);
  const post = (x, z, y0, y1, w) => { w = w || .9; fr.box(cx + x - w, y0, cz + z - w, cx + x + w, y1, cz + z + w, D); };
  const beam = (x0, z0, x1, z1, y, w) => { w = w || .7; fr.box(cx + Math.min(x0, x1) - w, y - w, cz + Math.min(z0, z1) - w, cx + Math.max(x0, x1) + w, y + w, cz + Math.max(z0, z1) + w, L); };
  const brace = (x0, y0, z0, x1, y1, z1) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dx, dy, dz), b = new GB(); b.box(-.5, 0, -.5, .5, len, .5, D); const m = T(cx + x0, y0, cz + z0); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len)); m.multiply(_m.makeRotationFromQuaternion(q)); fr.append(b, m); };
  const sides = (X, Z, y0, y1, step) => {
    const nx = Math.max(1, Math.round(2 * X / step)), nz = Math.max(1, Math.round(2 * Z / step));
    for (let i = 0; i <= nx; i++) { const x = -X + i * 2 * X / nx; post(x, -Z, y0, y1); post(x, Z, y0, y1); }
    for (let i = 1; i < nz; i++) { const z = -Z + i * 2 * Z / nz; post(-X, z, y0, y1); post(X, z, y0, y1); }
    for (const y of [y0 + (y1 - y0) * .48, y1]) { beam(-X, -Z, X, -Z, y); beam(-X, Z, X, Z, y); beam(-X, -Z, -X, Z, y); beam(X, -Z, X, Z, y); }
    for (let i = 0; i < nx; i++) { const x0 = -X + i * 2 * X / nx, x1 = x0 + 2 * X / nx; if (i % 2) { brace(x0, y0, Z + .2, x1, y0 + (y1 - y0) * .48, Z + .2); brace(x1, y0, -Z - .2, x0, y0 + (y1 - y0) * .48, -Z - .2); } }
    for (let i = 0; i < nz; i++) { const z0 = -Z + i * 2 * Z / nz, z1 = z0 + 2 * Z / nz; if (!(i % 2)) { brace(X + .2, y0, z0, X + .2, y0 + (y1 - y0) * .48, z1); brace(-X - .2, y0, z1, -X - .2, y0 + (y1 - y0) * .48, z0); } }
  };
  let top = h;
  if (kind === 'x') {
    sides(hx, hz, 0, h, 13);
    const n = Math.max(2, Math.round(sx / 12));
    for (let i = 0; i <= n; i++) { const x = -hx + i * sx / n; brace(x, h, -hz, x, h + rh, 0); brace(x, h, hz, x, h + rh, 0); }
    beam(-hx, 0, hx, 0, h + rh); top = h + rh;
  } else if (kind === 'tc') {
    sides(37, 37, 0, 42, 14); sides(15, 15, 42, 86, 15); beam(-37, -37, 37, -37, 26); top = 86;
  } else { sides(12, 12, 0, 70, 12); sides(12, 12, 0, 35, 12); top = 70; }
  // footing: a low stone curb, corner stakes with string, and the materials waiting to go up
  const fx = hx + 1.5, fz = hz + 1.5;
  for (const [x0, z0, x1, z1] of [[-fx, -fz, fx, -fz + 2.4], [-fx, fz - 2.4, fx, fz], [-fx, -fz, -fx + 2.4, fz], [fx - 2.4, -fz, fx, fz]]) G.stone.box(cx + x0, 0, cz + z0, cx + x1, 1.3, cz + z1, gr(.8));
  for (const [x, z] of [[-fx - 2, -fz - 2], [fx + 2, -fz - 2], [fx + 2, fz + 2], [-fx - 2, fz + 2]]) G.wood.box(cx + x - .4, 0, cz + z - .4, cx + x + .4, 6, cz + z + .4, gr(.75));
  for (const [x0, z0, x1, z1] of [[-fx - 2, -fz - 2, fx + 2, -fz - 2], [fx + 2, -fz - 2, fx + 2, fz + 2], [-fx - 2, fz + 2, fx + 2, fz + 2], [-fx - 2, -fz - 2, -fx - 2, fz + 2]]) G.plain.box(cx + Math.min(x0, x1) - .08, 4.6, cz + Math.min(z0, z1) - .08, cx + Math.max(x0, x1) + .08, 4.75, cz + Math.max(z0, z1) + .08, lin(0xe8dcc0));
  const px = cx + fx - 9, pz = cz + fz + 7;
  logs(G, px - 8, pz - 2, 12);
  for (let i = 0; i < 7; i++) { const x = px + 6 + (i % 3) * 3.4 - 3, z = pz - 4 + ((i / 3) | 0) * 3.2, y = i > 4 ? 2.4 : 0; G.stone.box(x - 1.5, y, z - 1.4, x + 1.5, y + 2.3, z + 1.4, gr(.75 + r() * .25)); }
  return conCache[k] = { found: toParts(G), frame: fr.geo(), top };
}
function rubble(w) {
  const G = newSet(), r = Sim.rng32(w * 97 + 3), R = w * 14;
  for (let i = 0; i < 10 + w * 10; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * R, s = 2.4 + r() * 4 * Math.min(2, w); blob(G.stone, Math.cos(a) * d, s * .25, Math.sin(a) * d, s, s * (.45 + r() * .4), s * (.8 + r() * .4), 0, gr(.5 + r() * .3), .35, i * 7); }
  for (let i = 0; i < 3 + w * 3; i++) { const b = new GB(), L = 8 + r() * 6 * w; b.box(-L / 2, -.8, -.8, L / 2, .8, .8, gr(.2)); G.wood.append(b, T((r() - .5) * R * 1.4, 1.2 + r() * 2, (r() - .5) * R * 1.4).multiply(_m.makeRotationY(r() * 6.28)).multiply(_m2.makeRotationZ((r() - .5) * .6))); }
  return toParts(G);
}
/* ---------- nature ---------- */
/* Leaf cards scattered over a crown blob: they poke out past the core so the outline is ragged. */
function cards(g, cx, cy, cz, rx, ry, rz, n, size, r, sprite, lo, hi) {
  for (let i = 0; i < n; i++) {
    let dx, dy, dz; do { dx = r() * 2 - 1; dy = r() * 2 - 1; dz = r() * 2 - 1; } while (dx * dx + dy * dy + dz * dz > 1 || dy < -.55);
    const d = nrm([dx, dy, dz]), k = .8 + r() * .32, p = [cx + d[0] * rx * k, cy + d[1] * ry * k, cz + d[2] * rz * k];
    const yaw = r() * 6.283, el = .35 + r() * .8, n0 = nrm([Math.cos(yaw) * Math.cos(el) * .7 + d[0] * .5, Math.sin(el) * .7 + d[1] * .5, Math.sin(yaw) * Math.cos(el) * .7 + d[2] * .5]);
    let ax = nrm(cross(n0, Math.abs(n0[1]) > .95 ? [1, 0, 0] : [0, 1, 0])); const roll = r() * 6.283, ay0 = cross(n0, ax);
    ax = [ax[0] * Math.cos(roll) + ay0[0] * Math.sin(roll), ax[1] * Math.cos(roll) + ay0[1] * Math.sin(roll), ax[2] * Math.cos(roll) + ay0[2] * Math.sin(roll)]; const ay = cross(n0, ax);
    const h = size * (.75 + r() * .5) / 2, sx = sprite != null ? sprite : (r() * 3) | 0, u0 = (sx % 2) * .5, v0 = (sx >> 1) * .5;
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [p[0] + (ax[0] * a + ay[0] * b) * h, p[1] + (ax[1] * a + ay[1] * b) * h, p[2] + (ax[2] * a + ay[2] * b) * h]);
    const shade = lo + (hi - lo) * Math.max(0, Math.min(1, (d[1] + .6) / 1.5)) * (.85 + r() * .3), cl = [shade, shade, shade];
    const uv = [[u0 + .01, v0 + .49], [u0 + .49, v0 + .49], [u0 + .49, v0 + .01], [u0 + .01, v0 + .01]];
    g.vtx(q[0], d, uv[0], cl); g.vtx(q[1], d, uv[1], cl); g.vtx(q[2], d, uv[2], cl);
    g.vtx(q[0], d, uv[0], cl); g.vtx(q[2], d, uv[2], cl); g.vtx(q[3], d, uv[3], cl);
  }
}
function trees() {
  const ao = (lo, hi, y0, y1) => (d, p) => { const k = lo + Math.max(0, Math.min(1, (p[1] - y0) / (y1 - y0))) * (hi - lo) + d[1] * .1; return [k, k, k]; };
  const out = [], branch = (t, a, y, len, tilt, r0) => { const b = new GB(); cyl(b, 0, 0, 0, r0, r0 * .35, len, 5, WH, 16); t.append(b, M4().makeTranslation(0, y, 0).multiply(_m.makeRotationY(a)).multiply(_m2.makeRotationZ(-tilt))); };
  const broad = (seed, trunkH, trunkR, blobs, density, bark) => {
    const r = Sim.rng32(seed), t = new GB(), c = new GB(), l = new GB();
    cyl(t, 0, 0, 0, trunkR, trunkR * .62, trunkH, 8, bark || WH, 16);
    for (const a of [0, 2.1, 4.2]) { const r0 = new GB(); cyl(r0, 0, 0, 0, trunkR * .55, .3, 6, 5, bark || WH, 16); t.append(r0, M4().makeRotationY(a + r()).multiply(T(trunkR * .7, 0, 0)).multiply(_m.makeRotationZ(-1.0))); }
    for (let i = 0; i < 4; i++) branch(t, r() * 6.28, trunkH * (.62 + r() * .3), 7 + r() * 5, .7 + r() * .4, trunkR * .42);
    blobs.forEach((b, i) => { blob(c, b[0], b[1], b[2], b[3] * .88, b[4] * .86, b[5] * .88, 1, WH, .32, seed + i * 13, null, ao(.42, .95, trunkH - 4, trunkH + 22), 18); cards(l, b[0], b[1], b[2], b[3], b[4], b[5], Math.round(density * (b[3] + b[4]) / 2), 8.5, r, null, .55, 1.12); });
    return { trunk: t.geo(), crown: c.geo(), leaves: l.geo() };
  };
  out.push(broad(11, 28, 2.6, [[0, 41, 0, 14, 11, 14], [-8, 34, 4, 9.5, 8, 9.5], [7, 35, -5, 10, 8.5, 10], [5, 32, 7, 8.5, 7.5, 8.5], [-5, 33, -7, 8.5, 7.5, 8.5], [1, 48, 1, 9, 7, 9]], 1.9));
  { const r = Sim.rng32(23), t = new GB(), c = new GB(), l = new GB(); cyl(t, 0, 0, 0, 2.1, .7, 40, 7, WH, 16);
    [[13.5, 12, 15], [11.4, 20, 14], [9, 28, 13], [6.4, 35.5, 12], [3.6, 42.5, 10]].forEach(([rr, y, h], i) => { coneJag(c, 0, y, 0, rr * .92, h, 10, i * 7 + 3); for (let j = 0; j < Math.round(rr * 1.3); j++) { const a = r() * 6.283, d = rr * (.78 + r() * .2), lc = new GB(); cards(lc, Math.cos(a) * d * .7, y + 1.5 + r() * 2, Math.sin(a) * d * .7, rr * .35, 1.8, rr * .35, 1, 7.5, r, 3, .5, 1.05); l.append(lc, M4()); } });
    out.push({ trunk: t.geo(), crown: c.geo(), leaves: l.geo() }); }
  out.push(broad(31, 30, 1.6, [[0, 41, 0, 8.5, 13, 8.5], [3, 31, -2, 7, 8, 7], [-3, 33, 3, 6.5, 8, 6.5]], 2.1, [1.75, 1.7, 1.6]));
  out.push(broad(47, 32, 2.3, [[2, 44, 1, 12, 12, 11], [-7, 38, -3, 9, 9, 9], [8, 37, 5, 8.5, 8, 8.5], [-2, 52, -2, 8, 7, 8], [4, 30, -6, 7, 6.5, 7]], 1.8));
  out.push(broad(59, 12, 1.5, [[0, 18, 0, 8.5, 7.5, 8.5], [3.5, 14, 2.5, 6, 5, 6], [-3.2, 15, -2, 6, 5.5, 6]], 2.0));
  return out;
}
function resources() {
  const ao = (lo, hi, y1) => (d, p) => { const k = lo + Math.max(0, Math.min(1, p[1] / y1)) * (hi - lo); return [k, k, k]; };
  const rock = new GB(), nug = new GB();
  blob(rock, 0, 2.5, 0, 9, 6.5, 8, 1, WH, .45, 3, null, ao(.6, 1.1, 9)); blob(rock, -5, 2, 5, 6, 4.5, 5.5, 1, gr(.9), .4, 8, null, ao(.55, 1, 6)); blob(rock, 6, 1.5, 5, 5, 3.5, 5, 1, gr(.95), .4, 12, null, ao(.55, 1, 5));
  const r = Sim.rng32(77);
  for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = r() * 8, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 2.5 + 6.5 * Math.sqrt(Math.max(0, 1 - (d / 9.6) * (d / 9.6))) - .5, s = 1.5 + r() * 1.4; blob(nug, x, y, z, s, s * .75, s, 0, WH, .45, i * 3); }
  for (const [cx, cz, rr, hh] of [[-5, 5, 6, 4.5], [6, 5, 5, 3.5]]) for (let i = 0; i < 5; i++) { const a = r() * 6.28, d = r() * rr * .7, y = 2 + hh * Math.sqrt(Math.max(0, 1 - (d / rr) * (d / rr))) - .4, s = 1.3 + r(); blob(nug, cx + Math.cos(a) * d, y, cz + Math.sin(a) * d, s, s * .75, s, 0, WH, .45, i * 7 + 1); }
  const leaf = new GB(), berry = new GB();
  blob(leaf, 0, 5.5, 0, 9, 6.5, 8.5, 1, WH, .35, 5, null, ao(.45, 1.15, 11)); blob(leaf, -5.5, 4, 4, 6, 4.5, 6, 1, WH, .35, 9, null, ao(.45, 1.1, 8)); blob(leaf, 6, 4, -3, 6, 5, 6, 1, WH, .35, 13, null, ao(.45, 1.1, 8));
  const bc = [lin(0xc0283e), lin(0x9b1f45), lin(0xd84050)];
  for (let i = 0; i < 30; i++) { const a = r() * 6.28, el = r() * 1.1; const dx = Math.cos(a) * Math.cos(el), dy = Math.sin(el), dz = Math.sin(a) * Math.cos(el); blob(berry, dx * 8.6, 5.5 + dy * 6.3, dz * 8.2, 1, 1, 1, 0, bc[i % 3]); }
  const stump = new GB(); cyl(stump, 0, 0, 0, 2.7, 2.3, 3.2, 8, WH, 16, 't', lin(0xd8b47c, 1.3));
  return { rock: rock.geo(), nug: nug.geo(), bush: leaf.geo(), berry: berry.geo(), stump: stump.geo() };
}
function decor() {
  const rock = new GB(); blob(rock, 0, .7, 0, 3, 2, 2.6, 0, WH, .5, 3);
  const tuft = new GB(), r = Sim.rng32(9);
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 2.2; cyl(tuft, Math.cos(a) * d, 0, Math.sin(a) * d, .5, 0, 2.8 + r() * 2.6, 3, lin(0x48702a), 16); }
  const fl = new GB(); for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = r() * 3; blob(fl, Math.cos(a) * d, 1 + r() * .8, Math.sin(a) * d, .8, .55, .8, 0, WH); }
  const shrub = new GB(); blob(shrub, 0, 3, 0, 5, 3.6, 5, 1, WH, .35, 9, null, (d, p) => { const k = .5 + p[1] / 6 * .6; return [k, k, k]; }); blob(shrub, 3.2, 2.3, 2, 3.5, 2.6, 3.5, 1, WH, .35, 4, null, (d, p) => { const k = .5 + p[1] / 5 * .6; return [k, k, k]; });
  const reeds = new GB(), rr = Sim.rng32(19);
  for (let i = 0; i < 13; i++) { const a = rr() * 6.28, d = rr() * 2.4, h = 5 + rr() * 6, b = new GB(); cyl(b, 0, 0, 0, .3, 0, h, 3, lin(0x55702e), 16); for (let j = 0; j < b.c.length; j += 3) { const t = b.p[j + 1] / h; b.c[j] = .55 + t * .5; b.c[j + 1] = .62 + t * .35; b.c[j + 2] = .45 + t * .1; } reeds.append(b, M4().makeTranslation(Math.cos(a) * d, 0, Math.sin(a) * d).multiply(_m.makeRotationZ((rr() - .5) * .5)).multiply(_m2.makeRotationX((rr() - .5) * .5))); }
  for (let i = 0; i < 3; i++) { const a = rr() * 6.28, d = rr() * 1.6, h = 7 + rr() * 3, x = Math.cos(a) * d, z = Math.sin(a) * d; cyl(reeds, x, 0, z, .14, .1, h, 3, lin(0x6a7a3a)); cyl(reeds, x, h, z, .42, .42, 1.8, 6, lin(0x5a3a1e), 16, 't'); }
  return { rock: rock.geo(), tuft: tuft.geo(), flowers: fl.geo(), shrub: shrub.geo(), reeds: reeds.geo() };
}
function arrowGeo() { const g = new GB(); const t = new GB(); cyl(t, 0, -6, 0, .26, .26, 12, 4, lin(0x7a5a36)); cyl(t, 0, 6, 0, .7, 0, 2.2, 4, gr(.75)); t.box(-.9, -6.4, -.08, .9, -3.8, .08, lin(0xe8e0cc)); t.box(-.08, -6.4, -.9, .08, -3.8, .9, lin(0xe8e0cc)); g.append(t, M4().makeRotationZ(-Math.PI / 2)); return g.geo(); }
function ringGeo() { const g = new THREE.RingGeometry(.84, 1, 40); g.rotateX(-Math.PI / 2); return g; }
function frameGeo() { const g = new GB(), o = 1, i = .93, y = 0; g.poly([[-o, y, o], [o, y, o], [o, y, i], [-o, y, i]]); g.poly([[-o, y, -i], [o, y, -i], [o, y, -o], [-o, y, -o]]); g.poly([[i, y, i], [o, y, i], [o, y, -i], [i, y, -i]]); g.poly([[-o, y, i], [-i, y, i], [-i, y, -i], [-o, y, -i]]); return g.geo(); }
function rallyGeo() { const g = new GB(); cyl(g, 0, 0, 0, .5, .4, 20, 5, gr(.3)); g.box(.4, 13, -.2, 8.6, 19.4, .2, WH); return g.geo(); }
return { building, construct, farmCrops, rubble, trees, resources, decor, arrowGeo, ringGeo, frameGeo, rallyGeo, BH, lin, GB, helpers: { cyl, blob, tbox, prism, coneJag, newSet, toParts, T, M4 } };
})();
