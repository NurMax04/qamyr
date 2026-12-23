// Аспаздар бөлімі: үш түсті баған, әрқайсысында өз кейіпкері. Экран пикселін әлем координатына аударамыз.
import * as THREE from 'three';
import gsap from 'gsap';
import { flat } from './scene/chef.js';
import { blob } from './scene/studio.js';

const REST = { aisha: ['hips', {}], bake: ['hips', {}], toqash: ['idle', { smile: .7 }] };
const LIVE = { aisha: 'posePic', bake: 'proud', toqash: 'hatfix' };
const ACT = { aisha: ['point', { uR: [.55, .75, .5], fR: [.35, .82, .45], uL: [.8, -.6, -.2], fL: [-.62, -.72, .3], gripL: 1 }], bake: ['cheer', {}], toqash: ['cheer', {}] };

export class Crew {
  constructor(studio, chefs) {
    Object.assign(this, studio.makeScene({ floor: false, size: 7 })); this.chefs = chefs; this.on = false;
    this.mates = [...document.querySelectorAll('.mate')].map((el) => ({ el, c: chefs[el.dataset.chef], id: el.dataset.chef, blob: blob(el.dataset.chef === 'bake' ? 1.15 : .72, .75), drop: 0 }));
    this.mates.forEach((m) => {
      this.scene.add(m.blob); const go = () => this.act(m), rest = () => this.rest(m);
      m.el.addEventListener('pointerenter', go); m.el.addEventListener('focus', go); m.el.addEventListener('pointerleave', rest); m.el.addEventListener('blur', rest); m.el.addEventListener('click', () => { this.act(m); this.hop(m.c); });
    });
  }
  act(m) { if (!this.on) return; this.focus = m; gsap.to(m.c.p, { ...flat(...ACT[m.id]), duration: .35, ease: 'back.out(1.6)', overwrite: true }); this.hop(m.c); }
  rest(m) { if (!this.on) return; if (this.focus === m) this.focus = null; gsap.to(m.c.p, { ...flat(...REST[m.id]), duration: .5, ease: 'power2.out', overwrite: true }); }
  hop(c) { gsap.killTweensOf(c.fx); gsap.timeline().to(c.fx, { sq: .82, duration: .08 }).to(c.fx, { y: .55, sq: 1.08, duration: .2, ease: 'power2.out' }).to(c.fx, { y: 0, duration: .18, ease: 'power2.in' }).to(c.fx, { sq: .84, duration: .06 }).to(c.fx, { sq: 1, duration: .6, ease: 'elastic.out(1.1,.4)' }); }

  enter() {
    if (this.on) return; this.on = true;
    // тарихтың timeline-ы m.c.p нысанына байланған, сондықтан мұнда көшірмесімен жұмыс істейміз
    this.mates.forEach((m) => { m.own = m.c.p; const { _gsap, ...copy } = m.own; m.c.p = copy; m.c.fresh = true; });
    const rows = this.mates[0].el.offsetWidth > innerWidth * .7;
    this.mates.forEach((m, i) => {
      this.scene.add(m.c.root); Object.assign(m.c.p, flat(...REST[m.id]), { rx: 0, rz: 0, sq: 1, scale: 1, hatY: 0, hatR: 0, hatX: 0, hatSq: 1, soot: 0, run: 0, flap: 0, dark: 0, shake: 0, vis: 1, look: 1, ry: 0, z: 0 });
      if (!this.seen && !rows) { m.drop = 9; // телефонда бөлімдер бірінің астында бірі: жоғарыдан түссе, басқаның бөлімі арқылы құлап өтеді
        gsap.to(m, { drop: 0, duration: .5, delay: .15 + i * .13, ease: 'power2.in', onComplete: () => { gsap.fromTo(m.c.fx, { sq: .6 }, { sq: 1, duration: .8, ease: 'elastic.out(1.1,.38)' }); } }); }
    }); this.seen = true;
  }
  leave(world) { if (!this.on) return; this.on = false; this.focus = null; this.mates.forEach((m) => { gsap.killTweensOf(m.c.p); gsap.killTweensOf(m); gsap.killTweensOf(m.c.fx); Object.assign(m.c.fx, { y: 0, sq: 1, ry: 0 }); m.drop = 0; m.c.p = m.own; m.c.fresh = true; world.add(m.c.root); }); }

  /** cTop, CH — canvas-тың экрандағы төбесі мен биіктігі: камера экраннан тыс қорды да салады. */
  frame(dt, time, W, H, eye, cTop = 0, CH = H) {
    const c = this.camera, first = this.mates[0].el.getBoundingClientRect(), rows = first.width > W * .7;
    const ppu = rows ? Math.min(first.height * .26, W * .30) : Math.min(first.height * .186, first.width * .40), tan = Math.tan(8 * Math.PI / 180), d = H / ppu / (2 * tan);
    c.fov = 16; c.aspect = W / H; c.setViewOffset(W, H, 0, cTop, W, CH); c.near = 1; c.far = d + 40; c.position.set(0, 0, d); c.lookAt(0, 0, 0); c.updateProjectionMatrix();
    for (const m of this.mates) {
      const r = m.el.getBoundingClientRect(), cx = rows ? r.left + r.width * (m.id === 'bake' ? .27 : .74) : r.left + r.width / 2, fy = r.top + r.height * (rows ? .93 : .715), p = m.c.p;
      p.x = (cx - W / 2) / ppu; const y = -(fy - H / 2) / ppu; p.y = y + m.drop; p.ry = rows ? 0 : -p.x * .06;
      m.blob.position.set(p.x, y + .02, 0); m.blob.rotation.x = -Math.PI / 2 + .16; m.blob.material.opacity = .75 * Math.max(0, 1 - (m.drop + m.c.fx.y) * .5);
      if (this.focus && this.focus !== m) m.c.eyeT.set(this.focus.c.p.x, this.focus.c.p.y + 1.6, 1.6); else m.c.eyeT.set(eye.x / ppu, eye.y / ppu, 6);
      m.c.act = this.focus === m ? (m.id === 'aisha' ? 'wave' : 'pump') : LIVE[m.id]; m.c.apply(dt, time);
    }
  }
}
