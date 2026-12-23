// Мәзірдегі топпингтер: әр пиццаның өз жиынтығы.
import * as THREE from 'three';
import { Phys } from './materials.js';
import { LITE } from '../tier.js';
import { Rain, item, scatter, rng, layCup, pepperoniGeometry, pepperoniMaterial, chunkGeometry, leafGeometry, leafMaterial, shredGeometry } from './pizza.js';

const L2 = (a) => a.map((p) => new THREE.Vector2(...p));
const phys = (o) => Phys({ roughness: .5, envMapIntensity: .6, ...o });

const LIB = (U) => ({
  pep: () => [pepperoniGeometry(), pepperoniMaterial(U)],
  qazy: () => [new THREE.LatheGeometry(L2([[0, 0], [.40, 0], [.45, .015], [.465, .04], [.45, .068], [.40, .078], [0, .074]]), 44),
    layCup(U, phys({ roughness: .46, clearcoat: .3 }), `float pr = length(vD.xz); float a = vI*20.; vec2 q = mat2(cos(a),-sin(a),sin(a),cos(a))*vD.xz;
      float n = fbm(vec3(q*7., vI*9.)); vec3 meat = mix(vec3(.30,.030,.018), vec3(.16,.012,.010), n*1.3);
      float fat = smoothstep(.0,.035, q.x + q.y*q.y*.9 - .25 + (n-.45)*.34); float mar = smoothstep(.585,.65, fbm(vec3(q.x*11., q.y*17., vI*3.+2.))) * (1. - smoothstep(.30, .44,pr));
      vec3 c = mix(meat, vec3(.86,.70,.48), max(fat*.96, mar*.7)); c = mix(c, vec3(.34,.12,.05), smoothstep(.41,.46,pr)*.8); diffuseColor.rgb = c;`, '(vn(vD*22.+vI*4.)*.7)*.012', .10)],
  onion: () => [new THREE.TorusGeometry(.27, .024, LITE ? 5 : 8, LITE ? 28 : 44).rotateX(Math.PI / 2).scale(1, 1.35, 1), layCup(U, phys({ roughness: .3, clearcoat: .5 }), 'diffuseColor.rgb = mix(vec3(.78,.55,.66), vec3(.36,.03,.17), smoothstep(-.010,.022,vD.y));', '0.')],
  olive: () => [new THREE.TorusGeometry(.105, .055, LITE ? 8 : 12, LITE ? 18 : 28).rotateX(Math.PI / 2), phys({ color: '#1c1820', roughness: .24, clearcoat: .6 })],
  mush: () => {
    const s = new THREE.Shape(); s.moveTo(-.07, -.26); s.quadraticCurveTo(-.085, -.10, -.075, .0); s.lineTo(-.24, -.02); s.bezierCurveTo(-.33, .02, -.24, .27, 0, .28); s.bezierCurveTo(.24, .27, .33, .02, .24, -.02); s.lineTo(.075, 0); s.quadraticCurveTo(.085, -.10, .07, -.26); s.quadraticCurveTo(0, -.29, -.07, -.26);
    const g = new THREE.ExtrudeGeometry(s, { depth: .035, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: LITE ? 1 : 3, curveSegments: LITE ? 7 : 14 }); g.rotateX(-Math.PI / 2); g.scale(1.15, 1, 1.15);
    return [g, layCup(U, phys({ roughness: .62 }), 'float z = -vD.z; float cap = smoothstep(.12,.30, length(vec2(vD.x, z+.02))); vec3 c = mix(vec3(.82,.68,.46), vec3(.42,.22,.09), cap*step(-.03,z)); c = mix(c, vec3(.30,.14,.05), (1. - smoothstep(.0, .03,abs(z-.035)))*(1. - smoothstep(.05, .24,abs(vD.x)))*.7); c *= .82+.4*fbm(vD*9.+vI*7.); diffuseColor.rgb = c;', 'vn(vD*26.)*.010')];
  },
  strip: () => { const c = new THREE.CatmullRomCurve3([[-.30, 0, .10], [-.14, .01, -.02], [.05, .012, -.06], [.24, 0, .03], [.33, 0, .13]].map((p) => new THREE.Vector3(...p))); const g = new THREE.TubeGeometry(c, LITE ? 14 : 24, .045, LITE ? 6 : 8, false); g.scale(1, .8, 1); return [g, phys({ color: '#fff', roughness: .28, clearcoat: .6 })]; },
  tomato: () => [new THREE.LatheGeometry(L2([[0, -.10], [.10, -.09], [.185, -.03], [.215, .05], [.205, .082], [.18, .09], [0, .085]]), 32), layCup(U, phys({ roughness: .24, clearcoat: .7 }), `float r = length(vD.xz), a = atan(vD.x, vD.z + 1e-5); vec3 c = vec3(.62,.035,.014); if (vD.y > .078) { float sg = abs(sin(a*2.+vI*9.)); c = mix(vec3(.80,.16,.06), vec3(.58,.045,.02), smoothstep(.12,.17,r)); float pk = smoothstep(.45,.75,sg)*smoothstep(.045,.07,r)*(1. - smoothstep(.13, .155,r)); c = mix(c, vec3(.50,.06,.015), pk); float sd = smoothstep(.72,.8, vn(vec3(vD.xz*52., vI*9.)))*pk; c = mix(c, vec3(.92,.70,.32), sd); } diffuseColor.rgb = c;`, '0.')],
  leaf: () => [leafGeometry(.82, .66, .45), leafMaterial()],
  herb: () => [leafGeometry(.30, .55, .3), leafMaterial()],
  blue: () => [chunkGeometry(3, .17), layCup(U, phys({ roughness: .6 }), 'float n = fbm(vD*17. + vI*20.); diffuseColor.rgb = mix(vec3(.90,.86,.74), vec3(.10,.17,.24), smoothstep(.50,.60,n)*.85);', 'vn(vD*30.)*.012')],
  parm: () => { const g = shredGeometry(); g.scale(1.7, 1, 2.6); return [g, phys({ color: '#f0cf7c', roughness: .6 })]; },
});

// [түрі, саны, ең аз қашықтық, радиус, өлшем, көтерілу, еңіс]
export const SETS = {
  margarita: { sauce: 1, seed: 3, parts: [['leaf', 6, 1.05, 1.95, 1.08, .14, .34]] },
  pepperoni: { sauce: 1, seed: 7, parts: [['pep', 16, .84, 2.28, 1, .07, .1]] },
  qazy: { sauce: 1, seed: 12, parts: [['qazy', 11, 1.0, 2.15, 1, .07, .1], ['onion', 15, .55, 2.3, 1, .10, .3], ['herb', 16, .35, 2.35, 1, .16, .6]] },
  cheese: { sauce: 0, full: 1, seed: 21, parts: [['blue', 17, .62, 2.2, 1.1, .06, .3], ['parm', 60, .15, 2.3, 1, .11, .35]] },
  mushroom: { sauce: 1, seed: 33, parts: [['mush', 21, .70, 2.25, 1, .08, .22], ['herb', 22, .34, 2.35, 1.1, .13, .6]] },
  garden: { sauce: 1, seed: 45, parts: [['strip', 19, .55, 2.25, 1, .10, .2], ['tomato', 9, .95, 2.15, 1, .14, .12], ['olive', 15, .50, 2.3, 1, .10, .25], ['onion', 7, .8, 2.2, .85, .12, .3]] },
};

export function buildSet(id, U) {
  const S = SETS[id], rand = rng(S.seed), lib = LIB(U), g = new THREE.Group(), rains = [];
  const taken = [];
  for (const [type, n, minD, rMax, scale, y, tilt] of S.parts) {
    const pts = scatter(rand, n * 3, rMax, minD * .72).filter(([x, z]) => taken.every((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 > (q[2] * .5 + minD * .22) ** 2)).slice(0, n);
    pts.forEach(([x, z]) => { if (minD > .6) taken.push([x, z, minD]); });
    const [geo, mat] = lib[type]();
    const R = new Rain(geo, mat, pts.map(([x, z], i) => item(rand, x, z, { y, s: scale * (.88 + rand() * .24), tilt, d: i / pts.length, spin: 9, drift: 3 })), { spread: .6, H: 8 });
    if (type === 'strip') { const pal = ['#d62a16', '#f0a51c', '#3f8f2a']; pts.forEach((_, i) => R.mesh.setColorAt(i, new THREE.Color(pal[i % 3]))); }
    rains.push(R); g.add(R.mesh);
  }
  return { g, rains, set: (p, gone) => rains.forEach((r) => r.set(p, gone)) };
}
