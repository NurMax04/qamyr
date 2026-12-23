"""
Машины для сцены доставки: такси-седан, круглый хэтчбек и фургон-«буханка».
Лепятся тем же способом, что и повара (SDF → surface nets, см. sculpt.py).

Запуск:  python _src/cars.py   -> assets/models/cars.bin + cars.json
Машина смотрит в +X, колёса стоят на y = 0.
"""
import sys
from multiprocessing import Pool

import numpy as np

from sculpt import (F, V, Pack, chain, cone, ell, hexc, ln, mesh, smax, smin, sst)

CARS = dict(
    sedan=dict(w=1.14, r=.345, wx=(1.14, -1.14), wz=.66),
    hatch=dict(w=.90, r=.325, wx=(.90, -.90), wz=.63),
    van=dict(w=1.06, r=.345, wx=(1.10, -1.06), wz=.66),
)


def rb(p, c, b, r):
    q = np.abs(p - V(c)) - V(b) + r
    return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def az(p):
    q = p.copy()
    q[:, 2] = np.abs(q[:, 2])
    return q


def line(u, v, a, b):
    """Полуплоскость слева-снаружи от отрезка a→b (координаты u, v)."""
    d = np.array(b, F) - np.array(a, F)
    d /= np.linalg.norm(d)
    return (u - a[0]) * d[1] - (v - a[1]) * d[0]


def poly(u, v, pts, k):
    """Выпуклый многоугольник (обход по часовой) со скруглёнными углами."""
    d = None
    for i in range(len(pts)):
        e = -line(u, v, pts[i], pts[(i + 1) % len(pts)])
        d = e if d is None else smax(d, e, k)
    return d


def cabin(n, q):
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    if n == 'sedan':
        prof = [(-1.22, .74), (-.86, 1.43), (.36, 1.43), (.92, .74)]
        side, k, ks = (.70, .74, .565, 1.43), .15, .11
    else:
        prof = [(-1.30, .70), (-1.02, 1.50), (.22, 1.50), (1.02, .70)]
        side, k, ks = (.715, .70, .53, 1.50), .34, .20
    d = poly(x, y, prof, k)
    z0, y0, z1, y1 = side
    s = (z - z0 + (y - y0) * (z0 - z1) / (y1 - y0)) / np.sqrt(1 + ((z0 - z1) / (y1 - y0)) ** 2)
    return smax(d, s, ks)


def shell(n, p):
    """Гладкий кузов без арок."""
    q = az(p)
    x, y = q[:, 0], q[:, 1]
    if n == 'van':
        q[:, 0] = x + np.where(x > 0, .20 * sst(1.02, 1.72, y), 0)
        q[:, 2] = q[:, 2] + .05 * sst(.9, 1.7, y) + .05 * sst(1.2, 1.75, np.abs(x))
        d = rb(q, (0, 1.045, 0), (1.76, .695, .775), .27)
        d = d - .013 * np.exp(-((y - 1.53) / .022) ** 2)            # водосток
        return d - .010 * np.exp(-((y - .93) / .024) ** 2)          # поясная линия
    if n == 'sedan':
        q[:, 2] = q[:, 2] + .085 * sst(1.15, 1.9, np.abs(x))
        yy = y + .055 * sst(.9, 1.85, x) + .03 * sst(-1.2, -1.85, x)
        b = rb(np.stack([x, yy, q[:, 2]], -1), (0, .625, 0), (1.84, .265, .755), .13)
        b = b - .012 * np.exp(-((y - .735) / .030) ** 2) * (np.abs(x) < 1.75)
        return smin(b, cabin(n, az(p)), .05)
    q[:, 2] = q[:, 2] + .10 * sst(.8, 1.45, np.abs(x))
    b = rb(q, (0, .665, 0), (1.42, .345, .735), .30)
    hood = ell(q, (.86, .71, 0), (.60, .235, .56))
    b = smin(b, hood, .16)
    return smin(b, cabin(n, az(p)), .10)


def wheels_sd(n, q, r, z0):
    d = None
    for wx in CARS[n]['wx']:
        R = np.sqrt((q[:, 0] - wx) ** 2 + (q[:, 1] - CARS[n]['r']) ** 2)
        e = np.maximum(R - r, z0 - q[:, 2])
        d = e if d is None else np.minimum(d, e)
    return d


def paint(n):
    c = CARS[n]

    def f(p):
        d, q = shell(n, p), az(p)
        fl = 9.
        for wx in c['wx']:                                             # расширение вокруг арок
            fl = np.minimum(fl, np.sqrt((q[:, 0] - wx) ** 2 + (q[:, 1] - c['r']) ** 2) - c['r'] - .085)
        d = d - .040 * np.exp(-(np.maximum(fl, 0) / .060) ** 2) * sst(.35, .60, q[:, 2]) * sst(.95, .80, q[:, 1])
        d = smax(d, -wheels_sd(n, q, c['r'] + .085, .40), .022)
        return smax(d, .235 - p[:, 1], .05)
    return f


def paint_color(p, N):
    u = sst(.36, .27, p[:, 1])[:, None] * .85                          # тёмный порог
    return np.ones((len(p), 3), F) * (1 - u) + hexc('#191715') * u


FRONT = dict(sedan=1.84, hatch=1.42, van=1.76)


def chrome(n):
    def f(p):
        q = az(p)
        x0 = FRONT[n]
        if n == 'van':
            fr = chain(q, [(x0 + .055, .40, 0), (x0 + .045, .40, .55), (x0 - .10, .40, .745)], (.062, .062, .050), .02)
            bk = chain(q, [(-x0 - .055, .40, 0), (-x0 - .045, .40, .55), (-x0 + .10, .40, .745)], (.062, .062, .050), .02)
            L, r = (x0 - .015, .80, .515), .135
        elif n == 'sedan':
            fr = chain(q, [(x0 + .075, .43, 0), (x0 + .060, .43, .50), (x0 - .13, .43, .745)], (.062, .062, .048), .02)
            bk = chain(q, [(-x0 - .075, .45, 0), (-x0 - .060, .45, .50), (-x0 + .13, .45, .745)], (.062, .062, .048), .02)
            L, r = (x0 - .035, .655, .515), .128
        else:
            fr = chain(q, [(x0 + .045, .42, 0), (x0 + .015, .42, .40), (x0 - .22, .42, .690)], (.055, .055, .045), .02)
            bk = chain(q, [(-x0 - .045, .44, 0), (-x0 - .015, .44, .40), (-x0 + .22, .44, .690)], (.055, .055, .045), .02)
            L, r = (x0 - .115, .735, .455), .160
        d = np.minimum(fr, bk)
        R = np.sqrt((q[:, 1] - L[1]) ** 2 + (q[:, 2] - L[2]) ** 2)       # ободки фар
        d = np.minimum(d, np.sqrt((R - r) ** 2 + (q[:, 0] - L[0] - .02) ** 2) - .022)
        if n == 'sedan':                                               # решётка и ручки
            gr = rb(q, (x0 - .005, .655, 0), (.040, .075, .345), .02)
            d = np.minimum(d, np.maximum(gr, -.010 - .010 * np.cos(q[:, 1] * 125)) + .0)
            for hx in (.02, -.70):
                d = np.minimum(d, cone(q, (hx, .815, .762), (hx - .14, .815, .762), .018, .018))
            d = np.minimum(d, smin(ell(q, (.60, .955, .815), (.045, .058, .085)), cone(q, (.60, .90, .70), (.60, .94, .80), .018, .018), .02))
        elif n == 'hatch':
            d = np.minimum(d, cone(q, (-.02, .845, .742), (-.16, .845, .742), .018, .018))
            d = np.minimum(d, smin(sph_(q, (.50, .985, .80), .068), cone(q, (.50, .92, .68), (.50, .96, .79), .018, .018), .02))
            d = np.minimum(d, cone(q, (x0 - .045, .60, 0), (x0 - .055, .60, .16), .016, .012))
        else:
            d = np.minimum(d, cone(q, (.62, 1.0, .772), (.48, 1.0, .772), .018, .018))
            d = np.minimum(d, smin(rb(q, (1.20, 1.16, .905), (.035, .115, .055), .03), cone(q, (1.22, 1.30, .72), (1.20, 1.24, .90), .014, .014), .02))
        return d
    return f


def sph_(p, c, r):
    return ln(p - V(c)) - r


def lamps(n, back=False):
    x0 = FRONT[n]

    def f(p):
        q = az(p)
        if back:
            c, b = dict(sedan=((-x0 - .0, .665, .555), (.040, .085, .115)), hatch=((-x0 + .10, .735, .500), (.060, .115, .070)), van=((-x0 - .0, .82, .615), (.035, .150, .060)))[n]
            return rb(q, c, b, .03)
        c, r = dict(sedan=((x0 - .045, .655, .515), .120), hatch=((x0 - .125, .735, .455), .150), van=((x0 - .030, .80, .515), .126))[n]
        return ell(q, c, (.075, r, r))
    return f


def lamp_color(back):
    def f(p, N):
        if back:
            return np.broadcast_to(hexc('#c4140c'), p.shape)
        k = (.5 + .5 * np.cos(p[:, 2] * 150))[:, None] * .16           # рифление стекла
        return hexc('#fff6df') * (1 - k) + hexc('#c9b98f') * k
    return f


def sign(p):
    return smax(rb(p, (-.20, 1.53, 0), (.30, .105, .13), .045), 1.44 - p[:, 1], .01)


def rack(p):                                                           # багажник на крыше фургона
    q = az(p)
    d = chain(q, [(-1.25, 1.86, .52), (.95, 1.86, .52)], (.022, .022), .01)
    for x in (-1.25, -.70, -.15, .40, .95):
        d = np.minimum(d, cone(q, (x, 1.86, 0), (x, 1.86, .52), .018, .018))
        d = np.minimum(d, cone(q, (x, 1.86, .52), (x, 1.70, .54), .018, .018))
    return d


def tyre(p):
    R = np.sqrt(p[:, 0] ** 2 + p[:, 1] ** 2)
    a = np.arctan2(p[:, 1], p[:, 0])
    z = np.abs(p[:, 2])
    dr, dz = R - .345 + .05, z - .115 + .05
    d = np.minimum(np.maximum(dr, dz), 0) + np.sqrt(np.maximum(dr, 0) ** 2 + np.maximum(dz, 0) ** 2) - .05
    d = d + .007 * sst(.315, .335, R) * (np.sin(a * 34 + np.sign(p[:, 2]) * 1.2) > .2)
    d = d + .010 * np.exp(-((R - .285) / .010) ** 2)
    return smax(d, -np.maximum(R - .215, .055 - z), .012)


def hub(p):
    R = np.sqrt(p[:, 0] ** 2 + p[:, 1] ** 2)
    a = np.arctan2(p[:, 1], p[:, 0])
    q = az(p)
    d = ell(q, (0, 0, .045), (.212, .212, .065))
    d = smin(d, ell(q, (0, 0, .10), (.070, .070, .040)), .02)
    hole = np.sqrt((R - .145) ** 2 + (((a * 8 / np.pi + .5) % 1 - .5) * np.pi / 8 * .145) ** 2) - .020
    d = smax(d, -np.maximum(hole, .06 - q[:, 2]), .006)
    return np.minimum(d, np.maximum(R - .20, np.abs(p[:, 2]) - .045))


def parts(n):
    if n == 'wheel':
        b = ((-.38, -.38, -.16), (.38, .38, .16))
        return dict(tyre=(tyre, 'rubber', '#ffffff', b, .021), hub=(hub, 'chrome', '#d6d8da', b, .017))
    L, H = FRONT[n] + .2, dict(sedan=1.55, hatch=1.62, van=1.84)[n]
    B = ((-L, .1, -.98), (L, H, .98))
    P = dict(body=(paint(n), 'paint', paint_color, B, .033),
             chrome=(chrome(n), 'chrome', '#d6d8da', B, .021), lampF=(lamps(n), 'lamp', lamp_color(False), B, .019), lampR=(lamps(n, True), 'tail', lamp_color(True), B, .019))
    if n == 'sedan':
        P['sign'] = (sign, 'sign', '#fff3cf', ((-.6, 1.4, -.2), (.2, 1.7, .2)), .018)
    if n == 'van':
        P['rack'] = (rack, 'chrome', '#8d8a86', ((-1.4, 1.6, -.65), (1.1, 1.95, .65)), .017)
    return P


LITE = dict(body=2.0, chrome=1.8, lamp=1.8, sign=1.7, rack=1.6, tyre=2.6, hub=2.2)   # телефон нұсқасы: тор қадамы неше есе ірі


def build(job):
    n, name, lite = job
    P = parts(n)
    fn, mat, col, (lo, hi), h = P[name]
    if lite:
        h *= next(k for q, k in LITE.items() if name.startswith(q))
    v, N, Q = mesh(fn, lo, hi, h)
    occ = np.zeros(len(v), F)
    fs = [q[0] for q in P.values()]
    if n != 'wheel':                                                   # асфальт пен дөңгелек те көлеңке түсіреді
        c = CARS[n]
        fs += [lambda p: p[:, 1] + 0, lambda p: np.maximum(wheels_sd(n, az(p), c['r'], c['wz'] - .115), az(p)[:, 2] - c['wz'] - .115)]
    for i, dl in enumerate((.02, .05, .11, .20, .34)):
        d = np.min([f((v + N * dl).copy()) for f in fs], 0)
        occ += np.clip(dl - d, 0, dl) / dl * (.40, .30, .22, .16, .14)[i]
    ao = np.clip(1 - occ * .95, .10, 1)
    rgb = col(v, N) if callable(col) else np.broadcast_to(hexc(col), v.shape)
    return dict(chef=n, name=name, mat=mat, rule='car', v=v, n=N, q=Q, c=np.concatenate([rgb, ao[:, None]], 1), k=np.full(len(v), .5, F))


def main():
    names = [*CARS, 'wheel']
    lite = '--lite' in sys.argv                                       # -> cars-m.bin
    jobs = [(n, k, lite) for n in names for k in parts(n)]
    with Pool() as pool:
        res = pool.map(build, jobs, chunksize=1)
    pack = Pack()
    meta = {n: dict(parts=[]) for n in names}
    for n, c in CARS.items():
        meta[n].update(r=c['r'], wx=list(c['wx']), wz=c['wz'], L=FRONT[n])
    for r in res:
        meta[r['chef']]['parts'].append(pack.part(r))
    pack.save('cars-m' if lite else 'cars', meta)


if __name__ == '__main__':
    main()
