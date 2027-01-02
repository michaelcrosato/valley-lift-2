"""Grows the trees and bushes: a trunk, limbs, and bent cards that show a branch from the sheet. Two sizes of each kind.

Conifers carry their branches one by one, winding around the trunk. On broadleaved trees twigs sit all along the limbs,
and what one sees of the crown is their faces: a twig turns its leaves to the light. Twigs that all stick out from the
middle of a clump would show their edges instead, and look like a stack of plates.

The simple size is made from the full one: neighbouring twigs become one larger twig. So both have the same crown.
"""

import math

import numpy as np
from kit import mix, smooth
from leaves import COLUMNS, KINDS, YOUNG_FROM
from light import Crown, shine

UP = np.array([0.0, 0.0, 1.0])
rng = np.random.default_rng(1)


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


def arc(root, way, length, pull, n, wander=0.0):
    """A line of n points that sets out along `way` and is bent toward `pull`, all in all by about the length of it."""
    line, d = [np.asarray(root, dtype=float)], unit(np.asarray(way, dtype=float))
    for _ in range(n - 1):
        d = unit(d + pull / (n - 1) + rng.normal(0, wander, 3))
        line.append(line[-1] + d * length / (n - 1))
    return np.array(line)


def aside(way):
    """A direction square to `way`, any one of them."""
    s = np.cross(way, rng.normal(size=3))
    return unit(s)


class Tree:
    """Corners of the model, gathered piece by piece."""

    # How much leaf there is in every part of every picture of the sheet. See leaves.py.
    solid = None
    def __init__(self, kind):
        self.kind = kind
        self.row = KINDS.index(kind)
        self.v, self.n, self.uv, self.c, self.f, self.flat = [], [], [], [], [], []
        self.spots, self.area = [], []
        self.count = 0

    def add(self, v, n, uv, c, f, flat):
        """flat: how much a corner keeps of the direction n, against the way out of the crown. 1 for wood."""
        self.v.append(v)
        self.n.append(n)
        self.uv.append(uv)
        self.c.append(c)
        self.f.append(np.asarray(f) + self.count)
        self.flat.append(np.full(len(v), float(flat)))
        self.count += len(v)

    def region(self, k, u, v):
        """Places u, v (0-1) inside one cell of the sheet, a hair in from its edges."""
        e = 0.004
        return np.stack([(k + e + u * (1 - 2 * e)) / COLUMNS, (self.row + e + v * (1 - 2 * e)) / len(KINDS)], -1)

    def wood(self, path, radii, sides, metres=2.2, bark=(0.0, 1.0)):
        """path (n,3). Bark repeats, so every stretch gets its own corners. bark: which part of its picture to use."""
        ahead = unit(np.gradient(path, axis=0))
        for i in range(len(path) - 1):
            a = np.arange(sides + 1) / sides * 2 * np.pi
            seg = np.linalg.norm(path[i + 1] - path[i])
            v, n = [], []
            for j in (i, i + 1):
                # Around a trunk that stands up, x is where the bark begins. Around a limb it may be anywhere.
                x = np.array([1.0, 0, 0]) if abs(ahead[j][0]) < 0.9 else np.array([0, 1.0, 0])
                x = unit(x - ahead[j] * (x @ ahead[j]))
                y = np.cross(ahead[j], x)
                ring = np.cos(a)[:, None] * x + np.sin(a)[:, None] * y
                v.append(path[j] + ring * radii[j])
                n.append(ring)
            u = np.concatenate([bark[0] + (bark[1] - bark[0]) * np.arange(sides + 1) / sides] * 2)
            w = np.concatenate([np.zeros(sides + 1), np.full(sides + 1, min(1.0, seg / metres))])
            q = np.arange(sides)
            f = np.concatenate([np.stack([q, q + 1, q + sides + 2], 1), np.stack([q, q + sides + 2, q + sides + 1], 1)])
            c = np.tile([1.0, 0.0, 0.5], (len(a) * 2, 1))
            self.add(np.concatenate(v), np.concatenate(n), self.region(3, u, w), c, f, 1.0)

    def _leaf(self, cell, flip, line, edges):
        """Remembers where the leaves of a card are, for the light in the crown. edges: its sides, along `line`."""
        solid = Tree.solid[self.row, cell]
        if flip:
            solid = solid[::-1]
        t = (np.arange(8) + 0.5) / 8
        at = np.linspace(0, 1, len(line))
        left, right = (np.stack([np.interp(t, at, e[:, i]) for i in range(3)], 1) for e in edges)
        mid = np.stack([np.interp(t, at, line[:, i]) for i in range(3)], 1)
        long = np.linalg.norm(np.diff(line, axis=0), axis=1).sum() / 8
        for r, s in enumerate((0.75, 0.25, -0.25, -0.75)):
            side = left if s > 0 else right
            self.spots.append(mid + (side - mid) * abs(s))
            self.area.append(solid[r] * long * np.linalg.norm(side - mid, axis=1) * 0.5)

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
        ahead = np.cos(ang)[:, None] * d + np.sin(ang)[:, None] * UP
        up = -np.sin(ang)[:, None] * d + np.cos(ang)[:, None] * UP
        mid = root + x[:, None] * d + z[:, None] * UP
        half = length * wide / 2
        cell = int(rng.integers(0, 3))
        flip = rng.random() < 0.5
        own = rng.random()
        sway = t**1.5 * min(1.0, length / 2.2)
        edges = []
        for sgn in (-1, 1) if roof is not None else (0,):
            if sgn:
                out = s * sgn * math.cos(roof) - up * math.sin(roof)
                out = out * math.cos(roll) + np.cross(ahead, out) * math.sin(roll)
                edge = mid + out * half
                edges.append(edge)
                v = np.concatenate([mid, edge])
                vv = np.concatenate([np.full(segs + 1, 0.5), np.full(segs + 1, 0.5 - 0.5 * sgn)])
                face = np.cross(ahead, out) * sgn
            else:
                side = s * math.cos(roll) + up * math.sin(roll)
                edges = [mid - side * half, mid + side * half]
                v = np.concatenate(edges)
                vv = np.concatenate([np.ones(segs + 1), np.zeros(segs + 1)])
                face = np.cross(ahead, side)
                face *= np.sign(face[:, 2:3]) + (face[:, 2:3] == 0)
            if flip:
                vv = 1 - vv
            face = np.concatenate([face, face])
            n = unit(face * flat + unit(v - centre) * (1 - flat))
            uu = np.concatenate([t, t])
            c = np.stack([np.clip(np.concatenate([shade * (0.42 + 0.58 * t**0.8)] * 2), 0, 1), np.concatenate([sway, sway]), np.full(len(v), own)], 1)
            m = segs + 1
            q = np.arange(segs)
            f = np.concatenate([np.stack([q, q + 1, q + m + 1], 1), np.stack([q, q + m + 1, q + m], 1)])
            self.add(v, n, self.region(cell, uu, vv), c, f, 1.0)
        self._leaf(cell, flip, mid, edges)

    def twig(self, line, out, wide, own, fold=None, cell=None, flat=0.35, sway=1.0):
        """A strip with a branch on it along `line`, its face turned to `out`. `fold` leans both halves back from the
        stem, so that there is something to see of it from every side."""
        ahead = unit(np.gradient(line, axis=0))
        side = unit(np.cross(ahead, out))
        face = np.cross(side, ahead)
        cell = int(rng.integers(0, 3)) if cell is None else cell
        flip = rng.random() < 0.5
        m = len(line)
        t = np.linspace(0, 1, m)
        length = np.linalg.norm(np.diff(line, axis=0), axis=1).sum()
        half = length * wide / 2
        lean = fold or 0.0
        left = line + (side * math.cos(lean) - face * math.sin(lean)) * half
        right = line + (-side * math.cos(lean) - face * math.sin(lean)) * half
        if fold is None:
            v, n = np.concatenate([left, right]), np.concatenate([face, face])
            vv = np.concatenate([np.zeros(m), np.ones(m)])
            strips = [(0, 1)]
        else:
            a, b = unit(face * math.cos(lean) + side * math.sin(lean)), unit(face * math.cos(lean) - side * math.sin(lean))
            v, n = np.concatenate([left, line, right]), np.concatenate([a, face, b])
            vv = np.concatenate([np.zeros(m), np.full(m, 0.5), np.ones(m)])
            strips = [(0, 1), (1, 2)]
        if flip:
            vv = 1 - vv
        copies = len(v) // m
        q = np.arange(m - 1)
        f = np.concatenate([np.concatenate([np.stack([a * m + q, a * m + q + 1, b * m + q + 1], 1), np.stack([a * m + q, b * m + q + 1, b * m + q], 1)]) for a, b in strips])
        c = np.stack([np.ones(len(v)), np.tile(t**1.5 * min(1.0, length / 2.2) * sway, copies), np.full(len(v), own)], 1)
        self.add(v, n, self.region(cell, np.tile(t, copies), vv), c, f, flat)
        self._leaf(cell, flip, line, (left, right))

    def whole(self):
        return (np.concatenate(a) for a in (self.v, self.n, self.uv, self.c, self.f))

    def light(self, thick=0.5, lowest=0.1, own=True):
        """Works out how light every corner is. `own` takes shade and direction of the leaves from it as well; without
        it they keep what they were given, and only the sun is new."""
        v, n, _, c, _ = self.whole()
        flat = np.concatenate(self.flat)
        crown = Crown(np.concatenate(self.spots), np.concatenate(self.area))
        sky, sun, out = shine(crown, v + n * 0.05, thick)
        if own:
            sky = lowest + (1 - lowest) * np.clip(sky / np.quantile(sky[flat < 1], 0.97), 0, 1)
            c[:, 0] *= sky
            n = unit(n * flat[:, None] + out * (1 - flat[:, None]))
        else:
            # A trunk in the middle of a crown is darker than the leaves around it, or it shows as a line all the way up.
            wood = which_wood(self)
            sun[wood] *= 0.3 + 0.7 * c[wood, :1]
        self.done = v, n, c, sun


def which_wood(tree):
    """Which corners are wood: those that take their picture from the last column of the sheet."""
    return np.concatenate(tree.uv)[:, 0] > (COLUMNS - 1) / COLUMNS


def trunk_path(h, bend, n):
    t = np.linspace(0, 1, n)
    x = bend * h * (np.sin(t * 2.1 + 0.3) - math.sin(0.3)) * 0.1
    y = bend * h * (np.cos(t * 1.7) - 1) * 0.08
    return np.stack([x, y, t * h], 1), t


def on(path, t, f):
    return np.array([np.interp(f, t, path[:, i]) for i in range(3)])


# ---- conifers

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
    tree.wood(path - foot, radii, 8 if near else 5, 2.2)
    # Inside the crown it is dark. Lit from top to bottom, the trunk shows through the branches as a bright line.
    dark = 0.3 if kind == "larch" else 0.14
    for i, part in enumerate(tree.c):
        ends = mix(0.6, dark, smooth(first * 0.6, first + 0.1, t[i : i + 2]))
        part[:, 0] = np.repeat(ends, len(part) // 2)
    count = s["count"][0 if near else 1]
    for k in range(count):
        f = first + (0.985 - first) * ((k + rng.uniform(0.1, 0.9)) / count) ** 0.94
        low = min(1.0, (f - first) / 0.13)
        reach = s["crown"] * (1 - f) ** s["taper"] * (0.66 + 0.34 * low) + 0.22
        # Some are young, some have been broken by snow, and now and then one sticks out.
        length = reach * np.clip(rng.normal(1.0, 0.17), 0.5, 1.4) * (0.55 if rng.random() < 0.07 else 1.0)
        root = on(path, t, f) - foot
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
    inner = 26 if near and kind == "larch" else 10 if kind == "larch" else 104 if near else 38
    for k in range(inner):
        f = first + (0.93 - first) * (k + rng.random()) / inner
        a = k * 2.39996 + 1.0
        length = (s["crown"] * (1 - f) ** s["taper"] * 0.6 + 0.35) * rng.uniform(0.8, 1.2)
        # Across the front of the trunk as seen from outside, a little off it.
        way = a + rng.choice([-1, 1]) * rng.uniform(1.0, 1.7)
        root = on(path, t, f) - foot
        root = root + (np.array([math.cos(a), math.sin(a), 0]) * (0.12 + length * 0.2)) - np.array([math.cos(way), math.sin(way), 0]) * length * 0.42
        root[2] += length * 0.2
        tree.card(root, way, rng.uniform(-0.75, -0.1), length, 0.46 + 0.3 * f, root - np.array([math.cos(a), math.sin(a), 0]) * length, 0.3, 0.0, rng.choice([-1, 1]) * rng.uniform(1.0, 1.5), None, 1, 0.3, 0.7)
    # The leading shoot.
    top = np.array([path[-1][0], path[-1][1], h - 1.9])
    for yaw in (0.4, 2.0):
        tree.card(top, yaw, 1.53, 1.75, 1.0, top - np.array([0, 0, 1.0]), 0.0, 0.0, 0.0, None, 1, 0.45, 0.27)
    tree.light(own=False)
    return tree


# ---- broadleaved trees and bushes


class Twig:
    """Where one sits, which way it goes, what its face is turned to, and how it hangs."""

    def __init__(self, root, way, out, length, pull, own):
        self.root, self.way, self.out, self.length, self.pull, self.own = np.asarray(root), unit(way), unit(out), length, pull, own

    @property
    def middle(self):
        return self.root + unit(self.way + self.pull * 0.25) * self.length * 0.5


def fewer(twigs, count, larger=1.0):
    """The same crown with this many twigs: neighbours become one that covers as much as they did."""
    at = np.array([t.middle for t in twigs])
    heads = at[rng.choice(len(at), count, replace=False)]
    for _ in range(12):
        mine = np.argmin(((at[:, None] - heads[None]) ** 2).sum(2), 1)
        heads = np.array([at[mine == k].mean(0) if (mine == k).any() else heads[k] for k in range(count)])
    out = []
    for k in range(count):
        group = [t for t, m in zip(twigs, mine) if m == k]
        if not group:
            continue
        way = unit(sum(t.way * t.length for t in group) + 1e-6)
        pull = sum(t.pull for t in group) / len(group)
        # One of them says which way it looks. The mean of all looks straight out of the crown, and all of them the same.
        look = group[int(rng.integers(0, len(group)))]
        length = math.sqrt(sum(t.length**2 for t in group)) * larger
        middle = at[mine == k].mean(0)
        out.append(Twig(middle - unit(way + pull * 0.25) * length * 0.5, way, look.out, length, pull, look.own))
    return out


def spread(line, first, apart, length, along, outward, turn, pull, own, tip=0.75, vary=0.2):
    """Twigs along a limb, on every side of it. They set out `along` it and away from it, leaning `outward`, and turn
    their faces to the light, give or take `turn`."""
    seg = np.linalg.norm(np.diff(line, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    ahead = unit(np.gradient(line, axis=0))
    out = []
    at = np.arange(first * s[-1], s[-1] * 0.985, apart)
    a = rng.uniform(0, 6.283)
    for k, d in enumerate(np.append(at + rng.uniform(-0.3, 0.3, len(at)) * apart, s[-1] * 0.97)):
        f = d / s[-1]
        root = np.array([np.interp(d, s, line[:, i]) for i in range(3)])
        go = unit(np.array([np.interp(d, s, ahead[:, i]) for i in range(3)]))
        x = unit(np.cross(go, UP) + [1e-6, 0, 0])
        y = np.cross(x, go)
        a += 2.39996 + rng.normal(0, 0.3)
        away = unit(np.array([root[0], root[1], 0.0]) + [1e-6, 0, 0])
        last = k == len(at)
        side = (x * math.cos(a) + y * math.sin(a)) * (0.1 if last else 1.0)
        way = go * along + side * (1 - along) + away * outward
        light = away * 0.85 + UP * 0.45 + rng.normal(0, turn, 3)
        long = length * mix(1.0, tip, f) * rng.uniform(0.72, 1.25)
        out.append(Twig(root, way, light, long, pull, np.clip(own + rng.normal(0, vary), 0, 1)))
    return out


def poplar():
    """A flame: limbs leave the trunk at a slant and then go straight up beside it, from near the ground to the top."""
    h = 21.5
    path, t = trunk_path(h, 0.1, 9)
    limbs, twigs = [], []
    n = 32
    for k in range(n):
        f = 0.065 + 0.87 * ((k + rng.uniform(0.1, 0.9)) / n) ** 0.92
        a = k * 2.39996 + rng.normal(0, 0.3)
        long = mix(5.4, 1.5, f**0.85) * rng.uniform(0.72, 1.18)
        lean = rng.uniform(0.62, 0.92)
        way = np.array([math.cos(a) * math.sin(lean), math.sin(a) * math.sin(lean), math.cos(lean)])
        line = arc(on(path, t, f), way, long, UP * 1.15, 5, 0.05)
        thick = 0.07 * (1 - f * 0.6)
        limbs.append((line, thick * np.linspace(1, 0.12, 5)))
        twigs += spread(line, 0.1, 0.27, 1.15, 0.62, 0.2, 0.6, UP * 0.35, rng.random())
    twigs += spread(path[-3:], 0.35, 0.3, 0.95, 0.7, 0.1, 0.6, UP * 0.2, rng.random())
    # Short shoots close to the trunk hide it from the first limb up.
    for k in range(84):
        f = 0.1 + 0.8 * (k + rng.random()) / 84
        a = k * 2.39996 + rng.normal(0, 0.4)
        away = np.array([math.cos(a), math.sin(a), 0])
        way = UP + away * rng.uniform(0.0, 0.5) + rng.normal(0, 0.25, 3)
        twigs.append(Twig(on(path, t, f) + away * rng.uniform(0.3, 0.75), way, away + rng.normal(0, 0.35, 3), rng.uniform(0.9, 1.5), UP * 0.2, rng.random()))
    return h, path, 0.32 * (1 - t) ** 0.85 + 0.014, limbs, twigs


def birch():
    """Limbs that rise and bend over, and from them hang whips with small leaves. More air than leaf."""
    h = 14.0
    path, t = trunk_path(h, 0.55, 9)
    limbs, twigs = [], []
    n = 25
    for k in range(n):
        f = 0.24 + 0.71 * ((k + rng.uniform(0.1, 0.9)) / n) ** 0.9
        a = k * 2.39996 + rng.normal(0, 0.35)
        long = mix(4.7, 1.3, ((f - 0.24) / 0.71) ** 0.9) * rng.uniform(0.7, 1.12)
        lean = rng.uniform(0.42, 0.82)
        away = np.array([math.cos(a), math.sin(a), 0])
        line = arc(on(path, t, f), away * math.sin(lean) + UP * math.cos(lean), long, away * 0.5 - UP * 0.35, 6, 0.06)
        limbs.append((line, 0.04 * (1 - f * 0.5) * np.linspace(1, 0.12, 6)))
        twigs += spread(line, 0.14, 0.25, 1.3, 0.35, 0.15, 0.65, -UP * 1.2, rng.random())
    twigs += spread(path[-2:], 0.1, 0.22, 0.95, 0.5, 0.1, 0.6, -UP * 0.7, rng.random())
    return h, path, 0.165 * (1 - t) ** 0.8 + 0.01, limbs, twigs


def bush(h, stems, lean, long, bend, first, apart, length, along, turn):
    """No trunk: every stem comes out of the ground and arches away."""
    limbs, twigs = [], []
    for k in range(stems):
        a = k * 2.39996 + rng.normal(0, 0.4)
        away = np.array([math.cos(a), math.sin(a), 0])
        tilt = mix(*lean, (k + 0.5) / stems) * rng.uniform(0.85, 1.15)
        root = away * rng.uniform(0.02, 0.22) - UP * 0.12
        line = arc(root, away * math.sin(tilt) + UP * math.cos(tilt), long * rng.uniform(0.78, 1.12), away * bend - UP * bend * 0.5, 5, 0.09)
        limbs.append((line, 0.026 * np.linspace(1, 0.2, 5)))
        twigs += spread(line, first, apart, length, along, 0.05, turn, -UP * 0.25, rng.random())
    return h, None, None, limbs, twigs


GROWS = {
    "poplar": poplar,
    "birch": birch,
    "hazel": lambda: bush(3.3, 14, (0.06, 0.8), 3.1, 0.5, 0.14, 0.22, 0.86, 0.42, 0.6),
    "thorn": lambda: bush(2.4, 15, (0.1, 1.1), 1.95, 0.35, 0.1, 0.15, 0.68, 0.4, 0.75),
}
OLD, YOUNG = (0.0, YOUNG_FROM - 0.03), (YOUNG_FROM + 0.01, 1.0)
# How wide a twig is for its length, how both halves of it lean back, how many a simple model has, and how much light the
# leaves take.
LOOKS = {
    "poplar": dict(wide=0.6, fold=0.55, few=116, thick=0.7),
    "birch": dict(wide=0.6, fold=0.5, few=108, thick=0.6),
    "hazel": dict(wide=0.62, fold=0.5, few=44, thick=0.6),
    "thorn": dict(wide=0.6, fold=0.55, few=42, thick=0.6),
}
# Fewer, larger twigs leave less in the dark between them. By so much a simple model is dimmed to be as bright as the full
# one, measured in pictures of the game.
DIMMED = {"poplar": 0.88, "birch": 0.85, "hazel": 0.95, "thorn": 1.05, "spire": 0.93}


def broadleaf(kind, near):
    look = LOOKS[kind]
    h, path, radii, limbs, twigs = GROWS[kind]()
    tree = Tree(kind)
    foot = np.array([0, 0, 0.0 if path is None else 0.3])
    if path is not None:
        radii[0] *= 1.35
        path, radii = (path, radii) if near else (path[::4], radii[::4])
        tree.wood(path - foot, radii, 9 if near else 5, 2.0, OLD)
    if near:
        for line, thick in limbs:
            keep = [0, len(line) // 2, len(line) - 1]
            tree.wood(line[keep] - foot, thick[keep], 3, 2.0, YOUNG)
    else:
        twigs = fewer(twigs, look["few"], 1.06)
    for w in twigs:
        hangs = np.linalg.norm(w.pull) > 1
        line = arc(w.root - foot, w.way, w.length, w.pull, 3 if near and hangs else 2)
        if near:
            tree.twig(line, w.out, look["wide"], w.own, look["fold"] * rng.uniform(0.5, 1.4))
        else:
            tree.twig(line, w.out, look["wide"] * 1.15, w.own)
    tree.light(look["thick"])
    return tree


def snag(near):
    tree = Tree("snag")
    h = 10.0
    path, t = trunk_path(h, 0.35, 7 if near else 3)
    radii = 0.2 * (1 - t) ** 0.55 + 0.05
    radii[0] *= 1.4
    tree.wood(path - np.array([0, 0, 0.3]), radii, 7 if near else 5)
    for part in tree.c:
        part[:, 0] = 0.62
    n = 17 if near else 8
    for k in range(n):
        f = 0.3 + 0.66 * k / n
        root = on(path, t, f)
        length = 2.3 * (1.15 - f) * (0.5 + 0.8 * rng.random())
        tree.card(root, k * 2.4, 0.25 + rng.normal(0, 0.3), length, 0.9, root - np.array([0, 0, 1.0]), 0.2, 0.0, rng.normal(0, 0.8), None, 1)
    tree.light(own=False)
    return tree


def build(kind, near):
    global rng
    # Broadleaved trees throw the same dice for both sizes, because the simple one is made from the full one.
    rng = np.random.default_rng(KINDS.index(kind) * 10 + (near or kind in GROWS))
    tree = conifer(kind, near) if kind in CONIFERS else broadleaf(kind, near) if kind in GROWS else snag(near)
    if not near:
        _, _, c, sun = tree.done
        c[:, 0] = np.clip(c[:, 0] * DIMMED.get(kind, 1.0), 0, 1)
        sun *= DIMMED.get(kind, 1.0)
    return tree
