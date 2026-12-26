"""The telegraph beside the valley road: a pole with an arm for four wires, one that has snapped, and what somebody makes of
that with an axe, a rope and a young spruce.

Each comes three times: close up, further off, and as a shape you can only just make out. The arm lies along x and the
wires leave along z. Where they are tied, PINS and PIN_HEIGHT, is also written in src/world/line.ts. A mended pole is three
parts, the stump, the spruce and the ropes, because one can watch the spruce go up. The strip of cloth is tied on when a pole
is done.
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
PALE = {"colour": "#b9a17c", "surf": TIMBER, "rough": 0.95}
PEELED = "#cbb188"
SNAP = 1.72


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


def arm(m, level, broken=False):
    """The cross-arm with its braces and what sits on it."""
    b = 0.008 if level == 0 else 0
    m.box((1.92, 0.105, 0.085), (0, 6.80, FRONT), None, b, colour=GREY, surf=TIMBER, rough=0.9)
    for i, x in enumerate(PINS):
        if level == 2:
            m.box((0.10, 0.17, 0.10), (x, PIN_HEIGHT - 0.04, FRONT), None, 0, colour=CHINA, surf=PAINT, rough=0.3)
        else:
            insulator(m, (x, PIN_HEIGHT, FRONT), (12, 6)[level], not (broken and i in (1, 3)), few=level == 1)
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
    snap, pale = SNAP, PALE
    trunk(m, (0, -0.7, 0), (0.02, snap, 0.01), radius(-0.7), radius(snap), sides, 4, caps=False, colour=GREY, tint=wood)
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


def stump_(m, level):
    """What was left standing, sawn off clean."""
    sides = (11, 6, 4)[level]
    top = SNAP - 0.16
    trunk(m, (0, -0.7, 0), (0.02, top, 0.01), radius(-0.7), radius(top), sides, 4, caps=False, colour=GREY, tint=wood)
    m.lathe([(radius(top), top - 0.005), (radius(top) * 0.93, top + 0.008), (0, top + 0.012)], (0.02, 0, 0.01), rot(z=4), sides, **PALE)


# Where the middle of the spruce is at its foot and at its top.
FOOT, TOP = (-0.015, -0.12, -0.262), (0.012, TALL - 0.08, 0.0)
ROPE = {"colour": "#b9a271", "surf": SACK, "rough": 0.95}


def beside(y):
    """The middle of the spruce at a height, and how thick it is there."""
    foot, top = vec(*FOOT), vec(*TOP)
    t = (y - foot[1]) / (top[1] - foot[1])
    return foot + (top - foot) * t, 0.118 + (0.062 - 0.118) * t


def spruce_(m, level):
    """A young spruce with its bark off, tied to the stump behind it. Its arm is a fence rail, with the two insulators from
    the middle of the old one."""
    rng = np.random.default_rng(29)
    sides = (11, 6, 4)[level]
    fat = (1.0, 1.0, 1.3)[level]
    foot, top = vec(*FOOT), vec(*TOP)

    def bare(p):
        """Pale where the bark came off, brown where it stuck, and wet at the foot."""
        y = p[:, 1]
        n = noise3(np.column_stack([p[:, 0] * 9, y * 1.6, p[:, 2] * 9]), 31)
        k = (1 - 0.34 * smooth(0.60, 0.74, n)) * (1 - 0.30 * smooth(0.5, 0.0, y))
        return np.column_stack([k, k * (0.985 - 0.03 * n), k * (0.96 - 0.10 * n)])

    trunk(m, foot, top, 0.118 * fat, 0.062 * fat, sides, 8, caps=False, colour=PEELED, tint=bare)
    m.lathe([(0.062 * fat, -0.004), (0.034 * fat, 0.035), (0, 0.045)], top, None, sides, **{**PALE, "colour": "#d6bd92"})
    # The arm, square to it, let in a finger deep.
    b = 0.007 if level == 0 else 0
    m.box((1.24, 0.088, 0.072), (0, 6.80, FRONT - 0.008), rot(z=1.2), b, colour="#a5947a", surf=TIMBER, rough=0.92)
    for x in PINS[1:3]:
        if level == 2:
            m.box((0.10, 0.17, 0.10), (x, PIN_HEIGHT - 0.04, FRONT), None, 0, colour=CHINA, surf=PAINT, rough=0.3)
        else:
            insulator(m, (x, PIN_HEIGHT, FRONT), (12, 6)[level], True, few=level == 1)
    if level == 2:
        return
    # Where the branches were.
    if level == 0:
        for i in range(22):
            y = 1.0 + 6.0 * (i + rng.uniform(0, 0.6)) / 22
            a = i * 2.4
            c, r = beside(y)
            at = c + vec((r - 0.012) * math.cos(a), 0, (r - 0.012) * math.sin(a))
            m.lathe([(0.017, 0), (0.014, 0.022), (0, 0.028)], at, rot(y=-math.degrees(a)) @ rot(z=-78), 5, colour="#7d5f3e", surf=TIMBER, rough=0.95)
    if level:
        return
    # Rope round the arm, crosswise.
    for s in (-1, 1):
        ring = []
        for t in np.linspace(0, 2 * math.pi, 15):
            u, v = math.cos(t), math.sin(t)
            ring.append((s * 0.074 * u, 6.80 + 0.066 * u, 0.045 + 0.125 * v))
        m.tube(ring, 0.012, 5, caps=False, **ROPE, least=0.6)
        m.tube([(x, y + 0.02, z) for x, y, z in ring], 0.012, 5, caps=False, **ROPE, least=0.6)
    iron = {"colour": RUSTY, "surf": WORN, "rough": 0.75, "metal": 0.6}
    # A stay of old wire from the top to a peg, on the side where nothing pulls.
    for x in PINS[1:3]:
        a = np.linspace(0, 2 * math.pi, 9)
        m.tube([(x + 0.034 * math.cos(t), PIN_HEIGHT + 0.004 * math.sin(2 * t), FRONT + 0.034 * math.sin(t)) for t in a], 0.0032, 4, caps=False, colour="#b4683a", surf=PAINT, rough=0.35, metal=0.6)
    m.box((0.05, 0.05, 0.004), (0.0, 1.62, 0.151), rot(z=8), 0, **iron)


def ropes_(m, level):
    """Rope round the spruce and the stump, twice, pulled tight between them with a stick."""
    for y, turns in ((0.42, 5), (1.22, 6)):
        c, r = beside(y)
        front, back = 0.01 + radius(y) + 0.011, c[2] - r - 0.011
        wide = max(radius(y), r) + 0.012
        for i in range(turns if level == 0 else 1):
            h = y + (i - turns / 2) * 0.026 if level == 0 else y
            ring = []
            for t in np.linspace(0, 2 * math.pi, 19 if level == 0 else 9):
                u = math.sin(t)
                z = front * u if u > 0 else -back * u
                # In between it runs straight from one to the other.
                x = math.copysign(min(1.0, abs(math.cos(t)) * 1.45), math.cos(t)) * wide
                ring.append((x + 0.008, h + 0.008 * math.sin(t * 2 + i), z))
            m.tube(ring, 0.0125 if level == 0 else 0.062, 5 if level == 0 else 4, caps=False, squash=1.0, **ROPE, least=0.6)
        if level == 0:
            m.tube([(wide + 0.03, y - 0.16, -0.12), (wide + 0.042, y + 0.02, -0.125), (wide + 0.03, y + 0.19, -0.118)], [0.013, 0.014, 0.012], 6, colour="#8a7350", surf=TIMBER, rough=0.95)


def strip(m):
    """A strip of somebody's red curtain with its hem still on, tied on by one end. It flies towards -z from there."""
    long, wide = 1.15, 0.21
    rows = np.linspace(0.0, 1, 15)
    p = [[(0, wide * (t - 0.5) * (0.35 + 0.65 * min(1.0, u * 6)) - 0.02 * u, -long * u - 0.05 * u * u * t) for u in rows] for t in np.linspace(0, 1, 5)]
    m.grid(p, both=True, colour="#a8332a", flag="wave", surf=CLOTH, rough=0.95, least=0.85, tint=lambda v: 0.80 + 0.36 * noise3(v * 7.0, 41))
    hem = [[(0.004 * s, wide * 0.5 - 0.012 - 0.02 * u + 0.022 * (t - 0.5), -long * u - 0.05 * u * u) for u in rows[2:]] for t in (0, 1) for s in (1,)]
    m.grid(hem, both=True, colour="#8e1b15", flag="wave", surf=CLOTH, rough=0.95, least=0.85)
    m.ball((0.026, 0.030, 0.028), (0, 0, 0), None, 5, 8, colour="#9c2019", surf=CLOTH, rough=0.95, least=0.8)


def strip_far(m):
    """The same as a scrap of colour, a little larger, so that it is there from the air."""
    p = [[(0, 0.18 * (t - 0.5) * 2, -1.25 * u) for u in np.linspace(0, 1, 5)] for t in (0, 1)]
    m.grid(p, both=True, colour="#a8332a", flag="wave", surf=CLOTH, rough=0.95, least=0.9)


def build():
    m = Model()
    m.apart = True
    for name, make in {"pole": pole_, "pole-broken": broken_, "stump": stump_, "spruce": spruce_}.items():
        for n, level in enumerate(LEVELS):
            m.node(f"{name}-{level}")
            make(m, n)
    for n in (0, 1):
        m.node(f"ropes-{LEVELS[n]}")
        ropes_(m, n)
    m.node("strip-near")
    strip(m)
    m.node("strip-far")
    strip_far(m)
    return m
