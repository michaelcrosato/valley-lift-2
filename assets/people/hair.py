"""Hair: a mass that lies on the skull, with grooves along the way it is combed, and loose locks on top of it.

Everything is in the axes of the head (head.py). Which way hair lies follows from where it is gathered: at a bun, at the
root of a braid, at two plaits, or nowhere, and then it falls from the crown.
"""

import math

import numpy as np

import field as F
from body import smooth

MIDDLE = np.array((0, 0.030, 0.012))


def unit(a):
    a = np.asarray(a, np.float64)
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


# ---- noise along one line, for grooves


def ripple(x, seed, period=None):
    """Smooth noise between -1 and 1 over a line."""
    i = np.floor(x).astype(np.int64)
    t = x - i
    if period:
        a, b = i % period, (i + 1) % period
    else:
        a, b = i & 1023, (i + 1) & 1023
    r = np.random.default_rng(seed).uniform(-1, 1, max(period or 0, 1024))
    t = t * t * (3 - 2 * t)
    return r[a] * (1 - t) + r[b] * t


# ---- where it grows

# Round the head from the forehead (0) past the ear (90) to the nape (180): how far down it grows, metres.
LINE = {
    "woman": ((0, 0.0690), (18, 0.0680), (34, 0.0580), (48, 0.0370), (60, 0.0140), (72, -0.0060), (80, -0.0100), (88, 0.0130), (102, 0.0100), (114, -0.0280), (140, -0.0560), (180, -0.0600)),
    "man": ((0, 0.0700), (16, 0.0720), (30, 0.0700), (44, 0.0440), (56, 0.0150), (70, -0.0170), (80, -0.0230), (88, 0.0120), (102, 0.0100), (114, -0.0260), (140, -0.0520), (180, -0.0570)),
    # High above the temples, and thin on top.
    "old": ((0, 0.0860), (16, 0.0900), (30, 0.0860), (44, 0.0560), (56, 0.0200), (70, -0.0150), (80, -0.0200), (88, 0.0120), (102, 0.0100), (114, -0.0260), (140, -0.0520), (180, -0.0570)),
}


def grows(p, line, seed=0, rough=0.0022):
    """How far above the edge of the hair a place is, metres. `line` is a name, or a function that says it."""
    if callable(line):
        return line(p)
    a = np.degrees(np.arctan2(np.abs(p[:, 0]), -(p[:, 2] - 0.006)))
    x, y = np.array(LINE[line]).T
    edge = np.interp(a, x, y)
    edge = edge + rough * ripple(a * 0.55 + np.sign(p[:, 0]) * 40 + 200, seed + 5) + rough * 0.6 * ripple(a * 1.7 + np.sign(p[:, 0]) * 90 + 400, seed + 6)
    return p[:, 1] - edge


class Combed:
    """Which way hair lies. All strands run from one pole to another, like the lines between two magnets: from a place
    in the face, or from the crown, to where they are gathered. A head may have a pair of poles for each half; then it
    parts in the middle."""

    def __init__(self, *poles):
        self.poles = [(self._flat(np.asarray(a, np.float64)[None])[0], self._flat(np.asarray(b, np.float64)[None])[0]) for a, b in poles]
        self.ends = [np.asarray(b, np.float64) for a, b in poles]

    @staticmethod
    def _flat(p):
        """The skull laid out flat, seen from under the chin, as complex numbers: circles stay circles."""
        d = unit((np.asarray(p, np.float64) - MIDDLE) / (0.076, 0.082, 0.092))
        # The one place that is infinitely far away is inside the neck.
        up = d[:, 1] * 0.94 - d[:, 2] * 0.34
        back = d[:, 2] * 0.94 + d[:, 1] * 0.34
        n = np.sqrt(d[:, 0] ** 2 + up**2 + back**2)
        return (d[:, 0] / n + 1j * back / n) / np.maximum(1.0 + up / n, 0.02)

    def _half(self, p):
        return np.zeros(len(p), int) if len(self.poles) == 1 else (p[:, 0] > 0).astype(int)

    def frame(self, p):
        """For every place: metres across the strands, metres along them, and which pair of poles it belongs to."""
        p = np.asarray(p, np.float64)
        z, which = self._flat(p), self._half(p)
        across, along = np.zeros(len(p)), np.zeros(len(p))
        for k, (a, b) in enumerate(self.poles):
            on = which == k
            w = (z[on] - a) / np.where(np.abs(z[on] - b) < 1e-6, 1e-6, z[on] - b)
            across[on] = np.angle(w) * 0.075
            along[on] = np.log(np.maximum(np.abs(w), 1e-6)) * 0.060
        return across, along, which

    def way(self, p):
        """The direction strands take there."""
        p = np.asarray(p, np.float64)
        e = 0.0015
        g = np.zeros_like(p)
        own = self._half(p)
        for i in range(3):
            o = np.zeros(3)
            o[i] = e
            hi, lo = p + o, p - o
            # Both sides of the parting are seen from the side on which the place itself is.
            for q in (hi, lo):
                q[:, 0] = np.where((own == 1) & (q[:, 0] <= 0), 1e-5, np.where((own == 0) & (q[:, 0] > 0) & (len(self.poles) > 1), -1e-5, q[:, 0]))
            g[:, i] = self.frame(hi)[1] - self.frame(lo)[1]
        return unit(g)


def mass(head, comb, line, thick, seed, groove=0.0024, part=0.0, extra=None, fine=1.0):
    """The field of hair that lies on a head. `thick` is a number, or a function of place, of the hair at its fullest."""

    def f(p):
        d = head(p)
        g = grows(p, line, seed)
        u, v, which = comb.frame(p)
        u = u + 0.0022 * ripple(v * 55 + which * 7, seed + 1) + which * 3.1
        full = thick(p) if callable(thick) else thick
        # Locks of different width: high in the middle and deep between them.
        k = 0.55 * ripple(u * 95 * fine, seed + 2) + 0.45 * ripple(u * 210 * fine, seed + 3)
        cut = np.abs(ripple(u * 60 * fine, seed + 4)) ** 0.5
        # At the forehead it begins thin; round the ears and in the neck it is full at once.
        ramp = 0.016 + 0.018 * smooth(-0.03, -0.075, p[:, 2])
        h = full * smooth(-0.002, ramp, g) ** 0.75 + (k * groove + (cut - 0.75) * groove * 1.2) * smooth(-0.001, 0.014, g)
        if part > 0:
            h = h - part * np.exp(-((p[:, 0] / 0.0035) ** 2)) * smooth(-0.04, 0.02, p[:, 1]) * smooth(0.075, 0.03, p[:, 2])
        # However deep a groove is, the skin does not show in it.
        h = np.maximum(h, 0.0022 * smooth(0.0, 0.005, g))
        h = np.where(g < 0, -0.0015 + np.maximum(g, -0.02) * 0.25, h)
        out = d - h
        return out if extra is None else extra(p, out)

    return f


def shade(p, comb, colour, seed, deep=0.0, line=None, fine=1.0):
    """Colours for hair: streaks along the strands, darker in the grooves and at the roots."""
    u, v, which = comb.frame(p)
    u = u + 0.0022 * ripple(v * 55 + which * 7, seed + 1) + which * 3.1
    k = 0.55 * ripple(u * 95 * fine, seed + 2) + 0.45 * ripple(u * 210 * fine, seed + 3)
    cut = np.abs(ripple(u * 60 * fine, seed + 4)) ** 0.5
    c = 0.90 + 0.13 * k + 0.22 * (cut - 0.75) + 0.05 * ripple(u * 400, seed + 7)
    if line is not None:
        c = c * (0.80 + 0.20 * smooth(0.0, 0.025, grows(p, line, seed)))
    return np.clip(np.asarray(colour)[None] * (c - deep)[:, None], 0, 1)


# ---- loose pieces. A piece is (corners, triangles, colours, normals, uv): uv in metres, along the strands upwards

ARC = np.linspace(-1, 1, 3)


def joined(pieces):
    """Several pieces as one."""
    at, out = 0, []
    for v, f, *_ in pieces:
        out.append(f + at)
        at += len(v)
    return (np.concatenate([p[0] for p in pieces]), np.concatenate(out), *(np.concatenate([p[i] for p in pieces]) for i in (2, 3, 4)))


def ribbons(paths, outs, wide, colours, thick=0.30, dark=0.72, tip=0.08, root=0.55):
    """Locks of hair along paths of shape (steps, n, 3): arched across, narrow at the tip. `outs` point away from the
    head, `wide` and `colours` are one per lock."""
    paths, outs = np.asarray(paths, np.float64), np.asarray(outs, np.float64)
    m, n = paths.shape[:2]
    t = np.linspace(0, 1, m)
    way = unit(np.gradient(paths, axis=0))
    out = unit(outs - way * (outs * way).sum(-1, keepdims=True))
    side = np.cross(way, out)
    shape = np.minimum(1.0, np.maximum(tip, 1.25 * (1 - t) ** 0.6)) * (root + (1 - root) * smooth(0, 0.25, t))
    w = shape[:, None] * np.broadcast_to(np.asarray(wide, np.float64), (n,))[None]
    long = np.concatenate([np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(paths, axis=0), axis=-1), axis=0)])
    colours = np.broadcast_to(np.asarray(colours, np.float64), (n, 3))
    v, c, uv, nn = [], [], [], []
    for a in ARC:
        v.append(paths + side * (a * w * 0.5)[..., None] + out * ((1 - a * a) * thick * w)[..., None])
        nn.append(unit(out + side * a * 0.9))
        c.append(colours[None] * (dark + (1 - dark) * (1 - a * a) + 0.06 * t[:, None, None]))
        uv.append(np.stack([a * w * 0.5 + np.arange(n)[None] * 0.013, long], -1))
    k = len(ARC)
    # Corners in the order lock, step, across.
    v, c, uv, nn = (np.stack(x, 2).transpose(1, 0, 2, 3).reshape(n * m * k, -1) for x in (v, c, uv, nn))
    q = np.array([(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(m - 1) for j in range(k - 1)])
    q = (q[None] + (np.arange(n) * m * k)[:, None, None]).reshape(-1, 4)
    return v, F.triangles(q), np.clip(c, 0, 1), nn, uv


def grown(head, roots, way, long, lift, steps=7, sag=0.0, curl=0.0, seed=0, hug=True):
    """Paths that start on the head and lie along it, all at once: (steps, n, 3), and what is outwards there. Every step
    goes the way `way` says. With `hug` they stay `lift` above the skin; without it `sag` may take them off."""
    rng = np.random.default_rng(seed)
    p = np.atleast_2d(np.asarray(roots, np.float64)).copy()
    n = len(p)
    step = (np.broadcast_to(np.asarray(long, np.float64), (n,)) / (steps - 1))[:, None]
    wob = rng.uniform(-1, 1, (n, 3)) * curl
    pts, outs, v = [], [], None
    for i in range(steps):
        t = i / (steps - 1)
        d = F._run(head, p.astype(np.float32)).astype(np.float64)
        g = F.slope(head, p, 0.002)
        h = lift(t) if callable(lift) else lift
        on = np.ones(n, bool) if hug or i == 0 else d < h
        p[on] += (g * (h - d)[:, None])[on]
        pts.append(p.copy())
        outs.append(g)
        w = np.asarray(way(p) if callable(way) else np.broadcast_to(way, (n, 3)), np.float64) + wob * t + np.array((0, -1, 0)) * sag * t
        w = unit(w)
        near = (d < h + 0.006) if not hug else np.ones(n, bool)
        w = np.where(near[:, None], unit(w - g * (w * g).sum(1, keepdims=True)), w)
        v = w if v is None else unit(v * 0.45 + w * 0.55)
        p = p + v * step
    return np.array(pts), np.array(outs)


def tones(colour, n, rng, much=0.12):
    return np.clip(np.asarray(colour)[None] * rng.uniform(1 - much, 1 + much, (n, 1)), 0, 1)


def around(line, a, up=0.0):
    """Places a little outside the head at angles `a` round it (radians from the forehead), `up` metres above the edge
    of the hair. To be settled onto a head."""
    x, y = np.array(LINE[line]).T
    e = np.interp(np.abs(np.degrees(a)), x, y) + up
    return np.stack([0.078 * np.sin(a), e, 0.006 - 0.093 * np.cos(a)], 1)


def wisps(base, comb, line, colour, rng, many=60, long=(0.07, 0.15), wide=(0.006, 0.011), ends=(-2.0, 2.0), up=(0.004, 0.045), lift=0.0011, seed=0):
    """Locks that lie on the combed mass from its edge towards where it is gathered."""
    a = rng.uniform(*ends, many)
    roots = F.settle(base, around(line, a, rng.uniform(*up, many)), 14, 0.001)
    path, outs = grown(base, roots, comb.way, rng.uniform(*long, many), lambda t: lift * (math.sin(math.pi * min(1, t * 1.1)) - 0.35), 7, curl=0.10, seed=seed)
    return ribbons(path, outs, rng.uniform(*wide, many), tones(colour, many, rng), 0.12, 0.70, 0.30)


def fringe(skin, base, comb, line, colour, rng, many=80, long=(0.018, 0.034), wide=(0.0028, 0.0050), end=1.15, up=(-0.0050, 0.0010), lift=0.0004, seed=0):
    """Short fine hairs along the edge, so that it has no edge. Hair that is combed back begins a little before it;
    where it falls over the forehead they have to begin in it (`up`)."""
    a = np.linspace(-end, end, many) + rng.uniform(-0.4, 0.4, many) * 2 * end / many
    both = lambda p: np.minimum(skin(p), base(p))
    roots = F.settle(both, around(line, a, rng.uniform(*up, many)), 14, 0.001)
    path, outs = grown(both, roots, comb.way, rng.uniform(*long, many), lambda t: lift, 5, curl=0.12, seed=seed)
    return ribbons(path, outs, rng.uniform(*wide, many), tones(colour, many, rng) * 0.92, 0.10, 0.75, 0.15, 0.25)


def loose(skin, roots, way, colour, rng, long=(0.05, 0.09), wide=0.0032, lift=0.002, sag=0.8, curl=0.25, steps=8, seed=0):
    """Hairs that have come undone."""
    n = len(roots)
    path, outs = grown(skin, roots, way, rng.uniform(*long, n), lift, steps, sag, curl, seed, hug=False)
    return ribbons(path, outs, wide, tones(colour, n, rng), 0.30, 0.70, 0.10)


def braid(path, wide, colour, seed=0, turns=None, back=(0, 0, 1), tie="#5a3b2a", around=6):
    """Three strands over and under each other along a path, a tie, and a brush of loose ends."""
    from solid import hexc

    path = np.asarray(path, np.float64)
    at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    long = at[-1]
    turns = turns or long / (wide * 1.9)
    n = int(turns * 10)
    s = np.linspace(0, 1, n)
    mid = np.stack([np.interp(s * long, at, path[:, i]) for i in range(3)], 1)
    way = unit(np.gradient(mid, axis=0))
    b = np.tile(back, (n, 1)).astype(np.float64)
    b = unit(b - way * (b * way).sum(1, keepdims=True))
    side = np.cross(way, b)
    w = wide * (1 - 0.38 * s) * (0.75 + 0.25 * smooth(0, 0.10, s))
    out = []
    for k in range(3):
        a = 2 * math.pi * (s * turns + k / 3)
        c = mid + side * (np.sin(a) * w * 0.29)[:, None] + b * (np.sin(2 * a) * w * 0.17)[:, None]
        out.append(rope(c, w * 0.285, np.asarray(colour) * (0.93 + 0.06 * k), around, 0.52, side, b))
    end, d = mid[-1], way[-1]
    out.append(rope(np.array([end - d * 0.007, end - d * 0.003, end + d * 0.004, end + d * 0.008]), np.array([0.9, 1.15, 1.15, 0.9]) * w[-1] * 0.36, hexc(tie), 8, 0.8, side[-4:], b[-4:]))
    rng = np.random.default_rng(seed)
    a = 2 * math.pi * np.arange(9) / 9
    o = side[-1] * np.cos(a)[:, None] + b[-1] * np.sin(a)[:, None]
    tail = np.stack([end + o * w[-1] * 0.10, end + d * 0.014 + o * w[-1] * 0.26, end + d * (0.036 + 0.014 * rng.random((9, 1))) + o * w[-1] * 0.22])
    out.append(ribbons(tail, np.broadcast_to(o, (3, 9, 3)), w[-1] * 0.42, tones(colour, 9, rng), tip=0.15))
    return joined(out)


def rope(c, r, colour, sides=8, dark=0.55, side=None, b=None):
    """A strand along places, darker where it lies against others."""
    n = len(c)
    way = unit(np.gradient(c, axis=0))
    ref = side if side is not None else np.tile((1.0, 0, 0), (n, 1))
    ref = unit(ref - way * (ref * way).sum(1, keepdims=True))
    up = np.cross(ref, way)
    t = np.linspace(0, 2 * math.pi, sides + 1)
    ring = np.cos(t)[None, :, None] * ref[:, None] + np.sin(t)[None, :, None] * up[:, None]
    r = np.broadcast_to(np.asarray(r, np.float64), (n,))
    v = (c[:, None] + ring * r[:, None, None]).reshape(-1, 3)
    # What looks into the middle of the braid lies in the dark.
    mid = c if b is None else c - np.stack([np.convolve(np.pad(c[:, i], 12, mode="edge"), np.ones(25) / 25, "valid") for i in range(3)], 1)
    away = (ring * unit(mid)[:, None]).sum(-1) if b is not None else np.ones(ring.shape[:2])
    lit = dark + (1 - dark) * smooth(-0.9, 0.55, away)
    u = t / (2 * math.pi)
    streak = 1 + 0.10 * ripple(np.arange(sides + 1) * 1.7, 77, sides)[None]
    col = (np.asarray(colour)[None, None] * (lit * streak)[..., None]).reshape(-1, 3)
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    uv = np.stack([np.broadcast_to(u * 2 * math.pi * r.mean(), (n, sides + 1)), np.broadcast_to(long[:, None], (n, sides + 1))], -1).reshape(-1, 2)
    k = sides + 1
    q = np.array([(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n - 1) for j in range(sides)])
    f = F.triangles(q)
    # Whichever way round it came out, its faces look away from the strand.
    a, e, g = (v[f[0, i]] for i in range(3))
    if np.dot(np.cross(e - a, g - a), ring.reshape(-1, 3)[f[0, 0]]) < 0:
        f = f[:, ::-1]
    return v, f, np.clip(col, 0, 1), ring.reshape(-1, 3), uv


def brow_line(f, k, high=0.0, arch=0.0, tilt=0.0):
    """How far above the eyes a brow is, `k` of the way along it. Highest is two thirds of the way out."""
    rise = (0.0014 + arch) * smooth(0.0, 0.64, k) - 0.0032 * smooth(0.64, 1.05, k)
    return 0.0182 + f.brow_up * 0.001 + high + rise + tilt * (0.5 - k)


BROW = (0.0118, 0.0315)


def under_brows(p, c, f, colour, thick=1.0, **how):
    """The same brows on the skin: between the hairs, and all there is of them from further away."""
    k = (np.abs(p[:, 0]) - BROW[0]) / BROW[1]
    off = (p[:, 1] - brow_line(f, np.clip(k, 0, 1), **how)) / (0.0034 * thick * (1 - 0.55 * np.clip(k, 0, 1)))
    a = 0.80 * np.exp(-(off**2)) * smooth(-0.06, 0.10, k) * smooth(1.05, 0.85, k) * smooth(-0.045, -0.060, p[:, 2])
    return c * (1 - a[:, None]) + np.asarray(colour) * a[:, None]


def brows(head, f, colour, thick=1.0, seed=0, **how):
    """Two brows out of short hairs that lie along them."""
    rng = np.random.default_rng(seed)
    rows, many = 4, 15
    row = np.repeat(np.arange(rows), many) / (rows - 1) * 2 - 1
    k = (np.tile(np.arange(many), rows) + rng.uniform(-0.35, 0.35, rows * many)) / (many - 1)
    x = BROW[0] + BROW[1] * 0.92 * k
    y = brow_line(f, k, **how) + row * 0.0026 * thick * (1 - 0.65 * np.clip(k, 0, 1))
    # Up at the nose, along the brow in the middle, and down at its end. Those above and below lean towards each other.
    a = np.radians(np.interp(k, (0, 0.16, 0.5, 0.75, 1), (66, 26, 9, -5, -17)) - 9 * row + rng.uniform(-5, 5, len(k)))
    out = []
    for s in (-1, 1):
        p = F.settle(head, np.stack([s * x, y, np.full(len(x), -0.093)], 1), 6, 0.001)
        w = np.stack([s * np.cos(a), np.sin(a), np.zeros(len(x))], 1)
        path, outs = grown(head, p, w, 0.0080 * (1 - 0.15 * k), 0.0002, 3)
        out.append(ribbons(path, outs, 0.0021 * thick * (1 - 0.25 * k), tones(colour, len(x), rng, 0.12), 0.20, 0.80, 0.25))
    return joined(out)


def beard_line(low=-0.132, cheek=0.0, chin_only=False):
    """Where a beard grows: on the jaw, round the mouth, and down to the throat."""

    def g(p):
        q, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        top = np.interp(q, (0, 0.014, 0.026, 0.040, 0.055, 0.066, 0.075), (-0.0535, -0.0530, -0.0545, -0.0600 + cheek, -0.0420 + cheek, -0.0080, 0.004))
        top = top + 0.0012 * ripple(q * 700, 31)
        lips = (np.sqrt((q / 0.0275) ** 2 + ((y + 0.0735) / 0.0098) ** 2) - 1) * 0.0095
        back = 0.004 + 0.35 * np.minimum(y + 0.05, 0) - z
        d = np.minimum(np.minimum(top - y, y - low - 0.20 * np.maximum(z + 0.06, 0)), back)
        return np.where(z < -0.055, np.minimum(d, lips), d)

    return g


def moustache(skin, colour, seed=0, long=0.026, thick=1.0, droop=0.5):
    """Hairs from under the nose outwards over the upper lip."""
    rng = np.random.default_rng(seed)
    out = []
    for s in (-1, 1):
        for row in range(3):
            n = 13
            k = (np.arange(n) + rng.uniform(-0.3, 0.3, n)) / (n - 1)
            roots = np.stack([s * (0.0015 + 0.0200 * k), -0.0545 - 0.0030 * k - 0.0028 * row, np.full(n, -0.100)], 1)
            roots = F.settle(skin, roots, 8, 0.001)
            way = np.stack([np.full(n, s * (0.65 + 0.25 * row)), -0.55 - droop * k + 0.25 * row, np.zeros(n)], 1)
            path, outs = grown(skin, roots, way, long * rng.uniform(0.75, 1.1, n) * (1 - 0.35 * np.abs(k - 0.4)), lambda t: (0.0042 - 0.0008 * row) * thick * math.sin(math.pi * min(1, 0.25 + t * 0.7)), 5, curl=0.10, seed=seed + row + s)
            out.append(ribbons(path, outs, 0.0052 * thick, tones(colour, n, rng, 0.14), 0.35, 0.66, 0.15))
    return joined(out)


def bun(at, r, colour, seed=0):
    """Hair wound up on the back of the head: a strand that goes round and round."""
    rng = np.random.default_rng(seed)
    out = []
    a, d = np.asarray(at, np.float64), unit((0, 0.10, 1.0))
    e1 = unit(np.cross((0, 1, 0), d))
    e2 = np.cross(d, e1)
    for ring, (rr, up, turns) in enumerate(((0.80, 0.20, 1.02), (0.42, 0.62, 1.02), (0.05, 0.86, 0.2))):
        n = 20 if ring < 2 else 5
        t = np.linspace(0, 2 * math.pi * turns, n) + ring * 1.3
        wob = 1 + 0.05 * np.sin(t * 3 + ring)
        c = a + (np.cos(t)[:, None] * e1 + np.sin(t)[:, None] * e2) * (r * rr * wob)[:, None] + d * (r * up + 0.10 * r * np.sin(t * 0.5 + ring))[:, None]
        # Three thinner strands twisted together look like hair, one thick one like a rope.
        for k in range(3):
            b = t * 2.2 + 2 * math.pi * k / 3
            rad = unit(np.cos(t)[:, None] * e1 + np.sin(t)[:, None] * e2)
            o = (rad * np.cos(b)[:, None] + d * np.sin(b)[:, None]) * r * 0.16
            out.append(rope(c + o, r * 0.215, np.asarray(colour) * (0.90 + 0.09 * k), 6, 0.55))
    return joined(out)
