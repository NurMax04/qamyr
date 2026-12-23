"""
Скульптор персонажей «Qamyr».

Каждая деталь (голова, китель, колпак...) описана как поле расстояний (SDF),
полигонизируется методом surface nets, вершины притягиваются к точной поверхности,
нормали берутся из градиента поля, а затенение (AO) запекается в альфу цвета.

Запуск:  python _src/sculpt.py          -> assets/models/chefs.bin + chefs.json
         python _src/sculpt.py --lite   -> assets/models/chefs-m.bin + chefs-m.json (телефонға: үшбұрышы ~4 есе аз)
Нужен только numpy.
"""
import gzip
import json
import os
import sys
from functools import lru_cache
from multiprocessing import Pool

import numpy as np

F = np.float32
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'models')


# ───────────────────────── примитивы ─────────────────────────
def V(a):
    return np.asarray(a, F)


def ln(p):
    return np.sqrt((p * p).sum(-1))


def sph(p, c, r):
    return ln(p - V(c)) - r


def ell(p, c, r):
    r = V(r)
    q = p - V(c)
    k0 = ln(q / r)
    k1 = ln(q / (r * r))
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def cone(p, a, b, ra, rb):
    a, b = V(a), V(b)
    ba = b - a
    h = np.clip(((p - a) @ ba) / (ba @ ba), 0, 1)
    return ln(p - a - h[:, None] * ba) - (ra + (rb - ra) * h)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def smax(a, b, k):
    return -smin(-a, -b, k)


def chain(p, pts, rad, k=.02):
    d = None
    for i in range(len(pts) - 1):
        c = cone(p, pts[i], pts[i + 1], rad[i], rad[i + 1])
        d = c if d is None else smin(d, c, k)
    return d


def mx(p):
    """Зеркало по X: лепим одну половину."""
    q = p.copy()
    q[:, 0] = np.abs(q[:, 0])
    return q


def sst(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def frustum(p, y0, y1, r0, r1, rnd, sz=1.0, c=(0, 0)):
    """Скруглённый усечённый конус вокруг Y."""
    q = p.copy()
    q[:, 0] -= c[0]
    q[:, 2] = (q[:, 2] - c[1]) / sz
    r = np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2)
    t = np.clip((q[:, 1] - y0) / (y1 - y0), 0, 1)
    dr = r - (r0 + (r1 - r0) * t) + rnd
    dy = np.abs(q[:, 1] - (y0 + y1) / 2) - (y1 - y0) / 2 + rnd
    return np.minimum(np.maximum(dr, dy), 0) + np.sqrt(np.maximum(dr, 0) ** 2 + np.maximum(dy, 0) ** 2) - rnd


def ang(p):
    return np.arctan2(p[:, 0], p[:, 2])


def unit(a):
    a = V(a)
    return a / np.linalg.norm(a)


# ───────────────────────── surface nets ─────────────────────────
def mesh(fn, lo, hi, h, newton=3):
    lo, hi = V(lo), V(hi)
    n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[i] + np.arange(n[i], dtype=F) * h for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([fn(G[i:i + 400000]) for i in range(0, len(G), 400000)]).reshape(n).astype(F)
    # запираем границы, чтобы сетка всегда была замкнутой
    for a in range(3):
        for s in (0, -1):
            ix = [slice(None)] * 3
            ix[a] = s
            D[tuple(ix)] = np.maximum(D[tuple(ix)], h * .1)
    ins = D < 0
    cn = n - 1
    acc = np.zeros((*cn, 3), F)
    cnt = np.zeros(cn, F)
    for a in range(3):
        u, w = [i for i in range(3) if i != a]
        s0 = [slice(None)] * 3
        s1 = [slice(None)] * 3
        s0[a] = slice(0, -1)
        s1[a] = slice(1, None)
        d0, d1 = D[tuple(s0)], D[tuple(s1)]
        cr = ins[tuple(s0)] != ins[tuple(s1)]
        t = np.where(cr, d0 / np.where(cr, d0 - d1, 1), 0)
        for du in (0, 1):
            for dw in (0, 1):
                ix = [slice(None)] * 3
                ix[u] = slice(du, n[u] - 1 + du)
                ix[w] = slice(dw, n[w] - 1 + dw)
                c = cr[tuple(ix)]
                tt = t[tuple(ix)]
                cnt += c
                acc[..., a] += tt * c
                acc[..., u] += du * c
                acc[..., w] += dw * c
    act = cnt > 0
    ids = np.full(cn, -1, np.int64)
    ids[act] = np.arange(act.sum())
    cell = np.argwhere(act)
    P = lo + (cell + acc[act] / cnt[act][:, None]) * h
    quads = []
    for a in range(3):
        u, w = (a + 1) % 3, (a + 2) % 3
        s0 = [slice(None)] * 3
        s1 = [slice(None)] * 3
        s0[a] = slice(0, -1)
        s1[a] = slice(1, None)
        i0, i1 = ins[tuple(s0)], ins[tuple(s1)]
        e = np.argwhere(i0 != i1)
        ok = (e[:, u] > 0) & (e[:, w] > 0) & (e[:, u] < n[u] - 1) & (e[:, w] < n[w] - 1)
        e = e[ok]
        out = i0[tuple(e.T)]

        def cid(du, dw):
            c = e.copy()
            c[:, u] -= du
            c[:, w] -= dw
            return ids[tuple(c.T)]
        q = np.stack([cid(1, 1), cid(0, 1), cid(0, 0), cid(1, 0)], -1)
        q[~out] = q[~out][:, ::-1]
        quads.append(q)
    Q = np.concatenate(quads)
    P = P.astype(F)

    def grad(p, e):
        g = np.zeros_like(p)
        for s in ((1, -1, -1), (-1, -1, 1), (-1, 1, -1), (1, 1, 1)):
            g += V(s) * fn(p + V(s) * e)[:, None]
        return g / (4 * e)
    for _ in range(newton):
        g = grad(P, h * .3)
        gl = np.maximum((g * g).sum(-1), .2)
        st = np.clip(fn(P) / gl, -h * .6, h * .6)
        P = P - g * st[:, None]
    N = grad(P, h * .45)
    N /= np.maximum(ln(N), 1e-6)[:, None]
    return P, N, Q


# ───────────────────────── параметры героев ─────────────────────────
INK = '#241a18'
C = dict(
    bake=dict(
        hip=(.20, .60), knee=(.235, .36), ankle=(.25, .13), leg=(.17, .145, .12),
        sh=(.43, 1.40), el=(.70, 1.13), wr=(.92, .90), arm=(.155, .135, .105),
        hem=.52, spine=.80, chest=1.35, neck=1.60, H=(0, 1.88, .04), hand=1.28, shoe=1.25,
        apron='#c8281c', kerch='#c8281c', skin='#e2a27a', blush='#d2694f', hair='#2b2220',
        eye=((.118, .092, .232), .083), iris='#5b3a22',
        mouth=((0, -.205), (.15, .115)), brow=((.128, .208, .262), .0),
        hat=(0, .24)),
    aisha=dict(
        hip=(.105, 1.03), knee=(.115, .58), ankle=(.12, .12), leg=(.098, .078, .062),
        sh=(.215, 1.74), el=(.42, 1.46), wr=(.60, 1.19), arm=(.082, .07, .058),
        hem=.96, spine=1.2, chest=1.66, neck=1.86, H=(0, 2.30, .03), hand=.98, shoe=.92,
        apron='#2f7d4a', kerch='#2f7d4a', skin='#e9b18a', blush='#dd7d63', hair='#1d1717',
        eye=((.098, .040, .172), .080), iris='#3f2a1c',
        mouth=((0, -.145), (.10, .085)), brow=((.100, .148, .222), .0),
        hat=(0, .22)),
    toqash=dict(
        hip=(.13, .33), knee=(.14, .21), ankle=(.145, .10), leg=(.125, .11, .095),
        sh=(.235, .72), el=(.42, .54), wr=(.58, .39), arm=(.10, .09, .078),
        hem=.28, spine=.45, chest=.70, neck=.82, H=(0, 1.13, .03), hand=.86, shoe=.95,
        apron='#eda31f', kerch='#eda31f', skin='#eaae83', blush='#e2745a', hair='#3a241b',
        eye=((.122, .020, .222), .092), iris='#6b4423',
        mouth=((0, -.165), (.12, .10)), brow=((.128, .146, .270), .0),
        hat=(0, .19)),
)


def torso(n, p):
    c = C[n]
    q = mx(p)
    if n == 'bake':
        d = ell(p, (0, .90, .07), (.55, .47, .50))
        d = smin(d, ell(p, (0, 1.27, .0), (.47, .36, .36)), .22)
        d = smin(d, ell(q, (.25, 1.42, -.01), (.24, .15, .20)), .12)
        d = smin(d, frustum(p, c['hem'], 1.0, .49, .53, .05, .92, (0, .03)), .1)
    elif n == 'aisha':
        d = ell(p, (0, 1.62, .0), (.205, .25, .150))
        d = smin(d, ell(p, (0, 1.30, .0), (.165, .30, .135)), .12)
        d = smin(d, ell(q, (.13, 1.735, -.005), (.12, .075, .095)), .08)
        d = smin(d, frustum(p, c['hem'], 1.36, .255, .15, .035, .84), .10)
    else:
        d = ell(p, (0, .55, .03), (.325, .285, .295))
        d = smin(d, ell(p, (0, .70, .0), (.255, .17, .215)), .12)
        d = smin(d, frustum(p, c['hem'], .60, .315, .30, .045, .94, (0, .015)), .08)
    return d


# ───────────────────────── одежда ─────────────────────────
def jacket(n):
    c = C[n]
    s = dict(bake=1.0, aisha=.62, toqash=.66)[n]

    def f(p):
        d = torso(n, p)
        th = ang(p)
        y = p[:, 1]
        # мягкие складки у талии и плеч
        w = np.sin(y * 21 / s + 1.4 * np.sin(th * 3 + 1.0)) * np.exp(-((y - c['spine']) / (.20 * s)) ** 2)
        d = d - .0075 * s * w * (0.5 + 0.5 * np.abs(np.sin(th)))
        d = d - .006 * s * np.sin(th * 7 + y * 6) * sst(c['spine'], c['hem'], y)
        # планка двубортного кителя
        fr = p[:, 2] > 0
        x0 = .15 * s + (y - c['spine']) * .10
        d = d + np.where(fr, .013 * s * np.exp(-((p[:, 0] - x0) / (.011 * max(s, .8))) ** 2), 0)
        # воротник-стойка
        ny = c['neck']
        R = dict(bake=.215, aisha=.092, toqash=.20)[n]
        z = dict(bake=-.0, aisha=-.012, toqash=.0)[n]
        col = frustum(p, ny - .10 * s, ny + .045 * s, R + .035 * s, R + .015 * s, .018 * s, 1, (0, z))
        return smin(d, col, .035 * s)
    return f


def sleeve(n, side):
    c = C[n]
    S, E, W = [(side * a[0], a[1], z) for a, z in ((c['sh'], 0), (c['el'], .0), (c['wr'], .02))]
    r = c['arm']
    dirv = unit(V(W) - V(E))

    def f(p):
        d = chain(p, [S, E, W], r, .06)
        t = (p - V(E)) @ unit(V(W) - V(S))
        d = d - .10 * r[1] * np.sin(t * 5.2 / r[1] + 1.5 * p[:, 2] / r[1]) * np.exp(-(t / (r[1] * 1.6)) ** 2)
        a = V(W) - dirv * r[2] * .75
        b = V(W) + dirv * r[2] * .18
        # отворот манжеты
        ba = b - a
        L = np.linalg.norm(ba)
        h = (p - a) @ (ba / L)
        rr = ln(p - a - h[:, None] * (ba / L))
        rad = r[2] * 1.17
        dx, dy = rr - rad + .015, np.abs(h - L / 2) - L / 2 + .015
        cuff = np.minimum(np.maximum(dx, dy), 0) + np.sqrt(np.maximum(dx, 0) ** 2 + np.maximum(dy, 0) ** 2) - .015
        cut = (p - b) @ dirv
        return np.minimum(np.maximum(d, cut + .012), cuff)
    return f


def apron(n):
    c = C[n]
    s = dict(bake=1.0, aisha=.62, toqash=.66)[n]
    low = dict(bake=.33, aisha=.62, toqash=.185)[n]
    top = dict(bake=1.34, aisha=1.62, toqash=.70)[n]
    waist = dict(bake=.86, aisha=1.33, toqash=.50)[n]

    def f(p):
        th = np.abs(ang(p))
        y = p[:, 1]
        d = torso(n, p)
        if n == 'bake':
            sk = frustum(p, low, .92, .535, .47, .05, .90, (0, .035))
        elif n == 'aisha':
            sk = frustum(p, low, 1.36, .315, .15, .02, .84)
        else:
            sk = frustum(p, low, .60, .345, .275, .035, .94, (0, .02))
        d = smin(d, sk, .05 * s) - .013 * s
        d = d - .014 * s * np.sin(th * 9) * sst(waist, low, y)
        # нагрудник сверху, запах снизу
        half = np.where(y > waist, .62 - .22 * sst(waist, top, y), 1.75)
        ed = (th - half) * np.sqrt(p[:, 0] ** 2 + p[:, 2] ** 2)
        d = smax(d, ed, .02 * s)
        d = smax(d, y - top, .02 * s)
        # пояс вокруг талии
        base = smin(torso(n, p), sk, .05 * s)
        band = smax(base - .024 * s, np.abs(y - waist) - .036 * s, .014 * s)
        d = np.minimum(d, band)
        # карман
        px, py = p[:, 0] + .17 * s, y - (waist - .19 * s)
        pk = np.maximum(np.abs(px) - .115 * s, np.abs(py) - .095 * s)
        pk = np.maximum(pk, -p[:, 2])
        pk = smax(pk, base - .027 * s, .012 * s)
        d = smin(d, pk, .008)
        # полость под подолом
        R = dict(bake=.47, aisha=.255, toqash=.285)[n]
        cav = frustum(p, low - .2, low + .13 * s, R, R * .9, .03, .90, (0, .025))
        return smax(d, -cav, .02 * s)
    return f


def buttons(n):
    c = C[n]
    s = dict(bake=1.0, aisha=.62, toqash=.66)[n]
    ys = dict(bake=(1.45,), aisha=(1.69,), toqash=(.745,))[n]
    pts = []
    for y in ys:
        for x in (-.105 * s, .105 * s):
            z = np.linspace(.8, 0, 1600, dtype=F)
            q = np.stack([np.full_like(z, x), np.full_like(z, y), z], -1)
            i = np.argmax(torso(n, q) < 0)
            pts.append((x, y, float(z[i])))

    def f(p):
        d = None
        for q in pts:
            e = ell(p, q, (.034 * s, .034 * s, .02 * s))
            d = e if d is None else np.minimum(d, e)
        return d
    return f


def kerchief(n):
    c = C[n]
    s = dict(bake=1.0, aisha=.60, toqash=.72)[n]
    R = dict(bake=.245, aisha=.10, toqash=.225)[n]
    y0 = c['neck'] + dict(bake=.0, aisha=.02, toqash=.005)[n]
    zc = dict(bake=.0, aisha=-.012, toqash=.0)[n]

    def f(p):
        th = ang(p)
        q = p.copy()
        q[:, 2] -= zc
        yy = p[:, 1] - y0 + .06 * s * np.cos(th)
        r = np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2) - R
        d = np.sqrt(r ** 2 * 1.3 + (yy * .72) ** 2) - .062 * s
        d = d - .010 * s * np.sin(yy * 60 / s + th * 3)
        zf = zc + R + .055 * s
        d = smin(d, ell(p, (0, y0 - .075 * s, zf), (.062 * s, .056 * s, .05 * s)), .02 * s)
        for sg, dx, dy in ((1, .13, .16), (-1, .10, .20)):
            e = cone(p, (0, y0 - .08 * s, zf), (sg * dx * s, y0 - .08 * s - dy * s, zf + .015 * s), .03 * s, .085 * s)
            fl = np.abs((p[:, 2] - zf - .01 * s)) - .024 * s
            e = smax(e, fl, .02 * s) - .004 * s * np.sin(p[:, 0] * 60 / s)
            d = smin(d, e, .02 * s)
        return d
    return f


def pants(n):
    c = C[n]

    def f(p):
        q = mx(p)
        a, b, k = [(x[0], x[1], 0) for x in (c['hip'], c['knee'], c['ankle'])]
        d = chain(q, [a, b, k], c['leg'], .05)
        r = c['leg'][2]
        d = d - .10 * r * np.sin(p[:, 1] * 5.5 / r) * sst(b[1] + .05, k[1], p[:, 1])
        pel = ell(p, (0, a[1] + .02, .0), (a[0] + c['leg'][0] * .9, c['leg'][0] * 1.05, c['leg'][0] * 1.15))
        d = smin(d, pel, .06)
        return np.maximum(d, k[1] - .045 - p[:, 1])
    return f


def shoe(n, side):
    c = C[n]
    s = c['shoe']
    x, y = c['ankle']

    def f(p):
        q = (p - V((side * x, 0, .02))) / s
        q[:, 0] -= side * q[:, 2] * .22
        d = ell(q, (0, .055, .10), (.088, .085, .155))
        d = smin(d, ell(q, (0, .075, .0), (.078, .095, .09)), .05)
        d = smin(d, ell(q, (0, .07, .18), (.085, .075, .085)), .04)
        d = smax(d, -q[:, 1], .012)
        sole = np.maximum(d - .013, np.abs(q[:, 1] - .016) - .016)
        return np.minimum(d, sole) * s
    return f


def hand_frame(n, side):
    c = C[n]
    E, W = V((side * c['el'][0], c['el'][1], 0)), V((side * c['wr'][0], c['wr'][1], .02))
    yv = unit(W - E)
    xv = V((0, 0, 1)) - yv * yv[2]
    xv = xv / np.linalg.norm(xv)
    zv = np.cross(xv, yv) * (-side)
    return W, xv, yv, zv, c['hand']


HANDS = ('palm', 'fist', 'purse', 'point', 'ok')
# итальянша қимылдарға керек қолдар
GEST = dict(bake=('purseL', 'purseR'), aisha=('purseR', 'okR'), toqash=('purseL', 'purseR', 'pointL', 'pointR'))


def hand(n, side, grip):
    W, xv, yv, zv, s = hand_frame(n, side)

    def f(p):
        q = (p - W) / s
        q = np.stack([q @ xv, q @ yv, q @ zv], -1).astype(F)
        d = cone(q, (0, -.03, 0), (0, .05, 0), .044, .05)
        d = smin(d, ell(q, (0, .095, 0), (.072, .078, .044)), .04)
        for i, x in enumerate((.056, .0, -.056)):
            L = (.115, .13, .105)[i]
            if grip == 'purse':                       # 🤌 саусақ ұштары бір нүктеде түйіседі
                pts = [(x, .14, 0), (x * 1.12, .205, .022), (x * .36, .268, .066)]
                rr = (.031, .029, .023)
            elif grip == 'point' and i == 0:          # сұқ саусақ
                pts = [(x, .14, 0), (x * 1.06, .215, .004), (x * 1.04, .290, .012)]
                rr = (.031, .029, .025)
            elif grip == 'ok' and i == 0:             # 👌 сақина
                pts = [(x, .14, 0), (x * 1.25, .212, .040), (x * 1.45, .185, .104)]
                rr = (.031, .028, .024)
            elif grip == 'ok':
                pts = [(x, .14, 0), (x * 1.45 - .008, .14 + L * .55, -.006), (x * 1.8 - .022, .14 + L * 1.1, .006)]
                rr = (.031, .029, .025)
            elif grip in ('fist', 'point'):
                pts = [(x, .145, 0), (x * 1.05, .185, .035), (x * 1.05, .165, .085), (x, .12, .085)]
                rr = (.032, .031, .029, .027)
            else:
                pts = [(x, .14, 0), (x * 1.55, .14 + L * .5, .008), (x * 1.95, .14 + L, .032)]
                rr = (.031, .029, .025)
            d = smin(d, chain(q, pts, rr, .015), .009)
        if grip == 'purse':
            th = chain(q, [(.045, .055, .01), (.070, .135, .078), (.012, .248, .104)], (.034, .031, .024), .015)
        elif grip == 'ok':
            th = chain(q, [(.045, .055, .01), (.098, .085, .062), (.088, .150, .116)], (.034, .031, .025), .015)
        elif grip in ('fist', 'point'):
            th = chain(q, [(.05, .06, .01), (.085, .10, .05), (.06, .14, .10)], (.034, .032, .028), .015)
        else:
            th = chain(q, [(.045, .055, .005), (.105, .095, .02), (.135, .15, .035)], (.034, .031, .026), .015)
        d = smin(d, th, .022)
        return d * s
    return f


# ───────────────────────── головы ─────────────────────────
def head_base(n):
    """Форма головы без рта."""
    c = C[n]
    H = V(c['H'])
    (ex, ey, ez), er = c['eye']

    def f(p):
        a = p - H
        q = mx(a)
        if n == 'bake':
            d = ell(a, (0, .05, -.01), (.295, .32, .285))
            d = smin(d, ell(a, (0, -.135, .02), (.335, .205, .275)), .14)
            d = smin(d, ell(q, (.175, -.075, .185), (.125, .10, .105)), .07)
            d = smin(d, ell(a, (0, -.300, .180), (.115, .070, .085)), .08)
            d = smin(d, cone(a, (0, -.2, -.02), (0, -.46, -.04), .2, .215), .08)
            d = smin(d, cone(q, (.04, .185, .255), (.19, .175, .205), .04, .032), .06)
            d = smax(d, -sph(q, (ex, ey, ez + .055), er * 1.02), .035)
            nose = smin(cone(a, (0, .10, .265), (0, .0, .35), .042, .07), ell(a, (0, -.015, .365), (.098, .088, .098)), .05)
            nose = smin(nose, ell(q, (.078, -.035, .315), (.05, .046, .056)), .025)
            d = smin(d, nose, .035)
            ear = smax(ell(q, (.335, .0, -.01), (.045, .10, .072)), -ell(q, (.375, .005, .012), (.032, .068, .045)), .02)
            d = smin(d, ear, .03)
        elif n == 'aisha':
            d = ell(a, (0, .055, -.015), (.230, .265, .245))
            d = smin(d, ell(a, (0, -.115, .035), (.165, .165, .175)), .13)
            d = smin(d, sph(a, (0, -.245, .115), .046), .08)
            d = smin(d, ell(q, (.108, -.062, .125), (.085, .075, .075)), .07)
            d = smin(d, chain(a, [(0, -.16, -.02), (0, -.34, -.035), (0, -.49, -.025)], (.085, .064, .072), .05), .06)
            d = smax(d, -sph(q, (ex, ey, ez + .05), er * 1.0), .03)
            nose = smin(cone(a, (0, .055, .205), (0, -.028, .268), .022, .034), ell(a, (0, -.040, .275), (.040, .034, .038)), .03)
            nose = smin(nose, sph(q, (.030, -.050, .250), .020), .015)
            d = smin(d, nose, .03)
            ear = smax(ell(q, (.232, -.01, -.02), (.030, .066, .048)), -ell(q, (.258, -.007, -.004), (.020, .042, .028)), .015)
            d = smin(d, ear, .02)
        else:
            d = ell(a, (0, .025, -.01), (.315, .30, .30))
            d = smin(d, ell(q, (.165, -.115, .145), (.145, .120, .130)), .10)
            d = smin(d, ell(a, (0, -.215, .135), (.095, .065, .085)), .08)
            d = smin(d, cone(a, (0, -.15, -.02), (0, -.36, -.03), .17, .18), .06)
            d = smax(d, -sph(q, (ex, ey, ez + .055), er * 1.0), .035)
            d = smin(d, ell(a, (0, -.052, .322), (.056, .048, .050)), .028)
            ear = smax(ell(q, (.335, -.035, -.01), (.040, .092, .078)), -ell(q, (.372, -.03, .012), (.028, .060, .048)), .02)
            d = smin(d, ear, .025)
        return d
    return f


# ───────────────────────── рот и мимика ─────────────────────────
# y — линия смыкания, w — полуширина, g — раствор губ в вылепленном состоянии, r — толщина верхней/нижней губы,
# k — изгиб уголков, s — масштаб лица, chin — подбородок, cheek — «яблочко» щеки
M = dict(
    bake=dict(y=-.232, w=.098, g=.050, r=(.015, .021), k=.006, s=1.0, chin=-.315, cheek=(.185, -.075, .245), lip='#b5604c'),
    aisha=dict(y=-.148, w=.062, g=.040, r=(.0125, .0155), k=.007, s=.74, chin=-.245, cheek=(.115, -.070, .180), lip='#b23b38'),
    toqash=dict(y=-.166, w=.078, g=.046, r=(.0115, .0150), k=.008, s=.86, chin=-.225, cheek=(.180, -.105, .235), lip='#c06a55'),
)
JAW = .42   # рад, полное открытие
LID = .44   # тыныш тұрғандағы үстіңгі қабақ бұрышы


@lru_cache(None)
def lipline(n):
    """Точки линии рта на поверхности лица (в системе головы)."""
    m, H, f = M[n], V(C[n]['H']), head_base(n)
    x = np.linspace(-m['w'], m['w'], 13)
    y = m['y'] + m['k'] * (x / m['w']) ** 2
    p = np.stack([x, y, np.full(13, .7)], -1).astype(F)
    for _ in range(90):
        p[:, 2] -= f(p + H) * .8
    return p


def mouth_sd(n, a):
    """SDF щели, полости и двух губ."""
    m, L = M[n], lipline(n)
    S, w = m['s'], m['w']
    u = np.clip(a[:, 0] / w, -1, 1)
    yc = m['y'] + m['k'] * u * u
    zs = np.interp(a[:, 0], L[:, 0], L[:, 2]).astype(F)
    slot = ell(np.stack([a[:, 0], a[:, 1] - yc, np.minimum(a[:, 2] - zs, 0)], -1), (0, 0, 0), (w, m['g'] / 2, .085 * S))
    bag = ell(np.stack([a[:, 0], a[:, 1] - yc, a[:, 2] - zs + .068 * S], -1), (0, 0, 0), (w * .95, .062 * S, .046 * S))
    lu = L[:, 0] / w
    g = m['g'] / 2 * np.sqrt(np.maximum(1 - lu * lu, 0))
    out = []
    for sg, r in ((1, m['r'][0]), (-1, m['r'][1])):
        rr = r * (.50 + .50 * np.sqrt(np.maximum(1 - lu ** 4, 0)))
        if sg > 0:                                    # «лук Купидона»
            rr = rr * (1 - .16 * np.exp(-(lu / .16) ** 2))
        pts = np.stack([L[:, 0], L[:, 1] + sg * (g + rr * .50), L[:, 2] - rr * .30], -1)
        out.append(chain(a, pts, rr, .006))
    return slot, bag, out[0], out[1], yc, zs


def head(n):
    base, H, S = head_base(n), V(C[n]['H']), M[n]['s']

    def f(p):
        d = base(p)
        a = p - H
        near = np.abs(a - V((0, M[n]['y'], lipline(n)[6, 2] - .04))).max(-1) < .24
        if near.any():
            q = a[near]
            slot, bag, up, lo, _, _ = mouth_sd(n, q)
            e = smin(d[near], np.minimum(up, lo), .016 * S)
            e = smax(e, -slot, .006)
            d[near] = smax(e, -bag, .008)
        return d
    return f


def teeth(n, upper):
    m, L, H = M[n], lipline(n), V(C[n]['H'])
    S, w = m['s'], m['w']
    k = 6 if upper else 8
    pitch = 2 * w * .90 / k
    ln_ = (.040 if upper else .030) * S

    def f(p):
        a = p - H
        d = None
        for i in range(k):
            x = (i - (k - 1) / 2) * pitch
            c = abs(i - (k - 1) / 2)
            if n == 'toqash' and upper:               # щербинка
                x += np.sign(x) * .0055
            z = np.interp(x, L[:, 0], L[:, 2]) - (.038 if upper else .047) * S
            dz = (np.interp(x + .01, L[:, 0], L[:, 2]) - np.interp(x - .01, L[:, 0], L[:, 2])) / .02
            t = np.arctan(dz)
            hh = ln_ * (1 if c < 1 else .90 if c < 2 else .94 if c < 3 else .8) / 2
            y = m['y'] + (-.009 * S + hh if upper else -.006 * S - hh)
            q = a - V((x, y, z))
            q = np.stack([q[:, 0] * np.cos(t) + q[:, 2] * np.sin(t), q[:, 1], -q[:, 0] * np.sin(t) + q[:, 2] * np.cos(t)], -1)
            b = V((pitch * .5 - .0003, hh, .0085 * S))
            r = .0052 * S
            e = np.abs(q) - b + r
            e = ln(np.maximum(e, 0)) + np.minimum(e.max(-1), 0) - r
            d = e if d is None else np.minimum(d, e)
        gum = chain(a, np.stack([L[:, 0] * .88, L[:, 1] * 0 + m['y'] + (1 if upper else -1) * ln_ * .98, L[:, 2] - .044 * S], -1), [.011 * S] * 13, .01)
        return smin(d, gum, .004)
    return f


def teeth_color(n, upper):
    m, H = M[n], V(C[n]['H'])
    ln_ = (.040 if upper else .030) * m['s']

    def f(p, N):
        y = (p[:, 1] - H[1] - m['y']) * (1 if upper else -1)
        g = sst(ln_ * .66, ln_ * .80, y)[:, None]
        return hexc('#fdf8ec') * (1 - g) + hexc('#b9544c') * g
    return f


def tongue(n):
    m, L, H = M[n], lipline(n), V(C[n]['H'])
    S, w, z0 = m['s'], m['w'], lipline(n)[6, 2]

    def f(p):
        a = p - H
        c = V((0, m['y'] - .030 * S, z0 - .098 * S))
        d = ell(a, c, (w * .62, .020 * S, .056 * S))
        return d + .0045 * S * np.exp(-(a[:, 0] / (.010 * S)) ** 2) * (a[:, 1] > c[1])
    return f


# Мимика: каждое выражение — гладкое поле смещений вокруг ориентиров лица. Одно и то же поле
# применяется к коже, бровям и усам, поэтому они двигаются вместе, как настоящие ткани.
SHAPES = ('seal', 'jaw', 'smileL', 'smileR', 'sad', 'pucker', 'stretch', 'sneer', 'browIn', 'browDown', 'browOutL', 'browOutR', 'puff', 'press', 'squeeze')


def face_field(n, shape, a):
    c, m, L = C[n], M[n], lipline(n)
    S, w, y0, z0 = m['s'], m['w'], m['y'], L[6, 2]
    (ex, ey, ez), er = c['eye']
    bx, by, bz = c['brow'][0]
    q = mx(a)
    sx = np.where(a[:, 0] >= 0, 1, -1).astype(F)
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    D = np.zeros_like(a)
    cor = V((w, y0 + m['k'], L[-1, 2]))

    def G(ctr, sg):
        t = (q - V(ctr)) / V(np.broadcast_to(sg, 3))
        return np.exp(-(t * t).sum(-1))

    def add(k, dx, dy, dz):
        D[:, 0] += k * dx * sx
        D[:, 1] += k * dy
        D[:, 2] += k * dz

    def bulge(k, amt):
        o = a - V((0, 0, -.05))
        o = o / np.maximum(ln(o), 1e-5)[:, None]
        D[:] += o * (k * amt)[:, None]
    u = np.clip(x / w, 0, 1)
    yc = y0 + m['k'] * u * u
    zs = np.interp(x, L[6:, 0], L[6:, 2])
    gap = m['g'] / 2 * np.sqrt(np.maximum(1 - u * u, 0))
    front = sst(zs - .16 * S, zs - .10 * S, z)
    lower = y < yc
    if shape == 'seal':
        d = np.maximum(np.abs(y - yc) - gap, 0)
        k = np.exp(-(d / (.050 * S)) ** 2) * front * gap
        D[:, 1] = np.where(lower, k, -k)
    elif shape == 'jaw':
        far = np.maximum(x - w * .94, 0)
        tau = .003 * S + .95 * far
        k = sst(-1, 1, (yc + .30 * far - y) / tau)
        k = k * sst(-.05 * S, .13 * S, z) * sst(m['chin'] - .20 * S, m['chin'] - .07 * S, y)
        lens = 1 - .80 * np.clip(x / (w * 1.06), 0, 1) ** 2.6 * np.exp(-(np.maximum(yc - y, 0) / (.055 * S)) ** 2)
        k = k * np.where(x < w * 1.06, lens, 1 - .80 * np.exp(-(np.maximum(yc - y, 0) / (.055 * S)) ** 2) * np.exp(-((x - w * 1.06) / (.05 * S)) ** 2))
        J = V((0, y0 + .10 * S, -.02))
        r = a - J
        cs, sn = np.cos(JAW), np.sin(JAW)
        D[:, 1] = k * (r[:, 1] * cs - r[:, 2] * sn - r[:, 1])
        D[:, 2] = k * (r[:, 1] * sn + r[:, 2] * cs - r[:, 2]) * .6
        D[:, 0] = -k * a[:, 0] * .10
        # щёки втягиваются вслед за челюстью
        add(G((w + .055 * S, y0 + .02 * S, L[-1, 2] - .02), (.06 * S, .09 * S, .09 * S)), -.012 * S, -.010 * S, 0)
    elif shape in ('smileL', 'smileR'):
        s = 1 if shape[-1] == 'L' else -1
        side = sst(-.035 * S, .035 * S, a[:, 0] * s)
        k = G(cor, (.066 * S, .055 * S, .085 * S))
        add(k, .036 * S, .034 * S, -.024 * S)
        ch = V(m['cheek'])
        add(G(ch, .080 * S), .004 * S, .026 * S, 0)
        bulge(G(ch, .072 * S), .022 * S)
        # носогубная складка
        A, B = np.array([.052 * S, y0 + .150 * S]), np.array([w + .040 * S, y0 + .004 * S])
        ba = B - A
        h = np.clip(((x - A[0]) * ba[0] + (y - A[1]) * ba[1]) / (ba @ ba), 0, 1)
        dist = np.sqrt((x - A[0] - h * ba[0]) ** 2 + (y - A[1] - h * ba[1]) ** 2)
        bulge(np.exp(-(dist / (.0145 * S)) ** 2) * sst(0, .2, z) * np.sin(np.pi * np.clip(h * .8 + .15, 0, 1)), -.0095 * S)
        # нижнее веко подпирается щекой
        add(G((ex, ey - er * 1.10, ez + er * .6), (.070 * S, .034 * S, .07)), 0, .017 * S, .004 * S)
        D *= side[:, None]
    elif shape == 'sad':
        add(G(cor, (.058 * S, .050 * S, .08 * S)), .006 * S, -.034 * S, -.006 * S)
        mid = G((0, y0 - .022 * S, z0), (.050 * S, .034 * S, .06 * S))
        add(mid, 0, .009 * S, .012 * S)
        add(G((0, m['chin'] + .02 * S, z0 - .03), (.06 * S, .035 * S, .07 * S)), 0, .014 * S, .008 * S)
    elif shape == 'pucker':
        k = G((0, y0, z0), (w * 1.55, .070 * S, .11 * S))
        D[:, 0] -= a[:, 0] * k * .50
        D[:, 2] += k * .034 * S
        D[:, 1] += np.where(lower, -1, 1) * k * .003 * S * np.exp(-(x / (w * .6)) ** 2) * front
    elif shape == 'stretch':
        add(G(cor, (.060 * S, .055 * S, .085 * S)), .034 * S, -.012 * S, -.022 * S)
        add(G((w * .7, y0 - .02 * S, zs.mean()), (.05 * S, .03 * S, .08 * S)) * lower, .004 * S, -.012 * S, 0)
        add(G((w + .05 * S, y0 - .08 * S, .10), .06 * S), .010 * S, -.010 * S, 0)
    elif shape == 'sneer':
        k = G((.030 * S, y0 + .020 * S, z0), (.060 * S, .038 * S, .07 * S)) * np.where(lower, 0, 1) * front
        add(k, .002 * S, .025 * S, .006 * S)
        add(G((.045 * S, y0 + .165 * S, z0 + .02), (.035 * S, .045 * S, .07)), .004 * S, .012 * S, 0)
        bulge(G(m['cheek'], .07 * S), .010 * S)
    elif shape == 'browIn':
        k = G((bx * .38, by - .004, bz), (.066 * S, .075 * S, .12))
        add(k, -.004 * S, .052 * S, .006 * S)
        add(G((bx + .09 * S, by - .02 * S, bz - .05), (.055 * S, .06 * S, .10)), 0, -.018 * S, 0)
    elif shape == 'browDown':
        add(G((bx * .50, by, bz), (.080 * S, .070 * S, .12)), -.017 * S, -.040 * S, .010 * S)
        add(G((bx + .08 * S, by, bz - .04), (.05 * S, .06 * S, .10)), 0, .010 * S, 0)
        bulge(np.exp(-((x - .014 * S) / (.007 * S)) ** 2) * np.exp(-((y - by + .03 * S) / (.035 * S)) ** 2) * (z > 0), -.006 * S)
    elif shape in ('browOutL', 'browOutR'):
        s = 1 if shape[-1] == 'L' else -1
        add(G((bx + .045 * S, by, bz - .02), (.085 * S, .075 * S, .12)) * sst(-.01, .03, a[:, 0] * s), .002 * S, .048 * S, 0)
    elif shape == 'puff':
        bulge(G((w + .085 * S, y0 + .025 * S, L[-1, 2] - .025), (.080 * S, .080 * S, .10 * S)), .050 * S)
        bulge(G((0, y0 + .045 * S, z0), (.08 * S, .03 * S, .06 * S)), .010 * S)
    elif shape == 'squeeze':                          # көзін тас жұму: айналасы жиырылып, шардың шетін жабады
        dx, dy = x - ex, y - ey
        r = np.sqrt(dx * dx + dy * dy) + 1e-6
        k = np.exp(-((r - er * 1.18) / (.036 * S + .012)) ** 2) * sst(ez - .04, ez + .02, z)
        D[:, 0] -= k * dx / r * .016 * S * sx
        D[:, 1] -= k * dy / r * .020 * S
        D[:, 2] += k * .034 * S
        th = np.arctan2(dy, dx)
        D[:, 2] += np.exp(-((r - er * 1.55) / (.03 * S)) ** 2) * sst(ez - .08, ez, z) * np.exp(-(th / .8) ** 2) * np.cos(th * 11) * .0045 * S
    elif shape == 'press':
        k = np.exp(-((y - yc) / (.032 * S)) ** 2) * sst(w * 1.25, w * .7, x) * front
        D[:, 2] -= k * .013 * S
        D[:, 1] += np.where(lower, 1, -1) * k * .004 * S
        add(G((0, m['chin'] + .02 * S, z0 - .03), (.055 * S, .035 * S, .07 * S)), 0, .010 * S, .007 * S)
    return D


def shape_deltas(n, v, N, skip=()):
    """Смещения вершин и нормалей для каждого выражения."""
    a = (v - V(C[n]['H'])).astype(np.float64)
    out = {}
    for k in SHAPES:
        if k in skip:
            continue
        D = face_field(n, k, a)
        if np.abs(D).max() < 4e-4:
            continue
        e = .0025
        Jm = np.zeros((len(a), 3, 3))
        for i in range(3):
            o = np.zeros(3)
            o[i] = e
            Jm[:, :, i] = (face_field(n, k, a + o) - face_field(n, k, a - o)) / (2 * e)
        Jm = np.clip(Jm, -1.5, 1.5)
        # нормаль деформированной поверхности: n' = cof(I+J) n
        T = Jm + np.eye(3)
        cof = np.stack([np.cross(T[:, 1], T[:, 2]), np.cross(T[:, 2], T[:, 0]), np.cross(T[:, 0], T[:, 1])], 1)
        n1 = np.einsum('nij,nj->ni', cof, N)
        n1 /= np.maximum(np.linalg.norm(n1, axis=1), 1e-5)[:, None]
        w = sst(1e-5, 4e-4, np.linalg.norm(D, axis=1) + .002 * np.abs(Jm).max((1, 2)))[:, None]
        out[k] = (D, (n1 - N) * w)
    return out


def head_color(n):
    c = C[n]
    H = V(c['H'])
    base, bl = hexc(c['skin']), hexc(c['blush'])

    def f(p, N):
        a = p - H
        q = mx(a)
        g = lambda ctr, r: np.exp(-((q - V(ctr)) ** 2).sum(-1) / (r * r))
        if n == 'bake':
            k = .75 * g((.19, -.07, .27), .10) + .95 * g((0, -.02, .43), .10) + .6 * g((.37, 0, 0), .08)
        elif n == 'aisha':
            k = .70 * g((.135, -.075, .19), .075) + .55 * g((0, -.045, .31), .045) + .5 * g((.25, 0, 0), .05)
        else:
            k = .85 * g((.20, -.10, .25), .095) + .9 * g((0, -.05, .37), .065) + .7 * g((.36, -.03, 0), .09)
        col = base + (bl - base) * np.clip(k, 0, 1)[:, None]
        if n == 'toqash':  # веснушки
            for fx, fy in ((.10, -.085), (.135, -.065), (.16, -.095), (.125, -.115), (.19, -.07)):
                m = np.exp(-(((q[:, 0] - fx) / .010) ** 2 + ((q[:, 1] - fy) / .010) ** 2)) * (a[:, 2] > .1)
                col = col + (hexc('#b0683f') - col) * (.7 * m)[:, None]
        # губы и полость рта
        slot, bag, up, lo, yc, zs = mouth_sd(n, a)
        S = M[n]['s']
        lip = sst(.0055 * S, -.0005, np.minimum(up, lo)) * (a[:, 2] > 0)
        col = col + (hexc(M[n]['lip']) - col) * ((.92 if n == 'aisha' else .72) * lip)[:, None]
        ins = sst(.010 * S, .002, np.minimum(slot, bag)) * sst(-.007 * S, -.015 * S, a[:, 2] - zs)
        return col + (hexc('#4a1210') - col) * ins[:, None]
    return f


def hair(n):
    H = V(C[n]['H'])

    def f(p):
        a = p - H
        q = mx(a)
        th = ang(a)
        if n == 'bake':   # виски и затылок
            d = smin(ell(a, (0, .05, -.01), (.295, .32, .285)), ell(a, (0, -.135, .02), (.335, .205, .275)), .14) - .022
            d = d - .006 * np.sin(q[:, 2] * 70 + a[:, 1] * 22 + 1.5 * np.sin(a[:, 1] * 16))
            d = smax(d, a[:, 1] - .275, .03)
            d = smax(d, -.17 - a[:, 1] - .10 * sst(0, -.2, a[:, 2]), .03)
            d = smax(d, a[:, 2] - .085 + .35 * np.maximum(-a[:, 1], 0), .03)
            d = smax(d, -(ell(q, (.35, -.005, .0), (.07, .118, .088))), .02)
        elif n == 'aisha':   # гладкие волосы на пробор
            d = smin(ell(a, (0, .055, -.015), (.230, .265, .245)), ell(a, (0, -.115, -.02), (.165, .165, .175)), .13) - .032
            st = np.arctan2(q[:, 0], a[:, 1] + .35)
            d = d - .0035 * np.sin(st * 40 + a[:, 2] * 9 + 1.4 * np.sin(st * 11))
            face = ell(q, (.040, -.095, .26), (.180, .315, .235))
            d = smax(d, -face, .03)
            d = smax(d, -(a[:, 1] + .20), .04)
            d = d + .010 * np.exp(-(a[:, 0] / .010) ** 2)
        else:   # вихры из-под колпака
            d = ell(a, (0, .035, -.015), (.325, .31, .31)) - .008
            d = d - .010 * np.sin(th * 26 + a[:, 1] * 20)
            d = smax(d, -(a[:, 1] - .02 + .16 * sst(.12, -.25, a[:, 2]) - .21 * sst(.08, .22, a[:, 2])), .03)
            d = smax(d, -(ell(q, (.35, -.04, .0), (.06, .10, .09))), .02)
            for x, y, r in ((-.17, .115, .05), (-.06, .13, .055), (.07, .125, .05), (.17, .10, .045)):
                lock = cone(a, (x, y + .125, .195 - abs(x) * .25), (x + .05, y + .066, .279 - abs(x) * .30), r * .8, .008)
                d = smin(d, lock, .02)
        return d
    return f


def braid(side):
    c = C['aisha']
    H = V(c['H'])
    path = V([(.20, -.14, -.07), (.235, -.30, -.03), (.225, -.48, .085), (.195, -.70, .165), (.185, -.93, .185)])
    path = path * V((side, 1, 1)) + H
    n = 11
    t = np.linspace(0, len(path) - 1.001, n)
    pts = [path[int(i)] + (path[int(i) + 1] - path[int(i)]) * (i - int(i)) for i in t]

    def f(p):
        d = None
        for i, q in enumerate(pts):
            r = .058 - .018 * i / n
            o = (1 if i % 2 else -1) * r * .42
            e = ell(p, q + V((o, 0, 0)), (r * .92, r * 1.25, r * .86))
            e = e - .0022 * np.sin((p[:, 0] * (1 if i % 2 else -1) + p[:, 1]) * 170)
            d = e if d is None else smin(d, e, .012)
        end = pts[-1]
        tuft = cone(p, end + V((0, -.05, 0)), end + V((0, -.15, .012)), .034, .008) - .004 * np.sin(p[:, 0] * 190)
        return smin(d, tuft, .02)
    return f, pts


def tie(side):
    _, pts = braid(side)
    e = pts[-1] + V((0, -.035, 0))

    def f(p):
        d = ell(p, e, (.040, .022, .040))
        for s in (1, -1):
            d = smin(d, ell(p, e + V((s * .052, .010, .03)), (.040, .028, .016)), .012)
        return d
    return f


def mustache(p):
    a = p - V(C['bake']['H'])
    q = mx(a)
    pts = [(.0, -.098, .385), (.10, -.125, .375), (.205, -.155, .32), (.305, -.125, .265), (.365, -.035, .235), (.345, .035, .232), (.300, .040, .236)]
    rr = (.050, .080, .066, .044, .028, .017, .008)
    d = chain(q, pts, rr, .04)
    # пряди вдоль уса
    g = (a[:, 1] + .9 * a[:, 2] + .30 * q[:, 0])
    d = d - .0045 * np.sin(g * 80 + 1.4 * np.sin(g * 23))
    return d + .012 * np.exp(-(a[:, 0] / .014) ** 2)


def brow(n, side):
    c = C[n]
    (x, y, z), _ = c['brow']
    H = V(c['H'])
    k = dict(bake=1.25, aisha=.72, toqash=.85)[n]
    th = dict(bake=1.25, aisha=.46, toqash=.78)[n]

    def f(p):
        a = p - H
        a[:, 0] *= side
        pts = [(x - .075 * k, y - .012 * k, z + .012), (x, y + .016 * k, z + .004), (x + .085 * k, y - .016 * k, z - .05 * k)]
        d = chain(a, pts, (.026 * th, .030 * th, .011 * th), .03)
        return d - .0014 * th * np.sin((a[:, 0] * 1.6 + a[:, 1]) * 105)
    return f


def lashes(side):
    return lambda p: smax(_lashes(p), -side * p[:, 0], .002)


def _lashes(p):
    """Стрелки ресниц Айши — часть верхнего века."""
    c = C['aisha']
    H = V(c['H'])
    (ex, ey, ez), er = c['eye']
    q = mx(p - H) - V((ex, ey, ez))
    d = None
    rim = lambda t, r: (np.sin(t) * r, np.cos(t) * np.sin(LID) * r, np.cos(t) * np.cos(LID) * r)
    for t in np.linspace(-.75, 1.25, 20):
        s = sph(q, rim(t, er * 1.075), .0040 + .0035 * max(t + .3, 0))
        d = s if d is None else smin(d, s, .008)
    for t, l in ((.55, .22), (.85, .30), (1.12, .40)):          # үш ұзын кірпік
        A, B = V(rim(t, er * 1.07)), V(rim(t + .10, er * (1.07 + l)))
        d = smin(d, cone(q, A, B + V((0, er * l * .55, 0)), .0068, .0018), .008)
    return d


# ───────────────────────── колпаки ─────────────────────────
HATUP = dict(bake=.055, aisha=.045, toqash=.060)


def hat(n):
    H = V(C[n]['H'])

    def f(p):
        a = p - H - V((0, HATUP[n], 0))
        th = ang(a)
        y = a[:, 1]
        if n == 'bake':
            band = frustum(a, .185, .365, .278, .272, .022, 1, (0, -.012))
            puf = ell(a, (0, .53, -.015), (.385, .205, .365))
            puf = smin(puf, ell(a, (.12, .60, .05), (.24, .15, .22)), .08)
            puf = smin(puf, ell(a, (-.16, .57, -.06), (.22, .15, .22)), .08)
            fold = np.sin(th * 13 + 1.2 * np.sin(th * 3)) * (.030 * sst(.62, .38, y) + .006)
            puf = puf - fold
            d = smin(band, puf, .022)
            return smax(d, -ell(a, (0, .10, -.01), (.262, .26, .255)), .01)
        if n == 'aisha':
            q = a.copy()
            q[:, 0] -= .06 * sst(.35, 1.0, y) ** 2
            band = frustum(a, .165, .315, .236, .226, .018, 1, (0, -.018))
            r1 = frustum(q, .27, .88, .205, .262, .07, 1, (0, -.02))
            r1 = r1 - .011 * np.cos(th * 19) * sst(.93, .55, y) * sst(.28, .4, y)
            top = ell(q, (0, .87, -.02), (.255, .085, .245)) - .010 * np.sin(th * 7 + 2)
            d = smin(r1, top, .05)
            d = smin(band, d, .016)
            return smax(d, -ell(a, (0, .06, -.015), (.218, .25, .228)), .01)
        # Тоқаш: колпак велик и съехал
        band = frustum(a, .135, .275, .325, .322, .022, 1, (0, -.012))
        puf = ell(a, (.03, .39, -.02), (.40, .165, .37))
        puf = smin(puf, ell(a, (.29, .335, .0), (.22, .155, .235)), .10)
        puf = smin(puf, ell(a, (-.08, .47, -.03), (.25, .13, .24)), .08)
        puf = puf - np.sin(th * 12 + 1.5 * np.sin(th * 2)) * (.026 * sst(.50, .28, y) + .006)
        d = smin(band, puf, .022)
        return smax(d, -ell(a, (0, .04, -.01), (.308, .27, .295)), .01)
    return f


# ───────────────────────── сборка ─────────────────────────
def hexc(h):
    return V([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def skeleton(n):
    c = C[n]
    J = [('pelvis', None, (0, c['hip'][1], 0)), ('spine', 'pelvis', (0, c['spine'], 0)), ('head', 'spine', (0, c['neck'], -.01)),
         ('hat', 'head', tuple(float(x) for x in V(c['H']) + V((0, c['hat'][1], 0))))]
    for s, k in ((1, 'L'), (-1, 'R')):
        J += [('arm' + k, 'spine', (s * c['sh'][0], c['sh'][1], 0)), ('fore' + k, 'arm' + k, (s * c['el'][0], c['el'][1], 0)),
              ('hand' + k, 'fore' + k, (s * c['wr'][0], c['wr'][1], .02)),
              ('leg' + k, 'pelvis', (s * c['hip'][0], c['hip'][1], 0)), ('shin' + k, 'leg' + k, (s * c['knee'][0], c['knee'][1], 0)),
              ('foot' + k, 'shin' + k, (s * c['ankle'][0], c['ankle'][1], 0))]
    if n == 'aisha':
        for s, k in ((1, 'L'), (-1, 'R')):
            _, pts = braid(s)
            par = 'head'
            for i, j in enumerate((0, 4, 7)):
                nm = f'braid{k}{i}'
                J.append((nm, par, tuple(float(x) for x in pts[j])))
                par = nm
    return J


def parts(n):
    """имя: (функция, материал, цвет, кость|вес, границы, шаг)"""
    c = C[n]
    H = c['H']
    k = dict(bake=1.0, aisha=.8, toqash=.8)[n]
    hx = lambda r, y0, y1: ((H[0] - r, H[1] + y0, H[2] - r), (H[0] + r, H[1] + y1, H[2] + r))
    P = {}
    W = dict(bake=.75, aisha=.42, toqash=.48)[n]
    top = c['neck'] + .1
    P['jacket'] = (jacket(n), 'cloth', '#faf6f0', 'torso', ((-W, c['hem'] - .06, -W), (W, top, W)), .025 * k)
    P['apron'] = (apron(n), 'linen', c['apron'], 'torso', ((-W, c['hem'] - .42, -W), (W, top, W)), .0205 * k)
    P['buttons'] = (buttons(n), 'gloss', c['apron'], 'spine', ((-.2, c['chest'] - .1, 0), (.2, c['neck'], W)), .0085 * k)
    P['kerchief'] = (kerchief(n), 'linen', c['kerch'], 'spine', ((-.42, c['neck'] - .4, -.42), (.42, c['neck'] + .14, .48)), .0155 * k)
    P['pants'] = (pants(n), 'cloth', '#33302f', 'legs', ((-.5, 0, -.3), (.5, c['hip'][1] + .25, .3)), .019 * k)
    for s, q in ((1, 'L'), (-1, 'R')):
        a = np.sort([s * (c['sh'][0] - .22), s * (c['wr'][0] + .14)])
        P['sleeve' + q] = (sleeve(n, s), 'cloth', '#faf6f0', 'arm' + q, ((a[0], c['wr'][1] - .16, -.22), (a[1], c['sh'][1] + .22, .24)), .0165 * k)
        P['shoe' + q] = (shoe(n, s), 'leather', '#3c2620', 'foot' + q, ((s * c['ankle'][0] - .24, -.02, -.2), (s * c['ankle'][0] + .24, .3, .48)), .0155 * k)
        wx, wy = s * c['wr'][0], c['wr'][1]
        for g in ('palm', 'fist') + tuple(k[:-1] for k in GEST[n] if k[-1] == q):
            nm = g + q
            P[nm] = (hand(n, s, g), 'skin', c['skin'], 'hand' + q, ((wx - .42, wy - .42, -.3), (wx + .42, wy + .2, .36)), .0125 * k)
        b = brow(n, s)
        P['brow' + q] = (b, 'hair', c['hair'], 'brow' + q, ((H[0] + min(0, s * .3), H[1], H[2]), (H[0] + max(0, s * .3), H[1] + .36, H[2] + .4)), .0095 * k)
    P['head'] = (head(n), 'skin', head_color(n), 'head', hx(.50, -.66 if n == 'aisha' else -.5, .42), dict(bake=.0112, aisha=.0088, toqash=.0100)[n])
    P['hair'] = (hair(n), 'hair', c['hair'], 'head', hx(.48, -.45, .42), .0175 * k)
    P['hat'] = (hat(n), 'cloth', '#fbf7f1', 'hat', hx(.62, .08, 1.08), .021 * k)
    S, my, mz = M[n]['s'], H[1] + M[n]['y'], H[2] + lipline(n)[6, 2]
    bx = ((-.15 * S, my - .09 * S, mz - .20 * S), (.15 * S, my + .09 * S, mz + .02))
    P['teethU'] = (teeth(n, True), 'teeth', teeth_color(n, True), 'head', bx, .0052 * S)
    P['teethD'] = (teeth(n, False), 'teeth', teeth_color(n, False), 'jaw', bx, .0052 * S)
    P['tongue'] = (tongue(n), 'teeth', '#d9666a', 'jaw', bx, .0085 * S)
    if n == 'bake':
        P['mustache'] = (mustache, 'hair', c['hair'], 'mustache', hx(.5, -.3, .16), .0115)
    if n == 'aisha':
        for s, q in ((1, 'L'), (-1, 'R')):
            P['lash' + q] = (lashes(s), 'hair', c['hair'], 'lash' + q, hx(.3, -.12, .22), .0042)
            f, pts = braid(s)
            lo, hi = np.min(pts, 0) - .16, np.max(pts, 0) + .1
            P['braid' + q] = (f, 'hair', c['hair'], 'braid' + q, (lo, hi), .0125)
            P['tie' + q] = (tie(s), 'linen', '#c8281c', 'braid' + q, (lo - .06, V((hi[0] + .06, lo[1] + .32, hi[2] + .06))), .0085)
    return P


def weights(n, rule, p, names):
    c = C[n]
    ix = {k: i for i, k in enumerate(names)}
    y = p[:, 1]
    J = np.zeros((len(p), 4), np.uint8)
    W = np.zeros((len(p), 4), F)
    if rule == 'torso':
        sp = sst(c['hip'][1], c['chest'] - .05, y)
        leg = .85 * sst(c['hip'][1] + .08, c['hem'] - .12, y)
        side = sst(-.10, .10, p[:, 0])
        J[:] = (ix['pelvis'], ix['spine'], ix['legL'], ix['legR'])
        W[:, 0] = (1 - sp) * (1 - leg)
        W[:, 1] = sp
        W[:, 2] = (1 - sp) * leg * side
        W[:, 3] = (1 - sp) * leg * (1 - side)
    elif rule == 'legs':
        s = p[:, 0] > 0
        hy, ky = c['hip'][1], c['knee'][1]
        b = c['leg'][1]
        up = sst(hy - .3 * b, hy + b * .8, y)
        lo = sst(ky + b * .6, ky - b * .6, y)
        J[:, 0] = ix['pelvis']
        J[:, 1] = np.where(s, ix['legL'], ix['legR'])
        J[:, 2] = np.where(s, ix['shinL'], ix['shinR'])
        W[:, 0] = up
        W[:, 1] = (1 - up) * (1 - lo)
        W[:, 2] = (1 - up) * lo
    elif rule in ('armL', 'armR'):
        s = 1 if rule[-1] == 'L' else -1
        S, E, Wr = V((s * c['sh'][0], c['sh'][1], 0)), V((s * c['el'][0], c['el'][1], 0)), V((s * c['wr'][0], c['wr'][1], .02))
        t = (p - E) @ unit(Wr - S)
        k = sst(-c['arm'][1] * .75, c['arm'][1] * .75, t)
        J[:, 0], J[:, 1] = ix[rule], ix['fore' + rule[-1]]
        W[:, 0], W[:, 1] = 1 - k, k
    elif rule in ('braidL', 'braidR'):
        _, pts = braid(1 if rule[-1] == 'L' else -1)
        y1, y2 = pts[4][1], pts[7][1]
        a, b = sst(y1 + .07, y1 - .07, y), sst(y2 + .07, y2 - .07, y)
        J[:, 0], J[:, 1], J[:, 2] = ix[rule + '0'], ix[rule + '1'], ix[rule + '2']
        W[:, 0], W[:, 1], W[:, 2] = 1 - a, a * (1 - b), a * b
    return J, W


SKINNED = ('torso', 'legs', 'armL', 'armR', 'braidL', 'braidR')


# Телефон нұсқасы: тор қадамын неше есе ірілету керек. Жұқа бөлшектер (кірпік, қас) аз ірілетіледі.
LITE = dict(head=1.6, lash=1.25, brow=1.6, mustache=1.8, buttons=1.7, teeth=1.7, tongue=1.7, palm=1.75, fist=1.75, purse=1.75, point=1.75, ok=1.75, tie=1.6, braid=1.7, kerchief=1.4, apron=1.5, jacket=1.7, sleeve=1.9, shoe=1.9, hat=1.65)


def coarse(name, lite):
    return next((k for q, k in LITE.items() if name.startswith(q)), 1.95) if lite else 1


def build(job):
    n, name, lite = job
    P = parts(n)
    fn, mat, col, rule, (lo, hi), h = P[name]
    h *= coarse(name, lite)
    v, N, Q = mesh(fn, lo, hi, h)
    # AO по всему персонажу сразу
    skip = {h + q for h in HANDS[1:] for q in 'LR'} | {'lashL', 'lashR', 'teethU', 'teethD', 'tongue'} | ({'palmL', 'palmR'} if name.startswith(HANDS[1:]) else set())
    if name.startswith(('hat', 'palm', 'fist', 'shoe', 'brow')):
        pass
    occ = np.zeros(len(v), F)
    others = [q[0] for k, q in P.items() if k not in skip]
    for i, dl in enumerate((.02, .05, .10, .17, .26)):
        q = v + N * dl
        d = np.min([f(q.copy()) for f in others], 0)
        occ += np.clip(dl - d, 0, dl) / dl * (.42, .30, .20, .14, .10)[i]
    ao = np.clip(1 - occ * .95, .62 if name.startswith(('teeth', 'tongue')) else .12, 1)
    if lite and name in ('jacket', 'pants', 'hair'):                    # киімнің астында қалған жері сәл ішке кіреді: ірі торда үстіңгі матадан шығып тұрмайды
        v = v - N * (.016 * sst(.50, .15, ao))[:, None]
    rgb = col(v, N) if callable(col) else np.broadcast_to(hexc(col), v.shape)
    names = [j[0] for j in skeleton(n)]
    out = dict(chef=n, name=name, mat=mat, rule=rule, v=v, n=N, q=Q, c=np.concatenate([rgb, ao[:, None]], 1))
    # выпуклость: на гребнях складок копоть стирается первой
    e = .011
    lap = -6 * fn(v.copy())
    for d in np.eye(3, dtype=F) * e:
        lap = lap + fn(v + d) + fn(v - d)
    out['k'] = np.clip(.5 + lap / (e * e) / 130, 0, 1)
    if rule in SKINNED:
        out['j'], out['w'] = weights(n, rule, v, names)
    if name in ('head', 'browL', 'browR', 'mustache'):
        out['m'] = shape_deltas(n, v, N, ('jaw', 'seal', 'sneer', 'press', 'squeeze') if name == 'mustache' else ())
    return out


class Pack:
    """Двоичный контейнер моделей: части пишутся подряд, описание — в json. Читает js/scene/chef.js (geometry)."""

    def __init__(self):
        self.blob, self.tot = bytearray(), 0

    def put(self, a):
        while len(self.blob) % 4:
            self.blob.append(0)
        o = len(self.blob)
        self.blob.extend(a.tobytes())
        return o

    @staticmethod
    def split(a):
        """16 бит → кіші байттар, сосын үлкен байттар: gzip әлдеқайда жақсы қысады."""
        return np.frombuffer(a.astype('<i2').tobytes(), 'u1').reshape(-1, 2).T.ravel()

    def part(self, r):
        put, split, v = self.put, self.split, r['v']
        lo, hi = v.min(0), v.max(0)
        sc = np.maximum(hi - lo, 1e-6)
        e = dict(n=r['name'], m=r['mat'], b=r['rule'], vc=len(v), qc=len(r['q']), lo=lo.tolist(), sc=sc.tolist())
        vq = np.round((v - lo) / sc * 65535).astype('<i4')
        e['v'] = put(split(np.diff(vq, axis=0, prepend=vq[:1] * 0).T.ravel()))
        e['nr'] = put(np.round(np.clip(r['n'], -1, 1) * 127).astype('i1').T.ravel())
        e['c'] = put(np.round(np.clip(r['c'], 0, 1) * 255).astype('u1').T.ravel())
        assert len(v) < 65536, r['name']
        qq = r['q'].astype('<i4')
        e['q'] = put(split(np.concatenate([np.diff(qq[:, 0], prepend=0), *(qq[:, 1:] - qq[:, :1]).T])))
        e['k'] = put((np.round(r['k'] * 42) * 6).astype('u1'))
        if 'm' in r:
            e['mt'] = {}
            for k, (D, dn) in r['m'].items():
                sc_ = float(np.abs(D).max())
                # көзге көрінбейтін ұсақ ығысуларды нөлдейміз: файл жақсы қысылады
                D = np.where(np.linalg.norm(D, axis=1, keepdims=True) < 2.5e-4, 0, D)
                dn = np.where(np.linalg.norm(dn, axis=1, keepdims=True) < .02, 0, dn)
                a = np.round(D / sc_ * 1023).astype('<i2').T.ravel()      # ось бойынша + айырма: ұқсас сандар қатар тұрады
                b = np.round(np.clip(dn / 2, -1, 1) * 48).astype('i1').T.ravel()
                e['mt'][k] = [put(split(np.diff(a, prepend=a[:1] * 0))), round(sc_, 6), put(b)]
        if 'j' in r:
            e['j'] = put(r['j'])
            e['w'] = put(np.round(r['w'] / r['w'].sum(1, keepdims=True) * 255).astype('u1'))
        self.tot += len(v)
        print(f"{r['chef']:7s}{r['name']:10s}{len(v):7d} verts")
        return e

    def save(self, name, meta):
        os.makedirs(OUT, exist_ok=True)
        z = gzip.compress(bytes(self.blob), 9, mtime=0)                   # браузер DecompressionStream арқылы ашады
        with open(os.path.join(OUT, name + '.bin'), 'wb') as f:
            f.write(z)
        with open(os.path.join(OUT, name + '.json'), 'w', encoding='utf-8') as f:
            json.dump(meta, f, separators=(',', ':'))
        print(name, 'verts', self.tot, ' gz KB', len(z) // 1024)


def main():
    lite = '--lite' in sys.argv
    jobs = [(n, k, lite) for n in C for k in parts(n)]
    with Pool(min(16, os.cpu_count())) as pool:
        res = pool.map(build, jobs, chunksize=1)
    pack, meta = Pack(), {n: dict(bones=[], parts=[]) for n in C}
    for n in C:
        c = C[n]
        meta[n]['bones'] = [dict(n=a, p=b, x=[round(float(t), 4) for t in x]) for a, b, x in skeleton(n)]
        meta[n]['eye'] = dict(c=c['eye'][0], r=c['eye'][1], iris=c['iris'])
        meta[n]['H'] = c['H']
        meta[n]['brow'] = c['brow'][0]
        meta[n]['skin'] = c['skin']
        meta[n]['jaw'] = dict(x=[0, M[n]['y'] + .10 * M[n]['s'], -.02], a=JAW)
        meta[n]['mouth'] = dict(y=M[n]['y'], z=round(float(lipline(n)[6, 2]), 4), s=M[n]['s'])
        meta[n]['height'] = c['H'][1] + .4
        meta[n]['hand'] = c['hand']
    for r in res:
        meta[r['chef']]['parts'].append(pack.part(r))
    pack.save('chefs-m' if lite else 'chefs', meta)


if __name__ == '__main__':
    main()
