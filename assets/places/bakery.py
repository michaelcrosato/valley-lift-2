"""Oleg's bakery. What stands still is part of his house in Sorrel: a hatch in the long wall, the room behind it, and a
stack big enough for an oven. What moves or runs out has a file of its own: shutters, loaves, the sign and the fire."""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 1.2

# In the axes of the wall: x along it, y up, z into the house. The hatch, the hole in the wall for it and its frame, and how
# high the lower shutter goes.
HATCH = (-0.95, 0.98, 0.95, 2.28)
HOLE = (-1.07, 0.92, 1.07, 2.46)
SPLIT = 1.44
ROOM = {"half": 2.0, "deep": 2.75, "floor": 0.485, "high": 2.62}
# The mouth of the oven: its middle, its sill, and its size.
MOUTH = {"x": -0.85, "y": 1.02, "wide": 0.72, "high": 0.46}
# In the axes of the house: where the stack comes through the roof, its size, and how far above the ridge it ends.
STACK = {"x": -1.05, "z": 0.85, "wide": 1.0, "long": 1.3, "over": 1.55}
BRICK = "#a4604a"
WHITE = "#dccfb6"
GREEN = "#55543a"


def arch(wide, high, n=10):
    """Its outline from the left foot over the top to the right one."""
    spring = high * 0.45
    a = np.linspace(math.pi, 0, n + 1)
    return [(-wide / 2, 0.0)] + [(wide / 2 * math.cos(t), spring + (high - spring) * math.sin(t)) for t in a] + [(wide / 2, 0.0)]


def soot(m, at, wide, much):
    """Black where the smoke came out and went up."""
    p = m.frame[0] @ vec(*at) + m.frame[1]

    def f(v):
        d = v - p
        up, out = d[:, 1], np.hypot(d[:, 0], d[:, 2])
        k = np.exp(-((out / (wide * (0.6 + 0.35 * np.maximum(up, 0)))) ** 2)) * smooth(-0.15, 0.2, up) * smooth(2.0, 0.2, up)
        k = k * (0.75 + 0.5 * noise3(v * 5, 271))
        return (1 - much * np.clip(k, 0, 1))[:, None] * np.ones(3)

    return f


def sheet(m, a, b, c, step=0.42, **k):
    """A flat panel from corner `a` along `b` and `c`, in pieces small enough to be shaded."""
    a, b, c = vec(*a), vec(*b), vec(*c)
    nb, nc = (max(1, round(np.linalg.norm(q) / step)) for q in (b, c))
    p = [[a + b * i / nb + c * j / nc for i in range(nb + 1)] for j in range(nc + 1)]
    uv = [[(np.linalg.norm(b) * i / nb, np.linalg.norm(c) * j / nc) for i in range(nb + 1)] for j in range(nc + 1)]
    n = np.cross(b, c)
    v = np.array(p).reshape(-1, 3)
    w = nb + 1
    f = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(nc) for i in range(nb)]
    m.add(v, f, n=np.tile(unit(n), (len(v), 1)), uv=np.array(uv).reshape(-1, 2), **k)


def room(m):
    """What one sees through the hatch: white walls, an oven with a black mouth, shelves, and a way into the house."""
    rng = np.random.default_rng(270)
    h, deep, y0, y1 = ROOM["half"], ROOM["deep"], ROOM["floor"], ROOM["high"]
    x = MOUTH["x"]
    black = soot(m, (x, MOUTH["y"] + MOUTH["high"], deep - 0.3), 0.55, 0.86)
    dirt = grime(y0, y0 + 0.8, 0.30, 0.12, 272)
    lime = {"colour": WHITE, "surf": CONCRETE, "rough": 0.95, "tint": lambda v: black(v) * dirt(v)}
    tall = y1 - y0
    # The way on into the house, and the wall round it.
    a, b, top = 0.62, 1.66, 2.42
    wide, over = 1.55, 1.98
    sheet(m, (-h, y0, deep), (0, tall, 0), (h + x - wide / 2, 0, 0), 0.30, **lime)
    sheet(m, (x + wide / 2, y0, deep), (0, tall, 0), (a - x - wide / 2, 0, 0), 0.30, **lime)
    sheet(m, (x - wide / 2, over, deep), (0, y1 - over, 0), (wide, 0, 0), 0.30, **lime)
    sheet(m, (b, y0, deep), (0, tall, 0), (h - b, 0, 0), **lime)
    sheet(m, (a, top, deep), (0, y1 - top, 0), (b - a, 0, 0), **lime)
    dim = {"surf": CONCRETE, "rough": 0.95}
    m.add([(a, y0, deep + 0.9), (a, top, deep + 0.9), (b, top, deep + 0.9), (b, y0, deep + 0.9)], [(0, 1, 2, 3)], colour="#4a3d30", **dim)
    for y in (y0, top):
        m.add([(a, y, deep), (b, y, deep), (b, y, deep + 0.9), (a, y, deep + 0.9)][:: 1 if y == top else -1], [(0, 1, 2, 3)], colour="#4f4335", **dim)
    for s, q in ((-1, a), (1, b)):
        m.box((0.09, top - y0 + 0.05, 0.16), (q + s * 0.045, (top + y0) / 2, deep - 0.02), None, 0.006, along=1, colour="#6d5a43", surf=PLANKS, rough=0.85)
        side = [(q, y0, deep), (q, top, deep), (q, top, deep + 0.9), (q, y0, deep + 0.9)]
        m.add(side if s < 0 else side[::-1], [(0, 1, 2, 3)], colour="#8d7c65", **dim)
    m.box((b - a + 0.34, 0.13, 0.18), ((a + b) / 2, top + 0.05, deep - 0.02), None, 0.008, colour="#6d5a43", surf=PLANKS, rough=0.85)
    # Its other walls, the ceiling on its beams, and flags on the floor.
    for s in (-1, 1):
        sheet(m, (s * h, y0, deep if s > 0 else 0.24), (0, tall, 0), (0, 0, (0.24 - deep) * s), **lime)
    sheet(m, (-h, y1, 0.24), (2 * h, 0, 0), (0, 0, deep - 0.24), colour="#7b6a54", surf=PLANKS, rough=0.9, tint=lambda v: 0.55 + 0.45 * black(v))
    for q in (-1.35, -0.1, 1.15):
        m.box((0.15, 0.17, deep - 0.24), (q, y1 - 0.08, (deep + 0.24) / 2), None, 0.01, along=2, colour="#5a4836", surf=PLANKS, rough=0.9)
    sheet(m, (-h, y0, deep), (2 * h, 0, 0), (0, 0, 0.24 - deep), 0.6, colour="#a2957d", surf=STONE, rough=0.9)
    # The oven comes out of the back wall, and its mouth is an arch.
    z = deep - 0.34
    sill, mouth = MOUTH["y"], arch(MOUTH["wide"], MOUTH["high"])
    brick = {"colour": BRICK, "surf": SQUARED, "rough": 0.9, "scale": 3.0, "tint": lambda v: black(v) * (0.86 + 0.28 * noise3(v * 9, 273))[:, None]}
    m.box((wide, sill - y0 - 0.06, 0.34), (x, (sill + y0) / 2 - 0.03, deep - 0.17), None, 0.012, least=0.0, **brick)
    m.box((wide + 0.14, 0.07, 0.50), (x, sill - 0.035, deep - 0.25), None, 0.010, colour="#9a8d78", surf=STONE, rough=0.85, tint=black)
    # Its face in strips that end at the arch.
    ring = [(x + p, sill + q) for p, q in mouth]
    outer = [(x - wide / 2, sill)] + [(x + wide / 2 * t, over) for t in np.linspace(-1, 1, len(mouth) - 2)] + [(x + wide / 2, sill)]
    for i in range(len(ring) - 1):
        q = [(*ring[i], z), (*outer[i], z), (*outer[i + 1], z), (*ring[i + 1], z)]
        m.add(q, [(0, 1, 2, 3)], n=np.tile([0, 0, -1.0], (4, 1)), uv=[(c[0], c[1]) for c in q], **brick)
    for s in (-1, 1):
        side = [(x + s * wide / 2, sill, z), (x + s * wide / 2, over, z), (x + s * wide / 2, over, deep), (x + s * wide / 2, sill, deep)]
        m.add(side if s > 0 else side[::-1], [(0, 1, 2, 3)], **brick)
    # A hood of plaster above it takes the smoke.
    hood = [[(x - (wide / 2 + 0.05) * k, y, z - 0.10 * k), (x + (wide / 2 + 0.05) * k, y, z - 0.10 * k)] for y, k in ((over, 1.0), (over + 0.12, 0.98), (y1, 0.62))]
    m.grid(hood, both=False, flip=True, colour=WHITE, surf=CONCRETE, rough=0.95, tint=black)
    for s in (-1, 1):
        m.add([(x + s * (wide / 2 + 0.05), over, z - 0.10), (x + s * (wide / 2 + 0.05), over, deep), (x + s * (wide / 2 + 0.05) * 0.62, y1, deep), (x + s * (wide / 2 + 0.05) * 0.62, y1, z - 0.062)][:: -s], [(0, 1, 2, 3)], colour=WHITE, surf=CONCRETE, rough=0.95, tint=black)
    # Voussoirs round the mouth, and what one sees of the vault.
    for (px, py), (qx, qy) in zip(ring, ring[1:]):
        a_ = math.degrees(math.atan2(qy - py, qx - px))
        mid = vec((px + qx) / 2, (py + qy) / 2, z)
        out = rot(z=a_) @ vec(0, 1, 0)
        m.box((math.hypot(qx - px, qy - py) * 0.93, 0.13, 0.05), mid + out * 0.068 + vec(0, 0, -0.012), rot(z=a_), 0.006, colour=shades(rng, "#8d4d3a", 0.12), surf=PLASTER, rough=0.9, tint=black)
    vault = [[(px, py, z + d) for px, py in ring] for d in (0.0, 0.28, 0.62)]
    m.grid(vault, both=True, colour="#15110f", surf=PLASTER, rough=1.0, least=0.0)
    m.add([(px, py, z + 0.62) for px, py in ring], [tuple(range(len(ring)))], colour="#0c0a09", surf=PLASTER, rough=1.0)
    # Shelves to the right of it, for bread that has to cool, and tins, bowls and a jug higher up.
    wood = {"colour": "#8a7354", "surf": PLANKS, "rough": 0.85}
    for y in SHELVES:
        m.box((0.42, 0.032, 1.55), (-h + 0.21, y, 1.55), None, 0.004, along=2, **wood)
    for q in (0.86, 2.24):
        m.box((0.40, SHELVES[-1] - y0, 0.04), (-h + 0.2, (SHELVES[-1] + y0) / 2, q), None, 0.004, along=1, **wood)
    y = SHELVES[-1] + 0.016
    for q, r, tall_, c in ((1.0, 0.105, 0.17, "#b7b2a2"), (1.27, 0.085, 0.21, "#8f5b3e"), (1.62, 0.13, 0.11, "#d2c7ac"), (2.02, 0.09, 0.19, "#5f7f86")):
        m.lathe([(r * 0.8, 0), (r, tall_ * 0.35), (r * 0.86, tall_ * 0.8), (r * 0.94, tall_), (r * 0.8, tall_ - 0.01), (0, tall_ * 0.9)], (-h + 0.2, y, q), None, 12, colour=c, surf=PAINT, rough=0.4)
    # The trough he kneads in, against the other wall, with a cloth over its edge.
    with m.put(h - 0.36, y0, 1.35):
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box((0.07, 0.42, 0.07), (sx * 0.22, 0.21, sz * 0.55), rot(z=-sx * 4), 0, **wood)
        for sx in (-1, 1):
            m.box((0.035, 0.36, 1.35), (sx * 0.265, 0.60, 0), rot(z=-sx * 14), 0.004, along=2, **wood)
        for sz in (-1, 1):
            m.box((0.56, 0.34, 0.035), (0, 0.59, sz * 0.66), None, 0.004, **wood)
        m.box((0.46, 0.03, 1.28), (0, 0.44, 0), None, 0, along=2, **wood)
        m.ball((0.21, 0.10, 0.52), (0, 0.66, 0.02), None, 7, 12, colour="#d9ccb0", surf=PLASTER, rough=0.9)
    # Two spades for bread hang on the back wall, between the oven and the door.
    for q, tilt in ((0.12, 3), (0.34, -2)):
        with m.put(q, 1.35, deep - 0.05, r=rot(z=tilt)):
            m.box((0.030, 1.35, 0.022), (0, 0.10, 0), None, 0.008, along=1, colour="#9a8058", surf=PLANKS, rough=0.8)
            m.box((0.20, 0.34, 0.014), (0, 0.92, 0), None, 0.006, along=1, colour="#a98d62", surf=PLANKS, rough=0.8)


SHELVES = (1.06, 1.42, 1.78, 2.14)


def hatch(m):
    """What holds the shutters: a frame of old oak that fills the hole in the wall, and a sill that has been scrubbed white."""
    x0, y0, x1, y1 = HATCH
    a, b, c, d = HOLE
    oak = {"colour": "#6b5740", "surf": TIMBER, "rough": 0.88}
    for p, q in ((a, x0), (x1, c)):
        m.box((q - p - 0.004, y1 - y0, 0.24), ((p + q) / 2, (y0 + y1) / 2, 0.095), None, 0.006, along=1, **oak)
    m.box((c - a - 0.004, d - y1 - 0.004, 0.25), (0, (d + y1) / 2, 0.095), None, 0.008, **oak)
    m.box((c - a - 0.004, y0 - b - 0.004, 0.40), (0, (b + y0) / 2, 0.13), None, 0.008, colour="#b7a687", surf=PLANKS, rough=0.8)


def logs(m, x0, x1, high, z, seed):
    """Firewood stacked against a wall, seen from its cut ends."""
    rng = np.random.default_rng(seed)
    r = 0.062
    rows, many = round(high / (r * 1.78)), round((x1 - x0) / (r * 2.02))
    m.box((x1 - x0 - 0.06, high * 0.93, 0.26), ((x0 + x1) / 2, high * 0.47, z + 0.20), None, 0, colour="#2d241b", surf=PLANKS, rough=1)
    for j in range(rows):
        for i in range(many - j % 2):
            if j == rows - 1 and rng.random() < 0.3 or j == rows - 2 and rng.random() < 0.06:
                continue
            x = x0 + r + (i + 0.5 * (j % 2)) * (x1 - x0) / many + rng.uniform(-0.008, 0.008)
            y = r + j * r * 1.78
            q, sides = r * rng.uniform(0.80, 1.06), int(rng.integers(4, 8))
            a = rng.uniform(0, 6) + np.linspace(0, 2 * math.pi, sides + 1)[:-1]
            k = q * rng.uniform(0.86, 1.1, sides)
            front = z + rng.uniform(-0.035, 0.03)
            p = [(x + w * math.cos(t), y + w * math.sin(t), front) for t, w in zip(a, k)]
            back = [(px, py, z + 0.30) for px, py, _ in p]
            face = shades(rng, "#c4a478", 0.13)
            m.add([(x, y, front), *p], [(0, 1 + (e + 1) % sides, 1 + e) for e in range(sides)], colour=face, surf=TIMBER, rough=0.95, n=np.tile([0, 0, -1.0], (sides + 1, 1)), uv=[(x, y)] + [(px, py) for px, py, _ in p])
            bark = shades(rng, "#6f5a43", 0.16)
            for e in range(sides):
                n = (e + 1) % sides
                m.add([p[e], back[e], back[n], p[n]][::-1], [(0, 1, 2, 3)], colour=bark, surf=TIMBER, rough=0.95)


def stack(m, ridge, slope):
    """A brick stack on the slope towards the landing field, as wide as the oven under it, under a slab on four feet."""
    rng = np.random.default_rng(274)
    x, z, w, l = STACK["x"], STACK["z"], STACK["wide"], STACK["long"]
    foot, top = ridge - (abs(x) + w / 2) * slope - 0.35, ridge + STACK["over"]
    black = lambda v: 1 - 0.62 * (smooth(top - 0.75, top + 0.1, v[:, 1]) * (0.7 + 0.5 * noise3(v * [3, 1.2, 3], 275)))[:, None] * np.ones(3)
    brick = {"surf": SQUARED, "rough": 0.92, "scale": 3.0}
    n = 5
    for i in range(n):
        a, b = foot + (top - foot) * i / n, foot + (top - foot) * (i + 1) / n
        m.box((w, b - a + 0.002, l), (x, (a + b) / 2, z), None, 0, colour=shades(rng, BRICK, 0.03), tint=black, **brick)
    # A band where it leaves the roof and one near its top.
    m.box((w + 0.12, 0.16, l + 0.12), (x, ridge + 0.32, z), None, 0.012, colour="#96523d", tint=black, **brick)
    m.box((w + 0.16, 0.13, l + 0.16), (x, top - 0.03, z), None, 0.014, colour="#96523d", tint=black, **brick)
    for sx in (-1, 1):
        for sz in (-1, 0, 1):
            m.box((0.20, 0.40, 0.20), (x + sx * (w / 2 - 0.10), top + 0.22, z + sz * (l / 2 - 0.10)), None, 0.006, colour="#7d4736", tint=black, **brick)
    m.box((w - 0.1, 0.02, l - 0.1), (x, top + 0.045, z), None, 0, colour="#0f0d0c", surf=PLASTER, rough=1)
    for s in (-1, 1):
        m.box((w * 0.68, 0.07, l + 0.34), (x + s * w * 0.29, top + 0.56, z), rot(z=-s * 24), 0.012, along=2, colour="#8f8b84", surf=SLATE, rough=0.75, tint=black)
    return x, top + 0.42, z


def boards(m, w, h, seed, up):
    """A shutter of upright boards on two battens. Its hinge is at 0, and it goes up from there, or down. The one that goes
    up is a counter when it is open, and has nothing on its inside."""
    rng = np.random.default_rng(seed)
    n = 11
    s = 1 if up else -1
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n
        # Where bread lies it is not painted, but scrubbed.
        thick = 0.017 if up else 0.026
        if up:
            m.box((w / n - 0.001, h, 0.009), (x, s * h / 2, -0.0045), None, 0.002, along=1, colour=shades(rng, "#a8926c", 0.12), surf=TIMBER, rough=0.75, scale=0.8)
        m.box((w / n - 0.001, h, thick), (x, s * h / 2, -0.026 + thick / 2), None, 0.004, along=1, colour=shades(rng, GREEN, 0.16), surf=PAINT, rough=0.78)
    for y in (0.20, 0.80):
        m.box((w - 0.10, 0.075, 0.022), (0, s * h * y, -0.036 if up else 0.010), None, 0.004, colour=shades(rng, "#545a41", 0.06), surf=PAINT, rough=0.78)
    for x in (-w * 0.36, w * 0.36):
        m.box((0.045, h * 0.66, 0.008), (x, s * h * 0.33, -0.050 if up else -0.030), None, 0.002, along=1, colour="#3b3833", surf=WORN, metal=0.5, rough=0.6)


def bread(m, at, turn, seed, size=1.0, shade=1.0, until=1.0):
    """A long loaf of dark bread with three cuts in its crust, and flour on its back. Eaten from one end: `until` there."""
    rng = np.random.default_rng(seed)
    long, wide, high = 0.178 * size, 0.084 * size, 0.128 * size
    crust = np.asarray(hexc("#94693f")) * rng.uniform(0.84, 1.12) * (1 + rng.uniform(-0.05, 0.05) * vec(1, 0, -1))
    rows, sides = 16, 14
    r = rot(y=turn)

    def on(t, a, more=0.0):
        """A spot on it: `t` from end to end, `a` round it. Flat below, where it lay on the stones."""
        full = max(0.0, 1 - abs(t) ** 3.2) ** 0.5
        up, side = math.sin(a), math.cos(a)
        y = 0.70 * up if up > 0 else 0.30 * math.copysign(abs(up) ** 0.5, up)
        q = vec(t * long, high * (0.30 + y * full) + more * up, side * (wide * full * (1 + 0.04 * math.sin(t * 3 + seed)) + more))
        return r @ q + vec(*at)

    v, col, uv = [], [], []
    for i in range(rows + 1):
        # Closer together where it rounds off.
        t = -math.cos(math.pi * i / rows) if until >= 1 else -1 + (until + 1) * (1 - math.cos(math.pi / 2 * i / rows))
        for j in range(sides + 1):
            a = 2 * math.pi * j / sides
            c = crust * (0.60 + 0.45 * float(smooth(-0.6, 0.9, math.sin(a))))
            dust = 0.72 * float(smooth(0.30, 0.95, math.sin(a))) * float(smooth(0.35, 0.75, noise3(np.array([[t * 7.5, a * 2.6, seed * 3.1]]), 276)[0]))
            col.append(np.clip(c * (1 - dust) + vec(0.84, 0.78, 0.67) * dust, 0, 1))
            v.append(on(t, a))
            uv.append((t * long + seed * 0.13, a * wide))
    w = sides + 1
    f = [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(rows) for j in range(sides)]
    skin = {"surf": CONCRETE, "rough": 0.72, "smooth": 80, "least": 0.25, "shade": shade}
    m.add(np.array(v), f, np.array(col), uv=np.array(uv), **skin)
    if until < 1:
        # The crumb: grey-brown, full of small holes, and damp at the rim under the crust.
        v, col, uv = [], [], []
        rings = (1.0, 0.965, 0.93, 0.72, 0.48, 0.24, 0.0)
        middle = on(until, 0.0) * 0.5 + on(until, math.pi) * 0.5 + vec(0, 0.012, 0)
        for k, u in enumerate(rings):
            for j in range(sides * 2 + 1):
                p = middle + (on(until, math.pi * j / sides) - middle) * u
                hole = noise3(np.array([p * 210 + 7]), 324)[0]
                c = np.asarray(hexc("#6d4826" if k == 0 else "#8f7048" if k == 1 else "#bfa273")) * (0.86 + 0.24 * hole if k > 1 else 1)
                v.append(p)
                col.append(np.clip(c, 0, 1))
                uv.append((p[2], p[1]))
        m.grid(np.array(v).reshape(len(rings), -1, 3), uv=np.array(uv).reshape(len(rings), -1, 2), flip=True, colour=np.array(col), **{**skin, "rough": 0.9, "least": 0.6})
    # Where it was cut it opened in the heat: paler, a little raised, and with a dark lip on one side.
    for k in (-0.52, 0.0, 0.52):
        if k > until - 0.2:
            continue
        v, col, uv = [], [], []
        for s in np.linspace(-1, 1, 9):
            open_ = 0.115 * (1 - s * s) ** 0.7
            for x, more, c in ((-1, 0.0005, "#94693f"), (-0.62, 0.0045, "#c39a62"), (0.1, 0.0030, "#dcbd8b"), (0.78, 0.0060, "#a97a45"), (1, 0.0005, "#6d4826")):
                t = k + s * 0.17 + x * open_
                v.append(on(t, math.pi / 2 - s * 0.95, more * size))
                col.append(np.clip(np.asarray(hexc(c)) * (0.95 + 0.1 * rng.random()), 0, 1))
                uv.append((t * long, s * wide))
        m.grid(np.array(v).reshape(9, 5, 3), uv=np.array(uv).reshape(9, 5, 2), flip=True, colour=np.array(col), **skin)


def pretzel(m, half=0.36):
    """The baker's sign, gilded once. It hangs from 0, across x, and is so wide to either side."""
    t = np.linspace(-4, 4, 64)
    unit_ = half / 2.55
    over = np.sign(t) * 0.34 * smooth(2.35, 2.8, np.abs(t)) * smooth(3.75, 3.3, np.abs(t))
    p = np.stack([(3.3 - 0.4 * t * t) * np.sin(t), -(2.5 - 0.3 * t * t) * np.cos(t), over], 1) * unit_
    top = 0.64 * unit_
    p[:, 1] -= top + 0.12
    fat = 0.019 + 0.021 * np.exp(-((t / 1.7) ** 2))
    m.tube(p, fat, 11, smooth=80, colour="#b8892f", surf=METAL, metal=0.75, rough=0.42, tint=lambda v: (0.72 + 0.5 * noise3(v * 14, 277))[:, None] * np.ones(3))
    for s in (-1, 1):
        m.tube([(s * 1.1 * unit_, 0.0, 0), (s * 1.1 * unit_, -0.125, 0)], 0.006, 5, colour="#34312d", surf=METAL, metal=0.6, rough=0.6)


def lid(m):
    """What closes the mouth of the oven while the bread is in it: an iron plate with a handle, and a brick to hold it."""
    x, y, z = MOUTH["x"], MOUTH["y"], ROOM["deep"] - 0.375
    m.slab([(px * 1.06, py * 1.04) for px, py in arch(MOUTH["wide"], MOUTH["high"])], 0.022, (x, y, z), None, 0.004, colour="#3f3b37", surf=WORN, metal=0.4, rough=0.65)
    m.tube([(x - 0.10, y + 0.24, z - 0.01), (x - 0.09, y + 0.24, z - 0.055), (x + 0.09, y + 0.24, z - 0.055), (x + 0.10, y + 0.24, z - 0.01)], 0.010, 6, colour="#4a4540", surf=METAL, metal=0.6, rough=0.5)
    m.box((0.21, 0.06, 0.10), (x + 0.06, y + 0.03, z - 0.07), rot(y=9), 0.005, colour="#96523d", surf=PLASTER, rough=0.9)


# Where the loaves lie on the counter, in the order in which they are sold.
LAID = [(-0.62, -0.33, 6), (0.63, -0.34, -5), (-0.30, -0.24, 86), (0.31, -0.22, 96), (-0.62, -0.13, -4), (0.62, -0.13, 5), (0.60, 0.13, 3), (-0.60, 0.12, -5)]


def build():
    m = Model()
    m.apart = True
    house = next(t for t in layout("sorrel")["things"] if t.get("seed") == 1 and t["what"] == "house-a")
    w, h, _ = house["size"]
    rise = w * 0.42
    x0, y0, x1, y1 = HATCH
    wide = x1 - x0
    with m.put(house["x"], 0, house["z"], house["turn"]):
        m.node("smoke", m.frame[0] @ vec(STACK["x"], h + STACK["over"] + 0.2, STACK["z"]) + m.frame[1])
        with m.put(-w / 2, 0, 0, -90):
            at = lambda *p: m.frame[0] @ vec(*p) + m.frame[1]
            for name, y, tall, up in (("counter", y0, SPLIT - y0, True), ("awning", y1, y1 - SPLIT, False)):
                m.node(name, at(0, y, -0.03))
                with m.put(0, y, -0.03):
                    boards(m, wide + 0.05, tall - 0.006, 278 + up, up)
            # Two sticks hold the upper one up, and two chains the lower one.
            m.node("props", at(0, y1, 0))
            for s in (-1, 1):
                m.tube([(s * 0.90, SPLIT + 0.08, -0.03), (s * 0.90, y1 - 0.18, -0.80)], 0.013, 6, colour="#8a7354", surf=PLANKS, rough=0.8)
            m.node("chains", at(0, y0, 0))
            for s in (-1, 1):
                m.tube([(s * 0.93, SPLIT - 0.02, -0.02), (s * 0.93, y0 + 0.02, -0.42)], 0.0075, 5, caps=False, colour="#4a4640", surf=METAL, metal=0.7, rough=0.5)
            for i, (x, z, turn) in enumerate(LAID):
                m.node(f"loaf-{i}", at(x, y0, z))
                bread(m, (x, y0 + 0.004, z), turn, 280 + i)
            # What cools on the shelves inside.
            m.node("rack", at(-ROOM["half"] + 0.2, 1.4, 1.5))
            for k, y in enumerate(SHELVES[:-1]):
                for i in range(6):
                    if (i + k * 5) % 11 != 7:
                        bread(m, (-ROOM["half"] + 0.215, y + 0.018, 0.96 + i * 0.232), 5 * math.sin(i * 3 + k), 290 + k * 6 + i, 0.94, 0.45)
            # The sign on its bracket, which is wrought iron and was the smith's present. It hangs along the wall, so that
            # it is seen from the landing field.
            x, y, z = 1.95, 3.12, -0.66
            m.node("bracket", at(x, y, 0))
            iron = {"colour": "#34312d", "surf": METAL, "metal": 0.5, "rough": 0.62}
            m.box((0.05, 0.62, 0.022), (x, y - 0.20, -0.012), None, 0.004, **iron)
            m.tube([(x, y, -0.01), (x, y, z)], 0.013, 6, **iron)
            m.tube([(x - 0.21, y, z), (x + 0.21, y, z)], 0.012, 6, **iron)
            m.tube([(x, y - 0.42 + 0.40 * math.sin(t), -0.02 - 0.50 * (1 - math.cos(t))) for t in np.linspace(0, math.pi / 2, 9)], 0.010, 6, **iron)
            for s in (-1, 1):
                k = np.linspace(0, 2.4 * math.pi, 16)
                r = 0.052 - 0.0045 * k
                m.tube([(x + s * (0.21 + r[i] * math.sin(t)), y + 0.052 - r[i] * math.cos(t), z) for i, t in enumerate(k)], 0.0085, 5, **iron)
            m.node("sign", at(x, y - 0.012, z))
            with m.put(x, y - 0.012, z):
                pretzel(m)
            # Embers in the oven, seen through its mouth. The game says how bright.
            m.node("fire", at(MOUTH["x"], MOUTH["y"] + 0.1, ROOM["deep"]))
            z = ROOM["deep"] - 0.02
            rng = np.random.default_rng(279)
            for i in range(26):
                x = MOUTH["x"] + rng.uniform(-0.28, 0.28)
                r = rng.uniform(0.022, 0.050)
                m.ball((r, r * 0.8, r), (x, MOUTH["y"] + 0.02 + rng.uniform(0, 0.035), z + rng.uniform(-0.12, 0.12)), None, 4, 6, colour=("#ff7a1c", "#ff9a34", "#d8480f", "#8a2408")[int(rng.integers(4))], surf=PLASTER, flag="glow", least=1.0, shade=1.0)
            m.node("glow", at(MOUTH["x"], 1.30, ROOM["deep"] - 0.75))
            m.lamp((MOUTH["x"], 1.30, ROOM["deep"] - 0.75), name="hearth", colour="#ff8a34", bright=2.6, reach=4.4, glow=0.0, flicker=0.35)
            m.node("light", at(0.35, 2.45, 1.0))
            lantern(m, 0.35, 2.06, 1.0, "#4a4238", bright=1.7, reach=4.4, lift=0)
            m.node("lid", at(MOUTH["x"], MOUTH["y"], ROOM["deep"] - 0.375))
            lid(m)
    return m
