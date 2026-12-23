// three.js-тің жарық шейдерлеріне түзету. Сурет өзгермейді, артық есеп қана алынады; телефонда көлеңке мен қоршаған жарық арзан жолмен есептеледі.
import * as THREE from 'three';
import { LITE } from '../tier.js';
const C = THREE.ShaderChunk, swap = (k, a, b) => { if (!C[k].includes(a)) return console.warn('[qamyr] шейдер бөлігі табылмады:', k); C[k] = C[k].replace(a, b); };

/** Қоршаған жарықтың диффуз бөлігі: 9 коэффициентті сфералық гармоника. boxes — [w, h, x, y, z, түсі, күші]. */
function envSH(sky, boxes) {
  const v = (a) => new THREE.Vector3(...a), B = boxes.map(([w, h, x, y, z, c, k]) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.lookAt(0, 0, 0); o.updateMatrix(); return { p: o.position.clone(), m: o.matrix.clone().invert(), n: o.position.clone().normalize(), w: w / 2, h: h / 2, c: new THREE.Color(c).multiplyScalar(k) }; });
  const sh = new THREE.SphericalHarmonics3(), N = 9000, basis = [], d = v([0, 0, 0]), q = v([0, 0, 0]);
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963; d.set(Math.cos(a) * r, y, Math.sin(a) * r); let c = sky(y), near = 1e9;
    for (const b of B) { const k = d.dot(b.n); if (k <= .02) continue; const t = b.p.length() / k; if (t > near) continue; q.copy(d).multiplyScalar(t).applyMatrix4(b.m); if (Math.abs(q.x) < b.w && Math.abs(q.y) < b.h) { near = t; c = [b.c.r, b.c.g, b.c.b]; } }
    THREE.SphericalHarmonics3.getBasisAt(d, basis); for (let k = 0; k < 9; k++) { sh.coefficients[k].x += c[0] * basis[k]; sh.coefficients[k].y += c[1] * basis[k]; sh.coefficients[k].z += c[2] * basis[k]; }
  }
  return sh.scale(4 * Math.PI / N).coefficients;
}

export function patchChunks(sky, boxes) {
  if (C.qamyr) return; C.qamyr = '1';
  // сөніп тұрған шам (от сахнасынан басқа жерде) пиксельге есептелмейді
  swap('lights_fragment_begin', `		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );`, `		if ( directLight.visible ) { RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }`);
  if (!LITE) return;
  const s = envSH(sky, boxes).map((c) => `vec3(${[c.x, c.y, c.z].map((x) => x.toFixed(5)).join(',')})`);
  // PI-ге бөлінген косинус ядросы: 1, 2/3, 1/4
  swap('envmap_physical_pars_fragment', 'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );\n\t\t\treturn PI * envMapColor.rgb * envMapIntensity;',
    `vec3 n = worldNormal; vec3 e = ${s[0]}*.282095 + .666667*.488603*(${s[1]}*n.y + ${s[2]}*n.z + ${s[3]}*n.x) + .25*(1.092548*(${s[4]}*n.x*n.y + ${s[5]}*n.y*n.z + ${s[7]}*n.x*n.z) + ${s[6]}*(.946175*n.z*n.z - .315392) + ${s[8]}*.546274*(n.x*n.x - n.y*n.y));\n\t\t\treturn PI * max( e, vec3( 0. ) ) * envMapIntensity;`);
  // шағылысу: екі деңгейдің орнына ең жақын біреуі оқылады
  swap('cube_uv_reflection_fragment', 'float mipF = fract( mip );', 'float mipF = 0.0; mip = floor( mip + .5 );');
  // көлеңке: 16 оқудың орнына 4, жиегі билинейлік тегістеледі
  const a = C.shadowmap_pars_fragment.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), b = C.shadowmap_pars_fragment.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
  if (a > 0 && b > a) C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
			vec2 q = shadowCoord.xy * shadowMapSize - .5, f = fract( q ), t = 1. / shadowMapSize; vec2 o = ( floor( q ) + .5 ) * t; f = smoothstep( .0, 1., f );
			shadow = mix( mix( texture2DCompare( shadowMap, o, shadowCoord.z ), texture2DCompare( shadowMap, o + vec2( t.x, 0. ), shadowCoord.z ), f.x ), mix( texture2DCompare( shadowMap, o + vec2( 0., t.y ), shadowCoord.z ), texture2DCompare( shadowMap, o + t, shadowCoord.z ), f.x ), f.y );
		` + C.shadowmap_pars_fragment.slice(b);
}
