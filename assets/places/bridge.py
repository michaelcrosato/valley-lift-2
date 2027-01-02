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
# The walls, the stones that were cut for a corner or an edge, and one stone by itself.
STONEWORK, FRESH = "#cfc9bb", "#d9d3c5"
WALL = {"surf": SQUARED, "rough": 0.94, "smooth": 20, "scale": 0.62}
CUT = {"surf": CONCRETE, "rough": 0.95}
RAW = {"surf": ROCK, "rough": 0.96}
# How far the middle of a parapet is from the middle of the road, and how thick the outer walls are.
OFF, THICK = W / 2 - 0.1, 0.7


def weather(v):
    """Rain has run down it for a hundred years: dark under the ledge, green near the river."""
    run = noise3(v * [1.3, 0.10, 1.3], 41)
    k = 0.94 + 0.22 * (noise3(v * 0.23, 40) - 0.5) + 0.12 * (noise3(v * 1.1, 43) - 0.5)
    k = k * (1 - 0.36 * smooth(0.45, 0.85, run) * smooth(26, 2, D - v[:, 1]))
    k = k * (1 - 0.30 * smooth(76, 64, v[:, 1]))
    green = 0.6 * smooth(74, 62, v[:, 1]) * noise3(v * 0.6, 44)
    return k[:, None] * (1 - green[:, None] * (1 - np.array([0.78, 0.90, 0.60])))


def aged(v):
    """What stands in the open: a little uneven, and mossy at its foot."""
    k = 0.96 + 0.20 * (noise3(v * 0.7, 46) - 0.5) + 0.14 * (noise3(v * 2.3, 47) - 0.5)
    green = 0.55 * smooth(D + 0.42, D - 0.05, v[:, 1] + 0.35 * (noise3(v * 1.9, 48) - 0.5))
    return k[:, None] * (1 - green[:, None] * (1 - np.array([0.74, 0.80, 0.52])))


def soffit(dz):
    """How high the underside of an arch is, metres along from its middle."""
    return SPRING + np.sqrt(np.maximum(0.0, R * R - np.square(dz)))


def upright(p, along=2):
    """Courses of stone stay level on a wall whose lower edge follows an arch, and meet those of the next piece."""
    p = np.asarray(p, dtype=np.float64)
    return np.dstack([p[:, :, along], p[:, :, 1]])


# ---- along a line


class Line:
    """The way a wall goes, seen from above: a list of (x, z)."""

    def __init__(self, points, step=1.5):
        out = [np.array(points[0], dtype=float)]
        for a, b in zip(points, points[1:]):
            a, b = np.array(a, dtype=float), np.array(b, dtype=float)
            n = max(1, math.ceil(np.linalg.norm(b - a) / step - 0.05))
            out += [a + (b - a) * i / n for i in range(1, n + 1)]
        self.p = np.array(out)
        self.s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.p, axis=0), axis=1))])
        way = unit(np.gradient(self.p, axis=0))
        # A step to the right of someone who walks along it.
        self.right = np.column_stack([-way[:, 1], way[:, 0]])
        self.long = self.s[-1]

    def at(self, s):
        """Where one is after `s` metres, and which way one looks, degrees clockwise from -z."""
        a, b = (np.array([np.interp(q, self.s, self.p[:, i]) for i in (0, 1)]) for q in (max(0, s - 0.2), min(self.long, s + 0.2)))
        return np.array([np.interp(s, self.s, self.p[:, i]) for i in (0, 1)]), math.degrees(math.atan2(b[0] - a[0], a[1] - b[1]))

    def face(self, off, y0, y1, rows=2):
        """A sheet that stands along it, `off` metres to its right, with its courses level."""
        q = self.p + self.right * off
        ys = np.linspace(y0, y1, rows)
        p = np.array([[(x, y, z) for x, z in q] for y in ys])
        return p, np.dstack([np.tile(self.s, (rows, 1)), p[:, :, 1]])

    def lid(self, a, b, y, cols=2):
        """A sheet that lies along it."""
        t = np.linspace(a, b, cols)
        p = np.array([[(x + n[0] * o, y, z + n[1] * o) for o in t] for (x, z), n in zip(self.p, self.right)])
        return p, np.dstack([np.tile(t, (len(self.p), 1)), np.tile(self.s[:, None], (1, cols))])


def bend(b, r, a0, a1, step=5):
    """A piece of a circle where the road turns off the bridge. The angle is 0 where it begins to turn."""
    s = 1 if b["x"] > 0 else -1
    n = max(1, math.ceil((a1 - a0) / step))
    return [(b["x"] - s * r * math.cos(a), b["z"] + s * r * math.sin(a)) for a in np.radians(np.linspace(a0, a1, n + 1))]


def parapet(m, points, seed, ends=(1, 1)):
    """A wall along the road with a coping of long stones. `ends` says what is at either end of it: 0 a wall that was
    knocked down, 1 nothing much, 2 a pillar."""
    rng = np.random.default_rng(seed)
    line = Line(points)
    look = {"colour": STONEWORK, "tint": aged, **WALL, "scale": 0.8}
    for off in (-0.23, 0.23):
        p, uv = line.face(off, D - 0.12, D + 0.99, 4)
        m.grid(p, uv=uv, **look)
    p, uv = line.lid(-0.23, 0.23, D + 0.99)
    m.grid(p, uv=uv, **look)
    for end, s in zip(ends, (0, line.long)):
        (x, z), turn = line.at(s)
        out = 1 if s == 0 else -1
        with m.put(x, D, z, turn):
            if end == 2:
                m.box((0.74, 1.5, 0.74), (0, 0.65, 0), None, 0.035, **{**look, "smooth": 50})
                m.box((0.94, 0.16, 0.94), (0, 1.47, 0), None, 0.03, colour=shades(rng, FRESH, 0.05), **CUT)
                m.box((0.78, 0.2, 0.78), (0, 1.64, 0), None, 0.02, 0.35, colour=shades(rng, FRESH, 0.05), least=0.7, **CUT)
            else:
                m.box((0.45, 1.09, 0.06), (0, 0.44, 0), None, 0, colour=STONEWORK, tint=aged, **RAW)
            if end == 0:
                # Each course ends somewhere else.
                for j in range(3):
                    n = rng.uniform(0.15, 0.95) * (1 - 0.24 * j)
                    m.box((0.44, 0.325, n + 0.1), (rng.normal(0, 0.012), 0.165 + 0.33 * j, out * (n / 2 - 0.05)), rot(y=rng.normal(0, 2.5)), 0.03, colour=shades(rng, STONEWORK, 0.09), tint=aged, **RAW)
    s = 0.0
    curved = len(points) > 2
    # Whatever is strapped to it has held its stone in place.
    straps = [z for z in B["brackets"]["far"] + B["brackets"]["hers"] if points[0][0] * B["brackets"]["side"] > 0]
    while s < line.long - 0.05:
        n = min(rng.uniform(0.7, 0.95) if curved else rng.uniform(1.0, 1.75), line.long - s)
        if line.long - s - n < 0.5:
            n = line.long - s
        (x, z), turn = line.at(s + n / 2)
        luck = rng.random()
        if any(abs(q - z) < n / 2 + 0.15 for q in straps):
            luck = 1
        s += n
        if luck < 0.05 or (luck < 1 and n < 1.2 and 0 in ends and min(s, line.long - s) < 0.8):
            continue
        # A few have been pushed out of line. Lichen has not come back yet where they lay.
        off, twist = (rng.normal(0, 0.05), rng.uniform(-7, 7)) if luck < 0.13 else (0, rng.normal(0, 0.2))
        m.box((0.62, 0.17, n - 0.014), (x + off, D + 1.075, z), rot(y=-turn + twist), 0.028, colour=shades(rng, FRESH, 0.07), tint=lambda v: 0.86 + 0.26 * noise3(v * 2.1, 45), **CUT)


def fallen(m, x0, x1, z0, z1, seed, count, big=0.5):
    """Stones out of a wall, lying about on the road."""
    rng = np.random.default_rng(seed)
    for i in range(count):
        s = rng.uniform(0.35, 1) * big
        size = (s * rng.uniform(1.0, 1.7), s * rng.uniform(0.6, 0.9), s)
        chip(m, size, (rng.uniform(x0, x1), D + 0.05 + size[1] * 0.36, rng.uniform(z0, z1)), rot(rng.normal(0, 9), rng.uniform(0, 360), rng.normal(0, 9)), seed * 100 + i, STONEWORK, ROCK, 0.18)


def cornice(m, points, seed):
    """The ledge the parapet stands on, and the stones that carry it."""
    rng = np.random.default_rng(seed)
    line = Line(points)
    k = {"colour": FRESH, "tint": weather, **CUT, "smooth": 20}
    for off, y0, y1 in ((-0.28, D - 0.37, D + 0.05), (0.48, D - 0.37, D + 0.03)):
        p, uv = line.face(off, y0, y1)
        m.grid(p, uv=uv, **k)
    for a, b, y in ((-0.28, 0.48, D + 0.04), (0.1, 0.48, D - 0.37)):
        p, uv = line.lid(a, b, y)
        m.grid(p, uv=uv, **k)
    for s in (0.06, line.long - 0.06):
        (x, z), turn = line.at(s)
        with m.put(x, D - 0.165, z, turn):
            m.box((0.75, 0.415, 0.14), (0.1, 0, 0), None, 0.02, colour=shades(rng, FRESH, 0.05), tint=weather, **RAW)
    n = round(line.long / 1.1)
    for i in range(n):
        (x, z), turn = line.at((i + 0.5) * line.long / n)
        with m.put(x, D - 0.57, z, turn):
            m.box((0.42, 0.42, 0.4), (0.12, 0, 0), None, 0, colour=shades(rng, STONEWORK, 0.05), tint=weather, **CUT)


# ---- what carries the road


def pier(m, z, base, top=None, seed=0):
    rng = np.random.default_rng(seed)
    head = SPRING if top is None else top
    ys = cuts([base, head], 1.9)
    flare = lambda y: (SPRING - y) * 0.026
    for turn, wide, out in ((0, W, B["pier"] / 2), (180, W, B["pier"] / 2), (90, B["pier"], W / 2), (-90, B["pier"], W / 2)):
        p = [[(s * (wide / 2 + flare(y)), y, -(out + flare(y))) for s in np.linspace(-1, 1, 7 if wide > 5 else 5)] for y in ys]
        with m.put(0, 0, z, turn):
            m.grid(p, uv=upright(p, 0), colour=STONEWORK, tint=weather, **WALL)
            if top is not None:
                # What still stands of the next courses.
                n = round(wide / 0.62)
                high = [0.0] * n
                for j in range(5):
                    for i in range(n):
                        mid = math.sin((i + 0.5) / n * 9 + turn) * 1.4 + 1.6
                        if high[i] >= j and rng.random() < smooth(j - 1.0, j + 1.2, mid):
                            high[i] = j + 1
                            m.box((wide / n - 0.012, 0.42, 0.55), (((i + 0.5) / n - 0.5) * wide, top + 0.21 + 0.43 * j, -(out + flare(top)) + 0.27), rot(y=rng.normal(0, 1.5)), 0.03, colour=shades(rng, STONEWORK, 0.09), tint=weather, **RAW)
    if top is None:
        for y in (SPRING, SPRING - 12):
            f = flare(y)
            m.box((W + 2 * f + 0.7, 0.5, B["pier"] + 2 * f + 0.7), (0, y, z), None, 0.08, colour=FRESH, tint=weather, **CUT)
    else:
        a, b = W / 2, B["pier"] / 2
        p = [[(x, top + 0.9 * noise3(np.array([[x * 0.9, z, q * 0.9]]), 3)[0] - 0.2, z + q) for x in np.linspace(-a, a, 12)] for q in np.linspace(-b, b, 8)]
        m.grid(p, colour="#9d9078", surf=DRYSTONE, rough=0.97, smooth=30)
        for i in range(34):
            s = rng.uniform(0.35, 0.95)
            chip(m, (s * rng.uniform(1, 1.6), s * 0.8, s), (rng.uniform(-a + 0.6, a - 0.6), top + rng.uniform(0.2, 0.9), z + rng.uniform(-b + 0.5, b - 0.5)), rot(*rng.uniform(-30, 30, 3)), 700 + i, FRESH, ROCK, 0.2)


def ring(m, z, a0, a1, seed=0):
    """The arch stones, standing a little proud on both faces."""
    rng = np.random.default_rng(seed)
    n = max(2, round((a1 - a0) * (R + 0.45) / 0.95))
    for i in range(n):
        a = a0 + (i + 0.5) * (a1 - a0) / n
        c, s = math.cos(a), math.sin(a)
        for x in (-1, 1):
            m.box((0.24, 1.05, (a1 - a0) / n * (R + 0.45) * 0.985), (x * (W / 2 + 0.01), SPRING + (R + 0.5) * s, z + (R + 0.5) * c), rot(x=math.degrees(math.atan2(c, s))), 0.035, colour=shades(rng, FRESH, 0.08), tint=weather, **CUT)


def arch(m, z):
    a = np.linspace(0, math.pi, 25)
    p = [[(x, SPRING + R * math.sin(q), z + R * math.cos(q)) for x in np.linspace(-W / 2, W / 2, 6)] for q in a]
    m.grid(p, colour=STONEWORK, tint=weather, **WALL)
    ring(m, z, 0.02, math.pi - 0.02, int(z) + 200)
    half = B["pitch"] / 2
    zs = sorted({*np.round(R * np.cos(a), 4), *np.linspace(-half, -R, 3), *np.linspace(R, half, 3)})
    for x in (-1, 1):
        p = [[(x * W / 2, lo + (D - lo) * t, z + q) for t in np.linspace(0, 1, 6)] for q in zs for lo in (soffit(q) if abs(q) < R else SPRING,)]
        m.grid(p, uv=upright(p), colour=STONEWORK, tint=weather, **WALL)


# ---- where it was blown


def torn(m, z, way, long, edge, seed):
    """Where the next arch was. The outer walls stand out in steps, the arch between them ends stone by stone, and what
    filled the space over it has run out. `edge` is how far the road goes, `long` how far the arch does."""
    rng = np.random.default_rng(seed)
    low = lambda d: soffit(R - np.clip(d, 0, R))
    # The upper side of the arch stones, and how far out they are at a height.
    over = lambda d: SPRING + math.sqrt(max(0.0, (R + 1.02) ** 2 - (R - d) ** 2))
    out = lambda y: R - math.sqrt(max(0.0, (R + 1.02) ** 2 - max(0.0, y - SPRING) ** 2))
    at = lambda x, y, d: (x, y, z + way * d)
    whole = edge - 0.35

    for s in (-1, 1):
        ds = np.linspace(0, whole, 7)
        p = [[at(s * W / 2, low(d) + (D - low(d)) * t, d) for t in np.linspace(0, 1, 7)] for d in ds]
        m.grid(p, uv=upright(p), colour=STONEWORK, tint=weather, **WALL)
        y, j, lean = D - 0.38, 0, rng.uniform(-0.25, 0.25)
        while y > over(whole) - 0.3:
            h = rng.uniform(0.33, 0.45)
            y -= h
            # It leans out toward the arch, because the lower stones had more to hold on to.
            t = (D - y) / (D - over(long))
            reach = edge + 0.15 + lean + (long - edge - 0.35) * t + (0.27 if j % 2 else -0.24) + rng.uniform(-0.17, 0.17)
            reach = min(reach, out(y) + 0.15)
            a = whole - 0.3
            while a < reach - 0.12:
                n = min(rng.uniform(0.42, 0.9), reach - a)
                if reach - a - n < 0.25:
                    n = reach - a
                last = a + n > reach - 0.01
                m.box((THICK, h - 0.014, n - 0.012), at(s * (W / 2 - THICK / 2), y + h / 2, a + n / 2), rot(y=rng.normal(0, 2.2 if last else 0.3), x=rng.normal(0, 1.6 if last else 0.2)), 0.035, colour=shades(rng, STONEWORK, 0.09), tint=weather, **RAW)
                a += n
            j += 1

    # The underside, then the stones of the arch, one row further out here than there.
    reach = lambda d: math.acos(1 - d / R)
    a1 = reach(long - 0.6)
    p = [[at(x, SPRING + R * math.sin(a), R - R * math.cos(a)) for x in np.linspace(-W / 2, W / 2, 6)] for a in np.linspace(0, a1, 9)]
    m.grid(p, colour=STONEWORK, tint=weather, **WALL)
    step = 0.56 / (R + 0.5)
    cols = 9
    for i in range(cols):
        side = i in (0, cols - 1)
        for k in range(int(rng.integers(2 if side else 1, 5 if side else 4))):
            a = a1 + (k + 0.5) * step
            hang = rng.normal(0, 2.0) if k > 1 else 0
            m.box((W / cols - 0.014, 1.0, 0.545), at(((i + 0.5) / cols - 0.5) * W, SPRING + (R + 0.5) * math.sin(a), R - (R + 0.5) * math.cos(a)), rot(x=-way * (90 - math.degrees(a)) + hang, z=hang * 0.6), 0.035, colour=shades(rng, FRESH if side else STONEWORK, 0.08), tint=weather, **RAW)
    mid = z + way * R
    ring(m, mid, *((math.pi - a1, math.pi - 0.02) if way > 0 else (0.02, a1)), seed)

    # What filled the space between: stones and earth, thrown in a hundred years ago.
    bottom, foot = long - 0.45, over(long - 0.45) - 0.15
    rows, columns = 15, 13
    face = []
    for t in np.linspace(0, 1, rows):
        row = []
        for x in np.linspace(-1, 1, columns):
            e = brink(x * (W / 2 - 0.35), edge, seed)
            d = e + (bottom - e) * t**1.4 - 0.35 * math.sin(t * math.pi) * (1 - x * x)
            y = D - 0.02 + (foot - D) * t
            wild = min(1, t * 8)
            q = np.array([[x * 5.3, t * 6.1, seed]])
            row.append(at(x * (W / 2 - 0.35), y + wild * 0.3 * (noise3(q * 1.7, seed + 2)[0] - 0.5), d + wild * 0.7 * (noise3(q, seed + 3)[0] - 0.5)))
        face.append(row)

    def soil(v):
        """Earth has run down over the stones below it."""
        run = smooth(3.4, 1.0, D - v[:, 1] + 1.6 * (noise3(v * [2.2, 0.35, 2.2], 11) - 0.5))
        k = (0.70 + 0.5 * noise3(v * 1.9, 9))[:, None]
        return k * (1 - 0.8 * run[:, None] * (1 - np.array([0.66, 0.54, 0.40])))

    face = np.array(face)
    m.grid(face, uv=np.dstack([face[:, :, 0] + 0.3 * face[:, :, 2], face[:, :, 1]]), colour="#b3a78f", surf=DRYSTONE, rough=0.98, smooth=24, scale=0.8, tint=soil)
    # On top of it the earth that the road lay on, with an edge that hangs over.
    rng2 = np.random.default_rng(seed + 90)
    crust = []
    deep = 0.75 + 0.75 * noise3(np.column_stack([np.linspace(0, 9, 25), np.full(25, seed), np.zeros(25)]), 12)
    for i, t in enumerate(np.linspace(0, 1, 10)):
        row = []
        for j, x in enumerate(np.linspace(-1, 1, 41)):
            e = brink(x * (W / 2 - 0.35), edge, seed)
            q = np.array([[x * 9, t * 2.2, seed]])
            lump = 0.30 * (noise3(q, 13)[0] - 0.5) + 0.24 * (noise3(q * [2.7, 2.7, 1], 15)[0] - 0.5)
            row.append(at(x * (W / 2 - 0.35), D + 0.01 - np.interp(j / 40, np.linspace(0, 1, 25), deep) * t, e + 0.02 - 0.45 * t**4 + lump * min(1, t * 6)))
        crust.append(row)
    m.grid(crust, colour="#75664f", surf=CONCRETE, rough=0.98, smooth=24, scale=1.6, tint=lambda v: 0.55 + 0.8 * noise3(v * 4.3, 14))
    for i in range(110):
        j, s = int(rng2.integers(1, 40)), rng2.uniform(0.05, 0.12) if i % 4 else rng2.uniform(0.12, 0.26)
        q = np.array(crust[int(rng2.integers(0, 9))][j])
        chip(m, (s * rng2.uniform(1.0, 1.5), s * rng2.uniform(0.6, 0.9), s), q + rng2.normal(0, 0.03, 3), rot(rng2.normal(0, 24), rng2.uniform(0, 360), rng2.normal(0, 24)), seed * 100 + 300 + i, "#a89a84", ROCK, 0.2)
    for i in range(90):
        r, c = rng.integers(1, rows - 1), rng.integers(0, columns)
        s = rng.uniform(0.16, 0.5) * (0.7 + 0.5 * r / rows)
        chip(m, (s * rng.uniform(1.0, 1.6), s * rng.uniform(0.6, 0.9), s), np.array(face[r][c]) + rng.normal(0, 0.12, 3) + vec(0, 0, way * s * 0.12), rot(rng.normal(0, 24), rng.uniform(0, 360), rng.normal(0, 24)), seed * 100 + i, (STONEWORK, FRESH)[int(rng.integers(2))], ROCK, 0.2, tint=soil)


def brink(x, edge, seed):
    """How far out the road ends at x."""
    q = np.column_stack([np.atleast_1d(x) * 0.9, np.full(np.size(x), seed * 1.7), np.zeros(np.size(x))])
    fine = np.column_stack([np.atleast_1d(x) * 2.9, np.full(np.size(x), seed * 0.7), np.zeros(np.size(x))])
    out = edge + 0.95 * (noise3(q, seed) - 0.5) + 0.4 * (noise3(fine, seed + 1) - 0.5)
    return out if np.ndim(x) else float(out[0])


def road(m):
    """The surface of the road, which the game draws as it draws the ground (src/view/deck.ts). Red says how broken it is."""
    was = m.at
    m.node("road")
    camber = lambda x: D + 0.055 - 0.035 * (np.asarray(x) / 3.4) ** 2
    look = {"surf": PAINT, "rough": 1}
    xs = np.array([-3.5, -3.0, -2.3, -1.5, -0.75, 0, 0.75, 1.5, 2.3, 3.0, 3.5])
    post = np.array([B["post"]["x"] - 3, B["post"]["z"] - 3])

    def broken(v):
        gap = np.maximum(0, np.where(v[:, 2] > 0, v[:, 2] - B["floors"][1]["from"], B["floors"][0]["to"] - v[:, 2]))
        here = np.maximum(smooth(2.6, 0.2, gap), 0.75 * smooth(6.5, 3.0, np.hypot(v[:, 0] - post[0], (v[:, 2] - post[1]) * 0.7)))
        return np.column_stack([np.clip(here, 0, 1), np.zeros(len(v)), np.zeros(len(v))])

    for b, stub in zip(sorted(B["bends"], key=lambda b: b["z"]), sorted(B["stubs"], key=lambda s: s["z"])):
        s = 1 if b["x"] > 0 else -1
        edge = abs(stub["z"] - (B["floors"][1]["from"] if s > 0 else B["floors"][0]["to"]))
        # From the brink to where it begins to turn, close together where it crumbles.
        ends = stub["z"] + stub["way"] * brink(xs, edge + 0.12, 5 if s < 0 else 6)
        back = [0, 0.18, 0.5, 1.0, 1.8, 3.0]
        first = stub["z"] + stub["way"] * edge + s * 4.5
        p = [[(x, camber(x) - (0.10, 0.03, 0, 0, 0, 0)[i], e + s * q) for x, e in zip(xs, ends)] for i, q in enumerate(back)]
        p += [[(x, camber(x), z) for x in xs] for z in cuts([first, b["z"]], 2.0)[::s]]
        m.grid(p, colour=(1, 1, 1), tint=broken, **look)
        # Round the bend it widens, until the land takes over.
        p = []
        for a in np.linspace(0, b["land"] + 18, 15):
            q = math.radians(a)
            inner, outer = b["radius"] - 3.5, min((b["radius"] + 3.5) / math.cos(q), b["radius"] + 7)
            sink = 0.5 * smooth(b["land"] - 4, b["land"] + 20, a)
            p.append([(b["x"] - s * r * math.cos(q), D + 0.045 - sink, b["z"] + s * r * math.sin(q)) for r in np.linspace(inner, outer, 9)])
        m.grid(p, colour=(1, 1, 1), tint=broken, **look)
    m.at = was


def tufts(m, places, seed, tall=0.3):
    """Grass that has found a crack: a few blades at each place, both sides drawn."""
    rng = np.random.default_rng(seed)
    v, n, f, c = [], [], [], []
    for x, y, z in places:
        size, hue = tall * rng.uniform(0.5, 1.25), rng.random()
        base = hexc("#8f8650") * (1 - hue) + hexc("#6f7a3a") * hue
        for _ in range(int(rng.integers(5, 10))):
            a, lean = rng.uniform(0, 2 * math.pi), rng.uniform(0.15, 0.75)
            way = vec(math.cos(a), 0, math.sin(a))
            wide = vec(-way[2], 0, way[0]) * rng.uniform(0.007, 0.013)
            foot = vec(x, y - 0.02, z) + way * rng.uniform(0, 0.06)
            h = size * rng.uniform(0.6, 1.1)
            tip = foot + way * h * lean + vec(0, h, 0)
            knee = foot + way * h * lean * 0.35 + vec(0, h * 0.6, 0)
            for side in (1, -1):
                i = len(v)
                v += [foot - wide, foot + wide, knee + wide * 0.7, knee - wide * 0.7, tip]
                n += [unit(vec(0, 0.8, 0) + np.cross(wide, vec(0, 1, 0)) / np.linalg.norm(wide) * 0.6 * side)] * 5
                f += [(i, i + 1, i + 2, i + 3), (i + 3, i + 2, i + 4)]
                c += [base * 0.55, base * 0.55, base * 0.95, base * 0.95, base * 1.25]
    m.add(np.array(v), f, n=np.array(n), colour=np.clip(np.array(c), 0, 1), surf=CLOTH, rough=0.95, flag="cloth", least=0.55)


def boulders(m, x, z, y, r, seed, count, big=1.6):
    """A heap of what came down."""
    rng = np.random.default_rng(seed)
    for i in range(count):
        a, d = rng.uniform(0, 2 * math.pi), r * rng.random() ** 0.6
        s = rng.uniform(0.4, big) * (1.2 - 0.6 * d / r)
        chip(m, (s * rng.uniform(1.0, 1.9), s, s * rng.uniform(0.8, 1.3)), (x + d * math.cos(a), y + (1 - d / r) * r * 0.22 + s * 0.1, z + d * math.sin(a)), rot(*rng.uniform(-45, 45, 3)), seed * 100 + i, (STONEWORK, FRESH)[int(rng.integers(2))], ROCK, 0.2, tint=weather)


def lumps(m):
    """Pieces that came down whole: a stretch of arch, and walls with their courses still on them."""
    for x, y, z, tilt, n, seed in ((-4.6, 63.6, 11.5, (24, 40, 62), 6, 81), (5.4, 64.6, -16.5, (-18, 200, 48), 5, 82)):
        rng = np.random.default_rng(seed)
        with m.put(x, y, z, r=rot(*tilt)):
            for i in range(n):
                a = math.pi / 2 + (i - (n - 1) / 2) * 0.078
                for q in range(3):
                    if i in (0, n - 1) and rng.random() < 0.4:
                        continue
                    m.box((0.93, 1.05, 0.93), ((q - 1) * 0.95, (R + 0.5) * (math.sin(a) - 1), (R + 0.5) * math.cos(a)), rot(x=90 - math.degrees(a)), 0.04, colour=shades(rng, FRESH, 0.08), tint=weather, **CUT)
    for i, (x, y, z, size, tilt) in enumerate((((3.2, 62.6, 8.4, (3.4, 2.2, 1.1), (62, 30, 8))), ((-5.4, 65.3, -19.5, (2.6, 2.9, 1.2), (-38, 80, 14))), ((1.2, 61.8, -6.3, (2.9, 1.9, 1.2), (71, -35, 5))), ((-7.2, 66.4, 21.5, (2.3, 1.8, 0.9), (28, 120, 0))))):
        chip(m, size, (x, y, z), rot(*tilt), 860 + i, STONEWORK, SQUARED, 0.16, tint=weather)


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


def bracket(m, z, i):
    """An iron arm strapped to the wall, which carried the telegraph across: four bells of china, and no wire on them."""
    b, iron = B["brackets"], {"colour": "#5d4a3c", "surf": WORN, "rough": 0.75, "metal": 0.6}
    rng = np.random.default_rng(90 + i)
    # Those next to the gap one gets to see from close by.
    close = i == 0
    top, neck = 1.16, 1.10 + b["up"]
    with m.put(b["side"] * OFF, D, z, rng.uniform(-2, 2)):
        m.box((0.69, 0.014, 0.075), (0, top + 0.007, 0), None, 0.003 if close else 0, **iron)
        for s in (-1, 1):
            m.box((0.014, 0.40, 0.075), (s * 0.335, top - 0.186, 0), None, 0.003 if close else 0, **iron)
            if close:
                for y in (top - 0.12, top - 0.32):
                    m.lathe([(0.017, 0), (0.017, 0.012), (0, 0.014)], (s * 0.342, y, 0), rot(z=-90 * s), 6, **iron)
        m.tube([(0, top, 0), (0, neck - 0.15, 0)], 0.026, 8 if close else 5, caps=False, **iron)
        m.box((1.02, 0.048, 0.044), (0, neck - 0.185, 0), None, 0.004 if close else 0, **iron)
        for s in (-1, 1):
            m.tube([(0, top + 0.10, 0), (s * 0.36, neck - 0.20, 0)], 0.011, 5 if close else 3, caps=False, **iron)
        for x in b["pins"]:
            # The one next to the road is the one that somebody ties a wire to.
            whole = x == max(b["pins"]) or rng.random() < 0.62
            insulator(m, (-b["side"] * x, neck, 0), 12 if close else 6, whole, few=not close)


def build():
    m = Model().node("bridge")
    for i, p in enumerate(B["piers"]):
        pier(m, p["z"], p["base"], p.get("top"), i)
    for z in B["arches"]:
        arch(m, z)
    near, far = B["floors"][0]["to"], B["floors"][1]["from"]
    for s, edge, seed in ((B["stubs"][0], near, 5), (B["stubs"][1], far, 6)):
        torn(m, s["z"], s["way"], s["long"], abs(s["z"] - edge), seed)
        # The blocks above the pier next to the gap, where only one arch leans on them now.
        z0, z1 = sorted((s["z"], s["z"] - s["way"] * B["pier"]))
        for x in (-1, 1):
            p = [[(x * W / 2, y, z) for z in (z0, (z0 + z1) / 2, z1)] for y in np.linspace(SPRING, D, 8)]
            m.grid(p, uv=upright(p), colour=STONEWORK, tint=weather, **WALL)

    # Where it meets the rock. The road turns there, and the wall on the inside of the bend turns with it.
    turns = {}
    for e, b in zip(B["ends"], B["bends"]):
        s = 1 if b["x"] > 0 else -1
        turns[s] = b
        start, last = (e["from"], e["to"]) if s > 0 else (e["to"], e["from"])
        for points in ([(-s * W / 2, start), (-s * W / 2, last)], [(s * W / 2, start), (s * W / 2, b["z"]), *bend(b, b["radius"] - W / 2, 0, b["to"] + 6)[1:]]):
            line = Line(points, 2.0)
            p, uv = line.face(0, e["base"], D, 9)
            m.grid(p, uv=uv, colour=STONEWORK, tint=weather, **WALL)
        # Walked so that the open air is to the right.
        gap = s * (abs(far if s > 0 else near) + 0.6)
        inside = [(s * W / 2, gap), (s * W / 2, b["z"]), *bend(b, b["radius"] - W / 2, 0, b["to"] + 4)[1:]]
        cornice(m, inside[::-1], 21 + s)
        cornice(m, [(-s * W / 2, gap), (-s * W / 2, last)], 24 + s)
    for i, p in enumerate(B["parapets"]):
        side, a, b = p["side"], p["from"], p["to"]
        points, ends = [(side * OFF, a), (side * OFF, b)], [0, 0]
        if a < -95:
            ends[0] = 2
        if b > 85:
            ends[1] = 2
        t = turns[side]
        if t["z"] in (a, b):
            points = [(side * OFF, a if t["z"] == b else b), *bend(t, t["radius"] - OFF, 0, t["to"])]
            ends = [0, 2]
        parapet(m, points, 60 + i, ends)
    for bank in ("far", "hers"):
        for i, z in enumerate(B["brackets"][bank]):
            bracket(m, z, i)
    # Where it was knocked down, stones lie about.
    for x0, x1, z0, z1, seed, count, big in ((-3.6, -1.9, -67.6, -63.0, 71, 9, 0.5), (-3.6, -2.0, 43.4, 46.6, 72, 8, 0.5), (2.2, 3.6, 62.2, 66.0, 73, 9, 0.5), (-3.65, -3.2, -34, -23.2, 74, 13, 0.42), (3.3, 3.65, 24.2, 31.4, 75, 9, 0.45), (-3.65, -3.2, 24.4, 31.4, 76, 10, 0.45), (-3.2, 3.2, 24.0, 25.6, 77, 7, 0.4), (-3.0, 1.0, -24.4, -22.9, 78, 7, 0.4)):
        fallen(m, x0, x1, z0, z1, seed, count, big)

    for x, z, y, r, n, big in ((1.5, -21, 66.2, 7.0, 44, 2.0), (-2.0, 20.5, 65.8, 6.0, 38, 1.8), (2.5, -7.5, 62.2, 4.6, 22, 1.7), (-3.0, 7.0, 61.8, 4.6, 22, 1.7), (0.0, -14.5, 65.0, 4.5, 20, 1.5)):
        boulders(m, x, z, y, r, int(abs(z) * 3), n, big)
    lumps(m)
    # The last lorry to try it, and what the army left to stop the next one.
    with m.put(1.1, D + 0.04, -36.5, 176):
        truck(m, "#6b4634", seed=31)
    rng = np.random.default_rng(12)
    for z in (-60, 48):
        for i in range(3):
            m.box((1.7, 0.85, 0.6), (-2.45 + i * 1.9, D + 0.44, z + rng.uniform(-0.3, 0.3)), rot(y=rng.uniform(-14, 14)), 0.05, colour="#b5b1a6", surf=CONCRETE, rough=0.95)
        with m.put(-0.3, D + 0.02, z + 1.6, 4):
            for s in (-1, 1):
                m.box((0.1, 1.1, 0.1), (s * 1.9, 0.55, 0), None, 0, colour="#b9b2a0", surf=PLANKS)
            for i in range(9):
                m.box((0.46, 0.22, 0.04), (-1.84 + i * 0.46, 0.95, -0.07), None, 0, colour=("#b93424", "#e6e0d0")[i % 2], surf=WORN, rough=0.6)

    # Grass along the foot of the walls, on the brink and in the rubble under it.
    rng = np.random.default_rng(83)
    grown = []
    for p in B["parapets"]:
        n = int((p["to"] - p["from"]) / 1.7)
        grown += [(p["side"] * (OFF - 0.23 - abs(rng.normal(0, 0.10))), D + 0.02, rng.uniform(p["from"], p["to"])) for _ in range(n)]
    for edge, s, seed in ((near, -1, 5), (far, 1, 6)):
        z = B["stubs"][0 if s < 0 else 1]["z"]
        for _ in range(16):
            x = rng.uniform(-3.4, 3.4)
            grown.append((x, D + 0.01, z - s * (brink(x, abs(z - edge), seed) - rng.uniform(0.02, 0.4))))
    # And in the corner where no wheel goes, so that the meadow does not begin with a line.
    for b in B["bends"]:
        s = 1 if b["x"] > 0 else -1
        for _ in range(150):
            a, off = math.radians(rng.uniform(8, b["land"] + 6)), 3.1 + 3.6 * rng.random() ** 0.8
            r = b["radius"] + off
            x, z = b["x"] - s * r * math.cos(a), b["z"] + s * r * math.sin(a)
            if -s * x < W / 2 - 0.3 and s * z < abs(b["z"]) + 11:
                grown.append((x, D - 0.02 - 0.5 * smooth(b["land"] - 4, b["land"] + 20, math.degrees(a)), z))
    tufts(m, grown, 84)
    road(m)

    flag(m, picket(m), 2.5, 1.55)
    m.node("smoke-soup", (0.35, D + 0.85, B["post"]["z"] - 0.4))
    return m
