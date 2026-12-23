// Бірінші экран. Мәтін, сурет пен мәзір бірден көрінеді; 3D (js/main.js) бет ашылып болған соң, фонда жүктеледі.
import { initShop } from './shop.js';

const $ = (id) => document.getElementById(id), body = document.body, q = new URLSearchParams(location.search);
history.scrollRestoration = 'manual';
const shop = initShop(), hint = $('hint'), idle = hint.textContent;

/* 3D дайын болғанша: тарихтан әрі айналдырса, бекітілген қабаттар бірге жылжиды */
const layers = ['stageBack', 'stageFront', 'poster'].map($), story = $('story');
const follow = () => { const off = Math.max(0, scrollY - (story.offsetTop + story.offsetHeight - innerHeight)); for (const l of layers) { l.style.transform = off ? `translate3d(0,${-off}px,0)` : ''; l.style.visibility = off > innerHeight * 1.2 ? 'hidden' : ''; } };
addEventListener('scroll', follow, { passive: true });
const settled = () => removeEventListener('scroll', follow);

/** 3D ашылмаса: сурет пен мәзір қалады. */
function flatten(err) {
  if (err) console.warn('[qamyr] 3D өшірілді:', err); settled(); const y = scrollY, h = story.offsetHeight;
  for (const l of [...layers, story]) l.style.cssText = ''; hint.textContent = idle; body.classList.remove('is-dark', 'is-live'); body.classList.add('no-3d');
  for (const n of document.querySelectorAll('.beat, .beat *')) n.removeAttribute('style'); layers[1].classList.remove('is-end'); layers[1].classList.add('is-hero');
  // тарих бөлімі қысқарады: адам қай жерде тұрса, сол жерде қалсын
  const cut = h - story.offsetHeight; if (y > h - innerHeight) scrollTo({ top: y - cut, behavior: 'instant' }); else if (y > innerHeight * .3) scrollTo({ top: story.offsetHeight, behavior: 'instant' });
}

let going = null;
const FILES = ['main', 'tier', 'bake', 'governor', 'story', 'menu', 'crew', 'scene/studio', 'scene/chunks', 'scene/chef', 'scene/acts', 'scene/materials', 'scene/bake', 'scene/pizza', 'scene/toppings', 'scene/props', 'scene/pour', 'scene/cars'];
function start() {
  return going ||= (async () => {
    for (const f of FILES) { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = `js/${f}.js`; document.head.append(l); }
    hint.innerHTML = 'Қамыр ашып жатыр <b>0%</b>'; const pct = hint.querySelector('b');
    const { start } = await import('./main.js'); await start(shop, (k) => { pct.textContent = Math.round(k * 100) + '%'; }); settled(); hint.textContent = idle;
  })().catch(flatten);
}

/** Видеокартаны бөлек ағында тексереміз: hw — нағыз, soft — бағдарламалық (3D кадрлап қана жүреді), none — WebGL жоқ. */
function gpu() {
  const src = `const f=(o)=>{try{const g=new OffscreenCanvas(8,8).getContext('webgl2',o);if(!g)return null;const e=g.getExtension('WEBGL_debug_renderer_info');const n=e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'';g.getExtension('WEBGL_lose_context')?.loseContext();return n||'?'}catch(e){return null}};
    const a=f({failIfMajorPerformanceCaveat:true});postMessage(a?{k:'hw',n:a}:f({})?{k:'soft',n:''}:{k:'none',n:''})`;
  return new Promise((ok) => {
    try { const u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), w = new Worker(u), end = (r) => { w.terminate(); URL.revokeObjectURL(u); ok(r); }; w.onmessage = (e) => end(e.data); w.onerror = () => end({ k: 'hw', n: '' }); setTimeout(() => end({ k: 'hw', n: '' }), 4000); } catch { ok({ k: 'hw', n: '' }); }
  });
}
const SOFT = /swiftshader|llvmpipe|basic render|software/i, WEAK = /intel(?!.*arc)|mali|adreno|powervr|videocore|radeon.*(vega|graphics)/i;
/** Адам бетке тиген сәт: айналдыру, басу, перне. */
const touched = new Promise((ok) => { for (const e of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'scroll']) addEventListener(e, ok, { once: true, passive: true }); });

async function plan() {
  if (location.protocol === 'file:') { hint.innerHTML = '3D үшін папкадағы <b>start.cmd</b> файлын екі рет басыңыз'; return; }
  if (q.has('no3d')) return flatten();
  if (document.readyState !== 'complete') await Promise.race([touched, new Promise((r) => addEventListener('load', r, { once: true }))]);
  await Promise.race([touched, new Promise((r) => (globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 300)))]);
  let g = await gpu(); if (g.k === 'none') { try { const c = document.createElement('canvas').getContext('webgl2'); if (c) { g = { k: 'hw', n: '' }; c.getExtension('WEBGL_lose_context')?.loseContext(); } } catch { /* WebGL жоқ */ } } // ескі Safari бөлек ағында WebGL бермейді
  const soft = g.k === 'soft' || SOFT.test(g.n); globalThis.qamyrWeak = soft || WEAK.test(g.n);
  if (g.k === 'none') return flatten();
  // видеокартасыз құрылғы мен трафик үнемдеу режимінде 3D-ні адам айналдыра бастағанда ғана қосамыз
  if (soft || navigator.connection?.saveData) await touched;
  start();
}
plan();
