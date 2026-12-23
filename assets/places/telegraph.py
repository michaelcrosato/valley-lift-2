"""The telegraph beside the valley road: a pole with an arm for four wires, and one that has snapped.

Each comes three times: close up, further off, and as a shape you can only just make out. The arm lies along x and the
wires leave along z. Where they are tied, PINS and PIN_HEIGHT, is also written in src/world/line.ts.
"""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 1.2
GROUND = 0.0

LEVELS = ("near", "mid", "far")
PINS = (-0.84, -0.46, 0.46, 0.84)
PIN_HEIGHT = 7.02
# The arm is bolted to the front of the pole.
FRONT = 0.115
TALL = 7.32
TARRED, GREY, ZINC, RUSTY, CHINA = "#6b5f51", "#8f8576", "#9aa09f", "#5d4a3c", "#dfe3dc"


def radius(y):
    return 0.142 - 0.0062 * y


def wood(p):
    """Tar at the foot, sun-bleached above, and streaks of rust under the iron."""
    y = p[:, 1]
    dark = 1 - 0.42 * smooth(1.5, 0.4, y)
    streak = 1 - 0.16 * noise3(np.column_stack([p[:, 0] * 14, y * 0.7, p[:, 2] * 14]), 7)
    return np.column_stack([dark * streak, dark * streak * 0.985, dark * streak * 0.96])


def trunk(m, a, b, ra, rb, sides, bends=5, **k):
    """A round pole, a little crooked."""
    rng = np.random.default_rng(3)
    a, b = vec(*a), vec(*b)
    t = np.linspace(0, 1, bends if sides > 5 else 2)
    path = a + (b - a) * t[:, None]
    if sides > 5:
        path[1:-1] += rng.uniform(-0.02, 0.02, (len(t) - 2, 3))
    m.tube(path, ra + (rb - ra) * t, sides, surf=TIMBER, rough=0.93, smooth=60, **k)


def insulator(m, x, level, whole=True):
    """A bell of white china on an iron pin."""
    y = PIN_HEIGHT
    if level == 2:
        m.box((0.10, 0.17, 0.10), (x, y - 0.04, FRONT), None, 0, colour=CHINA, surf=PAINT, rough=0.3)
        return
    sides = 12 if level == 0 else 6
    m.lathe([(0.013, y - 0.20), (0.013, y - 0.06)], (x, 0, FRONT), None, 6 if level == 0 else 4, colour=RUSTY, surf=WORN, rough=0.7, metal=0.6)
    if not whole:
        m.lathe([(0.020, y - 0.09), (0.030, y - 0.05), (0.012, y - 0.02)], (x, 0, FRONT), None, 7, colour=CHINA, surf=PAINT, rough=0.5)
        return
    bell = [(0.030, y - 0.115), (0.056, y - 0.12), (0.052, y - 0.07), (0.040, y - 0.035), (0.029, y - 0.008), (0.029, y + 0.012), (0.040, y + 0.028), (0.034, y + 0.052), (0.0, y + 0.062)]
    if level == 1:
        bell = [bell[i] for i in (1, 3, 5, 6, 8)]
    m.lathe(bell, (x, 0, FRONT), None, sides, colour=CHINA, surf=PAINT, rough=0.18, smooth=75)


def arm(m, level, broken=False):
    """The cross-arm with its braces and what sits on it."""
    b = 0.008 if level == 0 else 0
    m.box((1.92, 0.105, 0.085), (0, 6.80, FRONT), None, b, colour=GREY, surf=TIMBER, rough=0.9)
    for i, x in enumerate(PINS):
        insulator(m, x, level, not (broken and i in (1, 3)))
    if level == 2:
        return
    iron = {"colour": RUSTY, "surf": WORN, "rough": 0.75, "metal": 0.6}
    for s in (-1, 1):
        p, q = vec(s * 0.60, 6.76, FRONT + 0.05), vec(0, 6.18, 0.105)
        d = q - p
        long = float(np.linalg.norm(d))
        m.box((long, 0.034, 0.008), (p + q) / 2, rot(z=math.degrees(math.atan2(-d[1], -d[0])) if s > 0 else math.degrees(math.atan2(d[1], d[0]))), 0, **iron)
    if level == 0:
        for x, y, z in ((0, 6.80, FRONT + 0.05), (0, 6.18, 0.115), (-0.60, 6.76, FRONT + 0.058), (0.60, 6.76, FRONT + 0.058)):
            m.lathe([(0.021, 0), (0.021, 0.014), (0, 0.016)], (x, y, z), rot(x=90), 6, **iron)
        # Wire still wound round the necks.
        for i, x in enumerate(PINS):
            if not (broken and i in (1, 3)):
                a = np.linspace(0, 2 * math.pi, 9)
                m.tube([(x + 0.034 * math.cos(t), PIN_HEIGHT + 0.004 * math.sin(2 * t), FRONT + 0.034 * math.sin(t)) for t in a], 0.0032, 4, caps=False, colour="#5c6a58", surf=PAINT, rough=0.5, metal=0.5)


def pole_(m, level):
    sides = (11, 6, 4)[level]
    # A thin far-off pole would come and go between the pixels, so that one is a little stouter.
    fat = 1.0 if level < 2 else 1.25
    trunk(m, (0, -0.7, 0), (0.012, TALL, 0.006), radius(-0.7) * fat, radius(TALL) * fat, sides, 7, caps=False, colour=GREY, tint=wood)
    r = radius(TALL) * fat
    m.lathe([(r + 0.012, TALL - 0.05), (r + 0.014, TALL), (0, TALL + 0.055)] if level < 2 else [(r, TALL), (0, TALL + 0.04)], (0.012, 0, 0.006), None, sides, colour=ZINC, surf=METAL, rough=0.5, metal=0.7, smooth=25)
    arm(m, level)
    if level:
        return
    iron = {"colour": RUSTY, "surf": WORN, "rough": 0.75, "metal": 0.6}
    # Steps for whoever had to climb it, out of reach of children.
    for i in range(9):
        y, s = 2.55 + i * 0.41, 1 if i % 2 else -1
        m.tube([(s * (radius(y) - 0.02), y, 0), (s * (radius(y) + 0.13), y, 0), (s * (radius(y) + 0.135), y + 0.03, 0)], 0.009, 4, colour=RUSTY, surf=WORN, rough=0.75, metal=0.6)
    # An enamel plate with a number, and the band that holds it.
    m.lathe([(radius(1.86) + 0.004, 1.84), (radius(1.86) + 0.004, 1.88)], (0, 0, 0), None, 11, **iron)
    m.box((0.115, 0.155, 0.008), (0, 1.86, radius(1.86) + 0.012), rot(x=-0.4), 0.003, colour="#e6e4da", surf=PAINT, rough=0.3)
    for i, w in enumerate((0.052, 0.020, 0.046)):
        m.box((w, 0.017, 0.002), (0.004 * (i - 1), 1.895 - i * 0.034, radius(1.86) + 0.0172), None, 0, colour="#26364a", surf=PAINT, rough=0.3)


def broken_(m, level):
    """Snapped at the height of a man. The top hangs on by a few splinters, with its arm in the grass."""
    rng = np.random.default_rng(11)
    sides = (11, 6, 4)[level]
    snap = 1.72
    trunk(m, (0, -0.7, 0), (0.02, snap, 0.01), radius(-0.7), radius(snap), sides, 4, caps=False, colour=GREY, tint=wood)
    pale = {"colour": "#b9a17c", "surf": TIMBER, "rough": 0.95}
    r = radius(snap)
    for i in range((16, 6, 3)[level]):
        a = i * 2.4 + rng.uniform(-0.3, 0.3)
        d = r * math.sqrt(rng.uniform(0.02, 0.92))
        h = rng.uniform(0.10, 0.44)
        w = 0.030 if level == 0 else 0.055
        at = vec(0.02 + d * math.cos(a), snap - 0.03, 0.01 + d * math.sin(a))
        m.lathe([(w, 0), (w * 0.6, h * 0.6), (0, h)], at, rot(x=rng.uniform(-9, 9), z=rng.uniform(-9, 9)), 4, **pale, smooth=1)
    m.lathe([(r, snap - 0.02), (0, snap + 0.03)], (0.02, 0, 0.01), None, sides, **pale)
    # The rest: from the stump down to the ground, along x, turned so that the arm stands half upright.
    long = TALL - snap - 0.12
    down = math.degrees(math.asin((snap - 0.16) / long))
    lie = rot(y=14) @ rot(z=-90 - down) @ rot(y=38)
    with m.put(0.16, snap - 0.02, 0.05, r=lie), m.put(0, -snap - 0.12, 0):
        trunk(m, (0, snap + 0.12, 0), (0.012, TALL, 0.006), radius(snap), radius(TALL), sides, 5, caps=False, colour=GREY, tint=lambda p: np.full(len(p), 0.94))
        rt = radius(TALL)
        m.lathe([(rt + 0.012, TALL - 0.05), (rt + 0.014, TALL), (0, TALL + 0.055)] if level < 2 else [(rt, TALL), (0, TALL + 0.04)], (0.012, 0, 0.006), None, sides, colour=ZINC, surf=METAL, rough=0.5, metal=0.7, smooth=25)
        arm(m, level, True)
        if level == 0:
            for i in range(9):
                a, h = i * 2.1, rng.uniform(0.08, 0.34)
                d = radius(snap) * math.sqrt(rng.uniform(0.05, 0.9))
                m.lathe([(0.028, 0), (0.015, h * 0.6), (0, h)], (d * math.cos(a), snap + 0.14, d * math.sin(a)), rot(x=180 + rng.uniform(-8, 8), z=rng.uniform(-8, 8)), 4, **pale, smooth=1)


def build():
    m = Model()
    m.apart = True
    for name, make in {"pole": pole_, "pole-broken": broken_}.items():
        for n, level in enumerate(LEVELS):
            m.node(f"{name}-{level}")
            make(m, n)
    return m
