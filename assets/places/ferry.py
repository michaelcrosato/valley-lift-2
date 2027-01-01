"""The ferry between Sorrel and its neighbour. Here are the posts her rope goes to, and what else of her stands on a bank or
lies in the water. She herself is a load like any other, so slung.py builds her, out of `hull`. Ahead is -z."""

import math

import numpy as np
from freight import bucket
from parts import *  # noqa: F403
from solid import Model

GROUND = 0.0
REACH = 1.2

# A flat box of larch boards with a ramp at either end. How wide she is, how far her flat bottom goes, where her ends are and
# how high those are, what one stands on, and her sides. The same numbers are in src/features/ferry/hull.ts.
WIDE, FLAT, END, RISES, DECK, SIDES = 2.8, 2.35, 3.2, 0.24, 0.14, 0.46
HALF, SKIN = WIDE / 2, 0.045
# What a ramp turns about, and how long it is. How far it comes down is in src/features/ferry/look.ts.
HINGE, RAMP = (0.325, 3.16), 0.36
# Four years in the sun have taken the colour out of her, and below the water she was tarred.
GREY, TAR = "#958b79", vec(0.17, 0.155, 0.14)
HEMP = {"colour": "#8f7850", "surf": SACK, "rough": 0.95, "smooth": 100}
FORGED = {"colour": IRONGREY, "surf": IRON, "metal": 0.6, "rough": 0.6}


def bottom(z):
    """How high her bottom is, so far from the middle."""
    q = max(0.0, abs(z) - FLAT) / (END - FLAT)
    return RISES * q ** 1.25


def sheer(z):
    """Her sides come up a little towards the ends."""
    return SIDES - 0.02 + 0.035 * (abs(z) / END) ** 3


def out(y):
    """How far from the middle the outside of a side is, so high up. They lean out a little."""
    return HALF * (0.96 + 0.04 * min(1.0, y / (SIDES - 0.06)))


def dried(seed):
    """Grey boards, darker where the river comes up to them."""
    return lambda v: (0.86 + 0.28 * noise3(v * vec(1.2, 14, 1.2), seed))[:, None] * (1 - vec(0.34, 0.36, 0.40) * smooth(0.31, 0.225, v[:, 1] + 0.05 * (noise3(v * 2.3, seed + 1) - 0.5))[:, None])


def tarred(seed):
    return lambda v: TAR * (0.75 + 0.55 * noise3(v * vec(3, 9, 3), seed))[:, None] * (1 + 0.5 * smooth(0.15, 0.24, v[:, 1])[:, None])


def planked(m, rng):
    """Two strakes on either side, the upper one laid over the lower one, which is tarred, and her bottom."""
    zs = np.linspace(-END, END, 27)
    for s in (-1, 1):
        for k, (lo, hi, lap) in enumerate(((None, 0.255, 0.0), (0.225, None, 0.017))):
            rows = []
            for z in zs:
                a = bottom(z) if lo is None else max(lo, bottom(z) + 0.01)
                b = sheer(z) if hi is None else max(hi, a + 0.006)
                ys = np.linspace(a, b, 6)
                rows.append([(s * (out(y) + lap), y, z) for y in ys])
                if k:
                    # And its lower edge, which is what one sees of a lap.
                    rows[-1].insert(0, (s * (out(a) - 0.004), a, z))
            uv = [[(y * 0.9 + k * 0.4, z + k * 1.7) for _, y, z in row] for row in rows]
            m.grid(rows, uv=uv, flip=s > 0, colour=shades(rng, GREY, 0.05), surf=PLANKS, rough=0.9, tint=dried(600) if k else tarred(602), smooth=30, least=0.3)
        inner = [[(s * (out(y) - SKIN), y, z) for y in np.linspace(max(DECK - 0.03, bottom(z) + 0.03), sheer(z), 4)] for z in zs]
        m.grid(inner, uv=[[(y * 0.9 + 0.13, z + 0.9) for _, y, z in row] for row in inner], flip=s < 0, colour=shades(rng, "#857a67", 0.05), surf=PLANKS, rough=0.92, tint=grime(0.10, 0.36, 0.45, 0.2, 604), least=0.25)
    under = [[(x, bottom(z), z) for x in np.linspace(-1, 1, 9) * out(bottom(z))] for z in zs]
    m.grid(under, uv=[[(z * 0.9, x) for x, _, z in row] for row in under], flip=True, colour=GREY, surf=PLANKS, rough=0.85, tint=tarred(606), least=0.3)


def rails(m, rng):
    """What her sides end in above, and what rubs along a bank."""
    zs = np.linspace(-END - 0.02, END + 0.02, 15)
    for s in (-1, 1):
        for a, b in zip(zs[:-1:2], zs[2::2]):
            mid = (a + b) / 2
            slope = math.degrees(math.atan2(sheer(b) - sheer(a), b - a))
            m.box((0.105, 0.034, b - a + 0.001), (s * (HALF - 0.012), (sheer(a) + sheer(b)) / 2 + 0.015, mid), rot(x=-slope), 0.006, colour=shades(rng, "#a0968a", 0.05), surf=PLANKS, rough=0.9, along=2, tint=grime(-1, 0, 0, 0.24, 610))
            m.box((0.045, 0.058, b - a + 0.001), (s * (HALF + 0.036), (sheer(a) + sheer(b)) / 2 - 0.085, mid), rot(x=-slope), 0.012, colour=shades(rng, "#7c715f", 0.06), surf=TIMBER, rough=0.9, along=2, tint=grime(-1, 0, 0, 0.3, 612))
        # Knees: one foot on the boards, and a side leaning on them.
        for z in (-2.05, -1.02, 0.0, 1.02, 2.05):
            at = s * (out(0.3) - SKIN - 0.026)
            m.box((0.055, sheer(z) - DECK - 0.006, 0.066), (at, (sheer(z) + DECK) / 2 - 0.004, z), rot(z=-s * 7), 0.007, colour=shades(rng, "#7f7461", 0.08), surf=TIMBER, rough=0.92, along=1)
            m.box((0.20, 0.052, 0.062), (at - s * 0.10, DECK + 0.024, z), None, 0.008, colour=shades(rng, "#7f7461", 0.08), surf=TIMBER, rough=0.92, along=0)
            for y in (0.24, 0.37):
                m.lathe([(0.011, 0), (0.008, 0.005), (0, 0.006)], (at - s * 0.028, y, z), rot(z=90 * s), 7, **FORGED)


def deck(m, rng):
    """Boards along her, worn pale in the middle, where everybody walks and every cart rolled."""
    n = 15
    wide = (2 * (out(DECK) - SKIN) - 0.02) / n
    worn = lambda v: ((0.84 + 0.30 * noise3(v * vec(9, 1, 1.1), 620)) * (0.90 + 0.20 * np.exp(-((v[:, 0] / 0.62) ** 2))))[:, None]
    for i in range(n):
        x = (i - (n - 1) / 2) * wide
        joint = (-0.9, 0.6, 1.4, -0.2)[i % 4]
        for a, b in ((-FLAT - 0.02, joint), (joint, FLAT + 0.02)):
            m.box((wide - 0.008, 0.026, b - a - 0.006), (x, DECK - 0.013 + rng.uniform(-0.002, 0.001), (a + b) / 2), None, 0.004, colour=shades(rng, "#8d8371", 0.10), surf=PLANKS, rough=0.93, along=2, tint=worn, least=0.2)
            for z in (a + 0.06, b - 0.06):
                for e in (-0.05, 0.05):
                    m.lathe([(0.006, 0), (0.005, 0.0016), (0, 0.002)], (x + e, DECK - 0.001, z), None, 5, colour="#3a322b", surf=IRON, metal=0.4, rough=0.7)
    # Up to the sill at either end, with slats for hooves.
    top, far = HINGE[0] + 0.012, HINGE[1] - 0.05
    slope = math.atan2(top - DECK, far - FLAT)
    long = math.hypot(top - DECK, far - FLAT)
    for s in (-1, 1):
        for i in range(n):
            x = (i - (n - 1) / 2) * wide
            m.box((wide - 0.008, 0.026, long), (x, (DECK + top) / 2 - 0.013 * math.cos(slope), s * (FLAT + far) / 2), rot(x=-s * math.degrees(slope)), 0.004, colour=shades(rng, "#8d8371", 0.10), surf=PLANKS, rough=0.93, along=2, tint=worn, least=0.2)
        for q in (0.22, 0.50, 0.78):
            z, y = FLAT + (far - FLAT) * q, DECK + (top - DECK) * q
            m.box((1.9, 0.022, 0.045), (0, y + 0.010, s * z), rot(x=-s * math.degrees(slope)), 0.006, colour=shades(rng, "#7b6f5b", 0.08), surf=TIMBER, rough=0.9, along=0)
        # The beam her end is closed with, in front of it the tarred boards, and three straps of iron.
        m.box((2 * HALF - 0.02, 0.10, 0.10), (0, HINGE[0] - 0.045, s * (END - 0.048)), None, 0.012, colour=shades(rng, "#7f7461", 0.06), surf=TIMBER, rough=0.9, along=0)
        for x in (-HALF + 0.045, HALF - 0.045):
            m.box((0.10, SIDES - RISES + 0.02, 0.095), (x, (SIDES + RISES) / 2 - 0.004, s * (END - 0.045)), None, 0.010, colour=shades(rng, "#7f7461", 0.06), surf=TIMBER, rough=0.9, along=1)
            m.box((0.108, 0.030, 0.104), (x, SIDES - 0.030, s * (END - 0.045)), None, 0.003, **FORGED)


def flap(m, rng, s):
    """The ramp at one end, standing up. It turns about the sill and comes down on the bank."""
    with m.put(0, 0, 0, 0 if s < 0 else 180):
        n = 12
        wide = (2 * HALF - 0.24) / n
        for i in range(n):
            m.box((wide - 0.007, RAMP, 0.032), ((i - (n - 1) / 2) * wide, RAMP / 2 + 0.005, 0), None, 0.005, colour=shades(rng, "#90866f", 0.11), surf=PLANKS, rough=0.92, along=1, tint=grime(-0.1, 0.5, 0.25, 0.22, 630 + s))
        for y in (0.10, RAMP - 0.07):
            m.box((2 * HALF - 0.27, 0.055, 0.024), (0, y, -0.027), None, 0.005, colour=shades(rng, "#7b6f5b", 0.08), surf=TIMBER, rough=0.9, along=0)
        for x in (-0.86, 0.86):
            m.box((0.048, RAMP * 0.86, 0.007), (x, RAMP * 0.43, 0.019), None, 0.002, **FORGED)
            m.tube([(x - 0.05, 0.004, 0.010), (x + 0.05, 0.004, 0.010)], 0.017, 9, **FORGED)
            for y in (0.11, 0.25):
                m.lathe([(0.012, 0), (0.009, 0.005), (0, 0.006)], (x, y, 0.0225), rot(x=90), 7, **FORGED)
        # Its edge is shod, for the stones it comes down on.
        m.box((2 * HALF - 0.26, 0.026, 0.042), (0, RAMP - 0.004, 0), None, 0.004, **FORGED)


def iron(m, rng):
    """Two stanchions up the river with a fork each, for the rope to run in, and rings to tie things to."""
    for z in (-2.6, 2.6):
        x = HALF - 0.02
        m.tube([(x, 0.20, z), (x, 0.99, z)], 0.020, 9, **FORGED)
        m.box((0.10, 0.012, 0.10), (x, sheer(z) + 0.036, z), None, 0.003, **FORGED)
        m.tube([(x - 0.062, 1.115, z), (x - 0.060, 1.04, z), (x - 0.035, 1.000, z), (x, 0.988, z), (x + 0.035, 1.000, z), (x + 0.060, 1.04, z), (x + 0.062, 1.115, z)], [0.008, 0.011, 0.013, 0.014, 0.013, 0.011, 0.008], 7, **FORGED)
        m.lathe([(0.0, -0.045), (0.028, -0.045), (0.019, 0), (0.028, 0.045), (0.0, 0.045)], (x, 1.022, z), rot(z=90), 10, colour="#5d4d38", surf=TIMBER, rough=0.6)
    for s in (-1, 1):
        for z in (-1.5, 1.5):
            at = vec(s * (HALF - 0.012), sheer(z) + 0.034, z)
            m.lathe([(0.016, 0), (0.016, 0.014), (0.010, 0.018), (0, 0.018)], at, None, 8, **FORGED)
            a = np.linspace(0, 2 * math.pi, 17)
            m.tube([at + vec(0.036 * math.cos(q), 0.010, 0.036 + 0.036 * math.sin(q)) for q in a], 0.0055, 6, caps=False, **FORGED)


def quant(m):
    """A long pole with a fork of iron at its foot, for pushing off. It lies along the side that is down the river."""
    x, y = -HALF + 0.16, DECK + 0.085
    m.tube([(x, y, 2.30), (x + 0.006, y + 0.004, 0.4), (x - 0.004, y + 0.002, -1.2), (x, y, -2.45)], [0.018, 0.021, 0.021, 0.019], 9, colour="#9c8a66", surf=TIMBER, rough=0.7, along=2, tint=lambda v: (0.8 + 0.35 * noise3(v * vec(40, 40, 4), 640))[:, None])
    m.lathe([(0.021, 0), (0.024, 0.01), (0.024, 0.10), (0.014, 0.12), (0, 0.12)], (x, y, -2.42), rot(x=-90), 9, **FORGED)
    for s in (-1, 1):
        m.tube([(x, y, -2.50), (x + s * 0.030, y, -2.56), (x + s * 0.034, y, -2.66)], [0.010, 0.009, 0.004], 6, **FORGED)


def coiled(m, at, r, turns, seed, thick=0.015, wide=0.045):
    """So many turns of rope, as somebody lays them down who will need them again."""
    rng = np.random.default_rng(seed)
    n = 18
    a = np.linspace(0, 2 * math.pi * turns, n * turns + 1)
    k = a / (2 * math.pi)
    # One turn beside the other, and then on top of them.
    each = 4
    row, lane = np.floor(k / each), (k / each) % 1
    lane = np.where(row % 2 == 0, lane, 1 - lane)
    wob = np.interp(k, np.arange(turns + 2), rng.uniform(-1, 1, turns + 2))
    q = r + (lane - 0.5) * 2 * wide + wob * thick * 0.7
    y = thick * (1 + 1.7 * (k / each)) + 0.004 * np.sin(a * 3 + seed)
    p = np.stack([at[0] + q * np.cos(a), at[1] + y, at[2] + q * np.sin(a)], 1)
    m.tube(p, thick, 6, tint=lambda v: (0.72 + 0.5 * noise3(v * 22, seed))[:, None], **HEMP)
    return p[-1]


def bridle(m):
    """She is pulled by both corners of her bow. The two ropes meet where the line is made fast."""
    eye = vec(0, 0.5, -END - 0.01)
    for s in (-1, 1):
        ring = vec(s * (HALF - 0.05), 0.40, -END - 0.012)
        m.tube([ring + vec(0.038 * math.cos(a), 0.012 * math.sin(a), -0.024 - 0.038 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 15)], 0.008, 6, caps=False, **FORGED)
        a, b = ring + vec(-s * 0.03, 0, -0.03), eye + vec(s * 0.05, 0, -0.03)
        m.tube([a, a * 0.66 + b * 0.34 + vec(0, -0.012, -0.05), a * 0.3 + b * 0.7 + vec(0, -0.008, -0.05), b], 0.019, 8, **HEMP)
        m.tube([a + (b - a) * q + vec(0, -0.003, -0.012 - 0.022 * q) for q in (0.0, 0.07, 0.15)], [0.024, 0.029, 0.021], 8, **{**HEMP, "colour": "#7f6a44"})
    a = np.linspace(0, 2 * math.pi, 19)
    m.tube([eye + vec(0.052 * math.cos(q), 0.046 * math.sin(q), -0.03) for q in a], 0.013, 7, caps=False, **FORGED)


def bucket_lies(m):
    """Where somebody has thrown it: on its side, against the boards."""
    with m.put(0.98, DECK + 0.135, 1.62, 35):
        with m.put(r=rot(z=97)):
            bucket(m)


def hull(m):
    """Every part of her begins with `ferry`. What moves or comes and goes is a part of its own."""
    rng = np.random.default_rng(600)
    m.node("ferry")
    planked(m, rng)
    rails(m, rng)
    deck(m, rng)
    iron(m, rng)
    quant(m)
    for s, name in ((-1, "ferry-bow"), (1, "ferry-stern")):
        m.node(name, (0, HINGE[0], s * HINGE[1]), "ferry")
        with m.put(0, HINGE[0], s * HINGE[1]):
            flap(m, rng, s)
    m.node("ferry-bridle", (0, 0, 0), "ferry")
    bridle(m)
    m.node("ferry-bucket", (0, 0, 0), "ferry")
    bucket_lies(m)
    # The coil he has brought, and the stone that holds her where she is when nobody else does.
    m.node("ferry-coil", (0, 0, 0), "ferry")
    coiled(m, (-0.62, DECK, -0.62), 0.24, 11, 650)
    m.node("ferry-stone", (0, 0, 0), "ferry")
    stone(m, (0.72, DECK + 0.10, -2.02), 651)


def stone(m, at, seed):
    """As heavy as two people can lift, with a rope round it both ways."""
    size = vec(0.21, 0.125, 0.165)
    m.ball(tuple(size), at, rot(y=24), 9, 14, colour="#8b877c", surf=ROCK, rough=0.95, tint=lambda v: (0.8 + 0.4 * noise3(v * 9, seed))[:, None])
    a = np.linspace(0, 2 * math.pi, 23)
    for axis in (0, 1):
        ring = []
        for q in a:
            p = vec(0, math.sin(q) * size[1], math.cos(q) * size[2]) if axis else vec(math.cos(q) * size[0], math.sin(q) * size[1], 0)
            ring.append(vec(*at) + rot(y=24) @ (p * 1.06))
        m.tube(ring, 0.012, 6, caps=False, **HEMP)
    m.ball((0.030, 0.022, 0.030), (at[0], at[1] + size[1] * 1.1, at[2]), None, 6, 9, **{**HEMP, "colour": "#7f6a44"})
    m.tube([(at[0], at[1] + 0.14, at[2]), (at[0] + 0.14, at[1] + 0.06, at[2] - 0.06), (at[0] + 0.25, at[1] - 0.07, at[2] + 0.04), (at[0] + 0.18, at[1] - 0.088, at[2] + 0.28), (at[0] - 0.05, at[1] - 0.088, at[2] + 0.34)], 0.011, 6, **HEMP)


def post(m):
    """Oak, as thick as a thigh, a good way into the ground and the height of a man out of it. Something has always been tied
    to it. The groove is from forty years of the same rope."""
    rng = np.random.default_rng(660)
    r, top = 0.130, 1.85
    prof = [(r * 1.10, -0.45), (r * 1.10, 0.0), (r * 1.03, 0.25), (r, 0.8), (r * 0.99, 1.60)]
    prof += [(r * 0.955, 1.675), (r * 0.915, 1.71), (r * 0.910, 1.75), (r * 0.925, 1.79), (r * 0.98, 1.815), (r * 0.94, top - 0.012), (r * 0.80, top), (0, top + 0.006)]
    split = lambda v: ((0.80 + 0.34 * noise3(np.stack([np.arctan2(v[:, 2], v[:, 0]) * 7, v[:, 1] * 1.1, v[:, 1] * 0], 1), 661)) * (1 - 0.45 * smooth(0.28, -0.02, v[:, 1])))[:, None]
    m.lathe(prof, (0, 0, 0), None, 18, colour="#857a68", surf=TIMBER, rough=0.94, tint=split, smooth=45)
    m.lathe([(r + 0.0005, 0.996), (r + 0.006, 0.998), (r + 0.006, 1.042), (r + 0.0005, 1.044)], (0, 0, 0), None, 18, **FORGED)
    # Three wedges of stone keep it upright.
    for i in range(6):
        a = i * math.pi / 3 + rng.uniform(-0.2, 0.2)
        chip(m, rng.uniform(0.75, 1.15, 3) * vec(0.24, 0.20, 0.20), (0.26 * math.cos(a), 0.01, 0.26 * math.sin(a)), rot(y=rng.uniform(0, 360)), 662 + i)
    # A cleat, for the line of whoever lies here over night.
    m.tube([(0, 0.78, -0.10), (0, 0.78, -0.175)], 0.016, 8, **FORGED)
    m.tube([(0, 0.66, -0.180), (0, 0.72, -0.172), (0, 0.78, -0.168), (0, 0.84, -0.172), (0, 0.90, -0.180)], [0.008, 0.014, 0.016, 0.014, 0.008], 8, **FORGED)


def turns(m):
    """The end of the rope round the post: three turns in the groove and two hitches, and what is left of it hangs down."""
    r = 0.119 + 0.013
    a = np.linspace(0, 2 * math.pi * 3.2, 62)
    y = 1.718 + 0.075 * a / a[-1]
    m.tube([(r * math.cos(q), h, r * math.sin(q)) for q, h in zip(a, y)], 0.0145, 7, **HEMP)
    m.ball((0.040, 0.034, 0.030), (0.02, 1.755, -r - 0.012), rot(z=20), 6, 9, **{**HEMP, "colour": "#7f6a44"})
    m.tube([(0.02, 1.745, -r - 0.02), (0.045, 1.66, -r - 0.030), (0.038, 1.50, -r - 0.012), (0.046, 1.33, -r - 0.010), (0.040, 1.24, -r - 0.012)], [0.0145, 0.0145, 0.0145, 0.0145, 0.019], 7, **HEMP)


def build():
    m = Model()
    m.apart = True
    m.node("post")
    post(m)
    m.node("turns")
    turns(m)
    return m
