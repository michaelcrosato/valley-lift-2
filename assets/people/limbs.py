"""Hands and boots."""

import math

import numpy as np

import field as F
from body import WRIST, smooth, turn

# ---- hands. In the axes of a right forearm that hangs down from its elbow at 0: the palm looks at the thigh (-x), the
# thumb is ahead (-z). What the hand holds lies along z through (0, -GRIP, 0).

# Where the fingers begin, how long their three parts are, how thick, and how far each part is curled, degrees.
FINGERS = (
    ((0.0185, -0.3165, -0.0310), (0.044, 0.026, 0.021), 0.0094, (24, 78, 112)),
    ((0.0205, -0.3215, -0.0105), (0.049, 0.030, 0.022), 0.0097, (28, 84, 118)),
    ((0.0200, -0.3185, 0.0100), (0.045, 0.028, 0.022), 0.0092, (34, 90, 124)),
    ((0.0175, -0.3105, 0.0285), (0.035, 0.021, 0.019), 0.0081, (40, 96, 130)),
)
THUMB = ((0.0040, -0.2520, -0.0250), (-0.0085, -0.2830, -0.0430), (-0.0150, -0.3110, -0.0420), (-0.0185, -0.3320, -0.0330))


def bones(size=1.0, curl=1.0):
    """Places along every finger, from its root to its tip."""
    out = []
    for root, long, r, bends in FINGERS:
        p = [np.array(root)]
        for part, a in zip(long, bends):
            a = math.radians(a * curl)
            p.append(p[-1] + part * np.array((-math.sin(a), -math.cos(a), 0)))
        # Fingers lie a little towards each other at their tips.
        for i, q in enumerate(p):
            q[2] *= 1 - 0.06 * i
        out.append((p, r))
    return out


def hand(size=1.0, more=0.0, curl=1.0):
    """The field of a hand. `more` is how thick the glove is."""
    fingers = bones(size, curl)
    mid = np.array((0, -WRIST, 0), np.float32)

    def f(p):
        # Smaller hands shrink towards the wrist.
        p = (p - mid) / size + mid
        g = more
        palm = F.limb(p, (0.0070, -0.2620, -0.0060), (0.0170, -0.3120, -0.0010), 0.0290 + g, 0.0365 + g, 0.40, (1, 0.12, 0))
        d = F.smin(palm, F.limb(p, (0.0010, -0.2150, -0.0020), (0.0060, -0.2560, -0.0030), 0.0265 + g, 0.0265 + g, 0.72), 0.022)
        # The balls of the thumb and of the little finger.
        d = F.smin(d, F.egg(p, (0.0000, -0.2700, -0.0250), (0.0135 + g, 0.0290 + g, 0.0150 + g), turn("x", 0.35)), 0.014)
        d = F.smin(d, F.egg(p, (0.0040, -0.2820, 0.0230), (0.0125 + g, 0.0300 + g, 0.0125 + g)), 0.014)
        for q, r in fingers:
            d = F.smin(d, F.ball(p, q[0] + np.array((0.0015, 0.002, 0)), r * 1.12 + g), 0.010)
            e = F.chain(p, q, [r * 1.02 + g, r * 0.96 + g, r * 0.88 + g, r * 0.74 + g])
            # Knuckles.
            e = F.smin(e, F.ball(p, q[1], r * 1.04 + g), 0.004)
            d = F.smin(d, e, 0.0035)
        t = F.chain(p, THUMB, [0.0135 + g, 0.0112 + g, 0.0102 + g, 0.0080 + g], 0.004)
        d = F.smin(d, t, 0.010)
        return d * size

    return f


def hand_colours(v, skin, size=1.0, curl=1.0):
    """Red at the knuckles and tips, pale nails."""
    from solid import hexc

    base = np.tile(hexc(skin), (len(v), 1))
    p = (v - (0, -WRIST, 0)) / size + (0, -WRIST, 0)
    dark = float(np.mean(hexc(skin))) < 0.5
    red = np.array((1.03, 0.80, 0.74)) if not dark else np.array((0.86, 0.80, 0.78))
    a = np.zeros(len(v))
    nail = np.zeros(len(v))
    for q, r in bones(size, curl):
        for i, much in ((0, 0.55), (1, 0.6), (2, 0.45), (3, 0.5)):
            a = np.maximum(a, much * np.exp(-((np.linalg.norm(p - q[i], axis=1) / (r * 1.35)) ** 2) * 1.2))
        way = q[3] - q[2]
        way = way / np.linalg.norm(way)
        back = np.array((-way[1], way[0], 0)) * -1
        c = q[3] - way * 0.004 + back * r * 0.74
        nail = np.maximum(nail, smooth(0.0072, 0.0050, np.linalg.norm((p - c) * (1, 1, 1.15), axis=1)))
    # The palm is lighter on dark hands.
    if dark:
        inner = smooth(0.012, -0.004, p[:, 0] - 0.10 * (p[:, 1] + 0.30)) * smooth(-0.24, -0.27, p[:, 1])
        base = base * (1 + 0.45 * inner[:, None] * np.array((0.9, 0.85, 0.8)))
    base = base * (1 - a[:, None] * (1 - red))
    pale = np.clip(hexc(skin) * 1.10 + 0.03, 0, 1) * (1.0, 0.90, 0.86)
    return np.clip(base * (1 - 0.6 * nail[:, None]) + pale * 0.6 * nail[:, None], 0, 1)


# ---- boots. In the axes of a right foot: 0 is on the ground under the ankle, -z ahead.


def boot(shaft=0.235, more=0.0, long=1.0, rubber=False):
    """The fields of a laced boot, or of a rubber one: what is of leather, and the sole."""

    def sole(q, grow):
        # Its outline: heel, waist, ball and toes.
        p = q.copy()
        p[:, 1] = 0
        d = F.limb(p, (0.001, 0, 0.046), (0.003, 0, -0.030), 0.0345 + grow, 0.0330 + grow)
        d = F.smin(d, F.limb(p, (0.004, 0, -0.095), (-0.001, 0, -0.143), 0.0425 + grow, 0.0385 + grow), 0.05)
        return d

    def flat(p):
        q = p.copy()
        q[:, 2] = np.where(q[:, 2] < 0, q[:, 2] / long, q[:, 2])
        # Toes point up a little.
        q[:, 1] -= 0.010 * smooth(-0.115, -0.190, q[:, 2])
        return q

    def upper(p):
        q = flat(p)
        y, z = q[:, 1], q[:, 2]
        # The foot in it.
        d = F.limb(q, (0, 0.105, 0.012), (0.001, 0.055, -0.095), 0.0420 + more, 0.0370 + more, 0.98)
        d = F.smin(d, F.egg(q, (0.001, 0.0470, -0.1290), (0.0425 + more, 0.0345 + more, 0.0560 + more)), 0.030)
        d = F.smin(d, F.egg(q, (0.001, 0.0560, 0.0440), (0.0345 + more, 0.0500 + more, 0.0370 + more)), 0.025)
        # Under the instep, down to the sole.
        d = F.smin(d, F.limb(q, (0.002, 0.040, 0.030), (0.002, 0.038, -0.110), 0.0325 + more, 0.0400 + more), 0.020)
        d = F.smin(d, F.limb(q, (0, 0.100, 0.022), (0, shaft + 0.03, 0.016), 0.0420 + more, 0.0540 + more), 0.030)
        if not rubber:
            # A seam across the toes, tongue and ankle.
            d = d + 0.0010 * np.exp(-(((z + 0.112 + 0.25 * np.maximum(y - 0.05, 0) + 2.2 * q[:, 0] ** 2 * 8) / 0.0022) ** 2)) * smooth(0.020, 0.035, y)
            d = d - 0.0022 * smooth(0.0175, 0.0145, np.abs(q[:, 0])) * smooth(-0.100, -0.080, z) * smooth(0.02, -0.02, z) * smooth(0.06, 0.09, y)
            # It has been worn for years: folds where the foot bends.
            d = d + 0.0014 * np.sin(z * 520 + 3 * np.sin(q[:, 0] * 60)) * np.exp(-(((z + 0.088) / 0.016) ** 2)) * smooth(0.045, 0.065, y)
            d = d + 0.0022 * np.sin(y * 210 + 4 * np.sin(q[:, 0] * 35 + z * 20)) * np.exp(-(((y - 0.128) / 0.022) ** 2))
        else:
            d = d + 0.0025 * np.sin(y * 130 + 3 * np.sin(q[:, 0] * 30 + z * 25)) * np.exp(-(((y - 0.135) / 0.030) ** 2))
            d = d - 0.0020 * smooth(0.012, 0.009, np.abs(y - (shaft - 0.012)))
        d = F.smax(d, y - shaft, 0.004)
        return np.maximum(d, 0.012 - y)

    def under(p):
        # Soles stand out, with a heel.
        q = flat(p)
        y, z = q[:, 1], q[:, 2]
        s = sole(q, 0.0022 + more)
        arch = 0.0100 * smooth(0.012, 0.007, z) * smooth(-0.078, -0.045, z)
        edge = np.maximum(np.maximum(s, y - (0.0275 if not rubber else 0.0240)), arch - y)
        return F.smax(edge, -y, 0.0015)

    return upper, under


def boot_colours(v, colour, mud="#7d6a50", dirt=0.6, long=1.0):
    from parts import noise3
    from solid import hexc

    y = v[:, 1] - 0.010 * smooth(-0.115 * long, -0.190 * long, v[:, 2])
    n = noise3(v * 28, 3) * 0.6 + noise3(v * 75, 4) * 0.4
    c = np.tile(hexc(colour), (len(v), 1)) * (0.86 + 0.28 * n[:, None])
    # Rubbed at the toes.
    c = c * (1 + 0.30 * smooth(-0.120, -0.180, v[:, 2])[:, None] * n[:, None])
    a = dirt * smooth(0.085, 0.012, y + 0.05 * (n - 0.5))
    return np.clip(c * (1 - a[:, None]) + hexc(mud) * (0.85 + 0.3 * n[:, None]) * a[:, None], 0, 1)


def laces(f, shaft=0.235, colour="#8a7a5c", long=1.0):
    """The laces of one boot, from its toes up: strands of places on its field."""
    out = []
    rows = 6
    ys = np.linspace(0.080, min(shaft - 0.030, 0.195), rows)
    for i, y in enumerate(ys):
        for s in (-1, 1):
            t = np.linspace(-1, 1, 6)
            up = 0.012 if i < rows - 1 else 0.0
            p = np.stack([t * 0.0155 * s, np.full(6, y) + up * (t + 1) * 0.5, np.full(6, -0.20)], 1)
            # From straight ahead back onto the boot.
            lo, hi = np.full(6, -0.22), np.full(6, 0.02)
            for _ in range(22):
                mid = (lo + hi) / 2
                p[:, 2] = mid
                inside = F._run(f, p.astype(np.float32)) < 0
                hi = np.where(inside, mid, hi)
                lo = np.where(inside, lo, mid)
            p[:, 2] = lo - 0.0016 - 0.0010 * (s > 0)
            out.append(p)
    return out
