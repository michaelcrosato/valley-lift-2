"""Teasel: four log houses round a green, and an open house in which cloth is dyed. Its frames and the cloth on them, and
what lies on the grass to bleach, hang on the hill as it runs, so the game makes those itself. See
src/features/teasel/view/cloth.ts. Laid out by src/features/teasel/layout.json. Everything faces -z."""

import math

import numpy as np
from countryside import DARKWOOD, FIELD, SILVER, pole, slopes, stones_on
from parts import *  # noqa: F403
from solid import Model

GROUND = 0.0
REACH = 1.5

LAYOUT = layout("teasel")
# Madder, weld and woad, and what comes of weld over woad. The same colours as in layout.ts.
RED, YELLOW, BLUE, GREEN, RAW = "#a8402f", "#d3a83a", "#3f618c", "#6c7f3c", "#ddd5c2"
LIME, LOG = "#c9c0ab", "#8f7f69"
# How thick a log is, and how far it bulges out of the lime between it and the next.
D, ROUND = 0.225, 0.105


def here(m, p):
    """A spot in the current piece, as a place in the whole model."""
    return m.frame[0] @ vec(*p) + m.frame[1]


def logs(m, wide, y0, n, seed, holes=(), ends=0.24, colour=LOG):
    """A wall of squared logs with lime between them, along x, standing on y0 and facing -z. Holes are (x0, y0, x1, y1)."""
    rng = np.random.default_rng(seed)
    high = n * D
    with m.put(0, y0, 0):
        wall(m, wide, high, [(a, b - y0, c, d - y0) for a, b, c, d in holes], colour=LIME, surf=PLASTER, rough=0.95, deep=0.2, tint=lambda v: 0.78 + 0.3 * noise3(v * 2.2, seed))
    a = np.radians([-90, -52, 0, 52, 90])
    for i in range(n):
        y = y0 + (i + 0.5) * D
        cut = sorted((q[0], q[2]) for q in holes if q[1] - D * 0.3 < y < q[3] + D * 0.3)
        edges = [-wide / 2 - ends, *[x for q in cut for x in q], wide / 2 + ends]
        c, r = shades(rng, colour, 0.12), D * 0.435
        for x0, x1 in zip(edges[::2], edges[1::2]):
            x0, x1 = x0 + (rng.uniform(-0.05, 0.05) if x0 < -wide / 2 else 0), x1 + (rng.uniform(-0.05, 0.05) if x1 > wide / 2 else 0)
            if x1 - x0 < 0.05:
                continue
            xs = np.linspace(x0, x1, max(2, round((x1 - x0) / 1.3) + 1))
            wave = 0.012 * np.sin(xs * 1.9 + i * 2.3)
            p = np.array([[(x, y + r * math.sin(q) + e, 0.02 - ROUND * math.cos(q)) for q in a] for x, e in zip(xs, wave)])
            uv = np.array([[(y * 0.9 + q * r + i * 0.31, x + i * 0.47) for q in a] for x in xs])
            m.grid(p, uv=uv, colour=c, surf=TIMBER, rough=0.92, tint=grime(0.2, 1.0, 0.25, 0.14, seed), smooth=80)
            for x, s in ((x0, -1), (x1, 1)):
                if abs(x) > wide / 2:
                    # The ends that stick out past the corner are seen from behind as well.
                    q = np.array([[(x, y - r * 0.96, z), (x, y + r * 0.96, z)] for z in (-ROUND * 0.7, 0.20)])
                    m.grid(q, uv=[[(0, 0), (0.2, 0)], [(0, 0.2), (0.2, 0.2)]], both=True, colour=np.asarray(c) * 1.1, surf=TIMBER, rough=0.95)
                    b = np.array([[(x, y + k * r * 0.96, 0.20), (s * wide / 2, y + k * r * 0.96, 0.20)] for k in (-1, 1)])
                    m.grid(b, both=True, colour=c, surf=TIMBER, rough=0.95)


def boards(m, w, y, rise, seed, hole=None, colour=DARKWOOD):
    """Upright boards in the point of a gable."""
    rng = np.random.default_rng(seed)
    n = round(w / 0.24)
    m.add([(-w / 2, y, 0.03), (w / 2, y, 0.03), (0, y + rise, 0.03)], [(2, 1, 0)], n=np.tile([0, 0, -1], (3, 1)), colour="#2b2620", surf=PAINT, rough=1.0)
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n
        top = y + rise * (1 - abs(x) / (w / 2)) + 0.02
        c = shades(rng, colour, 0.12)
        parts = [(y - 0.06, top)]
        if hole and hole[0] < x < hole[2]:
            parts = [(y - 0.06, hole[1]), (hole[3], top)]
        for a, b in parts:
            if b - a > 0.04:
                m.box((w / n - 0.012, b - a, 0.03), (x, (a + b) / 2, -0.01), None, 0, along=1, colour=c, surf=TIMBER, rough=0.92)


def pane(m, x, y, w, h, frame, late, name=None):
    """A small window in the boards of a gable, with somebody behind it now and then."""
    lit = {"metal": late, "flag": "pane"}
    m.add([(x - w / 2, y - h / 2, -0.03), (x - w / 2, y + h / 2, -0.03), (x + w / 2, y + h / 2, -0.03), (x + w / 2, y - h / 2, -0.03)], [(0, 1, 2, 3)], colour="#1b2327", surf=PAINT, rough=0.08, **lit)
    for s in (-1, 1):
        m.box((0.08, h + 0.14, 0.06), (x + s * w / 2, y, -0.045), None, 0, colour=frame, surf=PAINT, rough=0.7)
        m.box((w, 0.08, 0.06), (x, y + s * h / 2, -0.045), None, 0, colour=frame, surf=PAINT, rough=0.7)
    m.box((0.035, h, 0.04), (x, y, -0.045), None, 0, colour=frame, surf=PAINT, rough=0.7)


def shutters(m, x0, y0, x1, y1, colour, rng):
    """Open against the wall, a hand's breadth clear of the logs."""
    w, h, y = x1 - x0, y1 - y0, (y0 + y1) / 2
    for s, x in ((-1, x0), (1, x1)):
        with m.put(x + s * 0.03, y, -ROUND - 0.02, r=rot(y=s * rng.uniform(2, 12))):
            m.box((w / 2, h + 0.04, 0.03), (s * w / 4, 0, 0), None, 0.004, along=1, colour=shades(rng, colour, 0.08), surf=PLANKS, rough=0.75)
            for yy in (-h * 0.3, h * 0.3):
                m.box((w / 2 - 0.05, 0.08, 0.02), (s * w / 4, yy, -0.025), None, 0, colour=shades(rng, colour, 0.08), surf=PLANKS, rough=0.75)


def glazed(m, q, frame, paint, late, rng):
    window(m, *q, frame, None, "whole", rng, deep=0.2, sill=PLANKS, home=late)
    # A log house has a frame round its holes, or the logs would have nothing to end on.
    x0, y0, x1, y1 = q
    for x in (x0 - 0.05, x1 + 0.05):
        m.box((0.12, y1 - y0 + 0.2, 0.17), (x, (y0 + y1) / 2, -0.04), None, 0.01, colour=DARKWOOD, surf=TIMBER, rough=0.9)
    if paint:
        shutters(m, x0 - 0.1, y0, x1 + 0.1, y1, paint, rng)


def stack(m, x, z, base, top, seed, size=0.6):
    """A chimney of field stones with a flat stone on four small ones, to keep the snow out."""
    out = chimney(m, x, z, base, top, size, seed, "#9d9383")
    for a in (-1, 1):
        for b in (-1, 1):
            m.box((0.1, 0.22, 0.1), (x + a * size * 0.36, top + 0.17, z + b * size * 0.36), None, 0, colour="#8c8272", surf=ROCK, rough=0.95)
    chip(m, (size * 1.25, 0.09, size * 1.15), (x, top + 0.32, z), rot(y=8), seed, "#8f8676")
    return (x, out[1] + 0.12, z)


def firewood(m, x0, x1, y0, rows, z, rng, deep=0.42):
    """Split wood stacked along x against a wall, its ends to -z."""
    for i in range(rows):
        x = x0 + rng.uniform(0, 0.05)
        while x < x1 - 0.06:
            s = rng.uniform(0.10, 0.17)
            c = shades(rng, "#b79a72", 0.14)
            a = rng.uniform(-20, 20)
            m.box((s * 0.95, 0.13, deep), (x + s / 2, y0 + 0.07 + i * 0.135, z + rng.uniform(-0.03, 0.03)), rot(z=a), 0, along=2, colour=c, surf=TIMBER, rough=0.95)
            x += s


def bench(m, x, z, long=1.7):
    m.box((long, 0.06, 0.34), (x, 0.44, z), None, 0.008, colour=SILVER, surf=PLANKS, rough=0.85)
    for s in (-1, 1):
        chip(m, (0.3, 0.44, 0.3), (x + s * (long / 2 - 0.25), 0.2, z), rot(y=20 * s), 9 + s, FIELD)


def tub(m, at, r, h, colour, full=None, seed=0):
    """A wooden tub of staves and hoops, with something in it up to a hand under its rim."""
    rng = np.random.default_rng(seed)
    with m.put(*at):
        n = round(2 * math.pi * r / 0.13)
        for i in range(n):
            a = 2 * math.pi * i / n
            with m.put(0, 0, 0, r=rot(y=math.degrees(-a))):
                m.box((0.045, h, 2 * math.pi * r / n - 0.004), (r, h / 2, 0), None, 0.006, along=1, colour=shades(rng, colour, 0.1), surf=TIMBER, rough=0.85, tint=grime(0, 0.3, 0.3, 0.12, seed))
        for y in (h * 0.2, h * 0.78):
            m.lathe([(r + 0.026, y), (r + 0.030, y + 0.02), (r + 0.026, y + 0.045)], (0, 0, 0), None, 28, colour="#4a443c", surf=IRON, rough=0.6, metal=0.6)
        if full:
            m.lathe([(r - 0.02, h - 0.12), (0, h - 0.12)], (0, 0, 0), None, 24, colour=full, surf=PAINT, rough=0.08)
            m.lathe([(r - 0.025, h), (r - 0.025, h - 0.13)], (0, 0, 0), None, 24, inside=True, colour=np.asarray(hexc(full)) * 0.8, surf=TIMBER, rough=0.8)


def cloth(m, a, b, drop, colour, folds=5, seed=0):
    """A length of cloth thrown over a rail from a to b, hanging down on both sides."""
    a, b = vec(*a), vec(*b)
    side = unit(np.cross(b - a, vec(0, 1, 0)))
    rows = []
    for t in np.linspace(-1, 1, 9):
        row = []
        for s in np.linspace(0, 1, folds * 4 + 1):
            down = abs(t) ** 1.1 * drop * (1.0 if t < 0 else 0.86) * (1 + 0.03 * math.sin(s * 9 + seed))
            out = (0.035 + 0.05 * abs(t)) * (1 if t > 0 else -1) * min(1, abs(t) * 6) + 0.045 * abs(t) * math.sin(s * folds * 2 * math.pi + seed + (0 if t < 0 else 1.7))
            row.append(a + (b - a) * s + vec(0, 0.03 - down, 0) + side * out)
        rows.append(row)
    blanket(m, rows, colour, smooth=80)


def skein(m, at, colour, seed):
    """Wet yarn over a pole."""
    rng = np.random.default_rng(seed)
    x, y, z = at
    for i in range(4):
        dx, dz = rng.uniform(-0.05, 0.05), rng.uniform(0.03, 0.07)
        long = rng.uniform(0.62, 0.72)
        p = [(x + dx + 0.03 * math.sin(k), y + 0.04 - long * (1 - abs(math.cos(k / 2))) ** 0.8, z + dz * math.sin(k)) for k in np.linspace(0, 2 * math.pi, 13)]
        m.tube(p, 0.026, 6, caps=False, colour=shades(rng, colour, 0.12), surf=KNIT, rough=0.95)


# ---- the things


SHUTTERS = {2: "#4f6f8f", 3: "#96483a", 4: "#b08f3e"}


def cot(m, w, h, l, seed, name=None):
    """A log house of one floor. The yarn is spun in there, and its shutters show what was left in the pots. Its door opens if it has a `name`."""
    rng = np.random.default_rng(seed * 7 + 3)
    base, n = 0.46, 10
    eave = base + n * D
    rise = h - eave
    paint = SHUTTERS[seed]
    late = np.random.default_rng(seed * 31).random()
    home = lambda: 0.04 + 0.92 * (0.55 * late + 0.45 * rng.random())
    m.box((w + 0.12, base + 0.4, l + 0.12), (0, base / 2 - 0.2, 0), None, 0.03, colour="#9a907f", surf=DRYSTONE, rough=0.95, tint=grime(0, 0.5, 0.35, 0.12, seed))
    k = -1 if seed % 2 else 1
    entry = (k * 1.35 - 0.48, base, k * 1.35 + 0.48, base + 8.6 * D)
    pair = lambda x, wide=0.8: (x - wide / 2, base + 3.2 * D, x + wide / 2, base + 7.6 * D)
    for turn, wide, far, holes in ((0, w, l / 2, [pair(-k * 1.35)]), (180, w, l / 2, [pair(0)]), (90, l, w / 2, [pair(-l / 4), pair(l / 4)]), (-90, l, w / 2, [pair(l / 5)])):
        a = math.radians(turn)
        with m.put(far * math.sin(a), 0, -far * math.cos(a), turn):
            logs(m, wide, base, n, seed * 10 + turn % 360, [*holes, *([entry] if turn == 0 else [])])
            for q in holes:
                glazed(m, q, "#d6cfbd", paint, home(), rng)
            if turn == 0:
                with m.put(0, base, 0):
                    door(m, entry[0], entry[2], entry[3] - base, shades(rng, paint, 0.1), rng, deep=0.2, sill=base, name=name)
                for x in (entry[0] - 0.05, entry[2] + 0.05):
                    m.box((0.13, entry[3] - base, 0.18), (x, (entry[3] + base) / 2, -0.04), None, 0.01, colour=DARKWOOD, surf=TIMBER, rough=0.9)
            if turn in (0, 180):
                boards(m, w, eave, rise, seed + turn)
                pane(m, 0, eave + rise * 0.36, 0.5, 0.56, "#d6cfbd", home())
    spot = slopes(m, w, l, eave, rise, 0.75, 0.7, SHINGLE, "#978c7a", seed, 0)
    stones_on(m, spot, w, l + 0.8, rng, 15)
    with m.put(-k * 1.4, 0, -l / 2 - 0.42):
        bench(m, 0, 0)
    # Wood for the winter under the eave, where it stays dry.
    with m.put(k * (w / 2 + 0.33), 0, 0.3, 90 * k):
        firewood(m, -l * 0.36, l * 0.3, 0.02, 8, 0, rng, 0.4)
    return stack(m, -k * w * 0.14, l * 0.16, eave + rise * 0.4, h + 0.7, seed)


def dyer(m, w, h, l):
    """The dyer's own house: a floor of stone, a floor of logs with a gallery, and under the roof the window with the mirror."""
    rng = np.random.default_rng(12)
    base, first, n = 0.48, 2.86, 9
    eave = first + n * D
    rise = h - eave
    frame, paint = "#d9d2c0", BLUE
    stone = {"colour": "#b3a78f", "surf": STONE, "rough": 0.95, "tint": grime(0, 0.9, 0.3, 0.16, 5)}
    m.box((w + 0.16, 0.9, l + 0.16), (0, 0.03, 0), None, 0.03, colour="#9a907f", surf=DRYSTONE, rough=0.95, tint=grime(0, 0.5, 0.35, 0.12, 5))
    entry = (-2.65, base, -1.60, 2.52)
    under = lambda x, wide=0.9: (x - wide / 2, 1.15, x + wide / 2, 2.25)
    over = lambda x, wide=0.85: (x - wide / 2, first + 2.6 * D, x + wide / 2, first + 7.2 * D)
    late = iter((0.42, 0.55, 0.61, 0.38, 0.5, 0.7, 0.66, 0.47, 0.58, 0.52, 0.6, 0.44, 0.36, 0.63))
    for turn, wide, far, low, high in (
        (0, w, l / 2, [under(0.1), under(2.1)], [over(-2.1), over(2.1)]),
        (180, w, l / 2, [under(0)], [over(-1.6), over(1.6)]),
        (90, l, w / 2, [under(-2.4), under(1.2)], [over(-2.4), over(2.2)]),
        (-90, l, w / 2, [under(1.9)], [over(-2.2), over(2.2)]),
    ):
        a = math.radians(turn)
        with m.put(far * math.sin(a), 0, -far * math.cos(a), turn):
            wall(m, wide, first, [*low, *([entry] if turn == 0 else [])], **stone)
            for q in low:
                window(m, *q, frame, paint, "whole", rng, home=next(late))
            way = (-0.45, first + 0.06, 0.45, first + 8.6 * D)
            logs(m, wide, first, n, 90 + turn % 360, [*high, *([way] if turn == 0 else [])])
            m.box((wide + 0.3, 0.2, 0.26), (0, first, 0.02), None, 0.02, colour="#6a5a46", surf=TIMBER, rough=0.9)
            for q in high:
                glazed(m, q, frame, paint, next(late), rng)
            if turn == 0:
                with m.put(0, base, 0):
                    door(m, entry[0], entry[2], entry[3] - base, shades(rng, paint, 0.1), rng, sill=base, name="dyer-in")
                with m.put(0, way[1], 0):
                    door(m, way[0], way[2], way[3] - way[1], "#7a6448", rng, deep=0.2)
                gallery(m, w, first, rng)
            if turn in (0, 180):
                boards(m, w, eave, rise, 70 + turn, (-0.42, eave + 0.36, 0.42, eave + 1.30) if turn == 0 else None)
                if turn == 0:
                    was = m.at
                    spot = (0, eave + 0.83, 0)
                    m.node("window-nela", here(m, spot))
                    pane(m, *spot[:2], 0.78, 0.86, "#e6dfcd", 0.5)
                    m.lamp((0, spot[1], -0.8), name="lamp-nela", colour="#ffa54f", bright=1.3, reach=9, glow=1.1, home=0.5)
                    m.node(was)
                    mirror(m, 0.12, spot[1] - 0.43)
                else:
                    pane(m, 0, eave + rise * 0.36, 0.5, 0.56, frame, 0.3)
    spot = slopes(m, w, l, eave, rise, 0.85, 0.95, SHINGLE, "#998e7d", 5, 0)
    stones_on(m, spot, w, l + 1.2, rng, 22)
    # A rain barrel at the corner, and the pole that pushes cloth down into the vat, washed and left to dry.
    tub(m, (w / 2 + 0.55, 0, -l / 2 + 0.7), 0.36, 0.95, "#80715c", "#20282a", 3)
    pole(m, (-w / 2 - 0.35, 0, -l / 2 + 0.5), (-w / 2 - 0.12, 2.5, -l / 2 + 0.42), 0.028, 7, "#5d6f86")
    return stack(m, 0.9, 1.3, eave + rise * 0.4, h + 0.8, 5, 0.66)


def gallery(m, w, y, rng):
    """Along the front, with the week's blue hung over its rail."""
    d = 1.15
    wood = {"colour": "#7d6a50", "surf": TIMBER, "rough": 0.9}
    m.box((w + 0.3, 0.07, d), (0, y + 0.02, -d / 2 - 0.06), None, 0.006, along=0, colour="#85735a", surf=PLANKS, rough=0.9)
    posts = np.linspace(-w / 2, w / 2, 5)
    for x in posts:
        m.box((0.13, 0.16, d + 0.25), (x, y - 0.1, -d / 2 - 0.02), None, 0.01, **wood)
        m.box((0.11, 0.11, 1.15), (x, y - 0.52, -0.42), rot(x=-47), 0, **wood)
        m.box((0.11, 1.02, 0.11), (x, y + 0.56, -d), None, 0.008, **wood)
    m.box((w + 0.3, 0.08, 0.13), (0, y + 1.09, -d), None, 0.01, **wood)
    m.box((w + 0.2, 0.07, 0.05), (0, y + 0.22, -d), None, 0, **wood)
    for i in range(round(w / 0.2)):
        x = -w / 2 + 0.1 + i * 0.2
        m.box((0.10, 0.82, 0.024), (x, y + 0.63, -d + 0.02), None, 0, along=1, colour=shades(rng, "#8d7a5e", 0.12), surf=TIMBER, rough=0.92)
    for i, (x, long, drop, c) in enumerate(((-2.35, 1.1, 1.15, BLUE), (-0.95, 1.25, 1.5, "#5b7fa8"), (1.9, 1.35, 1.25, "#2f4a70"))):
        cloth(m, (x - long / 2, y + 1.14, -d), (x + long / 2, y + 1.14, -d), drop, c, 4, i * 2.1)


def mirror(m, x, y):
    """A shaving mirror on the sill, outside, leaning on two nails. It is the brightest thing in the place."""
    m.box((1.1, 0.05, 0.26), (0, y - 0.03, -0.14), None, 0.008, colour="#a3947c", surf=PLANKS, rough=0.85)
    with m.put(x, y + 0.19, -0.17, r=rot(x=9)):
        a = np.linspace(0, 2 * math.pi, 25)[:-1]
        p = [(0.135 * math.cos(q), 0.165 * math.sin(q), -0.012) for q in a]
        m.add(p, [tuple(range(24))[::-1]], n=np.tile([0, 0, -1], (24, 1)), colour="#e8eef0", surf=PAINT, rough=0.02, metal=1.0)
        m.tube([(0.148 * math.cos(q), 0.178 * math.sin(q), 0) for q in (*a, a[0])], 0.017, 7, caps=False, colour="#6d4a2c", surf=TIMBER, rough=0.6)
        m.lathe([(0.14, 0), (0, 0)], (0, 0, 0.006), rot(x=90), 20, colour="#5d432a", surf=TIMBER, rough=0.8)
    m.node("mirror", here(m, (x, y + 0.19, -0.2)))
    m.node("place")


def dyehouse(m, w, h, l):
    """Open in front, with a wall of stones behind: a copper over a fire for red and yellow, and two vats for blue."""
    rng = np.random.default_rng(21)
    eave, rise = 2.72, h - 2.72
    stone = {"colour": "#a99d88", "surf": STONE, "rough": 0.95, "tint": grime(0, 0.8, 0.3, 0.16, 7)}
    # A floor of flat stones, wet and stained with thirty years of everything.
    spill = lambda v: (0.72 + 0.34 * noise3(v * 1.3, 4))[:, None] * (1 - 0.4 * smooth(0.55, 0.8, noise3(v * 0.9, 9))[:, None] * np.array([0.7, 0.35, -0.1]))
    m.box((w, 0.5, l), (0, -0.17, 0), None, 0.02, colour="#8d8578", surf=STONE, rough=0.55, tint=spill)
    m.grid([[(x, 0.085, z) for z in np.linspace(l / 2, -l / 2, 8)] for x in np.linspace(-w / 2, w / 2, 11)], colour="#8d8578", surf=STONE, rough=0.5, tint=spill)
    with m.put(0, 0, l / 2, 180):
        wall(m, w, eave, thick=0.4, **stone)
    for s in (-1, 1):
        with m.put(s * w / 2, 0, l / 2 - 1.1, 90 * s):
            wall(m, 2.2, eave, thick=0.35, **stone)
    # Posts in front, on stones, with braces to the beam.
    for x in np.linspace(-w / 2 + 0.15, w / 2 - 0.15, 4):
        chip(m, (0.45, 0.35, 0.45), (x, 0.05, -l / 2 + 0.2), rot(y=x * 20), int(50 + x), FIELD)
        m.box((0.2, eave - 0.2, 0.2), (x, eave / 2 + 0.1, -l / 2 + 0.2), None, 0.015, along=1, colour=shades(rng, DARKWOOD, 0.08), surf=TIMBER, rough=0.9)
        for s in (-1, 1):
            if abs(x + s * 0.45) < w / 2:
                m.box((0.1, 0.85, 0.1), (x + s * 0.3, eave - 0.42, -l / 2 + 0.2), rot(z=-s * 45), 0, colour=DARKWOOD, surf=TIMBER, rough=0.9)
    m.box((w + 0.5, 0.22, 0.2), (0, eave - 0.05, -l / 2 + 0.2), None, 0.01, along=0, colour="#6f5e49", surf=TIMBER, rough=0.9)
    for x in np.linspace(-w / 2 + 0.15, w / 2 - 0.15, 4):
        m.box((0.16, 0.18, l + 0.2), (x, eave + 0.02, 0), None, 0, colour="#6f5e49", surf=TIMBER, rough=0.9)
    with m.put(0, 0, 0, 90):
        spot = slopes(m, l, w, eave + 0.05, rise, 0.9, 0.6, SHINGLE, "#8f8473", 8, 0)
        stones_on(m, spot, l, w + 0.8, rng, 20)
        for turn in (0, 180):
            with m.put(0, 0, (-1 if turn == 0 else 1) * w / 2, turn):
                boards(m, l, eave + 0.05, rise, 80 + turn)
    # The copper, walled in, with its fire below and the soot of years above the hole.
    cx, cz = 2.5, 0.55
    m.lathe([(1.02, 0), (1.0, 0.72), (0.94, 0.86), (0.80, 0.88)], (cx, 0.08, cz), None, 22, colour="#a08f7c", surf=SQUARED, rough=0.95, tint=lambda v: 1 - 0.55 * np.exp(-(((v - here(m, (cx, 0.5, cz - 1.0))) ** 2).sum(1)) / 0.14))
    m.lathe([(0.80, 0.90), (0.86, 0.96), (0.80, 0.97), (0.74, 0.80), (0.62, 0.66)], (cx, 0.08, cz), None, 26, colour="#b5714a", surf=METAL, rough=0.35, metal=0.9)
    m.lathe([(0.75, 0.80), (0, 0.80)], (cx, 0.08, cz), None, 22, colour="#7e2a1d", surf=PAINT, rough=0.12)
    with m.put(cx, 0.08, cz - 1.0):
        m.add([(-0.26, 0.02, -0.02), (-0.26, 0.36, -0.02), (0, 0.48, 0.0), (0.26, 0.36, -0.02), (0.26, 0.02, -0.02)], [(0, 1, 2, 3, 4)], n=np.tile([0, 0, -1], (5, 1)), colour="#1a0f0a", surf=PAINT, rough=1)
        m.add([(-0.2, 0.03, -0.03), (-0.16, 0.18, -0.03), (0, 0.24, -0.03), (0.16, 0.18, -0.03), (0.2, 0.03, -0.03)], [(0, 1, 2, 3, 4)], n=np.tile([0, 0, -1], (5, 1)), colour="#e8772a", surf=PAINT, flag="glow", least=1.0)
        m.lamp((0, 0.35, -0.45), name="lamp-copper", colour="#ff8a3c", bright=2.2, reach=9, glow=0.5, flicker=0.8, lift=0.4)
    # The flue goes up the back wall and out.
    m.box((0.78, h + 1.5, 0.7), (cx, (h + 1.5) / 2, l / 2 - 0.55), None, 0.015, colour="#a08f7c", surf=SQUARED, rough=0.95, tint=lambda v: 1 - 0.5 * smooth(h + 0.4, h + 1.5, v[:, 1]))
    m.box((0.94, 0.14, 0.86), (cx, h + 1.5, l / 2 - 0.55), None, 0.02, colour="#857a69", surf=STONE, rough=0.95)
    m.box((0.6, 0.6, 1.1), (cx, 0.42, cz + 1.25), None, 0.02, colour="#a08f7c", surf=SQUARED, rough=0.95)
    # Woad, green as pea soup until the air gets to it.
    tub(m, (-0.4, 0.08, 0.7), 0.74, 1.02, "#6d7480", "#394a3a", 5)
    tub(m, (-2.55, 0.08, 0.9), 0.74, 1.02, "#5f6c80", "#2b3d55", 6)
    m.lathe([(0.30, 0.905), (0.18, 0.93), (0, 0.94)], (-0.55, 0.08, 0.62), None, 12, colour="#4a6b9a", surf=PAINT, rough=0.5)
    pole(m, (-0.15, 0.5, 0.45), (0.45, 2.1, 0.2), 0.024, 7, "#54688a")
    pole(m, (2.2, 0.6, 0.5), (1.55, 2.2, 0.15), 0.026, 7, "#7d4636")
    # What hangs from the beams, dripping.
    for z, all_ in ((-1.35, (BLUE, BLUE, "#5b7fa8", RAW, GREEN)), (1.75, (RED, "#c0603f", YELLOW, YELLOW, RAW))):
        pole(m, (-w / 2 + 0.3, eave - 0.38, z), (1.2, eave - 0.38, z), 0.022, 7, SILVER)
        for i, c in enumerate(all_):
            for k in range(2):
                skein(m, (-w / 2 + 0.75 + i * 0.98 + k * 0.3, eave - 0.38, z), c, i * 7 + k + round(z * 10) + 20)
    # A table with what goes in: baskets of madder root and dried weld, a pail.
    m.box((1.7, 0.06, 0.7), (-3.5, 0.86, 2.05), None, 0.008, colour="#8a7961", surf=PLANKS, rough=0.85)
    for x in (-4.2, -2.8):
        m.box((0.08, 0.78, 0.6), (x, 0.46, 2.05), None, 0, colour=DARKWOOD, surf=TIMBER, rough=0.9)
    for i, c in enumerate(("#8c4a30", "#b89a4a", "#5c6b4a")):
        m.lathe([(0.17, 0), (0.24, 0.2), (0.22, 0.22)], (-4.05 + i * 0.55, 0.89, 2.0), None, 12, colour="#9c8156", surf=SACK, rough=0.95)
        m.lathe([(0.215, 0.18), (0.12, 0.25), (0, 0.27)], (-4.05 + i * 0.55, 0.89, 2.0), None, 12, colour=c, surf=HAY, rough=0.95)
    tub(m, (-3.9, 0.08, -1.6), 0.24, 0.34, "#8a7a62", "#23303a", 8)
    m.node("steam-0", here(m, (cx, 1.0, cz)))
    m.node("steam-1", here(m, (-0.4, 1.1, 0.7)))
    m.node("smoke-dye", here(m, (cx, h + 1.65, l / 2 - 0.55)))
    m.node("place")


def wood(m, w, h, l):
    """What the copper eats in a month."""
    rng = np.random.default_rng(31)
    for x in (-w / 2, w / 2):
        pole(m, (x, -0.3, 0), (x * 1.01, h + 0.15, 0), 0.05, 7, DARKWOOD)
    m.box((w - 0.1, h - 0.12, l * 0.6), (0, h / 2, 0), None, 0, colour="#2c241c", surf=PLASTER, rough=1)
    for turn in (0, 180):
        with m.put(0, 0, 0, turn):
            firewood(m, -w / 2 + 0.06, w / 2 - 0.06, 0.02, round(h / 0.135) - 1, -l * 0.33, rng, l * 0.34)
    n = round(w / 0.2)
    for i in range(n):
        # Bark side up on top, so that the rain runs off.
        x = -w / 2 + (i + 0.5) * w / n
        m.box((0.17, 0.06, l + 0.12), (x, h + 0.03 + rng.uniform(-0.02, 0.02), 0), rot(x=rng.uniform(-3, 3), z=rng.uniform(-9, 9)), 0, along=2, colour=shades(rng, "#6d5d4a", 0.14), surf=TIMBER, rough=0.95)


def sledge(m, w, h, l):
    """There is no road, and so there is no cart. What goes down to the river goes on this."""
    k = {"surf": TIMBER, "rough": 0.88}
    for s in (-1, 1):
        p = [(s * w * 0.42, 0.05, l / 2), (s * w * 0.42, 0.04, -l * 0.28), (s * w * 0.42, 0.14, -l * 0.42), (s * w * 0.42, 0.42, -l * 0.54)]
        m.tube(p, 0.045, 7, colour="#8a7860", **k)
        for z in (-l * 0.2, l * 0.08, l * 0.36):
            m.box((0.07, 0.24, 0.07), (s * w * 0.42, 0.2, z), None, 0, colour=DARKWOOD, **k)
    m.tube([(-w * 0.5, 0.41, -l * 0.53), (w * 0.5, 0.41, -l * 0.53)], 0.03, 7, colour=DARKWOOD, **k)
    rng = np.random.default_rng(3)
    for i in range(5):
        m.box((0.17, 0.035, l * 0.8), (-w * 0.38 + i * w * 0.19, 0.335, l * 0.08), None, 0.004, colour=shades(rng, SILVER, 0.1), surf=PLANKS, rough=0.9)
    m.tube([(0, 0.40, -l * 0.53), (0.3, 0.12, -l * 0.7), (0.7, 0.02, -l * 0.78), (0.9, 0.02, -l * 0.6), (0.5, 0.03, -l * 0.62)], 0.014, 5, caps=False, colour="#a98f5e", surf=SACK, rough=0.95)


def flume(m, w, h, l):
    """Water from the ravine, in three planks on legs. It comes in from +z, where the hill is higher than the channel."""
    rng = np.random.default_rng(41)
    fall = 0.06
    at = lambda z: 1.75 + (z + l / 2) * fall
    n = round(l / 3)
    for i in range(n):
        z0, z1 = -l / 2 + i * l / n, -l / 2 + (i + 1) * l / n + 0.12
        z, y = (z0 + z1) / 2, at((z0 + z1) / 2)
        tilt = rot(x=-math.degrees(math.atan(fall)))
        c = shades(rng, "#7f735f", 0.1)
        m.box((0.36, 0.035, z1 - z0), (0, y, z), tilt, 0, colour=c, surf=PLANKS, rough=0.7)
        for s in (-1, 1):
            m.box((0.035, 0.22, z1 - z0), (s * 0.19, y + 0.09, z), tilt @ rot(z=-s * 6), 0, colour=shades(rng, "#867a66", 0.1), surf=PLANKS, rough=0.85)
        m.grid([[(x, at(q) + 0.09, q) for q in (z0, z1)] for x in (-0.17, 0.17)], flip=True, colour="#2f3d3f", surf=PAINT, rough=0.05)
        for s in (-1, 1):
            pole(m, (s * 0.55, -3.2, z0 + 0.05), (s * 0.10, y - 0.02, z0 + 0.05), 0.05, 6, shades(rng, DARKWOOD, 0.1))
        m.box((0.7, 0.07, 0.05), (0, y - 0.45, z0 + 0.08), None, 0, colour=DARKWOOD, surf=TIMBER, rough=0.9)
    # It falls the last bit into a tub.
    y, z = at(-l / 2), -l / 2
    p = [[(x, y + 0.09 - 6.2 * t * t, z - 1.0 * t) for t in np.linspace(0, 0.41, 7)] for x in (-0.13, 0, 0.13)]
    m.grid(p, both=True, colour="#b9cdd2", surf=PAINT, rough=0.05)
    tub(m, (0, 0, z - 0.45), 0.62, 0.8, "#74705f", "#27383a", 11)
    m.node("spout", here(m, (0, 0.8, z - 0.42)))
    m.node("place")


def sock(m, at, turn, long, colour, seed):
    """It hangs by its cuff, and is still damp."""
    rng = np.random.default_rng(seed)
    k = {"colour": colour, "surf": CLOTH, "rough": 0.96, "flag": "cloth"}
    r, foot = long * 0.125, long * 0.62
    with m.put(*at, turn + rng.uniform(-14, 14)):
        q = [(0, 0.01, 0), (0, -long * 0.5, 0), (0.004, -long * 0.86, 0), (foot * 0.22, -long * 1.0, 0), (foot * 0.62, -long * 1.09, 0), (foot, -long * 1.13, 0)]
        m.tube(q, [r, r * 0.94, r * 0.98, r * 1.05, r * 0.88, r * 0.45], 7, squash=0.45, smooth=80, **k)
        # A band of another colour at the top, and the peg.
        m.tube([(0, 0.014, 0), (0, -long * 0.14, 0)], r * 1.07, 7, squash=0.5, **{**k, "colour": RAW})
        for s in (-1, 1):
            m.box((0.012, 0.075, 0.010), (0, 0.02, s * 0.011), rot(x=-s * 5), 0, colour="#a08a64", surf=PLANKS, rough=0.85)


def egg(m, p, d):
    """A china insulator."""
    m.tube([p - d * 0.05, p - d * 0.03, p, p + d * 0.03, p + d * 0.05], [0.012, 0.032, 0.026, 0.032, 0.012], 9, colour="#ece7da", surf=PAINT, rough=0.15)


def aerial(m, house, shed):
    """What hears the whole valley, and looks like eleven people's socks. A line runs round two wheels, from the end of the
    gallery to a pole at the dyehouse, so that one can hang things on it without going down. Over it is a second wire, and
    that one goes in at the kitchen window."""
    size, base = {t["what"]: t["size"] for t in LAYOUT["things"]}, 2.86
    turned, moved = house
    w, l = size["dyer"][0], size["dyer"][2]
    spot = lambda f, *p: f[0] @ vec(*p) + f[1]
    # A post is nailed to the end of the gallery, and a pole stands beside the shed.
    a = spot(house, w / 2 + 0.24, base + 2.30, -l / 2 - 1.0)
    pole(m, tuple(spot(house, w / 2 + 0.10, base - 0.35, -l / 2 - 1.0)), tuple(a + vec(0, 0.16, 0)), 0.055, 8, "#8b8071")
    wide, deep = size["dyehouse"][0], size["dyehouse"][2]
    foot = spot(shed, -wide / 2 - 0.42, -0.4, -deep / 2 + 0.05)
    b = vec(foot[0], 4.62, foot[2])
    pole(m, tuple(foot), tuple(b + vec(0.03, 0.18, 0)), 0.075, 8, "#8b8071")
    d = b - a
    flat = unit(d * vec(1, 0, 1))
    side = vec(-flat[2], 0, flat[0])
    turn = math.degrees(math.atan2(flat[0], -flat[2]))
    a, b = a + flat * 0.10, b - flat * 0.12
    # How far it hangs through: the wet things pull on the lower strand.
    line = lambda t, sag, drop=0.0: a + (b - a) * t - vec(0, drop + sag * 4 * t * (1 - t), 0)
    ts = np.linspace(0, 1, 25)
    for p, s in ((a, 1), (b, -1)):
        hub = p - vec(0, 0.24, 0)
        m.lathe([(0.085, -0.018), (0.065, 0), (0.085, 0.018), (0, 0.022)], hub, rot(z=90, y=-turn + 90), 14, colour=IRONGREY, surf=METAL, metal=0.6, rough=0.5)
        m.box((0.04, 0.30, 0.05), hub + vec(0, 0.10, 0) - flat * s * 0.03 + side * 0.035, rot(y=-turn), 0, colour="#6d5c45", surf=PLANKS, rough=0.9)
        egg(m, p + flat * s * 0.35 - vec(0, 0.02, 0), flat)
    rope = {"colour": "#b5a57e", "surf": SACK, "rough": 0.95}
    m.tube([line(t, 0.42, 0.16) for t in ts], 0.009, 5, caps=False, **rope)
    m.tube([line(t, 0.62, 0.32) for t in ts], 0.009, 5, caps=False, **rope)
    m.tube([line(t, 0.22) for t in ts], 0.006, 5, caps=False, colour="#a8703f", surf=METAL, metal=0.8, rough=0.4)
    # Eleven pairs, and one that has lost the other.
    rng = np.random.default_rng(88)
    dyes = (BLUE, RED, YELLOW, GREEN, "#87a3ba", "#c98a7c", "#54688a", RAW, "#2f4a70", "#8c4a30", BLUE)
    long = (0.40, 0.36, 0.38, 0.41, 0.33, 0.34, 0.37, 0.39, 0.42, 0.35, 0.22)
    far = float(np.linalg.norm(b - a))
    x = 1.5
    for i, (c, high) in enumerate(zip(dyes, long)):
        for k in range(2):
            sock(m, line(x / far, 0.62, 0.33), turn - 90, high, shades(rng, c, 0.06), 100 + i * 2 + k)
            x += 0.24 + 0.4 * high * (k == 0)
        x += rng.uniform(0.25, 1.05)
    sock(m, line(x / far, 0.62, 0.33), turn - 90, 0.37, "#d8641c", 140)
    # From the end of the wire along the wall and in at the window.
    end = line(0.35 / far, 0.22)
    wall_ = lambda x, y, z=-0.06: spot(house, x, y, -l / 2 + z)
    lead = [end, a + vec(0, -0.10, 0) - flat * 0.02, spot(house, w / 2 + 0.03, base - 0.05, -l / 2 - 0.9), wall_(w / 2 - 0.15, base - 0.32), wall_(2.62, 2.34), wall_(2.50, 1.60), wall_(2.42, 1.25, 0.05)]
    m.tube(lead, 0.008, 5, caps=False, colour="#2b2a27", surf=RUBBER, rough=0.8)


THINGS = {"dyer": dyer, "dyehouse": dyehouse, "wood": wood, "sledge": sledge, "flume": flume}


def build():
    m = Model().node("place")
    smoke, stands = [], {}
    for t in LAYOUT["things"]:
        what, size = t["what"], t["size"]
        with m.put(t["x"], 0, t["z"], t["turn"]):
            stands[what] = m.frame
            out = cot(m, *size, t["seed"]) if what == "cot" else THINGS[what](m, *size)
            if out is not None:
                smoke.append(here(m, out))
    for i, p in enumerate(smoke):
        m.node(f"smoke-{i}", p)
    m.node("aerial")
    aerial(m, stands["dyer"], stands["dyehouse"])
    return m
