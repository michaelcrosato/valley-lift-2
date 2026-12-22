"""Trees, in three steps.

    blender -b -P assets/trees/trees.py -- <out folder> <built folder>

1. Branches are modelled needle by needle and leaf by leaf, then photographed onto one sheet: sheet-colour, sheet-shape.
2. Trees are built from a trunk and a few hundred bent cards that show those branches: trees.glb, two sizes of each.
3. Each tree is photographed from 64 directions, for forests in the distance: far-<kind>-colour, far-<kind>-shape.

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

CELL = 512
GRID = 4
KINDS = ["spruce", "larch", "birch", "snag"]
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


def spray(length, twigs, angle, side_len, wobble, droop, forks=0.55):
    """The skeleton of a branch lying flat, root at x=0, growing toward +x. Returns lines from thick to thin."""
    t = np.linspace(0, 1, 24)
    stem = np.stack([t * length, np.cumsum(rng.normal(0, wobble, 24)) * length * 0.02, -droop * t**2 * length], 1)
    lines = [(stem, 0)]
    for k in range(twigs):
        f = 0.06 + 0.92 * (k + rng.random() * 0.7) / twigs
        side = 1 if k % 2 else -1
        base = np.array([np.interp(f, t, stem[:, i]) for i in range(3)])
        reach = side_len * length * (math.sin(math.pi * min(1, f * 0.9 + 0.14)) ** 0.7) * (0.75 + 0.45 * rng.random())
        a = angle * (0.82 + 0.35 * rng.random())
        m = 12
        s = np.linspace(0, 1, m)
        bend = a - 0.5 * s * a * 0.6
        dx = np.cumsum(np.cos(bend)) / m * reach
        dy = np.cumsum(np.sin(bend)) / m * reach * side
        dz = -droop * 0.7 * s**2 * reach + rng.normal(0, 0.02) * s * reach
        line = base + np.stack([dx, dy, dz], 1)
        lines.append((line, 1))
        if rng.random() < forks:
            for _ in range(rng.integers(1, 4)):
                g = rng.random() * 0.6 + 0.2
                b2 = np.array([np.interp(g, s, line[:, i]) for i in range(3)])
                r2 = reach * (1 - g) * (0.5 + 0.4 * rng.random())
                a2 = math.atan2(side * math.sin(a * 0.5), math.cos(a * 0.5)) + rng.choice([-1, 1]) * (0.5 + 0.3 * rng.random())
                q = np.linspace(0, 1, 7)
                lines.append((b2 + np.stack([q * r2 * math.cos(a2), q * r2 * math.sin(a2), -droop * 0.6 * q**2 * r2], 1), 2))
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
    "larch": (srgb(98, 74, 58), srgb(146, 116, 94)),
    "birch": (srgb(196, 192, 184), srgb(226, 222, 214)),
    "snag": (srgb(118, 112, 104), srgb(166, 160, 150)),
}


def branch(kind, k):
    """One picture's worth of branch, 1 metre long in its own units, whatever the tree does with it."""
    if kind == "spruce":
        lines = spray(1.0, 46, 0.95, 0.42, 0.5, 0.06, 0.95)
        tubes([p for p, _ in lines], [[0.011, 0.0042, 0.003][i] for _, i in lines], tone([srgb(92, 68, 48)], len(lines)))
        p, w = along_lines(lines, 620, 0.02)
        n = len(p)
        tip = smooth(0.35, 1.0, np.abs(p[:, 1]) / 0.3 + rng.random(n) * 0.5 - 0.2)[:, None]
        c = mix(tone([srgb(40, 58, 34), srgb(50, 68, 38), srgb(34, 52, 34)], n), tone([srgb(78, 98, 48), srgb(92, 108, 56)], n), tip * 0.7)
        leaves(p, around(w, 0.85), np.full(n, 0.026) * (0.7 + 0.5 * rng.random(n)), np.full(n, 0.0036), c)
    elif kind == "larch":
        lines = spray(1.0, 34, 1.0, 0.44, 0.7, 0.1, 0.8)
        tubes([p for p, _ in lines], [[0.012, 0.0048, 0.0034][i] for _, i in lines], tone([srgb(112, 84, 60)], len(lines)))
        p, w = along_lines(lines, 52, 0.05)
        m = 15
        n = len(p) * m
        way = rng.normal(size=(n, 3)) * np.array([1, 1, 0.8]) + np.repeat(w, m, 0) * 0.5
        c = np.repeat(tone([srgb(206, 158, 54), srgb(190, 136, 42), srgb(216, 176, 74), srgb(168, 140, 58)], len(p), 0.14), m, 0)
        leaves(np.repeat(p, m, 0), way, np.full(n, 0.034) * (0.7 + 0.5 * rng.random(n)), np.full(n, 0.0036), c * np.exp(rng.normal(0, 0.1, (n, 1))))
    elif kind == "birch":
        lines = spray(1.0, 26, 0.75, 0.42, 1.1, 0.16, 1.0)
        tubes([p for p, _ in lines], [[0.01, 0.0036, 0.0026][i] for _, i in lines], tone([srgb(70, 50, 42)], len(lines)))
        p, w = along_lines(lines, 72, 0.12)
        n = len(p)
        way = around(w, 1.0) + rng.normal(0, 0.35, (n, 3))
        c = tone([srgb(212, 164, 48), srgb(226, 184, 70), srgb(196, 134, 40), srgb(158, 148, 58), srgb(126, 130, 52)], n, 0.12)
        leaves(p, way, np.full(n, 0.05) * (0.65 + 0.6 * rng.random(n)), np.full(n, 0.034) * (0.7 + 0.5 * rng.random(n)), c, 0.3, 0.12, True)
    else:
        lines = spray(1.0, 13, 0.8, 0.4, 1.8, 0.12, 0.8)
        tubes([p for p, _ in lines], [[0.012, 0.005, 0.0032][i] for _, i in lines], tone([srgb(136, 128, 118), srgb(110, 102, 94)], len(lines)))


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
    t = (np.arange(CELL) + 0.5) / CELL
    u, v = np.meshgrid(t, t)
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
    return np.clip(c, 0.003, 0.95), n, np.ones((CELL, CELL))


def sheet(out):
    size = CELL * GRID
    colour, shape = np.zeros((size, size, 3)), np.zeros((size, size, 3))
    for row, kind in enumerate(KINDS):
        for k in range(GRID):
            if k == GRID - 1:
                c, n, a = bark(kind)
            else:
                kit.reset()
                branch(kind, k)
                cam = kit.top_camera(1.04)
                cam.location.x = 0.5
                r = kit.render(kit.material("c", kit.show_colour), CELL, CELL, 32)
                m = kit.render(kit.material("n", kit.show_normal), CELL, CELL, 16)
                d = kit.render(kit.material("d", kit.show_height_and_shade(0.05, 3)), CELL, CELL, 24)
                a = np.clip(r[..., 3], 0, 1)
                safe = np.maximum(a, 1e-3)[..., None]
                shade = np.clip(d[..., 1] / safe[..., 0], 0, 1)
                c = r[..., :3] / safe * mix(1.0, shade, 0.6)[..., None]
                n = m[..., :3] / safe * 2 - 1
                c, n = fill(np.clip(c, 0, 1), a), fill(n, a)
            y, x = row * CELL, k * CELL
            colour[y : y + CELL, x : x + CELL] = kit.to_srgb(c)
            shape[y : y + CELL, x : x + CELL] = np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, a])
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
        return np.stack([(k + e + u * (1 - 2 * e)) / GRID, (self.row + e + v * (1 - 2 * e)) / GRID], -1)

    def trunk(self, path, radii, sides, metres=2.2):
        """path (n,3). Bark repeats, so every stretch gets its own corners."""
        for i in range(len(path) - 1):
            a = np.arange(sides + 1) / sides * 2 * np.pi
            ring = np.stack([np.cos(a), np.sin(a), np.zeros(sides + 1)], 1)
            seg = np.linalg.norm(path[i + 1] - path[i])
            top = min(1.0, seg / metres)
            v = np.concatenate([path[i] + ring * radii[i], path[i + 1] + ring * radii[i + 1]])
            n = np.concatenate([ring, ring])
            u = np.concatenate([np.arange(sides + 1) / sides] * 2)
            w = np.concatenate([np.zeros(sides + 1), np.full(sides + 1, top)])
            c = np.tile([0.62, 0.0, 0.5], (len(v), 1))
            q = np.arange(sides)
            f = np.concatenate([np.stack([q, q + 1, q + sides + 2], 1), np.stack([q, q + sides + 2, q + sides + 1], 1)])
            self.add(v, n, self.region(3, u, w), c, f)

    def card(self, root, yaw, pitch, length, width, roll, bend, cell, shade, centre, segs=3, flat=0.45, flip=False):
        """A bent strip with a branch on it, growing out of `root`. `centre` is what its light falls away from."""
        t = np.linspace(0, 1, segs + 1)
        ang = pitch - bend * t
        step = length / segs
        x = np.concatenate([[0], np.cumsum(np.cos(ang[:-1]) * step)])
        z = np.concatenate([[0], np.cumsum(np.sin(ang[:-1]) * step)])
        d = np.array([math.cos(yaw), math.sin(yaw), 0])
        s = np.array([-math.sin(yaw), math.cos(yaw), 0])
        up = np.stack([-np.sin(ang)[:, None] * d + np.cos(ang)[:, None] * np.array([0, 0, 1.0])], 0)[0]
        side = s * math.cos(roll) + up * math.sin(roll)
        mid = root + x[:, None] * d + z[:, None] * np.array([0, 0, 1.0])
        v = np.concatenate([mid - side * width / 2, mid + side * width / 2])
        face = np.cross(d, side)
        face *= np.sign(face[:, 2:3]) + (face[:, 2:3] == 0)
        face = np.concatenate([face, face])
        ball = v - centre
        ball /= np.linalg.norm(ball, axis=1)[:, None] + 1e-9
        n = face * flat + ball * (1 - flat)
        n /= np.linalg.norm(n, axis=1)[:, None]
        uu = np.concatenate([t, t])
        vv = np.concatenate([np.ones(segs + 1), np.zeros(segs + 1)])
        if flip:
            vv = 1 - vv
        sway = np.concatenate([t, t]) ** 1.5 * min(1.0, length / 2.2)
        c = np.stack([np.concatenate([shade * (0.55 + 0.45 * t)] * 2), sway, np.full(len(v), rng.random())], 1)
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


def conifer(kind, near):
    larch = kind == "larch"
    h = 17.0 if larch else 19.0
    crown = 3.3 if larch else 3.1
    first = 0.16 if larch else 0.055
    tree = Tree(kind)
    path, t = trunk_path(h, 0.25 if larch else 0.12, 9 if near else 4)
    radii = (0.24 if larch else 0.27) * (1 - t) ** 0.85 + 0.012
    radii[0] *= 1.45
    tree.trunk(path - np.array([0, 0, 0.4]), radii, 9 if near else 5)
    rows = (27 if larch else 33) if near else (12 if larch else 13)
    turn = 0.0
    for k in range(rows):
        f = first + (1 - first) * ((k + 0.15) / rows) ** 0.93
        reach = crown * (1 - f) ** 0.8 * (0.86 + 0.3 * rng.random()) + 0.18
        if f < first + 0.12:
            reach *= 0.72 + 0.28 * (f - first) / 0.12
        n = (6 if f < 0.72 else 5) if near else (5 if f < 0.7 else 4)
        if larch:
            n -= 1
        turn += 2.4
        root = np.array([np.interp(f, t, path[:, i]) for i in range(3)]) - np.array([0, 0, 0.4])
        centre = np.array([0, 0, root[2] - reach * 0.55])
        for b in range(n):
            yaw = turn + b / n * 2 * math.pi + rng.normal(0, 0.16)
            length = reach * (0.82 + 0.34 * rng.random())
            pitch = mix(-0.32, 0.62, f**1.3) + rng.normal(0, 0.08) + (0.16 if larch else 0)
            shade = mix(0.62, 1.0, f) * (0.86 + 0.14 * rng.random())
            at = root + np.array([0, 0, rng.normal(0, 0.12)])
            wide = length * (0.86 if near else 1.15) + 0.12
            # A pair of cards leaning into a roof shape: hanging twigs, seen from every side.
            lean = 0.5 + 0.12 * rng.random()
            if near:
                for s in (-1, 1):
                    tree.card(at, yaw + s * 0.06, pitch, length, wide, s * lean, 0.34, int(rng.integers(0, 3)), shade, centre, 2, flip=rng.random() < 0.5)
            else:
                tree.card(at, yaw, pitch, length * 1.05, wide, (lean if b % 2 else -lean), 0.34, int(rng.integers(0, 3)), shade, centre, 1)
    # The leading shoot.
    top = np.array([path[-1][0], path[-1][1], h - 1.5])
    for yaw in (0.4, 2.0):
        tree.card(top, yaw, 1.52, 1.75, 0.62, 0.0, -0.02, 0, 1.0, top - np.array([0, 0, 1.0]), 1)
    return tree


def birch(near):
    tree = Tree("birch")
    h = 13.0
    path, t = trunk_path(h, 0.55, 9 if near else 4)
    radii = 0.165 * (1 - t) ** 0.8 + 0.012
    radii[0] *= 1.35
    tree.trunk(path - np.array([0, 0, 0.3]), radii, 8 if near else 5, 1.8)
    centre = np.array([path[5 if near else 2][0], path[5 if near else 2][1], h * 0.6])
    limbs = 15 if near else 0
    for k in range(limbs):
        f = 0.26 + 0.6 * k / limbs
        root = np.array([np.interp(f, t, path[:, i]) for i in range(3)]) - np.array([0, 0, 0.3])
        yaw = k * 2.4 + rng.normal(0, 0.2)
        length = 3.0 * (1 - f) ** 0.6 * (0.8 + 0.4 * rng.random())
        s = np.linspace(0, 1, 4)
        p = root + np.stack([np.cos(yaw) * s * length * 0.75, np.sin(yaw) * s * length * 0.75, s * length * 0.8 - 0.25 * s**2 * length], 1)
        tree.trunk(p, 0.05 * (1 - f) ** 0.5 * (1 - s * 0.8) + 0.008, 4, 1.8)
    n = 230 if near else 62
    for k in range(n):
        # Evenly spread through an egg-shaped crown, mostly near its surface.
        z = 1 - 2 * (k + 0.5) / n
        a = k * 2.39996
        r = (0.55 + 0.45 * rng.random() ** 0.6)
        q = np.array([math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z]) * r
        taper = 1.0 - 0.42 * max(0, q[2])
        at = centre + q * np.array([2.7 * taper, 2.7 * taper, 4.7]) + rng.normal(0, 0.12, 3)
        size = (1.25 if near else 2.1) * (0.8 + 0.4 * rng.random())
        yaw = math.atan2(q[1], q[0]) + rng.normal(0, 0.7)
        shade = mix(0.42, 1.0, r) * mix(0.72, 1.0, (z + 1) / 2)
        root = at - np.array([math.cos(yaw), math.sin(yaw), 0]) * size * 0.45
        tree.card(root, yaw, rng.normal(-0.25, 0.4), size, size * 0.95, rng.normal(0, 0.9), 0.7, int(rng.integers(0, 3)), shade, centre - np.array([0, 0, 1.2]), 2 if near else 1, 0.35, rng.random() < 0.5)
    return tree


def snag(near):
    tree = Tree("snag")
    h = 10.0
    path, t = trunk_path(h, 0.35, 7 if near else 3)
    radii = 0.2 * (1 - t) ** 0.55 + 0.05
    radii[0] *= 1.4
    tree.trunk(path - np.array([0, 0, 0.3]), radii, 7 if near else 5)
    n = 15 if near else 7
    for k in range(n):
        f = 0.3 + 0.66 * k / n
        root = np.array([np.interp(f, t, path[:, i]) for i in range(3)])
        length = 2.3 * (1.15 - f) * (0.5 + 0.8 * rng.random())
        tree.card(root, k * 2.4, 0.25 + rng.normal(0, 0.3), length, length * 0.85, rng.normal(0, 0.8), 0.2, int(rng.integers(0, 3)), 0.9, root - np.array([0, 0, 1.0]), 1)
    return tree


def build(kind, near):
    global rng
    rng = np.random.default_rng(KINDS.index(kind) * 10 + near)
    return birch(near) if kind == "birch" else snag(near) if kind == "snag" else conifer(kind, near)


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
        info[kind] = far(kind, build(kind, True), out)
        print(f"tree far: {kind} {info[kind]}", flush=True)
    kit.reset()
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
