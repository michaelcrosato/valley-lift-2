"""The south end of Sorrel: a mountain village that has been fought over twice, and the clinic that stayed open."""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 3.0
GROUND = -0.02

LAYOUT = layout("sorrel")

WALLS = ["#e6dcc4", "#dcc9a2", "#d8c0a4", "#c9cfcb", "#e4d2c0", "#cfc3ab", "#dfd6c6", "#c8b893"]
ROOFS = ["#b4b7ba", "#b08672", "#a9a39c", "#b57f68", "#9fa4a6", "#a8897a"]
SHUTTERS = ["#4e6b57", "#5a7486", "#8a4a38", "#6f6a4f", "#3f5a6b", "#7d5b3c"]


def here(m, p):
    """A spot in the current piece, as a place in the whole model."""
    return m.frame[0] @ vec(*p) + m.frame[1]


def stains(m, height, spots=(), seed=0):
    """Damp at the foot, streaks from the eaves, soot above burnt windows."""
    soot = [here(m, p) for p in spots]

    def f(v):
        k = grime(0, 1.1, 0.32, 0.16, seed)(v)
        n = noise3(v * [2.6, 0.5, 2.6], seed + 3)
        k = k * (1 - 0.18 * smooth(height - 1.6, height, v[:, 1]) * n)[:, None]
        for p in soot:
            d = v - p
            up = d[:, 1]
            near = np.hypot(d[:, 0], d[:, 2])
            k = k * (1 - 0.72 * np.exp(-((near / (0.7 + 0.3 * np.maximum(up, 0))) ** 2)) * smooth(-0.5, 0.2, up) * smooth(3.4, 0.3, up))[:, None]
        return k

    return f


def scar(m, x, y, r, rng, z=-0.012):
    """Where plaster was knocked off and the stone shows."""
    n = 13
    a = np.linspace(0, 2 * math.pi, n + 1)[:-1]
    k = r * rng.uniform(0.55, 1.15, n)
    p = [(x + q * math.cos(b) * 1.15, y + q * math.sin(b), z) for q, b in zip(k, a)]
    m.add([(x, y, z), *p], [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)], colour=shades(rng, "#a08f78", 0.1), surf=STONE, rough=0.95, n=np.tile([0, 0, -1], (n + 1, 1)))


def openings(width, y0, y1, count, wide=0.92, off=0.0):
    pitch = width / count
    return [(-width / 2 + (i + 0.5) * pitch - wide / 2 + off, y0, -width / 2 + (i + 0.5) * pitch + wide / 2 + off, y1) for i in range(count)]


def attic(m, x, y, w, h, frame, rng):
    """A small window set on the wall and not into it."""
    m.add([(x - w / 2, y - h / 2, -0.015), (x - w / 2, y + h / 2, -0.015), (x + w / 2, y + h / 2, -0.015), (x + w / 2, y - h / 2, -0.015)], [(0, 1, 2, 3)], colour="#1b2327", surf=PAINT, rough=0.08)
    for s in (-1, 1):
        m.box((0.08, h + 0.14, 0.06), (x + s * w / 2, y, -0.03), None, 0, colour=frame, surf=PAINT)
        m.box((w, 0.08, 0.06), (x, y + s * h / 2, -0.03), None, 0, colour=frame, surf=PAINT)
    m.box((0.04, h, 0.04), (x, y, -0.03), None, 0, colour=frame, surf=PAINT)


def house(m, w, h, l, seed, timber=False):
    """A gabled house, front to -z. `timber` gives it a wooden upper floor with a balcony."""
    rng = np.random.default_rng(seed * 7 + 1)
    colour, tile, paint = WALLS[seed % len(WALLS)], ROOFS[(seed * 5 + 1) % len(ROOFS)], SHUTTERS[(seed * 3) % len(SHUTTERS)]
    rise = w * 0.42
    top = h - rise
    split = 2.75
    frame = "#d9d2c0" if seed % 3 else "#8a7a62"
    burnt = seed in (3, 8, 13)

    def pick():
        r = rng.random()
        return "gone" if burnt and r < 0.55 else "boarded" if r < 0.12 else "whole"

    m.box((w + 0.16, 0.9, l + 0.16), (0, 0.03, 0), None, 0.03, colour="#a39783", surf=STONE, rough=0.95, tint=grime(0, 0.5, 0.35, 0.12, seed))
    chim = None
    for turn, wide, dist, end in ((0, w, l / 2, "front"), (180, w, l / 2, "back"), (90, l, w / 2, "side"), (-90, l, w / 2, "side")):
        a = math.radians(turn)
        with m.put(dist * math.sin(a), 0, -dist * math.cos(a), turn):
            gable = rise if end != "side" else 0
            low = openings(wide, 1.0, 2.25, 3 if end == "front" else 2 if end == "back" else 3)
            entry = None
            if end == "front":
                i = int(rng.integers(0, 3))
                x = (low[i][0] + low[i][2]) / 2
                entry = (x - 0.55, 0.12, x + 0.55, 2.25)
                low[i] = entry
            high = openings(wide, split + 0.62, split + 0.62 + min(1.2, top - split - 0.8), 2 if end == "back" else 3, 0.85) if top - split > 1.5 else []
            states = {q: pick() for q in low + high}
            spots = [((q[0] + q[2]) / 2, q[3], 0) for q, s in states.items() if s == "gone"]
            if timber:
                wall(m, wide, split, low, colour=colour, surf=PLASTER, rough=0.95, tint=stains(m, split, spots, seed))
                with m.put(0, split, -0.22):
                    up = [(q[0], q[1] - split, q[2], q[3] - split) for q in high]
                    wall(m, wide + (0.44 if end == "side" else 0.44), top - split, up, gable, colour=shades(rng, "#8d7454", 0.06), surf=PLANKS, rough=0.88, along=1, tint=stains(m, top, [(s[0], s[1] - split, 0) for s in spots], seed))
                    m.box((wide + 0.5, 0.2, 0.24), (0, 0.0, 0.1), None, 0.02, colour="#5f4e39", surf=PLANKS, rough=0.9)
            else:
                wall(m, wide, top, low + high, gable, colour=colour, surf=PLASTER, rough=0.95, tint=stains(m, top, spots, seed))
                for _ in range(int(rng.integers(1, 4))):
                    x, y = rng.uniform(-wide / 2 + 0.6, wide / 2 - 0.6), rng.uniform(0.5, top - 0.5)
                    if not any(q[0] - 0.5 < x < q[2] + 0.5 and q[1] - 0.5 < y < q[3] + 0.5 for q in low + high):
                        scar(m, x, y, rng.uniform(0.25, 0.6), rng)
                # Corner stones.
                for s in (-1, 1):
                    for i in range(int(top / 0.42)):
                        m.box((0.5 if i % 2 else 0.32, 0.38, 0.04), (s * (wide / 2 - (0.25 if i % 2 else 0.16)), 0.65 + i * 0.42, -0.008), None, 0, colour=shades(rng, "#b3a78f", 0.08), surf=CONCRETE, rough=0.95)
            for q, s in states.items():
                if q == entry:
                    with m.put(0, q[1], 0):
                        door(m, q[0], q[2], q[3] - q[1], shades(rng, paint, 0.1) if s != "gone" else "#2a231c", rng)
                    continue
                with m.put(0, 0, -0.22 if timber and q[1] > split else 0):
                    window(m, *q, frame, paint, s, rng, sill=PLANKS if timber and q[1] > split else STONE)
            if gable:
                with m.put(0, 0, -0.22 if timber else 0):
                    attic(m, 0, top + rise * 0.42, 0.62, 0.72, frame, rng)
            if timber and end == "front":
                d = 1.15
                m.box((wide + 0.3, 0.12, d), (0, split + 0.02, -0.22 - d / 2), None, 0.01, along=0, colour="#7b6549", surf=PLANKS, rough=0.9)
                for x in np.linspace(-wide / 2, wide / 2, 5):
                    m.box((0.1, 0.1, d + 0.2), (x, split - 0.1, -d / 2 - 0.1), None, 0, colour="#5f4e39", surf=PLANKS, rough=0.9)
                    m.box((0.1, 1.0, 0.1), (x, split + 0.55, -0.22 - d + 0.06), None, 0, colour="#6b573f", surf=PLANKS, rough=0.9)
                m.box((wide + 0.3, 0.09, 0.12), (0, split + 1.05, -0.22 - d + 0.06), None, 0.01, colour="#6b573f", surf=PLANKS, rough=0.9)
                n = round(wide / 0.16)
                for i in range(n + 1):
                    if burnt and rng.random() < 0.3:
                        continue
                    m.box((0.075, 0.85, 0.022), (-wide / 2 + i * wide / n, split + 0.55, -0.22 - d + 0.02), None, 0, colour=shades(rng, "#836c4e", 0.12), surf=PLANKS, rough=0.9)
                for x in (-wide / 4, wide / 4):
                    m.box((1.2, 0.2, 0.2), (x, split + 1.0, -0.22 - d - 0.08), None, 0.01, colour="#7a5a3c", surf=PLANKS, rough=0.9)
                    for i in range(7):
                        m.ball((0.12, 0.11, 0.11), (x - 0.5 + i * 0.165, split + 1.15 + rng.uniform(0, 0.05), -0.22 - d - 0.08), None, 4, 6, colour=("#c23c33", "#5d7a3c", "#d9694c", "#5d7a3c")[int(rng.integers(4))], surf=CLOTH, rough=0.95)
    extra = 0.22 if timber else 0
    spot = roof(m, w + 2 * extra, l + 2 * extra, top, rise, 0.62, 0.7 if timber else 0.42, 0.06 + 0.05 * (seed % 3), SLATE, tile, seed, holes=2 if burnt else 1 if seed % 5 == 0 else 0)
    if not burnt or seed == 8:
        x = w * 0.18 * (1 if seed % 2 else -1)
        z = l * (0.22 if seed % 3 else -0.18)
        chim = chimney(m, x, z, top + rise * 0.35, h + 0.75, seed=seed)
    # What people keep against a wall.
    side = 1 if seed % 2 else -1
    if seed % 3 == 0:
        for i in range(5):
            for j in range(16):
                m.tube([(side * (w / 2 + 0.12), 0.12 + i * 0.17, -l * 0.3 + j * 0.17), (side * (w / 2 + 0.55), 0.12 + i * 0.17, -l * 0.3 + j * 0.17 + rng.uniform(-0.02, 0.02))], rng.uniform(0.06, 0.085), 6, colour=shades(rng, "#a58a66", 0.14), surf=PLANKS, rough=0.95)
    elif seed % 3 == 1:
        drum(m, (side * (w / 2 + 0.42), 0, -l * 0.28), None, "#4a5f6b", seed)
        with m.put(side * (w / 2 + 0.5), 0, -l * 0.1, 8):
            crate(m, (0.7, 0.5, 0.8), "#8f8064", seed, rope=False)
    m.tube([(side * (w / 2 + extra + 0.07), top - 0.05, -l / 2 + 0.1), (side * (w / 2 + extra + 0.07), 0.1, -l / 2 + 0.1)], 0.045, 7, colour="#6f7472", surf=WORN, rough=0.6, metal=0.3)
    return chim


def ruin(m, w, h, l, seed):
    """Walls without a roof."""
    rng = np.random.default_rng(seed)
    colour = WALLS[seed % len(WALLS)]
    rise = w * 0.4
    for turn, wide, dist, end in ((0, w, l / 2, 0), (180, w, l / 2, 1), (90, l, w / 2, 2), (-90, l, w / 2, 3)):
        a = math.radians(turn)
        with m.put(dist * math.sin(a), 0, -dist * math.cos(a), turn):
            q = rng.uniform(0, 9)
            tall = (0.95, 0.5, 0.75, 0.38)[end] * (h - rise)
            ragged = lambda x, q=q, t=tall, g=end == 0, wd=wide: max(0.6, t * (0.78 + 0.34 * math.sin(x * 0.9 + q) + 0.14 * math.sin(x * 3.7 + q * 2)) + (max(0, rise * (1 - abs(x) / (wd / 2)) * 0.85) if g else 0))
            holes = [o for o in openings(wide, 1.0, 2.25, 3) if ragged((o[0] + o[2]) / 2) > 2.6]
            if end == 0:
                x = 0.0
                holes = [(x - 0.6, 0.02, x + 0.6, 2.2)] + [o for o in holes if abs((o[0] + o[2]) / 2) > 1.4]
            wall(m, wide, h, holes, top=ragged, thick=0.42, colour=colour, surf=PLASTER, rough=0.97, tint=stains(m, 9, [((o[0] + o[2]) / 2, o[3], 0) for o in holes], seed))
            for o in holes[1:]:
                m.box((o[2] - o[0] + 0.24, 0.14, 0.4), ((o[0] + o[2]) / 2, o[3] + 0.07, 0.2), None, 0.01, colour="#3a3029", surf=PLANKS, rough=0.95)
            for _ in range(4):
                x = rng.uniform(-wide / 2 + 0.5, wide / 2 - 0.5)
                y = rng.uniform(0.4, 1.6)
                if y < ragged(x) - 0.7 and not any(o[0] - 0.4 < x < o[2] + 0.4 for o in holes):
                    scar(m, x, y, rng.uniform(0.25, 0.55), rng)
    rubble(m, w * 0.1, l * 0.18, min(w, l) * 0.42, seed, 70)
    rubble(m, -w * 0.62, -l * 0.2, 1.7, seed + 1, 34)
    rubble(m, w * 0.6, l * 0.3, 1.5, seed + 2, 26)


def clinic(m, w, h, l):
    """The old school. Its long side, towards -x, faces the landing field."""
    rng = np.random.default_rng(77)
    rise = w * 0.40
    top = h - rise
    m.box((w + 0.2, 0.9, l + 0.2), (0, 0.05, 0), None, 0.03, colour="#a39783", surf=STONE, rough=0.95)
    for turn, wide, dist, end in ((0, w, l / 2, "gable"), (180, w, l / 2, "gable"), (90, l, w / 2, "back"), (-90, l, w / 2, "front")):
        a = math.radians(turn)
        with m.put(dist * math.sin(a), 0, -dist * math.cos(a), turn):
            holes = openings(wide, 0.95, 2.45, 3 if end == "gable" else 6, 1.05)
            entry = None
            if end == "front":
                x = (holes[2][0] + holes[3][2]) / 2
                entry = (x - 0.95, 0.1, x + 0.95, 2.45)
                holes[2:4] = [entry]
            wall(m, wide, top, holes, rise if end == "gable" else 0, colour="#e9e6dc", surf=PLASTER, rough=0.95, tint=stains(m, top, (), 5))
            m.box((wide + 0.1, 0.5, 0.03), (0, 0.72, -0.012), None, 0, colour="#cf7a32", surf=PAINT, rough=0.8) if end == "" else None
            for q in holes:
                if q == entry:
                    with m.put(0, q[1], 0):
                        door(m, q[0], q[2], q[3] - q[1], "#3f6b73", rng)
                    continue
                window(m, *q, "#e4e0d4", None, "boarded" if rng.random() < 0.08 else "whole", rng)
            if entry:
                # Porch, lamp, bench and the sign.
                x = (entry[0] + entry[2]) / 2
                for s in (-1, 1):
                    m.box((0.12, 2.5, 0.12), (x + s * 1.35, 1.25, -1.5), None, 0.01, colour="#7b6a52", surf=PLANKS, rough=0.9)
                m.box((3.2, 0.06, 2.0), (x, 2.72, -0.9), rot(x=9), 0, along=2, colour="#d6d6d0", surf=IRON, rough=0.6, metal=0.4)
                m.lathe([(0.08, 0), (0.09, 0.06), (0.04, 0.12), (0, 0.13)], (x, 2.45, -0.5), None, 10, colour="#ffd9a0", surf=PAINT, flag="glow")
                m.box((1.7, 0.06, 0.4), (x + 3.0, 0.48, -0.4), None, 0.008, colour="#8a7759", surf=PLANKS, rough=0.9)
                for s in (-1, 1):
                    m.box((0.08, 0.46, 0.36), (x + 3.0 + s * 0.7, 0.23, -0.4), None, 0, colour="#8a7759", surf=PLANKS, rough=0.9)
                hand(m, (x - 3.05, top - 0.72, -0.03), rot(y=180), 1.15)
            if end == "gable":
                hand(m, (0, top + 0.95, -0.03), rot(y=180), 1.7)
    spot = roof(m, w, l, top, rise, 0.6, 0.45, 0.05, SLATE, "#b3b6b8", 3)
    # The same sign, painted across the slope that faces the river, for anyone arriving from above.
    reach = w / 2 + 0.6
    slope = math.degrees(math.atan(rise / (w / 2)))
    x, y = spot(0.5, 0)
    hand(m, (-x - 0.05, y + 0.115, 0.4), rot(z=slope) @ rot(x=-90) @ rot(z=-90), 4.4, back="#efeade")
    c = chimney(m, 1.2, l * 0.3, top + rise * 0.4, h + 0.8, seed=3)
    m.tube([(0.4, h - 0.2, -l * 0.34), (0.4, h + 3.4, -l * 0.34)], 0.025, 6, colour="#cfd0cc", surf=METAL, metal=0.7)
    for i in range(4):
        m.tube([(0.4 - 0.55 + i * 0.05, h + 2.2 + i * 0.3, -l * 0.34), (0.4 + 0.55 - i * 0.05, h + 2.2 + i * 0.3, -l * 0.34)], 0.01, 4, colour="#cfd0cc", surf=METAL, metal=0.7)
    return c


def arch(m, w, h, z, colour, dark="#15140f", n=9, frame="#c4b79c"):
    """A tall round-headed opening set on a wall that faces -z."""
    r = w / 2
    p = [(-r, 0), (r, 0)] + [(r * math.cos(a), h - r + r * math.sin(a)) for a in np.linspace(0, math.pi, n)]
    m.add([(x, y, z - 0.012) for x, y in p], [tuple(range(len(p)))[::-1]], colour=dark, surf=PAINT, rough=0.1 if dark != "#15140f" else 0.95)
    for (x0, y0), (x1, y1) in zip(p[1:], p[2:]):
        d = math.hypot(x1 - x0, y1 - y0)
        k = max(1, round(d / 0.45))
        for i in range(k):
            t = (i + 0.5) / k
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            out = vec(x, max(y - (h - r), 0), 0)
            out = unit(out) if y > h - r else vec(np.sign(x), 0, 0)
            m.box((0.22, d / k * 1.05, 0.12), (x + out[0] * 0.09, y + out[1] * 0.09, z - 0.03), rot(z=math.degrees(math.atan2(y1 - y0, x1 - x0)) - 90), 0, colour=colour if i % 2 else frame, surf=CONCRETE, rough=0.95)
    x, y = p[-1][0], h - r
    m.box((0.22, h - r, 0.12), (-r - 0.09, (h - r) / 2, z - 0.03), None, 0.01, colour=frame, surf=CONCRETE, rough=0.95)
    m.box((w + 0.5, 0.14, 0.2), (0, -0.07, z - 0.06), None, 0.01, colour=frame, surf=CONCRETE, rough=0.95)


def tower(m, w, h, l):
    """The clock stopped at ten to eight, four years ago."""
    stone = "#c2b49a"
    body = h - 4.6
    tint = grime(0, 2.5, 0.25, 0.16, 9)
    for turn in (0, 90, 180, -90):
        a = math.radians(turn)
        d = w / 2
        with m.put(d * math.sin(a), 0, -d * math.cos(a), turn):
            wall(m, w, body, [], step=1.4, colour=stone, surf=STONE, rough=0.95, tint=stains(m, body, [(0.6, body - 3.4, 0)] if turn == 90 else (), 14))
            for y, hh in ((3.2, 1.5), (7.0, 1.5)):
                with m.put(0, y, 0):
                    arch(m, 0.62, hh, 0, "#b3a487")
            # Belfry openings with slats.
            for x in (-1.0, 1.0):
                with m.put(x, body - 2.7, 0):
                    arch(m, 1.05, 2.1, 0, "#b3a487")
                    for i in range(6):
                        m.box((0.95, 0.03, 0.2), (0, 0.18 + i * 0.24, -0.05), rot(x=-32), 0, colour="#5d5344", surf=PLANKS, rough=0.95)
            with m.put(0, body - 4.35, 0):
                m.lathe([(1.12, 0), (1.12, 0.06), (0.98, 0.10), (0.98, 0.10)], (0, 0, 0), rot(x=-90), 28, colour="#b3a487", surf=CONCRETE, rough=0.9)
                m.lathe([(0.99, 0.07), (0, 0.07)], (0, 0, 0), rot(x=-90), 28, colour="#ece7d8", surf=PAINT, rough=0.6)
                for i in range(12):
                    b = i * math.pi / 6
                    m.box((0.05 if i % 3 else 0.08, 0.17 if i % 3 else 0.24, 0.012), (0.84 * math.sin(b), 0.84 * math.cos(b), -0.08), rot(z=-math.degrees(b)), 0, colour="#24221d", surf=PAINT, rough=0.6)
                for b, long, wide in ((math.radians(-(7 + 50 / 60) * 30 * -1), 0.5, 0.07), (math.radians(300), 0.78, 0.05)):
                    # Clock hands turn clockwise for someone looking at the face, who sees x the other way round.
                    m.box((wide, long, 0.012), (-0.5 * long * math.sin(b), 0.5 * long * math.cos(b), -0.095), rot(z=math.degrees(b)), 0, colour="#24221d", surf=PAINT, rough=0.6)
            for s in (-1, 1):
                for i in range(int(body / 0.55)):
                    m.box((0.62 if i % 2 else 0.4, 0.5, 0.08), (s * (w / 2 - (0.29 if i % 2 else 0.18)), 0.3 + i * 0.55, -0.02), None, 0, colour="#b9ab90", surf=CONCRETE, rough=0.95, tint=tint)
            for y, out in ((body - 5.8, 0.12), (body - 3.1, 0.10), (body, 0.24)):
                m.box((w + 2 * out, 0.24, 0.3 + out), (0, y, 0.15 - out / 2), None, 0.03, colour="#b9ab90", surf=CONCRETE, rough=0.95)
    # A steep cap that flares at the eaves.
    for turn in (0, 90, 180, -90):
        prof = [(w / 2 + 0.55, body + 0.12), (w / 2 + 0.1, body + 0.62), (w / 2 - 0.7, body + 1.9), (0.5, body + 3.9), (0.03, body + 4.6)]
        p = [[(x * d, y, -d) for x in np.linspace(-1, 1, 7)] for d, y in prof]
        with m.put(0, 0, 0, turn):
            m.grid(p, colour="#9da3a6", surf=SLATE, rough=0.7, smooth=25, tint=lambda v: 1 + 0.3 * (noise3(v, 5) - 0.5))
            m.grid([[(x * (w / 2 + 0.55), y, -z) for x in (-1, 1)] for y, z in ((body + 0.12, w / 2 + 0.55), (body + 0.10, w / 2 - 0.1))], both=True, colour="#6d5c45", surf=PLANKS)
    m.tube([(0, body + 4.4, 0), (0, h + 1.6, 0)], [0.05, 0.02], 7, colour="#3a3a36", surf=METAL, metal=0.6)
    m.ball(0.13, (0, body + 4.75, 0), None, 6, 10, colour="#b08a3a", surf=METAL, metal=0.8, rough=0.4)
    m.slab([(-0.7, 0), (0.1, 0.05), (0.55, 0), (0.1, -0.05)], 0.02, (0, h + 1.15, 0), rot(y=30), colour="#3a3a36", surf=METAL, metal=0.6)
    with m.put(0, 0, -w / 2):
        arch(m, 1.5, 2.9, 0, "#b3a487", "#3b2c20")
    for i in range(3):
        m.box((2.4 + i * 0.5, 0.16, 0.36), (0, 0.4 - i * 0.16, -w / 2 - 0.2 - i * 0.34), None, 0.02, colour="#b9ab90", surf=CONCRETE, rough=0.95)


def hall(m, w, h, l):
    rise = w * 0.52
    top = h - rise
    tint = grime(0, 1.4, 0.3, 0.16, 19)
    for turn, wide, dist in ((0, w, l / 2), (180, w, l / 2), (90, l, w / 2), (-90, l, w / 2)):
        a = math.radians(turn)
        with m.put(dist * math.sin(a), 0, -dist * math.cos(a), turn):
            wall(m, wide, top, [], rise if turn in (0, 180) else 0, step=1.4, colour="#ddd2ba", surf=PLASTER, rough=0.95, tint=stains(m, top, (), 19))
            if turn in (90, -90):
                n = 5
                for i in range(n):
                    with m.put(-wide / 2 + (i + 0.5) * wide / n, 1.5, 0):
                        arch(m, 1.0, 3.0, 0, "#b3a487", "#1c2427")
                for i in range(n + 1):
                    x = -wide / 2 + i * wide / n
                    m.box((0.6, top - 0.9, 0.55), (x, (top - 0.9) / 2, -0.2), None, 0.03, colour="#b9ab90", surf=STONE, rough=0.95, tint=tint)
                    m.box((0.66, 0.3, 0.66), (x, top - 0.82, -0.2), rot(x=-24), 0.02, colour="#a59a84", surf=CONCRETE, rough=0.95)
            elif turn == 180:
                with m.put(0, 1.4, 0):
                    arch(m, 1.6, 4.0, 0, "#b3a487", "#1c2427")
    m.box((w + 0.3, 1.1, l + 0.3), (0, 0.1, 0), None, 0.04, colour="#a39783", surf=STONE, rough=0.95, tint=tint)
    roof(m, w, l, top, rise, 0.45, 0.15, 0.10, SLATE, "#a4a9ab", 23, holes=1)


def barn(m, w, h, l, seed):
    rng = np.random.default_rng(seed)
    rise = w * 0.3
    top = h - rise
    for turn, wide, dist in ((0, w, l / 2), (180, w, l / 2), (90, l, w / 2), (-90, l, w / 2)):
        a = math.radians(turn)
        with m.put(dist * math.sin(a), 0, -dist * math.cos(a), turn):
            hole = [(-1.6, 0.02, 1.6, 3.1)] if turn == 0 else []
            wall(m, wide, top, hole, rise if turn in (0, 180) else 0, colour="#8b7a62", surf=PLANKS, rough=0.93, along=1, tint=stains(m, top, (), seed))
            m.box((wide + 0.1, 0.8, 0.3), (0, 0.2, 0.1), None, 0.03, colour="#a39783", surf=STONE, rough=0.95) if not hole else None
            for x in np.linspace(-wide / 2, wide / 2, 5 if wide < 10 else 7):
                m.box((0.16, top, 0.06), (x, top / 2, -0.02), None, 0, colour=shades(rng, "#6d5d48"), surf=PLANKS, rough=0.93)
            if hole:
                m.add([(-1.6, 0, 0.8), (-1.6, 3.1, 0.8), (1.6, 3.1, 0.8), (1.6, 0, 0.8)], [(0, 1, 2, 3)], colour="#120f0b", surf=PAINT, rough=1)
                for s, b in ((-1, 105), (1, 12)):
                    with m.put(s * 1.6, 0, -0.05, r=rot(y=s * b)):
                        for i in range(7):
                            m.box((0.225, 3.0, 0.04), (-s * (0.115 + i * 0.228), 1.55, 0), None, 0, colour=shades(rng, "#7e4a35", 0.1), surf=PLANKS, rough=0.9)
                        for y in (0.6, 2.5):
                            m.box((1.55, 0.16, 0.04), (-s * 0.8, y, -0.04), None, 0, colour="#6d4030", surf=PLANKS, rough=0.9)
    roof(m, w, l, top, rise, 0.5, 0.5, 0.12, IRON, "#dcdad4", seed, cell=1.3)
    for i in range(3):
        m.lathe([(0, -0.6), (0.62, -0.58), (0.66, 0), (0.62, 0.58), (0, 0.6)], (w * 0.5 + 0.95, 0.64, -3.5 + i * 1.45), rot(z=90, y=5 * i), 16, colour=shades(rng, "#c9ab62", 0.08), surf=SACK, rough=0.98)


def aid_truck(m, w, h, l):
    truck(m, "#dedbd0", cover="#e8e4d8", mark=hand, seed=21)
    hand(m, (0, 1.24, -2.99), rot(y=180), 0.34)


def aid_tent(m, w, h, l):
    tent(m, w, h, l, 1.6, "#e3dfd2", door=1.6, seed=15, trim="#d5cfbd")
    slope = math.degrees(math.atan((h - 1.6) / (w / 2)))
    hand(m, (w * 0.25 + 0.05, (h + 1.6) / 2 + 0.03, 0), rot(z=-slope) @ rot(x=-90) @ rot(z=90), 1.5)
    hand(m, (-w * 0.25 - 0.05, (h + 1.6) / 2 + 0.03, 0), rot(z=slope) @ rot(x=-90) @ rot(z=-90), 1.5)
    rng = np.random.default_rng(3)
    for x, z, s in ((-w / 2 - 1.5, -1.2, (0.8, 0.55, 0.7)), (-w / 2 - 1.45, -0.3, (0.7, 0.5, 0.8)), (-w / 2 - 1.5, -0.8, (0.6, 0.4, 0.6))):
        with m.put(x, 0.55 if s[0] == 0.6 else 0, z, rng.uniform(-9, 9)):
            crate(m, s, "#cfc6ae", int(rng.integers(99)), mark=hand)
    for i in range(3):
        m.lathe([(0, 0), (0.17, 0), (0.18, 0.02), (0.18, 0.42), (0.1, 0.5), (0.06, 0.52), (0, 0.53)], (w / 2 + 1.5, 0, -1.4 + i * 0.42), None, 12, colour="#4f7f95", surf=PAINT, rough=0.4)
    m.box((0.6, 0.02, l - 0.8), (0.8, 0.03, 0), None, 0, colour="#8b7b60", surf=PLANKS)
    for s in (-1, 1):
        m.box((0.75, 0.36, 1.9), (s * 1.5, 0.22, 0.2), None, 0.03, colour="#d8d3c4", surf=CLOTH, rough=0.95)


def well(m, w, h, l):
    r = w / 2 - 0.12
    m.lathe([(r, 0), (r, 0.78), (r + 0.07, 0.8), (r + 0.07, 0.93), (r - 0.26, 0.93), (r - 0.26, 0.2)], (0, 0, 0), None, 18, colour="#ada089", surf=STONE, rough=0.95, smooth=30)
    m.lathe([(r - 0.2, 0.3), (0, 0.3)], (0, 0, 0), None, 14, colour="#0d1012", surf=PAINT, rough=0.1)
    for s in (-1, 1):
        m.box((0.13, 1.5, 0.13), (s * (r - 0.05), 1.55, 0), None, 0.01, colour="#6d5c45", surf=PLANKS, rough=0.9)
    m.tube([(-r, 1.75, 0), (r + 0.25, 1.75, 0)], 0.06, 8, colour="#6d5c45", surf=PLANKS, rough=0.9)
    m.tube([(0.1, 1.72, 0.05), (0.1, 1.2, 0.05)], 0.012, 5, colour="#a98f5e", surf=SACK)
    m.lathe([(0.11, 0), (0.15, 0.26)], (0.1, 0.96, 0.05), None, 12, colour="#8a8d8a", surf=WORN, metal=0.4)
    for s in (-1, 1):
        m.box((2.0, 0.05, 1.05), (0, 2.42, s * 0.44), rot(x=s * 33), 0, along=2, colour="#7d6c54", surf=PLANKS, rough=0.93)


def cart(m, w, h, l):
    rng = np.random.default_rng(5)
    for i in range(6):
        m.box((0.2, 0.04, l * 0.72), (-0.55 + i * 0.22, 0.78, 0.2), None, 0, colour=shades(rng, "#8c7a5e", 0.12), surf=PLANKS, rough=0.93)
    for s in (-1, 1):
        for i in range(2):
            m.box((0.03, 0.15, l * 0.72), (s * 0.66, 0.92 + i * 0.2, 0.2), rot(z=-s * 12), 0, colour=shades(rng, "#8c7a5e", 0.12), surf=PLANKS, rough=0.93)
        m.box((0.07, 0.08, 1.5), (s * 0.38, 0.66, -l / 2 + 0.3), rot(x=-14), 0, colour="#6d5c45", surf=PLANKS, rough=0.93)
        q = rot(z=90)
        at = (s * 0.8, 0.5, 0.35)
        m.lathe([(0.43, -0.035), (0.5, -0.04), (0.5, 0.04), (0.43, 0.035), (0.43, -0.035)], at, q, 22, colour="#5e5040", surf=PLANKS, rough=0.9, smooth=30)
        m.lathe([(0, -0.09), (0.08, -0.09), (0.08, 0.09), (0, 0.09)], at, q, 10, colour="#5e5040", surf=PLANKS, rough=0.9)
        for i in range(10):
            a = i * math.pi / 5
            m.tube([vec(*at) + vec(0, 0.07 * math.cos(a), 0.07 * math.sin(a)), vec(*at) + vec(0, 0.45 * math.cos(a), 0.45 * math.sin(a))], 0.022, 5, caps=False, colour="#6d5c45", surf=PLANKS, rough=0.9)
    m.tube([(-0.8, 0.5, 0.35), (0.8, 0.5, 0.35)], 0.035, 7, colour=IRONGREY, surf=METAL, metal=0.5)
    for i in range(5):
        bag(m, (-0.3 + (i % 2) * 0.55, 0.9 + (i // 2) * 0.16, -0.3 + (i // 2) * 0.35), rng.uniform(0, 30), 0, shades(rng, "#c1b695", 0.08), (0.62, 0.22, 0.42), i)


def panels(m, w, h, l):
    """Orange cloth at the corners of the landing field, held down with stones."""
    rng = np.random.default_rng(6)
    for sx in (-1, 1):
        for sz in (-1, 1):
            for along in (0, 1):
                a, b = (1.3, 0.28) if along == 0 else (0.28, 1.3)
                cx, cz = sx * (w / 2 - (1.3 if along == 0 else 0.28)), sz * (l / 2 - (0.28 if along == 0 else 1.3))
                p = [[(cx + x * a, 0.045 + 0.02 * math.sin(x * 5 + z * 3 + sx) * math.cos(z * 4), cz + z * b) for x in np.linspace(-1, 1, 7)] for z in np.linspace(-1, 1, 7)]
                m.grid(p, both=True, colour="#e8641a", surf=CLOTH, rough=0.9, smooth=80)
                for s in (-1, 1):
                    m.box((0.16, 0.1, 0.13), (cx + s * a * 0.9, 0.07, cz + s * b * 0.9), rot(y=rng.uniform(0, 90)), 0.03, colour=shades(rng, "#9d9282", 0.12), surf=PLASTER, rough=0.95)


def poles(m, w, h, l):
    m.tube([(0, -0.3, 0), (0.05, h, 0.02)], [0.13, 0.09], 9, colour="#6f5f4a", surf=PLANKS, rough=0.95)
    for y in (h - 0.5, h - 1.1):
        m.box((1.7, 0.1, 0.09), (0.05, y, 0.06), rot(z=2), 0.01, colour="#6f5f4a", surf=PLANKS, rough=0.95)
        for x in (-0.7, -0.35, 0.4, 0.75):
            m.lathe([(0.035, 0), (0.045, 0.05), (0.03, 0.10), (0, 0.11)], (x, y + 0.05, 0.06), None, 8, colour="#c9d1cc", surf=PAINT, rough=0.15)
    # The line is cut. One end hangs.
    m.tube([(0.7, h - 0.4, 0.06), (0.9, h - 2.2, 0.2), (1.0, h - 4.8, 0.1), (1.5, 0.4, 0.4), (2.6, 0.03, 0.9)], 0.012, 5, caps=False, colour=BLACK, surf=RUBBER)


def paving(m):
    """A cobbled street from the clock tower down to the landing field, broken at the edges."""
    rng = np.random.default_rng(17)
    line = np.array([(6.0, 14.5), (5.2, 20), (3.4, 27), (3.6, 34), (4.4, 41.0), (4.4, 44.4)])
    half = np.array([1.7, 1.9, 2.2, 3.4, 5.6, 6.0])
    t = np.linspace(0, len(line) - 1, 44)
    p = np.stack([np.interp(t, range(len(line)), line[:, i]) for i in (0, 1)], 1)
    w = np.interp(t, range(len(half)), half)
    tan = unit(np.gradient(p, axis=0))
    side = np.stack([-tan[:, 1], tan[:, 0]], 1)
    cols = 11
    v = []
    for i in range(len(p)):
        for j, a in enumerate(np.linspace(-1, 1, cols)):
            edge = 1 + (0.22 * rng.uniform(-1, 1) if j in (0, cols - 1) else 0)
            q = p[i] + side[i] * a * w[i] * edge
            v.append((q[0], 0.045 - 0.07 * a**6, q[1]))
    v = np.array(v)
    f = [(i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j) for i in range(len(p) - 1) for j in range(cols - 1)]
    n = np.tile([0, 1, 0], (len(v), 1))
    m.add(v, f, uv=v[:, [0, 2]] * 1.5, n=n, colour="#d2c8b4", surf=STONE, rough=0.9, tint=lambda q: 0.78 + 0.34 * noise3(q * 0.5, 3))


THINGS = {"clinic": clinic, "aid-truck": aid_truck, "aid-tent": aid_tent, "tower": tower, "hall": hall, "well": well, "cart": cart, "panels": panels, "poles": poles}


def build():
    m = Model().node("town")
    smoke = []
    for t in LAYOUT["things"]:
        what, size, seed = t["what"], t["size"], t.get("seed", 1)
        with m.put(t["x"], 0, t["z"], t["turn"]):
            out = None
            if what.startswith("house"):
                out = house(m, *size, seed, what == "house-b")
            elif what == "ruin":
                ruin(m, *size, seed)
            elif what == "barn":
                barn(m, *size, seed)
            elif what == "wall":
                stones(m, *size, int(abs(t["x"]) * 10))
            elif what == "smoke-pot":
                m.lathe([(0.06, 0), (0.065, 0.01), (0.065, 0.2), (0.055, 0.22), (0, 0.22)], (0, 0, 0), None, 10, colour="#6e7a5e", surf=PAINT, rough=0.5)
                pot = here(m, (0, 0.24, 0))
            else:
                out = THINGS[what](m, *size)
            if out is not None:
                smoke.append(here(m, out))
    paving(m)
    for i, p in enumerate(smoke[::2]):
        m.node(f"smoke-{i}", p)
    m.node("smoke-pot", pot)
    return m
