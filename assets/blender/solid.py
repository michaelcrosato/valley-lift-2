"""Builds solid models from simple parts and writes them as small GLB files.

Everything here is in the game's own axes: +x right, +y up, +z back, metres. A part is a set of flat faces with a
colour, a kind of surface and a texture position in metres. `Model.write` works out smooth edges and how much sky each
corner can see, then packs it for the game's "solid" material (src/view/solid.ts):

  color   tint (sRGB) and, in alpha, openness to the sky
  _surf   which surface texture, roughness, metal, and a flag (see FLAG)
"""

import contextlib
import math

import numpy as np
from glb import Glb

# Surfaces, in the order assets/surfaces/surfaces.py makes them.
PAINT, METAL, CANVAS, PLANKS, IRON, PLASTER, SLATE, STONE, CONCRETE, MATTING, SACK, RUBBER, CLOTH, WORN, TIMBER, SHINGLE, DRYSTONE, ROCK, HAY, SQUARED, HAIR, KNIT, FLESH, LEATHER, OILSKIN, FLEECE = range(26)
# The model brings its own picture instead of a repeating one.
SKIN = 255

# What the last byte of _surf means.
# "wave" is a flag: its node's x and y are the pole's, it flies towards -z, and the shader makes the waves.
# "pane" is a window with a room behind it, see `glazing` in parts.py. Its `metal` is a number of its own, 0 to 1: the
# lower, the later somebody is still up in there.
# "flesh" is somebody's skin: light gets into it and comes out red a little further on.
FLAG = {"none": 0, "pane": 42, "glow": 85, "flesh": 127, "cloth": 170, "wave": 212, "glass": 255}


def vec(*a):
    return np.array(a, dtype=np.float64)


def unit(a, axis=-1):
    a = np.asarray(a, dtype=np.float64)
    return a / np.maximum(np.linalg.norm(a, axis=axis, keepdims=True), 1e-12)


def rot(x=0.0, y=0.0, z=0.0):
    """Rotation matrix: about z, then x, then y. Degrees."""
    x, y, z = (math.radians(a) for a in (x, y, z))
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return ry @ rx @ rz


def hexc(h):
    """'#rrggbb' as sRGB numbers 0 to 1."""
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)])


class Model:
    """A list of named nodes, each a pile of parts."""

    def __init__(self):
        self.nodes = {}
        self.order = []
        self.at = "body"
        self.frame = (np.eye(3), np.zeros(3))
        # Set it when the file holds several things that are never seen together in one place, so they do not shade
        # each other.
        self.apart = False

    def families(self):
        """The nodes that shade each other: all of them, or each top node with everything under it."""
        if not self.apart:
            return [list(self.nodes.values())]
        groups = {}
        for name, node in self.nodes.items():
            top = name
            while self.nodes[top]["parent"]:
                top = self.nodes[top]["parent"]
            groups.setdefault(top, []).append(node)
        return list(groups.values())

    def node(self, name, pivot=(0, 0, 0), parent=None):
        """Following parts go into this node. It turns about its pivot."""
        if name not in self.nodes:
            self.nodes[name] = {"pivot": vec(*pivot), "parent": parent, "chunks": []}
            self.order.append(name)
        self.at = name
        return self

    def lamp(self, at=(0, 0, 0), name=None, colour="#ffb765", bright=2.0, reach=10.0, glow=0.5, flicker=0.0, home=None, lift=0.0):
        """Something that lights what is around it, in the game. It hangs on the part that is being made. `bright` is its
        light a metre away: a full moon has 0.2. Nothing of it arrives beyond `reach` metres. `glow` is how wide a glow is
        seen around it, also from afar. `flicker` goes from 0 for a bulb to 1 for a fire. `home` is the number of the
        window it stands behind. The light itself comes from `lift` metres above it, so that a lamp on the ground does
        not only light the blades of grass beside it."""
        was = self.at
        name = name or f"lamp-{sum('lamp' in n for n in self.nodes.values())}"
        self.node(name, self.frame[0] @ vec(*at) + self.frame[1], was)
        note = {"colour": [round(float(c), 4) for c in hexc(colour) ** 2.2 * bright], "reach": reach, "glow": glow}
        if flicker:
            note["flicker"] = flicker
        if lift:
            note["lift"] = lift
        if home is not None:
            note["home"] = round(round(float(home) * 255) / 255, 5)
        self.nodes[name]["lamp"] = note
        self.at = was

    @contextlib.contextmanager
    def put(self, x=0.0, y=0.0, z=0.0, turn=0.0, r=None):
        """Everything added inside is moved here, and turned `turn` degrees clockwise seen from above. Can be nested."""
        was = self.frame
        m = rot(y=-turn) if r is None else r
        self.frame = (was[0] @ m, was[0] @ vec(x, y, z) + was[1])
        yield self
        self.frame = was

    def add(self, v, f, colour="#808080", surf=PAINT, rough=0.6, metal=0.0, flag="none", uv=None, n=None, smooth=38, scale=1.0, shade=1.0, least=0.0, tint=None, along=None, bones=None, apart=None, during=None):
        """Adds faces (triangles, quads or longer). uv is per vertex in metres; without it, faces are laid flat, with
        boards and ribs running `along` 0, 1 or 2 for x, y or z. `tint` is a function from places to a factor on the
        colour, for dirt and fading. `least` keeps the baked shade from getting darker than this: for what comes out into
        the open when a joint bends. It may differ from corner to corner. `bones` says for each corner how much each bone moves it, one column per bone.
        `apart` is a number for each corner, too: where it differs by one, parts do not stay beside each other, like an arm
        and a coat, and so hardly shade each other. `during` (which, first, last) is for what comes and goes: it is there
        only while count number `which` of the node, 0 to 3, is from `first` to `last`. See `counts` in src/view/solid.ts."""
        if self.at not in self.nodes:
            self.node(self.at)
        c = np.asarray(colour if not isinstance(colour, str) else hexc(colour), dtype=np.float64)
        flat = np.asarray(v, dtype=np.float64)
        turned, moved = self.frame
        v = flat @ turned.T + moved
        if n is not None:
            n = np.asarray(n, dtype=np.float64) @ turned.T
        if c.ndim == 1:
            c = np.tile(c, (len(v), 1))
        if tint is not None:
            k = np.asarray(tint(v))
            c = np.clip(c * (k[:, None] if k.ndim == 1 else k), 0, 1)
        self.nodes[self.at]["chunks"].append(
            {
                "v": v,
                "f": f if n is not None and isinstance(f, np.ndarray) and f.shape[1] == 3 else [tuple(int(i) for i in q) for q in f],
                "c": c,
                "surf": surf,
                "rough": np.broadcast_to(np.asarray(rough, dtype=np.float64), (len(v),)),
                "metal": metal,
                "flag": FLAG[flag],
                "uv": None if uv is None else np.asarray(uv, dtype=np.float64),
                "n": None if n is None else np.asarray(n, dtype=np.float64),
                "smooth": smooth,
                "scale": scale,
                "shade": shade,
                "least": least,
                "local": flat,
                "along": along,
                "bones": None if bones is None else np.asarray(bones, dtype=np.float64),
                "apart": np.broadcast_to(0.0 if apart is None else np.asarray(apart, dtype=np.float64), (len(v),)),
                "during": during,
            }
        )
        return self

    # ---- shapes

    def box(self, size, at=(0, 0, 0), r=None, bevel=0.01, taper=1.0, **k):
        """A box with chamfered edges, so it catches the light. `taper` scales the top."""
        hx, hy, hz = (s / 2 for s in size)
        if bevel <= 0:
            v = np.array([[x * hx, y * hy, z * hz] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)])
            v[v[:, 1] > 0] *= [taper, 1, taper]
            f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
            k.setdefault("smooth", 1)
            return self._boxed(v, f, np.eye(3) if r is None else r, at, k)
        b = min(bevel, hx * 0.9, hy * 0.9, hz * 0.9)
        v, ids = [], {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    for a in range(3):
                        p = [sx * hx, sy * hy, sz * hz]
                        for q in range(3):
                            if q != a:
                                p[q] -= (sx, sy, sz)[q] * b
                        ids[(sx, sy, sz, a)] = len(v)
                        v.append(p)
        f = []
        for a in range(3):
            u, w = (a + 1) % 3, (a + 2) % 3
            for s in (-1, 1):

                def key(su, sw):
                    k3 = [0, 0, 0]
                    k3[a], k3[u], k3[w] = s, su, sw
                    return ids[(*k3, a)]

                q = [key(-1, -1), key(1, -1), key(1, 1), key(-1, 1)]
                f.append(q if s > 0 else q[::-1])
        for a in range(3):
            u, w = (a + 1) % 3, (a + 2) % 3
            for su in (-1, 1):
                for sw in (-1, 1):

                    def key2(sa, axis):
                        k3 = [0, 0, 0]
                        k3[a], k3[u], k3[w] = sa, su, sw
                        return ids[(*k3, axis)]

                    q = [key2(-1, u), key2(1, u), key2(1, w), key2(-1, w)]
                    f.append(q if su * sw < 0 else q[::-1])
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    q = [ids[(sx, sy, sz, a)] for a in range(3)]
                    f.append(q if sx * sy * sz > 0 else q[::-1])
        v = np.array(v)
        if taper != 1.0:
            top = v[:, 1] > 0
            v[top, 0] *= taper
            v[top, 2] *= taper
        m = np.eye(3) if r is None else r
        k.setdefault("smooth", 50)
        return self._boxed(v, f, m, at, k)

    def _boxed(self, v, f, m, at, k):
        """Texture positions come from the shape before it is turned, so planks run along a leaning board. Each piece
        shows a different part of the picture."""
        size = v.max(0) - v.min(0)
        k.setdefault("along", int(np.argmax(size)) if k.get("surf") in (PLANKS, IRON, TIMBER) else None)
        self.add(v @ m.T + vec(*at), f, **k)
        chunks = self.nodes[self.at]["chunks"]
        i = len(chunks)
        chunks[-1]["local"] = v + vec(i * 0.377 % 7, i * 0.713 % 7, i * 0.591 % 7)
        return self

    def tube(self, path, radius, sides=10, caps=True, squash=1.0, **k):
        """A pipe along points. radius is one number or one for each point."""
        p = np.asarray(path, dtype=np.float64)
        n = len(p)
        r = np.broadcast_to(np.asarray(radius, dtype=np.float64), (n,))
        tan = unit(np.gradient(p, axis=0))
        side = np.cross(tan[0], [0, 1, 0]) if abs(tan[0][1]) < 0.9 else np.cross(tan[0], [1, 0, 0])
        side = unit(side)
        v, uv, along = [], [], 0.0
        for i in range(n):
            if i:
                along += np.linalg.norm(p[i] - p[i - 1])
                side = unit(side - tan[i] * np.dot(side, tan[i]))
            up = np.cross(side, tan[i])
            for j in range(sides + 1):
                a = 2 * math.pi * j / sides
                v.append(p[i] + (side * math.cos(a) + up * math.sin(a) * squash) * r[i])
                uv.append([a * r[i], along])
        f = []
        w = sides + 1
        for i in range(n - 1):
            for j in range(sides):
                f.append((i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1))
        v, uv = np.array(v), np.array(uv)
        self.add(v, f, uv=uv, **k)
        if caps:
            for i, flip in ((0, False), (n - 1, True)):
                if r[i] < 1e-4:
                    continue
                ring = v[i * w : i * w + sides]
                order = list(range(sides))
                self.add(ring, [order[::-1] if flip else order], **{**k, "smooth": 1})
        return self

    def lathe(self, profile, at=(0, 0, 0), r=None, sides=16, turn=360, inside=False, **k):
        """Spins a line of (radius, height) about the y axis. What closes in the middle, and is rather flat there, has its
        texture laid on from above: wound round, it would run together like the grain of a slice of wood."""
        prof = np.asarray(profile, dtype=np.float64)
        n = len(prof)
        w = sides + 1
        first, last = lid_of(prof), n - 1 - lid_of(prof[::-1])
        rings = [(i, True) for i in range(first + 1)] if first else []
        rings += [(i, False) for i in range(first, last + 1)] if last > first else []
        rings += [(i, True) for i in range(last, n)] if last < n - 1 else []
        along = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(prof, axis=0).T))])
        v, uv = [], []
        for i, flat in rings:
            rad, y = prof[i]
            for j in range(w):
                a = math.radians(turn) * j / sides
                x, z = rad * math.cos(a), rad * math.sin(a)
                v.append([x, y, z])
                uv.append([x, z] if flat else [a * max(prof[:, 0]), along[i]])
        f = [(i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1) for i in range(len(rings) - 1) if rings[i][0] != rings[i + 1][0] for j in range(sides)]
        # The outside is the outside whichever way the line was drawn. For a bowl seen from within, say inside=True.
        up = np.sum(np.diff(prof[:, 1]) * (prof[1:, 0] + prof[:-1, 0]))
        if abs(up) < 1e-9:
            up = prof[0, 0] - prof[-1, 0]  # a flat disc faces up
        if (up < 0) != inside:
            f = [q[::-1] for q in f]
        m = np.eye(3) if r is None else r
        self.add(np.array(v) @ m.T + vec(*at), f, uv=np.array(uv), **k)
        return self

    def grid(self, p, uv=None, flip=False, both=False, **k):
        """A sheet from an array of points (rows, columns, 3)."""
        p = np.asarray(p, dtype=np.float64)
        h, w = p.shape[:2]
        f = []
        for i in range(h - 1):
            for j in range(w - 1):
                q = (i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j)
                f.append(q[::-1] if flip else q)
        if uv is None:
            du = np.concatenate([np.zeros((h, 1)), np.cumsum(np.linalg.norm(np.diff(p, axis=1), axis=2), axis=1)], axis=1)
            dv = np.concatenate([np.zeros((1, w)), np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=2), axis=0)], axis=0)
            uv = np.dstack([du, dv])
        k.setdefault("smooth", 70)
        self.add(p.reshape(-1, 3), f, uv=np.asarray(uv).reshape(-1, 2), **k)
        if both:
            self.add(p.reshape(-1, 3), [q[::-1] for q in f], uv=np.asarray(uv).reshape(-1, 2), **k)
            for ch in self.nodes[self.at]["chunks"][-2:]:
                ch["both"] = True
        return self

    def slab(self, outline, depth, at=(0, 0, 0), r=None, bevel=0.0, **k):
        """A flat outline (x, y) given a thickness along z, centred."""
        o = np.asarray(outline, dtype=np.float64)
        n = len(o)
        area = 0.5 * np.sum(o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1])
        if area < 0:
            o = o[::-1]
        d = depth / 2
        rings = [(o, -d), (o, d)]
        if bevel > 0:
            e1 = unit(o - np.roll(o, 1, axis=0))
            e2 = unit(np.roll(o, -1, axis=0) - o)
            norm = unit(np.stack([-(e1 + e2)[:, 1], (e1 + e2)[:, 0]], 1))
            inner = o + norm * bevel
            rings = [(inner, -d), (o, -d + bevel), (o, d - bevel), (inner, d)]
        v = np.concatenate([np.column_stack([ring, np.full(n, z)]) for ring, z in rings])
        f = [tuple(range(n))[::-1], tuple(range(len(v) - n, len(v)))]
        for a in range(len(rings) - 1):
            for j in range(n):
                q = (j + 1) % n
                f.append((a * n + j, a * n + q, (a + 1) * n + q, (a + 1) * n + j))
        m = np.eye(3) if r is None else r
        k.setdefault("smooth", 45)
        self.add(v @ m.T + vec(*at), f, **k)
        self.nodes[self.at]["chunks"][-1]["local"] = v
        return self

    def ball(self, radius, at=(0, 0, 0), r=None, rows=8, sides=12, **k):
        """radius is one number or three."""
        q = np.broadcast_to(np.asarray(radius, dtype=np.float64), (3,))
        v, uv = [], []
        for i in range(rows + 1):
            a = math.pi * i / rows
            for j in range(sides + 1):
                b = 2 * math.pi * j / sides
                v.append([q[0] * math.sin(a) * math.cos(b), q[1] * math.cos(a), q[2] * math.sin(a) * math.sin(b)])
                uv.append([b * q[0], a * q[1]])
        w = sides + 1
        f = []
        for i in range(rows):
            for j in range(sides):
                a, b, c, d = i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j
                f.append((a, b, c) if i == rows - 1 else (b, c, d) if i == 0 else (a, b, c, d))
        m = np.eye(3) if r is None else r
        k.setdefault("smooth", 80)
        self.add(np.array(v) @ m.T + vec(*at), f, uv=np.array(uv), **k)
        return self

    # ---- finishing

    def bake(self, rays=40, reach=1.6, extra=(), ground=None):
        """How open each corner is to the sky, by looking out from it. `extra` are models that also get in the way. What
        comes and goes does not."""
        for family in self.families():
            self._bake(family, rays, reach, extra, ground)
        return self

    @staticmethod
    def _bake(family, rays, reach, extra, ground):
        from mathutils import Vector
        from mathutils.bvhtree import BVHTree

        vs, fs, away, base = [], [], [], 0
        for nodes in (family, *(m.nodes.values() for m in extra)):
            for node in nodes:
                for ch in node["chunks"]:
                    if ch["flag"] == FLAG["glass"] or ch["during"]:
                        continue
                    vs.append(ch["v"])
                    fs += [tuple(i + base for i in q) for q in ch["f"]]
                    away += [float(ch["apart"][q[0]]) for q in ch["f"]]
                    base += len(ch["v"])
        if not vs:
            return
        if ground is not None:
            away.append(0.0)
            vs.append(np.array([[-60, ground, -60], [60, ground, -60], [60, ground, 60], [-60, ground, 60]], dtype=float))
            fs.append((base, base + 3, base + 2, base + 1))
        tree = BVHTree.FromPolygons([tuple(p) for p in np.concatenate(vs)], fs, epsilon=0.0)
        g = (1 + 5**0.5) / 2
        i = np.arange(rays)
        # Rays spread evenly over the half space, more of them straight out, where light matters most.
        rad = np.sqrt((i + 0.5) / rays)
        ang = 2 * np.pi * i / g
        local = np.stack([rad * np.cos(ang), rad * np.sin(ang), np.sqrt(1 - rad**2)], 1)
        for node in family:
            for ch in node["out"]:
                n = ch["n"]
                t = unit(np.cross(n, np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1, 0]], [[1, 0, 0]])))
                b = np.cross(n, t)
                open_ = np.ones(len(n))
                seen = {}
                for k in range(len(n)):
                    key = (*np.round(ch["v"][k], 3), *np.round(n[k], 1))
                    if key in seen:
                        open_[k] = seen[key]
                        continue
                    o = Vector(ch["v"][k] + n[k] * 0.012)
                    total = 0.0
                    for d in local @ np.stack([t[k], b[k], n[k]]):
                        hit = tree.ray_cast(o, Vector(d), reach)
                        if hit[0] is None:
                            total += 1
                        else:
                            total += max(0.75 * min(1.0, hit[3] / reach) ** 1.4, 0.7 * min(1.0, abs(away[hit[2]] - ch["apart"][k])))
                    # Light bounces, so no corner is ever quite black.
                    open_[k] = seen[key] = 0.07 + 0.93 * total / rays
                ch["ao"] = np.maximum(open_, ch["least"]) * ch["shade"]

    @staticmethod
    def _torn(ch):
        """Faces that look inwards are not drawn, so one would see right through the piece there. Two neighbours that look
        the same way walk along the edge between them in opposite directions."""
        if ch.get("both") or ch["n"] is not None:
            return 0
        v = ch["v"]
        keys = [tuple(p) for p in np.round(v, 5)]
        walked, twice = set(), 0
        for q in ch["f"]:
            p = v[list(q)]
            if np.linalg.norm(np.cross(p, np.roll(p, -1, axis=0)).sum(0)) < 1e-9:
                continue
            for a, b in zip(q, (*q[1:], q[0])):
                step = (keys[a], keys[b])
                twice += step in walked and step[0] != step[1]
                walked.add(step)
        return twice

    @staticmethod
    def _face_out(family):
        """Turns round every sheet that has more open sky behind it than in front, so nobody has to think about it."""
        from mathutils import Vector
        from mathutils.bvhtree import BVHTree

        vs, fs, base = [], [], 0
        chunks = [ch for node in family for ch in node["chunks"]]
        if not chunks:
            return
        for ch in chunks:
            vs.append(ch["v"])
            fs += [tuple(i + base for i in q) for q in ch["f"]]
            base += len(ch["v"])
        tree = BVHTree.FromPolygons([tuple(p) for p in np.concatenate(vs)], fs, epsilon=0.0)
        g = (1 + 5**0.5) / 2
        k = np.arange(14)
        rad, ang = np.sqrt((k + 0.5) / 14), 2 * np.pi * k / g
        local = np.stack([rad * np.cos(ang), rad * np.sin(ang), np.sqrt(1 - rad**2)], 1)
        for ch in chunks:
            # Sheets with two sides are right either way, and given normals already say which way is out.
            if ch.get("both") or ch["n"] is not None:
                continue
            score = []
            for q in ch["f"][:: max(1, len(ch["f"]) // 16)]:
                p = ch["v"][list(q)]
                n = np.cross(p[1] - p[0], p[2] - p[0])
                if np.linalg.norm(n) < 1e-9:
                    continue
                n = unit(n)
                a = unit(np.cross(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0]))
                basis = [a, np.cross(n, a)]
                seen = []
                for s in (1, -1):
                    o = Vector(p.mean(0) + n * s * 0.004)
                    seen.append(sum(1 for d in local @ np.stack([*basis, n * s]) if tree.ray_cast(o, Vector(d))[0] is None))
                score.append((seen[0] - seen[1]) / 14)
            if score and np.mean(score) < -0.15:
                ch["f"] = [q[::-1] for q in ch["f"]]

    def smooth(self):
        """Splits corners at sharp edges and works out the rest of the normals."""
        for name, node in self.nodes.items():
            for ch in node["chunks"]:
                torn = self._torn(ch)
                if torn:
                    raise ValueError(f"{name}: a piece with {len(ch['f'])} faces near {ch['v'].mean(0).round(2)} has {torn} edges where one face looks out and the next one in")
        for family in self.families():
            self._face_out(family)
        for node in self.nodes.values():
            node["out"] = [self._smooth(ch) for ch in node["chunks"]]
        return self

    def _smooth(self, ch):
        v, faces = ch["v"], ch["f"]
        if isinstance(faces, np.ndarray):
            # Many triangles that come with their normals: only see to it that they look the same way.
            a, b, c = (v[faces[:, i]] for i in range(3))
            wrong = (np.cross(b - a, c - a) * ch["n"][faces].sum(1)).sum(1) < 0
            faces = np.where(wrong[:, None], faces[:, ::-1], faces)
            return self._finish(ch, v, ch["n"], np.arange(len(v)), faces.reshape(-1), ch["uv"])
        fn = []
        for k, q in enumerate(faces):
            p = v[list(q)]
            # Newell's normal, good for faces that are not quite flat.
            nx = np.roll(p, -1, axis=0)
            n = np.array([np.sum((p[:, 1] - nx[:, 1]) * (p[:, 2] + nx[:, 2])), np.sum((p[:, 2] - nx[:, 2]) * (p[:, 0] + nx[:, 0])), np.sum((p[:, 0] - nx[:, 0]) * (p[:, 1] + nx[:, 1]))])
            fn.append(n)
        fn = np.array(fn)
        fu = unit(fn)
        if ch["n"] is not None:
            out_v, out_n, index = v, ch["n"], []
            for q, turned in zip(faces, np.einsum("ij,ij->i", fu, np.array([out_n[list(q)].sum(0) for q in faces])) < 0):
                q = q[::-1] if turned else q
                for a in range(1, len(q) - 1):
                    index += [q[0], q[a], q[a + 1]]
            corner_src = np.arange(len(v))
            uv = ch["uv"]
            return self._finish(ch, out_v, out_n, corner_src, np.array(index), uv)
        where = {}
        keys = [tuple(np.round(p, 5)) for p in v]
        for k, q in enumerate(faces):
            for i in q:
                where.setdefault(keys[i], []).append(k)
        limit = math.cos(math.radians(ch["smooth"]))
        out, src, norms, uvs, index = {}, [], [], [], []
        local = ch.get("local", v)
        flat_uv = ch["uv"] is None
        for k, q in enumerate(faces):
            ids = []
            if flat_uv:
                lp = local[list(q)]
                e = unit(np.cross(lp[1] - lp[0], lp[2] - lp[0]))
                if not np.any(e):
                    e = fu[k]
                a = int(np.argmax(np.abs(e)))
            for i in q:
                near = where[keys[i]]
                n = np.zeros(3)
                for j in near:
                    if j == k or np.dot(fu[j], fu[k]) > limit:
                        n += fn[j]
                n = unit(n)
                if flat_uv:
                    p = local[i]
                    u, w = ((2, 1), (0, 2), (0, 1))[a]
                    t = (p[w], p[u]) if ch.get("along") == u else (p[u], p[w])
                else:
                    t = ch["uv"][i]
                key = (i, *np.round(n, 3), *np.round(t, 4))
                if key not in out:
                    out[key] = len(src)
                    src.append(i)
                    norms.append(n)
                    uvs.append(t)
                ids.append(out[key])
            for a2 in range(1, len(ids) - 1):
                index += [ids[0], ids[a2], ids[a2 + 1]]
        src = np.array(src)
        return self._finish(ch, v[src], np.array(norms), src, np.array(index), np.array(uvs))

    def _finish(self, ch, v, n, src, index, uv):
        return {
            "v": v,
            "n": n,
            "uv": (np.zeros((len(v), 2)) if uv is None else uv) * ch["scale"],
            "c": ch["c"][src],
            "rough": ch["rough"][src],
            "surf": ch["surf"],
            "metal": ch["metal"],
            "flag": ch["flag"],
            "shade": ch["shade"],
            "least": np.broadcast_to(np.asarray(ch["least"], dtype=np.float64), (len(ch["v"]),))[src],
            "ao": np.full(len(v), ch["shade"]),
            "index": index,
            "bones": None if ch["bones"] is None else ch["bones"][src],
            "apart": ch["apart"][src],
            "during": ch["during"],
        }

    def write(self, path):
        """One GLB, one mesh per node. Glass is kept apart as "<node>-glass", and windows as "<node>-pane"."""
        glb, meshes, nodes = Glb(), [], []
        ids, total = {}, 0
        for name in self.order:
            node = self.nodes[name]
            for apart in ("", "glass", "pane"):
                chunks = [c for c in node["out"] if {FLAG["glass"]: "glass", FLAG["pane"]: "pane"}.get(c["flag"], "") == apart]
                if not chunks:
                    if apart:
                        continue
                    ids[name] = len(nodes)
                    nodes.append(self._node(name, node))
                    continue
                v = np.concatenate([c["v"] for c in chunks]) - node["pivot"]
                n = np.concatenate([c["n"] for c in chunks])
                uv = np.concatenate([c["uv"] for c in chunks])
                colour = np.concatenate([np.column_stack([c["c"], np.clip(c["ao"], 0, 1)]) for c in chunks])
                surf = np.concatenate([np.column_stack([np.full(len(c["v"]), c["surf"] / 255), c["rough"], np.full(len(c["v"]), c["metal"]), np.full(len(c["v"]), c["flag"] / 255)]) for c in chunks])
                base, index = 0, []
                for c in chunks:
                    index.append(c["index"] + base)
                    base += len(c["v"])
                index = np.concatenate(index)
                total += len(index) // 3
                attrs = {
                    "POSITION": glb.places(v),
                    "NORMAL": None,
                    "TEXCOORD_0": glb.spots(uv),
                    "COLOR_0": glb.shares(colour),
                    "_SURF": glb.shares(surf),
                }
                if chunks[0]["bones"] is not None:
                    which, much = four(np.concatenate([c["bones"] for c in chunks]))
                    attrs["_BONE"] = glb.accessor(which, 5121, "VEC4")
                    attrs["_PART"] = glb.accessor(much, 5121, "VEC4", norm=True)
                if any(c["during"] for c in node["out"]):
                    attrs["_DURING"] = glb.accessor(np.concatenate([np.tile((*(c["during"] or (0, 0, 255)), 0), (len(c["v"]), 1)) for c in chunks]).astype(np.uint8), 5121, "VEC4")
                attrs["NORMAL"] = glb.directions(n)
                ind = glb.order(index, len(v))
                meshes.append({"name": name, "primitives": [{"attributes": attrs, "indices": ind}]})
                if apart:
                    nodes.append({"name": f"{name}-{apart}", "mesh": len(meshes) - 1})
                    nodes[ids[name]].setdefault("children", []).append(len(nodes) - 1)
                else:
                    ids[name] = len(nodes)
                    nodes.append({**self._node(name, node), "mesh": len(meshes) - 1})
        roots = []
        for name in self.order:
            parent = self.nodes[name]["parent"]
            if parent:
                nodes[ids[parent]].setdefault("children", []).append(ids[name])
            else:
                roots.append(ids[name])
        glb.save(path, nodes, meshes, roots)
        return total

    def _node(self, name, node):
        p = node["pivot"]
        if node["parent"]:
            p = p - self.nodes[node["parent"]]["pivot"]
        extras = {**node.get("extras", {}), **({"lamp": node["lamp"]} if "lamp" in node else {})}
        return {"name": name, "translation": [round(float(x), 5) for x in p], **({"extras": extras} if extras else {})}


def lid_of(prof):
    """Up to which point a line that begins in the middle stays flatter than steep. 0 if it does not begin there."""
    i = 0
    if prof[0, 0] < 1e-6:
        while i + 1 < len(prof) and prof[i + 1, 0] - prof[i, 0] > abs(prof[i + 1, 1] - prof[i, 1]):
            i += 1
    return i


def four(bones):
    """The four bones that move each corner most, and their shares, which add up to 255."""
    which = np.argsort(-bones, 1, kind="stable")[:, :4]
    much = np.take_along_axis(bones, which, 1)
    much = much / np.maximum(much.sum(1, keepdims=True), 1e-9)
    n = np.floor(much * 255).astype(int)
    # What was lost by rounding goes to the strongest.
    n[:, 0] += 255 - n.sum(1)
    which[n == 0] = 0
    return which.astype(np.uint8), n.astype(np.uint8)


def pchip(x, y, q):
    """A smooth curve through points that never overshoots them."""
    x, y, q = np.asarray(x, float), np.asarray(y, float), np.asarray(q, float)
    h, d = np.diff(x), np.diff(y) / np.diff(x)
    m = np.zeros(len(x))
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(x) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    i = np.clip(np.searchsorted(x, q) - 1, 0, len(x) - 2)
    t = np.clip((q - x[i]) / h[i], 0, 1)
    return (1 + 2 * t) * (1 - t) ** 2 * y[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1]
