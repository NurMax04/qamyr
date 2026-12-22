// Кейіпкердің «ісі»: скролл тұрған кезде де әр аспаз өз жұмысымен айналысады.
// Әр функция q-дағы позаны w салмағымен өзгертеді, сондықтан поза мен іс бір-біріне жатық ауысады.
const S = Math.sin, C = Math.cos, up = (x) => Math.max(0, x), PI2 = Math.PI * 2;
const h1 = (n) => { const x = S(n * 127.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
/** Жұмсақ кездейсоқ толқын, −1…1. */
export function noise(x) { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return h1(i) * (1 - k) + h1(i + 1) * k; }
const mix = (q, k, v, w) => { q[k] = (q[k] ?? 0) + (v - (q[k] ?? 0)) * w; };
const face = (q, o, w) => { for (const k in o) mix(q, k, o[k], w); };
const arm = (q, s, u, f, w) => { for (let i = 0; i < 3; i++) { mix(q, 'u' + s + i, u[i], w); mix(q, 'f' + s + i, f[i], w); } };
const ss = (a, b, x) => { const k = Math.min(1, up((x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Цикл ішіндегі «сәт»: a-да басталып, b-да бітеді, шеттері жұмсақ. */
const beat = (t, len, a, b, e = .3) => { const x = ((t % len) + len) % len; return ss(a, a + e, x) * (1 - ss(b - e, b, x)); };
const pulse = (t, f) => up(S(t * PI2 * f)) ** 2;

/** Қолды нүктеге жеткізу (екі буынды IK). p — арқа сүйегінің кеңістігінде, ext — саусақ ұшының білектен қашықтығы, h — шынтақ қай жаққа бүгіледі. */
const V3 = (o) => ({ x: o.x, y: o.y, z: o.z }), sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, len = (a) => Math.sqrt(dot(a, a));
function reach(c, q, s, p, ext, w, h = [.75, -1, .25]) {
  const k = s === 'L' ? 1 : -1, a = V3(c.bones['arm' + s].position), b = c.bind, L1 = len(sub(b['fore' + s], b['arm' + s])), L2 = len(sub(b['hand' + s], b['fore' + s])) + ext * c.meta.hand;
  const v = sub(p, a), l = len(v), D = Math.min(L1 + L2 - .01, Math.max(Math.abs(L1 - L2) + .01, l)), n = { x: v.x / l, y: v.y / l, z: v.z / l }, ca = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const H = { x: h[0] * k, y: h[1], z: h[2] }, dn = dot(H, n), o = { x: H.x - n.x * dn, y: H.y - n.y * dn, z: H.z - n.z * dn }, ol = len(o) || 1;
  const e = { x: (n.x * ca + o.x / ol * sa) * L1, y: (n.y * ca + o.y / ol * sa) * L1, z: (n.z * ca + o.z / ol * sa) * L1 }, f = { x: (n.x * D - e.x) / L2, y: (n.y * D - e.y) / L2, z: (n.z * D - e.z) / L2 };
  arm(q, s, [k * e.x / L1, e.y / L1, e.z / L1], [k * f.x, f.y, f.z], w);
}
/** Бастың үстіндегі нүкте (бет координаты) → арқа кеңістігі: бас қозғалса, қол да соңынан ереді. */
function onHead(c, x, y, z) {
  const h = c.bones.head, H = c.meta.H, b = c.bind.head, Q = h.quaternion, px = H[0] + x - b.x, py = H[1] + y - b.y, pz = H[2] + z - b.z;
  const tx = 2 * (Q.y * pz - Q.z * py), ty = 2 * (Q.z * px - Q.x * pz), tz = 2 * (Q.x * py - Q.y * px);
  return { x: h.position.x + px + Q.w * tx + Q.y * tz - Q.z * ty, y: h.position.y + py + Q.w * ty + Q.z * tx - Q.x * tz, z: h.position.z + pz + Q.w * tz + Q.x * ty - Q.y * tx };
}
const hold = (q, k, w) => { if (w > .35) { q['grip' + k.slice(-1)] = 0; q[k] = 1; } }; // қол пішінін ауыстыру

export const ACTS = {
  // ── кездесу ──
  wave(q, w, t) { // Айша қол бұлғайды, арасында қолын түсіріп күледі
    const k = beat(t, 6.4, .2, 4.0, .5) * w, a = S(t * 8.2);
    arm(q, 'R', [.62, .10, .34], [.30 + a * .34, .92, .24], k); q.twR += a * .22 * k; q.wristR = a * .18 * k; q.gripR *= 1 - k;
    face(q, { smile: .95, part: .9, open: .10, brow: .45, squint: .45, asym: .1 }, k); q.hz += .10 * k + S(t * 4.1) * .02 * k; q.side += -.05 * k; q.sway = .5 * k;
    const b = beat(t, 6.4, 4.1, 6.5, .5) * w; arm(q, 'R', [.36, -.80, .46], [-.34, .74, .56], b); face(q, { smile: .55, asym: .5, brow: .25, squint: .3 }, b); q.hz -= .10 * b; q.hy += .14 * b + S(t * 2) * .04 * b; q.wristR = (q.wristR || 0) + S(t * 6) * .25 * b;
  },
  proud(q, w, t) { // Бәке: кеудесін керіп, мұртын қозғайды, бір қасын көтереді
    const huff = beat(t, 7.2, 1.0, 3.0, .7) * w, sm = beat(t, 7.2, 3.6, 6.6, .4) * w;
    q.lean -= .05 * w + .09 * huff; q.hx -= .07 * huff; q.shrug += .7 * huff; face(q, { puff: .55, press: .7, browT: -.5, smile: .1 }, huff);
    face(q, { smile: .7, asym: .8, cock: .9, squint: .4 }, sm); q.stache = S(t * 9) * .9 * sm + S(t * 3) * .3 * w; q.hz += .07 * sm;
  },
  hatfix(q, w, t) { // Тоқаш: үлкен қалпағы көзіне түсе береді, екі қолдап түзейді
    const L = 7.6, slip = beat(t, L, .4, 3.1, .9) * w, hands = beat(t, L, 2.0, 3.9, .35) * w, joy = beat(t, L, 3.7, 6.8, .35) * w;
    q.hatT = .05 * slip * (1 - hands * .5); q.hatY -= .034 * slip; q.hx += .13 * slip; face(q, { brow: -.15, cock: 0, browT: -.25, lid: .1, smile: -.1, asym: -.7, press: .4 }, slip * (1 - hands));
    arm(q, 'L', [.62, .60, .42], [-.16, .92, .28], hands); arm(q, 'R', [.62, .60, .42], [-.16, .92, .28], hands); q.gripL *= 1 - hands; q.gripR *= 1 - hands;
    const b = Math.abs(S(t * 6.2)); q.sq *= 1 + (b - .5) * .035 * joy; q.y += b * .05 * joy; face(q, { smile: 1, part: 1, open: .22, brow: .5, squint: .5 }, joy); q.footL += .25 * b * joy; q.footR += .25 * b * joy;
  },
  // ── аспанға ұшу ──
  swim(q, w, t, c) { // ауада тыпырлайды, әр мүшесі әр ырғақта
    const p = c.phase, a = S(t * 6.1 + p), b = C(t * 5.3 + p * 2);
    q.tL2 += a * .5 * w; q.tR2 -= a * .5 * w; q.sL2 -= b * .45 * w; q.sR2 += b * .45 * w; q.side += S(t * 3.1 + p) * .14 * w; q.twist += b * .16 * w; q.hz += a * .12 * w; q.hy += S(t * 2.3 + p) * .25 * w;
    q.open += S(t * 9 + p) * .10 * w; q.lid += noise(t * 3 + p) * .15 * w;
  },
  // ── қамырда ──
  dizzy(q, w, t) { q.hx += S(t * 2.4) * .08 * w; q.hz += C(t * 2.4) * .16 * w; q.side += S(t * 1.6) * .05 * w; face(q, { lidL: .35, lidR: .1, browT: .5, smile: -.05, part: .7, open: .12 }, w); },
  think(q, w, t) { // Айша иегін ұстап, басын шайқайды
    arm(q, 'R', [.34, -.78, .52], [-.42, .72, .55], w); arm(q, 'L', [.40, -.80, .44], [-.80, .06, .60], w); q.gripR = w > .5 ? 1 : q.gripR;
    q.hz += .12 * w; q.hy += S(t * 2.2) * .10 * w; face(q, { browT: -.35, cock: .8, press: .55, asym: .5, smile: 0, squint: .4 }, w);
  },
  smug(q, w, t) { const l = pulse(t, 2.4) * beat(t, 4.6, .4, 3.2, .4) * w; q.sq *= 1 - l * .022; q.shrug += l * .5; q.hx -= .05 * w + l * .05; face(q, { smile: .95, part: 1, squint: .7, brow: .3, open: .12 + l * .25 }, w); q.stache = S(t * 10) * .5 * w; },
  // ── соус ──
  conduct(q, w, t) { // Айша дирижёрша: «аздап, аздап… болды»
    const a = t * 2.7; arm(q, 'R', [.58 + S(a) * .12, -.18 + C(a) * .22, .56], [.34 + S(a - .5) * .42, .62 + C(a - .5) * .36, .60], w); q.gripR = 0; q.wristR = S(a - 1) * .35 * w;
    arm(q, 'L', [.70, -.56, .16], [-.50, -.66, .40], w); q.hy += S(a - .3) * .12 * w; q.side += S(a) * .05 * w; q.sway = S(a * .5) * .8 * w; face(q, { brow: .5 + S(a) * .25, squint: .3, part: .9, smile: .55, open: .14 + up(S(a * 1.5)) * .14 }, w);
  },
  beckon(q, w, t) { // Бәке: «құй, құй!» деп екі қолымен шақырады
    const a = S(t * 5.4), b = S(t * 5.4 - .7); arm(q, 'L', [.62, -.40, .52], [.18, .55 + a * .42, .72 - a * .3], w); arm(q, 'R', [.62, -.44, .50], [.18, .50 + b * .42, .74 - b * .3], w); q.wristL = -.4 * a * w; q.wristR = -.4 * b * w;
    q.lean += (.03 + a * .025) * w; q.hx -= .10 * w; q.sway = S(t * 1.7) * .8 * w; face(q, { smile: .85, part: 1, open: .22 + up(S(t * 5.4)) * .25, brow: .55, squint: .5 }, w);
  },
  surf(q, w, t) { // тепе-теңдік: қолдары алма-кезек көтеріледі, тізесі серпиді
    const a = S(t * 3.2), b = S(t * 4.7 + 1); arm(q, 'L', [.82, -.10 + a * .46, .26], [.72, .30 + a * .5 + b * .15, .42], w); arm(q, 'R', [.82, -.10 - a * .46, .16], [.70, .30 - a * .5 + b * .15, .36], w); q.wristL = -a * .3; q.wristR = a * .3;
    q.py -= (.045 + b * .022) * w; for (const s of ['L', 'R']) { mix(q, 't' + s + 0, .50, w); mix(q, 't' + s + 2, .30 + b * .1, w); mix(q, 's' + s + 0, -.10, w); mix(q, 's' + s + 2, -.32 - b * .1, w); mix(q, 'foot' + s, 0, w); }
    q.side += -a * .20 * w; q.lean += (.10 + b * .05) * w; q.hz += a * .16 * w; const j = beat(t, 4, 1.6, 3.8, .3); face(q, { brow: .7, browT: .8 * (1 - j), smile: -.3 + 1.3 * j, part: 1, open: .20 + .42 * j, wide: .72, lid: -.3 * (1 - j), squint: .5 * j }, w);
  },
  // ── ірімшік ──
  catchA(q, w, t) { // тілімен қар ұстайды: оңға, солға ереді
    const a = S(t * 1.5), b = S(t * 2.3 + 1); q.hy += a * .34 * w; q.hx += (b * .10 - .03) * w; q.hz += a * .12 * w; q.sway = a * 1.3 * w; q.side += a * .07 * w;
    arm(q, 'L', [.56, -.60, .40], [.52, .20 + b * .18, .80], w * .7); arm(q, 'R', [.56, -.60, .36], [.50, .26 - b * .18, .78], w * .7);
    const gulp = beat(t, 3.8, 2.7, 3.7, .18) * w; face(q, { open: 0, tongue: 0, part: 0, press: .8, smile: .9, squint: .9, lid: .8, puff: .4 + S(t * 14) * .25 }, gulp);
  },
  hopCatch(q, w, t) { // Тоқаш алақанымен ұстап, аузына салады
    const a = beat(t, 3.2, .1, 1.5, .3) * w, m = beat(t, 3.2, 1.5, 3.0, .3) * w; arm(q, 'L', [.42, .20, .72], [-.05, .80, .55], a); arm(q, 'R', [.48, .28, .66], [-.05, .82, .50], a);
    arm(q, 'R', [.40, -.30, .74], [-.58, .72, .40], m); q.gripR = m > .5 ? 1 : q.gripR; face(q, { open: .55, smile: .7, brow: .7 }, a); face(q, { open: .05 + up(S(t * 13)) * .20, puff: .7, smile: .7, squint: .7, lid: .25, tongue: 0, part: 0 }, m); q.hx += .10 * m;
  },
  cold(q, w, t) { // тоңды: иығын қусырып, қолын уқалайды, тісі тісіне тимейді
    const a = S(t * 11); arm(q, 'L', [.38, -.80, .44], [-.72, .26 + a * .12, .62], w); arm(q, 'R', [.38, -.78, .48], [-.70, .16 - a * .12, .68], w);
    q.shrug += .8 * w; q.hx += .06 * w; q.sway = S(t * 5) * .4 * w; face(q, { open: .06 + up(S(t * 34)) * .07, part: 1, wide: .80, smile: -.35, browT: .9, brow: .3, squint: .5, lid: .12 }, w); q.sq *= 1 - .02 * w;
  },
  // ── пепперони ──
  dodge(q, w, t) { // жалтарады
    const a = noise(t * 1.5) * 1.6, b = noise(t * 1.5 + 9) * 1.4; q.side += a * .20 * w; q.sway = a * 2 * w; q.hy += -a * .30 * w; q.hz += a * .14 * w; q.py -= (.03 + Math.abs(a) * .05) * w; q.lean += b * .10 * w;
    arm(q, 'L', [.64, -.40 + a * .4, .42], [.30, .55 + a * .3, .75], w); arm(q, 'R', [.64, -.40 - a * .4, .42], [.30, .55 - a * .3, .75], w); q.gripL = q.gripR = 0;
    face(q, { brow: .6, browT: .7, lid: -.3, part: 1, open: .14 + Math.abs(b) * .2, wide: .76, smile: -.2 + b * .3 }, w);
  },
  boast(q, w, t) { // Бәке селк етпейді, бар болғаны қасын көтереді, сосын рахаттана күледі
    const l = beat(t, 6, 2.4, 5.2, .4) * w, k = pulse(t, 2.7) * l; face(q, { cock: .9, asym: .8, smile: .5, squint: .45, browT: -.25 }, w * (1 - l)); face(q, { smile: 1, part: 1, open: .32, squint: .8, brow: .35, lid: .15 }, l);
    q.sq *= 1 - k * .028; q.shrug += k * .7; q.hx -= .10 * l; q.lean -= .05 * w + .04 * l; q.stache = S(t * 11) * .6 * l; q.sway = S(t * 1.1) * .5 * w;
  },
  cower(q, w, t) { // қолымен қалпағын басып, саңылаудан сығалайды
    const p = beat(t, 3.4, 1.4, 3.0, .3); arm(q, 'L', [.58, .50, .50], [-.28, .86, .42], w); arm(q, 'R', [.58, .50, .50], [-.28, .86, .42], w); q.gripL = q.gripR = 0; q.shrug += w; q.hx += (.24 - .22 * p) * w; q.hy += S(t * 2.6) * .25 * p * w;
    face(q, { lidL: .9 * (1 - p), lidR: .9 - .9 * p, browT: .95, brow: .4, part: 1, open: .08, wide: .82, smile: -.5, squint: .8 * (1 - p) }, w); q.shake = Math.max(q.shake, .5 * w);
  },
  // ── күйіп шыққан соң ──
  dazed(q, w, t) { // есеңгіреп теңселеді, баяу жыпылықтайды, анда-санда жөтеледі
    const co = beat(t, 6.8, 3.0, 4.7, .2) * w, k = pulse(t, 2.6) * co; q.hz += S(t * 1.1) * .10 * w; q.side += S(t * .9 + 1) * .045 * w; q.sway = S(t * .9) * .9 * w; q.hx += .03 * w;
    face(q, { lid: .92, open: .30 * k + .05, pucker: 1, wide: .42, browT: -.4, squint: .9, puff: .5 * (1 - k), smile: 0 }, co); q.lean += (.10 + k * .14) * co; q.hx += (.10 + k * .12) * co; q.shrug += (.5 + k * .5) * co;
    arm(q, 'R', [.36, -.42, .74], [-.62, .66, .42], co); q.gripR = co > .4 ? 1 : q.gripR;
  },
  // ── насыбайгүл ──
  gape(q, w, t) { q.hz += S(t * 1.2) * .07 * w; q.sway = S(t * .8) * .8 * w; face(q, { brow: .75, browT: .35, part: 1, open: .14 + up(S(t * 1.1)) * .14, wide: .50, lid: -.22, smile: .35 }, w); },
  glide(q, w, t) { // парашютпен: аяғын бұлғап, қызықтап келеді
    const a = S(t * 2.6); q.tL2 += a * .35 * w; q.tR2 -= a * .35 * w; q.sL2 -= C(t * 2.6) * .3 * w; q.sR2 += C(t * 2.6) * .3 * w; q.hy += S(t * 1.1) * .35 * w; q.hx += .16 * w; face(q, { smile: 1, part: 1, open: .30 + up(S(t * 1.9)) * .2, brow: .7, squint: .3, lid: -.1 }, w);
  },
  // ── тасу ──
  strain(q, w, t, c) { // ауыр: тісін қысып, ұртын үрлеп дем шығарады
    const a = (t * .9 + c.phase) % 2, blow = ss(1.0, 1.2, a) * (1 - ss(1.7, 1.95, a)) * w; face(q, { part: 1, open: .05, wide: .84, smile: -.2, browT: -.7, brow: 0, squint: .9, lid: .22, sneer: .5 }, w * (1 - blow)); face(q, { puff: .9, wide: .40, part: .6, open: .10, browT: .5, brow: .5, squint: .3 }, blow);
    q.shrug += .6 * w; q.hx += .06 * w; q.hz += S(t * 7.5 + c.phase) * .05 * w; q.uL1 += S(t * 15) * .04 * w; q.uR1 -= S(t * 15) * .04 * w;
  },
  whee(q, w, t) { q.tL2 += S(t * 7) * .35 * w; q.tR2 -= S(t * 7) * .35 * w; q.rz += S(t * 3.7) * .10 * w; face(q, { smile: 1, open: .75 + S(t * 6) * .12, brow: .7, squint: .5 }, w); },
  captain(q, w, t) { // Тоқаш қораптың үстінде отырып, көлік арасымен жол сілтейді
    const L = 6.6, go = beat(t, L, .2, 2.7, .35) * w, duck = beat(t, L, 2.9, 4.5, .22) * w, fun = beat(t, L, 4.6, 6.5, .35) * w, a = S(t * 9);
    arm(q, 'L', [.38, .26 + a * .03, .88], [.16, .34 + a * .06, .92], go); arm(q, 'R', [.62, -.70, .14], [.16, -.78, .52], go); hold(q, 'pointL', go); q.lean += .16 * go; q.hy += -.06 * go + S(t * 2.1) * .12 * go; face(q, { open: .55 + a * .20, part: 1, smile: .35, wide: .60, brow: .5, browT: -.35, squint: .2 }, go);
    arm(q, 'L', [.58, .52, .48], [-.28, .86, .42], duck); arm(q, 'R', [.58, .52, .48], [-.28, .86, .42], duck); q.shrug += duck; q.hx += .16 * duck; q.hy += S(t * 4.3) * .45 * duck; face(q, { lid: -.35, brow: .8, browT: .8, part: 1, open: .22, wide: .78, smile: -.5 }, duck);
    arm(q, 'R', [.62, .42, .36], [.30 + a * .30, .92, .24], fun); arm(q, 'L', [.66, .30, .40], [.36 - a * .22, .90, .30], fun); face(q, { smile: 1, open: .60 + a * .12, brow: .7, squint: .5 }, fun); q.hz += a * .06 * fun;
    q.sL2 += S(t * 6) * .28 * w; q.sR2 -= S(t * 6) * .28 * w; q.side += S(t * 2.7) * .09 * w; q.hz -= S(t * 2.7) * .08 * w;
  },
  // ── финал: итальянша сүйсіну ──
  sniff(q, w, t) { // қорап ашылғанда иісін көзін жұмып тереңдеп иіскейді
    const a = S(t * 3.4); q.lean += (.20 + a * .03) * w; q.hx += (-.10 - a * .04) * w; q.shrug += (.5 + a * .5) * w; q.hz += S(t * 1.6) * .05 * w; face(q, { lid: .95, brow: .65, browT: .35, smile: .65, part: 0, open: 0, press: .15, squint: .35, wide: .56 }, w);
  },
  bacio(q, w, t, c) { // Айша: «ммуа!» саусағын түйіп ерніне тигізеді, сүйеді, қолын жая жібереді; сосын 👌 «perfetto»
    const L = 7.4, x = ((t % L) + L) % L, up1 = beat(t, L, .15, 1.75, .38) * w, fly = ss(1.62, 1.84, x) * (1 - ss(3.0, 3.5, x)) * w, ok = beat(t, L, 3.75, 7.0, .45) * w, M = c.meta.mouth, kiss = Math.exp(-(((x - 1.52) / .13) ** 2)) * w;
    reach(c, q, 'R', onHead(c, -.012, M.y + .004, M.z + .035 - kiss * .02), .262, up1 * (1 - fly), [.85, -1, .30]); q.twR += (.35 - q.twR) * up1; hold(q, 'purseR', up1 * (1 - fly) - .1);
    face(q, { lid: .97, brow: .45, browT: .25, smile: .15, open: 0, part: 0, wide: .36 - kiss * .04, squint: .3 + kiss * .4, press: 0, asym: 0, cock: 0 }, up1); q.hx += .05 * up1 + kiss * .07; q.shrug += .3 * up1 + kiss * .4;
    const j = S(t * 9) * Math.exp(-Math.max(0, x - 1.7) * 2.2); arm(q, 'R', [.66, .12, .52], [.50, .58 + j * .12, .62], fly); if (fly > .3) { q.gripR = 0; q.purseR = 0; } q.wristR = (q.wristR || 0) + (-.35 + j * .3) * fly; face(q, { smile: 1, part: 1, open: .30, squint: .55, brow: .65, lid: .10, wide: .64 }, fly); q.lean -= .08 * fly; q.hx -= .10 * fly; q.hz += .10 * fly; q.sway = .7 * fly;
    const d = ss(4.3, 5.6, x); arm(q, 'R', [.50 + d * .20, -.36, .62], [-.30 + d * .62, .62, .62], ok); hold(q, 'okR', ok); q.twR += (-.5 - q.twR) * ok; face(q, { lid: .93, smile: .85, asym: .35, part: 0, open: 0, brow: .35, squint: .35, press: .1 }, ok); q.hy += (-.16 + d * .30) * ok; q.hx += (S(t * 3.2) * .05 + .03) * ok; q.side += (.05 - d * .10) * ok;
  },
  mamma(q, w, t, c) { // Бәке: екі қолымен 🤌, білегін сілкіп, басын шайқайды; сосын саусағын сүйіп, жая жібереді
    const L = 8.2, x = ((t % L) + L) % L, both = beat(t, L, .15, 4.7, .42) * w, up1 = beat(t, L, 4.95, 6.35, .36) * w, fly = ss(6.22, 6.44, x) * (1 - ss(7.5, 8.05, x)) * w, a = S(t * 11.5), b = S(t * 11.5 - .5), M = c.meta.mouth, kiss = Math.exp(-(((x - 6.12) / .13) ** 2)) * w;
    arm(q, 'L', [.62, -.66, .42], [-.36, .74 + a * .13, .56 - a * .10], both); arm(q, 'R', [.62, -.66, .42], [-.36, .74 + b * .13, .56 - b * .10], both); for (const s of ['L', 'R']) { hold(q, 'purse' + s, both); q['tw' + s] += (1.4 - q['tw' + s]) * both; q['wrist' + s] = (s === 'L' ? a : b) * .22 * both; }
    const cl = beat(t, L, .5, 2.7, .3); face(q, { lid: .10 + cl * .85, brow: .55, browT: .55, smile: .45, part: 1, open: .10 + up(S(t * 2.9)) * .16, wide: .52, squint: .35 }, both); q.hy += S(t * 2.6) * .13 * both; q.hz += C(t * 2.6) * .05 * both; q.hx -= (.05 + cl * .05) * both; q.shrug += .75 * both; q.lean += .03 * both; q.sway = S(t * 1.3) * .7 * w; q.stache = S(t * 8) * .4 * w;
    reach(c, q, 'R', onHead(c, -.02, M.y + .045, M.z + .115), .262, up1 * (1 - fly), [.95, -.9, .25]); q.twR += (.35 - q.twR) * up1; hold(q, 'purseR', up1 * (1 - fly) - .1); face(q, { lid: .97, brow: .35, browT: .2, smile: .1, open: 0, part: .2, wide: .36, squint: .4 }, up1); q.hx += .04 * up1 + kiss * .08; q.shrug += .3 * up1;
    arm(q, 'R', [.76, .20, .46], [.52, .66, .52], fly); if (fly > .3) { q.gripR = 0; q.purseR = 0; } q.wristR = (q.wristR || 0) - .3 * fly; face(q, { smile: 1, part: 1, open: .45, squint: .6, brow: .6, lid: .15 }, fly); q.lean -= .09 * fly; q.hx -= .10 * fly;
  },
  guancia(q, w, t, c) { // Тоқаш: сұқ саусағын бетіне тіреп бұрайды («buonissimo»); сосын Бәкеге қарап 🤌 қайталайды
    const L = 7.0, k = beat(t, L, .2, 3.7, .38) * w, cp = beat(t, L, 4.0, 6.8, .4) * w, r = S(t * 7.2), a = S(t * 12), b = S(t * 12 - .6);
    reach(c, q, 'R', onHead(c, -.300, -.072, .262), .292, k, [1, -.25, .25]); hold(q, 'pointR', k); q.twR += (r * .55 - q.twR) * k; face(q, { lid: .80, smile: 1, part: 0, open: 0, press: .1, squint: .9, brow: .45, puff: .30 + r * .10, asym: -.35 }, k); q.hz += (.10 + r * .035) * k; q.hy += -.05 * k;
    arm(q, 'L', [.62, -.66, .42], [-.80, -.06 + C(t * 4.2) * .16, .58 + S(t * 4.2) * .10], k); q.gripL = k > .4 ? 0 : q.gripL; q.twL += (.5 - q.twL) * k;
    arm(q, 'L', [.60, -.62, .48], [-.26, .78 + a * .15, .56 - a * .12], cp); arm(q, 'R', [.60, -.62, .48], [-.26, .78 + b * .15, .56 - b * .12], cp); for (const s of ['L', 'R']) { hold(q, 'purse' + s, cp); q['tw' + s] += (1.4 - q['tw' + s]) * cp; q['wrist' + s] = (s === 'L' ? a : b) * .22 * cp; }
    face(q, { smile: .95, part: 1, open: .34 + a * .06, brow: .8, squint: .35, lid: -.05 }, cp); q.hx -= .10 * cp; q.shrug += .6 * cp; const j = Math.abs(S(t * 6)); q.sq *= 1 + (j - .5) * .04 * cp; q.y += j * .05 * cp; q.footL += .22 * j * cp; q.footR += .22 * j * cp;
  },
  // ── қорап үстінде ──
  wipe(q, w, t) { // маңдайын сүртіп, «уһ» дейді
    const a = beat(t, 6.2, .3, 2.6, .4) * w, r = beat(t, 6.2, 2.6, 5.6, .5) * w, s = S(t * 5); arm(q, 'R', [.56, .50, .50], [-.66 + s * .24, .70, .20], a); q.gripR = a > .5 ? 1 : q.gripR; q.hy += -.12 * a + s * .05 * a; q.hx -= .06 * a;
    face(q, { lid: .85, puff: .8, wide: .38, part: .7, open: .08, brow: .5, browT: .4 }, a); face(q, { smile: .8, asym: .4, part: .8, squint: .5, brow: .2 }, r); q.shrug += -.4 * r; q.lean -= .06 * r;
  },
  legs(q, w, t) { // отырып аяғын салбыратып, тербейді
    const a = S(t * 3.4); q.sL2 += a * .30 * w; q.sR2 -= a * .30 * w; q.sL1 -= Math.abs(a) * .1 * w; q.side += S(t * 1.7) * .06 * w; q.hz += S(t * 1.7) * .10 * w; const g = beat(t, 5.2, 1, 4.2, .5) * w; face(q, { smile: 1, part: 1, open: .18, squint: .6, brow: .4 }, g);
  },
  posePic(q, w, t) { const k = beat(t, 6, .6, 4.4, .5) * w; q.hz += .10 * k; q.side += .05 * k; q.sway = .9 * k; face(q, { smile: .85, asym: .5, part: .8, squint: .5, cock: .4 }, k); const wk = beat(t, 6, 2.2, 2.9, .12) * w; q.lidL += wk; q.squint += wk * .5; },
  // ── қуану ──
  pump(q, w, t, c) { const a = Math.abs(S(t * 5.2 + c.phase)), b = Math.abs(C(t * 5.2 + c.phase)); q.uL1 += (a - .5) * .5 * w; q.fL1 += (a - .5) * .4 * w; q.uR1 += (b - .5) * .5 * w; q.fR1 += (b - .5) * .4 * w; q.gripL = q.gripR = 1; q.sq *= 1 + (a - .5) * .05 * w; q.hz += S(t * 5.2) * .08 * w; q.open += (a - .5) * .25 * w; },
};
