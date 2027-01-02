"""The south end of Sorrel: a mountain village that has been fought over twice, and Emil Wick's shop."""

import math

import bakery
import freight
import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 3.0
GROUND = -0.02

LAYOUT = layout("sorrel")
# The windows that are boarded up. "glazed" are those that get glass, one after the other in this order, "wood" those
# that stay as they are. Which of them have got theirs is up to the game: see `during` in solid.py.
BOARDS = layout("sorrel", "boards")
OFF, IN = 0, 1  # the count of those whose boards are off, and of those with glass in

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


def boarded(m, q):
    """Which of the boarded windows an opening is, as ("glazed", 12), or None."""
    p = here(m, ((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, 0))
    what = "wood" if p[1] > 2.8 else "glazed"
    for i, b in enumerate(BOARDS[what]):
        if math.hypot(b["x"] - p[0], b["z"] - p[2]) < 0.03:
            return what, i
    return None


# What they had: boards, crates that relief came in, doors off cupboards, a roof off a shed, sails off a cart.
COVERS = {"across": 0.34, "upright": 0.22, "crate": 0.13, "door": 0.11, "iron": 0.10, "cloth": 0.10}


def cover(m, x0, y0, x1, y1, seed, inside, kind=None, **k):
    """What somebody nailed over a window without glass. `inside` the opening and onto the frame, where shutters leave no
    room beside it."""
    rng = np.random.default_rng(seed)
    kind = rng.choice(list(COVERS), p=list(COVERS.values())) if kind is None else kind
    w, h, x, y = x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2
    z, over = (0.106, -0.007) if inside else (-0.013, 0.085)
    wide = w + 2 * over

    def board(size, at, along, tilt=0.0, colour="#9c8b66", much=0.17, **more):
        m.box(size, at, rot(z=tilt), 0.003, along=along, **{"colour": shades(rng, colour, much), "surf": PLANKS, "rough": 0.9, **k, **more})

    def across(low, colour, much=0.17, **more):
        """Boards on top of each other, with light between some of them."""
        a = y0 + 0.006
        while a < y1 - 0.03:
            b = min(low * rng.uniform(1, 1.8 if much > 0.1 else 1.05), y1 - a)
            b = y1 - a if y1 - a - b < 0.05 else b
            slit = (0.004, 0.011, 0.026)[rng.choice(3, p=(0.5, 0.3, 0.2))]
            out = 0 if inside else rng.uniform(-0.04, 0.04)
            board((wide + out, b - slit, 0.022), (x + out * rng.uniform(-0.5, 0.5), a + b / 2, z + rng.uniform(-0.003, 0.003)), 0, rng.uniform(-0.7, 0.7), colour, much, **more)
            a += b

    if kind == "across":
        across(0.105, ("#9c8b66", "#a8946a", "#8d7d5c")[int(rng.integers(3))])
        if rng.random() < 0.45:
            board((wide * 0.96, 0.095, 0.022), (x, y + rng.uniform(-0.2, 0.2), z - 0.024), 0, rng.choice([-1, 1]) * rng.uniform(7, 24), "#ab9769")
    elif kind == "upright":
        n = int(rng.integers(5, 8))
        for i in range(n):
            b = wide / n
            short = 0.0 if inside else rng.uniform(0, 0.05)
            slit = (0.004, 0.010, 0.022)[rng.choice(3, p=(0.5, 0.3, 0.2))]
            board((b - slit, h - 0.014 - short, 0.022), (x - wide / 2 + (i + 0.5) * b, y - short / 2, z + rng.uniform(-0.002, 0.002)), 1, rng.uniform(-0.4, 0.4))
        for s in (-1, 1):
            board((wide, 0.085, 0.024), (x, y + s * h * 0.29, z - 0.024), 0, rng.uniform(-2.5, 2.5), "#8d7d5c")
    elif kind == "crate":
        across(0.118, "#d3c69c", 0.07)
        turn = rng.choice([-90, 90, 168, 24]) + rng.uniform(-8, 8)
        hand(m, (x + rng.uniform(-0.06, 0.06), y + rng.uniform(-0.1, 0.1), z - 0.0155), rot(y=180) @ rot(z=turn), 0.56, "#c9692a", None, **k)
    elif kind == "door":
        paint = {"colour": shades(rng, ("#7d8b7e", "#8c6a52", "#a89c7c", "#71808a")[int(rng.integers(4))], 0.08), "surf": WORN, "rough": 0.62, **k}
        tall, rail, lift = h - 0.014, 0.085, z - 0.018
        m.box((wide, tall, 0.022), (x, y, z), None, 0.002, along=1, **paint)
        for s in (-1, 1):
            m.box((rail, tall, 0.014), (x + s * (wide - rail) / 2, y, lift), None, 0.004, along=1, **paint)
        for p in (-1, 0.12, 1):
            m.box((wide - 2 * rail, rail, 0.014), (x, y + p * (tall - rail) / 2, lift), None, 0.004, along=0, **paint)
        m.box((0.026, 0.060, 0.004), (x + wide / 2 - 0.035, y + 0.05, lift - 0.008), None, 0, colour="#8d7a45", surf=METAL, rough=0.4, metal=0.7, **k)
    elif kind == "iron":
        rust = lambda v: np.ones((len(v), 1)) * [1.0, 1.0, 1.0] * (1 - 0.45 * smooth(0.42, 0.66, noise3(v * 2.3, seed)))[:, None] * (1 - smooth(0.42, 0.66, noise3(v * 2.3, seed))[:, None] * [0.0, 0.25, 0.42])
        xs, ys = np.linspace(-wide / 2, wide / 2, 9), np.linspace(-h / 2 + 0.004, h / 2 - 0.004, 9)
        m.grid([[(x + u, y + v, z - 0.004 - 0.010 * noise3(np.array([[u * 3, v * 3, seed]]), 7)[0]) for u in xs] for v in ys], uv=[[(u, v) for u in xs] for v in ys], both=True, colour="#a39c90", surf=IRON, rough=0.62, metal=0.25, tint=rust, **k)
        for s in (-1, 1):
            board((wide, 0.07, 0.022), (x, y + s * h * 0.36, z - 0.026), 0, rng.uniform(-2, 2), "#8d7d5c")
    else:
        xs, ys = np.linspace(-wide / 2, wide / 2, 19), np.linspace(-h / 2 + 0.01, h / 2 - 0.01, 22)
        corners = [(s * wide / 2, t * h / 2) for s in (-1, 1) for t in (-1, 1)]
        skew, phase = rng.uniform(-0.45, 0.45), rng.uniform(0, 6)

        def out(u, v):
            """Pulled tight from the nails in its corners, slack between them, and with a belly."""
            inner = max(0.0, (1 - (2 * u / wide) ** 2) * (1 - (2 * v / h) ** 4))
            belly = 0.020 + 0.045 * noise3(np.array([[u * 2.6, v * 1.3, seed]]), 9)[0]
            pull = sum(math.sin(13 * math.atan2(abs(v - b), abs(u - a)) + phase + i) * math.exp(-math.hypot(u - a, v - b) / 0.34) for i, (a, b) in enumerate(corners))
            slack = math.sin(u * 31 + v * 31 * skew + phase + 2.2 * noise3(np.array([[u * 3, v * 2, seed + 5]]), 10)[0]) * smooth(-0.45, 0.45, v / h)
            return max(0.0, inner * belly + math.sqrt(inner) * (0.021 * pull + 0.010 * slack))

        def stains(p):
            """Rain has run down it for years."""
            run = smooth(0.50, 0.74, noise3(np.column_stack([p[:, 0] * 11, p[:, 1] * 1.3, p[:, 2] * 2 + seed]), 11))
            return grime(y0, y0 + 0.5, 0.3, 0.12, seed)(p) * (1 - 0.30 * run)[:, None]

        drab = ("#8f876a", "#a2967c", "#7f8266")[int(rng.integers(3))]
        canvas = {"both": True, "surf": CANVAS, "rough": 0.95, "flag": "cloth", "smooth": 80, "tint": stains, **k}
        m.grid([[(x + u, y + v, z - 0.006 - out(u, v)) for u in xs] for v in ys], uv=[[(u, v) for u in xs] for v in ys], colour=drab, **canvas)
        # There was a hole in it already.
        a, b, lean = rng.uniform(-0.2, 0.2) * w, rng.uniform(-0.25, 0.1) * h, math.radians(rng.uniform(-9, 9))
        turned = lambda u, v: (a + u * math.cos(lean) - v * math.sin(lean), b + u * math.sin(lean) + v * math.cos(lean))
        sewn = [[(*turned(u, v), u, v) for u in np.linspace(-0.12, 0.12, 5)] for v in np.linspace(-0.10, 0.10, 5)]
        m.grid([[(x + p, y + q, z - 0.011 - out(p, q)) for p, q, _, _ in row] for row in sewn], uv=[[(u, v) for _, _, u, v in row] for row in sewn], colour=("#6f6b55", "#8a7b5c", "#5f6350")[int(rng.integers(3))], **canvas)
        for s in (-1, 1):
            board((wide, 0.045, 0.018), (x, y + s * (h / 2 - 0.03), z - 0.022), 0, rng.uniform(-0.8, 0.8))
            board((0.045, h - 0.11, 0.018), (x + s * (wide / 2 - 0.024), y, z - 0.020), 1, rng.uniform(-0.6, 0.6))


def wooden(m, q, which, inside, home, deep=0.24):
    """A window that is boarded up, with what is behind the boards and the glass it will get."""
    what, i = which
    if what == "wood":
        m.add([(q[0], q[1], deep * 0.8), (q[0], q[3], deep * 0.8), (q[2], q[3], deep * 0.8), (q[2], q[1], deep * 0.8)], [(0, 1, 2, 3)], colour=DARK, surf=PAINT, rough=0.9)
        return cover(m, *q, 680 + i, inside)
    was = m.at
    m.node("windows")
    cover(m, *q, 600 + i, inside, during=(OFF, 0, i))
    # What has come off it leans beside it, until they are two windows further on.
    rng = np.random.default_rng(700 + i)
    side = -1 if q[0] + q[2] > 0.2 else 1
    x = (q[0] + q[2]) / 2 + side * ((q[2] - q[0]) / 2 + 0.17)
    for n in range(4):
        tall = rng.uniform(0.95, 1.2)
        at, turn = vec(x + rng.uniform(-0.11, 0.11), tall * 0.47, -0.27 - 0.03 * n), rot(x=rng.uniform(17, 21), z=rng.uniform(-9, 9))
        m.box((rng.uniform(0.09, 0.15), tall, 0.022), at, turn, 0, along=1, colour=shades(rng, ("#9c8b66", "#a8946a", "#8d7d5c")[n % 3], 0.15), surf=PLANKS, rough=0.9, during=(OFF, i + 1, i + 2))
    if i == 0:
        # Behind this one there is a real room.
        clear = {"colour": "#b9d0c4", "surf": PAINT, "rough": 0.05, "metal": 1.0, "flag": "glass", "shade": 0.1, "during": (IN, 1, 255)}
        x0, y0, x1, y1, z = *q, deep * 0.8
        m.add([(x0, y0, z), (x0, y1, z), (x1, y1, z), (x1, y0, z)], [(0, 1, 2, 3)], n=np.tile([0.0, 0, -1], (4, 1)), uv=[(0, 0), (0, 1), (1, 1), (1, 0)], **clear)
        with m.put((x0 + x1) / 2, y0 + (y1 - y0) * 0.42, z):
            for s in (-1, 1):
                freight.stroke(m, (-0.24 * s, -0.31), (0.24 * s, 0.31), 0.041, 578 + s, during=(IN, 1, 1))
        m.node("desk")
        desk(m, home)
    else:
        glazing(m, *q, deep * 0.8, home, BARE, during=(IN, 0, i))
        glazing(m, *q, deep * 0.8, home, NEW, during=(IN, i + 1, 255))
    m.node(was)


# The room behind the first of them, in the axes of its wall: x along that, y up, and z into the house. One comes in through
# the wall at x0. Tilda keeps the radio there: see "desk" in layout.json.
DESK = {"x0": 3.25, "x1": 6.24, "deep": 2.75, "floor": 0.53, "high": 2.82, "way": (0.95, 1.85, 2.45)}


def drawing(m, at, turn, what):
    """What a child of eleven has drawn with four crayons, on the back of a form."""
    r = rot(y=180) @ rot(z=turn)

    def flat(points, z, c, dx=0.0, dy=0.0):
        p = np.column_stack([np.asarray(points, dtype=np.float64) + [dx, dy], np.full(len(points), z)])
        m.add(p @ r.T + vec(*at), [tuple(range(len(p)))], colour=c, surf=PAINT, rough=0.9, n=np.tile(r @ vec(0, 0, 1), (len(p), 1)), least=0.45)

    def line(a, b, wide, z, c):
        a, b = np.array(a, dtype=np.float64), np.array(b, dtype=np.float64)
        o = np.array([-(b - a)[1], (b - a)[0]]) / np.hypot(*(b - a)) * wide / 2
        flat([a - o, b - o, b + o, a + o], z, c)

    blob = lambda rx, ry, n=14: [(rx * math.cos(t), ry * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n + 1)[:-1]]
    flat([(-0.18, -0.13), (0.18, -0.13), (0.18, 0.13), (-0.18, 0.13)], 0.003, "#e6dec8")
    if what == "heron":
        flat([(-0.17, -0.12), (0.17, -0.12), (0.17, -0.085), (0.05, -0.074), (-0.07, -0.088), (-0.17, -0.078)], 0.005, "#6f8a3c")
        flat(blob(0.030, 0.030), 0.005, "#e0a92c", 0.135, 0.088)
        for t in np.linspace(0, 2 * math.pi, 9)[:-1]:
            c, s = math.cos(t), math.sin(t)
            line((0.135 + c * 0.037, 0.088 + s * 0.037), (0.135 + c * 0.056, 0.088 + s * 0.056), 0.006, 0.005, "#e0a92c")
        line((0.02, 0.012), (0.145, 0.030), 0.020, 0.006, "#5f6a34")
        line((0.142, 0.010), (0.150, 0.064), 0.016, 0.006, "#5f6a34")
        flat(blob(0.088, 0.050), 0.007, "#68733a", -0.045, 0.004)
        # Somebody very large sits in it, and is happy.
        flat(blob(0.036, 0.034), 0.009, "#a9c6d2", -0.088, 0.012)
        flat(blob(0.020, 0.022), 0.011, "#dca884", -0.088, 0.010)
        line((-0.097, 0.003), (-0.079, 0.003), 0.004, 0.013, "#8a2f22")
        line((-0.045, 0.052), (-0.045, 0.076), 0.008, 0.006, "#2b2a26")
        line((-0.168, 0.071), (0.082, 0.082), 0.010, 0.007, "#2b2a26")
        for x in (-0.085, -0.010):
            line((x, -0.040), (x - 0.006, -0.066), 0.007, 0.006, "#2b2a26")
        line((-0.125, -0.068), (0.040, -0.064), 0.008, 0.007, "#2b2a26")
    else:
        # While there were boards on the real one, this was the window.
        flat([(-0.15, -0.11), (0.15, -0.11), (0.15, 0.11), (-0.15, 0.11)], 0.005, "#7a5530")
        flat([(-0.133, -0.093), (0.133, -0.093), (0.133, 0.093), (-0.133, 0.093)], 0.006, "#9fc3d6")
        flat([(-0.133, -0.02), (-0.085, 0.052), (-0.045, 0.004), (0.01, 0.066), (0.07, -0.004), (0.10, 0.028), (0.133, -0.01), (0.133, -0.05), (-0.133, -0.05)][::-1], 0.007, "#7f8f9c")
        flat([(-0.133, -0.093), (0.133, -0.093), (0.133, -0.036), (0.02, -0.050), (-0.133, -0.030)], 0.008, "#6f8a3c")
        flat([(-0.02, -0.093), (0.03, -0.093), (-0.01, -0.062), (0.035, -0.045), (0.018, -0.046), (-0.035, -0.064)], 0.009, "#4f86ad")
        flat(blob(0.021, 0.021), 0.007, "#e0a92c", -0.095, 0.064)
        line((0, -0.095), (0, 0.095), 0.014, 0.010, "#7a5530")
        line((-0.135, 0.018), (0.135, 0.018), 0.012, 0.010, "#7a5530")


def desk(m, home):
    """White walls over brown boards, as in every room of an old school, with a table for the radio and clocks that wait
    for Emil."""
    rng = np.random.default_rng(690)
    sheet = bakery.sheet
    x0, x1, z0, z1, y0, y1 = DESK["x0"], DESK["x1"], 0.24, DESK["deep"], DESK["floor"], DESK["high"]
    a, b, top = DESK["way"]
    rail = y0 + 0.96
    wood = {"surf": PLANKS, "rough": 0.8}
    lime = {"colour": "#dccfa9", "surf": CONCRETE, "rough": 0.95, "least": 0.52, "tint": lambda v: 0.88 + 0.2 * noise3(v * 2.1, 691)[:, None] * np.ones(3)}
    low = {"colour": "#8a6743", "surf": PLANKS, "rough": 0.72, "least": 0.4}
    sheet(m, (x0, y0, z1), (0, rail - y0, 0), (x1 - x0, 0, 0), **low)
    sheet(m, (x0, rail, z1), (0, y1 - rail, 0), (x1 - x0, 0, 0), 0.3, **lime)
    sheet(m, (x1, y0, z1), (0, rail - y0, 0), (0, 0, z0 - z1), **low)
    sheet(m, (x1, rail, z1), (0, y1 - rail, 0), (0, 0, z0 - z1), **lime)
    for p, q in ((z0, a), (b, z1)):
        sheet(m, (x0, y0, p), (0, rail - y0, 0), (0, 0, q - p), **low)
        sheet(m, (x0, rail, p), (0, y1 - rail, 0), (0, 0, q - p), **lime)
    sheet(m, (x0, top, a), (0, y1 - top, 0), (0, 0, b - a), **lime)
    m.box((x1 - x0, 0.05, 0.03), ((x0 + x1) / 2, rail, z1 - 0.012), None, 0.004, colour="#5f4630", **wood)
    m.box((0.03, 0.05, z1 - z0), (x1 - 0.012, rail, (z0 + z1) / 2), None, 0.004, along=2, colour="#5f4630", **wood)
    # The way in, out of a passage without a window.
    dim = {"surf": CONCRETE, "rough": 0.95}
    c = x0 - 0.9
    m.add([(c, y0, a), (c, top, a), (c, top, b), (c, y0, b)][::-1], [(0, 1, 2, 3)], colour="#3a3027", **dim)
    for z, back in ((a, False), (b, True)):
        m.add([(c, y0, z), (c, top, z), (x0, top, z), (x0, y0, z)][:: 1 if back else -1], [(0, 1, 2, 3)], colour="#54473a", **dim)
        m.box((0.16, top - y0 + 0.05, 0.08), (x0 - 0.01, (top + y0) / 2, z + (0.04 if back else -0.04)), None, 0.005, along=1, colour="#5f4630", **wood)
    m.add([(c, top, a), (x0, top, a), (x0, top, b), (c, top, b)], [(0, 1, 2, 3)], colour="#3a3027", **dim)
    m.box((0.16, 0.09, b - a + 0.2), (x0 - 0.01, top + 0.03, (a + b) / 2), None, 0.005, along=2, colour="#5f4630", **wood)
    sheet(m, (c, y0, z1), (x1 - c, 0, 0), (0, 0, z0 - z1), 0.5, colour="#8a6d49", surf=PLANKS, rough=0.7, least=0.2)
    sheet(m, (x0, y1, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0), colour="#b9a680", surf=PLANKS, rough=1.0, least=0.5)
    for x in (x0 + 0.55, x0 + 1.5, x0 + 2.45):
        m.box((0.13, 0.14, z1 - z0), (x, y1 - 0.07, (z0 + z1) / 2), None, 0.008, along=2, colour="#7d6142", surf=PLANKS, rough=1.0, least=0.5)
    # The table, and on it the radio, which has the best place.
    high = y0 + 0.74
    m.box((1.62, 0.036, 0.66), (5.36, high - 0.018, 2.38), None, 0.006, along=0, colour="#a3794c", **wood)
    m.box((1.46, 0.10, 0.03), (5.36, high - 0.09, 2.10), None, 0.004, along=0, colour="#8d6740", **wood)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box((0.055, 0.70, 0.055), (5.36 + sx * 0.72, y0 + 0.35, 2.38 + sz * 0.26), None, 0.006, along=1, colour="#8d6740", **wood)
    with m.put(5.76, high, 2.42, 5):
        freight.radio(m)
    with m.put(4.98, high, 2.34, -14):
        for i, colour in enumerate(("#6d7f57", "#a5563c", "#4c6b7f")):
            m.box((0.235 - 0.01 * i, 0.016, 0.17), (0.006 * i, 0.008 + 0.017 * i, 0.004 * i), rot(y=(0, 9, -5)[i]), 0.002, colour=colour, surf=PAINT, rough=0.8)
    m.lathe([(0, 0), (0.034, 0), (0.037, 0.01), (0.037, 0.085), (0.031, 0.10), (0.031, 0.092), (0, 0.02)], (5.36, high, 2.44), None, 12, colour="#8fa69b", surf=PAINT, rough=0.15)
    for i, colour in enumerate(("#c2483a", "#3f6f9c", "#e0a92c", "#4f7a3c", "#33312c")):
        t = i * 1.26
        m.tube([(5.36 + 0.010 * math.cos(t), high + 0.012, 2.44 + 0.010 * math.sin(t)), (5.36 + 0.040 * math.cos(t), high + 0.155 + 0.012 * (i % 3), 2.44 + 0.040 * math.sin(t))], 0.0045, 6, colour=colour, surf=PAINT, rough=0.6)
    # A chair with a cushion, pushed back in a hurry.
    with m.put(5.30, y0, 1.66, 158):
        for sx in (-1, 1):
            m.box((0.036, 0.44, 0.036), (sx * 0.175, 0.22, -0.17), None, 0.004, along=1, colour="#7d5c39", **wood)
            m.box((0.036, 0.88, 0.036), (sx * 0.175, 0.44, 0.18), rot(x=3), 0.004, along=1, colour="#7d5c39", **wood)
        m.box((0.41, 0.028, 0.39), (0, 0.45, 0), None, 0.006, colour="#8d6740", **wood)
        m.box((0.35, 0.05, 0.33), (0, 0.487, -0.005), None, 0.022, colour="#a34a35", surf=CLOTH, rough=0.95)
        for y in (0.63, 0.76, 0.86):
            m.box((0.33, 0.055, 0.018), (0, y, 0.195), rot(x=3), 0.004, along=0, colour="#8d6740", **wood)
    # They all go, and no two of them agree.
    for x, y, size, time, colour in ((5.84, 2.30, 0.36, (10, 9), "#3f5a6b"), (5.02, 2.36, 0.42, (4, 40), "#2f4a3c"), (4.55, 2.06, 0.30, (1, 52), "#8c4a38")):
        clock(m, (x, y, z1 - 0.004), rot(y=180), size, time, rim=colour)
    # Below the bar of the window, or nobody outside would ever see them.
    drawing(m, (5.66, 1.745, z1 - 0.004), 4, "heron")
    drawing(m, (5.10, 1.70, z1 - 0.004), -3, "window")
    for x, y in ((5.66, 1.868), (5.10, 1.823)):
        m.ball(0.007, (x, y, z1 - 0.012), None, 4, 6, colour="#c2301c", surf=PAINT, rough=0.4)
    # Curtains that have waited behind the boards all those years.
    faded = {"both": True, "colour": "#c6a95c", "surf": CLOTH, "rough": 0.95, "smooth": 80, "least": 0.3}
    for s in (-1, 1):
        edge = 5.414 + s * 0.60
        rows = []
        for y in np.linspace(0.90, 2.52, 9):
            # Tied back at the height of somebody's elbow.
            tie = math.exp(-(((y - 1.42) / 0.20) ** 2))
            wide = (0.20 + 0.06 * float(smooth(1.5, 2.5, y))) * (1 - 0.55 * tie)
            rows.append([(edge - s * wide * t, y, 0.31 + 0.020 * (1 - 0.5 * tie) * math.sin(t * 19 + s)) for t in np.linspace(0, 1, 15)])
        m.grid(rows, uv=[[(t * 0.5, y) for t in np.linspace(0, 1, 15)] for y in np.linspace(0.90, 2.52, 9)], tint=lambda v: 0.82 + 0.32 * noise3(v * 6, 692 + s), **faded)
    m.tube([(4.70, 2.535, 0.31), (6.13, 2.535, 0.31)], 0.011, 7, colour="#5f4630", surf=PLANKS, rough=0.7)
    m.box((1.24, 0.035, 0.17), (5.414, 0.945, 0.315), None, 0.006, along=0, colour="#a3794c", **wood)
    # The lamp over the table.
    at = vec(5.60, 2.45, 1.72)
    m.tube([at + vec(0, 0.20, 0), (at[0], y1, at[2])], 0.005, 5, colour="#33312c", surf=METAL, metal=0.6, rough=0.5)
    m.lathe([(0.165, 0.045), (0.160, 0.055), (0.060, 0.125), (0.030, 0.20), (0, 0.205)], at, None, 18, colour="#e2ddcd", surf=PAINT, rough=0.35)
    m.lathe([(0.156, 0.045), (0.055, 0.118), (0.0, 0.122)][::-1], at, None, 18, colour="#efe9d8", surf=PAINT, rough=0.35)
    m.lathe([(0, -0.055), (0.050, -0.045), (0.062, -0.010), (0.050, 0.020), (0.022, 0.030)], at, None, 14, colour="#8a6a35", surf=METAL, metal=0.7, rough=0.35)
    m.lathe([(0.020, 0.030), (0.030, 0.060), (0.018, 0.115)], at, None, 12, colour="#ffe2b0", surf=PAINT, rough=0.1)
    m.lamp(at + vec(0, 0.06, 0), name="lamp-desk", colour="#ffb765", bright=2.3, reach=4.6, glow=0.34, home=home)


def planks(m, x, z):
    """What was nailed over the windows, now that it is not needed there. Oleg bakes with it."""
    rng = np.random.default_rng(693)
    was = m.at
    m.node("windows")
    for k in range(12):
        for i in range(3):
            long = rng.uniform(0.95, 1.18)
            m.box((long, 0.024, rng.uniform(0.09, 0.13)), (x + rng.uniform(-0.05, 0.05), 0.045 + k * 0.027, z + (i - 1) * 0.135 - 0.02), rot(y=rng.uniform(-2.5, 2.5)), 0, along=0, colour=shades(rng, ("#9c8b66", "#a8946a", "#8d7d5c", "#d3c69c")[int(rng.integers(4))], 0.16), surf=PLANKS, rough=0.9, during=(OFF, 3 + 6 * k, 255))
    for s in (-1, 1):
        m.box((0.07, 0.032, 0.44), (x + s * 0.36, 0.016, z - 0.02), None, 0, along=2, colour=OLDWOOD, surf=PLANKS, rough=0.9, during=(OFF, 3, 255))
    m.node(was)


def attic(m, x, y, w, h, frame, home):
    """A small window set on the wall and not into it."""
    glazing(m, x - w / 2, y - h / 2, x + w / 2, y + h / 2, -0.015, home)
    for s in (-1, 1):
        m.box((0.08, h + 0.14, 0.06), (x + s * w / 2, y, -0.03), None, 0, colour=frame, surf=PAINT)
        m.box((w, 0.08, 0.06), (x, y + s * h / 2, -0.03), None, 0, colour=frame, surf=PAINT)
    m.box((0.04, h, 0.04), (x, y, -0.03), None, 0, colour=frame, surf=PAINT)


# Whose front door is on which house, by its seed. The names are those of the spots in layout.json.
LIVES = {1: "oleg-in", 2: "yara-in", 5: "hedda-in"}
# And whose house has a bakery in it, behind the long wall on its left.
BAKES = 1


def house(m, w, h, l, seed, timber=False):
    """A gabled house, front to -z. `timber` gives it a wooden upper floor with a balcony."""
    rng = np.random.default_rng(seed * 7 + 1)
    colour, tile, paint = WALLS[seed % len(WALLS)], ROOFS[(seed * 5 + 1) % len(ROOFS)], SHUTTERS[(seed * 3) % len(SHUTTERS)]
    rise = w * 0.42
    top = h - rise
    split = 2.75
    frame = "#d9d2c0" if seed % 3 else "#8a7a62"
    burnt = seed in (3, 8, 13)
    # Who is up late, by house and then by room. Nobody lives in the burnt ones.
    late_rng = np.random.default_rng(seed * 31 + 5)
    late = late_rng.random()
    panes = []

    def home(x, y, z):
        if burnt:
            return None
        n = 0.04 + 0.92 * (0.55 * late + 0.45 * late_rng.random())
        panes.append((n, here(m, (x, y, z - 0.8))))
        return n

    spare = np.random.default_rng(seed * 31 + 6)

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
                # On top of the stone base, and high enough for a grown man in a hat.
                entry = (x - 0.55, 0.48, x + 0.55, 2.55)
                low[i] = entry
            baking = seed == BAKES and turn == -90
            if baking:
                low[1] = bakery.HOLE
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
                if baking and q == bakery.HOLE:
                    bakery.room(m)
                    bakery.hatch(m)
                    bakery.logs(m, -4.95, -2.55, 0.86, -0.38, 269)
                    planks(m, 2.15, -0.38)
                    continue
                if q == entry:
                    with m.put(0, q[1], 0):
                        door(m, q[0], q[2], q[3] - q[1], shades(rng, paint, 0.1) if s != "gone" else "#2a231c", rng, sill=q[1], name=LIVES.get(seed))
                    continue
                with m.put(0, 0, -0.22 if timber and q[1] > split else 0):
                    n = home((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, 0) if s == "whole" else None
                    which = boarded(m, q)
                    if n is None and not burnt:
                        s, n = "whole", 0.04 + 0.92 * (0.55 * late + 0.45 * spare.random())
                    # Some of the shutters went into the stove in the first winter.
                    shut = None if which and spare.random() < 0.35 else paint
                    window(m, *q, frame, shut, "open" if which else s, rng, sill=PLANKS if timber and q[1] > split else STONE, home=n)
                    if which:
                        wooden(m, q, which, shut is not None, n)
            if gable:
                with m.put(0, 0, -0.22 if timber else 0):
                    spot = (0, top + rise * 0.42, 0)
                    up = home(*spot)
                    if seed == 5 and end == "front":
                        # Hedda's own window keeps its own hours.
                        panes.pop()
                        was, up = m.at, 0.5
                        m.node("window-hedda", here(m, spot))
                        m.lamp((0, spot[1], -0.8), name="lamp-hedda", colour="#ffa54f", bright=1.6, reach=12, glow=1.4, home=up)
                    attic(m, *spot[:2], 0.62, 0.72, frame, up)
                    if up == 0.5:
                        m.node(was)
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
    if seed == BAKES:
        bakery.stack(m, h, rise / (w / 2))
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
    # The window that is lit the longest throws some of its light outside.
    if panes:
        n, spot = min(panes, key=lambda p: p[0])
        m.lamp(m.frame[0].T @ (spot - m.frame[1]), colour="#ffa54f", bright=1.3, reach=10, glow=1.1, home=n)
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


def clock(m, at, r, size, time=(7, 50), face="#ece7d8", ink="#24221d", rim="#8c4a38", old=0.0):
    """A clock face painted flat on something. Lies in the x-y plane of r, facing its +z, twelve towards +y."""
    out = r @ vec(0, 0, 1)

    def flat(points, z, c, **k):
        p = np.column_stack([np.asarray(points) * size, np.full(len(points), z)])
        worn = {"tint": lambda v: 1 - old * smooth(0.45, 0.75, noise3(v * 1.6, 8))} if old else {}
        m.add(p @ r.T + vec(*at), [tuple(range(len(p)))], colour=c, surf=PAINT, rough=0.75, n=np.tile(out, (len(p), 1)), **worn, **k)

    ring = lambda q: [(q * math.cos(a), q * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 41)[:-1]]
    flat(ring(0.5), 0.002, rim)
    flat(ring(0.455), 0.006, face)
    for i in range(12):
        a = -i * math.pi / 6
        s, c = math.sin(a), math.cos(a)
        long, wide = (0.10, 0.020) if i % 3 == 0 else (0.055, 0.011)
        flat([(-s * q + c * e, c * q + s * e) for q, e in ((0.43 - long, -wide), (0.43 - long, wide), (0.43, wide), (0.43, -wide))], 0.009, ink)
    hour, minute = time
    for turn, long, wide in (((hour % 12 + minute / 60) * 30, 0.23, 0.020), (minute * 6, 0.36, 0.013)):
        a = -math.radians(turn)
        s, c = math.sin(a), math.cos(a)
        flat([(-s * q + c * e, c * q + s * e) for q, e in ((-0.06, -wide), (-0.06, wide), (long, wide * 0.6), (long, -wide * 0.6))], 0.012, ink)


def shop(m, w, h, l):
    """The old school. Its long side, towards -x, faces the landing field. Emil mends clocks in it, and says so."""
    rng = np.random.default_rng(77)
    up = np.random.default_rng(78)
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
                entry = (x - 0.95, 0.5, x + 0.95, 2.62)
                holes[2:4] = [entry]
            wall(m, wide, top, holes, rise if end == "gable" else 0, colour="#e3d5b4", surf=PLASTER, rough=0.95, tint=stains(m, top, (), 5))
            for q in holes:
                if q == entry:
                    with m.put(0, q[1], 0):
                        door(m, q[0], q[2], q[3] - q[1], "#7d3f2c", rng, sill=q[1], name="shop-in")
                    continue
                n, which = 0.02 + 0.5 * up.random(), boarded(m, q)
                rng.random()
                shut = "#5a7486" if end == "gable" and not which else None
                # One pane does for the whole of the first one, and nothing is in the way of whoever looks out of it.
                window(m, *q, "#6f6a4f", shut, "open" if which else "whole", rng, home=n, bars=which != ("glazed", 0))
                if which:
                    wooden(m, q, which, False, n)
            for _ in range(3):
                x, y = rng.uniform(-wide / 2 + 0.6, wide / 2 - 0.6), rng.uniform(0.5, top - 0.4)
                if not any(q[0] - 0.5 < x < q[2] + 0.5 and q[1] - 0.5 < y < q[3] + 0.5 for q in holes):
                    scar(m, x, y, rng.uniform(0.2, 0.45), rng)
            if entry:
                # Porch, lamp, and a clock on a bracket that can be read from down the street.
                x = (entry[0] + entry[2]) / 2
                for s in (-1, 1):
                    m.box((0.12, 2.5, 0.12), (x + s * 1.35, 1.25, -1.5), None, 0.01, colour="#7b6a52", surf=PLANKS, rough=0.9)
                m.box((3.2, 0.06, 2.0), (x, 2.72, -0.9), rot(x=9), 0, along=2, colour="#b59a86", surf=IRON, rough=0.6, metal=0.3)
                m.lathe([(0.08, 0), (0.09, 0.06), (0.04, 0.12), (0, 0.13)], (x, 2.45, -0.5), None, 10, colour="#ffd9a0", surf=PAINT, flag="glow")
                m.lamp((x, 2.5, -0.5), name="lamp-porch", colour="#ffb765", bright=3.2, reach=13, glow=0.7, lift=-0.14)
                q = (x - 2.3, 2.95, -0.78)
                m.tube([(q[0], q[1] + 0.52, 0), (q[0], q[1] + 0.60, -0.42), (q[0], q[1] + 0.52, -0.80)], 0.022, 7, colour="#2f302d", surf=METAL, metal=0.6, rough=0.5)
                m.lathe([(0.36, -0.10), (0.43, -0.09), (0.46, 0), (0.43, 0.09), (0.36, 0.10)], q, rot(z=90), 26, colour="#2f4a3c", surf=PAINT, rough=0.45)
                for s in (-1, 1):
                    clock(m, (q[0] + s * 0.10, q[1], q[2]), rot(y=90 * s), 0.78, (4, 25), rim="#2f4a3c")
                # Between the windows, where there is room for them.
                clock(m, (x + 4.33, top - 0.93, -0.02), rot(y=180), 0.62, (9, 10))
                clock(m, (x + 2.06, top - 1.22, -0.02), rot(y=180), 0.44, (1, 35), rim="#3f5a6b")
    spot = roof(m, w, l, top, rise, 0.6, 0.45, 0.05, SLATE, "#a98d7c", 3)
    # A clock face painted across the slope that faces the river. It is how his customers found him.
    slope = math.degrees(math.atan(rise / (w / 2)))
    x, y = spot(0.5, 0)
    clock(m, (-x - 0.05, y + 0.125, 0.4), rot(z=slope) @ rot(x=-90) @ rot(z=-90), 4.6, (10, 10), old=0.35)
    c = chimney(m, 1.2, l * 0.3, top + rise * 0.4, h + 0.8, seed=3)
    return c


def arch(m, w, h, z, colour, dark="#15140f", n=9, frame="#c4b79c"):
    """A tall round-headed opening set on a wall that faces -z."""
    r = w / 2
    p = [(-r, 0), (r, 0)] + [(r * math.cos(a), h - r + r * math.sin(a)) for a in np.linspace(0, math.pi, n)]
    if dark:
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


def tower_top():
    """Height of the ledge under the tower's roof."""
    return next(t["size"][1] for t in LAYOUT["things"] if t["what"] == "tower") - 4.6


# Between the two leaves of the tower's door, in the wall it is in: a grown man in a hat fits through.
ENTRY = (-0.76, 0.48, 0.76, 2.62)


def tower(m, w, h, l):
    """The clock stopped at ten to eight, four years ago."""
    stone = "#c2b49a"
    body = h - 4.6
    tint = grime(0, 2.5, 0.25, 0.16, 9)
    for turn in (0, 90, 180, -90):
        a = math.radians(turn)
        d = w / 2
        with m.put(d * math.sin(a), 0, -d * math.cos(a), turn):
            wall(m, w, body, [ENTRY] if turn == 0 else [], step=1.4, colour=stone, surf=STONE, rough=0.95, tint=stains(m, body, [(0.6, body - 3.4, 0)] if turn == 90 else (), 14))
            for y, hh in ((4.1 if turn == 0 else 3.2, 1.5), (7.0, 1.5)):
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
                m.lathe([(0.05, 0.07), (0.05, 0.12), (0, 0.125)], (0, 0, 0), rot(x=-90), 10, colour="#24221d", surf=PAINT, rough=0.5)
                hub = here(m, (0, 0, 0))
                for name, long, wide, z in (("hour", 0.5, 0.07, -0.095), ("minute", 0.78, 0.05, -0.108)):
                    # Drawn pointing at twelve. src/features/sorrel/view.ts turns them.
                    m.node(f"{name}-{turn % 360 // 90}", hub, "town")
                    m.box((wide, long + 0.12, 0.012), (0, long / 2 - 0.06, z), None, 0, colour="#24221d", surf=PAINT, rough=0.6)
                    m.node("town")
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
    # The way in to the bell rope: two leaves that open, under a round head of old boards.
    x, y0, y1 = ENTRY[2], ENTRY[1], ENTRY[3]
    with m.put(0, y0, -w / 2):
        door(m, -x, x, y1 - y0, "#4a3526", np.random.default_rng(141), sill=y0, name="tower-in")
        arch(m, 2 * x, y1 - y0 + x, 0, "#b3a487", None)
        head = [(x * math.cos(a), y1 - y0 + 0.19 + (x - 0.02) * math.sin(a) * 0.86) for a in np.linspace(0, math.pi, 13)]
        m.add([(px, py, -0.014) for px, py in head], [tuple(range(len(head)))[::-1]], colour="#3f2e22", surf=PLANKS, rough=0.8, along=1)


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


def farm_truck(m, w, h, l):
    """It has no engine any more, but it has hens."""

    def load(m):
        rng = np.random.default_rng(4)
        for i in range(3):
            m.lathe([(0, -0.55), (0.50, -0.53), (0.54, 0), (0.50, 0.53), (0, 0.55)], (0.02 * i, 1.72, 0.05 + i * 1.12), rot(z=90, y=4 * i - 3), 16, colour=shades(rng, "#c9ab62", 0.08), surf=SACK, rough=0.98)

    truck(m, "#5d7466", seed=21, load=load)


def stall(m, w, h, l):
    """A market table under a striped awning. There is not much on it. The awning is a part of its own, so that somebody can
    dye it, and so are the lengths of cloth over the front of the table, which only hang there once there are any."""
    rng = np.random.default_rng(15)
    wood = {"colour": "#7d6c54", "surf": PLANKS, "rough": 0.92}
    front, back, half = -l / 2, l / 2, w / 2
    for s in (-1, 1):
        m.box((0.09, h, 0.09), (s * half, h / 2, back), None, 0.01, **wood)
        m.box((0.09, h - 0.55, 0.09), (s * half, (h - 0.55) / 2, front), None, 0.01, **wood)
        m.box((0.07, 0.07, l + 0.5), (s * half, h - 0.30, 0), rot(x=-math.degrees(math.atan2(0.55, l))), 0.008, **wood)
    n, strips = 9, 10
    town = m.at
    m.node("awning")
    for k in range(strips):
        x0, x1 = -half - 0.2 + k * (w + 0.4) / strips, -half - 0.2 + (k + 1) * (w + 0.4) / strips
        sheet = [[(x, h - 0.02 - 0.62 * t - 0.10 * math.sin(math.pi * t) * (1 - 0.6 * abs(x / half) ** 2), back + 0.2 - (l + 0.75) * t) for x in (x0, (x0 + x1) / 2, x1)] for t in np.linspace(0, 1, n)]
        colour = ("#d9d0b8", "#9c4a38")[k % 2]
        blanket(m, sheet, colour, tint=grime(0, 1, 0, 0.2, 3))
        # The front edge hangs down in scallops.
        y, z = sheet[-1][0][1], sheet[-1][0][2]
        blanket(m, [[(x0, y, z), ((x0 + x1) / 2, y, z), (x1, y, z)], [(x0, y - 0.10, z - 0.01), ((x0 + x1) / 2, y - 0.21, z - 0.02), (x1, y - 0.10, z - 0.01)]], colour)
    m.node("lengths")
    # From in front, the nearest boards of the table are behind them. Nobody cuts two of them to the same length.
    for i, (x, wide, colour, down) in enumerate(((-1.18, 0.62, "#3f618c", 0.62), (-0.42, 0.56, "#d3a83a", 0.5), (0.30, 0.60, "#a8402f", 0.66), (1.02, 0.58, "#87a3ba", 0.54))):
        edge = front + 0.45 - 0.115
        over = [(0.90, 0.40), (0.905, 0.20), (0.90, 0.03), (0.885, -0.006), (0.83, -0.018), (0.86 - down * 0.5, -0.030), (0.86 - down, -0.026)]
        sheet = [[(x + (j / 6 - 0.5) * wide * (1 + 0.05 * q), y, edge + z - (0.022 * math.sin(j * 2.1 + i) if q > 3 else 0)) for j in range(7)] for q, (y, z) in enumerate(over)]
        blanket(m, sheet, colour)
    m.node(town)
    for i in range(5):
        m.box((w - 0.1, 0.035, 0.19), (0, 0.86 + 0.02 * i, front + 0.45 + i * 0.20), rot(x=-6), 0.004, **{**wood, "colour": shades(rng, "#94805f", 0.12)})
    for s in (-1, 1):
        for z in (front + 0.42, front + 1.28):
            m.box((0.07, 0.86, 0.07), (s * (half - 0.35), 0.43, z), None, 0, **wood)
    # Cabbages, pumpkins, a few apples, a scale and an empty basket.
    for i, (x, colour, big) in enumerate(((-half + 0.5, "#7f9a5a", 0.10), (-half + 1.25, "#c8742c", 0.125), (0.35, "#a63a2a", 0.045))):
        with m.put(x, 0.92, front + 0.82):
            m.box((0.60, 0.13, 0.50), (0, 0.065, 0), None, 0.006, colour=shades(rng, "#a08a64", 0.1), surf=PLANKS, rough=0.9)
            across = 5 if big < 0.06 else 2
            for j in range(across * (4 if across > 2 else 2)):
                q = (((j % across) - (across - 1) / 2) * big * 2.05, 0.13 + big * 0.62, (j // across - (1.5 if across > 2 else 0.5)) * big * 2.05)
                if rng.random() < 0.82:
                    m.ball((big, big * 0.86, big), q + rng.uniform(-0.01, 0.01, 3), None, 6, 9, colour=shades(rng, colour, 0.16), surf=PAINT, rough=0.55)
    with m.put(half - 0.55, 0.94, front + 0.75, 12):
        m.box((0.22, 0.10, 0.18), (0, 0.05, 0), None, 0.015, colour="#5f8b8f", surf=WORN, rough=0.5)
        m.lathe([(0.02, 0), (0.02, 0.10), (0.15, 0.12), (0.16, 0.145)], (0, 0.10, 0), None, 14, colour="#b7b4a8", surf=METAL, metal=0.6, rough=0.4)
    m.lathe([(0.17, 0), (0.23, 0.20), (0.245, 0.21), (0.215, 0.20), (0.16, 0.02), (0, 0.02)], (half + 0.55, 0, front + 0.3), None, 14, colour="#a88a55", surf=SACK, rough=0.95)
    with m.put(-half - 0.6, 0, front + 0.6, -14):
        crate(m, (0.62, 0.42, 0.5), "#a08a64", 5, rope=False)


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


def bench(m, w, h, l):
    """Before the shop, to wait on."""
    wood = {"colour": "#8a7759", "surf": PLANKS, "rough": 0.9}
    m.box((w, 0.06, l), (0, h - 0.03, 0), None, 0.008, **wood)
    for s in (-1, 1):
        m.box((0.08, h - 0.05, l - 0.04), (s * (w / 2 - 0.15), (h - 0.05) / 2, 0), None, 0, **wood)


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


def sheets(m, w, h, l):
    """The town's good bed sheets, laid out as an H, with a stone on each corner."""
    rng = np.random.default_rng(6)
    cloths = ["#ece8df", "#e4dfd3", "#dfe4e8", "#efe6da", "#e9e5e0", "#e6d9d2"]
    laid = []
    for s in (-1, 1):
        laid += [(s * (w / 2 - 0.85), z, 0) for z in (-l / 2 + 1.15, 0.0, l / 2 - 1.15)]
    laid += [(0, 0, 90)]
    for i, (x, z, turn) in enumerate(laid):
        wide, long = (1.62, 2.36) if turn == 0 else (1.55, w - 3.1)
        a, b = 9, 13
        lift = 0.030 + 0.012 * (i % 3)
        p, tints = [], []
        for u in np.linspace(-1, 1, b):
            row = []
            for t in np.linspace(-1, 1, a):
                # Folds run from the stones, and the hem lies a little crooked.
                fold = 0.022 * math.sin(u * 7 + i * 2.1 + 1.3 * t) * math.cos(t * 4.4 + i) + 0.016 * math.sin(t * 11 + u * 3 + i * 5)
                hem = 0.045 * math.sin(u * 3.3 + i * 1.7)
                row.append((t * wide / 2 + hem * abs(t), lift + abs(fold), u * long / 2 + 0.04 * math.sin(t * 2.9 + i)))
            p.append(row)
        colour = cloths[i % len(cloths)]
        stripe = i in (1, 4)
        with m.put(x + rng.uniform(-0.05, 0.05), 0, z + rng.uniform(-0.05, 0.05), turn + rng.uniform(-2.5, 2.5)):
            if stripe:
                # Woven stripes: a strip of cloth for each, or the colours would run.
                for k in range(a - 1):
                    blanket(m, [[r[k], r[k + 1]] for r in p], ("#e6e2d8", "#8fa3b5")[k % 2])
            else:
                blanket(m, p, colour)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    m.box((0.21, 0.13, 0.17), (sx * wide * 0.44, 0.075, sz * long * 0.45), rot(y=rng.uniform(0, 90), z=rng.uniform(-6, 6)), 0.04, colour=shades(rng, "#9d9282", 0.12), surf=PLASTER, rough=0.95)
    # For whoever comes in the dark.
    for sx in (-1, 1):
        for sz in (-1, 1):
            lantern(m, sx * (w / 2 + 1.0), 0, sz * (l / 2 + 0.7), "#5a4a3c")


def hay_fire(m, w, h, l):
    """Wet hay on embers. It makes far more smoke than heat, which is the idea."""
    rng = np.random.default_rng(9)
    m.lathe([(0.95, 0), (0.80, 0.16), (0.52, 0.36), (0.20, 0.47), (0, 0.49)], (0, 0, 0), None, 15, colour="#8f7c4c", surf=SACK, rough=0.98, tint=lambda v: 0.55 + 0.75 * noise3(v * 6, 2))
    for i in range(70):
        a, d = rng.uniform(0, 2 * math.pi), rng.uniform(0.1, 1.05)
        y = 0.50 * max(0, 1 - (d / 1.0) ** 1.6)
        q = rng.uniform(0, 2 * math.pi)
        m.tube([(d * math.cos(a), y + 0.02, d * math.sin(a)), (d * math.cos(a) + 0.24 * math.cos(q), max(0.02, y + rng.uniform(-0.05, 0.12)), d * math.sin(a) + 0.24 * math.sin(q))], 0.007, 3, caps=False, colour=shades(rng, "#b39a5a", 0.25), surf=SACK, rough=0.98)
    m.lathe([(0.22, 0.44), (0.10, 0.505), (0, 0.51)], (0.05, 0, 0.02), None, 10, colour="#2a2520", surf=SACK, rough=1)
    # A hay fork, stuck in the ground beside it.
    m.tube([(1.45, 0.02, 0.3), (1.32, 1.55, 0.22)], 0.018, 7, colour="#8a6a42", surf=PLANKS, rough=0.8)
    for s in (-1, 0, 1):
        m.tube([(1.32, 1.53, 0.22), (1.315 + 0.01, 1.62, 0.22 + s * 0.075), (1.30, 1.86, 0.21 + s * 0.085)], 0.007, 5, colour=IRONGREY, surf=METAL, metal=0.6, rough=0.5)


def aerial(m, tall, foot):
    """What becomes of the pipes you brought: a mast lashed to the tower, wires to hold it, and a cable to the shop."""
    k = {"colour": "#b9bcb8", "surf": WORN, "rough": 0.45, "metal": 0.5}
    x, z = 2.55, -2.55
    top = tall + 5.2
    m.tube([(x, tall - 3.6, z), (x, top, z)], [0.043, 0.036], 9, **k)
    for y in (tall - 3.2, tall - 0.6):
        m.box((0.32, 0.07, 0.32), (x - 0.06, y, z + 0.06), rot(y=45), 0.01, colour="#7b6a52", surf=PLANKS, rough=0.9)
        for i in range(3):
            a = np.linspace(0, 2 * math.pi, 9)
            m.tube([(x + 0.075 * math.cos(q), y + 0.05 + i * 0.022, z + 0.075 * math.sin(q)) for q in a], 0.010, 4, caps=False, colour="#a98f5e", surf=SACK)
    # Four rods below and one on top.
    m.tube([(x, top, z), (x, top + 1.35, z)], 0.012, 6, colour="#d5d7d3", surf=METAL, metal=0.8, rough=0.3)
    for i in range(4):
        a = i * math.pi / 2 + 0.4
        m.tube([(x, top - 0.02, z), (x + 1.05 * math.cos(a), top - 0.75, z + 1.05 * math.sin(a))], 0.009, 5, colour="#d5d7d3", surf=METAL, metal=0.8, rough=0.3)
    for a, b in ((-2.7, -2.7), (2.7, 2.7), (-2.7, 2.7)):
        m.tube([(x, top - 1.3, z), (a, tall + 0.2, b)], 0.008, 4, caps=False, colour="#8f8b80", surf=METAL, metal=0.6)
    # The cable sags across the square to the shop's roof.
    sag = lambda t: vec(x, tall - 1.6, z) * (1 - t) + vec(*foot) * t - vec(0, 2.3 * math.sin(math.pi * t), 0)
    m.tube([(x, top - 0.1, z + 0.05), (x + 0.05, tall + 1.0, z + 0.06), tuple(sag(0)), *[tuple(sag(t)) for t in np.linspace(0.08, 1, 14)]], 0.014, 5, caps=False, colour=BLACK, surf=RUBBER, rough=0.8)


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


THINGS = {"shop": shop, "farm-truck": farm_truck, "stall": stall, "tower": tower, "hall": hall, "well": well, "bench": bench, "cart": cart, "sheets": sheets, "poles": poles, "hay-fire": hay_fire}


def build():
    m = Model().node("town")
    smoke, spots = [], {}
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
            else:
                out = THINGS[what](m, *size)
                spots[what] = m.frame
            if out is not None:
                smoke.append(here(m, out))
    paving(m)
    for i, p in enumerate(smoke[::2]):
        m.node(f"smoke-{i}", p)
    turned, moved = spots["hay-fire"]
    m.node("smoke-sign", turned @ vec(0, 0.55, 0) + moved)
    m.node("aerial")
    turned, moved = spots["tower"]
    roof_of = spots["shop"][0] @ vec(-1.2, 6.3, -4.8) + spots["shop"][1]
    with m.put(*moved, r=turned):
        aerial(m, tower_top(), turned.T @ (roof_of - moved))
    return m
