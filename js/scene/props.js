// Реквизит: шөміш, ағып тұрған соус, от, ұшқын, қорап, «серф» қалақша.
import * as THREE from 'three';
import { NOISE } from './materials.js';
import { rng, sst } from './pizza.js';

const L2 = (a) => a.map((p) => new THREE.Vector2(...p));
const sauceMat = () => new THREE.MeshPhysicalMaterial({ color: '#c01f0c', roughness: .22, clearcoat: 1, clearcoatRoughness: .12 });

export function ladle() {
  const g = new THREE.Group();
  const steel = new THREE.MeshPhysicalMaterial({ color: '#d9d8d6', metalness: 1, roughness: .20, side: THREE.DoubleSide });
  const prof = []; for (let i = 0; i <= 22; i++) { const a = i / 22 * Math.PI * .5; prof.push([Math.sin(a) * .92, -Math.cos(a) * .70]); }
  prof.push([.955, .03], [.965, .055], [.935, .055]);
  for (let i = 22; i >= 0; i--) { const a = i / 22 * Math.PI * .5; prof.push([Math.sin(a) * .89, -Math.cos(a) * .665]); }
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(L2(prof), 56), steel);
  const c = new THREE.CatmullRomCurve3([[.86, -.02, 0], [1.02, .45, 0], [1.25, 1.5, 0], [1.6, 3.2, 0], [1.95, 4.9, 0], [2.18, 5.35, 0], [2.42, 5.2, 0], [2.38, 4.9, 0]].map((p) => new THREE.Vector3(...p)));
  const h = new THREE.Mesh(new THREE.TubeGeometry(c, 60, .075, 14), steel); h.scale.z = 1.7;
  const fill = new THREE.Mesh(new THREE.CircleGeometry(.84, 40).rotateX(-Math.PI / 2), sauceMat()); fill.position.y = -.10; fill.name = 'fill';
  [bowl, h, fill].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });
  g.userData.fill = fill; return g;
}

/** Соус ағыны: жоғарыдан төмен қарай жіңішкеріп, сәл толқиды. */
export function stream() {
  const geo = new THREE.CylinderGeometry(.15, .085, 1, 18, 40, false); geo.translate(0, -.5, 0);
  const m = sauceMat(), U = { uT: { value: 0 } };
  m.onBeforeCompile = (s) => { s.uniforms.uT = U.uT; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float k = -position.y; transformed.x += sin(k*7. - uT*9.)*.022*k + .30*exp(-k*22.); transformed.z += cos(k*6. - uT*8.)*.018*k; transformed.xz *= 1. + .14*sin(k*15. - uT*16.); transformed.xz *= 1. + .9*smoothstep(.93,1.,k); }`); };
  const o = new THREE.Mesh(geo, m); o.castShadow = true; o.userData.U = U; return o;
}

/* ── от ── */
export function fire(count = 46, radius = 3.45) {
  const g = new THREE.Group(), U = { uT: { value: 0 }, uK: { value: 0 } }, rand = rng(5);
  const geo = new THREE.PlaneGeometry(1, 1, 1, 1); geo.translate(0, .5, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    side: THREE.DoubleSide, uniforms: U,
    vertexShader: `attribute float aS; varying vec2 vUv; varying float vS; void main(){ vUv = uv; vS = aS; vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
      float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz); mv.xy += vec2(position.x*sx, position.y*sy); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vUv; varying float vS; uniform float uT, uK; ${NOISE}
      void main(){ vec2 p = vec2(vUv.x*2.-1., vUv.y); float t = uT*1.25 + vS*17.;
        float n = fbm(vec3(p.x*1.7 + vS*31., p.y*2.1 - t*1.55, t*.35)); float n2 = fbm(vec3(p.x*4. + vS*7., p.y*4.4 - t*2.6, t*.6));
        float bend = (n-.45)*1.7*p.y; float w = mix(.78,.05, pow(p.y,.7)); float s = 1. - abs(p.x + bend)/w;
        float f = smoothstep(0.,1.05,s) * smoothstep(1.02,.10, p.y + (n2-.45)*1.15) * mix(.55,1.35,n2); f *= smoothstep(0.,.42,p.y) * (1.-smoothstep(.5,1.,abs(p.x))); f = f*uK*.70;
        vec3 c = vec3(.72,.085,.006)*smoothstep(.02,.45,f) + vec3(.60,.27,.012)*smoothstep(.26,.75,f) + vec3(.45,.42,.16)*smoothstep(.62,1.05,f);
        gl_FragColor = vec4(c*smoothstep(0.,.12,f), 0.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count), seeds = new Float32Array(count), m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2 + rand() * .2, back = Math.sin(a) < .05, r = radius + rand() * .35;
    const h = back ? 2.7 + rand() * 2.0 : 1.1 + rand() * .8; seeds[i] = rand();
    m.compose(new THREE.Vector3(Math.cos(a) * r, back ? -.3 : -.55, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(back ? 2.6 + rand() * .9 : 2.3 + rand() * .6, h, 1)); mesh.setMatrixAt(i, m);
  }
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(seeds, 1)); mesh.frustumCulled = false; mesh.renderOrder = 5; g.add(mesh);

  // ұшқындар
  const N = 130, pos = new Float32Array(N * 3), sd = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = rand() * 6.283, r = 1 + rand() * 3; pos.set([Math.cos(a) * r, rand() * 6, Math.sin(a) * r], i * 3); sd[i] = rand(); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aS', new THREE.BufferAttribute(sd, 1));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: mat.blending, blendEquation: mat.blendEquation, blendSrc: mat.blendSrc, blendDst: mat.blendDst, uniforms: U,
    vertexShader: `attribute float aS; uniform float uT; varying float vA; void main(){ vec3 p = position; float y = mod(p.y + uT*(1.1+aS*1.6), 6.); p.y = y; p.x += sin(uT*1.7+aS*40.)*.35*y*.4; p.z += cos(uT*1.3+aS*30.)*.2;
      vA = smoothstep(0.,.5,y)*smoothstep(6.,2.5,y); vec4 mv = modelViewMatrix*vec4(p,1.); gl_PointSize = (2.+aS*5.)*(22./-mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; uniform float uK; void main(){ float d = length(gl_PointCoord-.5); float a = smoothstep(.5,.05,d)*vA*uK; gl_FragColor = vec4(vec3(1.,.42,.08)*a, 0.); }` });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; g.add(pts); g.userData.U = U; return g;
}

/* ── қорап ── */
export function pizzaBox(logoFont) {
  const S = 7.5, H = .92, T = .05, g = new THREE.Group();
  const white = new THREE.MeshPhysicalMaterial({ color: '#f7f3ec', roughness: .72 }), kraft = new THREE.MeshPhysicalMaterial({ color: '#cfa679', roughness: .85 });
  const print = (draw, w = 1024, h = 1024) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshPhysicalMaterial({ map: t, roughness: .62 }); };
  const red = '#d3231a';
  const lidM = print((c, w, h) => {
    c.fillStyle = '#f9f5ee'; c.fillRect(0, 0, w, h); c.strokeStyle = red; c.lineWidth = 10; c.strokeRect(44, 44, w - 88, h - 88); c.lineWidth = 3; c.strokeRect(64, 64, w - 128, h - 128);
    c.fillStyle = red; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.save(); c.translate(w / 2, h * .47); c.rotate(-.10); c.font = `300px ${logoFont}`; c.fillText('Qamyr', 0, 0); c.restore();
    c.font = '600 44px "Golos Text", sans-serif'; c.fillText('Абайлаңыз, ішінде ыстық бақыт', w / 2, h * .76);
  });
  // қақпақтың іші: ашылғанда көрермен оқиды
  const inside = print((c, w, h) => {
    c.fillStyle = '#d3a97b'; c.fillRect(0, 0, w, h); const r = rng(4); for (let i = 0; i < 5200; i++) { c.fillStyle = r() < .5 ? 'rgba(120,78,40,.07)' : 'rgba(255,236,205,.09)'; c.fillRect(r() * w, r() * h, 2 + r() * 16, 1.4); }
    c.fillStyle = red; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(w / 2, h * .33); c.rotate(-.07);
    c.font = 'italic 800 218px Piazzolla, serif'; c.fillText('Ас', 0, -92); c.fillText('болсын!', 0, 92); c.restore();
  });
  const side = print((c, w, h) => { c.fillStyle = '#f9f5ee'; c.fillRect(0, 0, w, h); c.fillStyle = red; const n = 24, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) c.fillRect(i * s, h - s * (j + 1), s, s); }, 1024, 126);
  const add = (par, w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
  add(g, S, T, S, 0, T / 2, 0, kraft);
  add(g, S, H, T, 0, H / 2, S / 2, [kraft, kraft, kraft, kraft, side, kraft]);
  add(g, S, H, T, 0, H / 2, -S / 2, [kraft, kraft, kraft, kraft, kraft, white]);
  add(g, T, H, S, S / 2, H / 2, 0, [side, kraft, kraft, kraft, kraft, kraft]);
  add(g, T, H, S, -S / 2, H / 2, 0, [kraft, side, kraft, kraft, kraft, kraft]);
  const lid = new THREE.Group(); lid.position.set(0, H + .01, -S / 2 - T); g.add(lid);
  const top = add(lid, S + .16, T, S + .16, 0, T / 2, S / 2 + T, [kraft, kraft, lidM, kraft, kraft, kraft]);
  add(lid, S + .16, .5, T, 0, -.22, S + .16, [kraft, kraft, kraft, kraft, white, kraft]);
  add(lid, T, .5, S, S / 2 + .08, -.22, S / 2 + .05, [white, kraft, kraft, kraft, kraft, kraft]);
  add(lid, T, .5, S, -S / 2 - .08, -.22, S / 2 + .05, [kraft, white, kraft, kraft, kraft, kraft]);
  g.userData = { lid, S, note: (on) => { top.material[3] = on ? inside : kraft; } }; return g; // note: қақпақ ішіндегі жазу тек финалда көрінеді
}

/** Тоқаштың серфі — ағаш қалақша. */
export function board() {
  const s = new THREE.Shape(); s.moveTo(-.62, 0); s.bezierCurveTo(-.62, .30, .1, .36, .55, .20); s.bezierCurveTo(.75, .10, .75, -.10, .55, -.20); s.bezierCurveTo(.1, -.36, -.62, -.30, -.62, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .03, bevelThickness: .025, bevelSegments: 4, curveSegments: 24 }); geo.rotateX(-Math.PI / 2);
  const m = new THREE.MeshPhysicalMaterial({ color: '#c98a4b', roughness: .5, clearcoat: .3 });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vD;' + NOISE).replace('#include <color_fragment>', 'float g = fbm(vec3(vD.x*2., vD.y*8., vD.z*22.)); diffuseColor.rgb *= mix(.55, 1.25, g);'); };
  const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; const g = new THREE.Group(); g.add(o); return g;
}

/** Ұн шаңы: жұмсақ спрайттар. k — өмірі 0..1 */
export function puffs(n = 40, color = '#e6d3b0') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), rand = rng(9);
  for (let i = 0; i < 26; i++) { const a = rand() * 6.283, r = rand() * 30, px = 64 + Math.cos(a) * r, py = 64 + Math.sin(a) * r, q = 14 + rand() * 20, g = x.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const map = new THREE.CanvasTexture(c), g = new THREE.Group();
  const it = Array.from({ length: n }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, rotation: rand() * 6.28 })); g.add(s); return { s, a: i / n * 6.283 + rand() * .4, r: .55 + rand() * .75, k: .7 + rand() * 1.1, h: rand() ** 2, w: rand() - .5 }; });
  g.userData.set = (k, spread = 3, cx = 0, cz = 0) => { g.visible = k > 0 && k < 1; if (!g.visible) return; const e = 1 - (1 - k) ** 3;
    for (const p of it) { const R = 1.1 + e * spread * p.r; p.s.position.set(cx + Math.cos(p.a) * R, .22 + e * p.h * 1.5, cz + Math.sin(p.a) * R * .8); p.s.scale.setScalar(p.k * (.35 + e * 1.15)); p.s.material.opacity = .8 * sst(0, .1, k) * (1 - sst(.25, 1, k)); p.s.material.rotation += p.w * .01; } };
  g.visible = false; return g;
}

/** Қалпақтан шығатын жіңішке түтін. set(нүкте, күші, уақыт) */
export function smoke(seed = 0, color = [.33, .315, .305], w = .95, h = 1.7) {
  const geo = new THREE.PlaneGeometry(w, h, 1, 1); geo.translate(0, h / 2, 0);
  const U = { uT: { value: 0 }, uK: { value: 0 }, uS: { value: seed } };
  const o = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(0.,0.,0.,1.); mv.xy += position.xy*length(modelMatrix[0].xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: `varying vec2 vUv; uniform float uT, uK, uS; ${NOISE}
      void main(){ float y = vUv.y, t = uT + uS*9.; float a = 0.;
        for (int i = 0; i < 2; i++) { float f = float(i); float c = .5 + f*.05 + (sin(y*(4.2 + f*2.1) - t*(1.4 + f*.5) + f*1.1 + uS*5.)*(.13 - f*.03) + sin(y*9.7 - t*2.2 + f*4.)*.045 + (vn(vec3(y*2.6 - t*.8, uS*20., f*7.)) - .5)*.34)*smoothstep(.0,.6,y);
          float w = mix(.020, .115, y); float d = abs(vUv.x - c)/w; a += exp(-d*d*1.6)*mix(.95, .30, y)*(1. - f*.55*smoothstep(.1,.5,y))*(.55 + .7*vn(vec3(y*7. - t*1.8, f*5., uS*9.))); }
        a *= smoothstep(0., .07, y)*(1. - smoothstep(.40, 1., y))*uK; gl_FragColor = vec4(vec3(${color.map((x) => x.toFixed(3)).join(', ')}), clamp(a*.62, 0., .7)); }` }));
  o.frustumCulled = false; o.renderOrder = 4; o.visible = false;
  o.userData.set = (p, k, t, s = 1) => { o.visible = k > .02; if (!o.visible) return; o.position.copy(p); o.scale.setScalar(s); U.uK.value = k; U.uT.value = t; };
  return o;
}
