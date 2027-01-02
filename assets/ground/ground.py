"""Ground textures, made like photo scans: a patch of ground is modelled stone by stone and blade by blade, then
recorded from straight above.

    blender -b -P assets/ground/ground.py -- <out folder> <pixels> [names...]

Each patch gives two pictures that repeat without a seam:
    <name>-colour.png   colour, with a little of the shade between blades and stones
    <name>-shape.png    red and green: the slope of the surface. blue: its height, for blending one ground into another
"""

import os
import sys

import bmesh
import bpy
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../blender"))
import kit  # noqa: E402
from kit import cells, fbm, mix, smooth, srgb  # noqa: E402


class Patch:
    """One square of ground. Everything placed near an edge is placed again on the far side, so it tiles."""

    def __init__(self, size, seed, detail=512):
        self.size = size
        self.rng = np.random.default_rng(seed)
        self.detail = detail

    def grid(self):
        t = (np.arange(self.detail) + 0.5) / self.detail
        return np.meshgrid(t, t)

    def surface(self, height, colour):
        """The soil itself: height (n,n) in metres, colour (n,n,3)."""
        n = self.detail
        pad = 24
        idx = np.arange(-pad, n + pad)
        i, j = np.meshgrid(idx, idx)
        z = height[j % n, i % n]
        x = ((i + 0.5) / n - 0.5) * self.size
        y = ((j + 0.5) / n - 0.5) * self.size
        m = n + 2 * pad
        v = np.stack([x, y, z], -1).reshape(-1, 3)
        a = (np.arange(m - 1)[None] + np.arange(m - 1)[:, None] * m).ravel()
        f = np.stack([a, a + 1, a + m + 1, a + m], 1)
        kit.mesh("soil", v, f, colour[j % n, i % n].reshape(-1, 3), smooth_shade=True)
        self.height = height

    def at(self, x, y):
        n = self.detail
        i = np.floor((x / self.size + 0.5) * n).astype(int) % n
        j = np.floor((y / self.size + 0.5) * n).astype(int) % n
        return self.height[j, i]

    def spots(self, n):
        return (self.rng.random((n, 2)) - 0.5) * self.size

    def clumped(self, n, clumps, spread):
        c = self.spots(clumps)
        k = self.rng.integers(0, clumps, n)
        p = c[k] + self.rng.normal(0, spread, (n, 2))
        return (p + self.size / 2) % self.size - self.size / 2, k

    def place(self, name, proto, xy, z, rot, scale, colour, reach, smooth_shade=False):
        """Adds copies of a mesh. colour is (n,3), or (n,k,3) with one colour per vertex."""
        v0, f0 = proto
        half = self.size / 2
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                p = xy + np.array([dx, dy]) * self.size
                near = np.all(np.abs(p) < half + reach, axis=1)
                if not near.any():
                    continue
                pos = np.concatenate([p[near], z[near][:, None]], 1)
                v, f = kit.many(v0, f0, pos, rot[near], np.asarray(scale)[near])
                c = colour[near]
                c = np.repeat(c, len(v0), 0) if c.ndim == 2 else c.reshape(-1, 3)
                kit.mesh(name, v, f, c, smooth_shade)

    def blades(self, name, n, xy, length, width, lean, colour, tip, droop=0.5, base=None, yaw=None):
        """Grass. Every blade bends over by its own amount."""
        rng = self.rng
        seg = 4
        yaw = rng.random(n) * 2 * np.pi if yaw is None else yaw
        t = np.linspace(0, 1, seg + 1)
        ang = lean[:, None] + droop * t[None] * (0.5 + rng.random((n, 1)))
        step = length[:, None] / seg
        out = np.concatenate([np.zeros((n, 1)), np.cumsum(np.sin(ang[:, :-1]) * step, 1)], 1)
        up = np.concatenate([np.zeros((n, 1)), np.cumsum(np.cos(ang[:, :-1]) * step, 1)], 1)
        w = width[:, None] * (1 - t[None] ** 1.7) * 0.5 + 0.0002
        dx, dy = np.cos(yaw)[:, None], np.sin(yaw)[:, None]
        z0 = self.at(xy[:, 0], xy[:, 1])[:, None] + (0 if base is None else base[:, None])
        twist = (rng.random((n, 1)) - 0.5) * 1.2
        sides = []
        for s in (-1, 1):
            sides.append(
                np.stack(
                    [
                        xy[:, :1] + dx * out - dy * w * s,
                        xy[:, 1:] + dy * out + dx * w * s,
                        z0 + np.maximum(up, 0.004) + w * s * twist,
                    ],
                    -1,
                )
            )
        v = np.stack(sides, 2).reshape(n, -1, 3)
        c = mix(colour[:, None], tip[:, None], (t**1.4)[None, :, None])
        c = np.repeat(c, 2, 1)
        q = np.arange(seg) * 2
        f = np.stack([q, q + 1, q + 3, q + 2], 1)
        half = self.size / 2
        reach = float(length.max())
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                off = np.array([ox, oy, 0]) * self.size
                p = xy + off[:2]
                near = np.all(np.abs(p) < half + reach, axis=1)
                if not near.any():
                    continue
                k = int(near.sum())
                faces = (f[None] + (np.arange(k) * v.shape[1])[:, None, None]).reshape(-1, 4)
                kit.mesh(name, (v[near] + off).reshape(-1, 3), faces, c[near].reshape(-1, 3))


# ---- small shapes


def pebble(rng, rough=0.16, detail=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)
    v = np.array([p.co[:] for p in bm.verts])
    f = np.array([[q.index for q in p.verts] for p in bm.faces])
    bm.free()
    for _ in range(5):
        d = rng.normal(size=3)
        d /= np.linalg.norm(d)
        k = v @ d
        v = v * (1 + rough * np.sin(k * (1.5 + rng.random() * 2) + rng.random() * 6)[:, None])
        # Shave a flat side now and then.
        cut = 0.62 + rng.random() * 0.4
        v -= np.maximum(0, k - cut)[:, None] * d * 0.8
    return v, f


def shard(rng, points=11):
    bm = bmesh.new()
    p = rng.normal(size=(points, 3))
    p = p / np.linalg.norm(p, axis=1)[:, None] * (0.75 + 0.3 * rng.random((points, 1)))
    for q in p:
        bm.verts.new(q * np.array([1, 0.8, 0.62]))
    hull = bmesh.ops.convex_hull(bm, input=bm.verts)
    inside = {g for g in hull["geom_unused"] + hull["geom_interior"] if isinstance(g, bmesh.types.BMVert) and g.is_valid}
    bmesh.ops.delete(bm, geom=list(inside), context="VERTS")
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.05, segments=1, affect="EDGES")
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.verts.index_update()
    v = np.array([q.co[:] for q in bm.verts])
    f = np.array([[q.index for q in g.verts] for g in bm.faces])
    bm.free()
    return v, f


def leaf(points=9, narrow=0.55):
    t = np.linspace(0, 1, points)
    w = np.sin(np.pi * t**0.8) * narrow * 0.5
    v = [[a - 0.5, s * b, 0.05 * np.sin(a * 3) + abs(s * b) * 0.35] for a, b in zip(t, w) for s in (-1, 0, 1)]
    f = []
    for i in range(points - 1):
        a = i * 3
        f += [[a, a + 1, a + 4, a + 3], [a + 1, a + 2, a + 5, a + 4]]
    return np.array(v), np.array(f)


def twig(rng, bends=7):
    t = np.linspace(0, 1, bends)
    y = np.cumsum(rng.normal(0, 0.045, bends))
    v, f = [], []
    for i in range(bends):
        r = 0.013 * (1 - 0.6 * t[i])
        for k in range(5):
            a = k / 5 * 2 * np.pi
            v.append([t[i] - 0.5, y[i] + np.cos(a) * r, np.sin(a) * r + r])
    for i in range(bends - 1):
        for k in range(5):
            a, b = i * 5 + k, i * 5 + (k + 1) % 5
            f.append([a, b, b + 5, a + 5])
    return np.array(v), np.array(f)


def pick(rng, colours, n, spread=0.12):
    c = np.array(colours)[rng.integers(0, len(colours), n)]
    return np.clip(c * np.exp(rng.normal(0, spread, (n, 1))) * np.exp(rng.normal(0, spread * 0.25, (n, 3))), 0.002, 0.9)


def stones(p, name, n, lo, hi, colours, protos=10, sink=0.35, flat=0.65, power=2.2, angular=False, spread=0.2, avoid=None):
    """Stones from small to large, mostly small. Large ones sit deepest."""
    rng = p.rng
    r = (lo ** (1 - power) + rng.random(n) * (hi ** (1 - power) - lo ** (1 - power))) ** (1 / (1 - power))
    xy = p.spots(n)
    kinds = rng.integers(0, protos, n)
    for k in range(protos):
        s = kinds == k
        m = int(s.sum())
        if m == 0:
            continue
        proto = shard(rng) if angular else pebble(rng)
        tilt = 0.5 if angular else 0.3
        rot = kit.turn(rng.random(m) * 6.283, rng.normal(0, tilt, m), rng.normal(0, tilt, m))
        sc = r[s][:, None] * np.stack([np.ones(m), 0.65 + 0.35 * rng.random(m), flat * (0.7 + 0.5 * rng.random(m))], 1)
        z = p.at(xy[s, 0], xy[s, 1]) + sc[:, 2] * (1 - 2 * sink * (0.4 + rng.random(m) * 1.2))
        p.place(name, proto, xy[s], z, rot, sc, pick(rng, colours, m, spread), hi * 1.3, smooth_shade=not angular)


def litter(p, name, n, size, colours, narrow=0.55, lift=0.01, spread=0.2):
    rng = p.rng
    rot = kit.turn(rng.random(n) * 6.283, rng.normal(0, 0.35, n), rng.normal(0, 0.35, n))
    xy = p.spots(n)
    s = size * (0.6 + 0.8 * rng.random(n))
    z = p.at(xy[:, 0], xy[:, 1]) + lift + rng.random(n) * lift
    p.place(name, leaf(narrow=narrow), xy, z, rot, s, pick(rng, colours, n, spread), size * 1.5)


# ---- the grounds


def soil(p, dark, light, bump, seed, wet=0.0):
    u, v = p.grid()
    broad = fbm(u, v, 3, 5, seed)
    fine = fbm(u, v, 24, 4, seed + 1)
    h = broad * bump + fine * bump * 0.16
    t = np.clip(0.5 + broad * 0.7 + fine * 0.35, 0, 1)[..., None]
    c = mix(np.array(dark), np.array(light), t) * (1 - wet * smooth(0.05, -0.3, broad))[..., None]
    p.surface(h, c)
    return broad


def grass(p, n, length, width, lean, base, tips, clumps, spread, seed, droop=0.7, dry=None):
    """A sward: tufts of blades, each tuft with its own colour."""
    rng = p.rng
    xy, k = p.clumped(n, clumps, spread)
    tuft_b = pick(rng, base, clumps, 0.16)
    tuft_t = pick(rng, tips, clumps, 0.18)
    j = np.exp(rng.normal(0, 0.16, (n, 1)))
    cb, ct = tuft_b[k] * j, tuft_t[k] * j
    if dry is not None:
        d = rng.random(n) < dry[0]
        ct[d] = pick(rng, dry[1], int(d.sum()))
        cb[d] = ct[d] * 0.8
    size = np.exp(rng.normal(0, 0.28, n))
    p.blades("grass", n, xy, length * size, width * (0.7 + 0.6 * rng.random(n)), np.abs(rng.normal(lean, 0.34, n)), cb, ct, droop)


def meadow():
    p = Patch(2.6, 1)
    soil(p, srgb(52, 42, 28), srgb(86, 72, 46), 0.05, 2)
    greens = [srgb(78, 92, 38), srgb(92, 102, 46), srgb(68, 84, 36), srgb(104, 106, 52)]
    tips = [srgb(124, 128, 62), srgb(142, 136, 74), srgb(110, 122, 54), srgb(158, 146, 88)]
    straw = [srgb(178, 158, 102), srgb(160, 138, 84), srgb(190, 174, 122)]
    litter(p, "litter", 900, 0.05, [srgb(120, 100, 62), srgb(96, 78, 48)], 0.25)
    grass(p, 62000, 0.12, 0.0052, 0.72, greens, tips, 900, 0.055, 3, dry=(0.2, straw))
    grass(p, 16000, 0.2, 0.0042, 0.55, tips, straw, 260, 0.05, 4, dry=(0.45, straw))
    litter(p, "clover", 1500, 0.024, [srgb(72, 100, 40), srgb(88, 112, 46)], 0.95, 0.05)
    litter(p, "leaves", 90, 0.045, [srgb(196, 150, 50), srgb(170, 112, 44)], 0.7, 0.07)
    return p, 0.16


def dry():
    p = Patch(3.0, 5)
    soil(p, srgb(70, 56, 38), srgb(116, 98, 66), 0.07, 6)
    gold = [srgb(164, 142, 84), srgb(150, 126, 70), srgb(178, 158, 100), srgb(134, 116, 64)]
    pale = [srgb(200, 182, 128), srgb(186, 164, 106), srgb(214, 198, 148)]
    olive = [srgb(106, 104, 54), srgb(118, 112, 60)]
    stones(p, "stones", 260, 0.012, 0.09, [srgb(136, 130, 118), srgb(116, 110, 100), srgb(150, 144, 130)], sink=0.5)
    grass(p, 46000, 0.17, 0.0048, 0.78, gold, pale, 620, 0.062, 7, droop=0.9, dry=(0.3, pale))
    grass(p, 18000, 0.1, 0.0052, 0.7, olive, gold, 420, 0.05, 8)
    # Heather, going over.
    xy, k = p.clumped(9000, 34, 0.085)
    n = len(xy)
    tone = pick(p.rng, [srgb(92, 62, 58), srgb(110, 74, 74), srgb(80, 70, 44)], 34)[k]
    p.blades("heather", n, xy, 0.05 + 0.07 * p.rng.random(n), np.full(n, 0.008), np.abs(p.rng.normal(0.5, 0.4, n)), tone * 0.7, tone * 1.25, 0.3)
    return p, 0.2


def forest():
    p = Patch(2.6, 9)
    broad = soil(p, srgb(44, 35, 27), srgb(82, 66, 49), 0.09, 10)
    rng = p.rng
    # Old needles are grey as much as brown. In low sun anything redder glows like rust.
    brown = [srgb(106, 85, 62), srgb(124, 101, 73), srgb(88, 71, 54), srgb(142, 119, 86)]
    n = 90000
    xy = p.spots(n)
    c = pick(rng, brown, n, 0.24)
    p.blades("needles", n, xy, 0.022 + 0.03 * rng.random(n), np.full(n, 0.0026), np.full(n, 1.38) + rng.normal(0, 0.12, n), c, c * 1.1, 0.1, base=rng.random(n) * 0.012)
    # Moss grows on the high spots.
    q = p.spots(90000)
    i = np.floor((q / p.size + 0.5) * p.detail).astype(int) % p.detail
    q = q[broad[i[:, 1], i[:, 0]] + rng.normal(0, 0.1, len(q)) > 0.12]
    m = len(q)
    moss = pick(rng, [srgb(82, 92, 34), srgb(100, 108, 42), srgb(66, 78, 32)], m, 0.2)
    p.blades("moss", m, q, 0.014 + 0.02 * rng.random(m), np.full(m, 0.0055), np.abs(rng.normal(0.45, 0.35, m)), moss * 0.6, moss * 1.25, 0.4, base=np.full(m, 0.006))
    bark = [srgb(98, 80, 64), srgb(122, 104, 86), srgb(74, 58, 46)]
    for k in range(8):
        m = 26
        size = 0.1 + 0.5 * rng.random(m) ** 2
        xy = p.spots(m)
        rot = kit.turn(rng.random(m) * 6.283, rng.normal(0, 0.05, m))
        p.place("twigs", twig(rng), xy, p.at(xy[:, 0], xy[:, 1]) + 0.012, rot, size, pick(rng, bark, m), 0.4, True)
    litter(p, "leaves", 420, 0.042, [srgb(176, 124, 50), srgb(148, 92, 44), srgb(120, 78, 44), srgb(196, 156, 66)], 0.7, 0.018)
    stones(p, "stones", 40, 0.015, 0.09, [srgb(120, 118, 110), srgb(98, 98, 90)], sink=0.5)
    grass(p, 2600, 0.12, 0.004, 0.6, [srgb(74, 86, 36)], [srgb(120, 124, 58)], 30, 0.04, 12)
    return p, 0.15


def dirt():
    p = Patch(3.0, 13)
    u, v = p.grid()
    broad = fbm(u, v, 3, 5, 14)
    fine = fbm(u, v, 20, 5, 15, 0.6)
    d1, d2, *_ = cells(u + 0.02 * fbm(u, v, 9, 3, 16), v + 0.02 * fbm(u, v, 9, 3, 17), 15, 15, 18)
    crack = smooth(0.07, 0.0, d2 - d1) * smooth(0.0, 0.35, broad)
    h = broad * 0.05 + fine * 0.012 - crack * 0.012
    t = np.clip(0.5 + broad * 0.55 + fine * 0.45, 0, 1)[..., None]
    c = mix(srgb(92, 74, 54), srgb(150, 128, 98), t)
    c = c * (1 - 0.35 * smooth(0.0, -0.4, broad))[..., None] * (1 - 0.45 * crack)[..., None]
    p.surface(h, c)
    greys = [srgb(146, 138, 124), srgb(122, 114, 102), srgb(160, 146, 126), srgb(108, 96, 82)]
    stones(p, "grit", 9000, 0.0025, 0.02, greys, sink=0.45, power=2.6)
    stones(p, "stones", 160, 0.015, 0.05, greys, sink=0.55)
    litter(p, "straw", 500, 0.05, [srgb(176, 156, 108), srgb(140, 118, 78)], 0.09, 0.006)
    return p, 0.12


def gravel():
    p = Patch(2.6, 19)
    soil(p, srgb(96, 88, 76), srgb(140, 130, 114), 0.05, 20)
    greys = [srgb(150, 146, 138), srgb(128, 124, 118), srgb(108, 106, 104), srgb(166, 156, 142), srgb(140, 122, 104), srgb(178, 174, 168), srgb(94, 98, 102)]
    stones(p, "sand", 14000, 0.004, 0.014, greys, sink=0.3, power=2.0)
    stones(p, "small", 9000, 0.012, 0.034, greys, sink=0.12, power=2.2, spread=0.24)
    stones(p, "mid", 900, 0.034, 0.085, greys, sink=0.22, power=2.6, spread=0.24)
    stones(p, "large", 26, 0.09, 0.17, greys, sink=0.36, spread=0.2)
    return p, 0.12


def scree():
    p = Patch(5.0, 23)
    soil(p, srgb(82, 74, 62), srgb(126, 116, 100), 0.12, 24)
    greys = [srgb(134, 130, 122), srgb(116, 112, 106), srgb(150, 144, 134), srgb(104, 100, 96), srgb(140, 126, 110)]
    stones(p, "chips", 9000, 0.012, 0.05, greys, angular=True, sink=0.2, power=2.2, spread=0.2)
    stones(p, "small", 3600, 0.04, 0.13, greys, angular=True, sink=0.2, power=2.4, spread=0.22)
    stones(p, "blocks", 170, 0.13, 0.42, greys, angular=True, sink=0.32, power=2.4, spread=0.2)
    grass(p, 5000, 0.16, 0.006, 0.7, [srgb(112, 108, 56)], [srgb(180, 162, 104)], 46, 0.06, 25)
    return p, 0.35


def facets(u, v, nu, nv, seed, slope):
    """Flat broken faces meeting in sharp edges: at each point, the highest of the planes around it."""
    rng = np.random.default_rng(seed)
    px, py = rng.random((nv, nu)), rng.random((nv, nu))
    gx, gy, b = rng.normal(0, slope, (nv, nu)), rng.normal(0, slope, (nv, nu)), rng.random((nv, nu)) * 0.5
    x, y = u * nu, v * nv
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    h = np.full(u.shape, -9.0)
    for dy in (-2, -1, 0, 1, 2):
        for dx in (-2, -1, 0, 1, 2):
            cx, cy = (ix + dx) % nu, (iy + dy) % nv
            qx, qy = x - (ix + dx + px[cy, cx]), y - (iy + dy + py[cy, cx])
            h = np.maximum(h, b[cy, cx] + gx[cy, cx] * qx + gy[cy, cx] * qy - 0.55 * (qx * qx + qy * qy))
    return h


def beds(u, v, rows, seed, joints):
    """Layers of rock, each split into blocks. Returns how far each block sticks out, and how near an edge is."""
    rng = np.random.default_rng(seed)
    cuts = np.sort(rng.random(rows) * 0.7 / rows + np.arange(rows) / rows)
    k = np.searchsorted(cuts, v % 1.0) - 1
    lo = np.where(k < 0, cuts[-1] - 1, cuts[k])
    hi = np.where(k + 1 >= rows, cuts[0] + 1, cuts[np.minimum(k + 1, rows - 1)])
    k = k % rows
    n = rng.integers(max(2, joints - 2), joints + 3, rows)
    x = (u + rng.random(rows)[k]) % 1.0 * n[k]
    block = np.floor(x).astype(int)
    jit = rng.random((rows, joints + 4)) * 0.6 - 0.3
    left, right = block + jit[k, block], block + 1 + jit[k, (block + 1) % n[k]]
    late = x < left
    block = np.where(late, block - 1, block) % n[k]
    fx = np.where(late, 0.98, np.clip((x - left) / (right - left), 0, 1))
    fy = (v % 1.0 - lo) / (hi - lo)
    out = rng.normal(0, 1, (rows, joints + 4))[k, block]
    lean = rng.normal(0, 1, (rows, joints + 4))[k, block]
    edge = np.minimum(np.minimum(fx, 1 - fx) * 1.6, np.minimum(fy, 1 - fy))
    return out + lean * (fx - 0.5) * 0.9 + (0.5 - fy) * 0.5, edge, rng.random(rows)[k]


def rock():
    p = Patch(7.0, 27, 1024)
    u, v = p.grid()
    wu = u + 0.035 * fbm(u, v, 3, 5, 28)
    wv = v + 0.05 * fbm(u, v, 3, 5, 29) + 0.006 * fbm(u, v, 14, 4, 39)
    big, edge1, tone1 = beds(wu, wv, 7, 30, 3)
    small, edge2, tone2 = beds(wu, wv + 0.013, 23, 31, 7)
    worn = 0.5 + 0.5 * np.clip(fbm(u, v, 4, 4, 40) * 2.2, -1, 1)
    h = big * 0.16 + small * 0.045 * worn
    h += facets(wu, wv, 7, 13, 32, 0.55) * 0.34 + facets(wu, wv, 21, 38, 33, 0.6) * 0.1 + facets(u, v, 58, 90, 34, 0.7) * 0.028
    split = np.maximum(smooth(0.05, 0.0, edge1) * 0.9, smooth(0.07, 0.0, edge2) * 0.45 * worn)
    h -= split * 0.09
    h += fbm(u, v, 14, 6, 35, 0.6) * 0.045
    stain = fbm(u * 1.0, v, 4, 5, 36)
    streak = fbm(u + 0.01 * fbm(u, v, 8, 3, 52), v * 0.0 + 0.5, 26, 3, 37) * smooth(-0.3, 0.3, fbm(u, v, 3, 3, 53))
    lichen = smooth(0.3, 0.5, fbm(u, v, 26, 4, 54, 0.7) + 0.3 * stain)
    t = np.clip(0.5 + (tone1 - 0.5) * 0.5 + (tone2 - 0.5) * 0.35 + 0.35 * fbm(u, v, 10, 5, 38), 0, 1)
    c = mix(srgb(112, 107, 100), srgb(160, 153, 140), t[..., None])
    c = mix(c, srgb(146, 116, 86), (0.42 * smooth(0.12, 0.5, stain))[..., None])
    c = mix(c, srgb(168, 170, 146), (0.4 * lichen)[..., None])
    c = c * (1 - 0.3 * smooth(0.05, 0.4, streak))[..., None] * (1 - 0.42 * split)[..., None]
    p.surface(h, c)
    return p, 0.6


def snow():
    p = Patch(4.0, 41)
    u, v = p.grid()
    drift = fbm(u, v * 1.0, 3, 5, 42, 0.42)
    ripple = noise_rows(u + 0.05 * drift, v, 11, 43)
    grain = fbm(u, v, 90, 2, 44)
    p.surface(drift * 0.1 + ripple * 0.018 + grain * 0.003, np.full((*u.shape, 3), 1.0) * srgb(238, 241, 246) * (1 - 0.05 * smooth(0, -0.4, drift))[..., None])
    return p, 0.5


def noise_rows(u, v, rows, seed):
    a = np.sin((v + 0.03 * fbm(u, v, 5, 3, seed)) * 2 * np.pi * rows)
    return a * (0.5 + fbm(u, v, 6, 3, seed + 1))


def field():
    p = Patch(4.0, 47)
    u, v = p.grid()
    rows = 20
    wob = 0.004 * fbm(u, v, 6, 3, 48)
    ridge = 0.5 + 0.5 * np.cos((v + wob) * 2 * np.pi * rows)
    broad = fbm(u, v, 4, 5, 49)
    fine = fbm(u, v, 30, 4, 50, 0.6)
    h = ridge * 0.035 + broad * 0.03 + fine * 0.012
    t = np.clip(0.45 + 0.25 * ridge + 0.4 * broad + 0.3 * fine, 0, 1)[..., None]
    p.surface(h, mix(srgb(84, 66, 46), srgb(134, 112, 80), t))
    rng = p.rng
    n = 26000
    row = rng.integers(0, rows, n)
    xy = np.stack([rng.random(n) - 0.5, (row + rng.normal(0, 0.09, n)) / rows - 0.5], 1) * p.size
    straw = [srgb(196, 172, 112), srgb(178, 152, 92), srgb(210, 190, 134)]
    c = pick(rng, straw, n, 0.16)
    p.blades("stubble", n, xy, 0.1 + 0.05 * rng.random(n), np.full(n, 0.007), np.abs(rng.normal(0.2, 0.2, n)), c * 0.65, c * 1.1, 0.15)
    n = 16000
    c = pick(rng, straw, n, 0.2)
    p.blades("fallen", n, p.spots(n), 0.1 + 0.2 * rng.random(n), np.full(n, 0.0048), np.full(n, 1.42), c, c, 0.12, base=0.012 + 0.03 * rng.random(n))
    grass(p, 5000, 0.08, 0.005, 0.6, [srgb(92, 106, 48)], [srgb(128, 134, 66)], 130, 0.05, 51)
    return p, 0.14


def sward():
    """Rough pasture as you see it from the air: hummocks, tussocks, the lines sheep tread and the hills moles throw up.
    It is laid over every kind of grass, so only its light and dark matter, not its colour as a whole."""
    p = Patch(48.0, 61, 1024)
    u, v = p.grid()
    rng = p.rng
    warp_u = u + 0.012 * fbm(u, v, 7, 3, 62)
    warp_v = v + 0.012 * fbm(u, v, 7, 3, 63)
    humps = fbm(warp_u, warp_v, 4, 3, 64) * 0.5 + fbm(warp_u, warp_v, 13, 3, 65) * 0.3
    d1, *_ = cells(warp_u, warp_v, 34, 34, 66)
    knolls = smooth(0.62, 0.05, d1) * smooth(-0.25, 0.3, fbm(u, v, 5, 3, 67))
    h = humps + knolls * 0.2 + fbm(u, v, 60, 3, 68) * 0.05
    # Sheep walk the same lines every day.
    lines = np.minimum(np.abs(fbm(u, v, 3, 4, 69)), np.abs(fbm(u, v, 3, 4, 70)) * 1.2)
    trod = smooth(0.016, 0.004, lines) * smooth(-0.35, 0.1, fbm(u, v, 5, 2, 71))
    h -= trod * 0.07
    tone = 0.5 + humps * 0.42 + knolls * 0.18 + fbm(u, v, 26, 4, 72, 0.62) * 0.34 + rng.normal(0, 0.09, u.shape)
    c = mix(srgb(74, 78, 36), srgb(168, 156, 92), np.clip(tone, 0, 1)[..., None])
    herbs = smooth(0.12, 0.3, fbm(u, v, 40, 3, 73) + 0.5 * fbm(u, v, 9, 2, 74))
    c = mix(c, srgb(66, 82, 34), (herbs * 0.55)[..., None])
    c = mix(c, srgb(142, 122, 86), (trod * 0.8)[..., None])
    p.surface(h, c)
    here = lambda q, f: f[np.floor((q[:, 1] / p.size + 0.5) * p.detail).astype(int) % p.detail, np.floor((q[:, 0] / p.size + 0.5) * p.detail).astype(int) % p.detail]
    # Tussocks stand on the high ground between the tracks.
    clumps = p.spots(15000)
    keep = here(clumps, humps + knolls * 0.5) + rng.normal(0, 0.18, len(clumps)) > 0.08
    clumps = clumps[keep & (here(clumps, trod) < 0.2)]
    m = len(clumps)
    k = rng.integers(0, m, m * 46)
    big = (0.55 + 0.9 * rng.random(m) ** 2)[k]
    q = clumps[k] + rng.normal(0, 0.1, (len(k), 2)) * big[:, None]
    q = (q + p.size / 2) % p.size - p.size / 2
    base = pick(rng, [srgb(96, 98, 44), srgb(120, 112, 58), srgb(84, 90, 40)], m, 0.2)[k]
    tips = pick(rng, [srgb(196, 176, 116), srgb(174, 156, 92), srgb(150, 146, 78), srgb(212, 196, 142)], m, 0.2)[k]
    n = len(k)
    p.blades("tussocks", n, q, 0.42 * big * np.exp(rng.normal(0, 0.25, n)), np.full(n, 0.024), np.abs(rng.normal(0.62, 0.3, n)), base, tips, 0.95)
    # Docks and thistles, gone brown.
    for tones, count, long in (([srgb(104, 66, 38), srgb(122, 82, 46)], 420, 0.3), ([srgb(70, 88, 38), srgb(88, 100, 48)], 900, 0.26)):
        at = p.spots(count)
        k = np.repeat(np.arange(count), 14)
        n = len(k)
        tone = pick(rng, tones, count, 0.2)[k]
        p.blades("herbs", n, at[k], long * (0.6 + 0.7 * rng.random(n)), np.full(n, 0.085), np.abs(rng.normal(1.05, 0.2, n)), tone * 0.8, tone * 1.15, 0.4)
    stones(p, "stones", 240, 0.07, 0.42, [srgb(150, 146, 136), srgb(128, 124, 116), srgb(166, 160, 148)], sink=0.5, power=2.6)
    # Molehills, a row at a time.
    at, _ = p.clumped(90, 9, 1.5)
    size = 0.14 + 0.12 * rng.random(len(at))
    p.place("moles", pebble(rng, 0.1), at, p.at(at[:, 0], at[:, 1]), kit.turn(rng.random(len(at)) * 6.283), np.stack([size, size, size * 0.6], 1), pick(rng, [srgb(82, 60, 40), srgb(98, 74, 50)], len(at)), 0.5, True)
    return p, 0.9


GROUNDS = {f.__name__: f for f in (meadow, dry, forest, dirt, gravel, rock, scree, snow, field, sward)}


def level(colour, keep=0.08):
    """Evens out light and dark patches wider than about a twentieth of the picture. The eye finds those at once when a
    texture repeats across a field. Broad changes come from the land's own masks instead."""
    n = colour.shape[0]
    f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(n)[None] ** 2
    soft = np.exp(-2 * (np.pi * n * 0.036) ** 2 * f)
    broad = np.stack([np.fft.irfft2(np.fft.rfft2(colour[..., c]) * soft, s=(n, n)) for c in range(3)], -1)
    mean = colour.mean((0, 1))
    return colour * mix(mean / np.maximum(broad, mean * 0.15), 1.0, keep)


def main():
    out, px, *names = kit.args()
    px = int(px)
    for name in names or GROUNDS:
        kit.reset()
        p, reach = GROUNDS[name]()
        kit.top_camera(p.size)
        colour = kit.render(kit.material("colour", kit.show_colour), px, px, 24)[..., :3]
        normal = kit.render(kit.material("normal", kit.show_normal), px, px, 24)[..., :3] * 2 - 1
        data = kit.render(kit.material("data", kit.show_height_and_shade(reach, 3)), px, px, 28)
        height, open_ = data[..., 0], data[..., 1]
        lo, hi = np.percentile(height, [0.5, 99.5])
        height = np.clip((height - lo) / (hi - lo), 0, 1)
        shade = np.clip(open_, 0, 1) ** 0.9
        # Slopes average properly when they are divided by the up part and kept gentle.
        up = np.maximum(normal[..., 2], 0.25)
        shape = np.stack([normal[..., 0] / up, normal[..., 1] / up], -1)
        length = np.sqrt(1 + (shape**2).sum(-1))
        shape = shape / length[..., None]
        kit.write_png(os.path.join(out, f"{name}-colour.png"), kit.to_srgb(level(colour * mix(1.0, shade, 0.75)[..., None], 0.55 if name == "sward" else 0.08)))
        kit.write_png(os.path.join(out, f"{name}-shape.png"), np.dstack([shape * 0.5 + 0.5, height]))
        print(f"ground: {name} {p.size} m, heights {lo:.3f} to {hi:.3f}, mean colour {np.round(kit.to_srgb(colour.mean((0, 1))) * 255)}")


main()
