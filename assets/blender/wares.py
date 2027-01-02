"""What people sell who have not had a market since the war. It goes there as in assets/places/freight.py, and lies on its
tables as in assets/places/market.py."""

import math

import numpy as np
from furniture import folded
from parts import *  # noqa: F403

# A tin: how thick and how high.
TIN = (0.050, 0.116)
PEACH = ("#dd9a4e", "#d98c45", "#e0a75c")
WOODS = ("#b98f59", "#a97c48", "#c6a06a", "#8f6338")


def tin(m, at=(0, 0, 0), seed=0, dent=0.0, lid=False, sides=14):
    """Peaches, army stock. Paper round it, a cream band, and a peach on it that somebody has drawn who was hungry. With
    `lid` it stands among others, and there is only its upper end."""
    rng = np.random.default_rng(seed)
    r, h = TIN
    low = h * 0.55 if lid else 0.0
    turn = rng.uniform(0, 360)

    def pressed(p):
        # Somebody has dropped it.
        v = np.array(p)
        k = dent * np.exp(-(((v[:, 1] - h * 0.62) / (h * 0.22)) ** 2)) * np.clip(-v[:, 2] / r, 0, 1) ** 2
        return 1 - 0.35 * k

    with m.put(*at, turn):
        steel = {"colour": "#a9aba6", "surf": METAL, "metal": 0.85, "rough": 0.34, "smooth": 40}
        if not lid:
            m.lathe([(0, 0.002), (r * 0.9, 0.002), (r, 0), (r, 0.006), (r * 0.966, 0.009)], (0, 0, 0), None, sides, **steel)
        m.lathe([(r * 0.966, h - 0.009), (r, h - 0.006), (r, h), (r * 0.9, h - 0.002), (0, h - 0.002)], (0, 0, 0), None, sides, **steel)
        m.lathe([(r * 0.975, max(low, 0.008)), (r * 0.975, h * 0.5), (r * 0.975, h - 0.008)], (0, 0, 0), None, sides, colour=shades(rng, PEACH[seed % 3], 0.06), surf=PAINT, rough=0.78, smooth=60, tint=pressed)
        if lid:
            return
        m.lathe([(r * 0.984, h * 0.16), (r * 0.984, h * 0.30)], (0, 0, 0), None, sides, colour="#e6dabb", surf=PAINT, rough=0.78, smooth=60)
        m.ball((0.019, 0.019, 0.004), (0, h * 0.62, -r * 0.965), None, 5, 10, colour="#c2521f", surf=PAINT, rough=0.8)
        m.ball((0.012, 0.005, 0.003), (0.014, h * 0.80, -r * 0.958), rot(z=24), 4, 8, colour="#5d7a3a", surf=PAINT, rough=0.8)


def carved(m, long=0.26, wide=0.027, wood=0, bird=False, seed=0):
    """A spoon, lying along z with its bowl towards -z. `bird` is the one that Casper should not have."""
    rng = np.random.default_rng(880 + seed)
    colour = shades(rng, WOODS[wood % 4], 0.06)
    k = {"colour": colour, "surf": PLANKS, "rough": 0.6, "along": 2, "least": 0.35}
    thin, end = 0.0058 + 0.004 * rng.random(), 0.0085
    neck = -long / 2 + wide * 2.1
    m.lathe([(0, -long / 2), (end, -long / 2 + 0.005), (thin, -long * 0.1), (thin * 1.05, long / 2 - wide * 2.6), (thin * 1.5, -neck + 0.01)], (0, 0, 0), rot(x=-90), 7, **k)
    m.ball((wide, wide * 0.36, wide * 1.36), (0, -0.001, neck - wide * 1.2), None, 5, 11, **k)
    m.ball((wide * 0.76, wide * 0.15, wide * 1.06), (0, wide * 0.245, neck - wide * 1.2), None, 4, 9, **{**k, "colour": np.clip(np.asarray(colour) * 0.66, 0, 1)})
    if bird:
        with m.put(0, 0.004, long / 2 + 0.006):
            m.ball((0.0095, 0.0105, 0.018), (0, 0.006, 0), rot(x=-14), 6, 9, **k)
            m.ball(0.0078, (0, 0.019, 0.013), None, 5, 8, **k)
            m.lathe([(0.0035, 0), (0, 0.010)], (0, 0.019, 0.019), rot(x=90), 5, **{**k, "colour": "#5a3a20"})
            m.box((0.010, 0.0025, 0.022), (0, 0.006, -0.024), rot(x=12), 0.0006, **k)


RIND = ("#c8993f", "#bf8b36", "#d0a550")
WHEEL = (0.150, 0.092)


def cheese(m, at=(0, 0, 0), seed=0, cut=0, dent=0.0, r=WHEEL[0], h=WHEEL[1]):
    """A wheel of it. `cut` degrees of it have been sold, from the front round to the right."""
    rng = np.random.default_rng(890 + seed)
    # Flat above and below, where it lay on a board. The rings in between are there for the spots on its rind.
    bulge = [(0, 0), (r * 0.90, 0), (r * 0.985, h * 0.13), (r, h * 0.5), (r * 0.985, h * 0.87), (r * 0.90, h), (r * 0.66, h), (r * 0.36, h), (0, h)]

    def old(v):
        v = np.asarray(v)
        press = dent * np.exp(-((v[:, 0] - r) ** 2 + (v[:, 1] - h * 0.9) ** 2) / 0.0016)
        return (0.94 + 0.13 * noise3(v * 20, 891 + seed)) * (1 - 0.5 * press)

    with m.put(*at, rng.uniform(0, 360) if not cut else 0):
        m.lathe(bulge, (0, 0, 0), None, 24, turn=360 - cut, colour=shades(rng, RIND[seed % 3], 0.05), surf=CONCRETE, rough=0.72, smooth=50, tint=old, least=0.3)
        if not cut:
            return
        for a, s in ((0, 1), (360 - cut, -1)):
            c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
            ring = np.array([(x * c, y, x * q) for x, y in bulge])
            n = len(ring)
            order = list(range(n))
            # Both faces look out of the gap.
            m.add(ring, [order[::-1] if s > 0 else order], colour="#ecd69a", surf=CONCRETE, rough=0.55, smooth=1, least=0.45)


def wedge(m, at, turn, r=0.150, h=0.092, angle=38, colour="#ecd69a"):
    """The piece that one may taste, and that has been tasted four times."""
    a = math.radians(angle)
    arc = [(r * math.cos(t), r * math.sin(t)) for t in np.linspace(-a / 2, a / 2, 5)]
    with m.put(*at, turn):
        m.slab([(0, 0), *arc], h, (0, h / 2, 0), rot(x=90), 0.002, colour=colour, surf=CONCRETE, rough=0.55, least=0.45)
        rind = [[(x * 1.008, y, z * 1.008) for x, z in arc] for y in (0.001, h - 0.001)]
        m.grid(rind, both=True, colour=RIND[0], surf=CONCRETE, rough=0.7, least=0.3)


def boards(m, w, h, l, at=(0, 0, 0), thick=0.014, colour=WOOD, seed=0, gaps=0.0):
    """An open box of thin boards."""
    rng = np.random.default_rng(seed)
    k = {"surf": PLANKS, "rough": 0.85, "tint": grime(0, 0.25, 0.25, 0.12, seed)}
    x, y, z = at
    rows = 2 if h < 0.3 else 3
    each = (h - gaps * (rows - 1)) / rows
    for i in range(rows):
        yy = y + each / 2 + i * (each + gaps)
        c = shades(rng, colour, 0.09)
        for s in (-1, 1):
            m.box((w, each - 0.002, thick), (x, yy, z + s * (l - thick) / 2), None, 0.002, colour=c, **k)
            m.box((thick, each - 0.002, l - 2 * thick), (x + s * (w - thick) / 2, yy, z), None, 0.002, colour=c, **k)
    for a in (-1, 1):
        for b in (-1, 1):
            m.box((0.026, h - 0.004, 0.026), (x + a * (w / 2 - thick - 0.012), y + h / 2, z + b * (l / 2 - thick - 0.012)), None, 0.002, colour=shades(rng, colour, 0.05), **k)
    m.box((w - 2 * thick, 0.012, l - 2 * thick), (x, y + 0.008, z), None, 0, colour=shades(rng, colour, 0.05), **k)


def straw(m, w, l, y, seed, count=46):
    """It keeps things from talking to each other on the way."""
    rng = np.random.default_rng(seed)
    m.grid([[(x, y + 0.012 * noise3(np.array([[x * 9, 1.0, z * 9]]), seed)[0], z) for x in np.linspace(-w / 2, w / 2, 7)] for z in np.linspace(-l / 2, l / 2, 6)], flip=True, colour="#b79a52", surf=HAY, rough=0.97, smooth=80, least=0.3)
    for _ in range(count):
        x, z = rng.uniform(-w / 2, w / 2) * 0.9, rng.uniform(-l / 2, l / 2) * 0.9
        a, long = rng.uniform(0, math.pi), rng.uniform(0.02, 0.05)
        x, z = x * 0.80, z * 0.72
        dx, dz = math.cos(a) * long, math.sin(a) * long
        m.tube([(x - dx, y + 0.010, z - dz), (x, y + 0.022 + 0.012 * rng.random(), z), (x + dx, y + 0.012, z + dz)], 0.0016, 3, caps=False, colour=shades(rng, "#c9ac5e", 0.1), surf=HAY, rough=0.95, least=0.4)


# ---- as they travel


def tin_crate(m):
    """Eighty-six kilos, and nobody has opened the crate since somebody nailed it shut: until this morning."""
    w, h, l = 0.94, 0.40, 0.74
    pallet(m, 0.96, 0.80, seed=901)
    with m.put(0, 0.134, 0):
        boards(m, w, h, l, thick=0.020, seed=902, gaps=0.018, colour="#a88c5c")
        r, high = TIN
        top = h - 0.055
        nx, nz = 8, 6
        for i in range(nx):
            for j in range(nz):
                # Dagny has had one, to be sure.
                if (i, j) == (5, 1):
                    continue
                x, z = (i - (nx - 1) / 2) * 0.108, (j - (nz - 1) / 2) * 0.110
                tin(m, (x, top - high, z), 903 + i * nz + j, lid=True, sides=12)
        m.box((w - 0.06, 0.006, l - 0.06), (0, top - high + 0.055, 0), None, 0, colour="#3a3128", surf=PLANKS, rough=0.95)
        # The lid, put back across it, and two tins on that for show.
        for i, z in enumerate((-0.16, 0.10)):
            m.box((w + 0.02, 0.016, 0.125), (0.01 * i, h + 0.006, z), rot(y=1.5 - 3 * i), 0.003, colour=shades(np.random.default_rng(905 + i), "#a88c5c", 0.1), surf=PLANKS, rough=0.85)
        tin(m, (-0.24, h + 0.014, 0.10), 950)
        tin(m, (-0.13, h + 0.014, 0.115), 951, dent=1)


def spoon_box(m):
    """One winter's evenings and a half."""
    w, h, l = 0.44, 0.19, 0.32
    boards(m, w, h, l, seed=911, colour="#9c7f52")
    straw(m, w - 0.04, l - 0.04, h * 0.45, 912)
    rng = np.random.default_rng(913)
    for i in range(17):
        x = (i % 6 - 2.5) * 0.066 + rng.uniform(-0.01, 0.01)
        z = (i // 6 - 1) * 0.085 + rng.uniform(-0.01, 0.01)
        lean = rot(x=90 + rng.uniform(-30, 22), z=rng.uniform(-20, 20)) @ rot(z=rng.uniform(-40, 40))
        with m.put(x, h * 0.45 + 0.085, z, r=lean):
            carved(m, rng.uniform(0.21, 0.29), rng.uniform(0.022, 0.032), i, bird=False, seed=i)
    # A strap to carry it by.
    m.tube([((w / 2 - 0.02) * math.cos(t), h * 0.8 + 0.30 * math.sin(t), 0) for t in np.linspace(math.pi, 0, 13)], 0.009, 6, colour="#6d5236", surf=SACK, rough=0.9, smooth=60)


def cheese_board(m):
    """Six wheels on a board, with a cloth between them and the world."""
    pallet(m, 0.96, 0.80, seed=921)
    y = 0.136
    m.box((0.90, 0.020, 0.72), (0, y + 0.008, 0), None, 0.004, colour="#b79b6c", surf=PLANKS, rough=0.8)
    y += 0.020
    m.grid([[(x, y + 0.003 + (0.0 if abs(x) < 0.44 and abs(z) < 0.35 else -0.045) + 0.002 * math.sin(x * 21 + z * 13), z) for x in np.linspace(-0.475, 0.475, 15)] for z in np.linspace(-0.385, 0.385, 12)], flip=True, colour="#ddd6c2", surf=CLOTH, rough=0.95, smooth=60, least=0.4)
    y += 0.006
    for i, (x, z) in enumerate(((-0.27, -0.17), (0.07, -0.18), (-0.12, 0.16), (0.24, 0.15))):
        cheese(m, (x, y, z), i)
    cheese(m, (-0.10, y + WHEEL[1], -0.05), 4)
    cheese(m, (0.17, y + WHEEL[1], 0.0), 5, dent=1.6)


def box_of_wares(m):
    """As much as somebody carries over to a table at once. One does not see what it is."""
    w, h, l = 0.46, 0.25, 0.32
    boards(m, w, h, l, seed=931, colour="#a48a5e")
    p = lambda x, z: 0.030 * math.cos(x * 7) * math.cos(z * 9) + 0.010 * math.sin(x * 31 + z * 17)
    m.grid([[(x, h + p(x, z) - 0.02 * (abs(z) / 0.15) ** 4, z) for x in np.linspace(-0.215, 0.215, 11)] for z in np.linspace(-0.148, 0.148, 9)], flip=True, colour="#c9bfa5", surf=CLOTH, rough=0.95, smooth=70, least=0.4)


# ---- as they lie on a table. Each pile is round its own middle, on 0, and the front is towards -z.


def tins_out(m, which):
    """Three piles of tins, and every one of them is a tower that somebody is going to ruin."""
    step, high = TIN[0] * 2 + 0.004, TIN[1]
    rows = ((4, 3, 2, 1), (3, 2, 1), (3, 2, 1))[which]
    for j, n in enumerate(rows):
        for i in range(n):
            tin(m, ((i - (n - 1) / 2) * step, j * high, 0.02 * (j % 2)), 960 + which * 20 + j * 5 + i, dent=1 if (which, j, i) == (1, 1, 0) else 0)


def spoons_out(m, which):
    rng = np.random.default_rng(970 + which)
    if which == 1:
        # The best ones stand in a jar.
        m.lathe([(0, 0), (0.048, 0), (0.062, 0.03), (0.064, 0.09), (0.052, 0.125), (0.056, 0.135), (0.048, 0.135), (0.045, 0.12), (0.05, 0.02)], (0, 0, 0), None, 18, colour="#7c5a44", surf=PAINT, rough=0.4, smooth=60)
        for i in range(7):
            a = i * 51 + rng.uniform(-9, 9)
            with m.put(0.022 * math.cos(math.radians(a)), 0.15, 0.022 * math.sin(math.radians(a)), r=rot(y=-a) @ rot(z=-13) @ rot(x=90)):
                carved(m, rng.uniform(0.24, 0.30), rng.uniform(0.024, 0.034), i, seed=40 + i)
        return
    # In a row, as if somebody were coming to supper. One is the one with the bird.
    for i in range(6 if which == 0 else 5):
        x = (i - 2.5 if which == 0 else i - 2) * 0.072
        with m.put(x, 0.012, rng.uniform(-0.012, 0.012), rng.uniform(-4, 4)):
            carved(m, (0.20 if which == 0 else 0.31) + 0.012 * i, 0.022 if which == 0 else 0.033, i, bird=which == 2 and i == 2, seed=60 + which * 10 + i)


BLUE, SKY, MADDER, SUN = "#3f618c", "#87a3ba", "#a8402f", "#d3a83a"


def cloth_out(m, which):
    """Folded, in three piles. What hangs over the edge is there to be touched."""
    for count, colour, y in (((3, BLUE, 0), (2, SKY, 1)), ((2, MADDER, 0), (2, SUN, 1)), ((4, BLUE, 0),))[which]:
        with m.put(0.006 * y, 0.098 * y if which == 0 else 0.066 * y, 0):
            folded(m, count, 0.36, 0.30, 0.032, 980 + which * 7 + y, colour=colour, least=0.35)


def cheese_out(m, which):
    if which == 0:
        cheese(m, (0, 0, 0), 1)
        cheese(m, (0.012, WHEEL[1], 0.006), 2)
    elif which == 1:
        m.box((0.40, 0.018, 0.27), (0, 0.009, 0), None, 0.005, colour="#8c6a42", surf=PLANKS, rough=0.7)
        cheese(m, (-0.02, 0.018, 0), 3, cut=72)
        wedge(m, (0.118, 0.018, -0.088), 205, angle=30, h=0.075, r=0.12)
        with m.put(0.10, 0.024, 0.118, 8):
            m.box((0.170, 0.0016, 0.026), (0.03, 0.0, 0), None, 0.0005, colour="#b9bbb6", surf=METAL, metal=0.85, rough=0.32, least=0.6)
            m.box((0.105, 0.016, 0.022), (-0.106, 0.003, 0), None, 0.005, colour="#5b3a22", surf=PAINT, rough=0.5, least=0.5)
    else:
        cheese(m, (0, 0, 0), 4, dent=1.6)


OUT = {"peaches": tins_out, "carved": spoons_out, "cloth": cloth_out, "cheese": cheese_out}


def tin_lies(m):
    """On its side. It rolls about its own middle, along z."""
    with m.put(0, TIN[0], -TIN[1] / 2, r=rot(x=90)):
        tin(m, (0, 0, 0), 990, dent=1)


def spoon_lies(m):
    with m.put(0, 0.010, 0):
        carved(m, 0.25, 0.028, 1, seed=99)


def cloth_lies(m):
    """It has opened in the air and come down as it liked."""
    h = lambda x, z: 0.030 + 0.026 * math.sin(x * 15 + 1) * math.cos(z * 12) + 0.018 * math.sin(x * 9 - z * 17)
    rows = [[(x * (1 + 0.10 * math.sin(z * 11)), max(0.006, h(x, z) * (1 - (abs(x) / 0.44) ** 6) * (1 - (abs(z) / 0.34) ** 6)), z * (1 + 0.12 * math.sin(x * 8 + 2))) for x in np.linspace(-0.42, 0.42, 21)] for z in np.linspace(-0.32, 0.32, 17)]
    m.grid(rows, both=True, colour=BLUE, surf=CLOTH, rough=0.95, smooth=80, least=0.35)


ONE = {"peaches": tin_lies, "carved": spoon_lies, "cloth": cloth_lies, "cheese": lambda m: cheese(m, seed=5, dent=1.6)}
