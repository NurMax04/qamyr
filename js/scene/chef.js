// Аспаз-қуыршақ: chefs.bin-нен модельді жинап, қаңқасын параметрлер арқылы басқарады.
// Барлық анимация chef.p (жай сандар) арқылы жүреді, сондықтан GSAP кез келген позаны скроллмен айдай алады.
import * as THREE from 'three';
import { chefMaterials, eyeTexture, eyeShade, Phys } from './materials.js';
import { bake, url } from '../bake.js';
import { LITE } from '../tier.js';
import { ACTS, noise } from './acts.js';

/** Браузерге тыныс береді: ұзақ есепті бөліп, бет қатып қалмайды. */
export const breathe = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }));

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ── позалар ──────────────────────────────────────────────
   u — иық бағыты, f — білек бағыты, t — сан, s — балтыр.
   x әрқашан «сыртқа» деп жазылады, оң жақ өзі айналанады. */
// Бет: open — жақ, part — ерін саңылауы, smile (−мұң … +күлкі), wide (<.6 ерін шүртию, >.6 керілу), sneer — үстіңгі ерін,
// puff — ұрт, press — ерін қымтау, asym — қисық күлкі, brow — қас көтеру, browT (+уайым … −ашу), cock — бір қасы,
// lid — қабақ (+жұму … −бақырайту), lidL/lidR — жеке көз, squint — төменгі қабақ, tongue — тіл.
// st — тік тұр (салмақ бір аяқтан екіншісіне ауысады), shrug — иық.
const N0 = { lean: 0, side: 0, twist: 0, hx: 0, hy: 0, hz: 0, py: 0, gripL: 0, gripR: 0, purseL: 0, purseR: 0, okR: 0, pointL: 0, pointR: 0, wristL: 0, wristR: 0, sway: 0, stache: 0, hatT: 0, tw: 0, st: 0, shrug: 0,
  brow: 0, browT: 0, cock: 0, lid: 0, lidL: 0, lidR: 0, squint: 0, open: 0, part: 0, smile: .3, wide: .6, sneer: 0, puff: 0, press: 0, asym: 0, tongue: 0, foot: 0 };
export const POSES = {
  idle: { uL: [.34, -.93, -.04], fL: [.12, -.90, .42], uR: [.38, -.92, .06], fR: [.02, -.84, .54], t: [.10, -1, 0], s: [.02, -1, 0], st: 1, smile: .42, asym: .25 },
  hips: { u: [.80, -.60, -.20], f: [-.62, -.72, .30], gripL: 1, gripR: 1, t: [.13, -1, 0], s: [.03, -1, 0], st: 1, smile: .45, asym: .5, brow: .1, browT: -.1, cock: .35, hx: -.04 },
  fold: { u: [.62, -.62, .48], f: [-.45, .02, .90], t: [.10, -1, 0], s: [.02, -1, 0], st: 1, smile: .15, asym: .3, browT: -.35, cock: .3, tw: .3 },
  cheer: { uL: [.55, .70, .16], fL: [.22, .95, .18], uR: [.62, .58, .10], fR: [.12, .98, .16], t: [.16, -1, .05], s: [.05, -1, -.05], st: 1, open: .62, smile: 1, wide: .66, brow: .55, squint: .55, hx: -.16 },
  fly: { uL: [.78, .50, .22], fL: [.42, .80, .42], uR: [.86, .20, .30], fR: [.62, .62, .48], tL: [.40, -.66, .62], tR: [.34, -.86, .30], sL: [.30, -.90, -.25], sR: [.20, -.72, -.66], open: .95, smile: -.35, wide: .68, brow: .9, browT: .7, lid: -.35, foot: -.3, hx: -.12, shrug: .5 },
  flail: { uL: [.90, .34, -.10], fL: [.42, .88, .2], uR: [.80, -.10, .42], fR: [.52, .62, .58], tL: [.52, -.60, -.45], tR: [.34, -.66, .62], sL: [.40, -.62, -.62], sR: [.22, -.95, -.10], open: 1, smile: -.45, wide: .74, brow: .9, browT: .85, lid: -.35, foot: .3, shrug: .6 },
  sit: { uL: [.58, -.78, .10], fL: [.42, -.80, .42], uR: [.50, -.80, .30], fR: [-.10, -.62, .78], tL: [.42, -.08, .92], tR: [.36, .02, .94], sL: [.24, -.12, .97], sR: [.20, -.30, .93], smile: .4, asym: .3, brow: .2, footL: -1.25, footR: -1.05, lean: -.05 },
  belly: { u: [.80, .30, .5], f: [.72, .35, .58], t: [.30, -.95, -.25], s: [.22, -.92, -.32], open: .7, smile: .8, wide: .7, brow: .7, squint: .4, foot: .9, hx: -.75 },
  brace: { uL: [.56, -.72, .40], fL: [.34, .22, .91], uR: [.70, -.62, .22], fR: [.46, -.12, .88], tL: [.30, -.94, .16], tR: [.38, -.90, -.18], s: [.06, -.98, -.18], st: .5, part: .8, open: .16, smile: -.5, wide: .74, brow: .55, browT: .75, lid: -.22, lean: .12, shrug: .55 },
  look: { uL: [.34, -.93, .02], fL: [.16, -.90, .40], uR: [.42, -.78, .46], fR: [-.22, .62, .75], t: [.10, -1, 0], s: [.02, -1, 0], st: 1, hx: -.55, open: .24, part: 1, smile: .1, wide: .5, brow: .7, browT: .2, lid: -.2 },
  tongue: { uL: [.50, -.80, .30], fL: [.45, -.10, .88], uR: [.62, -.66, .40], fR: [.50, .25, .82], t: [.16, -1, 0], s: [.06, -1, 0], st: 1, hx: -.60, open: .85, smile: .7, wide: .62, brow: .4, lid: .15, squint: .5, tongue: 1 },
  shiver: { uL: [.30, -.86, .40], fL: [-.72, .34, .62], uR: [.32, -.80, .50], fR: [-.70, .20, .70], t: [.02, -1, .05], s: [.0, -1, 0], st: .4, hx: .10, part: 1, open: .10, smile: -.35, wide: .82, brow: .25, browT: .9, squint: .5, lid: .1, lean: .16, shrug: 1, tw: .5 },
  point: { uL: [.62, -.70, -.05], fL: [-.40, -.78, .46], gripL: 1, uR: [.55, -.52, .60], fR: [.40, .28, .87], t: [.12, -1, 0], s: [.02, -1, 0], st: 1, open: .30, part: 1, smile: .75, wide: .64, brow: .4, cock: .3, squint: .25 },
  run1: { u: [.42, -.55, .75], f: [.05, .45, .9], t: [.12, -.55, .84], s: [.05, -.95, -.35], open: .9, smile: -.4, wide: .7, brow: 1, browT: .7, lid: -.3, lean: .30, foot: -.2 },
  hang: { u: [.50, .84, .20], f: [.02, 1, .06], t: [.16, -.92, .30], s: [.08, -.94, -.30], open: .4, smile: .9, wide: .66, brow: .6, squint: .3, gripL: 1, gripR: 1, foot: .35, hx: -.1 },
  grip: { u: [.42, -.60, .68], f: [-.25, .05, .97], t: [.24, -.97, .05], s: [.06, -1, -.05], st: 1, gripL: 1, gripR: 1, press: .6, smile: .3, browT: -.4 },
  bow: { u: [.52, -.76, .38], f: [-.55, -.10, .80], t: [.08, -1, 0], s: [.02, -1, 0], st: 1, lean: .5, hx: .18, smile: .9, lid: .55, brow: .3, squint: .4 },
  // күйіп шыққан соң: иығы түсіп, есеңгіреп тұр
  sooty: { uL: [.30, -.95, .02], fL: [.10, -.97, .22], uR: [.36, -.93, .08], fR: [.16, -.94, .30], t: [.08, -1, 0], s: [.02, -1, 0], st: 1, smile: -.30, wide: .48, part: .8, open: .10, brow: .35, browT: .35, lid: -.25, tw: .1, shrug: -.3 },
};

/** Позаны chef.p кілттеріне жаяды. over — қосымша мәндер (бір қолды бөлек қозғауға: uL, fR...). */
export function flat(name, over = {}) {
  const P = { ...N0, ...POSES[name], ...over }, o = {};
  for (const [k, base] of [['u', 'u'], ['f', 'f'], ['t', 't'], ['s', 's']])
    for (const S of ['L', 'R']) (over[k + S] || over[base] || P[k + S] || P[base]).forEach((x, i) => { o[k + S + i] = x; });
  for (const S of ['L', 'R']) { o['grip' + S] = P['grip' + S]; o['tw' + S] = P['tw' + S] ?? P.tw; o['foot' + S] = P['foot' + S] ?? P.foot; }
  for (const k of Object.keys(P)) if (typeof P[k] === 'number' && !['tw', 'foot'].includes(k)) o[k] = P[k];
  return o;
}

/* ── модельдерді жүктеу ── */
export async function loadChefs(base, onProgress) {
  const data = await bake('chefs', [url(base + (LITE ? 'chefs-m' : 'chefs')), LITE], { onProgress }), mats = chefMaterials(), out = {};
  for (const [n, m] of Object.entries(data)) { out[n] = new Chef(n, m, mats); await breathe(); }
  return out;
}

/** Дайын массивтерден (bake.js) three геометриясын жинайды. org — бөлшектің тірек нүктесі. */
export function geometry(p, org) {
  const g = new THREE.BufferGeometry(), A = (k, a, n, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, n, norm));
  if (org) for (let i = 0; i < p.position.length; i += 3) { p.position[i] -= org.x; p.position[i + 1] -= org.y; p.position[i + 2] -= org.z; }
  A('position', p.position, 3); A('normal', p.normal, 4, true); A('color', p.color, 4, true); A('aAc', p.ac, 4, true); g.setIndex(new THREE.BufferAttribute(p.index, 1));
  if (p.morph) { g.morphTargetsRelative = true; g.morphAttributes.position = p.morph.map((m) => { const a = new THREE.BufferAttribute(m.P, 3); a.name = m.k; return a; }); g.morphAttributes.normal = p.morph.map((m) => new THREE.BufferAttribute(m.N, 3)); }
  if (p.skinIndex) { A('skinIndex', p.skinIndex, 4); A('skinWeight', p.skinWeight, 4, true); }
  return g;
}

// кадр сайын жол құрастырмау үшін дайын кілттер
const KEY = Object.fromEntries(['L', 'R'].map((S) => [S, { u: [0, 1, 2].map((i) => 'u' + S + i), f: [0, 1, 2].map((i) => 'f' + S + i), t: [0, 1, 2].map((i) => 't' + S + i), s: [0, 1, 2].map((i) => 's' + S + i), arm: 'arm' + S, fore: 'fore' + S, hand: 'hand' + S, leg: 'leg' + S, shin: 'shin' + S, foot: 'foot' + S, tw: 'tw' + S, grip: 'grip' + S, wrist: 'wrist' + S, hb: 'hb' + S, uD: 'u' + S, fD: 'f' + S, tD: 't' + S, sD: 's' + S }]));
const HANDS = ['palm', 'fist', 'purse', 'point', 'ok']; // қол пішіндері: 🤌 purse, ☝ point, 👌 ok
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = v3(), _b = v3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
const X = v3(1, 0, 0);

export class Chef {
  constructor(name, meta, shared) {
    this.name = name; this.meta = meta;
    this.root = new THREE.Group(); this.root.name = name;       // орны
    this.tumble = new THREE.Group(); this.body = new THREE.Group(); // дене ортасынан айналу
    this.root.add(this.tumble); this.tumble.add(this.body);
    this.mats = Object.fromEntries(Object.entries(shared).map(([k, m]) => {
      const c = m.clone(); c.onBeforeCompile = null; return [k, m.constructor ? repatch(m, c, k) : c];
    }));
    this.p = { x: 0, y: 0, z: 0, ry: 0, rx: 0, rz: 0, sq: 1, scale: 1, hatY: 0, hatX: 0, hatR: 0, hatSq: 1, soot: 0, run: 0, flap: 0, dark: 0, look: 1, vis: 1, shake: 0, ...flat('idle') };
    this.q = { ...this.p }; this.sp = {}; this.act = null; this.actW = {}; this.peers = []; this.gz = { t: 0, kind: 0, x: 0, y: 0 }; this.fresh = true; this.shift = 0;
    this.fx = { y: 0, sq: 1, ry: 0 }; this.eyeT = v3(0, 1, 10); this.phase = name.length * 1.7;
    this.blinkAt = 1 + Math.random() * 3; this.blink = 0;
    this.hatS = { x: 0, z: 0, vx: 0, vz: 0 }; this.prev = v3(); this.vel = v3(); this.acc = v3();

    // сүйектер
    const B = this.bones = {}, bind = this.bind = {}, list = [];
    for (const b of meta.bones) {
      const o = new THREE.Bone(); o.name = b.n; bind[b.n] = v3(...b.x);
      const par = b.p ? B[b.p] : this.body;
      o.position.copy(bind[b.n]).sub(b.p ? bind[b.p] : v3()); par.add(o); B[b.n] = o; list.push(o);
    }
    this.pivotY = bind.pelvis.y + (name === 'bake' ? .22 : .12);
    this.dirs = {};
    for (const S of ['L', 'R']) {
      this.dirs['u' + S] = bind['fore' + S].clone().sub(bind['arm' + S]).normalize();
      this.dirs['f' + S] = bind['hand' + S].clone().sub(bind['fore' + S]).normalize();
      this.dirs['t' + S] = bind['shin' + S].clone().sub(bind['leg' + S]).normalize();
      this.dirs['s' + S] = bind['foot' + S].clone().sub(bind['shin' + S]).normalize();
    }
    this.body.updateWorldMatrix(true, true);
    const skel = new THREE.Skeleton(list, list.map((b) => new THREE.Matrix4().makeTranslation(...bind[b.name].clone().negate().toArray())));

    // бет: қас пен мұрт өз тірегінде
    const H = v3(...meta.H), hb = bind.head;
    const pivot = (key, at) => { const g = new THREE.Group(); g.position.copy(at).sub(hb); B.head.add(g); B[key] = g; bind[key] = at.clone(); g.userData.p0 = g.position.clone(); return g; };
    for (const s of [1, -1]) pivot('brow' + (s > 0 ? 'L' : 'R'), v3(s * meta.brow[0], meta.brow[1], meta.brow[2]).add(H));
    pivot('mustache', v3(0, -.10, .34).add(H)); pivot('jaw', v3(...meta.jaw.x).add(H));
    this.lids = []; this.eyes = []; const [SN, SM] = LITE ? [20, 14] : [40, 32];
    const tex = eyeTexture(meta.eye.iris), [ex, ey, ez] = meta.eye.c, er = meta.eye.r;
    const eyeMat = this.eyeMat = Phys({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0, roughness: .12, clearcoat: 1, clearcoatRoughness: .04 });
    const rimC = (g) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), y = g.attributes.position; for (let i = 0; i < n; i++) { const h = y.getY(i) / (er * 1.075), k = h < .10 ? .34 : h < .20 ? .80 : 1; a[i * 3] = k; a[i * 3 + 1] = k * (h < .1 ? .8 : 1); a[i * 3 + 2] = k * (h < .1 ? .75 : 1); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const eg = new THREE.SphereGeometry(er, SN, SM); eg.rotateX(Math.PI / 2);
    const lidMat = this.lidMat = Phys({ vertexColors: true, color: new THREE.Color(meta.skin).multiplyScalar(.93), roughness: .55, side: THREE.DoubleSide, sheen: .6, sheenColor: new THREE.Color('#ff7a55') });
    const lg = rimC(new THREE.SphereGeometry(er * 1.075, SN, SM, 0, Math.PI * 2, 0, Math.PI * .5));
    this.lash = ['L', 'R'].map((S) => pivot('lash' + S, H.clone().add(v3(0, ey, ez))));
    for (const s of [1, -1]) {
      const g = new THREE.Group(); g.position.set(s * ex, ey, ez).add(H).sub(hb); B.head.add(g);
      const ball = new THREE.Mesh(eg, eyeShade(eyeMat.clone(), er)); ball.material.map = ball.material.emissiveMap = tex; g.add(ball); this.eyes.push(ball);
      const up = new THREE.Mesh(lg, lidMat), lo = new THREE.Mesh(lg, lidMat); lo.scale.set(.982, -.982, .982); g.add(up, lo);
      this.lids.push([up, lo]); ball.castShadow = up.castShadow = false; up.receiveShadow = lo.receiveShadow = true;
    }

    this.faceMeshes = [];
    this.grips = {};
    for (const e of meta.parts) {
      const skinned = !!e.skinIndex, key = e.b, g = geometry(e, skinned ? null : bind[key]);
      const kind = LITE ? `${e.m}|${skinned ? 's' : ''}${e.morph?.length || ''}` : e.m; let m = this.mats[kind] ||= repatch(this.mats[e.m], this.mats[e.m].clone(), e.m); // тор түрі басқа болса, материал да бөлек (kindOf, main.js)
      if (e.n === 'head') { m = this.mats.face = repatch(this.mats.skin, this.mats.skin.clone(), 'skin'); const E = v3(ex, ey, ez).add(H).sub(hb); m.userData.uEye.value.set(E.x, E.y, E.z, er); m.userData.uMo.value.copy(v3(0, meta.mouth.y, meta.mouth.z).add(H).sub(hb)); }
      let o;
      if (skinned) { o = new THREE.SkinnedMesh(g, m); this.body.add(o); o.bind(skel, new THREE.Matrix4()); o.frustumCulled = false; }
      else { o = new THREE.Mesh(g, m); B[key].add(o); }
      o.name = e.n; o.castShadow = LITE ? !/^(teeth|tongue|brow|lash|mustache|shoe|hair|mane)/.test(e.n) : e.m !== 'teeth'; o.receiveShadow = true; if (LITE && e.m === 'teeth') (this.inner ||= []).push(o);
      if (/^(palm|fist|purse|point|ok)[LR]$/.test(e.n)) this.grips[e.n] = o;
      if (e.morph) { o.userData.keys = e.morph.map((x) => x.k); this.faceMeshes.push(o); }
      if (e.n === 'tongue') this.tongue = o;
    }
    if (name === 'aisha') this.initBraids();
    this.body.position.y = -this.pivotY;
    this.apply(0, 0);
  }

  set(pose, over) { Object.assign(this.p, flat(pose, over)); return this; }

  aim(bone, bindDir, x, y, z, parentQ) {
    _a.set(x, y, z).normalize(); _q.setFromUnitVectors(bindDir, _a);
    if (parentQ) { _q2.copy(parentQ).invert().multiply(_q); bone.quaternion.copy(_q2); } else bone.quaternion.copy(_q);
    return _q.clone();
  }

  /** Серіппе: мәнді нысанаға инерциямен жеткізеді (k — қаттылық, z — өшу). Скролл тоқтаса да дене тербеліп барып басылады. */
  spring(key, target, dt, k = 170, z = .62) {
    const s = this.sp[key] || (this.sp[key] = [target, 0]);
    if (!dt || this.fresh) { s[0] = target; s[1] = 0; return target; }
    const n = dt > .02 ? 2 : 1, h = dt / n, c = 2 * z * Math.sqrt(k);
    for (let i = 0; i < n; i++) { s[1] += ((target - s[0]) * k - c * s[1]) * h; s[0] += s[1] * h; }
    return s[0];
  }

  /** p — режиссёр берген поза. q — соның үстіне тірі қимыл қосылған көшірмесі. */
  live(dt, t) {
    const q = Object.assign(this.q, this.p), W = this.actW, ph = this.phase;
    if (this.act && !(this.act in W)) W[this.act] = 0;
    const calm = 1 - Math.min(1, q.run + q.dark), n = (f, o) => noise(t * f + ph * 7.3 + o);
    // қол, бас, бет ешқашан қатып тұрмайды
    for (const S of ['L', 'R']) { const o = S === 'L' ? 11 : 29; const K = KEY[S]; for (let i = 0; i < 3; i++) { q[K.u[i]] += n(.42, o + i * 5) * .055 * calm; q[K.f[i]] += n(.55, o + 40 + i * 5) * .10 * calm; } q[K.tw] += n(.4, o + 60) * .22 * calm; }
    q.hx += n(.5, 3) * .05; q.hy += n(.37, 7) * .10 * calm; q.hz += n(.33, 13) * .075 * calm; q.twist += n(.27, 17) * .07 * calm; q.lean += n(.31, 19) * .025 * calm;
    q.smile += n(.45, 23) * .10; q.asym += n(.3, 31) * .35; q.cock += Math.max(0, n(.33, 37) - .25) * .7; q.brow += Math.max(0, n(.6, 41) - .3) * .5; q.press += Math.max(0, n(.4, 43) - .35) * .5 * (q.open < .1 ? 1 : 0); q.squint += n(.4, 47) * .08;
    for (const k of Object.keys(W)) {
      const w = W[k] = this.fresh || !dt ? +(k === this.act) : W[k] + ((k === this.act ? 1 : 0) - W[k]) * (1 - Math.exp(-dt * 5));
      if (w < .004 && k !== this.act) { delete W[k]; continue; }
      ACTS[k]?.(q, w * (k === 'strain' ? 1 : calm), t, this); // «ауыр көтеру» мимикасы жүгіргенде де қалады
    }
    return q;
  }

  /** dt — секунд, t — уақыт. */
  apply(dt, t) {
    this.root.visible = this.p.vis > .01;
    if (!this.root.visible) { this.fresh = true; return; }
    const p = this.live(dt, t), B = this.bones, ph = this.phase, sp = (k, v, a, z) => this.spring(k, v, dt, a, z);
    const br = Math.sin(t * 1.9 + ph + .5 * Math.sin(t * .6)), h = this.meta.height, ground = p.st * (1 - Math.min(1, p.run));
    const sh = p.shake ? Math.sin(t * 46 + ph) * .012 * p.shake : 0;
    this.root.position.set(p.x + sh, p.y + this.fx.y, p.z); this.root.rotation.y = p.ry + this.fx.ry;
    const sq = p.sq * this.fx.sq * (1 + br * .004), sx = 1 / Math.sqrt(Math.max(p.sq * this.fx.sq, .2));
    this.root.scale.set(p.scale * sx, p.scale * sq, p.scale * sx);

    // салмақ бір аяқтан екіншісіне ауысады: жамбас жылжиды, табан орнында қалады
    const wn = noise(t * .23 + ph * 3.1), shift = this.shift = sp('shift', Math.sign(wn) * Math.min(1, Math.abs(wn) * 2.6) * .022 * h * ground + (p.sway || 0) * h * .05, 26, .9);
    this.tumble.position.set(shift, this.pivotY + p.py - Math.abs(shift) * .10, 0); this.tumble.rotation.set(p.rx, 0, p.rz, 'ZXY');
    B.pelvis.rotation.z = -shift / h * 1.6;
    B.spine.rotation.set(sp('lean', p.lean, 120, .6) + br * .010, sp('twist', p.twist, 90, .6), sp('side', p.side, 110, .5) + shift / h * 2.6);
    B.spine.scale.set(1 + br * .010, 1 + br * .004, 1 + br * .016);

    const rp = t * 15 + ph; if (p.run > .01) this.root.position.y += Math.abs(Math.sin(rp)) * .07 * p.run * p.scale;
    const shrug = sp('shrug', p.shrug, 90, .7) * .026 * h + br * .0035 * h;
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? 1 : -1, K = KEY[S], D = this.dirs, off = s > 0 ? 0 : 2.1, fl = p.flap ? p.flap : 0, w1 = t * (s > 0 ? 12.2 : 13.4) + ph + off;
      B[K.arm].position.y = this.bind[K.arm].y - this.bind.spine.y + shrug;
      const u0 = sp(K.u[0], p[K.u[0]], 150, .55), u1 = sp(K.u[1], p[K.u[1]], 150, .55), u2 = sp(K.u[2], p[K.u[2]], 150, .55), f0 = sp(K.f[0], p[K.f[0]], 120, .5), f1 = sp(K.f[1], p[K.f[1]], 120, .5), f2 = sp(K.f[2], p[K.f[2]], 120, .5);
      const u = this.aim(B[K.arm], D[K.uD], s * u0, u1 + Math.sin(w1) * .40 * fl, u2 + Math.cos(w1) * .34 * fl);
      this.aim(B[K.fore], D[K.fD], s * f0, f1 + Math.sin(w1 - .9) * .5 * fl, f2 + Math.cos(w1 - .9) * .35 * fl, u);
      _q.setFromAxisAngle(D[K.fD], s * p[K.tw] * 1.6); B[K.hand].quaternion.copy(_q);
      const bend = sp(K.hb, (p[K.wrist] || 0), 140, .5); if (bend) B[K.hand].quaternion.multiply(_q2.setFromAxisAngle(X, bend));
      let hand = p[K.grip] > .5 ? 'fist' : 'palm'; for (const k of ['purse', 'point', 'ok']) if (p[k + S] > .5 && this.grips[k + S]) hand = k;
      for (const k of HANDS) { const o = this.grips[k + S]; if (o) o.visible = k === hand; }
      const c = Math.sin(rp + (s > 0 ? 0 : Math.PI)), c2 = Math.cos(rp + (s > 0 ? 0 : Math.PI)), L = (a, b) => a + (b - a) * p.run;
      const dx = shift * .4 / (this.pivotY * .95), free = ground * Math.max(0, -s * shift / h) * 9;  // бос аяқтың тізесі сәл бүгіледі
      const th = this.aim(B[K.leg], D[K.tD], s * p[K.t[0]] - dx, L(p[K.t[1]], -.8), L(p[K.t[2]] + free * .5, c * .85));
      const w = this.aim(B[K.shin], D[K.sD], s * p[K.s[0]] - dx, L(p[K.s[1]], -.85), L(p[K.s[2]] - free * .5, c * .5 - .45 - .4 * c2), th);
      _q.setFromAxisAngle(X, p[K.foot] + p.run * (.25 - c * .5)); B[K.foot].quaternion.copy(w.invert().multiply(_q));
    }

    this.gaze(p, dt, t); this.face(p, dt, t);
    for (const mm of Object.values(this.mats)) mm.userData.uSoot.value = p.soot;
    for (const e of this.eyes) e.material.emissiveIntensity = p.dark;

    this.physics(dt);
    B.hat.position.copy(this.bind.hat).sub(this.bind.head); B.hat.position.y += p.hatY + Math.min(0, this.hatS.b || 0) * -.3; B.hat.position.x += p.hatX;
    B.hat.scale.set(1 + (1 - p.hatSq) * .25, p.hatSq, 1 + (1 - p.hatSq) * .25);
    B.hat.rotation.set(this.hatS.x * .6 + (p.hatT || 0), 0, this.hatS.z * .6 + p.hatR);
    this.fresh = !dt;
  }

  /** Көз алдымен «секіріп» қарайды, бас артынан ереді. Нысаналар: меңзер, басқа аспаз, кездейсоқ бір жер. */
  gaze(p, dt, t) {
    const B = this.bones, g = this.gz;
    this.body.updateWorldMatrix(true, false); B.spine.updateMatrix(); B.head.updateMatrix();
    if ((g.t -= dt) < 0) {
      const r = Math.random(), was = g.kind; g.t = .5 + Math.random() * 2.1; g.kind = p.look < .2 || !this.peers.length || r < .55 ? 0 : 1 + Math.floor(Math.random() * this.peers.length);
      g.x = (Math.random() - .5) * .30; g.y = (Math.random() - .5) * .18; if (g.kind !== was && Math.random() < .6) this.blink = 1;
    }
    let hy = 0, hx = 0, lx = g.x * .6, ly = g.y * .6;
    if (p.look > .01) {
      const peer = g.kind && this.peers[g.kind - 1]; B.head.getWorldPosition(_a);
      if (peer && peer.root.visible && peer !== this) { peer.bones.head.getWorldPosition(_b); _b.y += .2; } else _b.copy(this.eyeT);
      _b.sub(_a); B.spine.getWorldQuaternion(_q).invert(); _b.applyQuaternion(_q).normalize();
      const yaw = Math.atan2(_b.x, Math.max(_b.z, .15)) + g.x, pit = Math.asin(THREE.MathUtils.clamp(_b.y, -1, 1)) + g.y;
      hy = THREE.MathUtils.clamp(yaw * .45, -.55, .55) * p.look; hx = THREE.MathUtils.clamp(-pit * .4, -.35, .35) * p.look;
      lx = THREE.MathUtils.clamp(yaw - hy, -.55, .55) * p.look; ly = THREE.MathUtils.clamp(-pit - hx, -.4, .4) * p.look;
    }
    const sp = (k, v, a, z) => this.spring(k, v, dt, a, z);
    B.head.rotation.set(sp('hx', p.hx + hx - (this.name === 'bake' ? .16 : .05) * p.open, 62, .68), sp('hy', p.hy + hy, 52, .72), sp('hz', p.hz - hy * .12 - this.shift / this.meta.height * 1.2, 58, .6), 'YXZ');
    const ex = sp('ex', lx, 900, 1), ey = sp('ey', ly, 900, 1); this.eyes.forEach((e, i) => e.rotation.set(ey, ex + (i ? 1 : -1) * .035, 0));
    this.lookY = ey;
  }

  /** Режиссёр мәндерін бет бұлшықеттеріне бөледі. Қас бірінші, жақ екінші, ерін соңынан қозғалады. */
  face(p, dt, t) {
    const B = this.bones, C = THREE.MathUtils.clamp, up = (x) => Math.max(0, x), sp = (k, v, a, z) => this.spring('F' + k, v, dt, a, z), F = this.F || (this.F = {});
    this.blinkAt -= dt; if (this.blinkAt < 0) { this.blink = 1; this.blinkAt = Math.random() < .18 ? .22 : 1.3 + Math.random() * 3.4; }
    this.blink = Math.max(0, this.blink - dt * 6.2);
    const bl = Math.sin(Math.min(this.blink, 1) ** .7 * Math.PI);

    const jaw = sp('jaw', C(p.open, 0, 1.2), 240, .72), smile = sp('smile', p.smile, 120, .78), wide = sp('wide', p.wide, 130, .8), asym = sp('asym', C(p.asym, -1, 1), 60, .9);
    const brow = sp('brow', p.brow, 230, .6), bt = sp('browT', p.browT, 170, .7), cock = sp('cock', p.cock, 150, .7), squint = sp('squint', C(p.squint + up(smile - .5) * .45, 0, 1.2), 160, .85);
    F.jaw = jaw * (this.name === 'bake' ? .66 : .9); F.seal = 1 - C(jaw * 3.2 + p.part, 0, 1); F.seal = sp('seal', F.seal, 260, .9);
    F.smileL = C(up(smile) * (1 + asym * .45), 0, 1.3); F.smileR = C(up(smile) * (1 - asym * .45), 0, 1.3);
    F.sad = C(up(-smile) * 1.1, 0, 1.2); F.pucker = C((.60 - wide) * 4.2, 0, 1); F.stretch = C((wide - .62) * 4.2, 0, 1);
    F.sneer = sp('sneer', p.sneer + up(smile - .55) * .55 * C(jaw * 4 + p.part, 0, 1), 140, .8); F.puff = sp('puff', p.puff, 110, .6); F.press = sp('press', p.press, 120, .8);
    F.browIn = C(brow * .62 + up(bt) * .95, -.2, 1.35); F.browDown = C(up(-bt) * 1.25 - up(brow) * .15 + squint * .18, 0, 1.3);
    F.browOutL = C(brow * .85 - up(bt) * .22 + cock * .9, -.3, 1.3); F.browOutR = C(brow * .85 - up(bt) * .22 - cock * .35, -.3, 1.3);
    F.squeeze = sp('squeeze', C(C(p.lid, 0, 1) * 1.2 * C(p.squint, 0, 1) + bl * .12, 0, 1), 260, .85);
    for (const m of this.faceMeshes) m.userData.keys.forEach((k, i) => { m.morphTargetInfluences[i] = F[k] || 0; });
    B.jaw.rotation.x = this.meta.jaw.a * F.jaw; if (this.inner) { const on = F.seal < .97 || p.tongue > .01; for (const o of this.inner) o.visible = on; } // ауыз жабық кезде тіс пен тіл салынбайды
    if (this.tongue) { const k = sp('tongue', p.tongue, 130, .6), S = this.meta.mouth.s; this.tongue.position.set(0, k * .030 * S + jaw * .010 * S, k * .095 * S); this.tongue.rotation.x = k * .16 - jaw * .10; this.tongue.scale.set(1, 1, 1 + k * .35); }

    // қабақ: қарау бағытына ереді, екі көз бөлек жұмылады
    this.lids.forEach(([a, b], i) => {
      const own = sp('lid' + i, p.lid + (i ? p.lidR : p.lidL), 420, .85), lid = Math.min(1, up(own) + bl), open = up(-own), sq2 = squint * .55;
      const ua = a.rotation.x = THREE.MathUtils.lerp(-.44 - open * 1.35 + this.lookY * .75, .30, lid), la = b.rotation.x = THREE.MathUtils.lerp(.62 + open * .75 - sq2 * .62 + up(this.lookY) * .4, -.20, lid);
      a.rotation.z = (i ? 1 : -1) * C(bt, -1, 1) * .26; b.rotation.z = (i ? -1 : 1) * squint * .10;
      this.lash[i].rotation.x = ua + .44;
      const u = this.eyes[i].material.userData.u; u.uA.value.set(ua, la); u.uR.value.set(this.eyes[i].rotation.x, this.eyes[i].rotation.y);
    });
    B.mustache.rotation.set(-jaw * .06, 0, Math.sin(t * 2.6 + this.phase) * .012 + (p.stache || 0) * .06); B.mustache.position.y = B.mustache.userData.p0.y + F.pucker * .006 + jaw * .020;
  }

  /** Қалпақ пен өрімге инерция. */
  physics(dt) {
    if (!dt) { this.bones.head.getWorldPosition(this.prev); return; }
    const d = Math.min(dt, 1 / 30);
    this.root.updateWorldMatrix(true, true);
    this.bones.head.getWorldPosition(_a); _b.copy(_a).sub(this.prev).divideScalar(dt); this.prev.copy(_a);
    if (_b.length() > 40) _b.set(0, 0, 0);
    this.acc.copy(_b).sub(this.vel).divideScalar(dt).clampLength(0, 60); this.vel.lerp(_b, .5);
    this.root.getWorldQuaternion(_q).invert(); this.acc.applyQuaternion(_q);
    const s = this.hatS, kS = 130, c = 9;
    s.vx += (-this.acc.z * 1.1 - kS * s.x - c * s.vx) * d; s.vz += (this.acc.x * 1.1 - kS * s.z - c * s.vz) * d;
    s.x = THREE.MathUtils.clamp(s.x + s.vx * d, -.5, .5); s.z = THREE.MathUtils.clamp(s.z + s.vz * d, -.5, .5);
    if (this.braids) this.simBraids(d);
  }

  initBraids() {
    this.braids = ['L', 'R'].map((S) => {
      const ids = [0, 1, 2].map((i) => `braid${S}${i}`), pts = ids.map((k) => this.bind[k].clone());
      pts.push(pts[2].clone().add(v3(0, -.30, .02)));
      return { ids, rest: pts, len: pts.slice(1).map((q, i) => q.distanceTo(pts[i])), P: null, O: null };
    });
  }

  simBraids(dt) {
    const hb = this.bones.head, hw = hb.matrixWorld, sc = this.p.scale;
    for (const b of this.braids) {
      const goal = b.rest.map((r) => r.clone().sub(this.bind.head).applyMatrix4(hw));
      if (!b.P || b.P[0].distanceTo(goal[0]) > 1.5) { b.P = goal.map((g) => g.clone()); b.O = goal.map((g) => g.clone()); }
      b.P[0].copy(goal[0]);
      for (let i = 1; i < 4; i++) {
        const q = b.P[i], o = b.O[i], vx = (q.x - o.x) * .955, vy = (q.y - o.y) * .955, vz = (q.z - o.z) * .955; o.copy(q);
        q.x += vx; q.y += vy - 7 * dt * dt; q.z += vz; q.lerp(goal[i], 1 - Math.exp(-dt * 9));
      }
      for (let it = 0; it < 3; it++) for (let i = 1; i < 4; i++) {
        _a.copy(b.P[i]).sub(b.P[i - 1]); const L = b.len[i - 1] * sc, l = _a.length() || 1; _a.multiplyScalar((l - L) / l);
        if (i > 1) { b.P[i].addScaledVector(_a, -.5); b.P[i - 1].addScaledVector(_a, .5); } else b.P[i].sub(_a);
      }
      hb.getWorldQuaternion(_q2); let par = _q2.clone();
      b.ids.forEach((id, i) => {
        const dir = b.P[i + 1].clone().sub(b.P[i]).normalize(), rest = b.rest[i + 1].clone().sub(b.rest[i]).normalize();
        const local = dir.applyQuaternion(par.clone().invert());
        this.bones[id].quaternion.setFromUnitVectors(rest, local); par.multiply(this.bones[id].quaternion);
      });
    }
  }
}

// Материалды клондағанда шейдер-жамау жоғалмауы үшін
import { patchChef } from './materials.js';
function repatch(src, clone, kind) { clone.userData = {}; return patchChef(clone, kind); }
