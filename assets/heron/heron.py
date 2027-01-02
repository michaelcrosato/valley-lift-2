"""The Heron: a 1971 utility helicopter that was the army's, then nobody's, and is now ours.

  blender -b --factory-startup -P assets/heron/heron.py -- <pictures folder> <built folder>

The body is a smooth shell worked out from a few cross-sections. Windows and doors are cut along exact outlines, so
their edges stay crisp. Its paint is worked out per texel: army olive below, cream house paint rolled on above, a
yellow line between them, and fifty years of rivets, chips, soot and mud.
"""

import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "blender"))
import kit  # noqa: E402
from kit import fbm, mix, noise, smooth  # noqa: E402
from solid import (  # noqa: E402
    CANVAS,
    CLOTH,
    METAL,
    PAINT,
    PLANKS,
    RUBBER,
    SKIN,
    Model,
    hexc,
    pchip,
    rot,
    unit,
    vec,
)

OLIVE, CREAM, YELLOW, BLACK = "#565b38", "#cfc7a9", "#dba02a", "#23241f"
STEEL, DARK, RUBBERY = "#8d8f8c", "#33352f", "#1d1e1c"

# Where the tail folds when it hits the ground hard. src/features/heron/view/broken.ts has the same numbers.
FOLD = np.linspace(4.04, 4.46, 8)

HUB = vec(0, 1.75, -0.1)
TAIL = vec(-0.35, 0.95, 8.2)
RADIUS = 6.9

# ---- the shell

#  z      half    bottom  widest  top     square above, below
SECTIONS = np.array(
    [
        [-4.08, 0.02, -0.50, -0.48, -0.46, 2.0, 2.0],
        [-4.03, 0.24, -0.72, -0.49, -0.29, 2.0, 2.0],
        [-3.92, 0.43, -0.87, -0.50, -0.14, 2.1, 2.1],
        [-3.70, 0.64, -1.01, -0.50, 0.03, 2.2, 2.2],
        [-3.40, 0.82, -1.10, -0.48, 0.20, 2.3, 2.4],
        [-3.00, 0.97, -1.15, -0.44, 0.44, 2.4, 2.7],
        [-2.60, 1.07, -1.17, -0.40, 0.70, 2.6, 3.0],
        [-2.25, 1.12, -1.18, -0.36, 0.87, 2.9, 3.3],
        [-1.80, 1.16, -1.18, -0.34, 0.95, 3.2, 3.6],
        [-0.60, 1.18, -1.18, -0.33, 0.98, 3.4, 3.8],
        [0.70, 1.18, -1.17, -0.32, 0.98, 3.4, 3.7],
        [1.25, 1.10, -1.08, -0.26, 0.97, 3.1, 3.2],
        [1.80, 0.92, -0.80, -0.08, 0.95, 2.8, 2.7],
        [2.40, 0.68, -0.42, 0.16, 0.90, 2.5, 2.4],
        [3.00, 0.48, -0.12, 0.33, 0.84, 2.3, 2.2],
        [4.00, 0.37, 0.02, 0.40, 0.79, 2.2, 2.1],
        [6.00, 0.28, 0.16, 0.45, 0.73, 2.1, 2.1],
        [8.00, 0.20, 0.29, 0.49, 0.69, 2.0, 2.0],
        [8.32, 0.12, 0.36, 0.50, 0.63, 2.0, 2.0],
        [8.40, 0.01, 0.48, 0.50, 0.51, 2.0, 2.0],
    ]
)
Z0, Z1 = SECTIONS[0, 0], SECTIONS[-1, 0]
NT = 257


class Shell:
    """Points on the body from how far back (z) and how far round (t: 0 keel, 0.25 right side, 0.5 roof, 0.75 left)."""

    def __init__(self):
        # Stations bunch up at the nose, where it curves hardest.
        self.z = np.unique(np.concatenate([Z0 + 0.6 * np.linspace(0, 1, 60) ** 2, np.linspace(Z0 + 0.6, Z1, 420)]))
        col = [pchip(SECTIONS[:, 0], SECTIONS[:, k], self.z) for k in range(1, 7)]
        half, bottom, mid, top, nu, nl = (c[:, None] for c in col)
        a = np.linspace(-0.5 * np.pi, 1.5 * np.pi, 1441)[None]
        s, c = np.sin(a), np.cos(a)
        e = 2 / np.where(s > 0, nu, nl)
        x = half * np.sign(c) * np.abs(c) ** e
        y = mid + np.where(s > 0, top - mid, mid - bottom) * np.sign(s) * np.abs(s) ** e
        step = np.hypot(np.diff(x, axis=1), np.diff(y, axis=1))
        run = np.concatenate([np.zeros((len(self.z), 1)), np.cumsum(step, axis=1)], axis=1)
        self.round = run[:, -1]
        t = np.linspace(0, 1, NT)
        px, py = np.empty((len(self.z), NT)), np.empty((len(self.z), NT))
        for i in range(len(self.z)):
            # Keep the roof line exactly at t = 0.5 so left and right mirror.
            q = np.interp(t, run[i] / run[i, -1], np.arange(run.shape[1]))
            px[i], py[i] = np.interp(q, np.arange(run.shape[1]), x[i]), np.interp(q, np.arange(run.shape[1]), y[i])
        self.p = np.dstack([px, py, np.repeat(self.z[:, None], NT, 1)])
        dt = np.gradient(self.p, axis=1)
        dt[:, 0] = dt[:, -1] = self.p[:, 1] - self.p[:, -2]
        dz = np.gradient(self.p, self.z, axis=0)
        n = np.cross(dt, dz)
        n = unit(n)
        self.n = n

    def look(self, table, z, t):
        z, t = np.asarray(z, float), np.asarray(t, float)
        i = np.clip(np.searchsorted(self.z, z) - 1, 0, len(self.z) - 2)
        fi = np.clip((z - self.z[i]) / (self.z[i + 1] - self.z[i]), 0, 1)[..., None]
        q = np.clip(t, 0, 1) * (NT - 1)
        j = np.clip(q.astype(int), 0, NT - 2)
        fj = (q - j)[..., None]
        return mix(mix(table[i, j], table[i, j + 1], fj), mix(table[i + 1, j], table[i + 1, j + 1], fj), fi)

    def at(self, z, t):
        return self.look(self.p, z, t)

    def out(self, z, t):
        return unit(self.look(self.n, z, t))

    def turn_at(self, z, y):
        """How far round the right side a height is."""
        i = int(np.clip(np.searchsorted(self.z, z), 0, len(self.z) - 1))
        ys = self.p[i, : NT // 2 + 1, 1]
        return float(np.interp(y, ys, np.linspace(0, 0.5, NT // 2 + 1)))

    def side(self, z, y, right=True, off=0.0):
        """A point on the side at this height, and the way it faces."""
        t = self.turn_at(z, y)
        t = t if right else 1 - t
        n = self.out(z, t)
        return self.at(z, t) + n * off, n


SHELL = Shell()


def rounded(points, radius, steps=5):
    """An outline with its corners rounded off, points about 6 cm apart."""
    p = np.asarray(points, float)
    n = len(p)
    out = []
    for i in range(n):
        a, b, c = p[i - 1], p[i], p[(i + 1) % n]
        u, w = unit(a - b), unit(c - b)
        r = min(radius if np.isscalar(radius) else radius[i], np.linalg.norm(a - b) * 0.45, np.linalg.norm(c - b) * 0.45)
        s, e = b + u * r, b + w * r
        for k in range(steps + 1):
            q = k / steps
            out.append((1 - q) ** 2 * s + 2 * q * (1 - q) * b + q * q * e)
    dense = []
    for i in range(len(out)):
        a, b = out[i], out[(i + 1) % len(out)]
        m = max(1, int(np.linalg.norm(b - a) / 0.07))
        dense += [a + (b - a) * k / m for k in range(m)]
    return np.array(dense)


POST = 0.0085  # half the windscreen's middle post, as a share of the way round

# Outlines as seen from the side: (z, y).
WINDOWS = {
    "screen": rounded([(-3.74, -0.09), (-3.08, -0.03), (-2.86, 0.08), (-2.33, 0.70), (-2.33, 1.3), (-3.74, 1.3)], [0.05, 0.10, 0.08, 0.06, 0.01, 0.01]),
    "chin": rounded([(-3.80, -0.45), (-3.32, -0.38), (-3.10, -0.60), (-3.28, -0.93), (-3.70, -0.86)], 0.10),
    "front": rounded([(-2.90, -0.12), (-2.22, 0.66), (-1.84, 0.66), (-1.84, -0.12)], [0.09, 0.09, 0.08, 0.08]),
    "slide-a": rounded([(-1.44, -0.10), (-1.44, 0.64), (-0.62, 0.64), (-0.62, -0.10)], 0.10),
    "slide-b": rounded([(-0.46, -0.10), (-0.46, 0.64), (0.42, 0.64), (0.42, -0.10)], 0.10),
    "port": np.array([(0.98 + 0.19 * math.cos(a), 0.27 + 0.19 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 25)[:-1]]),
}
DOOR = rounded([(-1.62, -1.00), (-1.62, 0.80), (0.60, 0.80), (0.60, -1.00)], 0.09)
FRONT_DOOR = rounded([(-3.02, -0.88), (-3.02, -0.16), (-2.28, 0.76), (-1.74, 0.76), (-1.74, -0.98), (-2.80, -0.98)], 0.08)


def around(outline, right):
    """The same outline as (z, t), cut off at the windscreen's middle post."""
    out = []
    for z, y in outline:
        t = SHELL.turn_at(z, y)
        out.append((z, min(t, 0.5 - POST)))
    # Points above the roof line all land on the post; drop the doubles.
    keep = [q for i, q in enumerate(out) if math.hypot(q[0] - out[i - 1][0], (q[1] - out[i - 1][1]) * 6) > 0.012]
    q = np.array(keep)
    if not right:
        q[:, 1] = 1 - q[:, 1]
    return q


# Eyebrow windows in the roof, given straight as (z, t).
def eyebrow(right):
    o = rounded([(-2.14, 0.385), (-1.88, 0.385), (-1.88, 0.462), (-2.14, 0.462)], 0.02, 3)
    # Round corners in metres, not in shares of a turn.
    if not right:
        o = np.column_stack([o[:, 0], 1 - o[:, 1]])
    return o


def inside(poly, p):
    x, y = p[:, 0], p[:, 1]
    hit = np.zeros(len(p), dtype=bool)
    a = poly
    b = np.roll(poly, -1, axis=0)
    for (x1, y1), (x2, y2) in zip(a, b):
        cross = (y1 > y) != (y2 > y)
        with np.errstate(divide="ignore", invalid="ignore"):
            hit ^= cross & (x < (x2 - x1) * (y - y1) / (y2 - y1) + x1)
    return hit


def near_line(poly, p, scale):
    """Distance to an outline, with t counted in metres."""
    q = p * [1, scale]
    a = poly * [1, scale]
    b = np.roll(a, -1, axis=0)
    best = np.full(len(p), 9.0)
    for s, e in zip(a, b):
        d = e - s
        h = np.clip(((q - s) @ d) / max(d @ d, 1e-12), 0, 1)
        best = np.minimum(best, np.linalg.norm(q - s - h[:, None] * d, axis=1))
    return best


def atlas(z):
    """Where a station sits across the paint picture. The cabin gets more than its share."""
    z = np.asarray(z, float)
    return np.where(z < 2.2, (z - Z0) / (2.2 - Z0) * 0.7, 0.7 + (z - 2.2) / (Z1 - 2.2) * 0.3)


def from_atlas(u):
    return np.where(u < 0.7, Z0 + u / 0.7 * (2.2 - Z0), 2.2 + (u - 0.7) / 0.3 * (Z1 - 2.2))


def shell_parts(m):
    from mathutils.geometry import delaunay_2d_cdt

    loops = []
    for right in (True, False):
        tag = "right" if right else "left"
        for name, o in WINDOWS.items():
            loops.append((f"{name}-{tag}", around(o, right), "window"))
        loops.append((f"brow-{tag}", eyebrow(right), "window"))
        loops.append((f"door-{tag}", around(DOOR, right), "door"))

    zs = np.concatenate([Z0 + 0.35 * np.linspace(0, 1, 9) ** 2, np.arange(Z0 + 0.42, 1.75, 0.085), np.arange(1.75, 3.2, 0.14), np.arange(3.2, Z1 - 0.12, 0.42), FOLD[1:-1], [Z1 - 0.10, Z1 - 0.04, Z1]])
    pts = []
    for i, z in enumerate(zs):
        k = 72 if Z0 + 0.1 < z < 1.75 else 36 if z < 3.2 and z > Z0 + 0.02 else 24
        ts = np.linspace(0, 1, k + 1)
        pts += [(z, t) for t in ts]
    pts = np.array(pts)
    keep = np.ones(len(pts), dtype=bool)
    edge = (pts[:, 1] == 0) | (pts[:, 1] == 1) | (pts[:, 0] == Z0) | (pts[:, 0] == Z1)
    for _, o, _ in loops:
        keep &= near_line(o, pts, 6.0) > 0.034
    pts = pts[keep | edge]
    verts, edges = [tuple(p * [1, 6.0]) for p in pts], []
    for _, o, _ in loops:
        b = len(verts)
        verts += [tuple(p * [1, 6.0]) for p in o]
        edges += [(b + i, b + (i + 1) % len(o)) for i in range(len(o))]
    v2, _, f2, *_ = delaunay_2d_cdt(verts, edges, [], 0, 1e-6, False)
    q = np.array([[p[0], p[1] / 6.0] for p in v2])
    f = np.array([t for t in f2 if len(t) == 3])
    c = q[f].mean(axis=1)
    where = {name: inside(o, c) for name, o, _ in loops}

    def emit(node, faces, inset=0.0, pivot=(0, 0, 0), parent=None, **k):
        if not len(faces):
            return
        ids, back = np.unique(faces, return_inverse=True)
        z, t = q[ids, 0], q[ids, 1]
        n = SHELL.out(z, t)
        p = SHELL.at(z, t) - n * inset
        m.node(node, pivot, parent)
        m.add(p, np.asarray(back).reshape(-1, 3), n=n, uv=np.column_stack([atlas(z), t]), **{"surf": SKIN, **k})

    glass = np.zeros(len(f), dtype=bool)
    for name, _, kind in loops:
        if kind == "window":
            glass |= where[name]
    doors = {side: where[f"door-{side}"] for side in ("right", "left")}
    emit("hull", f[~glass & ~doors["right"] & ~doors["left"]], colour="#ffffff", rough=0.5)
    for side in ("right", "left"):
        emit(f"door-{side}", f[doors[side] & ~glass], colour="#ffffff", rough=0.5)

    for name, o, kind in loops:
        side = name.rsplit("-", 1)[1]
        z, t = o[:, 0], o[:, 1]
        z, t = np.append(z, z[0]), np.append(t, t[0])
        p, n = SHELL.at(z, t), SHELL.out(z, t)
        right = side == "right"
        in_door = name.startswith("slide")
        if kind == "window":
            node = f"door-{side}" if in_door else "hull"
            emit(node if in_door else "cabin", f[where[name]], inset=0.012, colour="#2c3a35" if "brow" in name else "#20262a", surf=PAINT, rough=0.05, flag="glass")
            m.node(node if in_door else "cabin")
            # Rubber seal, and the thickness of the wall behind it.
            m.tube(p + n * 0.001, 0.0115, 6, caps=False, colour=RUBBERY, surf=RUBBER, rough=0.7)
            m.grid(np.stack([p, p - n * 0.045]), flip=right, both=True, colour="#3a3d35", surf=PAINT, rough=0.7)
        else:
            for node, depth in ((f"door-{side}", 0.045), ("cabin", 0.07)):
                m.node(node)
                m.grid(np.stack([p, p - n * depth]), flip=right, both=True, colour=OLIVE if node != "cabin" else "#4b4e3d", surf=PAINT, rough=0.6)


# ---- paint

GLYPHS = {
    "A": [[(0, 0), (0.5, 1), (1, 0)], [(0.2, 0.34), (0.8, 0.34)]],
    "E": [[(1, 1), (0, 1), (0, 0), (1, 0)], [(0, 0.52), (0.78, 0.52)]],
    "F": [[(1, 1), (0, 1), (0, 0)], [(0, 0.5), (0.78, 0.5)]],
    "G": [[(1, 0.82), (0.75, 1), (0.25, 1), (0, 0.75), (0, 0.25), (0.25, 0), (0.75, 0), (1, 0.2), (1, 0.46), (0.6, 0.46)]],
    "H": [[(0, 0), (0, 1)], [(1, 0), (1, 1)], [(0, 0.5), (1, 0.5)]],
    "I": [[(0.5, 0), (0.5, 1)]],
    "L": [[(0, 1), (0, 0), (1, 0)]],
    "N": [[(0, 0), (0, 1), (1, 0), (1, 1)]],
    "O": [[(0.25, 0), (0, 0.25), (0, 0.75), (0.25, 1), (0.75, 1), (1, 0.75), (1, 0.25), (0.75, 0), (0.25, 0)]],
    "P": [[(0, 0), (0, 1), (0.8, 1), (1, 0.8), (1, 0.62), (0.8, 0.44), (0, 0.44)]],
    "R": [[(0, 0), (0, 1), (0.8, 1), (1, 0.8), (1, 0.64), (0.8, 0.46), (0, 0.46)], [(0.5, 0.46), (1, 0)]],
    "S": [[(1, 0.84), (0.78, 1), (0.22, 1), (0, 0.82), (0, 0.64), (0.2, 0.52), (0.8, 0.48), (1, 0.34), (1, 0.18), (0.78, 0), (0.22, 0), (0, 0.16)]],
    "T": [[(0, 1), (1, 1)], [(0.5, 1), (0.5, 0)]],
    "D": [[(0, 0), (0, 1), (0.7, 1), (1, 0.7), (1, 0.3), (0.7, 0), (0, 0)]],
    "U": [[(0, 1), (0, 0.22), (0.22, 0), (0.78, 0), (1, 0.22), (1, 1)]],
    "V": [[(0, 1), (0.5, 0), (1, 1)]],
    "Y": [[(0, 1), (0.5, 0.5), (1, 1)], [(0.5, 0.5), (0.5, 0)]],
    "-": [[(0.1, 0.5), (0.9, 0.5)]],
    "7": [[(0, 1), (1, 1), (0.38, 0)]],
    "1": [[(0.2, 0.78), (0.55, 1), (0.55, 0)]],
    " ": [],
}


def segments(x, y, lines):
    """Distance from every texel to a set of lines."""
    best = np.full(x.shape, 9.0)
    for line in lines:
        for (x1, y1), (x2, y2) in zip(line[:-1], line[1:]):
            dx, dy = x2 - x1, y2 - y1
            h = np.clip(((x - x1) * dx + (y - y1) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
            best = np.minimum(best, np.hypot(x - x1 - h * dx, y - y1 - h * dy))
    return best


def lettering(x, y, text, height, weight=0.17, wide=0.62, gap=0.34):
    """1 inside the letters. x runs the way you read, both in metres from the lower left corner."""
    out = np.zeros(x.shape)
    pen = 0.0
    for ch in text:
        w = height * wide * (0.35 if ch in "I" else 0.8 if ch in "1-" else 1)
        lines = [[(pen + a * w, b * height) for a, b in line] for line in GLYPHS[ch]]
        box = (x > pen - height) & (x < pen + w + height) & (y > -height) & (y < 2 * height)
        if lines and box.any():
            d = np.full(x.shape, 9.0)
            d[box] = segments(x[box], y[box], lines)
            out = np.maximum(out, smooth(0.004, -0.004, d - height * weight / 2))
        pen += w + height * gap
    return out


def text_width(text, height, wide=0.62, gap=0.34):
    return sum(height * wide * (0.35 if c in "I" else 0.8 if c in "1-" else 1) + height * gap for c in text) - height * gap


def bird(x, y):
    """The outfit's badge: a heron standing on one leg. About 1 unit tall, facing +x."""

    def blob(cx, cy, rx, ry, a):
        c, s = math.cos(a), math.sin(a)
        u, w = (x - cx) * c + (y - cy) * s, -(x - cx) * s + (y - cy) * c
        return np.hypot(u / rx, w / ry) - 1

    def line(points, w0, w1):
        p = np.array(points)
        t = np.linspace(0, len(p) - 1, 26)
        i = np.clip(t.astype(int), 0, len(p) - 2)
        f = t - i
        g = lambda k: p[np.clip(i + k, 0, len(p) - 1)]
        f = f[:, None]
        q = 0.5 * (2 * g(0) + (g(1) - g(-1)) * f + (2 * g(-1) - 5 * g(0) + 4 * g(1) - g(2)) * f**2 + (3 * g(0) - g(-1) - 3 * g(1) + g(2)) * f**3)
        best = np.full(x.shape, 9.0)
        for k in range(len(q)):
            w = w0 + (w1 - w0) * k / (len(q) - 1)
            best = np.minimum(best, np.hypot(x - q[k, 0], y - q[k, 1]) - w)
        return best

    d = np.minimum(blob(-0.06, 0.44, 0.25, 0.115, 0.42) * 0.1, blob(-0.21, 0.33, 0.17, 0.05, 0.75) * 0.05)
    d = np.minimum(d, line([(0.08, 0.52), (0.19, 0.62), (0.06, 0.72), (0.05, 0.86), (0.15, 0.92)], 0.055, 0.026))
    d = np.minimum(d, blob(0.165, 0.915, 0.055, 0.032, -0.1) * 0.03)
    d = np.minimum(d, line([(0.19, 0.918), (0.30, 0.90), (0.43, 0.875)], 0.017, 0.003))
    d = np.minimum(d, line([(0.13, 0.935), (0.03, 0.945), (-0.07, 0.905)], 0.010, 0.003))
    d = np.minimum(d, line([(-0.04, 0.36), (-0.02, 0.18), (-0.03, 0.0)], 0.011, 0.009))
    d = np.minimum(d, line([(-0.03, 0.004), (0.04, 0.0), (0.09, 0.0)], 0.008, 0.005))
    d = np.minimum(d, line([(-0.09, 0.36), (0.0, 0.24), (-0.10, 0.19)], 0.010, 0.008))
    return smooth(0.004, -0.004, d)


def stripe_line(z):
    return pchip([-4.1, -3.4, 0.9, 1.6, 2.4, 3.2, 8.5], [-0.42, -0.30, -0.27, -0.10, 0.22, 0.40, 0.52], z)


def stripe_half(z):
    return pchip([-4.1, -3.0, 1.0, 3.0, 8.5], [0.02, 0.075, 0.075, 0.05, 0.035], z)


def paint(out, size):
    w = h = size
    u, t = (np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h
    z1 = from_atlas(u)
    z, tt = np.meshgrid(z1, t)
    p = SHELL.at(z, tt)
    n = SHELL.out(z, tt)
    x, y = p[..., 0], p[..., 1]
    right = x > 0
    girth = np.interp(z1, SHELL.z, SHELL.round)
    ds, dv = np.gradient(z1), girth / h
    arc = tt * girth[None]
    side = smooth(0.25, 0.55, np.abs(n[..., 0]))

    # Noise in metres, wrapped on the body so it does not stretch.
    a, b = (z - Z0) / 6.4 % 1, np.arctan2(x, y - 0.1) / (2 * np.pi) % 1
    broad = fbm(a, b, 5, 5, 201)
    fine = fbm(a, b, 40, 4, 202)
    grit = fbm(a, b, 130, 2, 203)
    # Rain draws dirt straight down the sides.
    streak = noise(a * 220, y * 0 + 3 + y * 0.9, 220, 204) * 0.6 + noise(a * 90, 5 + y * 0.6, 90, 205) * 0.4

    s, sh = stripe_line(z), stripe_half(z)
    olive, cream, yellow, black = hexc(OLIVE), hexc(CREAM), hexc(YELLOW), hexc(BLACK)
    edge = 0.004
    above = smooth(-edge, edge, y - s)
    colour = mix(olive, cream, above[..., None])
    # Brush marks where somebody cut in the cream by hand.
    colour = colour * (1 + (0.035 * noise(a * 30, b * 300, 300, 206) * above)[..., None])
    band = smooth(edge, -edge, np.abs(y - s) - sh)
    colour = mix(colour, black, (smooth(edge, -edge, np.abs(y - s) - sh - 0.018) * 0.9)[..., None])
    colour = mix(colour, yellow, band[..., None])
    # Dull black ahead of the windscreen, so the sun does not glare off it.
    glare = smooth(0.012, -0.012, np.maximum(np.abs(x) - np.interp(z, [-4.0, -3.7, -3.2, -2.3], [0.18, 0.34, 0.60, 0.72]), z + 2.36)) * smooth(0.0, 0.02, y + 0.30 + (z + 4) * 0.12) * smooth(0.25, 0.5, n[..., 1])
    colour = mix(colour, black, glare[..., None])
    rough = mix(np.full_like(x, 0.50), 0.40, above)
    rough = mix(rough, 0.72, glare)

    # Lettering. You read toward the nose on the right side, toward the tail on the left.
    def reading(z_left, z_right):
        return np.where(right, z_right - z, z - z_left)

    big = text_width("VALLEY LIFT", 0.21)
    on = lettering(reading(-0.52 - big / 2, -0.52 + big / 2), y + 0.70, "VALLEY LIFT", 0.21) * side
    colour = mix(colour, cream, on[..., None])
    reg = text_width("VL-71", 0.25)
    on = lettering(reading(4.6 - reg / 2, 4.6 + reg / 2), y - (s + 0.0) + 0.125, "VL-71", 0.25, 0.2) * side * (z > 3.4)
    colour = mix(colour, black, on[..., None])
    k = 0.46
    bx = np.where(right, -2.38 - z, z + 2.38) * np.where(right, 1, -1) / k
    on = bird(np.where(right, bx, bx), (y + 0.86) / k) * side * (z < -1.8)
    colour = mix(colour, cream, on[..., None])
    small = lettering(reading(6.35, 6.35 + text_width("DANGER", 0.075)), y - 0.60, "DANGER", 0.075, 0.2) * side
    colour = mix(colour, hexc("#a32a1c"), small[..., None])
    small = lettering(reading(0.72, 0.72 + text_width("NO STEP", 0.05)), y - 0.76, "NO STEP", 0.05, 0.2) * side
    colour = mix(colour, black, small[..., None])

    # Panels: seams, rows of rivets either side, and small hatches.
    depth = np.zeros_like(x)
    seam = np.zeros_like(x)
    rivet = np.zeros_like(x)
    closeness = np.zeros_like(x)

    def rivets(d, along, pitch=0.042):
        q = (along / pitch) % 1 - 0.5
        return smooth(0.0068, 0.0040, np.hypot(d, q * pitch))

    def ring(z0, lo=-9, hi=9):
        nonlocal seam, rivet, closeness
        d = z - z0
        on = (y > lo) & (y < hi)
        seam = np.maximum(seam, smooth(0.0045, 0.0015, np.abs(d)) * on)
        for off in (-0.022, 0.022):
            rivet = np.maximum(rivet, rivets(d - off, arc) * on)
        closeness = np.maximum(closeness, smooth(0.07, 0.0, np.abs(d)) * on)

    def level(y0, zlo, zhi, seamed=True):
        nonlocal seam, rivet, closeness
        d = (y - y0) / np.maximum(np.abs(n[..., 0]), 0.35)
        on = (z > zlo) & (z < zhi) & (np.abs(n[..., 0]) > 0.3)
        if seamed:
            seam = np.maximum(seam, smooth(0.0045, 0.0015, np.abs(d)) * on)
        for off in (-0.02, 0.02) if seamed else (0,):
            rivet = np.maximum(rivet, rivets(d - off, z) * on)
        closeness = np.maximum(closeness, smooth(0.05, 0.0, np.abs(d)) * on)

    for q in (-3.05, -1.68, 0.70, 1.30, 1.95, 2.60, 3.25, 4.0, 5.55, 6.4, 7.2, 7.75):
        ring(q)
    ring(-3.55, hi=-0.35)
    ring(-0.5, lo=0.84)
    ring(-0.5, hi=-1.05)
    for q in (0.98, 1.62, 2.28, 2.92, 3.6, 4.8, 5.95, 6.8, 7.5):
        rivet = np.maximum(rivet, rivets(z - q, arc))
    level(-1.02, -3.3, 1.3)
    level(0.84, -1.7, 1.9)
    level(-0.42, 0.62, 1.7)
    level(0.27, 2.4, 7.9, False)
    level(0.62, 2.0, 7.9, False)

    def outline(poly, z_mid, keep=1.0):
        """A door or hatch drawn on both sides."""
        nonlocal seam, rivet, closeness
        box = (z > poly[:, 0].min() - 0.12) & (z < poly[:, 0].max() + 0.12) & (np.abs(n[..., 0]) > 0.15) & (y > poly[:, 1].min() - 0.12) & (y < poly[:, 1].max() + 0.12)
        d = np.full(x.shape, 9.0)
        d[box] = near_line(poly, np.column_stack([z[box], y[box]]), 1.0)
        seam = np.maximum(seam, smooth(0.0075, 0.003, d) * keep)
        closeness = np.maximum(closeness, smooth(0.08, 0.0, d))
        return d, box

    outline(DOOR, 0)
    outline(FRONT_DOOR, 0)
    for poly in (
        [(0.86, -0.98), (0.86, -0.60), (1.14, -0.60), (1.14, -0.95)],
        [(1.36, 0.10), (1.36, 0.44), (1.76, 0.44), (1.76, 0.10)],
        [(-3.52, -0.78), (-3.52, -0.96), (-3.30, -0.98), (-3.30, -0.80)],
        [(2.70, 0.34), (2.70, 0.58), (3.1, 0.58), (3.1, 0.34)],
    ):
        o = rounded(poly, 0.03, 3)
        d, box = outline(o, 0)
        c = np.full(x.shape, 9.0)
        for q in o[:: max(1, len(o) // 9)]:
            cen = o.mean(0)
            e = cen + (q - cen) * 0.88
            c[box] = np.minimum(c[box], np.hypot(z[box] - e[0], y[box] - e[1]))
        rivet = np.maximum(rivet, smooth(0.0095, 0.006, c))
    for name in ("front", "slide-a", "slide-b", "screen", "chin", "port"):
        poly = WINDOWS[name]
        lim = np.interp(poly[:, 0], SHELL.z, SHELL.p[:, NT // 2, 1])
        poly = np.column_stack([poly[:, 0], np.minimum(poly[:, 1], lim + 0.05)])
        box = (z > poly[:, 0].min() - 0.1) & (z < poly[:, 0].max() + 0.1)
        d = np.full(x.shape, 9.0)
        d[box] = near_line(poly, np.column_stack([z[box], y[box]]), 1.0)
        run = z + y * 1.7
        rivet = np.maximum(rivet, rivets(d - 0.035, run) * (np.abs(n[..., 0]) > 0.35))
        closeness = np.maximum(closeness, smooth(0.10, 0.02, d) * 0.8)

    # Sheet metal is never quite flat between its ribs.
    dents = fbm(a, b, 14, 3, 207) * 0.0024 + fbm(a, b, 7, 2, 208) * 0.003
    depth = dents - seam * 0.0032 + rivet * 0.0011 + grit * 0.00006

    # Wear: chips where hands, boots and air work at it. Under the cream there is olive, under the olive bare metal.
    wear = 0.34 * closeness + 0.30 * smooth(-3.3, -4.0, z) + 0.22 * smooth(-0.85, -1.15, y) + 0.30 * smooth(0.45, 0.05, np.hypot((z + 0.5) / 2.4, (y + 1.02) / 0.35))
    chip = fbm(a, b, 26, 5, 209, 0.62) + wear * 0.62 + 0.18 * broad
    first = smooth(0.72, 0.76, chip) * (1 - glare * 0.5)
    second = smooth(0.88, 0.92, chip)
    colour = mix(colour, mix(olive * 0.92, hexc("#7a7c62"), (1 - above)[..., None]), (first * 0.85)[..., None])
    colour = mix(colour, hexc("#9a9c98"), (second * 0.9)[..., None])
    rough = mix(rough, 0.6, first)
    rough = mix(rough, 0.34, second)
    depth -= first * 0.00022 + second * 0.0002

    # Sun fades the top, rain streaks the sides, soot trails from the exhaust, mud comes up from below.
    colour = colour * (1 + 0.10 * broad + 0.05 * fine)[..., None]
    fade = smooth(0.2, 1.0, n[..., 1]) * 0.16
    colour = mix(colour, colour.mean(2, keepdims=True) * [1.04, 1.02, 0.96], fade[..., None] * 1.4)
    grime = smooth(0.05, 0.75, streak + 0.35 * closeness + 0.2 * broad) * side * 0.34
    colour = colour * (1 - grime[..., None] * [0.72, 0.80, 0.95])
    colour = colour * (1 - 0.30 * smooth(0.02, 0.0, np.abs(seam - 1) * 0.02 + 0.006 * (1 - seam)) * seam)[..., None]
    colour = colour * (1 - 0.62 * seam)[..., None]
    halo = smooth(0.35, 1.0, closeness) * smooth(-0.1, 0.6, fine + broad) * 0.2
    colour = colour * (1 - halo[..., None] * [0.8, 0.85, 1.0])
    soot = smooth(1.7, 2.7, z) * smooth(7.6, 3.4, z) * smooth(0.30, 0.95, n[..., 1] + 0.32 * broad + 0.12) * (0.62 + 0.5 * broad)
    colour = mix(colour, hexc("#25231f"), np.clip(soot, 0, 0.86)[..., None])
    rough = mix(rough, 0.85, np.clip(soot, 0, 1))
    mud = smooth(0.0, 0.8, smooth(-0.62, -1.2, y) + 0.55 * fbm(a, b, 18, 5, 210, 0.6) - 0.25) * smooth(3.0, 1.0, z)
    colour = mix(colour, hexc("#6d5b41") * (0.85 + 0.3 * fine)[..., None], np.clip(mud * 0.8, 0, 0.85)[..., None])
    rough = np.clip(mix(rough, 0.92, np.clip(mud, 0, 1)) + 0.10 * fine + 0.08 * broad, 0.2, 0.98)
    colour = colour * (1 - 0.25 * rivet * smooth(-0.2, 0.4, fine))[..., None]

    dx = np.gradient(depth, axis=1) / ds[None]
    dy = -np.gradient(depth, axis=0) / np.maximum(dv, 1e-4)[None]
    k = 1 / np.sqrt(dx**2 + dy**2 + 1)
    kit.write_png(os.path.join(out, "hull-colour.png"), np.clip(colour, 0, 1))
    kit.write_png(os.path.join(out, "hull-shape.png"), np.dstack([-dx * k * 0.5 + 0.5, -dy * k * 0.5 + 0.5, rough]))


# ---- everything bolted on


def loft(m, stations, count=24, lo=0.0, hi=1.0, power=2.6, colour=CREAM, tint=None, **k):
    """A smooth fairing from (z, half width, bottom, top) stations. lo and hi pick the part of the way round."""
    s = np.array(stations)
    z = np.linspace(s[0, 0], s[-1, 0], count)
    half, bottom, top = (pchip(s[:, 0], s[:, i], z) for i in (1, 2, 3))
    a = np.linspace(-0.5 * np.pi + 2 * np.pi * lo, -0.5 * np.pi + 2 * np.pi * hi, 29)
    c, q = np.cos(a), np.sin(a)
    x = half[:, None] * np.sign(c) * np.abs(c) ** (2 / power)
    mid, r = (top + bottom) / 2, (top - bottom) / 2
    y = mid[:, None] + r[:, None] * np.sign(q) * np.abs(q) ** (2 / power)
    p = np.dstack([x, y, np.repeat(z[:, None], len(a), 1)])
    col = colour if tint is None else tint(p.reshape(-1, 3))
    m.grid(p, flip=True, colour=col, **k)
    return p


def fairings(m):
    m.node("cabin")

    def deck(p):
        """Cream on top of the engine cover, stained by oil and soot toward the back."""
        n = noise((p[:, 2] + 5) * 3 % 32, (p[:, 0] + 5) * 6 % 32, 32, 301)
        soot = smooth(0.6, 2.8, p[:, 2] + 0.5 * n)[:, None]
        return mix(hexc(CREAM) * 0.93, hexc("#4a463d"), soot * 0.72)

    # Engine cover: a low hump behind the mast, open at the front.
    p = loft(m, [(-1.18, 0.40, 0.80, 1.06), (-1.02, 0.50, 0.80, 1.20), (-0.5, 0.56, 0.80, 1.29), (0.6, 0.56, 0.80, 1.31), (1.6, 0.50, 0.80, 1.25), (2.4, 0.38, 0.78, 1.10), (3.05, 0.20, 0.74, 0.88)], 30, 0.2, 0.8, 3.2, tint=deck, rough=0.45, surf=PAINT)
    front = p[0]
    m.add(np.concatenate([front, [[0, 0.84, -1.16]]]), [(i, i + 1, len(front)) for i in range(len(front) - 1)], colour="#15161a", rough=0.9, smooth=1)
    for q in np.linspace(0.86, 1.10, 7):
        m.box((0.74, 0.012, 0.05), (0, q, -1.17), rot(x=-24), 0.003, colour="#5b5d55", surf=METAL, rough=0.5, metal=0.6)
    m.tube([(-0.41, 0.82, -1.18), (-0.34, 1.03, -1.17), (0, 1.075, -1.165), (0.34, 1.03, -1.17), (0.41, 0.82, -1.18)], 0.018, 6, colour=CREAM, rough=0.45)
    for side in (-1, 1):
        # Louvres that let the heat out.
        for i in range(8):
            for row in (1.00, 1.12):
                m.box((0.012, 0.075, 0.085), (side * (0.553 - (0.02 if row > 1.05 else 0)), row, 0.35 + i * 0.12), rot(y=side * 18, z=side * -4), 0.002, colour="#2a2a26", rough=0.8)
        m.box((0.006, 0.36, 1.12), (side * 0.557, 1.05, 0.77), None, 0.002, colour=CREAM, rough=0.5)
        # Cooler intakes at the shoulders.
        m.lathe([(0.135, 0), (0.15, 0.02), (0.15, 0.16), (0.12, 0.17), (0.11, 0.05), (0, 0.04)], (side * 0.80, 0.985, -0.62), rot(x=-84), 16, colour=CREAM, rough=0.5)
        m.lathe([(0.0, 0.0), (0.12, 0.0)], (side * 0.80, 0.988, -0.68), rot(x=-84), 14, colour="#111210", rough=0.9)
        # Hand rail along the roof edge, steps and handles for getting up there.
        rail = [SHELL.side(q, 0.90, side > 0, 0.05 if -1.35 < q < 0.35 else 0.0)[0] for q in (-1.40, -1.33, -0.9, -0.45, 0.0, 0.33, 0.40)]
        m.tube(rail, 0.011, 6, colour=OLIVE, rough=0.5)
        # The rail the cabin door slides back on.
        track = [SHELL.side(q, 0.815, side > 0, 0.028)[0] for q in np.linspace(-1.55, 2.2, 16)]
        m.tube(track, 0.016, 6, colour="#6d6f69", surf=METAL, rough=0.4, metal=0.8)
        track = [SHELL.side(q, -1.03, side > 0, 0.02)[0] for q in np.linspace(-1.55, 1.7, 14)]
        m.tube(track, 0.013, 6, colour="#6d6f69", surf=METAL, rough=0.4, metal=0.8)

    # Exhaust: a bent pipe, burnt at the end.
    path = [(0, 1.02, 1.9), (0, 1.12, 2.25), (0, 1.24, 2.55), (0, 1.36, 2.80)]
    m.tube(path, [0.20, 0.20, 0.195, 0.205], 20, caps=False, colour="#6b5444", surf=METAL, rough=0.45, metal=0.75)
    m.tube(path[::-1], [0.185, 0.18, 0.18, 0.18], 20, caps=False, colour="#141110", rough=0.95)
    m.tube([(0, 1.35, 2.79), (0, 1.37, 2.82)], 0.21, 20, caps=False, colour="#57463c", surf=METAL, rough=0.5, metal=0.7)
    m.lathe([(0, 0), (0.185, 0)], (0, 1.13, 2.32), rot(x=60), 16, colour="#0b0a09", rough=1)

    # Shaft cover along the boom, and the gearbox that turns the tail rotor.
    pts = np.sort(np.concatenate([np.linspace(2.9, 7.72, 12), FOLD]))
    rows = []
    for q in pts:
        top = SHELL.at(q, 0.5)[1]
        a = np.linspace(-0.15, np.pi + 0.15, 9)
        rows.append(np.column_stack([np.cos(a) * 0.075, top - 0.02 + np.sin(a) * 0.105, np.full(9, q)]))

    def cover(p3):
        soot = smooth(6.5, 3.2, p3[:, 2])[:, None]
        return mix(hexc(CREAM) * 0.9, hexc("#3b372f"), soot * 0.7)

    g = np.array(rows)
    m.grid(g, flip=True, colour=cover(g.reshape(-1, 3)), rough=0.5)
    for q in (3.6, 4.6, 5.6, 6.6, 7.6):
        top = SHELL.at(q, 0.5)[1]
        a = np.linspace(-0.15, np.pi + 0.15, 9)
        ring = np.column_stack([np.cos(a) * 0.079, top - 0.02 + np.sin(a) * 0.109, np.full(9, q)])
        m.grid(np.stack([ring - [0, 0, 0.015], ring + [0, 0, 0.015]]), flip=True, colour=OLIVE, rough=0.5)

    # Fin: a swept wing standing on the tail, with a yellow cap.
    def wing(points, thick, colour, **k):
        """points: rows of (leading z, trailing z, y or x)."""
        return points, thick, colour, k

    def fin(rows_, thick, colours):
        chord = np.concatenate([np.linspace(0, 1, 9) ** 1.6, [1]])[:9]
        shape = 2.97 * np.sqrt(chord) - 1.26 * chord - 3.52 * chord**2 + 2.84 * chord**3 - 1.036 * chord**4
        for i in range(len(rows_) - 1):
            grid = []
            for lead, trail, yy in rows_[i : i + 2]:
                c = trail - lead
                r = np.column_stack([thick * c * shape, np.full(9, yy), lead + c * chord])
                l = r[::-1] * [-1, 1, 1]
                grid.append(np.concatenate([r, l[1:]]))
            m.grid(np.array(grid), flip=False, both=False, colour=colours[i], rough=0.45, smooth=60)
        lead, trail, yy = rows_[-1]
        c = trail - lead
        r = np.column_stack([thick * c * shape, np.full(9, yy), lead + c * chord])
        cap = np.concatenate([r, (r[::-1] * [-1, 1, 1])[1:-1]])
        m.add(cap, [tuple(range(len(cap)))], colour=colours[-1], rough=0.45, smooth=1)

    fin([(7.42, 8.42, 0.50), (7.66, 8.56, 0.95), (7.98, 8.74, 1.62)], 0.075, [OLIVE, OLIVE])
    fin([(7.98, 8.74, 1.62), (8.10, 8.80, 1.86)], 0.075, [YELLOW])
    fin([(8.10, 8.80, 1.86), (8.20, 8.84, 2.02), (8.30, 8.82, 2.07)], 0.075, [CREAM, CREAM])
    low = [(7.55, 8.36, 0.52), (7.82, 8.40, 0.16), (8.02, 8.40, -0.06)]
    chord = np.linspace(0, 1, 9)
    shape = 2.97 * np.sqrt(chord) - 1.26 * chord - 3.52 * chord**2 + 2.84 * chord**3 - 1.036 * chord**4
    grid = []
    for lead, trail, yy in low:
        c = trail - lead
        r = np.column_stack([0.06 * c * shape, np.full(9, yy), lead + c * chord])
        grid.append(np.concatenate([r, (r[::-1] * [-1, 1, 1])[1:]]))
    m.grid(np.array(grid), flip=True, colour=OLIVE, rough=0.5, smooth=60)
    m.tube([(0, 0.0, 8.10), (0, -0.16, 8.32), (0, -0.36, 8.72)], [0.022, 0.02, 0.018], 8, colour=STEEL, surf=METAL, rough=0.4, metal=0.8)
    m.ball(0.032, (0, -0.37, 8.74), colour=STEEL, surf=METAL, rough=0.4, metal=0.8, rows=5, sides=8)
    m.box((0.20, 0.20, 0.30), (-0.12, 0.95, 8.2), None, 0.05, colour="#74766f", surf=METAL, rough=0.5, metal=0.5)
    m.tube([(-0.05, 0.95, 8.2), (-0.30, 0.95, 8.2)], 0.05, 12, colour=STEEL, surf=METAL, rough=0.35, metal=0.9)

    # Stabiliser with small upright plates at its ends.
    for side in (-1, 1):
        rows_ = [(5.72, 6.46, 0.22), (5.80, 6.44, 1.34)]
        grid = []
        for lead, trail, xx in rows_:
            c = trail - lead
            up = np.column_stack([np.full(9, xx * side), 0.44 + 0.055 * c * shape, lead + c * chord])
            dn = np.column_stack([np.full(9, xx * side), 0.44 - 0.085 * c * shape, lead + c * chord])
            grid.append(np.concatenate([up, dn[::-1][1:]]))
        m.grid(np.array(grid), flip=side < 0, colour=CREAM, rough=0.45, smooth=60)
        plate = [(5.62, 0.20), (5.94, 0.86), (6.42, 0.86), (6.52, 0.30), (6.36, 0.10)]
        m.slab(rounded(plate, 0.05, 3)[:, ::1], 0.024, (side * 1.36, 0, 0), np.array([[0, 0, 1], [0, 1, 0], [1, 0, 0]], dtype=float), 0.006, colour=YELLOW, rough=0.45)
        m.tube([(side * 0.2, 0.34, 6.1), (side * 0.75, 0.43, 6.1)], 0.012, 6, colour=OLIVE, rough=0.5)


def rotor(m):
    # The mast, from the roof to the hub, and the tilting plate that carries the pilot's stick movements up.
    m.node("cabin")
    m.lathe([(0.34, 1.20), (0.30, 1.29), (0.17, 1.34), (0.14, 1.36)], (0, 0, -0.1), None, 20, colour=CREAM, rough=0.5)
    m.lathe([(0.10, 1.30), (0.10, 1.42), (0.078, 1.44), (0.078, 1.66)], (0, 0, -0.1), None, 16, colour=STEEL, surf=METAL, rough=0.32, metal=0.95)
    for a in (40, 160, 280):
        x, z = 0.2 * math.cos(math.radians(a)), 0.2 * math.sin(math.radians(a)) - 0.1
        m.tube([(x * 1.1, 1.26, z), (x, 1.455, z)], 0.014, 6, colour=STEEL, surf=METAL, rough=0.35, metal=0.9)
    m.lathe([(0.10, 1.44), (0.235, 1.445), (0.245, 1.46), (0.235, 1.475), (0.10, 1.48)], (0, 0, -0.1), None, 20, colour="#5f625c", surf=METAL, rough=0.45, metal=0.7)

    # The hub turns. Its middle is the point the rotor turns about.
    m.node("rotor", HUB)
    hx, hy, hz = HUB
    m.lathe([(0.10, -0.26), (0.235, -0.255), (0.245, -0.235), (0.235, -0.215), (0.10, -0.21)], HUB, None, 20, colour="#7d8078", surf=METAL, rough=0.4, metal=0.8)
    m.lathe([(0.0, 0.17), (0.06, 0.165), (0.085, 0.13), (0.10, 0.09), (0.16, 0.06), (0.17, -0.05), (0.12, -0.09), (0.085, -0.12)], HUB, None, 20, colour="#6f726b", surf=METAL, rough=0.38, metal=0.85)
    for k in range(4):
        r = rot(y=90 * k)
        put = lambda q: r @ vec(*q) + HUB
        m.box((0.17, 0.055, 0.42), put((0, 0.045, -0.30)), r, 0.012, colour="#82857d", surf=METAL, rough=0.38, metal=0.85)
        m.box((0.17, 0.045, 0.42), put((0, -0.045, -0.30)), r, 0.012, colour="#82857d", surf=METAL, rough=0.38, metal=0.85)
        m.tube([put((0, -0.085, -0.44)), put((0, 0.10, -0.44))], 0.030, 10, colour=STEEL, surf=METAL, rough=0.3, metal=0.95)
        m.tube([put((0, 0, -0.38)), put((0, 0, -0.62)), put((0, 0, -0.95))], [0.062, 0.070, 0.050], 12, colour="#5c5f58", surf=METAL, rough=0.4, metal=0.8)
        m.box((0.24, 0.035, 0.06), put((0.12, -0.01, -0.62)), r, 0.008, colour=STEEL, surf=METAL, rough=0.35, metal=0.9)
        m.tube([put((0.225, -0.01, -0.62)), put((0.20, -0.235, -0.12))], 0.013, 6, colour=STEEL, surf=METAL, rough=0.3, metal=0.95)
        m.tube([put((-0.10, 0.03, -0.52)), put((-0.26, 0.02, -0.30))], [0.026, 0.026], 8, colour="#a8882e", rough=0.4)
        m.box((0.30, 0.075, 0.24), put((0, 0, -0.98)), r, 0.014, colour="#6b6e67", surf=METAL, rough=0.4, metal=0.8)
        for bx in (-0.09, 0.09):
            m.lathe([(0.0, 0.052), (0.02, 0.05), (0.022, 0.03)], put((bx, 0, -0.98)), None, 8, colour=STEEL, surf=METAL, rough=0.3, metal=0.95)

    m.node("blades", HUB, "rotor")
    chord = np.array([0, 0.012, 0.05, 0.14, 0.30, 0.55, 0.80, 1.0])
    shape = 2.97 * np.sqrt(chord) - 1.26 * chord - 3.52 * chord**2 + 2.84 * chord**3 - 1.036 * chord**4
    for k in range(4):
        r = rot(y=90 * k)
        spans = [0.94, 1.15, 1.55, 2.4, 3.4, 4.4, 5.4, 6.12, 6.121, 6.42, 6.421, 6.86, 6.90]
        rows_, cols = [], []
        for s in spans:
            c = 0.42 if s > 1.5 else 0.30 + 0.12 * smooth(0.95, 1.5, s)
            if s > 6.88:
                c *= 0.9
            twist = math.radians(np.interp(s, [0.9, 6.9], [5.5, -2.0]))
            th = 0.12 * c * (1 if s > 1.3 else 0.8)
            q = (chord - 0.27) * c
            up, dn = shape * th * 0.55, -shape * th * 0.35
            prof = np.concatenate([np.column_stack([q, up]), np.column_stack([q, dn])[::-1][1:]])
            # The blade flies toward -x when it points forward: the rotor turns to the left seen from above.
            pts = np.column_stack([prof[:, 0], prof[:, 1], np.full(len(prof), -s)])
            ct, st = math.cos(twist), math.sin(twist)
            pts = np.column_stack([pts[:, 0] * ct + pts[:, 1] * st, -pts[:, 0] * st + pts[:, 1] * ct, pts[:, 2]])
            rows_.append(pts @ r.T + HUB)
            tip = hexc(YELLOW) if s >= 6.421 else hexc("#d8d6cc") if 6.121 <= s <= 6.42 else hexc("#2e302d")
            cols.append(np.tile(tip, (len(prof), 1)))
        g = np.array(rows_)
        m.grid(g, flip=False, colour=np.concatenate(cols), rough=0.5, smooth=55)
        n = g.shape[1]
        m.add(g[-1], [tuple(range(n - 1))[::-1]], colour=YELLOW, rough=0.5, smooth=1)

    m.node("tail-rotor", TAIL)
    m.lathe([(0.0, 0.05), (0.05, 0.045), (0.07, 0.0), (0.07, -0.05), (0.05, -0.08)], TAIL, rot(z=90), 12, colour="#74776f", surf=METAL, rough=0.38, metal=0.85)
    m.box((0.05, 0.36, 0.10), TAIL + [-0.01, 0, 0], None, 0.012, colour="#74776f", surf=METAL, rough=0.4, metal=0.8)
    m.node("tail-blades", TAIL, "tail-rotor")
    for sgn in (-1, 1):
        rows_, cols = [], []
        for s, c in ((0.16, 0.13), (0.30, 0.19), (0.7, 0.20), (1.02, 0.20), (1.021, 0.20), (1.27, 0.20), (1.30, 0.17)):
            q = (chord - 0.3) * c * sgn
            prof = np.concatenate([np.column_stack([0.012 * shape, q]), np.column_stack([-0.012 * shape, q])[::-1][1:]])
            tw = math.radians(9)
            rows_.append(np.column_stack([prof[:, 0] * math.cos(tw) + prof[:, 1] * math.sin(tw), np.full(len(prof), sgn * s), -prof[:, 0] * math.sin(tw) + prof[:, 1] * math.cos(tw)]) + TAIL)
            cols.append(np.tile(hexc(YELLOW) if s > 1.02 else hexc("#2e302d"), (len(prof), 1)))
        m.grid(np.array(rows_), flip=False, both=False, colour=np.concatenate(cols), rough=0.5, smooth=55)


def skids(m):
    m.node("skids")
    steel, tread = "#4a4d45", "#8b8c86"
    for side in (-1, 1):
        x = side * 1.15
        m.tube([(x, -1.32, -2.78), (x, -1.52, -2.62), (x, -1.655, -2.38), (x, -1.70, -2.08), (x, -1.70, -1.2), (x, -1.70, 0), (x, -1.70, 1.2), (x, -1.70, 1.92), (x, -1.68, 2.0)], [0.035, 0.046, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.02], 12, colour=steel, rough=0.5)
        m.box((0.07, 0.014, 3.4), (x, -1.744, -0.15), None, 0.004, colour=tread, surf=METAL, rough=0.35, metal=0.9)
        # A step to climb in by.
        m.box((0.24, 0.028, 1.45), (side * 1.27, -1.36, -0.75), None, 0.008, colour="#3c3f37", rough=0.75)
        for q in (-1.36, -0.14):
            m.tube([(side * 1.10, -1.38, q), (side * 1.25, -1.375, q)], 0.014, 6, colour=steel, rough=0.5)
    for z in (-1.32, 0.92):
        half = [(1.15, -1.70), (1.13, -1.60), (1.05, -1.36), (0.86, -1.24), (0.5, -1.215)]
        path = [(a, b, z) for a, b in half] + [(-a, b, z) for a, b in half[::-1]]
        m.tube(path, 0.042, 12, colour=steel, rough=0.5)
        for side in (-1, 1):
            m.tube([(side * 1.15, -1.70, z - 0.075), (side * 1.15, -1.70, z + 0.075)], 0.062, 12, colour="#5a5d54", rough=0.5)
            m.box((0.16, 0.10, 0.13), (side * 0.52, -1.19, z), None, 0.02, colour="#5a5d54", rough=0.5)
    m.node("cabin")
    # Cargo hook under the belly.
    m.box((0.16, 0.12, 0.16), (0, -1.21, -0.1), None, 0.02, colour="#5a5d54", rough=0.5)
    m.tube([(0, -1.24, -0.1), (0, -1.36, -0.1), (0.035, -1.41, -0.1), (0.05, -1.37, -0.1)], 0.018, 8, colour="#a8882e", rough=0.4)


def details(m):
    m.node("cabin")
    metal = {"surf": METAL, "rough": 0.35, "metal": 0.9}
    # Lights: red on the left, green on the right, white behind, and a big one under the nose.
    for side, c in ((-1, "#ff3a22"), (1, "#35ff7a")):
        p, n = SHELL.side(-0.1, -0.20, side > 0, 0.0)
        p, n = SHELL.side(0.80, -0.62, side > 0, 0.0)
        m.box((0.05, 0.06, 0.12), p + n * 0.02, None, 0.012, colour=OLIVE, rough=0.5)
        m.ball((0.03, 0.026, 0.045), p + n * 0.05, colour=c, flag="glow", rows=6, sides=8, rough=0.2)
    m.ball((0.022, 0.03, 0.03), (0, 0.50, 8.41), colour="#fff2d8", flag="glow", rows=6, sides=8, rough=0.2)
    m.lathe([(0.055, 0), (0.05, 0.03), (0.0, 0.03)], (0, 2.05, 8.55), None, 10, colour=DARK, rough=0.5)
    m.lathe([(0.042, 0), (0.042, 0.05), (0.028, 0.075), (0, 0.082)], (0, 2.075, 8.55), None, 10, colour="#ff4a26", flag="glow", rough=0.2)
    m.lathe([(0.10, 0), (0.115, 0.03), (0.115, 0.08), (0.105, 0.09), (0.09, 0.05), (0, 0.035)], (0, -1.16, -3.02), rot(x=-118), 18, colour=OLIVE, rough=0.5)
    m.lathe([(0.10, 0.075), (0, 0.082)], (0, -1.16, -3.02), rot(x=-118), 16, colour="#fff6e0", flag="glow", rough=0.05)

    # Pitot tubes, aerials, wipers, cable cutters.
    for side in (-1, 1):
        m.tube([(side * 0.30, -0.42, -3.93), (side * 0.30, -0.44, -4.10), (side * 0.30, -0.44, -4.42)], [0.014, 0.012, 0.007], 6, colour=STEEL, **metal)
        foot = SHELL.at(-3.62, 0.5 - side * 0.085)
        up = SHELL.at(-2.95, 0.5 - side * 0.05)
        n = SHELL.out(-3.3, 0.5 - side * 0.07)
        m.tube([foot + n * 0.02, (foot + up) / 2 + n * 0.05, up + n * 0.022], 0.007, 5, colour=RUBBERY, rough=0.5)
        m.tube([up + n * 0.02 + [-0.03 * side, 0.12, 0.10], up + n * 0.02 + [0.03 * side, -0.17, -0.16]], 0.008, 5, colour=RUBBERY, rough=0.7)
    m.slab([(0, 0), (0.30, 0.0), (0.12, 0.30), (0.06, 0.30)], 0.014, (0, 0.965, -1.72), rot(y=-90), 0.003, colour="#a8882e", rough=0.4)
    m.slab([(0, 0), (0.34, 0.0), (0.12, -0.26), (0.05, -0.26)], 0.014, (0, -1.13, -3.0), rot(y=-90), 0.003, colour="#a8882e", rough=0.4)
    m.tube([(0.28, 0.98, -1.45), (0.29, 1.35, -1.36), (0.31, 1.86, -1.16)], [0.008, 0.005, 0.003], 5, colour="#d8d6cc", rough=0.4)
    m.tube([(-0.16, 0.86, 3.6), (-0.17, 1.35, 3.8)], [0.009, 0.003], 5, colour="#d8d6cc", rough=0.4)
    m.slab([(0, 0), (0.22, 0), (0.16, 0.24), (0.07, 0.24)], 0.02, (0, -1.17, 0.2), rot(y=-90, z=180), 0.004, colour=CREAM, rough=0.4)
    m.tube([(0.36, 0.42, 3.9), (0.62, 0.52, 4.6), (0.62, 0.55, 5.6), (0.30, 0.47, 6.0)], 0.005, 5, colour=STEEL, **metal)
    m.tube([(-0.36, 0.42, 3.9), (-0.62, 0.52, 4.6), (-0.62, 0.55, 5.6), (-0.30, 0.47, 6.0)], 0.005, 5, colour=STEEL, **metal)
    m.box((0.05, 0.05, 0.03), (0.62, 0.52, 4.6), None, 0.01, colour=RUBBERY, rough=0.7)

    # Filler cap, tie-down rings, door handles.
    p, n = SHELL.side(1.02, -0.22, True)
    m.lathe([(0.07, 0), (0.07, 0.016), (0.055, 0.022), (0, 0.022)], p, rot(z=-86), 14, colour="#a32a1c", rough=0.4)
    for side in (-1, 1):
        for z, node in ((-1.90, "cabin"), (-1.50, f"door-{'right' if side > 0 else 'left'}")):
            m.node(node)
            p, n = SHELL.side(z, -0.30 if node == "cabin" else -0.42, side > 0)
            m.tube([p + n * 0.004 + [0, 0, -0.07], p + n * 0.03 + [0, 0, -0.05], p + n * 0.03 + [0, 0, 0.05], p + n * 0.004 + [0, 0, 0.07]], 0.009, 6, colour=STEEL, **metal)
        m.node("cabin")
        for z in (-2.7, -1.9):
            p, n = SHELL.side(z, 0.0, side > 0)
        p, n = SHELL.side(-1.66, 0.35, side > 0)
        m.tube([p + n * 0.003 + [0, -0.16, 0], p + n * 0.045 + [0, -0.13, 0], p + n * 0.045 + [0, 0.13, 0], p + n * 0.003 + [0, 0.16, 0]], 0.010, 6, colour=BLACK, rough=0.5)


def person(m, seat, facing=1):
    """The pilot, strapped in, hands on the controls."""
    x, y, z = seat
    suit, vest, glove, skin, helmet = "#4f5640", "#3a3b30", "#8a6a45", "#b98563", "#d3cdb6"
    put = lambda a, b, c: vec(x + a, y + b, z + c)
    fab = {"surf": CLOTH, "rough": 0.85, "flag": "cloth"}
    m.ball((0.185, 0.27, 0.125), put(0, 0.36, 0.02), rot(x=8), colour=suit, **fab)
    m.ball((0.19, 0.20, 0.135), put(0, 0.44, 0.0), rot(x=8), colour=vest, **fab)
    m.ball((0.175, 0.12, 0.17), put(0, 0.10, -0.03), None, colour=suit, **fab)
    for s in (-1, 1):
        m.tube([put(s * 0.10, 0.10, -0.05), put(s * 0.13, 0.17, -0.28), put(s * 0.14, 0.16, -0.50)], [0.088, 0.080, 0.062], 9, colour=suit, **fab)
        m.tube([put(s * 0.14, 0.17, -0.48), put(s * 0.13, -0.05, -0.64), put(s * 0.12, -0.24, -0.76)], [0.062, 0.056, 0.046], 9, colour=suit, **fab)
        m.box((0.095, 0.09, 0.26), put(s * 0.12, -0.27, -0.83), rot(x=16), 0.03, colour="#2a2420", surf=RUBBER, rough=0.6)
    m.tube([put(0.19, 0.55, 0.0), put(0.27, 0.32, -0.08), put(0.12, 0.24, -0.33)], [0.062, 0.050, 0.038], 8, colour=suit, **fab)
    m.tube([put(-0.19, 0.55, 0.0), put(-0.29, 0.31, -0.02), put(-0.30, 0.14, -0.22)], [0.062, 0.050, 0.038], 8, colour=suit, **fab)
    m.ball((0.043, 0.046, 0.052), put(0.10, 0.235, -0.36), colour=glove, surf=RUBBER, rough=0.7)
    m.ball((0.043, 0.046, 0.052), put(-0.30, 0.13, -0.25), colour=glove, surf=RUBBER, rough=0.7)
    m.tube([put(0, 0.58, 0.0), put(0, 0.68, -0.01)], 0.055, 9, colour=skin, rough=0.6)
    m.ball((0.078, 0.105, 0.092), put(0, 0.755, -0.03), colour=skin, rough=0.55)
    m.ball((0.128, 0.128, 0.142), put(0, 0.805, 0.012), colour=helmet, rough=0.3)
    m.box((0.05, 0.012, 0.25), put(0, 0.93, 0.0), rot(x=-4), 0.005, colour=YELLOW, rough=0.35)
    m.ball((0.106, 0.062, 0.095), put(0, 0.785, -0.062), rot(x=8), colour="#16130f", rough=0.08)
    for s in (-1, 1):
        m.lathe([(0.052, 0), (0.05, 0.026), (0.0, 0.032)], put(s * 0.112, 0.775, 0.01), rot(z=-90 * s), 10, colour="#2b2c27", rough=0.5)
    m.tube([put(-0.11, 0.73, -0.02), put(-0.10, 0.68, -0.10), put(-0.02, 0.69, -0.13)], 0.006, 5, colour="#1b1b1b", rough=0.6)
    for s in (-1, 1):
        m.tube([put(s * 0.09, 0.60, -0.02), put(s * 0.07, 0.40, -0.13), put(s * 0.02, 0.14, -0.17)], 0.017, 5, squash=0.35, colour="#6b6a55", surf=CLOTH, rough=0.8)


def interior(m):
    m.node("cabin")
    # Floor, following the walls.
    zs = np.linspace(-3.45, 1.22, 26)
    rows = []
    for z in zs:
        half = abs(SHELL.side(z, -0.94)[0][0]) - 0.03
        rows.append(np.column_stack([np.linspace(-half, half, 9), np.full(9, -0.94), np.full(9, z)]))
    m.grid(np.array(rows), flip=True, colour="#7a6a4e", surf=PLANKS, rough=0.7)
    # Walls between cabin and tail, and behind the pilots.
    t = np.linspace(0, 1, 49)
    ring = SHELL.at(np.full(49, 1.22), t) * [0.965, 0.965, 1]
    centre = np.array([[0, -0.1, 1.22]])
    m.add(np.concatenate([ring, centre]), [(i + 1, i, 49) for i in range(48)], uv=np.concatenate([ring, centre])[:, :2], colour="#6d705a", surf=CANVAS, rough=0.85, smooth=1)
    for q in (-0.62, 0.0, 0.62):
        m.tube([(q, -0.92, 1.18), (q, 0.88, 1.18)], 0.02, 6, colour="#55584a", rough=0.6)
    for side in (-1, 1):
        m.tube([(side * 0.99, -0.92, -1.68), (side * 1.08, -0.3, -1.68), (side * 1.02, 0.55, -1.68), (side * 0.72, 0.87, -1.68), (0, 0.91, -1.68)], 0.035, 8, colour="#55584a", rough=0.6)
    m.box((0.05, 1.75, 0.05), (0, -0.05, -1.68), None, 0.012, colour="#55584a", rough=0.6)
    # Lining under the roof.
    lin = []
    for z in np.linspace(-1.62, 1.2, 10):
        lin.append(SHELL.at(np.full(13, z), np.linspace(0.36, 0.64, 13)) * [0.96, 0.955, 1])
    m.grid(np.array(lin), flip=True, colour="#7b7c67", surf=CANVAS, rough=0.9)

    # Canvas bench across the back.
    m.grid(np.array([[(x, -0.50 - 0.03 * math.cos(x * 5.2), z) for x in np.linspace(-0.98, 0.98, 13)] for z in (0.72, 0.9, 1.12)]), flip=False, both=True, colour="#8b3f2a", surf=CANVAS, rough=0.85)
    m.grid(np.array([[(x, y, 1.14 - 0.02 * math.cos(x * 5.2)) for x in np.linspace(-0.98, 0.98, 13)] for y in (0.22, -0.1, -0.44)]), flip=True, both=True, colour="#8b3f2a", surf=CANVAS, rough=0.85)
    m.tube([(-1.0, -0.51, 0.72), (1.0, -0.51, 0.72)], 0.018, 8, colour="#9a9c96", surf=METAL, rough=0.35, metal=0.9)
    for q in (-0.95, -0.32, 0.32, 0.95):
        m.tube([(q, -0.51, 0.72), (q, -0.93, 0.76)], 0.014, 6, colour="#9a9c96", surf=METAL, rough=0.35, metal=0.9)

    # A folding seat on the post in the middle, for whoever looks out of the left-hand door, and the ring their strap is on.
    m.box((0.42, 0.03, 0.35), (-0.36, -0.52, -1.47), rot(z=2), 0.012, colour="#8b3f2a", surf=CANVAS, rough=0.85)
    m.box((0.025, 0.34, 0.34), (-0.135, -0.17, -1.47), rot(z=5), 0.01, colour="#8b3f2a", surf=CANVAS, rough=0.85)
    for s in (-1, 1):
        z = -1.47 + s * 0.185
        m.tube([(-0.57, -0.535, z), (-0.17, -0.545, z), (-0.14, -0.50, z), (-0.105, 0.02, z)], 0.012, 6, colour="#9a9c96", surf=METAL, rough=0.35, metal=0.9)
        m.tube([(-0.53, -0.54, z), (-0.10, -0.93, z)], 0.01, 6, colour="#9a9c96", surf=METAL, rough=0.35, metal=0.9)
    m.tube([(-0.57, -0.535, -1.285), (-0.57, -0.535, -1.655)], 0.012, 6, colour="#9a9c96", surf=METAL, rough=0.35, metal=0.9)
    for y in (-0.42, -0.04):
        m.tube([(-0.12, y, -1.655), (0.0, y, -1.68)], 0.014, 6, colour="#55584a", rough=0.6)
    m.tube([(-0.30, -0.935, -1.10), (-0.30, -0.90, -1.10), (-0.24, -0.90, -1.10), (-0.24, -0.935, -1.10)], 0.007, 6, colour="#9a9c96", surf=METAL, rough=0.35, metal=0.9)

    # Two seats up front.
    for x in (-0.50, 0.50):
        m.box((0.46, 0.10, 0.46), (x, -0.55, -2.18), rot(x=-5), 0.03, colour="#7d4a2c", surf=CANVAS, rough=0.8)
        m.box((0.46, 0.68, 0.09), (x, -0.16, -1.92), rot(x=9), 0.03, colour="#7d4a2c", surf=CANVAS, rough=0.8)
        m.box((0.30, 0.17, 0.08), (x, 0.31, -1.86), rot(x=9), 0.03, colour="#7d4a2c", surf=CANVAS, rough=0.8)
        for s in (-1, 1):
            m.tube([(x + s * 0.20, -0.93, -2.36), (x + s * 0.20, -0.60, -2.36), (x + s * 0.20, -0.58, -1.98), (x + s * 0.20, 0.36, -1.83)], 0.014, 6, colour="#55584a", rough=0.5)
        # Stick, lever and pedals.
        m.tube([(x, -0.93, -2.62), (x, -0.62, -2.60), (x, -0.36, -2.52)], [0.016, 0.014, 0.013], 7, colour="#3a3b36", rough=0.5)
        m.ball((0.024, 0.055, 0.026), (x, -0.33, -2.51), rot(x=-14), colour="#151513", surf=RUBBER, rough=0.6)
        m.tube([(x - 0.29, -0.86, -2.0), (x - 0.29, -0.52, -2.38)], [0.016, 0.02], 7, colour="#3a3b36", rough=0.5)
        for s in (-1, 1):
            m.box((0.09, 0.12, 0.02), (x + s * 0.12, -0.82, -3.02), rot(x=-24), 0.005, colour="#6b6d66", surf=METAL, rough=0.4, metal=0.8)

    # Instrument panel: a crowd of dials under a hood.
    m.box((1.30, 0.36, 0.10), (0, -0.26, -3.02), rot(x=-14), 0.02, colour="#23241f", rough=0.7)
    m.box((1.42, 0.03, 0.34), (0, -0.055, -3.06), rot(x=-4), 0.012, colour="#191a17", surf=RUBBER, rough=0.85)
    m.box((0.30, 0.52, 0.62), (0, -0.70, -2.74), None, 0.02, colour="#2c2d28", rough=0.7)
    rng = np.random.default_rng(7)
    tilt = rot(x=-14)
    for row, (yy, count, r) in enumerate(((-0.16, 9, 0.052), (-0.30, 10, 0.044), (-0.40, 8, 0.030))):
        for i in range(count):
            x = (i - (count - 1) / 2) * (1.18 / count)
            p = tilt @ vec(x, yy + 0.26, 0.053) + vec(0, -0.26, -3.02)
            m.lathe([(r, 0), (r, 0.008), (r * 0.86, 0.009), (r * 0.84, 0.003), (0, 0.003)], p, tilt @ rot(x=90), 14, colour="#0d0e0d", rough=0.35)
            a = rng.uniform(-2.2, 2.2)
            tip = tilt @ (vec(math.sin(a) * r * 0.36, math.cos(a) * r * 0.36, 0.0055))
            m.box((r * 0.08, r * 0.78, 0.001), p + tip, tilt @ rot(z=-math.degrees(a)), 0.0002, colour="#e9e6d8", rough=0.5)
            for k in range(8):
                b = -2.2 + 4.4 * k / 7
                q = tilt @ vec(math.sin(b) * r * 0.70, math.cos(b) * r * 0.70, 0.0042)
                m.box((r * 0.06, r * 0.20, 0.001), p + q, tilt @ rot(z=-math.degrees(b)), 0.0002, colour="#cfcdbd", rough=0.5)
    for i, c in enumerate(("#ffb03a", "#55e07a", "#55e07a", "#ff5a3a")):
        m.box((0.03, 0.014, 0.004), tilt @ vec(-0.06 + i * 0.04, 0.155, 0.052) + vec(0, -0.26, -3.02), tilt, 0.001, colour=c, flag="glow", rough=0.3)
    for i in range(3):
        m.box((0.22, 0.085, 0.012), (0, -0.50 - i * 0.0, -2.92 + i * 0.13), rot(x=-90 + 12), 0.003, colour="#3f4139", rough=0.6)
        for k in range(4):
            m.lathe([(0.010, 0), (0.009, 0.014), (0, 0.014)], (-0.08 + k * 0.053, -0.44, -2.92 + i * 0.13), None, 8, colour="#111210", rough=0.5)
    person(m, (0.50, -0.50, -2.12))
    # Fire bottle, first aid box, and a photograph tucked into the hood.
    m.lathe([(0.0, 0.0), (0.055, 0.005), (0.058, 0.30), (0.03, 0.35), (0.018, 0.40), (0, 0.40)], (-0.86, -0.93, -1.60), None, 12, colour="#a8281a", rough=0.35)
    m.box((0.26, 0.20, 0.11), (0.86, 0.10, 1.12), None, 0.015, colour="#d8d6cc", rough=0.5)
    m.box((0.09, 0.065, 0.002), (0.18, 0.0, -2.93), rot(x=-30, z=6), 0.0004, colour="#d9c9a3", rough=0.6)


def main():
    pictures, built = kit.args()[:2]
    size = int(kit.args()[2]) if len(kit.args()) > 2 else 2048
    os.makedirs(pictures, exist_ok=True)
    os.makedirs(built, exist_ok=True)
    # The shape and the paint do not need each other, so tools/assets.ts makes them side by side.
    only = kit.args()[3] if len(kit.args()) > 3 else ""
    if only != "shape":
        paint(pictures, size)
        print("heron: paint done", json.dumps({"size": size}), flush=True)
    if only == "paint":
        return
    m = Model()
    for name in ("hull", "cabin", "door-right", "door-left", "skids"):
        m.node(name)
    shell_parts(m)
    fairings(m)
    rotor(m)
    skids(m)
    details(m)
    interior(m)
    m.smooth()
    print("heron: shapes done", flush=True)
    m.bake(36, 1.4)
    tris = m.write(os.path.join(built, "heron.glb"))
    print("heron: triangles", tris, flush=True)


main()
