"""What people carry about with them all day: a satchel, a rifle."""

import math

import numpy as np

import dress as D
import field as F
import hair as R
from body import turn
from parts import noise3
from solid import CLOTH, KNIT, LEATHER, METAL, PLANKS, hexc


def lumps(p, much, scale, seed):
    return much * (noise3(np.asarray(p) * scale, seed) * 2 - 1).astype(np.float32)


def satchel(on, at=(0.10, 0.865, 0.11), turned=-42.0, colour="#52402f", brass="#8f7a48"):
    """A leather bag that hangs behind the right hip and is always full."""
    half = (0.040, 0.105, 0.132)

    def bag(p):
        d = F.block(p, (0, 0, 0), half, 0.024)
        full = np.exp(-(((p[:, 1] + 0.035) / 0.07) ** 2)) * np.exp(-((p[:, 2] / 0.10) ** 2))
        return d - 0.013 * full - lumps(p, 0.003, 22, 3)

    def flap(p):
        d = bag(p) - 0.0050
        low = -0.038 - 0.024 * np.cos(np.clip(p[:, 2] / half[2], -1, 1) * math.pi / 2)
        d = F.smax(d, low - p[:, 1], 0.003)
        d = F.smax(d, -0.030 - p[:, 0], 0.003)
        # A seam runs along its edge.
        return d + 0.0012 * np.exp(-(((p[:, 1] - low - 0.010) / 0.0022) ** 2)) * (p[:, 0] > 0)

    def strap(p):
        # Down over the flap to the buckle.
        d = np.maximum(np.maximum(np.abs(p[:, 2]) - 0.0115, bag(p) - 0.0090), -bag(p))
        return F.smax(np.maximum(d, -0.085 - p[:, 1]), -p[:, 0], 0.003)

    lo, hi = (-0.06, -0.13, -0.16), (0.08, 0.13, 0.16)
    k = dict(surf=LEATHER, rough=0.66, vary=0.16, name="satchel")
    out = [
        D.sculpted(bag, lo, hi, 0.0040, 420, hexc(colour) * 0.86, "hips", seed=2, mid=0.16, far=0.05, **k),
        D.sculpted(flap, lo, hi, 0.0030, 480, colour, "hips", seed=4, mid=0.16, far=0.0, **k),
        D.sculpted(strap, lo, hi, 0.0026, 150, hexc(colour) * 0.72, "hips", seed=6, mid=0.0, far=0.0, **k),
    ]
    a = np.array([(-1, -1), (-1, 1), (1, 1), (1, -1), (-1, -1)])
    x = np.full(5, half[0] + 0.026)
    out.append(D.bars(np.stack([x, -0.055 + a[:, 0] * 0.014, a[:, 1] * 0.016], 1), 0.0020, brass, out[0].w[0]))
    r = turn("y", math.radians(turned))
    away = r @ np.array((1.0, 0, 0))
    ok, _, q = on.cast((np.array(at) + away * 0.5)[None], -away[None])
    at = (q[0] if ok[0] else np.array(at)) + away * (half[0] + 0.002)
    return [D.placed(p, r, at) for p in out]


def rifle(on, at=(0.015, 1.235), turned=30.0, wood="#5b412b", iron="#34373a"):
    """A bolt rifle that lies on its side across somebody's back. In its own axes the barrel runs up along y, its sights are
    on +x, and it lies on -z."""

    def stock(p):
        d = F.limb(p, (-0.004, -0.10, 0), (0.000, 0.36, 0), 0.0195, 0.0150, 0.92)
        d = F.smin(d, F.limb(p, (-0.006, -0.10, 0), (-0.012, -0.27, 0), 0.0215, 0.0180, 0.86), 0.01)
        d = F.smin(d, F.limb(p, (-0.012, -0.27, 0), (-0.030, -0.35, 0), 0.0170, 0.0190, 0.90), 0.012)
        d = F.smin(d, F.block(p, (-0.046, -0.455, 0), (0.044, 0.110, 0.0175), 0.013, turn("z", 0.13)), 0.030)
        return d + 0.0030 * np.exp(-(((p[:, 1] - 0.20) / 0.0040) ** 2))

    def metal(p):
        d = F.limb(p, (0.0165, -0.16, 0), (0.0165, 0.60, 0), 0.0105, 0.0078)
        d = F.smin(d, F.limb(p, (0.0165, -0.27, 0), (0.0165, -0.08, 0), 0.0135, 0.0135), 0.004)
        d = F.smin(d, F.limb(p, (0.0165, -0.235, 0.008), (0.006, -0.250, 0.040), 0.0045, 0.0045), 0.002)
        d = np.minimum(d, F.ball(p, (0.004, -0.253, 0.044), 0.0085))
        d = np.minimum(d, F.chain(p, [(-0.022, -0.185, 0), (-0.046, -0.200, 0), (-0.047, -0.240, 0), (-0.028, -0.262, 0)], [0.0030] * 4))
        d = np.minimum(d, F.limb(p, (-0.020, -0.215, 0), (-0.036, -0.222, 0), 0.0024, 0.0020))
        d = np.minimum(d, F.block(p, (0.034, 0.575, 0), (0.0110, 0.0040, 0.0018), 0.001))
        d = np.minimum(d, F.block(p, (0.034, 0.020, 0), (0.0080, 0.0120, 0.0060), 0.001))
        # Bands that hold the barrel in the wood, and the plate on the butt.
        for y in (0.20, 0.345):
            d = np.minimum(d, np.maximum(F.limb(p, (0.004, y, 0), (0.0165, y, 0), 0.0185, 0.0130), np.abs(p[:, 1] - y) - 0.006))
        return np.minimum(d, F.block(p, (-0.0605, -0.5655, 0), (0.0430, 0.0030, 0.0170), 0.002, turn("z", 0.13)))

    r = turn("z", math.radians(turned))
    spots = np.array([r @ (-0.01, y, 0) for y in np.linspace(-0.42, 0.30, 9)]) + (*at, 0.5)
    ok, _, q = on.cast(spots, np.tile((0, 0, -1.0), (len(spots), 1)))
    z = q[ok][:, 2].max() + 0.019
    lo, hi = (-0.12, -0.60, -0.05), (0.06, 0.62, 0.06)
    out = [
        D.sculpted(stock, lo, hi, 0.0034, 520, wood, "chest", PLANKS, 0.5, vary=0.20, seed=3, mid=0.2, far=0.06, name="rifle"),
        D.sculpted(metal, lo, hi, 0.0024, 760, iron, "chest", METAL, 0.42, vary=0.08, seed=5, metal=0.6, mid=0.2, far=0.06, name="rifle"),
    ]
    return [D.placed(p, r, np.array((*at, z))) for p in out]


def threads(on, places, colour="#8f8978", seed=0):
    """What is left of buttons that have been cut off: a few ends of thread."""
    rng = np.random.default_rng(seed)
    o = np.array([[(x, y, -0.6) for x, y in places]])
    q, n, w = D.onto(on, o, np.array((0, 0, 1.0)))
    out = []
    for i in range(len(places)):
        for _ in range(rng.integers(1, 4)):
            a, long = rng.uniform(-2.5, -0.6), rng.uniform(0.004, 0.011)
            way = np.array((math.cos(a), math.sin(a), 0)) * long
            p = np.stack([q[0, i] + n[0, i] * 0.001, q[0, i] + way * 0.5 + n[0, i] * 0.004, q[0, i] + way + n[0, i] * 0.002])
            v, f, c, nn, uv = R.rope(p, 0.0010, hexc(colour) * rng.uniform(0.85, 1.05), 3, 1.0)
            out.append(D.Piece(v, f, c, nn, np.tile(w[0, i], (len(v), 1)), CLOTH, 0.9, uv=uv, mid=0.0, far=0.0, name="threads"))
    return D.joined(out)


# Folds of something soft that is hung over: how far across, and how thick there.
SOFT = ((-0.5, 0.10), (-0.46, 0.85), (-0.27, 0.72), (-0.10, 1.05), (0.12, 0.74), (0.30, 1.0), (0.46, 0.82), (0.5, 0.10))


def tail(on, way, colour, wide=0.074, seed=0):
    """The end of a muffler that hangs down in front, with its fringe."""
    k = dict(surf=KNIT, rough=0.92, name="muffler")
    p = D.strap(on, way, (0, 0, 1), wide, colour, 0.0135, 3, profile=SOFT, seed=seed, mid=0.3, far=0.06, **k)
    m = len(way)
    last = p.v.reshape(len(SOFT), m, 3)[:, -1]
    rng, out = np.random.default_rng(seed), []
    for t in np.linspace(0.04, 0.96, 11):
        i = min(int(t * (len(last) - 1)), len(last) - 2)
        q = last[i] + (last[i + 1] - last[i]) * (t * (len(last) - 1) - i)
        end = q + (rng.uniform(-0.004, 0.004), -rng.uniform(0.020, 0.030), rng.uniform(-0.003, 0.001))
        v, f, c, n, uv = R.rope(np.stack([q + (0, 0.004, 0.001), (q + end) / 2 + (0, 0, -0.002), end]), 0.0021, hexc(colour) * rng.uniform(0.8, 1.05), 4, 0.8)
        out.append(D.Piece(v, f, c, n, np.tile(p.w.reshape(len(SOFT), m, -1)[0, -1], (len(v), 1)), uv=uv, mid=0.0, far=0.0, **k))
    return [p, D.joined(out)]

