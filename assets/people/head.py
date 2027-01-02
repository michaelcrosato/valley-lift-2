"""Heads. One sculpture with numbers in it: what differs from person to person is in `Face`.

A head has axes of its own: 0 is between the eyes, at the height of the ears, x to its left as it looks at -z. Hair, hats
and glasses are made in the same axes. `fit` then gives all of it the length and width of this person's face.
"""

import math
from dataclasses import dataclass

import numpy as np

import field as F
from body import smooth, turn

EYE = (0.0318, 0.0, -0.0765)
BALL = 0.0128


@dataclass
class Face:
    skin: str = "#d3a182"
    # 0 a child, 1 a grown-up; and how many of their years one sees, 0 to 1.
    grown: float = 1.0
    years: float = 0.3
    # How much of a man's skull: brow, jaw and neck.
    male: float = 0.0
    wide: float = 1.0
    fat: float = 0.0
    # Millimetres.
    nose_long: float = 0.0
    nose_wide: float = 0.0
    nose_bridge: float = 0.0
    nose_hook: float = 0.0
    jaw: float = 0.0
    chin: float = 0.0
    cheek: float = 0.0
    lips: float = 0.0
    mouth_wide: float = 0.0
    smile: float = 0.0
    brow_up: float = 0.0
    brow_tilt: float = 0.0
    eye_open: float = 0.0
    eye_tilt: float = 1.0
    iris: str = "#5d6b62"
    lip: str = "#a8685c"
    lash: str = "#3a2a22"
    stubble: float = 0.0
    freckles: float = 0.0
    ears: float = 1.0
    neck: float = 0.056
    # How many metres shorter the lower half of the face is than it was sculpted.
    short: float = 0.008
    # A child's head is nearly as big as a grown-up's, on a body that is not.
    big: float = 1.0

    def fit(self, v, n=None):
        """From the axes in which heads are made to how long and wide this one is."""
        v = np.asarray(v, np.float64).copy()
        x, y = v[:, 0], v[:, 1]
        up = lambda y: self.short * smooth(0.0, -0.110, y) * (1 - smooth(-0.135, -0.205, y))
        k = 1 + (self.wide - 1) * smooth(-0.180, -0.095, y)
        e = 0.0005
        steep = 1 + (up(y + e) - up(y - e)) / (2 * e)
        v[:, 0], v[:, 1] = x * k, y + up(y)
        if self.big != 1:
            root = np.array((0, -0.165, 0.010))
            v = root + (v - root) * (1 + (self.big - 1) * smooth(-0.205, -0.125, v[:, 1]))[:, None]
        if n is None:
            return v
        n = np.asarray(n, np.float64) / np.stack([k, steep, np.ones(len(v))], 1)
        return v, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def lid_lines(f, u):
    """The edges of the lids, in millimetres above the middle of the eye, `u` millimetres towards the ear."""
    k = np.clip(1 - (np.asarray(u, np.float32) / 14.2) ** 2, 0, 1)
    lean = np.asarray(u) / 14.2 * f.eye_tilt
    high = (4.5 + f.eye_open) * k**0.72 * (1 - 0.10 * np.asarray(u) / 14.2)
    low = -(4.7 + f.eye_open * 0.3) * k**0.85 * (1 + 0.12 * np.asarray(u) / 14.2)
    return high + lean, low + lean


def sculpt(f, ears=True):
    """The field of a head. Hair and hats lie on one without ears."""
    mm = 0.001
    child = 1 - f.grown
    m, old, fat = f.male, f.years, f.fat

    def bones(p):
        q = F.mirrored(p)
        # Skull.
        d = F.egg(p, (0, 0.034, 0.014), (0.0735, 0.0800, 0.0910))
        d = F.smin(d, F.egg(p, (0, 0.040, -0.026), (0.0630, 0.0570, 0.0615 - 0.002 * m)), 0.03)
        d = F.smin(d, F.egg(p, (0, 0.000, 0.052), (0.058, 0.060, 0.050)), 0.03)
        # Temples go in a little behind the eyes.
        face = F.egg(p, (0, -0.040, -0.040), (0.0485, 0.066 - 0.008 * child, 0.0490))
        d = F.smin(d, face, 0.030)
        # Cheekbones, and the arches that run from them to the ears.
        c = f.cheek * mm
        d = F.smin(d, F.egg(q, (0.0445, -0.0195, -0.0555), (0.0225 + c, 0.0165 + c * 0.5, 0.0215 + c), turn("y", -0.5)), 0.022)
        d = F.smin(d, F.limb(q, (0.055, -0.013, -0.040), (0.0670, -0.006, 0.000), 0.0085, 0.0070), 0.022)
        # Jaw: corner, edge and chin.
        j, h = f.jaw * mm + 0.0045 * m - 0.004 * child, f.chin * mm + 0.0025 * m - 0.007 * child
        corner = (0.0430 + j, -0.0665 - 0.004 * m + 0.006 * child, -0.008)
        point = (0.0125 + 0.004 * m, -0.1035 - h * 0.8, -0.0750 - h * 0.5)
        d = F.smin(d, F.limb(q, corner, point, 0.0125 + 0.0020 * m, 0.0130), 0.026)
        d = F.smin(d, F.limb(q, corner, (0.0590, -0.016, 0.000), 0.0125 + 0.0015 * m, 0.0095), 0.030)
        d = F.smin(d, F.egg(p, (0, -0.1025 - h * 0.8, -0.0785 - h * 0.6), (0.0200 + 0.005 * m, 0.0150, 0.0145)), 0.014)
        # Flesh of the cheeks.
        t = 0.0035 * fat + 0.003 * child
        d = F.smin(d, F.egg(q, (0.0360, -0.0520 - 0.006 * old, -0.0475), (0.0245 + t, 0.0330 + t, 0.0300 + t)), 0.020)
        if fat > 0:
            d = F.smin(d, F.egg(p, (0, -0.108, -0.040), (0.040 + 0.010 * fat, 0.018 + 0.010 * fat, 0.040)), 0.03)
        # Brow.
        up = f.brow_up * mm
        d = F.smin(d, F.limb(q, (0.0110, 0.0175 + up, -0.0880), (0.0460, 0.0205 + up, -0.0670), 0.0065 + 0.0022 * m, 0.0062 + 0.0010 * m), 0.017)
        return d

    def flesh(p):
        q = F.mirrored(p)
        d = bones(p)
        # Hollows for the eyes, deeper towards the nose.
        d = F.smax(d, -F.egg(q, (0.0315, 0.0010, -0.1010), (0.0205, 0.0128 - 0.0010 * m, 0.0165), turn("z", 0.08)), 0.016)
        d = F.smax(d, -F.ball(q, (0.0165, 0.0010, -0.0985), 0.0085), 0.010)
        # Nose.
        long, bridge, wide, hook = f.nose_long * mm - 0.006 * child, f.nose_bridge * mm - 0.003 * child, f.nose_wide * mm, f.nose_hook * mm
        tip = (0, -0.0380 - long * 0.55, -0.1090 - long * 0.55)
        d = F.smin(d, F.limb(p, (0, 0.0135, -0.0860 - bridge * 0.6), (0, -0.0130, -0.0965 - bridge - hook), 0.0066, 0.0070), 0.012)
        d = F.smin(d, F.limb(p, (0, -0.0120, -0.0965 - bridge - hook), tip, 0.0068, 0.0086 + wide * 0.3), 0.010)
        d = F.smin(d, F.ball(p, tip, 0.0095 + wide * 0.35), 0.006)
        wing = (0.0105 + wide * 0.8, -0.0430 - long * 0.4, -0.0985 - long * 0.2)
        d = F.smin(d, F.egg(q, wing, (0.0066 + wide * 0.25, 0.0068, 0.0098)), 0.0065)
        d = F.smin(d, F.limb(q, (0.0085, -0.0250, -0.0920), (0.0135 + wide * 0.5, -0.0400, -0.0885), 0.0075, 0.0085), 0.012)
        d = F.smax(d, -F.egg(q, (0.0062 + wide * 0.5, -0.0500 - long * 0.45, -0.1030 - long * 0.35), (0.0037 + wide * 0.2, 0.0042, 0.0058), turn("y", -0.3)), 0.0030)
        # The mouth sits on a gentle swelling, with a groove above it and one below.
        w, lip = 0.0250 + f.mouth_wide * mm - 0.003 * child, f.lips * mm
        d = F.smin(d, F.egg(p, (0, -0.0720, -0.0790), (0.0265, 0.0195, 0.0168)), 0.016)
        corner = (w, -0.0715 + f.smile * mm, -0.0825)
        d = F.smin(d, F.chain(q, [(0, -0.0676, -0.0952), (0.0060, -0.0660, -0.0952), corner], [0.0042 + lip, 0.0044 + lip, 0.0018], 0.002), 0.0050)
        d = F.smin(d, F.chain(q, [(0, -0.0768 - lip, -0.0938), (0.0090, -0.0762 - lip * 0.8, -0.0922), corner], [0.0052 + lip, 0.0047 + lip, 0.0016], 0.002), 0.0050)
        d = F.smax(d, -F.chain(q, [(0, -0.0716, -0.1005), (0.0070, -0.0712, -0.0995), (w + 0.001, -0.0715 + f.smile * mm, -0.0855)], [0.0011, 0.0011, 0.0010]), 0.0030)
        d = F.smax(d, -F.limb(p, (0, -0.0520, -0.1045), (0, -0.0610, -0.1020), 0.0026, 0.0030), 0.005)
        d = F.smax(d, -F.egg(p, (0, -0.0880, -0.1000), (0.0150, 0.0040, 0.0085)), 0.010)
        if old > 0.15:
            d = F.smin(d, F.egg(q, (0.0380, -0.0770, -0.0560), (0.0120, 0.0150, 0.0170)), 0.010 + 0.010 * old)
            # What years leave: from the nose round the mouth, under the eyes, beside them, and on the forehead.
            d = d + carve(q, [(0.0150 + wide, -0.0385), (0.0215, -0.0480), (0.0280, -0.0600), (0.0300, -0.0740)], 0.0030, 0.0030 * old)
            d = d + carve(q, [(0.0170, -0.0110), (0.0255, -0.0170), (0.0350, -0.0175), (0.0430, -0.0125)], 0.0022, 0.0018 * old)
            d = d + carve(q, [(0.0255, -0.0790), (0.0275, -0.0880)], 0.0026, 0.0015 * old)
            for y, x in ((0.0060, 0.0580), (0.0000, 0.0600), (-0.0065, 0.0585)):
                d = d + carve(q, [(0.0490, y * 0.5), (x, y * 1.6)], 0.0012, 0.0011 * old)
            for i, y in enumerate((0.0400, 0.0505, 0.0610)):
                d = d + carve(q, [(0, y - 0.0010 * i), (0.018, y + 0.0020), (0.040, y - 0.0035)], 0.0016, 0.0011 * old * (1 - 0.2 * i))
            d = d + carve(q, [(0.0048, 0.0125), (0.0062, 0.0250)], 0.0016, 0.0016 * old)
        # Lids lie on the ball of the eye.
        e = q - np.array(EYE, np.float32)
        r = np.linalg.norm(e, axis=1)
        # Below, they go over into the cheek without a step.
        d = F.smin(d, r - 0.0142, 0.0050 + 0.0060 * smooth(-0.002, -0.009, e[:, 1]))
        # The fold above the upper lid.
        crease = 9.0 + f.eye_open - 2.2 * old
        d = F.smax(d, -F.chain(q, [(EYE[0] + x * mm, (crease - 0.028 * (x - 1) ** 2 + x / 14 * f.eye_tilt) * mm, EYE[2] - math.sqrt(max(0.0148**2 - ((crease - 0.028 * (x - 1) ** 2) * mm) ** 2 - (x * mm * 0.8) ** 2, 0)) - 0.0004) for x in (-10, -5, 0, 5, 10, 13)], [0.0004, 0.0008, 0.0010, 0.0010, 0.0008, 0.0004]), 0.0022)
        # And the opening between them, down to just under the surface of the eyeball.
        u, v = e[:, 0] / mm, e[:, 1] / mm
        high, low = lid_lines(f, u)
        gap = np.maximum(np.maximum(v - high, low - v), np.abs(u) - 14.0) * mm
        hole = np.maximum(np.maximum(gap, BALL - 0.0016 - r), e[:, 2])
        d = F.smax(d, -hole, 0.0010)
        return d

    def ear(p):
        q = F.mirrored(p) - np.array((0.0715, -0.012, 0.0085), np.float32)
        # Laid back, and out from the head by a little.
        q = F.turned(q, turn("y", 0.42) @ turn("x", -0.16))
        s = f.ears
        o = F.egg(q, (0.004, 0, 0.002), (0.0050 * s, 0.0300 * s, 0.0180 * s))
        # Its rim, the bowl within it, and the lobe.
        a = np.sqrt((q[:, 1] / 0.0285) ** 2 + ((q[:, 2] - 0.002) / 0.0170) ** 2)
        rim = np.sqrt(((a - 0.88) * 0.021) ** 2 + (q[:, 0] - 0.0062) ** 2) - 0.0026
        rim = np.where(q[:, 1] < -0.016, rim + (-0.016 - q[:, 1]) * 0.3, rim)
        o = F.smin(o, rim, 0.0025)
        o = F.smax(o, -F.egg(q, (0.0110, -0.004, -0.002), (0.0075, 0.0130, 0.0085)), 0.004)
        o = F.smin(o, F.egg(q, (0.003, -0.0265, -0.004), (0.0042, 0.0080, 0.0075)), 0.004)
        return o

    def head(p):
        d = flesh(p)
        if not ears:
            return d
        near = np.abs(p[:, 0]) > 0.050
        if near.any():
            o = np.full(len(p), F.FAR, np.float32)
            o[near] = ear(p[near])
            d = F.smin(d, o, 0.0060)
        return d

    return head


def carve(q, way, wide, deep):
    """A line pressed into the face, seen from the front: its corners are (x, y)."""
    front = smooth(-0.040, -0.060, q[:, 2])
    p = q[:, :2]
    best = np.full(len(q), 1.0, np.float32)
    for i in range(len(way) - 1):
        a, b = np.asarray(way[i], np.float32), np.asarray(way[i + 1], np.float32)
        ab = b - a
        t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
        # It runs out at both ends.
        k = (i + t) / (len(way) - 1)
        off = np.linalg.norm(p - a - np.outer(t, ab), axis=1)
        best = np.minimum(best, off + wide * 1.6 * np.maximum(np.abs(k * 2 - 1) - 0.55, 0) / 0.45)
    return deep * np.exp(-((best / wide) ** 2)) * front


# ---- what one sees


def colours(f, p, n):
    """The colour of skin at places in the axes of the head."""
    from solid import hexc

    q = np.abs(p[:, 0])
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    base = np.tile(hexc(f.skin), (len(p), 1))
    front = smooth(-0.045, -0.075, z)

    def spot(c, r, much, tint):
        nonlocal base
        a = much * np.exp(-(((q - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2)) * front
        base = base * (1 - a[:, None]) + base * np.asarray(tint) * a[:, None]

    dark = float(np.mean(hexc(f.skin))) < 0.5
    red = np.array((1.05, 0.80, 0.76)) if not dark else np.array((1.08, 0.88, 0.82))
    spot((0.040, -0.032), (0.022, 0.017), 0.44, red)
    spot((0.0, -0.040), (0.014, 0.011), 0.42, red)
    spot((0.0, -0.100), (0.016, 0.010), 0.25, red)
    # Thin and shaded round the eyes.
    spot((0.030, -0.001), (0.018, 0.011), 0.10 + 0.22 * f.years, (0.88, 0.80, 0.80))
    # Ears are redder.
    e = smooth(0.070, 0.077, q) * smooth(0.03, 0.0, np.abs(z - 0.012))
    base = base * (1 - 0.45 * e[:, None]) + base * red * 0.45 * e[:, None]
    if f.stubble > 0:
        a = smooth(-0.036, -0.062, y + 0.35 * np.maximum(q - 0.030, 0)) * smooth(0.012, -0.012, z) * smooth(-0.140, -0.118, y)
        a = a * (1 - np.exp(-((q / 0.020) ** 2 + ((y + 0.0715) / 0.007) ** 2)))
        base = base * (1 - f.stubble * a[:, None] * np.array((0.42, 0.34, 0.26)))
    # Lips.
    w = 0.0250 + f.mouth_wide * 0.001 - 0.003 * (1 - f.grown)
    k = np.clip(q / w, 0, 1.2)
    mid = -0.0715 + f.smile * 0.001 * smooth(0.4, 1, k)
    high = mid + (0.0078 + f.lips * 0.001) * np.clip(1 - k**1.6, 0, 1) * (1 - 0.16 * np.exp(-((q / 0.003) ** 2)))
    low = mid - (0.0102 + f.lips * 0.0015) * np.clip(1 - k**2.0, 0, 1)
    a = smooth(-0.0010, 0.0010, np.minimum(high - y, y - low)) * smooth(-0.070, -0.080, z)
    lip = hexc(f.lip) * np.where(y > mid, 0.90, 1.04)[:, None]
    base = base * (1 - 0.85 * a[:, None]) + lip * 0.85 * a[:, None]
    line = np.exp(-(((y - mid) / 0.0010) ** 2)) * smooth(1.06, 0.96, k) * smooth(-0.075, -0.082, z)
    base = base * (1 - 0.72 * line[:, None])
    # Nostrils.
    wide, long = f.nose_wide * 0.001, f.nose_long * 0.001 - 0.006 * (1 - f.grown)
    a = np.exp(-(((q - 0.0062 - wide * 0.5) / 0.0036) ** 2 + ((y + 0.0485 + long * 0.45) / 0.0034) ** 2)) * smooth(-0.090, -0.096, z)
    base = base * (1 - 0.75 * a[:, None])
    # Red along the edges of the lids.
    e = np.stack([q, y, z], 1) - np.array(EYE)
    up, lo = lid_lines(f, e[:, 0] * 1000)
    r = np.linalg.norm(e, axis=1)
    inside = smooth(0.0142, 0.0134, r) * smooth(-0.070, -0.078, z)
    base = base * (1 - 0.20 * inside[:, None] * np.array((0.4, 1.0, 1.0)))
    return np.clip(base, 0, 1)


# ---- eyes

IRIS = 30.0
RINGS = (0, 10.5, 12.0, 20, IRIS - 3.5, IRIS, IRIS + 3.5, 46, 64, 100)
AROUND = 16


def eyeball(f):
    """One eye that looks at -z, from its own middle: corners, triangles, colours. Whoever wears it paints the shade of
    the upper lid on it, so it is dark above."""
    from solid import hexc

    iris, v, c = hexc(f.iris), [], []
    white = np.array((0.70, 0.665, 0.635))
    for a in RINGS:
        r = math.radians(a)
        t = np.linspace(0, 2 * math.pi, AROUND, endpoint=False)
        # The clear part over the iris stands out a little.
        out = BALL * (1 + 0.055 * float(smooth(IRIS + 4, 0, a)))
        ring = np.stack([np.sin(r) * np.cos(t), np.sin(r) * np.sin(t), -np.full(AROUND, np.cos(r))], 1) * out
        if a <= 10.5:
            col = np.tile((0.02, 0.02, 0.02), (AROUND, 1))
        elif a < IRIS - 1:
            # Lighter below, where light that comes through from above falls on it.
            col = iris * (0.75 + 0.55 * np.clip(-np.sin(t) * 0.6 + 0.3, 0, 1) * (a > 15))[:, None]
        elif a <= IRIS:
            col = np.tile(iris * 0.38, (AROUND, 1))
        else:
            col = np.tile(white * (1, 1 - 0.0016 * (a - 40), 1 - 0.0022 * (a - 40)) if a > 40 else white * 0.97, (AROUND, 1))
        shade = 1 - 0.70 * smooth(-0.0008, 0.0050, ring[:, 1]) - 0.20 * smooth(-0.0022, -0.0050, ring[:, 1])
        v.append(ring)
        c.append(np.clip(col * shade[:, None], 0, 1))
    n = len(RINGS)
    q = [(i * AROUND + j, i * AROUND + (j + 1) % AROUND, (i + 1) * AROUND + (j + 1) % AROUND, (i + 1) * AROUND + j) for i in range(n - 1) for j in range(AROUND)]
    v = np.concatenate(v)
    return v, F.triangles(np.array(q)), np.concatenate(c), F_unit(v)


def F_unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)


def lashes(f, side):
    """The dark lines along the lids of one eye, from its middle. They lie on the lids like a fold of dark cloth."""
    from solid import hexc

    out = []
    dark = hexc(f.lash)
    for upper in (True, False):
        us = np.linspace(-13.2, 13.8, 12)
        high, low = lid_lines(f, us)
        edge = high if upper else low
        k = np.clip(1 - np.abs(us / 14.0) ** 3, 0.03, 1)
        # Longest towards the ear.
        long = (1.5 + 0.9 * smooth(-4, 12, us)) * k if upper else 0.7 * k
        rows = []
        for t in (0.0, 1.0):
            y = edge + (-0.35 if upper else 0.25) + (long if upper else -long) * t * (1 if upper else 1)
            r = 13.9 + (1.5 if upper else 0.55) * t
            z = -np.sqrt(np.maximum(r * r - us**2 * 0.92 - y**2, 1.0))
            rows.append(np.stack([us, y, z - (0.35 if upper else 0.1)], 1))
        v = np.concatenate(rows) * 0.001
        v[:, 0] *= side
        m = len(us)
        q = np.array([(i, i + 1, m + i + 1, m + i) for i in range(m - 1)])
        c = np.tile(dark if upper else dark * 0.5 + hexc(f.skin) * 0.35, (len(v), 1))
        out.append((v, F.triangles(q if (side > 0) == upper else q[:, ::-1]), c, np.tile((0, 0.35, -0.94), (len(v), 1))))
    return out
