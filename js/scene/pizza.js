// Пицца: қамыр домалақтан дискіге, шикіден піскенге дейін морф жасайды;
// соус, ірімшік және топпингтер бөлек қабаттар.
import * as THREE from 'three';
import { NOISE, noiseU, Phys } from './materials.js';
import { bake } from '../bake.js';
import { TAU, clamp, sst, rng, noise, fbm, topY, scatter, dough, plan, poolField } from './bake.js';
import { LITE } from '../tier.js';
import { sauceMesh } from './pour.js';

export const R = 3.3;
export { clamp, sst, rng, noise, topY, scatter };
const set3 = (g, k, a, n = 3) => g.setAttribute(k, new THREE.BufferAttribute(a, n));

/* ── қамыр ── торы worker ішінде есептеледі; екі пицца (тарих, мәзір) бір геометрияны бөліседі. */
const READY = { dough: null, plan: {} };
export async function bakePizza(low, seeds = [7, 11]) { const [d, ...p] = await Promise.all([bake('dough', [low], { lane: 1 }), ...seeds.map((s) => bake('plan', [s, low], { lane: 1 }))]); READY.dough = doughGeometry(d); seeds.forEach((s, i) => { READY.plan[s] = p[i]; }); }
function doughGeometry(d) {
  const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(d.idx, 1)); set3(g, 'position', d.disc.p); set3(g, 'normal', d.disc.n); set3(g, 'aD', d.disc.p);
  const M = [d.ball, d.blob, d.baked]; g.morphAttributes.position = M.map((m) => new THREE.BufferAttribute(m.p, 3)); g.morphAttributes.normal = M.map((m) => new THREE.BufferAttribute(m.n, 3)); return g;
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
const SPOTS = 'vec2 s1 = spots(vec2(a*25., ph*1.28), 25., .34 + .26*heat, .15, .42), s2 = spots(vec2(a*76., ph*3.9), 76., .30 + .26*heat, .17, .42), s3 = spots(vec2(a*170., ph*8.7), 170., .26 + .22*heat, .20, .42);';
/* Телефонда бұл дақтар бір рет текстураға салынады (жиек жайылмасы: көлденеңі — айналасы, тігі — көлбеуі), әр кадрда қайта есептелмейді. */
const LEO = { value: null };
export async function bakeLeopard(renderer) {
  const rt = new THREE.WebGLRenderTarget(2048, 256, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, anisotropy: 4 }), sc = new THREE.Scene(), cam = new THREE.Camera();
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: noiseU({ uniforms: {} }).uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'varying vec2 vUv;' + NOISE + LEOPARD + `void main(){ float a = vUv.x, ph = (vUv.y - .5)/.36, th = (a - .5)*6.2831853, f = ph/.42, r = 2.95 + cos(f)*.35; vec3 p = vec3(sin(th)*r, .20 + sin(f)*.3, cos(th)*r);
      float heat = .62 + .38*sin(a*6.2831853 + .9) + (fbm(p*1.7 + 2.) - .47)*1.1; ${SPOTS} gl_FragColor = vec4(s1.x, max(s2.x, s3.x*.85), s1.y, max(s2.y*.75, s3.y*.45)); }` })); q.frustumCulled = false; sc.add(q);
  await renderer.compileAsync(sc, cam); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(null); q.geometry.dispose(); q.material.dispose(); LEO.value = rt.texture;
}
function doughMaterial(U) {
  const m = Phys({ roughness: .78, sheen: .22, sheenRoughness: .5, sheenColor: new THREE.Color('#ffd9a8'), specularIntensity: .6 });
  m.onBeforeCompile = (s) => {
    noiseU(s).uniforms.uBake = U.uBake; s.uniforms.uSauce = U.uSauce; if (LITE) s.uniforms.tL = LEO;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aD; varying vec3 vD; varying vec3 vL;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = aD;').replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvL = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying vec3 vL; uniform float uBake, uSauce; float charK = 0., wet = 0.;\n' + NOISE + (LITE ? 'uniform sampler2D tL;' : LEOPARD))
      .replace('#include <color_fragment>', /* glsl */`
        float rr = length(vD.xz), rim = smoothstep(2.35, 2.95, rr), n0 = fbm(vL*1.7+2.), n1 = fbm(vD*1.7+2.), n2 = fbm(vD*vec3(3.1,2.,3.1)+11.);
        vec3 raw = mix(vec3(.74,.55,.30), vec3(.86,.72,.49), n0*1.15);
        raw = mix(raw, vec3(.97,.95,.90), smoothstep(.46,.68, fbm(vL*3.4+5.))*.62);
        raw *= mix(1., .80, (1. - smoothstep(2.5, 2.75,rr))*smoothstep(1.9,2.5,rr)*step(vL.y,.35));
        diffuseColor.rgb = raw;
        if (uBake > .002) {
          float hy = vL.y, up = smoothstep(.28, .95, hy + (n1-.5)*.22), bub = smoothstep(.92, 1.22, hy);       // биік жері көбірек қызарады
          vec3 pale = mix(vec3(.80,.57,.31), vec3(.91,.76,.53), fbm(vD*4.+3.)*1.25);
          vec3 gold = mix(vec3(.72,.40,.135), vec3(.50,.195,.048), smoothstep(.36,.66,n2));
          vec3 baked = mix(pale, gold, clamp(up*.70 + bub*.50 + smoothstep(.46,.68,n2)*.42, 0., 1.)*rim);
          float a = atan(vD.x, vD.z + 1e-5)/6.2831853 + .5, ph = atan(vD.y - .20, rr - 2.95 + 1e-5)*.42;                       // жиектің айналасы мен көлбеуі
          float heat = .62 + .38*sin(a*6.2831853 + .9) + (n1 - .47)*1.1;                                         // от жақ беті көбірек күйеді
          float zone = rim*smoothstep(.10,.34, hy)*clamp(.45 + up*.45 + bub*.55, 0., 1.4);
          ${LITE ? `vec2 lu = vec2(a, ph*.36 + .5), gx = dFdx(lu), gy = dFdy(lu); gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5); vec4 L = textureGrad(tL, lu, gx, gy);
          float big = L.r*smoothstep(.42,.80, zone*(.55 + .6*heat)), mid = L.g*smoothstep(.25,.60, zone), tiny = 0.;
          float halo = max(L.b*smoothstep(.3,.8, zone*(.55 + .6*heat)), L.a*smoothstep(.2,.6, zone));` : `${SPOTS}
          float big = s1.x*smoothstep(.42,.80, zone*(.55 + .6*heat)), mid = s2.x*smoothstep(.25,.60, zone), tiny = s3.x*smoothstep(.2,.5, zone)*.85;
          float halo = max(s1.y*smoothstep(.3,.8, zone*(.55 + .6*heat)), max(s2.y*.75, s3.y*.45)*smoothstep(.2,.6, zone));`}
          baked = mix(baked, vec3(.36,.125,.030), halo*.72);
          float ch = clamp(max(big, max(mid, tiny)), 0., 1.); ch *= .80 + .35*vn(vD*30.); charK = clamp(ch, 0., 1.);
          baked = mix(baked, mix(vec3(.034,.014,.008), vec3(.007,.005,.0045), clamp(big + mid*.6, 0., 1.)), charK*.96);
          baked *= mix(1., .62, (1. - smoothstep(2.48, 2.74,rr))*smoothstep(1.8,2.45,rr)); baked = mix(baked, baked*vec3(1.05,.70,.46), (1. - smoothstep(2.52, 2.80,rr))*smoothstep(1.9,2.4,rr)*.8);  // соус пен май сіңген ішкі жиегі
          float lap = 2.565 + .24*(fbm(vec3(vD.xz/max(rr,.01)*3.4, 6.)) - .47)*1.6 + .05*(vn(vD*9.) - .5); wet = uSauce*(1. - smoothstep(lap - .05, lap + .02, rr))*smoothstep(1.9,2.3,rr);              // соус жиекке біркелкі емес жетеді
          baked = mix(baked, mix(vec3(.40,.020,.004), vec3(.24,.010,.003), fbm(vD*6.)*1.2), wet*.92); charK *= 1. - wet;
          baked = mix(baked, vec3(.95,.90,.80), smoothstep(.60,.74, fbm(vD*6.+31.))*.34*(1.-charK)*rim*(1.-wet));                                            // ұн қалдығы
          diffuseColor.rgb = mix(raw, baked, smoothstep(0.,1., uBake*1.35 - .35*(1.-n1)));
        }`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= mix(1., .45, uBake);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(.82, .60 + .2*n1, uBake), .93, charK*uBake); roughnessFactor = mix(roughnessFactor, .48, wet*uBake);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float px = max(length(dFdx(vD)), length(dFdy(vD))), f2 = 1. - smoothstep(.25, .8, px*27.), f3 = 1. - smoothstep(.2, .6, px*70.); // пиксельден ұсақ бедер жыпылықтайды, сондықтан сөнеді; соус сіңген жер тегіс
  normal = bumpN(normal, -vViewPosition, ((vn(vD*11.)*.6 + vn(vD*27.)*.35*f2 + vn(vD*70.)*.12*f3) * mix(.012,.030,uBake) + charK*.012*uBake)*(1. - .88*wet), 1.); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_SHEEN\nmaterial.sheenColor *= 1. - max(charK, wet)*uBake;\n#endif\nmaterial.specularColor *= 1. - charK*uBake*.6;');
  };
  return m;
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
/* ── топпинг пішіндері ── */
export function pepperoniGeometry() {
  const g = new THREE.LatheGeometry([[0, 0], [.31, 0], [.372, .008], [.388, .026], [.374, .046], [.33, .052], [0, .048]].map((p) => new THREE.Vector2(...p)), LITE ? 26 : 40);
  return g;
}
export function pepperoniMaterial(U) {
  return layCup(U, Phys({ roughness: .52, clearcoat: .14, clearcoatRoughness: .35, envMapIntensity: .45, specularIntensity: .4, side: THREE.DoubleSide }), /* glsl */`
    float pr = length(vD.xz); float fat = smoothstep(.60,.70, fbm(vec3(vD.xz*13. + vI*9., vI*5.)));
    vec3 meat = mix(vec3(.46,.040,.012), vec3(.30,.018,.007), fbm(vec3(vD.xz*6.,vI*3.)));
    meat = mix(meat, vec3(.70,.25,.11), fat*.7);
    meat = mix(meat, vec3(.14,.010,.006), smoothstep(.31,.385,pr));
    meat = mix(meat, meat*vec3(.62,.45,.4), uBake*smoothstep(.22,.38,pr)); meat = mix(meat, vec3(.030,.010,.006), uBake*smoothstep(.345,.388,pr)*smoothstep(.35,.62, vn(vec3(vD.xz*7., vI*30.)))*.85);
    meat = mix(meat, vec3(.62,.10,.016), uBake*(1. - smoothstep(.0, .20,pr))*.30);
    diffuseColor.rgb = meat;`, '(vn(vD*28.+vI*4.)*.6+vn(vD*70.)*.3)*.010', .44);
}
/* atan(0, 0) iPhone-да NaN береді: дөңгелектің ортасындағы нүкте жоғалып, пепперони сақинаға айналады. Сондықтан +1e-4. */
export function layCup(U, m, frag, bump, cup = 0) {
  const vs = (s) => {
    noiseU(s).uniforms.uBake = U.uBake;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD; varying float vI; uniform float uBake;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvD = position;
        #ifdef USE_INSTANCING
          vI = fract(instanceMatrix[3][0]*1.37 + instanceMatrix[3][2]*2.11);
        #else
          vI = .4;
        #endif
        { float r2 = dot(position.xz, position.xz); transformed.y += uBake * ${cup.toFixed(3)} * (.65 + .7*vI) * r2 * (1. + .22*sin(atan(position.x, position.z + 1e-4)*3.+vI*20.)); }`);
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
  const g = new THREE.TubeGeometry(c, LITE ? 5 : 8, w, LITE ? 5 : 6, false); g.computeVertexNormals(); return g;
}
export function chunkGeometry(seed = 1, r = .27) {
  const g = new THREE.IcosahedronGeometry(1, LITE ? 3 : 5), p = g.attributes.position;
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
  const tiny = LITE && L < .5, NU = tiny ? 14 : 40, NV = tiny ? 6 : LITE ? 14 : 24, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
    const u = i / NU, v = j / NV * 2 - 1, w = W * .5 * Math.pow(Math.sin(Math.PI * Math.pow(u, .72)), .82) * (1 + .03 * Math.sin(u * 40) * Math.abs(v));
    const av = Math.abs(v), vein = Math.sin((u * 7.5 - av * 1.6) * Math.PI * 2);
    const y = -curl * av * av * w * 1.35 + .045 * av + (tiny ? 0 : .020 * (1 - av) * av * 4) * vein * Math.sin(Math.PI * u) - curl * .55 * (u - .45) ** 2 * L;
    pos.push(v * w * L, y * L, (u - .5) * L); uv.push((v + 1) / 2, u);
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + 1, c = a + NV + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function leafMaterial() {
  const m = Phys({ side: THREE.DoubleSide, roughness: .38, clearcoat: .35, clearcoatRoughness: .3, sheen: .4, sheenColor: new THREE.Color('#b8e06a') });
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (s) => {
    noiseU(s).fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE).replace('#include <color_fragment>', `
      float av = abs(vUv.x*2.-1.); float mid = 1.-smoothstep(.0,.045,av);
      float ph = fract(vUv.y*7.5 - av*1.6); float sv = (1.-smoothstep(.0,.07,min(ph,1.-ph)))*(1. - smoothstep(.5, 1.,av));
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
    const d = this.dough = new THREE.Mesh(READY.dough ||= doughGeometry(dough(low)), doughMaterial(this.U)); d.castShadow = d.receiveShadow = true; this.g.add(d);

    this.sauce = sauceMesh(this.U, topY, low); this.g.add(this.sauce);

    // фиор ди латте: шикі кесек қай жерге түссе, сол жерде ақ шалшық болып балқиды
    const Q = READY.plan[seed] || plan(seed, low), rand = this.rand = rng(Q.state); this.plan = Q; this.pepPts = Q.pep; this.chunkPts = Q.chunk; this.pool = poolField(Q.pools);
    this.melt = this.makeMelt(Q.melt); this.g.add(this.melt);

    const cheeseMat = Phys({ color: '#fbf3dc', roughness: .46, clearcoat: .25, clearcoatRoughness: .3, sheen: .4, sheenColor: new THREE.Color('#fff8e2') });
    const shreds = []; while (shreds.length < (low ? 210 : 360)) { const a = rand() * TAU, r = 2.42 * Math.sqrt(rand()), x = Math.cos(a) * r, z = Math.sin(a) * r; if (this.pool(x, z) < .3 && rand() < .72) continue; shreds.push(item(rand, x, z, { y: .045 + rand() * .06, s: .8 + rand() * .6, tilt: .32, spin: 12, drift: 2.5 })); }
    this.shreds = new Rain(shredGeometry(.036), cheeseMat, shreds, { spread: .7, cast: !LITE });
    const chunkMat = Phys({ color: '#fdf9ee', roughness: .36, clearcoat: .4, sheen: .4 });
    this.chunks = new Rain(chunkGeometry(seed), chunkMat, this.chunkPts.map(([x, z], i) => item(rand, x, z, { y: .02, s: .78 + rand() * .4, d: i / 13 })), { spread: .72 });
    this.g.add(this.shreds.mesh, this.chunks.mesh);

    // насыбайгүл: үлкен жапырақпен бірге бірнеше кішісі қонады
    const lv = scatter(rng(seed + 90), 60, 2.05, .55).filter(([x, z]) => Math.hypot(x + .75, z - .75) > 1.15 && Math.hypot(x - .3, z - .4) > .6 && this.pepPts.every((q) => Math.hypot(q[0] - x, q[1] - z) > .36)).slice(0, 5);
    this.leaves = new Rain(leafGeometry(.86, .68, .42), leafMaterial(), lv.map(([x, z], i) => item(rand, x, z, { y: .13, s: .82 + rand() * .3, tilt: .32, d: i / 5, spin: 5, drift: 4 })), { spread: .5, H: 8 }); this.g.add(this.leaves.mesh);

    this.pep = new Rain(pepperoniGeometry(), pepperoniMaterial(this.U), this.pepPts.map(([x, z], i) => item(rand, x, z, { y: .050, s: .94 + rand() * .12, tilt: .12, d: i / 16, spin: 10 })), { spread: .84 });
    this.g.add(this.pep.mesh);
    this.apply();
  }

  /** Балқыған ірімшік қабаты: q — bake.js-тегі melt() торы. */
  makeMelt(q) {
    const cg = new THREE.BufferGeometry(), U = { value: 0 }; cg.setIndex(new THREE.BufferAttribute(q.idx, 1)); set3(cg, 'position', q.p); set3(cg, 'normal', q.n); set3(cg, 'aH', q.h, 1);
    const cm = Phys({ roughness: .34, clearcoat: .5, clearcoatRoughness: .22, envMapIntensity: .65 });
    cm.onBeforeCompile = (s) => {
      noiseU(s).uniforms.uMelt = U; s.uniforms.uBake = this.U.uBake;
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

  apply() {
    const p = this.p, m = this.dough.morphTargetInfluences;
    m[0] = p.ball * (1 - p.blob); m[1] = p.blob; m[2] = p.bake * (1 - p.ball) * (1 - p.blob);
    this.U.uBake.value = p.bake; this.U.uMelt.value = p.melt; this.U.uSauce.value = sst(.5, 1, p.sauce); const pool = p.melt * (1 - p.full), full = p.melt * p.full;
    this.melt.userData.U.value = pool; this.melt.visible = pool > .01;
    if (full > .01 && !this.meltF) { this.meltF = this.makeMelt(this.plan.full); this.g.add(this.meltF); }
    if (this.meltF) { this.meltF.userData.U.value = full; this.meltF.visible = full > .01; }
    this.sauce.userData.set(p.sauce);
    this.shreds.set(p.cheese, sst(.15, .75, p.melt), p.melt); this.chunks.set(p.chunk, sst(.35, .95, p.melt), p.melt); this.pep.set(p.pep); this.leaves.set(p.basil);
  }
}
