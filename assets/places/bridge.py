"""Six Arch: a stone viaduct over the Narrows. Two of its arches were blown.

Its axes: z along the road, x across it, y above the sea.
"""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 5.0

B = layout("narrows")
D, W, R = B["deck"], B["width"], B["radius"]
SPRING = D - B["crown"] - R
STONEWORK, FRESH = "#c9c7bd", "#d8d4c8"
BIG = {"surf": STONE, "rough": 0.95, "scale": 0.5}


def weather(v):
    """Rain has run down it for a hundred years: dark under the ledge, green near the river."""
    run = noise3(v * [1.3, 0.10, 1.3], 41)
    k = 0.92 + 0.22 * (noise3(v * 0.23, 40) - 0.5) + 0.14 * (noise3(v * 1.1, 43) - 0.5)
    k = k * (1 - 0.42 * smooth(0.45, 0.85, run) * smooth(26, 2, D - v[:, 1]))
    k = k * (1 - 0.30 * smooth(76, 64, v[:, 1]))
    green = 0.6 * smooth(74, 62, v[:, 1]) * noise3(v * 0.6, 44)
    return k[:, None] * (1 - green[:, None] * (1 - np.array([0.78, 0.90, 0.60])))


def soffit(dz):
    return SPRING + math.sqrt(max(0.0, R * R - dz * dz))


def upright(p):
    """Courses of stone stay level on a wall whose lower edge follows an arch."""
    p = np.asarray(p, dtype=np.float64)
    return np.dstack([p[:, :, 2], p[:, :, 1]])


def pier(m, z, base, top=None, seed=0):
    rng = np.random.default_rng(seed)
    head = SPRING if top is None else top
    ys = cuts([base, head], 1.9)
    flare = lambda y: (SPRING - y) * 0.026
    ragged = lambda a: 0.0 if top is None else 1.6 * noise3(np.array([[a * 1.7, z, 5.0]]), 3)[0] + 0.9 * math.sin(a * 2.7)
    for turn, wide, out in ((0, W, B["pier"] / 2), (180, W, B["pier"] / 2), (90, B["pier"], W / 2), (-90, B["pier"], W / 2)):
        cols = 7 if wide > 5 else 5
        p = []
        for i, y in enumerate(ys):
            f = flare(y)
            row = []
            for s in np.linspace(-1, 1, cols):
                yy = y + (ragged(s * wide / 2 + turn) if i == len(ys) - 1 else 0)
                row.append((s * (wide / 2 + f), yy, -(out + f)))
            p.append(row)
        with m.put(0, 0, z, turn):
            m.grid(p, colour=STONEWORK, tint=weather, **{**BIG, "smooth": 20})
    if top is None:
        for y in (SPRING, SPRING - 12):
            f = flare(y)
            m.box((W + 2 * f + 0.7, 0.5, B["pier"] + 2 * f + 0.7), (0, y, z), None, 0.08, colour=FRESH, surf=CONCRETE, rough=0.95, tint=weather)
    else:
        rubble(m, 0, z, 3.0, seed, 26)
        # A heap of fallen stone inside the broken top.
        for _ in range(26):
            s = rng.uniform(0.5, 1.3)
            m.box((s * 1.4, s, s), (rng.uniform(-3, 3), top + rng.uniform(-0.5, 0.7), z + rng.uniform(-1.6, 1.6)), rot(*rng.uniform(-30, 30, 3)), 0.07, colour=shades(rng, FRESH, 0.12), surf=CONCRETE, rough=0.97)


def ring(m, z, a0, a1, seed=0):
    """The arch stones, standing a little proud on both faces."""
    rng = np.random.default_rng(seed)
    n = max(2, round((a1 - a0) * (R + 0.45) / 0.95))
    for i in range(n):
        a = a0 + (i + 0.5) * (a1 - a0) / n
        c, s = math.cos(a), math.sin(a)
        for x in (-1, 1):
            m.box((0.2, 1.05, (a1 - a0) / n * (R + 0.45) * 0.98), (x * (W / 2 + 0.03), SPRING + (R + 0.5) * s, z + (R + 0.5) * c), rot(x=math.degrees(math.atan2(c, s))), 0.035, colour=shades(rng, FRESH, 0.09), surf=CONCRETE, rough=0.95, tint=weather)


def arch(m, z):
    a = np.linspace(0, math.pi, 25)
    m.grid([[(x, SPRING + R * math.sin(q), z + R * math.cos(q)) for x in np.linspace(-W / 2, W / 2, 6)] for q in a], colour=STONEWORK, tint=weather, **BIG)
    ring(m, z, 0.02, math.pi - 0.02, int(z) + 200)
    half = B["pitch"] / 2
    zs = sorted({*np.round(R * np.cos(a), 4), *np.linspace(-half, -R, 3), *np.linspace(R, half, 3)})
    for x in (-1, 1):
        p = [[(x * W / 2, lo + (D - lo) * t, z + q) for t in np.linspace(0, 1, 6)] for q in zs for lo in (soffit(q) if abs(q) < R else SPRING,)]
        m.grid(p, uv=upright(p), colour=STONEWORK, tint=weather, **{**BIG, "smooth": 20})


def ledge(m, z0, z1, seed=0, broken=()):
    """The cornice, its brackets, the parapet and the road."""
    rng = np.random.default_rng(seed)
    long, mid = z1 - z0, (z0 + z1) / 2
    road = lambda v: 0.86 + 0.3 * (noise3(v * [0.9, 1, 0.35], 71) - 0.5) - 0.25 * smooth(1.6, 3.2, np.abs(v[:, 0]))
    zs = cuts([z0, z1], 1.5)
    m.grid([[(x, D + 0.02 + 0.05 * math.cos(x * 0.45), z) for x in np.linspace(-W / 2, W / 2, 7)] for z in zs], colour="#a39a86", surf=PLASTER, rough=0.97, tint=road)
    for s in (-1, 1):
        m.box((0.75, 0.42, long), (s * (W / 2 + 0.1), D - 0.16, mid), None, 0.05, colour=FRESH, surf=CONCRETE, rough=0.95, tint=weather)
        for i in range(round(long / 1.1)):
            m.box((0.4, 0.42, 0.42), (s * (W / 2 + 0.16), D - 0.56, z0 + (i + 0.5) * long / round(long / 1.1)), None, 0, colour=STONEWORK, surf=CONCRETE, rough=0.95, tint=weather)
        z = z0
        while z < z1 - 0.3:
            n = min(rng.uniform(1.5, 2.3), z1 - z)
            c = z + n / 2
            if not any(a < c < b for a, b in broken) and rng.random() > 0.05:
                h = 1.0 if rng.random() > 0.08 else rng.uniform(0.35, 0.8)
                m.box((0.46, h, n - 0.03), (s * (W / 2 - 0.1), D + h / 2, c), None, 0.03, colour=shades(rng, STONEWORK, 0.07), tint=weather, **BIG)
                if h == 1.0:
                    m.box((0.62, 0.16, n - 0.02), (s * (W / 2 - 0.1), D + 1.06, c), None, 0.03, colour=shades(rng, FRESH, 0.07), surf=CONCRETE, rough=0.95)
            z += n


def stub(m, z, way, long, seed):
    """What still hangs over the gap: the foot of a lost arch."""
    rng = np.random.default_rng(seed)
    mid = z + way * R
    rows, cols = 12, 7
    end = lambda t, x=0.0: long * (0.42 + 0.58 * t) + 1.15 * (noise3(np.array([[t * 7.0, x * 0.5, seed]]), seed)[0] - 0.5) + 0.35 * math.sin(t * 17 + x * 1.3)
    low = lambda d: soffit(R - min(max(d, 0), R))
    edge = {}
    for x in (-1, 1):
        p = []
        for t in np.linspace(0, 1, rows):
            e = max(0.25, end(t, x * W / 2))
            row = []
            for u in np.linspace(0, 1, cols):
                d = e * u
                y = low(d) + (D - low(d)) * t
                row.append((x * W / 2, y, z + way * d))
            p.append(row)
            edge[(x, round(t, 4))] = row[-1]
        m.grid(p, uv=upright(p), colour=STONEWORK, tint=weather, **{**BIG, "smooth": 20})
    # The torn face, fresh stone.
    face = []
    for t in np.linspace(0, 1, rows):
        a, b = np.array(edge[(-1, round(t, 4))]), np.array(edge[(1, round(t, 4))])
        row = []
        for u in np.linspace(0, 1, 9):
            q = a + (b - a) * u
            if 0 < u < 1:
                q = q + vec(0, 0, way * (1.5 * (noise3(np.array([[u * 5.1, t * 6.3, seed]]), seed + 4)[0] - 0.62)))
            if t == 0:
                q = vec(q[0], low(abs(q[2] - z)), q[2])
            row.append(q)
        face.append(row)
    m.grid(face, colour=FRESH, surf=PLASTER, rough=0.97, smooth=12, tint=lambda v: 0.62 + 0.5 * noise3(v * 1.9, 9))
    # The underside runs out to the foot of the torn face.
    reach = [abs(q[2] - z) for q in face[0]]
    m.grid([[(q[0], low(e * u), z + way * e * u) for q, e in zip(face[0], reach)] for u in np.linspace(0, 1, 6)], colour=STONEWORK, tint=weather, **BIG)
    ring(m, mid, *((math.pi - 0.72, math.pi - 0.02) if way > 0 else (0.02, 0.6)), seed)
    m.grid([[(x, D + 0.02, z + way * d) for x in np.linspace(-W / 2, W / 2, 5)] for d in np.linspace(0, max(0.5, end(1) - 0.5), 4)], colour="#a39a86", surf=PLASTER, rough=0.97)
    for _ in range(12):
        s = rng.uniform(0.35, 0.9)
        m.box((s * 1.4, s, s), (rng.uniform(-3.2, 3.2), D + s * 0.3, z + way * rng.uniform(-1.5, long * 0.7)), rot(*rng.uniform(-30, 30, 3)), 0.05, colour=shades(rng, FRESH, 0.14), surf=CONCRETE, rough=0.97)


def boulders(m, x, z, y, r, seed, count, big=1.6):
    rng = np.random.default_rng(seed)
    for _ in range(count):
        a, d = rng.uniform(0, 2 * math.pi), r * rng.random() ** 0.6
        s = rng.uniform(0.4, big) * (1.2 - 0.6 * d / r)
        m.box((s * rng.uniform(1.0, 1.9), s, s * rng.uniform(0.8, 1.3)), (x + d * math.cos(a), y + (1 - d / r) * r * 0.22 + s * 0.1, z + d * math.sin(a)), rot(*rng.uniform(-45, 45, 3)), s * 0.09, colour=shades(rng, (STONEWORK, FRESH)[int(rng.integers(2))], 0.14), surf=CONCRETE if rng.random() < 0.5 else PLASTER, rough=0.97, tint=weather)


def star(r, inner=0.40):
    return [((r if i % 2 == 0 else r * inner) * math.sin(i * math.pi / 5), (r if i % 2 == 0 else r * inner) * math.cos(i * math.pi / 5)) for i in range(10)]


def flag(m, at, wide, tall):
    """The Front's flag, sewn from what there was. A part of its own that turns with the wind, held at the top of its
    pole and flying towards -z. It is flat: the waves in it are the shader's."""
    n, rows = 21, 8
    was = m.at
    m.node("flag", at)
    with m.put(*at):
        def cloth(c0, c1, colour):
            p = [[(0, -t * tall, -u * wide) for u in np.linspace(0.02, 1, n)] for t in np.linspace(c0, c1, rows)]
            m.grid(p, both=True, colour=colour, flag="wave", surf=CLOTH, rough=0.95, least=0.8, tint=lambda v: 0.86 + 0.28 * noise3(v * 1.7, 8))
        cloth(0, 0.62, "#a8352a")
        cloth(0.62, 1, "#d9cfb8")
        # The star is a patch on both sides, so it lies a finger's width off the cloth.
        for s in (-1, 1):
            ring = []
            for a, b in star(0.27):
                u, t = 0.36 + a / wide, 0.33 - b / tall
                ring.append((s * 0.02, -t * tall, -u * wide))
            mid = np.mean(ring, 0)
            v = np.array([mid, *ring])
            f = [(0, i + 1, (i + 1) % 10 + 1) if s > 0 else (0, (i + 1) % 10 + 1, i + 1) for i in range(10)]
            m.add(v, f, colour="#eadfc6", flag="wave", surf=CLOTH, rough=0.95, least=0.8, n=np.tile((s, 0, 0), (11, 1)))
    m.at = was


def picket(m):
    """One rebel's whole world: sandbags, a stove with soup on it, a tarpaulin off the lorry, a radio and a flagpole. Says
    where the top of the pole is."""
    rng = np.random.default_rng(44)
    wood = {"colour": "#7a6a52", "surf": PLANKS, "rough": 0.9}
    x0, z0 = B["post"]["x"], B["post"]["z"]
    with m.put(0, D + 0.03, 0):
        # Sandbags along the edge where the parapet is gone, lower where she stands.
        with m.put(x0 + 0.42, 0, z0 - 2.55, 90):
            bags(m, 2.9, 0.92, 0.7, 5)
        with m.put(x0 + 0.42, 0, z0 + 0.1, 90):
            bags(m, 2.2, 0.31, 0.7, 6)
        with m.put(x0 + 0.42, 0, z0 + 2.2, 90):
            bags(m, 2.0, 0.77, 0.7, 7)
        with m.put(x0 - 1.1, 0, z0 + 3.35, 4):
            bags(m, 3.2, 0.62, 0.7, 8)

        # The flag, on a telegraph pole wedged into the broken parapet.
        with m.put(x0 + 0.15, 0, z0 - 4.6, r=rot(z=-3, x=2)):
            m.tube([(0, -0.1, 0), (0, 7.3, 0)], [0.085, 0.055], 8, colour="#6f5f4a", surf=PLANKS, rough=0.95)
            for h in (0.35, 0.8):
                m.box((0.30, 0.06, 0.26), (0, h, 0), rot(y=20), 0.01, colour="#a98f5e", surf=SACK)

        top = rot(z=-3, x=2) @ np.array((0.03, 7.2, 0.0)) + np.array((x0 + 0.15, D + 0.03, z0 - 4.6))

        # A stove made of half a drum, and a pot on it.
        with m.put(0.35, 0, z0 - 0.4):
            m.lathe([(0.24, 0.10), (0.285, 0.12), (0.29, 0.52), (0.275, 0.53), (0.262, 0.50), (0.255, 0.34), (0, 0.33)], (0, 0, 0), None, 16, colour="#5a4a3c", surf=IRON, rough=0.8, metal=0.3, smooth=35)
            for i in range(9):
                a = i * 2 * math.pi / 9
                m.box((0.07, 0.10, 0.012), (0.288 * math.sin(a), 0.22, -0.288 * math.cos(a)), rot(y=-math.degrees(a)), 0, colour="#ff7a2a", surf=PAINT, flag="glow")
            for i in range(3):
                a = i * 2 * math.pi / 3 + 0.4
                m.tube([(0.2 * math.cos(a), 0.10, 0.2 * math.sin(a)), (0.3 * math.cos(a), 0, 0.3 * math.sin(a))], 0.014, 5, colour="#3b3632", surf=METAL, metal=0.5)
            m.lathe([(0.255, 0.335), (0.12, 0.40), (0, 0.41)], (0, 0, 0), None, 12, colour="#d2491a", surf=PAINT, flag="glow")
            m.lamp((0, 0.32, -0.1), name="lamp-stove", colour="#ff9c44", bright=2, reach=12, glow=0.45, flicker=0.6, lift=0.35)
            m.lathe([(0.10, 0.535), (0.185, 0.55), (0.20, 0.60), (0.20, 0.79), (0.212, 0.80), (0.192, 0.795), (0.188, 0.70), (0, 0.70)], (0, 0, 0), None, 16, colour="#3d4a55", surf=WORN, rough=0.45, metal=0.3, smooth=35)
            m.lathe([(0.188, 0.725), (0, 0.735)], (0, 0, 0), None, 14, colour="#a8632a", surf=PAINT, rough=0.3)
            m.tube([(0.05, 0.74, 0), (0.15, 0.95, 0.05), (0.21, 1.06, 0.07)], 0.009, 5, colour=STEEL, surf=METAL, metal=0.8, rough=0.4)
            m.tube([(-0.20, 0.77, 0), (-0.25, 0.86, 0), (0, 1.0, 0.02), (0.25, 0.86, 0), (0.20, 0.77, 0)], 0.006, 5, caps=False, colour="#2d2c2a", surf=METAL, metal=0.6)
        # Something to sit on, firewood, and a tin plate.
        with m.put(-0.75, 0, z0 - 0.9, 35):
            crate(m, (0.52, 0.42, 0.40), "#97805c", 31, rope=False)
            m.lathe([(0, 0.424), (0.085, 0.426), (0.118, 0.44), (0.12, 0.445)], (0.05, 0, 0.02), None, 14, colour="#b9bbb6", surf=METAL, metal=0.8, rough=0.35)
        with m.put(-1.0, 0, z0 + 0.8, -20):
            for i in range(14):
                r = rng.uniform(0.035, 0.06)
                row, k = divmod(i, 5)
                m.tube([(-0.32 + rng.uniform(-0.04, 0.04), 0.05 + row * 0.095, -0.2 + k * 0.105 + 0.05 * (row % 2)), (0.32 + rng.uniform(-0.05, 0.05), 0.05 + row * 0.095, -0.2 + k * 0.105 + 0.05 * (row % 2))], r, 7, colour=shades(rng, "#8d7452", 0.2), surf=PLANKS, rough=0.95)

        # A table with a field radio on it, and its whip aerial.
        with m.put(x0 - 0.75, 0, z0 - 2.6, 90):
            m.box((1.1, 0.04, 0.55), (0, 0.72, 0), None, 0.005, **wood)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    m.box((0.05, 0.71, 0.05), (sx * 0.48, 0.355, sz * 0.21), rot(x=sz * 5), 0, **wood)
            m.box((0.40, 0.24, 0.26), (-0.18, 0.86, 0.02), None, 0.012, colour="#56603f", surf=WORN, rough=0.5, metal=0.1)
            m.box((0.12, 0.045, 0.006), (-0.24, 0.92, 0.152), None, 0, colour="#ffd08a", surf=PAINT, flag="glow")
            for i, x in enumerate((-0.31, -0.22, -0.13, -0.05)):
                m.lathe([(0.020, 0), (0.017, 0.018), (0, 0.02)], (x, 0.82, 0.15), rot(x=90), 9, colour="#1d1d1a", surf=PAINT, rough=0.4)
            m.tube([(0.0, 0.98, -0.05), (0.03, 2.2, -0.07), (0.12, 3.3, -0.12)], [0.006, 0.005, 0.003], 5, colour="#2b2c29", surf=METAL, metal=0.6)
            m.lathe([(0.055, 0), (0.06, 0.02), (0.05, 0.03), (0.045, 0.17), (0.058, 0.18), (0.03, 0.21), (0, 0.215)], (0.32, 0.74, 0.02), None, 10, colour="#a03524", surf=PAINT, rough=0.4)
            m.lathe([(0.042, 0.04), (0.046, 0.10), (0.042, 0.165)], (0.32, 0.74, 0.02), None, 10, colour="#ffc877", surf=PAINT, flag="glow")
            m.lamp((0.32, 0.84, 0.02), name="lamp-radio", colour="#ffb765", bright=2, reach=12, glow=0.6, flicker=0.1, lift=0.18)
            # A mug, and a map held down with cartridges.
            m.lathe([(0.036, 0), (0.038, 0.08), (0.034, 0.08), (0.032, 0.01), (0, 0.01)], (0.17, 0.74, 0.16), None, 11, colour="#e4e0d3", surf=PAINT, rough=0.3)
            m.box((0.34, 0.003, 0.24), (0.10, 0.742, -0.10), rot(y=8), 0, colour="#d8cba6", surf=PAINT, rough=0.9)

        # Half the lorry's tarpaulin makes a roof between its side and two poles. A bed under it.
        z1, z2 = -39.4, -36.2
        high, low = 2.25, 1.62
        sheet = []
        for u in np.linspace(0, 1, 9):
            row = []
            for t in np.linspace(0, 1, 9):
                y = high + (low - high) * u - 0.20 * math.sin(math.pi * u) * (0.6 + 0.4 * math.sin(math.pi * t)) - 0.07 * math.sin(math.pi * t)
                row.append((0.02 - 2.55 * u, y, z1 + (z2 - z1) * t))
            sheet.append(row)
        blanket(m, sheet, "#6d6a4e", surf=CANVAS, tint=grime(1.2, 2.4, 0.2, 0.2, 3))
        for z in (z1, z2):
            m.tube([(-2.5, 0, z), (-2.53, low + 0.12, z)], 0.028, 7, colour="#7a6a52", surf=PLANKS, rough=0.9)
            m.tube([(-2.53, low + 0.05, z), (-3.25, 0.35, z + 0.2 * (1 if z == z2 else -1))], 0.006, 4, caps=False, colour="#a98f5e", surf=SACK)
        with m.put(-1.35, 0, -37.8, 4):
            m.box((0.8, 0.10, 1.95), (0, 0.06, 0), None, 0.03, colour="#8f866a", surf=SACK, rough=0.95)
            blanket(m, [[(x, 0.135 + 0.05 * (1 - x * x * 5) + 0.012 * math.sin(z * 9 + x * 6), z) for x in np.linspace(-0.40, 0.40, 7)] for z in np.linspace(-0.45, 0.95, 9)], "#6b3f36", flag="none")
            m.box((0.46, 0.11, 0.30), (0, 0.16, -0.74), rot(y=6), 0.045, colour="#c9c0aa", surf=CLOTH, rough=0.95)
        with m.put(-2.0, 0, -35.8, 12):
            can(m, (0, 0, 0), 20)
            can(m, (0.24, 0, 0.05), 32, "#6b4634")
    return top


def build():
    m = Model().node("bridge")
    for i, p in enumerate(B["piers"]):
        pier(m, p["z"], p["base"], p.get("top"), i)
    for z in B["arches"]:
        arch(m, z)
    for i, s in enumerate(B["stubs"]):
        stub(m, s["z"], s["way"], s["long"], 5 + i)
    # The blocks above the piers next to the gap, where only one arch leans on them now.
    for s in (-1, 1):
        z0, z1 = sorted((s * 25.8, s * 30.2))
        for x in (-1, 1):
            m.grid([[(x * W / 2, y, z) for z in (z0, (z0 + z1) / 2, z1)] for y in np.linspace(SPRING, D, 8)], colour=STONEWORK, tint=weather, **{**BIG, "smooth": 20})
    for e in B["ends"]:
        for x in (-1, 1):
            m.grid([[(x * W / 2, y, z) for z in cuts([e["from"], e["to"]], 2.0)] for y in cuts([e["base"], D], 2.0)], colour=STONEWORK, tint=weather, **{**BIG, "smooth": 20})
        for z in (e["from"], e["to"]):
            m.grid([[(x, y, z) for x in np.linspace(-W / 2, W / 2, 5)] for y in cuts([e["base"], D], 2.0)], colour=STONEWORK, tint=weather, **{**BIG, "smooth": 20})
    ledge(m, B["ends"][0]["from"], -26.6, 1, [(-34, -26)])
    ledge(m, 26.4, B["ends"][1]["to"], 2, [(26, 31.5)])
    for x, z, y, r, n, big in ((1.5, -21, 66.2, 7.0, 44, 2.0), (-2.0, 20.5, 65.8, 6.0, 38, 1.8), (2.5, -7.5, 62.2, 4.6, 22, 1.7), (-3.0, 7.0, 61.8, 4.6, 22, 1.7), (0.0, -14.5, 65.0, 4.5, 20, 1.5)):
        boulders(m, x, z, y, r, int(abs(z) * 3), n, big)
    # The last lorry to try it, and what the army left to stop the next one.
    with m.put(1.1, D + 0.02, -36.5, 176):
        truck(m, "#6b4634", seed=31)
    rng = np.random.default_rng(12)
    for z in (-60, 48):
        for i in range(3):
            m.box((1.7, 0.85, 0.6), (-2.3 + i * 2.3, D + 0.42, z + rng.uniform(-0.3, 0.3)), rot(y=rng.uniform(-14, 14)), 0.05, colour="#b5b1a6", surf=CONCRETE, rough=0.95)
        with m.put(0, D, z + 1.6, 4):
            for s in (-1, 1):
                m.box((0.1, 1.1, 0.1), (s * 1.9, 0.55, 0), None, 0, colour="#b9b2a0", surf=PLANKS)
            for i in range(9):
                m.box((0.46, 0.22, 0.04), (-1.84 + i * 0.46, 0.95, -0.07), None, 0, colour=("#b93424", "#e6e0d0")[i % 2], surf=WORN, rough=0.6)
    flag(m, picket(m), 2.5, 1.55)
    m.node("smoke-soup", (0.35, D + 0.85, B["post"]["z"] - 0.4))
    return m
