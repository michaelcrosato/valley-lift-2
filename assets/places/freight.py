"""What gets carried. Each stands on 0 and is about as big as two people can lift."""

import math

import bakery
import numpy as np
from furniture import folded, seats
from parts import *  # noqa: F403
from solid import Model
from wares import box_of_wares, cheese_board, spoon_box, tin_crate

REACH = 0.8


def straps(m, w, h, l, colour="#3c4030", at=(-0.26, 0.26)):
    for x in at:
        x *= w
        m.box((0.045, 0.006, l + 0.012), (x, h + 0.003, 0), None, 0, colour=colour, surf=CLOTH, rough=0.9)
        for s in (-1, 1):
            m.box((0.045, h - 0.05, 0.006), (x, h / 2 + 0.025, s * (l / 2 + 0.003)), None, 0, colour=colour, surf=CLOTH, rough=0.9)
        m.box((0.06, 0.05, 0.02), (x, h * 0.62, -l / 2 - 0.012), None, 0.004, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)


def cart(m):
    """A flat hand cart, pushed from the +z end. Its deck is level with the Heron's cabin floor."""
    m.node("cart")
    top = 0.80
    rng = np.random.default_rng(2)
    for i in range(7):
        m.box((0.136, 0.034, 1.28), (-0.42 + i * 0.14, top - 0.017, 0), None, 0.004, colour=shades(rng, "#a08a64", 0.1), surf=PLANKS, rough=0.85, tint=grime(0.5, 0.9, 0.3, 0.15, i))
    frame = {"colour": "#5d6440", "surf": WORN, "rough": 0.55, "metal": 0.1}
    for s in (-1, 1):
        m.box((0.05, 0.07, 1.30), (s * 0.44, top - 0.07, 0), None, 0.006, **frame)
        for z in (-0.45, 0.45):
            m.box((0.05, 0.50, 0.06), (s * 0.37, 0.43, z), None, 0.006, **frame)
        m.tube([(s * 0.40, top - 0.06, 0.62), (s * 0.44, 0.98, 0.70), (s * 0.45, 1.05, 0.735)], 0.019, 7, **frame)
        m.tube([(s * 0.37, 0.24, -0.44), (s * 0.37, top - 0.1, 0.40)], 0.014, 6, **frame)
    m.tube([(-0.47, 1.05, 0.735), (0.47, 1.05, 0.735)], 0.021, 8, colour="#2a2b27", surf=RUBBER, rough=0.8)
    for z in (-0.64, 0.64):
        m.box((0.93, 0.07, 0.05), (0, top - 0.07, z), None, 0.006, **frame)
    for name, z in (("axle-front", -0.45), ("axle-rear", 0.45)):
        m.node(name, (0, 0.20, z), "cart")
        m.tube([(-0.44, 0.20, z), (0.44, 0.20, z)], 0.016, 7, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)
        for s in (-1, 1):
            wheel(m, (s * 0.46, 0.20, z), s, 0.20, 0.075, "#8a3a26")


def radio(m):
    """What Dagny builds when she has a week: a set in a wooden box, small enough for somebody's knees. Front to -z."""
    w, h, l = 0.46, 0.33, 0.25
    wood = {"colour": "#8a5f38", "surf": PLANKS, "rough": 0.55, "along": 0}
    m.box((w, 0.022, l), (0, 0.011, 0), None, 0.004, **wood)
    m.box((w, 0.022, l), (0, h - 0.011, 0), None, 0.006, **wood)
    for s in (-1, 1):
        m.box((0.022, h - 0.03, l), (s * (w / 2 - 0.011), h / 2, 0), None, 0.004, **{**wood, "along": 1})
        # Corners off an old suitcase.
        for y in (0.018, h - 0.018):
            for z in (-1, 1):
                m.box((0.046, 0.04, 0.046), (s * (w / 2 - 0.02), y, z * (l / 2 - 0.02)), None, 0.008, colour="#a98a4a", surf=METAL, metal=0.7, rough=0.45)
    m.box((w - 0.04, h - 0.04, 0.02), (0, h / 2, l / 2 - 0.02), None, 0.002, colour="#3a3630", surf=PAINT, rough=0.7)
    face = -l / 2 + 0.012
    m.box((w - 0.04, h - 0.04, 0.012), (0, h / 2, face), None, 0.002, colour="#4c5a4b", surf=WORN, rough=0.5, metal=0.1)
    # A lit tuning window, a cloth loudspeaker and four knobs that do not match.
    m.box((0.20, 0.066, 0.008), (-0.095, 0.245, face - 0.008), None, 0.003, colour="#c9b98a", surf=METAL, metal=0.5, rough=0.4)
    m.box((0.182, 0.048, 0.006), (-0.095, 0.245, face - 0.013), None, 0, colour="#ffcf83", surf=PAINT, flag="glow")
    for i in range(9):
        m.box((0.0025, 0.016 if i % 4 else 0.028, 0.003), (-0.175 + i * 0.02, 0.252, face - 0.017), None, 0, colour="#2a1c10", surf=PAINT)
    m.box((0.003, 0.044, 0.003), (-0.062, 0.245, face - 0.018), None, 0, colour="#c2301c", surf=PAINT)
    m.lathe([(0.078, 0), (0.078, 0.010), (0.066, 0.012), (0.064, 0.004), (0, 0.004)], (0.118, 0.215, face - 0.004), rot(x=-90), 20, colour="#a89468", surf=CLOTH, rough=0.95)
    for i in range(5):
        m.box((0.005, 0.128 - abs(i - 2) * 0.022, 0.004), (0.118 + (i - 2) * 0.024, 0.215, face - 0.016), None, 0, colour="#33352f", surf=METAL, metal=0.4)
    for x, y, r, c in ((-0.165, 0.125, 0.030, "#1f1e1b"), (-0.075, 0.120, 0.021, "#6b2a1c"), (0.010, 0.120, 0.021, "#1f1e1b"), (0.165, 0.095, 0.026, "#c9bfa5")):
        m.lathe([(r * 1.15, 0), (r, 0.004), (r * 0.92, 0.022), (r * 0.6, 0.026), (0, 0.026)], (x, y, face - 0.004), rot(x=-90), 14, colour=c, surf=PAINT, rough=0.35)
        m.box((0.004, r * 0.8, 0.003), (x + 0.004, y + r * 0.45, face - 0.032), rot(z=-20), 0, colour="#e8e2cf", surf=PAINT)
    for i in range(3):
        m.tube([(-0.02 + i * 0.045, 0.065, face - 0.002), (-0.02 + i * 0.045, 0.070, face - 0.026)], 0.0045, 6, colour=STEEL, surf=METAL, metal=0.8, rough=0.35)
    m.box((0.12, 0.026, 0.003), (-0.12, 0.055, face - 0.008), None, 0, colour="#e6dcc0", surf=PAINT, rough=0.8)
    # The hand microphone hangs on its hook, on a curled cord.
    m.box((0.045, 0.072, 0.032), (w / 2 + 0.022, 0.225, -0.03), rot(z=5), 0.010, colour="#22211e", surf=PAINT, rough=0.5)
    m.lathe([(0.017, 0), (0.016, 0.004), (0, 0.004)], (w / 2 + 0.040, 0.238, -0.03), rot(z=-85), 10, colour="#8b8d8a", surf=METAL, metal=0.6, rough=0.5)
    turns = np.linspace(0, 1, 60)
    m.tube([(w / 2 + 0.020 + 0.012 * math.cos(t * 62) + 0.018 * math.sin(t * math.pi), 0.19 - 0.145 * math.sin(t * math.pi * 0.5) - 0.0 * t, -0.03 + 0.06 * t + 0.012 * math.sin(t * 62)) for t in turns], 0.0035, 5, colour="#191815", surf=RUBBER, rough=0.8)
    # The strap over the top, and a folded aerial.
    m.tube([(-0.15, h - 0.004, 0), (-0.11, h + 0.034, 0), (0, h + 0.046, 0), (0.11, h + 0.034, 0), (0.15, h - 0.004, 0)], 0.012, 7, squash=0.5, colour="#4a3322", surf=PAINT, rough=0.6)
    m.tube([(-0.20, h + 0.010, 0.09), (0.21, h + 0.010, 0.09)], 0.006, 6, colour=STEEL, surf=METAL, metal=0.8, rough=0.3)


def batteries(m):
    """Sixteen lorry batteries, strapped to a pallet."""
    rng = np.random.default_rng(21)
    pallet(m, 0.96, 0.84, seed=22)
    w, h, l = 0.215, 0.225, 0.375
    for layer in range(2):
        y = 0.135 + layer * 0.255
        for i in range(4):
            for j in range(2):
                x, z = (i - 1.5) * 0.228 + rng.uniform(-0.004, 0.004), (j - 0.5) * 0.392
                c = shades(rng, ("#2c2d2b", "#2c2d2b", "#3a4a55", "#54302a")[int(rng.integers(4))], 0.1)
                with m.put(x, y, z, rng.uniform(-1.5, 1.5)):
                    m.box((w, h, l), (0, h / 2, 0), None, 0.008, colour=c, surf=PAINT, rough=0.6, tint=grime(0.1, 0.5, 0.2, 0.2, i * 4 + j))
                    m.box((w + 0.006, 0.028, l + 0.006), (0, h - 0.03, 0), None, 0.004, colour=np.asarray(c) * 0.8, surf=PAINT, rough=0.55)
                    for s in (-1, 1):
                        m.lathe([(0.012, 0), (0.010, 0.024), (0, 0.025)], (0.06, h, s * 0.135), None, 8, colour="#a7a59b", surf=METAL, metal=0.6, rough=0.45)
                        m.lathe([(0.021, 0), (0.021, 0.006), (0.012, 0.007)], (0.06, h, s * 0.135), None, 10, colour="#b5301f" if s < 0 else "#23241f", surf=PAINT, rough=0.5)
                    for k in range(6):
                        m.lathe([(0.013, 0), (0.012, 0.008), (0, 0.009)], (-0.045, h, -0.14 + k * 0.056), None, 8, colour="#c9c2a8", surf=PAINT, rough=0.5)
        if layer == 0:
            m.box((0.94, 0.014, 0.82), (0, y + h + 0.012, 0), None, 0, along=0, colour="#a08a64", surf=PLANKS, rough=0.9)
    straps(m, 0.93, 0.625, 0.80, "#8a7a4c", (-0.31, 0.31))
    # A paper label in Dagny's hand.
    m.box((0.17, 0.11, 0.002), (0.10, 0.30, -0.402), rot(z=-4), 0, colour="#e9e0c6", surf=PAINT, rough=0.85)
    for i, long in enumerate((0.12, 0.13, 0.07)):
        m.box((long, 0.007, 0.002), (0.10 + (long - 0.13) / 2, 0.330 - i * 0.027, -0.404), rot(z=-4), 0, colour="#2b2a3a", surf=PAINT)


def mast(m):
    """An aerial mast in pieces: six lengths of pipe, coils of wire and a box of pegs, on two cradles."""
    rng = np.random.default_rng(31)
    r, long = 0.043, 1.22
    for z in (-0.38, 0.38):
        m.box((0.62, 0.075, 0.09), (0, 0.0375, z), None, 0.006, colour=OLDWOOD, surf=PLANKS, rough=0.9)
        for s in (-1, 1):
            m.box((0.05, 0.17, 0.08), (s * 0.245, 0.15, z), rot(z=-s * 6), 0.006, colour=OLDWOOD, surf=PLANKS, rough=0.9)
    rows = [(4, 0.075 + r), (3, 0.075 + r + r * 1.74), (2, 0.075 + r + r * 3.48)]
    k = 0
    for n, y in rows:
        for i in range(n):
            x = (i - (n - 1) / 2) * r * 2.04
            z = rng.uniform(-0.03, 0.03)
            c = shades(rng, ("#9a9d9a", "#7d8a86", "#a08c7a")[k % 3], 0.08)
            m.tube([(x, y, z - long / 2), (x, y, z + long / 2)], r, 12, caps=False, colour=c, surf=WORN, rough=0.45, metal=0.5)
            for s in (-1, 1):
                m.lathe([(r * 1.16, -0.045), (r * 1.16, 0.045), (r * 0.8, 0.045), (r * 0.8, -0.02), (0, -0.02)], (x, y, z + s * (long / 2 - 0.04)), rot(x=90 * s), 12, colour="#6c706d", surf=METAL, metal=0.6, rough=0.5)
            k += 1
    top = rows[-1][1] + r
    for z in (-0.40, 0.40):
        m.tube([(-0.20, 0.10, z), (-0.19, 0.16, z), (-0.10, top + 0.004, z), (0, top + 0.014, z), (0.10, top + 0.004, z), (0.19, 0.16, z), (0.20, 0.10, z)], 0.010, 6, squash=0.4, colour="#a98f5e", surf=SACK, rough=0.95)
    # Guy wire in two coils, laid on top, and the thin rods of the aerial tied along the side.
    for z, big in ((-0.12, 0.17), (0.17, 0.155)):
        for i in range(7):
            a = np.linspace(0, 2 * math.pi, 25)
            q = big - (i % 3) * 0.013
            m.tube([(q * math.cos(b) * 1.05, top + 0.016 + (i // 3) * 0.014 + 0.004 * math.sin(b * 3 + i), z + q * math.sin(b)) for b in a], 0.0075, 5, caps=False, colour=shades(rng, "#8f8b80", 0.15), surf=METAL, metal=0.6, rough=0.5)
        for b in (0.6, 2.7, 4.8):
            m.box((0.05, 0.05, 0.02), (big * 0.93 * math.cos(b), top + 0.028, z + big * 0.93 * math.sin(b)), rot(y=-math.degrees(b)), 0.004, colour="#b9a57a", surf=SACK)
    for i in range(4):
        m.tube([(0.225 + 0.010 * (i % 2), 0.20 + i * 0.013, -0.56), (0.225 + 0.010 * (i % 2), 0.20 + i * 0.013, 0.55)], 0.0055, 5, colour="#c9cbc6", surf=METAL, metal=0.8, rough=0.35)
    with m.put(0.02, top + 0.0, 0.47, 6):
        crate(m, (0.30, 0.19, 0.20), "#a08a64", 9, rope=False)
        for i in range(5):
            m.tube([(-0.09 + i * 0.045, 0.16, 0.02), (-0.09 + i * 0.045, 0.245, -0.01 + 0.01 * (i % 2))], 0.009, 6, colour="#6b5a48", surf=WORN, rough=0.6, metal=0.3)


def hammer(m):
    """Dagny's, for somebody's right hand: the handle along -z, the striking face towards -y."""
    m.lathe([(0.013, -0.05), (0.017, -0.03), (0.0145, 0.06), (0.012, 0.16), (0.013, 0.27)], (0, 0, 0), rot(x=-90), 8, colour="#a7814f", surf=PLANKS, rough=0.6)
    m.box((0.026, 0.066, 0.028), (0, 0.004, -0.262), None, 0.005, colour="#4a4d4c", surf=METAL, metal=0.75, rough=0.4)
    m.tube([(0, -0.028, -0.262), (0, -0.058, -0.262)], 0.0165, 9, colour="#8d9290", surf=METAL, metal=0.85, rough=0.25)
    m.lathe([(0.013, 0.035), (0.011, 0.055), (0.002, 0.068)], (0, 0, -0.262), None, 8, colour="#4a4d4c", surf=METAL, metal=0.75, rough=0.4)


def spoon(m):
    """Hedda's, held like the hammer: the handle along -z, the round of the bowl towards -y."""
    wood = {"colour": "#b98f59", "surf": PLANKS, "rough": 0.62, "along": 2}
    m.lathe([(0, -0.055), (0.0095, -0.05), (0.0085, 0.05), (0.0070, 0.19), (0.0100, 0.225)], (0, 0, 0), rot(x=-90), 8, **wood)
    m.ball((0.029, 0.011, 0.040), (0, -0.002, -0.258), None, 6, 12, **wood)
    m.ball((0.021, 0.004, 0.030), (0, 0.0075, -0.258), None, 5, 10, **{**wood, "colour": "#7d5a33"})


def pan(m):
    """Dagny's and Hedda's, held up by its handle in the left hand: the handle upright, the black bottom towards +x."""
    iron = {"colour": "#2c2b29", "surf": IRON, "metal": 0.45, "rough": 0.62}
    # What it has been hit on for years is bright.
    worn = lambda v: 1 + 1.5 * smooth(0.075, 0.02, np.hypot(v[:, 1] - 0.272, v[:, 2]) + 0.03 * noise3(v * 70, 3))
    prof = [(0, 0), (0.05, 0), (0.088, 0.0005), (0.102, 0.003), (0.112, 0.010), (0.139, 0.046), (0.141, 0.0485), (0.138, 0.049), (0.109, 0.0135), (0.100, 0.0065), (0, 0.0045)]
    m.lathe(prof, (0.012, 0.275, 0), rot(z=90), 40, tint=worn, **iron)
    m.tube([(-0.026, 0.143, 0), (-0.016, 0.115, 0), (0, 0.075, 0), (0, -0.035, 0)], [0.0115, 0.0095, 0.0105, 0.0125], 9, **iron)
    m.lathe([(0.0175, -0.0035), (0.0205, 0), (0.0175, 0.0035), (0.0115, 0.0035), (0.0115, -0.0035), (0.0175, -0.0035)], (0, -0.053, 0), rot(z=90), 16, **iron)


def ladle(m):
    """Held like the hammer: the handle along -z, the round of its bowl towards -y."""
    tin = {"colour": "#a6a9a6", "surf": METAL, "metal": 0.85, "rough": 0.38}
    m.tube([(0, 0.004, 0.075), (0, 0, 0.03), (0, 0, -0.12), (0, 0.006, -0.212), (0, 0.022, -0.236)], [0.0062, 0.0058, 0.0046, 0.0046, 0.0052], 8, **tin)
    bowl = [(0.043 * math.sin(a), -0.036 * math.cos(a)) for a in np.linspace(0, math.pi / 2, 8)]
    inner = [(0.0405 * math.sin(a), -0.0335 * math.cos(a)) for a in np.linspace(math.pi / 2, 0, 8)]
    m.lathe([(max(r, 0), y) for r, y in bowl + inner], (0, 0.018, -0.272), None, 20, **tin)


def basket(m):
    """Corporal's. A wicker basket for somebody's arms, one half of its lid open, and a cat who wants to see."""
    rng = np.random.default_rng(31)
    cane = hexc("#9d7c50")
    n, rows = 40, 11

    def ring(y, grow, i):
        """Woven: every cane goes in front of one stake and behind the next."""
        out = []
        for j in range(n + 1):
            a = 2 * math.pi * j / n
            c, s = math.cos(a), math.sin(a)
            # The stakes stand closer round the ends, where so much weave would look like a saw.
            weave = 0.0032 * (0.25 + 0.75 * abs(s)) * math.cos(math.pi * (j % n) + math.pi * i)
            # Between an oval and a box.
            r = (abs(c) ** 3.2 + abs(s) ** 3.2) ** (-1 / 3.2)
            out.append(((0.192 * grow + weave) * c * r, y, (0.116 * grow + weave) * s * r))
        return out

    side = [ring(0.012 + 0.20 * i / (rows - 1), 0.88 + 0.12 * (i / (rows - 1)) ** 0.7, i) for i in range(rows)]
    pale = lambda v: (0.72 + 0.42 * noise3(v * 60, 5))[:, None] * np.ones(3)
    m.grid(side, colour=cane, surf=SACK, rough=0.85, both=True, tint=pale)
    m.box((0.33, 0.012, 0.18), (0, 0.010, 0), None, 0.004, colour=cane * 0.7, surf=SACK, rough=0.9)
    for y, grow, thick in ((0.014, 0.89, 0.010), (0.214, 1.005, 0.0125)):
        rim = ring(y, grow, 0)
        m.tube(rim, thick, 7, caps=False, colour=cane * 0.9, surf=SACK, rough=0.8)
    # The lid is in two halves with a stick between them. The front one stands open.
    m.box((0.40, 0.014, 0.016), (0, 0.226, 0.022), None, 0.004, colour=cane * 0.75, surf=PLANKS, rough=0.7)
    lid = [[(x, 0.232 + 0.016 * math.sin(math.pi * u), 0.028 + 0.088 * u * (1 - 0.25 * (abs(x) / 0.19) ** 4)) for x in np.linspace(-0.185, 0.185, 15)] for u in np.linspace(0, 1, 6)]
    m.grid(lid, colour=cane, surf=SACK, rough=0.85, both=True, tint=pale)
    # A folded blanket inside, grey like the coat.
    m.box((0.27, 0.05, 0.085), (0, 0.172, -0.043), None, 0.02, colour="#56677c", surf=CLOTH, rough=0.95)
    # The cat: grey, striped, a white chin, and an ear with a piece out of it.
    fur = {"surf": CLOTH, "rough": 0.9}
    stripe = lambda v: (0.70 + 0.55 * (0.5 + 0.5 * np.sin(v[:, 0] * 260 + 5 * noise3(v * 30, 2))))[:, None] * np.ones(3)
    with m.put(0.045, 0.232, -0.056, -13):
        m.ball((0.052, 0.060, 0.050), (0, -0.034, 0.012), None, 8, 14, colour="#7d7a74", tint=stripe, **fur)
        m.ball((0.047, 0.041, 0.043), (0, 0.030, -0.008), None, 9, 16, colour="#85827b", tint=stripe, **fur)
        for s in (-1, 1):
            m.ball((0.018, 0.013, 0.014), (s * 0.012, 0.014, -0.046), None, 6, 10, colour="#e9e4d8", **fur)
            ear = [(-0.017, 0), (0.017, 0), (0.004, 0.036), (-0.004, 0.036)] if s < 0 else [(-0.017, 0), (0.017, 0), (0.009, 0.020), (0.002, 0.021), (-0.003, 0.034)]
            m.slab(ear, 0.007, (s * 0.027, 0.054, -0.006), rot(z=-s * 17, y=s * 12), 0.001, colour="#75726c", **fur)
            m.slab([(-0.010, 0.004), (0.010, 0.004), (0, 0.024)], 0.002, (s * 0.027, 0.054, -0.0105), rot(z=-s * 17, y=s * 12), 0, colour="#c99a90", **fur)
            # They catch whatever light there is.
            m.ball((0.0088, 0.0092, 0.005), (s * 0.019, 0.034, -0.0455), None, 6, 10, colour="#5d6b1c", surf=PAINT, rough=0.1, flag="glow")
            m.ball((0.0024, 0.0080, 0.003), (s * 0.019, 0.034, -0.0492), None, 5, 6, colour="#0c0c0a", surf=PAINT, rough=0.1)
            for i in range(3):
                m.tube([(s * 0.020, 0.013 - i * 0.004, -0.052), (s * 0.060, 0.017 - i * 0.009, -0.046)], 0.0007, 3, colour="#efeadd", surf=PAINT)
        m.ball((0.0052, 0.0040, 0.004), (0, 0.0215, -0.058), None, 5, 8, colour="#c98276", surf=PAINT, rough=0.35)
        m.ball((0.016, 0.010, 0.010), (0, 0.001, -0.038), None, 5, 8, colour="#e9e4d8", **fur)
        # A paw over the edge.
        m.ball((0.013, 0.010, 0.020), (-0.052, -0.004, -0.058), rot(x=18), 6, 9, colour="#e9e4d8", **fur)
    # The handle, laid back over the closed half, and the string that kept the lid shut.
    a = np.linspace(0, math.pi, 13)
    m.tube([(0.196 * math.cos(q), 0.222 + 0.050 * math.sin(q), 0.022 + 0.088 * math.sin(q)) for q in a], 0.0085, 7, colour=cane * 0.85, surf=SACK, rough=0.8)
    m.tube([(-0.10, 0.215, -0.122), (-0.115, 0.175, -0.130), (-0.095, 0.150, -0.127), (-0.105, 0.120, -0.128)], 0.0022, 5, colour="#d8cba6", surf=SACK, rough=0.9)


def umbrella(m, colour="#24262b", handle="#6a3f22", mended=None):
    """Black, sixty years old, and mended. The fist is at 0, and it stands straight up from there."""
    ribs, top, wide, tall = 8, 0.98, 0.56, 0.24
    cloth = {"colour": colour, "surf": CLOTH, "rough": 0.72, "least": 0.55, "smooth": 60}
    sheet = []
    for i in range(ribs * 4 + 1):
        a = 2 * math.pi * i / (ribs * 4)
        # Between two ribs the cloth is pulled in, and sags a little.
        between = abs(math.sin(a * ribs / 2))
        sheet.append([(wide * u * (1 - 0.075 * between * u) * math.cos(a), top - tall * u**1.9 - 0.012 * between * math.sin(math.pi * u), wide * u * (1 - 0.075 * between * u) * math.sin(a)) for u in np.linspace(0.02, 1, 7)])
    m.grid(sheet, both=True, **cloth)
    if mended:
        # One of the eight has been put in since, out of something else.
        m.grid([[(x, y + 0.0015, z) for x, y, z in row] for row in sheet[20:25]], both=True, **{**cloth, "colour": mended})
    steel = {"colour": "#8f9294", "surf": METAL, "metal": 0.7, "rough": 0.4}
    for i in range(ribs):
        a = 2 * math.pi * i / ribs
        at = lambda u, down=0.008: (wide * u * math.cos(a), top - tall * u**1.9 - down, wide * u * math.sin(a))
        m.tube([at(u) for u in (0.03, 0.4, 0.75, 1.015)], 0.0028, 4, **steel)
        m.tube([(0, top - 0.30, 0), at(0.52, 0.012)], 0.0024, 4, **steel)
    m.tube([(0, -0.12, 0), (0, top + 0.07, 0)], 0.0065, 8, **steel)
    m.lathe([(0, 0), (0.016, 0.004), (0.016, 0.05), (0, 0.055)], (0, top - 0.33, 0), None, 8, **steel)
    crook = [(0, -0.10, 0), (0, -0.20, 0), (0, -0.245, 0.018), (0, -0.262, 0.05), (0, -0.245, 0.082), (0, -0.215, 0.095)]
    m.tube(crook, 0.0115, 8, colour=handle, surf=PAINT, rough=0.35)


# A wedding umbrella: silk that was white once, a light cane, and one gore out of a pillowcase.
SILK = {"colour": "#efe8d6", "handle": "#b88d55", "mended": "#d9ddd6"}


def furled(m, colour, handle, mended):
    """The same, shut, with its band round it. It stands on its tip, and the crook is at the top."""
    n, folds = 24, 8
    sheet = []
    for y, r in ((0.10, 0.012), (0.20, 0.026), (0.42, 0.036), (0.60, 0.040), (0.70, 0.036), (0.74, 0.030)):
        sheet.append([((r + 0.008 * math.cos(folds * a + 5 * y)) * math.cos(a), y, (r + 0.008 * math.cos(folds * a + 5 * y)) * math.sin(a)) for a in np.linspace(0, 2 * math.pi, n + 1)])
    m.grid(sheet, both=True, colour=colour, surf=CLOTH, rough=0.72)
    m.tube([(0.046 * math.cos(a), 0.555 + 0.004 * math.sin(a), 0.046 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 13)], 0.006, 5, caps=False, colour=mended, surf=CLOTH)
    m.tube([(0, 0, 0), (0, 0.95, 0)], 0.0065, 8, colour="#8f9294", surf=METAL, metal=0.7, rough=0.4)
    m.tube([(0, 0.93, 0), (0, 1.03, 0), (0, 1.075, 0.018), (0, 1.092, 0.05), (0, 1.075, 0.082), (0, 1.045, 0.095)], 0.0115, 8, colour=handle, surf=PAINT, rough=0.35)


LAID = -60
HAZEL = {"colour": "#7d6548", "surf": PLANKS, "rough": 0.85}


def stick(m):
    """Hazel, cut this morning. The end that knocks has lost its bark. A hand swings it as it does a hammer, but what
    strikes is the tip: it lies in the fist turned forward from there, by LAID degrees."""
    with m.put(r=rot(x=LAID)):
        m.tube([(0.004, 0.003, 0.22), (-0.003, 0.0, 0.12), (0.003, -0.002, 0.02), (-0.001, 0.002, -0.10), (0.0, 0.0, -0.20)], [0.0140, 0.0132, 0.0126, 0.0120, 0.0116], 8, **HAZEL)
        m.tube([(0, 0, -0.19), (0.001, 0, -0.27)], [0.0108, 0.0096], 8, colour="#d3b98c", surf=PLANKS, rough=0.7)
        # Where a twig was, and where the fork was at the top.
        for z, a in ((0.10, 40), (-0.08, 200)):
            m.ball((0.008, 0.008, 0.011), (0.012 * math.cos(math.radians(a)), 0.012 * math.sin(math.radians(a)), z), None, 5, 7, colour="#a98d63", surf=PLANKS)
        m.tube([(0.004, 0.003, 0.205), (0.014, 0.012, 0.245), (0.030, 0.026, 0.268)], [0.011, 0.009, 0.0085], 6, **HAZEL)


def cep(m, at, r, lean=(0, 0, 0), colour="#7c4b27", tall=1.5):
    """Brown on top like a bun, pale below, and as fat at the foot as she says she is. `r` is its cap."""
    x, y, z = at
    with m.put(x, y, z, r=rot(*lean)):
        h = r * tall
        m.lathe([(0, 0), (0.42 * r, 0.05 * r), (0.52 * r, 0.35 * r), (0.40 * r, 0.8 * r), (0.34 * r, h)], (0, 0, 0), None, 10, colour="#dccfae", surf=SACK, rough=0.9)
        m.lathe([(0.34 * r, h - 0.03 * r), (0.86 * r, h - 0.12 * r), (0.99 * r, h - 0.02 * r)], (0, 0, 0), None, 14, colour="#d8c78f", surf=SACK, rough=0.95)
        m.lathe([(0.99 * r, h - 0.02 * r), (r, h + 0.08 * r), (0.84 * r, h + 0.36 * r), (0.5 * r, h + 0.56 * r), (0, h + 0.63 * r)], (0, 0, 0), None, 14, colour=colour, surf=PAINT, rough=0.5)


def chanterelle(m, at, r, seed, lean=(0, 0, 0)):
    """Yellow as an egg, and frilled at the edge."""
    x, y, z = at
    with m.put(x, y, z, r=rot(*lean)):
        rows = []
        for u, g, h in ((0, 0.20, 0), (0.45, 0.24, 0.8), (0.8, 0.62, 1.35), (1, 1.0, 1.55)):
            wave = lambda a: 1 + 0.16 * u * math.sin(3 * a + seed) + 0.07 * u * math.sin(7 * a + 2 * seed)
            rows.append([(r * g * wave(a) * math.cos(a), r * (h + 0.16 * u * math.sin(4 * a + seed)), r * g * wave(a) * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 13)])
        rows.append([(0.25 * p, r * 1.30, 0.25 * q) for p, _, q in rows[-1]])
        m.grid(rows, both=True, colour="#dd9a2e", surf=SACK, rough=0.8)


def mushrooms(m):
    """A round basket with a hoop over it, full of what she would rather not say where she found."""
    rng = np.random.default_rng(79)
    cane = np.asarray(hexc("#a07a48"))
    n, rows = 36, 10

    def ring(y, r, i):
        return [((r + 0.0034 * math.cos(math.pi * (j % n) + math.pi * i)) * math.cos(2 * math.pi * j / n), y, (r + 0.0034 * math.cos(math.pi * (j % n) + math.pi * i)) * math.sin(2 * math.pi * j / n)) for j in range(n + 1)]

    wide = lambda u: 0.128 + 0.056 * u**0.8
    pale = lambda v: (0.72 + 0.42 * noise3(v * 60, 7))[:, None] * np.ones(3)
    m.grid([ring(0.012 + 0.145 * i / (rows - 1), wide(i / (rows - 1)), i) for i in range(rows)], colour=cane, surf=SACK, rough=0.85, both=True, tint=pale)
    m.lathe([(0, 0.004), (0.130, 0.004), (0.130, 0.018), (0, 0.018)], (0, 0, 0), None, 18, colour=cane * 0.7, surf=SACK, rough=0.9)
    for y, r, thick in ((0.016, 0.130, 0.010), (0.160, 0.186, 0.012)):
        m.tube([(r * math.cos(a), y, r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 25)], thick, 6, caps=False, colour=cane * 0.88, surf=SACK, rough=0.8)
    # The hoop is hazel, and goes in on both sides down to the bottom.
    hoop = [(-0.150, 0.03, 0), (-0.190, 0.15, 0)] + [(-0.190 * math.cos(a), 0.17 + 0.185 * math.sin(a), 0) for a in np.linspace(0.05, math.pi - 0.05, 13)] + [(0.190, 0.15, 0), (0.150, 0.03, 0)]
    m.tube(hoop, 0.0088, 7, **HAZEL)
    # Fern under them, so that they keep cool, and it looks out over the edge.
    m.lathe([(0, 0.135), (0.178, 0.128)], (0, 0, 0), None, 16, colour="#55632f", surf=CLOTH, rough=0.95)
    for a, long in ((0.4, 0.13), (1.3, 0.10), (2.5, 0.12), (3.5, 0.10), (4.3, 0.13), (5.5, 0.11)):
        frond = []
        for i, u in enumerate(np.linspace(0, 1, 17)):
            out, up = 0.11 + long * u, 0.145 + 0.045 * math.sin(math.pi * min(1, u * 1.15)) - 0.075 * u * u
            half = 0.036 * (1 - u) ** 0.8 * (1.0 if i % 2 else 0.28) + 0.001
            frond.append([(out * math.cos(a) - s * half * math.sin(a), up - 0.006 * abs(s), out * math.sin(a) + s * half * math.cos(a)) for s in (-1, 0, 1)])
        m.grid(frond, both=True, colour=shades(rng, "#6c7a3a", 0.12), surf=CLOTH, rough=0.9)
    for x, z, r, lean, c in ((0.0, 0.02, 0.058, (8, 0, -6), "#7c4b27"), (-0.085, -0.045, 0.047, (-22, 0, 20), "#8b5930"), (0.082, -0.055, 0.050, (-20, 0, -18), "#6a3d1f"), (0.075, 0.075, 0.040, (24, 0, -14), "#8f6236"), (-0.07, 0.078, 0.044, (22, 0, 18), "#73431f"), (0.0, -0.105, 0.036, (-34, 0, 2), "#85552d"), (0.128, 0.018, 0.031, (4, 0, -36), "#7a4924"), (-0.126, 0.012, 0.030, (2, 0, 34), "#94643a"), (0.012, 0.118, 0.030, (36, 0, -4), "#6f4222"), (-0.052, 0.022, 0.029, (-10, 0, 14), "#9a6a3c"), (0.058, 0.012, 0.027, (14, 0, -12), "#855128")):
        cep(m, (x, 0.118, z), r, lean, c, 1.1)
    for i, (x, z) in enumerate(((0.145, -0.032), (-0.145, 0.050), (0.052, 0.138), (-0.022, 0.138), (0.040, -0.045), (-0.130, -0.085), (0.122, -0.108), (0.118, 0.100), (-0.118, 0.108), (-0.045, -0.062), (0.045, -0.135), (-0.050, -0.138), (-0.030, 0.072))):
        chanterelle(m, (x, 0.130, z), rng.uniform(0.022, 0.031), i * 1.7, (rng.uniform(-22, 22), 0, rng.uniform(-22, 22)))
    # Her knife, with a brush at the other end.
    with m.put(-0.03, 0.214, -0.035, 64):
        m.box((0.014, 0.011, 0.085), (0, 0, 0), None, 0.004, colour="#8a3f2a", surf=PLANKS, rough=0.5)
        m.ball((0.008, 0.007, 0.012), (0, 0, 0.050), None, 5, 7, colour="#cdbd98", surf=SACK)


def strung(m):
    """A yard of dried mushrooms on a thread, in slices, to hang between two nails. It is 0 in the middle, where the nails are."""
    rng = np.random.default_rng(78)
    sag = lambda x: -0.115 * (1 - (2 * x) ** 2)
    m.tube([(x, sag(x), 0) for x in np.linspace(-0.5, 0.5, 13)], 0.0022, 4, caps=False, colour="#d8cba6", surf=SACK, rough=0.9)
    for i, x in enumerate(np.linspace(-0.43, 0.43, 21)):
        r = rng.uniform(0.026, 0.040)
        # Cut lengthwise: one still sees what it was.
        half = [(0.30, -1.15), (0.36, -0.7), (0.26, -0.12), (0.95, -0.18), (1.0, 0.12), (0.72, 0.50), (0.0, 0.66)]
        shape = [(r * a, r * b - 0.35 * r) for a, b in half] + [(-r * a * rng.uniform(0.85, 1), r * b - 0.35 * r) for a, b in half[-2::-1]]
        with m.put(x, sag(x), rng.uniform(-0.004, 0.004), 90 + rng.uniform(-38, 38), r=rot(z=rng.uniform(-22, 22), x=rng.uniform(-14, 14))):
            m.slab(shape[::-1], 0.0055, (0, 0, 0), None, 0, colour=shades(rng, "#cdb083" if i % 3 else "#b98f5c", 0.1), surf=SACK, rough=0.95)


def nut(m, at, r):
    """Half an inch across, on a bit of twine, sewn into the corner of a cloth."""
    m.lathe([(0.010, -0.008), (0.020, -0.008), (0.020, 0.008), (0.010, 0.008), (0.010, -0.008)], at, r, 6, colour="#8b8a84", surf=METAL, metal=0.75, rough=0.42, smooth=20)


def hats(m):
    """Seventeen hats for haycocks, tied up like the washing."""
    rng = np.random.default_rng(41)
    h = folded(m, 11, 0.60, 0.56, 0.044, 40)
    cord = {"colour": "#cfc6a6", "surf": SACK, "rough": 0.95}
    for across in (0, 1):
        a, b = (0.315, 0.285) if across else (0.285, 0.315)
        loop = [(-b, 0.02, 0), (-b, h * 0.5, 0), (-b * 0.96, h, 0), (0, h - 0.012, 0), (b * 0.96, h, 0), (b, h * 0.5, 0), (b, 0.02, 0)]
        m.tube([(z, y, x) if across else (x, y, z) for x, y, z in loop], 0.007, 5, **cord)
    m.ball((0.022, 0.014, 0.018), (0.0, h + 0.004, 0.0), None, 5, 8, **cord)
    for s in (-1, 1):
        m.tube([(0, h + 0.01, 0), (s * 0.05, h + 0.022, 0.03), (s * 0.075, h + 0.006, 0.06), (s * 0.03, h + 0.004, 0.02)], 0.005, 4, **cord)
    # What is in it, on a luggage label.
    m.box((0.10, 0.003, 0.055), (0.13, h + 0.010, 0.09), rot(y=24, z=4), 0, colour="#d8c59a", surf=PAINT, rough=0.8)
    # Every square has four of them, and not all of them stayed inside.
    for i in range(16):
        s = -1 if i % 2 else 1
        y = h * (0.14 + 0.80 * rng.random())
        if i < 9:
            at, r = (s * 0.328, y, rng.uniform(-0.24, 0.24)), rot(z=90)
        else:
            at, r = (rng.uniform(-0.26, 0.26), y, s * 0.300), rot(x=90)
        nut(m, at, r)
        m.tube([(at[0] * 0.95, at[1] + 0.045, at[2] * 0.95), (at[0], at[1] + 0.012, at[2])], 0.003, 4, caps=False, **cord)


def shouldered(p):
    """Over a shoulder: what is along x goes up in front, over, and down behind. The top of the shoulder is at nought."""
    r = 0.112
    q = max(-math.pi / 2, min(math.pi / 2, p[0] / r))
    rest = max(0.0, abs(p[0]) - r * math.pi / 2)
    side = 1 if p[0] > 0 else -1
    # In front it leans on the chest, and behind it swings a little free.
    return vec(-p[2], math.cos(q) * (r + p[1]) - r - rest, math.sin(q) * (r + p[1]) + side * rest * (0.10 if side > 0 else 0.02))


def armful(m):
    """As many hats as somebody runs with, over their shoulder."""
    rng = np.random.default_rng(43)
    h = folded(m, 4, 0.92, 0.25, 0.030, 42, lies=shouldered, flat=False)
    for i in range(7):
        s = -1 if i % 2 else 1
        at = shouldered(vec(s * 0.455, h * rng.uniform(0.2, 0.9), rng.uniform(-0.10, 0.10)))
        nut(m, (at[0], at[1] - 0.055, at[2]), rot(x=90, y=rng.uniform(-30, 30)))
        m.tube([(at[0], at[1] + 0.02, at[2]), (at[0], at[1] - 0.045, at[2])], 0.003, 4, caps=False, colour="#cfc6a6", surf=SACK)


def sheetful(m):
    """The best sheet of the house, over a shoulder, with one of its stripes at either end."""
    stripe = lambda p: 1 - np.outer(abs(p[:, 1] + 0.33) < 0.024, [0.31, 0.70, 0.74])
    lines = [s * (0.804 + q) for s in (-1, 1) for q in (-0.054, -0.046, 0.046, 0.054)]
    folded(m, 3, 0.98, 0.27, 0.026, 44, lies=shouldered, flat=False, lines=lines, colour="#efece3", surf=CLOTH, tint=stripe)


def tablecloth(m):
    """Hedda's checked tablecloth, as one folds it who has been waiting to have it back. Held in both arms."""
    rng = np.random.default_rng(575)
    red, pink, white = (np.asarray(hexc(c), float) for c in ("#a3281f", "#c2776a", "#ddd5c3"))
    check, e, y = 0.2, 0.003, 0.0
    edged = lambda lo, hi, off: sorted(
        {lo, hi} | {float(q) for q in np.arange(lo, hi, 0.05)} | {k * check - off + s * e for k in range(-5, 12) for s in (-1, 1) if lo < k * check - off + s * e < hi}
    )
    for layer in range(3):
        t, a, b = 0.046 * rng.uniform(0.85, 1.15), 0.50 * rng.uniform(0.94, 1.05), 0.34 * rng.uniform(0.94, 1.05)
        off, along = rng.uniform(0, check, 2)
        turn, dx, dz = rot(y=rng.uniform(-5, 5)), *rng.uniform(-0.016, 0.016, 2)
        r, flat = t / 2, b - t

        def round_it(s):
            """Along its underside, up over the fold in front, back over its top, and down at the back."""
            bow = math.pi * r
            if s < flat:
                return flat / 2 - s, -r
            if s < flat + bow:
                q = (s - flat) / r
                return -flat / 2 - r * math.sin(q), -r * math.cos(q)
            if s < 2 * flat + bow:
                return -flat / 2 + (s - flat - bow), r
            q = (s - 2 * flat - bow) / r
            return flat / 2 + r * math.sin(q), r * math.cos(q)

        xs = edged(-a / 2, a / 2, off)
        ss = edged(0.0, 2 * flat + 2 * math.pi * r, along)
        rows, colour = [], []
        for s in ss:
            z, up = round_it(s)
            row = []
            for x in xs:
                soft = float(noise3(np.array([[x * 5 + layer * 7, up * 9, z * 5]]), 576)[0]) - 0.5
                sag = 0.05 * max(0.0, abs(x) - 0.17) / 0.08
                row.append(turn @ vec(x + dx, 0, z + dz) + vec(0, y + r + up * (1 + 0.5 * soft) + 0.012 * soft - sag * 0.35, 0))
                i, j = math.floor((x + off) / check), math.floor((s + along) / check)
                colour.append(red if i % 2 and j % 2 else pink if i % 2 or j % 2 else white)
            rows.append(row)
        look = {"surf": CLOTH, "rough": 0.95, "smooth": 80, "least": 0.45}
        m.grid(rows, flip=True, colour=np.array(colour), **look)
        # Its open ends, eight layers one on the other.
        for k, sign in ((0, -1), (len(xs) - 1, 1)):
            ring = [row[k] for row in rows]
            mid = sum(ring) / len(ring)
            faces = [(0, 1 + i, 1 + (i + 1) % len(ring))[::sign] for i in range(len(ring))]
            m.add([mid, *ring], faces, colour="#b9a79a", tint=lambda p: 0.72 + 0.5 * (np.sin(p[:, 1] * 700) > 0), **{**look, "smooth": 1})
        y += t * 0.93


def drooping(p, r=0.33):
    """Over a shoulder, but too full to fold: it only bends. What is along x goes from the front to the back."""
    q = p[0] / r
    return vec(-p[2], math.cos(q) * (r + p[1]) - r, math.sin(q) * (r + p[1]))


def flour_sack(m, lies, size=(0.78, 0.215, 0.37), rows=18, sides=18, seed=302, colour="#d3c6a4", least=0.0):
    """A sack of flour of linen with two stripes in it, long side along x, underside at 0. `lies` puts each of its corners
    where it lies. It is sewn shut at one end and tied at the other."""
    long, high, wide = size
    v, uv, col = [], [], []
    linen, stripe = vec(*(hexc(colour) if isinstance(colour, str) else colour)), vec(*hexc("#6f8397"))
    # Lines of corners where its two stripes begin and end.
    around = sorted([2 * math.pi * j / sides for j in range(sides + 1)] + [math.pi / 2 + s * a for s in (-1, 1) for a in (0.27, 0.30, 0.42, 0.45)])
    for i in range(rows + 1):
        t = -math.cos(math.pi * i / rows)
        # Fullest where it hangs down.
        full = max(0.0, 1 - abs(t) ** 5) ** 0.42 * (1 + 0.10 * math.cos(t * math.pi * 2))
        for a in around:
            c, s = math.cos(a), math.sin(a)
            z = math.copysign(abs(c) ** 0.80, c) * wide / 2 * (0.62 + 0.38 * full)
            y = high / 2 + math.copysign(abs(s) ** 0.90, s) * high / 2 * full
            x = t * long / 2 * (1 - 0.05 * abs(s))
            # Folds run from the tied ends to where it is full. In the seam both sides are one.
            fold = 0.014 * (1 - 0.6 * full) * (1 - abs(t) ** 14) * float(noise3(np.array([[x * 3, z * 26, 3.0 + s]]), seed)[0] - 0.5) * 2
            v.append(lies(vec(x, y + fold, z)))
            uv.append((x * 1.0, z + y))
            band = 1.0 if 0.285 < abs(a - math.pi / 2) < 0.435 else 0.0
            shade = 0.92 + 0.14 * float(noise3(np.array([[x * 7, y * 9, z * 7]]), seed + 1)[0])
            dust = 0.45 * float(noise3(np.array([[x * 11, y * 5, z * 11 + 4]]), seed + 2)[0]) * max(0.0, s)
            q = (linen * (1 - band * 0.8) + stripe * band * 0.8) * shade
            col.append(np.clip(q * (1 - dust) + vec(0.92, 0.89, 0.82) * dust, 0, 1))
    w = len(around)
    f = [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(rows) for j in range(w - 1)]
    m.add(np.array(v), f, np.array(col), CLOTH, 0.94, uv=np.array(uv), smooth=80, least=least)
    # What is left of the cloth outside the seams.
    for end in (-1, 1):
        rows_ = []
        for out in (0.0, 0.5, 1.0):
            edge = []
            for k in np.linspace(-1, 1, 9):
                x = end * (long / 2 * (0.95 + 0.05 * k * k) - 0.004 + 0.024 * out)
                y = high / 2 + 0.007 * out * math.sin(k * 11 + seed) + 0.006 * out * math.sin(k * 23 + seed * 2)
                edge.append(lies(vec(x, y, k * wide * 0.306)))
            rows_.append(edge)
        m.grid(np.array(rows_), both=True, colour="#cdbf9c", surf=CLOTH, rough=0.94, smooth=80, least=max(least, 0.3))
    # Two ears where it is tied, and string round them.
    for s in (-1, 1):
        e = [lies(vec(-long / 2 + 0.012 - 0.055 * k, high * 0.52 + 0.012 * k, s * (wide * 0.26 + 0.045 * k))) for k in (0, 0.45, 1.0)]
        m.tube(e, [0.036, 0.013, 0.030], 7, squash=0.6, colour="#cdbf9c", surf=CLOTH, rough=0.94)
        m.tube([e[1] - vec(0, 0.004, 0), e[1] + vec(0, 0.004, 0)], 0.0185, 7, colour="#8a7550", surf=SACK, rough=0.96)


def sack(m):
    """Twenty-five kilos of flour, the way a baker carries them: well out on the shoulder, so that he sees where he goes."""

    def lies(p):
        q = drooping(p)
        return vec(q[0] - 0.075, q[1] + 0.34 * q[0], q[2])

    flour_sack(m, lies)


def flour(m, layers, size, seed):
    """Sacks on a pallet, two and two, every other layer the other way round."""
    long, high, wide = size
    pallet(m, long + 0.18, 0.84, seed=seed)
    rng = np.random.default_rng(seed + 326)
    step = high * 0.76
    for i in range(layers):
        for j in range(2):
            wave = rng.uniform(0, 9)

            # Its own weight has flattened it underneath, and pressed it into the gap between the two below.
            def lies(p, wave=wave):
                y = p[1] if p[1] > 0.055 else 0.03 + 0.025 * p[1] / 0.055
                sinks = 0.016 * math.exp(-((p[0] / 0.09) ** 2)) + 0.010 * math.sin(p[0] * 9 + wave) * p[1] / high
                return vec(p[0], y - 0.03 - sinks, p[2])

            side = j * 2 - 1
            turn = 90 * (i % 2) + rng.uniform(-3, 3)
            with m.put(rng.uniform(-0.01, 0.01), 0.134 + i * step, rng.uniform(-0.01, 0.01), turn):
                # The tied end looks to either side in turn.
                with m.put(rng.uniform(-0.015, 0.015), 0, side * wide * 0.495, 180 * int(rng.integers(2))):
                    flour_sack(m, lies, size, 12, 12, 330 + 3 * (seed * 10 + i * 2 + j), shades(rng, "#d3c6a4", 0.05), 0.16)


def pliers(m):
    """The good pair. The fist is at 0, and the jaws point to -z."""
    steel = {"colour": "#8b8f90", "surf": METAL, "metal": 0.85, "rough": 0.34}
    for s in (-1, 1):
        m.tube([(s * 0.012, 0, 0.055), (s * 0.026, 0, 0.02), (s * 0.024, 0, -0.03), (s * 0.010, 0, -0.072)], [0.0075, 0.009, 0.009, 0.007], 7, squash=0.75, colour="#a03524", surf=RUBBER, rough=0.55)
        m.tube([(s * 0.010, 0, -0.066), (s * 0.003, 0, -0.088)], 0.0075, 6, squash=0.8, **steel)
        m.box((0.013, 0.013, 0.050), (s * 0.0072, 0, -0.118), rot(y=s * 7), 0.002, 0.8, **steel)
    m.lathe([(0.017, -0.008), (0.017, 0.008), (0.007, 0.009), (0.007, 0.011), (0, 0.011)], (0, 0, -0.092), None, 12, **steel)


def bowl(m):
    """Emil's, held from below in the left hand: turned out of birch, and full."""
    wood = {"colour": "#a98455", "surf": PLANKS, "rough": 0.6}
    with m.put(0.012, 0.014, -0.045):
        m.lathe([(0, 0), (0.030, 0), (0.033, 0.006), (0.052, 0.016), (0.069, 0.036), (0.073, 0.056), (0.0705, 0.058)], (0, 0, 0), None, 24, tint=grime(-0.01, 0.05, 0.2, 0.2, 265), **wood)
        m.lathe([(0.0705, 0.058), (0.066, 0.040), (0.05, 0.022), (0, 0.016)], (0, 0, 0), None, 24, inside=True, **{**wood, "colour": "#8f6b41"})
        m.lathe([(0.0665, 0.0445), (0.05, 0.0438), (0, 0.0438)], (0, 0, 0), None, 24, colour="#a8602a", surf=PAINT, rough=0.13, least=0.55, tint=lambda q: 0.82 + 0.4 * noise3(q * 60, 266))
        rng = np.random.default_rng(267)
        for k in range(8):
            q, a = 0.055 * math.sqrt(rng.random()), rng.uniform(0, 2 * math.pi)
            c = "#d9772a" if k < 3 else "#61743a" if k < 5 else "#dcc79a"
            m.ball((0.0075, 0.0028, 0.006), (q * math.cos(a), 0.0445, q * math.sin(a)), rot(y=k * 50), 4, 8, colour=c, surf=PAINT, rough=0.35, least=0.6)


def little_spoon(m):
    """One to eat with, held like the hammer: the handle along -z, the round of it towards -y."""
    tin = {"colour": "#a9aca8", "surf": METAL, "metal": 0.85, "rough": 0.3}
    m.tube([(0, 0.003, 0.010), (0, 0.002, -0.012), (0, 0, -0.060), (0, 0.002, -0.105)], [0.0052, 0.0050, 0.0032, 0.0034], 7, squash=0.5, **tin)
    m.ball((0.0195, 0.0070, 0.0280), (0, 0.0005, -0.130), None, 6, 14, **tin)
    m.ball((0.0160, 0.0030, 0.0235), (0, 0.0060, -0.130), None, 5, 12, colour="#a8602a", surf=PAINT, rough=0.15, least=0.5)


def handset(m):
    """A small radio for one hand. It stands upright in it, and one speaks into it from +z."""
    dark = {"colour": "#211f1b", "surf": RUBBER, "rough": 0.6}
    m.box((0.056, 0.148, 0.034), (-0.012, 0.022, 0), None, 0.007, colour="#4b4c3a", surf=WORN, rough=0.55, tint=grime(-0.05, 0.02, 0.2, 0.3, 269))
    # What one speaks into and hears it from, a strip of tape for its number, and where one presses to talk.
    m.box((0.045, 0.054, 0.003), (-0.012, 0.060, 0.0172), None, 0.001, **dark)
    for i in range(6):
        m.box((0.036, 0.0024, 0.002), (-0.012, 0.0395 + i * 0.0082, 0.0190), None, 0, colour="#8f8b7a", surf=METAL, metal=0.5, rough=0.5)
    m.box((0.034, 0.014, 0.002), (-0.011, 0.014, 0.0172), rot(z=2), 0, colour="#d8cda9", surf=PAINT, rough=0.85)
    m.box((0.004, 0.036, 0.015), (-0.0412, 0.044, 0), None, 0.0015, colour="#a8512b", surf=PAINT, rough=0.5)
    m.lathe([(0.0092, 0), (0.0086, 0.011), (0.0062, 0.0125), (0, 0.0125)], (-0.027, 0.0955, 0), None, 12, **dark)
    # Its aerial is rubber too, and has been bent before.
    m.tube([(0.005, 0.094, -0.003), (0.005, 0.126, -0.003), (0.0062, 0.185, -0.004), (0.0092, 0.255, -0.006)], [0.0068, 0.0050, 0.0042, 0.0038], 8, **dark)
    m.ball(0.0046, (0.0093, 0.257, -0.006), None, 5, 8, **dark)
    m.tube([(0.015, 0.084, -0.018), (0.031, 0.060, -0.030), (0.040, 0.004, -0.032), (0.031, -0.062, -0.028), (0.015, -0.046, -0.018)], 0.0042, 6, squash=0.35, colour="#5a4a33", surf=CLOTH, rough=0.9)


def slices(m):
    """What is left of a loaf after the first who had time for it: two slices off it, and the knife."""
    bakery.bread(m, (0, 0, 0), 0, 301, until=0.12)
    outline = []
    for a in np.linspace(0, 2 * math.pi, 22, endpoint=False):
        up, side = math.sin(a), math.cos(a)
        y = 0.70 * up if up > 0 else 0.30 * math.copysign(abs(up) ** 0.5, up)
        outline.append((0.082 * side, 0.126 * (0.30 + y) - 0.0635))
    rng = np.random.default_rng(325)
    for i, (x, z, y, turn, tip) in enumerate(((0.118, 0.022, 0.007, 14, 0), (0.172, 0.052, 0.0205, 41, 5))):
        r = rot(y=turn) @ rot(x=-90) @ rot(y=tip)
        crumb = tuple(np.clip(np.asarray(hexc("#c0a475")) * rng.uniform(0.95, 1.05), 0, 1))
        m.slab([(p[0], p[1]) for p in outline], 0.0125, (x, y, z), r, 0.001, colour="#80552d", surf=CONCRETE, rough=0.8, least=0.5)
        m.slab([(p[0] * 0.945, p[1] * 0.94) for p in outline], 0.0140, (x, y, z), r, 0.0012, colour=crumb, surf=CONCRETE, rough=0.95, least=0.6)
    with m.put(0.10, 0.0, -0.105, 8):
        m.box((0.170, 0.0016, 0.024), (0.03, 0.006, 0), None, 0.0005, colour="#b9bbb6", surf=METAL, metal=0.85, rough=0.32, least=0.6)
        m.box((0.105, 0.016, 0.021), (-0.106, 0.0085, 0), None, 0.005, colour="#5b3a22", surf=PAINT, rough=0.5, least=0.5)
    for i in range(14):
        a, d = rng.uniform(0, 2 * math.pi), 0.07 + 0.09 * rng.random()
        s = rng.uniform(0.0016, 0.0036)
        m.ball((s, s * 0.8, s), (0.09 + d * math.cos(a), s * 0.6, 0.02 + d * 0.7 * math.sin(a)), None, 3, 5, colour="#a9824f", surf=CONCRETE, rough=0.9, least=0.7)


def peel(m):
    """What a baker puts loaves into the oven with: a thin board on a long handle. Along z, its front to -z."""
    rng = np.random.default_rng(320)
    # Years of flour and fire: pale where hands are, dark at its front edge.
    burnt = lambda v: (1 - 0.62 * smooth(-0.78, -0.95, v[:, 2] + 0.05 * noise3(v * 9, 321)))[:, None] * (0.92 + 0.16 * noise3(v * [30, 30, 5], 322))[:, None]
    wood = {"surf": TIMBER, "rough": 0.8, "least": 0.35}
    v, f = [], []
    line = [(-0.945, 0.10, 0.003), (-0.93, 0.128, 0.004), (-0.90, 0.145, 0.005), (-0.72, 0.150, 0.008), (-0.60, 0.142, 0.010), (-0.55, 0.112, 0.012), (-0.52, 0.05, 0.014)]
    for z, wide, thick in line:
        v += [(-wide, -thick / 2, z), (wide, -thick / 2, z), (wide, thick / 2, z), (-wide, thick / 2, z)]
    for i in range(len(line) - 1):
        for j in range(4):
            a, b = 4 * i + j, 4 * i + (j + 1) % 4
            f.append((a, b, b + 4, a + 4))
    n = 4 * (len(line) - 1)
    f += [(3, 2, 1, 0), (n, n + 1, n + 2, n + 3)]
    m.add(np.array(v), f, colour="#c4ab7f", along=2, tint=burnt, **wood)
    m.tube([(0, 0.004, -0.60), (0.002, 0.003, -0.2), (-0.002, 0.0, 0.4), (0, 0, 1.0)], [0.015, 0.0175, 0.0180, 0.0175], 9, colour=shades(rng, "#b49a6e", 0.04), along=2, tint=burnt, **wood)


def pole(m):
    """Two halves of a tent pole with a fork lashed to the end, to get a ring into a hook one cannot reach. The fist is at 0
    and its tip points to -z: 1.35 m from there the neck of the ring sits between the prongs. A rag shows where it is."""
    paint = lambda v: (0.86 + 0.24 * noise3(v * [40, 40, 7], 511))[:, None] * (1 - 0.35 * smooth(0.40, 0.55, v[:, 2]))[:, None]
    tube = {"surf": WORN, "rough": 0.5, "metal": 0.25, "tint": paint, "along": 2}
    m.tube([(0, 0, 0.55), (0.002, 0, 0.1), (0, 0, -0.36)], 0.0145, 10, colour="#5f6444", **tube)
    m.tube([(0, 0, -0.34), (-0.002, 0.001, -0.8), (0, 0, -1.27)], 0.0130, 10, colour="#686b4b", **tube)
    # Where the halves fit into each other, a point for the ground, and tape where hands go.
    m.lathe([(0.0146, 0), (0.0170, 0.004), (0.0170, 0.105), (0.0146, 0.110)], (0, 0, -0.30), rot(x=-90), 10, colour="#8d8f88", surf=METAL, metal=0.8, rough=0.4)
    m.lathe([(0.0145, 0), (0.010, 0.03), (0.0, 0.075)], (0, 0, 0.55), rot(x=90), 8, colour="#6d6f6a", surf=METAL, metal=0.7, rough=0.5)
    for z in (-0.04, 0.02, 0.09):
        m.tube([(0, 0, z - 0.034), (0, 0, z + 0.034)], 0.0162, 9, colour="#2a2822", surf=RUBBER, rough=0.85)
    # The fork was part of a bicycle once.
    steel = {"colour": "#77756b", "surf": METAL, "metal": 0.8, "rough": 0.42}
    for s in (-1, 1):
        m.tube([(s * 0.006, 0, -1.16), (s * 0.012, 0, -1.27), (s * 0.034, 0, -1.315), (s * 0.034, 0, -1.375), (s * 0.041, 0, -1.40)], [0.0065, 0.0065, 0.0070, 0.0065, 0.005], 7, **steel)
    m.tube([(0, 0, -1.150), (0, 0, -1.265)], 0.0182, 9, colour="#26241f", surf=RUBBER, rough=0.8)
    # The rag: tied round it by a corner, its other end hangs where the ground is.
    red = {"colour": "#8e2d23", "surf": CLOTH, "rough": 0.95, "least": 0.7}
    m.lathe([(0.016, -0.028), (0.022, -0.014), (0.0235, 0.010), (0.016, 0.028)], (0, 0, -1.085), rot(x=-90), 9, **red)
    m.ball((0.016, 0.014, 0.020), (0.021, 0, -1.085), None, 5, 8, **red)
    rows = np.linspace(0, 1, 9)
    sheet = []
    for t in rows:
        wide = 0.030 + 0.115 * math.sin(math.pi * min(1.0, t * 0.80 + 0.06)) ** 0.8
        sheet.append([(0.024 + 0.016 * t + 0.012 * math.sin(3.1 * u + 4.0 * t), wide * u + 0.02 * t * math.sin(5 * t), -1.085 + 0.31 * t) for u in np.linspace(-0.5, 0.5, 7)])
    m.grid(sheet, both=True, flag="cloth", tint=lambda v: 0.84 + 0.3 * noise3(v * 9, 512), **red)


def lighter(m):
    """What street lamps are lit with: an ash pole with a brass head, a wick that burns behind holes in it, and a hook for the
    little doors. The fist is at 0, and its tip points to -z, 1.75 m from there."""
    wood = {"colour": "#8b7350", "surf": TIMBER, "rough": 0.75, "along": 2, "tint": lambda v: (0.80 + 0.34 * noise3(v * [50, 50, 5], 513))[:, None] * (1 - 0.30 * np.exp(-((v[:, 2] / 0.22) ** 2)))[:, None]}
    m.tube([(0, 0, 0.62), (0.003, 0, 0.05), (0, 0.001, -0.75), (0, 0, -1.56)], [0.0150, 0.0145, 0.0125, 0.0105], 10, **wood)
    m.lathe([(0.0155, -0.004), (0.0165, 0.004), (0.0165, 0.045), (0.0150, 0.052)], (0, 0, 0.625), rot(x=-90), 10, colour="#6d6f6a", surf=METAL, metal=0.7, rough=0.5)
    brass = {"colour": "#a98a45", "surf": METAL, "metal": 0.85, "rough": 0.35}
    m.lathe([(0.0108, 0), (0.0145, 0.004), (0.0145, 0.075), (0.0120, 0.085), (0.0120, 0.110), (0.0190, 0.122), (0.0190, 0.168), (0.0150, 0.176)], (0, 0, -1.54), rot(x=-90), 12, **brass)
    m.tube([(0.015, 0, -1.565), (0.032, 0, -1.60), (0.036, 0, -1.655), (0.026, 0, -1.690), (0.018, 0, -1.672)], [0.0045, 0.0045, 0.0045, 0.004, 0.003], 6, **brass)
    m.ball((0.0125, 0.0125, 0.026), (0, 0, -1.735), None, 6, 8, colour="#ffd79a", surf=PAINT, flag="glow", least=1.0, tint=lambda v: 1.6 * np.ones(len(v)))
    m.lamp((0, 0, -1.74), colour="#ffb765", bright=0.55, reach=5.0, glow=0.26, flicker=0.45)


def netting(m):
    """The net of the oil, gathered up as well as one can gather up a net. Held in both arms."""
    half, mid = vec(0.40, 0.17, 0.22), vec(0, 0.175, 0)
    m.ball(tuple(half * 0.62), tuple(mid - vec(0, 0.02, 0)), None, 6, 10, colour="#54452f", surf=SACK, rough=1.0)

    def crumpled(u, v):
        """Where a knot of it has ended up: neighbours stay neighbours, but the sheet is folded over and over."""
        n = noise3(np.array([[u * 1.5 + 3, 0.2, v * 1.5], [u * 1.7, 5.2, v * 1.7 + 7], [u * 1.6 + 9, 9.0, v * 1.6]]), 514)
        q = (n - 0.5) * 6.5
        q = q / math.sqrt(1 + float(q @ q)) * 1.04
        # It sags over the arms at both ends.
        return mid + half * q - vec(0, 0.13 * max(0.0, abs(q[0]) - 0.55), 0)

    lines, fine = np.linspace(-1.6, 1.6, 14), np.linspace(-1.6, 1.6, 40)
    for swap in (False, True):
        for i, a in enumerate(lines):
            edge = i in (0, len(lines) - 1)
            m.tube([crumpled(*((a, b) if swap else (b, a))) for b in fine], 0.0135 if edge else 0.0080, 5 if edge else 4, colour="#7f6a44" if edge else "#8f7850", surf=SACK, rough=0.95, smooth=100, least=0.22)


def ear(m, at, r, size, colour=ORANGE):
    """What Dagny has painted on the half that listens, with what was left in the tin from the pad. Lies like `hand`."""
    strokes = (
        [(-0.17, 0.02), (-0.21, 0.24), (-0.07, 0.45), (0.16, 0.44), (0.29, 0.22), (0.22, -0.03), (0.10, -0.18), (0.05, -0.38), (-0.10, -0.46), (-0.20, -0.36)],
        [(-0.06, 0.12), (-0.02, 0.27), (0.11, 0.26), (0.14, 0.10), (0.03, -0.02), (-0.03, -0.14)],
    )
    for k, stroke in enumerate(strokes):
        q = np.asarray(stroke)
        t = np.linspace(0, len(q) - 1, 6 * len(q))
        # Round through all of its points, as a brush goes.
        i = np.clip(t.astype(int), 0, len(q) - 2)
        u = (t - i)[:, None]
        a, b, c, d = q[np.maximum(i - 1, 0)], q[i], q[i + 1], q[np.minimum(i + 2, len(q) - 1)]
        line = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u**2 + (3 * b - a - 3 * c + d) * u**3)
        tan = unit(np.gradient(line, axis=0))
        side = np.stack([-tan[:, 1], tan[:, 0]], 1)
        # The brush was full when it set out.
        wide = np.interp(t, (0, 0.4, len(q) - 1.5, len(q) - 1), (0.030, 0.046, 0.034, 0.012))[:, None]
        edges = [np.column_stack([(line + s * wide * side) * size, np.full(len(t), 0.003)]) @ r.T + vec(*at) for s in (1, -1)]
        rows = np.stack(edges, 1)
        m.add(rows.reshape(-1, 3), [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(len(t) - 1)], n=np.tile(r @ vec(0, 0, 1), (2 * len(t), 1)), colour=colour, surf=PAINT, rough=0.6)
        if k == 0:
            # It has run a little.
            x, y = line[-8] * size
            run = [(x - 0.006, y), (x + 0.006, y), (x + 0.004, y - 0.05), (x - 0.004, y - 0.05)]
            m.add(np.column_stack([run, np.full(4, 0.003)]) @ r.T + vec(*at), [(3, 2, 1, 0)], n=np.tile(r @ vec(0, 0, 1), (4, 1)), colour=colour, surf=PAINT, rough=0.6)


def receiver(m):
    """Half a radio in a crate, with half a lid: one sees the brown felt that it lies in, and its loudspeaker."""
    w, h, l = 0.74, 0.52, 0.56
    crate(m, (w, h, l), "#9a8660", 71, mark=ear)
    # And on the front, large, for whoever unloads it.
    ear(m, (0, 0.07 + (h - 0.07) / 2, -l / 2 + 0.028 - 0.002), rot(y=180), 0.33)
    straps(m, w, h, l, "#5a5136", (-0.33, 0.33))
    # A roll of wire is tied on top. It is the aerial.
    for k, (r, y) in enumerate(((0.125, 0.012), (0.120, 0.030), (0.127, 0.047))):
        a = np.linspace(0, 2 * math.pi, 27) + k
        m.tube([(0.02 + r * math.cos(q), h + y + 0.004 * math.sin(3 * q + k), 0.01 + r * math.sin(q)) for q in a], 0.010, 6, caps=False, colour="#a8703f", surf=METAL, metal=0.8, rough=0.4)
    for q in (0.5, 2.6, 4.7):
        x, z = 0.02 + 0.124 * math.cos(q), 0.01 + 0.124 * math.sin(q)
        m.box((0.045, 0.07, 0.02), (x, h + 0.03, z), rot(y=-math.degrees(q)), 0.004, colour="#a98f5e", surf=SACK, rough=0.95)


def roll(m, at, r, half, colour, seed):
    """A length of cloth, rolled up, along z."""
    rng = np.random.default_rng(seed)
    x, y, z = at
    c = np.asarray(shades(rng, colour, 0.07))
    look = {"surf": CLOTH, "rough": 0.95}
    m.lathe([(0, -half), (r * 0.90, -half), (r, -half + 0.012), (r * 1.005, 0), (r, half - 0.012), (r * 0.90, half), (0, half)], (x, y, z), rot(x=90), 16, colour=c, tint=lambda p: 0.86 + 0.24 * noise3(p * vec(9, 9, 2.5), seed), **look)
    a0 = rng.uniform(0, 6)
    for s in (-1, 1):
        spiral = [(x + q * math.cos(a0 + 26 * q / r), y + q * math.sin(a0 + 26 * q / r), z + s * (half + 0.001)) for q in np.linspace(r * 0.14, r * 0.90, 44)]
        m.tube(spiral, 0.0032, 3, caps=False, colour=c * 0.55, **look)
    # Where it ends one sees the edge.
    q = rng.uniform(0.5, 2.6)
    p = [[(x + e * math.cos(q + b), y + e * math.sin(q + b), k * half * 0.98 + z) for k in (-1, 0, 1)] for e, b in ((r + 0.001, 0.30), (r + 0.006, 0.02), (r + 0.001, -0.01))]
    m.grid(p, both=True, colour=c * 1.06, smooth=20, **look)


def bolts(m):
    """Ten lengths of what they weave in Teasel, on a pallet. Hedda has asked for blue."""
    pallet(m, 0.96, 0.80, seed=74)
    r, half = 0.100, 0.36
    blue, sky = "#3f618c", "#87a3ba"
    colours = iter((blue, sky, blue, blue, blue, "#a8402f", blue, sky, "#d3a83a", blue))
    step = r * math.sqrt(3)
    low = 0.134 + r
    for row in range(4):
        for i in range(4 - row):
            roll(m, ((i - (3 - row) / 2) * 2 * r, low + row * step, 0.012 * math.sin(row * 5 + i * 3)), r, half, next(colours), 740 + row * 4 + i)
    # Two bands over the lot, down to the pallet, and a chock on either side.
    e, top = r + 0.005, low + 3 * step
    arc = lambda cx, cy, a, b: [(cx + e * math.cos(q), cy + e * math.sin(q)) for q in np.radians(np.linspace(a, b, 5))]
    over = [(-3 * r - e, 0.12), *arc(-3 * r, low, 180, 150), *arc(0, top, 150, 30), *arc(3 * r, low, 30, 0), (3 * r + e, 0.12)]
    for z in (-0.20, 0.20):
        m.grid([[(x, y, z - 0.022), (x, y, z + 0.022)] for x, y in over], flip=True, colour="#8a7a4c", surf=CLOTH, rough=0.9, smooth=50)
        m.box((0.05, 0.035, 0.05), (-0.255, low + 1.45 * step, z), rot(z=60), 0.004, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)
    for s in (-1, 1):
        m.box((0.05, 0.06, 0.74), (s * (3 * r + e + 0.028), 0.163, 0), None, 0.004, colour=OLDWOOD, surf=PLANKS, rough=0.9)


# A tub of paint: across the inside of its staves, from the sack it stands on to the boards of its bottom, how deep it is
# filled and how far that is below its rim. The same numbers are in src/features/paint/dyes.ts.
TUB = {"half": 0.2135, "floor": 0.080, "deep": 0.24, "rim": 0.045}
STAVES = 16


def tub(m):
    """Out of the dye house. Sixteen staves, two hoops, a loop of rope on either side, and no lid. It stands on a folded
    sack, so that it does not slide, and every vat they have has run down its outside."""
    half, floor, thick = TUB["half"], TUB["floor"], 0.021
    top = floor + TUB["deep"] + TUB["rim"]
    rng = np.random.default_rng(710)
    for k, (w, turn) in enumerate(((0.60, 3), (0.565, -5))):
        t = np.linspace(0, 2 * math.pi, 65)
        # Square, with round corners and edges that are not quite straight.
        out = w / 2 * (np.abs(np.cos(t)) ** 7 + np.abs(np.sin(t)) ** 7) ** (-1 / 7) * (1 + 0.014 * np.sin(5 * t + k) + 0.010 * np.sin(11 * t + 2 * k))
        out[-1] = out[0]
        with m.put(0.008 - 0.01 * k, 0.018 * k, 0.01 * k - 0.006, turn):
            rows = [[(d + out[i] * q) * np.array([math.cos(e), 0, -math.sin(e)]) + np.array([0, y + 0.0022 * math.sin(4 * e + 9 * q), 0]) for i, e in enumerate(t)] for d, q, y in ((-0.006, 1, 0.003), (0, 1, 0.009), (-0.003, 1, 0.016), (-0.010, 1, 0.0195), (0, 0.8, 0.0195), (0, 0.35, 0.0195))]
            m.grid(np.array(rows), colour=("#a08a5e", "#ab9568")[k], surf=SACK, rough=0.95, tint=grime(0, 0.05, 0.25, 0.25, 711 + k))
    foot = 0.036
    step = 2 * math.pi / STAVES
    wide = 2 * (half + thick) * math.tan(step / 2)
    for i in range(STAVES):
        a = (i + 0.5) * step
        ear = i in (3, 11)
        high = top - foot + (0.082 if ear else rng.uniform(-0.004, 0.0))
        r = half + thick / 2
        m.box((thick, high, wide * 0.996), (r * math.cos(a), foot + high / 2, r * math.sin(a)), rot(y=-math.degrees(a)), 0.004, colour=shades(rng, "#8d6f49", 0.14), surf=PLANKS, rough=0.78, along=1, tint=grime(foot, 0.24, 0.30, 0.22, 720 + i))
        if not ear:
            continue
        # Through two holes, and a knot on the inside.
        out = np.array([math.cos(a), 0, math.sin(a)])
        side = np.array([-math.sin(a), 0, math.cos(a)])
        hang = [(-0.012, 0.030, 0.048), (0.030, 0.030, 0.049), (0.050, 0.026, 0.030), (0.058, 0.024, 0.0), (0.050, 0.026, -0.030), (0.030, 0.030, -0.049), (-0.012, 0.030, -0.048)]
        line = [tuple(out * (half + thick * 0.5 + o * 0.9) + side * (e * 0.56) + np.array([0, top + 0.006 + u, 0])) for o, u, e in hang]
        m.tube(line, 0.0085, 7, colour="#b9a272", surf=SACK, rough=0.95)
        for e in (-0.027, 0.027):
            m.ball(0.0155, tuple(out * (half - 0.012) + side * e + np.array([0, top + 0.036, 0])), None, 6, 9, colour="#ad9666", surf=SACK, rough=0.95)
    # Years of every colour have dried on the inside.
    crust = [(half - 0.0012, top - 0.010), (half - 0.0012, top - 0.05), (half - 0.0012, floor), (0, floor)]
    m.lathe(crust, (0, 0, 0), None, STAVES, inside=True, smooth=10, colour="#57544f", surf=PAINT, rough=0.55, least=0.35, tint=lambda q: 0.7 + 0.6 * noise3(q * 16, 712))
    for y in (foot + 0.045, top - 0.085):
        out = (half + thick) / math.cos(step / 2)
        m.lathe([(out - 0.002, y - 0.015), (out + 0.0022, y - 0.014), (out + 0.0026, y + 0.013), (out - 0.002, y + 0.014)], (0, 0, 0), None, STAVES, smooth=20, colour="#3d3a37", surf=IRON, metal=0.55, rough=0.6)
    # What ran down it, and stayed there.
    for i, u, w, long, c in ((0, 0.2, 0.011, 0.16, "#2f4f7e"), (1, -0.5, 0.007, 0.09, "#2f4f7e"), (1, 0.4, 0.014, 0.23, "#96382a"), (5, 0.1, 0.012, 0.12, "#c79a33"), (6, -0.3, 0.008, 0.21, "#c79a33"), (6, 0.5, 0.006, 0.08, "#2f4f7e"), (8, 0.0, 0.016, 0.19, "#96382a"), (9, -0.4, 0.008, 0.10, "#5f7236"), (12, 0.3, 0.013, 0.22, "#2f4f7e"), (13, -0.2, 0.009, 0.13, "#c79a33"), (14, 0.35, 0.011, 0.17, "#96382a"), (15, -0.45, 0.007, 0.07, "#5f7236")):
        a = (i + 0.5) * step
        run = [[(back * math.cos(a) - (u * wide * 0.5 + k * w * 1.5) * math.sin(a), top + 0.0012, back * math.sin(a) + (u * wide * 0.5 + k * w * 1.5) * math.cos(a)) for k in (-1, 0, 1)] for back in (half + 0.003, half + thick - 0.002)]
        for q in np.linspace(0, 1, 10):
            e = w * (0.5 + 0.9 * (1 - q) ** 5 + 0.36 * math.exp(-(((q - 0.87) / 0.09) ** 2)) + 0.1 * math.sin(q * 15 + i * 7)) * (1 if q < 0.97 else 0.4)
            y = top - 0.0035 - q * long
            near = min(abs(y - foot - 0.045), abs(y - top + 0.085))
            r = half + thick + 0.0012 + 0.0052 * smooth(0.024, 0.014, near)
            run.append([(r * math.cos(a) - (u * wide * 0.5 + k * e) * math.sin(a), y, r * math.sin(a) + (u * wide * 0.5 + k * e) * math.cos(a)) for k in (-1, 0, 1)])
        m.grid(run, both=True, colour=c, surf=PAINT, rough=0.35, least=0.5)


def paint(m):
    """What is in it, white to be tinted. Its top is at 0, so that it can go down and lean over. It climbs a little at the
    wood, and there are threads in it where it has been stirred."""
    r = TUB["half"] / math.cos(math.pi / STAVES) - 0.0022
    rings = [(r, -0.008), (r, 0.0014), (r - 0.006, 0.0002), *((r * q, 0.0) for q in (0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0))]

    def threads(q):
        far = np.hypot(q[:, 0], q[:, 2])
        turn = np.arctan2(q[:, 2], q[:, 0]) + 26 * far
        return np.clip(0.93 + 0.07 * np.sin(turn * 2 + 3 * noise3(q * 14, 731)) - 0.10 * smooth(r - 0.012, r, far), 0.6, 1)

    m.lathe(rings, (0, 0, 0), None, STAVES * 3, colour="#ffffff", surf=PAINT, rough=0.13, tint=threads, least=0.75)


def splat(m):
    """A puddle of it that has dried on the floor, a metre from its middle to its edge and a metre high, to be made small
    and flat. White, like the paint."""
    a = np.linspace(0, 2 * math.pi, 49)
    edge = 1 + 0.13 * np.sin(3 * a + 0.6) + 0.10 * np.sin(5 * a + 2.1) + 0.07 * np.sin(8 * a + 4) + 0.05 * np.sin(13 * a + 1)
    edge[-1] = edge[0]
    white = {"colour": "#ffffff", "surf": PAINT, "rough": 0.3, "least": 0.6}
    rows = [[(edge[i] * q * math.cos(t), y, -edge[i] * q * math.sin(t)) for i, t in enumerate(a)] for q, y in ((1, 0.0), (0.985, 0.7), (0.95, 1.0), (0.7, 0.9), (0.4, 0.86), (0, 0.85))]
    m.grid(np.array(rows), tint=lambda q: 0.86 + 0.14 * noise3(q * 3.1, 740), **white)
    # And what flew further.
    for t, far, big in ((0.35, 1.42, 0.085), (0.62, 1.30, 0.05), (1.9, 1.36, 0.10), (2.15, 1.62, 0.045), (3.7, 1.33, 0.06), (4.4, 1.50, 0.095), (4.6, 1.78, 0.04), (5.5, 1.40, 0.055)):
        with m.put(far * math.cos(t), 0, -far * math.sin(t), r=rot(y=math.degrees(t))):
            m.lathe([(big, 0), (big * 0.93, 0.7), (big * 0.7, 1.0), (0, 1.0)], (0, 0, 0), None, 9, **white)


# What is wet on a brush and in a pot. It takes on the colour of what they paint with, see src/view/dye.ts.
WET = {"colour": "#e6ddca", "surf": OILSKIN, "rough": 0.25, "least": 0.45}


def brush(m):
    """Dagny's, a hand wide, held like the hammer: the handle along -z. It is broad along x and thin along y."""
    wood = {"colour": "#a8402f", "surf": PAINT, "rough": 0.4}
    outline = [(0.0085, 0.062), (0.0125, 0.050), (0.0150, 0.020), (0.0118, -0.015), (0.0125, -0.050), (0.0180, -0.078), (0.0220, -0.098)]
    m.tube([(0, 0, z) for _, z in outline], [r for r, _ in outline], 10, squash=0.5, **wood)
    m.box((0.104, 0.023, 0.044), (0, 0, -0.118), None, 0.003, colour="#a9aaa4", surf=METAL, metal=0.85, rough=0.32)
    for x in (-0.034, 0.0, 0.034):
        for s in (-1, 1):
            m.ball((0.003, 0.0018, 0.003), (x, s * 0.0118, -0.118), None, 4, 7, colour="#6f6f6a", surf=METAL, metal=0.8, rough=0.4)
    m.box((0.100, 0.019, 0.036), (0, 0, -0.155), None, 0.002, colour="#2b241d", surf=HAIR, rough=0.8, along=2)
    m.box((0.102, 0.022, 0.050), (0, 0, -0.193), None, 0.006, tint=lambda q: 0.85 + 0.25 * noise3(q * np.array([160, 60, 12]), 751), **WET)


def paint_pot(m):
    """For the left hand: an old tin with a wire to carry it by. It hangs down from the fist, and has run over."""
    tin = {"surf": METAL, "metal": 0.8, "rough": 0.42}
    r, low, high = 0.078, -0.325, -0.165
    m.lathe([(0, low), (r, low), (r + 0.002, low + 0.004), (r, low + 0.008), (r, high - 0.008), (r + 0.003, high - 0.003), (r + 0.001, high), (r - 0.006, high - 0.002)], (0, 0, 0), None, 26, smooth=35, colour="#9ea19c", tint=grime(low, high, 0.25, 0.2, 760), **tin)
    m.lathe([(r - 0.006, high - 0.002), (r - 0.0065, low + 0.03), (0, low + 0.03)], (0, 0, 0), None, 26, inside=True, **WET)
    m.lathe([(r - 0.0062, high - 0.052), (r * 0.5, high - 0.053), (0, high - 0.053)], (0, 0, 0), None, 26, **{**WET, "rough": 0.14})
    bow = [(0, -0.006 + (1 - math.sin(t)) * (high - 0.022), (r + 0.004) * math.cos(t)) for t in np.linspace(0, math.pi, 15)]
    m.tube(bow, 0.0021, 6, colour="#6f716c", **tin)
    for s in (-1, 1):
        m.ball((0.008, 0.008, 0.004), (0, high - 0.028, s * (r + 0.003)), None, 5, 8, colour="#8a8c87", **tin)
    for a, w, long in ((0.5, 0.012, 0.13), (1.0, 0.007, 0.07), (2.3, 0.010, 0.15), (3.6, 0.014, 0.12), (4.1, 0.007, 0.16), (5.4, 0.009, 0.06)):
        run = []
        for q in np.linspace(0, 1, 8):
            e = w * (0.5 + 0.9 * (1 - q) ** 5 + 0.34 * math.exp(-(((q - 0.86) / 0.10) ** 2))) * (1 if q < 0.97 else 0.4) / r
            out = r + 0.0016 + 0.0026 * smooth(0.10, 0.0, q)
            run.append([(out * math.cos(a + k * e), high + 0.001 - q * long, out * math.sin(a + k * e)) for k in (-1, 0, 1)])
        m.grid(run, both=True, **WET)


# A bucket: across its rim and its bottom, and how deep it is. Who carries one has a hand on either ear, and nought is
# between those. The same numbers are in src/view/figure.ts and src/features/ferry/view.ts.
BUCKET = {"rim": 0.145, "foot": 0.112, "deep": 0.27}


def bucket(m):
    """Twelve staves, two hoops, two ears and a bit of rope between them that has slipped down on one side."""
    rim, foot, deep = BUCKET["rim"], BUCKET["foot"], BUCKET["deep"]
    rng = np.random.default_rng(750)
    n, thick = 12, 0.014
    lean = math.degrees(math.atan2(rim - foot, deep))
    for i in range(n):
        a = i * 360 / n
        ear = i % 6 == 0
        high = deep / math.cos(math.radians(lean)) + (0.050 if ear else rng.uniform(-0.003, 0.001))
        with m.put(0, -deep, 0, r=rot(y=-a)):
            r = (rim + foot) / 2 - thick / 2 + (0.025 * math.tan(math.radians(lean)) if ear else 0)
            m.box((thick, high, 2 * rim * math.tan(math.pi / n) * 0.985), (r, high / 2, 0), rot(z=-lean), 0.003, colour=shades(rng, "#9a7f55", 0.12), surf=PLANKS, rough=0.82, along=1, tint=grime(-deep, -deep + 0.11, 0.5, 0.2, 751 + i))
    m.lathe([(rim - thick - 0.001, -0.004), (foot - thick * 0.6, -deep + 0.030), (0, -deep + 0.030)], (0, 0, 0), None, 24, inside=True, smooth=40, colour="#6a5b43", surf=PLANKS, rough=0.5, least=0.3)
    m.lathe([(0, -deep + 0.016), (foot - thick * 0.4, -deep + 0.016)], (0, 0, 0), rot(), 24, colour="#6a5b43", surf=PLANKS, rough=0.9)
    for y, r in ((-deep + 0.045, foot + (rim - foot) * 0.045 / deep), (-0.060, rim - (rim - foot) * 0.060 / deep)):
        m.lathe([(r * 1.03 - 0.001, y - 0.011), (r * 1.03 + 0.0032, y - 0.010), (r * 1.03 + 0.0042, y + 0.010), (r * 1.03 - 0.001, y + 0.011)], (0, 0, 0), None, 24, smooth=30, colour="#3d3a37", surf=IRON, metal=0.55, rough=0.6)
    line = [(-0.136, 0.030, 0), (-0.156, 0.030, -0.006), (-0.160, 0.012, -0.050), (-0.128, -0.034, -0.110), (-0.060, -0.066, -0.150), (0.010, -0.074, -0.157), (0.075, -0.062, -0.145), (0.136, -0.030, -0.102), (0.162, 0.014, -0.046), (0.156, 0.030, -0.006), (0.136, 0.030, 0)]
    m.tube(line, 0.0075, 7, colour="#b9a272", surf=SACK, rough=0.95)
    for s in (-1, 1):
        m.ball(0.013, (s * 0.131, 0.030, 0), None, 6, 8, colour="#ad9666", surf=SACK, rough=0.95)


def rope(m):
    """Forty-six metres of it, from the cellar of the bakery: over one shoulder, across the chest, and under the other arm.
    The top of the shoulder is at nought."""
    rng = np.random.default_rng(760)
    way = np.array([(0, 0.004, 0), (0.055, -0.120, -0.128), (0.155, -0.300, -0.172), (0.265, -0.460, -0.150), (0.345, -0.560, -0.020), (0.285, -0.480, 0.128), (0.165, -0.310, 0.168), (0.060, -0.125, 0.132)])
    # A ring through these, smooth.
    k = np.linspace(0, 1, 32, endpoint=False) * len(way)
    i, f = np.floor(k).astype(int), (k % 1)[:, None]
    a, b, c, d = (way[(i + j) % len(way)] for j in (-1, 0, 1, 2))
    ring = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
    out = unit(ring - ring.mean(0))
    for turn in range(12):
        # They lie beside each other on the shoulder, and hang a little apart below.
        side, high = (turn % 4 - 1.5) * 0.020, (turn // 4) * 0.021
        low = smooth(0, -0.5, ring[:, 1])[:, None]
        p = ring + out * (high + low * rng.uniform(0.0, 0.055)) + vec(0.9, 0.44, 0) * side * (1 + 0.5 * low) + rng.uniform(-0.004, 0.004, ring.shape)
        m.tube(np.concatenate([p, p[:2]]), 0.0115, 5, caps=False, colour=shades(rng, "#8f7850", 0.08), surf=SACK, rough=0.95, smooth=100)
    # Its end is wound round all of them, where it lies on the chest.
    q = ring[7] * 0.5 + ring[8] * 0.5
    along = unit(ring[8] - ring[7])
    u = unit(np.cross(along, vec(0, 0, 1)))
    w = np.cross(along, u)
    a = np.linspace(0, 2 * math.pi * 4, 49)
    m.tube([q + out[7] * 0.03 + along * (s / a[-1] - 0.5) * 0.085 + u * 0.062 * math.cos(s) + w * 0.046 * math.sin(s) for s in a], 0.0105, 5, colour="#7f6a44", surf=SACK, rough=0.95, smooth=100)


# A pane of window glass: how wide and how high, and how far above its lower edge one holds it. Also in src/features/glass.
PANE = {"wide": 0.84, "high": 1.06, "held": 0.66}
# What is carried in the arms is held so far above 0, by its sides. See src/view/figure.ts.
HELD = 0.16
CUT = "#a9d0b8"  # where glass is cut, one sees how green it is


def glass(m, points, colour="#b3ccbd"):
    """A flat piece of glass with these corners, in the plane of z = 0. One sees it from both sides."""
    p = np.array([(x, y, 0.0) for x, y in points])
    m.add(p, [(0, i, i + 1) for i in range(1, len(p) - 1)], uv=p[:, :2], n=np.tile((0.0, 0.0, 1.0), (len(p), 1)), colour=colour, surf=PAINT, rough=0.05, metal=0.7, flag="glass", least=1.0)


def rim(m, points, r=0.0032):
    """A cut edge of it."""
    m.tube([(x, y, 0) for x, y in points], r, 4, colour=CUT, surf=PAINT, rough=0.22, smooth=10, least=0.75)


def stroke(m, a, b, wide, seed, **k):
    """Whitewash on both sides of the glass, put there so that nobody walks into it."""
    rng = np.random.default_rng(seed)
    a, b = vec(*a, 0), vec(*b, 0)
    across = unit(np.cross(b - a, (0, 0, 1)))
    rows = []
    for i, t in enumerate(np.linspace(0, 1, 9)):
        half = wide / 2 * (0.55 if i in (0, 8) else rng.uniform(0.82, 1.1))
        bow = across * 0.014 * math.sin(t * 2.6 + seed)
        rows.append([a + (b - a) * t + bow - across * half, a + (b - a) * t + bow + across * half])
    for s in (-1, 1):
        flat = [[p + vec(0, 0, 0.0016 * s) for p in row] for row in rows]
        m.grid(flat if s > 0 else [row[::-1] for row in flat], colour="#f4f2ea", surf=PAINT, rough=0.95, least=1.0, **k)


def pane(m):
    """One pane, upright, to be carried before oneself. It was marked with a cross when it was cut."""
    half, low = PANE["wide"] / 2, HELD - PANE["held"]
    high = low + PANE["high"]
    corners = [(-half, low), (half, low), (half, high), (-half, high)]
    glass(m, corners)
    for i in range(4):
        rim(m, [corners[i], corners[(i + 1) % 4]])
    mid = (low + high) / 2
    stroke(m, (-0.25, mid - 0.30), (0.24, mid + 0.32), 0.042, 578)
    stroke(m, (-0.24, mid + 0.31), (0.25, mid - 0.29), 0.040, 579)


def pane_broken(m):
    """What is left of one: teeth along the bottom, a long splinter at one side, and the rest in the straw."""
    rng = np.random.default_rng(580)
    half, low = PANE["wide"] / 2, HELD - PANE["held"]
    line = [(-half, 0.94), (-0.385, 0.99), (-0.33, 0.63), (-0.30, 0.46), (-0.235, 0.31), (-0.17, 0.36), (-0.10, 0.17), (-0.03, 0.12), (0.03, 0.24), (0.075, 0.40), (0.13, 0.22), (0.20, 0.09), (0.27, 0.14), (0.325, 0.34), (0.37, 0.29), (half, 0.50)]
    top = [(x, low + y) for x, y in line]
    for (ax, ay), (bx, by) in zip(top[:-1], top[1:]):
        glass(m, [(ax, low), (bx, low), (bx, by), (ax, ay)])
    rim(m, top, 0.0026)
    for s, y in ((-1, top[0][1]), (1, top[-1][1])):
        rim(m, [(s * half, low), (s * half, y)])
    rim(m, [(-half, low), (half, low)])
    for i in range(9):
        x, size = rng.uniform(-0.36, 0.36), rng.uniform(0.03, 0.085)
        turn = rot(x=rng.uniform(-38, 38), y=rng.uniform(-14, 14), z=rng.uniform(0, 360))
        with m.put(x, low + 0.03 + size * 0.4, rng.uniform(-0.012, 0.012), r=turn):
            a = [(size * math.cos(q), size * math.sin(q) * rng.uniform(0.5, 1)) for q in sorted(rng.uniform(0, 2 * math.pi, 3))]
            glass(m, a)
            rim(m, [*a, a[0]], 0.0016)


# The panes stand in the crate side by side, this far apart along x, and this high above the ground. Also in src/features/glass.
STAND = {"apart": 0.046, "low": 0.105}


def glass_crate(m):
    """A crate for window glass: narrow, on feet that reach out further, and open at the top. Six panes stand in it on edge, in
    straw. Its thin side lies along x."""
    rng = np.random.default_rng(577)
    w, l, top = 0.42, 0.98, 0.95
    pine = lambda along, seed, much=0.10: {"colour": shades(rng, "#b9a273", much), "surf": PLANKS, "rough": 0.84, "along": along, "tint": grime(0.02, 0.5, 0.34, 0.14, seed)}
    for s in (-1, 1):
        m.box((0.60, 0.065, 0.085), (0, 0.0325, s * 0.34), None, 0.004, **{**pine(0, 581), "colour": shades(rng, OLDWOOD)})
        for e in (-1, 1):
            m.box((0.042, top - 0.10, 0.042), (s * (w / 2 - 0.021), 0.088 + (top - 0.10) / 2, e * (l / 2 - 0.045)), None, 0.003, **pine(1, 582))
        for i, y in enumerate((0.165, 0.405, 0.645, 0.885)):
            m.box((0.018, 0.088, l), (s * (w / 2 + 0.009), y, rng.uniform(-0.004, 0.004)), rot(x=rng.uniform(-0.7, 0.7)), 0.003, **pine(2, 583 + i, 0.16))
            for e in (-1, 1):
                for d in (-0.02, 0.02):
                    m.lathe([(0, 0.0015), (0.005, 0)][::-1], (s * (w / 2 + 0.0182), y + d, e * (l / 2 - 0.045)), rot(z=-90 * s), 6, colour="#4b453b", surf=METAL, metal=0.5, rough=0.6)
    for i in range(3):
        m.box((0.130, 0.020, l - 0.04), (-0.138 + i * 0.138, 0.076, 0), None, 0.003, **pine(2, 587))
    for e in (-1, 1):
        face = l / 2 - 0.012
        for i in range(3):
            m.box((0.131, top - 0.10, 0.018), ((i - 1) * 0.137, 0.088 + (top - 0.10) / 2, e * face), None, 0.003, **pine(1, 590 + i, 0.14))
        for y in (0.185, 0.865):
            m.box((w + 0.012, 0.072, 0.019), (0, y, e * (face + 0.0188)), None, 0.003, **pine(0, 593))
        fragile(m, (0, 0.525, e * (face + 0.0108)), rot(y=0 if e > 0 else 180))
        # A comb at each end keeps them from knocking together. So it was meant.
        m.box((w - 0.05, 0.05, 0.022), (0, top - 0.075, e * 0.442), None, 0.003, **pine(0, 594))
        for i in range(7):
            m.box((0.030, 0.045, 0.060), ((i - 3) * STAND["apart"], top - 0.070, e * 0.405), None, 0.003, **pine(0, 595))
    straw = "#c2a765"
    bed = lambda x, z: 0.10 + 0.085 * float(noise3(np.array([[x * 9, 3.0, z * 7]]), 596)[0])
    m.grid([[(x, bed(x, z), z) for z in np.linspace(-0.45, 0.45, 13)] for x in np.linspace(-0.185, 0.185, 6)], colour=straw, surf=HAY, rough=0.98, smooth=80, least=0.4, tint=lambda q: 0.78 + 0.4 * noise3(q * 9, 597))
    out = []
    for _ in range(54):
        s, z = rng.choice((-1, 1)), rng.uniform(-0.42, 0.42)
        y = rng.choice((0.245, 0.285, 0.325, 0.49, 0.56, 0.73, 0.80, 0.965), p=(0.17, 0.17, 0.13, 0.12, 0.11, 0.09, 0.07, 0.14))
        out.append(((s * (w / 2 - 0.012), y + rng.uniform(-0.03, 0.03), z), (s * 0.8, 0.25, rng.uniform(-0.9, 0.9))))
    wisps(m, out, rng, straw, 0.13, 0.0035, 0.5)


def fragile(m, at, r):
    """The sign that everybody knows and nobody minds: a wine glass, through a stencil."""
    ink = {"colour": "#2a2622", "surf": PAINT, "rough": 0.85, "least": 0.85}

    def flat(points):
        p = np.array([(x, y, 0.0) for x, y in points]) @ r.T + vec(*at)
        m.add(p, [(0, i, i + 1) for i in range(1, len(p) - 1)], n=np.tile(r @ vec(0, 0, 1), (len(p), 1)), uv=np.array(points), **ink)

    for s in (-1, 1):
        # Half a bowl each, with the bridge of the stencil between them, and a piece broken out of its edge.
        rim_ = [(0.068, 0.145), (0.062, 0.145)] if s > 0 else [(0.068, 0.145), (0.050, 0.145), (0.043, 0.117), (0.030, 0.139), (0.022, 0.128)]
        bowl = [(0.068 - 0.060 * (1 - math.cos(q)), 0.10 - 0.088 * math.sin(q)) for q in np.linspace(0, math.pi / 2, 6)]
        half = [*rim_, (0.006, 0.128 if s < 0 else 0.145), *bowl[::-1]]
        flat([(s * x, y) for x, y in (half if s < 0 else half[::-1])][:: 1 if s > 0 else 1] if s > 0 else [(-x, y) for x, y in half])
    flat([(-0.007, -0.085), (0.007, -0.085), (0.007, 0.003), (-0.007, 0.003)])
    flat([(-0.052, -0.112), (0.052, -0.112), (0.046, -0.095), (-0.046, -0.095)])


# Oleg's old dough trough: half its length, half its width at the rim and at the floor, the rim, the floor, and its boards.
TROUGH = {"half": 0.475, "rim": 0.275, "foot": 0.200, "high": 0.452, "floor": 0.040, "thick": 0.021}
WOAD = "#3b5a86"
MORSE = {"O": "---", "V": "...-", "E": ".", "R": ".-."}


def trough_lid(m):
    """Three boards and two battens, flat on 0. Somebody has painted on it, with a word she knows by heart."""
    rng = np.random.default_rng(830)
    wood = lambda i: {"colour": shades(rng, "#b59c70", 0.07), "surf": PLANKS, "rough": 0.84, "tint": grime(-1, 0, 0, 0.16, 831 + i)}
    long, wide = 2 * TROUGH["half"] + 0.03, 2 * TROUGH["rim"] + 0.05
    for i in range(3):
        m.box((long - rng.uniform(0, 0.008), 0.021, wide / 3 - 0.003), (rng.uniform(-0.002, 0.002), 0.0105, (i - 1) * wide / 3), rot(x=rng.uniform(-0.35, 0.35)), 0.003, **wood(i))
    for s in (-1, 1):
        m.box((0.062, 0.021, wide - 0.13), (s * 0.30, -0.0105, 0), rot(y=rng.uniform(-1.5, 1.5)), 0.004, **wood(4 + s))
    # Four nails, if one goes by him, and the dents beside them from getting them out the last time.
    for i, (x, z) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        at = (x * (TROUGH["half"] - 0.035), 0.0215, z * (TROUGH["rim"] - 0.005))
        m.lathe([(0, 0.0018), (0.0050, 0.0015), (0.0062, -0.0006)], at, rot(x=rng.uniform(-7, 7), z=rng.uniform(-7, 7)), 9, colour="#4a4744", surf=IRON, metal=0.6, rough=0.5)
    unit_ = 0.0222
    x = -37 * unit_ / 2
    paint_ = {"colour": WOAD, "surf": PAINT, "rough": 0.9, "least": 0.9, "tint": lambda q: 0.85 + 0.35 * noise3(q * 30, 833)}
    for n, letter in enumerate("OVER"):
        for k, sign in enumerate(MORSE[letter]):
            w = (3 if sign == "-" else 1) * unit_
            a, b = x + 0.1 * unit_, x + w - 0.1 * unit_
            z = 0.006 * math.sin(n * 2.1 + k * 1.3)
            ends, rows = 7, []
            for t in np.linspace(0, 1, ends):
                # A brush that is pressed down, drawn along, and lifted.
                half = (0.0125 if sign == "-" else 0.0115) * (math.sqrt(max(0.05, 1 - (2 * t - 1) ** 6)) if sign == "-" else math.sqrt(max(0.05, 1 - (2 * t - 1) ** 2))) * rng.uniform(0.88, 1.1)
                mid = z + 0.004 * math.sin(3 * t + k + n)
                rows.append([(a + (b - a) * t, 0.0222, mid - half), (a + (b - a) * t, 0.0222, mid + half)])
            m.grid(rows, flip=True, **paint_)
            x += w + unit_
        x += 2 * unit_


def trough(m, dish=None):
    """Long, with sides that lean out, so that one can get under the dough. `dish` is what one sees when the lid is off."""
    half, rim_, foot, high, floor, thick = (TROUGH[k] for k in ("half", "rim", "foot", "high", "floor", "thick"))
    rng = np.random.default_rng(820)
    wood = lambda i, much=0.1, along=0: {"colour": shades(rng, "#a9875a", much), "surf": PLANKS, "rough": 0.8, "along": along, "tint": grime(floor - 0.02, 0.17, 0.25, 0.2, 821 + i, (0.98, 0.94, 0.86))}
    lean = math.atan2(rim_ - foot, high - floor)
    tall = math.hypot(rim_ - foot, high - floor)
    for s in (-1, 1):
        for i, (lo, hi) in enumerate(((0, 0.53), (0.535, 1))):
            mid = (lo + hi) / 2
            m.box((2 * half - 0.004, tall * (hi - lo), thick), (0, floor + (high - floor) * mid, s * (foot + (rim_ - foot) * mid - thick / 2)), rot(x=s * math.degrees(lean)), 0.003, **wood(i + s))
        # The ends stick out a little, and have a ledge below the rim, where two people take hold of it.
        q = lambda y, more=0.012: foot + (rim_ - foot) * (y - floor) / (high - floor) + more
        edge = [(-q(floor - 0.012), floor - 0.012), (q(floor - 0.012), floor - 0.012), (q(high), high), (-q(high), high)]
        m.slab(edge, 0.027, (s * (half - 0.0135), 0, 0), rot(y=90), 0.003, **wood(5 + s, along=2))
        m.box((0.030, 0.040, 0.30), (s * (half + 0.013), high - 0.088, 0), None, 0.008, **wood(8 + s, 0.05, 2))
        # What stands on the floor is two pieces across.
        m.box((0.060, 0.032, 2 * foot + 0.05), (s * 0.31, 0.016, 0), None, 0.004, **wood(11 + s, 0.14, 2))
    m.box((2 * half - 0.05, 0.018, 2 * foot), (0, floor - 0.008, 0), None, 0.002, **wood(14))
    if dish is None:
        with m.put(0, high + 0.001, 0, 0.4):
            trough_lid(m)
        return
    fill(m, dish)
    # He puts the lid down on his own side, with the writing outward.
    with m.put(0.05, 0.302, rim_ + 0.140, r=rot(y=3) @ rot(x=68)):
        trough_lid(m)


def fill(m, dish):
    """What forty litres have become on the way."""
    half, rim_, foot, high, floor, thick = (TROUGH[k] for k in ("half", "rim", "foot", "high", "floor", "thick"))
    level = {"cream": 0.345, "whipped": 0.385, "butter": 0.315}[dish]
    wide = foot + (rim_ - foot) * (level - floor) / (high - floor) - thick
    long = half - 0.027
    rng = np.random.default_rng(840)

    def top(x, z):
        """How high it is there: flat, in clouds, or flat between lumps."""
        edge = min((long - abs(x)) / 0.05, (wide - abs(z)) / 0.05, 1)
        q = np.array([[x * 1.0, 0.0, z * 1.0]])
        if dish == "whipped":
            return level + 0.060 * (float(noise3(q * 11, 841)[0]) - 0.45) + 0.030 * (float(noise3(q * 24, 842)[0]) - 0.5) - 0.02 * (1 - edge)
        return level + 0.0035 * (float(noise3(q * 9, 843)[0]) - 0.5) + 0.005 * (1 - edge)

    look = {
        "cream": {"colour": "#efe3c4", "rough": 0.34},
        "whipped": {"colour": "#f6efdf", "rough": 0.72},
        "butter": {"colour": "#e6dcc2", "rough": 0.30},
    }[dish]
    n = (57, 33) if dish == "whipped" else (25, 13)
    m.grid([[(x, top(x, z), z) for z in np.linspace(-wide, wide, n[1])] for x in np.linspace(-long, long, n[0])], surf=PAINT, smooth=85, least=0.45, tint=lambda q: 0.94 + 0.10 * noise3(q * 14, 844), flip=True, **look)
    # How high it has splashed. Four nails do not keep everything in.
    for s in (-1, 1):
        rows = []
        for x in np.linspace(-long, long, 41):
            y = min(high - 0.012, level + 0.020 + 0.055 * float(noise3(np.array([[x * 13, s * 2.0, 0.0]]), 845)[0]))
            at = lambda y_: foot + (rim_ - foot) * (y_ - floor) / (high - floor) - thick - 0.0015
            rows.append([(x, level - 0.01, s * at(level - 0.01)), (x, y, s * at(y))])
        m.grid(rows, flip=s > 0, surf=PAINT, smooth=60, least=0.5, **{**look, "rough": 0.5})
    if dish == "butter":
        for i in range(92):
            x, z = rng.uniform(-long + 0.05, long - 0.05), rng.uniform(-wide + 0.04, wide - 0.04)
            r = rng.uniform(0.018, 0.046) * (1.5 if i < 24 else 1)
            size = (r * rng.uniform(0.9, 1.35), r * rng.uniform(0.55, 0.8), r * rng.uniform(0.85, 1.2))
            # None of them through the side.
            x, z = (float(np.clip(p, half - most, most - half)) for p, half, most in ((x, size[0] + 0.012, long), (z, size[2] + 0.012, wide)))
            lump(m, (x, level - 0.006, z), size, 9, 4, shades(rng, "#e9c258", 0.05), 850 + i, surf=PAINT, square=0.9, least=0.55)
    elif dish == "cream":
        for i in range(22):
            s, x = rng.choice((-1, 1)), rng.uniform(-long + 0.02, long - 0.02)
            r = rng.uniform(0.003, 0.008)
            m.ball((r, r * 0.7, r), (x, level + 0.002, s * (wide - rng.uniform(0.006, 0.03))), None, 3, 7, colour="#f3ead2", surf=PAINT, rough=0.2)
    else:
        # It stands in there by itself.
        with m.put(-0.14, level + 0.17, 0.02, r=rot(y=35) @ rot(x=-76)):
            spoon(m)



def build():
    m = Model()
    m.apart = True
    cart(m)
    m.node("pliers")
    pliers(m)
    # Carried by one end: that one is at the belly.
    m.node("board")
    with m.put(0, 0, -0.43):
        table_top(m)
    # And the same thing where it lies.
    m.node("table-top")
    table_top(m)
    # And on what comes after the drum.
    m.node("table")
    for s in (-1, 1):
        with m.put(0.02 * s, 0, 0.235 * s, 3 * s):
            crate(m, (0.62, 0.70, 0.40), "#8a7f5e", 48 + s, rope=False)
    with m.put(0, 0.699, 0):
        table_top(m)
    # Without the boards, and what becomes of them once there is something better to eat off.
    seats(m)
    # Both halves of a ladder, over the left shoulder: one side lies on it, and the other hangs down outside. Its foot is
    # ahead. The same numbers are in src/features/lineside/view/ladder.ts.
    m.node("bundle")
    bundle(m)
    m.node("ladder")
    with m.put(r=rot(z=-38)):
        with m.put(0, -0.176, -1.85, r=np.array([[0, 0, -1], [-1, 0, 0], [0, 1, 0]], dtype=np.float64)):
            ladder(m, seed=203)
            ladder(m, 0.33, 0.30, -0.066, 204, upper=True)
    # For the arms and the hands of people in a story of their own.
    m.node("basket")
    basket(m)
    m.node("spoon")
    spoon(m)
    m.node("pan")
    pan(m)
    m.node("ladle")
    ladle(m)
    m.node("umbrella")
    umbrella(m)
    # And those of an old woman who goes for mushrooms.
    m.node("parasol")
    umbrella(m, **SILK)
    m.node("parasol-shut")
    furled(m, **SILK)
    m.node("stick")
    stick(m)
    m.node("mushrooms")
    mushrooms(m)
    m.node("strung")
    strung(m)
    # To carry: it hangs down from the hand.
    m.node("lantern")
    lantern(m, 0, -0.36, 0, bright=1.5, reach=10, lift=0)
    m.node("hammer")
    hammer(m)
    m.node("bowl")
    bowl(m)
    m.node("little-spoon")
    little_spoon(m)
    m.node("handset")
    handset(m)
    # With the lid that is off a different pot. It lies on it a little askew.
    m.node("soup")
    hay_box(m)
    with m.put(0.006, HAYBOX["rim"] + 0.006, 0.004, r=rot(z=2.6, x=-2, y=20)):
        pot_lid(m)
    m.node("hats")
    hats(m)
    m.node("armful")
    armful(m)
    m.node("sack")
    sack(m)
    m.node("loaf")
    bakery.bread(m, (0, 0, 0), 0, 301)
    m.node("loaf-cut")
    slices(m)
    m.node("peel")
    peel(m)
    m.node("pole")
    pole(m)
    m.node("lighter")
    lighter(m)
    m.node("netting")
    netting(m)
    m.node("pane")
    pane(m)
    m.node("pane-broken")
    pane_broken(m)
    m.node("glass")
    glass_crate(m)
    m.node("sheetful")
    sheetful(m)
    m.node("tablecloth")
    tablecloth(m)
    m.node("radio")
    radio(m)
    m.node("batteries")
    batteries(m)
    m.node("mast")
    mast(m)
    m.node("receiver")
    receiver(m)
    m.node("cloth")
    bolts(m)
    m.node("peaches")
    tin_crate(m)
    m.node("carved")
    spoon_box(m)
    m.node("cheese")
    cheese_board(m)
    m.node("wares")
    box_of_wares(m)
    m.node("tub")
    tub(m)
    m.node("paint")
    paint(m)
    # Shut, and with the lid off: what shaking has made of the cream.
    m.node("trough")
    trough(m)
    for dish in ("cream", "whipped", "butter"):
        m.node(f"trough-{dish}")
        trough(m, dish)
    m.node("splat")
    splat(m)
    m.node("brush")
    brush(m)
    m.node("bucket")
    bucket(m)
    m.node("rope")
    rope(m)
    m.node("paint-pot")
    paint_pot(m)
    m.node("medicine")
    crate(m, (0.86, 0.62, 0.72), "#d8cfb8", 11, mark=hand)
    straps(m, 0.86, 0.62, 0.72)

    # Plasma travels in a padded white cold box.
    m.node("plasma")
    m.box((0.82, 0.54, 0.62), (0, 0.31, 0), None, 0.035, colour="#e9ebe8", surf=PAINT, rough=0.45)
    m.box((0.85, 0.09, 0.65), (0, 0.60, 0), None, 0.03, colour="#d8641c", surf=PAINT, rough=0.45)
    for s in (-1, 1):
        m.box((0.09, 0.05, 0.6), (s * 0.3, 0.025, 0), None, 0.005, colour="#33352f", surf=RUBBER, rough=0.9)
        m.box((0.10, 0.10, 0.02), (s * 0.24, 0.54, -0.325), None, 0.006, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)
        m.tube([(s * 0.415, 0.42, -0.12), (s * 0.47, 0.42, -0.10), (s * 0.47, 0.42, 0.10), (s * 0.415, 0.42, 0.12)], 0.013, 6, colour="#33352f", surf=RUBBER)
        hand(m, (0, 0.31, s * 0.313), rot(y=0 if s > 0 else 180), 0.34)
    m.box((0.10, 0.06, 0.01), (0.27, 0.40, -0.313), None, 0, colour="#8fd0ff", surf=PAINT, flag="glow")

    m.node("flour")
    flour(m, 4, (0.78, 0.205, 0.40), 3)
    # The same on a bad day: fuller sacks, and one layer more. Its top is where Oleg sits (src/features/heavy/oleg.ts).
    m.node("flour-big")
    flour(m, 5, (0.80, 0.225, 0.42), 5)

    m.node("blankets")
    rng = np.random.default_rng(6)
    for i in range(3):
        for j in range(2):
            c = ("#7b3a2b", "#48586a", "#8a7a4f", "#5c6b4a", "#94826a", "#5b4a63")[(i * 2 + j) % 6]
            m.box((0.44, 0.19, 0.66), ((j - 0.5) * 0.46, 0.10 + i * 0.195, rng.uniform(-0.02, 0.02)), rot(y=rng.uniform(-3, 3)), 0.055, colour=c, surf=CLOTH, rough=0.96)
    straps(m, 0.92, 0.60, 0.68, "#b9a57a")

    m.node("pump")
    pallet(m, 0.96, 0.74, seed=8)
    m.lathe([(0, 0), (0.17, 0), (0.18, 0.02), (0.18, 0.36), (0.15, 0.39), (0, 0.39)], (0.02, 0.42, 0), rot(z=90), 18, colour="#3e6d84", surf=WORN, rough=0.5)
    m.lathe([(0, 0), (0.22, 0.01), (0.25, 0.05), (0.25, 0.12), (0.21, 0.17), (0, 0.18)], (0.10, 0.42, 0), rot(z=-90), 20, colour="#47606b", surf=WORN, rough=0.5, metal=0.2)
    m.tube([(0.20, 0.62, 0), (0.20, 0.82, 0)], [0.08, 0.08], 12, colour="#47606b", surf=WORN, rough=0.5, metal=0.2)
    m.lathe([(0.12, 0), (0.12, 0.03), (0.08, 0.03)], (0.20, 0.81, 0), None, 14, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)
    for x in (-0.28, 0.02):
        m.box((0.09, 0.14, 0.40), (x, 0.21, 0), None, 0.01, colour="#33352f", surf=PAINT, rough=0.6)
    m.box((0.18, 0.13, 0.12), (-0.18, 0.63, 0), None, 0.015, colour="#33352f", surf=PAINT, rough=0.5)

    m.node("tools")
    m.box((0.90, 0.44, 0.52), (0, 0.27, 0), None, 0.02, colour="#5d6440", surf=WORN, rough=0.5)
    m.box((0.92, 0.10, 0.54), (0, 0.52, 0), None, 0.02, colour="#666d47", surf=WORN, rough=0.5)
    for s in (-1, 1):
        m.box((0.08, 0.05, 0.5), (s * 0.34, 0.025, 0), None, 0, colour=OLDWOOD, surf=PLANKS, rough=0.9)
        m.box((0.05, 0.10, 0.02), (s * 0.26, 0.47, -0.275), None, 0.004, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)
        m.tube([(s * 0.45, 0.36, -0.10), (s * 0.50, 0.34, -0.09), (s * 0.50, 0.34, 0.09), (s * 0.45, 0.36, 0.10)], 0.012, 6, colour=STEEL, surf=METAL, metal=0.6)
    m.box((0.7, 0.05, 0.05), (0.02, 0.60, 0.1), rot(y=6), 0.01, colour="#8a6a42", surf=PLANKS, rough=0.8)
    m.box((0.14, 0.05, 0.06), (0.36, 0.61, 0.06), rot(y=6), 0.01, colour=IRONGREY, surf=METAL, metal=0.7, rough=0.5)
    return m
