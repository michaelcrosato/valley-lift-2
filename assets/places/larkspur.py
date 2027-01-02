"""Camp Larkspur: a steel-plank pad, two tents and everything Dagny could trade for."""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 1.8
GROUND = -0.02

LAYOUT = layout("larkspur")


def pad(m, half=7.6):
    """Pierced steel planks laid by hand on bare earth, with a painted ring and H."""
    rng = np.random.default_rng(5)
    row = 0.4
    n = int(2 * half / row)
    oil = lambda v: np.clip(
        1 - 0.55 * smooth(1.5, 0.2, np.hypot(v[:, 0] - 0.2, (v[:, 2] - 1.1) * 0.8) + 0.9 * (noise3(v * 1.9, 3) - 0.5))
        - 0.25 * smooth(0.55, 0.8, noise3(v * 0.7, 8)), 0.3, 1.2)
    for i in range(n):
        z0 = -half + i * row
        y = 0.028 + rng.uniform(-0.006, 0.006)
        x = -half - rng.uniform(0, 0.5) - (0.9 if i % 2 else 0)
        k = int(rng.integers(8)) * 0.1
        while x < half:
            end = min(x + 3.05, half + rng.uniform(0, 0.6))
            if end - x < 0.4:
                break
            c = shades(rng, "#d6d2c8", 0.16)
            xs = np.linspace(x + 0.006, end - 0.006, 5)
            z1 = z0 + row - 0.004
            top = [(a, y, z) for z in (z0, z1) for a in xs]
            uv = [(z - z0 + (0.4 if i % 2 else 0), a + k) for z in (z0, z1) for a in xs]
            m.add(top, [(j, 5 + j, 6 + j, 1 + j) for j in range(4)], uv=uv, colour=c, surf=MATTING, rough=0.78, metal=0.12, n=np.tile([0, 1, 0], (10, 1)), tint=oil)
            for a, b, q in ((xs[0], xs[0], -1), (xs[-1], xs[-1], 1)):
                m.add([(a, y, z0), (a, y, z1), (a, -0.12, z1), (a, -0.12, z0)], [(0, 1, 2, 3)], colour="#5b4a3a", surf=WORN, rough=0.8)
            if i in (0, n - 1):
                z = z0 if i == 0 else z1
                m.add([(xs[0], y, z), (xs[-1], y, z), (xs[-1], -0.12, z), (xs[0], -0.12, z)], [(0, 1, 2, 3)], colour="#5b4a3a", surf=WORN, rough=0.8)
            x = end

    fade = lambda v: 0.62 + 0.36 * smooth(0.25, 0.62, noise3(v * 1.6, 21)) - 0.25 * smooth(0.62, 0.8, noise3(v * 3.7, 4))

    def paint(quads, colour="#e8e3d2"):
        for q in quads:
            p = np.array([(x, 0.041, z) for x, z in q])
            m.add(p, [(0, 1, 2, 3)], uv=p[:, [0, 2]] * 0.9, colour=colour, surf=WORN, rough=0.7, n=np.tile([0, 1, 0], (4, 1)), tint=fade)

    a = np.linspace(0, 2 * math.pi, 73)
    paint([[(5.1 * math.cos(p), 5.1 * math.sin(p)), (5.6 * math.cos(p), 5.6 * math.sin(p)), (5.6 * math.cos(q), 5.6 * math.sin(q)), (5.1 * math.cos(q), 5.1 * math.sin(q))] for p, q in zip(a[:-1], a[1:])])
    bar = []
    for s in (-1, 1):
        bar += [[(s * 1.35 - 0.32, z), (s * 1.35 + 0.32, z), (s * 1.35 + 0.32, z + 0.9), (s * 1.35 - 0.32, z + 0.9)] for z in np.arange(-2.25, 2.2, 0.9)]
    bar += [[(x, -0.32), (x + 0.515, -0.32), (x + 0.515, 0.32), (x, 0.32)] for x in np.linspace(-1.03, 0.515, 4)]
    paint(bar)
    paint([[(-0.05, -3.9), (0.05, -3.9), (0.45, -3.2), (-0.45, -3.2)]], "#e2b23a")
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (half - 0.35), sz * (half - 0.35)
            m.lathe([(0.11, 0.03), (0.11, 0.09), (0.085, 0.13), (0.085, 0.13)], (x, 0, z), None, 10, colour="#e2b23a", surf=PAINT, rough=0.5)
            m.lathe([(0.08, 0.13), (0.07, 0.20), (0, 0.225)], (x, 0, z), None, 10, colour="#ffd9a0", surf=PAINT, rough=0.2, flag="glow")
            m.lamp((x, 0.17, z), colour="#ffcb8a", bright=1.2, reach=9, glow=0.42, lift=0.26)


def duckboard(m, a, b, seed=0):
    """Slatted walkway from one spot to another."""
    rng = np.random.default_rng(seed)
    a, b = np.array(a, float), np.array(b, float)
    long = np.hypot(*(b - a))
    turn = math.degrees(math.atan2(b[0] - a[0], -(b[1] - a[1])))
    mid = (a + b) / 2
    with m.put(mid[0], 0, mid[1], turn):
        for s in (-1, 1):
            m.box((0.07, 0.07, long), (s * 0.3, 0.02, 0), None, 0, colour=OLDWOOD, surf=PLANKS, rough=0.9)
        n = round(long / 0.16)
        for i in range(n):
            m.box((0.82, 0.026, 0.115), (rng.uniform(-0.03, 0.03), 0.068, -long / 2 + (i + 0.5) * long / n), rot(y=rng.uniform(-3, 3)), 0, colour=shades(rng, "#9d8f78", 0.16), surf=PLANKS, rough=0.9)


def cable(m, points, colour="#20211e", r=0.014):
    p = np.array([(x, 0.015 + (y if len(q) == 0 else y), z) for (x, y, z, *q) in points])
    m.tube(p, r, 5, caps=False, colour=colour, surf=RUBBER, rough=0.8)


def ops_tent(m, w, h, l):
    tent(m, w, h, l, 1.75, OLIVE, door=2.6, seed=3, fly=3.1, trim="#6a6d49")
    # Inside, seen through the doorway: a map board, cots, shelves and a lamp.
    m.box((w - 0.4, 0.03, l - 0.3), (0, 0.02, 0), None, 0, colour="#6a6250", surf=PLANKS, rough=0.9)
    m.box((1.7, 1.1, 0.04), (-0.9, 1.45, l / 2 - 0.35), None, 0, colour="#c9bd98", surf=CANVAS, rough=0.9)
    for x, y, c in ((-1.3, 1.6, "#b5432a"), (-0.7, 1.3, "#2f5f86"), (-0.4, 1.7, "#b5432a")):
        m.box((0.05, 0.05, 0.02), (x, y, l / 2 - 0.38), None, 0, colour=c, surf=PAINT)
    m.box((0.75, 0.42, 1.9), (-1.9, 0.24, 1.2), None, 0.02, colour="#70745a", surf=CANVAS, rough=0.95)
    m.box((0.7, 0.12, 0.4), (-1.9, 0.5, 2.0), None, 0.04, colour="#c9c2ad", surf=CLOTH, rough=0.95)
    for y in (0.5, 0.95, 1.4):
        m.box((0.45, 0.03, 1.8), (2.2, y, 1.0), None, 0, colour=OLDWOOD, surf=PLANKS, rough=0.9)
        for i in range(4):
            m.box((0.3, 0.22, 0.3), (2.2, y + 0.125, 0.35 + i * 0.42), None, 0.01, colour=("#7d6a48", "#5d6247", "#8b3b28", "#a29573")[(i + int(y * 3)) % 4], surf=PAINT, rough=0.8)
    m.lathe([(0, 0), (0.07, 0.01), (0.08, 0.05), (0.06, 0.18), (0.03, 0.21), (0, 0.215)], (0.3, 2.15, -l / 2 + 0.9), None, 10, colour="#ffcf8a", surf=PAINT, flag="glow")
    m.lamp((0.3, 2.12, -l / 2 + 0.9), name="lamp-tent", colour="#ffb765", bright=4.5, reach=13, glow=0.6)
    m.tube([(0.3, 2.35, -l / 2 + 0.9), (0.3, 3.0, -l / 2 + 0.9)], 0.006, 4, caps=False, colour=BLACK)
    # And a lantern on a pole of the fly, so that one sees by night who is talking.
    x, z = 0.1 - w / 2, -l / 2 - 3.1
    m.tube([(x, 2.07, z), (x + 0.08, 2.085, z), (x + 0.15, 2.055, z), (x + 0.165, 2.075, z)], 0.006, 5, colour=IRONGREY, surf=METAL, metal=0.6, rough=0.5)
    lantern(m, x + 0.15, 1.695, z, colour="#8d3a2a", bright=4.2, reach=12, lift=0)
    # Stove pipe.
    m.tube([(1.2, 0.3, 2.4), (1.2, 3.0, 2.4), (1.2, 3.55, 2.4)], 0.06, 10, colour="#5b554d", surf=WORN, rough=0.6, metal=0.4)
    m.lathe([(0.13, 0), (0.0, 0.10)], (1.2, 3.6, 2.4), None, 10, colour="#5b554d", surf=WORN, rough=0.6, metal=0.4)
    for s in (-1, 1):
        with m.put(s * (w / 2 + 0.42), 0, 0.6, 90):
            bags(m, 4.2, 0.33, 0.5, 31 + s)


def sleep_tent(m, w, h, l):
    tent(m, w, h, l, 1.35, KHAKI, door=0.9, seed=9, trim="#7c7152")
    m.box((w - 0.4, 0.03, l - 0.3), (0, 0.02, 0), None, 0, colour="#6a6250", surf=PLANKS, rough=0.9)
    for s in (-1, 1):
        m.box((0.75, 0.36, 1.9), (s * 1.4, 0.22, 0.6), None, 0.03, colour="#6d7052", surf=CANVAS, rough=0.95)
        m.box((0.74, 0.1, 1.3), (s * 1.4, 0.44, 0.9), None, 0.04, colour=("#7b3a2b", "#48586a")[s > 0], surf=CLOTH, rough=0.95)
    with m.put(1.6, 0, -l / 2 - 0.8, 20):
        chair(m)
    for i, x in enumerate((-1.35, -1.12)):
        m.box((0.1, 0.3, 0.26), (x, 0.15, -l / 2 - 0.35 - i * 0.05), rot(y=8), 0.03, colour="#2f2a24", surf=RUBBER, rough=0.8)


def chair(m, colour="#5f6a4c"):
    for s in (-1, 1):
        m.tube([(s * 0.24, 0, -0.24), (s * 0.24, 0.44, 0.2)], 0.012, 6, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)
        m.tube([(s * 0.24, 0, 0.22), (s * 0.24, 0.44, -0.22)], 0.012, 6, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)
        m.tube([(s * 0.24, 0.44, 0.2), (s * 0.24, 0.86, 0.32)], 0.012, 6, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)
    k = {"surf": CANVAS, "rough": 0.9, "smooth": 80}
    m.grid([[(x, 0.44 - 0.05 * (1 - (x / 0.24) ** 2), z) for x in np.linspace(-0.24, 0.24, 6)] for z in (-0.22, 0, 0.2)], both=True, colour=colour, **k)
    m.grid([[(x, 0.54 + 0.32 * t, 0.23 + 0.09 * t + 0.04 * (1 - (x / 0.24) ** 2)) for x in np.linspace(-0.24, 0.24, 6)] for t in (0, 0.5, 1)], both=True, colour=colour, **k)


def radio_table(m, w, h, l):
    m.box((w, 0.035, l), (0, 0.76, 0), None, 0.006, colour="#8f8166", surf=PLANKS, rough=0.75, along=0)
    for x in (-w / 2 + 0.12, w / 2 - 0.12):
        for s in (-1, 1):
            m.tube([(x, 0, s * (l / 2 - 0.06)), (x, 0.75, -s * (l / 2 - 0.06))], 0.017, 6, colour=IRONGREY, surf=METAL, metal=0.6, rough=0.5)

    def dial(x, y, r, z, c="#c9c4b4"):
        m.lathe([(r, 0), (r * 0.92, 0.02), (0, 0.022)], (x, y, z), rot(x=-90), 10, colour=c, surf=PAINT, rough=0.4)

    # The big set, back to the tent, with a lit tuning window, and a smaller one on top.
    z = 0.12
    m.box((0.62, 0.34, 0.36), (-0.42, 0.95, z), None, 0.012, colour="#4d5340", surf=WORN, rough=0.5)
    m.box((0.58, 0.30, 0.02), (-0.42, 0.95, z - 0.185), None, 0.004, colour="#2e322a", surf=PAINT, rough=0.55)
    m.box((0.24, 0.07, 0.01), (-0.50, 1.03, z - 0.198), None, 0, colour="#ffd48a", surf=PAINT, flag="glow")
    dial(-0.26, 1.02, 0.045, z - 0.196)
    for i in range(5):
        dial(-0.64 + i * 0.1, 0.87, 0.018, z - 0.196, "#1b1c1a")
    for i, c in enumerate(("#5bff8c", "#ff5a3c")):
        m.box((0.012, 0.012, 0.012), (-0.2 + i * 0.03, 0.92, z - 0.198), None, 0, colour=c, surf=PAINT, flag="glow")
    m.box((0.40, 0.18, 0.28), (-0.46, 1.21, z), None, 0.01, colour="#6b6f5a", surf=WORN, rough=0.5)
    m.lathe([(0.065, 0), (0.06, 0.012), (0, 0.004)], (-0.56, 1.21, z - 0.14), rot(x=-90), 14, colour="#1b1c1a", surf=PAINT, rough=0.8)
    dial(-0.36, 1.21, 0.03, z - 0.14)
    m.tube([(-0.36, 1.3, z + 0.1), (-0.36, 2.2, z + 0.14)], 0.006, 5, colour=BLACK, surf=METAL, metal=0.5)
    # Handset on its hook, headphones, map, mug, lamp, tin of pencils.
    m.tube([(-0.02, 0.86, 0.0), (0.0, 0.92, 0.05), (0.02, 0.86, 0.18)], 0.02, 6, colour=BLACK, surf=PAINT, rough=0.4)
    m.tube([(0.02 + 0.03 * math.cos(a * 3), 0.80 + 0.008 * math.sin(a * 5), 0.12 - a * 0.05) for a in np.linspace(0, 5, 22)], 0.006, 4, caps=False, colour=BLACK, surf=PAINT, rough=0.5)
    m.grid([[(x, 0.781 + 0.004 * math.sin(x * 14 + y * 9), y) for x in np.linspace(0.12, 0.84, 6)] for y in np.linspace(-0.32, 0.18, 4)], colour="#d8cda6", surf=CANVAS, rough=0.85, flip=True)
    for a, b in (((0.2, -0.2), (0.55, 0.0)), ((0.55, 0.0), (0.72, -0.18))):
        m.box((math.hypot(b[0] - a[0], b[1] - a[1]), 0.002, 0.008), ((a[0] + b[0]) / 2, 0.789, (a[1] + b[1]) / 2), rot(y=-math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))), 0, colour="#b5432a", surf=PAINT)
    m.lathe([(0.0, 0.0), (0.04, 0), (0.042, 0.09), (0.036, 0.09), (0.034, 0.02)], (0.66, 0.78, 0.26), None, 12, colour="#b43c2a", surf=PAINT, rough=0.3)
    m.lathe([(0.0, 0.0), (0.09, 0), (0.08, 0.03), (0.06, 0.05), (0.06, 0.06)], (0.24, 0.78, 0.28), None, 12, colour="#46503c", surf=PAINT, rough=0.4)
    m.lathe([(0.05, 0.06), (0.06, 0.12), (0.05, 0.19), (0.03, 0.21)], (0.24, 0.78, 0.28), None, 12, colour="#ffdca0", surf=PAINT, flag="glow")
    m.lathe([(0.07, 0.21), (0.03, 0.27), (0, 0.28)], (0.24, 0.78, 0.28), None, 12, colour="#46503c", surf=PAINT, rough=0.4)
    m.lamp((0.24, 1.08, 0.28), name="lamp-radio", colour="#ffb765", bright=1.8, reach=9, glow=0.4, flicker=0.1)
    # Batteries underneath.
    for x in (-0.4, -0.08):
        m.box((0.28, 0.24, 0.2), (x, 0.13, 0.1), None, 0.01, colour="#2a2b29", surf=PAINT, rough=0.5)
        m.box((0.2, 0.02, 0.12), (x, 0.26, 0.1), None, 0, colour="#a8442b", surf=PAINT, rough=0.5)
    with m.put(-0.1, 0, 0.75, 185):
        chair(m)


def mast(m, w, h, l):
    """A guyed lattice mast in three legs."""
    k = {"colour": "#9a9d98", "surf": METAL, "metal": 0.75, "rough": 0.5}
    legs = [np.array([0.17 * math.cos(a), 0, 0.17 * math.sin(a)]) for a in (0.3, 0.3 + 2 * math.pi / 3, 0.3 + 4 * math.pi / 3)]
    for i, p in enumerate(legs):
        for lo, hi, c in ((0, 0.34, "#b9472c"), (0.34, 0.67, "#dcd6c6"), (0.67, 1.0, "#b9472c")):
            m.tube([p + vec(0, h * lo, 0), p + vec(0, h * hi, 0)], 0.02, 6, caps=False, **{**k, "colour": c, "surf": WORN, "metal": 0.1})
        q = legs[(i + 1) % 3]
        n = round(h / 0.42)
        for j in range(n):
            a, b = (p, q) if j % 2 else (q, p)
            m.tube([a + vec(0, h * j / n, 0), b + vec(0, h * (j + 1) / n, 0)], 0.008, 4, caps=False, **k)
    m.box((0.6, 0.12, 0.6), (0, 0.03, 0), None, 0.02, colour="#a7a49a", surf=CONCRETE, rough=0.95)
    m.tube([(0, h - 0.4, 0), (0, h + 2.6, 0)], [0.022, 0.008], 6, **k)
    for y, reach in ((h * 0.62, 5.2), (h * 0.97, 6.4)):
        for a in (0.3, 0.3 + 2 * math.pi / 3, 0.3 + 4 * math.pi / 3):
            m.tube([(0.17 * math.cos(a), y, 0.17 * math.sin(a)), (reach * math.cos(a), 0.05, reach * math.sin(a))], 0.008, 4, caps=False, colour="#777a76", surf=METAL, metal=0.7, rough=0.5)
            m.box((0.12, 0.3, 0.12), (reach * math.cos(a), 0.05, reach * math.sin(a)), None, 0.01, colour="#a7a49a", surf=CONCRETE)
    # Two folded dipoles and a dish somebody threw away.
    for y, a in ((h * 0.80, 30), (h * 0.90, 120)):
        r = rot(y=a)
        m.tube([vec(0, y, 0), vec(0, y, 0) + r @ vec(0.9, 0, 0)], 0.012, 5, **k)
        for s in (-1, 1):
            m.tube([vec(0, y, 0) + r @ vec(0.9, -0.8, s * 0.05), vec(0, y, 0) + r @ vec(0.9, 0.8, s * 0.05)], 0.01, 5, **k)
    m.lathe([(0.42, 0.12), (0.3, 0.05), (0.15, 0.01), (0, 0)], (0.25, h * 0.52, -0.1), rot(x=-70, y=-60), 16, inside=True, colour="#cfcabb", surf=PAINT, rough=0.6)
    m.lathe([(0.42, 0.12), (0.3, 0.05), (0.15, 0.01), (0, 0)], (0.25, h * 0.52, -0.1), rot(x=-70, y=-60), 16, colour="#a5a194", surf=PAINT, rough=0.6)
    m.lathe([(0.05, 0), (0.06, 0.05), (0.05, 0.13), (0, 0.16)], (0, h + 0.02, 0.0), None, 10, colour="#ff4a30", surf=PAINT, flag="glow")
    m.lamp((0, h + 0.1, 0), name="lamp-mast", colour="#ff3a22", bright=5, reach=24, glow=1.5)


def generator(m, w, h, l):
    k = {"colour": "#b98a2a", "surf": WORN, "rough": 0.5}
    d = {"colour": "#33342f", "surf": PAINT, "rough": 0.7}
    for s in (-1, 1):
        m.box((w, 0.08, 0.1), (0, 0.06, s * (l / 2 - 0.08)), None, 0.01, **k)
        m.tube([(-w / 2 + 0.05, 0.1, s * (l / 2 - 0.08)), (-w / 2 + 0.05, h - 0.12, s * (l / 2 - 0.08)), (w / 2 - 0.05, h - 0.12, s * (l / 2 - 0.08)), (w / 2 - 0.05, 0.1, s * (l / 2 - 0.08))], 0.022, 8, **k)
    m.box((0.62, 0.55, 0.5), (0.36, 0.42, 0), None, 0.03, **d)
    for i in range(7):
        m.box((0.02, 0.44, 0.56), (0.12 + i * 0.08, 0.46, 0), None, 0, colour="#5a5c57", surf=METAL, metal=0.6, rough=0.5)
    m.lathe([(0, 0), (0.24, 0), (0.25, 0.03), (0.25, 0.5), (0.24, 0.53), (0, 0.53)], (-0.02, 0.42, 0), rot(z=90), 18, colour="#5e6a5a", surf=PAINT, rough=0.5)
    m.lathe([(0, 0), (0.17, 0), (0.18, 0.03), (0.18, 0.55), (0, 0.57)], (0.55, h - 0.22, 0), rot(z=90), 14, **k)
    m.box((0.04, 0.4, 0.5), (-w / 2 + 0.12, 0.62, 0), None, 0.01, colour="#3f463a", surf=PAINT, rough=0.5)
    for i, c in enumerate(("#5bff8c", "#ffb347")):
        m.box((0.012, 0.025, 0.025), (-w / 2 + 0.095, 0.72, -0.1 + i * 0.08), None, 0, colour=c, surf=PAINT, flag="glow")
    m.tube([(0.5, 0.55, -0.2), (0.5, 0.75, -0.34), (0.5, 1.2, -0.36), (0.5, 1.42, -0.36)], 0.03, 8, colour="#6e4a34", surf=WORN, rough=0.8, metal=0.3)
    m.lathe([(0.03, 0), (0.07, 0.03), (0.07, 0.27), (0.03, 0.3)], (0.5, 0.92, -0.36), None, 10, colour="#7c5a44", surf=WORN, rough=0.8, metal=0.3)
    can(m, (w / 2 + 0.35, 0, 0.1), 12)
    can(m, (w / 2 + 0.38, 0, -0.35), -8, "#8b2f22")


def fuel_tank(m, w, h, l):
    k = {"colour": "#c9c3ae", "surf": WORN, "rough": 0.5, "metal": 0.05, "tint": grime(1.0, 2.4, 0.2, 0.14, 2)}
    f = {"colour": "#5e6156", "surf": WORN, "rough": 0.6, "metal": 0.2}
    r, y = 0.78, h - 0.86
    prof = [(0, -w / 2), (r * 0.5, -w / 2 + 0.03), (r * 0.85, -w / 2 + 0.12), (r, -w / 2 + 0.26), (r, -0.5), (r + 0.012, -0.49), (r + 0.012, -0.44), (r, -0.43), (r, 0.43), (r + 0.012, 0.44), (r + 0.012, 0.49), (r, 0.5), (r, w / 2 - 0.26), (r * 0.85, w / 2 - 0.12), (r * 0.5, w / 2 - 0.03), (0, w / 2)]
    m.lathe(prof, (0, y, 0), rot(z=90), 30, **k)
    m.lathe([(r + 0.006, -0.2), (r + 0.006, 0.2)], (0, y, 0), rot(z=90), 30, colour="#e0a92b", surf=WORN, rough=0.5)
    for x in (-w / 2 + 0.6, w / 2 - 0.6):
        for s in (-1, 1):
            m.tube([(x, 0, s * 0.82), (x, y - 0.35, s * 0.62)], 0.05, 8, **f)
        m.tube([(x, 0.7, -0.76), (x, 0.7, 0.76)], 0.035, 8, **f)
        m.tube([(x, 0.7, -0.76), (x, y - 0.55, 0.62)], 0.022, 6, **f)
        m.slab([(-0.7, -0.35), (0.7, -0.35), (0.72, 0.1), (0.5, -0.12), (0.25, -0.22), (0, -0.25), (-0.25, -0.22), (-0.5, -0.12), (-0.72, 0.1)], 0.08, (x, y - 0.55, 0), rot(y=90), **f)
    for s in (-1, 1):
        m.tube([(-w / 2 + 0.6, 0.7, s * 0.76), (w / 2 - 0.6, 0.7, s * 0.76)], 0.035, 8, **f)
        m.tube([(w / 2 + 0.05, 0, s * 0.2), (w / 2 + 0.05, h, s * 0.2)], 0.02, 6, **f)
    for i in range(9):
        m.tube([(w / 2 + 0.05, 0.3 + i * 0.34, -0.2), (w / 2 + 0.05, 0.3 + i * 0.34, 0.2)], 0.014, 5, **f)
    m.lathe([(0.2, 0), (0.2, 0.08), (0.16, 0.12), (0, 0.13)], (0.2, y + r - 0.02, 0), None, 14, **f)
    m.tube([(-0.9, y - r + 0.02, 0), (-0.9, 1.0, 0), (-0.9, 0.95, -0.5), (-0.9, 0.95, -0.9)], 0.035, 8, **f)
    m.box((0.3, 0.42, 0.24), (-0.9, 1.0, -0.98), None, 0.03, colour="#a8382a", surf=WORN, rough=0.45)
    m.lathe([(0.085, 0), (0.085, 0.02), (0, 0.022)], (-0.9, 1.08, -1.1), rot(x=-90), 14, colour="#e8e4d6", surf=PAINT, rough=0.3)
    coil = [(0.35 * math.cos(a) * (1 + a * 0.012), 0.05 + a * 0.0045, -1.55 + 0.35 * math.sin(a) * (1 + a * 0.012)) for a in np.linspace(0, 6 * math.pi, 52)]
    m.tube([(-0.9, 0.85, -1.08), (-0.75, 0.3, -1.3), *coil, (0.55, 0.05, -1.9), (0.9, 0.05, -2.0)], 0.028, 7, colour="#1f201e", surf=RUBBER, rough=0.7)
    m.tube([(0.9, 0.05, -2.0), (1.12, 0.07, -2.04), (1.24, 0.12, -2.07)], [0.03, 0.026, 0.014], 7, colour=STEEL, surf=METAL, metal=0.8, rough=0.4)
    # A flame in a diamond: keep fire away.
    with m.put(0.95, y, -r - 0.012, 0, r=rot(z=45)):
        m.box((0.42, 0.42, 0.012), (0, 0, 0), None, 0, colour="#e2b23a", surf=PAINT, rough=0.5)
    m.slab([(0, 0.17), (0.05, 0.08), (0.10, 0.03), (0.09, -0.08), (0.04, -0.13), (-0.05, -0.13), (-0.10, -0.06), (-0.085, 0.02), (-0.045, -0.01), (-0.02, 0.09)], 0.006, (0.95, y, -r - 0.024), None, colour="#1c1b18", surf=PAINT, rough=0.5)
    m.lathe([(0, 0), (0.075, 0), (0.08, 0.02), (0.08, 0.42), (0.05, 0.48), (0.03, 0.5), (0.03, 0.55), (0, 0.55)], (w / 2 - 0.25, 0, -1.05), None, 12, colour="#b3261a", surf=PAINT, rough=0.3)


def drums(m, w, h, l):
    rng = np.random.default_rng(2)
    spots = [(-0.95, 0.35), (-0.32, 0.42), (0.32, 0.36), (-0.66, -0.2), (0.02, -0.18)]
    colours = [OLIVE, "#7c3626", OLIVE, "#51606a", "#a98a35"]
    for i, ((x, z), c) in enumerate(zip(spots, colours)):
        drum(m, (x + rng.uniform(-0.03, 0.03), 0, z), rot(y=rng.uniform(0, 360)), shades(rng, c), i)
    drum(m, (1.0, 0.29, -0.42), rot(z=0, x=90), shades(rng, OLIVE), 7)
    for s in (0.72, 1.28):
        m.box((0.12, 0.12, 0.3), (s, 0.05, -0.05), None, 0, colour=OLDWOOD, surf=PLANKS, rough=0.9)
    # Hand pump on one.
    m.tube([(0.32, 0.86, 0.36), (0.32, 1.28, 0.36), (0.45, 1.33, 0.30), (0.56, 1.22, 0.26)], 0.02, 6, colour="#b3462c", surf=PAINT, rough=0.5)
    m.tube([(0.32, 1.2, 0.36), (0.12, 1.42, 0.44)], 0.01, 5, colour=STEEL, surf=METAL, metal=0.7)
    m.lathe([(0.15, 0.16), (0.03, 0.04), (0.02, 0)], (-0.3, 0.87, 0.4), None, 10, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)


def camp_truck(m, w, h, l):
    def load(m):
        rng = np.random.default_rng(8)
        for x, z, s, c in ((-0.5, 0.7, (0.9, 0.55, 0.7), WOOD), (0.45, 0.65, (0.7, 0.5, 0.7), "#8f8a63"), (-0.35, 1.65, (0.8, 0.6, 0.8), "#a58d63")):
            with m.put(x, 1.17, z, rng.uniform(-6, 6)):
                crate(m, s, c, int(rng.integers(99)))
        with m.put(0.55, 1.17, 1.75, 40):
            wheel(m, (0, 0.13, 0), 1, 0.42, 0.24)
        for i in range(3):
            can(m, (0.8, 1.17, 2.3 + i * 0.22), 90 + 4 * i)
        for i in range(4):
            bag(m, (-0.6 + (i % 2) * 0.5, 1.26 + (i // 2) * 0.15, 2.6), rng.uniform(-10, 10), 0, shades(rng, "#b3a888", 0.1), seed=i)

    truck(m, "#66694a", seed=4, load=load)


def pallets(m, w, h, l):
    pallet(m, 1.2, 1.05, (-0.65, 0, 0.55), 3, 1)
    pallet(m, 1.2, 1.05, (0.68, 0, 0.5), -4, 2)
    pallet(m, 1.2, 1.05, (0.05, 0, -0.66), 86, 3)


def stores(m, w, h, l):
    rng = np.random.default_rng(12)
    pallet(m, 1.3, 1.5, (-0.85, 0, 0), 0, 5)
    pallet(m, 1.3, 1.5, (0.75, 0, 0), 2, 6)
    for x, z, y, s, c in (
        (-1.1, -0.35, 0.135, (0.75, 0.55, 0.65), WOOD), (-1.1, 0.4, 0.135, (0.75, 0.55, 0.65), "#a08b63"), (-0.42, 0.0, 0.135, (0.55, 0.5, 1.1), "#7a7e5c"),
        (-1.08, 0.02, 0.69, (0.7, 0.45, 0.9), "#6b7050"), (0.55, -0.3, 0.135, (0.9, 0.6, 0.75), "#9a8a68"), (0.7, 0.45, 0.135, (0.7, 0.42, 0.6), WOOD),
    ):
        with m.put(x, y, z, rng.uniform(-5, 5)):
            crate(m, s, c, int(rng.integers(99)))
    for i in range(3):
        for j in range(2):
            bag(m, (1.2, 0.22 + 0.15 * i, -0.35 + 0.5 * j + 0.05 * i), rng.uniform(80, 100), 0, shades(rng, "#c1b695", 0.08), seed=i * 3 + j)
    # A tarpaulin thrown over the right-hand pile.
    n = 15
    p = np.zeros((n, n, 3))
    for i, a in enumerate(np.linspace(-1, 1, n)):
        for j, b in enumerate(np.linspace(-1, 1, n)):
            x, z = a * 1.0, b * 1.02
            top = 0.86 - 0.18 * smooth(0.0, 0.5, z)
            out = max(abs(x) - 0.62, 0) / 0.38 + max(abs(z) - 0.68, 0) / 0.34
            y = top * (1 - min(out, 1) ** 0.8 * 0.72) + 0.035 * math.sin(a * 9 + b * 4) * min(1, out + 0.3)
            pull = 0.18 * min(out, 1)
            p[i, j] = (0.6 + x * (1 - pull), y, z * (1 - pull))
    blanket(m, p, "#4f6152", surf=CANVAS, tint=grime(0, 0.6, 0.35, 0.16, 6), smooth=70)


def windsock(m, w, h, l):
    k = {"colour": "#d9d5c8", "surf": WORN, "rough": 0.6, "metal": 0.1}
    m.tube([(0, 0, 0), (0, h * 0.5, 0), (0, h, 0)], [0.05, 0.04, 0.03], 8, **k)
    m.box((0.4, 0.1, 0.4), (0, 0.02, 0), None, 0.02, colour="#a7a49a", surf=CONCRETE)
    for a in (0.5, 0.5 + 2 * math.pi / 3, 0.5 + 4 * math.pi / 3):
        m.tube([(0, h * 0.72, 0), (2.0 * math.cos(a), 0.02, 2.0 * math.sin(a))], 0.007, 4, caps=False, colour="#777a76", surf=METAL, metal=0.7)


def sock(m, at):
    """The windsock itself, blowing towards -z, as its own part so it can swing."""
    m.node("sock", at)
    r0, r1, long = 0.34, 0.15, 2.5
    with m.put(*at):
        m.tube([(0, -0.35, 0), (0, 0.34, 0)], 0.014, 6, colour=STEEL, surf=METAL, metal=0.7)
        m.tube([(r0 * math.cos(a), r0 * math.sin(a), -0.05) for a in np.linspace(0, 2 * math.pi, 19)], 0.012, 5, caps=False, colour=STEEL, surf=METAL, metal=0.7)
        for i in range(5):
            z = np.linspace(-0.05 - long * i / 5, -0.05 - long * (i + 1) / 5, 4)
            p = [[((r0 + (r1 - r0) * -(q + 0.05) / long) * math.cos(a), (r0 + (r1 - r0) * -(q + 0.05) / long) * math.sin(a) - 0.05 * ((q + 0.05) / long) ** 2, q) for a in np.linspace(0, 2 * math.pi, 15)] for q in z]
            m.grid(p, both=True, colour=("#dd6a1c", "#ece6d6")[i % 2], surf=CLOTH, rough=0.9, flag="cloth", smooth=80)


def fire(m, w, h, l):
    rng = np.random.default_rng(4)
    for i in range(11):
        a = 2 * math.pi * i / 11
        m.box((0.24, 0.2, 0.2), (0.6 * math.cos(a), 0.07, 0.6 * math.sin(a)), rot(rng.uniform(-9, 9), math.degrees(-a) + rng.uniform(-15, 15), rng.uniform(-9, 9)), 0.05, colour=shades(rng, "#847b6d", 0.15), surf=PLASTER, rough=0.95)
    m.lathe([(0.5, 0.0), (0.3, 0.05), (0, 0.07)], (0, 0, 0), None, 14, colour="#3a3530", surf=PLASTER, rough=1)
    for i in range(5):
        a = i * 1.26
        m.tube([(0.38 * math.cos(a), 0.05, 0.38 * math.sin(a)), (-0.05 * math.cos(a), 0.24, -0.05 * math.sin(a))], 0.05, 7, colour="#2a211b", surf=PLANKS, rough=1)
        m.box((0.09, 0.03, 0.09), (0.16 * math.cos(a + 0.5), 0.09, 0.16 * math.sin(a + 0.5)), rot(y=i * 40), 0.01, colour="#ff6a1e", surf=PAINT, flag="glow")
    m.lamp((0, 0.12, 0), name="lamp-fire", colour="#ffa24a", bright=4.5, reach=17, glow=0, flicker=0.8, lift=0.5)
    for a in (0.2, 0.2 + 2 * math.pi / 3, 0.2 + 4 * math.pi / 3):
        m.tube([(0.7 * math.cos(a), 0, 0.7 * math.sin(a)), (0, 1.25, 0)], 0.016, 6, colour=IRONGREY, surf=METAL, metal=0.6)
    m.tube([(0, 1.2, 0), (0, 0.72, 0)], 0.006, 4, caps=False, colour=IRONGREY, surf=METAL, metal=0.6)
    m.lathe([(0, 0), (0.11, 0.01), (0.14, 0.08), (0.13, 0.17), (0.06, 0.22), (0.05, 0.24), (0, 0.25)], (0, 0.45, 0), None, 14, colour="#3b4a5a", surf=WORN, rough=0.4)
    m.tube([(0.12, 0.52, 0), (0.2, 0.6, 0), (0.23, 0.66, 0)], [0.022, 0.016, 0.012], 6, colour="#3b4a5a", surf=PAINT, rough=0.4)
    # Things to sit on.
    m.tube([(-1.6, 0.2, -0.7), (-1.5, 0.21, 0.9)], [0.21, 0.19], 11, colour="#7d6a52", surf=PLANKS, rough=0.95)
    with m.put(0.3, 0, 1.5, 0):
        crate(m, (0.6, 0.42, 0.42), "#9a8a68", 40)
    with m.put(1.45, 0, -0.5, 250):
        chair(m, "#7a4b33")


def washing(m, w, h, l):
    k = {"colour": OLDWOOD, "surf": PLANKS, "rough": 0.9}
    for s in (-1, 1):
        m.tube([(s * w / 2, 0, 0), (s * w / 2 * 1.01, h + 0.1, 0)], 0.04, 7, **k)
        m.tube([(s * w / 2, h, -0.45), (s * w / 2, h, 0.45)], 0.025, 6, **k)
    rng = np.random.default_rng(3)
    dip = lambda x: h - 0.16 * (1 - (2 * x / w) ** 2)
    for z in (-0.4, 0.4):
        m.tube([(x, dip(x), z) for x in np.linspace(-w / 2, w / 2, 11)], 0.006, 4, caps=False, colour="#cfc6a6", surf=SACK)

    def hang(x, z, wide, long, colour, sleeves=False):
        n = 7
        p = [[(x + (u - 0.5) * wide * (1 + 0.05 * v), dip(x + (u - 0.5) * wide) - long * v, z + 0.05 * v * math.sin(u * 7 + x * 3)) for u in np.linspace(0, 1, n)] for v in np.linspace(0, 1, 6)]
        blanket(m, p, colour)
        if sleeves:
            for s in (-1, 1):
                q = [[(x + s * (wide / 2 + a * 0.12 + 0.02), dip(x) - 0.05 - 0.17 * b - 0.52 * a, z + 0.03 * a) for b in (0, 1)] for a in np.linspace(0, 1, 5)]
                blanket(m, q, np.asarray(hexc(colour)) * 0.95)

    for x, z, a, b, c, t in ((-2.4, -0.4, 1.1, 1.35, "#d9d2c0", False), (-1.1, -0.4, 0.52, 0.72, "#8a3527", True), (-0.1, -0.4, 0.5, 0.7, "#59603f", True), (1.0, -0.4, 0.42, 0.95, "#3f4a58", False), (2.0, -0.4, 0.9, 0.62, "#c9b98d", False), (-1.8, 0.4, 0.5, 0.7, "#c9c3b2", True), (-0.6, 0.4, 0.42, 0.95, "#5c5b46", False), (0.6, 0.4, 1.3, 1.3, "#6d7f8a", False), (2.2, 0.4, 0.5, 0.7, "#a7772f", True)):
        hang(x, z, a, b, shades(rng, c, 0.05) if False else c, t)


def stroke(m, points, widths, z, colour):
    p = np.asarray(points, float)
    t = unit(np.gradient(p, axis=0))
    side = np.stack([-t[:, 1], t[:, 0]], 1) * np.asarray(widths, float)[:, None]
    v = np.concatenate([np.column_stack([p - side, np.full(len(p), z)]), np.column_stack([p + side, np.full(len(p), z)])])
    n = len(p)
    sgn = 1 if z > 0 else -1
    m.add(v, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], colour=colour, surf=PAINT, rough=0.7, n=np.tile([0, 0, sgn], (2 * n, 1)))


def sign(m, w, h, l):
    """The outfit's bird on boards, for whoever comes up the track."""
    for s in (-1, 1):
        m.tube([(s * (w / 2 - 0.15), 0, 0), (s * (w / 2 - 0.15), h, 0)], 0.055, 8, colour="#7b6b54", surf=PLANKS, rough=0.9)
    rng = np.random.default_rng(6)
    for i in range(5):
        m.box((w - rng.uniform(0, 0.08), 0.25, 0.04), (rng.uniform(-0.03, 0.03), h - 0.2 - i * 0.262, 0), rot(z=rng.uniform(-0.8, 0.8)), 0.006, colour=shades(rng, "#5d6440", 0.07), surf=PLANKS, rough=0.75)
    c = "#e6dfc9"
    y0 = h - 1.36
    for s in (-1, 1):
        z = s * 0.028
        f = -s
        bird = lambda pts: [(f * x, y0 + y) for x, y in pts]
        body = [(-0.42, 0.52), (-0.25, 0.60), (-0.02, 0.62), (0.14, 0.66)]
        stroke(m, bird(body), [0.02, 0.09, 0.13, 0.07], z, c)
        stroke(m, bird([(0.12, 0.66), (0.24, 0.72), (0.28, 0.82), (0.20, 0.93), (0.18, 1.02), (0.26, 1.09)]), [0.07, 0.045, 0.032, 0.03, 0.032, 0.04], z, c)
        stroke(m, bird([(0.26, 1.09), (0.36, 1.08), (0.60, 1.03)]), [0.045, 0.022, 0.002], z, "#e0a92b")
        stroke(m, bird([(0.22, 1.12), (0.06, 1.15), (-0.06, 1.12)]), [0.016, 0.012, 0.002], z, c)
        stroke(m, bird([(-0.04, 0.50), (-0.03, 0.26), (-0.04, 0.03)]), [0.016, 0.012, 0.012], z, c)
        stroke(m, bird([(0.02, 0.50), (0.14, 0.38), (0.0, 0.30)]), [0.016, 0.012, 0.010], z, c)
        # The flower the camp is named after.
        stroke(m, bird([(-0.80, 0.03), (-0.78, 0.55), (-0.74, 1.12)]), [0.012, 0.010, 0.006], z, "#8fa35a")
        for i in range(9):
            t = i / 8
            x, y = -0.785 + 0.045 * t + (0.055 if i % 2 else -0.055) * (1 - 0.6 * t), 0.52 + 0.58 * t
            stroke(m, bird([(x - 0.045, y), (x, y + 0.01), (x + 0.045, y)]), [0.01, 0.045 * (1.1 - 0.6 * t), 0.01], z * 1.1, ("#5b63b8", "#7a6cc4")[i % 2])


def latrine(m, w, h, l):
    rng = np.random.default_rng(9)
    k = {"surf": PLANKS, "rough": 0.9, "tint": grime(0, 0.5, 0.35, 0.12, 3)}
    for s in (-1, 1):
        for i in range(6):
            m.box((0.03, h - 0.25 + 0.08 * (i / 5), l / 6 - 0.008), (s * w / 2, (h - 0.25) / 2, -l / 2 + (i + 0.5) * l / 6), None, 0, colour=shades(rng, "#9a8b72", 0.12), **k)
    for i in range(6):
        m.box((w / 6 - 0.008, h - 0.35, 0.03), (-w / 2 + (i + 0.5) * w / 6, (h - 0.3) / 2, l / 2), None, 0, colour=shades(rng, "#9a8b72", 0.12), **k)
        m.box((w / 6 - 0.012, h - 0.4, 0.035), (-w / 2 + (i + 0.5) * w / 6, (h - 0.3) / 2, -l / 2 - 0.02), None, 0, colour=shades(rng, "#6d7f6a", 0.1), **k)
    m.add([(0.0 + 0.09 * math.cos(a) - (0.05 if abs(a) < 1.2 else 0), h * 0.78 + 0.1 * math.sin(a), -l / 2 - 0.042) for a in np.linspace(-math.pi, math.pi, 17)[:-1]], [tuple(range(16))], colour="#14120e", surf=PAINT, rough=1)
    m.box((w + 0.4, 0.03, l + 0.5), (0, h - 0.12, 0), rot(x=7), 0, along=2, colour="#d8d8d2", surf=IRON, rough=0.6, metal=0.4)


def tail_wreck(m, w, h, l):
    """What is left of the one before. Nobody has said what happened, and nobody asks twice."""
    k = {"colour": "#5b6046", "surf": WORN, "rough": 0.6, "metal": 0.1, "smooth": 50, "tint": grime(-0.1, 0.8, 0.5, 0.2, 5)}
    zs = np.linspace(-l / 2, l / 2, 12)
    r = np.interp(zs, [-l / 2, 0, l / 2], [0.40, 0.27, 0.16])
    path = [(0.10 * math.sin(z * 0.6), 0.30 + 0.06 * (z + l / 2), z) for z in zs]
    m.tube(path, r, 18, caps=False, **k)
    m.tube(path[:4], r[:4] * 0.96, 18, caps=False, colour="#2a2b26", surf=PAINT, rough=0.9)
    m.lathe([(0.36, 0), (0, 0.02)], path[2], rot(x=90), 14, colour="#141410", surf=PAINT, rough=1)
    rng = np.random.default_rng(1)
    for i in range(11):
        a = i * 0.57
        p = vec(*path[0]) + vec(0.4 * math.cos(a), 0.4 * math.sin(a), 0)
        m.add([p + vec(-0.07 * math.sin(a), 0.07 * math.cos(a), 0.02), p + vec(0.07 * math.sin(a), -0.07 * math.cos(a), 0.02), p + vec(rng.uniform(-0.1, 0.12), rng.uniform(-0.1, 0.12), -rng.uniform(0.1, 0.34))], [(0, 1, 2), (2, 1, 0)], colour="#6b6e58", surf=WORN, rough=0.6, metal=0.2)
    t = path[-1]
    m.slab([(-0.5, -0.05), (0.35, 0.0), (0.72, 1.25), (0.35, 1.3)], 0.09, vec(*t) + vec(0, 0.02, 0.1), rot(y=-90) @ rot(x=0), 0.02, **k)
    m.slab([(-0.1, 0), (0.5, 0.06), (0.55, 0.9), (0.2, 0.95)], 0.06, vec(*path[8]) + vec(0.1, 0.02, 0), rot(x=-90, z=-90), 0.02, **k)
    m.tube([vec(*t) + vec(-0.1, 0.35, 0.3), vec(*t) + vec(-0.3, 0.35, 0.3)], 0.05, 8, colour=STEEL, surf=METAL, metal=0.7)
    m.box((0.03, 1.15, 0.16), vec(*t) + vec(-0.3, 0.86, 0.36), rot(x=14, z=6), 0.01, colour="#3b3c36", surf=PAINT, rough=0.6)


def tyres(m, w, h, l):
    for i in range(3):
        with m.put((0.03, -0.04, 0.02)[i], 0.13 + i * 0.25, (0.02, 0.03, -0.03)[i], r=rot(z=90)):
            wheel(m, (0, 0, 0), 1, 0.5, 0.25)
    with m.put(0.72, 0.47, 0.1, r=rot(z=14)):
        wheel(m, (0, 0, 0), 1, 0.5, 0.25)


def footing(m, w, h, l):
    """What a tower for the radio operator was to stand on. That far they got. See src/features/glass for what is on it."""
    rng = np.random.default_rng(690)
    grey = {"surf": CONCRETE, "rough": 0.95, "tint": grime(0, 0.34, 0.45, 0.24, 691)}
    top, n = h, 9
    # The slab was poured against boards, and its rim has crumbled since.
    edge = []
    for k in range(4):
        a = math.radians(90 * k)
        for i in range(n):
            t = -1 + 2 * i / n
            out = w / 2 - (0.0 if i == 0 else abs(rng.normal(0, 0.012))) - (rng.uniform(0.05, 0.13) if i and rng.random() < 0.16 else 0)
            p = vec(t * w / 2, 0, -out)
            edge.append(vec(p[0] * math.cos(a) - p[2] * math.sin(a), 0, p[0] * math.sin(a) + p[2] * math.cos(a)))
    count = len(edge)
    rows = [[p * k + vec(0, y, 0) for p in [*edge, edge[0]]] for k, y in ((1.01, -0.15), (1.0, 0.12), (1.0, top - 0.02), (0.992, top))]
    m.grid(rows, flip=True, colour="#a9a294", smooth=40, **grey)
    for x0 in np.linspace(-1, 1, 7)[:-1]:
        for z0 in np.linspace(-1, 1, 7)[:-1]:
            # As wide as the rim lets it.
            p = [(x0, z0), (x0, z0 + 1 / 3), (x0 + 1 / 3, z0 + 1 / 3), (x0 + 1 / 3, z0)]
            m.add([(x * (w / 2 - 0.02), top, z * (l / 2 - 0.02)) for x, z in p], [(0, 1, 2, 3)], colour="#a9a294", surf=CONCRETE, rough=0.95, tint=lambda v: (0.74 + 0.34 * noise3(v * [1.1, 1, 1.1], 692))[:, None] * (1 - 0.22 * smooth(0.55, 0.8, noise3(v * [2.7, 1, 2.7], 693))[:, None] * vec(0.9, 0.6, 1.2)))
    for i in range(count):
        if rng.random() < 0.3:
            p = edge[i] * 1.03
            chip(m, tuple(rng.uniform(0.06, 0.17, 3)), (p[0], 0.03, p[2]), rot(*rng.uniform(-40, 40, 3)), 7000 + i, "#a39d8f", CONCRETE)
    # Boards it was poured against, left where they fell.
    for i, (x, z, turn) in enumerate(((-0.6, 2.58, 3), (0.9, 2.71, -6), (-2.62, -0.5, 94))):
        m.box((rng.uniform(1.7, 2.6), 0.03, 0.19), (x, 0.05 + 0.02 * i, z), rot(x=rng.uniform(-9, 9), y=turn), 0.003, along=0, colour=shades(rng, OLDWOOD, 0.1), surf=PLANKS, rough=0.92)
    # Nobody has ever cut the nettles. There is a way through them at the front.
    places = []
    while len(places) < 230:
        k, along, out = int(rng.integers(4)), rng.uniform(-1, 1) * (w / 2 + 0.5), abs(rng.normal(0, 0.42)) + 0.1
        a = math.radians(90 * k)
        x, z = along, -(w / 2 + out)
        p = (x * math.cos(a) - z * math.sin(a), 0.0, x * math.sin(a) + z * math.cos(a))
        if p[2] > 2 and -1.6 < p[0] < -0.35:
            continue
        places.append((*p, rng.uniform(0.65, 1.15) * (1.15 - 0.45 * min(1, out))))
    for x, z in ((-1.95, 0.2), (1.98, -0.3), (0.3, -2.02), (-0.75, -1.98)):
        places += [(x + rng.normal(0, 0.07), top, z + rng.normal(0, 0.07), rng.uniform(0.35, 0.7)) for _ in range(4)]
    nettles(m, places, 694)


def stump(m, w, h, l):
    """What there is of a pillar on one of its corners, and out of it the iron that was to go on up."""
    rng = np.random.default_rng(int(abs(m.frame[1][0]) * 1000))
    low, high = 0.28, h * rng.uniform(0.85, 1.0)
    m.box((w, high - low, l), (0, (low + high) / 2, 0), None, 0.025, colour=shades(rng, "#aaa395", 0.05), surf=CONCRETE, rough=0.95, tint=grime(0, 0.34, 0.45, 0.24, 691))
    rust = {"colour": "#7c472c", "surf": METAL, "metal": 0.25, "rough": 0.9}
    bend = rng.uniform(0, 2 * math.pi)
    for x in (-0.14, 0.14):
        for z in (-0.14, 0.14):
            long = rng.uniform(0.35, 0.95)
            much = rng.uniform(0.0, 0.34) * (2.2 if rng.random() < 0.2 else 1)
            lean = [(x + math.cos(bend) * much * long * t * t, high - 0.02 + long * t * (1 - 0.3 * much * t), z + math.sin(bend) * much * long * t * t) for t in np.linspace(0, 1, 6)]
            m.tube(lean, 0.011, 6, **rust)
    hoop = [(0.155 * a, high + 0.16, 0.155 * b) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]
    for p, q in zip(hoop[:-1], hoop[1:]):
        m.tube([p, q], 0.007, 5, **rust)


THINGS = {
    "ops-tent": ops_tent, "sleep-tent": sleep_tent, "mast": mast, "radio-table": radio_table, "generator": generator, "fuel-tank": fuel_tank,
    "drums": drums, "truck": camp_truck, "pallets": pallets, "stores": stores, "windsock": windsock, "fire": fire, "line": washing, "sign": sign,
    "latrine": latrine, "tail-wreck": tail_wreck, "tyres": tyres, "footing": footing, "stump": stump,
}


def build():
    m = Model().node("camp")
    pad(m)
    for i, t in enumerate(LAYOUT["things"]):
        with m.put(t["x"], 0, t["z"], t["turn"]):
            if t["what"] == "sandbags":
                bags(m, *t["size"], i)
            else:
                THINGS[t["what"]](m, *t["size"])
    duckboard(m, (-7.9, -5.6), (-11.0, -6.6), 1)
    duckboard(m, (-13.6, -3.2), (-15.2, 2.6), 2)
    duckboard(m, (7.8, 2.6), (9.2, 2.8), 3)
    cable(m, [(-15.6, 0, -13.0), (-15.0, 0, -11.6), (-15.6, 0.01, -10.6), (-15.4, 0.1, -9.9)])
    cable(m, [(-22.3, 0.1, -12.4), (-21.0, 0, -11.2), (-20.6, 0, -9.4), (-20.6, 0.4, -9.0)])
    cable(m, [(-15.6, 0, -13.1), (-9.6, 0.0, -10.6), (-7.9, 0, -7.9), (7.2, 0.02, -7.9)])
    # A maintenance corner by the pad: steps, a tool chest, a drip tray.
    with m.put(-9.0, 0, 3.4, 75):
        for i in range(3):
            m.box((0.7, 0.05, 0.28), (0, 0.3 + i * 0.3, 0.3 - i * 0.24), None, 0.008, colour="#e0a92b", surf=WORN, rough=0.5)
        for s in (-1, 1):
            m.tube([(s * 0.33, 0, 0.5), (s * 0.33, 0.95, -0.24)], 0.022, 6, colour="#e0a92b", surf=WORN, rough=0.5)
            m.tube([(s * 0.33, 0, -0.5), (s * 0.33, 0.95, -0.24)], 0.022, 6, colour="#e0a92b", surf=WORN, rough=0.5)
        m.box((0.7, 0.42, 0.4), (1.1, 0.21, 0.1), None, 0.02, colour="#a8382a", surf=WORN, rough=0.45)
        m.box((0.6, 0.04, 0.02), (1.1, 0.3, -0.11), None, 0, colour=STEEL, surf=METAL, metal=0.8, rough=0.4)
        m.lathe([(0.3, 0.09), (0.27, 0.01), (0, 0.01)], (-0.9, 0, 0.2), None, 18, inside=True, colour="#4a4a46", surf=WORN, rough=0.4, metal=0.4)
    t = next(q for q in LAYOUT["things"] if q["what"] == "windsock")
    sock(m, (t["x"], t["size"][1], t["z"]))
    f = next(q for q in LAYOUT["things"] if q["what"] == "fire")
    m.node("smoke-fire", (f["x"], 0.45, f["z"]))
    g = next(q for q in LAYOUT["things"] if q["what"] == "generator")
    p = rot(y=-g["turn"]) @ vec(0.5, 1.45, -0.36)
    m.node("smoke-generator", (g["x"] + p[0], p[1], g["z"] + p[2]))
    return m
