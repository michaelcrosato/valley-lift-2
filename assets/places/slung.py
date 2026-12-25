"""What hangs on a line under a helicopter, and the ring at the other end of the line. Each load stands on 0. Where its line
is made fast, how big it is and what it weighs is in the LOADS of the feature that has it."""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 0.9
GROUND = 0.0

# The reel: how high its axle is, how big its cheeks are, and where the line is made fast. Also in src/features/wire/reel.ts.
AXLE, CHEEK, EYE = 0.68, 0.54, 1.47
HALF = 0.27  # from the middle to the inside of a cheek
SIDE = 0.40  # and to the frame
COPPER = "#b4683a"
FRAME = {"colour": "#5b6242", "surf": WORN, "rough": 0.55, "metal": 0.15}


def bar(m, a, b, wide, thick, **k):
    """A flat bar from a to b, its thin side along x."""
    a, b = vec(*a), vec(*b)
    d = b - a
    m.box((thick, float(np.linalg.norm(d)), wide), (a + b) / 2, rot(x=math.degrees(math.atan2(d[2], d[1]))), 0.003, **k)


def bolt(m, at, side, r=0.016, **k):
    k = {"colour": IRONGREY, "surf": METAL, "metal": 0.7, "rough": 0.5, **k}
    m.lathe([(r, 0), (r, 0.010), (r * 0.6, 0.014), (0, 0.014)], at, rot(z=-90 * side), 6, **k)


def stand(m):
    """The frame that holds the axle, stands on two runners, and has an eye at the top."""
    rng = np.random.default_rng(101)
    for s in (-1, 1):
        x = s * SIDE
        # Runners off an old sledge, turned up at their ends.
        m.box((0.11, 0.085, 1.10), (x, 0.0425, 0), None, 0.008, colour=shades(rng, OLDWOOD, 0.08), surf=PLANKS, rough=0.9, along=2, tint=grime(0.0, 0.3, 0.45, 0.15, 5 + s))
        for e in (-1, 1):
            m.box((0.11, 0.085, 0.16), (x, 0.062, e * 0.605), rot(x=-e * 17), 0.008, colour=shades(rng, OLDWOOD, 0.08), surf=PLANKS, rough=0.9, along=2)
        for e in (-1, 1):
            bar(m, (x, 0.08, e * 0.50), (x, EYE - 0.12, e * 0.03), 0.055, 0.010, **FRAME)
            bar(m, (x - s * 0.022, 0.09, e * 0.50), (x - s * 0.022, EYE - 0.13, e * 0.045), 0.010, 0.044, **FRAME)
            m.box((0.09, 0.012, 0.13), (x, 0.091, e * 0.50), None, 0.003, **FRAME)
            bolt(m, (x, 0.097, e * 0.545), 0, 0.013)
        m.box((0.012, EYE - 0.18, 0.075), (x + s * 0.004, 0.085 + (EYE - 0.18) / 2, 0), None, 0.003, **FRAME)
        m.box((0.010, 0.05, 0.74), (x + s * 0.004, 0.36, 0), None, 0.003, **FRAME)
        # The bearing, black with grease.
        m.lathe([(0.085, 0), (0.085, 0.034), (0.062, 0.048), (0.040, 0.048), (0.040, 0.075), (0, 0.075)], (x + s * 0.008, AXLE, 0), rot(z=-90 * s), 16, colour="#2b2a26", surf=METAL, metal=0.5, rough=0.4)
        for a in range(4):
            t = math.radians(45 + 90 * a)
            bolt(m, (x + s * 0.040, AXLE + 0.068 * math.sin(t), 0.068 * math.cos(t)), s, 0.010)
    for e in (-1, 1):
        m.box((2 * SIDE + 0.10, 0.075, 0.095), (0, 0.128, e * 0.47), None, 0.007, colour=shades(rng, OLDWOOD, 0.1), surf=PLANKS, rough=0.9, along=0, tint=grime(0.0, 0.4, 0.4, 0.15, 11 + e))
    # Across the top, with the eye the line is made fast in.
    m.tube([(-SIDE - 0.05, EYE - 0.12, 0), (SIDE + 0.05, EYE - 0.12, 0)], 0.030, 12, **FRAME)
    for s in (-1, 1):
        m.box((0.03, 0.12, 0.13), (s * SIDE, EYE - 0.12, 0), None, 0.006, **FRAME)
    m.slab([(-0.09, -0.02), (0.09, -0.02), (0.045, 0.10), (0.02, 0.125), (-0.02, 0.125), (-0.045, 0.10)], 0.022, (0, EYE - 0.105, 0), None, 0.004, **{**FRAME, "colour": "#4a5038"})
    a = np.linspace(math.radians(-55), math.radians(235), 15)
    m.tube([(0, EYE + 0.022 + 0.052 * math.sin(t), 0.040 * math.cos(t)) for t in a], 0.011, 8, colour=STEEL, surf=METAL, metal=0.8, rough=0.35)
    m.tube([(0, EYE - 0.020, -0.062), (0, EYE - 0.020, 0.062)], 0.012, 8, colour=STEEL, surf=METAL, metal=0.8, rough=0.4)
    # Whose it was before it changed hands: a white shield on a tin plate.
    m.box((0.012, 0.21, 0.19), (SIDE + 0.022, 0.36, 0.0), None, 0.003, **{**FRAME, "colour": "#666d4a"})
    shield = [(-0.062, 0.075), (0.062, 0.075), (0.062, 0.0), (0.045, -0.045), (0, -0.082), (-0.045, -0.045), (-0.062, 0.0)]
    m.slab(shield, 0.003, (SIDE + 0.030, 0.36, 0), rot(y=90), 0, colour="#dcd6c2", surf=WORN, rough=0.7)
    m.slab([(x * 0.62, y * 0.62) for x, y in shield], 0.003, (SIDE + 0.0315, 0.36, 0), rot(y=90), 0, colour="#666d4a", surf=WORN, rough=0.6)


def cheek(m, s, rng):
    """One wooden side of the drum: six boards cut round, two across them, and an iron plate with the axle in it."""
    x, thick, n = s * (HALF + 0.018), 0.036, 6
    for i in range(n):
        lo, hi = -CHEEK + 2 * CHEEK * i / n + 0.002, -CHEEK + 2 * CHEEK * (i + 1) / n - 0.002
        z = np.linspace(lo, hi, 7)
        y = np.sqrt(np.maximum(CHEEK**2 - z**2, 0.0))
        outline = [(a, -b) for a, b in zip(z, y)] + [(a, b) for a, b in zip(z[::-1], y[::-1])]
        m.slab(outline, thick, (x, AXLE, 0), rot(y=90), 0.004, colour=shades(rng, "#a98c60", 0.13), surf=PLANKS, rough=0.88, along=1)
    for e in (-1, 1):
        m.box((0.028, 0.115, 0.92), (x + s * 0.031, AXLE + e * 0.235, 0), None, 0.005, colour=shades(rng, "#9c8058", 0.08), surf=PLANKS, rough=0.88, along=2)
        for z in np.linspace(-0.38, 0.38, 5):
            bolt(m, (x + s * 0.045, AXLE + e * 0.235, z), s, 0.011)
    m.lathe([(0.115, 0), (0.115, 0.012), (0.05, 0.014), (0.05, 0.05), (0, 0.05)], (x + s * 0.018, AXLE, 0), rot(z=-90 * s), 14, colour="#3a3a36", surf=METAL, metal=0.6, rough=0.55)


def drum_(m):
    """What turns: two cheeks and the wire wound between them, fresh from the works and not yet brown."""
    rng = np.random.default_rng(102)
    for s in (-1, 1):
        cheek(m, s, rng)
    turns, deep = 27, 0.435
    step = 2 * (HALF - 0.004) / turns
    profile = [(0.10, -HALF + 0.004)]
    for i in range(turns):
        at = -HALF + 0.004 + step * i
        out = deep - 0.010 * float(rng.uniform())
        profile += [(out - 0.007, at + 0.05 * step), (out, at + 0.5 * step), (out - 0.007, at + 0.95 * step)]
    profile.append((0.10, HALF - 0.004))

    def wound(v):
        # Brighter where it was rubbed on the way, darker between.
        a = np.arctan2(v[:, 2], v[:, 1] - AXLE)
        k = 0.9 + 0.22 * noise3(np.column_stack([v[:, 0] * 40, a * 2.2, 0 * a]), 103)
        return np.column_stack([k, k * 0.98, k * 0.95])

    m.lathe(profile, (0, AXLE, 0), rot(z=-90), 40, colour=COPPER, surf=METAL, metal=0.85, rough=0.36, smooth=80, tint=wound, least=0.45)
    # Its end is tucked under a nail.
    m.tube([(HALF - 0.05, AXLE + 0.30, -0.31), (HALF - 0.02, AXLE + 0.38, -0.27), (HALF + 0.040, AXLE + 0.41, -0.22), (HALF + 0.046, AXLE + 0.36, -0.16)], 0.0045, 6, colour=COPPER, surf=METAL, metal=0.85, rough=0.35)


def ring(m):
    """The upper end of the line: a ring for the hook, a swivel, and the eye of the rope. The ring hangs in 0."""
    steel = {"colour": STEEL, "surf": METAL, "metal": 0.8, "rough": 0.35}
    a = np.linspace(0, 2 * math.pi, 21)
    m.tube([(0.062 * math.cos(t), -0.062 + 0.062 * math.sin(t), 0) for t in a], 0.013, 9, caps=False, **steel)
    m.lathe([(0.0, -0.20), (0.026, -0.20), (0.030, -0.17), (0.030, -0.145), (0.018, -0.13), (0.018, -0.115), (0, -0.115)], (0, 0, 0), None, 12, **{**steel, "colour": "#6d706c"})
    b = np.linspace(math.radians(100), math.radians(440), 17)
    m.tube([(0, -0.245 + 0.045 * math.sin(t), 0.032 * math.cos(t)) for t in b], 0.012, 8, caps=False, colour="#b9a271", surf=SACK, rough=0.95)
    m.lathe([(0.013, -0.42), (0.019, -0.40), (0.020, -0.31), (0.015, -0.29)], (0, 0, 0), None, 9, colour="#4b3a28", surf=SACK, rough=0.95)


def build():
    m = Model()
    m.apart = True
    m.node("reel")
    stand(m)
    m.node("reel-drum", (0, AXLE, 0), "reel")
    drum_(m)
    m.node("ring")
    ring(m)
    return m
