// Бастау нүктесі: модельдерді жүктеп, үш көріністі (тарих, мәзір, аспаздар) бір canvas-қа салады.
import * as THREE from 'three';
import gsap from 'gsap';
import { createStudio } from './scene/studio.js';
import { loadChefs } from './scene/chef.js';
import { loadCars } from './scene/cars.js';
import { loadSauce } from './scene/pour.js';
import { Story, STEPS, END } from './story.js';
import { Menu } from './menu.js';
import { Crew } from './crew.js';
import { Governor } from './governor.js';
import { bakePizza, bakeLeopard } from './scene/pizza.js';
import { setNoise } from './scene/materials.js';
import { bake, closeWorkers } from './bake.js';
import { breathe } from './scene/chef.js';
import { LITE } from './tier.js';

const $ = (id) => document.getElementById(id), body = document.body;

/** shop — мәзір мен себет (js/shop.js), pct(0..1) — жүктелу барысы. */
export async function start(shop, pct) {
  const studio = await createStudio($('gl'), breathe), { renderer } = studio;
  const main = studio.makeScene(); Object.assign(studio, main);
  const [chefs, makeCar] = await Promise.all([
    loadChefs('assets/models/', (k) => pct(k * .8)), loadCars('assets/models/'), loadSauce('assets/models/'), bakePizza(LITE), LITE && bake('noise3', [], { lane: 1 }).then(setNoise),
    Promise.race([Promise.all(['64px Molle', '800 64px "Golos Text"', 'italic 800 64px Piazzolla'].map((f) => document.fonts.load(f, 'Qamyr Қамыр'))), new Promise((r) => setTimeout(r, 4000))]),
  ]);
  closeWorkers(); pct(.84); if (LITE) await bakeLeopard(renderer); await breathe();

  const story = new Story(studio, chefs); await story.load(makeCar, LITE, breathe); await breathe();
  const menu = new Menu(studio, { lite: LITE, shop }); await breathe();
  const crew = new Crew(studio, chefs); await breathe();

  /* ── қадамдар жолағы ── */
  const list = $('stepsList');
  const btns = [...list.querySelectorAll('button')]; let act = -1, lastPct = -1;
  const front = $('stageFront'), back = $('stageBack');
  story.bind({
    el: $('story'), back, front,
    onDark: (d) => body.classList.toggle('is-dark', d && scrollY < story.trigger.end + innerHeight * .4),
    onStep: (t) => {
      const p = Math.round(t / END * 100); if (p !== lastPct) { lastPct = p; $('stepsPct').textContent = p + '%'; }
      let i = -1; STEPS.forEach((s, k) => { if (t >= s[2] && t > .5) i = k; }); if (i !== act) { act = i; btns.forEach((b, k) => { b.classList.toggle('is-on', k === i); b.classList.toggle('is-done', k < i); }); }
      front.classList.toggle('is-hero', t < .5); front.classList.toggle('is-end', t > 29);
    },
  });
  list.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) scrollTo({ top: story.scrollFor(STEPS[b.dataset.i][1]), behavior: 'smooth' }); });
  document.addEventListener('click', (e) => { // якорьлер: ұзын тарихты баяу айналдырмай, бірден секіреді
    const a = e.target.closest('a[href^="#"]'); if (!a) return; const el = document.querySelector(a.getAttribute('href')); if (!el) return; e.preventDefault();
    const top = el.getBoundingClientRect().top + scrollY, far = Math.abs(top - scrollY) > innerHeight * 3;
    scrollTo({ top, behavior: far ? 'instant' : 'smooth' }); if (far) { story.head.t = story.trigger.progress * END; } history.replaceState(null, '', a.getAttribute('href'));
  });

  /* ── тақырып жолағы: тарихтан кейін төмен айналдырғанда жасырынады, жоғары айналдырғанда қайтады ── */
  const secs = ['menu', 'crew', 'places'].map($); let lastY = scrollY, up = false;
  const header = () => {
    const y = scrollY, past = y > story.trigger.end + 40; if (Math.abs(y - lastY) > 4) { up = y < lastY; lastY = y; }
    const atTop = secs.some((n) => { const t = n.getBoundingClientRect().top; return t < 2 && t > -56; }); // бөлімнің өз төбесінде ғана мөлдір, басқа жерде мәтіннің үстіне шықпауы үшін ақ фонмен
    body.classList.toggle('hdr-hide', past && !up && !atTop); body.classList.toggle('hdr-solid', past && up && !atTop);
  };
  addEventListener('scroll', header, { passive: true });

  /* ── меңзер ── */
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, px: 0, py: 0 };
  const view = { x: 0, y: 0, tx: 0, ty: 0 }; // камераның меңзерге ілесуі: тек тышқанмен. Саусақпен айналдырғанда сахна шайқалмауы керек, аспаздар көзімен ғана ереді (ptr)
  addEventListener('pointermove', (e) => { ptr.tx = e.clientX / innerWidth * 2 - 1; ptr.ty = e.clientY / innerHeight * 2 - 1; if (e.pointerType !== 'touch') { view.tx = ptr.tx; view.ty = ptr.ty; } }, { passive: true });
  const ray = new THREE.Raycaster(), eye = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -4.2);
  addEventListener('pointerdown', (e) => {
    if (e.target.closest('a,button,input,label,dialog') || scrollY > story.trigger.end) return;
    ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), main.camera);
    let best = null; for (const c of Object.values(chefs)) { if (c.p.vis < .5) continue; const P = c.root.position.clone(); P.y += c.meta.height * .5; const d = ray.ray.distanceToPoint(P); if (d < c.meta.height * .5 && (!best || d < best[0])) best = [d, c]; }
    if (best) crew.hop(best[1]);
  });

  /* ── өлшем ── */
  /* Canvas экранға емес, бетке бекітілген (.pin ішінде): скроллды браузердің өзі жылжытады да, 3D мәтіннен ешқашан қалып қоймайды.
     Биіктігі экраннан M-ге жоғары-төмен артық. Орны (ty) сол қор таусылғанда ғана ауысады. */
  let W = 0, H = 0, M = 0, CH = 0, ty = 0, ratio = renderer.getPixelRatio(), stale = true; const canvas = $('gl'), pin = $('pin');
  const resize = () => { const w = pin.clientWidth, h = pin.clientHeight; if (w === W && h === H) return; W = w; H = h; M = Math.round(h * (LITE ? .3 : .12)); CH = H + 2 * M; stale = true; canvas.style.top = -M + 'px'; canvas.style.height = CH + 'px'; story.trigger.measure(H); };
  const fit = () => { if (!stale) return; stale = false; renderer.setPixelRatio(ratio); renderer.setSize(W, CH, false); }; // өлшем кадр басында ғана ауысады, сонда canvas жыпылықтамайды
  addEventListener('resize', resize); new ResizeObserver(resize).observe(pin); resize(); // айналдыру жолағы шыққанда да өлшем жаңарады

  /* ── дайындық: шейдер мен текстура айналдырып бара жатқанда емес, осы жерде жүктеледі ── */
  await menu.prepare(); await compile(renderer, main.scene, main.camera); pct(.9); await compile(renderer, menu.scene, menu.camera); pct(.94);
  for (const s of [main.scene, menu.scene]) kinds(s); // көлеңке материалдары
  fit(); story.box.userData.note(true); await warm(renderer, main.scene, main.camera); story.box.userData.note(false); await warm(renderer, menu.scene, menu.camera); pct(.97);

  /* ── кадр ── */
  const secStory = $('story'), secMenu = $('menu'), secCrew = $('crew'), snap = (v) => Math.round(v * ratio + .01) / ratio; // пиксельге дәл түсіреміз: дөңгелектеуден пицца дірілдемейді
  let cTop = 0; // canvas төбесінің экрандағы орны
  const draw = (scene, camera, top, bottom) => { const a = snap(top - cTop), t = Math.max(0, a), b = Math.min(CH, bottom - cTop); if (b <= t) return; renderer.setViewport(0, CH - (a + H), W, H); renderer.setScissor(0, CH - b, W, b - t); renderer.setScissorTest(true); renderer.clearDepth(); renderer.render(scene, camera); };
  /** Canvas-тың беттегі орны. off — тарихтан әрі қанша айналдырылды, v — скролл жылдамдығы (px/мс), parts — 3D тұрған жерлер, экран бойынша [төбесі, табаны].
      Экранда көрініп тұрған (және сәлден соң көрінетін) 3D canvas-қа сыйып тұрса, оны қозғамаймыз. Сыймай қалса, жүріп бара жатқан жаққа қарай барынша алысқа қоямыз. */
  const place = (off, v, parts) => {
    const lead = Math.min(Math.abs(v) * 70 + 8, 1.7 * M), up = v < 0 ? lead : 8, down = v > 0 ? lead : 8; let y = ty, lo = 1e9, hi = -1e9; const t = ty - off - M;
    for (const [a, b] of parts) { const p = Math.max(a, -up), q = Math.min(b, H + down); if (q > p) { lo = Math.min(lo, p); hi = Math.max(hi, q); } }
    if (off < .5) y = 0; else if (hi > lo && (t > lo + 1 || t + CH < hi - 1)) y = Math.round(v < 0 ? hi - H - M + off : lo + M + off);
    if (y !== ty) { ty = y; canvas.style.transform = ty ? `translate3d(0,${ty}px,0)` : ''; } cTop = ty - off - M; return [up, down];
  };
  const top = renderer.getPixelRatio(), gov = new Governor((LITE ? [2, 1.75, 1.5, 1.3, 1.12, .96, .82, .7].map((r) => Math.min(r, top)) : [1, .87, .76, .66].map((k) => Math.max(top * k, 1))).filter((x, i, a) => !i || a[i - 1] - x > .01), (r) => { ratio = r; stale = true; });
  let time = 0, wasLive = true, seenY = null, still = 0, nth = 0, vel = 0; const drawn = {};
  const tick = (_, ms) => {
    const dt = Math.min(ms / 1000, .05); time += dt;
    const k = 1 - Math.exp(-dt * 6); for (const p of [ptr, view]) { p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; }
    // бәрі бір сәттегі rect-терден есептеледі: iPhone-да scrollY бүтін санға дөңгелектенеді де, пицца мәтінге қарағанда 1 пиксель секіріп тұрады
    const rs = secStory.getBoundingClientRect(), rm = secMenu.getBoundingClientRect(), rc = secCrew.getBoundingClientRect(), y = -rs.top, off = Math.max(0, H - rs.bottom), port = W / H < 1.05; if (seenY === null) seenY = y;
    vel += ((y - seenY) / Math.max(ms, 4) - vel) * .5; if (Math.abs(y - seenY) > .01) { seenY = y; still = 0; } else { still += ms; if (still > 120) vel = 0; } gov.frame(ms, still > 700); fit();
    const [up, down] = place(off, vel, [port ? [H * .25 - off, H * .9 - off] : [-off, H - off], port ? [rm.top + H * .28, rm.top + H * .88] : [rm.top, rm.bottom], [rc.top, rc.bottom]]), seen = (q) => q.bottom > -up && q.top < H + down;
    // аспаздар бір мезетте бір ғана сахнада тұра алады: экранда көрініп тұрғанына, екеуі де көрінбесе — баратын жағына
    const inStory = off < H || (rc.top >= H && vel < 0), storyOn = inStory && off < H + up, menuOn = seen(rm), crewOn = !inStory && seen(rc);
    const live = storyOn || menuOn || crewOn; if (!live && !wasLive) return; wasLive = live;
    // екі бөлім қатар көрінгенде көлеңке кезектесіп жаңарады: кадр екі есе ауырламайды
    const two = storyOn + menuOn + crewOn > 1; nth++; const shade = (k) => { if (two && nth - (drawn[k] ?? -9) < 3 && (nth & 1) === (k === 'menu' ? 1 : 0)) return; renderer.shadowMap.needsUpdate = true; drawn[k] = nth; }; // көп тұрып қалған көлеңке бірден жаңарады
    renderer.setScissorTest(false); renderer.clear();
    if (crewOn) crew.enter(); else crew.leave(story.world);
    if (storyOn) {
      ray.setFromCamera(new THREE.Vector2(ptr.x, -ptr.y), main.camera); if (!ray.ray.intersectPlane(plane, eye)) eye.set(0, 1.5, 8); for (const c of Object.values(chefs)) c.eyeT.copy(eye);
      story.follow(dt); story.frame(dt, time, main.camera, W, H, view); shade('story'); draw(main.scene, main.camera, -off, H - off);
    } else body.classList.remove('is-dark');
    if (menuOn) { if (rm.top < H * .55) menu.enter(); menu.frame(dt, time, W, H, view); shade('menu'); draw(menu.scene, menu.camera, rm.top, rm.top + Math.max(rm.height, H)); }
    if (crewOn) { crew.frame(dt, time, W, H, { x: ptr.x * W / 2, y: -ptr.y * H / 2 }, cTop, CH); shade('crew'); renderer.setViewport(0, 0, W, CH); const t = Math.max(0, rc.top - cTop), b = Math.min(CH, rc.bottom - cTop); if (b > t) { renderer.setScissorTest(true); renderer.setScissor(0, CH - b, W, b - t); renderer.render(crew.scene, crew.camera); } }
    const hot = crewOn && rc.top < 40 && rc.bottom > 40; if (hot !== ptr.hot) { ptr.hot = hot; body.classList.toggle('on-crew', hot); }
    window.qamyr?.after?.();
  };
  /* ── бастапқы сапа: сынап сызып көріп, телефон 10 мс ішінде үлгеретін ажыратымдылықты таңдаймыз (k — пиксельдің, c — қалғанының бағасы) ── */
  if (LITE) {
    const gl = renderer.getContext(), px = new Uint8Array(4), shot = (r, t) => { renderer.setPixelRatio(r); renderer.setSize(W, CH, false); renderer.setViewport(0, M, W, H); story.head.t = t; story.frame(0, 0, main.camera, W, H, ptr); renderer.setScissorTest(false); let best = 1e9; for (let i = 0; i < 3; i++) { const t0 = performance.now(); renderer.clear(); renderer.render(main.scene, main.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); best = Math.min(best, performance.now() - t0); } return best; }; // үшеуінің ең жақсысы: кездейсоқ кідіріс өлшемді бұзбайды
    shot(.5, 19.4); const a = shot(.5, 19.4); await breathe(); const b = shot(1, 19.4), k = Math.max(b - a, 0) / .75, c = Math.max(a - k * .25, 0); await breathe();
    const room = Math.max(10 - c, 5);
    if (c + k * gov.levels.at(-1) ** 2 > 55) throw new Error(`видеокарта үлгермейді (${Math.round(b)} мс/кадр)`); // слайд-шоу болғанша, қарапайым бет жақсы
    let i = 0; while (i < gov.levels.length - 1 && k * gov.levels[i] ** 2 > room) i++; gov.go(i); gov.bench = [a, b]; ratio = gov.ratio; stale = true; story.head.t = story.trigger.progress * END; story.last = null; fit();
  }
  renderer.shadowMap.autoUpdate = false; gsap.ticker.lagSmoothing(500, 33); gsap.ticker.add(tick); pct(1);
  requestAnimationFrame(() => { body.classList.add('is-live'); setTimeout(() => $('poster').remove(), 600); });
  if (location.hash.length > 1) { const el = document.querySelector(location.hash); if (el && el.id !== 'top') scrollTo({ top: el.offsetTop, behavior: 'instant' }); }
  Object.assign(window, { qamyr: { gov, story, menu, crew, chefs, renderer, goto: (t) => { scrollTo({ top: story.scrollFor(t), behavior: 'instant' }); story.head.t = t; } } });
}

/** Көлеңкеге тор түріне қарай бөлек материал береді. Ортақ біреуі болса, three.js әр зат сайын шейдер параметрлерін қайта есептейді. */
const DEPTH = {};
function kinds(scene) { scene.traverse((o) => { if (!o.isMesh || !o.castShadow) return; const m = o.geometry.morphAttributes, k = [o.isSkinnedMesh, o.isInstancedMesh, !!o.instanceColor, m.position?.length, !!m.normal, [].concat(o.material)[0].side].join(); o.customDepthMaterial = DEPTH[k] ||= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); }); }
/** Ұзақ жұмысты ~10 мс бөліктерге бөледі: арасында бет айналып, басылып тұрады. */
function slicer() { let t = performance.now(); return async () => { if (performance.now() - t > 10) { await breathe(); t = performance.now(); } }; }
/** Шейдерлерді материал-материал бойынша құрастыруға береді де, видеокарта бітіргенше күтеді. */
async function compile(renderer, scene, camera) {
  const seen = new Set(), list = [], turn = slicer(); scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (!seen.has(m)) { seen.add(m); list.push(o); } });
  for (const o of list) { renderer.compile(o, camera, scene); await turn(); }
  await renderer.compileAsync(scene, camera); await breathe();
}
/** Барлық торды аздап көрсетіп, бір пиксельге сызады: торлар мен текстуралар айналдырып бара жатқанда емес, осы жерде жүктеледі. */
async function warm(renderer, scene, camera) {
  const all = [], back = [], turn = slicer(); scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) all.push(o); else if (!o.visible) { back.push([o, false]); o.visible = true; } });
  for (const o of all) { back.push([o, o.visible, o.frustumCulled]); o.visible = false; o.frustumCulled = false; }
  // ата-анасы да тор болуы мүмкін (соус түйірлері), сондықтан оны да көрсетеміз
  for (const x of all) { const g = x.parent?.isMesh ? [x.parent, x] : [x]; for (const o of g) o.visible = true; renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); renderer.render(scene, camera); for (const o of g) o.visible = false; await turn(); }
  for (const [o, v, c] of back) { o.visible = v; if (c !== undefined) o.frustumCulled = c; } renderer.setScissorTest(false);
}
