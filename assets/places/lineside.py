"""What Emil has with him on the far bank of Six Arch, see src/features/lineside: a cart with two wheels, a ladder in two
halves, and what his camp beside the road is made of. Each stands on 0 by itself. Ahead is -z."""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 1.2
GROUND = 0.0

# The cart: how big its wheels are, and how high its bed is. Also in src/features/lineside/view.ts.
WHEEL, BED = 0.45, 0.655
ASH = {"surf": PLANKS, "rough": 0.85}
IRON = {"colour": IRONGREY, "surf": METAL, "metal": 0.65, "rough": 0.55}
RED = "#8f362c"


def cartwheel(m, x, r, seed):
    """Ten spokes, a rim of ash and an iron tyre. It turns about the x axis at (0, r, 0)."""
    rng = np.random.default_rng(seed)
    on = rot(z=90)
    mud = grime(-0.2, 1.0, 0.35, 0.2, seed)
    ring = [(r * 0.86, -0.024), (r * 0.965, -0.026), (r * 0.965, 0.026), (r * 0.86, 0.024), (r * 0.86, -0.024)]
    m.lathe(ring, (x, r, 0), on, 28, colour=shades(rng, "#7c6a4c", 0.06), smooth=40, tint=mud, **ASH)
    m.lathe([(r * 0.965, -0.023), (r, -0.021), (r, 0.021), (r * 0.965, 0.023)], (x, r, 0), on, 28, smooth=40, **IRON)
    m.lathe([(0.0, -0.085), (0.040, -0.085), (0.058, -0.055), (0.070, 0.0), (0.058, 0.055), (0.040, 0.085), (0.0, 0.085)], (x, r, 0), on, 14, colour="#6d5c42", **ASH)
    for s in (-1, 1):
        m.lathe([(0.062, -0.008), (0.066, 0.0), (0.062, 0.008)], (x + s * 0.045, r, 0), on, 14, **IRON)
    for i in range(10):
        a = 2 * math.pi * (i + 0.5) / 10
        long = r * 0.88 - 0.055
        at = vec(x, r, 0) + (0.055 + long / 2) * vec(0, math.cos(a), math.sin(a))
        m.box((0.026, long, 0.036), at, rot(x=math.degrees(a)), 0.005, 0.86, colour=shades(rng, "#8a7753", 0.1), along=1, **ASH)


def coil(m, at, r, thick, turns, seed, **k):
    """A few turns of rope or wire, lying down."""
    rng = np.random.default_rng(seed)
    a = np.linspace(0, 2 * math.pi * turns, 14 * turns + 1)
    q = r + rng.uniform(-1, 1, turns + 1)[(a / (2 * math.pi)).astype(int)] * thick * 1.2
    y = thick + a / (2 * math.pi) * thick * 1.1
    p = np.stack([at[0] + q * np.cos(a), at[1] + y, at[2] + q * np.sin(a)], 1)
    m.tube(p, thick, 5, **k)


def cart(m):
    m.node("cart")
    rng = np.random.default_rng(201)
    grey = "#93876f"
    # Two shafts of one piece: from the front past the bed up to the bar he holds on to.
    for s in (-1, 1):
        shaft = [(s * 0.345, 0.600, -1.08), (s * 0.345, 0.600, 0.70), (s * 0.344, 0.612, 0.86), (s * 0.341, 0.650, 1.02), (s * 0.338, 0.716, 1.16), (s * 0.334, 0.806, 1.28), (s * 0.33, 0.915, 1.385), (s * 0.33, 1.045, 1.49)]
        m.tube(shaft, [0.031, 0.034, 0.034, 0.033, 0.031, 0.029, 0.027, 0.025], 9, colour=shades(rng, grey, 0.06), tint=grime(0.3, 0.9, 0.35, 0.15, 5), **ASH)
        # A leg to stand on.
        m.tube([(s * 0.32, 0.585, 0.62), (s * 0.335, 0.0, 0.84)], [0.022, 0.017], 7, colour=shades(rng, "#7d705a", 0.06), tint=grime(0, 0.3, 0.6, 0.2, 6), **ASH)
        m.tube([(s * 0.33, 0.30, 0.73), (s * 0.342, 0.58, 0.30)], 0.007, 5, caps=False, **IRON)
        # And a rail along the side of the bed.
        m.box((0.024, 0.075, 1.80), (s * 0.372, BED + 0.035, -0.08), None, 0.005, colour=shades(rng, grey, 0.08), along=2, **ASH)
    m.tube([(-0.40, 1.05, 1.50), (0.40, 1.05, 1.50)], 0.021, 9, colour="#6f5a3c", surf=PLANKS, rough=0.55)
    for z in (-1.02, -0.12, 0.74):
        m.box((0.66, 0.05, 0.055), (0, 0.592, z), None, 0.005, colour=shades(rng, "#7d705a", 0.08), along=0, **ASH)
    for i in range(12):
        z = -0.94 + i * 0.152
        m.box((0.715, 0.022, 0.142 + rng.uniform(-0.004, 0.004)), (rng.uniform(-0.006, 0.006), BED - 0.014 + rng.uniform(0, 0.004), z), None, 0.003, colour=shades(rng, grey, 0.13), tint=grime(0.5, 0.8, 0.3, 0.2, i), along=0, **ASH)
    # The axle, in a block under the shafts.
    m.box((0.62, 0.13, 0.085), (0, 0.515, 0), None, 0.008, colour="#6d5f48", along=0, **ASH)
    m.tube([(-0.56, WHEEL, 0), (0.56, WHEEL, 0)], 0.018, 8, **IRON)
    for s in (-1, 1):
        m.box((0.03, 0.17, 0.10), (s * 0.24, 0.52, 0), None, 0.004, **IRON)
    # Two trestles that the ladder lies on.
    for z in (-0.90, 0.62):
        for s in (-1, 1):
            m.box((0.045, 0.37, 0.055), (s * 0.275, BED + 0.175, z), rot(z=s * 5), 0.005, colour=shades(rng, grey, 0.08), along=1, **ASH)
            m.box((0.035, 0.12, 0.05), (s * 0.262, 1.065, z), None, 0.006, colour=shades(rng, grey, 0.08), along=1, **ASH)
        m.box((0.60, 0.05, 0.05), (0, 0.990, z), None, 0.006, colour=shades(rng, grey, 0.08), along=0, **ASH)

    # What he has with him. A box with tools and with spare insulators in straw.
    with m.put(-0.10, BED, -0.68, 3):
        for s in (-1, 1):
            m.box((0.40, 0.17, 0.018), (0, 0.095, s * 0.15), None, 0.003, colour=shades(rng, "#5f6a4a", 0.06), surf=WORN, rough=0.7)
            m.box((0.018, 0.17, 0.28), (s * 0.19, 0.095, 0), None, 0.003, colour=shades(rng, "#5f6a4a", 0.06), surf=WORN, rough=0.7)
        lump(m, (0, 0.08, 0), (0.18, 0.075, 0.13), 9, 4, "#c3b48a", 205)
        for x, z, t in ((-0.09, 0.03, 34), (0.03, -0.05, -60), (0.11, 0.05, 80)):
            with m.put(x, 0.15, z, r=rot(z=t, y=t * 3)):
                insulator(m, (0, 0, 0))
    copper = {"colour": "#b06a3e", "surf": METAL, "metal": 0.9, "rough": 0.36}
    coil(m, (-0.13, BED, -0.24), 0.185, 0.011, 5, 206, **copper)
    coil(m, (-0.13, BED + 0.055, -0.24), 0.165, 0.011, 4, 207, **copper)
    coil(m, (-0.16, BED, 0.17), 0.125, 0.014, 4, 208, colour="#b7a67d", surf=SACK, rough=0.95)
    # Strips torn off a curtain, rolled up and laid on top of each other.
    for i, (x, z, t) in enumerate(((-0.20, 0.42, 8), (-0.08, 0.44, -14), (-0.14, 0.43, 30))):
        m.tube([(x - 0.10 * math.cos(math.radians(t)), BED + 0.035 + 0.05 * (i == 2), z - 0.10 * math.sin(math.radians(t))), (x + 0.10 * math.cos(math.radians(t)), BED + 0.035 + 0.05 * (i == 2), z + 0.10 * math.sin(math.radians(t)))], 0.034, 9, colour=shades(rng, RED, 0.08), surf=CLOTH, rough=0.95, tint=lambda p: 0.8 + 0.4 * noise3(p * 30, 209))
    # Lying down, or the ladder would have no room.
    with m.put(0.23, BED + 0.08, 0.69, r=rot(z=90)):
        can(m, (0, 0, 0), 0, "#58644a")

    m.node("cart-wheels", (0, WHEEL, 0), "cart")
    for s in (-1, 1):
        cartwheel(m, s * 0.475, WHEEL, 210 + s)

    # What he sleeps under and sits on. Not there while it is up.
    m.node("cart-roll", (0, 0, 0), "cart")
    with m.put(0.235, BED, -0.25, r=rot(y=-90)):
        bundle(m)

    # Slung under it, in front of the axle and behind it: what his suppers came in.
    for name, z in (("cart-pot", -0.70), ("cart-pots", 0.36)):
        m.node(name, (0, 0, 0), "cart")
        with m.put(0, 0.215, z, 180 if z > 0 else 0):
            hay_box(m)
            with m.put(-0.004, HAYBOX["rim"] + 0.003, 0.005, r=rot(z=-1.6, y=70)):
                pot_lid(m)
        for x in (-0.15, 0.15):
            m.tube([(x * 1.9, 0.585, z - 0.05), (x * 1.72, 0.40, z - 0.1), (x * 1.5, 0.213, z - 0.13), (0, 0.205, z - 0.13), (-x * 1.5, 0.213, z - 0.13)][:3] + [(x * 1.5, 0.211, z + 0.13), (x * 1.72, 0.40, z + 0.1), (x * 1.9, 0.585, z + 0.05)], 0.0075, 5, caps=False, colour="#cfc6a6", surf=SACK, rough=0.95)

    # On the front trestle.
    m.node("cart-lantern", (0, 0, 0), "cart")
    m.tube([(-0.28, 1.0, -0.93), (-0.36, 1.03, -0.95), (-0.40, 1.005, -0.95)], 0.006, 5, **IRON)
    lantern(m, -0.40, 0.645, -0.95, bright=1.5, reach=12, lift=0.1)


def cloth(m, points, colour, seed, **k):
    """Old canvas that somebody has slept under before."""
    m.grid(points, both=True, colour=colour, surf=CANVAS, rough=0.94, flag="cloth", smooth=80, tint=lambda p: 0.80 + 0.32 * noise3(p * 1.7, seed) + 0.08 * noise3(p * 9, seed + 1), **k)


# The lean-to: how wide it is, how high its ridge, and where its back edge is pegged down.
WIDE, HIGH, RIDGE, BACK = 1.30, 1.46, -0.62, 1.18


def roof(z, x):
    """How high the cloth is, over its own floor."""
    if z < RIDGE:
        return HIGH - (RIDGE - z) * 0.42
    t = (z - RIDGE) / (BACK - RIDGE)
    return HIGH * (1 - t) + 0.03 - 0.09 * math.sin(math.pi * t) * (0.6 + 0.4 * math.cos(x * 2.4))


def shelter(m):
    m.node("shelter")
    rng = np.random.default_rng(220)
    stick = lambda p, r, seed: m.tube(p, r, 8, colour=shades(np.random.default_rng(seed), "#8d7a58", 0.1), surf=TIMBER, rough=0.95)
    for s in (-1, 1):
        x = s * (WIDE - 0.10)
        stick([(x, -0.25, RIDGE - 0.02), (x - s * 0.02, 0.8, RIDGE + 0.01), (x, HIGH - 0.05, RIDGE)], [0.026, 0.023, 0.020], 221)
        # Its fork.
        for d in (-1, 1):
            stick([(x, HIGH - 0.09, RIDGE), (x + 0.01 * d, HIGH + 0.04, RIDGE + d * 0.055)], [0.015, 0.010], 222)
        # Ropes ahead and to the side.
        for px, pz in ((s * (WIDE + 0.55), RIDGE - 1.15), (s * (WIDE + 0.95), RIDGE + 0.15)):
            m.tube([(x, HIGH - 0.02, RIDGE), (px, 0.05, pz)], 0.007, 4, caps=False, colour="#cfc6a6", surf=SACK)
            m.box((0.035, 0.24, 0.035), (px, 0.03, pz), rot(z=-s * 16, x=-10), 0, colour=OLDWOOD, surf=PLANKS, rough=0.9)
    stick([(-WIDE - 0.12, HIGH + 0.01, RIDGE), (0.1, HIGH - 0.02, RIDGE), (WIDE + 0.10, HIGH + 0.02, RIDGE)], [0.022, 0.020, 0.016], 223)

    x = np.linspace(-WIDE, WIDE, 15)
    z = np.concatenate([[RIDGE - 0.40, RIDGE - 0.26, RIDGE - 0.12, RIDGE], np.linspace(RIDGE, BACK, 11)[1:]])
    p = np.array([[(xx, roof(zz, xx) + 0.022 - 0.05 * (zz < RIDGE - 0.3) * abs(math.sin(xx * 3.6)), zz + 0.03 * math.sin(xx * 5) * (zz > 1)) for xx in x] for zz in z])
    p[-1, :, 1] = -0.10
    cloth(m, p, "#6b6a4c", 224)
    # Its sides, down to the grass.
    for s in (-1, 1):
        zz = np.linspace(RIDGE + 0.06, BACK - 0.05, 10)
        q = np.zeros((7, 10, 3))
        for i, t in enumerate(np.linspace(0, 1, 7)):
            top = np.array([roof(a, s * WIDE) for a in zz]) - 0.01
            wave = 0.05 * np.sin(zz * 7 + s) * t + 0.10 * t
            q[i] = np.stack([s * (WIDE - 0.02 + wave), top * (1 - t) - 0.08 * t, zz + 0.05 * math.sin(t * 5) * (zz < 0)], 1)
        cloth(m, q, "#646447", 226 + s)
    for xx in (-1.1, -0.4, 0.4, 1.1):
        m.box((0.035, 0.20, 0.035), (xx, 0.02, BACK + 0.05), rot(x=20), 0, colour=OLDWOOD, surf=PLANKS, rough=0.9)

    # Hay to lie on, a rolled coat for a pillow, and his bag.
    u, w = np.linspace(-1, 1, 15), np.linspace(-1, 1, 9)
    h = np.array([[(1.06 * a, 0.0, 0.42 + 0.50 * b) for a in u] for b in w])
    round_ = np.array([[max(0.0, 1 - max(abs(a) ** 3, abs(b) ** 3)) for a in u] for b in w])
    lumps = noise3(h.reshape(-1, 3) * 3.1, 228).reshape(9, 15)
    h[..., 1] = round_ ** 0.5 * (0.085 + 0.08 * lumps) - 0.02
    m.grid(h[::-1], colour="#c3b48a", surf=HAY, rough=0.98, smooth=85, tint=lambda q: 0.80 + 0.36 * noise3(q * 4.2, 229), least=0.35)
    edge = [((1.03 * math.cos(b), 0.04, 0.42 + 0.48 * math.sin(b)), (math.cos(b), 0.4, math.sin(b))) for b in rng.uniform(0, 2 * math.pi, 90)]
    wisps(m, edge, rng, "#c3b48a", 0.20, 0.006)
    with m.put(0.80, 0.15, 0.42, 74):
        m.tube([(-0.20, 0, 0), (0, 0.012, 0), (0.20, 0, 0)], [0.075, 0.085, 0.072], 11, squash=0.72, colour="#5a4f43", surf=CLOTH, rough=0.95, tint=lambda q: 0.7 + 0.6 * noise3(q * 16, 230))
    with m.put(-0.92, 0.04, -0.28, 30):
        m.box((0.36, 0.26, 0.20), (0, 0.13, 0), rot(x=-9), 0.05, 0.9, colour="#7a6a48", surf=CANVAS, rough=0.95)
        m.box((0.38, 0.10, 0.215), (0, 0.235, 0.0), rot(x=-9), 0.04, 0.85, colour="#85744f", surf=CANVAS, rough=0.95)

    wool = {"colour": "#777064", "surf": CLOTH, "rough": 0.97, "smooth": 85}
    stripes = lambda q: 1 + np.outer((np.abs(q[:, 0] + 0.70) < 0.035) | (np.abs(q[:, 0] + 0.60) < 0.012), [0.55, -0.35, -0.40])

    def rug(high):
        """A woollen blanket over the hay, or over what lies under it: how high at a, along him, and b, across."""
        a, b = np.linspace(-0.98, 0.72, 30), np.linspace(-1, 1, 15)
        g = np.zeros((15, 30, 3))
        for i, bb in enumerate(b):
            for k, aa in enumerate(a):
                bed = 0.13 * max(0.0, 1 - abs(bb) ** 3) ** 0.5 + 0.02
                g[i, k] = (aa, bed + high(aa, bb) + 0.012 * math.sin(aa * 13 + bb * 4) * math.sin(bb * 6), 0.42 + 0.43 * bb)
        m.grid(g[::-1], uv=np.dstack([g[::-1][..., 0], g[::-1][..., 2]]), tint=stripes, least=0.3, **wool)

    m.node("shelter-made", (0, 0, 0), "shelter")
    rug(lambda a, b: 0.0)
    # Somebody asleep on his side: feet, knees, hip, shoulder.
    m.node("shelter-asleep", (0, 0, 0), "shelter")
    bumps = ((-0.80, 0.0, 0.16, 0.30, 0.16), (-0.42, -0.22, 0.24, 0.36, 0.17), (0.06, 0.12, 0.26, 0.40, 0.23), (0.56, 0.05, 0.30, 0.44, 0.27))

    def body(a, b):
        most = 0.0
        for x0, z0, rx, rz, high in bumps:
            d = ((a - x0) / (rx * 1.7)) ** 2 + ((b - z0) / (rz * 1.5)) ** 2
            most = max(most, high * max(0.0, 1 - d) ** 0.5)
        return most * smooth(1.0, 0.55, abs(b))

    rug(body)
    # And a grey cap.
    m.ball((0.115, 0.10, 0.105), (0.86, 0.285, 0.44), colour="#77736a", surf=CLOTH, rough=0.98, tint=lambda q: 0.85 + 0.3 * noise3(q * 40, 231))


def fire(m):
    m.node("fire")
    rng = np.random.default_rng(240)
    for i in range(9):
        a = 2 * math.pi * i / 9 + rng.uniform(-0.1, 0.1)
        chip(m, (0.19, 0.17, 0.16), (0.40 * math.cos(a), 0.045, 0.40 * math.sin(a)), rot(rng.uniform(-9, 9), math.degrees(-a) + rng.uniform(-25, 25), rng.uniform(-9, 9)), 241 + i, shades(rng, "#8f8879", 0.14))
    m.lathe([(0.36, 0.0), (0.22, 0.045), (0, 0.06)], (0, 0, 0), None, 14, colour="#37322d", surf=PLASTER, rough=1)
    for i in range(5):
        a = i * 1.26 + 0.3
        m.tube([(0.31 * math.cos(a), 0.045, 0.31 * math.sin(a)), (-0.04 * math.cos(a), 0.17, -0.04 * math.sin(a))], [0.034, 0.028], 7, colour="#2a211b", surf=PLANKS, rough=1)
    # His kettle on two of the stones, and a can that nobody has opened.
    m.lathe([(0, 0), (0.075, 0.004), (0.082, 0.05), (0.072, 0.10), (0.030, 0.125), (0.026, 0.14), (0, 0.145)], (0.36, 0.125, 0.10), None, 14, colour="#4a4a46", surf=METAL, metal=0.5, rough=0.5)
    b = np.linspace(0, math.pi, 9)
    m.tube(np.stack([0.36 + 0.072 * np.cos(b), 0.215 + 0.095 * np.sin(b), np.full(9, 0.10)], 1), 0.004, 4, caps=False, **IRON)
    m.lathe([(0, 0.0), (0.040, 0.0), (0.040, 0.004), (0.0375, 0.006), (0.0375, 0.106), (0.040, 0.108), (0.040, 0.112), (0.034, 0.110), (0, 0.110)], (0.66, 0.0, 0.22), None, 16, colour="#a7a9a4", surf=METAL, metal=0.85, rough=0.35)
    m.lathe([(0.0382, 0.022), (0.0382, 0.092)], (0.66, 0.0, 0.22), None, 16, colour="#8a5a2e", surf=PAINT, rough=0.8)
    # Wood for the night.
    for i in range(9):
        y, x = divmod(i, 4)
        m.tube([(-0.86 + x * 0.075 + y * 0.03, 0.035 + y * 0.062, -0.30 + rng.uniform(-0.04, 0.04)), (-0.84 + x * 0.075 + y * 0.03, 0.035 + y * 0.062, 0.26 + rng.uniform(-0.04, 0.04))], [0.034, 0.028], 7, colour=shades(rng, "#7d6a52", 0.14), surf=TIMBER, rough=0.96)
    m.node("fire-embers", (0, 0, 0), "fire")
    for i in range(7):
        a = i * 0.9
        q = 0.05 + 0.028 * i
        m.box((0.075, 0.028, 0.06), (q * math.cos(a), 0.062 + 0.004 * (i % 3), q * math.sin(a)), rot(y=i * 40, x=8), 0.01, colour="#ff6a1e", surf=PAINT, flag="glow")
    m.lamp((0, 0.12, 0), name="lamp-fire", colour="#ffa24a", bright=3.4, reach=15, glow=0.5, flicker=0.8, lift=0.45)


def build():
    m = Model()
    m.apart = True
    cart(m)
    m.node("ladder-low")
    ladder(m, seed=203)
    m.node("ladder-high")
    ladder(m, 0.33, 0.30, -0.066, 204, upper=True)
    shelter(m)
    m.node("stool")
    stool(m)
    fire(m)
    # His supper, where he has put it down: a pot in a box of hay, what is in it, its lid, and what has gone over.
    m.node("supper")
    hay_box(m)
    m.node("supper-soup", (0, HAYBOX["full"], 0), "supper")
    with m.put(0, HAYBOX["full"], 0):
        pot_soup(m)
    m.node("supper-lid", (0, HAYBOX["rim"] + 0.003, 0), "supper")
    with m.put(0, HAYBOX["rim"] + 0.003, 0):
        pot_lid(m)
    m.node("supper-spilt", (0, 0, 0), "supper")
    pot_spilt(m)
    return m
