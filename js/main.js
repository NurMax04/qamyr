// Бастау нүктесі: модельдерді жүктеп, үш көріністі (тарих, мәзір, аспаздар) бір canvas-қа салады.
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createStudio } from './scene/studio.js';
import { loadChefs } from './scene/chef.js';
import { loadCars } from './scene/cars.js';
import { loadSauce } from './scene/pour.js';
import { Story, STEPS, END } from './story.js';
import { Menu } from './menu.js';
import { Crew } from './crew.js';
import { initCart } from './cart.js';
import { runFallback } from './fallback.js';

const $ = (id) => document.getElementById(id), body = document.body;
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
history.scrollRestoration = 'manual';
const cart = initCart();

function fail(err) {
  console.error('[qamyr]', err); runFallback(cart);
}

async function start() {
  if (new URLSearchParams(location.search).has('no3d')) throw new Error('3D өшірілген (?no3d)');
  const pct = (k) => { $('loaderPct').textContent = Math.round(k * 100) + '%'; $('loader').style.setProperty('--k', k); };
  const studio = createStudio($('gl'), { mobile }), { renderer } = studio;
  const main = studio.makeScene(); Object.assign(studio, main);
  const [chefs, makeCar] = await Promise.all([
    loadChefs('assets/models/', (k) => pct(k * .8)), loadCars('assets/models/'), loadSauce('assets/models/'),
    Promise.race([Promise.all(['64px Molle', '800 64px "Golos Text"', 'italic 800 64px Piazzolla'].map((f) => document.fonts.load(f, 'Qamyr Қамыр'))), new Promise((r) => setTimeout(r, 4000))]),
  ]);
  pct(.86); await new Promise((r) => setTimeout(r, 30));

  const story = new Story(studio, chefs, makeCar, { mobile });
  const menu = new Menu(studio, { mobile, onAdd: cart.add });
  const crew = new Crew(studio, chefs);
  pct(.94); await new Promise((r) => setTimeout(r, 30));

  /* ── қадамдар жолағы ── */
  const list = $('stepsList'); list.innerHTML = STEPS.map(([n], i) => `<li><button type="button" data-i="${i}">${n}</button></li>`).join('');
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
    const atTop = secs.some((n) => Math.abs(n.getBoundingClientRect().top) < 56);
    body.classList.toggle('hdr-hide', past && !up && !atTop); body.classList.toggle('hdr-solid', past && up && !atTop);
  };
  addEventListener('scroll', header, { passive: true });

  /* ── меңзер ── */
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, px: 0, py: 0 };
  addEventListener('pointermove', (e) => { ptr.tx = e.clientX / innerWidth * 2 - 1; ptr.ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  const ray = new THREE.Raycaster(), eye = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -4.2);
  addEventListener('pointerdown', (e) => {
    if (e.target.closest('a,button,input,label,dialog') || scrollY > story.trigger.end) return;
    ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), main.camera);
    let best = null; for (const c of Object.values(chefs)) { if (c.p.vis < .5) continue; const P = c.root.position.clone(); P.y += c.meta.height * .5; const d = ray.ray.distanceToPoint(P); if (d < c.meta.height * .5 && (!best || d < best[0])) best = [d, c]; }
    if (best) crew.hop(best[1]);
  });

  /* ── өлшем ── */
  let W = 0, H = 0; const canvas = $('gl');
  const resize = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (w === W && h === H) return; W = w; H = h; renderer.setSize(W, H, false); };
  addEventListener('resize', resize); new ResizeObserver(resize).observe(canvas); resize(); // айналдыру жолағы шыққанда да өлшем жаңарады

  // шейдерлерді алдын ала құрастыру
  chefs.aisha.root.visible = true; await renderer.compileAsync(main.scene, main.camera); menu.prepare(); await renderer.compileAsync(menu.scene, menu.camera);
  pct(1);

  /* ── кадр ── */
  const secMenu = $('menu'), secCrew = $('crew'), clip = (r) => r.bottom > 0 && r.top < H;
  const draw = (scene, camera, top, bottom) => { const t = Math.max(0, top), b = Math.min(H, bottom); if (b <= t) return; renderer.setViewport(0, H - (top + H), W, H); renderer.setScissor(0, H - b, W, b - t); renderer.setScissorTest(true); renderer.clearDepth(); renderer.render(scene, camera); };
  let slow = 0, frames = 0, acc = 0, ratio = renderer.getPixelRatio(), time = 0, wasLive = true;
  const tick = (_, ms) => {
    const dt = Math.min(ms / 1000, .05); time += dt;
    const k = 1 - Math.exp(-dt * 6); ptr.x += (ptr.tx - ptr.x) * k; ptr.y += (ptr.ty - ptr.y) * k;
    const off = Math.max(0, scrollY - story.trigger.end), storyOn = off < H, rm = secMenu.getBoundingClientRect(), rc = secCrew.getBoundingClientRect(), menuOn = clip(rm), crewOn = clip(rc);
    const live = storyOn || menuOn || crewOn; if (!live && !wasLive) return; wasLive = live;
    renderer.setScissorTest(false); renderer.clear();
    if (off !== ptr.off) { ptr.off = off; const tr = `translate3d(0,${-Math.min(off, H + 10)}px,0)`; back.style.transform = tr; front.style.transform = tr; back.style.visibility = front.style.visibility = storyOn ? '' : 'hidden'; }
    if (crewOn && !storyOn) crew.enter(); else crew.leave(story.world);
    if (storyOn) {
      ray.setFromCamera(new THREE.Vector2(ptr.x, -ptr.y), main.camera); if (!ray.ray.intersectPlane(plane, eye)) eye.set(0, 1.5, 8); for (const c of Object.values(chefs)) c.eyeT.copy(eye);
      story.frame(dt, time, main.camera, W, H, ptr); draw(main.scene, main.camera, -off, H - off);
    } else body.classList.remove('is-dark');
    if (menuOn) { if (rm.top < H * .55) menu.enter(); menu.frame(dt, time, W, H, ptr); draw(menu.scene, menu.camera, rm.top, rm.top + Math.max(rm.height, H)); }
    if (crewOn && !storyOn) { crew.frame(dt, time, W, H, { x: ptr.x * W / 2, y: -ptr.y * H / 2 }); renderer.setViewport(0, 0, W, H); renderer.setScissorTest(true);
      for (const m of crew.mates) { const q = m.el.getBoundingClientRect(), y0 = Math.max(0, q.top), y1 = Math.min(H, q.bottom); if (y1 <= y0) continue; renderer.setScissor(Math.floor(q.left), H - y1, Math.ceil(q.width) + 1, y1 - y0); renderer.setClearColor(m.color, 1); renderer.clear(); }
      renderer.setClearColor(0xffffff, 0); const t = Math.max(0, rc.top), b = Math.min(H, rc.bottom); renderer.setScissor(0, H - b, W, b - t); renderer.render(crew.scene, crew.camera); }
    const hot = crewOn && rc.top < 40 && rc.bottom > 40; if (hot !== ptr.hot) { ptr.hot = hot; body.classList.toggle('on-crew', hot); }
    window.qamyr?.after?.();
    // әлсіз видеокартада сапаны өзі төмендетеді
    if (ms < 250 && !document.hidden) { acc += ms; if (++frames >= 90) { if (acc / frames > 25 && ratio > 1 && ++slow > 1) { ratio = Math.max(1, ratio - .35); renderer.setPixelRatio(ratio); W = 0; resize(); slow = 0; } frames = acc = 0; } }
  };
  gsap.ticker.lagSmoothing(500, 33); gsap.ticker.add(tick);
  body.classList.remove('is-loading'); $('loader').classList.add('is-done'); setTimeout(() => $('loader').remove(), 900);
  ScrollTrigger.refresh();
  if (location.hash.length > 1) { const el = document.querySelector(location.hash); if (el && el.id !== 'top') scrollTo({ top: el.offsetTop, behavior: 'instant' }); }
  Object.assign(window, { qamyr: { story, menu, crew, chefs, renderer, goto: (t) => { scrollTo({ top: story.scrollFor(t), behavior: 'instant' }); gsap.killTweensOf(story.head); story.head.t = t; } } });
}

if (location.protocol !== 'file:') start().catch(fail);
