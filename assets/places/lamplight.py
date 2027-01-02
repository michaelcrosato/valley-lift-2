"""The street lamps of Sorrel, which have been dark for four years, and the lanterns round its landing field. Each kind is in
three parts, because there are many of each: what is made of iron, its glass while it is dark, and its glass while it burns."""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 1.0
GROUND = 0.0

IRON_ = {"colour": "#34372f", "surf": WORN, "rough": 0.55, "metal": 0.25}
# The head of a street lamp: from where to where its panes go, and half its width at either end. Its flame, and that of a
# lantern on a stake, are also in src/features/lamps/posts.ts.
HEAD = {"low": 2.86, "high": 3.27, "small": 0.112, "wide": 0.185}
FLAME = 3.03
STAKE = 0.60


def frame(m, a, b, thick, **k):
    """A thin square bar from a to b."""
    a, b = vec(*a), vec(*b)
    m.tube([a, b], thick / math.sqrt(2), 4, smooth=20, **{**IRON_, **k})


def fluted(m, rows, count, deep, **k):
    """A column with hollows that run up it, from (radius, height) to (radius, height). They end short of both ends."""
    rows = np.array(rows)
    low, high = rows[0][1], rows[-1][1]
    heights = [low, low + 0.016, low + 0.042, (low + high) / 2, high - 0.034, high - 0.012, high]
    ends = [0, 0.25, 1, 1, 1, 0.3, 0]
    turns = np.linspace(0, 2 * math.pi, count * 4 + 1)
    hollow = np.abs(np.sin(turns * count / 2))
    sheet = []
    for y, end in zip(heights, ends):
        r = np.interp(y, rows[:, 1], rows[:, 0]) - deep * end * hollow
        sheet.append(np.stack([r * np.sin(turns), np.full(len(turns), y), r * np.cos(turns)], axis=1))
    m.grid(sheet, smooth=46, **k)


def post(m, lame=False):
    """Cast iron, with a bar for a ladder below the head, as they stood in every town once."""
    rng = np.random.default_rng(561)
    m.box((0.46, 0.13, 0.46), (0, 0.045, 0), rot(y=3), 0.02, colour="#8d8878", surf=CONCRETE, rough=0.9, tint=grime(0, 0.12, 0.35, 0.12, 562))
    rust = lambda v: np.clip(1 - 0.40 * smooth(0.55, 0.85, noise3(v * [6, 2.5, 6], 563))[:, None] * vec(0.15, 0.9, 1.3), 0, 1) * (0.90 + 0.22 * noise3(v * 11, 564))[:, None]
    look = {**IRON_, "tint": rust}
    m.lathe([(0.160, 0.10), (0.160, 0.155), (0.148, 0.175), (0.124, 0.205)], (0, 0, 0), rot(y=22.5), 8, smooth=30, **look)
    fluted(m, [(0.126, 0.205), (0.114, 0.42), (0.106, 0.62)], 12, 0.013, **look)
    m.lathe([(0.100, 0.612), (0.116, 0.626), (0.122, 0.640), (0.118, 0.656), (0.126, 0.672), (0.120, 0.695), (0.082, 0.740), (0.060, 0.775)], (0, 0, 0), None, 16, smooth=40, **look)
    m.lathe([(0.055, 0.77), (0.066, 0.79), (0.066, 0.815), (0.052, 0.835), (0.0485, 1.30), (0.0445, 1.86), (0.058, 1.875), (0.061, 1.900), (0.058, 1.925), (0.0440, 1.940), (0.0390, 2.50), (0.052, 2.515), (0.056, 2.545), (0.050, 2.575), (0.036, 2.600), (0.032, 2.70)], (0, 0, 0), None, 12, smooth=35, **look)
    # Something to lean the ladder on, a little bent.
    m.tube([(-0.335, 2.532, 0.004), (0, 2.545, 0), (0.335, 2.556, 0.010)], 0.0135, 8, **look)
    for s in (-1, 1):
        m.ball(0.024, (s * 0.345, 2.545 + 0.012 * s, 0.007), None, 6, 8, **look)
    if lame:
        return
    small, wide, low, high = HEAD["small"], HEAD["wide"], HEAD["low"], HEAD["high"]
    corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for x, z in corners:
        # Four arms that open like the stalk of a flower, and carry the head.
        m.tube([(0.018 * x, 2.62, 0.018 * z), (0.030 * x, 2.70, 0.030 * z), (0.070 * x, 2.77, 0.070 * z), (small * x, low, small * z)], [0.012, 0.0115, 0.010, 0.009], 6, **look)
        frame(m, (small * x, low, small * z), (wide * x, high, wide * z), 0.017, tint=rust)
    for (x, z), (p, q) in zip(corners, corners[1:] + corners[:1]):
        frame(m, (small * x, low, small * z), (small * p, low, small * q), 0.020, tint=rust)
        frame(m, (wide * x, high, wide * z), (wide * p, high, wide * q), 0.022, tint=rust)
    # The roof: tin, with a chimney for the smoke.
    eave = wide + 0.032
    slope = [(0.060, high + 0.150), (eave * 0.62, high + 0.070), (eave, high + 0.004)]
    for (x, z), (p, q) in zip(corners, corners[1:] + corners[:1]):
        for (r0, y0), (r1, y1) in zip(slope, slope[1:]):
            m.add([(r0 * x, y0, r0 * z), (r0 * p, y0, r0 * q), (r1 * p, y1, r1 * q), (r1 * x, y1, r1 * z)], [(0, 1, 2, 3)], smooth=20, **look)
        m.add([(eave * x, high + 0.004, eave * z), (eave * p, high + 0.004, eave * q), (0.05 * p, high + 0.055, 0.05 * q), (0.05 * x, high + 0.055, 0.05 * z)], [(0, 1, 2, 3)], **{**look, "colour": "#1d1c19"})
    m.lathe([(0.062, high + 0.135), (0.050, high + 0.160), (0.050, high + 0.195), (0.078, high + 0.205), (0.070, high + 0.225), (0.026, high + 0.265), (0.014, high + 0.285), (0.021, high + 0.305), (0.012, high + 0.325), (0, high + 0.345)], (0, 0, 0), None, 10, smooth=40, **look)
    # The font the oil goes into, and the burner on it.
    m.lathe([(0.0, low - 0.004), (0.050, low - 0.002), (0.058, low + 0.030), (0.040, low + 0.060), (0.020, low + 0.070), (0.020, low + 0.100), (0.014, low + 0.108), (0, low + 0.108)], (0, 0, 0), None, 12, colour="#8f7440", surf=METAL, metal=0.8, rough=0.45)


def lame(m):
    """One that will not be lit again: something heavy has backed into it."""
    post(m, True)
    for ch in m.nodes[m.at]["chunks"][1:]:
        v = ch["v"]
        up = v[:, 1]
        bend = np.radians(23) * smooth(0.55, 1.05, up)
        out = v.copy()
        h = np.maximum(up - 0.80, 0)
        out[:, 0] = v[:, 0] * np.cos(bend) + h * np.sin(bend)
        out[:, 1] = np.where(up > 0.80, 0.80 + h * np.cos(bend) - v[:, 0] * np.sin(bend), up)
        out[:, 2] = v[:, 2] + 0.10 * smooth(1.2, 2.7, up) ** 2
        ch["v"] = out


def panes(m, lit):
    """Four panes, narrower below. Dark, they are sooty, and one sees little of what is behind."""
    small, wide, low, high = HEAD["small"] - 0.006, HEAD["wide"] - 0.006, HEAD["low"] + 0.008, HEAD["high"] - 0.006
    corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for i, ((x, z), (p, q)) in enumerate(zip(corners, corners[1:] + corners[:1])):
        rows, columns = (np.linspace(0, 1, 11), np.linspace(0, 1, 11)) if lit else (np.linspace(0, 1, 5), np.linspace(0, 1, 5))
        r = [small + (wide - small) * t for t in rows]
        sheet = [[(k * (x + (p - x) * u), low + (high - low) * t, k * (z + (q - z) * u)) for u in columns] for t, k in zip(rows, r)]
        if lit:

            def shine(v):
                # Most of it right in front of the flame, and soot at the top.
                d = np.hypot(np.minimum(np.abs(v[:, 0]), np.abs(v[:, 2])), 0.8 * (v[:, 1] - FLAME - 0.02))
                k = 0.30 + 1.25 * np.exp(-((d / 0.062) ** 2))
                return (k * (1 - 0.35 * smooth(high - 0.12, high, v[:, 1])))[:, None] * vec(1.0, 0.94, 0.84)

            m.grid(sheet, flip=True, colour="#ffb45c", surf=PAINT, flag="glow", tint=shine, least=1.0)
        else:
            soot = lambda v: (0.55 + 0.75 * noise3(v * 9, 566 + i))[:, None] * np.ones(3)
            m.grid(sheet, flip=True, colour="#3b3d38", surf=PAINT, rough=0.13, tint=soot, least=0.8)


def flame(m, at, size):
    """A flat wick flame: pale at its heart."""
    rows = [(0.0, 0.20), (0.18, 0.72), (0.40, 1.0), (0.64, 0.74), (0.84, 0.34), (1.0, 0.0)]
    m.lathe([(0.021 * size * w, at[1] + 0.105 * size * t) for t, w in rows], (at[0], 0, at[2]), None, 8, colour="#fff0cf", surf=PAINT, flag="glow", least=1.0, tint=lambda v: 2.4 * np.ones(len(v)))


def stake(m):
    """A storm lantern on a stake, low enough that a rotor does not mind it. Tilda reaches it without a stool."""
    rng = np.random.default_rng(571)
    wood = {"colour": shades(rng, "#7d6c55", 0.1), "surf": TIMBER, "rough": 0.9}
    m.box((0.058, STAKE + 0.10, 0.050), (0, STAKE / 2 - 0.055, 0), rot(z=1.5), 0.006, along=1, **wood)
    m.box((0.215, 0.026, 0.215), (0, STAKE - 0.012, 0), rot(y=8), 0.004, along=0, **{**wood, "colour": "#8a7961"})
    for s in (-1, 1):
        m.box((0.022, 0.17, 0.030), (s * 0.062, STAKE - 0.095, 0), rot(z=-s * 38), 0.003, along=1, **wood)
    tin = {"colour": "#4a5444", "surf": WORN, "rough": 0.5, "metal": 0.2}
    y = STAKE
    m.lathe([(0.0, y + 0.0), (0.088, y + 0.001), (0.092, y + 0.050), (0.062, y + 0.072), (0.030, y + 0.080), (0, y + 0.082)], (0, 0, 0), None, 14, **tin)
    m.lathe([(0.066, y + 0.206), (0.050, y + 0.242), (0.036, y + 0.262), (0.040, y + 0.272), (0.022, y + 0.288), (0, y + 0.292)], (0, 0, 0), None, 14, **tin)
    m.lathe([(0.040, y + 0.2065), (0.066, y + 0.2060)], (0, 0, 0), None, 14, **{**tin, "colour": "#23241f"})
    for s in (-1, 1):
        m.tube([(s * 0.080, y + 0.050, 0), (s * 0.084, y + 0.150, 0), (s * 0.050, y + 0.236, 0)], 0.0062, 6, colour="#4a5444", surf=METAL, metal=0.5)
    m.tube([(-0.062, y + 0.236, 0), (-0.050, y + 0.330, 0.014), (0, y + 0.362, 0.018), (0.050, y + 0.330, 0.014), (0.062, y + 0.236, 0)], 0.0038, 5, caps=False, colour="#5d6058", surf=METAL, metal=0.6)
    # Twine, because it is windy out here.
    for q in (0.030, 0.042):
        m.lathe([(0.0945, y + q - 0.004), (0.0965, y + q), (0.0945, y + q + 0.004)], (0, 0, 0), None, 14, colour="#a08c62", surf=SACK, rough=0.95)


def chimney(m, lit):
    """Its glass."""
    y = STAKE
    profile = [(0.046, y + 0.070), (0.058, y + 0.095), (0.064, y + 0.130), (0.058, y + 0.170), (0.047, y + 0.210)]
    if lit:

        def shine(v):
            k = 0.42 + 0.9 * np.exp(-(((v[:, 1] - y - 0.125) / 0.040) ** 2))
            return k[:, None] * vec(1.0, 0.93, 0.80)

        m.lathe(profile, (0, 0, 0), None, 14, colour="#ffb45c", surf=PAINT, flag="glow", tint=shine, least=1.0)
    else:
        m.lathe(profile, (0, 0, 0), None, 14, colour="#50524b", surf=PAINT, rough=0.10, least=0.8, tint=lambda v: 0.7 + 0.5 * noise3(v * 14, 572))


def build():
    m = Model()
    m.apart = True
    m.node("post")
    post(m)
    m.node("post-lame")
    lame(m)
    m.node("head-dark")
    panes(m, False)
    m.node("head-lit")
    panes(m, True)
    m.node("stake")
    stake(m)
    m.node("glass-dark")
    chimney(m, False)
    m.node("glass-lit")
    chimney(m, True)
    return m
