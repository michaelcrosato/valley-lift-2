"""What people have put on the land: walls, fences, barns, hay on poles, sheaves, heaps of stones, a cart.

Each comes three times: close up, further off, and as a shape you can only just make out. The names are those in
src/world/farm.ts. Things that run along the ground are three metres long and lie along x, so they can be put end to end.
Barns and carts face -z.
"""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 1.2
GROUND = 0.0

LEVELS = ("near", "mid", "far")
SILVER, DARKWOOD, CHAR = "#a89f92", "#7a6e5e", "#1f1b18"
FIELD, STRAW = "#a49c8c", "#e6d3ae"
HAYS = ("#c3bca6", "#b9b39c", "#cbc4ae")


def chip(m, size, at, r=None, seed=0, colour=FIELD, surf=ROCK, cut=0.22, **k):
    """An angular stone: a box with every corner somewhere else."""
    rng = np.random.default_rng(seed)
    v = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], dtype=float)
    v = v * (1 - rng.uniform(0, cut, (8, 3))) * np.array(size) / 2
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    r = np.eye(3) if r is None else r
    m.add(v @ r.T + vec(*at), f, colour=shades(rng, colour, 0.1), surf=surf, rough=0.94, smooth=1, **k)
    m.nodes[m.at]["chunks"][-1]["local"] = v + rng.uniform(0, 4, 3)


def bumps(x, y, seed, by):
    """Small unevenness that is gone at both ends, so the next piece fits."""
    p = np.column_stack([x * 2.1 + seed * 7.3, y * 2.3 + seed, np.full(len(x), seed * 3.1)])
    return by * (noise3(p, seed) - 0.5) * 2 * smooth(1.5, 1.25, np.abs(x))


# ---- along the borders


def wall_(m, level, fallen=False):
    """Three metres of dry-stone wall, a metre and a bit high."""
    rng = np.random.default_rng(31 if fallen else 30)
    dirt = grime(0, 0.5, 0.35, 0.16, 3)
    stone = {"colour": FIELD, "surf": DRYSTONE, "rough": 0.95, "tint": dirt}

    def top(x):
        x = np.asarray(x, dtype=float)
        gone = smooth(1.15, 0.35, np.abs(x - 0.12)) if fallen else 0 * x
        return 0.98 - 0.66 * gone + (0.03 * np.sin(x * 5.1) * smooth(1.5, 1.2, np.abs(x)) if level < 2 else 0)

    half = lambda y: 0.35 - 0.11 * y
    cols = (17 if fallen else 11, 7 if fallen else 3, 5 if fallen else 2)[level]
    rows = (6, 2, 2)[level]
    xs = np.linspace(-1.5, 1.5, cols)
    for s in (-1, 1):
        p = np.zeros((rows, cols, 3))
        for i, t in enumerate(np.linspace(0, 1, rows)):
            y = -0.3 + t * (top(xs) + 0.3)
            z = half(np.maximum(y, 0)) + (bumps(xs, y, 5 + s, 0.035) if level == 0 else 0)
            p[i] = np.stack([xs, y, s * z], 1)
        m.grid(p, uv=np.dstack([p[..., 0] + (0.4 if s > 0 else 1.1), p[..., 1]]), **stone)
    y = top(xs)
    lid = np.array([np.stack([xs, y, np.full(cols, s * half(0.95))], 1) for s in (-1, 1)])
    m.grid(lid, colour=FIELD, surf=ROCK, rough=0.95, tint=dirt)
    if level == 2:
        return
    # Flat ones across the top hold it together.
    x, i = -1.5, 0
    while x < 1.42:
        w = min(rng.uniform(0.22, 0.46), 1.5 - x) if level == 0 else 1.0
        h = rng.uniform(0.10, 0.20) if level == 0 else 0.15
        mid = x + w / 2
        if not fallen or abs(mid - 0.12) > 0.75:
            chip(m, (w * 1.04, h, 0.56 + rng.uniform(-0.06, 0.08)), (mid, float(top(mid)) + h * 0.42, rng.uniform(-0.03, 0.03)), rot(rng.uniform(-6, 6), rng.uniform(-6, 6), rng.uniform(-5, 5)) if level == 0 else None, 50 + i, tint=dirt)
        x += w
        i += 1
    if fallen:
        # What fell lies on both sides.
        for i in range(24 if level == 0 else 6):
            s = -1 if rng.random() < 0.4 else 1
            d = abs(rng.normal(0, 0.42)) + 0.22
            a = rng.uniform(0.16, 0.36) * (1 if level == 0 else 1.7)
            chip(m, (a * 1.3, a * 0.7, a), (0.12 + rng.normal(0, 0.45), max(0.02, 0.42 - d * 0.42) + a * 0.18, s * d), rot(*rng.uniform(-35, 35, 3)), 100 + i, tint=dirt)
    elif level == 0:
        for i in range(3):
            chip(m, (0.3, 0.16, 0.2), (rng.uniform(-1.2, 1.2), 0.05, (0.46 + rng.uniform(0, 0.12)) * rng.choice([-1, 1])), rot(*rng.uniform(-20, 20, 3)), 140 + i, tint=dirt)


def pole(m, a, b, r, sides, colour, **k):
    """A round piece of wood from one place to another, a little crooked if it has the corners for it."""
    a, b = vec(*a), vec(*b)
    n = 4 if sides > 5 else 2
    path = np.array([a + (b - a) * t for t in np.linspace(0, 1, n)])
    if n > 2:
        path[1:-1] += np.random.default_rng(int(abs(a[0] * 100 + b[1] * 1000 + a[2] * 10)) + 3).uniform(-0.016, 0.016, (n - 2, 3))
    m.tube(path, np.linspace(r, r * 0.86, n), sides, colour=colour, surf=TIMBER, rough=0.92, smooth=60, **k)


def fence_(m, level, fallen=False):
    """Three metres of split rails. The post stands at the left end, so the next piece brings the next one."""
    rng = np.random.default_rng(41)
    dirt = grime(0, 0.45, 0.4, 0.2, 5)
    sides = (7, 4, 3)[level]
    lean = rot(x=11, z=-7) if fallen else rot(x=1.5, z=1)
    with m.put(-1.5, 0, 0, r=lean):
        pole(m, (0, -0.35, 0), (0, 1.26, 0), 0.066, sides, shades(rng, SILVER, 0.1), caps=level == 0, tint=dirt)
        if level == 0:
            m.lathe([(0.066, 1.24), (0.03, 1.30), (0, 1.31)], (0, 0, 0), None, 7, colour=shades(rng, SILVER, 0.1), surf=TIMBER, rough=0.95)
    for i, y in enumerate((0.42, 0.76, 1.08)):
        # The simple ones stop short of the post. A corner inside it would be black, and so would the whole rail.
        over = 0.16 if level == 0 else -0.09
        a, b = vec(-1.5 - over, y + rng.uniform(-0.03, 0.03), 0.09), vec(1.5 + over, y + rng.uniform(-0.03, 0.03), 0.09)
        if fallen and i == 1:
            b = vec(1.1, 0.05, 0.42)
        elif fallen and i == 2:
            a, b = vec(-1.45, 0.98, 0.1), vec(1.5, y - 0.04, 0.09)
        r, colour = 0.046 + 0.008 * (i == 0), shades(rng, SILVER, 0.16)
        if level == 2:
            # Only the upper half, on edge: that is what the sky lights, and what is seen from a helicopter.
            ends = [[e + vec(0, -r, -r), e + vec(0, r, 0), e + vec(0, -r, r)] for e in (a, b)]
            m.grid(ends, both=True, colour=colour, surf=TIMBER, rough=0.92, smooth=30)
        else:
            pole(m, a, b, r, max(4, sides - 1), colour, caps=level == 0, tint=dirt)


def gate_(m, level):
    """A field gate between two stout posts."""
    rng = np.random.default_rng(43)
    dirt = grime(0, 0.5, 0.4, 0.16, 6)
    k = {"colour": SILVER, "surf": TIMBER, "rough": 0.9, "tint": dirt}
    for s in (-1, 1):
        pole(m, (s * 1.5, -0.4, 0), (s * 1.5, 1.42, 0), 0.10, (9, 5, 3)[level], shades(rng, DARKWOOD, 0.1), tint=dirt)
    b = 0.012 if level == 0 else 0
    for y in (0.24, 0.44, 0.66, 0.90, 1.16) if level < 2 else (0.35, 0.75, 1.15):
        m.box((2.72, 0.085, 0.03), (0, y, 0.02), None, b, **{**k, "colour": shades(rng, SILVER, 0.12)})
    if level == 2:
        return
    for x in (-1.32, 1.32):
        m.box((0.10, 1.12, 0.045), (x, 0.70, -0.018), None, b, **k)
    m.box((2.78, 0.09, 0.03), (0, 0.70, -0.055), rot(z=19), b, **k)
    if level == 0:
        for y in (0.30, 1.08):
            m.box((0.34, 0.05, 0.012), (-1.34, y, 0.045), None, 0, colour="#3a302a", surf=WORN, rough=0.7, metal=0.4)
        m.tube([(1.32, 1.02, 0.05), (1.46, 1.04, 0.12), (1.56, 1.02, 0.05), (1.52, 0.99, -0.12), (1.36, 1.0, -0.05)], 0.010, 4, caps=False, colour="#3a302a", surf=WORN, rough=0.7, metal=0.4)


# ---- buildings


def stones_on(m, spot, w, l, rng, count, size=0.34):
    """Stones that keep the wind from taking the roof. `spot` gives the height of the slope at x."""
    for i in range(count):
        s = rng.choice([-1, 1])
        x, z = s * w * rng.choice([0.2, 0.46]), rng.uniform(-l * 0.46, l * 0.46)
        a = size * rng.uniform(0.8, 1.25)
        y, tilt = spot(abs(x))
        chip(m, (a, a * 0.55, a * 0.85), (x, y + a * 0.2, z), rot(y=rng.uniform(0, 180)) @ rot(z=-s * tilt), 300 + i)


def slopes(m, w, l, eave, rise, over, ends, surf, colour, seed, level, boards=DARKWOOD, sag=0.05):
    """A plain roof with its ridge along z. Returns how high it is, and how steep, at a distance from the middle."""
    reach, steep = w / 2 + over, rise / (w / 2)
    full = l + 2 * ends
    nz, nt = (6, 3, 1)[level], (4, 2, 1)[level]
    tilt = math.degrees(math.atan(steep))

    def high(x, z=0.0):
        return eave + rise - x * steep - (sag * math.cos(math.pi * np.clip(z / full, -0.5, 0.5)) if level < 2 else 0)

    dirt = lambda v: (0.86 + 0.28 * noise3(v * 0.9, seed) + 0.10 * noise3(v * 3.1, seed + 1))[:, None] * (1 - 0.35 * smooth(0.5, 0.85, noise3(v * 0.5, seed + 4))[:, None] * np.array([0.35, 0.12, 0.6]))
    zs, xs = np.linspace(-full / 2, full / 2, nz + 1), np.linspace(0, reach, nt + 1)
    long = math.hypot(reach, reach * steep)
    for s in (-1, 1):
        p = np.array([[(s * x, high(x, z) + 0.05, z) for z in zs] for x in xs])
        uv = np.array([[(z + seed * 0.37, -x / reach * long) for z in zs] for x in xs])
        m.grid(p, uv=uv, colour=colour, surf=surf, rough=0.85, tint=dirt, metal=0.25 if surf == IRON else 0.0)
        if level < 2:
            q = p - vec(0, 0.07, 0)
            m.grid(q, uv=uv[..., ::-1], flip=True, colour=boards, surf=PLANKS, rough=0.95, shade=0.75)
            for e in (-1, 1):
                x = reach / 2
                m.box((long, 0.15, 0.04), (s * x, high(x, e * full / 2) + 0.0, e * full / 2), rot(z=-s * tilt), 0, colour=boards, surf=TIMBER, rough=0.9)
        if level == 0:
            m.box((0.04, 0.09, full), (s * reach, high(reach) + 0.0, 0), None, 0, colour=boards, surf=TIMBER, rough=0.9)
            n = round(l / 0.9)
            for i in range(n + 1):
                z = -l / 2 + i * l / n
                m.box((over + 0.35, 0.09, 0.08), (s * (reach - (over + 0.35) / 2 - 0.04), high(reach - (over + 0.35) / 2) - 0.07, z), rot(z=-s * tilt), 0, colour=boards, surf=TIMBER, rough=0.92)
    if level < 2:
        for s in (-1, 1):
            m.box((0.34, 0.03, full), (s * 0.15, high(0.15) + 0.085, 0), rot(z=-s * tilt), 0, along=2, colour=boards, surf=PLANKS, rough=0.9)
    return lambda x: (high(x) + 0.05, tilt)


def logs_(m, w, y0, n, d, colour, seed, x_ends=0.22, hole=None, level=0):
    """A wall of round logs along x, standing on y0 and facing -z, with the ends sticking out past the corner."""
    rng = np.random.default_rng(seed)
    a = np.radians([-78, -40, 0, 40, 78] if level == 0 else [-80, 10, 80])
    for i in range(n):
        y = y0 + (i + 0.5) * d
        parts = [(-w / 2 - x_ends, w / 2 + x_ends)]
        if hole and hole[1] - d * 0.4 < y < hole[3]:
            parts = [(-w / 2 - x_ends, hole[0]), (hole[2], w / 2 + x_ends)]
        c = shades(rng, colour, 0.13)
        for x0, x1 in parts:
            x0, x1 = x0 + rng.uniform(-0.05, 0.05), x1 + rng.uniform(-0.05, 0.05)
            r = d * 0.54 * rng.uniform(0.95, 1.05)
            p = np.array([[(x, y + r * math.sin(q), -r * math.cos(q)) for q in a] for x in (x0, x1)])
            uv = np.array([[(y * 0.9 + q * r + i * 0.31, x + i * 0.47) for q in a] for x in (x0, x1)])
            m.grid(p, uv=uv, colour=c, surf=TIMBER, rough=0.93, tint=grime(0.2, 1.0, 0.25, 0.14, seed), smooth=80)
            for x, s in ((x0, -1), (x1, 1)) if level == 0 else ():
                if hole and abs(x - hole[0]) > 0.2 and abs(x - hole[2]) > 0.2 or not hole:
                    ring = [(x, y + r * math.sin(q), -r * math.cos(q)) for q in np.linspace(0, 2 * math.pi, 9)[:-1]]
                    m.add(ring, [tuple(range(8))[::s]], colour=np.asarray(c) * 1.12, surf=PAINT, rough=0.95, n=np.tile([s, 0, 0], (8, 1)))


def barn_(m, level):
    """A hay barn of round logs, five metres by six, with shingles held down by stones."""
    rng = np.random.default_rng(51)
    w, l, d = 5.0, 6.0, 0.215
    n = 11
    base, eave = 0.32, 0.32 + n * d
    rise = 1.55
    door = (-0.8, base, 0.8, base + 8 * d)
    dark = {"colour": "#0e0c09", "surf": PAINT, "rough": 1.0}
    wood = {"colour": SILVER, "surf": PLANKS, "rough": 0.93, "tint": grime(0.2, 1.2, 0.25, 0.14, 7)}
    for turn, wide, far in ((0, w, l / 2), (180, w, l / 2), (90, l, w / 2), (-90, l, w / 2)):
        a = math.radians(turn)
        with m.put(far * math.sin(a), 0, -far * math.cos(a), turn):
            hole = door if turn == 0 else None
            if level == 0:
                logs_(m, wide, base, n, d, SILVER, 60 + turn % 360, hole=hole)
                # It is dark behind the gaps.
                m.add([(-wide / 2, base, 0.03), (wide / 2, base, 0.03), (wide / 2, eave, 0.03), (-wide / 2, eave, 0.03)], [(3, 2, 1, 0)], n=np.tile([0, 0, -1], (4, 1)), **dark) if not hole else None
                for x0, x1 in ((-wide / 2, door[0]), (door[2], wide / 2)) if hole else ():
                    m.add([(x0, base, 0.03), (x1, base, 0.03), (x1, eave, 0.03), (x0, eave, 0.03)], [(3, 2, 1, 0)], n=np.tile([0, 0, -1], (4, 1)), **dark)
                if hole:
                    m.add([(door[0], door[3], 0.03), (door[2], door[3], 0.03), (door[2], eave, 0.03), (door[0], eave, 0.03)], [(3, 2, 1, 0)], n=np.tile([0, 0, -1], (4, 1)), **dark)
            elif level == 1:
                logs_(m, wide, base, n, d, SILVER, 60 + turn % 360, x_ends=0.12, hole=hole, level=1)
            else:
                m.add([(-wide / 2 - 0.05, base - 0.05, -0.05), (wide / 2 + 0.05, base - 0.05, -0.05), (wide / 2 + 0.05, eave, -0.05), (-wide / 2 - 0.05, eave, -0.05)], [(3, 2, 1, 0)], uv=[(0, 0), (0, wide), (n * d, wide), (n * d, 0)], n=np.tile([0, 0, -1], (4, 1)), colour="#a39a8c", surf=TIMBER, rough=0.93)
            if turn in (0, 180):
                # Upright boards in the gable, with air between them.
                if level == 0:
                    k = 22
                    for i in range(k):
                        x = -w / 2 + (i + 0.5) * w / k
                        h = rise * (1 - abs(x) / (w / 2)) + rng.uniform(-0.03, 0.0)
                        if h > 0.08:
                            m.box((w / k - 0.028, h + 0.05, 0.028), (x, eave + h / 2, -0.03), None, 0, colour=shades(rng, SILVER, 0.14), surf=TIMBER, rough=0.93)
                    m.add([(-w / 2, eave, 0.02), (w / 2, eave, 0.02), (0, eave + rise, 0.02)], [(2, 1, 0)], n=np.tile([0, 0, -1], (3, 1)), **dark)
                else:
                    m.add([(-w / 2, eave, -0.03), (w / 2, eave, -0.03), (0, eave + rise, -0.03)], [(2, 1, 0)], uv=[(0, 0), (w, 0), (w / 2, rise)], n=np.tile([0, 0, -1], (3, 1)), colour="#8f877b", surf=TIMBER, rough=0.93)
    if level < 2:
        z = -l / 2
        # The door hole, hay pressing out of it, and the door itself standing open.
        m.add([(door[0], base, z + (0.55 if level == 0 else -0.07)), (door[2], base, z + (0.55 if level == 0 else -0.07)), (door[2], door[3], z + (0.55 if level == 0 else -0.07)), (door[0], door[3], z + (0.55 if level == 0 else -0.07))], [(3, 2, 1, 0)], n=np.tile([0, 0, -1], (4, 1)), **dark)
        lump(m, (0.05, base + 0.28, z + 0.28), (0.76, 0.75, 0.42), 9 if level == 0 else 5, 7 if level == 0 else 4, HAYS[0], 8)
        with m.put(door[0] - 0.02, base, z - 0.14, r=rot(y=-112)):
            if level == 0:
                for i in range(6):
                    m.box((0.245, door[3] - base - 0.05, 0.035), (0.13 + i * 0.255, (door[3] - base) / 2, 0), None, 0, colour=shades(rng, DARKWOOD, 0.16), surf=TIMBER, rough=0.92)
                for y in (0.35, 1.35):
                    m.box((1.5, 0.12, 0.03), (0.78, y, -0.03), None, 0, colour=DARKWOOD, surf=TIMBER, rough=0.92)
            else:
                m.box((1.5, door[3] - base - 0.05, 0.05), (0.78, (door[3] - base) / 2, 0), None, 0, colour=DARKWOOD, surf=PLANKS, rough=0.92)
    # It stands on stones, clear of the wet.
    for x in (-1, 0, 1) if level == 0 else ():
        for z in (-1, 0, 1):
            if x or z:
                chip(m, (0.62, 0.95, 0.62), (x * (w / 2 - 0.12), -0.12, z * (l / 2 - 0.12)), rot(y=rng.uniform(-14, 14)), 70 + x * 3 + z, FIELD, ROCK, 0.12)
    if level:
        m.box((w - 0.1, 1.1, l - 0.1), (0, -0.25, 0), None, 0, colour="#5a5347", surf=DRYSTONE, rough=0.95)
    else:
        m.box((w - 0.5, 0.75, l - 0.5), (0, -0.1, 0), None, 0, colour="#2a261f", surf=PLASTER, rough=1)
    spot = slopes(m, w, l, eave, rise, 0.72, 0.62, SHINGLE, "#a49a8c", 5, level)
    if level < 2:
        stones_on(m, spot, w, l + 0.6, rng, 16 if level == 0 else 7)


def shelter_(m, level):
    """A lean-to, open in front, where cattle wait out the rain. Seven metres by three and a half."""
    rng = np.random.default_rng(55)
    w, l, front, back = 7.0, 3.6, 2.75, 1.95
    wood = {"surf": PLANKS, "rough": 0.94, "tint": grime(0, 0.9, 0.35, 0.16, 8)}
    b = 0
    tilt = math.degrees(math.atan2(front - back, l))
    for i, x in enumerate(np.linspace(-w / 2 + 0.1, w / 2 - 0.1, 4)):
        if level < 2 or i in (0, 3):
            pole(m, (x, -0.4, -l / 2 + 0.1), (x, front - 0.05, -l / 2 + 0.1), 0.085, (8, 5, 3)[level], shades(rng, DARKWOOD, 0.1), caps=False, tint=grime(0, 0.5, 0.4, 0.16, 9))
    # Boards behind and at the sides, upright, with a few gone.
    if level == 0:
        n = 34
        for i in range(n):
            if i in (7, 8, 23):
                continue
            x = -w / 2 + (i + 0.5) * w / n
            h = back + rng.uniform(-0.07, 0.02)
            m.box((w / n - 0.02, h, 0.028), (x, h / 2 + 0.05, l / 2), rot(z=rng.uniform(-1, 1)), b, colour=shades(rng, SILVER, 0.16), **wood)
        for s in (-1, 1):
            for i in range(16):
                z = -l / 2 + (i + 0.5) * l / 16
                h = front + (back - front) * (i + 0.5) / 16 - 0.06
                m.box((0.028, h, l / 16 - 0.02), (s * w / 2, h / 2 + 0.05, z), None, b, along=1, colour=shades(rng, SILVER, 0.16), **wood)
        for y in (0.6, 1.5):
            m.box((w, 0.1, 0.06), (0, y, l / 2 - 0.05), None, 0, colour=DARKWOOD, surf=TIMBER, rough=0.92)
        # A rack of hay, a bucket, dung and straw trodden into the floor.
        lump(m, (0.6, 0.0, 0.75), (2.1, 0.42, 0.75), 11, 6, HAYS[1], 12)
        m.lathe([(0.13, 0), (0.165, 0.30), (0.15, 0.30), (0.12, 0.03), (0, 0.03)], (-2.4, 0, -0.5), None, 12, colour="#8a8d8a", surf=WORN, rough=0.5, metal=0.5)
    else:
        for z, flip in ((l / 2, 1), (l / 2 - 0.02, -1)):
            m.add([(-w / 2, -0.2, z), (w / 2, -0.2, z), (w / 2, back, z), (-w / 2, back, z)], [(0, 1, 2, 3)[::flip]], uv=[(0, 0), (w, 0), (w, back), (0, back)], n=np.tile([0, 0, flip], (4, 1)), colour="#8a8072", **wood)
        for s in (-1, 1):
            for x, side in ((s * w / 2, s), (s * w / 2 - s * 0.02, -s)):
                m.add([(x, -0.2, -l / 2), (x, -0.2, l / 2), (x, back, l / 2), (x, front, -l / 2)], [(0, 1, 2, 3)], uv=[(0, 0), (l, 0), (l, back), (0, front)], n=np.tile([side, 0, 0], (4, 1)), colour="#8a8072", **wood)
        if level == 1:
            lump(m, (0.6, 0.0, 0.75), (2.1, 0.42, 0.75), 6, 3, HAYS[1], 12)
    long = (l + 1.0) / math.cos(math.radians(tilt))
    top = {"colour": "#b9b5ab", "surf": IRON, "rough": 0.6, "metal": 0.3}
    sheets = (7, 1, 1)[level]
    for i in range(sheets):
        x0, x1 = -w / 2 - 0.35 + i * (w + 0.7) / sheets, -w / 2 - 0.35 + (i + 1) * (w + 0.7) / sheets + (0.05 if level == 0 else 0)
        lift = rng.uniform(0, 0.03) if level == 0 else 0
        p = [[(x, front + 0.12 + lift + (0.10 - 0.0) - t * (l + 1.0) * math.tan(math.radians(tilt)), -l / 2 - 0.55 + t * (l + 1.0)) for x in (x0, x1)] for t in (0, 1)]
        uv = [[(x, -t * long) for x in (x0, x1)] for t in (0, 1)]
        m.grid(p, uv=uv, both=True, **{**top, "colour": shades(rng, "#b9b5ab", 0.12)})
    if level == 0:
        for z in np.linspace(-l / 2 + 0.1, l / 2 - 0.1, 4):
            y = front + (back - front) * (z + l / 2) / l + 0.05
            m.box((w + 0.4, 0.09, 0.07), (0, y, z), None, 0, colour=DARKWOOD, surf=TIMBER, rough=0.92)
        for x in (-2.6, 0.4, 2.7):
            chip(m, (0.4, 0.2, 0.34), (x, front - 0.02, -0.7), rot(x=tilt, y=20 * x), 330 + int(x * 3))


def ruin_(m, level):
    """A barn that burnt: a low stone wall, black posts, and what was the roof lying across them."""
    rng = np.random.default_rng(57)
    w, l = 5.6, 7.0
    soot = lambda v: (0.52 + 0.5 * noise3(v * 1.3, 4))[:, None] * np.ones(3)
    for turn, wide, far in ((0, w, l / 2), (180, w, l / 2), (90, l, w / 2), (-90, l, w / 2)):
        a = math.radians(turn)
        with m.put(far * math.sin(a), 0, -far * math.cos(a), turn):
            cols = (max(5, round(wide / 0.55)), 4, 2)[level]
            xs = np.linspace(-wide / 2 - 0.2, wide / 2 + 0.2, cols)
            hs = 0.62 + 0.55 * noise3(np.column_stack([xs * 0.8 + turn, xs * 0, xs * 0 + 3]), 3) - (0.55 * smooth(1.3, 0.6, np.abs(xs - 0.4)) if turn == 0 else 0)
            for z, flip in ((-0.24, False), (0.24, True)):
                p = np.array([np.stack([xs, np.full(cols, -0.4), np.full(cols, z)], 1), np.stack([xs, hs, np.full(cols, z * 0.85)], 1)])
                m.grid(p, uv=np.dstack([p[..., 0], p[..., 1]]), colour="#8f8676", surf=DRYSTONE, rough=0.95, tint=soot)
            m.grid([np.stack([xs, hs, np.full(cols, z * 0.85)], 1) for z in (-0.24, 0.24)], colour="#8f8676", surf=ROCK, rough=0.95, tint=soot)
    sides = (7, 4, 3)[level]
    burnt = {"colour": CHAR, "surf": TIMBER, "rough": 0.97}
    for i, (x, z) in enumerate(((-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1))):
        if level == 2 and i % 2:
            continue
        h = (2.5, 1.4, 1.9, 2.7, 2.2, 0.9)[i]
        x, z = x * (w / 2 - 0.35), z * (l / 2 - 0.35)
        m.tube([(x, -0.2, z), (x + rng.uniform(-0.12, 0.12), h, z + rng.uniform(-0.12, 0.12))], [0.11, 0.07], sides, smooth=60, **burnt)
    for i in range((9, 5, 2)[level]):
        x, z = rng.uniform(-1.6, 1.6), rng.uniform(-2.4, 2.4)
        long = rng.uniform(2.2, 4.4)
        a, tilt = rng.uniform(0, 6.28), rng.uniform(0.05, 0.42)
        e = vec(math.cos(a) * long / 2, math.sin(tilt) * long / 2, math.sin(a) * long / 2)
        c = vec(x, 0.25 + math.sin(tilt) * long / 2, z)
        m.tube([c - e, c + e], [0.085, 0.06], sides, smooth=60, **burnt)
    lump(m, (0.1, 0.0, 0.3), (w * 0.42, 0.36, l * 0.36), (12, 7, 4)[level], (6, 3, 2)[level], "#3a342d", 21, surf=PLASTER)
    for i in range((22, 0, 0)[level]):
        a, r = rng.uniform(0, 6.28), rng.uniform(0.2, 1)
        s = rng.uniform(0.15, 0.42)
        chip(m, (s * 1.3, s * 0.7, s), (math.cos(a) * r * w * 0.62, 0.05 + 0.25 * (1 - r), math.sin(a) * r * l * 0.6), rot(*rng.uniform(-30, 30, 3)), 400 + i, "#7b7265", tint=soot)


# ---- what grows on the fields and what is made of it


def lump(m, at, size, sides, rows, colour, seed, surf=HAY, square=0.8, sunk=0.0, **k):
    """A soft heap standing on the ground: half a ball, uneven."""
    v, uv = [], []
    for i in range(rows + 1):
        t = i / rows
        a = t * math.pi / 2
        for j in range(sides + 1):
            b = 2 * math.pi * j / sides
            q = vec(math.cos(a) ** square * math.cos(b), math.sin(a), math.cos(a) ** square * math.sin(b))
            v.append(q)
            uv.append((b * (size[0] + size[2]) / 2, t * (size[1] + max(size[0], size[2]) * 0.5)))
    v = np.array(v)
    p = v * np.array(size)
    around = np.column_stack([v[:, 0] * 1.9 + seed, v[:, 1] * 1.7, v[:, 2] * 1.9])
    p *= (1 + 0.32 * (noise3(around, seed) - 0.5))[:, None]
    p[:, 1] = np.where(v[:, 1] < 1e-6, -0.12, p[:, 1])
    c = sides + 1
    f = []
    for i in range(rows):
        for j in range(sides):
            q = (i * c + j, (i + 1) * c + j, (i + 1) * c + j + 1, i * c + j + 1)
            f.append(q if i < rows - 1 else (q[0], q[1], q[3]))
    m.add(p + vec(*at), f, uv=np.array(uv), colour=colour, surf=surf, rough=0.98, smooth=85, tint=lambda w: 0.84 + 0.32 * noise3(w * 2.3, seed + 5), **k)


def wisps(m, spots, rng, colour, long=0.3, wide=0.010, drop=0.55):
    """Stalks that stick out, so the edge of a heap is not a line. `spots` are places and which way is out."""
    v, f, n, c = [], [], [], []
    for p, out in spots:
        out = unit(vec(*out) + rng.normal(0, 0.45, 3))
        across = unit(np.cross(out, rng.normal(0, 1, 3)))
        q = long * rng.uniform(0.5, 1.2)
        tip = vec(*p) + out * q + vec(0, -drop * q, 0)
        i = len(v)
        v += [vec(*p) - across * wide, vec(*p) + across * wide, tip]
        f += [(i, i + 1, i + 2), (i + 2, i + 1, i)]
        up = unit(out + vec(0, 0.7, 0))
        n += [up] * 3
        c += [shades(rng, colour, 0.22)] * 3
    m.add(v, f, uv=[(a % 3 * 0.01, a * 0.013) for a in range(len(v))], n=n, colour=np.array(c), surf=HAY, rough=0.98)


def haycock_(m, level):
    """Hay hung on a pole to dry, clear of the ground, as tall as a man with his arm up."""
    rng = np.random.default_rng(61)
    sides, prof = (
        (12, [(0.30, 0.22), (0.60, 0.26), (0.73, 0.52), (0.70, 0.86), (0.60, 1.20), (0.46, 1.52), (0.29, 1.82), (0.12, 2.04), (0.03, 2.10)]),
        (7, [(0.40, 0.20), (0.74, 0.50), (0.60, 1.20), (0.29, 1.82), (0.02, 2.10)]),
        (5, [(0.60, 0.18), (0.68, 0.70), (0.42, 1.52), (0.02, 2.12)]),
    )[level]
    v, uv = [], []
    along = 0.0
    for i, (r, y) in enumerate(prof):
        if i:
            along += math.hypot(r - prof[i - 1][0], y - prof[i - 1][1])
        for j in range(sides + 1):
            b = 2 * math.pi * j / sides
            q = noise3(np.array([[math.cos(b) * 1.6 + 4, y * 1.9, math.sin(b) * 1.6 + 4]]), 6)[0] if level < 2 else 0.5
            k = r * (1 + 0.34 * (q - 0.5))
            sag = 0.10 * (q - 0.5) if level < 2 else 0
            v.append((k * math.cos(b), y + sag, k * math.sin(b)))
            uv.append((b * 0.62, -along))
    c = sides + 1
    f = [(i * c + j, (i + 1) * c + j, (i + 1) * c + j + 1, i * c + j + 1) for i in range(len(prof) - 1) for j in range(sides)]
    # Grey outside where rain has been at it, greener under the cap.
    tint = lambda p: (0.80 + 0.36 * noise3(p * 2.6, 9))[:, None] * (1 - 0.18 * smooth(1.2, 2.1, p[:, 1])[:, None] * np.array([0.6, 0.8, 1.0]))
    m.add(v, f, uv=np.array(uv), colour=HAYS[0], surf=HAY, rough=0.98, smooth=85, tint=tint, flag="cloth")
    pole(m, (0, -0.3, 0), (0.02, 2.36, 0.01), 0.036, (6, 4, 3)[level], DARKWOOD, caps=level == 0)
    if level == 0:
        spots = []
        for _ in range(170):
            b, i = rng.uniform(0, 6.283), rng.integers(1, len(prof) - 1)
            t = rng.random()
            r, y = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * t
            if rng.random() < 0.35:
                r, y = prof[1][0] * rng.uniform(0.6, 1), prof[1][1]
            spots.append(((r * 0.94 * math.cos(b), y, r * 0.94 * math.sin(b)), (math.cos(b), -0.6, math.sin(b))))
        wisps(m, spots, rng, HAYS[0], 0.24, 0.007)
        for b in (0.4, 2.0):
            pole(m, (-0.62 * math.cos(b), 0.34, -0.62 * math.sin(b)), (0.62 * math.cos(b), 0.40, 0.62 * math.sin(b)), 0.018, 5, DARKWOOD, caps=False)


# A haycock from the tip of its pole outwards and down: radius and height. What lies on it follows this.
OVER = [(0.0, 2.385), (0.045, 2.37), (0.07, 2.22), (0.14, 2.07), (0.31, 1.84), (0.48, 1.54), (0.62, 1.22), (0.73, 0.88), (0.77, 0.54), (0.78, 0.0)]


def draped(folds, loose, seed):
    """Where each point of a cloth comes to lie when somebody throws it over a haycock with its middle on the pole."""

    def at(u, v):
        s, b = math.hypot(u, v), math.atan2(v, u)
        gone = 0.0
        for (r0, y0), (r1, y1) in zip(OVER, OVER[1:]):
            step = math.hypot(r1 - r0, y1 - y0)
            t = min(1.0, (s - gone) / step)
            r, y = r0 + (r1 - r0) * t, y0 + (y1 - y0) * t
            gone += step
            if gone >= s:
                break
        # The hay under it has bumps of its own. See haycock_.
        bump = (noise3(np.array([[math.cos(b) * 1.6 + 4, y * 1.9, math.sin(b) * 1.6 + 4]]), 6)[0] - 0.5) * smooth(0.12, 0.5, s)
        # There is too much of it for a cone, so it stands away in folds. The deepest run down to the four corners.
        fold = 0.5 + 0.34 * math.cos(folds * b) + 0.16 * math.sin(3 * b + seed)
        r = r * (1 + 0.34 * bump) + 0.022 + loose * smooth(0.15, 1.0, s) * fold
        return vec(r * math.cos(b), y + 0.10 * bump + 0.012, r * math.sin(b))

    return at


def cloth(m, at, us, bands, look, both=True):
    """A cloth through `at(u, v)`, where u and v are metres on the cloth itself. Each band is one colour across it, with
    the places of its rows of corners."""
    d = 0.01
    for rows, colour in bands:
        steps = len(rows) - 1
        p = np.array([[at(u, v) for u in us] for v in rows])
        n = np.array([[unit(np.cross(at(u, v + d) - at(u, v - d), at(u + d, v) - at(u - d, v))) for u in us] for v in rows])
        uv = np.array([[(u, v) for u in us] for v in rows])
        for side in (1, -1) if both else (1,):
            w = len(us)
            f = [(i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1) for i in range(steps) for j in range(w - 1)]
            m.add(p.reshape(-1, 3), f if side > 0 else [q[::-1] for q in f], uv=uv.reshape(-1, 2), n=side * n.reshape(-1, 3), colour=colour, **look)


TENT, LINEN, STRIPE = "#b4b08e", "#efece3", "#a5473c"


def hat_(m, level):
    """A square cut out of an old mess tent, with a nut sewn into every corner so that the wind leaves it where it is."""
    half = 0.78
    look = {"surf": CANVAS, "rough": 0.96, "flag": "cloth", "tint": lambda p: 0.82 + 0.34 * noise3(p * 3.7, 15) - 0.10 * smooth(1.75, 1.45, p[:, 1])}
    at = draped((8, 4, 4)[level], (0.15, 0.13, 0.10)[level], 2.0)
    n = (16, 6, 2)[level]
    lines = np.linspace(-half, half, n + 1)
    cloth(m, at, lines, [(lines, TENT)], look, both=level == 0)
    if level:
        return
    for a in (-1, 1):
        for b in (-1, 1):
            q = at(a * (half - 0.03), b * (half - 0.03))
            out = unit(vec(a, 0, b))
            m.tube([q + 0.004 * out, q + 0.016 * out + vec(0, -0.045, 0)], 0.004, 4, caps=False, colour="#cfc6a6", surf=SACK)
            m.lathe([(0.013, -0.011), (0.028, -0.011), (0.028, 0.011), (0.013, 0.011), (0.013, -0.011)], q + 0.026 * out + vec(0, -0.070, 0), rot(y=-math.degrees(math.atan2(b, a))) @ rot(z=90), 6, colour="#8b8a84", surf=METAL, metal=0.75, rough=0.42, smooth=20)


# The best sheet of the house: two stripes at either end. On the grass, or over a haycock.
SHEET = (1.08, 1.24)
BANDS = [((-1.24, -1.12), LINEN), ((-1.12, -1.03), STRIPE), ((-1.03, -0.97), LINEN), ((-0.97, -0.94), STRIPE)]


def banded(rows):
    """The bands of the sheet from one end to the other, with these rows between the stripes."""
    return [*BANDS, (rows, LINEN), *[((-b, -a), c) for (a, b), c in BANDS[::-1]]]


def sheeted_(m, level):
    """The same, but white and too large, so that it looks like somebody playing ghost."""
    look = {"surf": CLOTH, "rough": 0.94, "flag": "cloth"}
    at = draped((8, 4, 4)[level], (0.17, 0.15, 0.12)[level], 4.0)
    n = (16, 6, 2)[level]
    bands = banded(np.linspace(-0.94, 0.94, (15, 7)[level])) if level < 2 else [((-1.24, 0, 1.24), LINEN)]
    cloth(m, at, np.linspace(-SHEET[0], SHEET[0], n + 1), bands, look, both=level == 0)


def sheet_(m, level):
    """It lies on the grass to show where to land. One can see where it has been folded in the cupboard."""
    ups, rows = (-0.36, 0.36), (-0.62, 0.0, 0.62)
    # A line of corners along every fold, and one to either side.
    lines = lambda steps, end, folds: np.array(sorted({round(float(q), 4) for q in [*np.linspace(-end, end, steps + 1), *[a + k * 0.05 for a in folds for k in (-1, 0, 1)]]}))

    def at(u, v):
        p = np.array([[u * 1.7 + 3, 0.4, v * 1.7], [u * 5 + 9, 2.4, v * 5]])
        q = noise3(p, 17)
        crease = sum(0.022 * max(0, 1 - abs(u - a) / 0.05) for a in ups) + sum(0.022 * max(0, 1 - abs(v - a) / 0.05) for a in rows)
        # Its edges hang down into the grass, and under the stones it lies flat.
        edge = max(abs(u) / SHEET[0], abs(v) / SHEET[1])
        low = 1 - 0.8 * smooth(0.86, 1.0, edge)
        return vec(u, (0.075 + 0.07 * (q[0] - 0.4) + 0.035 * (q[1] - 0.5) + crease) * low, v)

    look = {"surf": CLOTH, "rough": 0.94, "flag": "cloth"}
    if level == 0:
        cloth(m, at, lines(12, SHEET[0], ups), banded(lines(12, 0.94, rows)), look, both=False)
    elif level == 1:
        cloth(m, at, np.linspace(-SHEET[0], SHEET[0], 7), banded(np.linspace(-0.94, 0.94, 7)), look, both=False)
    else:
        cloth(m, at, (-SHEET[0], SHEET[0]), [((-1.24, 1.24), LINEN)], look, both=False)


def flown_(m, level):
    """A hat on its own way: a square of tent as the wind has it, with folds from corner to corner."""
    half = 0.76

    def at(u, v):
        q = noise3(np.array([[u * 1.3 + 5, 0.7, v * 1.3], [u * 3.1 + 2, 1.9, v * 3.1]]), 19)
        a, b = (u + v) / half, (u - v) / half
        return vec(u * 0.88, 0.14 + 0.10 * math.sin(2.3 * a + 0.6) + 0.06 * math.sin(3.4 * b) + 0.24 * (q[0] - 0.5) + 0.10 * (q[1] - 0.5), v * 0.88)

    lines = np.linspace(-half, half, (13, 6, 3)[level])
    cloth(m, at, lines, [(lines, TENT)], {"surf": CANVAS, "rough": 0.96, "flag": "cloth"}, both=True)


def cobble(m, size, at, r, seed, level, colour="#b3aa9b"):
    """A stone out of the river: worn round, flatter on some sides."""
    rng = np.random.default_rng(seed)
    d, f = ico((2, 1)[level])
    n = unit(rng.normal(0, 1, (6, 3)))
    o = rng.uniform(0.74, 0.96, 6)
    reach = np.where(d @ n.T > 0.05, o / np.maximum(d @ n.T, 0.05), 9.0).min(1)
    # Halfway between the ball and its flat sides, because the river has taken off the edges.
    p = d * (0.45 + 0.55 * np.minimum(reach, 1.0))[:, None] * (1 + 0.10 * (noise3(d * 1.9 + 5, seed) - 0.5))[:, None]
    c = np.asarray(hexc(colour)) * (0.88 + 0.24 * noise3(d * 2.6, seed + 7))[:, None]
    m.add(p * np.array(size) / 2 @ r.T + vec(*at), f, colour=np.clip(c, 0, 1), surf=ROCK, rough=0.88, smooth=50)
    m.nodes[m.at]["chunks"][-1]["local"] = p + rng.uniform(0, 4, 3)


def weights_(m, level):
    """What keeps the sheet there: three stones, and a clog, because there were only three."""
    rng = np.random.default_rng(91)
    x, z = SHEET[0] - 0.13, SHEET[1] - 0.13
    for i, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1))):
        r = rot(y=rng.uniform(0, 360), x=rng.uniform(-8, 8))
        size = (0.32 * rng.uniform(0.85, 1.2), 0.19, 0.26 * rng.uniform(0.85, 1.2))
        if level < 2:
            cobble(m, size, (a * x, 0.10, b * z), r, 95 + i, level)
        else:
            m.box(size, (a * x, 0.10, b * z), r, 0, colour="#b3aa9b", surf=ROCK, rough=0.94)
    if level:
        return
    wood = {"colour": "#b98f56", "surf": TIMBER, "rough": 0.7, "smooth": 60}
    with m.put(-x, 0.06, z, 118):
        # Heel to toe along -z, open on top.
        rings = [(0.115, 0.036, 0.050), (0.10, 0.044, 0.075), (0.04, 0.045, 0.078), (-0.02, 0.047, 0.074), (-0.07, 0.049, 0.070), (-0.115, 0.043, 0.062), (-0.15, 0.028, 0.058), (-0.168, 0.008, 0.066)]
        a = np.linspace(0, 2 * math.pi, 15)
        m.grid([[(w * math.cos(q), 0.03 + h * (0.5 + 0.5 * math.sin(q)), y) for q in a] for y, w, h in rings], both=True, **wood)
        m.ball((0.034, 0.006, 0.060), (0, 0.030 + 0.077, 0.055), None, 5, 12, colour="#2b2017", surf=PAINT, rough=0.95)


def stook_(m, level):
    """Eight sheaves of straw leaning against each other, and a ninth over them as a hat against the rain."""
    rng = np.random.default_rng(63)
    tint = lambda p: (0.80 + 0.32 * noise3(p * 3.1, 11))[:, None] * (1 - 0.24 * smooth(0.45, 0.0, p[:, 1]))[:, None]
    straw = {"surf": HAY, "rough": 0.97, "tint": tint, "flag": "cloth"}
    if level == 2:
        m.lathe([(0.66, -0.05), (0.33, 0.86)], (0, 0, 0), None, 5, colour=STRAW, smooth=50, **straw)
        m.lathe([(0.45, 0.80), (0.10, 1.30), (0.0, 1.46)], (0, 0, 0), rot(y=30), 5, colour=STRAW, smooth=50, **straw)
        return
    count = (8, 6)[level]
    for i in range(count):
        b = 2 * math.pi * i / count + rng.uniform(-0.08, 0.08)
        r = 0.52 * rng.uniform(0.94, 1.06)
        foot = vec(math.cos(b) * r, 0, math.sin(b) * r)
        lean = rot(y=-math.degrees(b)) @ rot(z=20 + rng.uniform(-3, 3))
        tie = rng.uniform(0.50, 0.62)
        # Loose at the foot, tied at the waist, spreading again above.
        prof = [(0.165, -0.04), (0.145, 0.24), (0.092, tie), (0.115, tie + 0.12), (0.165, 1.0), (0.05, 1.16)] if level == 0 else [(0.17, -0.04), (0.10, 0.58), (0.16, 1.0), (0.0, 1.15)]
        m.lathe(prof, foot, lean @ rot(y=rng.uniform(0, 360)), 8 if level == 0 else 4, colour=shades(rng, STRAW, 0.09), smooth=75, **straw)
        if level:
            continue
        m.lathe([(0.100, tie - 0.02), (0.112, tie), (0.106, tie + 0.03)], foot, lean, 8, colour="#a88f5e", surf=SACK, rough=0.98)
        spots = [(lean @ vec(0.15 * math.cos(a), rng.uniform(0.02, 0.2), 0.15 * math.sin(a)) + foot, lean @ vec(math.cos(a), -1.0, math.sin(a))) for a in rng.uniform(0, 6.283, 9)]
        wisps(m, spots, rng, STRAW, 0.20, 0.008, 0.3)
    # The hat: a sheaf turned over, its ears hanging down all round.
    hat = [(0.50, 0.86), (0.40, 1.04), (0.22, 1.24), (0.085, 1.40), (0.10, 1.50), (0.15, 1.66), (0.0, 1.62)] if level == 0 else [(0.48, 0.86), (0.24, 1.22), (0.085, 1.40), (0.13, 1.64), (0.0, 1.62)]
    sides = 14 if level == 0 else 7
    v, uv, along = [], [], 0.0
    for i, (r, y) in enumerate(hat):
        along += math.hypot(r - hat[i - 1][0], y - hat[i - 1][1]) if i else 0
        for j in range(sides + 1):
            q = 2 * math.pi * j / sides
            k = 1 + (0.16 * math.sin(j % sides * 2.4) if i == 0 else 0.05 * math.sin(j % sides * 1.7 + i))
            v.append((r * k * math.cos(q), y - (0.05 * math.sin(j % sides * 3.9) if i == 0 else 0), r * k * math.sin(q)))
            uv.append((q * 0.42, -along))
    c = sides + 1
    m.add(v, [(i * c + j, (i + 1) * c + j, (i + 1) * c + j + 1, i * c + j + 1) for i in range(len(hat) - 1) for j in range(sides)], uv=np.array(uv), colour=shades(rng, STRAW, 0.05), smooth=75, **straw)
    if level == 0:
        m.lathe([(0.094, 1.385), (0.107, 1.41), (0.10, 1.44)], (0, 0, 0), None, 9, colour="#a88f5e", surf=SACK, rough=0.98)
        ring = [(q, rng.uniform(0.40, 0.52), rng.uniform(0.86, 1.02)) for q in rng.uniform(0, 6.283, 70)]
        wisps(m, [((r * math.cos(q), y, r * math.sin(q)), (0.7 * math.cos(q), -1.0, 0.7 * math.sin(q))) for q, r, y in ring], rng, STRAW, 0.22, 0.010, 0.35)
        wisps(m, [((0.12 * math.cos(q), 1.62, 0.12 * math.sin(q)), (0.6 * math.cos(q), 1.0, 0.6 * math.sin(q))) for q in rng.uniform(0, 6.283, 16)], rng, STRAW, 0.15, 0.007, 0.1)


def strewn_(m, level):
    """What a rotor leaves of a haycock: a ragged mat of hay on the grass, tufts around it, and the pole it hung on."""
    rng = np.random.default_rng(65)
    look = {"colour": HAYS[0], "surf": HAY, "rough": 0.98, "smooth": 80, "tint": lambda p: 0.80 + 0.40 * noise3(p * 2.4, 12), "flag": "cloth"}

    def reach(b):
        """How far the mat goes in one direction: tongues of hay with grass between them."""
        q = noise3(np.array([[math.cos(b) * 2.3 + 2, 0.5, math.sin(b) * 2.3], [math.cos(b) * 5 + 7, 1.5, math.sin(b) * 5]]), 8)
        return 1.25 + 1.5 * (q[0] - 0.5) + 0.7 * (q[1] - 0.5)

    def thick(x, z, t):
        q = noise3(np.array([[x * 2.2, 3.1, z * 2.2]]), 10)[0]
        return 0.26 * (1 - t) ** 0.8 + 0.24 * max(0, q - 0.42) * (1 - t**4)

    sides, rings = ((26, 5), (11, 2), (7, 1))[level]
    v, uv = [], []
    for i in range(rings + 1):
        t = i / rings
        for j in range(sides + 1):
            b = 2 * math.pi * (j % sides) / sides
            x, z = t * reach(b) * math.cos(b), t * reach(b) * math.sin(b)
            v.append((x, thick(x, z, t) if i < rings else -0.05, z))
            uv.append((x, z))
    c = sides + 1
    f = [(i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j) for i in range(rings) for j in range(sides)]
    f = [q if i >= sides else (q[0], q[2], q[3]) for i, q in enumerate(f)]
    m.add(v, f, uv=np.array(uv), **look)
    # The same pole as in the whole one, so that it can stand inside it.
    pole(m, (0, -0.3, 0), (0.02, 2.36, 0.01), 0.036, (6, 4, 3)[level], DARKWOOD, caps=level == 0)
    if level == 2:
        return
    tufts = []
    for i in range((9, 4)[level]):
        b, r = rng.uniform(0, 6.283), rng.uniform(1.2, 2.3)
        w = rng.uniform(0.24, 0.5)
        x, z = r * math.cos(b), r * math.sin(b)
        lump(m, (x, 0.0, z), (w, w * 0.3, w * rng.uniform(0.6, 1)), 7 if level == 0 else 5, 2 if level == 0 else 1, HAYS[0], 200 + i, flag="cloth")
        tufts += [((x + 0.8 * w * math.cos(q), w * rng.uniform(0.02, 0.24), z + 0.7 * w * math.sin(q)), (math.cos(q), rng.uniform(0, 0.7), math.sin(q))) for q in rng.uniform(0, 6.283, 16)]
    if level == 0:
        for b in (0.4, 2.0):
            pole(m, (-0.62 * math.cos(b), 0.34, -0.62 * math.sin(b)), (0.62 * math.cos(b), 0.40, 0.62 * math.sin(b)), 0.018, 5, DARKWOOD, caps=False)
        spots = []
        for i in range(260):
            b = rng.uniform(0, 6.283)
            # Most of them lie along the edge, where the mat would end in a line.
            t = rng.uniform(0.82, 1.0) if i % 3 else rng.uniform(0.1, 0.9)
            x, z = t * reach(b) * math.cos(b), t * reach(b) * math.sin(b)
            spots.append(((x, thick(x, z, t) + 0.012, z), (math.cos(b), 0.12 + 0.3 * rng.random(), math.sin(b))))
        for _ in range(70):
            b, r = rng.uniform(0, 6.283), rng.uniform(1.2, 2.7)
            spots.append(((r * math.cos(b), 0.03, r * math.sin(b)), (rng.normal(), 0.2, rng.normal())))
        # A little still hangs from the pole.
        spots += [((0.0, 0.2 + 2.0 * t, 0.0), (rng.normal(), -0.8, rng.normal())) for t in rng.uniform(0.15, 0.8, 26)]
        wisps(m, spots + tufts, rng, HAYS[2], 0.40, 0.015, 0.35)


def scattered_(m, level):
    """Sheaves that fell over, every one its own way."""
    rng = np.random.default_rng(67)
    straw = {"surf": HAY, "rough": 0.97, "tint": lambda p: 0.80 + 0.32 * noise3(p * 3.1, 13), "flag": "cloth"}
    for i in range((9, 7, 4)[level]):
        b = 2 * math.pi * i / 9 * (1 if level < 2 else 2.2) + rng.uniform(-0.3, 0.3)
        r = rng.uniform(0.25, 0.95)
        lie = rot(y=-math.degrees(b) + rng.uniform(-50, 50)) @ rot(z=-88 + rng.uniform(-5, 6))
        at = vec(math.cos(b) * r, 0.13 + 0.10 * (i % 3 == 0), math.sin(b) * r)
        prof = [(0.165, -0.04), (0.145, 0.24), (0.092, 0.55), (0.115, 0.68), (0.175, 1.0), (0.05, 1.16)] if level == 0 else [(0.17, -0.04), (0.10, 0.58), (0.17, 1.0), (0.0, 1.15)]
        m.lathe(prof, at - lie @ vec(0, 0.55, 0), lie @ rot(y=rng.uniform(0, 360)), 8 if level == 0 else 4, colour=shades(rng, STRAW, 0.09), smooth=75, **straw)
        if level == 0:
            m.lathe([(0.100, 0.53), (0.112, 0.55), (0.106, 0.58)], at - lie @ vec(0, 0.55, 0), lie, 8, colour="#a88f5e", surf=SACK, rough=0.98)
    if level == 0:
        spots = [((r * math.cos(b), 0.03, r * math.sin(b)), (math.cos(b), 0.3, math.sin(b))) for b, r in zip(rng.uniform(0, 6.283, 110), rng.uniform(0.3, 1.7, 110))]
        wisps(m, spots, rng, STRAW, 0.32, 0.009, 0.3)


# ---- stones


def ico(level):
    """A ball of triangles, each about as large as the next."""
    g = (1 + 5**0.5) / 2
    v = unit(np.array([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)], dtype=float))
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(level):
        v, mid, out = list(v), {}, []

        def half(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                mid[k] = len(v)
                v.append(unit(v[a] + v[b]))
            return mid[k]

        for a, b, c in f:
            x, y, z = half(a, b), half(b, c), half(c, a)
            out += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        v, f = np.array(v), out
    return np.array(v), f


def boulder_(m, level, seed, size, cuts):
    """A rock that broke along flat faces and has been weathering since. About a third of it is in the ground."""
    rng = np.random.default_rng(seed)
    d, f = ico((3, 2, 1)[level])
    n = unit(rng.normal(0, 1, (cuts, 3)) * [1, 0.8, 1])
    o = rng.uniform(0.66, 1.0, cuts)
    with np.errstate(divide="ignore"):
        reach = np.where(d @ n.T > 0.05, o / np.maximum(d @ n.T, 0.05), 9.0).min(1)
    p = d * np.minimum(reach, 1.12)[:, None]
    p *= (1 + 0.13 * (noise3(d * 2.4 + 5, seed) - 0.5) + (0.06 * (noise3(d * 6.0 + 5, seed + 1) - 0.5) if level == 0 else 0))[:, None]
    p = p * np.array(size) + vec(0, size[1] * 0.34, 0)
    # Moss where it is flat on top, damp earth around the foot.
    up = smooth(0.35, 0.85, unit(p - vec(0, size[1] * 0.3, 0))[:, 1])
    moss = up * smooth(0.45, 0.7, noise3(p * 1.4, seed + 3)) * 0.7
    c = np.asarray(hexc("#a19a8d")) * (0.86 + 0.26 * noise3(p * 0.9, seed + 7))[:, None]
    c = c * (1 - moss[:, None]) + hexc("#5f6638") * moss[:, None]
    c = c * (1 - 0.35 * smooth(0.28, 0.0, p[:, 1]))[:, None]
    m.add(p, f, colour=np.clip(c, 0, 1), surf=ROCK, rough=0.93, smooth=26 if level < 2 else 40)


def cairn_(m, level):
    """Stones carried off the field, one at a time, for two hundred years."""
    rng = np.random.default_rng(71)
    if level == 2:
        lump(m, (0, 0, 0), (1.62, 0.80, 1.28), 6, 2, FIELD, 15, surf=ROCK)
        return
    lump(m, (0, 0, 0), (1.42, 0.62, 1.08) if level == 0 else (1.55, 0.72, 1.22), (12, 9)[level], (5, 3)[level], "#827a6c" if level == 0 else FIELD, 15, surf=ROCK)
    # Laid from the edge upwards, the big ones first.
    n = (104, 22)[level]
    for i in range(n):
        t = i / n
        r = math.sqrt(1 - t) * rng.uniform(0.92, 1.05)
        a = i * 2.39996 + rng.uniform(-0.2, 0.2)
        s = rng.uniform(0.24, 0.46) * (1.12 - 0.35 * t) * (1 if level == 0 else 1.9)
        y = 0.70 * (1 - r**2.2) + s * 0.05
        chip(m, (s * 1.25, s * 0.78, s), (1.55 * r * math.cos(a), max(y, 0.04), 1.2 * r * math.sin(a)), rot(*rng.uniform(-28, 28, 3)), 500 + i)


# ---- things left standing


def trough_(m, level):
    """A hollowed log full of rain, with a pipe that used to run."""
    rng = np.random.default_rng(73)
    old = grime(0, 0.5, 0.45, 0.18, 12)
    long, r = 2.6, 0.29
    n = (9, 5, 3)[level]
    a = np.linspace(0, math.pi, n)
    skin = np.array([[(x, 0.52 - r * math.sin(q), -r * math.cos(q)) for q in a] for x in (-long / 2, long / 2)])
    m.grid(skin, uv=np.array([[(q * r, x) for q in a] for x in (-long / 2, long / 2)]), colour="#7a6f5f", surf=TIMBER, rough=0.93, tint=old)
    for s in (-1, 1):
        ring = [(s * long / 2, 0.52 - r * math.sin(q), -r * math.cos(q)) for q in a]
        m.add(ring, [tuple(range(n))[::s]], colour="#8d8170", surf=PAINT, rough=0.95, n=np.tile([s, 0, 0], (n, 1)))
        m.box((long, 0.05, 0.07), (0, 0.52, s * (r - 0.03)), None, 0, colour="#8d8170", surf=TIMBER, rough=0.93)
    m.add([(-long / 2 + 0.12, 0.47, -r + 0.05), (long / 2 - 0.12, 0.47, -r + 0.05), (long / 2 - 0.12, 0.47, r - 0.05), (-long / 2 + 0.12, 0.47, r - 0.05)], [(3, 2, 1, 0)], n=np.tile([0, 1, 0], (4, 1)), colour="#1c2624", surf=PAINT, rough=0.03)
    if level == 2:
        return
    for x in (-0.8, 0.8):
        m.box((0.24, 0.3, 0.6), (x, 0.10, 0), None, 0.02 if level == 0 else 0, colour=FIELD, surf=ROCK, rough=0.95)
    pole(m, (1.62, -0.3, 0), (1.62, 1.12, 0), 0.075, 8 if level == 0 else 4, DARKWOOD)
    if level == 0:
        m.tube([(1.60, 0.92, 0), (1.40, 0.95, 0), (1.18, 0.88, 0)], 0.022, 7, colour="#5d5a52", surf=WORN, rough=0.6, metal=0.5)
        for i in range(5):
            chip(m, (0.34, 0.14, 0.28), (rng.uniform(-1.5, 1.7), 0.01, rng.uniform(0.3, 0.6) * rng.choice([-1, 1])), rot(y=rng.uniform(0, 90)), 560 + i)


def wagon_(m, level, lame=False):
    """A hay cart with ladder sides, left half loaded. The shafts point at -z. A lame one has lost a wheel."""
    rng = np.random.default_rng(77)
    wood = {"surf": TIMBER, "rough": 0.92, "tint": grime(0, 1.0, 0.3, 0.14, 13)}
    sides = (7, 4, 3)[level]
    for z, r in ((-1.25, 0.44), (1.2, 0.52)):
        for s in (-1, 1):
            if lame and s > 0 and z > 0:
                continue
            at = (s * 0.82, r, z)
            if level == 0:
                rim = [(r - 0.075, -0.035), (r, -0.04), (r, 0.04), (r - 0.075, 0.035), (r - 0.075, -0.035)]
                m.lathe(rim, at, rot(z=90), 20, colour="#6d6252", smooth=30, **wood)
                m.lathe([(r + 0.002, -0.033), (r + 0.010, -0.03), (r + 0.010, 0.03), (r + 0.002, 0.033)], at, rot(z=90), 20, colour="#4c3f36", surf=WORN, rough=0.7, metal=0.4)
                m.lathe([(0, -0.12), (0.07, -0.11), (0.085, 0), (0.07, 0.11), (0, 0.12)], at, rot(z=90), 9, colour="#6d6252", **wood)
                for i in range(10):
                    a = i * math.pi / 5 + 0.2
                    m.tube([vec(*at) + vec(0, 0.07 * math.cos(a), 0.07 * math.sin(a)), vec(*at) + vec(0, (r - 0.06) * math.cos(a), (r - 0.06) * math.sin(a))], 0.019, 4, caps=False, colour="#746957", **wood)
            else:
                m.lathe([(r, -0.04), (r, 0.04)], at, rot(z=90), (0, 9, 5)[level], colour="#5d5346", smooth=60, **wood)
                for side in (-1, 1):
                    n = (0, 9, 5)[level]
                    m.add([vec(*at) + vec(side * 0.035, r * math.cos(q), r * math.sin(q)) for q in np.linspace(0, 2 * math.pi, n + 1)[:-1]], [tuple(range(n))[::side]], colour="#4d453b", n=np.tile([side, 0, 0], (n, 1)), **wood)
        if level < 2:
            m.tube([(-0.84, r, z), (0.84, r, z)], 0.045, sides, colour=DARKWOOD, **wood)
    if lame:
        # A chopping block holds the axle up, and the wheel leans beside it with three spokes and a piece of its rim gone.
        m.lathe([(0.20, -0.05), (0.19, 0.08), (0.185, 0.46), (0.0, 0.47)], (0.74, 0, 1.2), rot(y=20), (11, 7, 5)[level], colour="#8d7c62", surf=TIMBER, rough=0.95, smooth=50)
        r = 0.52
        lean = rot(y=6) @ rot(z=76)
        at = vec(1.02, r * 0.97, 0.28)
        on = lambda q, w: at + lean @ vec(w * math.sin(q), 0, w * math.cos(q))
        if level == 0:
            arc = np.linspace(0.95, 2 * math.pi, 18)
            m.tube([on(q, r - 0.035) for q in arc], 0.040, 5, colour="#6d6252", **wood)
            m.tube([on(q, r + 0.004) for q in arc], 0.036, 4, colour="#4c3f36", surf=WORN, rough=0.7, metal=0.4)
            m.lathe([(0, -0.12), (0.07, -0.11), (0.085, 0), (0.07, 0.11), (0, 0.12)], at, lean, 9, colour="#6d6252", **wood)
            for i in range(10):
                q = i * math.pi / 5 + 0.2
                if q > 1.0:
                    m.tube([on(q, 0.07), on(q, r - 0.06)], 0.019, 4, caps=False, colour="#746957", **wood)
            # One of the spokes lies in the grass.
            m.tube([(1.62, 0.035, 0.72), (1.95, 0.05, 0.44)], 0.019, 5, colour="#8b7f6a", **wood)
        else:
            n = (0, 9, 5)[level]
            for side in (-1, 1):
                m.add([on(q, r) + lean @ vec(0, side * 0.035, 0) for q in np.linspace(0, 2 * math.pi, n + 1)[:-1]], [tuple(range(n))[::side]], colour="#4d453b", n=np.tile(lean @ vec(0, side, 0), (n, 1)), **wood)
    m.box((0.10, 0.10, 3.6), (0, 0.66, -0.05), None, 0, colour=DARKWOOD, **wood)
    m.box((1.15, 0.05, 3.5), (0, 0.80, 0), None, 0, along=2, colour="#837764", surf=PLANKS, rough=0.93)
    for s in (-1, 1):
        # Ladders that lean outwards.
        for h in (0.0, 0.62) if level < 2 else (0.62,):
            pole(m, (s * (0.58 + h * 0.42), 0.88 + h, -1.8), (s * (0.58 + h * 0.42), 0.92 + h, 1.85), 0.032, sides, shades(rng, SILVER, 0.1), caps=False)
        for i in range((12, 6, 0)[level]):
            z = -1.7 + i * 3.45 / ((12, 6, 1)[level] - 1)
            m.tube([(s * 0.58, 0.88, z), (s * 0.85, 1.52, z)], 0.017, max(3, sides - 3), caps=False, colour=shades(rng, SILVER, 0.12), **wood)
    lump(m, (0, 0.82, 0.55), (0.80, 1.15, 1.35), (13, 8, 5)[level], (7, 4, 2)[level], HAYS[2], 31, square=0.6)
    if level == 0:
        spots = []
        for _ in range(110):
            a, t = rng.uniform(0, 6.283), rng.uniform(0.05, 1.2)
            q = vec(0.8 * math.cos(t) ** 0.6 * math.cos(a), 0.82 + 1.15 * math.sin(t), 0.55 + 1.35 * math.cos(t) ** 0.6 * math.sin(a))
            spots.append((q * 1.0, (math.cos(a), 0.2, math.sin(a))))
        wisps(m, spots, rng, HAYS[2], 0.30, 0.009)
        # A fork left standing in it.
        m.tube([(0.2, 1.5, 0.2), (0.52, 3.0, -0.12)], 0.017, 6, colour="#8a6a42", surf=TIMBER, rough=0.85)
    if level < 2:
        for s in (-1, 1):
            m.tube([(s * 0.12, 0.62, -1.6), (s * 0.36, 0.34, -3.0), (s * 0.40, 0.10, -4.1)], [0.05, 0.045, 0.035], sides, colour=DARKWOOD, **wood)


def scarecrow_(m, level):
    """Two poles, an army coat nobody needed any more, and a bucket for a head."""
    rng = np.random.default_rng(79)
    s6 = 7 if level == 0 else 4
    pole(m, (0, -0.3, 0), (0.03, 1.92, 0), 0.03, s6, SILVER, caps=False)
    pole(m, (-0.78, 1.42, 0), (0.78, 1.48, 0), 0.022, s6, SILVER, caps=False)
    coat = {"surf": CLOTH, "rough": 0.96, "flag": "cloth", "tint": grime(0.4, 1.3, 0.3, 0.2, 14)}
    n = 11 if level == 0 else 6
    a = np.linspace(0, 2 * math.pi, n)
    rows = [(1.56, 0.10, 0.07), (1.46, 0.23, 0.11), (1.15, 0.21, 0.13), (0.82, 0.27, 0.17), (0.52, 0.33, 0.21)]
    p = np.array([[(w * math.cos(q) * (1 + 0.06 * math.sin(q * 5 + y * 4)), y - (0.05 * math.sin(q * 4) if i == 4 else 0), d * math.sin(q)) for q in a] for i, (y, w, d) in enumerate(rows)])
    m.grid(p, both=True, colour="#6a6a4c", **coat)
    for s in (-1, 1):
        q = np.linspace(0, 2 * math.pi, 7 if level == 0 else 5)
        arm = np.array([[(s * x, 1.44 + r * math.sin(b) - 0.05 * (x - 0.2), r * 0.8 * math.cos(b)) for b in q] for x, r in ((0.18, 0.12), (0.45, 0.085), (0.74, 0.075))])
        m.grid(arm, both=True, colour="#62634a", **coat)
    m.lathe([(0.12, 1.66), (0.135, 1.68), (0.105, 1.94), (0, 1.945)], (0.03, 0, 0), None, 12 if level == 0 else 6, colour="#8d8f88", surf=WORN, rough=0.6, metal=0.4)
    if level == 0:
        spots = [((s * 0.76, 1.44, 0), (s, -0.2, 0)) for s in (-1, 1) for _ in range(9)] + [((rng.uniform(-0.1, 0.1), 1.60, rng.uniform(-0.05, 0.05)), (rng.normal(), 0.3, rng.normal())) for _ in range(12)]
        wisps(m, spots, rng, HAYS[2], 0.2, 0.008)


def trunks_(m, level):
    """Felled trees, cut to length and stacked beside the wood."""
    rng = np.random.default_rng(83)
    long, r = 4.4, 0.19
    k = 0
    for row in range(3):
        for i in range(5 - row):
            z = (i - (4 - row) / 2) * r * 2.04
            y = r * 0.92 + row * r * 1.74
            q = r * rng.uniform(0.84, 1.06)
            off = rng.uniform(-0.16, 0.16)
            sides = (10, 6, 4)[level]
            if level == 2 and 0 < i < 4 - row and row < 2:
                continue
            m.tube([(-long / 2 + off, y, z), (long / 2 + off, y + 0.01, z)], [q, q * 0.93], sides, caps=False, colour=shades(rng, "#85776a", 0.14), surf=TIMBER, rough=0.97, smooth=60)
            for s in (-1, 1):
                a = np.linspace(0, 2 * math.pi, sides + 1)[:-1]
                w = q * (1 if s < 0 else 0.93)
                m.add([(s * long / 2 + off, y + w * math.sin(b), z + w * math.cos(b)) for b in a], [tuple(range(sides))[::-s]], colour=shades(rng, "#cdb48c", 0.1), surf=PAINT, rough=0.95, n=np.tile([s, 0, 0], (sides, 1)))
            k += 1


KINDS = {
    "wall": wall_,
    "wall-fallen": lambda m, n: wall_(m, n, True),
    "fence": fence_,
    "fence-fallen": lambda m, n: fence_(m, n, True),
    "gate": gate_,
    "barn": barn_,
    "shelter": shelter_,
    "ruin": ruin_,
    "haycock": haycock_,
    "stook": stook_,
    "boulder": lambda m, n: boulder_(m, n, 5, (1.05, 0.80, 0.86), 15),
    "slab": lambda m, n: boulder_(m, n, 11, (1.35, 0.55, 0.95), 12),
    "cairn": cairn_,
    "trough": trough_,
    "wagon": wagon_,
    "scarecrow": scarecrow_,
    "trunks": trunks_,
    "wagon-lame": lambda m, n: wagon_(m, n, True),
    # Not in farm.ts: what is left of a haycock and of a stook.
    "haycock-strewn": strewn_,
    "stook-strewn": scattered_,
    # What people have put over a haycock, one that the wind has taken again, and where the sheet was before.
    "haycock-hat": hat_,
    "hat-flown": flown_,
    "haycock-sheet": sheeted_,
    "sheet": sheet_,
    "sheet-stones": weights_,
}


def build():
    m = Model()
    # They are never all in one place, so they must not shade each other.
    m.apart = True
    for name, make in KINDS.items():
        for n, level in enumerate(LEVELS):
            m.node(f"{name}-{level}")
            make(m, n)
    return m
