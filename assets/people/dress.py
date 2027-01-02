"""What clothes are finished with. Cloth that has been draped becomes a piece with hems that have a thickness, and
bands, belts, pockets, buttons and collars are laid onto it as it hangs.

All of it is in the axes of the body, in the pose in which people stand about (body.STANDS).
"""

import math
from dataclasses import dataclass

import numpy as np

import field as F
from body import BONE, BONES, STANDS, only, smooth, strongest, swinging, turn
from parts import noise3
from solid import CLOTH, METAL, hexc


def unit(a):
    a = np.asarray(a, np.float64)
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


@dataclass
class Piece:
    """Part of somebody: corners, triangles, a colour, a normal and the share of every bone for each corner."""

    v: np.ndarray
    f: np.ndarray
    c: np.ndarray
    n: np.ndarray
    w: np.ndarray
    surf: int = CLOTH
    rough: float = 0.85
    metal: float = 0.0
    flag: str = "none"
    # Metres along the cloth. Without it, it is laid out from `rest`: where the corners were in the cut.
    uv: np.ndarray | None = None
    rest: np.ndarray | None = None
    # How many of its triangles are left at middle distance, and from afar.
    mid: float = 0.25
    far: float = 0.05
    # A number, or a function of places.
    least: float = 0.0
    name: str = ""
    # How much finer its weave is than the surface has it.
    fine: float = 1.0


def rigid(part, bone, surf, rough, **k):
    """A piece that hangs on one bone, from (corners, triangles, colours, normals[, uv])."""
    v, f, c, n, *uv = part
    return Piece(np.asarray(v, np.float64), np.asarray(f), np.asarray(c), np.asarray(n), only(bone, len(v)), surf, rough, uv=uv[0] if uv else None, **k)


def joined(pieces):
    """Small things of one kind as one piece."""
    first = pieces[0]
    at, f = 0, []
    for p in pieces:
        f.append(p.f + at)
        at += len(p.v)
    cat = lambda k: None if any(getattr(p, k) is None for p in pieces) else np.concatenate([getattr(p, k) for p in pieces])
    return Piece(cat("v"), np.concatenate(f), cat("c"), cat("n"), cat("w"), first.surf, first.rough, first.metal, first.flag, cat("uv"), cat("rest"), first.mid, first.far, first.least, first.name, first.fine)


# ---- meshes


def normals(v, f):
    """Smooth normals of a mesh of triangles."""
    n = np.zeros_like(v)
    face = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3):
        np.add.at(n, f[:, i], face)
    return unit(n)


def neighbours(f, n):
    """The mean of what a number is at the corners next to each corner."""
    e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
    many = np.maximum(np.bincount(e.ravel(), minlength=n), 1)

    def mean(x):
        x = np.asarray(x, np.float64)
        flat = x.reshape(n, -1)
        out = np.stack([np.bincount(e[:, 0], flat[e[:, 1], i], n) + np.bincount(e[:, 1], flat[e[:, 0], i], n) for i in range(flat.shape[1])], 1)
        return (out / many[:, None]).reshape(x.shape)

    return mean


def rim_of(f, n, whose=False):
    """The open edges of a mesh of triangles, each with the cloth on its left: (from, to). And the triangles they are of,
    if one wants to know."""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    key = np.sort(e, 1)
    _, first, many = np.unique(key[:, 0] * n + key[:, 1], return_index=True, return_counts=True)
    first = first[many == 1]
    return (e[first], first % len(f)) if whose else e[first]


def sleeve_ends(v, w, at):
    """Those of the corners `at` on a rim that are the end of the left sleeve, and those of the right one."""
    arm = w[at][:, ARMS].sum(1) > 0.5
    for s in (-1, 1):
        k = at[arm & (v[at, 0] * s > 0)]
        if len(k) > 5:
            yield k


def evened(v, e, rounds):
    """Takes small wrinkles out of lines of corners that are joined by edges, without making loops of them smaller."""
    v, many = v.copy(), np.bincount(e.ravel(), minlength=len(v))
    ok = many == 2
    for i in range(rounds * 2):
        mid = np.zeros_like(v)
        np.add.at(mid, e[:, 0], v[e[:, 1]])
        np.add.at(mid, e[:, 1], v[e[:, 0]])
        # Every step back is a little longer than the step forward. Only what is narrow does not come back with it.
        v[ok] += (mid[ok] / 2 - v[ok]) * (0.5 if i % 2 == 0 else -0.53)
    return v


ARMS = [BONE[j] for j in ("arm-l", "arm-r", "fore-l", "fore-r")]


class Surface:
    """Something to lay things on, with what is known at its corners."""

    def __init__(self, v, f, n, w, rest=None):
        from mathutils.bvhtree import BVHTree

        self.v, self.f, self.n, self.w, self.rest = v, f, n, w, rest
        self.tree = BVHTree.FromPolygons(v.tolist(), f.tolist())
        self.body = None

    @staticmethod
    def of(*pieces):
        at, f = 0, []
        for p in pieces:
            f.append(p.f + at)
            at += len(p.v)
        return Surface(np.concatenate([p.v for p in pieces]), np.concatenate(f), np.concatenate([p.n for p in pieces]), np.concatenate([p.w for p in pieces]))

    def trunk(self):
        """The same without its sleeves, or itself if it has none."""
        if self.body is None:
            arms = self.w[:, ARMS].sum(1)[self.f].mean(1) > 0.5
            self.body = Surface(self.v, self.f[~arms], self.n, self.w, self.rest) if arms.any() and not arms.all() else self
        return self.body

    def shares(self, t, p):
        """How near each of these places, on these triangles, is to the three corners."""
        a, b, c = (self.v[self.f[t, i]] for i in range(3))
        ab, ac, ap = b - a, c - a, p - a
        d00, d01, d11 = (ab * ab).sum(1), (ab * ac).sum(1), (ac * ac).sum(1)
        d20, d21 = (ap * ab).sum(1), (ap * ac).sum(1)
        k = np.maximum(d00 * d11 - d01 * d01, 1e-18)
        y, z = (d11 * d20 - d01 * d21) / k, (d00 * d21 - d01 * d20) / k
        s = np.clip(np.stack([1 - y - z, y, z], 1), 0, 1)
        return s / s.sum(1, keepdims=True)

    def value(self, a, t, s):
        return sum(np.asarray(a)[self.f[t, i]] * s[:, i : i + 1] for i in range(3))

    def nearest(self, p):
        """(triangle, place) next to each of these places."""
        t, q = np.zeros(len(p), int), np.zeros((len(p), 3))
        for i, x in enumerate(np.asarray(p, np.float64).tolist()):
            hit = self.tree.find_nearest(x)
            t[i], q[i] = hit[2], hit[0]
        return t, q

    def cast(self, o, d, far=1.0):
        """(did it hit, triangle, place) for rays."""
        ok, t, q = np.zeros(len(o), bool), np.zeros(len(o), int), np.zeros((len(o), 3))
        for i, (a, b) in enumerate(zip(np.asarray(o, np.float64).tolist(), unit(d).tolist())):
            hit = self.tree.ray_cast(a, b, far)
            if hit[0] is not None:
                ok[i], t[i], q[i] = True, hit[2], hit[0]
        return ok, t, q


def onto(surface, o, d, stiff=0, far=1.0):
    """Lays a net of places (rows, columns, 3) along `d` onto something. A stiff one does not go into every fold.
    Gives where it lies, which way it looks there, and the bones."""
    shape = o.shape
    o = o.reshape(-1, 3)
    d = unit(np.broadcast_to(d, shape).reshape(-1, 3))
    ok, t, q = surface.cast(o, d, far)
    if not ok.all():
        # Beside the edge: the nearest place there is.
        t2, q2 = surface.nearest(o[~ok] + d[~ok] * 0.3)
        t[~ok], q[~ok] = t2, q2
    s = surface.shares(t, q)
    n, w = unit(surface.value(surface.n, t, s)), surface.value(surface.w, t, s)
    deep = ((q - o) * d).sum(1).reshape(shape[:2])
    for _ in range(stiff):
        a = np.pad(deep, ((0, 0), (1, 1)), mode="edge")
        deep = np.minimum(deep, (a[:, :-2] + a[:, 2:]) / 2)
    q = np.where(ok[:, None], o + d * deep.reshape(-1, 1), q)
    return q.reshape(shape), n.reshape(shape), strongest(w).reshape(*shape[:2], -1)


def net(p, n, w, c, wide, long, ring=False, twist=False, **k):
    """A piece from a net of places (rows, columns, 3). `wide` and `long` are metres along the rows and columns."""
    r, m = p.shape[:2]
    f = np.array([(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(r - 1) for j in range(m if ring else m - 1)])
    v, n = p.reshape(-1, 3), unit(n.reshape(-1, 3))
    # Whichever way round it was given, it looks to where its normals look.
    a, b, e = (v[f[:, i]] for i in range(3))
    if ((np.cross(b - a, e - a) * n[f].mean(1)).sum(1) > 0).mean() < 0.5:
        f = f[:, ::-1]
    f = F.triangles(f)
    c = np.broadcast_to(np.asarray(c, np.float64), (*p.shape[:2], 3)).reshape(-1, 3)
    uv = np.stack([np.broadcast_to(np.reshape(long, (1, m)), (r, m)), np.broadcast_to(np.reshape(wide, (r, 1)), (r, m))], -1).reshape(-1, 2)
    return Piece(v, f, np.clip(c, 0, 1), n, w.reshape(-1, len(BONES)), uv=uv, **k)


# ---- cloth


def sewn(cut, tris, colour, surf=CLOTH, rough=0.88, fade=0.10, dirt=0.0, folds=1.0, seed=0, swings=False, keep=None, name="", **k):
    """A draped garment as a piece whose edges have no thickness yet, and the surface to lay other things on.

    folds   how much darker cloth is in its folds and lighter on their backs
    fade    how much sun and washing have taken from the shoulders, knees and elbows
    """
    f = F.triangles(cut.q)
    v = cut.at
    mean = neighbours(f, len(v))
    rims = F.rims(cut.q, len(v))
    # The solver leaves a little unrest from corner to corner.
    v = np.where(rims[:, None], v, v + (mean(v) - v) * 0.35)
    # And an edge with a hem or a band on it does not follow every wrinkle.
    e = rim_of(f, len(v))
    v = evened(v, e, 8)
    w = strongest(cut.w)
    # A cuff is stiffer than what is above it: it is a ring round the arm, and looks away from it.
    cuffs = list(sleeve_ends(v, w, np.unique(e)))
    for at in cuffs:
        v = evened(v, e[np.isin(e, at).all(1)], 40)
    n = normals(v, f)
    for at in cuffs:
        off = v[at] - v[at].mean(0)
        across = np.linalg.svd(off, full_matrices=False)[2][2]
        n[at] = unit(unit(off - np.outer(off @ across, across)) + n[at] * 0.4)
    if swings:
        w = swinging(v, w)
    deep = ((mean(v) - v) * n).sum(1) / 0.0022
    for _ in range(2):
        deep = deep * 0.5 + mean(deep) * 0.5
    surface = Surface(v, f, n, w, cut.v)
    base = hexc(colour) if isinstance(colour, str) else colour
    grey = noise3(cut.v * 7, seed) * 0.6 + noise3(cut.v * 23, seed + 1) * 0.4
    light = 1 + 0.10 * (grey - 0.5) + fade * (smooth(0.25, 0.95, n[:, 1]) + 0.6 * np.exp(-(((v[:, 1] - 0.52) / 0.07) ** 2)) * smooth(0.02, -0.05, v[:, 2]))
    light = light * (1 - folds * (0.26 * np.clip(deep, 0, 1) - 0.09 * np.clip(-deep, 0, 1)))
    c = np.clip(np.broadcast_to(base, (len(v), 3)) * light[:, None], 0, 1)
    if dirt > 0:
        a = dirt * smooth(0.36, 0.05, v[:, 1] + 0.22 * (noise3(cut.v * 11, seed + 2) - 0.5))
        c = c * (1 - a[:, None]) + hexc("#7d6a50") * a[:, None]
    # Edges keep their corners, or they fray.
    v2, f2 = F.thin(v, cut.q, tris, np.maximum(rims * 1.0, 0 if keep is None else keep(v)))
    t, q = surface.nearest(v2)
    s = surface.shares(t, q)
    look = lambda a: surface.value(a, t, s)
    return Piece(v2, f2, look(c), unit(look(n)), strongest(look(w)), surf, rough, rest=look(cut.v), name=name, **k), surface


def edges(p):
    """For every corner on the rim of a piece: which one it is, the next one, and which way the cloth is from there."""
    e, whose = rim_of(p.f, len(p.v), True)
    at = np.unique(e)
    x, y, z = (p.v[p.f[whose, i]] for i in range(3))
    left = np.cross(unit(np.cross(y - x, z - x)), p.v[e[:, 1]] - p.v[e[:, 0]])
    into = np.zeros_like(p.v)
    for i in range(2):
        np.add.at(into, e[:, i], left)
    # Triangles at an edge are long and thin and look anywhere. The ones beside them know better.
    for _ in range(3):
        mean = np.zeros_like(p.v)
        np.add.at(mean, e[:, 0], into[e[:, 1]])
        np.add.at(mean, e[:, 1], into[e[:, 0]])
        into = into * 0.5 + mean * 0.25
    into = unit(into)
    # A sleeve ends straight across the arm.
    for k in sleeve_ends(p.v, p.w, at):
        into[k] = unit(unit(into[k].mean(0)) + into[k] * 0.2)
    return e, at, into


def trim(p, profile, colour, which=None, on=None, even=0, shape=None, **k):
    """A band along the rim of a piece. `profile` lists (metres into the cloth, metres off it, shade); `which` says for
    each corner of the piece, or for places, whether it has one, and `on` is the surface it follows. `even` takes that
    many rounds of wrinkles out of its line, and `shape` may change the finished net (rows, corners, 3) and its colours."""
    e, at, into = edges(p)
    if which is not None:
        good = which(p.v) if callable(which) else which
        e = e[good[e].all(1)]
        at = np.unique(e)
    if len(e) == 0:
        return None
    new = np.full(len(p.v), -1)
    new[at] = np.arange(len(at))
    base, n, t = p.v[at], p.n[at], into[at]
    a, b = new[e[:, 0]], new[e[:, 1]]
    if even:
        base, n, t = (evened(x, np.stack([a, b], 1), even) for x in (base, n, t))
        n, t = unit(n), unit(t - n * (t * n).sum(1, keepdims=True))
    c = hexc(colour) if isinstance(colour, str) else colour
    vs, ns, cs, vv = [], [], [], [0.0]
    for i, (a, up, shade) in enumerate(profile):
        q = base + t * a
        m = n
        if on is not None and a > 0.006:
            tri, q2 = on.nearest(q)
            m = unit(on.value(on.n, tri, on.shares(tri, q2)))
            # A band that has been evened out lies on the highest folds, and does not follow every one.
            q = q2 if not even else q + m * np.maximum(((q2 - q) * m).sum(1, keepdims=True), 0)
        vs.append(q + m * up)
        cs.append(np.tile(c * shade, (len(at), 1)))
        if i:
            vv.append(vv[-1] + math.hypot(a - profile[i - 1][0], up - profile[i - 1][1]))
    vs = np.array(vs)
    # Normals of the band itself: across the profile.
    for i in range(len(profile)):
        a, b = profile[max(i - 1, 0)], profile[min(i + 1, len(profile) - 1)]
        da, du = b[0] - a[0], b[1] - a[1]
        ns.append(unit(t * -du + n * da))
    if shape is not None:
        # Lumps, given as 0 to 1 for every corner of the net: out by some millimetres, and lighter there.
        lump = shape(vs) - 0.5
        off = np.array([max(up, 0) for _, up, _ in profile])[:, None] * lump
        vs = vs + np.array(ns) * off[..., None] * 0.9
        cs = [x * (1 + 0.5 * lump[i][:, None]) for i, x in enumerate(cs)]
    m, r = len(at), len(profile)
    f = np.array([(i * m + new[x], i * m + new[y], (i + 1) * m + new[y], (i + 1) * m + new[x]) for i in range(r - 1) for x, y in e])
    v, nn = vs.reshape(-1, 3), np.concatenate(ns)
    x, y, z = (v[f[:, i]] for i in range(3))
    away = (np.cross(y - x, z - x) * nn[f].mean(1)).sum(1) > 0
    f = np.where(away[:, None], f, f[:, ::-1])
    long = _along(p.v, e, at, new)
    uv = np.stack([np.tile(long, r), np.repeat(vv, m)], 1)
    k.setdefault("surf", p.surf)
    k.setdefault("rough", p.rough)
    return Piece(v, F.triangles(f), np.clip(np.concatenate(cs), 0, 1), nn, np.tile(p.w[at], (r, 1)), uv=uv, **k)


def _along(v, e, at, new):
    """Metres along a rim, from anywhere on it."""
    go = {}
    for a, b in e:
        go.setdefault(int(a), []).append(int(b))
    out = np.zeros(len(at))
    left = set(int(a) for a in e[:, 0])
    ends = set(int(a) for a in e[:, 0]) - set(int(b) for b in e[:, 1])
    while left:
        a = ends.pop() if ends else next(iter(left))
        d = 0.0
        while a in left:
            left.discard(a)
            out[new[a]] = d
            b = go[a][0]
            d += float(np.linalg.norm(v[b] - v[a]))
            a = b
        if out[new[a]] == 0:
            out[new[a]] = d
    return out


def hemmed(p, on, hem=0.007, thick=0.0026, inside=0.5, lining=None, which=None):
    """Cloth is not paper: its edge has a thickness, and one sees a little of its inside."""
    c = p.c.mean(0) if lining is None else hexc(lining) if isinstance(lining, str) else lining
    t = trim(p, ((0, 0, 1.0), (-0.0010, -thick * 0.5, 0.96), (0, -thick, inside), (hem, -thick - 0.001, inside * 0.6)), c, which, on=on, mid=0.0, far=0.0)
    if t is None:
        return p
    # The first row is the edge of the cloth itself and has its colour.
    e, at, _ = edges(p)
    if which is not None:
        good = which(p.v)
        at = np.unique(e[good[e].all(1)])
    t.c[: len(at)] = p.c[at]
    parts, rest = [Piece(p.v, p.f, p.c, p.n, p.w), Piece(t.v, t.f, t.c, t.n, t.w)], [p.rest, None if p.rest is None else np.tile(p.rest[at], (4, 1))]
    for ring, dark in filled(p, c * 0.22):
        parts.append(dark)
        rest.append(None if p.rest is None else p.rest[ring])
    q = joined(parts)
    rest = None if p.rest is None else np.concatenate(rest)
    return Piece(q.v, q.f, q.c, q.n, q.w, p.surf, p.rough, p.metal, p.flag, None, rest, p.mid, p.far, p.least, p.name, p.fine)


def filled(p, colour, deep=0.028):
    """Closes the end of each sleeve a little way in. Otherwise one looks through it, past the arm. Gives which corners of
    the garment it goes with, and the piece."""
    e, _, into = edges(p)
    arm = on_arms(p)
    for s in (-1, 1):
        k = e[arm[e].all(1) & (p.v[e[:, 0], 0] * s > 0)]
        at = np.unique(k)
        m = len(at)
        if m < 6:
            continue
        new = np.full(len(p.v), -1)
        new[at] = np.arange(m)
        way = unit(into[at].mean(0))
        rows = [p.v[at] - p.n[at] * 0.0036 + into[at] * a for a in (0.005, deep)]
        v = np.concatenate([*rows, (rows[1].mean(0) + way * 0.006)[None]])
        n = np.concatenate([-p.n[at], unit(-p.n[at] - way), -way[None]])
        a, b = new[k[:, 0]], new[k[:, 1]]
        f = np.concatenate([np.stack([a, b, b + m], 1), np.stack([a, b + m, a + m], 1), np.stack([a + m, b + m, np.full(len(a), 2 * m)], 1)])
        x, y, z = (v[f[:, i]] for i in range(3))
        away = (np.cross(y - x, z - x) * n[f].mean(1)).sum(1) > 0
        f = np.where(away[:, None], f, f[:, ::-1])
        c = np.tile(colour, (2 * m + 1, 1)) * np.repeat([1.6, 0.8, 0.5], [m, m, 1])[:, None]
        w = np.concatenate([p.w[at], p.w[at], p.w[at].mean(0)[None]])
        yield np.concatenate([at, at, at[:1]]), Piece(v, f, c, n, strongest(w))


# ---- laid out flat, for its weave


def charted(b, v, f, rest, w):
    """Texture positions for a garment, from how it was cut: sleeves along the arm, legs along the leg, and the rest
    round the trunk. Corners on a seam are there twice. Gives (which corner each came from, triangles, uv)."""
    from body import HELD_OUT

    arm = w[:, [BONE[j] for j in ("arm-l", "arm-r", "fore-l", "fore-r")]].sum(1)
    leg = w[:, [BONE[j] for j in ("leg-l", "leg-r", "shin-l", "shin-r")]].sum(1)
    s = b.along_arm(rest.astype(np.float32), HELD_OUT)
    side = (rest[:, 0] > 0) * 1
    kinds = np.zeros(len(f), int)
    kinds[leg[f].mean(1) > 0.5] = 1
    kinds[arm[f].mean(1) > 0.5] = 2
    side_of = side[f].sum(1) >= 2
    ang = np.stack([np.arctan2(rest[:, 0], -rest[:, 2]), np.arctan2(np.abs(rest[:, 0]) - 0.10, -rest[:, 2]), np.arctan2(s[:, 0], -s[:, 2])])
    r = np.array((0.16, 0.085, 0.060))
    high = np.stack([rest[:, 1], rest[:, 1], s[:, 1]])
    a = np.stack([ang[kinds, f[:, i]] for i in range(3)], 1)
    # Round the back: all three corners on the side of the first.
    a = a[:, :1] + (a - a[:, :1] + math.pi) % (2 * math.pi) - math.pi
    u = a * r[kinds][:, None] + kinds[:, None] * 0.37 + side_of[:, None] * 0.21
    h = np.stack([high[kinds, f[:, i]] for i in range(3)], 1)
    key = np.stack([f.ravel(), np.repeat(kinds * 2 + side_of, 3), np.round(u.ravel() * 200).astype(int)], 1)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    back = back.reshape(-1)
    return f.ravel()[first], back.reshape(-1, 3), np.stack([u.ravel(), h.ravel()], 1)[first]


def boxed(v, f):
    """Texture positions for something small and round: laid flat from the side each triangle looks to."""
    n = np.abs(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]))
    axis = np.argmax(n, 1)
    pick = np.array(((2, 1), (0, 2), (0, 1)))[axis]
    key = np.stack([f.ravel(), np.repeat(axis, 3)], 1)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    src = f.ravel()[first]
    ax = np.repeat(pick, 3, axis=0)[first]
    return src, back.reshape(-1).reshape(-1, 3), np.stack([v[src, ax[:, 0]], v[src, ax[:, 1]]], 1)


# ---- things that are laid on

FLAT = ((-0.5, -0.7), (-0.47, 1.0), (0.0, 1.0), (0.47, 1.0), (0.5, -0.7))


def strap(surface, way, aim, wide, colour, lift=0.0035, stiff=2, ring=False, profile=FLAT, vary=0.08, seed=0, **k):
    """A band along a line of places outside the body, `aim`ed at it."""
    way = np.asarray(way, np.float64)
    m = len(way)
    aim = unit(np.broadcast_to(np.asarray(aim, np.float64), way.shape))
    t = np.roll(way, -1, 0) - np.roll(way, 1, 0) if ring else np.gradient(way, axis=0)
    side = unit(np.cross(unit(t), aim))
    rows = np.stack([way + side * (a * wide) for a, _ in profile])
    q, n, w = onto(surface, rows, aim[None], 0)
    # It is as stiff across as it is long: all rows lie as far out as the furthest.
    deep = ((q - rows) * aim[None]).sum(-1)
    mid = deep.min(0)
    for _ in range(stiff):
        a = np.pad(mid, 1, mode="wrap" if ring else "edge")
        mid = np.minimum(mid, (a[:-2] + a[2:]) / 2)
    if not ring:
        # Where there is nothing under it any more, as above a neckline, it goes on the way it went.
        step = 0.7 * np.linalg.norm(np.diff(way, axis=0), axis=1)
        for i in range(1, m):
            mid[i] = min(mid[i], mid[i - 1] + step[i - 1])
        for i in range(m - 2, -1, -1):
            mid[i] = min(mid[i], mid[i + 1] + step[i])
    fell = deep - mid[None] > 0.03
    deep = np.minimum(deep, mid[None] + 0.004)
    q = rows + aim[None] * deep[..., None]
    if fell.any():
        # Whatever was aimed past the neck and found something far below still goes with what it lies on.
        t, near = surface.nearest(q[fell])
        w[fell] = strongest(surface.value(surface.w, t, surface.shares(t, near)))
    up = np.array([b for _, b in profile])[:, None, None] * lift
    q = q - aim[None] * up
    slope = np.gradient(np.array([b for _, b in profile])) / np.gradient(np.array([a for a, _ in profile]) * wide) * lift
    nn = unit(-aim[None] * 1.0 - side[None] * slope[:, None, None])
    c = hexc(colour) if isinstance(colour, str) else colour
    grey = 1 + vary * (noise3(q.reshape(-1, 3) * 40, seed) * 2 - 1).reshape(q.shape[:2])
    edge = np.array([0.80, 1.10, 1.0, 1.10, 0.80])[:, None] if len(profile) == 5 else 1.0
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q[len(profile) // 2], axis=0), axis=1))])
    return net(q, nn, w, c[None, None] * (grey * edge)[..., None], np.array([a for a, _ in profile]) * wide, long, ring, **k)


def over(surface, front, back, low, colour, wide=0.036, lift=0.0035, high=1.30, **k):
    """A strap over one shoulder. `front` and `back` are how far from the middle it begins and ends, `low` how high."""
    t = np.linspace(0, math.pi, 16)
    up, down = np.linspace(low[0], high, 9)[:-1], np.linspace(high, low[1], 9)[1:]
    y = np.concatenate([up, high + 0.5 * np.sin(t), down])
    out = np.concatenate([np.tile((0, 0, -1.0), (len(up), 1)), np.stack([0 * t, np.sin(t), -np.cos(t)], 1), np.tile((0, 0, 1.0), (len(down), 1))])
    x = front + (back - front) * smooth(0.25, 0.95, np.linspace(0, 1, len(y)))
    return strap(surface, np.stack([x, y, 0.012 + 0.5 * out[:, 2]], 1), -out, wide, colour, lift, **k)


def sling(surface, high, low, colour, wide=0.034, lift=0.0040, **k):
    """A strap over one shoulder and past the other hip, all the way round. Give it a surface without sleeves."""
    a, b = np.asarray(high, np.float64), np.asarray(low, np.float64)
    e, r = unit(a - b), np.linalg.norm(a - b) / 2
    t = np.linspace(0, 2 * math.pi, 56, endpoint=False)
    out = np.outer(np.cos(t), e) + np.outer(np.sin(t), (0, 0, 1.0))
    return strap(surface, (a + b) / 2 + np.outer(np.cos(t), e) * r * 0.8 + out * 0.5, -out, wide, colour, lift, stiff=5, ring=True, **k)


def round_arm(b, sleeves, side, down, colour, wide, lift=0.003, **k):
    """A band round a sleeve, so many metres below the shoulder."""
    s = 1 if side == "r" else -1
    r = turn("z", s * STANDS["out"])
    t = np.linspace(0, 2 * math.pi, 26, endpoint=False)
    out = np.outer(np.cos(t), r @ (1, 0, 0)) + np.outer(np.sin(t), (0, 0, 1.0))
    mid = np.array(b.joints[f"arm-{side}"]) + r @ (s * 0.004, -down, 0)
    return strap(sleeves, mid + out * 0.25, -out, wide, colour, lift, stiff=2, ring=True, **k)


def on_arms(p, share=0.5):
    """Which corners are on a sleeve: those that follow the arm by more than such a share."""
    return p.w[:, [BONE[j] for j in ("arm-l", "arm-r", "fore-l", "fore-r")]].sum(1) > share


def split(s, share=0.5):
    """A surface without its sleeves, for straps that run under the arms, and the sleeves alone."""
    a = on_arms(s, share)
    return tuple(Surface(s.v, s.f[good[s.f].all(1)], s.n, s.w, s.rest) for good in (~a, a))


def cuffs(p):
    return on_arms(p)


def lower(p, y=1.10):
    """The edge of a jacket below, without that of its sleeves."""
    return ~on_arms(p) & (p.v[:, 1] < y)


# Along the body and up, and which way it looks, for things on each side of it.
SIDES = {"front": ((1, 0, 0), (0, 0, -1)), "back": ((1, 0, 0), (0, 0, 1)), "left": ((0, 0, 1), (-1, 0, 0)), "right": ((0, 0, 1), (1, 0, 0))}


def clip(surface, x, y, back=False, wide=0.030, high=0.026, colour="#77756c"):
    """What holds a strap at its end."""
    return patch(surface, (x, y), (wide, high), colour, "back" if back else "front", 0.0095, 2, 2, round_=0.12, seed=3, surf=METAL, rough=0.45, metal=0.7, mid=0.0, far=0.0, name="clip")


def patch(surface, at, size, colour, side="front", lift=0.004, across=5, down=5, slant=0.0, round_=0.16, bulge=0.0, seed=0, stiff=0, **k):
    """A pocket, a flap or a badge: something flat of so many metres, laid on from one side. `at` is how far along that
    side and how high."""
    x, y = at
    wide, high = size
    # Its last two rows and columns make the edge.
    grow = lambda m: np.concatenate([[-0.5], np.linspace(-0.47, 0.47, m), [0.5]])
    a, b = np.meshgrid(grow(across), grow(down))
    # Round corners.
    k2 = np.maximum(np.abs(a) + np.abs(b) - (1 - round_), 0) * 0.5
    a, b = a - np.sign(a) * k2, b - np.sign(b) * k2
    px, py = x + a * wide + b * slant * high, y + b * high
    e, face = (np.array(v, np.float64) for v in SIDES[side])
    o = px[..., None] * e + py[..., None] * np.array((0, 1.0, 0)) + face * 0.6
    q, n, w = onto(surface, o, -face, far=0.62)
    if w[:, :, ARMS].sum(2).mean() < 0.5:
        # A hand that hangs beside a pocket has nothing to do with it: half of it would go along when they reach up.
        q, n, w = onto(surface.trunk(), o, -face, far=0.62)
    if stiff:
        # It hangs over what is under it, and does not go into every fold.
        deep = ((q - o) * -face).sum(-1)
        for _ in range(stiff):
            p = np.pad(deep, 1, mode="edge")
            deep = np.minimum(deep, np.minimum((p[1:-1, :-2] + p[1:-1, 2:]) / 2, (p[:-2, 1:-1] + p[2:, 1:-1]) / 2))
        q = o - face * deep[..., None]
        n = unit(np.cross(np.gradient(q, axis=1), np.gradient(q, axis=0)))
        n = n * np.sign((n * face).sum(-1, keepdims=True))
    edge = np.maximum(np.abs(a), np.abs(b)) > 0.485
    up = np.where(edge, 0.0004, lift + bulge * (1 - 4 * a * a) * (1 - 4 * b * b))
    q = q + n * up[..., None]
    out = (np.sign(a) * (np.abs(a) > 0.485))[..., None] * e + (np.sign(b) * (np.abs(b) > 0.485))[..., None] * np.array((0, 1.0, 0))
    nn = unit(n + out * 1.2)
    c = hexc(colour) if isinstance(colour, str) else colour
    grey = 1 + 0.10 * (noise3(q.reshape(-1, 3) * 36, seed) * 2 - 1).reshape(a.shape)
    grey = grey * np.where(edge, 0.72, np.where(np.maximum(np.abs(a), np.abs(b)) > 0.45, 1.10, 1.0))
    return net(q, nn, w, c[None, None] * grey[..., None], b[:, 0] * high, a[0] * wide, **k)


def disc(at, n, r, colour, w, high=0.003, sides=8, holes=True, **k):
    """A button."""
    n = unit(n)
    e = unit(np.cross((0, 1, 0) if abs(n[1]) < 0.9 else (1, 0, 0), n))
    u = np.cross(n, e)
    t = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    ring = np.cos(t)[:, None] * e + np.sin(t)[:, None] * u
    c = hexc(colour) if isinstance(colour, str) else colour
    v = [at + ring * r, at + ring * r + n * high * 0.7, at + ring * r * 0.80 + n * high, at + ring * r * 0.45 + n * high * 0.55, (at + n * high * 0.55)[None]]
    nn = [ring, unit(ring + n * 0.7), unit(n + ring * 0.2), unit(n - ring * 0.5), n[None]]
    shade = [0.55, 1.05, 1.1, 0.75, 0.45 if holes else 0.9]
    rows = len(v) - 1
    f = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(rows - 1) for j in range(sides)]
    f = F.triangles(np.array(f))
    last = rows * sides
    f = np.concatenate([f, [((rows - 1) * sides + j, (rows - 1) * sides + (j + 1) % sides, last) for j in range(sides)]])
    cols = np.concatenate([np.tile(c * s, (len(x), 1)) for x, s in zip(v, shade)])
    v = np.concatenate(v)
    k = {"mid": 0.0, "far": 0.0, "rough": 0.45, **k}
    return Piece(v, f, np.clip(cols, 0, 1), np.concatenate(nn), np.tile(w, (len(v), 1)), uv=np.zeros((len(v), 2)), **k)


def buttons(surface, places, r, colour, front=True, **k):
    """Buttons at (x, height) on the front."""
    s = -1 if front else 1
    o = np.array([[(x, y, s * 0.6) for x, y in places]])
    q, n, w = onto(surface, o, np.array((0, 0, -s)))
    return joined([disc(q[0, i] + n[0, i] * 0.001, n[0, i], r, colour, w[0, i], **k) for i in range(len(places))])


def belt(surface, y, colour, wide=0.038, tilt=0.0, lift=0.004, middle=0.004, **k):
    """Round the waist, seen from the middle of the body."""
    t = np.linspace(0, 2 * math.pi, 40, endpoint=False)
    aim = -np.stack([np.sin(t), np.zeros(40), -np.cos(t)], 1)
    way = np.stack([np.zeros(40), y - tilt * np.cos(t), np.full(40, middle)], 1) - aim * 0.5
    return strap(surface, way, aim, wide, colour, lift, stiff=6, ring=True, **k)


def bars(places, r, colour, w, sides=5, **k):
    """Something bent from thick wire: a buckle, a clasp."""
    import hair as R

    v, f, c, n, uv = R.rope(np.asarray(places, np.float64), r, hexc(colour), sides, 1.0)
    k = {"mid": 0.0, "far": 0.0, "metal": 1.0, "rough": 0.42, **k}
    return Piece(v, f, c, n, np.tile(w, (len(v), 1)), uv=uv, **k)


def buckle(surface, y, colour="#8d8a80", wide=0.046, high=0.044, x=0.0, lift=0.008):
    """The frame of a buckle in front, and its pin."""
    a = np.array([(-0.5, -0.5), (-0.5, 0), (-0.5, 0.5), (0, 0.5), (0.5, 0.5), (0.5, 0), (0.5, -0.5), (0, -0.5), (-0.5, -0.5)])
    o = np.stack([x + a[:, 0] * wide, y + a[:, 1] * high, np.full(len(a), -0.6)], 1)[None]
    q, n, w = onto(surface, o, np.array((0, 0, 1.0)))
    z = q[0, :, 2].min() - lift
    p = np.stack([o[0, :, 0], o[0, :, 1], np.full(len(a), z)], 1)
    pin = np.array([(x - wide * 0.5, y, z - 0.001), (x, y, z - 0.003), (x + wide * 0.52, y, z - 0.001)])
    return joined([bars(p, 0.0024, colour, w[0, 0]), bars(pin, 0.0018, colour, w[0, 0])])


# ---- sculpted things for the body


def sculpted(f, lo, hi, step, tris, colour, w, surf=CLOTH, rough=0.85, vary=0.08, seed=0, e=0.0012, shade=None, keep=None, **k):
    """A piece from a field. `w` is the name of a bone, or a function from places to bones."""
    v, q = F.mesh(f, lo, hi, step)
    v, q = F.thin(v, q, tris, None if keep is None else keep(v))
    v = F.settle(f, v, 1, e)
    n = F.slope(f, v, e)
    c = hexc(colour) if isinstance(colour, str) else colour
    c = np.broadcast_to(c, (len(v), 3)) if np.ndim(c) == 1 else c(v)
    grey = 1 + vary * (noise3(v * 26, seed) * 1.2 + noise3(v * 70, seed + 1) * 0.8 - 1)
    c = c * grey[:, None]
    if shade is not None:
        c = c * shade(v, n)[:, None]
    return Piece(v, q, np.clip(c, 0, 1), n, only(w, len(v)) if isinstance(w, str) else w(v), surf, rough, rest=v, **k)


def segment(r, s, a, b):
    """Distance from a line in the plane of a cut through a collar."""
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = np.clip(((r - ax) * dx + (s - ay) * dy) / np.maximum(dx * dx + dy * dy, 1e-9), 0, 1)
    return np.hypot(r - ax - dx * t, s - ay - dy * t)


def collar(b, R=0.070, base=1.470, slant=0.020, stand=0.032, fall=0.046, points=0.070, out=0.50, thick=0.0042, gap=0.35, spread=0.55, rough_=0.0, wob=0.0025, seed=0):
    """The field of a collar that is folded over, round the neck. Angles count from the front, 0, to the back, pi.

    R, base, slant   how far from the neck it stands, how high it begins, and how much higher that is behind
    stand, fall      how high it stands and how far it falls over, behind; `points` is the same at its two corners
    gap, spread      radians it is open at the top in front, and how much further its corners are apart
    """

    def f(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2] - 0.024
        a = np.arctan2(np.abs(x), -z * 1.06)
        r = np.hypot(x, z * 1.06)
        s = y - (base - slant * np.cos(a)) - wob * (noise3(p * 24, seed) * 2 - 1)
        r = r - wob * (noise3(p * 19, seed + 5) * 2 - 1)
        front = smooth(1.5, 0.45, a)
        up = stand * (1 - 0.35 * front)
        long = fall + (points - fall) * smooth(1.4, 0.55, a)
        lie = out + 0.25 * front
        top = (R + 0.004, up)
        end = (R + 0.004 + long * np.sin(lie) + 0.004, up - long * np.cos(lie))
        d = np.minimum(segment(r, s, (R, np.zeros_like(up)), top), segment(r, s, top, end)) - thick / 2
        # Its front edges lean apart towards the corners.
        way = np.clip((up - s) / np.maximum(long, 1e-3), -0.3, 1.4)
        cut = (gap + spread * way - a) * R * 1.1
        d = F.smax(d, cut, 0.003)
        if rough_ > 0:
            d = d - rough_ * (noise3(p * 95, seed + 2) + noise3(p * 170, seed + 3) * 0.6 - 0.8)
        return d.astype(np.float32)

    return f


def upright(b, R=0.072, base=1.468, slant=0.018, stand=0.044, thick=0.0050, gap=0.10, lean=0.10, wob=0.002, seed=0):
    """The field of a collar that stands up."""

    def f(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2] - 0.024
        a = np.arctan2(np.abs(x), -z * 1.06)
        r = np.hypot(x, z * 1.06) - wob * (noise3(p * 20, seed) * 2 - 1)
        s = y - (base - slant * np.cos(a)) - wob * (noise3(p * 24, seed + 1) * 2 - 1)
        d = segment(r, s, (R, np.zeros_like(r)), (R + lean * stand, np.full_like(r, stand))) - thick / 2
        return F.smax(d, (gap - a) * R, 0.003).astype(np.float32)

    return f


def around_neck(p, many=72):
    """The edge of a garment at the neck, as an even ring that begins in front: angles, places, which way the cloth goes
    from there, and how it looks there."""
    _, at, into = edges(p)
    into = into[at]
    good = (p.v[at, 1] > 1.36) & ~on_arms(p)[at]
    at, into = at[good], into[good]
    v, n = p.v[at], p.n[at]
    a = np.arctan2(v[:, 0], 0.022 - v[:, 2])
    t = np.linspace(-math.pi, math.pi, many, endpoint=False)
    k = np.argsort(a)
    ring = [np.stack([np.interp(t, a[k], x[k, i], period=2 * math.pi) for i in range(3)], 1) for x in (v, into, n)]
    for _ in range(5):
        ring = [x * 0.5 + (np.roll(x, 1, 0) + np.roll(x, -1, 0)) * 0.25 for x in ring]
    return t, ring[0], unit(ring[1]), unit(ring[2])


def collar_on(b, p, on, colour, stand=0.030, fall=0.0, points=0.0, gap=0.06, spread=0.35, thick=0.0040, lean=0.4, off=0.004, vary=0.08, seed=0, many=44, **k):
    """A collar sewn to the edge of a garment: it stands up round the neck, and if it has a fall, that lies on the
    shoulders.

    stand, fall   how high it stands, and how far it falls over behind; `points` is the same at its two corners
    gap, spread   radians it is open in front, and how much further its corners are apart than its top
    """
    t, base, down, n = around_neck(p)
    at = lambda x, a: np.stack([np.interp(a, t, x[:, i], period=2 * math.pi) for i in range(3)], -1)
    whole = gap <= 0
    # From one corner round the back to the other.
    a = np.linspace(0, 2 * math.pi, many, endpoint=False) if whole else np.concatenate([[gap], np.linspace(gap + 0.04, 2 * math.pi - gap - 0.04, many), [2 * math.pi - gap]])
    m = len(a)
    front = np.zeros(m) if whole else smooth(1.7, 0.35, np.minimum(a, 2 * math.pi - a))
    side = np.where(a < math.pi, 1.0, -1.0)
    # At its two ends it is closed.
    full = np.ones(m)
    if not whole:
        full[0] = full[-1] = 0.15
    B, D_ = at(base, a), unit(at(down, a))
    out = unit(B * (1, 0, 1) - (0, 0, 0.022))
    up = unit(np.array((0, 1.0, 0)) * (1 - lean) - D_ * lean)
    high = stand * (1 - 0.18 * front)
    row = lambda h, o: B + up * (high * h)[:, None] + out * (o * full if np.ndim(o) else np.full(m, o) * full)[:, None]
    rows = [row(-0.10, off - thick), row(0.35, off - thick), row(0.80, off - thick), row(0.98, off - thick * 0.7)]
    if fall <= 0:
        rows += [row(1.03, off - thick * 0.2), row(0.98, off + thick * 0.3), row(0.80, off + thick * 0.6), row(0.35, off + thick * 0.6), row(-0.12, off + thick * 0.4)]
        shade = [0.45, 0.6, 0.8, 0.95, 1.08, 1.06, 1.0, 0.98, 0.9]
    else:
        long = (fall + (points - fall) * front) - high * 0.8
        fold = off + thick * 1.6
        rows += [row(1.05, off + thick * 0.1), row(1.02, fold - thick * 0.3), row(0.90, fold)]
        shade = [0.45, 0.6, 0.8, 0.95, 1.08, 1.06, 1.02]
        top = rows[-1]
        bend = B + out * (fold + 0.0045)[None] if np.ndim(fold) else B + out * (fold + 0.0045)
        for f, lift, s in ((0.25, 1.6, 1.0), (0.5, 1.5, 0.99), (0.75, 1.4, 1.0), (0.94, 1.3, 1.08), (1.0, 1.0, 1.02), (0.985, 0.3, 0.6)):
            # Its corners are further apart than its top.
            c = a + side * spread * f * front
            foot = at(base, c) + unit(at(down, c)) * long[:, None]
            tri, q = on.nearest(foot)
            m_ = unit(on.value(on.n, tri, on.shares(tri, q)))
            foot = q + m_ * (0.0022 + thick * lift)
            g = min(f, 1.0)
            rows.append(top * ((1 - g) ** 2) + (bend + (at(base, c) - B)) * (2 * g * (1 - g)) + foot * g * g)
            shade.append(s)
    v = np.stack(rows)
    # Which way it looks, from the net itself.
    dr = np.gradient(v, axis=0)
    da = np.roll(v, -1, 1) - np.roll(v, 1, 1) if whole else np.gradient(v, axis=1)
    nn = unit(np.cross(da, dr))
    if (nn[len(rows) // 2 + 1] * out).sum() < 0:
        nn = -nn
    c = hexc(colour) if isinstance(colour, str) else colour
    grey = 1 + vary * (noise3(v.reshape(-1, 3) * 36, seed) * 2 - 1).reshape(v.shape[:2])
    col = c[None, None] * (grey * np.array(shade)[:, None])[..., None]
    w = b.weights(v.reshape(-1, 3) * (0.6, 1, 1), STANDS).reshape(*v.shape[:2], -1)
    wide = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(v[:, m // 2], axis=0), axis=1))])
    return net(v, nn, w, col, wide, a * 0.085, ring=whole, **{"mid": 0.25, "far": 0.05, "name": "collar", **k})


def wound(turns, r=0.030, seed=0, flat=0.75):
    """The field of a muffler: rolls round the neck, each (radius, height behind, slant, thickness), and an end that
    hangs down in front."""

    def f(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2] - 0.024
        a = np.arctan2(x, -z)
        rr = np.hypot(x, z * 1.05)
        d = None
        for i, (R, high, slant, thick) in enumerate(turns):
            s = y - (high - slant * np.cos(a + 0.5 * i)) - 0.006 * np.sin(a * 2 + i)
            q = np.hypot((rr - R) / flat, s)
            b = np.arctan2(s, rr - R)
            # Folds run round it.
            fold = 0.0034 * np.sin(b * 4 + a * 1.3 + i) + 0.0008 * np.sin(b * 9 - a * 2)
            e = (q - thick - fold) * flat
            d = e if d is None else F.smin(d, e, 0.004)
        return d.astype(np.float32)

    return f


def neckline(b):
    """Bones for what lies round the neck."""
    return lambda v: b.weights(np.asarray(v, np.float64) * (0.6, 1, 1), STANDS)


def placed(p, r, at):
    """A piece that was made in axes of its own, where it belongs."""
    p.v, p.n = p.v @ np.asarray(r).T + at, p.n @ np.asarray(r).T
    return p


def pressed(cut, on, where, most=0.006):
    """Lays the draped cloth of a cut down onto what is under it, so far as `where` says: no more than so much above it."""
    k = where(cut.at)
    i = np.flatnonzero(k > 0)
    t, q = on.nearest(cut.at[i])
    n = unit(on.value(on.n, t, on.shares(t, q)))
    off = ((cut.at[i] - q) * n).sum(1)
    cut.at = cut.at.copy()
    cut.at[i] -= n * (np.maximum(off - most, 0) * k[i])[:, None]
    return cut


def hidden(p, outer, deep=0.05, edge=0.030):
    """Leaves out what is covered by something worn over it, but not near the edges of that."""
    e = rim_of(outer.f, len(outer.v))
    rim = outer.v[np.unique(e)]
    ok, t, q = outer.cast(p.v + p.n * 0.0005, p.n, deep)
    under = ok & ((outer.n[outer.f[t, 0]] * p.n).sum(1) > 0.2)
    if len(rim):
        far = np.full(len(p.v), 9.0)
        i = np.flatnonzero(under)
        for k in range(0, len(i), 512):
            j = i[k : k + 512]
            far[j] = np.sqrt(((p.v[j, None] - rim[None]) ** 2).sum(-1)).min(1)
        under &= far > edge
    f = p.f[~under[p.f].all(1)]
    used = np.unique(f)
    new = np.full(len(p.v), -1)
    new[used] = np.arange(len(used))
    return part_of(p, used, new[f])


def tucked(p, outer, gap=0.003, deep=0.03):
    """Pushes what is worn underneath back under what is worn over it."""
    t, q = outer.nearest(p.v)
    n = unit(outer.value(outer.n, t, outer.shares(t, q)))
    off = p.v - q
    out = (off * n).sum(1)
    side = np.linalg.norm(off - n * out[:, None], axis=1)
    # Beside its edge there is nothing over it.
    on = (side < 0.004 + np.abs(out) * 0.35) & (np.abs(out) < deep) & (out > -gap)
    v = np.where(on[:, None], q - n * gap, p.v)
    r = part_of(p, np.arange(len(p.v)), p.f)
    r.v = v
    return r


def part_of(p, used, f):
    """A piece with only these corners."""
    some = lambda a: None if a is None else a[used]
    return Piece(p.v[used], f, p.c[used], p.n[used], p.w[used], p.surf, p.rough, p.metal, p.flag, some(p.uv), some(p.rest), p.mid, p.far, p.least, p.name, p.fine)


def simpler(p, share):
    """The same piece with fewer triangles, for somebody further away. Nothing at all if its share is nothing."""
    if share >= 1:
        return p
    if share <= 0:
        return None
    on = Surface(p.v, p.f, p.n, p.w)
    # Corners that are there twice, because of a seam in the pattern, are one again.
    _, first, back = np.unique(np.round(p.v, 5), axis=0, return_index=True, return_inverse=True)
    f = back.reshape(-1)[p.f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]
    v, f = F.thin(p.v[first], f, max(12, round(len(p.f) * share)))
    t, q = on.nearest(v)
    s = on.shares(t, q)
    look = lambda a: on.value(a, t, s)
    return Piece(v, f, look(p.c), unit(look(p.n)), strongest(look(p.w)), p.surf, p.rough, p.metal, p.flag, np.stack([v[:, 0] + v[:, 2], v[:, 1]], 1), None, least=p.least, name=p.name, fine=p.fine)


def flat(b, p):
    """Gives a piece its texture positions, if it has none yet."""
    if p.uv is not None:
        return p
    garment = p.name in GARMENTS
    src, f, uv = charted(b, p.v, p.f, p.rest, p.w) if garment else boxed(p.v, p.f)
    q = part_of(p, src, f)
    q.uv = uv
    return q


GARMENTS = ("trousers", "shirt", "vest", "jacket", "coat", "skirt", "apron")
