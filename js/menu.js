// Мәзір: сол жақта атаулар, оң жақта тірі пицца. Таңдағанда пицца лақтырылып, топпингі ауысады.
import * as THREE from 'three';
import gsap from 'gsap';
import { Pizza } from './scene/pizza.js';
import { buildSet, SETS } from './scene/toppings.js';
import { blob } from './scene/studio.js';
import { breathe } from './scene/chef.js';

const SCALE = { 25: .84, 30: 1, 40: 1.17 };

export class Menu {
  constructor(studio, { lite, shop }) {
    Object.assign(this, studio.makeScene({ size: 5 }));
    this.pz = new Pizza({ seed: 11, low: lite }); Object.assign(this.pz.p, { ball: 0, sauce: 1, bake: 1, melt: 1 }); this.pz.apply();
    this.holder = new THREE.Group(); this.holder.add(this.pz.g); this.scene.add(this.holder);
    this.shadow = blob(4.1, .5); this.scene.add(this.shadow);
    this.sets = {}; this.cur = null; this.v = { y: 0, rx: 0, spin: 0, s: SCALE[shop.size], sq: 1 }; this.rot = 0; this.vel = .12; this.shown = false;
    this.view = document.getElementById('menuView'); this.dish = shop.dish;
    Object.assign(shop.on, { select: (d) => this.select(d), size: (n) => gsap.to(this.v, { s: SCALE[n], duration: .8, ease: 'elastic.out(1,.5)' }), add: () => this.hop(.9, .55) });
    this.drag();
  }
  /** Алты пиццаның топпингін жинайды. */
  async prepare() { for (const id of Object.keys(SETS)) { const s = this.sets[id] = buildSet(id, this.pz.U); s.g.visible = false; this.pz.g.add(s.g); await breathe(); } this.cur = this.sets[this.dish.id]; this.cur.g.visible = true; Object.assign(this.pz.p, { sauce: SETS[this.dish.id].sauce, full: SETS[this.dish.id].full || 0 }); }
  hop(h, d) { gsap.timeline().to(this.v, { y: h, duration: d * .5, ease: 'power2.out' }).to(this.v, { y: 0, duration: d * .5, ease: 'power2.in' }).fromTo(this.v, { sq: .9 }, { sq: 1, duration: .5, ease: 'elastic.out(1,.4)' }); }

  enter() {
    if (this.shown) return; this.shown = true;
    const low = innerWidth < innerHeight; gsap.fromTo(this.v, low ? { y: 2.6, rx: -.5, spin: -2 } : { y: 7, rx: -1.2, spin: -3 }, // телефонда атаулардың үстімен құламасын
      { y: 0, rx: 0, spin: 0, duration: 1.1, ease: 'bounce.out' }); this.drop(this.cur, .55);
  }
  drop(set, delay = 0) { const o = { p: 0 }; set.g.visible = true; set.set(0, 0); set.tw?.kill(); set.tw = gsap.to(o, { p: 1, delay, duration: 1.25, ease: 'none', onUpdate: () => set.set(o.p, 0) }); }

  select(d) {
    if (d === this.dish) return; const id = d.id; this.dish = d; if (!this.cur) return;
    const old = this.cur, next = this.cur = this.sets[id], v = this.v, P = this.pz.p; this.tl?.progress(1);
    const g = { k: 0 };
    this.tl = gsap.timeline()
      .to(v, { y: 2.3, duration: .38, ease: 'power2.out' }, 0).to(v, { spin: '+=' + Math.PI * 2, duration: .95, ease: 'power2.inOut' }, 0).to(v, { rx: -.5, duration: .3 }, 0)
      .to(g, { k: 1, duration: .3, onUpdate: () => old.set(1, g.k), onComplete: () => { old.tw?.kill(); old.g.visible = false; } }, .05)
      .to(P, { sauce: SETS[id].sauce, full: SETS[id].full || 0, duration: .35 }, .15)
      .to(v, { y: 0, duration: .34, ease: 'power2.in' }, .5).to(v, { rx: 0, duration: .3 }, .5)
      .fromTo(v, { sq: .86 }, { sq: 1, duration: .6, ease: 'elastic.out(1,.4)', immediateRender: false }, .84)
      .add(() => this.drop(next), .5);
  }

  /** Пиццаны саусақпен не тышқанмен айналдыру. Көлденең тартқаны анық болғанда ғана басталады: бетті төмен айналдырғандағы қол дірілі пиццаны жұлқымайды. */
  drag() {
    const el = this.view; let x = 0, y = 0, down = false, on = false; this.isDrag = () => on;
    el.addEventListener('pointerdown', (e) => { down = true; on = false; x = e.clientX; y = e.clientY; });
    el.addEventListener('pointermove', (e) => {
      if (!down) return; const dx = e.clientX - x;
      if (!on) { if (Math.abs(dx) < (e.pointerType === 'mouse' ? 3 : 12) || Math.abs(dx) < Math.abs(e.clientY - y) * 1.5) return; on = true; x = e.clientX; el.setPointerCapture(e.pointerId); el.classList.add('is-drag'); return; }
      x = e.clientX; const d = dx * .0075; this.rot += d; this.vel += (Math.max(-6, Math.min(6, d * 60)) - this.vel) * .5;
    });
    const up = () => { down = on = false; el.classList.remove('is-drag'); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }

  frame(dt, time, W, H, pointer) {
    const v = this.v; if (!this.isDrag()) { this.vel += (.12 - this.vel) * (1 - Math.exp(-dt * 1.8)); this.rot += this.vel * dt; }
    this.pz.apply(); const sq = v.sq, q = 1 / Math.sqrt(sq);
    this.pz.g.rotation.y = this.rot + v.spin; this.pz.g.scale.set(q, sq, q);
    this.holder.position.y = v.y; this.holder.rotation.x = v.rx; this.holder.scale.setScalar(v.s);
    this.shadow.material.opacity = .55 * Math.max(0, 1 - v.y * .16); this.shadow.scale.setScalar(4.15 * v.s * (1 + v.y * .05));
    const c = this.camera, asp = W / H, port = asp < 1.05, tan = Math.tan(13 * Math.PI / 180), d = port ? 8.4 / (2 * tan * asp) : Math.max(12.7, 12.6 * 1.6 / Math.max(asp, 1.2));
    const el = (port ? 44 : 40) * Math.PI / 180 - pointer.y * .03, az = pointer.x * .06; c.fov = 26; c.aspect = asp;
    c.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d); c.lookAt(0, .2, 0);
    c.setViewOffset(W, H, (port ? 0 : -.245) * W, (port ? -.07 : -.01) * H, W, H); c.updateProjectionMatrix();
  }
}
