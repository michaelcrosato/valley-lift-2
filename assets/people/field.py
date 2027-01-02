"""Sculpting with distance fields: a shape is a function that says for any place how far it is from the surface, below
zero inside. Shapes flow into each other, and the finished mesh takes its normals from the field itself, so that few
triangles still look round.

Places are arrays of shape (n, 3) in metres, in the game's axes: +x right, +y up, -z ahead.
"""

import bpy
import numpy as np
import openvdb

FAR = 1e3


def at(p, x, y, z):
    return p - np.array((x, y, z), np.float32)


def mirrored(p):
    """Both halves at once: whatever is made for +x is there on the other side too."""
    q = p.copy()
    q[:, 0] = np.abs(q[:, 0])
    return q


def turned(p, r):
    """Into the axes of something that was turned by the matrix r."""
    return p @ np.asarray(r, np.float32)


def smin(a, b, k):
    """Union that flows together over about k metres."""
    if np.isscalar(k) and k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def ball(p, c, r):
    return np.linalg.norm(at(p, *c), axis=1) - r


def egg(p, c, r, turn=None):
    """Ellipsoid with half axes r."""
    q = at(p, *c)
    if turn is not None:
        q = turned(q, turn)
    r = np.asarray(r, np.float32)
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return np.where(k0 < 1e-3, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9)).astype(np.float32)


def limb(p, a, b, ra, rb, flat=1.0, side=(1, 0, 0)):
    """A stretch from a to b, thick ra there and rb here, with round ends. Flat makes it thinner along `side`."""
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    ab = b - a
    q = p - a
    if flat != 1.0:
        s = np.asarray(side, np.float32)
        s = s / np.linalg.norm(s)
        q = q + np.outer(q @ s, s) * (1 / flat - 1)
    t = np.clip(q @ ab / max(float(ab @ ab), 1e-12), 0, 1)
    d = np.linalg.norm(q - np.outer(t, ab), axis=1) - (ra + (rb - ra) * t)
    return d * (min(flat, 1.0) if flat < 1 else 1.0)


def chain(p, points, radii, k=0.0):
    """Limbs one after another through several points."""
    d = None
    for i in range(len(points) - 1):
        e = limb(p, points[i], points[i + 1], radii[i], radii[i + 1])
        d = e if d is None else (np.minimum(d, e) if k <= 0 else smin(d, e, k))
    return d


def block(p, c, half, r=0.0, turn=None):
    """A box with round edges."""
    q = at(p, *c)
    if turn is not None:
        q = turned(q, turn)
    e = np.abs(q) - (np.asarray(half, np.float32) - r)
    return np.linalg.norm(np.maximum(e, 0), axis=1) + np.minimum(e.max(1), 0) - r


def plane(p, c, n):
    n = np.asarray(n, np.float32)
    return at(p, *c) @ (n / np.linalg.norm(n))


def mesh(f, lo, hi, step):
    """The surface of a field between two corners, as places and quads. Only what is near the surface is worked out finely."""
    lo, hi = np.asarray(lo, np.float32), np.asarray(hi, np.float32)
    k = 4
    n = np.ceil((hi - lo) / (step * k)).astype(int) + 1
    axes = [lo[i] + step * k * (np.arange(n[i]) + 0.5 - 0.5 / k) for i in range(3)]
    g = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3).astype(np.float32)
    d = _run(f, g)
    near = np.abs(d) < step * k * 1.6
    full = np.where(d < 0, -FAR, FAR).astype(np.float32).reshape(n)
    dense = np.repeat(np.repeat(np.repeat(full, k, 0), k, 1), k, 2)
    cells = np.stack(np.unravel_index(np.flatnonzero(near), n), 1)
    sub = np.stack(np.meshgrid(*[np.arange(k)] * 3, indexing="ij"), -1).reshape(-1, 3)
    ijk = (cells[:, None] * k + sub[None]).reshape(-1, 3)
    fine = _run(f, (lo + ijk * step).astype(np.float32))
    dense[ijk[:, 0], ijk[:, 1], ijk[:, 2]] = fine
    grid = openvdb.FloatGrid(FAR)
    grid.copyFromArray(np.clip(dense, -step * 8, step * 8))
    v, q = grid.convertToQuads(isovalue=0.0)
    return v.astype(np.float64) * step + lo, q.astype(np.int64)


def _run(f, p, most=400_000):
    return np.concatenate([np.asarray(f(p[i : i + most]), np.float32) for i in range(0, len(p), most)])


def slope(f, p, e=0.0008):
    """Which way the surface looks, from the field itself."""
    p = np.asarray(p, np.float32)
    g = np.zeros((len(p), 3))
    for i in range(3):
        o = np.zeros(3, np.float32)
        o[i] = e
        g[:, i] = _run(f, p + o) - _run(f, p - o)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)


def settle(f, p, rounds=2, e=0.0008):
    """Moves places that are nearly on the surface onto it."""
    p = np.asarray(p, np.float64).copy()
    for _ in range(rounds):
        g = slope(f, p, e)
        p -= g * np.clip(_run(f, p.astype(np.float32)), -0.004, 0.004)[:, None]
    return p


def triangles(q):
    q = np.asarray(q)
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]) if q.shape[1] == 4 else q


def to_blender(v, f, name="mesh"):
    me = bpy.data.meshes.new(name)
    me.from_pydata([], [], [])
    f = np.asarray(f)
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", np.asarray(v, np.float32).ravel())
    me.loops.add(f.size)
    me.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, f.size, f.shape[1], dtype=np.int32))
    me.update(calc_edges=True)
    me.validate()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def from_blender(o):
    """What an object looks like with everything that was done to it, as triangles."""
    dg = bpy.context.evaluated_depsgraph_get()
    e = o.evaluated_get(dg)
    me = e.to_mesh()
    me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", v)
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", t)
    e.to_mesh_clear()
    return v.reshape(-1, 3).astype(np.float64), t.reshape(-1, 3).astype(np.int64)


def drop(o):
    me = o.data
    bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.meshes.remove(me)


def thin(v, f, left, keep=None, much=1.0):
    """Fewer triangles, `left` in all. Where `keep` (one number per corner, 0 to 1) is high, more of them stay."""
    f = triangles(f)
    if len(f) <= left:
        return v, f
    o = to_blender(v, f)
    m = o.modifiers.new("thin", "DECIMATE")
    m.ratio = left / len(f)
    if keep is not None:
        g = o.vertex_groups.new(name="keep")
        level = np.clip((np.asarray(keep) * 20).round().astype(int), 0, 20)
        for k in range(21):
            i = np.flatnonzero(level == k)
            if len(i):
                g.add(i.tolist(), k / 20, "REPLACE")
        m.vertex_group = "keep"
        m.invert_vertex_group = True
        m.vertex_group_factor = much
    out = from_blender(o)
    drop(o)
    return out


def relax(v, q, f=None, rounds=6, still=None):
    """Evens out a mesh of quads: every corner goes towards the middle of its neighbours, and back onto the surface."""
    e = np.sort(np.concatenate([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 3]], q[:, [3, 0]]]), 1)
    e = np.unique(e, axis=0)
    many = np.bincount(e.ravel(), minlength=len(v)).astype(np.float64)
    v = v.copy()
    for _ in range(rounds):
        mid = np.zeros_like(v)
        for i in range(3):
            mid[:, i] = np.bincount(e[:, 0], v[e[:, 1], i], len(v)) + np.bincount(e[:, 1], v[e[:, 0], i], len(v))
        to = mid / np.maximum(many, 1)[:, None]
        if still is not None:
            to[still] = v[still]
        v = v + (to - v) * 0.6
        if f is not None:
            v = settle(f, v, 1)
    return v


def rims(q, n):
    """Corners on an open edge."""
    e = np.sort(np.concatenate([q[:, [i, (i + 1) % q.shape[1]]] for i in range(q.shape[1])]), 1)
    u, c = np.unique(e, axis=0, return_counts=True)
    out = np.zeros(n, bool)
    out[u[c == 1].ravel()] = True
    return out


def keep(v, q, wanted):
    """Only the faces whose corners are all wanted, and which corners those are."""
    q = q[wanted[q].all(1)]
    used = np.unique(q)
    new = np.full(len(v), -1)
    new[used] = np.arange(len(used))
    return v[used], new[q], used
