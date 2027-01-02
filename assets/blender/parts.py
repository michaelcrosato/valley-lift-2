"""Parts shared by the camp, the town and the freight: tents, crates, sandbags, drums, trucks, walls, roofs."""

import json
import math
import os

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
from solid import *  # noqa: E402, F403
from solid import hexc, rot, unit, vec  # noqa: E402

FEATURES = os.path.join(HERE, "..", "..", "src", "features")
WOOD, OLDWOOD, OLIVE, KHAKI = "#b89a6c", "#8f8472", "#5a5f3e", "#8d8260"
STEEL, IRONGREY, BLACK, ORANGE = "#8b8d8a", "#4a4c4a", "#23241f", "#d9731f"
DARK = "#10130f"  # a room behind a window without glass


def layout(feature, name="layout"):
    with open(os.path.join(FEATURES, feature, f"{name}.json"), encoding="utf-8") as f:
        return json.load(f)


# ---- dirt and wear


def smooth(a, b, x):
    t = np.clip((np.asarray(x) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise3(p, seed=0):
    """Smooth noise from 0 to 1, one lump a metre."""
    p = np.asarray(p, dtype=np.float64)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = np.zeros(len(p))
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                n = (i[:, 0] + dx) * 374761393 + (i[:, 1] + dy) * 668265263 + (i[:, 2] + dz) * 974634777 + seed * 1274126177
                n = (n ^ (n >> 13)) * 1274126177
                n = (n ^ (n >> 16)) & 0xFFFF
                w = np.where(dx, f[:, 0], 1 - f[:, 0]) * np.where(dy, f[:, 1], 1 - f[:, 1]) * np.where(dz, f[:, 2], 1 - f[:, 2])
                out += w * n / 65535
    return out


def grime(low=0.0, high=0.7, amount=0.35, vary=0.14, seed=0, mud=(0.86, 0.74, 0.58)):
    """Splashed earth near the ground and uneven fading everywhere."""

    def f(v):
        n = noise3(v * 1.7, seed)
        a = amount * smooth(high, low, v[:, 1] - 0.3 * (n - 0.5))
        k = 1 + vary * (noise3(v * 0.6, seed + 1) - 0.5) * 2 + 0.08 * (n - 0.5)
        return k[:, None] * (1 - a[:, None] * (1 - np.array(mud) * 0.72))

    return f


def shades(rng, colour, by=0.08):
    """A colour a little lighter, darker, warmer or cooler than the given one."""
    c = hexc(colour) if isinstance(colour, str) else np.asarray(colour)
    return np.clip(c * (1 + rng.uniform(-by, by)) * (1 + rng.uniform(-by / 3, by / 3, 3)), 0, 1)


def cuts(points, step):
    """Sorted places with no gap longer than step."""
    points = sorted({round(float(p), 4) for p in points})
    out = [points[0]]
    for a, b in zip(points[:-1], points[1:]):
        n = max(1, math.ceil((b - a) / step - 0.05))
        out += [a + (b - a) * i / n for i in range(1, n + 1)]
    return np.array(out)


# ---- cloth


def tent(m, w, h, l, side, colour, door=None, seed=0, fly=0.0, trim=None):
    """A ridge tent facing -z on its own patch of ground. `door` is how wide the front stands open."""
    rng = np.random.default_rng(seed)
    trim = trim or shades(rng, colour, 0.12)
    k = {"surf": CANVAS, "rough": 0.93, "flag": "cloth", "smooth": 80}
    dirt = grime(0, 0.6, 0.45, 0.16, seed)
    poles = max(2, round(l / 2.4))
    pitch = l / poles
    nz = max(8, round(l / 0.28))
    z = np.linspace(-l / 2, l / 2, nz + 1)
    ridge = h - 0.05 * np.abs(np.sin(np.pi * (z + l / 2) / pitch))

    def hang(t, zz):
        """How far the roof cloth sinks between the ridge and the wall."""
        return (0.07 + 0.05 * np.abs(np.sin(np.pi * (zz + l / 2) / pitch))) * np.sin(np.pi * t)

    def edge(zz):
        return 0.04 * np.abs(np.sin(np.pi * (zz + l / 2) / (pitch / 2)))

    def roof(t, zz, rdg):
        """Height and half width at t: 0 the ridge, 1 the eave."""
        y = rdg + (side - rdg) * t - hang(t, zz) - edge(zz) * t
        x = (w / 2) * t
        return x, y

    for s in (-1, 1):
        t = np.linspace(0, 1, 9)
        p = np.zeros((len(z), len(t), 3))
        for i, zz in enumerate(z):
            x, y = roof(t, zz, ridge[i])
            p[i] = np.stack([s * x, y, np.full(len(t), zz)], 1)
        m.grid(p, both=True, colour=colour, tint=dirt, **k)
        # The wall below, loose at the foot.
        u = np.linspace(0, 1, 6)
        q = np.zeros((len(z), len(u), 3))
        for i, zz in enumerate(z):
            top = roof(np.array([1.0]), zz, ridge[i])[1][0] + 0.03
            wave = 0.045 * math.sin(zz * 5.1 + s * 2 + seed) + 0.03 * math.sin(zz * 11.3 + seed * 3)
            q[i] = np.stack([s * (w / 2 - 0.05 + u * (0.10 + wave)), top * (1 - u), np.full(len(u), zz)], 1)
        m.grid(q, both=True, colour=colour, tint=dirt, **k)
        # The strip that hangs over the join.
        e = np.zeros((len(z), 2, 3))
        for i, zz in enumerate(z):
            y = roof(np.array([1.0]), zz, ridge[i])[1][0]
            e[i] = [[s * (w / 2 + 0.01), y + 0.012, zz], [s * (w / 2 + 0.10), y - 0.17 - 0.03 * abs(math.sin(zz * 9)), zz]]
        m.grid(e, both=True, colour=trim, tint=dirt, **k)
        # Ropes and pegs.
        for i in range(poles * 2 + 1):
            zz = -l / 2 + i * pitch / 2
            y = side - 0.02
            m.tube([(s * (w / 2 + 0.05), y, zz), (s * (w / 2 + 1.15), 0.03, zz * 1.04)], 0.007, 4, caps=False, colour="#cfc6a6", surf=SACK)
            m.box((0.05, 0.26, 0.05), (s * (w / 2 + 1.17), 0.06, zz * 1.04), rot(z=s * 18), 0, colour=OLDWOOD, surf=PLANKS, rough=0.9)

    for end in (-1, 1):
        zz = end * l / 2
        rdg = ridge[0]
        half = (door or 0) / 2 if end < 0 else 0
        for s in (-1, 1):
            x = np.linspace(half * s, s * w / 2 * 0.995, 9)
            p = np.zeros((len(x), 9, 3))
            for i, xx in enumerate(x):
                top = roof(np.array([abs(xx) / (w / 2)]), zz, rdg)[1][0]
                u = np.linspace(0, 1, 9)
                fold = end * (0.02 + 0.045 * math.sin(xx * 7 + seed) * math.sin(xx * 2.1))
                p[i] = np.stack([np.full(9, xx), top * (1 - u), zz + fold * u + end * 0.06 * u * u], 1)
            m.grid(p, both=True, colour=colour, tint=dirt, **k)
            if half:
                # The flap, tied back in a bundle.
                a = np.linspace(0, 1, 7)
                b = np.linspace(0, 1, 6)
                f = np.zeros((7, 6, 3))
                for i, u in enumerate(a):
                    pinch = 0.45 + 0.55 * abs(u - 0.62) / 0.62
                    for j, r in enumerate(b):
                        f[i, j] = [s * (half + 0.42 * r * pinch), 2.0 * (1 - u) + 0.05, zz - 0.05 - 0.05 * math.sin(r * 9 + seed) - 0.03 * r]
                m.grid(f, both=True, colour=trim, tint=dirt, **k)
        if half:
            x = np.linspace(-half, half, 9)
            top = [roof(np.array([abs(a) / (w / 2)]), zz, rdg)[1][0] for a in x]
            m.grid([[(a, b, zz) for a, b in zip(x, top)], [(a, min(b - 0.02, 2.02), zz - 0.02) for a, b in zip(x, top)]], both=True, colour=colour, tint=dirt, **k)
        m.tube([(0, 0, zz + end * 0.06), (0, h + 0.16, zz + end * 0.06)], 0.035, 8, colour=OLDWOOD, surf=PLANKS, rough=0.8)
        for s in (-1, 1):
            m.tube([(0, h + 0.02, zz), (s * 0.9, 0.03, zz + end * 1.9)], 0.007, 4, caps=False, colour="#cfc6a6", surf=SACK)

    # Mended places.
    for _ in range(round(l)):
        s, t, zz = rng.choice([-1, 1]), rng.uniform(0.15, 0.85), rng.uniform(-l / 2 + 0.5, l / 2 - 0.5)
        a, b = rng.uniform(0.12, 0.3, 2)
        p = np.zeros((3, 3, 3))
        for i, dz in enumerate((-a, 0, a)):
            for j, dt in enumerate((-b, 0, b)):
                tt = np.clip(t + dt / (w / 2 * 1.3), 0, 1)
                x, y = roof(np.array([tt]), zz + dz, np.interp(zz + dz, z, ridge))
                p[i, j] = [s * x[0] + s * 0.008, y[0] + 0.012, zz + dz]
        m.grid(p, both=True, colour=shades(rng, trim, 0.25), tint=dirt, **k)

    if fly:
        # A sheet carried forward over the doorway on two poles.
        n = 9
        p = np.zeros((n, n, 3))
        for i, a in enumerate(np.linspace(-1, 1, n)):
            for j, b in enumerate(np.linspace(0, 1, n)):
                dip = 0.16 * math.sin(math.pi * b) * (1 - 0.4 * a * a) + 0.05 * abs(math.sin(a * 5))
                p[i, j] = [a * (w / 2 - 0.3 + 0.25 * b), h * 0.86 - 0.32 * b - dip - 0.18 * a * a, -l / 2 - 0.05 - fly * b]
        m.grid(p, both=True, colour=trim, tint=dirt, **k)
        for s in (-1, 1):
            x, zz = s * (w / 2 - 0.1), -l / 2 - fly
            m.tube([(x, 0, zz), (x, h * 0.86 - 0.42, zz)], 0.03, 8, colour=OLDWOOD, surf=PLANKS, rough=0.8)
            m.tube([(x, h * 0.86 - 0.46, zz), (x + s * 0.9, 0.03, zz - 1.1)], 0.007, 4, caps=False, colour="#cfc6a6", surf=SACK)


def blanket(m, points, colour, thick=0.0, **k):
    """A loose sheet through a grid of points."""
    k = {"surf": CLOTH, "rough": 0.95, "flag": "cloth", **k}
    m.grid(points, both=True, colour=colour, **k)


# ---- freight


def crate(m, size, colour=WOOD, seed=0, mark=None, rope=True):
    """A plank box on skids, standing on the ground."""
    rng = np.random.default_rng(seed)
    w, h, l = size
    t = 0.028
    k = {"surf": PLANKS, "rough": 0.82, "tint": grime(0, 0.3, 0.25, 0.12, seed)}
    y = 0.07
    # The boards between the frame. Their corners stop at the frame's edge, where light still reaches them.
    side = shades(rng, colour)
    # Dark just under the frame, light a little further in.
    lines = lambda size: [-size + 0.08, -size + 0.125, size - 0.125, size - 0.08]
    mid, tall = y + (h - 0.07) / 2, (h - 0.07) / 2
    for s in (-1, 1):
        m.grid([[(a, mid + v, s * (l / 2 - t)) for a in lines(w / 2)] for v in lines(tall)], flip=s < 0, colour=side, smooth=1, **k)
        m.grid([[(s * (w / 2 - t), mid + v, a) for a in lines(l / 2)] for v in lines(tall)], flip=s > 0, colour=side, smooth=1, **k)
    m.box((w - 0.01, 0.02, l - 0.01), (0, h - 0.012, 0), None, 0.004, colour=side, **k)
    for s in (-1, 1):
        m.box((0.09, 0.07, l), (s * (w / 2 - 0.1), 0.035, 0), None, 0, colour=shades(rng, OLDWOOD), **k)
    b = 0.085
    edge = shades(rng, colour, 0.05) * 0.93
    for s in (-1, 1):
        for yy in (y + b / 2, h - b / 2):
            m.box((w, b, t), (0, yy, s * (l / 2 - t / 2)), None, 0.004, colour=edge, **k)
            m.box((t, b, l - 2 * t), (s * (w / 2 - t / 2), yy, 0), None, 0.004, colour=edge, **k)
        for q in (-1, 1):
            m.box((b, h - 0.07 - 2 * b, t), (q * (w / 2 - b / 2), y + (h - 0.07) / 2, s * (l / 2 - t / 2)), None, 0.004, colour=edge, **k)
            m.box((t, h - 0.07 - 2 * b, b), (s * (w / 2 - t / 2), y + (h - 0.07) / 2, q * (l / 2 - t - b / 2)), None, 0.004, colour=edge, **k)
    if rope:
        for s in (-1, 1):
            a = [(math.cos(q) * 0.13, h * 0.62 - 0.10 * math.sin(q), s * (l / 2 + 0.012 + 0.03 * math.sin(q))) for q in np.linspace(0, math.pi, 7)]
            m.tube(a, 0.013, 5, colour="#a98f5e", surf=SACK, rough=0.95)
    if mark:
        for s in (-1, 1):
            mark(m, (s * (w / 2 + 0.002), y + (h - 0.07) / 2, 0), rot(y=90 * s), min(h * 0.5, l * 0.45))


def hand(m, at, r, size, colour=ORANGE, back="#e9e4d6", **kind):
    """The sign of Open Hands: an open palm on a pale disc. Lies in the x-y plane of r, facing its +z."""

    def flat(points, z, c, **k):
        p = np.column_stack([np.asarray(points) * size, np.full(len(points), z)])
        m.add(p @ r.T + vec(*at), [tuple(range(len(p)))], colour=c, surf=PAINT, rough=0.7, n=np.tile(r @ vec(0, 0, 1), (len(p), 1)), **kind, **k)

    if back:
        flat([(0.5 * math.cos(a), 0.5 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 25)[:-1]], 0.002, back)

    def finger(x, y, a, long, wide):
        c, s = math.cos(a), math.sin(a)
        q = [(-wide, 0), (wide, 0)] + [(wide * math.cos(b), long + wide * math.sin(b)) for b in np.linspace(0, math.pi, 6)]
        flat([(x + u * c + v * s, y - u * s + v * c) for u, v in q], 0.005, colour)

    flat([(-0.15, -0.27), (0.13, -0.27), (0.17, -0.12), (0.155, 0.04), (-0.155, 0.04), (-0.17, -0.12)], 0.006, colour)
    for x, a, long in ((-0.118, -0.20, 0.19), (-0.040, -0.05, 0.245), (0.040, 0.07, 0.23), (0.116, 0.22, 0.17)):
        finger(x, 0.02, a, long, 0.033)
    finger(0.12, -0.14, 0.95, 0.19, 0.036)


def bag(m, at, turn=0.0, tip=0.0, colour="#a89f83", size=(0.56, 0.17, 0.32), seed=0):
    """One sandbag."""
    v, uv = [], []
    rows, sides = 5, 9
    for i in range(rows + 1):
        a = math.pi * i / rows
        for j in range(sides + 1):
            b = 2 * math.pi * j / sides
            p = np.array([math.sin(a) * math.cos(b), math.cos(a), math.sin(a) * math.sin(b)])
            p = np.sign(p) * np.abs(p) ** (0.55, 0.75, 0.62)
            v.append(p * np.array(size) / 2)
            uv.append([p[0] * size[0] / 2 + seed * 0.37, p[2] * size[2] / 2 + p[1] * size[1] / 2 + seed * 0.21])
    w = sides + 1
    f = []
    for i in range(rows):
        for j in range(sides):
            a, b, c, d = i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j
            f.append((a, b, c) if i == rows - 1 else (b, c, d) if i == 0 else (a, b, c, d))
    m.add(np.array(v) @ rot(z=tip, y=turn).T + vec(*at), f, uv=np.array(uv), colour=colour, surf=SACK, rough=0.96, smooth=85)


def bags(m, w, h, d, seed=0):
    """A wall of sandbags along x."""
    rng = np.random.default_rng(seed)
    rows = max(2, round(h / 0.155))
    for i in range(rows):
        y = 0.075 + i * h / rows
        n = round(w / 0.54)
        shift = 0.27 * (i % 2)
        across = i % 3 == 2
        short = 0.12 * i
        for j in range(n + (0 if i % 2 else 1)):
            x = -w / 2 + shift + j * 0.54
            if abs(x) > w / 2 - short:
                continue
            for z in ((0,) if across else (-d * 0.24, d * 0.24)):
                turn = (90 if across else 0) + rng.uniform(-9, 9)
                c = shades(rng, "#aca387", 0.13)
                size = (0.60 if not across else d * 0.95, 0.19, 0.36) if not across else (d * 0.98, 0.19, 0.52)
                bag(m, (x + rng.uniform(-0.03, 0.03), y + rng.uniform(-0.01, 0.015), z + rng.uniform(-0.03, 0.03)), turn, rng.uniform(-4, 4), c, size, int(rng.integers(99)))


DRUM = [(0, 0.03), (0.275, 0.03), (0.285, 0), (0.29, 0.015), (0.285, 0.05), (0.285, 0.28), (0.297, 0.295), (0.285, 0.31), (0.285, 0.57), (0.297, 0.585), (0.285, 0.60), (0.285, 0.84), (0.29, 0.875), (0.283, 0.885), (0.272, 0.86), (0, 0.86)]


def drum(m, at=(0, 0, 0), r=None, colour=OLIVE, seed=0):
    m.lathe(DRUM, at, r, 18, colour=colour, surf=WORN, rough=0.55, metal=0.1, smooth=35, tint=grime(0, 0.4, 0.3, 0.1, seed))
    q = np.eye(3) if r is None else r
    for x, z, s in ((0.18, 0.06, 0.035), (-0.17, -0.09, 0.022)):
        m.lathe([(s, 0), (s, 0.02), (0, 0.022)], vec(*at) + q @ vec(x, 0.86, z), r, 8, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)


# Whose the drums of lamp oil were before: the paint of four owners.
OIL = ("#6a6c4b", "#7f4330", "#7d786c", "#a07c39")


def drop(high):
    """The outline of a drop, its point up and 0 in its middle, as rows of (y, half its width) from below."""
    round_ = high * 0.31
    base = -high / 2
    rows = []
    for t in np.linspace(0, 1, 13):
        y = high * t
        if y <= round_ * 1.25:
            w = math.sqrt(max(round_**2 - (y - round_) ** 2, 0.0))
        else:
            # From there the sides run in to the point, hollow at the end.
            k = (y - round_ * 1.25) / (high - round_ * 1.25)
            w = round_ * math.sqrt(1 - 0.25**2) * (1 - k) ** 1.15
        rows.append((base + y, w))
    return rows


def oil_drum(m, k, at=(0, 0, 0), r=None, sides=24):
    """A drum of lamp oil that has seen a few cellars: dented, rusty at its edges, and with a white drop on its lid and on
    its side. `k` says which of the four it is. It stands on 0 and is 0.885 m tall, 0.298 m from its middle to a rib."""
    rng = np.random.default_rng(520 + k)
    rib = lambda y: [(0.285, y - 0.017), (0.298, y - 0.006), (0.298, y + 0.006), (0.285, y + 0.017)]
    ribs = (0.295, 0.590)
    profile = [(0, 0.028), (0.274, 0.028), (0.283, 0.0), (0.291, 0.010), (0.285, 0.040), (0.285, 0.095), (0.285, 0.165), (0.285, 0.230)]
    profile += [*rib(ribs[0]), (0.285, 0.375), (0.285, 0.440), (0.285, 0.510), *rib(ribs[1]), (0.285, 0.655), (0.285, 0.715), (0.285, 0.790)]
    profile += [(0.285, 0.842), (0.291, 0.872), (0.284, 0.885), (0.273, 0.862), (0, 0.862)]
    dents = [(rng.uniform(0, 2 * math.pi), rng.choice((0.165, 0.44, 0.715)) + rng.uniform(-0.04, 0.04), rng.uniform(0.09, 0.15), rng.uniform(0.014, 0.030)) for _ in range(4)]
    with m.put(*at, r=np.eye(3) if r is None else r):
        m.lathe(profile, sides=sides, colour=OIL[k], surf=WORN, rough=0.5, metal=0.1, smooth=35)
        steel = m.nodes[m.at]["chunks"][-1]
        p = steel["local"].copy()
        away = np.hypot(p[:, 0], p[:, 2])
        side = away > 0.28
        for a, y, wide, deep in dents:
            d = (p[:, 0] - 0.285 * math.cos(a)) ** 2 + (p[:, 1] - y) ** 2 + (p[:, 2] - 0.285 * math.sin(a)) ** 2
            p -= np.column_stack([p[:, 0], 0 * away, p[:, 2]]) / np.maximum(away, 0.1)[:, None] * (deep * np.exp(-d / wide**2) * side)[:, None]
        # Rust where it is set down and where it is rolled.
        edge = np.where(side, np.minimum.reduce([np.abs(p[:, 1] - e) for e in (0.0, *ribs, 0.885)]), 0.05)
        rust = np.clip(1.1 * smooth(0.055, 0.0, edge) * smooth(0.25, 0.75, noise3(p * 8, 524 + k)) + 0.55 * smooth(0.60, 0.80, noise3(p * 6, 528 + k)), 0, 0.8)
        fade = 0.86 + 0.26 * noise3(p * 3.0, 532 + k)
        steel["c"] = np.clip(steel["c"] * fade[:, None] * (1 - rust[:, None]) + np.asarray(hexc("#543726")) * rust[:, None], 0, 1)
        turned, moved = m.frame
        steel["local"], steel["v"] = p, p @ turned.T + moved
        for x, z, s in ((0.18, 0.06, 0.035), (-0.17, -0.09, 0.022)):
            m.lathe([(s, 0), (s, 0.016), (s * 0.8, 0.020), (0, 0.020)], (x, 0.862, z), None, 10, colour="#9c8a58", surf=METAL, metal=0.8, rough=0.4)
        white = {"colour": "#d8d1bd", "surf": WORN, "rough": 0.65, "tint": lambda v: 0.80 + 0.3 * noise3(v * 14, 536 + k), "least": 0.5}
        rows = drop(0.27)
        across = np.linspace(-1, 1, 7)
        m.grid([[(u * w, 0.8645, -y) for u in across] for y, w in rows], **white)
        a0 = rng.uniform(0, 2 * math.pi)
        wall = [[(0.2885 * math.cos(a0 + u * w / 0.285), 0.442 + y, 0.2885 * math.sin(a0 + u * w / 0.285)) for u in across] for y, w in drop(0.215)]
        m.grid(wall, **white)


def can(m, at, turn=0.0, colour=OLIVE):
    """A jerrycan."""
    with m.put(*at, turn):
        m.box((0.16, 0.42, 0.34), (0, 0.21, 0), None, 0.03, colour=colour, surf=WORN, rough=0.5, metal=0.1)
        for x in (-0.05, 0, 0.05):
            m.tube([(x, 0.42, -0.09), (x, 0.47, -0.07), (x, 0.47, 0.09), (x, 0.42, 0.11)], 0.009, 5, colour=colour, surf=PAINT, rough=0.5)
        m.lathe([(0.026, 0), (0.026, 0.05), (0, 0.055)], (0, 0.41, -0.13), rot(x=-28), 8, colour=BLACK, surf=METAL, metal=0.4, rough=0.5)


def pallet(m, w=1.2, l=1.0, at=(0, 0, 0), turn=0.0, seed=0):
    rng = np.random.default_rng(seed)
    k = {"surf": PLANKS, "rough": 0.88, "tint": grime(0, 0.2, 0.3, 0.1, seed)}
    with m.put(*at, turn):
        for x in (-w / 2 + 0.05, 0, w / 2 - 0.05):
            m.box((0.09, 0.09, l), (x, 0.065, 0), None, 0, colour=shades(rng, OLDWOOD), **k)
        n = 6
        for i in range(n):
            z = -l / 2 + 0.06 + i * (l - 0.12) / (n - 1)
            m.box((w, 0.022, 0.115), (rng.uniform(-0.01, 0.01), 0.122, z), rot(y=rng.uniform(-1, 1)), 0.003, colour=shades(rng, "#a8977a", 0.13), **k)
        for z in (-l / 2 + 0.06, 0, l / 2 - 0.06):
            m.box((w, 0.02, 0.1), (0, 0.01, z), None, 0, colour=shades(rng, OLDWOOD), **k)


# ---- machines


def wheel(m, at, side, radius=0.5, width=0.24, colour=OLIVE, turn=0.0):
    """A tyre on a rim. `side` is +1 or -1: which way the hub looks along x."""
    r, w = radius, width / 2
    q = rot(z=-90 * side, y=turn)
    tyre = [(r * 0.58, -w * 0.8), (r * 0.80, -w), (r * 0.95, -w * 0.86), (r, -w * 0.6), (r, w * 0.6), (r * 0.95, w * 0.86), (r * 0.80, w), (r * 0.58, w * 0.8)]
    m.lathe(tyre, at, q, 24, colour="#2a2a28", surf=RUBBER, rough=0.9, smooth=40, tint=grime(0, 1.2, 0.3, 0.1))
    rim = [(r * 0.60, w * 0.78), (r * 0.55, w * 0.80), (r * 0.52, w * 0.30), (r * 0.34, w * 0.10), (r * 0.30, w * 0.45), (r * 0.16, w * 0.62), (0, w * 0.64)]
    m.lathe(rim, at, q, 18, colour=colour, surf=WORN, rough=0.5, metal=0.1, smooth=30)
    for i in range(6):
        a = i * math.pi / 3
        m.box((0.03, 0.03, 0.03), vec(*at) + q @ vec(math.cos(a) * r * 0.25, w * 0.5, math.sin(a) * r * 0.25), q, 0, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)
    # Tread blocks.
    for i in range(22):
        a = 2 * math.pi * i / 22
        p = q @ vec(math.cos(a) * r, 0, math.sin(a) * r)
        m.box((0.05, width * 0.96, 0.07), vec(*at) + p, q @ rot(y=-math.degrees(a)), 0, colour="#232321", surf=RUBBER, rough=0.9)


def truck(m, colour=OLIVE, cover=None, mark=None, seed=0, load=None):
    """An old four-wheel-drive lorry, 2.3 wide, 6.2 long, facing -z."""
    rng = np.random.default_rng(seed)
    dirt = grime(0.35, 1.5, 0.5, 0.12, seed)
    body = {"colour": colour, "surf": WORN, "rough": 0.52, "metal": 0.05, "tint": dirt}
    dark = {"colour": "#2b2c29", "surf": PAINT, "rough": 0.75, "tint": dirt}
    for s in (-1, 1):
        m.box((0.09, 0.2, 5.7), (s * 0.42, 0.78, 0.1), None, 0.01, **dark)
        wheel(m, (s * 0.94, 0.5, -1.95), s, 0.5, 0.26, colour)
        wheel(m, (s * 0.98, 0.5, 1.55), s, 0.5, 0.26, colour)
        wheel(m, (s * 0.68, 0.5, 1.55), s, 0.5, 0.26, colour)
        # Leaf springs and fuel tank.
        m.box((0.07, 0.05, 1.1), (s * 0.55, 0.66, -1.95), None, 0, **dark)
        m.box((0.07, 0.05, 1.2), (s * 0.55, 0.66, 1.55), None, 0, **dark)
    for z in (-1.95, 1.55):
        m.tube([(-0.85, 0.5, z), (0.85, 0.5, z)], 0.07, 8, **dark)
        m.ball((0.2, 0.19, 0.2), (0.1, 0.5, z), None, 6, 10, **dark)
    m.lathe([(0, 0), (0.24, 0), (0.24, 0.8), (0, 0.8)], (-0.82, 0.78, 0.05), rot(x=90), 14, **{**body, "colour": shades(rng, colour, 0.2)})

    # Bonnet: narrower at the front, with a rounded top.
    n = 11
    rows = []
    for z, half, top in ((-2.92, 0.50, 1.40), (-2.86, 0.54, 1.45), (-2.2, 0.60, 1.52), (-1.52, 0.68, 1.60)):
        ring = [(half * math.cos(a), top - 0.34 + 0.34 * max(0, math.sin(a)) ** 0.6, z) for a in np.linspace(0, math.pi, n)]
        rows.append([(half, 0.85, z), *ring, (-half, 0.85, z)])
    m.grid(np.array(rows), **body)
    m.slab([(-0.5, 0.82), (0.5, 0.82), (0.5, 1.2), (0.42, 1.36), (0.2, 1.41), (-0.2, 1.41), (-0.42, 1.36), (-0.5, 1.2)], 0.06, (0, 0, -2.93), None, 0.015, **body)
    for i in range(9):
        m.box((0.045, 0.42, 0.03), (-0.32 + i * 0.08, 1.08, -2.975), None, 0, **dark)
    m.box((2.1, 0.2, 0.12), (0, 0.72, -3.08), None, 0.02, **body)
    for s in (-1, 1):
        # Flat-topped wings with a turned-down front.
        w = [(-3.0, 0.88), (-2.95, 1.06), (-2.72, 1.14), (-1.55, 1.14), (-1.38, 0.98), (-1.28, 0.72)]
        p = np.array([[(s * 0.56, y, z), (s * 1.14, y - 0.02, z), (s * 1.15, y - 0.13, z)] for z, y in w])
        m.grid(p, both=True, **{**body, "smooth": 50})
        m.lathe([(0, -0.09), (0.09, -0.06), (0.125, 0.0), (0.13, 0.03), (0.115, 0.035)], (s * 0.82, 1.06, -3.02), rot(x=-90), 14, **{**body, "surf": PAINT})
        m.lathe([(0.112, 0), (0.06, 0.03), (0, 0.04)], (s * 0.82, 1.06, -3.05), rot(x=-90), 14, colour="#d9dcd6", surf=PAINT, rough=0.12, metal=0.3)

    # Cab, from sheets with window openings.
    lo, hi, z0, z1 = 0.95, 2.36, -1.52, -0.08
    for s in (-1, 1):
        with m.put(s * 1.02, 0, (z0 + z1) / 2, 90 * s):
            half = (z1 - z0) / 2
            # Along this wall, x runs towards the front on one side and the back on the other.
            f = s
            panel(m, [(-half, lo), (half, lo), (half, hi), (-half, hi)], (-half + 0.14 + (0.1 if f > 0 else 0), 1.68, half - 0.14 - (0.1 if f < 0 else 0), 2.2), 0.05, **body)
            m.box((1.02, 0.02, 0.02), (0, 1.60, -0.03), None, 0, **body)
            m.box((0.02, 0.62, 0.02), (f * 0.52, 1.28, -0.03), None, 0, **dark)
            m.box((0.14, 0.03, 0.04), (-f * 0.4, 1.5, -0.05), None, 0.008, colour=STEEL, surf=METAL, metal=0.8, rough=0.4)
            m.grid([[(-half + 0.12, 1.66, 0.02), (half - 0.12, 1.66, 0.02)], [(-half + 0.12, 2.22, 0.02), (half - 0.12, 2.22, 0.02)]], colour="#1d2422", surf=PAINT, rough=0.06, metal=0.2, flag="glass")
        m.box((0.5, 0.05, 0.3), (s * 1.0, 0.62, -0.75), None, 0.01, **dark)
        m.tube([(s * 1.03, 1.5, -1.45), (s * 1.28, 1.62, -1.5), (s * 1.28, 2.05, -1.5), (s * 1.03, 2.1, -1.45)], 0.012, 5, **dark)
        m.box((0.16, 0.24, 0.03), (s * 1.28, 1.84, -1.5), rot(y=-8 * s), 0.008, **dark)
    with m.put(0, 0, z1):
        panel(m, [(-1.02, lo), (1.02, lo), (1.02, hi), (-1.02, hi)], (-0.4, 1.75, 0.4, 2.15), 0.04, **body)
    # Windscreen in two halves, leaning back a little.
    lean = rot(x=8)
    with m.put(0, 1.60, z0, r=lean):
        for s in (-1, 1):
            panel(m, [(s * 0.0, 0), (s * 1.02, 0), (s * 1.0, 0.78), (0, 0.78)], (min(s * 0.05, s * 0.94), 0.07, max(s * 0.05, s * 0.94), 0.68), 0.04, **body)
            m.tube([(s * 0.25, 0.03, -0.05), (s * 0.55, 0.42, -0.05)], 0.008, 4, **dark)
        m.grid([[(-0.97, 0.05, 0.015), (0.97, 0.05, 0.015)], [(-0.97, 0.70, 0.015), (0.97, 0.70, 0.015)]], colour="#1d2422", surf=PAINT, rough=0.06, flag="glass")
    m.box((2.04, 0.68, 0.06), (0, 1.28, z0 + 0.02), None, 0.01, **body)
    xs = np.linspace(-1, 1, 9)
    m.grid(np.array([[(x * 1.05, hi + 0.10 * (1 - x**4) - (0.03 if i in (0, 4) else 0), z) for x in xs] for i, z in enumerate((z0 + 0.03, z0 + 0.2, -0.8, -0.2, z1 + 0.05))]), both=True, **{**body, "colour": shades(rng, colour, 0.12)})
    # Seats and wheel, seen through the glass.
    m.box((1.8, 0.18, 0.5), (0, 1.32, -0.5), None, 0.03, colour="#3b352a", surf=CANVAS, rough=0.9)
    m.box((1.8, 0.55, 0.12), (0, 1.62, -0.2), rot(x=-8), 0.03, colour="#3b352a", surf=CANVAS, rough=0.9)
    m.tube([(-0.5 + 0.2 * math.cos(a), 1.68 + 0.19 * math.sin(a), -1.02 + 0.07 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 15)], 0.014, 5, caps=False, **dark)

    # Bed with drop sides.
    boards = {"surf": PLANKS, "rough": 0.85, "tint": grime(0.7, 1.4, 0.35, 0.14, seed)}
    m.box((2.2, 0.09, 3.1), (0, 1.12, 1.55), None, 0.01, along=2, colour="#8b7b60", **boards)
    for z in (0.35, 1.1, 1.95, 2.8):
        m.box((2.1, 0.1, 0.08), (0, 1.03, z), None, 0, **dark)
    for s in (-1, 1):
        for i in range(3):
            m.box((0.03, 0.16, 3.1), (s * 1.09, 1.26 + i * 0.175, 1.55), None, 0.004, colour=shades(rng, colour, 0.08), surf=PLANKS, rough=0.7, tint=dirt)
        for z in (0.08, 0.85, 1.6, 2.35, 3.05):
            m.box((0.05, 0.56, 0.06), (s * 1.12, 1.4, z), None, 0, **body)
        m.box((0.5, 0.34, 0.02), (s * 0.84, 0.42, 2.25), None, 0, colour="#232321", surf=RUBBER, rough=0.95)
        m.box((0.12, 0.09, 0.05), (s * 0.95, 0.98, 3.12), None, 0.01, colour="#7c1d12", surf=PAINT, rough=0.25)
    for i in range(3):
        for z in (0.03, 3.1):
            m.box((2.16, 0.16, 0.03), (0, 1.26 + i * 0.175, z), None, 0.004, colour=shades(rng, colour, 0.08), surf=PLANKS, rough=0.7, tint=dirt)
    if cover:
        a = np.linspace(0, 1, 15)
        prof = np.array([(-1.12 + 0.03 * math.sin(math.pi * u), 1.25 + u * 0.85) for u in np.linspace(0, 1, 5)] + [(-1.1 * math.cos(q), 2.1 + 0.42 * math.sin(q) ** 0.8) for q in np.linspace(0.12, math.pi - 0.12, 11)] + [(1.12 - 0.03 * math.sin(math.pi * u), 2.1 - u * 0.85) for u in np.linspace(0, 1, 5)])
        zs = np.linspace(0.0, 3.14, 15)
        p = np.array([[(x * (1 - 0.022 * (1 - abs(math.cos(z / 3.14 * 4 * math.pi)))), y - (0.05 * (1 - abs(math.cos(z / 3.14 * 4 * math.pi))) if y > 2.1 else 0), z) for x, y in prof] for z in zs])
        k = {"surf": CANVAS, "rough": 0.93, "smooth": 80, "tint": dirt}
        m.grid(p, both=True, colour=cover, flag="cloth", **k)
        m.slab([(x, y) for x, y in prof], 0.02, (0, 0, 0.02), None, colour=cover, **k)
        drop = np.array([[(x, 1.35 + (2.42 - 0.35 * abs(x) ** 3 - 1.35) * u, 3.13 + 0.03 * math.sin(x * 9)) for x in np.linspace(-1.05, 1.05, 12)] for u in np.linspace(0, 1, 4)])
        m.grid(drop, both=True, colour=shades(rng, cover, 0.1), flag="cloth", **k)
        if mark:
            for s in (-1, 1):
                mark(m, (s * 1.135, 1.78, 1.6), rot(y=90 * s), 0.8)
    if load:
        load(m)


def panel(m, outline, hole, thick, **k):
    """A sheet with a square opening. The outline has four corners, anticlockwise from the lower left."""
    o = sorted(outline, key=lambda p: (p[1], p[0]))
    (bl, br), (tl, tr) = sorted(o[:2]), sorted(o[2:])
    x0, y0, x1, y1 = hole
    inner = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    outer = [bl, br, tr, tl]
    v = [(x, y, z) for z in (-thick / 2, thick / 2) for x, y in (*outer, *inner)]
    f = []
    for i in range(4):
        j = (i + 1) % 4
        f += [(i, 4 + i, 4 + j, j), (8 + i, 8 + j, 12 + j, 12 + i), (4 + i, 12 + i, 12 + j, 4 + j), (i, j, 8 + j, 8 + i)]
    m.add(v, f, **{**k, "smooth": 30})


# ---- buildings


def wall(m, w, h, holes=(), gable=0.0, step=1.1, deep=0.24, top=None, thick=0.0, **k):
    """An outside wall in the x-y plane, standing on 0 and facing -z, with openings (x0, y0, x1, y1). `gable` is how much
    higher its middle is. `top` cuts it off at a ragged height, and then it needs a thickness."""
    xs = cuts([-w / 2, w / 2] + [x for q in holes for x in (q[0], q[2])], step)
    ys = cuts([0, h] + [y for q in holes for y in (q[1], q[3])], step)
    if top is None:
        lid = np.full(len(xs), np.inf)
    else:
        xs = cuts(xs, 0.45)
        ys = cuts(ys, 0.6)
        lid = np.array([top(x) for x in xs])
    nx = len(xs)

    def inside(x, y):
        return any(a < x < c and b < y < d for a, b, c, d in holes)

    # The corners of an opening lie under its lintel and its frame. Without a limit the wall round it would go black.
    on = lambda x, y: any(min(abs(x - a), abs(x - c)) < 1e-6 and b - 1e-6 <= y <= d + 1e-6 or min(abs(y - b), abs(y - d)) < 1e-6 and a - 1e-6 <= x <= c + 1e-6 for a, b, c, d in holes)
    for z, turned in ((0.0, False), (thick, True)) if thick else ((0.0, False),):
        v = [(x, min(y, lid[i]), z) for y in ys for i, x in enumerate(xs)]
        open_ = [0.62 if on(x, y) else 0.0 for y in ys for x in xs]
        f = []
        for j in range(len(ys) - 1):
            for i in range(nx - 1):
                if inside((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2) or (ys[j] >= lid[i] and ys[j] >= lid[i + 1]):
                    continue
                q = (j * nx + i, (j + 1) * nx + i, (j + 1) * nx + i + 1, j * nx + i + 1)
                f.append(q[::-1] if turned else q)
        m.add(v, f, least=open_, **k)
    # The depth of the wall, seen at the sides of every opening. Without it you look past the frame into the house.
    for x0, y0, x1, y1 in holes:
        d, high = thick or deep, y1 if top is None else min(y1, top(x0), top(x1))
        if high <= y0:
            continue
        m.add([(x0, y0, 0), (x0, high, 0), (x0, high, d), (x0, y0, d)], [(0, 1, 2, 3)], **k)
        m.add([(x1, y0, 0), (x1, y0, d), (x1, high, d), (x1, high, 0)], [(0, 1, 2, 3)], **k)
        m.add([(x0, y0, 0), (x0, y0, d), (x1, y0, d), (x1, y0, 0)], [(0, 1, 2, 3)], **k)
        if high == y1:
            m.add([(x0, y1, 0), (x1, y1, 0), (x1, y1, d), (x0, y1, d)], [(0, 1, 2, 3)], **k)
    if thick:
        for i in range(nx - 1):
            mid = (xs[i] + xs[i + 1]) / 2
            y0, y1 = min(lid[i], h), min(lid[i + 1], h)
            if inside(mid, min(y0, y1) - 0.05):
                continue
            m.add([(xs[i], y0, 0), (xs[i], y0, thick), (xs[i + 1], y1, thick), (xs[i + 1], y1, 0)], [(0, 1, 2, 3)], **{**k, "surf": STONE})
        for s, i in ((-1, 0), (1, nx - 1)):
            y = min(lid[i], h)
            m.add([(s * w / 2, 0, 0), (s * w / 2, 0, thick), (s * w / 2, y, thick), (s * w / 2, y, 0)], [(0, 1, 2, 3)], **k)
    if gable:
        n = max(2, math.ceil(gable / step))
        cols = max(2, math.ceil(w / step))
        v, f = [], []
        for j in range(n + 1):
            t = j / n
            v += [((-w / 2 + w * i / cols) * (1 - t), h + gable * t, 0) for i in range(cols + 1)]
        c = cols + 1
        for j in range(n):
            f += [(j * c + i, (j + 1) * c + i, (j + 1) * c + i + 1, j * c + i + 1)[: 4 if j < n - 1 else 4] for i in range(cols)]
        f = [q if q[0] // c < n - 1 else (q[0], q[1], q[3]) for q in f]
        m.add(v, f, **k)


BAR = 0.14  # how far above the middle of a window its bar is, as a share of its height


# What is in a window: glass that has been through it all, with curtains behind it, new glass, or nothing yet.
OLD, NEW, BARE = 0, 1, 2


def glazing(m, x0, y0, x1, y1, z, home=None, what=OLD, **k):
    """What one sees in a window. Glass, curtains and the room behind them all come from src/view/panes.ts, which wants to
    know how big the opening is, and a number of its own. `home` is how late somebody is up in there, see FLAG in solid.py.
    Without it nobody lives there any more."""
    at = m.frame[0] @ vec((x0 + x1) / 2, (y0 + y1) / 2, z) + m.frame[1]
    own = int(abs(at[0] * 7919 + at[1] * 104729 + at[2] * 1299709)) % 256
    notes = np.tile([(x1 - x0) / 2, (y1 - y0) / 2, own / 255], (4, 1))
    m.add([(x0, y0, z), (x0, y1, z), (x1, y1, z), (x1, y0, z)], [(0, 1, 2, 3)], n=np.tile([0.0, 0, -1], (4, 1)), uv=[(0, 0), (0, 1), (1, 1), (1, 0)], **{"colour": notes, "surf": what, "metal": 1.0 if home is None else home, "flag": "pane", "least": 1.0, **k})


def window(m, x0, y0, x1, y1, frame="#d8d0bd", shutters=None, state="whole", rng=None, deep=0.24, sill=STONE, home=None, bars=True):
    """Fills an opening made by `wall`. `home` is for one with people behind it, see FLAG in solid.py. What is before and
    behind the frame of one that is `open` is left to others."""
    w, h, x, y = x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2
    k = {"surf": PAINT, "rough": 0.6}
    z = deep * 0.62
    if state != "gone":
        for s in (-1, 1):
            m.box((0.07, h, 0.06), (x + s * (w / 2 - 0.035), y, z), None, 0, colour=frame, **k)
            m.box((w - 0.14, 0.07, 0.06), (x, y + s * (h / 2 - 0.035), z), None, 0, colour=frame, **k)
        if bars:
            m.box((0.045, h - 0.14, 0.045), (x, y, z), None, 0, colour=frame, **k)
            m.box((w - 0.14, 0.035, 0.04), (x, y + h * BAR, z), None, 0, colour=frame, **k)
    if state == "whole":
        glazing(m, x0, y0, x1, y1, deep * 0.8, home)
    elif state == "gone":
        m.add([(x0, y0, deep * 0.8), (x0, y1, deep * 0.8), (x1, y1, deep * 0.8), (x1, y0, deep * 0.8)], [(0, 1, 2, 3)], colour=DARK, surf=PAINT, rough=0.9)
    m.box((w + 0.22, 0.09, deep + 0.10), (x, y0 - 0.045, deep / 2 - 0.09), None, 0.012, colour="#b9ae99", surf=sill, rough=0.85)
    m.box((w + 0.26, 0.15, 0.06), (x, y1 + 0.075, -0.012), None, 0.01, colour="#b9ae99" if sill == STONE else "#6d5c45", surf=sill, rough=0.85)
    if shutters is not None and rng is not None:
        for s in (-1, 1):
            if state == "gone" and rng.random() < 0.6:
                continue
            a = rng.uniform(2, 14) if rng.random() < 0.8 else rng.uniform(40, 110)
            hinge = (x + s * (w / 2 + 0.02), y, -0.03)
            with m.put(*hinge, r=rot(y=s * a) @ rot(z=rng.uniform(4, 11) if state == "gone" else 0)):
                m.box((w / 2, h + 0.02, 0.03), (s * w / 4, 0, 0), None, 0.004, along=1, colour=shades(rng, shutters, 0.1), surf=PLANKS, rough=0.72)
                for yy in (-h * 0.32, h * 0.32):
                    m.box((w / 2 - 0.04, 0.08, 0.02), (s * w / 4, yy, -0.025), None, 0, colour=shades(rng, shutters, 0.1), surf=PLANKS, rough=0.72)


def lantern(m, x, y, z, colour="#46503c", bright=1.6, reach=11.0, lift=0.2):
    """A storm lantern, lit. 0.36 m from its foot to where a hand holds it."""
    with m.put(x, y, z):
        m.lathe([(0.0, 0.0), (0.085, 0), (0.09, 0.05), (0.06, 0.07)], (0, 0, 0), None, 12, colour=colour, surf=WORN, rough=0.5)
        m.lathe([(0.048, 0.07), (0.062, 0.13), (0.048, 0.20)], (0, 0, 0), None, 12, colour="#ffc877", surf=PAINT, flag="glow")
        m.lathe([(0.066, 0.20), (0.05, 0.24), (0.028, 0.26), (0, 0.27)], (0, 0, 0), None, 12, colour=colour, surf=WORN, rough=0.5)
        for s in (-1, 1):
            m.tube([(s * 0.078, 0.05, 0), (s * 0.082, 0.15, 0), (s * 0.05, 0.23, 0)], 0.006, 5, colour=colour, surf=METAL, metal=0.5)
        m.tube([(-0.06, 0.24, 0), (-0.05, 0.33, 0), (0, 0.36, 0), (0.05, 0.33, 0), (0.06, 0.24, 0)], 0.004, 4, caps=False, colour=colour, surf=METAL, metal=0.5)
        m.lamp((0, 0.135, 0), colour="#ffb765", bright=bright, reach=reach, glow=0.5, flicker=0.15, lift=lift)


def passage(m, x, w, h, front, deep):
    """What you see through an open door in the evening: a lit passage, and at its end the way on into the house."""
    lit = {"surf": PLASTER, "rough": 0.95, "flag": "glow", "shade": 1.0, "least": 1.0}
    a, b, z0, z1 = x - w / 2, x + w / 2, front, front + deep

    def glow(v):
        """Brighter towards the lamp under the ceiling. Near the floor there is only what is left over."""
        up = np.clip((np.linalg.inv(m.frame[0]) @ (v - m.frame[1]).T).T[:, 1] / h, 0, 1)
        return (0.30 + 0.70 * up**1.5)[:, None] * np.ones(3)

    ys = np.linspace(0, h, 5)
    for i in range(4):
        y0, y1 = ys[i], ys[i + 1]
        m.add([(a, y0, z0), (a, y1, z0), (a, y1, z1), (a, y0, z1)], [(0, 1, 2, 3)], "#7a5630", tint=glow, **lit)
        m.add([(b, y0, z0), (b, y0, z1), (b, y1, z1), (b, y1, z0)], [(0, 1, 2, 3)], "#7a5630", tint=glow, **lit)
        m.add([(a, y0, z1), (a, y1, z1), (b, y1, z1), (b, y0, z1)], [(0, 1, 2, 3)], "#8a6236", tint=glow, **lit)
    m.add([(a, h, z0), (b, h, z0), (b, h, z1), (a, h, z1)], [(0, 1, 2, 3)], "#7a5630", **lit)
    m.add([(a, 0.02, z0), (a, 0.02, z1), (b, 0.02, z1), (b, 0.02, z0)], [(0, 1, 2, 3)], "#33241a", **{**lit, "surf": PLANKS})
    m.add([(x - 0.46, 0.02, z1 - 0.02), (x - 0.46, 2.02, z1 - 0.02), (x + 0.46, 2.02, z1 - 0.02), (x + 0.46, 0.02, z1 - 0.02)], [(0, 1, 2, 3)], "#120c07", **{**lit, "surf": PAINT})
    # Coats on their hooks.
    for i, c in enumerate(("#2a2018", "#38291d", "#221f1c")):
        m.box((0.05, 0.75 - 0.1 * i, 0.2), (a + 0.05, 1.32 + 0.04 * i, z0 + 0.55 + i * 0.3), None, 0.02, colour=c, **{**lit, "surf": CLOTH})


def door(m, x0, x1, h, colour="#6a4a30", rng=None, deep=0.24, sill=0.0, name=None):
    """A plank door in an opening that starts `sill` above the ground, with steps up to it. With a name, the game can open it inwards: "door-<name>"
    is hinged at x0, "door-<name>-2" at x1 if it is wide enough for two, and behind them is a hall with a light on."""
    w, x = x1 - x0, (x0 + x1) / 2
    n = max(3, round(w / 0.17))
    was, two = m.at, name is not None and w > 1.4

    def leaf(second):
        if name is not None:
            hinge = m.frame[0] @ vec(x1 if second else x0, 0, deep * 0.6) + m.frame[1]
            m.node(f"door-{name}-2" if second else f"door-{name}", hinge, was)

    for i in range(n):
        leaf(two and i >= n / 2)
        m.box((w / n - 0.006, h - 0.02, 0.05), (x0 + (i + 0.5) * w / n, h / 2, deep * 0.6), None, 0.004, colour=shades(rng, colour, 0.08), surf=PLANKS, rough=0.72)
    halves = [(x0 + 0.04, x - 0.01, False), (x + 0.01, x1 - 0.04, True)] if two else [(x0 + 0.04, x1 - 0.04, False)]
    for a, b, second in halves:
        leaf(second)
        for yy in (h * 0.2, h * 0.8):
            m.box((b - a, 0.12, 0.03), ((a + b) / 2, yy, deep * 0.6 - 0.035), None, 0.004, colour=colour, surf=PLANKS, rough=0.72)
        if name is not None:
            # Boarded on the inside too, or the hall shines through between the planks and over the top.
            m.box((b - a + 0.07, h + 0.03, 0.016), ((a + b) / 2, h / 2 + 0.015, deep * 0.6 + 0.033), None, 0, colour=colour, surf=PLANKS, rough=0.8)
    leaf(two)
    m.lathe([(0.03, 0), (0.035, 0.03), (0, 0.045)], (x + (0.09 if two else w * 0.36), h * 0.48, deep * 0.6 - 0.03), rot(x=-90), 8, colour="#3a352c", surf=METAL, metal=0.7, rough=0.5)
    if name is not None:
        m.node(was)
        passage(m, x, w + 0.5, h + 0.15, deep * 0.6 + 0.04, 1.7)
        m.node(f"hall-{name}", m.frame[0] @ vec(x, h - 0.4, 1.0) + m.frame[1], was)
        m.node(was)
    m.box((w + 0.4, 0.2, 0.08), (x, h + 0.1, -0.015), None, 0.012, colour="#b9ae99", surf=STONE, rough=0.85)
    n = round(sill / 0.16)
    for i in range(1, n):
        top, out = -i * sill / n, 0.10 + i * 0.30
        m.box((w + 0.35 + 0.12 * i, 0.5, out), (x, top - 0.25, -out / 2), None, 0.02, colour="#aaa08d", surf=STONE, rough=0.85, tint=grime(-sill, 0.1, 0.3, 0.12, i))


def roof(m, w, l, at, rise, over=0.5, ends=0.4, sag=0.09, surf=SLATE, colour="#a9aeb4", seed=0, holes=0, cell=0.9, boards="#7a6a53"):
    """Two slopes with the ridge along z. `at` is the height of the walls."""
    rng = np.random.default_rng(seed)
    full = l + 2 * ends
    nz, nt = max(5, round(full / cell)), max(4, round(math.hypot(w / 2 + over, rise) / cell))
    zs, ts = np.linspace(-full / 2, full / 2, nz + 1), np.linspace(0, 1, nt + 1)
    slope = rise / (w / 2)
    reach = w / 2 + over

    def dirt(v):
        """Uneven slates, with moss in broad patches."""
        k = 1 + 0.26 * (noise3(v * 0.8, seed) - 0.5) + 0.16 * (noise3(v * 2.9, seed + 5) - 0.5)
        moss = smooth(0.5, 0.8, noise3(v * 0.42, seed + 9)) * 0.55
        return k[:, None] * (1 - moss[:, None] * (1 - np.array([0.80, 0.90, 0.60])))

    def spot(t, z, lift=0.0):
        dip = sag * math.sin(math.pi * np.clip(z / l + 0.5, 0, 1)) * (1 - 0.55 * t) + 0.02 * math.sin(z * 2.3 + seed) * t
        return t * reach, at + rise - t * reach * slope - dip + lift

    long = math.hypot(reach, reach * slope)
    for s in (-1, 1):
        gone = set()
        for _ in range(holes if rng.random() < 0.75 else 0):
            ci, cj, r = rng.integers(1, nz - 1), rng.integers(0, nt - 1), rng.uniform(0.9, 1.9)
            gone |= {(i, j) for i in range(nz) for j in range(nt) if math.hypot(i - ci, j - cj) < r}
        v = [(s * spot(t, z)[0], spot(t, z)[1] + 0.05, z) for z in zs for t in ts]
        uv = [(z + seed * 0.31, -t * long) for z in zs for t in ts]
        c = nt + 1
        f = [(i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j) for i in range(nz) for j in range(nt) if (i, j) not in gone]
        m.add(v, [q if s < 0 else q[::-1] for q in f], uv=uv, colour=colour, surf=surf, rough=0.72, tint=dirt, smooth=40)
        # Boards below, seen under the eaves and through the holes.
        v2 = [(s * spot(t, z)[0], spot(t, z)[1] - 0.03, z) for z in zs for t in ts]
        m.add(v2, [q[::-1] if s < 0 else q for q in f], uv=[(b, a) for a, b in uv], colour=boards, surf=PLANKS, rough=0.9, shade=0.8)
        if gone:
            for t in np.linspace(0.04, 0.96, nt * 2):
                x, y = spot(t, 0)
                m.box((0.05, 0.05, full), (s * x, y + 0.0, 0), rot(z=-s * math.degrees(math.atan(slope))), 0, colour="#5a4c3a", surf=PLANKS, rough=0.9)
        for z in zs[1:-1] if gone else ():
            x, y = spot(0.5, z)
            m.box((long, 0.12, 0.07), (s * x, y - 0.1, z), rot(z=-s * math.degrees(math.atan(slope))), 0, colour="#5a4c3a", surf=PLANKS, rough=0.9)
        # The edge you see from the front, and rafter ends.
        for e in (-1, 1):
            z = e * (full / 2 + 0.01)
            x, y = spot(0.5, z)
            m.box((long + 0.02, 0.17, 0.035), (s * x, y - 0.01, z), rot(z=-s * math.degrees(math.atan(slope))), 0, colour=boards, surf=PLANKS, rough=0.85)
        x, y = spot(1, 0)
        m.box((0.035, 0.12, full), (s * (x + 0.01), y + 0.0, 0), None, 0, colour=boards, surf=PLANKS, rough=0.85)
        n = round(l / 0.75)
        for i in range(n + 1):
            z = -l / 2 + i * l / n
            x, y = spot(0.93, z)
            m.box((over * 1.1, 0.11, 0.07), (s * (x - over * 0.1), y - 0.10, z), rot(z=-s * math.degrees(math.atan(slope))), 0, colour=boards, surf=PLANKS, rough=0.9)
    cap = [(0, spot(0, z)[1] + 0.075, z) for z in zs]
    m.tube(cap, 0.095, 8, colour=np.asarray(hexc(colour) if isinstance(colour, str) else colour) * 0.9, surf=PAINT if surf == IRON else STONE, rough=0.8, scale=0.6)
    return spot


def chimney(m, x, z, base, top, size=0.62, seed=0, colour="#a99b86"):
    rng = np.random.default_rng(seed)
    m.box((size, top - base, size), (x, (top + base) / 2, z), None, 0.015, colour=shades(rng, colour), surf=STONE, rough=0.9, tint=lambda v: 1 - 0.45 * smooth(top - 0.9, top, v[:, 1]))
    m.box((size + 0.16, 0.12, size + 0.16), (x, top, z), None, 0.015, colour="#8c8272", surf=STONE, rough=0.9)
    m.box((size * 0.6, 0.2, size * 0.6), (x, top + 0.14, z), None, 0, colour="#5e4336", surf=PLASTER, rough=0.9)
    return (x, top + 0.3, z)


def stones(m, w, h, d, seed=0, colour="#a79c88"):
    """A field wall along x, laid without mortar."""
    rng = np.random.default_rng(seed)
    rows = max(3, round(h / 0.2))
    tall = h / rows
    m.box((w - 0.3, h - 0.16, d * 0.62), (0, h / 2 - 0.1, 0), None, 0, colour="#4d473d", surf=PLASTER, rough=1)
    for i in range(rows):
        x = -w / 2 + rng.uniform(0, 0.15)
        lean = 1 - 0.24 * i / rows
        while x < w / 2 - 0.1:
            s = rng.uniform(0.24, 0.6)
            k = tall * rng.uniform(1.0, 1.3)
            if not (i == rows - 1 and rng.random() < 0.25):
                c = np.asarray(hexc(colour)) * rng.uniform(0.74, 1.14) * (1 + rng.uniform(-0.03, 0.03) * vec(1, 0, -1))
                m.box((s * 1.06, k, d * lean * rng.uniform(0.92, 1.08)), (x + s / 2, (i + 0.5) * tall, rng.uniform(-0.03, 0.03)), rot(rng.uniform(-3, 3), rng.uniform(-6, 6), rng.uniform(-5, 5)), 0.035, colour=np.clip(c, 0, 1), surf=PLASTER, rough=0.95, tint=grime(0, 0.35, 0.3, 0.1, seed))
            x += s


def chip(m, size, at, r=None, seed=0, colour="#a49c8c", surf=ROCK, cut=0.22, **k):
    """An angular stone: a box with every corner somewhere else."""
    rng = np.random.default_rng(seed)
    v = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], dtype=float)
    v = v * (1 - rng.uniform(0, cut, (8, 3))) * np.array(size) / 2
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    r = np.eye(3) if r is None else r
    m.add(v @ r.T + vec(*at), f, colour=shades(rng, colour, 0.1), surf=surf, rough=0.94, smooth=1, **k)
    m.nodes[m.at]["chunks"][-1]["local"] = v + rng.uniform(0, 4, 3)


def nettles(m, places, seed, tall=0.9):
    """One stinging nettle at each place (x, y, z, how tall of that): leaves in pairs, each pair across the one below."""
    rng = np.random.default_rng(seed)
    v, n, f, c = [], [], [], []
    dark, pale, old = hexc("#4d6a30"), hexc("#73884a"), hexc("#a08c3e")

    def blade(points, faces, out, colour):
        """Both sides of it. It is lit as the whole plant is, from above and from where it points."""
        for side in (1, -1):
            i = len(v)
            v.extend(points)
            n.extend([unit(vec(0, 0.75, 0) * (1 if side > 0 else 0.35) + out * 0.5)] * len(points))
            c.extend([colour * (1.0 if side > 0 else 0.72)] * len(points))
            f.extend(tuple(i + q for q in (a if side > 0 else a[::-1])) for a in faces)

    for x, y, z, much in places:
        high, lean, a = tall * much * rng.uniform(0.75, 1.15), rng.uniform(0.02, 0.22), rng.uniform(0, 2 * math.pi)
        way = vec(math.cos(a), 0, math.sin(a))
        stem = lambda t: vec(x, y - 0.03, z) + way * high * lean * t * t + vec(0, high * t, 0)
        hue = rng.random()
        green = dark * (1 - 0.5 * hue) + pale * 0.5 * hue
        for q in (0, 1):
            wide = vec(math.cos(a + q * 1.6), 0, math.sin(a + q * 1.6)) * 0.0055
            blade([stem(0) - wide, stem(0) + wide, stem(0.55) + wide * 0.8, stem(0.55) - wide * 0.8, stem(1)], [(0, 1, 2, 3), (3, 2, 4)], np.cross(wide, (0, 1, 0)) * 100, green * 0.9)
        turn, pairs = rng.uniform(0, math.pi), int(high / 0.085)
        for i in range(pairs):
            t = 0.16 + 0.84 * (i + 0.5) / pairs
            long = (0.045 + 0.085 * math.sin(math.pi * min(1, (1.08 - t) * 1.15) * 0.62)) * rng.uniform(0.85, 1.15)
            dead = t < 0.4 and rng.random() < 0.45
            for s in (0, math.pi):
                b = turn + i * math.pi / 2 + s + rng.uniform(-0.2, 0.2)
                out, across = vec(math.cos(b), 0, math.sin(b)), vec(-math.sin(b), 0, math.cos(b))
                foot = stem(t) + out * 0.012
                drop = rng.uniform(0.25, 0.75) + (0.7 if dead else 0)
                side = foot + out * long * 0.42 + vec(0, -long * 0.42 * drop * 0.5, 0)
                tip = foot + out * long + vec(0, -long * drop, 0)
                fold = vec(0, long * 0.11, 0)
                colour = (old * rng.uniform(0.7, 1.1) if dead else green * rng.uniform(0.8, 1.2)) * (0.72 + 0.4 * t)
                blade([foot, side - across * long * 0.33 + fold, tip, side + across * long * 0.33 + fold], [(0, 1, 2), (0, 2, 3)], out, colour)
                if t > 0.55 and not dead:
                    # What is left of its flowers hangs down where the leaves come out.
                    end = foot + out * 0.045 + across * rng.uniform(-0.03, 0.03) + vec(0, -0.055, 0)
                    blade([foot - across * 0.004, foot + across * 0.004, end], [(0, 1, 2)], out, hexc("#9a9a62") * rng.uniform(0.7, 1.05))
    m.add(np.array(v), f, n=np.array(n), colour=np.clip(np.array(c), 0, 1), surf=CLOTH, rough=0.9, flag="cloth", least=0.5)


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


def ladder(m, foot=0.40, top=0.36, z=0.0, seed=0, upper=False):
    """Half of a ladder, standing on 0: 3.6 m of ash, with a rung every 0.3 m. See src/world/ladder.ts. One climbs it on its
    +z side. The upper half slides behind the lower one."""
    rng = np.random.default_rng(seed)
    long = 3.6
    ash = {"surf": PLANKS, "rough": 0.78, "tint": grime(0, 1.2, 0.3, 0.16, seed)}
    wide = lambda y: (foot + (top - foot) * y / long) / 2
    for s in (-1, 1):
        a, b = vec(s * wide(0), 0.03, z), vec(s * wide(long), long, z)
        lean = rot(z=math.degrees(math.atan2(a[0] - b[0], long)))
        m.box((0.027, long - 0.03, 0.062), (a + b) / 2, lean, 0.006, colour=shades(rng, "#b89c6e", 0.06), along=1, **ash)
        # Both ends painted, as everything was that belonged to the telegraph.
        for y in (0.16, long - 0.14):
            m.box((0.0285, 0.26, 0.0635), (s * wide(y), y, z), lean, 0.006, colour="#c9a23a", surf=WORN, rough=0.6)
    for k in range(1, 12):
        m.tube([(-wide(0.3 * k), 0.3 * k, z), (wide(0.3 * k), 0.3 * k, z)], 0.0155, 8, caps=False, colour=shades(rng, "#a98d61", 0.1), **ash)
    iron = {"colour": IRONGREY, "surf": METAL, "metal": 0.7, "rough": 0.5}
    for y in (0.24, 1.74, 3.24):
        m.tube([(-wide(y), y, z), (wide(y), y, z)], 0.005, 5, caps=False, **iron)
    for s in (-1, 1):
        if upper:
            # Hooks that go round the other half and drop onto its rungs.
            m.box((0.006, 0.05, 0.14), (s * (wide(0.3) + 0.030), 0.31, z + 0.055), None, 0.001, **iron)
            m.box((0.05, 0.014, 0.05), (s * (wide(0.3) - 0.03), 0.325, z + 0.055), None, 0.003, **iron)
        else:
            m.box((0.036, 0.09, 0.070), (s * wide(0.03), 0.045, z), None, 0.004, **iron)
            m.box((0.006, 0.07, 0.15), (s * (wide(long) + 0.018), long - 0.32, z - 0.045), None, 0.001, **iron)


STOOL = {"wide": 0.40, "deep": 0.34, "high": 0.44}


def stool(m, at=(0, 0, 0)):
    """A stool with crossed legs and a piece of canvas, open. One sits on it looking to -z."""
    w, d, h = STOOL["wide"] / 2, STOOL["deep"] / 2, STOOL["high"]
    rng = np.random.default_rng(251)
    ash = {"surf": PLANKS, "rough": 0.72}
    with m.put(*at):
        for k, s in ((0, 1), (1, -1)):
            x = w - 0.024 * k
            tone = shades(rng, "#a5834f", 0.06)
            for e in (-1, 1):
                m.tube([(e * x, 0.0, -s * d), (e * x, h, s * d)], 0.0125, 7, colour=tone, tint=grime(0, 0.3, 0.4, 0.2, 252), **ash)
            m.tube([(-x, h, s * d), (x, h, s * d)], 0.0125, 7, colour=tone, **ash)
            m.tube([(-x, 0.10, -s * d * 0.55), (x, 0.10, -s * d * 0.55)], 0.010, 7, colour=tone, **ash)
        for e in (-1, 1):
            m.tube([(e * (w - 0.030), h / 2, 0), (e * (w + 0.016), h / 2, 0)], 0.006, 6, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)
        x, t = np.linspace(-w + 0.034, w - 0.034, 7), np.linspace(-1, 1, 11)
        sag = np.array([[(xx, h + 0.013 - 0.055 * (1 - tt * tt) ** 0.8, tt * (d + 0.004)) for xx in x] for tt in t])
        stripes = lambda q: 1 - np.outer(np.abs(((q[:, 0] + 0.5) % 0.12) - 0.06) < 0.018, [0.40, 0.24, 0.05])
        m.grid(sag[::-1], both=True, colour="#cbbf9c", surf=CANVAS, rough=0.94, smooth=80, tint=stripes, uv=np.dstack([sag[::-1][..., 0], sag[::-1][..., 2]]))


def bundle(m):
    """What somebody sleeps under and sits on, in one armful: a tarpaulin rolled round itself, two sticks to put it up with
    and the stool, folded. It lies along x, on 0."""
    a = np.linspace(-0.61, 0.61, 13)
    fat = 0.093 + 0.012 * noise3(np.stack([a * 9, a * 0, a * 0], 1), 212)
    fat[[0, -1]] *= 0.82
    m.tube(np.stack([a, np.full(13, 0.095), a * 0], 1), fat, 12, colour="#6b6a4c", surf=CANVAS, rough=0.93, tint=lambda p: 0.75 + 0.5 * noise3(p * np.array([5, 22, 22]), 213))
    for k, (z, long) in enumerate(((-0.035, 0.78), (0.030, 0.75))):
        m.tube([(-long, 0.196, z), (long, 0.202, z)], [0.017, 0.013], 6, colour="#8d7a58", surf=TIMBER, rough=0.95)
    for x in (-0.42, 0.0, 0.42):
        b = np.linspace(0, 2 * math.pi, 13)
        m.tube(np.stack([np.full(13, x), 0.108 + 0.118 * np.sin(b), 0.108 * np.cos(b)], 1), 0.007, 4, caps=False, colour="#cfc6a6", surf=SACK)
    w, long = STOOL["wide"] / 2, math.hypot(STOOL["deep"], STOOL["high"])
    rng = np.random.default_rng(253)
    with m.put(0.03, 0.232, 0.055, r=rot(x=12, y=3)):
        for k, e in ((0, -1), (0, 1), (1, -1), (1, 1)):
            z = e * (w - 0.024 * k)
            m.tube([(-long / 2, 0.012 * k, z), (long / 2, 0.012 * k, z)], 0.0125, 7, colour=shades(rng, "#a5834f", 0.06), surf=PLANKS, rough=0.72)
        for x in (-long / 2, long / 2 - 0.03):
            m.tube([(x, 0.006, -w), (x, 0.006, w)], 0.0125, 7, colour="#a5834f", surf=PLANKS, rough=0.72)
        m.box((0.10, 0.030, 2 * w - 0.07), (long / 2 - 0.09, 0.012, 0), None, 0.010, colour="#cbbf9c", surf=CANVAS, rough=0.94)


# A pot of soup in a box full of hay: how big that is, how wide the pot, and how high its rim. How deep it is and how far
# below the rim it is full are in src/features/cargo/sim.ts.
HAYBOX = {"wide": 0.46, "deep": 0.42, "high": 0.29, "pot": 0.155, "rim": 0.337, "full": 0.307}


def _hay(a, t, lift=0.0):
    """The top of the hay in it, `t` of the way from the pot to the boards."""
    w, d, r = HAYBOX["wide"] / 2 - 0.016, HAYBOX["deep"] / 2 - 0.016, HAYBOX["pot"] - 0.004
    c, s = math.cos(a), math.sin(a)
    far = (abs(c / w) ** 7 + abs(s / d) ** 7) ** (-1 / 7)
    q = r + (far - r) * t
    up = 0.024 * math.sin(math.pi * min(1, t * 1.15)) + 0.016 * (noise3(np.array([[c * 5, t * 3, s * 5]]), 257)[0] - 0.5) * min(1, 5 * t, 5 * (1 - t))
    return vec(q * c, 0.279 + up - 0.022 * t + lift, q * s)


def hay_box(m):
    """What keeps a pot hot for hours without a fire. It stands on 0. The pot is empty and open: see the three below."""
    w, d, h, r, rim = (HAYBOX[k] for k in ("wide", "deep", "high", "pot", "rim"))
    rng = np.random.default_rng(254)
    old = {"surf": PLANKS, "rough": 0.86}
    worn = lambda k: grime(-0.02, 0.16, 0.35, 0.16, 255 + k)
    for i in range(2):
        y = 0.079 + i * 0.141
        for s in (-1, 1):
            m.box((w, 0.136, 0.017), (0, y, s * (d / 2 - 0.0085)), None, 0.003, colour=shades(rng, "#a08a63", 0.09), tint=worn(i), along=0, **old)
            m.box((0.017, 0.136, d - 0.036), (s * (w / 2 - 0.0085), y, 0), None, 0.003, colour=shades(rng, "#a08a63", 0.09), tint=worn(i), along=2, **old)
    for s in (-1, 1):
        # Battens at the corners, runners, and a rope to lift it by.
        for q in (-1, 1):
            m.box((0.040, h - 0.012, 0.011), (s * (w / 2 - 0.021), h / 2 + 0.003, q * (d / 2 + 0.005)), None, 0.003, colour=shades(rng, "#8b7750", 0.08), along=1, **old)
        m.box((0.05, 0.012, d - 0.01), (s * 0.16, 0.006, 0), None, 0, colour=OLDWOOD, along=2, **old)
        x = s * (w / 2)
        rope = [(x + s * 0.004, 0.226, -0.085), (x + s * 0.016, 0.214, -0.082), (x + s * 0.024, 0.170, -0.052), (x + s * 0.026, 0.156, 0), (x + s * 0.024, 0.170, 0.052), (x + s * 0.016, 0.214, 0.082), (x + s * 0.004, 0.226, 0.085)]
        m.tube(rope, 0.0095, 6, colour="#b59c68", surf=SACK, rough=0.95)
        for q in (-1, 1):
            m.ball((0.012, 0.016, 0.016), (x + s * 0.005, 0.228, q * 0.086), None, 5, 8, colour="#a98f5e", surf=SACK, rough=0.95)
        # It came with something else in it.
        hand(m, (0.0, 0.150, s * (d / 2 + 0.0008)), rot(y=0 if s > 0 else 180, z=-4 * s), 0.17, colour="#b9682f", back="#c9bfa4")

    # Hay, pressed in all round and pulled up round the pot.
    n, rows = 48, 7
    heap = np.array([[_hay(2 * math.pi * j / n, i / rows) for j in range(n + 1)] for i in range(rows + 1)])
    for s in (-1, 1):
        # Nobody looks through between the boards.
        m.box((w - 0.04, 0.24, 0.004), (0, 0.135, s * (d / 2 - 0.020)), None, 0, colour="#8a7a4e", surf=HAY, rough=1)
        m.box((0.004, 0.24, d - 0.04), (s * (w / 2 - 0.020), 0.135, 0), None, 0, colour="#8a7a4e", surf=HAY, rough=1)
    m.grid(heap, colour="#c2b07c", surf=HAY, rough=0.98, smooth=85, uv=np.dstack([heap[..., 0], heap[..., 2]]), tint=lambda q: 0.74 + 0.5 * noise3(q * 26, 258), least=0.3)
    spots = []
    for k in range(120):
        a = rng.uniform(0, 2 * math.pi)
        c, s = math.cos(a), math.sin(a)
        i, j = int(rng.integers(1, rows + 1)), int(a / (2 * math.pi) * n)
        spots.append((heap[i, j] - vec(0, 0.004, 0), (c * 0.9, 0.55 if k % 3 else 0.1, s * 0.9)))
    wisps(m, spots, rng, "#cdbb85", 0.085, 0.0022, 0.75)

    # Cream enamel with a blue rim, as old as the kitchen it is from, and knocked about.
    cream = {"colour": "#ddd5bf", "surf": PAINT, "rough": 0.27}
    blue = {"colour": "#2f4566", "surf": PAINT, "rough": 0.27}
    m.lathe([(0, 0.052), (r - 0.02, 0.052), (r - 0.004, 0.062), (r, 0.080), (r, rim - 0.004)], (0, 0, 0), None, 36, tint=lambda q: 0.90 + 0.14 * noise3(q * 16, 259), **cream)
    m.lathe([(r - 0.005, rim - 0.004), (r - 0.005, 0.105), (r - 0.012, 0.098), (0, 0.097)], (0, 0, 0), None, 36, inside=True, colour="#cfc9b8", surf=PAINT, rough=0.3)
    around = np.linspace(0, 2 * math.pi, 37)
    m.tube(np.stack([(r - 0.001) * np.cos(around), np.full(37, rim - 0.003), (r - 0.001) * np.sin(around)], 1), 0.0052, 7, caps=False, **blue)
    for s in (-1, 1):
        m.tube([(s * (r - 0.003), 0.299, -0.047), (s * (r + 0.026), 0.305, -0.043), (s * (r + 0.040), 0.309, -0.022), (s * (r + 0.043), 0.310, 0), (s * (r + 0.040), 0.309, 0.022), (s * (r + 0.026), 0.305, 0.043), (s * (r - 0.003), 0.299, 0.047)], 0.0072, 7, **blue)
    for a, y, big in ((0.7, 0.0, 9), (2.5, 0.001, 7), (4.1, -0.012, 10), (4.35, 0.0, 6), (5.6, -0.001, 8), (1.35, -0.02, 6)):
        m.ball((big / 1000, big * 0.8 / 1000, 0.0022), ((r + 0.002) * math.cos(a), rim - 0.006 + y, (r + 0.002) * math.sin(a)), rot(y=90 - math.degrees(a)), 5, 8, colour="#29251f", surf=PAINT, rough=0.7)


def pot_soup(m):
    """What is in it. Its surface is at 0, so that it can go down."""
    r = HAYBOX["pot"] - 0.0055
    rng = np.random.default_rng(260)
    # It climbs a little at the pot, and is drawn from below, or the lathe takes it for the inside of something.
    top = [(r, -0.006), (r, 0.0016), (r - 0.006, 0.0002), *((q, 0.0002) for q in (0.128, 0.108, 0.088, 0.066, 0.044, 0.022, 0))]
    m.lathe(top, (0, 0, 0), None, 40, colour="#b06a30", surf=PAINT, rough=0.2, tint=lambda q: 0.74 + 0.52 * noise3(q * 30, 261), least=0.6)
    # Barley, carrots and green things, and drops of fat that shine.
    for k in range(34):
        q, a = r * 0.93 * math.sqrt(rng.random()), rng.uniform(0, 2 * math.pi)
        at = (q * math.cos(a), 0.0005, q * math.sin(a))
        if k < 9:
            m.lathe([(0.0135, -0.003), (0.0135, 0.0022), (0.011, 0.0034), (0, 0.0034)], at, rot(x=rng.uniform(-14, 14), z=rng.uniform(-14, 14)), 9, colour=shades(rng, "#d9772a", 0.12), surf=PAINT, rough=0.35, least=0.6)
        elif k < 16:
            m.box((0.018, 0.003, 0.010), (at[0], 0.001, at[2]), rot(y=rng.uniform(0, 180), x=rng.uniform(-9, 9)), 0.001, colour=shades(rng, "#61743a", 0.15), surf=PAINT, rough=0.4, least=0.6)
        else:
            m.ball((0.006, 0.0026, 0.004), at, rot(y=rng.uniform(0, 180)), 4, 7, colour=shades(rng, "#dcc79a", 0.1), surf=PAINT, rough=0.4, least=0.6)


def pot_lid(m):
    """Off a different pot, and too big for this one. It lies on 0."""
    green = {"colour": "#4b6350", "surf": PAINT, "rough": 0.27}
    out = [(0.1745, 0.0), (0.1775, 0.003), (0.1745, 0.007), (0.162, 0.011), (0.12, 0.022), (0.06, 0.031), (0, 0.033)]
    # Rubbed bright where it has been stacked on others, and scorched on one side.
    use = lambda q: (0.80 + 0.30 * noise3(q * 21, 262)) * (1 - 0.42 * smooth(0.10, 0.02, np.hypot(q[:, 0] - 0.10, q[:, 2] - 0.07) + 0.03 * noise3(q * 40, 268)))
    rings = [out[0], out[1], out[2], (0.169, 0.0091), out[3], (0.148, 0.0148), (0.134, 0.0186), out[4], (0.10, 0.0255), (0.08, 0.0288), out[5], (0.035, 0.0325), out[6]]
    m.lathe(rings, (0, 0, 0), None, 40, tint=use, **green)
    m.lathe([(0.1745, 0.0), (0.160, 0.0065), (0.118, 0.0185), (0.058, 0.0275), (0, 0.0295)], (0, 0, 0), None, 36, inside=True, colour="#b9b7a8", surf=PAINT, rough=0.3, least=0.35)
    m.lathe([(0.013, 0.030), (0.010, 0.038), (0.012, 0.045), (0.021, 0.050), (0.022, 0.057), (0.015, 0.064), (0, 0.066)], (0, 0, 0), None, 14, colour="#23211e", surf=PAINT, rough=0.4)
    for a, big in ((0.4, 11), (1.9, 7), (3.3, 9), (5.2, 8)):
        m.ball((big / 1000, 0.002, big * 0.7 / 1000), (0.172 * math.cos(a), 0.0065, 0.172 * math.sin(a)), rot(y=-math.degrees(a)), 5, 8, colour="#29251f", surf=PAINT, rough=0.7)


def pot_spilt(m):
    """What it looks like when some of it has gone over: down the pot, into the hay and down the box."""
    w, d, h, r, rim = (HAYBOX[k] for k in ("wide", "deep", "high", "pot", "rim"))
    rng = np.random.default_rng(263)
    wet = {"colour": "#8d4c1f", "surf": PAINT, "rough": 0.2, "least": 0.4}
    for a, wide, long in ((-1.78, 0.017, 1), (-1.60, 0.010, 0.7), (-1.42, 0.022, 1), (-1.13, 0.012, 1), (-0.98, 0.009, 0.5), (1.46, 0.020, 1), (1.62, 0.010, 0.8), (1.90, 0.014, 1), (0.05, 0.013, 1), (0.24, 0.010, 0.6), (2.95, 0.016, 1), (3.2, 0.009, 0.8)):
        run = []
        for q in np.linspace(0, 1, 9):
            # Broad where it comes over the rim, then a thread with a drop at its end.
            half = wide * (0.42 + 0.9 * (1 - q) ** 5 + 0.34 * math.exp(-(((q - 0.86) / 0.10) ** 2)) + 0.10 * math.sin(q * 17 + a * 9)) * (1 if q < 0.97 else 0.4) / r / 2
            out = r + 0.0015 + 0.0046 * smooth(0.2, 0.05, q)
            run.append([(out * math.cos(a + e * half), rim + 0.002 - q * 0.062 * long, out * math.sin(a + e * half)) for e in (-1, 0, 1)])
        m.grid(run, both=True, **wet)
    # Wet hay is brown hay.
    for a, wide, far in ((-1.45, 0.62, 1.0), (-0.98, 0.26, 0.5), (1.65, 0.50, 0.85), (0.12, 0.30, 0.55), (3.05, 0.34, 0.6)):
        patch = np.array([[_hay(a + e * wide * (1 - 0.45 * t * t), t * far, 0.0035 * (1 - abs(e) ** 4) * (1 - t**4) + 0.0008) for e in np.linspace(-1, 1, 11)] for t in np.linspace(0, 1, 6)])
        m.grid(patch, both=True, colour="#5a3a1b", surf=HAY, rough=0.5, smooth=85, uv=np.dstack([patch[..., 0], patch[..., 2]]), tint=lambda q: 0.75 + 0.5 * noise3(q * 30, 264), least=0.3)
    for s, x, long in ((-1, -0.09, 0.15), (-1, 0.055, 0.10), (1, 0.05, 0.17), (1, -0.11, 0.08)):
        ring = [[(x + e * 0.010 * (1 - 0.6 * q) + 0.004 * math.sin(q * 7 + x * 40), h + 0.001 - q * long, s * (d / 2 + 0.0012)) for e in (-1, 1)] for q in np.linspace(0, 1, 7)]
        m.grid(ring, both=True, colour="#5b3a1c", surf=PLANKS, rough=0.45)


ENAMEL = {"colour": "#e4e6df", "surf": PAINT, "rough": 0.22}
BLUE = {"colour": "#2d4a78", "surf": PAINT, "rough": 0.25}


def bowl(m):
    """A bowl with a spoon in it, and soup."""
    m.lathe([(0.040, 0), (0.046, 0.004), (0.075, 0.026), (0.092, 0.052), (0.088, 0.052), (0.070, 0.026), (0.040, 0.012), (0, 0.010)], (0, 0, 0), None, 18, smooth=60, **ENAMEL)
    a = np.linspace(0, 2 * math.pi, 19)
    m.tube([(0.090 * math.cos(t), 0.053, 0.090 * math.sin(t)) for t in a], 0.0026, 5, caps=False, **BLUE)
    m.lathe([(0.076, 0.030), (0, 0.0305)], (0, 0, 0), None, 16, colour="#8d5a24", surf=PAINT, rough=0.12)
    m.tube([(0.020, 0.030, 0.012), (0.065, 0.058, 0.030), (0.135, 0.084, 0.062)], [0.004, 0.003, 0.0045], 6, colour=STEEL, surf=METAL, metal=0.85, rough=0.3)


def mug(m, full=True):
    """The kind that every camp has, with coffee in it or without."""
    m.lathe([(0.036, 0), (0.039, 0.004), (0.039, 0.080), (0.036, 0.080), (0.035, 0.010), (0, 0.010)], (0, 0, 0), None, 16, smooth=50, **ENAMEL)
    if full:
        m.lathe([(0.035, 0.058), (0, 0.0585)], (0, 0, 0), None, 14, colour="#33200f", surf=PAINT, rough=0.12)
    a = np.linspace(-1.45, 1.45, 9)
    m.tube([(0.037 + 0.028 * math.cos(t), 0.042 + 0.027 * math.sin(t), 0) for t in a], 0.0042, 6, **ENAMEL)
    t = np.linspace(0, 2 * math.pi, 17)
    m.tube([(0.0375 * math.cos(q), 0.081, 0.0375 * math.sin(q)) for q in t], 0.0022, 5, caps=False, **BLUE)


def table_top(m):
    """What makes a table of a drum: three boards on two others, and what is left of a meal. Its middle is at 0."""
    rng = np.random.default_rng(45)
    for i in range(3):
        m.box((0.236, 0.024, 0.94 + rng.uniform(-0.03, 0.03)), ((i - 1) * 0.243, 0.044, rng.uniform(-0.01, 0.01)), rot(y=rng.uniform(-0.5, 0.5)), 0.004, colour=shades(rng, "#b0946a", 0.10), surf=PLANKS, rough=0.85, along=2, tint=grime(-1, 0.02, 0.1, 0.22, 46))
    for e in (-1, 1):
        m.box((0.70, 0.030, 0.07), (0, 0.016, e * 0.30), None, 0.004, colour=shades(rng, OLDWOOD, 0.08), surf=PLANKS, rough=0.9, along=0)
    top = 0.056
    with m.put(-0.10, top, 0.25):
        bowl(m)
    # A mug, and the rings of all the mugs before it.
    with m.put(0.16, top, -0.22):
        mug(m)
    for x, z, r in ((0.02, -0.33, 0.038), (0.23, -0.12, 0.037), (-0.19, -0.18, 0.039)):
        t = np.linspace(rng.uniform(0, 3), rng.uniform(5, 6.2), 15)
        inner, outer = ([(x + q * math.cos(k), top + 0.0008, z + q * math.sin(k)) for k in t] for q in (r - 0.002, r + 0.0025))
        m.grid([inner, outer], flip=True, colour="#5b3a1c", surf=PLANKS, rough=0.7)
    # Salt, in what was a tin for something else, and a heel of bread.
    m.lathe([(0.026, 0), (0.026, 0.052), (0.022, 0.054), (0, 0.054)], (0.27, top, 0.22), None, 14, colour="#a03524", surf=WORN, rough=0.45, metal=0.3)
    m.ball((0.062, 0.036, 0.048), (0.12, top + 0.030, 0.33), rot(y=30, z=4), 7, 12, colour="#a8702f", surf=SACK, rough=0.95, tint=lambda p: 0.8 + 0.4 * noise3(p * 30, 47))


def insulator(m, at, sides=12, whole=True, few=False):
    """A bell of white china on an iron pin, for one wire of a telegraph. Its neck, where the wire is tied, is at `at`."""
    china = "#dfe3dc"
    m.lathe([(0.013, -0.20), (0.013, -0.06)], at, None, sides // 2 if sides > 6 else 4, colour="#5d4a3c", surf=WORN, rough=0.7, metal=0.6)
    if not whole:
        m.lathe([(0.020, -0.09), (0.030, -0.05), (0.012, -0.02)], at, None, 7, colour=china, surf=PAINT, rough=0.5)
        return
    bell = [(0.030, -0.115), (0.056, -0.12), (0.052, -0.07), (0.040, -0.035), (0.029, -0.008), (0.029, 0.012), (0.040, 0.028), (0.034, 0.052), (0.0, 0.062)]
    if few:
        bell = [bell[i] for i in (1, 3, 5, 6, 8)]
    m.lathe(bell, at, None, sides, colour=china, surf=PAINT, rough=0.18, smooth=75)


def rubble(m, x, z, r, seed, count=40):
    rng = np.random.default_rng(seed)
    for _ in range(count):
        a, d = rng.uniform(0, 2 * math.pi), r * rng.random() ** 0.7
        s = rng.uniform(0.12, 0.45) * (1.25 - 0.6 * d / r)
        y = max(0, (1 - d / r)) * r * 0.32 * rng.uniform(0.5, 1)
        m.box((s * rng.uniform(0.8, 1.7), s, s * rng.uniform(0.7, 1.2)), (x + d * math.cos(a), y + s * 0.2, z + d * math.sin(a)), rot(*rng.uniform(-40, 40, 3)), s * 0.12, colour=shades(rng, ("#a99a82", "#b7ab96", "#8f7c66")[int(rng.integers(3))], 0.14), surf=PLASTER, rough=0.97)
    for _ in range(count // 8):
        a, d = rng.uniform(0, 2 * math.pi), r * 0.6 * rng.random()
        m.box((0.13, 0.13, rng.uniform(1.4, 3.0)), (x + d * math.cos(a), r * 0.24, z + d * math.sin(a)), rot(rng.uniform(-28, 28), rng.uniform(0, 360), 0), 0, colour="#3a2f26", surf=PLANKS, rough=0.98)
