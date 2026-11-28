/* Emberhold renderer: draws the simulation with Three.js from an angled, AoE-style camera. */
const R3 = (() => {
'use strict';
const { TS, MW, MH, UD, BD } = Sim, N = MW * MH, WPX = MW * TS, SQ2 = Math.SQRT2, COS30 = Math.cos(Math.PI / 6), BASE = 64 / (TS * SQ2);
const CDIR = new THREE.Vector3(COS30 * Math.SQRT1_2, .5, COS30 * Math.SQRT1_2);
const LDIR = new THREE.Vector3(-.45, .8, .42).normalize();
const PHEX = [0x2f6fd6, 0xd0362a];
const UP = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ONE = new THREE.Vector3(1, 1, 1), ARS = new THREE.Vector3(1.5, 1.7, 1.7);
const WHITE = new THREE.Color(1, 1, 1), col = h => new THREE.Color(h);
const PC = PHEX.map(col);
const SKIN = [0xf0c8a0, 0xd9a77c, 0xb87d55, 0x8d5a3b].map(col);
const COAT = [0x6b4423, 0x3a2a1f, 0x9c6b3e, 0xd8d0c4, 0x5a3a28].map(col);
const TINT = { trouser: col(0x6a5640), brown: col(0x5a4a38), mail: col(0x8e939b), green: col(0x5a6a3a), hood: col(0x4f6a38), cap: col(0x6b4b2c), metal: col(0xd0d5dc) };
const SELC = { own: col(0xffffff), foe: col(0xff5a48) };
const SHOOT_H = { tc: 62, tower: 74 };
const NOISE = 'float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\nfloat vnz(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),u.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),u.x),u.y);}\n';
const frac = x => x - Math.floor(x);
function strike(u, hi, lo) { if (u < .58) { const k = u / .58; return lo + (hi - lo) * (1 - (1 - k) * (1 - k)); } if (u < .72) return hi - (hi - lo) * ((u - .58) / .14); return lo; }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

function fogify(m, U, detail) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uFog = U.uFog; sh.uniforms.uMapSize = U.uMapSize;
    if (detail) { sh.uniforms.uDetail = U.uDetail; sh.uniforms.uTime = U.uTime; }
    sh.vertexShader = 'varying vec2 vFogW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 fwP = ' + (detail ? 'vec4(transformed, 1.0)' : 'vec4(0.0, 0.0, 0.0, 1.0)') + ';\n#ifdef USE_INSTANCING\nfwP = instanceMatrix * fwP;\n#endif\nfwP = modelMatrix * fwP;\nvFogW = fwP.xz;');
    let fs = 'uniform sampler2D uFog;\nuniform float uMapSize;\nvarying vec2 vFogW;\n' + (detail ? 'uniform sampler2D uDetail;\nuniform float uTime;\n' + NOISE : '') + sh.fragmentShader;
    if (detail) fs = fs.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= texture2D(uDetail, vFogW / 64.0).rgb * 2.0;\ndiffuseColor.rgb *= mix(1.0, texture2D(uDetail, vFogW / 238.0 + .37).g * 2.0, .3);\nfloat cl = vnz(vFogW / 300.0 + vec2(uTime * .011, uTime * .005)) * .65 + vnz(vFogW / 120.0 - vec2(uTime * .009, 0.)) * .35;\ndiffuseColor.rgb *= 1.0 - smoothstep(.58, .88, cl) * .1;');
    fs = fs.replace('#include <dithering_fragment>', (detail ? 'gl_FragColor.rgb *= texture2D(uFog, vFogW / uMapSize).r;' : 'float fogV = texture2D(uFog, (floor(vFogW / 32.0) + .5) * 32.0 / uMapSize).r;\nif (fogV < .06) discard;\ngl_FragColor.rgb *= fogV;') + '\n#include <dithering_fragment>');
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => detail ? 'fogD' : 'fog';
  return m;
}
const WATER_VS = 'varying vec2 vW;\nvoid main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xz; gl_Position = projectionMatrix * viewMatrix * wp; }';
const WATER_FS = NOISE + `uniform sampler2D uWater; uniform sampler2D uFog; uniform float uMapSize; uniform float uTime; varying vec2 vW;
void main(){
  vec2 uv = vW / uMapSize;
  float w = texture2D(uWater, uv).r + (vnz(vW / 16.0) - .5) * .18 + (vnz(vW / 5.0) - .5) * .05;
  float edge = smoothstep(.47, .52, w);
  if (edge < .01) discard;
  float depth = smoothstep(.5, .95, w);
  vec3 c = mix(vec3(.22, .5, .52), vec3(.06, .2, .36), depth);
  float t = uTime, a = vnz(vW / 26.0 + vec2(t * .22, t * .13)), b = vnz(vW / 11.0 - vec2(t * .18, -t * .27));
  c += vec3(.1, .14, .15) * smoothstep(.62, .85, a * b * 1.7);
  c += vec3(.05, .07, .08) * (vnz(vW / 3.0 + vec2(t * .8, -t * .6)) - .5);
  c += vec3(.9, .95, 1.) * smoothstep(.93, .99, vnz(vW / 4.0 + vec2(t * .5, t * .3))) * .35 * (1. - depth * .5);
  float foam = (1. - smoothstep(.5, .57, w)) * (.55 + .45 * sin(t * 1.7 + vnz(vW / 7.0) * 6.28));
  c = mix(c, vec3(.88, .92, .88), foam * .55);
  gl_FragColor = vec4(c * texture2D(uFog, uv).r, edge * .95);
}`;
const P_VS = 'attribute vec3 aColor; attribute float aSize; attribute float aAlpha; uniform float uScale; uniform sampler2D uFog; uniform float uMapSize; varying vec3 vC; varying float vA;\nvoid main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale; vC = aColor * texture2D(uFog, position.xz / uMapSize).r; vA = aAlpha; }';
const P_FS = 'varying vec3 vC; varying float vA;\nvoid main(){ vec2 d = gl_PointCoord - .5; float r = dot(d, d) * 4.0; if (r > 1.0) discard; gl_FragColor = vec4(vC, vA * (1.0 - r)); }';

function create(canvas, opts) {
  opts = opts || {};
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.localClippingEnabled = true; R.setClearColor(0x000000, 1);
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 9000);
  const view = { x: WPX / 2, z: WPX / 2, zoom: 1.2, w: 800, h: 600, dpr: 1 };
  const sun = new THREE.DirectionalLight(0xfff2da, 3.45); sun.castShadow = true;
  const SM = R.capabilities.maxTextureSize >= 8192 ? 4096 : 2048; sun.shadow.mapSize.set(SM, SM); sun.shadow.bias = -.00035; sun.shadow.normalBias = .9;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xd4e0ff, 0x5e5238, 1.08); scene.add(hemi);
  const fogData = new Uint8Array(N).fill(255), fogA = new Float32Array(N).fill(1);
  const fogTex = new THREE.DataTexture(fogData, MW, MH, THREE.RedFormat); fogTex.magFilter = fogTex.minFilter = THREE.LinearFilter; fogTex.needsUpdate = true;
  const whiteTex = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat); whiteTex.needsUpdate = true;
  const U = { uFog: { value: fogTex }, uMapSize: { value: WPX }, uDetail: { value: null }, uTime: { value: 0 } };
  const ANI = Math.min(8, R.capabilities.getMaxAnisotropy());
  const tex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANI; return t; };
  const TX = { stone: tex(TEX3.stone(3)), plaster: tex(TEX3.plaster(5)), thatch: tex(TEX3.thatch(7)), tile: tex(TEX3.tiles(9)), slate: tex(TEX3.slate(11)), wood: tex(TEX3.planks(13)), dirt: tex(TEX3.dirt(15)), field: tex(TEX3.field(17)), bark: tex(TEX3.bark(19)), leaf: tex(TEX3.leaves(21)), rock: tex(TEX3.rock(23)), grass: tex(TEX3.grass(25)), decal: tex(TEX3.decal(27), false) };
  U.uDetail.value = TX.grass;
  const lam = o => fogify(new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true }, o)), U);
  const MAT = {
    stone: lam({ map: TX.stone }), plaster: lam({ map: TX.plaster }), thatch: lam({ map: TX.thatch }), tile: lam({ map: TX.tile }), slate: lam({ map: TX.slate }),
    wood: lam({ map: TX.wood }), dirt: lam({ map: TX.dirt }), field: lam({ map: TX.field }), straw: lam({ map: TX.thatch, color: 0xf4e4b4 }),
    metal: fogify(new THREE.MeshPhongMaterial({ vertexColors: true, color: 0xb8bec6, specular: 0x8a8a8a, shininess: 48 }), U),
    dark: lam({ color: 0x231912 }), plain: lam({}), crop: lam({}), rock: lam({ map: TX.rock }), leaf: lam({ map: TX.leaf, color: 0xc4d6b4 }), bark: lam({ map: TX.bark }),
    decal: lam({ map: TX.decal, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    gold: fogify(new THREE.MeshPhongMaterial({ vertexColors: true, color: 0xffcf40, emissive: 0x5a3a00, specular: 0xfff0b0, shininess: 70 }), U),
    cloth0: lam({ color: PHEX[0] }), cloth1: lam({ color: PHEX[1] }),
  };
  const UMAT = { plain: fogify(new THREE.MeshLambertMaterial({ vertexColors: true }), U), metal: fogify(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x777777, shininess: 46 }), U) };
  const SIL = new THREE.ShaderMaterial({
    vertexShader: 'attribute float aOwn; varying float vO;\nvoid main(){ vO = aOwn; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vO;\nvoid main(){ gl_FragColor = vec4(mix(vec3(.42, .66, 1.0), vec3(1.0, .45, .38), vO), .5); }',
    depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });

  /* ---------- posed units ---------- */
  const PDEF = MDL3.unitParts();
  class PartSet {
    constructor(sc, cap, sil) {
      this.m = {}; this.o = 0;
      for (const k in PDEF) {
        const d = PDEF[k], n = Math.ceil(d.n * cap), im = new THREE.InstancedMesh(d.geo, UMAT[d.mat], n);
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; im.setColorAt(0, WHITE); im.count = 0; im.renderOrder = 2; sc.add(im);
        let tw = null;
        let own = null;
        if (sil) { own = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); own.setUsage(THREE.DynamicDrawUsage); d.geo.setAttribute('aOwn', own); tw = new THREE.InstancedMesh(d.geo, SIL, n); tw.instanceMatrix = im.instanceMatrix; tw.frustumCulled = false; tw.count = 0; tw.renderOrder = 1; sc.add(tw); }
        this.m[k] = { im, tw, own, n: 0, max: n };
      }
    }
    begin() { for (const k in this.m) this.m[k].n = 0; }
    put(k, mat, c) { const p = this.m[k]; if (!p || p.n >= p.max) return; p.im.setMatrixAt(p.n, mat); p.im.setColorAt(p.n, c || WHITE); if (p.own) p.own.array[p.n] = this.o; p.n++; }
    end() { for (const k in this.m) { const p = this.m[k]; p.im.count = p.n; p.im.instanceMatrix.needsUpdate = true; p.im.instanceColor.needsUpdate = true; if (p.tw) { p.tw.count = p.n; p.own.needsUpdate = true; } } }
    dispose(sc) { for (const k in this.m) { sc.remove(this.m[k].im); this.m[k].im.dispose(); if (this.m[k].tw) sc.remove(this.m[k].tw); } }
  }
  const parts = new PartSet(scene, 240, true);
  const root = new THREE.Matrix4(), Wm = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4(), Cm = new THREE.Matrix4(), H0 = new THREE.Matrix4(), R0 = new THREE.Matrix4(), tm = new THREE.Matrix4();
  const tr = (m, x, y, z) => m.multiply(tm.makeTranslation(x, y, z)), rx = (m, a) => m.multiply(tm.makeRotationX(a)), ry = (m, a) => m.multiply(tm.makeRotationY(a)), rz = (m, a) => m.multiply(tm.makeRotationZ(a));
  const C = {};
  function resetC() { C.seated = false; C.legL = 0; C.legR = 0; C.bob = 0; C.pitch = 0; C.legC = WHITE; C.skirtC = null; C.torsoC = WHITE; C.tabC = null; C.armC = WHITE; C.skinC = WHITE; C.hat = null; C.hatC = WHITE; C.plumeC = null; C.armL = 0; C.armR = 0; C.itemL = null; C.itemLrot = 0; C.itemR = null; C.itemRrot = 0; C.shield = null; C.shieldC = WHITE; C.back = null; C.quiver = false; }
  function human(ps, rt) {
    const hip = 9.6 + C.bob;
    for (let s = -1; s <= 1; s += 2) { A.copy(rt); tr(A, 0, hip, s * 1.35); if (C.seated) { rx(A, -s * .42); rz(A, 1.3); } else rz(A, s < 0 ? C.legL : C.legR); ps.put('leg', A, C.legC); }
    Wm.copy(rt); tr(Wm, 0, hip, 0); if (C.pitch) rz(Wm, -C.pitch);
    if (C.skirtC) ps.put('skirt', Wm, C.skirtC);
    ps.put('torso', Wm, C.torsoC);
    if (C.tabC) ps.put('tabard', Wm, C.tabC);
    if (C.quiver) { A.copy(Wm); tr(A, -2.7, 2.6, 1.1); rx(A, .38); rz(A, -.3); ps.put('quiver', A); }
    if (C.back) ps.put(C.back, Wm);
    A.copy(Wm); tr(A, 0, 10.15, 0); ps.put('head', A, C.skinC); if (C.hat) ps.put(C.hat, A, C.hatC); if (C.plumeC) ps.put('plume', A, C.plumeC);
    for (let s = -1; s <= 1; s += 2) {
      A.copy(Wm); tr(A, 0, 7.15, s * 3.3); rx(A, -s * .1); rz(A, s < 0 ? C.armL : C.armR); ps.put('arm', A, C.armC);
      B.copy(A); tr(B, 0, -7.25, 0); ps.put('hand', B, C.skinC);
      const it = s < 0 ? C.itemL : C.itemR;
      if (it) { Cm.copy(B); rz(Cm, s < 0 ? C.itemLrot : C.itemRrot); ps.put(it, Cm); }
      if (s < 0 && C.shield) { Cm.copy(A); tr(Cm, .5, -4.6, -1.45); ps.put(C.shield, Cm, C.shieldC); }
    }
  }
  let clock = 0;
  function horse(ps, rt, coat, pc, w, moving) {
    const bob = moving ? Math.abs(Math.sin(w)) * .9 : 0;
    H0.copy(rt); tr(H0, 0, bob, 0);
    ps.put('hBody', H0, coat); ps.put('capar', H0, pc); ps.put('saddle', H0);
    const amp = moving ? .62 : 0, legs = [[5.6, 2.2, 0], [5.6, -2.2, 1.57], [-5.6, 2.2, 3.14], [-5.6, -2.2, 4.71]];
    for (const l of legs) { A.copy(H0); tr(A, l[0], 10.6, l[1]); rz(A, Math.sin(w + l[2]) * amp); ps.put('hLeg', A, coat); }
    const nod = moving ? Math.sin(w * 2) * .06 : Math.sin(clock * 1.3 + rt.elements[12] * .1) * .04;
    A.copy(H0); tr(A, 6.4, 14.6, 0); rz(A, -.62 + nod); ps.put('hNeck', A, coat);
    tr(A, 0, 8.2, 0); rz(A, .1 - nod); ps.put('hHead', A, coat);
    A.copy(H0); tr(A, -8.7, 14.6, 0); rz(A, -.42 + (moving ? Math.sin(w) * .12 : 0)); ps.put('hTail', A, coat);
    R0.copy(H0); tr(R0, -.6, 7.5, 0); return R0;
  }
  function drawUnit(ps, e, x, z, rot, s, dead, farm) {
    const k = e.k, act = dead ? 0 : (e.act || 0), pc = PC[e.o], moving = act === 1, w = s.walk;
    ps.o = e.o; root.makeTranslation(x, .35 - (dead ? dead.sink : 0), z); ry(root, rot);
    if (dead) { tr(root, 0, dead.fall * (k === 'cav' ? 4.6 : 2.6), 0); rx(root, -dead.fall * 1.5708); }
    const sw = moving ? Math.sin(w) : 0;
    resetC(); C.skinC = SKIN[e.id % 4]; C.bob = moving ? Math.abs(Math.cos(w)) * .35 : 0;
    if (k !== 'cav') { C.legL = sw * .62; C.legR = -sw * .62; }
    const t = s.t;
    if (k === 'vil') {
      C.legC = TINT.trouser; C.skirtC = pc; C.torsoC = pc; C.armC = pc; C.hat = 'cap'; C.hatC = TINT.cap;
      C.armL = -sw * .5 + .05; C.armR = sw * .5 + .05;
      if (act === 4) { const u = frac(t / .62); C.armR = strike(u, 2.3, .35); C.itemR = 'hammer'; C.itemRrot = .2; C.pitch = .22; C.armL = .5; }
      else if (act === 3 && (e.ct === 1 || e.ct === 2)) { const u = frac(t / .85); C.armR = strike(u, 2.6, .25); C.armL = C.armR * .85; C.itemR = e.ct === 1 ? 'axe' : 'pick'; C.pitch = .12 + (u > .6 && u < .8 ? .15 : 0); }
      else if (act === 3 && farm) { const u = frac(t / 1.0), a = .55 + Math.max(0, Math.sin(u * 6.283)) * .9; C.armR = a; C.armL = a; C.itemR = 'hoe'; C.itemRrot = -.3; C.pitch = .3; }
      else if (act === 3) { const u = t * 2.4; C.armR = 1.1 + Math.sin(u) * .35; C.armL = .9 + Math.sin(u + 1.5) * .3; C.pitch = .35; C.itemL = 'basket'; C.itemLrot = -C.armL; }
      if (e.carry) C.back = e.ct === 1 ? 'carryLogs' : e.ct === 2 ? 'carrySack' : 'carryBasket';
      human(ps, root);
    } else if (k === 'spear') {
      C.legC = TINT.brown; C.skirtC = pc; C.torsoC = pc; C.armC = pc; C.hat = 'helmCone'; C.hatC = TINT.metal; C.shield = 'shieldR'; C.shieldC = pc;
      C.armL = .55 - sw * .15; C.itemR = 'spear';
      if (act === 2) { const u = frac(t / UD.spear.rof), th = u < .55 ? 1.05 - u * .4 : u < .7 ? .83 + (u - .55) / .15 * .75 : 1.58 - (u - .7) / .3 * .53; C.armR = th; C.itemRrot = -th + .05; C.pitch = .1; }
      else if (moving) { C.armR = .35 + sw * .15; C.itemRrot = 1.0 - C.armR; }
      else { C.armR = .3; C.itemRrot = 1.12; }
      human(ps, root);
    } else if (k === 'sword') {
      C.legC = TINT.mail; C.skirtC = TINT.mail; C.torsoC = TINT.mail; C.armC = TINT.mail; C.tabC = pc; C.hat = 'helmGreat'; C.hatC = TINT.metal; C.shield = 'shieldK'; C.shieldC = pc;
      C.armL = .7 - sw * .1; C.itemR = 'sword';
      if (act === 2) { const u = frac(t / UD.sword.rof); C.armR = strike(u, 2.7, .15); C.itemRrot = .35; C.pitch = .08 + (u > .6 && u < .8 ? .12 : 0); }
      else { C.armR = .25 + sw * .35; C.itemRrot = .85; }
      human(ps, root);
    } else if (k === 'archer') {
      C.legC = TINT.green; C.skirtC = TINT.green; C.torsoC = pc; C.armC = pc; C.hat = 'hood'; C.hatC = TINT.hood; C.quiver = true; C.itemL = 'bow';
      if (act === 2) { const u = frac(t / UD.archer.rof), dr = u < .7 ? u / .7 : 1 - (u - .7) / .3; C.armL = 1.52; C.itemLrot = 0; C.armR = 1.4 - dr * .3; C.pitch = .04; }
      else { C.armL = .15 - sw * .3; C.itemLrot = 1.42 - C.armL; C.armR = sw * .4 + .05; }
      human(ps, root);
    } else {
      const rr = horse(ps, root, COAT[e.id % COAT.length], pc, w, moving);
      C.seated = true; C.legC = TINT.mail; C.skirtC = TINT.mail; C.torsoC = TINT.mail; C.armC = TINT.mail; C.tabC = pc; C.hat = 'helmGreat'; C.hatC = TINT.metal; C.plumeC = pc; C.shield = 'shieldK'; C.shieldC = pc; C.bob = 0;
      C.armL = .75; C.itemR = 'sword';
      if (act === 2) { const u = frac(t / UD.cav.rof); C.armR = strike(u, 2.8, .2); C.itemRrot = .3; }
      else { C.armR = .45 + (moving ? Math.sin(w) * .1 : 0); C.itemRrot = .9; }
      human(ps, rr);
    }
  }

  /* ---------- world state ---------- */
  let W = null, last = null, seed = 0;
  const statics = [], ust = new Map(), bobj = new Map(), scafGeo = {}, rubGeo = {}, rubbles = [], corpses = [], arrows = [], marks = [];
  const treeIdx = new Int32Array(N), treeRefs = [], goldIdx = new Int32Array(N), bushIdx = new Int32Array(N), decorList = [];
  let goldIM = null, nugIM = null, bushIM = null, berryIM = null, stumpIM = null, decorIM = [];
  const RES = MDL3.resources(), TG = MDL3.trees(), DEC = MDL3.decor();
  function addStatic(o) { scene.add(o); statics.push(o); return o; }
  function clearWorld() {
    for (const o of statics) { scene.remove(o); if (o.isInstancedMesh) o.dispose(); if (o.userData.own) { o.geometry.dispose(); if (o.material.map && o.userData.ownMap) o.material.map.dispose(); o.material.dispose(); } }
    statics.length = 0; treeRefs.length = 0; decorList.length = 0; decorIM = [];
    for (const o of bobj.values()) removeB(o); bobj.clear();
    for (const r of rubbles) scene.remove(r.g); rubbles.length = 0; corpses.length = 0; arrows.length = 0; marks.length = 0; ust.clear(); fire.clear(); smoke.clear(); dust.clear();
  }
  function load(world, sd, o) {
    clearWorld(); W = world; seed = sd; o = o || {};
    fogA.fill(o.reveal ? 1 : 0); for (let i = 0; i < N; i++) fogData[i] = fogA[i] * 255; fogTex.needsUpdate = true;
    const tr0 = TEX3.terrain(W.tiles, sd), tT = tex(tr0.canvas, false); tT.wrapS = tT.wrapT = THREE.ClampToEdgeWrapping;
    const tg = new THREE.PlaneGeometry(WPX, WPX, 1, 1); tg.rotateX(-Math.PI / 2); tg.translate(WPX / 2, 0, WPX / 2);
    const terr = addStatic(new THREE.Mesh(tg, fogify(new THREE.MeshLambertMaterial({ map: tT }), U, true))); terr.receiveShadow = true; terr.userData.own = true; terr.userData.ownMap = true;
    const wd = new Uint8Array(N); for (let i = 0; i < N; i++) wd[i] = Math.min(255, tr0.water[i] * 255);
    const wTex = new THREE.DataTexture(wd, MW, MH, THREE.RedFormat); wTex.magFilter = wTex.minFilter = THREE.LinearFilter; wTex.needsUpdate = true;
    const wq = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { let m = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < MW && yy < MH) m = Math.max(m, tr0.water[yy * MW + xx]); } if (m > .3) { const x0 = x * TS, z0 = y * TS, x1 = x0 + TS, z1 = z0 + TS; wq.push(x0, .4, z0, x0, .4, z1, x1, .4, z1, x0, .4, z0, x1, .4, z1, x1, .4, z0); } }
    if (wq.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wq, 3));
      const wm = addStatic(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uWater: { value: wTex }, uFog: U.uFog, uMapSize: U.uMapSize, uTime: U.uTime }, vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, depthWrite: false })));
      wm.renderOrder = 1; wm.userData.own = true;
    }
    buildTrees(); buildRes(); buildDecor();
    const orig = Sim.genMap(sd); for (let i = 0; i < N; i++) if (orig[i] === Sim.TREE && W.tiles[i] !== Sim.TREE) addStump(i);
  }
  function variant(x, y) { const h = TEX3.h2(x, y, seed + 3); if (h < .08) return 2; return TEX3.fbm(x / 7, y / 7, seed + 11, 2) > .54 ? 1 : 0; }
  function buildTrees() {
    treeIdx.fill(-1);
    const CH = 16, nc = MW / CH, bk = {};
    for (let i = 0; i < N; i++) if (W.tiles[i] === Sim.TREE) { const x = i % MW, y = (i / MW) | 0, key = (((y / CH) | 0) * nc + ((x / CH) | 0)) * 3 + variant(x, y); (bk[key] || (bk[key] = [])).push(i); }
    for (const key in bk) {
      const list = bk[key], v = key % 3, g = [TG.oak, TG.pine, TG.birch][v];
      const mt = new THREE.InstancedMesh(g.trunk, MAT.bark, list.length), mc = new THREE.InstancedMesh(g.crown, MAT.leaf, list.length);
      list.forEach((ti, j) => {
        const x = ti % MW, y = (ti / MW) | 0, h = TEX3.h2(x, y, 7), h2 = TEX3.h2(y, x, 13), s = .86 + h * .34, wv = .92 + h2 * .16;
        _m.compose(_v.set(x * TS + 16 + (h2 - .5) * 10, 0, y * TS + 16 + (h - .5) * 10), _q.setFromAxisAngle(UP, h * 6.28), _s.set(s * wv, s, s * wv));
        mt.setMatrixAt(j, _m); mc.setMatrixAt(j, _m);
        _c.setRGB(.8 + h2 * .32, .84 + h * .26, .78 + h2 * .2); mc.setColorAt(j, _c); mt.setColorAt(j, WHITE);
        treeIdx[ti] = treeRefs.length; treeRefs.push({ mt, mc, j });
      });
      for (const m of [mt, mc]) { m.computeBoundingSphere(); m.castShadow = true; m.receiveShadow = true; addStatic(m); }
    }
  }
  function buildRes() {
    goldIdx.fill(-1); bushIdx.fill(-1);
    const gl = [], bl = [];
    for (let i = 0; i < N; i++) { if (W.tiles[i] === Sim.GOLD) gl.push(i); else if (W.tiles[i] === Sim.BERRY) bl.push(i); }
    const mk = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.castShadow = true; m.receiveShadow = true; m.count = n; m.frustumCulled = false; return addStatic(m); };
    goldIM = mk(RES.rock, MAT.rock, gl.length); nugIM = mk(RES.nug, MAT.gold, gl.length);
    gl.forEach((ti, j) => { const x = ti % MW, y = (ti / MW) | 0, h = TEX3.h2(x, y, 21); _m.compose(_v.set(x * TS + 16, 0, y * TS + 16), _q.setFromAxisAngle(UP, h * 6.28), _s.set(1 + h * .2, .9 + h * .3, 1 + h * .2)); goldIM.setMatrixAt(j, _m); nugIM.setMatrixAt(j, _m); _c.setRGB(1.05 + h * .15, .86 + h * .12, .52 + h * .1); goldIM.setColorAt(j, _c); nugIM.setColorAt(j, WHITE); goldIdx[ti] = j; });
    bushIM = mk(RES.bush, MAT.leaf, bl.length); berryIM = mk(RES.berry, MAT.plain, bl.length);
    bl.forEach((ti, j) => { const x = ti % MW, y = (ti / MW) | 0, h = TEX3.h2(x, y, 23); _m.compose(_v.set(x * TS + 16 + (h - .5) * 6, 0, y * TS + 16), _q.setFromAxisAngle(UP, h * 6.28), _s.set(.9 + h * .2, .9 + h * .25, .9 + h * .2)); bushIM.setMatrixAt(j, _m); berryIM.setMatrixAt(j, _m); _c.setRGB(.7, .85, .7); bushIM.setColorAt(j, _c); berryIM.setColorAt(j, WHITE); bushIdx[ti] = j; });
    stumpIM = new THREE.InstancedMesh(RES.stump, MAT.bark, 2400); stumpIM.count = 0; stumpIM.frustumCulled = false; stumpIM.castShadow = true; stumpIM.receiveShadow = true; addStatic(stumpIM);
  }
  function addStump(i) { if (!stumpIM || stumpIM.count >= 2400) return; const x = i % MW, y = (i / MW) | 0, h = TEX3.h2(x, y, 7), h2 = TEX3.h2(y, x, 13); _m.compose(_v.set(x * TS + 16 + (h2 - .5) * 10, 0, y * TS + 16 + (h - .5) * 10), _q.setFromAxisAngle(UP, h * 6.28), _s.set(1, 1, 1)); stumpIM.setMatrixAt(stumpIM.count++, _m); stumpIM.instanceMatrix.needsUpdate = true; }
  function buildDecor() {
    const r = Sim.rng32(seed + 99), kinds = [['rock', MAT.rock, .028], ['tuft', MAT.plain, .07], ['flowers', MAT.plain, .03], ['shrub', MAT.leaf, .022]];
    const FL = [0xf4efe0, 0xf2d24f, 0xe58aa5, 0xb79be8].map(col), TU = col(0xa8c070);
    const tcs = []; for (const e of W.ents.values()) if (!e.u && e.k === 'tc') tcs.push(e);
    for (const [k, mat, p] of kinds) {
      const list = [];
      for (let i = 0; i < N; i++) { if (W.tiles[i] !== Sim.GRASS || r() > p) continue; const x = i % MW, y = (i / MW) | 0; if (tcs.some(t => Math.abs(t.tx + 1 - x) < 5 && Math.abs(t.ty + 1 - y) < 5)) continue; list.push(i); }
      const im = new THREE.InstancedMesh(DEC[k], mat, Math.max(1, list.length)); im.count = list.length; im.castShadow = k !== 'flowers' && k !== 'tuft'; im.receiveShadow = true;
      list.forEach((ti, j) => { const x = ti % MW, y = (ti / MW) | 0, s = .7 + r() * .7; _m.compose(_v.set(x * TS + 4 + r() * 24, 0, y * TS + 4 + r() * 24), _q.setFromAxisAngle(UP, r() * 6.28), _s.set(s, s * (.8 + r() * .4), s)); im.setMatrixAt(j, _m); im.setColorAt(j, k === 'flowers' ? FL[(r() * 4) | 0] : k === 'tuft' ? TU : WHITE); decorList.push({ im, j, ti }); });
      im.computeBoundingSphere(); addStatic(im); decorIM.push(im);
    }
  }
  function hideDecorUnder() { let ch = false; for (const d of decorList) if (!d.hidden && W.occ[d.ti]) { _m.makeScale(0, 0, 0); d.im.setMatrixAt(d.j, _m); d.im.instanceMatrix.needsUpdate = true; d.hidden = true; ch = true; } return ch; }
  function tile(i, v) {
    if (v !== Sim.GRASS) return;
    const zero = _m.makeScale(0, 0, 0);
    if (treeIdx[i] >= 0) { const t = treeRefs[treeIdx[i]]; t.mt.setMatrixAt(t.j, zero); t.mc.setMatrixAt(t.j, zero); t.mt.instanceMatrix.needsUpdate = t.mc.instanceMatrix.needsUpdate = true; treeIdx[i] = -1; addStump(i); const x = (i % MW) * TS + 16, z = ((i / MW) | 0) * TS + 16; for (let k = 0; k < 10; k++) dust.add(x + (Math.random() - .5) * 20, 6 + Math.random() * 20, z + (Math.random() - .5) * 20, (Math.random() - .5) * 20, -4, (Math.random() - .5) * 20, 1 + Math.random() * .6, 2 + Math.random() * 2, [.35, .52, .25], 40, 0, 1); }
    if (goldIdx[i] >= 0) { goldIM.setMatrixAt(goldIdx[i], zero); nugIM.setMatrixAt(goldIdx[i], zero); goldIM.instanceMatrix.needsUpdate = nugIM.instanceMatrix.needsUpdate = true; goldIdx[i] = -1; }
    if (bushIdx[i] >= 0) { bushIM.setMatrixAt(bushIdx[i], zero); berryIM.setMatrixAt(bushIdx[i], zero); bushIM.instanceMatrix.needsUpdate = berryIM.instanceMatrix.needsUpdate = true; bushIdx[i] = -1; }
  }

  /* ---------- buildings ---------- */
  function mkB(e) {
    const md = MDL3.building(e.k), g = new THREE.Group(), meshes = [];
    g.position.set(e.x, 0, e.y);
    for (const p of md.parts) { const m = new THREE.Mesh(p.geo, p.m === 'cloth' ? MAT['cloth' + e.o] : MAT[p.m]); m.castShadow = p.m !== 'decal' && p.m !== 'field'; m.receiveShadow = true; if (p.m === 'decal') m.renderOrder = 1; g.add(m); meshes.push(m); }
    scene.add(g);
    return { id: e.id, k: e.k, o: e.o, g, meshes, H: md.H, seen: false, prog: 0, done: false, hp: 1, clip: null, plane: null, scaf: null, acc: 0, x: e.x, z: e.y, tx: e.tx, ty: e.ty };
  }
  function removeB(o) { if (o.clip) o.meshes.forEach((m, i) => { if (o.clip[i]) m.material.dispose(); }); scene.remove(o.g); }
  function setProg(o) {
    if (o.done) {
      if (o.clip) { o.meshes.forEach((m, i) => { if (o.clip[i]) { m.material.dispose(); m.material = o.clip[i]; } }); o.clip = null; if (o.scaf) o.g.remove(o.scaf); o.scaf = null; }
      return;
    }
    if (!o.clip) {
      o.plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1); o.clip = [];
      o.meshes.forEach(m => { const or = m.material; if (or === MAT.decal || or === MAT.field) { o.clip.push(null); return; } const c = or.clone(); c.onBeforeCompile = or.onBeforeCompile; c.customProgramCacheKey = or.customProgramCacheKey; c.clippingPlanes = [o.plane]; c.side = THREE.DoubleSide; m.material = c; o.clip.push(or); });
      if (o.k !== 'farm') { o.scaf = new THREE.Mesh(scafGeo[o.k] || (scafGeo[o.k] = MDL3.scaffold(o.k)), MAT.wood); o.scaf.castShadow = true; o.scaf.receiveShadow = true; o.g.add(o.scaf); }
    }
    o.plane.constant = 1.2 + o.prog * (o.H + 2);
  }
  function anyVis(tx, ty, k, arr) { const d = BD[k]; for (let y = ty; y < ty + d.h; y++) for (let x = tx; x < tx + d.w; x++) if (arr[y * MW + x]) return true; return false; }
  function bUpdate(st, dt) {
    const seen = new Set();
    for (const e of st.W.ents.values()) {
      if (e.u) continue; seen.add(e.id);
      let o = bobj.get(e.id); if (!o) { o = mkB(e); bobj.set(e.id, o); }
      const vis = st.reveal || e.o === st.me || anyVis(e.tx, e.ty, e.k, st.vis);
      if (vis) { o.seen = true; o.done = !!e.done; o.prog = e.done ? 1 : (e.prog || 0); o.hp = e.hp; }
      o.g.visible = o.seen;
      if (o.seen) setProg(o);
      const d = BD[e.k];
      if (vis && e.done && e.k !== 'farm' && e.hp < d.hp * .55) {
        const sev = 1 - e.hp / d.hp, hw = d.w * 12; o.acc += dt * (3 + sev * 16);
        while (o.acc > 1) { o.acc--; const px = e.x + (Math.random() - .5) * hw, pz = e.y + (Math.random() - .5) * hw, py = o.H * (.35 + Math.random() * .3); fire.add(px, py, pz, (Math.random() - .5) * 6, 16 + Math.random() * 12, (Math.random() - .5) * 6, .6 + Math.random() * .5, 4 + Math.random() * 5, [1, .5 + Math.random() * .3, .12], 0, -3); if (Math.random() < .55) smoke.add(px, py + 8, pz, 5 + Math.random() * 4, 12 + Math.random() * 8, -3, 2.4 + Math.random(), 6, [.3, .29, .28], 0, 8); }
      }
    }
    for (const [id, o] of bobj) if (!seen.has(id) && (!o.seen || st.reveal || o.o === st.me || anyVis(o.tx, o.ty, o.k, st.vis))) { removeB(o); bobj.delete(id); }
  }

  /* ---------- particles ---------- */
  class PSys {
    constructor(max, add) {
      this.max = max; this.p = [];
      const g = new THREE.BufferGeometry(); this.pos = new Float32Array(max * 3); this.cl = new Float32Array(max * 3); this.sz = new Float32Array(max); this.al = new Float32Array(max);
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aColor', new THREE.BufferAttribute(this.cl, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aSize', new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aAlpha', new THREE.BufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage));
      this.mat = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 1 }, uFog: U.uFog, uMapSize: U.uMapSize }, vertexShader: P_VS, fragmentShader: P_FS, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
      this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; this.g = g; scene.add(this.pts);
    }
    add(x, y, z, vx, vy, vz, life, size, c, grav, grow, drag) { if (this.p.length >= this.max) return; this.p.push({ x, y, z, vx, vy, vz, life, max: life, size, c, grav: grav || 0, grow: grow || 0, drag: drag || 0 }); }
    clear() { this.p.length = 0; }
    update(dt, scale) {
      const P = this.p;
      for (let i = P.length - 1; i >= 0; i--) {
        const q = P[i]; q.life -= dt; if (q.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
        q.vy -= q.grav * dt; if (q.drag) { const d = Math.max(0, 1 - q.drag * dt); q.vx *= d; q.vz *= d; }
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.grav > 0 && q.y < .3) { q.y = .3; q.vy *= -.3; q.vx *= .5; q.vz *= .5; }
        q.size = Math.max(.3, q.size + q.grow * dt);
      }
      for (let n = 0; n < P.length; n++) { const q = P[n]; this.pos[n * 3] = q.x; this.pos[n * 3 + 1] = q.y; this.pos[n * 3 + 2] = q.z; this.cl[n * 3] = q.c[0]; this.cl[n * 3 + 1] = q.c[1]; this.cl[n * 3 + 2] = q.c[2]; this.sz[n] = q.size; this.al[n] = Math.min(1, q.life / q.max * 2.2); }
      this.g.setDrawRange(0, P.length); for (const k of ['position', 'aColor', 'aSize', 'aAlpha']) this.g.attributes[k].needsUpdate = true;
      this.mat.uniforms.uScale.value = scale;
    }
  }
  const fire = new PSys(900, true), smoke = new PSys(900, false), dust = new PSys(1600, false);

  /* ---------- overlays: rings, arrows, flags, ghost ---------- */
  const basic = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: .92 });
  const mkIM = (geo, mat, n, ro) => { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.renderOrder = ro; m.setColorAt(0, WHITE); scene.add(m); return m; };
  const ringIM = mkIM(MDL3.ringGeo(), basic(), 240, 3), frameIM = mkIM(MDL3.frameGeo(), basic(), 80, 3), markIM = mkIM(MDL3.ringGeo(), basic(), 60, 3);
  const arrowIM = mkIM(MDL3.arrowGeo(), UMAT.plain, 400, 2); arrowIM.castShadow = true;
  const rallyIM = mkIM(MDL3.rallyGeo(), UMAT.plain, 30, 2); rallyIM.castShadow = true;
  const ghosts = {}; let ghostOn = null;
  const ghostMat = new THREE.MeshLambertMaterial({ color: 0x9df08a, transparent: true, opacity: .55, depthWrite: false });
  function setGhost(g) {
    if (ghostOn && (!g || g.k !== ghostOn)) { ghosts[ghostOn].visible = false; ghostOn = null; }
    if (!g) return;
    let G = ghosts[g.k];
    if (!G) { G = new THREE.Group(); for (const p of MDL3.building(g.k).parts) if (p.m !== 'decal') G.add(new THREE.Mesh(p.geo, ghostMat)); G.renderOrder = 4; G.children.forEach(c => c.renderOrder = 4); scene.add(G); ghosts[g.k] = G; }
    const d = BD[g.k]; G.position.set((g.tx + d.w / 2) * TS, .2, (g.ty + d.h / 2) * TS); G.visible = true; ghostOn = g.k;
    ghostMat.color.setHex(g.ok ? 0x9df08a : 0xff6a5a);
  }
  function mark(x, z, hex) { marks.push({ x, z, c: col(hex || 0x7dd56f), t: 0 }); if (marks.length > 50) marks.shift(); }

  /* ---------- per-frame ---------- */
  function fogUpdate(st, dt) {
    const k = Math.min(1, dt * 6); let ch = false;
    for (let i = 0; i < N; i++) {
      const tg = st.reveal ? 1 : !st.expl[i] ? 0 : st.vis[i] ? 1 : .48; let a = fogA[i];
      if (a !== tg) { a += (tg - a) * k; if (Math.abs(tg - a) < .01) a = tg; fogA[i] = a; const v = (a * 255) | 0; if (fogData[i] !== v) { fogData[i] = v; ch = true; } }
    }
    if (ch) fogTex.needsUpdate = true;
  }
  function camUpdate() {
    cam.left = -view.w / 2; cam.right = view.w / 2; cam.top = view.h / 2; cam.bottom = -view.h / 2; cam.zoom = BASE * view.zoom;
    cam.position.set(view.x + CDIR.x * 3000, CDIR.y * 3000, view.z + CDIR.z * 3000); cam.lookAt(view.x, 0, view.z); cam.updateProjectionMatrix();
  }
  const LX = new THREE.Vector3().crossVectors(UP, LDIR).normalize(), LY = new THREE.Vector3().crossVectors(LDIR, LX);
  function shadowUpdate() {
    let r = 0; for (const [px, py] of [[0, 0], [view.w, 0], [0, view.h], [view.w, view.h]]) { const g = toGround(px, py); r = Math.max(r, Math.hypot(g.x - view.x, g.z - view.z)); }
    const hs = Math.ceil((r + 150) / 64) * 64, tx = hs * 2 / SM;
    _v.set(view.x, 0, view.z); const a = Math.round(_v.dot(LX) / tx) * tx, b = Math.round(_v.dot(LY) / tx) * tx, d = _v.dot(LDIR);
    _v.copy(LX).multiplyScalar(a).addScaledVector(LY, b).addScaledVector(LDIR, d);
    const sc = sun.shadow.camera; if (sc.right !== hs) { sc.left = -hs; sc.right = hs; sc.top = hs; sc.bottom = -hs; sc.near = 10; sc.far = 7000; sc.updateProjectionMatrix(); }
    sun.target.position.copy(_v); sun.position.copy(_v).addScaledVector(LDIR, 3000); sun.target.updateMatrixWorld();
  }
  function ustate(e, x, z) { let s = ust.get(e.id); if (!s) { s = { f: -e.face || 0, t: Math.random() * 3, walk: Math.random() * 6, lx: x, lz: z, seen: 0 }; ust.set(e.id, s); } return s; }
  function drawUnits(st, dt) {
    const stride = { cav: .19 }, al = st.alpha == null ? 1 : st.alpha;
    for (const e of st.W.ents.values()) {
      if (!e.u || e.gar) continue;
      if (!st.reveal && e.o !== st.me && !st.vis[Math.floor(e.y / TS) * MW + Math.floor(e.x / TS)]) continue;
      const x = e.px + (e.x - e.px) * al, z = e.py + (e.y - e.py) * al, s = ustate(e, x, z);
      const d = Math.hypot(x - s.lx, z - s.lz); s.lx = x; s.lz = z; s.t += dt; s.seen = clock;
      if (e.act === 1 && dt > 0) s.walk += Math.max(d, dt * 25) * (stride[e.k] || .29);
      let df = (-e.face || 0) - s.f; df = Math.atan2(Math.sin(df), Math.cos(df)); s.f += df * Math.min(1, dt * 12);
      const farm = e.act === 3 && e.k === 'vil' && e.ct === 0 && (() => { const id = st.W.occ[Math.floor(e.y / TS) * MW + Math.floor(e.x / TS)], b = id && st.W.ents.get(id); return !!(b && b.k === 'farm'); })();
      drawUnit(parts, e, x, z, s.f, s, null, farm);
    }
    if ((clock * 2 | 0) % 10 === 0) for (const [id, s] of ust) if (clock - s.seen > 4) ust.delete(id);
  }
  const deadS = { walk: 0, t: 0 }, deadE = { k: '', o: 0, id: 0, act: 0, face: 0, carry: 0, ct: 0 }, deadX = { fall: 0, sink: 0 };
  function drawCorpses(dt) {
    for (let i = corpses.length - 1; i >= 0; i--) {
      const c = corpses[i]; c.t += dt; if (c.t > 15) { corpses.splice(i, 1); continue; }
      const u = Math.min(1, c.t / .45); deadX.fall = u * u; deadX.sink = Math.max(0, (c.t - 9) * 1.4);
      deadE.k = c.k; deadE.o = c.o; deadE.id = c.id; drawUnit(parts, deadE, c.x, c.z, c.f, deadS, deadX, false);
    }
  }
  function arrowsUpdate(dt, st) {
    let n = 0;
    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i]; a.t += dt; const tg = st.W.ents.get(a.tid);
      if (tg) { a.ex = tg.x; a.ez = tg.y; a.ey = tg.u ? 9 : Math.min(30, (MDL3.BH[tg.k] || 30) * .4); }
      const u = a.t / a.T; if (u >= 1) { arrows.splice(i, 1); continue; }
      const dist = Math.hypot(a.ex - a.sx, a.ez - a.sz), hA = dist * .16 + 6;
      _v2.set(a.sx + (a.ex - a.sx) * u, a.sy + (a.ey - a.sy) * u + Math.sin(u * Math.PI) * hA, a.sz + (a.ez - a.sz) * u);
      _v.set(a.ex - a.sx, (a.ey - a.sy) + Math.cos(u * Math.PI) * Math.PI * hA, a.ez - a.sz).normalize();
      _q.setFromUnitVectors(XAX, _v); _m.compose(_v2, _q, ARS);
      if (n < 400) arrowIM.setMatrixAt(n++, _m);
    }
    arrowIM.count = n; arrowIM.instanceMatrix.needsUpdate = true;
  }
  function overlayUpdate(st, dt) {
    let n = 0, nf = 0;
    if (st.sel) for (const id of st.sel) {
      const e = st.W.ents.get(id); if (!e || (e.u && e.gar)) continue;
      const c = e.o === st.me ? SELC.own : SELC.foe;
      if (e.u) {
        if (!st.reveal && e.o !== st.me && !st.vis[Math.floor(e.y / TS) * MW + Math.floor(e.x / TS)]) continue;
        const al = st.alpha == null ? 1 : st.alpha, r = e.k === 'cav' ? 12.5 : 8.5;
        _m.makeScale(r, 1, r).setPosition(e.px + (e.x - e.px) * al, .55, e.py + (e.y - e.py) * al); if (n < 240) { ringIM.setMatrixAt(n, _m); ringIM.setColorAt(n, c); n++; }
      } else if (nf < 80) { const d = BD[e.k]; _m.makeScale(d.w * 16 + 3, 1, d.h * 16 + 3).setPosition(e.x, .6, e.y); frameIM.setMatrixAt(nf, _m); frameIM.setColorAt(nf, c); nf++; }
    }
    ringIM.count = n; frameIM.count = nf; ringIM.instanceMatrix.needsUpdate = frameIM.instanceMatrix.needsUpdate = true; ringIM.instanceColor.needsUpdate = frameIM.instanceColor.needsUpdate = true;
    let nm = 0;
    for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i]; m.t += dt; if (m.t > .55) { marks.splice(i, 1); continue; } const r = 3 + 13 * (1 - m.t / .55); _m.makeScale(r, 1, r).setPosition(m.x, .7, m.z); markIM.setMatrixAt(nm, _m); markIM.setColorAt(nm, m.c); nm++; }
    markIM.count = nm; markIM.instanceMatrix.needsUpdate = true; markIM.instanceColor.needsUpdate = true;
    let nr = 0;
    if (st.rally) for (const f of st.rally) { if (nr >= 30) break; _m.makeRotationY(Math.PI / 4).setPosition(f.x, 0, f.z); rallyIM.setMatrixAt(nr, _m); rallyIM.setColorAt(nr, PC[f.o]); nr++; }
    rallyIM.count = nr; rallyIM.instanceMatrix.needsUpdate = true; rallyIM.instanceColor.needsUpdate = true;
    setGhost(st.ghost || null);
  }
  function rubbleUpdate(dt) {
    for (let i = rubbles.length - 1; i >= 0; i--) { const r = rubbles[i]; r.t += dt; if (r.t > 26) r.g.position.y = -(r.t - 26) * .9; if (r.t > 42) { scene.remove(r.g); rubbles.splice(i, 1); } }
  }
  function visAt(x, z) { const st = last; return !st || st.reveal || st.vis[Math.floor(z / TS) * MW + Math.floor(x / TS)]; }
  function event(ev) {
    const st = last;
    switch (ev.e) {
      case 'arrow': {
        const src = ev.s && st ? st.W.ents.get(ev.s) : null; let sx = ev.x, sz = ev.y + 10, sh = 14;
        if (src) { sx = src.x; sz = src.y; sh = src.u ? 14 : (SHOOT_H[src.k] || 40); }
        arrows.push({ sx, sy: sh, sz, tid: ev.tid, ex: sx, ey: 9, ez: sz, T: ev.T, t: 0 }); break;
      }
      case 'hit': if (visAt(ev.x, ev.y)) { if (ev.b) for (let i = 0; i < 4; i++) dust.add(ev.x + (Math.random() - .5) * 24, 6 + Math.random() * 14, ev.y + (Math.random() - .5) * 24, (Math.random() - .5) * 20, 10, (Math.random() - .5) * 20, .8, 4 + Math.random() * 3, [.62, .58, .5], 0, 6, 1); else for (let i = 0; i < 4; i++) fire.add(ev.x + (Math.random() - .5) * 6, 9 + Math.random() * 6, ev.y + (Math.random() - .5) * 6, (Math.random() - .5) * 60, 20 + Math.random() * 30, (Math.random() - .5) * 60, .18, 1.6, [1, .92, .6], 120); } break;
      case 'die': if (visAt(ev.x, ev.y)) { corpses.push({ k: ev.k, o: ev.o, x: ev.x, z: ev.y, f: ev.f != null ? -ev.f : Math.random() * 6, t: 0, id: ev.id || 0 }); if (corpses.length > 80) corpses.shift(); for (let i = 0; i < 5; i++) dust.add(ev.x, 2, ev.y, (Math.random() - .5) * 26, 6, (Math.random() - .5) * 26, .7, 3, [.56, .5, .4], 0, 6, 2); } break;
      case 'col': {
        if (!visAt(ev.x, ev.y)) break;
        const w = ev.w || 1, parts2 = rubGeo[w] || (rubGeo[w] = MDL3.rubble(w)), g = new THREE.Group();
        for (const p of parts2) { const m = new THREE.Mesh(p.geo, MAT[p.m]); m.castShadow = true; m.receiveShadow = true; g.add(m); }
        g.position.set(ev.x, 0, ev.y); g.rotation.y = Math.random() * 6.28; scene.add(g); rubbles.push({ g, t: 0 });
        for (let i = 0; i < 40 * w; i++) dust.add(ev.x + (Math.random() - .5) * w * 30, Math.random() * 30, ev.y + (Math.random() - .5) * w * 30, (Math.random() - .5) * 30, 8 + Math.random() * 16, (Math.random() - .5) * 30, 1.6 + Math.random() * 1.4, 8 + Math.random() * 8, [.55, .5, .44], 0, 10, 1.2);
        break;
      }
      case 'done': if (visAt(ev.x, ev.y)) for (let i = 0; i < 18; i++) dust.add(ev.x + (Math.random() - .5) * 60, 2, ev.y + (Math.random() - .5) * 60, (Math.random() - .5) * 20, 6 + Math.random() * 6, (Math.random() - .5) * 20, 1.2, 6, [.66, .6, .5], 0, 7, 1); break;
    }
  }
  let decorT = 0;
  function frame(st) {
    last = st; const dt = st.dt == null ? .016 : Math.min(.1, st.dt), adt = st.freeze ? 0 : dt; clock = st.t || 0; U.uTime.value = clock;
    fogUpdate(st, dt); camUpdate();
    bUpdate(st, adt);
    if ((decorT += dt) > 1) { decorT = 0; hideDecorUnder(); }
    parts.begin(); drawUnits(st, adt); drawCorpses(adt); parts.end();
    arrowsUpdate(adt, st); overlayUpdate(st, adt); rubbleUpdate(adt);
    const sc = cam.zoom * view.dpr; fire.update(adt, sc); smoke.update(adt, sc); dust.update(adt, sc);
    shadowUpdate();
    R.render(scene, cam);
  }
  function resize(w, h, dpr) { view.w = w; view.h = h; view.dpr = dpr; R.setPixelRatio(dpr); R.setSize(w, h, false); }
  function toScreen(x, z, h) { const s = BASE * view.zoom, dx = x - view.x, dz = z - view.z; return { x: view.w / 2 + s * Math.SQRT1_2 * (dx - dz), y: view.h / 2 + s * .353553 * (dx + dz) - s * COS30 * (h || 0) }; }
  function toGround(px, py) { const s = BASE * view.zoom, dx = px - view.w / 2, dy = py - view.h / 2; return { x: view.x + (Math.SQRT1_2 * dx + SQ2 * dy) / s, z: view.z + (-Math.SQRT1_2 * dx + SQ2 * dy) / s }; }

  /* ---------- small rendered portraits for the interface ---------- */
  const icons = {};
  function icon(kind, k, o, size) {
    const key = kind + k + o; if (icons[key]) return icons[key];
    size = size || 96; const S = size * 2, rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xdde6ff, 0x6c5c3c, 1.7)); const l = new THREE.DirectionalLight(0xfff0d8, 3.1); l.position.copy(LDIR).multiplyScalar(100); sc.add(l);
    let H, ext, ps = null;
    if (kind === 'b') { const md = MDL3.building(k); for (const p of md.parts) if (p.m !== 'decal') sc.add(new THREE.Mesh(p.geo, p.m === 'cloth' ? MAT['cloth' + o] : MAT[p.m])); H = md.H; ext = BD[k].w * 22 + H * .32; }
    else { ps = new PartSet(sc, 1, false); ps.begin(); drawUnit(ps, { k, o, id: 1, act: 0, face: 0, carry: 0, ct: 0 }, 0, 0, -1.15, { walk: 0, t: 0 }, null, false); ps.end(); H = k === 'cav' ? 27 : 22; ext = k === 'cav' ? 17 : 12.5; }
    const c = new THREE.OrthographicCamera(-ext, ext, ext, -ext, 1, 6000), cy = H * .42;
    c.position.set(CDIR.x * 2000, cy + CDIR.y * 2000, CDIR.z * 2000); c.lookAt(0, cy, 0); c.updateProjectionMatrix();
    const pf = U.uFog.value; U.uFog.value = whiteTex;
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(sc, c);
    const px = new Uint8Array(S * S * 4); R.readRenderTargetPixels(rt, 0, 0, S, S, px);
    R.setRenderTarget(null); R.setClearColor(0x000000, 1); U.uFog.value = pf;
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), id = g.createImageData(S, S);
    for (let y = 0; y < S; y++) id.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
    g.putImageData(id, 0, 0); rt.dispose(); if (ps) ps.dispose(sc);
    return icons[key] = cv.toDataURL();
  }
  return { load, frame, resize, event, tile, toScreen, toGround, mark, icon, view, BH: MDL3.BH, renderer: R, _dbg: { sun, scene, cam, hemi } };
}
return { create, BASE, PHEX };
})();
