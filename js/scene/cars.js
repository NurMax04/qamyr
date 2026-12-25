// Көше қозғалысы: такси, хэтчбек, «буханка» фургон. Модельдер _src/cars.py арқылы мүсінделген.
import * as THREE from 'three';
import { geometry } from './chef.js';
import { patchChef, Phys } from './materials.js';
import { bake, url } from '../bake.js';
import { LITE } from '../tier.js';
import { tr } from '../i18n.js';
import { noise } from './acts.js';
import { blob } from './studio.js';

const PM = (o) => Phys({ vertexColors: true, metalness: 0, ...o });

/* Терезе, есік жігі, такси шахматы: торға сыймайтын дәл сызықтар шейдерде салынады.
   Терезе — [осі, көпбұрыш, бұрыш радиусы, шарт]. x: бүйір (x,y), z: алдыңғы/артқы (|z|,y). */
const WIN = {
  sedan: [['x', [[-.93, .90], [-.735, 1.335], [-.17, 1.335], [-.17, .90]], .05], ['x', [[-.07, .90], [-.07, 1.335], [.285, 1.335], [.60, .90]], .05], ['z', [[-.8, .91], [-.8, 1.345], [.475, 1.345], [.575, .91]], .06, '.30 - p.x'], ['z', [[-.8, .95], [-.8, 1.335], [.465, 1.335], [.550, .95]], .06, 'p.x + .76']],
  hatch: [['x', [[-.99, .93], [-.86, 1.33], [-.24, 1.375], [-.24, .93]], .10], ['x', [[-.14, .93], [-.14, 1.375], [.13, 1.35], [.56, .93]], .10], ['z', [[-.8, 1.015], [-.8, 1.375], [.41, 1.375], [.505, 1.015]], .10, 'max(.22 - p.x, p.x - .74)'], ['z', [[-.8, 1.0], [-.8, 1.36], [.40, 1.36], [.50, 1.0]], .10, 'p.x + .92']],
  van: [['x', [[.72, 1.06], [.72, 1.455], [1.17, 1.455], [1.27, 1.06]], .07], ['z', [[.035, 1.05], [.035, 1.475], [.505, 1.475], [.575, 1.05]], .07, '.9 - p.x'], ['z', [[.05, 1.12], [.05, 1.455], [.46, 1.455], [.49, 1.12]], .06, 'p.x + 1.2']],
};
const f = (x) => { const t = (+x).toFixed(4); return t; };
const polyG = (u, v, pts, k) => pts.reduce((acc, a, i) => { const b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l; const e = `(-((${u} - ${f(a[0])})*${f(dy)} - (${v} - ${f(a[1])})*${f(dx)}))`; return acc ? `smx(${acc}, ${e}, ${f(k)})` : e; }, '');
const winG = (kind) => `float smx(float a, float b, float k){ float h = max(k - abs(a - b), 0.)/k; return max(a, b) + h*h*k*.25; }
  float winSide(vec2 q){ return ${WIN[kind].filter((w) => w[0] === 'x').map((w) => polyG('q.x', 'q.y', w[1], w[2])).reduce((a, b) => (a ? `min(${a}, ${b})` : b), '')}; }
  float winAll(vec3 p){ float a = abs(p.z), d = max(winSide(p.xy), .35 - a); ${WIN[kind].filter((w) => w[0] === 'z').map((w) => `d = min(d, max(${polyG('a', 'p.y', w[1], w[2])}, ${w[3]}));`).join(' ')} return d; }`;
const LINES = {
  sedan: `if (az > .5 && y > .30 && y < .90) { ln = min(ln, abs(x + .12)); ln = min(ln, abs(x - .64 - .05*(1. - smoothstep(.3, .75, y)))); if (y > .70) ln = min(ln, abs(x + .90)); } if (y > .78 && x > .98) ln = min(ln, abs(az - .57)); if (y > .74 && x < -1.26) ln = min(ln, abs(az - .57));`,
  hatch: `if (az > .45 && y > .32 && y < .95) { ln = min(ln, abs(x + .19)); ln = min(ln, abs(x - .55)); } if (y > .60 && x > .78) ln = min(ln, abs(az - .36 - .12*(1.35 - x)));`,
  van: `if (az > .5 && y > .36 && y < 1.50) { ln = min(ln, abs(x - .64)); ln = min(ln, abs(x - 1.34)); } if (az > .5 && x > .64 && x < 1.34) ln = min(ln, abs(y - 1.50)); if (x < -1.5) ln = min(ln, az);`,
};
const ARCH = { sedan: [1.14, -1.14, .430], hatch: [.90, -.90, .410], van: [1.10, -1.06, .430] };
const SEAT = { sedan: [.10, 1.10], hatch: [-.02, 1.13], van: [.80, 1.20] };
function paint(kind, color, { check = false, two = null } = {}) {
  const m = PM({ color: '#ffffff', roughness: .34, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: .9 }); patchChef(m, 'gloss'); const base = m.onBeforeCompile;
  const U = { uCol: { value: new THREE.Color(color) }, uTwo: { value: new THREE.Color(two || color) }, uCheck: { value: check ? 1 : 0 } }, S = SEAT[kind], A = ARCH[kind];
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = (inverse(modelMatrix)*vec4(cameraPosition, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vEye; uniform vec3 uCol, uTwo; uniform float uCheck; float glassK = 0., rimH = 0., archK = 0.; ${winG(kind)}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float x = vBp.x, y = vBp.y, az = abs(vBp.z), fw = max(max(fwidth(x), fwidth(y)), fwidth(vBp.z)) + 1e-4;
          vec3 col = mix(uCol, uTwo, smoothstep(${kind === 'van' ? '.93' : '.74'} - fw*.7, ${kind === 'van' ? '.93' : '.74'} + fw*.7, y) * step(.001, length(uTwo - uCol)));
          if (uCheck > .5 && az > .55) { vec2 g = vec2(x/.12, (y - .635)/.06); vec2 q = abs(fract(g*.5) - .5)*2.; vec2 w = vec2(fw/.12, fw/.06)*1.2; vec2 b = smoothstep(.5 - w, .5 + w, q); float c = abs(b.x - b.y); col = mix(col, mix(vec3(.86), vec3(.012), c), smoothstep(.575 - fw, .575, y)*(1. - smoothstep(.695, .695 + fw, y))); }
          diffuseColor.rgb *= col; float ln = 9.; ${LINES[kind]}
          diffuseColor.rgb *= 1. - .85*(1. - smoothstep(.006, .006 + fw*1.5, ln)); diffuseColor.rgb *= mix(vec3(.74, .70, .66), vec3(1.), smoothstep(.22, .55, y + .10*fbm(vBp*6.)));
          float ar = min(length(vec2(x - ${f(A[0])}, y - ${f(A[2] - .085)})), length(vec2(x - ${f(A[1])}, y - ${f(A[2] - .085)}))) - ${f(A[2])}; float arch = 1. - smoothstep(.010 - fw, .010 + fw, ar); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.010), arch); archK = arch;
          float wd = winAll(vBp); float seal = 1. - smoothstep(.026 - fw, .026 + fw, wd); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.014), seal);
          glassK = 1. - smoothstep(-fw, fw, wd); rimH = (1. - smoothstep(.0, .030, wd))*.6 - (1. - smoothstep(-.022, .004, wd))*.6;
          if (glassK > .001) { // әйнек арқылы салонды көреміз: қарсы терезе, жүргізуші, орындық
            vec3 d = normalize(vBp - vEye); vec3 c = mix(vec3(.020, .026, .030), vec3(.050, .062, .068), smoothstep(.9, 1.4, y)); float zt = sign(d.z)*.60, t = (zt - vBp.z)/(abs(d.z) < 1e-3 ? 1e-3 : d.z);
            vec2 h = vBp.xy + d.xy*t; if (t > 0.) c = mix(c, vec3(.40, .50, .53), 1. - smoothstep(-.012, .012, winSide(h)));
            for (int i = 0; i < 2; i++) { float zs = i == 0 ? sign(d.z)*.30 : -sign(d.z)*.30; float ts = (zs - vBp.z)/(abs(d.z) < 1e-3 ? 1e-3 : d.z); if (ts < 0.) continue; vec2 q = vBp.xy + d.xy*ts - vec2(${f(S[0])}, ${f(S[1])});
              float seat = length(max(abs(q - vec2(-.20, -.12)) - vec2(.045, .20), 0.)) - .035; c = mix(c, vec3(.030, .024, .022), 1. - smoothstep(0., .012, seat));
              if (zs < 0.) { float body = length((q - vec2(-.02, -.28))/vec2(.17, .21)) - 1.; c = mix(c, vec3(.10, .055, .040), 1. - smoothstep(0., .06, body)); float hd = length(q/vec2(.092, .112)) - 1.; c = mix(c, vec3(.33, .175, .105), 1. - smoothstep(0., .10, hd)); float ns = length(q - vec2(.095, -.012)) - .024; c = mix(c, vec3(.33, .17, .10), 1. - smoothstep(0., .008, ns));
                float cap = max(length((q - vec2(-.008, .035))/vec2(.108, .098)) - 1., (.025 - q.y)*8.); float peak = length(max(abs(q - vec2(.115, .040)) - vec2(.045, .004), 0.)) - .010; c = mix(c, vec3(.035, .045, .070), 1. - smoothstep(0., .06, min(cap, peak*8.))); } }
            float st = smoothstep(.0, .05, sin((x*.8 + y*1.25)*7. + .6) - .86); c += vec3(.045, .052, .056)*st; diffuseColor.rgb = mix(diffuseColor.rgb, c, glassK); } }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpN(normal, -vViewPosition, rimH*.010, 1.);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, .10, glassK), .95, archK);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - archK; material.specularColor *= 1. - archK*.8;');
  };
  m.customProgramCacheKey = () => 'car-' + kind; return m;
}
function rubber() {
  const m = PM({ roughness: .85 }); patchChef(m, 'gloss'); const base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float R = length(vBp.xy), w = fwidth(R) + 1e-4; float b = smoothstep(.236 - w, .236 + w, R)*(1. - smoothstep(.268 - w, .268 + w, R))*step(.06, abs(vBp.z)); diffuseColor.rgb = mix(vec3(.012, .011, .0105), vec3(.66, .62, .55), b); }`); };
  m.customProgramCacheKey = () => 'car-rubber'; return m;
}

const text = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const decal = (map, w, h, o = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), Phys({ map, transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2, ...o })); m.receiveShadow = true; return m; };
const plate = (num) => text(512, 112, (g, w, h) => { g.fillStyle = '#f4f2ec'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 14); g.fill(); g.lineWidth = 6; g.strokeStyle = '#1a1a1a'; g.stroke(); g.fillStyle = '#1b8fb8'; g.fillRect(14, 14, 44, h - 28); g.fillStyle = '#141414'; g.font = '700 84px "Golos Text", sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(num, w * .49, h * .56); g.fillRect(w - 112, 10, 4, h - 20); g.font = '700 70px "Golos Text", sans-serif'; g.fillText('02', w - 58, h * .56); });

export async function loadCars(base) {
  const meta = await bake('cars', [url(base + (LITE ? 'cars-m' : 'cars'))], { lane: 1 });
  const geo = Object.fromEntries(Object.entries(meta).map(([n, m]) => [n, m.parts.map((e) => ({ n: e.n, m: e.m, g: geometry(e) }))]));
  const M = {
    chrome: patchChef(PM({ metalness: .95, roughness: .20, envMapIntensity: 1.25 }), 'gloss'),
    hub: patchChef(PM({ metalness: .95, roughness: .20, envMapIntensity: 1.25 }), 'gloss'), // дөңгелек табағы: телефонда InstancedMesh, сондықтан бөлек
    rubber: rubber(),
    lamp: patchChef(PM({ roughness: .16, clearcoat: 1, emissive: new THREE.Color('#ffe9b0'), emissiveIntensity: .30 }), 'gloss'),
    sign: patchChef(PM({ roughness: .4, clearcoat: .5, emissive: new THREE.Color('#ffd35a'), emissiveIntensity: .35 }), 'gloss'),
  };
  const tail = () => patchChef(PM({ roughness: .3, clearcoat: .6, envMapIntensity: .55, emissive: new THREE.Color('#ff1a0a'), emissiveIntensity: .1 }), 'gloss');

  /** Бір машина. kind — sedan | hatch | van */
  return function car(kind, color, opt = {}) {
    const g = new THREE.Group(), body = new THREE.Group(), md = meta[kind]; g.add(body); const tl = tail();
    const mats = { ...M, paint: paint(kind, color, opt), tail: tl };
    for (const p of geo[kind]) { if ((p.n === 'sign' && !opt.taxi) || (p.n === 'rack' && !opt.rack)) continue; const o = new THREE.Mesh(p.g, mats[p.m]); o.castShadow = /body|sign|rack/.test(p.n); o.receiveShadow = true; body.add(o); }
    const wheels = []; for (const x of md.wx) for (const s of [1, -1]) { const w = new THREE.Group(); w.position.set(x, md.r, s * md.wz); w.scale.setScalar(md.r / .345); for (const p of geo.wheel) { const o = new THREE.Mesh(p.g, M[p.m === 'chrome' ? 'hub' : p.m]); o.castShadow = p.n === 'tyre'; o.receiveShadow = true; w.add(o); } g.add(w); wheels.push(w); }
    // нөмір
    const pl = plate(opt.num || '035 QMR'); for (const s of [1, -1]) { const d = decal(pl, .46, .10, { transparent: false }); d.position.set(s * (md.L + (kind === 'hatch' ? .112 : .150)), kind === 'van' ? .40 : .435, 0); d.rotation.y = s * Math.PI / 2; body.add(d); }
    if (opt.taxi) { const t = text(512, 160, (c, w, h) => { c.fillStyle = '#17130c'; c.font = '800 128px "Golos Text", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ТАКСИ', w / 2, h * .54); }); for (const s of [1, -1]) { const d = decal(t, .50, .156); d.position.set(-.20, 1.535, s * .1315); d.rotation.y = s > 0 ? 0 : Math.PI; body.add(d); } }
    if (opt.side) for (const s of [1, -1]) { const d = decal(opt.side(text), 1.75, .5); d.position.set(-.55, 1.20, s * .768); d.rotation.set(-s * .055, s > 0 ? 0 : Math.PI, 0); body.add(d); }
    const sh = blob(1, .72); sh.scale.set(md.L * 1.32, 1.22, 1); g.add(sh);
    g.userData = { body, wheels, r: md.r, tail: tl, L: md.L, ph: Math.random() * 9 }; return g;
  };
}

/** Көше. Аспаздар жолдың ортасымен жүгіреді, көліктер екі жағынан да өтеді:
    near — бергі бетте, көрерменнің алдынан озып өтеді; jam — арғы бетте кептелісте тұр; far — қарсы бағыт. */
const LANES = {
  near: { z: 5.25, v: 4.3, span: 34, from: -15 },     // v — экрандағы жылдамдық: + оңға, − солға
  jam: { z: -4.75, v: -3.7, span: 42, from: -29 },
  far: { z: -7.55, v: -11.5, span: 46, from: -32, back: true },
};
export class Traffic {
  constructor(make) {
    const g = this.g = new THREE.Group(); g.visible = false;
    const nan = (text) => text(1024, 292, (c, w, h) => { c.fillStyle = '#7a3d12'; c.textAlign = 'center'; c.textBaseline = 'middle'; const [t, k] = tr(['Ыстық нан', 188], ['Горячий хлеб', 156]); c.font = `italic 800 ${k}px Piazzolla, serif`; c.fillText(t, w * .5, h * .42); c.font = '600 52px "Golos Text", sans-serif'; c.fillText(tr('таңғы 6-дан', 'с 6 утра'), w * .5, h * .88); });
    // [түрі, бояуы, баптауы, жолақ, жолақтағы орны (м)]
    const LIST = [
      ['sedan', '#f5b400', { taxi: true, check: true, num: '777 TAX' }, 'near', 0], ['hatch', '#cf2b1f', { num: '102 ALA' }, 'near', 11.5], ['hatch', '#1f8fa8', { num: '350 AST' }, 'near', 22.5],
      ['van', '#f0dfba', { two: '#e8742c', side: nan, rack: true, num: '006 NAN' }, 'jam', 0], ['sedan', '#5a8f3c', { num: '450 PEC' }, 'jam', 8.6], ['hatch', '#efc64a', { num: '035 MIN' }, 'jam', 17.4], ['sedan', '#e9e4da', { num: '727 ALM' }, 'jam', 25.6],
      ['sedan', '#2f5fb3', { num: '018 TOQ' }, 'far', 0], ...(LITE ? [] : [['hatch', '#cf2b1f', { num: '220 QAR' }, 'jam', 33.6], ['van', '#3f8f7c', { two: '#f3ead6', num: '003 BAK' }, 'far', 16], ['hatch', '#d9772e', { num: '911 SUT' }, 'far', 31]]),
    ];
    this.cars = LIST.map(([k, col, opt, lane, o]) => { const c = make(k, col, opt), l = LANES[lane]; Object.assign(c.userData, { l, o, jam: lane === 'jam' }); if (l.back) c.rotation.y = Math.PI; g.add(c); return c; });
    if (LITE) { // барлық дөңгелек бір InstancedMesh-те: 60 сызудың орнына 2
      const W = this.cars.flatMap((c) => c.userData.wheels.map((w) => [c, w])); this.wheels = W;
      this.rims = W[0][1].children.map((o) => { const m = new THREE.InstancedMesh(o.geometry, o.material, W.length); m.castShadow = o.castShadow; m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; }); for (const [, w] of W) w.clear();
    }
    // жол сызығы: үш қатар үзік сызық
    const dm = new THREE.MeshBasicMaterial({ color: '#ddd7cf', toneMapped: false }), dg = new THREE.PlaneGeometry(1.5, .16).rotateX(-Math.PI / 2);
    this.rows = [-6.15, -3.45, 3.95]; this.N = 17; this.dash = new THREE.InstancedMesh(dg, dm, this.rows.length * this.N); this.dash.frustumCulled = false; this.dash.renderOrder = -2; g.add(this.dash);
  }
  /** k: 0 — көше бос, 1 — қозғалыс жүріп жатыр, 2 — тарап кетті. V — аспаздардың жүгіру жылдамдығы. */
  frame(k, time, V = 6.4, camera) {
    const on = this.g.visible = k > .005 && k < 1.995; if (!on) return;
    const go = (1 - Math.min(k, 1)) * 34 - Math.max(k - 1, 0) * 34, m = Frame.m, mod = (a, n) => ((a % n) + n) % n;
    if (camera) _fr.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const c of this.cars) {
      const u = c.userData, l = u.l, jam = u.jam ? Math.sin(time * .9 + u.ph) * .55 : 0, vJam = u.jam ? Math.cos(time * .9 + u.ph) * .5 : 0; // кептелісте тоқтап-қозғалады
      const dir = l.v > 0 ? -1 : 1; c.position.set(l.from + mod(l.v * time + u.o, l.span) + jam + go * dir, 0, l.z);
      _sp.center.set(c.position.x, .8, l.z); c.visible = !camera || _fr.intersectsSphere(_sp); // кадрға кірмеген көлік пен оның көлеңкесі салынбайды
      const ground = l.back ? -l.v - V : V + l.v + vJam; u.roll = (u.roll || 0) - ground / u.r * Math.min(.05, Math.max(0, time - (u.t ?? time))); u.t = time;
      for (const w of u.wheels) w.rotation.z = u.roll;
      const acc = u.jam ? -Math.sin(time * .9 + u.ph) : 0; u.body.rotation.z = acc * .012 + noise(time * 2.3 + u.ph) * .008; u.body.rotation.x = noise(time * 1.7 + u.ph * 2) * .012; u.body.position.y = noise(time * 4.1 + u.ph) * .016 + (u.jam ? Math.sin(time * 38 + u.ph) * .0025 : 0);
      u.tail.emissiveIntensity = acc < -.15 ? .85 : .10;
    }
    if (this.rims) { let q = 0; for (const [c, w] of this.wheels) { if (!c.visible) continue; if (w === c.userData.wheels[0]) c.updateMatrix(); w.updateMatrix(); m.multiplyMatrices(c.matrix, w.matrix); for (const r of this.rims) r.setMatrixAt(q, m); q++; } for (const r of this.rims) { r.count = q; r.instanceMatrix.needsUpdate = true; } }
    const n = this.N, P = 2.9; this.rows.forEach((z, r) => { for (let i = 0; i < n; i++) this.dash.setMatrixAt(r * n + i, m.makeTranslation(15 - mod(V * time + i * P, n * P) + go, .003, z)); }); this.dash.instanceMatrix.needsUpdate = true;
  }
}
const Frame = { m: new THREE.Matrix4() }, _fr = new THREE.Frustum(), _sp = new THREE.Sphere(new THREE.Vector3(), 3.6);
