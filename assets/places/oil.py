"""What becomes of four drums of lamp oil in Sorrel: Hedda's tablecloth, which shows where to put them down, the drums as they
are rolled away, and the rack they end up on, with a tap."""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 0.9
GROUND = 0.0

# Half of the tablecloth, and how big its checks are.
SPREAD, CHECK = (1.0, 1.4), 0.2
RED, WHITE, PINK = "#a3281f", "#ddd5c3", "#c2776a"
# The rack: how high the lying drums' middles are, how far they are apart, where the first of them lies, and its rails. Also
# in src/features/oil/town.ts.
HIGH, APART, FIRST = 0.448, 0.625, 0.94
RAIL = (-1.62, 1.36)


def cloth(m):
    """It was ironed. One still sees how it lay in the cupboard."""
    folds = ([-0.5, 0.0, 0.5], [-0.7, 0.0, 0.7])

    def high(x, z):
        q = noise3(np.array([[x * 1.6 + 3, 0.4, z * 1.6], [x * 4.3 + 9, 2.4, z * 4.3]]), 551)
        crease = sum(0.016 * max(0, 1 - abs(p - a) / 0.05) for p, s in ((x, folds[0]), (z, folds[1])) for a in s)
        edge = max(abs(x) / SPREAD[0], abs(z) / SPREAD[1])
        return 0.014 + (0.050 * max(0.0, q[0] - 0.38) + 0.022 * max(0.0, q[1] - 0.4) + crease) * (1 - 0.75 * smooth(0.82, 1.0, edge))

    def at(x, z):
        return vec(x + 0.012 * math.sin(z * 5.1), high(x, z), z + 0.016 * math.sin(x * 4.3))

    look = {"surf": CLOTH, "rough": 0.95, "flag": "cloth", "least": 0.75}
    nx, nz = round(2 * SPREAD[0] / CHECK), round(2 * SPREAD[1] / CHECK)
    e = 0.004
    for i in range(nx):
        for j in range(nz):
            x0, z0 = -SPREAD[0] + i * CHECK, -SPREAD[1] + j * CHECK
            xs, zs = (np.linspace(o, o + CHECK, 3) for o in (x0, z0))
            p = [[at(x, z) for x in xs] for z in zs]
            n = [[unit(vec(high(x - e, z) - high(x + e, z), 2 * e, high(x, z - e) - high(x, z + e))) for x in xs] for z in zs]
            uv = [[(x, z) for x in xs] for z in zs]
            v, w = np.array(p).reshape(-1, 3), 3
            f = [(b * w + a, (b + 1) * w + a, (b + 1) * w + a + 1, b * w + a + 1) for b in range(2) for a in range(2)]
            colour = RED if i % 2 and j % 2 else PINK if i % 2 or j % 2 else WHITE
            m.add(v, f, n=np.array(n).reshape(-1, 3), uv=np.array(uv).reshape(-1, 2), colour=colour, tint=lambda q: 0.90 + 0.18 * noise3(q * 5, 552), **look)
    # A white hem.
    for s in (-1, 1):
        for a, b, steps in (((s * SPREAD[0], -SPREAD[1]), (s * SPREAD[0], SPREAD[1]), 28), ((-SPREAD[0], s * SPREAD[1]), (SPREAD[0], s * SPREAD[1]), 20)):
            line = [at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) + vec(0, 0.001, 0) for t in np.linspace(0, 1, steps + 1)]
            m.tube(line, 0.011, 4, squash=0.4, colour=WHITE, **look)


def iron(m, at, turn, seed):
    """A flat-iron, the kind that is heated on the stove. Its point is at -z."""
    rng = np.random.default_rng(seed)
    dark = {"colour": shades(rng, "#34332f", 0.15), "surf": METAL, "rough": 0.55, "metal": 0.5}
    with m.put(*at, turn):
        t = np.linspace(0, 1, 9)
        half = [0.056 * math.sin(math.pi / 2 * min(1.0, (1 - q) * 1.55)) ** 0.75 for q in t]
        outline = [(x, -0.09 + 0.185 * q) for q, x in zip(t, half)] + [(-x, -0.09 + 0.185 * q) for q, x in list(zip(t, half))[::-1][1:]]
        m.slab(outline, 0.034, (0, 0.017, 0), rot(x=-90), 0.004, **dark)
        for z in (-0.045, 0.055):
            m.tube([(0, 0.032, z), (0, 0.075, z * 1.05)], 0.0065, 6, **dark)
        m.tube([(0, 0.078, -0.066), (0, 0.084, -0.02), (0, 0.084, 0.03), (0, 0.078, 0.078)], [0.012, 0.0165, 0.0165, 0.012], 9, colour=shades(rng, "#6e4d33", 0.1), surf=TIMBER, rough=0.7)


def irons(m):
    """All four that Hedda has, one on each corner of it."""
    x, z = SPREAD[0] - 0.13, SPREAD[1] - 0.14
    for i, (a, b, turn) in enumerate(((-1, -1, 40), (1, -1, -65), (1, 1, 160), (-1, 1, 215))):
        iron(m, (a * x, 0.018, b * z), turn, 553 + i)


def rolled(m, k):
    """A drum that lies on its side. It rolls towards -z about its middle, which is at 0, and its lid looks to +x."""
    oil_drum(m, k, (-0.4425, 0, 0), rot(z=-90))


def rack(m):
    """Two timbers out of a burnt roof on three stones each. The drums are rolled on from -z."""
    rng = np.random.default_rng(557)
    a, b = RAIL
    top = HIGH - 0.298
    for s in (-1, 1):
        x = 0.225 * s
        wood = {"colour": shades(rng, "#6b5d4b", 0.1), "surf": TIMBER, "rough": 0.9}
        m.box((0.115, 0.10, b - a), (x, top - 0.05, (a + b) / 2), rot(z=rng.uniform(-1, 1)), 0.010, along=2, tint=grime(0, 0.2, 0.3, 0.12, 558 + s), **wood)
        # A way up for them, and at the far end something that stops them.
        ramp = [(a - 0.55, 0.0), (a + 0.02, 0.0), (a + 0.02, top - 0.002), (a - 0.02, top - 0.002)]
        m.slab([(z, y) for z, y in ramp], 0.115, (x, 0, 0), rot(y=-90), 0.004, **{**wood, "colour": shades(rng, "#7d6d58", 0.1)})
        m.box((0.10, 0.30, 0.085), (x, top + 0.13, b - 0.05), rot(x=-12), 0.010, along=1, **wood)
    for z in (a + 0.25, (a + b) / 2, b - 0.2):
        for s in (-1, 1):
            m.box((0.24, top - 0.095, 0.20), (0.225 * s, (top - 0.10) / 2, z + rng.uniform(-0.04, 0.04)), rot(y=rng.uniform(-14, 14)), 0.02, colour=shades(rng, "#8f897b", 0.12), surf=STONE, rough=0.9)
    m.box((0.62, 0.07, 0.09), (0, top - 0.05, b - 0.16), None, 0.008, along=0, colour="#66594a", surf=TIMBER, rough=0.9)


def wedge(m):
    """Keeps the last of them from rolling back: one on either rail. The drum is at -z of it."""
    for s in (-1, 1):
        m.slab([(0, 0), (0.17, 0), (0.17, 0.012), (0, 0.10)], 0.09, (0.225 * s, 0, 0), rot(y=90), 0.003, colour="#8a7a62", surf=TIMBER, rough=0.9)


def tap(m):
    """In the lid of the one in use: a brass tap low down, and below it a can to catch what drips. The lid is at x = 0, and 0
    is the middle of the drum."""
    brass = {"colour": "#a8873f", "surf": METAL, "metal": 0.85, "rough": 0.32}
    m.lathe([(0.030, 0), (0.030, 0.020), (0.015, 0.026), (0.015, 0.085)], (-0.022, -0.185, 0), rot(z=-90), 10, **brass)
    m.lathe([(0.021, -0.028), (0.024, -0.010), (0.024, 0.016), (0.014, 0.024), (0.014, 0.034), (0, 0.034)], (0.066, -0.185, 0), None, 10, **brass)
    m.tube([(0.080, -0.187, 0), (0.108, -0.190, 0), (0.122, -0.205, 0), (0.122, -0.232, 0)], [0.012, 0.012, 0.011, 0.011], 8, **brass)
    m.tube([(0.066, -0.150, 0), (0.066, -0.138, 0)], 0.006, 6, **brass)
    m.tube([(0.066, -0.140, -0.036), (0.066, -0.140, 0.036)], [0.0075, 0.0075], 7, **brass)
    y = -HIGH
    m.lathe([(0, 0.004), (0.074, 0.004), (0.078, 0.0), (0.078, 0.150), (0.083, 0.155), (0.083, 0.160)], (0.122, y, 0), None, 14, colour="#6f7468", surf=WORN, rough=0.45, metal=0.3)
    m.lathe([(0.075, 0.155), (0.075, 0.03), (0, 0.03)], (0.122, y, 0), None, 14, colour="#2a2620", surf=WORN, rough=0.5, inside=True)
    a = np.linspace(math.radians(8), math.radians(172), 11)
    m.tube([(0.122 + 0.084 * math.cos(t), y + 0.150 + 0.115 * math.sin(t), 0.012) for t in a], 0.0035, 5, colour="#4a4a44", surf=METAL, metal=0.7, rough=0.5)


def build():
    m = Model()
    m.apart = True
    m.node("cloth")
    cloth(m)
    m.node("irons")
    irons(m)
    for k in range(4):
        m.node(f"drum-{k}")
        rolled(m, k)
    m.node("rack")
    rack(m)
    m.node("wedge")
    wedge(m)
    m.node("tap")
    tap(m)
    return m
