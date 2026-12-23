// Скролл-фильм: бір үлкен GSAP timeline скроллға байланған (scrub).
// Уақыт бірлігі шартты, 1 бірлік ≈ 52vh. Көріністердің уақыты BEATS кестесінде.
import * as THREE from 'three';
import gsap from 'gsap';
import { blob } from './scene/studio.js';
import { flat } from './scene/chef.js';
import { Pizza, leafGeometry, leafMaterial, pepperoniGeometry, pepperoniMaterial, topY, clamp, sst } from './scene/pizza.js';
import * as PR from './scene/props.js';
import { Traffic } from './scene/cars.js';
import { Pour, sauceData } from './scene/pour.js';

export const END = 31, VH = 52;
const TAU = Math.PI * 2;

// мәтін: [кіру, шығу]
const BEATS = {
  hero: [-1, .75], dough: [1.55, 2.95], flop: [3.55, 5.55], sauce: [6.25, 8.25], cheese: [8.85, 10.9], pep: [11.25, 13.1],
  dark: [13.5, 14.35], fire: [14.65, 15.95], done: [16.35, 17.75], basil: [18.45, 20.45], box: [21.95, 23.25], run: [24.6, 27.0], fin: [28.75, 99],
};
// Скролл тұрып қалса да әр аспаз өз ісімен айналысады: [басы, соңы, іс] (scene/acts.js)
const ACTS = {
  aisha: [[-1, .55, 'wave'], [1.42, 2.7, 'swim'], [3.25, 3.85, 'think'], [4.0, 4.85, 'gape'], [4.9, 5.42, 'swim'], [5.65, 8.35, 'conduct'], [8.85, 10.05, 'catchA'], [10.35, 11.0, 'pump'], [11.15, 12.65, 'dodge'], [12.7, 13.2, 'gape'],
    [18.55, 19.35, 'dazed'], [19.4, 20.3, 'gape'], [20.4, 20.62, 'pump'], [20.72, 21.6, 'swim'], [22.0, 23.35, 'posePic'], [24.0, 27.2, 'strain'], [27.95, 28.75, 'sniff'], [28.8, 99, 'bacio']],
  bake: [[-1, .55, 'proud'], [1.42, 2.7, 'swim'], [3.25, 3.8, 'smug'], [5.05, 5.6, 'dizzy'], [6.2, 8.35, 'beckon'], [8.85, 9.65, 'gape'], [9.7, 10.95, 'cold'], [11.1, 12.55, 'boast'], [13.05, 13.2, 'dizzy'],
    [18.7, 19.45, 'dazed'], [19.5, 20.3, 'gape'], [20.45, 20.62, 'pump'], [20.74, 21.6, 'swim'], [22.0, 23.35, 'wipe'], [24.0, 27.2, 'strain'], [28.0, 28.85, 'sniff'], [28.9, 99, 'mamma']],
  toqash: [[-1, .55, 'hatfix'], [1.42, 2.7, 'swim'], [3.25, 3.85, 'dizzy'], [4.05, 4.85, 'gape'], [4.92, 5.55, 'swim'], [5.7, 6.3, 'pump'], [6.88, 8.25, 'surf'], [8.35, 8.75, 'pump'], [8.95, 10.9, 'hopCatch'], [11.15, 11.7, 'gape'], [11.75, 12.5, 'cower'], [12.9, 13.2, 'pump'],
    [18, 20.3, 'glide'], [20.4, 20.62, 'pump'], [20.7, 21.7, 'swim'], [22.1, 23.4, 'legs'], [24.2, 27.1, 'captain'], [27.2, 27.65, 'swim'], [28.05, 28.95, 'sniff'], [29.0, 99, 'guancia']],
};
const HAT = { aisha: [.02, .74, -.02], bake: [.02, .44, 0], toqash: [.05, .33, -.02] }; // түтін шығатын жер
export const STEPS = [['Қамыр', 1.5, 0], ['Соус', 7.2, 5.6], ['Ірімшік', 10.2, 8.5], ['Пепперони', 12.3, 11], ['Пеш', 15.4, 13.2], ['Насыбайгүл', 19.4, 17.8], ['Қорап', 22.7, 20.6], ['Жеткізу', 25.7, 23.35]];

/** Тарих бөлімінің скролл ауқымы: progress 0..1. H — canvas биіктігі (телефонда мекенжай жолағы жиналса да өзгермейді). */
class Track {
  constructor(el) { this.el = el; this.start = 0; this.end = 1; }
  measure(H) { this.start = this.el.getBoundingClientRect().top + scrollY; this.end = this.start + this.el.offsetHeight - H; }
  get progress() { return clamp((scrollY - this.start) / (this.end - this.start)); }
}

export class Story {
  constructor(studio, chefs) {
    this.studio = studio; this.chefs = chefs; this.roots = Object.values(chefs).map((c) => c.root); this.scene = studio.scene;
    const { aisha: A, bake: B, toqash: T } = chefs;
    this.cam = { d: 11.2, el: 3, az: 0, tx: 0, ty: 1.5, tz: 0, sx: .19, sy: 0, w: 4.4, py: .10 };
    this.s = { light: 1, bg: 0, fire: 0, puff1: 0, puff2: 0, puff3: 0, pzx: 0, pzy: 11, pzz: .5, pzr: 0, pzt: 0, pzf: 0, pzs: 1, carry: 0, cars: 0, lk: 0, lr: 0,
      surf: 0, board: 0, leaf: 0, ly2: 9, lw: 0, face: 0, box: 0, boxx: 16, boxy: 0, boxs: 1, boxt: 0, boxf: 0, ride: 0, steam: 0, puff4: 0, lid: -1.95, shadow: 0 };

    this.world = new THREE.Group(); this.scene.add(this.world);
  }

  /** Сахнадағы заттарды бөлшектеп жинайды: wait() арасында бет қозғалып тұрады. */
  async load(makeCar, lite, wait) {
    const w = this.world, { aisha: A, bake: B, toqash: T } = this.chefs, studio = this.studio;
    this.pz = new Pizza({ low: lite }); w.add(this.pz.g); await wait();
    for (const c of [A, B, T]) w.add(c.root);
    this.blobs = { A: blob(.62, .5), B: blob(1.02, .55), T: blob(.62, .5), P: blob(1, .5) }; Object.values(this.blobs).forEach((b) => w.add(b));
    for (const c of [A, B, T]) c.peers = [A, B, T].filter((o) => o !== c);
    this.smoke = [A, B, T].map((c, i) => { const m = PR.smoke(.13 + i * .37); m.userData.c = c; w.add(m); return m; });
    this.puffs = [PR.puffs(40), PR.puffs(52), PR.puffs(40, '#ddd0ba'), PR.puffs(34, '#e2d8c8')]; w.add(...this.puffs); await wait();
    this.steam = [[-1.0, .5], [.25, -.5], [1.15, .45], [-.2, 1.1]].map(([x, z], i) => { const m = PR.smoke(.21 + i * .43, [1, .985, .96], 1.7, 2.7); m.userData.o = [x, z, .8 + (i % 2) * .25]; w.add(m); return m; }); // пиццадан шыққан бу
    this.ladle = PR.ladle(); this.pour = new Pour(this.ladle, topY); this.board = PR.board(); this.bp = new THREE.Vector3(1.95, .2, .15); w.add(this.ladle, this.pour.g, this.board);
    this.leaf = new THREE.Mesh(leafGeometry(2.3, .70, .42), leafMaterial()); this.leaf.castShadow = this.leaf.receiveShadow = true; w.add(this.leaf); await wait();
    this.fire = PR.fire(); w.add(this.fire);
    this.glow = studio.glow; this.glow2 = studio.glow2;
    const U = { uBake: { value: 0 } }; this.facePep = new THREE.Mesh(pepperoniGeometry(), pepperoniMaterial(U)); this.facePep.castShadow = true; B.bones.head.add(this.facePep);
    this.box = PR.pizzaBox('Molle, cursive'); w.add(this.box); await wait();
    this.traffic = new Traffic(makeCar); w.add(this.traffic.g); await wait(); this.build();
  }

  /** Скролл-фильмнің бүкіл қозғалысын құрады. */
  build() {
    const { aisha: A, bake: B, toqash: T } = this.chefs, s = this.s, cam = this.cam, P = this.pz.p, tl = this.tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.inOut' } });
    const to = (o, v, at, dur = .4, ease) => tl.to(o, { ...v, duration: dur, ...(ease && { ease }) }, at);
    const pose = (c, name, at, dur = .3, over, ease = 'power2.out') => to(c.p, flat(name, over), at, dur, ease);
    const go = (c, v, at, dur = .4, ease) => to(c.p, v, at, dur, ease);
    const jump = (c, at, dur, top, land, x, z) => { // доға бойымен секіру
      go(c, { y: top }, at, dur * .55, 'power2.out'); go(c, { y: land }, at + dur * .55, dur * .45, 'power2.in');
      if (x != null) go(c, { x, z }, at, dur, 'none');
    };
    const squash = (c, at, k = .72) => { go(c, { sq: k }, at, .07, 'power2.out'); go(c, { sq: 1 }, at + .07, .32, 'elastic.out(1.1,.5)'); };

    /* ── 0. Басы ── */
    Object.assign(A.p, flat('idle', { uL: [.80, -.60, -.20], fL: [-.62, -.72, .30], gripL: 1 }), { x: -1.42, z: -.1, ry: .16 }); Object.assign(B.p, flat('hips'), { x: 0, z: 0 }); Object.assign(T.p, flat('idle', { smile: .6 }), { x: 1.32, z: .15, ry: -.16 });

    /* ── 1. Қамыр құлайды ── */
    to(cam, { sx: .10, ty: 2.2, d: 14.6, el: 5 }, .55, .75); to(cam, { ty: 3.35, d: 18 }, 1.32, .7);
    [A, B, T].forEach((c, i) => { pose(c, 'look', .6 + i * .06, .25); go(c, { look: .1 }, .6, .2); });
    to(s, { shadow: 1 }, .55, .8, 'power2.in');
    pose(B, 'brace', .98, .16, { hx: -.55 }); pose(A, 'brace', 1.0, .16, { hx: -.5 }); pose(T, 'brace', 1.02, .16, { hx: -.5 });
    [A, B, T].forEach((c) => go(c, { sq: .84 }, 1.12, .18));
    to(s, { pzy: 0 }, .92, .42, 'power2.in');
    to(s, { pzs: .74 }, 1.33, .08, 'power2.out'); to(s, { pzs: 1 }, 1.41, .55, 'elastic.out(1,.4)');
    to(s, { puff1: 1 }, 1.33, .9, 'none');
    [[A, 2.9, -2.9, -.6, -1.6], [B, 3.7, .35, -1.2, .7], [T, 3.6, 3.1, .0, 3.0]].forEach(([c, y, x, z, r], i) => {
      go(c, { sq: 1.18 }, 1.30, .1); go(c, { sq: 1 }, 1.45, .3);
      pose(c, i === 1 ? 'fly' : 'flail', 1.30, .18, i === 2 ? { open: .9, smile: .9 } : {}); go(c, { flap: i === 1 ? .8 : .5 }, 1.4, .2);
      go(c, { y }, 1.31, .85, 'power3.out'); go(c, { x, z }, 1.31, .95, 'power2.out'); go(c, { rz: r * .42 }, 1.31, 1.5, 'none'); go(c, { ry: [.5, 0, -.6][i] }, 1.31, .8);
      go(c, { y: y + .15 }, 2.16, .5, 'sine.inOut');
    });

    /* ── 2. Қамырға қонады, Бәке оқтау болады ── */
    const L1 = [[A, -1.45, -.25, .66, 'brace'], [B, .1, -.1, .40, 'sit'], [T, 1.5, .25, .62, 'sit']];
    to(cam, { d: 13.6, ty: 1.9, el: 9, sx: .20 }, 2.65, .6);
    L1.forEach(([c, x, z, y, p], i) => {
      const t = 2.72 + i * .05; go(c, { x, z, ry: [.25, 0, -.3][i] }, t, .42, 'power1.in'); go(c, { y }, t, .42, 'power2.in'); go(c, { rz: 0 }, t, .42, 'power1.inOut'); go(c, { flap: 0 }, t + .3, .1);
      pose(c, p, t + .28, .16); squash(c, t + .42, .68);
      if (p === 'sit') go(c, { py: -(c.meta.bones[0].x[1] - (i === 1 ? .16 : .12)) }, t + .28, .16);
    });
    to(P, { blob: 1 }, 3.12, .16, 'power2.out'); to(s, { pzz: 0 }, 3.0, .2); to(s, { pzs: .8 }, 3.14, .07); to(s, { pzs: 1 }, 3.21, .4, 'elastic.out(1,.4)');
    go(A, { hy: .5 }, 3.5, .2); go(T, { hy: -.4 }, 3.55, .2); go(B, { look: .7, brow: .9 }, 3.5, .2);
    // дайындық, секіру, «плюх»
    pose(B, 'brace', 3.82, .16, { open: .1, smile: .8 }); go(B, { py: 0, sq: .72, y: .5 }, 3.82, .22);
    go(B, { sq: 1.15 }, 4.08, .1); pose(B, 'belly', 4.1, .25); go(B, { rx: Math.PI / 2, look: 0 }, 4.12, .42, 'power1.inOut');
    go(B, { y: 4.6 }, 4.08, .46, 'power3.out'); to(cam, { ty: 2.6, d: 15 }, 4.05, .4); go(A, { hx: -.7, hy: 0, look: 0 }, 4.1, .2); go(T, { hx: -.8, hy: 0, look: 0 }, 4.1, .2);
    go(B, { sq: 1 }, 4.3, .2); go(B, { y: -.30, z: .5 }, 4.60, .30, 'power3.in'); to(cam, { ty: 1.25, d: 15, el: 15 }, 4.6, .4);
    to(P, { blob: 0, ball: 0 }, 4.89, .14, 'power2.out'); to(s, { pzs: .55 }, 4.88, .06); to(s, { pzs: 1 }, 4.94, .5, 'elastic.out(1,.35)'); to(s, { puff2: 1 }, 4.89, .95, 'none');
    go(B, { sq: 1.0, open: .5 }, 4.92, .1);
    pose(A, 'fly', 4.9, .12); jump(A, 4.9, .62, 1.9, topY(2), -2.05, -.75); pose(A, 'brace', 5.38, .14); squash(A, 5.52, .75);
    pose(T, 'cheer', 4.9, .12, { flap: 0 }); go(T, { py: 0 }, 4.9, .12); jump(T, 4.92, .70, 2.6, topY(1.9), 1.95, .15); go(T, { rx: -TAU }, 4.95, .6, 'none'); squash(T, 5.62, .7);
    pose(A, 'hips', 5.6, .2); go(A, { look: .5 }, 5.6, .2);

    /* ── 3. Соус ── */
    pose(B, 'idle', 5.72, .3); go(B, { rx: 0, y: .9 }, 5.7, .22, 'power2.out'); go(B, { y: topY(1.6), x: .15, z: -1.65 }, 5.92, .22, 'power2.in'); squash(B, 6.14); go(B, { look: .4 }, 6, .2);
    to(cam, { el: 17, d: 15.4, ty: 1.35, sx: .195 }, 5.7, .8);
    pose(A, 'point', 5.95, .25, { uR: [.55, .75, .5], fR: [.35, .82, .45], hy: .55, hx: -.25 }); go(A, { ry: .45 }, 5.95, .3);
    // ағынның жолы мен жайылуы симуляциядан алынады (_src/sauce.py), мұнда тек шөміштің келуі мен еңкеюі
    const D = sauceData(); to(s, { lk: 1 }, 5.85, .5, 'power3.out'); to(s, { lr: .24 }, 6.22, .22, 'sine.inOut'); to(s, { lr: .86 }, 6.44, 1.70, 'none'); to(s, { lr: .10 }, 8.18, .28, 'power2.out'); to(s, { lk: 0 }, 8.46, .42, 'power2.in');
    to(P, { sauce: 1 }, D.t0, (D.K - 1) * D.dt, 'none');
    // Тоқаш серфинг
    to(s, { board: 1 }, 6.35, .2, 'back.out(2)'); jump(T, 6.42, .46, .95, .5, 0, 0); tl.set(s, { surf: 1 }, 6.88); pose(T, 'brace', 6.6, .2); squash(T, 6.88, .82); go(T, { flap: .35 }, 6.95, .2);
    pose(B, 'idle', 6.6, .25);
    const off = D.at(8.25 - D.lag); tl.set(T.p, { x: off[0], z: off[1], y: .48 }, 8.24); tl.set(s, { surf: 0 }, 8.25); to(s, { board: 0 }, 8.36, .2, 'back.in(2)'); go(T, { flap: 0 }, 8.25, .1);
    pose(T, 'cheer', 8.25, .16); jump(T, 8.25, .42, 1.5, topY(1.9) + .04, 1.95, .35); go(T, { ry: -.3, rz: 0 }, 8.25, .3); squash(T, 8.67);

    /* ── 4. Ірімшік қары ── */
    to(cam, { el: 13, ty: 1.6, d: 15.6, sx: .20 }, 8.4, .8);
    pose(A, 'tongue', 8.75, .25); go(A, { ry: .1, look: 0 }, 8.75, .25); pose(T, 'tongue', 8.95, .25, { u: [.8, .3, .2], f: [.7, .6, .2] }); go(T, { look: 0 }, 8.9, .2); pose(B, 'look', 8.8, .25); go(B, { look: 0 }, 8.8, .2);
    to(P, { cheese: 1 }, 8.75, 2.15, 'none'); to(P, { chunk: 1 }, 9.5, 1.5, 'none');
    pose(B, 'shiver', 9.7, .25); go(B, { shake: 1 }, 9.8, .15); go(B, { shake: 0 }, 10.75, .15);
    pose(A, 'cheer', 10.1, .3, { open: .8 }); go(A, { ry: -TAU + .1 }, 10.1, .8, 'power1.inOut'); jump(T, 10.0, .4, 1.1, topY(1.9) + .06); jump(T, 10.45, .4, 1.0, topY(1.9) + .06); squash(T, 10.85, .8);

    /* ── 5. Пепперони ── */
    tl.set(A.p, { ry: .1 }, 10.95); pose(A, 'brace', 11.1, .2); pose(B, 'hips', 11.05, .25); go(B, { look: .3 }, 11, .2); pose(T, 'look', 11.1, .25);
    to(cam, { el: 19, d: 15.6, ty: 1.25, sx: .20 }, 10.95, .7);
    to(P, { pep: 1 }, 11.05, 1.7, 'none');
    go(A, { side: .34, hz: -.2 }, 11.5, .14); go(A, { side: -.32, hz: .2 }, 11.85, .16); go(A, { side: 0, hz: 0 }, 12.2, .2);
    pose(T, 'shiver', 11.75, .15, { hx: .2 }); go(T, { hatY: -.13, sq: .78 }, 11.75, .15); go(T, { hatY: 0, sq: 1 }, 12.5, .3, 'elastic.out(1,.5)'); pose(T, 'idle', 12.5, .2, { open: .3 });
    pose(B, 'hips', 12.3, .2, { smile: 1, open: .35, hx: -.1 }); to(s, { face: 1 }, 12.45, .26, 'power1.in');
    pose(B, 'flail', 12.70, .1, { hx: -.45, open: .2 }); go(B, { flap: 1, lean: -.42 }, 12.70, .12); go(B, { flap: 0, lean: 0 }, 13.05, .2); pose(B, 'idle', 13.05, .2); to(s, { face: 2 }, 13.0, .22, 'power2.in');
    go(A, { hy: .7 }, 12.8, .15); pose(T, 'cheer', 12.85, .2, { hy: -.4 });

    /* ── 6. Қараңғы → от ── */
    to(s, { light: 0, bg: 1 }, 13.22, .16, 'none'); [A, B, T].forEach((c) => { go(c, { dark: 1 }, 13.22, .16, 'none'); });
    tl.set(cam, { el: 5, d: 7.7, ty: 1.8, sx: .25, w: 5.7 }, 13.385); go(A, { x: -1.12, z: -.3 }, 13.385, .02); go(T, { x: 1.2, z: .5 }, 13.385, .02); go(B, { x: .12, z: -1.05 }, 13.385, .02);
    pose(A, 'brace', 13.3, .2, { lid: -.3, hy: .25 }); pose(B, 'brace', 13.3, .2, { lid: -.35 }); go(T, { hy: -.3 }, 13.3, .2); pose(T, 'brace', 13.3, .2, { lid: -.4 });
    go(A, { hy: -.3 }, 13.75, .2); go(B, { hy: .3 }, 13.8, .2); go(T, { hy: .35 }, 13.85, .2); go(B, { hy: -.2 }, 14.1, .15);
    to(s, { fire: 1 }, 14.42, .22, 'power3.out'); to(s, { light: .30 }, 14.42, .3); [A, B, T].forEach((c) => go(c, { dark: 0 }, 14.42, .15));
    to(cam, { el: 15, d: 15.6, ty: 1.55, sx: .19, w: 4.4 }, 14.42, .5);
    [[A, 0], [T, .06], [B, .1]].forEach(([c, d]) => {
      pose(c, 'flail', 14.46 + d, .1); jump(c, 14.46 + d, .3, 1.35, topY(2) + .05); go(c, { flap: .8 }, 14.5, .1);
      go(c, { run: 1, ry: Math.PI / 2 }, 14.74 + d, .12); go(c, { x: 11, z: 1.4 }, 14.82 + d, .85, 'power1.in'); go(c, { soot: 1 }, 14.9, .5); go(c, { y: .02 }, 15.1 + d, .3);
      tl.set(c.p, { vis: 0 }, 15.72 + d);
    });
    to(P, { bake: 1 }, 14.9, 2.4, 'sine.inOut'); to(P, { melt: 1 }, 15.0, 1.9, 'sine.inOut');
    to(s, { pzr: 2.5 }, 14.6, 3.2, 'sine.inOut'); to(cam, { el: 26, d: 13.2, ty: .45, sx: .235 }, 15.4, 1.0);
    to(s, { fire: .55 }, 16.6, .8);

    /* ── 7. Насыбайгүл ── */
    to(s, { fire: 0 }, 17.65, .35); to(s, { light: 1, bg: 0 }, 17.75, .35, 'none'); to(cam, { el: 11, d: 15.4, ty: 1.9, sx: .20 }, 17.7, .9);
    const shut = { lid: 1, squint: 1, browT: -.8, brow: -.2, part: 0, open: 0, press: .7, wide: .5, smile: -.1, shrug: .8 };
    tl.set(A.p, { ...flat('sooty', shut), x: -1.75, z: -3.9, y: -3.4, ry: .2, run: 0, flap: 0, vis: 1, look: .6, hatR: .12, scale: 1.22 }, 17.9); tl.set(B.p, { ...flat('sooty', shut), x: .45, z: -4.0, y: -3.2, ry: -.05, run: 0, flap: 0, vis: 1, look: .6, hatR: -.1, scale: 1.22 }, 17.9);
    pose(A, 'sooty', 18.62, .10, { lidR: 1 }); go(A, { lidR: 0 }, 18.80, .08); pose(B, 'sooty', 18.78, .10, { lidL: 1, wide: .40, open: .16 }); go(B, { lidL: 0 }, 18.98, .08);
    pose(A, 'look', 19.38, .3, { hx: -.28 }); pose(B, 'look', 19.46, .3, { hx: -.25 }); [A, B].forEach((c) => go(c, { look: 0 }, 19.38, .3));
    go(A, { y: -.25 }, 18.1, .4, 'back.out(1.8)'); go(B, { y: -.2 }, 18.25, .4, 'back.out(1.6)');
    tl.set(T.p, { ...flat('hang'), x: 1.4, z: .4, y: 7, ry: -.15, run: 0, flap: 0, vis: 1, look: .3, soot: 1 }, 17.95); tl.set(s, { leaf: 1 }, 17.95); to(P, { basil: 1 }, 18.35, 1.75, 'none');
    go(T, { y: topY(0) + .05 }, 18.1, 2.2, 'sine.inOut'); go(T, { x: -.5 }, 18.1, .75, 'sine.inOut'); go(T, { x: 1.3 }, 18.85, .75, 'sine.inOut'); go(T, { x: .3 }, 19.6, .7, 'sine.inOut');
    go(T, { rz: .22 }, 18.1, .4, 'sine.inOut'); go(T, { rz: -.22 }, 18.7, .6, 'sine.inOut'); go(T, { rz: .16 }, 19.4, .5, 'sine.inOut'); go(T, { rz: 0 }, 20.0, .3, 'sine.inOut');
    squash(T, 20.3, .8); pose(T, 'cheer', 20.32, .16); to(s, { leaf: 2 }, 20.3, .3, 'power2.in');
    pose(A, 'cheer', 20.35, .2); pose(B, 'cheer', 20.4, .2);

    /* ── 8. Қорап: пицца секіріп түседі, қақпақ жабылады, үшеуі үстіне қонады ── */
    to(cam, { el: 15, d: 22, ty: 2.5, sx: .185 }, 20.55, .6);
    to(s, { pzy: 6.2 }, 20.66, .42, 'power2.out'); to(s, { pzr: 2.5 + TAU }, 20.66, .8, 'none');
    pose(A, 'fly', 20.70, .15); pose(B, 'fly', 20.72, .15); pose(T, 'flail', 20.64, .15, { smile: .8 });
    [A, B].forEach((c) => { go(c, { sq: .8 }, 20.56, .12); go(c, { sq: 1.1 }, 20.68, .1); go(c, { sq: 1 }, 20.8, .2); });
    go(A, { y: 6.5, x: -2.3, z: -.4, ry: .15 }, 20.70, .55, 'power2.out'); go(B, { y: 7, x: .15, ry: 0, z: -.4 }, 20.74, .6, 'power2.out'); go(T, { y: 7.4, x: 2.2, z: .7, ry: -.2 }, 20.64, .7, 'power2.out'); go(T, { rz: TAU }, 20.64, 1.3, 'none');
    tl.set(s, { box: 1 }, 20.58); to(s, { boxx: 0 }, 20.70, .42, 'power3.out');
    to(cam, { el: 22, d: 21.4, ty: 1.75, sx: .185 }, 21.6, .8);
    to(s, { pzy: .10 }, 21.10, .26, 'power2.in'); to(s, { puff3: 1 }, 21.34, .7, 'none');
    to(s, { lid: 0 }, 21.42, .24, 'power2.in');
    [A, B, T].forEach((c) => tl.set(c.p, { scale: c === T ? 1.5 : 1.32 }, 21.42));
    const top = .99; const land = (c, x, z, at, p) => { go(c, { y: top }, at, .28, 'power2.in'); go(c, { x, z }, at, .28, 'none'); pose(c, p, at + .2, .16); squash(c, at + .28, .66); };
    land(B, .1, -2.05, 21.60, 'sit'); go(B, { py: -.44 }, 21.8, .14); land(A, -2.35, -2.3, 21.68, 'hips'); land(T, 2.35, -1.95, 21.76, 'cheer');
    to(s, { lid: .035 }, 21.88, .05); to(s, { lid: 0 }, 21.93, .25, 'elastic.out(1,.4)');
    [A, B, T].forEach((c) => go(c, { look: 1 }, 22.2, .2)); tl.set(T.p, { rz: 0 }, 22.0);
    pose(T, 'sit', 22.1, .2); go(T, { py: -.2 }, 22.1, .18);

    /* ── 9. Қорапты көтеріп, көліктердің арасымен жүгіреді ── */
    pose(B, 'brace', 23.32, .14); go(B, { py: 0 }, 23.32, .14); [A, B].forEach((c) => { go(c, { sq: .78 }, 23.34, .12); go(c, { sq: 1.1 }, 23.47, .08); go(c, { sq: 1 }, 23.56, .16); });
    [[A, -1.65, 3.55, .0], [B, 1.45, 3.65, .05]].forEach(([c, x, z, d]) => { pose(c, 'fly', 23.46 + d, .12, { open: .5, smile: .5 }); jump(c, 23.46 + d, .44, 3.4, 0, x, z); go(c, { scale: 1, ry: .6 }, 23.46 + d, .44); squash(c, 23.90 + d, .72); });
    to(cam, { el: 10, az: .34, d: 19, ty: 2.75, sx: .17, w: 5.6 }, 23.45, .8);
    to(s, { ride: 1 }, 23.38, .30, 'sine.inOut'); squash(T, 23.68, .78); go(T, { scale: 1.3, ry: 1.2 }, 23.5, .5); to(s, { boxs: .78 }, 23.5, .5); go(T, { py: -.16 }, 23.6, .2);
    const up = { gripL: 0, gripR: 0, hx: 0, smile: -.1, open: .1, brow: 0 };
    pose(A, 'hang', 23.94, .14, up); pose(B, 'hang', 23.97, .14, { ...up, u: [.55, .82, .1], f: [.12, 1, .1] }); go(A, { hatSq: .22, hatR: 0 }, 24.02, .1); go(B, { hatSq: .50, hatR: 0 }, 24.02, .1);
    go(A, { z: 2.75, x: -1.75, ry: 1.12 }, 23.96, .16, 'power2.out'); go(B, { z: 2.8, x: 1.35, ry: 1.0 }, 23.98, .16, 'power2.out');
    to(s, { boxy: 3.15 }, 23.96, .15, 'power2.out'); to(s, { boxy: 2.62, boxt: -.085, boxf: .05 }, 24.11, .12, 'power2.in'); [A, B].forEach((c) => squash(c, 24.22, .84));
    [A, B].forEach((c) => go(c, { run: 1, look: .3 }, 24.28, .15)); to(s, { carry: 1 }, 24.25, .3); to(s, { cars: 1 }, 23.75, .85, 'power2.out');
    go(A, { x: -2.05 }, 24.6, 1.1, 'sine.inOut'); go(A, { x: -1.6 }, 25.7, 1.1, 'sine.inOut'); go(B, { x: 1.7 }, 24.8, 1.0, 'sine.inOut'); go(B, { x: 1.25 }, 25.8, 1.0, 'sine.inOut');
    to(cam, { az: .46 }, 24.7, 2.3, 'sine.inOut');

    /* ── 10. Финал: қорап ашылады, итальянша сүйсінеді ── */
    to(s, { cars: 2 }, 26.95, .7, 'power2.in'); to(s, { carry: 0 }, 27.1, .15); [A, B].forEach((c) => { go(c, { run: 0 }, 27.1, .14); go(c, { sq: .78 }, 27.16, .12); go(c, { sq: 1.12, hatSq: 1 }, 27.28, .1); go(c, { sq: 1 }, 27.4, .2); });
    to(s, { boxy: 5.4, boxt: 0, boxf: 0 }, 27.28, .3, 'power2.out'); to(s, { boxs: .50 }, 27.3, .35); [A, B].forEach((c) => go(c, { scale: 1.12 }, 27.34, .4)); tl.set(T.p, { x: 1.05, y: 3.38, z: 1.13, rz: 0 }, 27.19); tl.set(s, { ride: 0 }, 27.195);
    to(cam, { el: 14, az: 0, d: 14.9, ty: 1.76, sx: .17, w: 5.7 }, 27.2, .75);
    pose(A, 'fly', 27.3, .12, { smile: .4 }); pose(B, 'fly', 27.32, .12, { smile: .4 }); pose(T, 'flail', 27.2, .12, { smile: .9 }); go(T, { scale: 1.2, py: 0 }, 27.2, .3); go(T, { rz: TAU }, 27.22, .62, 'none');
    jump(A, 27.32, .50, 3.6, 0, -3.0, -.35); jump(B, 27.34, .54, 3.0, 0, 2.78, .2); jump(T, 27.2, .74, 7.2, 0, -2.2, 1.75); go(A, { ry: .36 }, 27.4, .4); go(B, { ry: -.36 }, 27.4, .4); go(T, { ry: .34 }, 27.4, .4);
    to(s, { boxy: 0 }, 27.58, .2, 'power2.in'); to(s, { puff4: 1 }, 27.77, .8, 'none');
    squash(A, 27.82, .72); squash(B, 27.88, .68); squash(T, 27.94, .66); pose(A, 'hips', 27.78, .16); pose(B, 'idle', 27.84, .16); pose(T, 'idle', 27.9, .16, { smile: .8 }); tl.set(T.p, { rz: 0 }, 27.96);
    to(s, { lid: .03 }, 28.0, .05); to(s, { lid: -1.86 }, 28.06, .42, 'back.out(1.5)'); to(s, { steam: 1 }, 28.12, .5);
    to(s, { pzr: 2.5 + TAU + .9 }, 28.0, 2.6, 'sine.out');
    tl.set({}, {}, END);
    // барлық tween бастапқы мәнін дұрыс алуы үшін бір рет басынан аяғына жүргіземіз
    tl.progress(1).progress(0);
  }

  /** Скроллға және мәтінге байлау. */
  bind({ el, back, front, onDark, onStep }) {
    this.els = { back, front }; this.onDark = onDark;
    el.style.height = `${END * VH + 100}vh`;
    this.soft = !matchMedia('(prefers-reduced-motion: reduce)').matches; this.head = { t: 0 }; this.trigger = new Track(el); this.trigger.measure(innerHeight);
    this.beats = [...back.querySelectorAll('.beat')].map((n) => ({ n, r: BEATS[n.dataset.beat], a: n.querySelector('.duo span'), b: n.querySelector('.duo em'), p: n.querySelector('p'), k: null }));
    this.onStep = onStep; this.head.t = this.trigger.progress * END;
  }
  /** Скроллдың артынан жұмсақ ілеседі. */
  follow(dt) { const g = this.trigger.progress * END, d = g - this.head.t; this.head.t = !this.soft || Math.abs(d) < .0008 ? g : this.head.t + d * (1 - Math.exp(-dt * 6.5)); }
  scrollFor(t) { const tr = this.trigger; return tr.start + (tr.end - tr.start) * t / END; }

  text(t) {
    for (const b of this.beats) {
      const [i, o] = b.r, e = clamp((t - i) / .34), x = clamp((t - o) / .22), vis = e > 0 && x < 1;
      const key = vis ? e + x * 10 : -1; if (key === b.k) continue; b.k = key;
      b.n.style.visibility = vis ? 'visible' : 'hidden'; if (!vis) continue;
      const E = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, a = clamp(e * 1.6), c = clamp(e * 1.6 - .45), d = clamp(e * 2 - 1);
      b.a.style.transform = `translate3d(0,${(1 - E(a)) * 70 - x * 40}%,0)`; b.a.style.opacity = sst(0, .5, a) * (1 - x);
      b.b.style.transform = `translate3d(${(1 - E(c)) * -14 - x * 6}%,${-x * 40}%,0) rotate(${(1 - E(c)) * -7}deg)`; b.b.style.opacity = sst(0, .5, c) * (1 - x);
      if (b.p) b.p.style.opacity = d * (1 - x);
    }
  }

  frame(dt, time, camera, W, H, pointer) {
    const t = this.head.t, s = this.s, c = this.chefs, { aisha: A, bake: B, toqash: T } = c;
    if (this.keep) { Object.assign(T.p, this.keep); this.keep = null; } // серфинг пен қорап үстінде орнын кадр сайын есептейміз; timeline мәні бұзылмасын
    if (t !== this.last) { this.tl.time(t); this.last = t; this.text(t); this.onStep?.(t, s.bg); }
    const st = this.studio, L = s.light;

    // пицца
    const g = this.pz.g, bob = Math.abs(Math.sin(time * 15)) * .06 * s.carry;
    g.position.set(s.pzx, s.pzy + bob, s.pzz); g.rotation.set(0, s.pzr, 0); g.rotation.z = 0;
    g.quaternion.setFromEuler(_e.set(s.pzf, 0, s.pzt + Math.sin(time * 7.5) * .02 * s.carry)).multiply(_q.setFromAxisAngle(_y, s.pzr));
    const q = 1 / Math.sqrt(s.pzs), bs = t > 21.4 ? s.boxs : 1; g.scale.set(q * bs, s.pzs * bs * (t > 23 ? .86 : 1), q * bs); if (t > 23) g.position.y = .10 * bs; this.pz.apply();
    // Тоқаш серфте
    const keep = () => { const { x, y, z, ry, rz } = T.p; this.keep = { x, y, z, ry, rz }; };
    const D = sauceData(), F = this.pz.sauce.userData.field, top = (x, z) => topY(Math.hypot(x, z)) + F.sample(x, z), bp = this.bp;
    if (s.surf > .5) { // тақтай жаңа төгілген соустың бетімен жүреді: биіктігі мен еңісі сол беттен алынады
      keep(); const q = D.at(t - D.lag), v = D.vel(t - D.lag), l = Math.hypot(...v) || 1, vx = v[0] / l, vz = v[1] / l, k = sst(.4, 2, l), a = top(q[0] + vx * .4, q[1] + vz * .4), b = top(q[0] - vx * .4, q[1] - vz * .4), y = (a + b + top(...q)) / 3;
      bp.set(q[0], y + .035 + Math.sin(time * 4.3) * .012, q[1]); this.ba = k > .01 ? Math.atan2(-vz, vx) : this.ba ?? 0; this.bt = THREE.MathUtils.clamp((a - b) / .8, -.35, .35) + .05 * k; T.p.x = q[0]; T.p.z = q[1]; T.p.y = bp.y + .14; T.p.ry = vx * .75; T.p.rz = Math.sin(time * 3.2) * .08 - vx * .10 * k;
    } else if (t < 6.89) { bp.set(T.p.x, Math.max(T.p.y - .14, .19), T.p.z); this.ba = -.2; this.bt = 0; }
    this.board.visible = s.board > .01; this.board.position.copy(bp); this.board.rotation.set(T.p.rz * .6 * s.surf, this.ba ?? 0, this.bt ?? 0, 'YZX'); this.board.scale.setScalar(Math.max(s.board, .001) * 1.05);
    // қорап: көтергенде тербеледі, Тоқаш үстінде отырады
    this.box.visible = s.box > 0; this.box.position.set(s.boxx, s.boxy + bob, 0); this.box.scale.setScalar(s.boxs); this.box.rotation.set(s.boxf + Math.sin(time * 6.1) * .008 * s.carry, 0, s.boxt + Math.sin(time * 7.5) * .018 * s.carry); this.box.userData.lid.rotation.x = s.lid;
    if (s.ride > 0) { keep(); const k = s.ride, L = THREE.MathUtils.lerp; this.box.updateMatrix(); _v.set(1.35, .985, 1.45).applyMatrix4(this.box.matrix); T.p.x = L(T.p.x, _v.x, k); T.p.y = L(T.p.y, _v.y, k) + Math.sin(k * Math.PI) * 1.1; T.p.z = L(T.p.z, _v.z, k); T.p.rz = s.boxt * k; }
    if (this.pour.imp.z > .1) for (const k of [A, B]) if (Math.sin(time * 1.1 + k.phase * 2) > -.5) k.eyeT.copy(this.pour.imp).setY(.3); // ағынға қарап тұрады
    if (t > 27.9) for (const k of [A, B, T]) if (Math.sin(time * .9 + k.phase * 2) > -.45) k.eyeT.set(s.boxx, .6, .4); // пиццадан көз алмайды

    for (const k of [A, B, T]) { k.act = null; for (const [a, b, n] of ACTS[k.name]) if (t >= a && t < b) k.act = n; k.apply(dt, time); }
    for (const m of this.smoke) { const k = m.userData.c, on = t > 17.9 && k.p.vis > .5 ? k.p.soot * L * (t < 23.3 ? 1 : 0) : 0; if (on > .02) { k.bones.hat.updateWorldMatrix(true, false); k.bones.hat.localToWorld(_v.set(...HAT[k.name])); } m.userData.set(_v, on, time, k.p.scale); }

    // шөміш пен соус
    this.ladle.userData.portrait(W / H < 1.05);
    this.pour.frame(t, time, this.pz.sauce.userData, { tilt: s.lr, k: s.lk, lipY: 3.78, away: t < 7.3 ? [6, 9.8] : [7, 9.6] });

    // жапырақ-парашют
    this.leaf.visible = s.leaf > 0; if (s.leaf > 0) {
      const k = clamp(s.leaf - 1), hy = T.p.y + 1.62; const sw = Math.sin(time * 1.6) * .05;
      this.leaf.position.set(THREE.MathUtils.lerp(T.p.x - Math.sin(T.p.rz) * 1.6, -.75, k), THREE.MathUtils.lerp(hy, topY(0) + .28, k), THREE.MathUtils.lerp(T.p.z, .75, k));
      this.leaf.rotation.set(sw + k * .06, 1.35 + k * .6 + (k > 0 ? s.pzr - 2.5 : 0), T.p.rz * (1 - k), 'ZYX'); this.leaf.scale.setScalar(1 - k * .32);
      if (t > 20.6) { _v.set(-.75, topY(0) + .28, .75).applyAxisAngle(_y, s.pzr - 2.5); g.updateMatrixWorld(); this.leaf.position.copy(_v.applyAxisAngle(_y, -(s.pzr))).applyMatrix4(g.matrixWorld); this.leaf.quaternion.setFromEuler(_e.set(s.pzf, 0, s.pzt)).multiply(_q.setFromAxisAngle(_y, 1.95 + s.pzr - 2.5)); this.leaf.scale.setScalar(.68 * bs); }
    }

    // беттегі пепперони
    const f = Math.min(s.face, 1), ff = Math.max(s.face - 1, 0); this.facePep.visible = f > 0 && ff < .99; this.facePep.position.set(0, THREE.MathUtils.lerp(2.4, .27, f) - ff * ff * 1.9, THREE.MathUtils.lerp(7, .50, f) + ff * .5); this.facePep.rotation.set(Math.PI / 2 + (1 - f) * 9 - ff * 1.4, 0, 0); this.facePep.scale.setScalar(1.05);

    // пицца қорап ішінде: қақпақ жабық кезде көрсетпейміз
    const shutBox = t > 21.5 && s.lid > -.36; this.box.userData.note(t > 25); this.pz.g.visible = t > .9 && !shutBox; if (shutBox) this.leaf.visible = false;
    for (const m of this.steam) { const o = m.userData.o; m.userData.set(_v.set(s.boxx + o[0], .55 + s.boxy, o[1]), s.steam * o[2] * 1.25, time * .72, .92); }

    // көше қозғалысы; көлеңке камерасы тек осы сахнада кеңейеді
    this.traffic.frame(s.cars, time, 6.4, camera); const sc = st.key.shadow.camera, wide = this.traffic.g.visible; if (this.wide !== wide) { this.wide = wide; Object.assign(sc, wide ? { left: -15, right: 11, top: 11, bottom: -7.5 } : { left: -6.5, right: 6.5, top: 6.5, bottom: -4.55 }); sc.updateProjectionMatrix(); }

    // от пен жарық
    const fl = .86 + .14 * Math.sin(time * 17) * Math.sin(time * 11.3); const U = this.fire.userData.U; U.uT.value = time; U.uK.value = s.fire; this.fire.visible = s.fire > .01;
    this.glow.intensity = 95 * s.fire * fl; this.glow2.intensity = 75 * s.fire * fl;
    st.key.intensity = 2.5 * L; st.rim.intensity = .9 * L; this.scene.environmentIntensity = .72 * L + .10 * s.fire; st.floor.material.opacity = .20 * L;

    this.puffs[0].userData.set(s.puff1, 2.6, 0, .5); this.puffs[1].userData.set(s.puff2, 3.4, 0, 0); this.puffs[2].userData.set(s.puff3, 4.2, 0, 0); this.puffs[3].userData.set(s.puff4, 2.4, 0, 0);
    // жанасу көлеңкелері
    const bl = this.blobs, onP = t > 3.1 && t < 14.9, onB = t > 21.6 && t < 23.62, set = (b, ch, k) => { const h = Math.max(ch.p.y - (onP ? .17 : onB ? .99 : 0), 0); b.visible = ch.p.vis > .5 && ch.p.y > -.5 && L > .02; b.position.set(ch.p.x, (onP ? .19 : onB ? 1.0 : .005) , ch.p.z); b.material.opacity = k * L * clamp(1 - h * .5); b.scale.setScalar((ch === B ? 1.02 : .62) * (1 + h * .25)); };
    set(bl.A, A, .5); set(bl.B, B, .55); set(bl.T, T, .5); if (t > 3 && t < 4.95) bl.A.visible = bl.B.visible = bl.T.visible = false;
    const pr = t < 3.1 ? 1.75 : t < 4.9 ? 2.9 : 4.1; bl.P.visible = L > .02 && t > .55; bl.P.position.set(s.boxx < 8 && s.box ? s.boxx : 0, .003, s.pzz); bl.P.scale.setScalar(s.box && t > 20.7 ? 5.3 * s.boxs : pr * (t < 1.35 ? .4 + .6 * s.shadow : 1)); bl.P.material.opacity = L * (t < 1.35 ? s.shadow * .55 : .6 * clamp(1 - (t > 21.4 ? s.boxy : s.pzy) * .22, .25, 1));

    this.camera(camera, W, H, pointer, time);
    const bg = Math.round(255 * (1 - s.bg)); this.els.back.style.backgroundColor = s.bg > .001 ? `rgb(${bg},${bg},${bg})` : ''; this.onDark?.(s.bg > .5);
  }

  camera(camera, W, H, pointer, time) {
    const c = this.cam, asp = W / H, port = asp < 1.05, fov = 26, tan = Math.tan(fov * Math.PI / 360);
    let d = c.d; if (port) d = Math.max(c.d * 1.02, (c.w + (c.d - 11) * .62) / (2 * tan * asp)); else if (asp < 1.6) d *= 1 + (1.6 - asp) * 1.15;
    const el = THREE.MathUtils.degToRad(c.el + pointer.y * -1.6), az = c.az + pointer.x * .045;
    camera.fov = fov; camera.aspect = asp; camera.near = .5; camera.far = 90;
    camera.position.set(c.tx + Math.sin(az) * Math.cos(el) * d, c.ty + Math.sin(el) * d, c.tz + Math.cos(az) * Math.cos(el) * d); camera.lookAt(c.tx, c.ty, c.tz);
    const sx = port ? 0 : c.sx * clamp((asp - 1) / .3, .5, 1), sy = port ? .13 : .02; camera.setViewOffset(W, H, -sx * W, -sy * H, W, H); camera.updateProjectionMatrix();
  }
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1), _v = new THREE.Vector3();
