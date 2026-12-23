// Материалдар: мата, тері, шаш, былғары. Бәрі MeshPhysicalMaterial-дан өседі,
// пісірілген көлеңке (AO) мен ұсақ фактура onBeforeCompile арқылы қосылады.
import * as THREE from 'three';
import { LITE } from '../tier.js';

/* Телефонда шу дайын 3D текстурадан алынады (bake.js, noise3): vn — бір рет, fbm — бір рет оқу. Компьютерде бұрынғыша есептеледі. */
const tN = { value: null };
export function setNoise(data) { const t = tN.value = new THREE.Data3DTexture(data, 64, 64, 64); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapNearestFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; }
/** NOISE қолданатын әр шейдерге текстураны жалғайды. */
export const noiseU = (s) => { if (LITE) s.uniforms.tN = tN; return s; };
/** Физикалық материал. Телефонда барқыт пен әлсіз лак алынып тасталады: әр жарық сайын қайта есептелетін ең қымбат бөлігі. */
export function Phys(o) {
  if (LITE) { const { sheen, sheenColor, sheenRoughness, clearcoat: c = 0, clearcoatRoughness: r = .2, ...q } = o; o = c >= 1 ? { ...q, clearcoat: c, clearcoatRoughness: r } : { ...q, roughness: (q.roughness ?? 1) * (1 - c * .45) + r * c * .35 }; }
  return new THREE.MeshPhysicalMaterial(o);
}

const BUMP = /* glsl */`
vec3 bumpN(vec3 n, vec3 vp, float h, float k){
  vec3 sx = dFdx(vp), sy = dFdy(vp); vec3 r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1);
  vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * n - k * g + n * 1e-10); }
`;
export const NOISE = LITE ? /* glsl */`
uniform highp sampler3D tN;
float vn(vec3 p){ vec3 i = floor(p), f = p - i; f = f*f*(3.-2.*f); return texture(tN, (i + f + .5)*.015625).r; }
float fbm(vec3 p){ return texture(tN, p*.125 + .0078125).g; }
` + BUMP : /* glsl */`
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return vn(p)*.5 + vn(p*2.03+7.1)*.25 + vn(p*4.1+3.7)*.125 + vn(p*8.2+1.3)*.0625; }
` + BUMP;

// Әр материалға тән ұсақ фактура (биіктік өрісі)
const DETAIL = {
  cloth: 'float dh = (sin(vBp.x*420.)*sin(vBp.y*420.) * .35 * lod + vn(vBp*34.)*.9 + vn(vBp*90.)*.35); float dk = .0016;',
  linen: 'float dh = (sin(vBp.x*300.)*sin(vBp.y*300.) * .6 * lod + vn(vBp*40.)*.7 + vn(vec3(vBp.x*160., vBp.y*12., vBp.z*160.))*.5*lod); float dk = .0018;',
  skin: 'float dh = vn(vBp*70.)*.5 + vn(vBp*24.)*.8 + vn(vBp*180.)*.25*lod; float dk = .0011;',
  hair: 'float dh = vn(vec3(vBp.x*150., vBp.y*36., vBp.z*150.)); float dk = .0022;',
  leather: 'float dh = vn(vBp*60.) + vn(vBp*140.)*.5; float dk = .0016;',
  gloss: 'float dh = 0.; float dk = 0.;',
  teeth: 'float dh = 0.; float dk = 0.;',
};

/* Күйе. Мата: түгел көмірленеді, бүктеменің ойығы қап-қара, қыры үйкеліп ақшылт қалады, жиегі күйген нандай қоңыр.
   Тері: күйе үстіне жағылған, өң көрініп тұрады; көзін жұмып үлгергендіктен айналасы таза. */
const SOOT = {
  fabric: /* glsl */`
    float n1 = fbm(vBp*3.3 + 5.), n2 = mix(.47, fbm(vBp*13. + 2.), far(26.)*.7 + .3), gr = mix(.5, vn(vBp*85.), far(85.)*.6) + (vn(vBp*190.) - .5)*.4*far(190.);
    float rub = mix(.47, fbm(vec3(vBp.x*30., vBp.y*4.5, vBp.z*30.) + 9.), far(48.)*.75 + .25);                   // тігінен сүртілген жолақтар
    float cv = (vCv - .5)*2., cav = 1. - vAo;
    float s = -.55 + uSoot*(1.66 + SBIAS) + cav*.75 - max(cv, 0.)*.66 + max(-cv, 0.)*.45 + (n1 - .47)*1.05 + (rub - .47)*1.25 + (n2 - .47)*.75;
    s += (gr - .5)*.42*(1. - smoothstep(.7, 1.3, s));                                 // шеті ұнтақталып бітеді
    float thin = smoothstep(.05, .55, s), full = smoothstep(.36, .92, s);
    float dust = smoothstep(.25, 1., uSoot);                                          // таза жер қалмайды: үйкелген қырда да сұр шаң бар
    vec3 base = diffuseColor.rgb, clean = base; base *= mix(vec3(1.), mix(vec3(.46, .39, .33), vec3(.24, .20, .175), clamp(n2*1.3 - .1 + rub*.3, 0., 1.)), dust);
    vec3 scorch = clean * mix(vec3(.60, .44, .31), vec3(.20, .135, .09), dust);       // қызудан қоңырайған мата
    vec3 coal = mix(vec3(.013, .011, .010), vec3(.062, .054, .049), clamp(n2*1.1 + gr*.4 - cav*.9 + rub*.3 - .2, 0., 1.));
    coal = mix(coal, vec3(.066, .043, .030), smoothstep(.46, .70, n1)*.55);           // қоңыр күйік
    coal = mix(coal, clean*.17 + .008, .40);                                          // бояудың өз түсі сәл өтіп тұрады
    vec3 c = mix(base, scorch, thin*.82); c = mix(c, coal, full);
    float ash = smoothstep(.52, .80, gr*.55 + rub*.55 + max(cv, 0.)*.45)*full; c = mix(c, vec3(.20, .182, .166), ash*.55);   // күл қылаңы
    // арасы ағарған жерлер: күйе сүртіліп, матаның өз түсі көрінеді (беттің ~20 пайызы)
    float n3 = fbm(vBp*vec3(5.2, 3.4, 5.2) + 21.); float bare = smoothstep(.452, .560, n3*.62 + rub*.38 + max(cv, 0.)*.16 - cav*.30 + (gr - .5)*.09)*dust;
    c = mix(c, clean*mix(vec3(.50, .435, .375), vec3(.74, .68, .61), clamp(n2*1.6 - .35, 0., 1.)), bare*.80);
    sootK = full*(1. - bare*.5); sootH = (n2*1.4 + gr*.5)*full*(1. - bare*.6); diffuseColor.rgb = c;`,
  skin: /* glsl */`
    vec3 q = vBp; float n1 = fbm(q*6.5 + 1.7 + uEye.w*37.), gr = .5 + (vn(q*120.) - .5)*.6*far(120.) + (vn(q*260.) - .5)*.4*far(260.);
    vec3 w = q + (vec3(fbm(q*5.), fbm(q*5. + 4.), fbm(q*5. + 8.)) - .47)*.10;
    float st1 = fbm(vec3(w.x*9. + w.y*5., w.y*30. - w.x*13., w.z*9.));                // саусақпен жағылған іздер
    float st2 = fbm(vec3(w.x*28. - w.y*12., w.y*8. + w.x*4., w.z*10.) + 6.);
    float cav = 1. - vAo, cv = (vCv - .5)*2.;
    float s = -.40 + uSoot*1.02 + cav*.70 + (n1 - .47)*1.5 + (st1 - .47)*1.35 + (st2 - .47)*.8 - max(cv, 0.)*.30;
    float dl = length((q - vec3(uEye.x*sign(q.x), uEye.yz))*vec3(1., 1.1, .7))/uEye.w;
    float gog = (1. - smoothstep(1.30, 2.05, dl + (n1 - .47)*.9));                             // жұмулы көздің таза ізі
    s -= gog*1.5*step(.001, uEye.w - .0005);
    s -= .62*exp(-dot((q - uMo)*vec3(9., 11., 7.), (q - uMo)*vec3(9., 11., 7.)));
    s += (gr - .5)*.30;
    float veil = smoothstep(-.25, .75, s), full = smoothstep(.42, .95, s);
    vec3 base = diffuseColor.rgb, c = mix(base, base*vec3(.50, .40, .34), veil*.80);
    c = mix(c, mix(vec3(.030, .023, .019), base*.13, .4), full*.86);
    sootK = max(full, veil*.5); sootH = gr*full*.6; diffuseColor.rgb = c;`,
  hair: /* glsl */`
    float gr = vn(vBp*140.), n = fbm(vBp*9.); float cv = (vCv - .5)*2.; float s = uSoot*smoothstep(.38, .70, n + max(cv,0.)*.35 + gr*.15);
    diffuseColor.rgb = mix(diffuseColor.rgb*(1. - .35*uSoot), vec3(.17, .155, .145), s*.42); sootK = uSoot*.8; sootH = gr*s*.5;`,
  leather: /* glsl */`
    float n = fbm(vBp*9.), gr = vn(vBp*120.); float s = uSoot*smoothstep(.30, .62, n + (1. - vAo)*.4 + gr*.12); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.028, .025, .023), s*.85); sootK = s; sootH = gr*s;`,
};
const SOOTY = { cloth: SOOT.fabric.replace('SBIAS', '0.'), linen: SOOT.fabric.replace('SBIAS', '-.13'), skin: SOOT.skin, hair: SOOT.hair, leather: SOOT.leather, gloss: SOOT.leather, teeth: '' };

// барқыт түктің жиектегі ақшыл жарқылы (sheen орнына, телефонда)
const FUZZ = { cloth: '.30, .285, .265', linen: '.30, .17, .13', skin: '.34, .16, .11', hair: '.13, .095, .08' };

export function patchChef(m, kind) {
  m.userData.uSoot = { value: 0 }; m.userData.uEye = { value: new THREE.Vector4(0, 0, 0, 0) }; m.userData.uMo = { value: new THREE.Vector3(0, -9, 0) };
  m.onBeforeCompile = (s) => {
    noiseU(s); s.uniforms.uSoot = m.userData.uSoot; s.uniforms.uEye = m.userData.uEye; s.uniforms.uMo = m.userData.uMo;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aAc; varying float vAo, vCv; varying vec3 vBp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo = aAc.x; vCv = aAc.y; vBp = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAo, vCv; varying vec3 vBp; uniform float uSoot; uniform vec4 uEye; uniform vec3 uMo; float sootK = 0., sootH = 0., pxS = 0.;\n' + NOISE + 'float far(float f){ return 1. - smoothstep(.28, .85, f*pxS); }\n')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${SOOTY[kind] ? `if (uSoot > .001) { pxS = max(length(dFdx(vBp)), length(dFdy(vBp))); ${SOOTY[kind]} }` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .97, sootK);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float fw = max(length(dFdx(vBp)), length(dFdy(vBp))); float lod = 1. - smoothstep(.0022, .006, fw);
          ${DETAIL[kind]}
          normal = bumpN(normal, -vViewPosition, dh * dk + sootH * .0045 * lod, 1.); }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_SHEEN
          material.sheenColor *= 1. - sootK * .88;
        #endif
        #ifdef USE_CLEARCOAT
          material.clearcoat *= 1. - sootK;
        #endif
        material.specularColor *= 1. - sootK * .55;`)
      .replace('#include <aomap_fragment>', `
        { vec3 ao = pow(vec3(vAo), vec3(.95, 1.12, 1.22));
          reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= vAo * vAo;
          reflectedLight.directDiffuse *= mix(vec3(1.), ao, .45);
          ${LITE && FUZZ[kind] ? `float fz = 1. - saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectDiffuse += vec3(${FUZZ[kind]})*fz*fz*fz*iblIrradiance*ao*(1. - sootK*.88);` : ''} }`);
  };
  m.customProgramCacheKey = () => 'chef-' + kind;
  return m;
}

export function chefMaterials() {
  const P = (o) => Phys({ vertexColors: true, metalness: 0, ...o });
  return {
    cloth: patchChef(P({ roughness: .86, sheen: .5, sheenRoughness: .6, sheenColor: new THREE.Color('#fff4e6') }), 'cloth'),
    linen: patchChef(P({ roughness: .8, sheen: .55, sheenRoughness: .5, sheenColor: new THREE.Color('#ffb59a') }), 'linen'),
    skin: patchChef(P({ roughness: .52, sheen: .7, sheenRoughness: .42, sheenColor: new THREE.Color('#ff7a55'), specularIntensity: .7 }), 'skin'),
    hair: patchChef(P({ roughness: .5, sheen: .4, sheenRoughness: .35, sheenColor: new THREE.Color('#8a6a5a') }), 'hair'),
    leather: patchChef(P({ roughness: .42, clearcoat: .35, clearcoatRoughness: .35 }), 'leather'),
    teeth: patchChef(P({ roughness: .42, clearcoat: .35, clearcoatRoughness: .3, envMapIntensity: 1.1 }), 'teeth'),
    gloss: patchChef(P({ roughness: .28, clearcoat: .8, clearcoatRoughness: .15 }), 'gloss'),
  };
}

// Көз алмасы: полюсі алға қараған шар, текстурасы радиал
export function eyeTexture(iris) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d'), I = new THREE.Color(iris);
  const px = (k) => k * 512;   // k: 0 — полюс (қарашық), 1 — артқы жақ
  g.fillStyle = '#fbf7f0'; g.fillRect(0, 0, 256, 512);
  const vg = g.createLinearGradient(0, px(.20), 0, px(.5));
  vg.addColorStop(0, 'rgba(255,255,255,0)'); vg.addColorStop(1, 'rgba(214,150,128,.55)');
  g.fillStyle = vg; g.fillRect(0, px(.2), 256, 400);
  const ig = g.createLinearGradient(0, px(.085), 0, px(.185));
  const st = (l) => '#' + I.clone().offsetHSL(0, .04, l).getHexString();
  ig.addColorStop(0, st(.0)); ig.addColorStop(.55, st(.13)); ig.addColorStop(.88, st(-.02)); ig.addColorStop(1, st(-.17));
  g.fillStyle = ig; g.fillRect(0, 0, 256, px(.182));
  for (let i = 0; i < 150; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,220,170,.10)' : 'rgba(20,8,4,.14)';
    g.fillRect(Math.random() * 256, px(.095 + Math.random() * .02), 1 + Math.random() * 2, px(.03 + Math.random() * .045));
  }
  g.fillStyle = '#0c0807'; g.fillRect(0, 0, 256, px(.094));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Қабақтың көзге түсіретін көлеңкесі: ақ көз «пластмасса» болып көрінбейді
export function eyeShade(m, r) {
  const u = m.userData.u = { uA: { value: new THREE.Vector2(-.44, .62) }, uR: { value: new THREE.Vector2() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE; uniform vec2 uR;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 p = position / ${r.toFixed(4)}; float c = cos(uR.x), s = sin(uR.x); p = vec3(p.x, p.y*c - p.z*s, p.y*s + p.z*c); c = cos(uR.y); s = sin(uR.y); vE = vec3(p.x*c + p.z*s, p.y, -p.x*s + p.z*c); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vE; uniform vec2 uA; float eyeSh;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float du = vE.y*cos(uA.x) + vE.z*sin(uA.x), dl = -(vE.y*cos(uA.y) + vE.z*sin(uA.y));
        eyeSh = 1. - .62*smoothstep(-.46, .02, du) - .30*smoothstep(-.20, .02, dl) - .22*smoothstep(.55, .95, abs(vE.x));
        diffuseColor.rgb *= mix(vec3(.52,.36,.32), vec3(1.), clamp(eyeSh, 0., 1.));`);
  };
  m.customProgramCacheKey = () => 'eye' + r.toFixed(4);
  return m;
}
