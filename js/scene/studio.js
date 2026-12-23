// Студия: рендерер, ақ фон-цикллорама жарығы, көлеңке түсетін еден.
import * as THREE from 'three';
import { patchChunks } from './chunks.js';
import { LITE } from '../tier.js';

// софтбокстар: [ені, биіктігі, x, y, z, түсі, күші]
const BOXES = [[12, 8, -9, 11, 9, '#fff6ea', 5.2], [7, 14, 15, 5, 3, '#eef4ff', 2.4], [16, 5, 0, 9, -14, '#ffffff', 1.7]];
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const sky = (y) => lerp(lerp([.62, .58, .55], [.50, .52, .56], sst(-.2, .6, y)), [.86, .82, .78], 1 - sst(-.7, -.05, y)); // төмендегі шейдердің көшірмесі

/** wait — есеп бөліктерінің арасында браузерге тыныс беретін функция. */
export async function createStudio(canvas, wait = () => {}) {
  patchChunks(sky, BOXES);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(LITE ? Math.min(devicePixelRatio, 2) : Math.min(Math.max(devicePixelRatio, 1.5), 2)); // әрі қарай governor.js реттейді
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = LITE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.setClearColor(0xffffff, 0);

  renderer.autoClear = false; await wait();

  // Қоршаған жарық: үлкен софтбокстар, жылы еден шағылысы
  const env = new THREE.Scene();
  const box = (w, h, x, y, z, c, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  env.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 vP; void main(){ float y = vP.y; vec3 c = mix(vec3(.62,.58,.55), vec3(.50,.52,.56), smoothstep(-.2,.6,y)); c = mix(c, vec3(.86,.82,.78), 1. - smoothstep(-.7,-.05,y)); gl_FragColor = vec4(c,1.); }',
  })));
  for (const b of BOXES) box(...b);
  const pm = new THREE.PMREMGenerator(renderer);
  await renderer.compileAsync(env, new THREE.PerspectiveCamera()); const envTex = pm.fromScene(env, .035).texture; pm.dispose(); await wait();

  // Әр сахнада жарық саны бірдей: шейдерлер бір-ақ рет құрастырылады, от жанғанда бет қатып қалмайды.
  const makeScene = ({ floor: hasFloor = true, size = 6.5, map = 2048 } = {}) => {
    const scene = new THREE.Scene(); scene.environment = envTex; scene.environmentIntensity = .72;
    const key = new THREE.DirectionalLight('#fff3e2', 2.5); key.position.set(-5, 10, 7.5);
    key.castShadow = true; key.shadow.mapSize.setScalar(LITE ? 1024 : map); key.shadow.radius = 5;
    key.shadow.bias = -.0004; key.shadow.normalBias = .022;
    const sc = key.shadow.camera; sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size * .7; sc.near = 1; sc.far = 34;
    const rim = new THREE.DirectionalLight('#dfe9ff', .9); rim.position.set(6, 5, -7);
    const glow = new THREE.PointLight('#ffa050', 0, 30, 1.6); glow.position.set(0, 5.2, -4.2);
    const glow2 = new THREE.PointLight('#ffb870', 0, 24, 1.7); glow2.position.set(-3, 4.4, 5.2);
    scene.add(key, key.target, rim, glow, glow2);
    let floor = null;
    if (hasFloor) { floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: '#4a3226', opacity: .20, depthWrite: false })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor); }
    return { scene, camera: new THREE.PerspectiveCamera(26, 1, .5, 120), key, rim, glow, glow2, floor };
  };
  return { renderer, makeScene };
}

/** Жұмсақ жанасу көлеңкесі (жерге тиген жердегі қараңғы дақ). */
let spot = null;
export function blob(r = 1, o = .5) {
  spot ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(60,34,22,1)'); gr.addColorStop(.35, 'rgba(60,34,22,.62)'); gr.addColorStop(.7, 'rgba(60,34,22,.16)'); gr.addColorStop(1, 'rgba(60,34,22,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: spot, transparent: true, opacity: o, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); m.position.y = .004; m.renderOrder = -1; return m;
}
