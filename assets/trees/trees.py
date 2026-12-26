"""Trees, in three steps.

    blender -b -P assets/trees/trees.py -- <out folder> <built folder>

1. Branches are modelled needle by needle and leaf by leaf, then photographed onto one sheet: sheet-colour, sheet-shape.
   Three branches and the bark in a row, a row for each kind.
2. Trees and bushes are built from a trunk and bent cards that show those branches: trees.glb, two sizes of each.
3. Each is photographed from 64 directions, for forests in the distance: far-<kind>-colour, far-<kind>-shape.

What keeps a card from looking like one big leaf is its outline. Branches are narrow and ragged, with gaps that still
show when the whole branch is ten pixels long, and no two grow at the same height.

In the shape pictures, red and green hold the direction of the surface and blue holds how solid it is.
"""

import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../blender"))
import kit  # noqa: E402
from kit import fbm, mix, smooth, srgb  # noqa: E402

WIDE, TALL = 512, 256
COLUMNS = 4
# The order is the one in src/world/scatter.ts.
KINDS = ["spruce", "spire", "larch", "birch", "poplar", "snag", "hazel", "thorn"]
VIEWS = 8
VIEW_PX = 160
rng = np.random.default_rng(1971)


# ---- 1. branches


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


def leaves(pos, along, length, width, colour, lift=0.25, fold=0.0, rounder=False):
    """Flat blades: needles, or leaves when `rounder`. along (n,3) is the way each points."""
    n = len(pos)
    a = along / np.linalg.norm(along, axis=1)[:, None]
    up = np.array([0, 0, 1.0]) + rng.normal(0, 0.6 if rounder else 0.35, (n, 3))
    s = np.cross(a, up)
    s /= np.linalg.norm(s, axis=1)[:, None] + 1e-9
    nrm = np.cross(s, a)
    t = np.array([0, 0.3, 0.68, 1.0])
    w = np.array([0.12, 1.0, 0.72, 0.02]) if rounder else np.array([0.8, 1.0, 0.9, 0.1])
    out = []
    for k in range(4):
        mid = pos + a * (length * t[k])[:, None] + nrm * (lift * length * math.sin(t[k] * 2.2) * 0.4)[:, None]
        for sgn in (-1, 1):
            out.append(mid + s * (sgn * w[k] * width * 0.5)[:, None] + nrm * (fold * w[k] * width)[:, None])
    v = np.stack(out, 1).reshape(-1, 3)
    q = np.array([[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6]])
    f = (q[None] + (np.arange(n) * 8)[:, None, None]).reshape(-1, 4)
    shade = np.repeat(colour[:, None], 8, 1) * np.linspace(0.8, 1.12, 8)[None, :, None]
    kit.mesh("leaves", v, f, shade.reshape(-1, 3))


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
    return lines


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


BARKS = {
    "spruce": (srgb(84, 66, 52), srgb(128, 104, 84)),
    "spire": (srgb(88, 74, 62), srgb(132, 114, 96)),
    "larch": (srgb(98, 74, 58), srgb(146, 116, 94)),
    "birch": (srgb(196, 192, 184), srgb(226, 222, 214)),
    "poplar": (srgb(92, 86, 74), srgb(150, 144, 128)),
    "snag": (srgb(118, 112, 104), srgb(166, 160, 150)),
    "hazel": (srgb(92, 76, 60), srgb(134, 114, 92)),
    "thorn": (srgb(70, 60, 52), srgb(112, 98, 84)),
}


def twigs(lines, thick, colours):
    tubes([p for p, _ in lines], [thick[i] for _, i in lines], tone([srgb(*c) for c in colours], len(lines)))


def foliage(lines, dense, bare, length, width, colours, spread=1.0, loose=0.35, lift=0.3):
    """Leaves along the twigs, in little bunches so that light gets through between them."""
    p, w = along_lines(lines, dense, bare)
    n = len(p)
    way = around(w, spread) + rng.normal(0, loose, (n, 3))
    c = tone([srgb(*c) for c in colours], n, 0.14)
    leaves(p, way, length * rng.uniform(0.6, 1.25, n), width * rng.uniform(0.7, 1.2, n), c, lift, 0.12, True)


def branch(kind, k):
    """One picture's worth of branch, 1 metre long in its own units, whatever the tree does with it."""
    if kind in ("spruce", "spire"):
        lines = bough(13, 0.92, 0.235, 0.6, 0.06, 0.12, 2.4) if kind == "spruce" else bough(14, 0.8, 0.2, 0.5, 0.05, 0.1, 1.8, 0.2)
        twigs(lines, (0.010, 0.0044, 0.003), [(92, 68, 48)])
        p, w = along_lines(lines, 760, 0.02)
        n = len(p)
        tip = smooth(0.45, 1.05, np.abs(p[:, 1]) / 0.2 + p[:, 0] * 0.35 + rng.random(n) * 0.5 - 0.25)[:, None]
        dark = [srgb(38, 55, 33), srgb(48, 65, 37), srgb(32, 49, 33)] if kind == "spruce" else [srgb(42, 58, 42), srgb(52, 68, 46), srgb(36, 52, 40)]
        c = mix(tone(dark, n), tone([srgb(80, 98, 48), srgb(94, 108, 56)], n), tip * 0.65)
        leaves(p, around(w, 0.85), np.full(n, 0.0235) * (0.7 + 0.5 * rng.random(n)), np.full(n, 0.0040), c)
    elif kind == "larch":
        lines = bough(11, 0.95, 0.235, 0.9, 0.1, 0.16, 1.6)
        twigs(lines, (0.012, 0.0048, 0.0034), [(112, 84, 60)])
        p, w = along_lines(lines, 62, 0.05)
        m = 15
        n = len(p) * m
        way = rng.normal(size=(n, 3)) * np.array([1, 1, 0.8]) + np.repeat(w, m, 0) * 0.5
        c = np.repeat(tone([srgb(206, 158, 54), srgb(190, 136, 42), srgb(216, 176, 74), srgb(168, 140, 58)], len(p), 0.14), m, 0)
        leaves(np.repeat(p, m, 0), way, np.full(n, 0.028) * (0.7 + 0.5 * rng.random(n)), np.full(n, 0.0040), c * np.exp(rng.normal(0, 0.1, (n, 1))))
    elif kind == "birch":
        lines = bough(9, 0.7, 0.21, 1.3, 0.16, 0.2, 2.2, 0.4)
        twigs(lines, (0.010, 0.0036, 0.0026), [(70, 50, 42)])
        foliage(lines, 104, 0.08, 0.044, 0.031, [(212, 164, 48), (226, 184, 70), (196, 134, 40), (158, 148, 58), (126, 130, 52)])
    elif kind == "poplar":
        lines = bough(10, 0.55, 0.19, 0.9, 0.05, 0.14, 2.0, 0.45)
        twigs(lines, (0.011, 0.0042, 0.003), [(112, 100, 80)])
        foliage(lines, 74, 0.08, 0.050, 0.042, [(196, 168, 62), (166, 156, 62), (128, 138, 58), (212, 176, 70), (108, 122, 54)])
    elif kind == "hazel":
        lines = bough(7, 0.75, 0.2, 1.4, 0.1, 0.12, 1.8, 0.45)
        twigs(lines, (0.013, 0.006, 0.004), [(104, 84, 64)])
        foliage(lines, 46, 0.06, 0.074, 0.062, [(150, 146, 60), (124, 130, 54), (186, 156, 62), (104, 116, 50), (160, 118, 52)])
    elif kind == "thorn":
        lines = bough(10, 0.95, 0.21, 1.6, 0.04, 0.12, 2.4, 0.4)
        twigs(lines, (0.012, 0.0055, 0.004), [(86, 72, 62), (104, 90, 78)])
        foliage(lines, 104, 0.04, 0.036, 0.029, [(92, 98, 46), (106, 92, 48), (76, 90, 44), (128, 92, 48), (112, 108, 54)])
        # Berries.
        p, _ = along_lines(lines, 13)
        n = len(p)
        leaves(p + rng.normal(0, 0.008, (n, 3)) + [0, 0, 0.012], rng.normal(size=(n, 3)) * [1, 1, 0.2], np.full(n, 0.015), np.full(n, 0.014), tone([srgb(168, 38, 28), srgb(146, 30, 26)], n), 0.6, 0.0, True)
    else:
        lines = bough(7, 0.85, 0.21, 2.0, 0.12, 0.25, 1.4, 0.3)
        twigs(lines, (0.017, 0.0085, 0.006), [(136, 128, 118), (110, 102, 94)])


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


def bark(kind):
    u, v = np.meshgrid((np.arange(WIDE) + 0.5) / WIDE, (np.arange(TALL) + 0.5) / TALL)
    dark, light = BARKS[kind]
    warp = fbm(u, v, 4, 4, 91) * 0.05
    if kind == "birch":
        line = smooth(0.36, 0.6, fbm(u * 1.0, v, 6, 3, 92) + 0.9 * np.abs(np.sin((v + warp * 0.3) * 71)) ** 9 * fbm(u, v, 9, 3, 93) * 3)
        c = mix(mix(dark, light, np.clip(0.5 + fbm(u, v, 5, 5, 94), 0, 1)[..., None]), srgb(52, 46, 42), line[..., None])
        h = -line * 0.3 + fbm(u, v, 12, 4, 95) * 0.1
    else:
        ridge = np.abs(fbm(u + warp, v * 1.0, 9, 1, 96)) + 0.5 * np.abs(fbm(u + warp, v, 14, 3, 97))
        plates = smooth(0.04, 0.32, ridge)
        c = mix(dark * 0.5, light, (plates * (0.7 + 0.3 * fbm(u, v, 24, 3, 98)))[..., None])
        h = plates * 0.55 + fbm(u, v, 30, 3, 99) * 0.1
    dy, dx = np.gradient(h * 14)
    n = np.dstack([-dx, dy, np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2)[..., None]
    return np.clip(c, 0.003, 0.95), n, np.ones((TALL, WIDE))


def sheet(out):
    h, w = TALL * len(KINDS), WIDE * COLUMNS
    colour, shape = np.zeros((h, w, 3)), np.zeros((h, w, 3))
    for row, kind in enumerate(KINDS):
        for k in range(COLUMNS):
            if k == COLUMNS - 1:
                c, n, a = bark(kind)
            else:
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
                c, n = fill(np.clip(c, 0, 1), a), fill(n, a)
            y, x = row * TALL, k * WIDE
            colour[y : y + TALL, x : x + WIDE] = kit.to_srgb(c)
            shape[y : y + TALL, x : x + WIDE] = np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, a])
        print(f"tree sheet: {kind}", flush=True)
    kit.write_png(os.path.join(out, "sheet-colour.png"), colour)
    kit.write_png(os.path.join(out, "sheet-shape.png"), shape)


# ---- 2. trees


class Tree:
    def __init__(self, kind):
        self.row = KINDS.index(kind)
        self.v, self.n, self.uv, self.c, self.f = [], [], [], [], []
        self.count = 0

    def add(self, v, n, uv, c, f):
        self.v.append(v)
        self.n.append(n)
        self.uv.append(uv)
        self.c.append(c)
        self.f.append(np.asarray(f) + self.count)
        self.count += len(v)

    def region(self, k, u, v):
        """Places u, v (0-1) inside one cell of the sheet, a hair in from its edges."""
        e = 0.004
        return np.stack([(k + e + u * (1 - 2 * e)) / COLUMNS, (self.row + e + v * (1 - 2 * e)) / len(KINDS)], -1)

    # Pictures for the distance are drawn with thicker trunks, or the crowns of thin trees would float in the air.
    stout = 1.0

    def trunk(self, path, radii, sides, metres=2.2, shade=None):
        """path (n,3). Bark repeats, so every stretch gets its own corners. shade: how much light reaches each point."""
        shade = np.full(len(path), 0.62) if shade is None else shade
        radii = radii * Tree.stout
        for i in range(len(path) - 1):
            a = np.arange(sides + 1) / sides * 2 * np.pi
            ring = np.stack([np.cos(a), np.sin(a), np.zeros(sides + 1)], 1)
            seg = np.linalg.norm(path[i + 1] - path[i])
            top = min(1.0, seg / metres)
            v = np.concatenate([path[i] + ring * radii[i], path[i + 1] + ring * radii[i + 1]])
            n = np.concatenate([ring, ring])
            u = np.concatenate([np.arange(sides + 1) / sides] * 2)
            w = np.concatenate([np.zeros(sides + 1), np.full(sides + 1, top)])
            c = np.tile([0.0, 0.0, 0.5], (len(v), 1))
            c[:, 0] = np.repeat(shade[i : i + 2], sides + 1)
            q = np.arange(sides)
            f = np.concatenate([np.stack([q, q + 1, q + sides + 2], 1), np.stack([q, q + sides + 2, q + sides + 1], 1)])
            self.add(v, n, self.region(3, u, w), c, f)

    def card(self, root, yaw, pitch, length, shade, centre, droop=0.3, lift=0.0, roll=0.0, roof=None, segs=2, flat=0.45, wide=0.5):
        """A bent strip with a branch on it, growing out of `root`. It hangs by `droop` and its tip turns up by `lift`.
        `roof` folds it along the stem, so both sides hang. `centre` is what its light falls away from."""
        t = np.linspace(0, 1, segs + 1)
        ang = pitch - droop * t + lift * t**2
        step = length / segs
        x = np.concatenate([[0], np.cumsum(np.cos(ang[:-1]) * step)])
        z = np.concatenate([[0], np.cumsum(np.sin(ang[:-1]) * step)])
        d = np.array([math.cos(yaw), math.sin(yaw), 0])
        s = np.array([-math.sin(yaw), math.cos(yaw), 0])
        ahead = np.cos(ang)[:, None] * d + np.sin(ang)[:, None] * np.array([0, 0, 1.0])
        up = -np.sin(ang)[:, None] * d + np.cos(ang)[:, None] * np.array([0, 0, 1.0])
        mid = root + x[:, None] * d + z[:, None] * np.array([0, 0, 1.0])
        half = length * wide / 2
        cell = int(rng.integers(0, 3))
        flip = rng.random() < 0.5
        own = rng.random()
        sway = t**1.5 * min(1.0, length / 2.2)
        for sgn in (-1, 1) if roof is not None else (0,):
            if sgn:
                out = s * sgn * math.cos(roof) - up * math.sin(roof)
                out = out * math.cos(roll) + np.cross(ahead, out) * math.sin(roll)
                edge = mid + out * half
                v = np.concatenate([mid, edge])
                vv = np.concatenate([np.full(segs + 1, 0.5), np.full(segs + 1, 0.5 - 0.5 * sgn)])
                face = np.cross(ahead, out) * sgn
            else:
                side = s * math.cos(roll) + up * math.sin(roll)
                v = np.concatenate([mid - side * half, mid + side * half])
                vv = np.concatenate([np.ones(segs + 1), np.zeros(segs + 1)])
                face = np.cross(ahead, side)
                face *= np.sign(face[:, 2:3]) + (face[:, 2:3] == 0)
            if flip:
                vv = 1 - vv
            face = np.concatenate([face, face])
            ball = v - centre
            ball /= np.linalg.norm(ball, axis=1)[:, None] + 1e-9
            n = face * flat + ball * (1 - flat)
            n /= np.linalg.norm(n, axis=1)[:, None]
            uu = np.concatenate([t, t])
            c = np.stack([np.clip(np.concatenate([shade * (0.42 + 0.58 * t**0.8)] * 2), 0, 1), np.concatenate([sway, sway]), np.full(len(v), own)], 1)
            m = segs + 1
            q = np.arange(segs)
            f = np.concatenate([np.stack([q, q + 1, q + m + 1], 1), np.stack([q, q + m + 1, q + m], 1)])
            self.add(v, n, self.region(cell, uu, vv), c, f)

    def object(self, name):
        v, n, uv, c, f = (np.concatenate(a) for a in (self.v, self.n, self.uv, self.c, self.f))
        ob = kit.mesh(name, v, f, None, True)
        me = ob.data
        layer = me.uv_layers.new(name="uv")
        # Blender counts v upward, pictures count it downward.
        loops = uv[f.ravel()].copy()
        loops[:, 1] = 1 - loops[:, 1]
        layer.data.foreach_set("uv", loops.astype(np.float32).ravel())
        a = me.color_attributes.new("col", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel())
        me.normals_split_custom_set_from_vertices(n)
        return ob


def trunk_path(h, bend, n):
    t = np.linspace(0, 1, n)
    x = bend * h * (np.sin(t * 2.1 + 0.3) - math.sin(0.3)) * 0.1
    y = bend * h * (np.cos(t * 1.7) - 1) * 0.08
    return np.stack([x, y, t * h], 1), t


# Height, reach of the lowest branches, height of the first, how fast the crown narrows, trunk, number of branches as a
# full and as a simple model, and how much they hang.
CONIFERS = {
    "spruce": dict(h=20.0, crown=3.6, first=0.04, taper=0.84, trunk=0.27, count=(225, 112), hang=0.62, bend=0.12),
    "spire": dict(h=21.0, crown=2.45, first=0.03, taper=0.7, trunk=0.22, count=(235, 112), hang=0.8, bend=0.1),
    "larch": dict(h=18.0, crown=3.5, first=0.14, taper=0.8, trunk=0.24, count=(185, 90), hang=0.4, bend=0.3),
}


def conifer(kind, near):
    """Branches wind around the trunk, each at its own height. Tiers would show as steps from the air."""
    s = CONIFERS[kind]
    h, first = s["h"], s["first"]
    tree = Tree(kind)
    path, t = trunk_path(h, s["bend"], 9 if near else 4)
    radii = s["trunk"] * (1 - t) ** 0.85 + 0.012
    radii[0] *= 1.45
    foot = np.array([0, 0, 0.4])
    # Inside the crown it is dark. Lit from top to bottom, the trunk shows through the branches as a bright line.
    tree.trunk(path - foot, radii, 8 if near else 5, 2.2, mix(0.6, 0.3 if kind == "larch" else 0.14, smooth(first * 0.6, first + 0.1, t)))
    count = s["count"][0 if near else 1]
    for k in range(count):
        f = first + (0.985 - first) * ((k + rng.uniform(0.1, 0.9)) / count) ** 0.94
        low = min(1.0, (f - first) / 0.13)
        reach = s["crown"] * (1 - f) ** s["taper"] * (0.66 + 0.34 * low) + 0.22
        # Some are young, some have been broken by snow, and now and then one sticks out.
        length = reach * np.clip(rng.normal(1.0, 0.17), 0.5, 1.4) * (0.55 if rng.random() < 0.07 else 1.0)
        root = np.array([np.interp(f, t, path[:, i]) for i in range(3)]) - foot
        yaw = k * 2.39996 + rng.normal(0, 0.28)
        pitch = mix(-0.12, 0.85, f**1.5) + rng.normal(0, 0.11)
        hang = s["hang"] * (1 - 0.75 * f)
        shade = mix(0.58, 1.0, f**0.8) * rng.uniform(0.74, 1.08)
        centre = np.array([0, 0, root[2] - length * 0.75])
        if near:
            tree.card(root, yaw, pitch, length, shade, centre, hang, hang * 0.55, rng.normal(0, 0.22), rng.uniform(0.5, 1.0), 2, 0.45, 0.62)
        else:
            tree.card(root, yaw, pitch - hang * 0.35, length * 1.04, shade, centre, 0.0, 0.0, (1 if k % 2 else -1) * rng.uniform(0.5, 1.1), None, 1, 0.4, 0.7)
    # Older twigs hang around the trunk, in the dark. Without them you see right through.
    inner = 22 if near and kind == "larch" else 8 if kind == "larch" else 72 if near else 26
    for k in range(inner):
        f = first + (0.93 - first) * (k + rng.random()) / inner
        a = k * 2.39996 + 1.0
        length = (s["crown"] * (1 - f) ** s["taper"] * 0.6 + 0.35) * rng.uniform(0.8, 1.2)
        # Across the front of the trunk as seen from outside, a little off it.
        way = a + rng.choice([-1, 1]) * rng.uniform(1.0, 1.7)
        root = np.array([np.interp(f, t, path[:, i]) for i in range(3)]) - foot
        root = root + (np.array([math.cos(a), math.sin(a), 0]) * (0.12 + length * 0.2)) - np.array([math.cos(way), math.sin(way), 0]) * length * 0.42
        root[2] += length * 0.2
        tree.card(root, way, rng.uniform(-0.75, -0.1), length, 0.46 + 0.3 * f, root - np.array([math.cos(a), math.sin(a), 0]) * length, 0.3, 0.0, rng.choice([-1, 1]) * rng.uniform(1.0, 1.5), None, 1, 0.3, 0.7)
    # The leading shoot.
    top = np.array([path[-1][0], path[-1][1], h - 1.9])
    for yaw in (0.4, 2.0):
        tree.card(top, yaw, 1.53, 1.75, 1.0, top - np.array([0, 0, 1.0]), 0.0, 0.0, 0.0, None, 1, 0.45, 0.27)
    return tree


# Height, trunk, the crown's middle and its half height and width, then clumps of leaves, cards in each and their size as
# a full and as a simple model. aim: how steeply branches rise. hang: how much their ends droop.
BROAD = {
    "birch": dict(h=14.0, trunk=0.165, mid=8.6, tall=5.0, wide=2.5, clumps=(24, 17), cards=(12, 5), size=1.3, aim=0.35, hang=0.9, bend=0.55),
    "poplar": dict(h=22.0, trunk=0.32, mid=11.4, tall=10.2, wide=1.4, clumps=(34, 24), cards=(10, 4), size=1.55, aim=1.1, hang=0.1, bend=0.1),
    "hazel": dict(h=3.3, trunk=0.05, mid=1.5, tall=1.5, wide=1.45, clumps=(15, 9), cards=(9, 4), size=0.85, aim=0.6, hang=0.5, bend=1.2),
    "thorn": dict(h=2.4, trunk=0.045, mid=1.0, tall=1.05, wide=1.2, clumps=(14, 8), cards=(9, 4), size=0.72, aim=0.35, hang=0.2, bend=1.4),
}


def broadleaf(kind, near):
    """Leaves grow in clumps at the ends of the limbs, with sky and shade between them."""
    s = BROAD[kind]
    bush = s["h"] < 5
    tree = Tree(kind)
    path, t = trunk_path(s["h"] * 0.96, s["bend"], (5 if bush else 9) if near else 3)
    radii = s["trunk"] * (1 - t) ** 0.8 + 0.01
    radii[0] *= 1.3
    foot = np.array([0, 0, 0.12 if bush else 0.3])
    if not bush:
        tree.trunk(path - foot, radii, 8 if near else 4, 1.8, mix(0.62, 0.42, smooth(0.25, 0.5, t)))
    clumps = s["clumps"][0 if near else 1]
    cards = s["cards"][0 if near else 1]
    middle = np.array([np.interp(s["mid"], path[:, 2], path[:, i]) for i in range(2)] + [s["mid"]])
    for k in range(clumps):
        z = 1 - 2 * (k + 0.5) / clumps
        a = k * 2.39996 + rng.normal(0, 0.35)
        r = rng.uniform(0.62, 1.0)
        # Egg shaped: fuller below the middle than above.
        round_ = math.sqrt(max(0.0, 1 - z * z)) * (1.0 - 0.3 * max(0, z)) + 0.08
        at = middle + np.array([math.cos(a) * round_ * r * s["wide"], math.sin(a) * round_ * r * s["wide"], z * r * s["tall"]])
        size = s["size"] * rng.uniform(0.75, 1.25) * (1.0 if near else 1.3)
        if near:
            # The limb that carries it.
            low = max(0.12 * s["h"], at[2] - (0.9 if s["aim"] < 1 else 2.6) * math.hypot(at[0], at[1]) - 0.3)
            root = np.array([np.interp(low, path[:, 2], path[:, i]) for i in range(2)] + [low]) - foot
            if bush:
                # A bush has no trunk. Every stem comes out of the ground.
                root = np.array([at[0] * 0.12 + rng.normal(0, 0.08), at[1] * 0.12 + rng.normal(0, 0.08), -foot[2]])
            q = np.linspace(0, 1, 3)[:, None]
            limb = root * (1 - q) + (at - foot) * q
            limb[1, 2] += 0.12 * np.linalg.norm(at - root)
            thick = s["trunk"] * 0.34 * (1 - at[2] / s["h"] * 0.5)
            tree.trunk(limb, np.array([thick, thick * 0.6, 0.008]), 3, 1.8)
        for j in range(cards):
            y = 1 - 2 * (j + 0.5) / cards
            b = j * 2.39996 + rng.random() * 6.283 / cards + k
            way = np.array([math.cos(b) * math.sqrt(1 - y * y), math.sin(b) * math.sqrt(1 - y * y), y])
            length = size * rng.uniform(0.8, 1.25)
            pitch = math.asin(np.clip(y, -1, 1)) * 0.55 + s["aim"] * 0.55 + rng.normal(0, 0.18)
            shade = mix(0.42, 1.0, y * 0.5 + 0.5) * mix(0.62, 1.0, r) * mix(0.74, 1.0, z * 0.5 + 0.5) * rng.uniform(0.82, 1.1)
            tree.card(at - foot + way * size * 0.06, b, pitch, length, shade, at - foot - np.array([0, 0, size * 0.5]), s["hang"], 0.0, rng.normal(0, 0.7), None, 2 if near else 1, 0.35, 0.56 if near else 0.75)
    return tree


def snag(near):
    tree = Tree("snag")
    h = 10.0
    path, t = trunk_path(h, 0.35, 7 if near else 3)
    radii = 0.2 * (1 - t) ** 0.55 + 0.05
    radii[0] *= 1.4
    tree.trunk(path - np.array([0, 0, 0.3]), radii, 7 if near else 5)
    n = 17 if near else 8
    for k in range(n):
        f = 0.3 + 0.66 * k / n
        root = np.array([np.interp(f, t, path[:, i]) for i in range(3)])
        length = 2.3 * (1.15 - f) * (0.5 + 0.8 * rng.random())
        tree.card(root, k * 2.4, 0.25 + rng.normal(0, 0.3), length, 0.9, root - np.array([0, 0, 1.0]), 0.2, 0.0, rng.normal(0, 0.8), None, 1)
    return tree


def build(kind, near):
    global rng
    rng = np.random.default_rng(KINDS.index(kind) * 10 + near)
    return conifer(kind, near) if kind in CONIFERS else broadleaf(kind, near) if kind in BROAD else snag(near)


# ---- 3. seen from far away


def picture(path, data):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = "Non-Color" if data else "sRGB"
    return img


def cut_out(name, out, emit):
    """Shows `emit` where the branch picture is solid, nothing elsewhere."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    end, hole, light, choose = (t.nodes.new(k) for k in ("ShaderNodeOutputMaterial", "ShaderNodeBsdfTransparent", "ShaderNodeEmission", "ShaderNodeMixShader"))
    shape = t.nodes.new("ShaderNodeTexImage")
    shape.image = picture(os.path.join(out, "sheet-shape.png"), True)
    sep = t.nodes.new("ShaderNodeSeparateColor")
    t.links.new(shape.outputs["Color"], sep.inputs[0])
    solid = t.nodes.new("ShaderNodeMath")
    solid.operation = "GREATER_THAN"
    solid.inputs[1].default_value = 0.4
    t.links.new(sep.outputs["Blue"], solid.inputs[0])
    t.links.new(solid.outputs[0], choose.inputs[0])
    t.links.new(hole.outputs[0], choose.inputs[1])
    t.links.new(light.outputs[0], choose.inputs[2])
    t.links.new(choose.outputs[0], end.inputs[0])
    t.links.new(emit(t, sep), light.inputs[0])
    return m


def far_colour(out):
    def emit(t, sep):
        c = t.nodes.new("ShaderNodeTexImage")
        c.image = picture(os.path.join(out, "sheet-colour.png"), False)
        a = t.nodes.new("ShaderNodeAttribute")
        a.attribute_name = "col"
        s = t.nodes.new("ShaderNodeSeparateColor")
        t.links.new(a.outputs["Color"], s.inputs[0])
        mul = t.nodes.new("ShaderNodeVectorMath")
        mul.operation = "SCALE"
        t.links.new(c.outputs["Color"], mul.inputs[0])
        t.links.new(s.outputs["Red"], mul.inputs["Scale"])
        return mul.outputs[0]

    return cut_out("far colour", out, emit)


def far_normal(out):
    def emit(t, sep):
        """The direction the leaf faces, in the tree's own space."""
        geo = t.nodes.new("ShaderNodeNewGeometry")
        flip = t.nodes.new("ShaderNodeVectorMath")
        flip.operation = "SCALE"
        side = t.nodes.new("ShaderNodeMath")
        side.operation = "MULTIPLY_ADD"
        side.inputs[1].default_value, side.inputs[2].default_value = -2, 1
        t.links.new(geo.outputs["Backfacing"], side.inputs[0])
        t.links.new(geo.outputs["Normal"], flip.inputs[0])
        t.links.new(side.outputs[0], flip.inputs["Scale"])
        own = t.nodes.new("ShaderNodeVectorTransform")
        own.vector_type, own.convert_from, own.convert_to = "NORMAL", "WORLD", "OBJECT"
        t.links.new(flip.outputs[0], own.inputs[0])
        half = t.nodes.new("ShaderNodeVectorMath")
        half.operation = "MULTIPLY_ADD"
        half.inputs[1].default_value = half.inputs[2].default_value = (0.5, 0.5, 0.5)
        t.links.new(own.outputs[0], half.inputs[0])
        return half.outputs[0]

    return cut_out("far normal", out, emit)


def view_direction(i, j):
    """Direction from the tree to the eye for picture i, j. The 64 are spread over the half of the sky above."""
    p, q = (i + 0.5) / VIEWS * 2 - 1, (j + 0.5) / VIEWS * 2 - 1
    x, y = (p + q) / 2, (p - q) / 2
    d = np.array([x, y, 1 - abs(x) - abs(y)])
    return d / np.linalg.norm(d)


def far(kind, tree, out):
    s = kit.reset()
    s.cycles.transparent_max_bounces = 64
    ob = tree.object(kind)
    me = ob.data
    bpy.data.objects.remove(ob)
    v = np.concatenate(tree.v)
    top = v[:, 2].max()
    middle = top / 2
    wide = float(np.linalg.norm(v[:, :2], axis=1).max())
    size = 2 * math.hypot(middle, wide * 0.8)
    for j in range(VIEWS):
        for i in range(VIEWS):
            d = view_direction(i, j)
            right = np.cross([0, 0, 1.0], d)
            right /= np.linalg.norm(right)
            up = np.cross(d, right)
            m = np.eye(4)
            m[:3, :3] = np.stack([right, up, d])
            centre = np.array([(i - VIEWS / 2 + 0.5) * size, (VIEWS / 2 - 0.5 - j) * size, 0])
            m[:3, 3] = centre - m[:3, :3] @ np.array([0, 0, middle])
            one = bpy.data.objects.new(f"{kind} {i} {j}", me)
            bpy.context.scene.collection.objects.link(one)
            one.matrix_basis = Matrix(m.tolist())
    kit.top_camera(size * VIEWS, 60)
    px = VIEWS * VIEW_PX
    c = kit.render(far_colour(out), px, px, 40)
    n = kit.render(far_normal(out), px, px, 40)
    a = np.clip(c[..., 3], 0, 1)
    safe = np.maximum(a, 1e-3)[..., None]
    colour = fill(np.clip(c[..., :3] / safe, 0, 1), a)
    nn = fill(n[..., :3] / safe * 2 - 1, a)
    # Blender's up is z and the game's is y: (x, y, z) becomes (x, z, -y).
    nn = np.dstack([nn[..., 0], nn[..., 2], -nn[..., 1]])
    nn /= np.abs(nn).sum(2)[..., None] + 1e-6
    x, z, y = nn[..., 0], nn[..., 2], nn[..., 1]
    ox = np.where(y >= 0, x, (1 - np.abs(z)) * np.where(x >= 0, 1, -1))
    oz = np.where(y >= 0, z, (1 - np.abs(x)) * np.where(z >= 0, 1, -1))
    kit.write_png(os.path.join(out, f"far-{kind}-colour.png"), kit.to_srgb(colour))
    kit.write_png(os.path.join(out, f"far-{kind}-shape.png"), np.dstack([ox * 0.5 + 0.5, oz * 0.5 + 0.5, a]))
    return {"size": round(size, 3), "middle": round(float(middle), 3)}


def main():
    import json

    out, built = kit.args()[:2]
    os.makedirs(built, exist_ok=True)
    if not os.path.exists(os.path.join(out, "sheet-shape.png")):
        sheet(out)
    info = {}
    for kind in KINDS:
        Tree.stout = 1.8 if kind == "birch" else 1.0 if kind == "snag" else 1.3
        info[kind] = far(kind, build(kind, True), out)
        print(f"tree far: {kind} {info[kind]}", flush=True)
    kit.reset()
    Tree.stout = 1.0
    for kind in KINDS:
        for near in (True, False):
            ob = build(kind, near).object(f"{kind}-{'near' if near else 'mid'}")
            info[kind]["near" if near else "mid"] = len(ob.data.polygons)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(built, "trees.glb"),
        export_format="GLB",
        export_materials="NONE",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=True,
        export_animations=False,
    )
    with open(os.path.join(built, "trees.json"), "w") as f:
        json.dump(info, f, indent=1)
    print("trees:", info, flush=True)


main()
