// Пицца: қамыр домалақтан дискіге, шикіден піскенге дейін морф жасайды;
// соус, ірімшік және топпингтер бөлек қабаттар.
import * as THREE from 'three';
import { NOISE } from './materials.js';

export const R = 3.3;
const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = (s = 1) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
const fbm = (x, y, z) => noise(x, y, z) * .55 + noise(x * 2.1 + 5, y * 2.1, z * 2.1) * .28 + noise(x * 4.3, y * 4.3 + 9, z * 4.3) * .17;

/** Пицца бетінің биіктігі (топпинг қоятын жер). */
export const topY = (r) => .168 + .30 * sst(2.45, 3.0, r);

/* ── қамыр ── */
const PROFILES = {
  ball: [[0, 0], [.55, 0], [.98, .07], [1.32, .42], [1.34, .82], [1.06, 1.22], [.58, 1.45], [0, 1.50]],
  blob: [[0, 0], [1.5, 0], [2.1, .08], [2.38, .36], [2.18, .66], [1.6, .74], [.8, .55], [0, .47]],
  disc: [[0, 0], [2.6, 0], [3.05, .0], [3.28, .09], [3.35, .23], [3.24, .38], [3.02, .44], [2.78, .36], [2.55, .22], [2.2, .17], [1.1, .165], [0, .165]],
  // неаполитандық: ортасы жұқа, жиегі (cornicione) ауаға толып көтеріледі
  baked: [[0, .01], [2.55, .01], [2.98, .03], [3.28, .14], [3.46, .38], [3.41, .66], [3.19, .82], [2.94, .77], [2.75, .52], [2.64, .29], [2.45, .172], [1.1, .142], [0, .142]],
};
/** Жиектегі ауа көпіршіктері: [бұрышы, ені, биіктігі]. Кейбірі ірі, көбі ұсақ. */
const BUBBLES = (() => { const r = rng(23), o = []; for (let i = 0; i < 30; i++) { const big = i % 5 === 0; o.push([(i + r() * .8) / 30 * TAU, big ? .15 + r() * .09 : .06 + r() * .07, big ? .16 + r() * .15 : .04 + r() * .11]); } return o; })();
const puff = (a) => { let h = 0; for (const [c, w, k] of BUBBLES) { let d = Math.abs(a - c); d = Math.min(d, TAU - d); if (d < w * 2.6) h = Math.max(h, k * Math.exp(-((d / w) ** 2))); } return h; };
function doughGeometry(NT = 256, NV = 84) {
  const build = (key) => {
    const curve = new THREE.CatmullRomCurve3(PROFILES[key].map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
    const flatish = key === 'disc' || key === 'baked';
    const pos = new Float32Array((NT + 1) * (NV + 1) * 3);
    for (let i = 0; i <= NV; i++) {
      // нүктелерді ернеуге жинаймыз
      let v = i / NV; if (flatish) v = v < .22 ? v / .22 * .40 : v > .80 ? .60 + (v - .80) / .20 * .40 : .40 + (v - .22) / .58 * .20;
      const c = curve.getPointAt(clamp(v));
      for (let j = 0; j <= NT; j++) {
        const a = (j % NT) / NT * TAU, ca = Math.cos(a), sa = Math.sin(a); let r = Math.max(c.x, 0), y = c.y;
        const e = sst(0, .12, i / NV) * sst(1, .9, i / NV);
        if (key === 'ball' || key === 'blob') {
          const n = fbm(ca * r * 1.5 + 4, y * 1.5, sa * r * 1.5) - .5, n2 = Math.abs(noise(ca * r * 2.6, y * 2.6 + 7, sa * r * 2.6) - .5);
          r *= 1 + n * .22 * e; y *= 1 + n * .26; y -= (.10 - n2 * .4) * .22 * sst(.3, .8, y);
        } else {
          const rim = sst(2.4, 3.0, r), k = key === 'baked' ? 1 : .55;
          const n = fbm(ca * 5.2, y * 2 + k, sa * 5.2) - .5, b = sst(.35, .95, noise(ca * 5.6 + 3, y * 1.6, sa * 5.6));
          const pf = key === 'baked' ? puff(a) : 0, top = sst(.18, .60, y), blist = key === 'baked' ? sst(.52, .80, noise(ca * 11 + 3, y * 4.2, sa * 11)) : 0; // көпіршік пен оның үстіндегі ұсақ күлдіреуік
          const out = r - 2.95; r += rim * (n * .13 * k + b * (key === 'baked' ? .03 : 0) + out * pf * .55 + blist * .035 * Math.sign(out)); r *= 1 + .010 * Math.sin(a * 3 + 1) + .007 * Math.sin(a * 5);
          y += rim * top * (n * .16 * k + pf + blist * .05);
          if (r < 2.5 && y > .08) y += (fbm(ca * r * 1.8, 3, sa * r * 1.8) - .5) * .035;
        }
        pos.set([ca * r, Math.max(y, 0), sa * r], (i * (NT + 1) + j) * 3);
      }
    }
    return pos;
  };
  const idx = [];
  for (let i = 0; i < NV; i++) for (let j = 0; j < NT; j++) { const a = i * (NT + 1) + j, b = a + 1, c = a + NT + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.morphAttributes.position = []; g.morphAttributes.normal = [];
  const seam = (n) => { for (let i = 0; i <= NV; i++) for (let k = 0; k < 3; k++) { const a = i * (NT + 1) * 3 + k, b = a + NT * 3; n[a] = n[b] = (n[a] + n[b]) / 2; }
    for (const [row, y] of [[0, -1], [NV, 1]]) for (let j = 0; j <= NT; j++) n.set([0, y, 0], (row * (NT + 1) + j) * 3); };
  for (const key of ['disc', 'ball', 'blob', 'baked']) {
    const t = new THREE.BufferGeometry(); t.setIndex(idx); const P = new THREE.BufferAttribute(build(key), 3); t.setAttribute('position', P); t.computeVertexNormals(); seam(t.attributes.normal.array);
    if (key === 'disc') { g.setAttribute('position', P); g.setAttribute('normal', t.attributes.normal); g.setAttribute('aD', P.clone()); }
    else { g.morphAttributes.position.push(P); g.morphAttributes.normal.push(t.attributes.normal); }
  }
  return g;
}

/* «Барыс» дақтары (leopardatura): 450° пеште көпіршік ұштары дақ-дақ күйеді. Жиек бетін (бұрыш, көлбеу) торына жайып, үш көлемде дақ саламыз. */
const LEOPARD = /* glsl */`
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
  float v2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h21(i), h21(i + vec2(1.,0.)), f.x), mix(h21(i + vec2(0.,1.)), h21(i + 1.), f.x), f.y); }
  vec2 spots(vec2 uv, float N, float prob, float r0, float r1){ // x — күйік, y — айналасындағы қоңыр
    vec2 wp = vec2(v2(uv*2.6 + 5.), v2(uv*2.6 + 31.)) + .5*vec2(v2(uv*6.1 + 9.), v2(uv*6.1 + 47.)) - .75; uv += wp*.42;
    vec2 id = floor(uv), f = fract(uv), o = vec2(0.);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = id + vec2(float(i), float(j)), k = vec2(mod(c.x, N), c.y); float a = h21(k + 3.7); if (a > prob) continue;
      vec2 q = vec2(float(i), float(j)) + .15 + .7*vec2(h21(k + 11.), h21(k + 27.)) - f; float an = a/prob*3.1416, ca = cos(an), sa = sin(an); q = mat2(ca, -sa, sa, ca)*q; q.x *= mix(.62, 1., h21(k + 83.));
      float d = length(q)/mix(r0, r1, h21(k + 53.)*h21(k + 71.)*1.3); o = max(o, vec2(1. - smoothstep(.55, 1.0, d), 1. - smoothstep(.6, 1.75, d))); }
    return o; }`;
function doughMaterial(U) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .78, sheen: .22, sheenRoughness: .5, sheenColor: new THREE.Color('#ffd9a8'), specularIntensity: .6 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uBake = U.uBake; s.uniforms.uSauce = U.uSauce;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aD; varying vec3 vD; varying vec3 vL;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = aD;').replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvL = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying vec3 vL; uniform float uBake, uSauce; float charK = 0., wet = 0.;\n' + NOISE + LEOPARD)
      .replace('#include <color_fragment>', /* glsl */`
        float rr = length(vD.xz), rim = smoothstep(2.35, 2.95, rr), n0 = fbm(vL*1.7+2.), n1 = fbm(vD*1.7+2.), n2 = fbm(vD*vec3(3.1,2.,3.1)+11.);
        vec3 raw = mix(vec3(.74,.55,.30), vec3(.86,.72,.49), n0*1.15);
        raw = mix(raw, vec3(.97,.95,.90), smoothstep(.46,.68, fbm(vL*3.4+5.))*.62);
        raw *= mix(1., .80, smoothstep(2.75,2.5,rr)*smoothstep(1.9,2.5,rr)*step(vL.y,.35));
        diffuseColor.rgb = raw;
        if (uBake > .002) {
          float hy = vL.y, up = smoothstep(.28, .95, hy + (n1-.5)*.22), bub = smoothstep(.92, 1.22, hy);       // биік жері көбірек қызарады
          vec3 pale = mix(vec3(.80,.57,.31), vec3(.91,.76,.53), fbm(vD*4.+3.)*1.25);
          vec3 gold = mix(vec3(.72,.40,.135), vec3(.50,.195,.048), smoothstep(.36,.66,n2));
          vec3 baked = mix(pale, gold, clamp(up*.70 + bub*.50 + smoothstep(.46,.68,n2)*.42, 0., 1.)*rim);
          float a = atan(vD.x, vD.z)/6.2831853 + .5, ph = atan(vD.y - .20, rr - 2.95)*.42;                       // жиектің айналасы мен көлбеуі
          float heat = .62 + .38*sin(a*6.2831853 + .9) + (n1 - .47)*1.1;                                         // от жақ беті көбірек күйеді
          float zone = rim*smoothstep(.10,.34, hy)*clamp(.45 + up*.45 + bub*.55, 0., 1.4);
          vec2 s1 = spots(vec2(a*25., ph*1.28), 25., .34 + .26*heat, .15, .42), s2 = spots(vec2(a*76., ph*3.9), 76., .30 + .26*heat, .17, .42), s3 = spots(vec2(a*170., ph*8.7), 170., .26 + .22*heat, .20, .42);
          float big = s1.x*smoothstep(.42,.80, zone*(.55 + .6*heat)), mid = s2.x*smoothstep(.25,.60, zone), tiny = s3.x*smoothstep(.2,.5, zone)*.85;
          float halo = max(s1.y*smoothstep(.3,.8, zone*(.55 + .6*heat)), max(s2.y*.75, s3.y*.45)*smoothstep(.2,.6, zone));
          baked = mix(baked, vec3(.36,.125,.030), halo*.72);
          float ch = clamp(max(big, max(mid, tiny)), 0., 1.); ch *= .80 + .35*vn(vD*30.); charK = clamp(ch, 0., 1.);
          baked = mix(baked, mix(vec3(.034,.014,.008), vec3(.007,.005,.0045), clamp(big + mid*.6, 0., 1.)), charK*.96);
          baked *= mix(1., .62, smoothstep(2.74,2.48,rr)*smoothstep(1.8,2.45,rr)); baked = mix(baked, baked*vec3(1.05,.70,.46), smoothstep(2.80,2.52,rr)*smoothstep(1.9,2.4,rr)*.8);  // соус пен май сіңген ішкі жиегі
          float lap = 2.565 + .24*(fbm(vec3(vD.xz/max(rr,.01)*3.4, 6.)) - .47)*1.6 + .05*(vn(vD*9.) - .5); wet = uSauce*(1. - smoothstep(lap - .05, lap + .02, rr))*smoothstep(1.9,2.3,rr);              // соус жиекке біркелкі емес жетеді
          baked = mix(baked, mix(vec3(.40,.020,.004), vec3(.24,.010,.003), fbm(vD*6.)*1.2), wet*.92); charK *= 1. - wet;
          baked = mix(baked, vec3(.95,.90,.80), smoothstep(.60,.74, fbm(vD*6.+31.))*.34*(1.-charK)*rim*(1.-wet));                                            // ұн қалдығы
          diffuseColor.rgb = mix(raw, baked, smoothstep(0.,1., uBake*1.35 - .35*(1.-n1)));
        }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= mix(1., .45, uBake);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(.82, .60 + .2*n1, uBake), .93, charK*uBake); roughnessFactor = mix(roughnessFactor, .36, wet*uBake);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpN(normal, -vViewPosition, (vn(vD*11.)*.6 + vn(vD*27.)*.35 + vn(vD*70.)*.12) * mix(.012,.030,uBake) + charK*.012*uBake, 1.);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor *= 1. - max(charK, wet)*uBake; material.specularColor *= 1. - charK*uBake*.6;');
  };
  return m;
}

/* ── соус ── */
function polar(NT, NR) {
  const g = new THREE.BufferGeometry(), idx = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((NT + 1) * (NR + 1) * 3), 3));
  for (let i = 0; i < NR; i++) for (let j = 0; j < NT; j++) { const a = i * (NT + 1) + j, b = a + 1, c = a + NT + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  g.setIndex(idx); g.userData = { NT, NR }; return g;
}
export function layMat(U, { color, rough, coat, frag = '', bump = '0.', roughG = '' }) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: coat, clearcoatRoughness: .16, envMapIntensity: .62, specularIntensity: .5 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uBake = U.uBake; s.uniforms.uMelt = U.uMelt;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; uniform float uBake, uMelt;\n' + NOISE)
      .replace('#include <color_fragment>', frag).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + roughG).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = bumpN(normal, -vViewPosition, ${bump}, 1.);`);
  };
  m.customProgramCacheKey = () => frag + bump + roughG; return m;
}

/* ── топпинг жаңбыры ── */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export class Rain {
  constructor(geo, mat, items, { cast = true, spread = .72, H = 9 } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, items.length); this.items = items; this.spread = spread; this.H = H;
    this.mesh.castShadow = cast; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.p = -1; this.gone = 0; this.set(0);
  }
  /** p: 0 — бәрі аспанда, 1 — бәрі орнында; gone — жойылу; sink — балқып төмен түсу */
  set(p, gone = 0, sink = 0) {
    if (p === this.p && gone === this.gone && sink === this.sink) return; this.p = p; this.gone = gone; this.sink = sink;
    const { items, spread, H } = this;
    for (let i = 0; i < items.length; i++) {
      const it = items[i], u = clamp((p - it.d * spread) / (1 - spread)), f = 1 - u * u;
      let k = it.s * (u <= 0 ? 0 : 1) * (1 - gone); const land = u >= 1 ? 0 : 0;
      _p.set(it.x + f * it.dx, it.y + H * f - sink * .05 + land, it.z + f * it.dz);
      _q.setFromAxisAngle(it.ax, f * it.spin).multiply(it.q);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(k, k * (1 - sink * .55), k)));
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = p > 0 && gone < 1;
  }
}
const up = new THREE.Vector3(0, 1, 0);
export function item(rand, x, z, { y = 0, s = 1, tilt = .12, d = rand(), spin = 7, yaw = rand() * TAU, drift = 1.2 } = {}) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - .5) * 2 * tilt, yaw, (rand() - .5) * 2 * tilt));
  return { x, z, y: topY(Math.hypot(x, z)) + y, s, q, d, spin: (rand() - .5) * 2 * spin, dx: (rand() - .5) * drift, dz: (rand() - .5) * drift,
    ax: new THREE.Vector3(rand() - .5, rand() * .4, rand() - .5).normalize() };
}
/** Дискіге біркелкі, бірақ «қолмен қойғандай» нүктелер. */
export function scatter(rand, n, rMax, minD, rMin = 0) {
  const pts = []; let guard = 0;
  while (pts.length < n && guard++ < 6000) {
    const a = rand() * TAU, r = rMin + (rMax - rMin) * Math.sqrt(rand()), x = Math.cos(a) * r, z = Math.sin(a) * r, d = minD * (guard > 3000 ? .75 : 1);
    if (pts.every((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 > d * d)) pts.push([x, z]);
  }
  return pts;
}

/* ── топпинг пішіндері ── */
export function pepperoniGeometry() {
  const g = new THREE.LatheGeometry([[0, 0], [.31, 0], [.372, .008], [.388, .026], [.374, .046], [.33, .052], [0, .048]].map((p) => new THREE.Vector2(...p)), 40);
  return g;
}
export function pepperoniMaterial(U) {
  return layCup(U, new THREE.MeshPhysicalMaterial({ roughness: .52, clearcoat: .14, clearcoatRoughness: .35, envMapIntensity: .45, specularIntensity: .4, side: THREE.DoubleSide }), /* glsl */`
    float pr = length(vD.xz); float fat = smoothstep(.60,.70, fbm(vec3(vD.xz*13. + vI*9., vI*5.)));
    vec3 meat = mix(vec3(.46,.040,.012), vec3(.30,.018,.007), fbm(vec3(vD.xz*6.,vI*3.)));
    meat = mix(meat, vec3(.70,.25,.11), fat*.7);
    meat = mix(meat, vec3(.14,.010,.006), smoothstep(.31,.385,pr));
    meat = mix(meat, meat*vec3(.62,.45,.4), uBake*smoothstep(.22,.38,pr)); meat = mix(meat, vec3(.030,.010,.006), uBake*smoothstep(.345,.388,pr)*smoothstep(.35,.62, vn(vec3(vD.xz*7., vI*30.)))*.85);
    meat = mix(meat, vec3(.62,.10,.016), uBake*smoothstep(.20,.0,pr)*.30);
    diffuseColor.rgb = meat;`, '(vn(vD*28.+vI*4.)*.6+vn(vD*70.)*.3)*.010', .44);
}
export function layCup(U, m, frag, bump, cup = 0) {
  const vs = (s) => {
    s.uniforms.uBake = U.uBake;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying float vI; uniform float uBake;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvD = position;
        #ifdef USE_INSTANCING
          vI = fract(instanceMatrix[3][0]*1.37 + instanceMatrix[3][2]*2.11);
        #else
          vI = .4;
        #endif
        { float r2 = dot(position.xz, position.xz); transformed.y += uBake * ${cup.toFixed(3)} * (.65 + .7*vI) * r2 * (1. + .22*sin(atan(position.x,position.z)*3.+vI*20.)); }`);
  };
  m.onBeforeCompile = (s) => {
    vs(s);
    if (cup) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal - vec3(position.x,0.,position.z)*uBake*${(cup * 2).toFixed(3)}*sign(objectNormal.y+.001));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying float vI; uniform float uBake;\n' + NOISE)
      .replace('#include <color_fragment>', frag).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = bumpN(normal, -vViewPosition, ${bump}, 1.);`);
  };
  m.customProgramCacheKey = () => frag + bump + cup; return m;
}
export function shredGeometry(w = .021) {
  const c = new THREE.CatmullRomCurve3([[-.17, 0, 0], [-.06, .022, .012], [.06, .018, -.012], [.17, 0, .006]].map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(c, 8, w, 6, false); g.computeVertexNormals(); return g;
}
export function chunkGeometry(seed = 1, r = .27) {
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (fbm(x * 1.4 + seed * 7, y * 1.4, z * 1.4) - .5) * .85;
    p.setXYZ(i, x * k * r * 1.15, Math.max(y * k * r * .52, -.02) + .02, z * k * r);
  }
  g.computeVertexNormals(); return smooth(g);
}
/** Icosahedron бөлек үшбұрыштардан тұрады — нормальді орташалаймыз. */
export function smooth(g) {
  const p = g.attributes.position, n = g.attributes.normal, map = new Map(), key = (i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), a = map.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); map.set(k, a); }
  for (let i = 0; i < p.count; i++) { const a = map.get(key(i)), l = Math.hypot(...a) || 1; n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  return g;
}

/* ── жапырақ ── */
export function leafGeometry(L = 1, W = .62, curl = .32) {
  const NU = 40, NV = 24, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
    const u = i / NU, v = j / NV * 2 - 1, w = W * .5 * Math.pow(Math.sin(Math.PI * Math.pow(u, .72)), .82) * (1 + .03 * Math.sin(u * 40) * Math.abs(v));
    const av = Math.abs(v), vein = Math.sin((u * 7.5 - av * 1.6) * Math.PI * 2);
    const y = -curl * av * av * w * 1.35 + .045 * av + (.020 * (1 - av) * av * 4) * vein * Math.sin(Math.PI * u) - curl * .55 * (u - .45) ** 2 * L;
    pos.push(v * w * L, y * L, (u - .5) * L); uv.push((v + 1) / 2, u);
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + 1, c = a + NV + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function leafMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, roughness: .38, clearcoat: .35, clearcoatRoughness: .3, sheen: .4, sheenColor: new THREE.Color('#b8e06a') });
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <color_fragment>', `
      float av = abs(vUv.x*2.-1.); float mid = 1.-smoothstep(.0,.045,av);
      float ph = fract(vUv.y*7.5 - av*1.6); float sv = (1.-smoothstep(.0,.07,min(ph,1.-ph)))*smoothstep(1.,.5,av);
      vec3 g1 = mix(vec3(.030,.165,.018), vec3(.085,.30,.035), vn(vec3(vUv*7.,1.))); g1 = mix(g1, vec3(.24,.46,.10), max(mid, sv*.55));
      diffuseColor.rgb = gl_FrontFacing ? g1 : mix(g1, vec3(.26,.42,.16), .5);`);
  };
  return m;
}

/* ── толық пицца ── */
export class Pizza {
  constructor({ seed = 7, low = false } = {}) {
    this.g = new THREE.Group(); this.U = { uBake: { value: 0 }, uMelt: { value: 0 }, uSauce: { value: 0 } };
    this.p = { ball: 1, blob: 0, bake: 0, sauce: 0, cheese: 0, chunk: 0, melt: 0, full: 0, pep: 0, basil: 0 }; // full: 0 — шалшық моцарелла, 1 — бүкіл беті ірімшік
    const d = this.dough = new THREE.Mesh(doughGeometry(low ? 160 : 256, low ? 60 : 84), doughMaterial(this.U)); d.castShadow = d.receiveShadow = true; this.g.add(d);
    d.customDepthMaterial = undefined;

    this.sauceGeo = polar(low ? 96 : 144, 34);
    this.sauce = new THREE.Mesh(this.sauceGeo, layMat(this.U, { color: '#fff', rough: .34, coat: .55, // қолмен езілген Сан-Марцано: түйіршікті, ашық қызыл
      frag: `float nn = fbm(vD*3.), pulp = vn(vD*vec3(9.,1.,9.) + 3.*nn), sw = sin(length(vD.xz)*8.5 - atan(vD.z,vD.x) + nn*3.2);
        vec3 sc = mix(vec3(.60,.040,.008), vec3(.40,.016,.004), nn*1.25); sc *= 1. + sw*mix(.16, .09, uBake);
        sc = mix(sc, vec3(.74,.115,.018), smoothstep(.55,.80,pulp)*.42); sc = mix(sc, vec3(.27,.010,.004), smoothstep(.42,.22,pulp)*.45);
        sc = mix(sc, vec3(.05,.09,.012), smoothstep(.900,.915,vn(vD*17.+4.))*.7);
        float oil = smoothstep(.50,.66, fbm(vD*vec3(2.3,1.,2.3)+40.) + .05*sw)*uBake; sc = mix(sc, sc*vec3(1.12,1.75,1.3) + vec3(.035,.020,.0), oil*.7);   // зәйтүн майы
        float dry = smoothstep(2.05,2.55,length(vD.xz)); diffuseColor.rgb = mix(sc, sc*vec3(.80,.60,.55), uBake*dry);`,
      roughG: 'roughnessFactor = mix(roughnessFactor + .10*(vn(vD*9.)-.5), .13, oil*.85);',
      bump: '(sin(length(vD.xz)*8.5 - atan(vD.z,vD.x) + fbm(vD*3.)*3.2)*.40*(1.-.5*uBake)+vn(vD*7.)*.5+vn(vD*vec3(15.,1.,15.))*.38)*.036' }));
    this.sauce.receiveShadow = true; this.sauce.castShadow = false; this.g.add(this.sauce); this.sR = -1;

    // фиор ди латте: шикі кесек қай жерге түссе, сол жерде ақ шалшық болып балқиды
    const rand = this.rand = rng(seed); this.low = low;
    this.pepPts = scatter(rand, 16, 2.22, .84);
    const all = [...this.pepPts]; this.chunkPts = [];
    for (let g = 0; g < 5000 && this.chunkPts.length < 13; g++) { const a = rand() * TAU, r = 2.12 * Math.sqrt(rand()), x = Math.cos(a) * r, z = Math.sin(a) * r, d = g > 2500 ? .44 : .56; if (all.every((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 > d * d)) { all.push([x, z]); this.chunkPts.push([x, z]); } }
    const pools = this.chunkPts.map(([x, z], i) => [x, z, .33 + rand() * .24, i * 3.7]);
    this.pool = (x, z) => { let h = 0; for (const [cx, cz, r, o] of pools) { const d = Math.hypot(x - cx, z - cz); if (d > r * 1.7) continue; h = 1 - (1 - h) * (1 - sst(1.10, .42, d / (r * (1 + (fbm(x * 1.9 + o, 2, z * 1.9) - .5) * 1.5)))); } return h * sst(2.62, 2.42, Math.hypot(x, z)); };
    this.melt = this.makeMelt(this.pool, .066); this.g.add(this.melt);

    const cheeseMat = new THREE.MeshPhysicalMaterial({ color: '#fbf3dc', roughness: .46, clearcoat: .25, clearcoatRoughness: .3, sheen: .4, sheenColor: new THREE.Color('#fff8e2') });
    const shreds = []; while (shreds.length < (low ? 210 : 360)) { const a = rand() * TAU, r = 2.42 * Math.sqrt(rand()), x = Math.cos(a) * r, z = Math.sin(a) * r; if (this.pool(x, z) < .3 && rand() < .72) continue; shreds.push(item(rand, x, z, { y: .045 + rand() * .06, s: .8 + rand() * .6, tilt: .32, spin: 12, drift: 2.5 })); }
    this.shreds = new Rain(shredGeometry(.036), cheeseMat, shreds, { spread: .7 });
    const chunkMat = new THREE.MeshPhysicalMaterial({ color: '#fdf9ee', roughness: .36, clearcoat: .4, sheen: .4 });
    this.chunks = new Rain(chunkGeometry(seed), chunkMat, this.chunkPts.map(([x, z], i) => item(rand, x, z, { y: .02, s: .78 + rand() * .4, d: i / 13 })), { spread: .72 });
    this.g.add(this.shreds.mesh, this.chunks.mesh);

    // насыбайгүл: үлкен жапырақпен бірге бірнеше кішісі қонады
    const lv = scatter(rng(seed + 90), 60, 2.05, .55).filter(([x, z]) => Math.hypot(x + .75, z - .75) > 1.15 && Math.hypot(x - .3, z - .4) > .6 && this.pepPts.every((q) => Math.hypot(q[0] - x, q[1] - z) > .36)).slice(0, 5);
    this.leaves = new Rain(leafGeometry(.86, .68, .42), leafMaterial(), lv.map(([x, z], i) => item(rand, x, z, { y: .13, s: .82 + rand() * .3, tilt: .32, d: i / 5, spin: 5, drift: 4 })), { spread: .5, H: 8 }); this.g.add(this.leaves.mesh);

    this.pep = new Rain(pepperoniGeometry(), pepperoniMaterial(this.U), this.pepPts.map(([x, z], i) => item(rand, x, z, { y: .050, s: .94 + rand() * .12, tilt: .12, d: i / 16, spin: 10 })), { spread: .84 });
    this.g.add(this.pep.mesh);
    this.apply();
  }

  /** Балқыған ірімшік қабаты. field(x, z) → 0..1 қалыңдығы. */
  makeMelt(field, H) {
    const NT = this.low ? 150 : 240, NR = this.low ? 54 : 88, cg = polar(NT, NR), P = cg.attributes.position, aH = new Float32Array(P.count), rm = 2.66, U = { value: 0 };
    for (let i = 0; i <= NR; i++) for (let j = 0; j <= NT; j++) {
      const r = i / NR * rm, a = (j % NT) / NT * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, id = i * (NT + 1) + j, h = aH[id] = field(x, z);
      P.setXYZ(id, x, topY(r) + .030 + Math.sqrt(h) * H + (fbm(x * 2.4, 5, z * 2.4) - .5) * .085 * h, z);
    }
    cg.setAttribute('aH', new THREE.BufferAttribute(aH, 1)); cg.computeVertexNormals();
    const cm = new THREE.MeshPhysicalMaterial({ roughness: .34, clearcoat: .5, clearcoatRoughness: .22, envMapIntensity: .65 });
    cm.onBeforeCompile = (s) => {
      s.uniforms.uMelt = U; s.uniforms.uBake = this.U.uBake;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aH; varying float vH; varying vec3 vD; uniform float uMelt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aH; vD = position; transformed.y -= (1.-uMelt)*.05;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; varying vec3 vD; uniform float uMelt, uBake;\n' + NOISE)
        .replace('#include <color_fragment>', `float th = mix(1.02, .09, smoothstep(0.,1.,uMelt)) + .07*(vn(vD*14.)-.5); if (vH < th) discard;
          float eg = smoothstep(0.,.42, vH-th), f1 = fbm(vD*vec3(2.7,1.,2.7)+20.);
          vec3 cc = mix(vec3(.80,.36,.13), vec3(.90,.76,.52), smoothstep(0.,.35,eg)); cc = mix(cc, vec3(.955,.915,.815), smoothstep(.25,.95,eg));        // шеті жұқа, астынан соус көрінеді
          cc = mix(cc, vec3(.93,.80,.52), smoothstep(.50,.72,f1)*.45);
          float br = smoothstep(.60,.70, fbm(vD*vec3(5.2,1.,5.2)+61.) + .10*vn(vD*17.)); cc = mix(cc, vec3(.66,.33,.085), br*.75*smoothstep(.5,1.,uBake)*eg); cc = mix(cc, vec3(.16,.050,.014), smoothstep(.71,.77, fbm(vD*vec3(5.2,1.,5.2)+61.) + .10*vn(vD*17.))*.8*uBake*eg);
          diffuseColor.rgb = cc;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpN(normal, -vViewPosition, (vn(vD*6.)*.8+vn(vD*15.)*.35)*.020, 1.);');
    };
    const o = new THREE.Mesh(cg, cm); o.receiveShadow = true; o.userData.U = U; o.visible = false; return o;
  }

  setSauce(r) {
    if (Math.abs(r - this.sR) < .002) return; this.sR = r; this.sauce.visible = r > .02; if (!this.sauce.visible) return;
    const { NT, NR } = this.sauceGeo.userData, P = this.sauceGeo.attributes.position, A = P.array, T = .055;
    for (let j = 0; j <= NT; j++) {
      const a = (j % NT) / NT * TAU, w = 1 + .045 * Math.sin(a * 3 + 1.2) + .03 * Math.sin(a * 5 + 4) + .018 * Math.sin(a * 11), e = Math.min(r * w, 2.555 + .03 * Math.sin(a * 7) + .015 * Math.sin(a * 16 + 1)), ca = Math.cos(a), sa = Math.sin(a);
      for (let i = 0; i <= NR; i++) {
        const k = 1 - (1 - i / NR) ** 1.7, q = k * e, id = (i * (NT + 1) + j) * 3, sw = Math.sin(q * 8.5 - a + 1) * .013 * sst(.05, .4, q) * sst(1, .8, k);
        A[id] = ca * q; A[id + 2] = sa * q; A[id + 1] = topY(q) - .006 + (T * Math.sqrt(Math.max(1 - k ** 10, 0)) + sw) * sst(0, .5, r);
      }
    }
    P.needsUpdate = true; this.sauceGeo.computeVertexNormals();
    const n = this.sauceGeo.attributes.normal.array; for (let i = 0; i <= NR; i++) for (let k = 0; k < 3; k++) { const x = i * (NT + 1) * 3 + k, y = x + NT * 3; n[x] = n[y] = (n[x] + n[y]) / 2; }
    this.sauceGeo.computeBoundingSphere();
  }

  apply() {
    const p = this.p, m = this.dough.morphTargetInfluences;
    m[0] = p.ball * (1 - p.blob); m[1] = p.blob; m[2] = p.bake * (1 - p.ball) * (1 - p.blob);
    this.U.uBake.value = p.bake; this.U.uMelt.value = p.melt; this.U.uSauce.value = sst(.5, 1, p.sauce); const pool = p.melt * (1 - p.full), full = p.melt * p.full;
    this.melt.userData.U.value = pool; this.melt.visible = pool > .01;
    if (full > .01 && !this.meltF) { this.meltF = this.makeMelt((x, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x); return (.42 + .58 * sst(.22, .52, fbm(x * 1.25 + 4, 1, z * 1.25))) * sst(2.66, 2.46, r + (fbm(Math.cos(a) * 3, 7, Math.sin(a) * 3) - .5) * .3); }, .080); this.g.add(this.meltF); }
    if (this.meltF) { this.meltF.userData.U.value = full; this.meltF.visible = full > .01; }
    this.setSauce(p.sauce * 2.62);
    this.shreds.set(p.cheese, sst(.15, .75, p.melt), p.melt); this.chunks.set(p.chunk, sst(.35, .95, p.melt), p.melt); this.pep.set(p.pep); this.leaves.set(p.basil);
  }
}
