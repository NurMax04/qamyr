// Таза есептер: three.js-ке тәуелсіз, сондықтан worker ішінде де жүреді.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = (s = 1) => { const f = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); f.state = () => s; return f; };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
export const fbm = (x, y, z) => noise(x, y, z) * .55 + noise(x * 2.1 + 5, y * 2.1, z * 2.1) * .28 + noise(x * 4.3, y * 4.3 + 9, z * 4.3) * .17;
/** Пицца бетінің биіктігі (топпинг қоятын жер). */
export const topY = (r) => .168 + .30 * sst(2.45, 3.0, r);
/** Дискіге біркелкі, бірақ «қолмен қойғандай» нүктелер. */
export function scatter(rand, n, rMax, minD, rMin = 0) {
  const pts = []; let guard = 0;
  while (pts.length < n && guard++ < 6000) {
    const a = rand() * TAU, r = rMin + (rMax - rMin) * Math.sqrt(rand()), x = Math.cos(a) * r, z = Math.sin(a) * r, d = minD * (guard > 3000 ? .75 : 1);
    if (pts.every((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 > d * d)) pts.push([x, z]);
  }
  return pts;
}
function normals(p, ix) {
  const n = new Float32Array(p.length);
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, x1 = p[c] - p[b], y1 = p[c + 1] - p[b + 1], z1 = p[c + 2] - p[b + 2], x2 = p[a] - p[b], y2 = p[a + 1] - p[b + 1], z2 = p[a + 2] - p[b + 2];
    const X = y1 * z2 - z1 * y2, Y = z1 * x2 - x1 * z2, Z = x1 * y2 - y1 * x2; for (const k of [a, b, c]) { n[k] += X; n[k + 1] += Y; n[k + 2] += Z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

/* ── қамыр ── */
const PROFILES = {
  ball: [[0, 0], [.55, 0], [.98, .07], [1.32, .42], [1.34, .82], [1.06, 1.22], [.58, 1.45], [0, 1.50]],
  blob: [[0, 0], [1.5, 0], [2.1, .08], [2.38, .36], [2.18, .66], [1.6, .74], [.8, .55], [0, .47]],
  disc: [[0, 0], [2.6, 0], [3.05, .0], [3.28, .09], [3.35, .23], [3.24, .38], [3.02, .44], [2.78, .36], [2.55, .22], [2.2, .17], [1.1, .165], [0, .165]],
  // неаполитандық: ортасы жұқа, жиегі (cornicione) ауаға толып көтеріледі
  baked: [[0, .01], [2.55, .01], [2.98, .03], [3.28, .14], [3.46, .38], [3.41, .66], [3.19, .82], [2.94, .77], [2.75, .52], [2.64, .29], [2.45, .172], [1.1, .142], [0, .142]],
};
/** Жиектегі ауа көпіршіктері: [бұрышы, ені, биіктігі]. Кейбірі ірі, көбі ұсақ. */
const BUBBLES = (() => { const r = rng(23), o = []; for (let i = 0; i < 30; i++) { const big = i % 5 === 0; o.push([(i + r() * .8) / 30 * TAU, big ? .15 + r() * .09 : .06 + r() * .07, big ? .16 + r() * .15 : .04 + r() * .11]); } return o; })();
const puff = (a) => { let h = 0; for (const [c, w, k] of BUBBLES) { let d = Math.abs(a - c); d = Math.min(d, TAU - d); if (d < w * 2.6) h = Math.max(h, k * Math.exp(-((d / w) ** 2))); } return h; };
/** Центрлік Катмулл–Ром қисығы (three.CatmullRomCurve3 'centripetal' сияқты), ұзындық бойынша тең бөлінген. */
function curve(P) {
  const n = P.length, get = (t) => {
    const p = (n - 1) * t; let i = Math.floor(p), w = p - i; if (w === 0 && i === n - 1) { i = n - 2; w = 1; }
    const p1 = P[i], p2 = P[i + 1], p0 = i > 0 ? P[i - 1] : [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]], p3 = i + 2 < n ? P[i + 2] : [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]];
    const dd = (a, b) => ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .25; let d0 = dd(p0, p1), d1 = dd(p1, p2), d2 = dd(p2, p3); if (d1 < 1e-4) d1 = 1; if (d0 < 1e-4) d0 = d1; if (d2 < 1e-4) d2 = d1;
    return [0, 1].map((k) => { const x0 = p0[k], x1 = p1[k], x2 = p2[k], x3 = p3[k]; let t1 = (x1 - x0) / d0 - (x2 - x0) / (d0 + d1) + (x2 - x1) / d1, t2 = (x2 - x1) / d1 - (x3 - x1) / (d1 + d2) + (x3 - x2) / d2; t1 *= d1; t2 *= d1; return x1 + t1 * w + (-3 * x1 + 3 * x2 - 2 * t1 - t2) * w * w + (2 * x1 - 2 * x2 + t1 + t2) * w * w * w; });
  };
  const L = [0]; let q = get(0); for (let i = 1; i <= 200; i++) { const c = get(i / 200); L.push(L[i - 1] + Math.hypot(c[0] - q[0], c[1] - q[1])); q = c; }
  return (u) => { const s = u * L[200]; let a = 0, b = 200; while (a < b - 1) { const m = (a + b) >> 1; if (L[m] <= s) a = m; else b = m; } const d = L[b] - L[a]; return get(u >= 1 ? 1 : (a + (d ? (s - L[a]) / d : 0)) / 200); };
}
export function dough(low) {
  const NT = low ? 160 : 256, NV = low ? 50 : 84, S = NT + 1, idx = new Uint16Array(NT * NV * 6); let q = 0;
  for (let i = 0; i < NV; i++) for (let j = 0; j < NT; j++) { const a = i * S + j, b = a + 1, c = a + S, d = c + 1; idx.set([a, c, b, b, c, d], q); q += 6; }
  const build = (key) => {
    const at = curve(PROFILES[key]), flatish = key === 'disc' || key === 'baked', baked = key === 'baked', pos = new Float32Array(S * (NV + 1) * 3);
    for (let i = 0; i <= NV; i++) {
      // нүктелерді ернеуге жинаймыз
      let v = i / NV; if (flatish) v = v < .22 ? v / .22 * .40 : v > .80 ? .60 + (v - .80) / .20 * .40 : .40 + (v - .22) / .58 * .20;
      const c = at(clamp(v));
      for (let j = 0; j <= NT; j++) {
        const a = (j % NT) / NT * TAU, ca = Math.cos(a), sa = Math.sin(a), o = (i * S + j) * 3; let r = Math.max(c[0], 0), y = c[1];
        if (j === NT) { const o0 = i * S * 3; pos[o] = pos[o0]; pos[o + 1] = pos[o0 + 1]; pos[o + 2] = pos[o0 + 2]; continue; }
        if (!flatish) {
          const e = sst(0, .12, i / NV) * sst(1, .9, i / NV), n = fbm(ca * r * 1.5 + 4, y * 1.5, sa * r * 1.5) - .5, n2 = Math.abs(noise(ca * r * 2.6, y * 2.6 + 7, sa * r * 2.6) - .5);
          r *= 1 + n * .22 * e; y *= 1 + n * .26; y -= (.10 - n2 * .4) * .22 * sst(.3, .8, y);
        } else {
          const rim = sst(2.4, 3.0, r), k = baked ? 1 : .55; let up = 0;
          if (rim > 0) {
            const n = fbm(ca * 5.2, y * 2 + k, sa * 5.2) - .5, b = baked ? sst(.35, .95, noise(ca * 5.6 + 3, y * 1.6, sa * 5.6)) : 0;
            const pf = baked ? puff(a) : 0, top = sst(.18, .60, y), blist = baked ? sst(.52, .80, noise(ca * 11 + 3, y * 4.2, sa * 11)) : 0; // көпіршік пен оның үстіндегі ұсақ күлдіреуік
            const out = r - 2.95; r += rim * (n * .13 * k + b * (baked ? .03 : 0) + out * pf * .55 + blist * .035 * Math.sign(out)); up = rim * top * (n * .16 * k + pf + blist * .05);
          }
          r *= 1 + .010 * Math.sin(a * 3 + 1) + .007 * Math.sin(a * 5); y += up;
          if (r < 2.5 && y > .08) y += (fbm(ca * r * 1.8, 3, sa * r * 1.8) - .5) * .035;
        }
        pos[o] = ca * r; pos[o + 1] = Math.max(y, 0); pos[o + 2] = sa * r;
      }
    }
    const n = normals(pos, idx);
    for (let i = 0; i <= NV; i++) for (let k = 0; k < 3; k++) { const a = i * S * 3 + k, b = a + NT * 3; n[a] = n[b] = (n[a] + n[b]) / 2; }
    for (const [row, y] of [[0, -1], [NV, 1]]) for (let j = 0; j <= NT; j++) n.set([0, y, 0], (row * S + j) * 3);
    return { p: pos, n };
  };
  return { idx, disc: build('disc'), ball: build('ball'), blob: build('blob'), baked: build('baked') };
}

/** Моцарелла мен пепперонидің орны, балқыған ірімшік торы. */
export function plan(seed, low) {
  const rand = rng(seed), pep = scatter(rand, 16, 2.22, .84), all = [...pep], chunk = [];
  for (let g = 0; g < 5000 && chunk.length < 13; g++) { const a = rand() * TAU, r = 2.12 * Math.sqrt(rand()), x = Math.cos(a) * r, z = Math.sin(a) * r, d = g > 2500 ? .44 : .56; if (all.every((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 > d * d)) { all.push([x, z]); chunk.push([x, z]); } }
  const pools = chunk.map(([x, z], i) => [x, z, .33 + rand() * .24, i * 3.7]);
  return { pep, chunk, pools, state: rand.state(), melt: melt(poolField(pools), .066, low), full: melt(fullField, .080, low) };
}
export const poolField = (pools) => (x, z) => { const w = sst(2.62, 2.42, Math.hypot(x, z)); if (!w) return 0; let h = 0; for (const [cx, cz, r, o] of pools) { const d = Math.hypot(x - cx, z - cz); if (d > r * 1.7) continue; h = 1 - (1 - h) * (1 - sst(1.10, .42, d / (r * (1 + (fbm(x * 1.9 + o, 2, z * 1.9) - .5) * 1.5)))); } return h * w; };
export const fullField = (x, z) => { const r = Math.hypot(x, z), a = Math.atan2(z, x); return (.42 + .58 * sst(.22, .52, fbm(x * 1.25 + 4, 1, z * 1.25))) * sst(2.66, 2.46, r + (fbm(Math.cos(a) * 3, 7, Math.sin(a) * 3) - .5) * .3); };
export function melt(field, H, low) {
  const NT = low ? 128 : 240, NR = low ? 46 : 88, S = NT + 1, V = S * (NR + 1), p = new Float32Array(V * 3), h = new Float32Array(V), idx = new Uint16Array(NT * NR * 6), rm = 2.66; let q = 0;
  for (let i = 0; i <= NR; i++) for (let j = 0; j <= NT; j++) {
    const id = i * S + j, o = id * 3; if (j === NT) { const b = i * S; h[id] = h[b]; p[o] = p[b * 3]; p[o + 1] = p[b * 3 + 1]; p[o + 2] = p[b * 3 + 2]; continue; }
    const r = i / NR * rm, a = j / NT * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, k = h[id] = field(x, z); p[o] = x; p[o + 1] = topY(r) + .030 + Math.sqrt(k) * H + (k ? (fbm(x * 2.4, 5, z * 2.4) - .5) * .085 * k : 0); p[o + 2] = z;
  }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NT; j++) { const a = i * S + j, b = a + 1, c = a + S, d = c + 1; idx.set([a, b, c, b, d, c], q); q += 6; }
  return { p, n: normals(p, idx), h, idx };
}

/** Шейдер шуы: 64³ текстура. R — vn торы, G — төрт октавалы fbm (8 ұяшықтан кейін қайталанады). Телефонда хеш есептегеннен ондаған есе арзан. */
export function noise3() {
  const N = 64, o = new Uint8Array(N * N * N * 2), r = rng(77), T = new Float32Array(N * N * N).map(() => r()), at = (x, y, z) => T[(z & 63) * 4096 + (y & 63) * 64 + (x & 63)];
  // октаваларды жеке торда бір рет есептейміз: f ұяшық сайын 64/f тексель
  const acc = new Float32Array(N * N * N); [[8, .5, 0], [16, .25, 11], [32, .125, 23], [64, .0625, 41]].forEach(([f, amp, off]) => {
    const s = N / f, w = Array.from({ length: s }, (_, i) => { const t = i / s; return t * t * (3 - 2 * t); }), m = f - 1; let q = 0;
    for (let z = 0; z < N; z++) { const k = (z / s) | 0, wz = w[z % s], k1 = (k + 1) & m; for (let y = 0; y < N; y++) { const j = (y / s) | 0, wy = w[y % s], j1 = (j + 1) & m; for (let x = 0; x < N; x++, q++) {
      const i = (x / s) | 0, wx = w[x % s], i1 = (i + 1) & m, h = (a, b, c) => at(a + off, b + off * 2, c + off * 3);
      const a = h(i, j, k) * (1 - wx) + h(i1, j, k) * wx, b = h(i, j1, k) * (1 - wx) + h(i1, j1, k) * wx, c = h(i, j, k1) * (1 - wx) + h(i1, j, k1) * wx, d = h(i, j1, k1) * (1 - wx) + h(i1, j1, k1) * wx;
      acc[q] += amp * ((a * (1 - wy) + b * wy) * (1 - wz) + (c * (1 - wy) + d * wy) * wz); } } }
  });
  for (let i = 0; i < T.length; i++) { o[i * 2] = T[i] * 255.99; o[i * 2 + 1] = acc[i] * 255.99; }
  return o;
}

/* ── модельдер ── */
/** json + gzip-телген bin. */
async function fetchPack(url, onP) {
  const [meta, buf] = await Promise.all([
    fetch(url + '.json').then((r) => r.json()),
    fetch(url + '.bin').then(async (r) => {
      if (!r.ok) throw new Error(url + '.bin ' + r.status);
      const total = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onP?.(total ? Math.min(n / total, 1) : .5); }
      const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
      // файл gzip күйінде сақталған; сервер өзі ашып жіберсе, қайта ашпаймыз
      return out[0] === 0x1f && out[1] === 0x8b ? new Response(new Blob([out]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : out.buffer;
    }),
  ]); return { meta, buf };
}
const lin = new Uint16Array(256).map((_, i) => { const c = i / 255; return Math.round((c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4) * 65535); });
// Сақтау пішімі _src/sculpt.py-дегі Pack.part-пен бірдей: осьтер бөлек, көрші сандардың айырмасы, байттары бөлінген
const join16 = (buf, o, n) => { const b = new Uint8Array(buf, o, n * 2), a = new Int16Array(n); for (let i = 0; i < n; i++) a[i] = b[i] | b[n + i] << 8; return a; };
function part(e, buf) {
  const n = e.vc, position = new Float32Array(n * 3), normal = new Int8Array(n * 4), color = new Uint16Array(n * 4), ac = new Uint8Array(n * 4);
  const d = join16(buf, e.v, n * 3), nr = new Int8Array(buf, e.nr, n * 3), c = new Uint8Array(buf, e.c, n * 4), cv = new Uint8Array(buf, e.k, n);
  for (let k = 0; k < 3; k++) { let q = 0; for (let i = 0; i < n; i++) { q = (q + d[k * n + i]) & 65535; position[i * 3 + k] = e.lo[k] + q / 65535 * e.sc[k]; normal[i * 4 + k] = nr[k * n + i]; color[i * 4 + k] = lin[c[k * n + i]]; } }
  for (let i = 0; i < n; i++) { color[i * 4 + 3] = 65535; ac[i * 4] = c[n * 3 + i]; ac[i * 4 + 1] = cv[i]; }
  const m = e.qc, qd = join16(buf, e.q, m * 4), index = new Uint16Array(m * 6);
  for (let i = 0, a = 0; i < m; i++) { a = (a + qd[i]) & 65535; const b = a + qd[m + i], c2 = a + qd[m * 2 + i], f = a + qd[m * 3 + i], o = i * 6; index[o] = a; index[o + 1] = b; index[o + 2] = c2; index[o + 3] = a; index[o + 4] = c2; index[o + 5] = f; }
  const r = { n: e.n, m: e.m, b: e.b, position, normal, color, ac, index };
  if (e.mt) { // мимика: терінің, қас пен мұрттың бірге жылжуы
    r.morph = Object.entries(e.mt).map(([k, [po, sc, no]]) => {
      const a = join16(buf, po, n * 3), b = new Int8Array(buf, no, n * 3), P = new Float32Array(n * 3), N = new Float32Array(n * 3); let acc = 0;
      for (let k3 = 0, i = 0; k3 < 3; k3++) for (let v = 0; v < n; v++, i++) { acc += a[i]; P[v * 3 + k3] = acc / 1023 * sc; N[v * 3 + k3] = b[i] / 24; }
      return { k, P, N };
    });
  }
  if (e.j != null) { r.skinIndex = new Uint8Array(buf, e.j, n * 4).slice(); r.skinWeight = new Uint8Array(buf, e.w, n * 4).slice(); }
  return r;
}
/** Бір сүйекке қатты бекітілген бөлшектерді терімен қосып, бір-ақ тор жасаймыз: сызу командасы 2 есе азаяды. */
function merge(ps, name, mat, bones) {
  const nv = ps.reduce((a, p) => a + p.position.length / 3, 0), ni = ps.reduce((a, p) => a + p.index.length, 0);
  const r = { n: name, m: mat, b: 'body', position: new Float32Array(nv * 3), normal: new Int8Array(nv * 4), color: new Uint16Array(nv * 4), ac: new Uint8Array(nv * 4), index: new Uint16Array(ni), skinIndex: new Uint8Array(nv * 4), skinWeight: new Uint8Array(nv * 4) }; let v = 0, i = 0;
  for (const p of ps) {
    const n = p.position.length / 3; r.position.set(p.position, v * 3); for (const k of ['normal', 'color', 'ac']) r[k].set(p[k], v * 4);
    if (p.skinIndex) { r.skinIndex.set(p.skinIndex, v * 4); r.skinWeight.set(p.skinWeight, v * 4); } else { const b = bones.indexOf(p.b); for (let k = 0; k < n; k++) { r.skinIndex[(v + k) * 4] = b; r.skinWeight[(v + k) * 4] = 255; } }
    for (let k = 0; k < p.index.length; k++) r.index[i + k] = p.index[k] + v; v += n; i += p.index.length;
  } return r;
}
const GROUPS = [['cloth', 'cloth', /^(jacket|pants|sleeve.|hat)$/], ['linen', 'linen', /^(apron|kerchief|buttons|tie.)$/], ['shoes', 'leather', /^shoe.$/], ['mane', 'hair', /^(hair|braid.)$/]];
export async function chefs(url, join, onP) {
  const { meta, buf } = await fetchPack(url, onP), out = {};
  for (const [n, m] of Object.entries(meta)) {
    let ps = m.parts.map((e) => part(e, buf));
    if (join) { const bones = m.bones.map((b) => b.n); for (const [name, mat, re] of GROUPS) { const g = ps.filter((p) => re.test(p.n)); if (g.length > 1) ps = [merge(g, name, mat, bones), ...ps.filter((p) => !g.includes(p))]; } }
    // қатты бөлшек сүйектің өз координатында тұрады
    out[n] = { ...m, parts: ps };
  } return out;
}
export async function cars(url, onP) { const { meta, buf } = await fetchPack(url, onP); return Object.fromEntries(Object.entries(meta).map(([n, m]) => [n, { ...m, parts: m.parts.map((e) => part(e, buf)) }])); }

/** Тор баспалдағын тегістейді (3×3 биномиал сүзгі). */
function blur(h, N) { const a = new Float32Array(h.length), b = new Float32Array(h.length); for (let i = N; i < h.length - N; i++) a[i] = (h[i - N] + 2 * h[i] + h[i + N]) / 4; for (let i = N + 1; i < h.length - N - 1; i++) b[i] = (a[i - 1] + 2 * a[i] + a[i + 1]) / 4; return b; }
export async function sauce(url, onP) {
  const { meta: m, buf } = await fetchPack(url, onP), n = m.N * m.N, L = n * m.K, by = new Uint8Array(buf, m.h, L * 2), H = [], dn = (m.N / 2) ** 2, db = new Int8Array(buf, m.d, dn * m.K), DY = [];
  let prev = new Int16Array(n), pd = new Int16Array(dn);
  for (let k = 0; k < m.K; k++) { const q = new Int16Array(n), h = new Float32Array(n); for (let i = 0; i < n; i++) { const o = k * n + i; q[i] = prev[i] + (by[o] | by[L + o] << 8); h[i] = q[i] * m.q; } H.push(blur(h, m.N)); prev = q; const d = new Int16Array(dn); for (let i = 0; i < dn; i++) d[i] = pd[i] + db[k * dn + i]; DY.push(d); pd = d; }
  const P = m.n * 2 * m.K, pb = new Uint8Array(buf, m.p, P * 2), tr = new Float32Array(P); for (let i = 0; i < P; i++) tr[i] = ((pb[i] | pb[P + i] << 8) << 16 >> 16) / 2000; // түйірлер: [түйір][x,z][кадр]
  return { ...m, H, DY, tr };
}
