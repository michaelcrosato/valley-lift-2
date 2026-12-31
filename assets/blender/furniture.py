"""A round table that somebody has sold, how it hangs on a line, and what one sits on at it. In the game the table is in
places/slung.glb and the rest in places/freight.glb."""

import math

import numpy as np
from parts import *  # noqa: F403

# How far it is from the middle to the rim, and to each foot along x and z, how high it stands, and where the ropes meet above
# it. All of them are in src/features/table/load.ts too.
RIM, FEET, HIGH, EYE = 0.62, 0.297, 0.74, 1.32
THICK = 0.034
# The underside of what holds the legs together.
APRON = 0.612
OAK = "#7c5230"
ROPE = {"colour": "#a08a5f", "surf": SACK, "rough": 0.95, "smooth": 100}


def round_top(m):
    """Seven boards, and on them what fifty years of suppers leave behind."""
    rng = np.random.default_rng(811)
    wide = 2 * RIM / 7
    oak = {"surf": PLANKS, "rough": 0.46, "along": 0}
    for i in range(7):
        a, b = -RIM + i * wide, -RIM + (i + 1) * wide
        gap = 0.0016
        a, b = a + (gap if i else 0), b - (gap if i < 6 else 0)
        across = np.linspace(a, b, 8)
        end = [(math.sqrt(max(RIM**2 - z * z, 0.0)), z) for z in across]
        outline = [*end, *[(-x, z) for x, z in end[::-1]]]
        # The two outermost come to a point, where both ends are the same.
        outline = [p for j, p in enumerate(outline) if math.dist(p, outline[j - 1]) > 1e-4]
        lies = HIGH - THICK / 2 + rng.uniform(-0.0012, 0.0004)
        m.slab(outline, THICK, (0, lies, 0), rot(x=90), 0.005, colour=shades(rng, OAK, 0.10), **oak)
    # Two boards across them from below.
    for s in (-1, 1):
        m.box((0.075, 0.022, 0.96), (s * 0.40, HIGH - THICK - 0.011, 0), None, 0.004, colour=shades(rng, OAK, 0.1), surf=PLANKS, rough=0.8, along=2)
    ring_ = lambda x, z, r, w, c, a0=0.0, a1=6.2: m.grid(
        [[(x + q * math.cos(t), HIGH + 0.0010, z + q * math.sin(t)) for t in np.linspace(a0, a1, 19)] for q in (r - w, r + w)], flip=True, colour=c, surf=PLANKS, rough=0.6
    )
    ring_(-0.21, 0.27, 0.041, 0.0030, "#4a2d17")
    ring_(0.32, -0.12, 0.037, 0.0026, "#4a2d17", 0.6, 4.9)
    ring_(0.29, -0.05, 0.037, 0.0022, "#54351d", 2.0, 5.6)
    # Somebody once put an iron down to answer the door.
    iron = [(0.075, 0), (0.060, 0.040), (0.0, 0.058), (-0.075, 0.056), (-0.086, 0.0), (-0.075, -0.056), (0.0, -0.058), (0.060, -0.040)]
    with m.put(-0.12, HIGH + 0.0010, -0.30, 40):
        v = [(0, 0, 0), *[(x, 0, z) for x, z in iron]]
        m.add(v, [(0, 1 + (i + 1) % 8, 1 + i) for i in range(8)], colour="#2c1a0e", surf=PLANKS, rough=0.7, smooth=60)


def firewood(m):
    """The same table after it has come down too hard. Mother says no returns."""
    rng = np.random.default_rng(822)
    wide = 2 * RIM / 7
    # Most boards lie flat on each other, and two have come to stand against the rest.
    lay = [(-0.34, 0.018, 0.10, 14, 0, 0), (0.02, 0.018, -0.30, -52, 0, 0), (0.36, 0.018, 0.16, 71, 0, 0), (0.06, 0.056, 0.12, 33, 2, 3), (-0.12, 0.092, -0.10, -21, -3, 2), (0.20, 0.20, 0.02, 98, 0, 21), (-0.24, 0.17, -0.22, 152, 4, 17)]
    for i, (x, y, z, turn, lean, tip) in enumerate(lay):
        a, b = -RIM + i * wide, -RIM + (i + 1) * wide
        mid = (a + b) / 2
        across = np.linspace(a + 0.002, b - 0.002, 8)
        half = [math.sqrt(max(RIM**2 - q * q, 0.0)) for q in across]
        # The long ones have broken where the bolts went through.
        end = [-0.10 + 0.035 * (-1) ** j if i in (2, 3) else -h for j, h in enumerate(half)]
        outline = [*[(h, q - mid) for h, q in zip(half, across)], *[(e, q - mid) for e, q in zip(end[::-1], across[::-1])]]
        outline = [p for j, p in enumerate(outline) if math.dist(p, outline[j - 1]) > 1e-4]
        with m.put(x, y, z, r=rot(y=turn) @ rot(z=tip) @ rot(x=lean)):
            m.slab(outline, THICK, (0, 0, 0), rot(x=90), 0.004, colour=shades(rng, OAK, 0.12), surf=PLANKS, rough=0.5, along=0)
    for x, z, turn in ((0.10, 0.42, 25), (-0.44, -0.12, 80)):
        m.box((0.075, 0.022, 0.96), (x, 0.047, z), rot(y=turn + 60, x=2), 0.004, colour=shades(rng, OAK, 0.1), surf=PLANKS, rough=0.8, along=2)
    for i, (x, y, z, turn) in enumerate(((0.44, 0.040, -0.34, 24), (-0.52, 0.040, 0.34, 118), (0.12, 0.150, -0.40, -66))):
        with m.put(x, y, z, r=rot(y=turn) @ rot(z=90 + (3 if i == 2 else 0)) @ rot(y=45 * i)):
            turned(m, 0, 0, shades(rng, OAK, 0.06))
    for turn in (10, 100):
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        way = [(0.70, 0.012, 0.10), (0.46, 0.060, -0.16), (0.20, 0.150, 0.10), (0.05, 0.235, 0.0), (-0.18, 0.190, -0.07), (-0.44, 0.080, 0.12), (-0.66, 0.012, -0.06)]
        m.tube(softened([(x * c - z * s, y, x * s + z * c) for x, y, z in way]), 0.0105, 7, caps=False, **ROPE)
    eyelet(m, (0.02, 0.255, 0.0), rot(x=70, z=20))


def frame(m):
    """What holds the legs together, and three of the legs. They were turned by one man, on one afternoon."""
    rng = np.random.default_rng(812)
    old = {"surf": PLANKS, "rough": 0.62}
    top = HIGH - THICK
    for s in (-1, 1):
        for turn in (0, 90):
            with m.put(turn=turn):
                m.box((2 * FEET - 0.05, top - APRON, 0.022), (0, (top + APRON) / 2, s * (FEET + 0.006)), None, 0.003, colour=shades(rng, OAK, 0.08), along=0, **old)
    for x, z in ((-1, -1), (1, -1), (-1, 1)):
        turned(m, x * FEET, z * FEET, shades(rng, OAK, 0.06))


def turned(m, x, z, colour):
    """A leg off a lathe: square where the boards go into it, then round, with a ring and a foot like an onion."""
    k = {"colour": colour, "surf": PLANKS, "rough": 0.5}
    m.box((0.060, HIGH - THICK - 0.575, 0.060), (x, (HIGH - THICK + 0.575) / 2, z), None, 0.004, along=1, **k)
    m.lathe(
        [(0, 0.575), (0.026, 0.572), (0.029, 0.555), (0.018, 0.540), (0.024, 0.524), (0.031, 0.470), (0.030, 0.400), (0.023, 0.250), (0.019, 0.150), (0.027, 0.128), (0.019, 0.108), (0.021, 0.095), (0.030, 0.060), (0.027, 0.018), (0.018, 0.0), (0, 0.0)][::-1],
        (x, 0, z), None, 14, smooth=42, tint=grime(0, 0.16, 0.45, 0.1, 813), **k,
    )


def other_leg(m):
    """The fourth. It is square, it was green once, and it is held by a bolt that was meant for a cart."""
    at = (FEET, 0, FEET)
    rng = np.random.default_rng(814)
    pine = {"colour": shades(rng, "#b08c58", 0.05), "surf": PLANKS, "rough": 0.72}
    m.box((0.056, HIGH - THICK, 0.056), (at[0], (HIGH - THICK) / 2, at[2]), None, 0.004, along=1, taper=1.0, tint=grime(0, 0.2, 0.4, 0.12, 815), **pine)
    # What is left of the paint: as far up as nobody ever scraped it.
    for s in (-1, 1):
        for turn in (0, 90):
            with m.put(at[0], 0, at[2], turn):
                n = 7
                top = [0.40 + 0.10 * noise3(np.array([[s * 3.1 + turn, i * 0.7, 2.0]]), 816)[0] for i in range(n)]
                low = [0.10 + 0.06 * noise3(np.array([[s * 1.7 + turn, i * 0.9, 7.0]]), 817)[0] for i in range(n)]
                x = np.linspace(-0.0245, 0.0245, n)
                rows = [[(q, t * u + l * (1 - u), s * 0.0288) for q, t, l in zip(x, top, low)] for u in np.linspace(0, 1, 5)]
                m.grid(rows, flip=s > 0, colour="#5a7a5c", surf=PAINT, rough=0.55, smooth=20)
    with m.put(at[0], HIGH - THICK - 0.055, at[2]):
        for turn in (0, 90):
            with m.put(turn=turn):
                m.lathe([(0.013, 0), (0.013, 0.010), (0.007, 0.014), (0, 0.014)], (0, 0, 0.034), rot(x=90), 6, colour=IRONGREY, surf=METAL, metal=0.7, rough=0.5)


def tins(m, name):
    """Seven tins of beans, one on the other, instead of a leg. Nobody could have measured it better. Each is a node of its own,
    because somebody has to pile them up."""
    rng = np.random.default_rng(818)
    tall = (HIGH - THICK) / 7
    paper = ("#b5402c", "#c9a23a", "#b5402c", "#5c7f8a", "#b5402c", "#c9a23a", "#b5402c")
    for i in range(7):
        x, z = FEET + rng.uniform(-0.007, 0.007), FEET + rng.uniform(-0.007, 0.007)
        y = i * tall
        m.node(f"{name}-{i + 1}", (FEET, y, FEET), f"{name}s")
        tin = {"colour": "#a9aba6", "surf": METAL, "metal": 0.85, "rough": 0.32}
        m.lathe([(0, y + 0.002), (0.034, y + 0.002), (0.0375, y), (0.0375, y + 0.006), (0.0362, y + 0.009)], (x, 0, z), None, 18, smooth=40, **tin)
        m.lathe([(0.0366, y + 0.008), (0.0366, y + tall - 0.008)], (x, 0, z), rot(y=rng.uniform(0, 360)), 18, colour=shades(rng, paper[i], 0.05), surf=PAINT, rough=0.75, smooth=60)
        m.lathe([(0.0370, y + tall * 0.36), (0.0370, y + tall * 0.64)], (x, 0, z), None, 18, colour="#ded3b4", surf=PAINT, rough=0.75, smooth=60)
        m.lathe([(0.0362, y + tall - 0.009), (0.0375, y + tall - 0.006), (0.0375, y + tall), (0.034, y + tall - 0.002), (0, y + tall - 0.002)], (x, 0, z), None, 18, smooth=40, **tin)


def under(turn):
    """Where a rope goes from one side of the rim to the other, below all of it. Both ways the same."""
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    half = [(RIM + 0.012, HIGH + 0.004), (RIM + 0.016, HIGH - 0.02), (RIM + 0.004, HIGH - 0.05), (0.46, 0.655), (0.32, APRON - 0.010), (0.12, APRON - 0.016)]
    way = [*half, *[(-x, y) for x, y in half[::-1]]]
    return [vec(x * c, y, x * s) for x, y in way]


def slung(m):
    """Two ropes under it, crossed, and their four ends in one eye above it."""
    for turn in (0, 90):
        m.tube(under(turn), 0.0105, 7, caps=False, **ROPE)
        for end in (under(turn)[0], under(turn)[-1]):
            top = vec(0, EYE - 0.045, 0) + unit(vec(end[0], 0, end[2])) * 0.02
            m.tube([end, end * 0.6 + top * 0.4, end * 0.2 + top * 0.8, end * 0.08 + top * 0.92, top], [0.0105, 0.0105, 0.0105, 0.0155, 0.0135], 7, **ROPE)
    eyelet(m, (0, EYE, 0))


def eyelet(m, at, r=None):
    a = np.linspace(0, 2 * math.pi, 15)
    with m.put(*at, r=rot() if r is None else r):
        m.tube([(0.045 * math.cos(t), 0.045 * math.sin(t), 0) for t in a], 0.0095, 7, caps=False, colour=STEEL, surf=METAL, metal=0.8, rough=0.38, smooth=80)


def lying(m):
    """The same ropes while nothing pulls at them: their ends have come down on the table."""
    rng = np.random.default_rng(819)
    for turn in (0, 90):
        m.tube(under(turn), 0.0105, 7, caps=False, **ROPE)
        for k, end in enumerate((under(turn)[0], under(turn)[-1])):
            d = unit(vec(end[0], 0, end[2]))
            side = vec(-d[2], 0, d[0]) * rng.choice((-1, 1))
            y = HIGH + 0.0115
            run = [end, d * 0.55 + vec(0, y, 0), d * 0.42 + side * 0.13 + vec(0, y, 0), d * 0.22 + side * 0.20 + vec(0, y + 0.004 * k, 0), d * 0.05 + side * 0.17 + vec(0, y + 0.012, 0), -d * 0.07 + side * 0.06 + vec(0, y + 0.018, 0), vec(0.04, y + 0.014, 0.02)]
            m.tube(softened(run), 0.0105, 7, caps=False, **ROPE)
    eyelet(m, (0.045, HIGH + 0.03, 0.02), rot(x=84, z=20))


def softened(points):
    """The same way with its corners cut off twice."""
    p = [vec(*q) for q in points]
    for _ in range(2):
        p = [p[0], *[q for a, b in zip(p[:-1], p[1:]) for q in (a * 0.75 + b * 0.25, a * 0.25 + b * 0.75)], p[-1]]
    return p


def round_table(m, name="round-table"):
    """All of it, in one node, and in others what comes and goes."""
    m.node(name)
    round_top(m)
    frame(m)
    m.node(f"{name}-leg", (FEET, HIGH - THICK, FEET), name)
    other_leg(m)
    m.node(f"{name}-tins", (FEET, 0, FEET), name)
    tins(m, f"{name}-tin")
    m.node(f"{name}-taut", (0, 0, 0), name)
    slung(m)
    m.node(f"{name}-loose", (0, 0, 0), name)
    lying(m)
    m.node(f"{name}-broken")
    firewood(m)


def folded(m, count, w, l, thick, seed, lies=None, colour="#b4b08e", **more):
    """A pile of squares of cloth, each folded in eight, with the folds towards the front and the back. Returns how high it
    is. `lies` takes each point to where it comes to be when the pile does not lie flat."""
    rng = np.random.default_rng(seed)
    lies = lies or (lambda p: p)
    y = 0.0
    # Going round one of them, from the front: how far along its length, and how far up from its middle.
    way = [(0.5 - 0.5 * (1 - math.cos(q)) * k, math.sin(q)) for q, k in zip(np.linspace(0, math.pi / 2, 4), (0, 0.05, 0.06, 0.07))]
    way += [(-p, q) for p, q in way[::-1]]
    way += [(-p, -q) for p, q in way[1:]]
    x = np.linspace(-1, 1, 5 if more.pop("flat", True) else 17)
    x = np.sort(np.concatenate([x, more.pop("lines", [])]))
    for i in range(count):
        t = thick * rng.uniform(0.85, 1.12)
        a, b = w * rng.uniform(0.95, 1.03), l * rng.uniform(0.95, 1.03)
        dx, dz = rng.uniform(-0.012, 0.012, 2)
        turn = rot(y=rng.uniform(-2.5, 2.5))
        look = {"colour": shades(rng, colour, 0.12), "surf": CANVAS, "rough": 0.96, "smooth": 75, "least": 0.42, **more}
        ring = [[lies((turn @ vec(a / 2 * u + dx, 0, b * p + dz)) + vec(0, y + t / 2 + t / 2 * q * (1 - 0.10 * u * u), 0)) for u in x] for p, q in way]
        m.grid(ring, flip=True, **look)
        # At its ends one sees that it is eight layers.
        for s, k in ((-1, 0), (1, len(x) - 1)):
            for j in range(3):
                n = len(way) // 2
                q = [ring[j][k], ring[n - 1 - j][k], ring[n - 2 - j][k], ring[j + 1][k]]
                m.add(q, [(0, 1, 2, 3)[::-s]], **{**look, "smooth": 1, "colour": look["colour"] * (0.82 if j % 2 else 1)})
                q = [ring[-1 - j][k], ring[n - 1 + j][k], ring[n + j][k], ring[-2 - j][k]]
                m.add(q, [(0, 1, 2, 3)[::s]], **{**look, "smooth": 1, "colour": look["colour"] * (0.70 if j % 2 else 0.92)})
        y += t * 0.95
    return y


# The two crates that were a table before, each on its own middle: how wide, how high and how deep. In
# src/features/table/camp.ts too.
CRATE = (0.62, 0.70, 0.40)


def seats(m):
    """The crates by themselves, as they stand under the boards, a blanket for when they lie on their sides, and what there is
    on the table for whoever sits on them: her own bowl and mug, and a mug on the other side, in case somebody comes."""
    for i, s in enumerate((-1, 1)):
        m.node(f"seat-{i + 1}")
        crate(m, CRATE, "#8a7f5e", 48 + s, rope=False)
        # As long as one stands on the ground, nobody asks about its bottom.
        for j in (-1, 0, 1):
            m.box((CRATE[0] - 0.012, 0.018, CRATE[2] / 3 - 0.006), (0, 0.080, j * CRATE[2] / 3), None, 0.003, colour=shades(np.random.default_rng(60 + j), "#8a7f5e", 0.12), surf=PLANKS, rough=0.9, along=0)
    m.node("seat-blanket")
    with m.put(turn=90):
        folded(m, 1, 1.16, 0.50, 0.050, 821, colour="#6a4a3c", flat=False, surf=CLOTH)
    # One sits at −x, and looks along x.
    m.node("seat-supper")
    with m.put(-0.40, 0, 0.02, 118):
        bowl(m)
    with m.put(-0.33, 0, 0.26, 35):
        mug(m)
    with m.put(0.40, 0, -0.10, -140):
        mug(m, full=False)
