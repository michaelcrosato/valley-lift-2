"""How garments are cut. Each cut lays a mesh round somebody's body with the arms held out, says what holds it, and is
then draped by cloth.py."""

import numpy as np

import cloth
import field as F
from body import GRIP, HELD_OUT, SHOULDER, STANDS, UPPER, WRIST, smooth

STEP = 0.0125


class Cut:
    """A garment before and after it has been draped: corners, faces of four corners, and how much each bone moves it."""

    def __init__(self, body, v, q, pins, moves, under=0.0, loose=1.15, **how):
        self.body, self.v, self.q, self.loose = body, v, q, loose
        self.w = body.weights(v, loose=loose)
        # What it lies on: the body, and whatever is worn underneath.
        bv, bq = solid(body, under)
        bw = body.weights(bv)
        between = lambda t: {k: HELD_OUT[k] + (STANDS[k] - HELD_OUT[k]) * t for k in STANDS}
        shape = lambda t: body.bend(bv, bw, HELD_OUT, between(t))
        go = lambda t: body.bend(moves(t) if moves else v, self.w, HELD_OUT, between(t))
        self.job = cloth.order(v, q, pins, shape, F.triangles(bq), go, **how)

    def hung(self, v):
        self.at = v
        return self


_solid = {}


def solid(body, more):
    key = (body.key(), more)
    if key not in _solid:
        f = lambda p: np.minimum(body.skin(p, HELD_OUT, more), body.boots(p, more * 0.5))
        lim = body.shoulder + 0.52
        v, q = F.mesh(f, (-lim, -0.01, -0.33), (lim, 1.60, 0.30), 0.0115)
        _solid[key] = F.thin(v, q, 9000)
    return _solid[key]


def laid(f, kept, lo=(-0.85, -0.10, -0.42), hi=(0.85, 1.66, 0.40), step=STEP):
    """The surface of a cut as an even mesh, where `kept` is above nothing. Its rims lie exactly on that line."""
    v, q = F.mesh(f, lo, hi, step)
    v = F.relax(v, q, f, 8)
    v, q, _ = F.keep(v, q, kept(v) > 0)
    v, q = biggest(v, q)
    for _ in range(3):
        rim = F.rims(q, len(v))
        for _ in range(4):
            p, n = v[rim], F.slope(f, v[rim])
            g = np.stack([kept(p + e) - kept(p - e) for e in np.eye(3) * 0.001], 1) / 0.002
            g -= n * (g * n).sum(1, keepdims=True)
            k = kept(p) / np.maximum((g * g).sum(1), 0.05)
            v[rim] = F.settle(f, p - g * np.clip(k, -step, step)[:, None], 1)
        v = F.relax(v, q, f, 2, still=rim)
        # Along the rim itself, so that its corners are the same way apart.
        v = _even(v, q, rim)
    return v, q


def _even(v, q, rim):
    e = np.sort(np.concatenate([q[:, [i, (i + 1) % 4]] for i in range(4)]), 1)
    u, c = np.unique(e, axis=0, return_counts=True)
    u = u[c == 1]
    mid, many = np.zeros_like(v), np.zeros(len(v))
    for i, j in ((0, 1), (1, 0)):
        np.add.at(mid, u[:, i], v[u[:, j]])
        np.add.at(many, u[:, i], 1)
    ok = many == 2
    v = v.copy()
    v[ok] = v[ok] * 0.5 + mid[ok] * 0.25
    return v


def biggest(v, q, most=1):
    """The largest connected pieces of a mesh."""
    root = np.arange(len(v))
    e = np.concatenate([q[:, [0, i]] for i in range(1, q.shape[1])])
    while True:
        a, b = root[e[:, 0]], root[e[:, 1]]
        low = np.minimum(a, b)
        new = root.copy()
        np.minimum.at(new, a, low)
        np.minimum.at(new, b, low)
        new = new[new]
        if (new == root).all():
            break
        root = new
    ids, many = np.unique(root, return_counts=True)
    good = np.isin(root, ids[np.argsort(-many)[:most]])
    return F.keep(v, q, good)[:2]


def sleeve(s, top, elbow, cuff, end=-0.66):
    """A sleeve round an arm that hangs down from 0, long enough to be cut anywhere."""
    d = F.limb(s, (0.003, -0.02, 0), (0, -UPPER, 0.002), top, elbow)
    return F.smin(d, F.limb(s, (0, -UPPER, 0.002), (0, end, -0.004), elbow, cuff), 0.02)


def collar(p, high, slant, wide):
    """How far below the line on which a garment ends at the neck. Shoulders can be higher, but are further out."""
    out = np.sqrt(p[:, 0] ** 2 + (p[:, 2] - 0.022) ** 2) - wide
    return np.maximum(high + slant * (p[:, 2] - 0.01) - p[:, 1], out)


def off_arm(b, v):
    """How far places in the pose of the cut are out along the arm, from about where a sleeve is sewn on."""
    return (np.abs(v[:, 0]) - b.shoulder) * 0.955 + (v[:, 1] - SHOULDER) * 0.296


def slide(v, held, frm, to, share):
    """Moves those that are held up along the arm or leg they are on."""
    w = v.copy()
    w[held] += (to - frm) * share
    return w


def trousers(b, waist=1.045, thigh=0.018, knee=0.028, hem=0.036, long=0.055, end=0.045, **how):
    """From the belt down over the boots. They are cut `long` metres longer than the legs, and the rest is folds."""
    k = b.wide**0.6

    def f(p):
        q = F.mirrored(p)
        d = F.smin(b.trunk(p, 0.012), F.limb(p, (0, 1.0, 0.004), (0, 1.3, 0.01), 0.11, 0.11), 0.02)
        leg = F.chain(q, [(0.094 + b.hip * 0.3, 0.860, 0.006), (0.103, 0.50, 0.0), (0.105, -0.12, 0.006)], [0.083 * b.wide + b.hip * 0.35 + thigh, 0.053 * k + knee, 0.040 + hem])
        return F.smin(d, leg, 0.035)

    low = end - long
    v, q = laid(f, lambda v: np.minimum(waist - v[:, 1], v[:, 1] - low))
    rim = F.rims(q, len(v))
    foot = rim & (v[:, 1] < 0.5)
    pins = np.where(v[:, 1] > waist - 0.022, 1.0, 0.0)
    pins[foot] = 0.55
    up = np.array([0, long, 0])
    c = Cut(b, v, q, pins, lambda t: slide(v, foot, 0, up, smooth(0, 0.8, t)), **{"bend": 10.0, "stiff": 25.0, "rub": 12.0, **how})
    c.rim = {"foot": foot, "waist": rim & ~foot}
    return c


def skirt(b, waist=1.045, hem=0.36, flare=0.24, **how):
    """Hangs from the waist. It is cut wider than she is, and what is too much falls into folds."""
    r0 = 0.142 * b.wide + b.hip * 0.7 + 0.010

    def f(p):
        r = r0 + np.maximum(waist - p[:, 1], 0) * flare
        bell = (np.sqrt(p[:, 0] ** 2 + ((p[:, 2] - 0.010) / 0.84) ** 2) - r) * 0.88
        return F.smin(bell, b.trunk(p, 0.012), 0.02)

    v, q = laid(f, lambda v: np.minimum(waist - v[:, 1], v[:, 1] - hem), lo=(-0.62, hem - 0.05, -0.55), hi=(0.62, waist + 0.08, 0.55))
    pins = np.where(v[:, 1] > waist - 0.022, 1.0, 0.0)
    return Cut(b, v, q, pins, None, **{"bend": 5.0, "stiff": 25.0, "mass": 0.45, **how})


def apron(b, waist=1.040, hem=0.40, flare=0.10, under=0.020, round_=100, **how):
    """Tied at the waist over whatever is worn `under` it, and only in front: so many degrees to either side."""
    r0 = 0.142 * b.wide + b.hip * 0.7 + under + 0.012

    def f(p):
        r = r0 + np.maximum(waist - p[:, 1], 0) * flare
        bell = (np.sqrt(p[:, 0] ** 2 + ((p[:, 2] - 0.010) / 0.84) ** 2) - r) * 0.88
        return F.smin(bell, b.trunk(p, under + 0.012), 0.02)

    def kept(v):
        a = np.abs(np.arctan2(v[:, 0], 0.010 - v[:, 2]))
        # Its lower corners are cut round.
        low = np.maximum(hem + 0.16 - v[:, 1], 0) / 0.16
        side = (np.radians(round_) - a) * 0.18 - 0.055 * low**2.5
        return np.minimum(np.minimum(waist - v[:, 1], v[:, 1] - hem), side)

    v, q = laid(f, kept, lo=(-0.42, hem - 0.05, -0.42), hi=(0.42, waist + 0.08, 0.35))
    pins = np.where(v[:, 1] > waist - 0.022, 1.0, 0.0)
    return Cut(b, v, q, pins, None, under=under, **{"bend": 9.0, "stiff": 25.0, "mass": 0.45, **how})


def top(b, trunk=0.016, hem=1.00, blouse=0.0, sleeves=(0.066, 0.056, 0.042), cuff=UPPER + WRIST - 0.01, long=0.045, neck=1.482, slant=0.35, throat=0.012, gap=None, flare=0.0, sag=None, pinned_hem=True, pinned_cuff=True, under=0.0, arms=True, shoulder=0.0, wanted=None, girt=None, **how):
    """Anything for the upper half: shirts, jackets, coats and vests.

    hem, blouse   where it ends below, and how much longer than that it is cut, to hang over its waistband
    cuff, long    the same for the sleeves, from the shoulder joint down
    gap           for one that is open in front: height -> half the width of the opening
    flare         how much wider it gets per metre below the waist
    girt          how high the belt is that draws it in
    """
    k = b.wide**0.7
    lowest = hem - blouse

    def f(p):
        # Below the waist it is a bell of its own, and not a second skin.
        d = b.trunk(p, trunk)
        y = p[:, 1]
        if lowest < 0.98:
            r = 0.150 * b.wide + b.hip * 0.8 + trunk + np.maximum(1.02 - y, 0) * flare
            bell = (np.sqrt((p[:, 0] / 1.0) ** 2 + ((p[:, 2] - 0.012) / 0.74) ** 2) - r) * 0.8
            d = F.smin(d, F.smax(bell, y - 1.10, 0.12), 0.06)
        d = F.smin(d, b.throat(p, throat), 0.03)
        if arms:
            s = b.along_arm(p, HELD_OUT)
            a = sleeve(s, *(r * k for r in sleeves))
            d = F.smin(d, a, 0.055)
        return d

    tail = -(cuff + long)
    open_ = b.neck + throat + 0.014
    half = HELD_OUT["out"] / 2

    def on_arm(v):
        return np.minimum((np.abs(v[:, 0]) - b.shoulder) * np.cos(half) + (v[:, 1] - SHOULDER) * np.sin(half) - 0.01, v[:, 1] - 0.8)

    def kept(v):
        c = np.minimum(v[:, 1] - lowest, collar(v, neck, slant, open_))
        if arms:
            far = b.along_arm(v.astype(np.float32), HELD_OUT)[:, 1] - tail
            c = np.minimum(c, np.maximum(far, -on_arm(v)))
        else:
            # Cut round the arm hole.
            c = np.minimum(c, np.maximum(shoulder - off_arm(b, v), 1.12 - v[:, 1]))
        if gap is not None:
            c = np.minimum(c, np.maximum(np.abs(v[:, 0]) - gap(v[:, 1]), v[:, 2] - 0.02))
        return c if wanted is None else np.minimum(c, wanted(v))

    v, q = laid(f, kept, lo=(-0.88, min(0.3, lowest - 0.05), -0.42))
    rim = F.rims(q, len(v))
    wrist = rim & (on_arm(v) > 0) & (b.along_arm(v.astype(np.float32), HELD_OUT)[:, 1] < tail + 0.03) if arms else np.zeros(len(v), bool)
    ring = collar(v, neck, slant, open_) < 0.016
    low = rim & (v[:, 1] < lowest + 0.004) & ~wrist
    pins = np.where(ring, 1.0, 0.0)
    if pinned_cuff:
        pins[wrist] = 0.9
    if pinned_hem:
        pins[low] = 0.9
    if girt is not None:
        ring_ = (np.abs(v[:, 1] - girt) < STEP * 0.8) & (off_arm(b, v) < -0.03)
        pins[ring_] = 0.95
        drawn = F.settle(lambda p: b.trunk(p, 0.012 + under), v[ring_], 14)
    # Along the arm as it is held out.
    a = HELD_OUT["out"]
    way = np.stack([-np.sign(v[:, 0]) * np.sin(a), np.full(len(v), np.cos(a)), np.zeros(len(v))], 1)

    def moves(t):
        w = v.copy()
        k = smooth(0, 0.8, t)
        w[wrist] += way[wrist] * long * k
        w[low, 1] += blouse * k
        if girt is not None:
            w[ring_] = v[ring_] + (drawn - v[ring_]) * k
            w[ring_, 1] = v[ring_, 1]
        return w

    c = Cut(b, v, q, pins, moves, under=under, **how)
    c.rim = {"cuff": wrist, "hem": low, "neck": rim & ring}
    c.rim["edge"] = rim & ~wrist & ~low & ~c.rim["neck"]
    return c
