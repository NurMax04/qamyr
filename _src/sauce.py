"""
Соустың физикасы. Қызанақ соусы — Бингам сұйықтығы: ауырлық күші ығыстыру кернеуі аққыштық шегінен
асқанда ғана ағады, сондықтан үйіліп тұрады, қатпар қалдырады, шеті дөңес болып жайылады.

∂h/∂t = −∇·q + көз,   q = −(ρg/6μ)·∇η·Y²(3h − Y),   Y = h − τy/(ρg|∇η|),   η = h + қамыр беті

Скролл алға да, артқа да жүреді, сондықтан есеп алдын ала жүргізіліп, кадрлары сақталады.
Іске қосу:  python _src/sauce.py [--preview файл.png]   → assets/models/sauce.bin + sauce.json
"""
import json
import sys

import numpy as np

from sculpt import OUT, Pack

F = np.float32
N, R = 128, 2.80                       # тор: N×N, [-R, R]
DX = 2 * R / (N - 1)
T0, T1, DT = 6.45, 8.95, .05           # сақталатын кадрлар (скролл-фильмнің уақыты)
TE0, TE1, FALL = 6.44, 8.14, .075      # соус шөміштен ағатын аралық және құлау уақыты
VOL = 1.02                             # соустың жалпы көлемі
COIL_R = .105            # тұтқыр ағын жерге тигенде шиыршықталып қатталады
WAY = [(6.20, 0, 0), (6.30, .0, .0), (6.52, .0, .0), (6.75, -.55, .28), (6.95, -1.15, -.05), (7.13, -.82, -.56), (7.30, .08, -.62), (7.48, 1.02, -.46), (7.65, 1.36, .30), (7.80, .84, .98), (7.95, .02, 1.12), (8.08, -.74, .84), (8.14, -.95, .60), (8.40, -.95, .60), (8.60, -.95, .60)]
LAG = .52                              # Тоқаш ағыннан осынша кейін сырғиды
PAR = dict(ty=.030, ty2=.0014, G=2900., G2=60000., DM=.16, coil=14., board=1.6)   # аққыштық шегі, ρg/μ (құю / тегістелу)

ax = np.linspace(-R, R, N, dtype=F)
X, Z = np.meshgrid(ax, ax, indexing='ij')
RR = np.sqrt(X * X + Z * Z)


def sst(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


BED = (.168 + .30 * sst(2.45, 3.0, RR)).astype(F)


def path(t):
    """Шөміштің ернеуі жүретін жол: уақыт бойынша біркелкі емес Catmull–Rom."""
    P = np.array(WAY)
    i = int(np.clip(np.searchsorted(P[:, 0], t) - 1, 1, len(P) - 3))
    t0, t1 = P[i, 0], P[i + 1, 0]
    u = np.clip((t - t0) / (t1 - t0), 0, 1)
    m0 = (P[i + 1, 1:] - P[i - 1, 1:]) / (P[i + 1, 0] - P[i - 1, 0]) * (t1 - t0)
    m1 = (P[i + 2, 1:] - P[i, 1:]) / (P[i + 2, 0] - P[i, 0]) * (t1 - t0)
    return (2 * u**3 - 3 * u**2 + 1) * P[i, 1:] + (u**3 - 2 * u**2 + u) * m0 + (-2 * u**3 + 3 * u**2) * P[i + 1, 1:] + (u**3 - u**2) * m1


def surf(t):
    """Тоқаштың тақтайшасы жаңа төгілген соустың ізімен жүреді."""
    return path(t - LAG), TE0 + LAG + .12 < t < 8.25


def rate(t):
    return sst(TE0 + FALL, TE0 + FALL + .10, t) * (1 - sst(TE1 + FALL - .14, TE1 + FALL, t)) * (1 + .12 * np.sin(t * 31))


def simulate(log=False, **kw):
    P = {**PAR, **kw}
    rng = np.random.default_rng(5)
    h_, c_ = np.zeros((N, N), F), np.zeros((N, N), F)        # қалыңдық және h·D (бояу жолағы)
    ts = np.linspace(T0, T1, 2000)
    q0 = VOL / np.trapezoid([rate(t) for t in ts], ts)
    nT = 220
    tr_t = np.sort(rng.uniform(TE0 + FALL + .03, TE1 + FALL - .05, nT))
    tr = np.zeros((nT, 2), F)
    on = np.zeros(nT, bool)
    spl = sorted((rng.uniform(TE0 + .15, TE1), rng.uniform(.45, 1.15), rng.uniform(0, 6.28), rng.uniform(.028, .050)) for _ in range(26))
    drips = [TE1 + .10, TE1 + .17, TE1 + .26]
    frames, dyes, tracks = [], [], []
    t, k, steps, ph, W = T0, 0, 0, 0., None

    def add(x, z, s, amp=None, vol=None, dye=.5, pw=1.):
        """Гаусс дағы: amp — биіктігі немесе vol — көлемі."""
        r = s * 4
        i0, i1 = max(int((x - r + R) / DX), 0), min(int((x + r + R) / DX) + 2, N)
        j0, j1 = max(int((z - r + R) / DX), 0), min(int((z + r + R) / DX) + 2, N)
        g = np.exp(-(((ax[i0:i1, None] - x)**2 + (ax[None, j0:j1] - z)**2) / (2 * s * s))**pw).astype(F)
        g *= amp if vol is None else vol / (g.sum() * DX * DX)
        h_[i0:i1, j0:j1] += g
        c_[i0:i1, j0:j1] += g * dye
    while True:
        while k < round((T1 - T0) / DT) + 1 and t >= T0 + k * DT - 1e-9:
            frames.append(h_.copy())
            dyes.append(np.where(h_ > 1e-4, c_ / np.maximum(h_, 1e-4), .5))
            tracks.append(np.where(on[:, None], tr, 9.))
            k += 1
        if t >= T1:
            break
        if steps % 12 == 0:                                  # соус бар аймақты ғана есептейміз
            i, j = np.nonzero(h_.max(1) > 0)[0], np.nonzero(h_.max(0) > 0)[0]
            W = (slice(max(i[0] - 4, 0), i[-1] + 5), slice(max(j[0] - 4, 0), j[-1] + 5)) if len(i) else None
        calm = sst(8.10, 8.40, t)
        ty, G = P['ty'] * (P['ty2'] / P['ty'])**calm, P['G'] * (P['G2'] / P['G'])**calm
        DM = P['DM'] + (.075 - P['DM']) * calm
        dt = .0015
        if W is not None:
            h, c = h_[W], c_[W]
            hm = min(float(h.max()) + .004, DM)
            dt = max(min(.22 * DX * DX / (G * hm**3 / 3), .0015, T1 - t + 1e-6), 2e-5)
            e = h + BED[W]
            gx, gz = (e[1:] - e[:-1]) / DX, (e[:, 1:] - e[:, :-1]) / DX
            cx, cz = np.zeros_like(h), np.zeros_like(h)      # тор ортасындағы көлбеу
            cx[1:-1], cz[:, 1:-1] = (gx[1:] + gx[:-1]) * .5, (gz[:, 1:] + gz[:, :-1]) * .5
            q = []
            for g, tg, a, b in ((gx, (cz[1:] + cz[:-1]) * .5, h[:-1], h[1:]), (gz, (cx[:, 1:] + cx[:, :-1]) * .5, h[:, :-1], h[:, 1:])):
                hu = np.minimum(np.where(g < 0, a, b), DM)
                Y = np.maximum(hu - ty / (np.sqrt(g * g + tg * tg) + 1e-5), 0)
                q.append(-(G / 6) * g * Y * Y * (3 * hu - Y))
            qx, qz = q
            D = c / np.maximum(h, 1e-5)
            fx, fz = qx * np.where(qx > 0, D[:-1], D[1:]), qz * np.where(qz > 0, D[:, :-1], D[:, 1:])
            m = F(dt / DX)
            h[:-1] -= qx * m; h[1:] += qx * m; h[:, :-1] -= qz * m; h[:, 1:] += qz * m
            c[:-1] -= fx * m; c[1:] += fx * m; c[:, :-1] -= fz * m; c[:, 1:] += fz * m
            np.maximum(h, 0, out=h)
            np.clip(c, 0, h, out=c)
            if on.any() and steps % 4 == 0:                  # қызанақ түйірлері бірге ағады
                o = np.array([W[0].start, W[1].start])
                i = np.clip(((tr[on] + R) / DX).astype(int) - o, 1, np.array(h.shape) - 3)
                i, j = i[:, 0], i[:, 1]
                hh = np.maximum(h[i, j], .012)
                tr[on] += np.clip(np.stack([qx[i, j] + qx[i - 1, j], qz[i, j] + qz[i, j - 1]], -1) * .5 / hh[:, None], -30, 30) * dt * 4 * 1.35
        rt = rate(t)
        if rt > 0:                                           # ағын: шиыршықталған көз
            ph += dt * P['coil'] * 2 * np.pi
            p = path(t - FALL * .5) + COIL_R * np.array([np.cos(ph), np.sin(ph)])
            add(*p, .062, vol=q0 * rt * dt, dye=.5 + .42 * np.sin(ph * .5) + .08 * np.sin(t * 60))
        while spl and t >= spl[0][0]:                        # шашыраған тамшылар
            _, d, a, s = spl.pop(0)
            p = path(t) + d * np.array([np.cos(a), np.sin(a)])
            add(*p, s * 1.18, amp=.55 * s, pw=1.6)
        while drips and t >= drips[0]:
            drips.pop(0)
            add(*path(t), .07, amp=.075)
        b, live = surf(t)                                    # тақтайша соустың үстінде сырғып, екі жағына толқын ысырады
        if live and W is not None and steps % 3 == 0:
            v = surf(t + .004)[0] - surf(t - .004)[0]
            v = v / (np.linalg.norm(v) + 1e-9)
            u, w = (X - b[0]) * v[0] + (Z - b[1]) * v[1], -(X - b[0]) * v[1] + (Z - b[1]) * v[0]
            ex = np.maximum(h_ - .06, 0) * (((u / .62)**2 + (w / .27)**2) < 1) * min(1, dt * 3 * P['board'])
            vol = float(ex.sum()) * DX * DX
            if vol > 1e-7:
                c_ -= ex * c_ / np.maximum(h_, 1e-5)
                h_ -= ex
                for sg in (1, -1):
                    add(b[0] + v[0] * .25 - v[1] * .40 * sg, b[1] + v[1] * .25 + v[0] * .40 * sg, .11, vol=vol / 2)
        for i in np.nonzero(~on & (tr_t <= t))[0]:
            on[i] = True
            tr[i] = path(t - FALL * .5) + COIL_R * np.array([np.cos(ph), np.sin(ph)]) + rng.normal(0, .03, 2)
        t += dt
        steps += 1
    if log:
        f = frames[-1]
        print('steps', steps, 'max h', round(float(max(x.max() for x in frames)), 3), 'end max', round(float(f.max()), 3), 'cover r<2.4', round(float((f[RR < 2.4] > .012).mean()), 3), 'vol', round(float(f.sum() * DX * DX), 3))
    return np.array(frames), np.array(dyes, F), np.array(tracks), tr_t


def preview(h, d, tr, name, pick=(3, 6, 10, 15, 20, 25, 30, 33, 36, 40, 45, 50)):
    from PIL import Image
    S, out = 3, []
    for k in pick:
        a = np.kron(h[k], np.ones((S, S)))
        for _ in range(3):
            a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5
        gx, gz = np.gradient(a, DX / S)
        n = 1 / np.sqrt(1 + gx**2 + gz**2)
        l = np.clip((-gx * -.45 - gz * .35 + 1 * .8) * n, 0, 1)
        sp = np.clip((-gx * -.3 - gz * -.2 + .93) * n, 0, 1)**60
        dk = np.kron(d[k], np.ones((S, S)))
        col = np.array([190, 40, 15])[None, None] * (l * (.75 + .4 * dk))[..., None] + sp[..., None] * 120
        m = np.clip((a - .004) / .012, 0, 1)[..., None]
        img = np.clip(col * m + np.array([238, 214, 170]) * (1 - m), 0, 255).astype(np.uint8)
        q = ((tr[k][tr[k][:, 0] < 5] + R) / DX * S).astype(int)
        q = np.clip(q, 1, N * S - 2)
        img[q[:, 0], q[:, 1]] = img[q[:, 0] + 1, q[:, 1]] = (255, 210, 150)
        out.append(np.transpose(img, (1, 0, 2)))
    rows = [np.concatenate(out[i:i + 4], 1) for i in range(0, len(out), 4)]
    Image.fromarray(np.concatenate(rows, 0)).save(name)


def main():
    kw = {a.split('=')[0]: float(a.split('=')[1]) for a in sys.argv[1:] if '=' in a}
    h, d, tr, tr_t = simulate(True, **kw)
    if '--preview' in sys.argv:
        preview(h, d, tr, sys.argv[sys.argv.index('--preview') + 1])
    if '--dry' in sys.argv:
        return
    pk, K = Pack(), len(h)
    q = np.round(h / 5e-4).astype(np.int32)                  # 0.5 мм дәлдік
    p2 = np.diff(q, axis=0, prepend=q[:1] * 0)               # кадр аралық айырма: көп жері нөл
    dy = np.round(np.clip(d[:, ::2, ::2], 0, 1) * 63).astype(np.int16)
    dy[q[:, ::2, ::2] < 6] = 32
    pts = np.round(np.clip(tr, -9, 9) * 2000).astype(np.int32)
    ts = np.linspace(6.2, 8.6, 241)
    meta = dict(N=N, R=R, K=K, t0=T0, dt=DT, te0=TE0, te1=TE1, fall=FALL, lag=LAG, coil=[COIL_R, PAR['coil']], q=5e-4,
                h=pk.put(pk.split(p2.ravel())), d=pk.put(np.diff(dy, axis=0, prepend=dy[:1] * 0).astype('i1').ravel()), n=tr.shape[1],
                p=pk.put(pk.split(np.transpose(pts, (1, 2, 0)).ravel())), pt=[round(float(x), 3) for x in tr_t], path=[[round(float(v), 4) for v in path(t)] for t in ts], pathT=[6.2, .01])
    pk.save('sauce', meta)


if __name__ == '__main__':
    main()
