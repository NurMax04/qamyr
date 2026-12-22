// Соус құю. Қамырдағы соус — алдын ала есептелген тұтқыр сұйықтық симуляциясы (_src/sauce.py),
// ал шөміштен аққан ағын мен тамшылар осында, кадр сайын есептеледі.
import * as THREE from 'three';
import { loadPack } from './chef.js';
import { NOISE } from './materials.js';

const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
/** Тор баспалдағын тегістейді (3×3 биномиал сүзгі). */
function blur(h, N) { const a = new Float32Array(h.length), b = new Float32Array(h.length); for (let i = N; i < h.length - N; i++) a[i] = (h[i - N] + 2 * h[i] + h[i + N]) / 4; for (let i = N + 1; i < h.length - N - 1; i++) b[i] = (a[i - 1] + 2 * a[i] + a[i + 1]) / 4; return b; }
let D = null; // симуляция деректері: барлық пиццаға ортақ

export async function loadSauce(base) {
  const [m, buf] = await loadPack(base + 'sauce'), n = m.N * m.N, L = n * m.K, by = new Uint8Array(buf, m.h, L * 2), H = [], dn = (m.N / 2) ** 2, db = new Int8Array(buf, m.d, dn * m.K), DY = [];
  let prev = new Int16Array(n), pd = new Int16Array(dn);
  for (let k = 0; k < m.K; k++) { const q = new Int16Array(n), h = new Float32Array(n); for (let i = 0; i < n; i++) { const o = k * n + i; q[i] = prev[i] + (by[o] | by[L + o] << 8); h[i] = q[i] * m.q; } H.push(blur(h, m.N)); prev = q; const d = new Int16Array(dn); for (let i = 0; i < dn; i++) d[i] = pd[i] + db[k * dn + i]; DY.push(d); pd = d; }
  const P = m.n * 2 * m.K, pb = new Uint8Array(buf, m.p, P * 2), tr = new Float32Array(P); for (let i = 0; i < P; i++) tr[i] = ((pb[i] | pb[P + i] << 8) << 16 >> 16) / 2000; // түйірлер: [түйір][x,z][кадр]
  const at = (t) => { const [t0, dt] = m.pathT, k = clamp((t - t0) / dt, 0, m.path.length - 1.001), i = k | 0, f = k - i, a = m.path[i], b = m.path[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  D = { ...m, H, DY, tr, at, vel: (t) => { const a = at(t - .012), b = at(t + .012); return [(b[0] - a[0]) / .024, (b[1] - a[1]) / .024]; } };
  return D;
}

/** Бір пиццадағы соус: at(p) — p = 0 таза қамыр, 1 — соус толық жайылған. */
export class SauceField {
  constructor() {
    const n = D.N; this.h = new Float32Array(n * n); this.p = -1;
    this.data = new Uint16Array(n * n * 4); this.tex = new THREE.DataTexture(this.data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
    this.dd = new Uint8Array(n * n / 4); this.dye = new THREE.DataTexture(this.dd, n / 2, n / 2, THREE.RedFormat, THREE.UnsignedByteType); this.dye.unpackAlignment = 1;
    for (const t of [this.tex, this.dye]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; }
  }
  at(p) {
    if (Math.abs(p - this.p) < 1e-5) return; this.p = p;
    const { N, K, R } = D, k = clamp(p) * (K - 1), i = Math.min(k | 0, K - 2), f = k - i, A = D.H[i], B = D.H[i + 1], h = this.h, o = this.data, F = THREE.DataUtils.toHalfFloat, g = (N - 1) / (4 * R);
    for (let j = 0; j < h.length; j++) h[j] = A[j] + (B[j] - A[j]) * f;
    for (let x = 1; x < N - 1; x++) for (let z = 1; z < N - 1; z++) { const c = x * N + z, v = h[c], hx = h[c + N] - h[c - N], hz = h[c + 1] - h[c - 1], q = c * 4; if (!v && !hx && !hz && !o[q] && !o[q + 1] && !o[q + 2]) continue; o[q] = F(v); o[q + 1] = F(hx * g); o[q + 2] = F(hz * g); }
    const a = D.DY[i], b = D.DY[i + 1]; for (let j = 0; j < a.length; j++) this.dd[j] = (a[j] + (b[j] - a[j]) * f) * 4;
    this.tex.needsUpdate = this.dye.needsUpdate = true;
  }
  /** Нүктедегі соустың қалыңдығы. */
  sample(x, z) {
    const { N, R } = D, s = (N - 1) / (2 * R), u = clamp((x + R) * s, 0, N - 1.001), v = clamp((z + R) * s, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, h = this.h, c = i * N + j;
    return (h[c] * (1 - b) + h[c + 1] * b) * (1 - a) + (h[c + N] * (1 - b) + h[c + N + 1] * b) * a;
  }
}

/** Қамыр үстіндегі соус торы. topY(r) — қамырдың биіктігі. */
export function sauceMesh(U, topY, low) {
  const NT = low ? 132 : 216, NR = low ? 46 : 78, RM = 2.74, V = (NT + 1) * (NR + 1), pos = new Float32Array(V * 3), sl = new Float32Array(V), idx = [];
  for (let i = 0; i <= NR; i++) for (let j = 0; j <= NT; j++) { const r = i / NR * RM, a = j / NT * TAU, k = i * (NT + 1) + j; pos.set([Math.cos(a) * r, topY(r) - .004, Math.sin(a) * r], k * 3); sl[k] = (topY(r + .01) - topY(r - .01)) / .02; if (i < NR && j < NT) idx.push(k, k + 1, k + NT + 1, k + 1, k + NT + 2, k + NT + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3).map((_, i) => +(i % 3 === 1)), 3)); g.setAttribute('aSl', new THREE.BufferAttribute(sl, 1)); g.setIndex(idx);
  const F = new SauceField(), W = { tS: { value: F.tex }, tD: { value: F.dye }, uImp: { value: new THREE.Vector4() }, uStill: { value: 1 }, uBake: U.uBake };
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .34, clearcoat: .55, clearcoatRoughness: .14, envMapIntensity: .60, specularIntensity: .45, transparent: true });
  const LIVE = /* glsl */`uniform sampler2D tS, tD; uniform vec4 uImp;
    vec2 suv(vec2 p){ return (vec2(p.y, p.x) + ${D.R.toFixed(3)})/${(2 * D.R).toFixed(3)}*${((D.N - 1) / D.N).toFixed(6)} + ${(.5 / D.N).toFixed(6)}; }
    float live(vec2 p){ // ағын түскен жер: үйме, шиыршық және шеңбер толқын
      vec2 q = p - uImp.xy; float d = length(q), a = atan(q.y, q.x); if (uImp.z < .001 || d > 1.6) return 0.;
      return uImp.z*(.085*exp(-d*d*34.) + .034*exp(-(d-.115)*(d-.115)*260.)*(.5 + .5*cos(a - uImp.w*11.)) + .0085*exp(-d*2.4)*sin(d*30. - uImp.w*12.)*smoothstep(.10,.26,d)); }`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, W);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aSl; varying vec3 vD, vTx, vTy, vTz; varying vec2 vB;\n${LIVE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float h = texture2D(tS, suv(position.xz)).r; transformed.y += h + live(position.xz)*smoothstep(0.,.03,h) - (h < .001 ? .03 : 0.); vD = position; float r = max(length(position.xz), 1e-4); vB = position.xz/r*aSl; vTx = normalMatrix*vec3(1.,0.,0.); vTy = normalMatrix*vec3(0.,1.,0.); vTz = normalMatrix*vec3(0.,0.,1.); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vD, vTx, vTy, vTz; varying vec2 vB; uniform float uBake, uStill; float oil = 0.;\n${NOISE}${LIVE}`)
      .replace('#include <color_fragment>', /* glsl */`
        vec4 S = texture2D(tS, suv(vD.xz)); float hh = S.r, dye = texture2D(tD, suv(vD.xz)).r*1.02 - .5; if (hh < .0015) discard;
        float nn = fbm(vD*3.), pulp = vn(vD*vec3(9.,1.,9.) + 3.*nn), still = mix(.30, 1., uStill);
        vec3 sc = mix(vec3(.60,.040,.008), vec3(.40,.016,.004), .5 + (nn*1.25 - .5)*still); sc *= 1. + dye*mix(.42, .26, uStill);
        sc = mix(sc, vec3(.74,.115,.018), smoothstep(.55,.80,pulp)*.42*still); sc = mix(sc, vec3(.27,.010,.004), smoothstep(.42,.22,pulp)*.45*still);
        sc = mix(sc, vec3(.05,.09,.012), smoothstep(.900,.915,vn(vD*17.+4.))*.7*uStill);
        sc = mix(sc*vec3(1.35,2.3,2.2) + vec3(.05,.012,.0), sc, smoothstep(.004,.050,hh));                                    // жұқа жері ашық, мөлдірлеу
        oil = smoothstep(.50,.66, fbm(vD*vec3(2.3,1.,2.3)+40.) + .10*dye)*uBake; sc = mix(sc, sc*vec3(1.12,1.75,1.3) + vec3(.035,.020,.0), oil*.7);   // зәйтүн майы
        float dry = smoothstep(2.05,2.55,length(vD.xz)); diffuseColor.rgb = mix(sc, sc*vec3(.80,.60,.55), uBake*dry); diffuseColor.a = smoothstep(.0015,.014,hh);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + .10*(vn(vD*9.)-.5)*uStill, .13, oil*.85);')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        { const float e = .010; float k = smoothstep(0.,.03,hh); vec2 lv = vec2(live(vD.xz + vec2(e,0.)) - live(vD.xz - vec2(e,0.)), live(vD.xz + vec2(0.,e)) - live(vD.xz - vec2(0.,e)))/(2.*e)*k; vec2 gr = S.gb + vB + lv; normal = normalize(vTy - gr.x*vTx - gr.y*vTz); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpN(normal, -vViewPosition, (vn(vD*7.)*.5 + vn(vD*vec3(15.,1.,15.))*.38)*.036*mix(.22, 1., uStill), 1.);')
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal = normal;\n#endif')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= mix(1., .42 + .5*oil, uStill); material.specularColor *= mix(1., .7, uStill);'); // тұрып қалған соус аздап күңгірттенеді
  };
  m.customProgramCacheKey = () => 'sauce';
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; o.visible = false;

  // езілген қызанақ түйірлері ағынмен бірге жылжиды
  const bits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshPhysicalMaterial({ roughness: .34, clearcoat: .5, clearcoatRoughness: .2, envMapIntensity: .6 }), D.n), c = new THREE.Color(); bits.frustumCulled = false; bits.receiveShadow = true;
  for (let i = 0; i < D.n; i++) { const r = hash(i); bits.setColorAt(i, r > .93 ? c.setRGB(.045, .10, .014) : c.setRGB(.42 + .26 * hash(i + 9), .020 + .05 * hash(i + 21), .006)); }
  o.add(bits); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const setBits = (p) => {
    const k = clamp(p) * (D.K - 1), a = Math.min(k | 0, D.K - 2), f = k - a, t = D.t0 + k * D.dt;
    for (let i = 0; i < D.n; i++) {
      const b = i * 2 * D.K, x1 = D.tr[b + a + 1], z1 = D.tr[b + D.K + a + 1]; let x = D.tr[b + a], z = D.tr[b + D.K + a], s = t > D.pt[i] && x1 < 5 ? 1 : 0; if (x > 5) { x = x1; z = z1; } else { x += (x1 - x) * f; z += (z1 - z) * f; }
      const h = s ? F.sample(x, z) : 0, r = (.020 + .026 * hash(i + 40) ** 2) * s * (h > .008 ? 1 : 0), yaw = hash(i + 60) * 6.28 + (1 - p) * 3; bits.setMatrixAt(i, M.compose(P.set(x, topY(Math.hypot(x, z)) - .004 + h - r * .25, z), Q.setFromEuler(E.set(0, yaw, 0)), S.set(r * 1.5, r * .62, r)));
    } bits.instanceMatrix.needsUpdate = true;
  };
  o.userData = { field: F, W, set(p) { o.visible = p > .002; if (!o.visible || Math.abs(p - F.p) < 1e-5) return; F.at(p); setBits(p); W.uStill.value = sst(.80, 1, p); } };
  return o;
}

/* ── ағын ── */
const sauceSkin = (flow) => {
  const U = { uT: { value: 0 } }, m = new THREE.MeshPhysicalMaterial({ roughness: .26, clearcoat: .8, clearcoatRoughness: .12, envMapIntensity: .75 });
  m.onBeforeCompile = (s) => { s.uniforms.uT = U.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU; varying float vU; varying vec3 vO, vNn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU; vO = position; vNn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying float vU; varying vec3 vO, vNn;\n' + NOISE)
      .replace('#include <color_fragment>', flow ? 'vec3 fl = vec3(vNn.xz*1.6, (vU - uT*2.1)*5.); float sn = fbm(fl); diffuseColor.rgb = mix(vec3(.64,.050,.010), vec3(.36,.013,.004), sn*1.15);' : 'vec3 fl = vO*6. + vec3(uT*.5,0.,0.); float sn = fbm(fl); diffuseColor.rgb = mix(vec3(.62,.045,.009), vec3(.40,.016,.004), sn*1.2);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = bumpN(normal, -vViewPosition, (vn(fl*1.7)*.7 + vn(fl*3.9)*.3)*${flow ? '.030' : '.016'}, 1.);`).replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal = normal;\n#endif'); };
  m.customProgramCacheKey = () => 'skin' + flow; m.userData.U = U; return m;
};
const dyn = (V, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(V), 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx); return g; };
const LIP = [-.945, .035], TONGUE = 5, RINGS = 56, SEG = 20;

export class Pour {
  /** ladle — шөміш, field — қамырдағы соус, topY — қамыр биіктігі. */
  constructor(ladle, topY) {
    this.ladle = ladle; this.topY = topY; this.g = new THREE.Group(); this.imp = new THREE.Vector3();
    const idx = [], n = SEG + 1; for (let i = 0; i < RINGS + TONGUE - 1; i++) for (let j = 0; j < SEG; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    this.mat = sauceSkin(true); this.stream = new THREE.Mesh(dyn((RINGS + TONGUE) * n, idx), this.mat); this.stream.castShadow = true; this.stream.frustumCulled = false; this.g.add(this.stream);
    // шөміштегі соус: беті әрқашан көлденең тұрады
    const fi = [], A = 8, B = 44; for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = i * (B + 1) + j; fi.push(a, a + 1, a + B + 1, a + 1, a + B + 2, a + B + 1); }
    this.fillMat = sauceSkin(false); this.fill = new THREE.Mesh(dyn((A + 1) * (B + 1), fi), this.fillMat); this.fill.receiveShadow = true; this.fill.frustumCulled = false; ladle.add(this.fill); this.fa = [A, B];
    const ball = new THREE.SphereGeometry(1, 14, 10); ball.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count), 1));
    this.beads = new THREE.InstancedMesh(ball, this.fillMat, 30); this.beads.castShadow = true; this.beads.frustumCulled = false; this.g.add(this.beads);
    this.C = Array.from({ length: RINGS + TONGUE }, () => new THREE.Vector3());
  }

  /** t — скролл уақыты, time — нақты уақыт, tilt — шөміштің еңісі, k — шөміш орнында ма (0..1), lipY — ернеу биіктігі. */
  frame(t, time, field, { tilt, k, lipY, away }) {
    const L = this.ladle, on = L.visible = k > .001; const st = this.stream, U = this.mat.userData.U; this.imp.z = 0; field.W.uImp.value.z = 0;
    if (!on) { st.visible = this.beads.visible = false; return; }
    U.uT.value = this.fillMat.userData.U.uT.value = time;
    const p = D.at(t), v = D.vel(t), bob = Math.sin(time * 1.7) * .02, roll = tilt + Math.sin(time * 2.3) * .008, c = Math.cos(roll), s = Math.sin(roll);
    const lx = p[0] + .11, ly = lipY + bob, lz = p[1]; // ернеу
    L.position.set(THREE.MathUtils.lerp(away[0], lx - (LIP[0] * c - LIP[1] * s), k), THREE.MathUtils.lerp(away[1], ly - (LIP[0] * s + LIP[1] * c), k), THREE.MathUtils.lerp(0, lz, k)); L.rotation.set(clamp(-v[1] * .012, -.12, .12) * k, 0, roll);
    this.level(roll, t, time);

    const F = D.fall, aT = Math.max(0, t - D.te1), aB = Math.min(F, t - D.te0), hit = field.field, ys = this.topY(Math.hypot(p[0], p[1])) + hit.sample(p[0], p[1]) + .03, H = ly - ys;
    const live = aB > .001 && aT < F && k > .98; st.visible = live;
    if (live) this.build(t, time, aT, aB, lx, ly, lz, H);
    const hitting = live && aB >= F - 1e-6 ? sst(F, F + .06, t - D.te0) * (1 - sst(F * .8, F, aT)) : 0; field.W.uImp.value.set(p[0], p[1], hitting, time); this.imp.set(p[0], ys, hitting); this.hz = p[1];
    this.drops(t, time, p, ys, lx, ly, H, hitting);
  }

  /** Шөміштегі сұйықтық: көлденең жазықтық пен эллипсоид шөміштің қиылысы. */
  level(roll, t, time) {
    const sl = roll + Math.sin(time * 3.1) * .018 * sst(6.1, 6.4, t), a = .885, b = .66, nx = Math.sin(sl), ny = Math.cos(sl), len = Math.hypot(nx * a, ny * b);
    const lip = (-.885 * nx + .012) / len; let d = Math.min(-.10 / len, lip); if (t > D.te1 - .02) d = Math.min(d, this.rest ?? -.80); else this.rest = Math.min(d, -.74); // төгілген сайын деңгейі төмендейді
    const mx = nx * a / len, my = ny * b / len, rho = Math.sqrt(Math.max(1 - d * d, 0)), g = this.fill.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, [A, B] = this.fa; let q = 0;
    for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++, q += 3) { const r = rho * i / A * .995, an = -j / B * TAU, e = Math.cos(an) * r, w = Math.sin(an) * r; P[q] = (d * mx - my * e) * a; P[q + 1] = Math.min((d * my + mx * e) * b, .03) + .004; P[q + 2] = w * a; const k = .05 * Math.sin(e * 7 + time * 3.3) + .02 * Math.sin(w * 11 - time * 4.1); N[q] = nx + k * ny; N[q + 1] = ny; N[q + 2] = k * .6; }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }

  /** Еркін құлаған тұтқыр ағын: тездеген сайын жіңішкереді, шөміш қозғалса артынан иіледі, төменде шиыршықталады. */
  build(t, time, aT, aB, lx, ly, lz, H) {
    const F = D.fall, C = this.C, n = SEG + 1, G = this.stream.geometry, P = G.attributes.position.array, N = G.attributes.normal.array, AU = G.attributes.aU.array, tot = RINGS + TONGUE, R = this.R || (this.R = Array.from({ length: tot }, () => [0, 0, 0]));
    const head = aT <= 0 ? 1 : 0;
    for (let i = 0; i < tot; i++) {
      if (i < TONGUE) { // шөміш ішінен ернеуге дейінгі тіл
        const w = 1 - i / TONGUE, x = lx + w * .34; C[i].set(x, ly + .012 + .010 * Math.sin(w * 3.1), lz); R[i][0] = .040 * head * Math.min(1, aB / F * 6); R[i][1] = (.20 + w * .16) * head * Math.min(1, aB / F * 6); R[i][2] = -w * .12; continue;
      }
      const w = (i - TONGUE) / (RINGS - 1), e = w < .3 ? w * w / .3 * .5 + w * .5 : w, a = aT + (aB - aT) * e, u = a / F, q = D.at(t - a), v = D.vel(t - a);
      const fall = .30 * u + .70 * u * u, k = sst(.80, 1, u), ph = time * 11 - (1 - u) * 24, arc = .11 * Math.exp(-u * 7);
      C[i].set(q[0] + arc + v[0] * a * .30 + Math.sin(time * 5.1 + u * 9) * .020 * u + Math.cos(ph) * .085 * k, ly - H * fall + (u < .02 ? .008 : 0), q[1] + v[1] * a * .30 + Math.cos(time * 4.3 + u * 8) * .020 * u + Math.sin(ph) * .085 * k);
      let r = .150 * Math.sqrt(.30 / (.30 + 1.4 * u)) * (1 + .11 * u * Math.sin(u * 24 - time * 15) + .06 * Math.sin(u * 11 - time * 7.3)); r *= 1 + .85 * sst(.93, 1, u) * (aB >= F - 1e-6 ? 1 : 0);
      if (aB < F - 1e-6) { const de = (aB - a) / F; r *= Math.sqrt(clamp(de / .045)) * (1 + .75 * Math.exp(-(((de - .07) / .06) ** 2))); }       // алдыңғы тамшы
      if (aT > 0) { const de = (a - aT) / F; r *= clamp(de / .34) ** .65; }                                                                  // үзілген құйрық жіңішкеріп бітеді
      const l = 1 - sst(0, .20, u); R[i][0] = r * (1 - .70 * l); R[i][1] = r * (1 + .55 * l); R[i][2] = u;
    }
    const T = _a, B = _b, M = _c;
    for (let i = 0; i < tot; i++) {
      T.copy(C[Math.min(i + 1, tot - 1)]).sub(C[Math.max(i - 1, 0)]); if (T.lengthSq() < 1e-10) T.set(0, -1, 0); T.normalize(); B.set(0, 0, 1).addScaledVector(T, -T.z).normalize(); M.crossVectors(B, T);
      const [ra, rb, u] = R[i], ia = 1 / Math.max(ra, .004), ib = 1 / Math.max(rb, .004);
      for (let j = 0; j <= SEG; j++) { const an = j / SEG * TAU, c = Math.cos(an), s = Math.sin(an), q = (i * n + j) * 3; for (let k = 0; k < 3; k++) { const m = k === 0 ? M.x : k === 1 ? M.y : M.z, b = k === 0 ? B.x : k === 1 ? B.y : B.z, o = k === 0 ? C[i].x : k === 1 ? C[i].y : C[i].z; P[q + k] = o + m * ra * c + b * rb * s; N[q + k] = m * c * ia + b * s * ib; } const l = Math.hypot(N[q], N[q + 1], N[q + 2]) || 1; N[q] /= l; N[q + 1] /= l; N[q + 2] /= l; AU[i * n + j] = u; }
    }
    for (const k of ['position', 'normal', 'aU']) G.attributes[k].needsUpdate = true;
  }

  /** Шашыраған ұсақ тамшылар мен соңында ернеуден үзілген үш тамшы. */
  drops(t, time, p, ys, lx, ly, H, hitting) {
    const m = _m, B = this.beads; let any = false;
    for (let i = 0; i < 30; i++) {
      let s = 0; _a.set(0, -5, 0); _c.set(1, 1, 1);
      if (i < 27) { const per = .42 + hash(i) * .5, q = time / per + hash(i + 50), cyc = Math.floor(q), f = q - cyc, r = hash(cyc * 7.3 + i * 13.1); if (hitting > .5 && r < .55) { const a = hash(cyc * 3.1 + i * 5.7) * TAU, d = .16 + hash(cyc + i * 2.3) * .55, h = .10 + hash(cyc * 1.7 + i) * .30; s = (.013 + .024 * hash(cyc * 9.1 + i) ** 2) * (1 - sst(.86, 1, f)); _a.set(p[0] + Math.cos(a) * d * f, ys + 4 * h * f * (1 - f) - .02 * f, p[1] + Math.sin(a) * d * f); } }
      else { const a = (t - D.te1 - [.10, .17, .26][i - 27] + D.fall) / D.fall, r = .052 - (i - 27) * .008; if (a > -1.1 && a < 1) { const hang = clamp((a + 1.1) / 1.1); s = r * (a < 0 ? .25 + .75 * hang : 1); const y = a < 0 ? ly - .05 - s * hang * .8 : ly - .10 - (H - .10) * (.08 * a + .92 * a * a); _a.set(lx + .01, y, p[1]); const str = a < 0 ? 1 + .35 * hang : 1.15 + a * .5; _c.set(1 / Math.sqrt(str), str, 1 / Math.sqrt(str)); } }
      any = any || s > 0; B.setMatrixAt(i, m.compose(_a, _q, _c.multiplyScalar(Math.max(s, 1e-5))));
    }
    B.visible = any; B.instanceMatrix.needsUpdate = true;
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
export const sauceData = () => D;
