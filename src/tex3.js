/* Emberhold textures: painted on canvases at start-up, then handed to the 3D renderer. */
const TEX3 = (() => {
'use strict';
const cnv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rng = a => Sim.rng32(a);
function h2(x, y, s) { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
function vn(x, y, s, P) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, w = a => P ? ((a % P) + P) % P : a;
  const a = h2(w(xi), w(yi), s), b = h2(w(xi + 1), w(yi), s), c = h2(w(xi), w(yi + 1), s), d = h2(w(xi + 1), w(yi + 1), s);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct, P) { let t = 0, amp = .5, f = 1, nm = 0; for (let i = 0; i < oct; i++) { t += vn(x * f, y * f, s + i * 31, P ? P * f : 0) * amp; nm += amp; amp *= .5; f *= 2; } return t / nm; }
function pix(c, fn) {
  const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), a = d.data, W = c.width, H = c.height;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const v = fn(x, y, a[i], a[i + 1], a[i + 2]); if (v) { a[i] = v[0]; a[i + 1] = v[1]; a[i + 2] = v[2]; a[i + 3] = v.length > 3 ? v[3] : 255; } }
  g.putImageData(d, 0, 0);
}
function wrap(S, x, y, m, fn) { for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) { const px = x + ox, py = y + oy; if (px < S && px + m > 0 && py < S && py + m > 0) fn(px, py); } }
function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
const C = (r, g, b, a) => a == null ? 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')' : 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + a + ')';
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function stone(seed) {
  const S = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#58524a'; g.fillRect(0, 0, S, S);
  let y = 0;
  for (const rh of [46, 54, 42, 58, 56]) {
    const x0 = r() * 50; let x = x0;
    while (x < x0 + S - 1) {
      let w = 44 + r() * 58; if (x + w > x0 + S - 30) w = x0 + S - x;
      const k = .8 + r() * .32, t = r(), b = t < .45 ? [180, 171, 154] : t < .8 ? [160, 157, 149] : [192, 176, 147], fill = C(b[0] * k, b[1] * k, b[2] * k);
      const yy = y, ww = w;
      wrap(S, x, yy, Math.max(ww, rh) + 4, (px, py) => {
        rr(g, px + 2, py + 2, ww - 4, rh - 4, 7); g.fillStyle = fill; g.fill();
        const gd = g.createLinearGradient(px, py, px + ww * .25, py + rh);
        gd.addColorStop(0, 'rgba(255,248,230,.30)'); gd.addColorStop(.3, 'rgba(255,255,255,0)'); gd.addColorStop(.72, 'rgba(0,0,0,0)'); gd.addColorStop(1, 'rgba(25,18,10,.36)');
        g.fillStyle = gd; g.fill();
      });
      x += w;
    }
    y += rh;
  }
  pix(c, (x, y, R, G, B) => { const n = (fbm(x / 32, y / 32, seed, 3, 8) - .5) * 48 + (r() - .5) * 22; return [R + n, G + n, B + n * .9]; });
  return c;
}
function plaster(seed) {
  const S = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#ddd0b2'; g.fillRect(0, 0, S, S);
  pix(c, (x, y, R, G, B) => { const n = (fbm(x / 32, y / 32, seed, 4, 8) - .5) * 30 + (r() - .5) * 10, st = Math.max(0, fbm(x / 64, y / 64, seed + 5, 2, 4) - .58) * 70; return [R + n - st, G + n - st * 1.1, B + n * .9 - st * 1.3]; });
  const beam = (x, y, w, h) => {
    g.fillStyle = '#5b3d25'; g.fillRect(x, y, w, h);
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(25,14,6,.35)'; if (w > h) g.fillRect(x, y + r() * h, w, 1); else g.fillRect(x + r() * w, y, 1, h); }
    g.fillStyle = 'rgba(255,220,170,.12)'; if (w > h) g.fillRect(x, y, w, 2); else g.fillRect(x, y, 2, h);
    g.fillStyle = 'rgba(0,0,0,.25)'; if (w > h) g.fillRect(x, y + h - 2, w, 2); else g.fillRect(x + w - 2, y, 2, h);
  };
  const brace = (x0, y0, x1, y1, cx, cy, cw, ch) => {
    g.save(); g.beginPath(); g.rect(cx, cy, cw, ch); g.clip();
    g.strokeStyle = '#5b3d25'; g.lineWidth = 12; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = 'rgba(25,14,6,.4)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0 + 3, y0); g.lineTo(x1 + 3, y1); g.stroke();
    g.restore();
  };
  brace(8, 262, 122, 180, 8, 182, 114, 74); brace(248, 262, 134, 180, 136, 182, 112, 74);
  brace(8, 170, 64, 100, 8, 106, 112, 64); brace(120, 170, 64, 100, 8, 106, 112, 64);
  brace(136, 170, 192, 100, 136, 106, 112, 64); brace(248, 170, 192, 100, 136, 106, 112, 64);
  beam(0, 168, S, 14); beam(0, 94, S, 12);
  beam(-8, 0, 16, S); beam(S - 8, 0, 16, S); beam(120, 0, 16, S);
  return c;
}
function thatch(seed) {
  const S = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#98793f'; g.fillRect(0, 0, S, S);
  const pal = [[204, 170, 98], [186, 151, 80], [146, 114, 55], [220, 192, 122], [124, 93, 44], [172, 142, 82]];
  for (let band = 7; band >= 0; band--) {
    const y0 = band * 32;
    const gd = g.createLinearGradient(0, y0 + 26, 0, y0 + 38); gd.addColorStop(0, 'rgba(40,24,8,.5)'); gd.addColorStop(1, 'rgba(40,24,8,0)');
    g.fillStyle = gd; g.fillRect(0, y0 + 26, S, 12); if (band === 7) g.fillRect(0, -6, S, 12);
    for (let i = 0; i < 520; i++) {
      const x = r() * S, l = 12 + r() * 22, y = y0 + 30 - l * (.6 + r() * .4), a = (r() - .5) * .3, p = pal[(r() * pal.length) | 0];
      g.strokeStyle = C(p[0], p[1], p[2], .85); g.lineWidth = 1.1 + r() * 1.5;
      wrap(S, x, y, l + 6, (px, py) => { g.beginPath(); g.moveTo(px, py + l); g.lineTo(px + a * l, py); g.stroke(); });
    }
  }
  pix(c, (x, y, R, G, B) => { const n = (r() - .5) * 14; return [R + n, G + n, B + n]; });
  return c;
}
function tiles(seed) {
  const S = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed), rh = 32, tw = 25.6;
  g.fillStyle = '#4a2116'; g.fillRect(0, 0, S, S);
  for (let j = 8; j >= -1; j--) {
    const y = j * rh, off = (j & 1) * tw / 2;
    for (let i = -1; i <= 10; i++) {
      const x = i * tw + off, k = .8 + r() * .32, b = [176 * k, 90 * k, 58 * k];
      rr(g, x + 1, y - 3, tw - 2, rh + 6, [2, 2, tw / 2, tw / 2]);
      const gd = g.createLinearGradient(x, 0, x + tw, 0);
      gd.addColorStop(0, C(b[0] * .8, b[1] * .8, b[2] * .8)); gd.addColorStop(.3, C(b[0] * 1.18, b[1] * 1.15, b[2] * 1.1)); gd.addColorStop(.65, C(b[0], b[1], b[2])); gd.addColorStop(1, C(b[0] * .55, b[1] * .5, b[2] * .5));
      g.fillStyle = gd; g.fill();
      const sh = g.createLinearGradient(0, y - 3, 0, y + 8); sh.addColorStop(0, 'rgba(30,10,5,.55)'); sh.addColorStop(1, 'rgba(30,10,5,0)');
      g.fillStyle = sh; g.fill();
    }
  }
  pix(c, (x, y, R, G, B) => { const n = (fbm(x / 32, y / 32, seed, 2, 8) - .5) * 30 + (r() - .5) * 14; return [R + n, G + n * .8, B + n * .7]; });
  return c;
}
function slate(seed) {
  const S = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#2c3138'; g.fillRect(0, 0, S, S);
  for (let j = 8; j >= -1; j--) {
    const y = j * 32, off = (j & 1) * 16;
    for (let i = -1; i <= 8; i++) {
      const x = i * 32 + off, k = .82 + r() * .3, t = r() < .25 ? [104, 100, 112] : [92, 102, 114];
      rr(g, x + 1.5, y - 2, 29, 32, 3); g.fillStyle = C(t[0] * k, t[1] * k, t[2] * k); g.fill();
      const gd = g.createLinearGradient(0, y - 2, 0, y + 30); gd.addColorStop(0, 'rgba(0,0,0,.45)'); gd.addColorStop(.25, 'rgba(0,0,0,0)'); gd.addColorStop(.85, 'rgba(255,255,255,.06)'); gd.addColorStop(1, 'rgba(255,255,255,.16)');
      g.fillStyle = gd; g.fill();
    }
  }
  pix(c, (x, y, R, G, B) => { const n = (r() - .5) * 16 + (fbm(x / 32, y / 32, seed, 2, 8) - .5) * 20; return [R + n, G + n, B + n]; });
  return c;
}
function planks(seed) {
  const S = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  for (let i = 0; i < 8; i++) {
    const x = i * 32, k = .82 + r() * .3;
    g.fillStyle = C(126 * k, 88 * k, 55 * k); g.fillRect(x, 0, 32, S);
    for (let j = 0; j < 12; j++) {
      const gx = x + 3 + r() * 26, ph = r() * 6;
      g.strokeStyle = 'rgba(40,22,10,' + (.12 + r() * .18).toFixed(2) + ')'; g.lineWidth = 1;
      g.beginPath(); for (let y = 0; y <= S; y += 16) { const xx = gx + Math.sin(y / 40 + ph) * 2; if (y) g.lineTo(xx, y); else g.moveTo(xx, y); } g.stroke();
    }
    if (r() < .6) { const kx = x + 8 + r() * 16, ky = r() * S; g.strokeStyle = 'rgba(40,22,10,.5)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(kx, ky, 3, 5, 0, 0, 7); g.stroke(); }
    const sy = r() * S; g.fillStyle = 'rgba(25,14,6,.7)'; g.fillRect(x, sy, 32, 2);
    g.fillStyle = 'rgba(20,10,4,.85)'; g.fillRect(x, 0, 2, S); g.fillStyle = 'rgba(255,220,170,.12)'; g.fillRect(x + 2, 0, 1, S);
    g.fillStyle = 'rgba(30,25,20,.7)'; for (const ny of [sy - 8, sy + 10]) { g.fillRect(x + 7, (ny + S) % S, 2, 2); g.fillRect(x + 23, (ny + S) % S, 2, 2); }
  }
  pix(c, (x, y, R, G, B) => { const n = (r() - .5) * 12; return [R + n, G + n, B + n]; });
  return c;
}
function dirt(seed) {
  const S = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  pix(c, (x, y) => { const n = fbm(x / 32, y / 32, seed, 4, 8) - .5, v = 1 + n * .45 + (r() - .5) * .12; return [124 * v, 98 * v, 68 * v]; });
  for (let i = 0; i < 180; i++) { const x = r() * S, y = r() * S, s = 1.5 + r() * 3, l = r() < .5; wrap(S, x, y, s * 2 + 2, (px, py) => { g.fillStyle = l ? 'rgba(200,185,160,.5)' : 'rgba(50,38,25,.45)'; g.beginPath(); g.ellipse(px, py, s, s * .7, 0, 0, 7); g.fill(); }); }
  return c;
}
function field(seed) {
  const S = 512, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  pix(c, (x, y) => { const row = (y % 64) / 64, ridge = Math.sin(row * Math.PI), n = fbm(x / 32, y / 32, seed, 3, 16) - .5, v = .62 + ridge * .42 + n * .3 + (r() - .5) * .1; return [116 * v, 84 * v, 50 * v]; });
  for (let i = 0; i < 3200; i++) { const row = (r() * 8) | 0, x = r() * S, y = row * 64 + 22 + (r() - .5) * 18; g.strokeStyle = C(105 + r() * 70, 140 + r() * 50, 46, .9); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x + (r() - .5) * 5, y - 2 - r() * 6); g.stroke(); }
  return c;
}
function bark(seed) {
  const S = 128, c = cnv(S, S), r = rng(seed);
  pix(c, (x, y) => { const n = fbm(x / 6, y / 40, seed, 3, 0), v = .55 + n * .7 + (r() - .5) * .1, cr = Math.abs(Math.sin(x / S * Math.PI * 7 + fbm(x / 16, y / 16, seed + 3, 2, 0) * 4)) < .12 ? .55 : 1; return [104 * v * cr, 78 * v * cr, 54 * v * cr]; });
  return c;
}
function leaves(seed) {
  const S = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#29491f'; g.fillRect(0, 0, S, S);
  const pal = [[62, 112, 44], [78, 132, 50], [44, 86, 32], [96, 150, 58], [56, 100, 38], [112, 160, 70]];
  for (let i = 0; i < 2600; i++) {
    const x = r() * S, y = r() * S, s = 3 + r() * 5, a = r() * 6.28, p = pal[(r() * pal.length) | 0];
    wrap(S, x - s, y - s, s * 2 + 2, (px, py) => {
      g.fillStyle = C(p[0], p[1], p[2]); g.beginPath(); g.ellipse(px + s, py + s, s, s * .55, a, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,220,.13)'; g.beginPath(); g.ellipse(px + s - 1, py + s - 1, s * .55, s * .3, a, 0, 7); g.fill();
    });
  }
  pix(c, (x, y, R, G, B) => { const n = (fbm(x / 32, y / 32, seed, 2, 8) - .5) * 40; return [R + n, G + n, B + n * .6]; });
  return c;
}
function rock(seed) {
  const S = 256, c = cnv(S, S), r = rng(seed);
  pix(c, (x, y) => {
    const n = fbm(x / 32, y / 32, seed, 5, 8), cr = Math.abs(fbm(x / 48, y / 48, seed + 9, 3, 0) - .5) < .025 ? .6 : 1, v = (.62 + n * .6 + (r() - .5) * .08) * cr;
    return [150 * v, 142 * v, 128 * v];
  });
  return c;
}
function grass(seed) {
  const S = 512, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  pix(c, (x, y) => { const n = (fbm(x / 32, y / 32, seed, 4, 16) - .5) * 46 + (fbm(x / 128, y / 128, seed + 1, 2, 4) - .5) * 30 + (r() - .5) * 18, v = 128 + n; return [v, v + 2, v - 6]; });
  for (let i = 0; i < 16000; i++) {
    const x = r() * S, y = r() * S, l = 3 + r() * 6, a = -Math.PI / 2 + (r() - .5) * 1.3, t = r();
    g.strokeStyle = t < .55 ? C(76 + r() * 22, 86 + r() * 22, 70, .62) : C(156 + r() * 34, 168 + r() * 30, 116 + r() * 22, .55);
    g.lineWidth = .9 + r();
    wrap(S, x, y - l, l + 3, (px, py) => { g.beginPath(); g.moveTo(px, py + l); g.lineTo(px + Math.cos(a) * l, py + l + Math.sin(a) * l); g.stroke(); });
  }
  for (let i = 0; i < 700; i++) { const x = r() * S, y = r() * S, s = 1.2 + r() * 2.6, l = r() < .5; wrap(S, x, y, s * 2 + 2, (px, py) => { g.fillStyle = l ? 'rgba(170,182,120,.35)' : 'rgba(84,90,74,.35)'; g.beginPath(); g.arc(px, py, s, 0, 7); g.fill(); }); }
  return c;
}
function decal(seed) {
  const S = 256, c = cnv(S, S), r = rng(seed);
  pix(c, (x, y) => {
    const dx = x / S * 2 - 1, dy = y / S * 2 - 1, d = Math.max(Math.abs(dx), Math.abs(dy)) * .55 + Math.hypot(dx, dy) * .45, n = fbm(x / 24, y / 24, seed, 3, 0) - .5;
    const a = Math.max(0, Math.min(1, (.97 - d - n * .4) / .28)), v = .82 + (fbm(x / 14, y / 14, seed + 3, 3, 0) - .5) * .45 + (r() - .5) * .14;
    return [132 * v, 106 * v, 74 * v, a * 230];
  });
  return c;
}
function blur(f, n, passes) {
  let a = f, b = new Float32Array(n * n);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, k = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue; s += a[yy * n + xx]; k++; } b[y * n + x] = s / k; }
    const t = a === f ? new Float32Array(n * n) : a; a = b; b = t;
  }
  return a;
}
function bil(g, n, x, y) {
  x = Math.max(0, Math.min(n - 1.001, x)); y = Math.max(0, Math.min(n - 1.001, y));
  const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * n + xi;
  return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + n] * (1 - fx) + g[i + n + 1] * fx) * fy;
}
/* Water mask at 8 samples per tile, Gaussian-smoothed. The waterline is drawn where it reaches 0.75, which keeps
   rounded shores inside the water tiles, so units never look as if they stand in water. */
const WM = 512;
function waterMask(tiles) {
  const n = Sim.MW, k = WM / n, a = new Float32Array(WM * WM), b = new Float32Array(WM * WM), sig = 2.7, R = 8, ker = [];
  for (let y = 0; y < WM; y++) for (let x = 0; x < WM; x++) a[y * WM + x] = tiles[((y / k) | 0) * n + ((x / k) | 0)] === Sim.WATER ? 1 : 0;
  let ks = 0; for (let i = -R; i <= R; i++) { const v = Math.exp(-i * i / (2 * sig * sig)); ker.push(v); ks += v; } for (let i = 0; i < ker.length; i++) ker[i] /= ks;
  for (let y = 0; y < WM; y++) for (let x = 0; x < WM; x++) { let t = 0; for (let i = -R; i <= R; i++) { const xx = x + i < 0 ? 0 : x + i >= WM ? WM - 1 : x + i; t += a[y * WM + xx] * ker[i + R]; } b[y * WM + x] = t; }
  for (let y = 0; y < WM; y++) for (let x = 0; x < WM; x++) { let t = 0; for (let i = -R; i <= R; i++) { const yy = y + i < 0 ? 0 : y + i >= WM ? WM - 1 : y + i; t += b[yy * WM + x] * ker[i + R]; } a[y * WM + x] = t; }
  // every water tile keeps at least a small round pool, so a lone water tile never hides as dry land
  for (let y = 0; y < WM; y++) for (let x = 0; x < WM; x++) { const tx = (x / k) | 0, ty = (y / k) | 0; if (tiles[ty * n + tx] !== Sim.WATER) continue; const d = Math.hypot((x + .5) / k - tx - .5, (y + .5) / k - ty - .5), t = Math.max(0, Math.min(1, (.46 - d) / .24)); a[y * WM + x] = Math.max(a[y * WM + x], .97 * t * t * (3 - 2 * t)); }
  return a;
}
/* Ground colour for the whole map, plus the smoothed water mask used for shorelines. */
function terrain(tiles, seed) {
  const n = Sim.MW, S = 1024, k = S / n;
  const forest = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) forest[i] = tiles[i] === Sim.TREE ? 1 : 0;
  const wM = waterMask(tiles), fB = blur(forest, n, 2), wk = WM / S;
  const G = 128, g1 = new Float32Array(G * G), g2 = new Float32Array(G * G), g3 = new Float32Array(G * G);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const i = y * G + x; g1[i] = fbm(x / 18, y / 18, seed, 4); g2[i] = fbm(x / 11 + 50, y / 11, seed + 9, 4); g3[i] = fbm(x / 4, y / 4, seed + 21, 2); }
  const c = cnv(S, S), r = rng(seed + 4);
  pix(c, (x, y) => {
    const tx = x / k - .5, ty = y / k - .5, w = bil(wM, WM, x * wk - .5, y * wk - .5), f = bil(fB, n, tx, ty), gx = x / S * G - .5, gy = y / S * G - .5;
    const lush = bil(g1, G, gx, gy), dz = bil(g2, G, gx, gy), fine = bil(g3, G, gx, gy);
    let R = 92, Gc = 140, B = 52;
    const dry = smooth(.5, .8, lush); R += dry * 52; Gc += dry * 18; B += dry * 6;
    const deep = smooth(.5, .2, lush); R -= deep * 22; Gc -= deep * 16; B -= deep * 10;
    const fv = (fine - .5) * 18 + (r() - .5) * 6; R += fv; Gc += fv; B += fv * .6;
    const dd = smooth(.63, .73, dz) * (1 - smooth(.05, .2, w)) * .82; R = mix(R, 138, dd); Gc = mix(Gc, 112, dd); B = mix(B, 74, dd);
    const ff = smooth(.12, .62, f) * .82; R = mix(R, 74, ff); Gc = mix(Gc, 86, ff); B = mix(B, 44, ff);
    const sand = smooth(.16, .42, w); R = mix(R, 198, sand); Gc = mix(Gc, 180, sand); B = mix(B, 130, sand);
    const wet = smooth(.5, .72, w); R = mix(R, 132, wet); Gc = mix(Gc, 122, wet); B = mix(B, 96, wet);
    const bed = smooth(.75, .95, w); R = mix(R, 70, bed); Gc = mix(Gc, 92, bed); B = mix(B, 84, bed);
    return [R, Gc, B];
  });
  return { canvas: c, water: wM, wsize: WM };
}
/* Calm flagstones for the command panel: low contrast so the buttons and text stand out. */
function panel(seed) {
  const S = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#4a4640'; g.fillRect(0, 0, S, S);
  let y = 0;
  for (const rh of [58, 70, 62, 66]) {
    const x0 = r() * 60; let x = x0;
    while (x < x0 + S - 1) {
      let w = 70 + r() * 70; if (x + w > x0 + S - 40) w = x0 + S - x;
      const k = .94 + r() * .1, yy = y, ww = w;
      wrap(S, x, yy, Math.max(ww, rh) + 4, (px, py) => { g.fillStyle = C(74 * k, 70 * k, 64 * k); g.fillRect(px + 1, py + 1, ww - 2, rh - 2); g.fillStyle = 'rgba(255,240,220,.05)'; g.fillRect(px + 1, py + 1, ww - 2, 1); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(px, py + rh - 1.5, ww, 1.5); g.fillRect(px + ww - 1.5, py, 1.5, rh); });
      x += w;
    }
    y += rh;
  }
  pix(c, (x, y, R, G, B) => { const n = (fbm(x / 24, y / 24, seed, 3, 8) - .5) * 14 + (r() - .5) * 8; return [R + n, G + n, B + n * .9]; });
  return c;
}
/* Leaf clusters with cut-out edges: three broadleaf sprites and one pine sprite in a 2x2 atlas. */
function leafAtlas(seed) {
  const S = 512, H = 256, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  const pal = [[58, 104, 40], [74, 124, 46], [44, 84, 30], [92, 142, 54], [66, 112, 42], [106, 152, 62], [52, 92, 34]];
  const leaf = (x, y, L, W, a, col) => {
    g.save(); g.translate(x, y); g.rotate(a);
    const gd = g.createLinearGradient(0, -W, 0, W); gd.addColorStop(0, C(col[0] * 1.25, col[1] * 1.2, col[2] * 1.1)); gd.addColorStop(1, C(col[0] * .78, col[1] * .8, col[2] * .8));
    g.fillStyle = gd; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .3, -W, L * .75, -W * .8, L, 0); g.bezierCurveTo(L * .75, W * .8, L * .3, W, 0, 0); g.fill();
    g.strokeStyle = 'rgba(20,40,10,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(L * .08, 0); g.lineTo(L * .92, 0); g.stroke();
    g.restore();
  };
  for (let sp = 0; sp < 3; sp++) {
    const ox = (sp % 2) * H, oy = (sp >> 1) * H, cx = ox + H / 2, cy = oy + H / 2;
    g.save(); g.beginPath(); g.rect(ox, oy, H, H); g.clip();
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 86, x = cx + Math.cos(a) * d * .55, y = cy + Math.sin(a) * d * .55 + 6;
      leaf(x, y, 30 + r() * 26, 9 + r() * 6, a + (r() - .5) * .9, pal[(r() * pal.length) | 0]);
    }
    g.restore();
  }
  { const ox = H, oy = H, cx = ox + H / 2; g.save(); g.beginPath(); g.rect(ox, oy, H, H); g.clip();
    for (let b = 0; b < 9; b++) { const by = oy + 40 + b * 20 + r() * 6, bl = 70 + r() * 40; g.strokeStyle = C(52, 40, 28); g.lineWidth = 3; g.beginPath(); g.moveTo(cx - bl, by + 12); g.quadraticCurveTo(cx, by - 6, cx + bl, by + 12); g.stroke();
      for (let i = 0; i < 70; i++) { const t = r() * 2 - 1, x = cx + t * bl, y = by + 12 * t * t - 6 + 12 * (1 - t * t) * 0 , a = Math.PI / 2 + (r() - .5) * 1.4, l = 12 + r() * 12, p = [[34, 74, 44], [44, 88, 50], [28, 62, 38], [58, 100, 58]][(r() * 4) | 0]; g.strokeStyle = C(p[0], p[1], p[2]); g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
    g.restore(); }
  return c;
}
/* Ring mail: rows of small overlapping rings. */
function mail(seed) {
  const S = 128, c = cnv(S, S), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = '#5c6066'; g.fillRect(0, 0, S, S);
  for (let row = -1; row < 17; row++) for (let i = -1; i < 17; i++) {
    const x = i * 8 + (row & 1) * 4, y = row * 8;
    g.strokeStyle = 'rgba(20,22,26,.85)'; g.lineWidth = 2.2; g.beginPath(); g.ellipse(x + 4, y + 4.6, 3.6, 3.2, 0, 0, 7); g.stroke();
    const k = 190 + r() * 40; g.strokeStyle = C(k, k + 4, k + 10); g.lineWidth = 1.3; g.beginPath(); g.ellipse(x + 4, y + 4, 3.4, 3.0, 0, 3.4, 6.1); g.stroke();
  }
  return c;
}
return { stone, plaster, thatch, tiles, slate, planks, dirt, field, bark, leaves, rock, grass, decal, terrain, waterMask, bil, mail, leafAtlas, panel, fbm, vn, h2 };
})();
