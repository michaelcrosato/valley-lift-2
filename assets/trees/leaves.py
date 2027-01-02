"""The sheet of branches: modelled needle by needle and leaf by leaf, then photographed.

Three branches and the bark in a row, a row for each kind. What keeps a card from looking like one big leaf is its
outline: narrow and ragged, with gaps that still show when the whole branch is ten pixels long. Nothing may touch the edge
of its picture, or that edge shows in the tree as a straight cut.

sheet-colour holds the colour. In sheet-shape red and green are the direction of the surface and blue is how solid it is.
"""

import math
import os

import kit
import numpy as np
from kit import fbm, mix, noise, smooth, srgb

WIDE, TALL = 512, 256
COLUMNS = 4
# The order is the one in src/world/scatter.ts.
KINDS = ["spruce", "spire", "larch", "birch", "poplar", "snag", "hazel", "thorn"]
rng = np.random.default_rng(1971)


# ---- what a branch is made of


def tubes(paths, radii, colours, sides=4):
    """Thin twigs along lines. paths: list of (n,3)."""
    vs, fs, cs, base = [], [], [], 0
    for p, r, c in zip(paths, radii, colours):
        n = len(p)
        d = np.gradient(p, axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
        side = np.cross(d, [0, 0, 1.0])
        side /= np.linalg.norm(side, axis=1)[:, None] + 1e-9
        up = np.cross(side, d)
        a = np.arange(sides) / sides * 2 * np.pi
        w = r * np.linspace(1, 0.35, n)
        ring = p[:, None] + (side[:, None] * np.cos(a)[None, :, None] + up[:, None] * np.sin(a)[None, :, None]) * w[:, None, None]
        vs.append(ring.reshape(-1, 3))
        cs.append(np.repeat(c[None], n * sides, 0))
        i = np.arange(n - 1)[:, None] * sides + np.arange(sides)[None]
        j = np.arange(n - 1)[:, None] * sides + (np.arange(sides)[None] + 1) % sides
        fs.append(np.stack([i, j, j + sides, i + sides], -1).reshape(-1, 4) + base)
        base += n * sides
    kit.mesh("twigs", np.concatenate(vs), np.concatenate(fs), np.concatenate(cs), True)


def needles(pos, along, length, width, colour):
    """Flat blades. along (n,3) is the way each points."""
    n = len(pos)
    a = along / np.linalg.norm(along, axis=1)[:, None]
    up = np.array([0, 0, 1.0]) + rng.normal(0, 0.35, (n, 3))
    s = np.cross(a, up)
    s /= np.linalg.norm(s, axis=1)[:, None] + 1e-9
    nrm = np.cross(s, a)
    t = np.array([0, 0.3, 0.68, 1.0])
    w = np.array([0.8, 1.0, 0.9, 0.1])
    out = []
    for k in range(4):
        mid = pos + a * (length * t[k])[:, None] + nrm * (0.25 * length * math.sin(t[k] * 2.2) * 0.4)[:, None]
        for sgn in (-1, 1):
            out.append(mid + s * (sgn * w[k] * width * 0.5)[:, None])
    v = np.stack(out, 1).reshape(-1, 3)
    q = np.array([[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6]])
    f = (q[None] + (np.arange(n) * 8)[:, None, None]).reshape(-1, 4)
    shade = np.repeat(colour[:, None], 8, 1) * np.linspace(0.8, 1.12, 8)[None, :, None]
    kit.mesh("needles", v, f, shade.reshape(-1, 3))


# How wide a leaf is along its length, from the stalk to the tip.
ROWS = np.array([0.0, 0.14, 0.36, 0.66, 1.0])
SHAPES = {
    "birch": np.array([0.10, 0.86, 0.96, 0.52, 0.0]),
    "poplar": np.array([0.16, 1.0, 0.94, 0.46, 0.0]),
    "hazel": np.array([0.30, 0.86, 1.0, 0.90, 0.06]),
    "thorn": np.array([0.10, 0.62, 1.0, 0.82, 0.10]),
}
SMALLEST = 0.006


def blades(kind, pos, along, face, length, width, colour):
    """Leaves with a rib down the middle: both halves lean up from it, and the tip hangs. along (n,3) is the way each
    points and face (n,3) the way it looks. A leaf that would touch the edge of the picture is left out."""
    a = along / np.linalg.norm(along, axis=1)[:, None]
    tip = pos + a * length[:, None]
    inside = (np.abs(tip[:, 1]) + width * 0.3 < 0.242) & (tip[:, 0] < 0.985) & (tip[:, 0] > 0.0) & (np.abs(pos[:, 1]) + width * 0.4 < 0.242) & (length > SMALLEST)
    pos, a, face, length, width, colour = pos[inside], a[inside], face[inside], length[inside], width[inside], colour[inside]
    n = len(pos)
    s = np.cross(a, face)
    s /= np.linalg.norm(s, axis=1)[:, None] + 1e-9
    up = np.cross(s, a)
    cup = rng.uniform(0.12, 0.42, n)
    hang = rng.uniform(0.05, 0.45, n)
    vs, cs = [], []
    for t, w in zip(ROWS, SHAPES[kind]):
        mid = pos + a * (length * t)[:, None] - up * (hang * length * t * t)[:, None]
        half = (w * width * 0.5)[:, None]
        for sgn in (-1, 0, 1):
            vs.append(mid + s * sgn * half + up * (abs(sgn) * cup)[:, None] * half)
            # Paler along the rib, and burnt at the edge.
            cs.append(colour * (1.1 if sgn == 0 else 0.93) * (1.06 - 0.2 * t))
    v, c = np.stack(vs, 1).reshape(-1, 3), np.stack(cs, 1).reshape(-1, 3)
    q = np.array([[r * 3 + k, r * 3 + k + 1, r * 3 + k + 4, r * 3 + k + 3] for r in range(4) for k in range(2)])
    f = (q[None] + (np.arange(n) * 15)[:, None, None]).reshape(-1, 4)
    kit.mesh("leaves", v, f, np.clip(c, 0.001, 0.95))


def within(lines):
    """Ends every line where it would leave the picture."""
    out = []
    for p, level in lines:
        gone = (np.abs(p[:, 1]) > 0.232) | (p[:, 0] > 0.985)
        n = int(np.argmax(gone)) if gone.any() else len(p)
        if n > 2:
            out.append((p[:n], level))
    return out


def bough(pairs, angle, reach, wobble, droop, gap, forks, full=0.25):
    """The skeleton of a branch lying flat, root at x=0, tip at x=1. Returns lines from thick to thin.

    pairs: twigs on each side. reach: how far the longest get from the stem. gap: how many are missing. full: how far
    along it is widest."""
    t = np.linspace(0, 1, 24)
    stem = np.stack([t, np.cumsum(rng.normal(0, wobble, 24)) * 0.012, -droop * t**2], 1)
    stem[:, 1] -= stem[-1, 1] * t
    lines = [(stem, 0)]
    for side in (-1, 1):
        for k in range(pairs):
            if rng.random() < gap:
                continue
            f = 0.05 + 0.93 * (k + 0.5 + rng.uniform(-0.42, 0.42)) / pairs
            base = np.array([np.interp(f, t, stem[:, i]) for i in range(3)])
            long = reach * (min(1.0, f / full) ** 0.6 * ((1 - f) / (1 - full)) ** 0.7 if f > full else min(1.0, f / full) ** 0.6)
            long = long * rng.uniform(0.5, 1.18) + 0.02
            a = angle * rng.uniform(0.8, 1.2)
            long /= math.sin(min(a, 1.4)) * 0.85
            m = 12
            s = np.linspace(0, 1, m)
            bend = a * (1 - 0.35 * s) + rng.normal(0, 0.06) * s
            line = base + np.stack([np.cumsum(np.cos(bend)) / m * long, np.cumsum(np.sin(bend)) / m * long * side, -droop * s**2 * long + rng.normal(0, 0.03) * s * long], 1)
            line[:, 0] = np.minimum(line[:, 0], 1.0)
            lines.append((line, 1))
            for _ in range(rng.poisson(forks * long / reach)):
                g = rng.uniform(0.25, 0.85)
                from_ = np.array([np.interp(g, s, line[:, i]) for i in range(3)])
                r2 = long * (1 - g) * rng.uniform(0.35, 0.8) + 0.015
                a2 = np.interp(g, s, bend) + rng.choice([-1, 1]) * rng.uniform(0.5, 0.85)
                q = np.linspace(0, 1, 7)
                lines.append((from_ + np.stack([q * r2 * math.cos(a2), q * r2 * math.sin(a2) * side, -droop * q**2 * r2], 1), 2))
    return within(lines)


def shoots(count, angle, reach, wobble, forks, first=0.1):
    """The skeleton of a leafy twig: shoots left and right in turn, no two alike, and here and there none at all. It ends
    in a shoot of its own, a little short of the edge."""
    t = np.linspace(0, 1, 24)
    stem = np.stack([t * 0.9, np.cumsum(rng.normal(0, wobble, 24)) * 0.012, np.zeros(24)], 1)
    stem[:, 1] -= stem[-1, 1] * t * 0.7
    lines = [(stem, 0)]
    side = rng.choice([-1, 1])
    # Where nothing grows, so that sky shows through even from afar.
    bare = rng.uniform(0.3, 0.8)
    for k in range(count):
        side = -side
        f = first + (0.94 - first) * (k + rng.uniform(0.1, 0.9)) / count
        if abs(f - bare) < 0.05:
            continue
        base = np.array([np.interp(f, t, stem[:, i]) for i in range(3)])
        wide = min(1.0, (f / 0.3) ** 0.7) * (1.0 if f < 0.6 else 1 - 0.75 * ((f - 0.6) / 0.4) ** 1.5)
        long = reach * wide * rng.choice([rng.uniform(0.35, 0.65), rng.uniform(0.8, 1.2)], p=[0.35, 0.65])
        a = angle * rng.uniform(0.7, 1.35)
        long = long / max(0.45, math.sin(a))
        m = 10
        s = np.linspace(0, 1, m)
        bend = a * (1 - 0.45 * s) + rng.normal(0, 0.14) * s
        line = base + np.stack([np.cumsum(np.cos(bend)) / m * long, np.cumsum(np.sin(bend)) / m * long * side, rng.normal(0, 0.12) * s * long], 1)
        lines.append((line, 1))
        for _ in range(rng.poisson(forks)):
            g = rng.uniform(0.2, 0.8)
            from_ = np.array([np.interp(g, s, line[:, i]) for i in range(3)])
            r2 = long * rng.uniform(0.25, 0.55)
            a2 = np.interp(g, s, bend) * side + rng.choice([-1, 1]) * rng.uniform(0.5, 0.95)
            q = np.linspace(0, 1, 6)
            lines.append((from_ + np.stack([q * r2 * math.cos(a2), q * r2 * math.sin(a2), rng.normal(0, 0.15) * q * r2], 1), 2))
    return within(lines)


def along_lines(lines, per_metre, skip_stem=0.0):
    pos, way = [], []
    for p, level in lines:
        seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
        s = np.concatenate([[0], np.cumsum(seg)])
        n = max(1, int(s[-1] * per_metre))
        u = np.sort(rng.random(n)) * s[-1]
        if level == 0:
            u = u[u > skip_stem * s[-1]]
        q = np.stack([np.interp(u, s, p[:, i]) for i in range(3)], 1)
        d = np.stack([np.interp(np.minimum(u + 0.01, s[-1]), s, p[:, i]) - np.interp(np.maximum(u - 0.01, 0), s, p[:, i]) for i in range(3)], 1)
        pos.append(q)
        way.append(d / (np.linalg.norm(d, axis=1)[:, None] + 1e-9))
    return np.concatenate(pos), np.concatenate(way)


def around(way, spread):
    """Directions leaning away from a twig on every side, mostly left and right."""
    n = len(way)
    side = np.cross(way, [0, 0, 1.0])
    side /= np.linalg.norm(side, axis=1)[:, None] + 1e-9
    up = np.cross(side, way)
    a = rng.random(n) * 2 * np.pi
    return way * math.cos(spread) + (side * np.cos(a)[:, None] + up * (np.sin(a) * 0.65)[:, None]) * math.sin(spread)


def tone(colours, n, spread=0.16):
    c = np.array(colours)[rng.integers(0, len(colours), n)]
    return np.clip(c * np.exp(rng.normal(0, spread, (n, 1))), 0.001, 0.9)


def ramp(colours, x):
    """Colours in the order in which a leaf goes through them. x from 0 to 1."""
    c = np.array([srgb(*c) for c in colours])
    at = np.clip(x, 0, 1) * (len(c) - 1)
    return np.stack([np.interp(at, np.arange(len(c)), c[:, i]) for i in range(3)], 1)


def twigs(lines, thick, colours):
    tubes([p for p, _ in lines], [thick[i] for _, i in lines], tone([srgb(*c) for c in colours], len(lines)))


def foliage(kind, lines, apart, bare, length, width, colours, turned=0.5, vary=0.16, loose=0.45, open_=0.95):
    """Leaves left and right in turn along every shoot, on stalks of their own, most of them looking up at the light. The
    leaves of one shoot turn together: next to each other every colour at once would look like confetti.
    apart: metres from leaf to leaf. turned: how far along `colours` the middling leaf is."""
    pos, way, side, look, hue = [], [], [], [], []
    for p, level in lines:
        seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
        s = np.concatenate([[0], np.cumsum(seg)])
        at = np.arange((bare if level == 0 else 0.12) * s[-1], s[-1], apart)
        if len(at) == 0:
            continue
        at = np.append(at + rng.uniform(-0.35, 0.35, len(at)) * apart, s[-1])
        q = np.stack([np.interp(at, s, p[:, i]) for i in range(3)], 1)
        d = np.stack([np.interp(np.minimum(at + 0.01, s[-1]), s, p[:, i]) - np.interp(np.maximum(at - 0.01, 0), s, p[:, i]) for i in range(3)], 1)
        n = len(at)
        pos.append(q)
        way.append(d / (np.linalg.norm(d, axis=1)[:, None] + 1e-9))
        sides = np.where(np.arange(n) % 2 == 0, 1.0, -1.0) * rng.choice([-1, 1])
        sides[-1] = 0
        side.append(sides)
        hue.append(np.full(n, rng.normal(0, 0.2)) + np.linspace(-0.05, 0.1, n))
    pos, way, side, hue = np.concatenate(pos), np.concatenate(way), np.concatenate(side), np.concatenate(hue)
    n = len(pos)
    out = np.cross([0, 0, 1.0], way)
    lean = open_ * rng.uniform(0.65, 1.3, n)
    stalk = way * np.cos(lean)[:, None] + out * (np.sin(lean) * side)[:, None]
    stalk[:, 2] += rng.normal(0, 0.35, n)
    size = rng.uniform(0.62, 1.2, n)
    start = pos + stalk * (length * 0.35 * size)[:, None]
    face = np.array([0, 0, 1.0]) + rng.normal(0, loose, (n, 3))
    c = ramp(colours, turned + hue + rng.normal(0, vary, n)) * np.exp(rng.normal(0, 0.12, (n, 1)))
    blades(kind, start, stalk + rng.normal(0, 0.22, (n, 3)), face, length * size, width * size * rng.uniform(0.85, 1.1, n), c)


def berries(lines):
    """In bunches, on the side one sees."""
    p, _ = along_lines(lines, 4)
    p = np.repeat(p, 3, 0) + rng.normal(0, 0.011, (len(p) * 3, 3)) + [0, 0, 0.02]
    p = p[(np.abs(p[:, 1]) < 0.225) & (p[:, 0] > 0.15) & (p[:, 0] < 0.97)]
    a = np.arange(6) / 6 * 2 * np.pi
    ring = np.stack([np.cos(a), np.sin(a), np.zeros(6)], 1)
    v = np.concatenate([ring * 0.0072, ring * 0.0047 + [0, 0, 0.005], [[0, 0, 0.0072]]])
    q = np.arange(6)
    f = np.concatenate([np.stack([q, (q + 1) % 6, (q + 1) % 6 + 6], 1), np.stack([q, (q + 1) % 6 + 6, q + 6], 1), np.stack([q + 6, (q + 1) % 6 + 6, np.full(6, 12)], 1)])
    size = rng.uniform(0.75, 1.15, len(p))
    vs, fs = kit.many(v, f, p, np.repeat(np.eye(3)[None], len(p), 0), size)
    kit.mesh("berries", vs, fs, np.repeat(tone([srgb(134, 34, 26), srgb(112, 26, 24)], len(p), 0.1), len(v), 0), True)


GOLD = [(104, 114, 44), (142, 140, 52), (186, 160, 56), (206, 172, 62), (190, 142, 50), (148, 102, 46)]


def branch(kind, k):
    """One picture's worth of branch, 1 metre long in its own units, whatever the tree does with it."""
    if kind in ("spruce", "spire"):
        # A branch is three metres long, so a needle is no wider than a point of the picture. What one sees are the twigs,
        # each a thin brush, and the sky between them.
        lines = bough(21, 0.92, 0.235, 0.6, 0.06, 0.14, 4.6) if kind == "spruce" else bough(22, 0.8, 0.2, 0.5, 0.05, 0.12, 3.6, 0.2)
        twigs(lines, (0.009, 0.0030, 0.0020), [(92, 68, 48)])
        p, w = along_lines(lines, 1500, 0.02)
        n = len(p)
        tip = smooth(0.45, 1.05, np.abs(p[:, 1]) / 0.2 + p[:, 0] * 0.35 + rng.random(n) * 0.5 - 0.25)[:, None]
        dark = [srgb(38, 55, 33), srgb(48, 65, 37), srgb(32, 49, 33)] if kind == "spruce" else [srgb(42, 58, 42), srgb(52, 68, 46), srgb(36, 52, 40)]
        c = mix(tone(dark, n), tone([srgb(80, 98, 48), srgb(94, 108, 56)], n), tip * 0.65)
        needles(p, around(w, 0.8), np.full(n, 0.0125) * (0.7 + 0.5 * rng.random(n)), np.full(n, 0.0024), c)
    elif kind == "larch":
        lines = bough(15, 0.95, 0.235, 0.9, 0.1, 0.16, 2.6)
        twigs(lines, (0.011, 0.0036, 0.0026), [(112, 84, 60)])
        p, w = along_lines(lines, 84, 0.05)
        m = 15
        n = len(p) * m
        way = rng.normal(size=(n, 3)) * np.array([1, 1, 0.8]) + np.repeat(w, m, 0) * 0.5
        c = np.repeat(tone([srgb(206, 158, 54), srgb(190, 136, 42), srgb(216, 176, 74), srgb(168, 140, 58)], len(p), 0.14), m, 0)
        needles(np.repeat(p, m, 0), way, np.full(n, 0.0175) * (0.7 + 0.5 * rng.random(n)), np.full(n, 0.0028), c * np.exp(rng.normal(0, 0.1, (n, 1))))
    elif kind == "birch":
        # Whips that hang, with small leaves and much air.
        lines = shoots(13, 0.5, 0.18, 1.0, 1.1)
        twigs(lines, (0.0065, 0.0032, 0.0024), [(74, 54, 46)])
        foliage(kind, lines, 0.0165, 0.05, 0.045, 0.036, GOLD, 0.5)
    elif kind == "poplar":
        # Shoots that all press forward. Its leaves are as wide as long, on long stalks.
        lines = shoots(17, 0.66, 0.205, 0.8, 1.6)
        twigs(lines, (0.0095, 0.0042, 0.003), [(116, 106, 86)])
        foliage(kind, lines, 0.0165, 0.06, 0.054, 0.052, GOLD, 0.42, open_=1.05)
    elif kind == "hazel":
        lines = shoots(11, 0.85, 0.18, 1.2, 0.9)
        twigs(lines, (0.012, 0.006, 0.004), [(104, 84, 64)])
        foliage(kind, lines, 0.034, 0.05, 0.082, 0.072, [(84, 100, 42), (112, 120, 48), (150, 142, 54), (178, 146, 56), (152, 106, 48)], 0.4, 0.14, 0.4)
    elif kind == "thorn":
        lines = shoots(15, 0.95, 0.19, 1.5, 1.6, 0.05)
        twigs(lines, (0.011, 0.0055, 0.004), [(86, 72, 62), (104, 90, 78)])
        foliage(kind, lines, 0.0165, 0.03, 0.042, 0.036, [(66, 80, 38), (84, 92, 42), (108, 100, 46), (126, 92, 46), (118, 70, 40)], 0.36, 0.15)
        berries(lines)
    else:
        lines = bough(7, 0.85, 0.21, 2.0, 0.12, 0.25, 1.4, 0.3)
        twigs(lines, (0.017, 0.0085, 0.006), [(136, 128, 118), (110, 102, 94)])


# ---- bark

BARKS = {
    "spruce": (srgb(80, 67, 56), srgb(124, 107, 91)),
    "spire": (srgb(86, 75, 65), srgb(130, 115, 100)),
    "larch": (srgb(98, 74, 58), srgb(146, 116, 94)),
    "birch": (srgb(186, 181, 172), srgb(222, 218, 209)),
    "poplar": (srgb(96, 90, 78), srgb(150, 144, 129)),
    "snag": (srgb(118, 112, 104), srgb(166, 160, 150)),
    "hazel": (srgb(92, 78, 63), srgb(130, 113, 93)),
    "thorn": (srgb(74, 65, 57), srgb(112, 100, 87)),
}


# Limbs and stems have young bark: brown on a birch however white its trunk is. It fills the end of the bark picture.
YOUNG = {"birch": srgb(92, 70, 60), "poplar": srgb(128, 122, 106), "hazel": srgb(112, 92, 72), "thorn": srgb(94, 82, 72)}
YOUNG_FROM = 0.86


def drawn(u, v, across, up, octaves, seed):
    """Noise pulled out along the trunk: `across` cells around it and about `up` along it. It repeats only around."""
    total, amp = 0.0, 1.0
    for o in range(octaves):
        p = across * 2**o
        total = total + amp * noise(u * p, v * up * 2**o, p, seed * 31 + o)
        amp *= 0.5
    return total


def bark(kind):
    u, v = np.meshgrid((np.arange(WIDE) + 0.5) / WIDE, (np.arange(TALL) + 0.5) / TALL)
    dark, light = BARKS[kind]
    if kind == "birch":
        # Pores drawn out around the trunk, in bands, and black marks where branches were.
        pore = noise(u * 9, v * 46, 46, 92) + 0.45 * noise(u * 22, v * 60, 60, 93)
        bands = 0.5 + 0.5 * fbm(u, v, 5, 2, 90)
        line = smooth(0.62, 0.86, pore + 0.32 * bands)
        line = np.maximum(line, smooth(0.30, 0.42, drawn(v, u, 5, 3, 3, 97) - 0.22 + 0.2 * drawn(v, u, 24, 9, 2, 98)))
        c = mix(mix(dark, light, np.clip(0.55 + 0.8 * fbm(u, v, 4, 5, 94), 0, 1)[..., None]), srgb(58, 51, 47), line[..., None] * 0.92)
        h = -line * 0.3 + fbm(u, v, 12, 4, 95) * 0.1
    elif kind in ("poplar", "larch", "snag"):
        # Old bark: ridges that run up the trunk, part and meet again, with deep furrows between them.
        bend = fbm(u, v, 4, 3, 91) * 0.05
        furrow = smooth(0.03, 0.3, np.abs(drawn(u + bend, v, 11, 2.2, 1, 96))) * smooth(0.0, 0.2, np.abs(drawn(u + bend, v, 17, 3.5, 1, 97)))
        crumbs = 0.5 + 0.5 * drawn(u, v, 34, 14, 3, 98)
        h = furrow * (0.55 + 0.25 * crumbs)
        c = mix(dark * 0.42, light, np.clip(furrow * (0.62 + 0.5 * crumbs), 0, 1)[..., None])
    else:
        # Scales, or smooth stems with a few cracks.
        d1, d2, which, _, _ = kit.cells(u + fbm(u, v, 6, 2, 91) * 0.03, v, 26, 20, 96)
        edge = smooth(0.02, 0.22, d2 - d1)
        own = np.random.default_rng(97).random(26 * 20)[which]
        crumbs = 0.5 + 0.5 * drawn(u, v, 30, 14, 3, 98)
        deep = 0.35 if kind in ("hazel", "thorn") else 0.8
        h = edge * 0.3 * deep + crumbs * 0.15
        c = mix(dark * (1 - 0.35 * deep), light, np.clip((1 - deep + deep * edge) * (0.4 + 0.35 * own + 0.4 * crumbs), 0, 1)[..., None])
    if kind in YOUNG:
        end = u > YOUNG_FROM - 0.02
        grain = 0.5 + 0.5 * fbm(u, v, 24, 3, 89)
        c = np.where(end[..., None], YOUNG[kind] * (0.72 + 0.5 * grain[..., None]), c)
        h = np.where(end, grain * 0.08, h)
    dy, dx = np.gradient(h * 14)
    n = np.dstack([-dx, dy, np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2)[..., None]
    return np.clip(c, 0.003, 0.95), n, np.ones((TALL, WIDE))


# ---- the sheet


def fill(rgb, a):
    """Spreads colour outward past the edges, so smaller copies of the picture have no dark rims."""
    out, known = rgb * a[..., None], a.copy()
    for r in (1, 2, 4, 8, 16, 32, 64):
        acc, w = np.zeros_like(out), np.zeros_like(known)
        for dy, dx in ((0, r), (0, -r), (r, 0), (-r, 0), (r, r), (-r, -r), (r, -r), (-r, r)):
            acc += np.roll(out, (dy, dx), (0, 1))
            w += np.roll(known, (dy, dx), (0, 1))
        k = np.clip(1 - known, 0, 1)
        out += acc / np.maximum(w, 1e-4)[..., None] * k[..., None] * (w > 1e-4)[..., None]
        known = np.where(w > 1e-4, 1.0, known)
    return out / np.maximum(known, 1e-4)[..., None]


def cell(kind, k):
    """One picture of the sheet: colour, direction and how solid."""
    global rng
    if k == COLUMNS - 1:
        return bark(kind)
    # Its own dice, so that a change to one kind leaves the others as they were.
    rng = np.random.default_rng(1971 + KINDS.index(kind) * 10 + k)
    kit.reset()
    branch(kind, k)
    cam = kit.top_camera(1.04)
    cam.location.x = 0.5
    r = kit.render(kit.material("c", kit.show_colour), WIDE, TALL, 32)
    m = kit.render(kit.material("n", kit.show_normal), WIDE, TALL, 16)
    d = kit.render(kit.material("d", kit.show_height_and_shade(0.05, 3)), WIDE, TALL, 24)
    a = np.clip(r[..., 3], 0, 1)
    safe = np.maximum(a, 1e-3)[..., None]
    shade = np.clip(d[..., 1] / safe[..., 0], 0, 1)
    c = r[..., :3] / safe * mix(1.0, shade, 0.6)[..., None]
    n = m[..., :3] / safe * 2 - 1
    return fill(np.clip(c, 0, 1), a), fill(n, a), a


def sheet(out, only=None):
    """Writes the sheet. Pictures made before are kept in `out`/cells and used again; `only` names the kinds to make anew."""
    h, w = TALL * len(KINDS), WIDE * COLUMNS
    colour, shape = np.zeros((h, w, 3)), np.zeros((h, w, 3))
    os.makedirs(os.path.join(out, "cells"), exist_ok=True)
    for row, kind in enumerate(KINDS):
        for k in range(COLUMNS):
            kept = os.path.join(out, "cells", f"{kind}-{k}.npz")
            if only is not None and kind not in only and os.path.exists(kept):
                z = np.load(kept)
                c, n, a = z["c"], z["n"], z["a"]
            else:
                c, n, a = cell(kind, k)
                np.savez_compressed(kept, c=c.astype(np.float32), n=n.astype(np.float32), a=a.astype(np.float32))
            y, x = row * TALL, k * WIDE
            colour[y : y + TALL, x : x + WIDE] = kit.to_srgb(c)
            shape[y : y + TALL, x : x + WIDE] = np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, a])
        print(f"tree sheet: {kind}", flush=True)
    kit.write_png(os.path.join(out, "sheet-colour.png"), colour)
    kit.write_png(os.path.join(out, "sheet-shape.png"), shape)
    # How much leaf there is in eight by four parts of every picture, for the light in the crown.
    solid = shape[..., 2].reshape(len(KINDS), TALL, COLUMNS, WIDE).transpose(0, 2, 1, 3)
    np.save(os.path.join(out, "solid.npy"), solid.reshape(len(KINDS), COLUMNS, 4, TALL // 4, 8, WIDE // 8).mean((3, 5)))
