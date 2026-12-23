// Кадр жылдамдығын қадағалайды: 50 FPS-тен түсе бастаса, сурет ажыратымдылығын азайтады, бос қуат қалса қайтарады.
// Өлшем ауысқан сәтте canvas қайта құрылады, сондықтан сирек ауыстырамыз: төмен — бірден керекті деңгейге, жоғары — тек скролл тоқтап тұрғанда.
const SLOW = 1000 / 52, FAST = 1000 / 57, WIN = 18;
export class Governor {
  /** levels — пиксель тығыздығының баспалдағы, үлкенінен кішісіне. set(r) — қолдану. */
  constructor(levels, set) { Object.assign(this, { levels, set, i: 0, w: [], rest: 0, good: 0, now: 0, last: null, flat: 0, target: SLOW, until: 0, hold: 8000, upAt: -1e9 }); }
  get ratio() { return this.levels[this.i]; }
  go(i) { i = Math.max(0, Math.min(this.levels.length - 1, i)); if (i === this.i) return false; this.i = i; this.w.length = 0; this.rest = 6; this.good = 0; this.set(this.levels[i]); return true; }
  /** ms — алдыңғы кадрдан бері өткен уақыт, idle — адам айналдырмай тұр ма. */
  frame(ms, idle = true) {
    this.now += ms; if (ms > 250) { this.w.length = 0; this.rest = 6; return; } if (this.rest > 0) { this.rest--; return; }
    if (this.w.push(ms) < WIN) return; this.w.sort((a, b) => a - b); const k = WIN - 3, m = this.ms = this.w.slice(0, k).reduce((a, b) => a + b) / k; this.w.length = 0; // бір-екі кездейсоқ кідіріс есепке алынбайды
    if (m > this.target) {
      // азайтқаннан пайда болмаса (телефонның қуат үнемдеу режимі 30 FPS-ке шектейді), суретті бекер бұзбаймыз
      if (this.last != null && m > this.last * .94) this.flat++; else this.flat = 0; this.last = m; this.good = 0;
      if (this.flat >= 2 && Math.abs(m - 33.3) < 1.6) { this.target = 40; this.flat = 0; this.last = null; this.go(this.i - 3); return; }
      const want = this.ratio * Math.max(Math.sqrt(15.5 / m), .72); let i = this.i + 1; while (i < this.levels.length - 1 && this.levels[i] > want) i++;
      if (this.now - this.upAt < 12000) this.hold = Math.min(Math.max(this.hold * 2.5, 60000), 300000); // жоғарылатып көріп, үлгермесе, келесі талпынысты кейінге қалдырамыз: сурет жиі «жыпылықтамайды»
      this.until = this.now + this.hold; this.failed = true; this.go(i);
    } else {
      this.last = null; this.flat = 0; if (m > FAST) { this.good = 0; return; }
      if (++this.good > (this.failed ? 14 : 5) && idle && this.i > 0 && this.now > this.until) { this.upAt = this.now; this.go(this.i - 1); }
    }
  }
}
