"""What people wear on their heads, in the axes of the head (head.py): fields that lie round the skull and the hair.

Each gives back the field and where it is kept, so that hair under it can be left out.
"""

import math

import numpy as np

import field as F
import hair as R
from body import smooth, turn


def noise(p, much, scale, seed):
    """Lumps of so many metres up and down, `scale` of them in a metre."""
    from parts import noise3

    return much * (noise3(np.asarray(p) * scale, seed) * 2 - 1).astype(np.float32)


def flat_cap(skull):
    """A cap of tweed with a small peak, pulled down a little in front."""

    def f(p):
        q = F.turned(F.at(p, 0, 0.0640, 0.006), turn("x", 0.17))
        d = F.egg(q, (0, 0.008, 0.008), (0.0990, 0.0560, 0.1210))
        d = F.smax(d, -(q[:, 1] + 0.010), 0.014)
        # It bulges over its band, more so at the back.
        band = F.smax(skull(p) - 0.0085, np.maximum(q[:, 1] - 0.010, -(q[:, 1] + 0.034)), 0.004)
        d = F.smin(d, band, 0.010)
        # Eight seams that run to the button.
        a = np.arctan2(q[:, 0], q[:, 2])
        seam = np.abs((a / (math.pi / 4) + 0.5) % 1 - 0.5) * math.pi / 4 * np.hypot(q[:, 0], q[:, 2])
        d = d + 0.0011 * np.exp(-((seam / 0.0022) ** 2)) * smooth(0.0, 0.012, q[:, 1])
        d = d + noise(p, 0.0016, 38, 4) + noise(p, 0.0010, 90, 5)
        d = F.smin(d, F.egg(q, (0, 0.0645, 0.008), (0.0075, 0.0032, 0.0075)), 0.0015)
        # The peak is stiff and round, and hangs forward.
        r = F.turned(F.at(p, 0, 0.0480, -0.0910), turn("x", -0.24))
        out = np.hypot(r[:, 0] / 0.0740, (r[:, 2] - 0.0120) / 0.0560)
        brim = np.maximum((out - 1) * 0.050, np.abs(r[:, 1] - 0.0075 * (1 - (r[:, 0] / 0.074) ** 2) + 0.010) - 0.0024)
        brim = np.maximum(brim, r[:, 2] - 0.020)
        return F.smin(d, brim, 0.007)

    return f


def beanie(skull, up=0.012, bobble=False, low=0.030):
    """Knitted, with its edge turned up."""

    def f(p):
        y = p[:, 1] - low + 0.34 * (p[:, 2] + 0.09)
        loose = 0.010 * smooth(0.03, 0.10, y) * (0.6 + 0.4 * smooth(-0.04, 0.09, p[:, 2]))
        d = skull(p) - up - loose
        a = np.arctan2(p[:, 0], p[:, 2])
        d = d + 0.0016 * np.sin(a * 9 + 2 * np.sin(p[:, 1] * 40)) * smooth(0.055, 0.115, p[:, 1])
        d = F.smax(d, -y, 0.004)
        roll = skull(p) - up - 0.0052
        roll = F.smax(roll, np.abs(y - 0.021) - 0.020, 0.007)
        d = F.smin(d, roll, 0.0022)
        d = d + noise(p, 0.0012, 55, 8)
        if bobble:
            k = F.at(p, 0, 0.158, 0.030)
            r = np.linalg.norm(k, axis=1)
            d = F.smin(d, r - 0.0235 - noise(p, 0.0045, 190, 9), 0.004)
        return d

    return f


def scarf(skull):
    """A scarf over the hair, knotted under the chin."""
    comb = R.Combed(((0, -0.128, -0.070), (0, 0.060, 0.100)))

    def f(p):
        u, v, _ = comb.frame(p)
        near = smooth(0.13, -0.10, v)
        fold = 0.0042 * R.ripple(u * 60, 41) + 0.0026 * R.ripple(u * 130, 42)
        q = np.abs(p[:, 0])
        # Over the ears too.
        d = F.smin(skull(p), F.egg(F.mirrored(p), (0.0740, -0.014, 0.010), (0.0130, 0.0350, 0.0270)), 0.030)
        d = d - 0.0115 - fold * (0.35 + 0.65 * near) - noise(p, 0.0018, 26, 43)
        d = F.smax(d, -scarf_edge(p), 0.0050)
        # Down to under the chin in front and to the neck behind.
        end = -0.1220 + 0.16 * (p[:, 2] + 0.060)
        d = F.smax(d, (end - p[:, 1]) * 0.95, 0.008)
        # Its third corner hangs down over the neck.
        d = F.smin(d, F.limb(p, (0, -0.070, 0.092), (0, -0.172, 0.078), 0.058, 0.010, 0.14, (0, 0.12, 1)), 0.016)
        # The two halves come together in the knot.
        g = F.mirrored(p)
        d = F.smin(d, F.limb(g, (0.050, -0.092, -0.030), (0.008, -0.1290, -0.0660), 0.0125, 0.0085), 0.014)
        k = F.egg(p, (0, -0.1310, -0.0720), (0.0135, 0.0105, 0.0100), turn("z", 0.3))
        d = F.smin(d, k, 0.0025)
        for s, to, wide in ((1, (0.0300, -0.1800, -0.0790), 1.0), (-1, (-0.0240, -0.1690, -0.0830), 0.9)):
            e = F.limb(p, (0.006 * s, -0.1340, -0.0750), to, 0.0060 * wide, 0.0165 * wide, 0.22, (0.35 * s, 0.1, 1))
            # Cut off at a slant, with a crease along the middle.
            e = F.smax(e, (p @ np.array((0.35 * s, -0.94, 0), np.float32)) - 0.1660 * wide, 0.002)
            d = F.smin(d, e, 0.003)
        return d

    return f


def scarf_edge(p):
    """How far from the opening for the face a place of that scarf is."""
    hole = (np.sqrt((p[:, 0] / 0.0700) ** 2 + ((p[:, 1] + 0.0130) / 0.0985) ** 2) - 1) * 0.070
    return np.maximum(hole, p[:, 2] + 0.004 + 0.25 * p[:, 1])


def souwester(skull, up=0.013):
    """An oilskin hat whose brim is longest behind."""

    def f(p):
        x, y, z = p.T
        r = np.hypot(x / 0.088, (z - 0.012) / 0.104)
        a = np.arctan2(x, -(z - 0.012))
        back = 0.5 - 0.5 * np.cos(a)
        d = skull(p) - up
        d = F.smin(d, F.egg(p, (0, 0.062, 0.012), (0.0865, 0.0720, 0.1040)), 0.02)
        seam = np.abs((a / (math.pi / 3) + 0.5) % 1 - 0.5) * math.pi / 3 * np.hypot(x, z - 0.012)
        d = d - 0.0010 * np.exp(-((seam / 0.0030) ** 2))
        d = F.smax(d, 0.034 - y, 0.006)
        far = 1.36 + 0.84 * back**1.3 - 0.06 * np.sin(a) ** 2
        fall = -0.030 + 0.110 * back
        lie = 0.0455 - (r - 1.0) * (0.060 + fall) - 0.004 * np.sin(a * 3 + 1)
        brim = np.maximum(np.maximum((np.abs(y - lie) - 0.0017) * 0.80, (r - far) * 0.085), (0.90 - r) * 0.085)
        # Its edge is hemmed.
        brim = np.minimum(brim, np.maximum((np.abs(y - lie) - 0.0027) * 0.8, np.abs(r - far + 0.035) * 0.085 - 0.0028))
        return F.smin(d, brim, 0.007)

    return f


def hood(deep=0.0):
    """The hood of a raincoat, wide enough for a hat."""

    def f(p):
        out = F.egg(p, (0, 0.018, 0.022), (0.1060, 0.1330, 0.1320))
        out = F.smin(out, F.egg(p, (0, -0.090, 0.020), (0.1000, 0.0700, 0.0980)), 0.05)
        # It stands forward over the forehead, and a seam runs over the middle.
        out = F.smin(out, F.egg(p, (0, 0.070, -0.070), (0.0780, 0.0600, 0.0620)), 0.05)
        out = out - 0.0012 * np.exp(-((p[:, 0] / 0.0035) ** 2)) * smooth(0.0, 0.05, p[:, 1])
        out = out - noise(p, 0.0060, 13, 61) - noise(p, 0.0030, 30, 62)
        # Its edge runs from over the forehead back past the cheeks, and forward again to under the chin.
        front = np.interp(p[:, 1], (-0.150, -0.110, -0.050, 0.000, 0.040, 0.080, 0.120), (-0.062, -0.054, -0.036, -0.040, -0.062, -0.094, -0.104)) - deep
        cut = (front - p[:, 2]) * 0.98
        inside = out + 0.0040
        shell = np.maximum(np.maximum(out, cut), -inside)
        # The hem with the string in it.
        hem = np.maximum(np.abs(out + 0.0015) - 0.0042, np.abs(cut + 0.0100) - 0.0090)
        shell = F.smin(shell, hem, 0.003)
        return np.maximum(shell, -0.150 - p[:, 1])

    return f


def bent(points, many):
    """So many places on a smooth line through a few."""
    p = np.asarray(points, np.float64)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for t in np.linspace(0, len(p) - 3 - 1e-9, many):
        i, k = int(t), t % 1
        a, b, c, d = p[i : i + 4]
        out.append(0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k**3))
    return out


def headset(skull, over=0.0):
    """Two cups on a band, and a microphone before the mouth: (field of the dark parts, field of the pads)."""

    def path(a):
        """Over the head from ear to ear, lying on hair or hat."""
        way = np.array((math.sin(a), math.cos(a), 0.0))
        c = np.array((0, 0.0, 0.010))
        t = 0.13
        for _ in range(24):
            t -= float(F._run(skull, (c + way * t)[None].astype(np.float32))[0]) - 0.0040 - over
        return c + way * t

    top = [path(a) for a in np.linspace(-1.42, 1.42, 13)]

    def dark(p):
        d = F.chain(p, top, [0.0042] * len(top), 0.004)
        d = np.maximum(d, np.abs(p[:, 2] - 0.010) - 0.0090)
        d = np.minimum(d, F.chain(p, [t + np.array((0, 0, 0.0065)) for t in top], [0.0026] * len(top)))
        d = np.minimum(d, F.chain(p, [t - np.array((0, 0, 0.0065)) for t in top], [0.0026] * len(top)))
        q = F.mirrored(p)
        # The cups hang in a fork.
        x = 0.0895 + over
        d = F.smin(d, F.limb(q, (x + 0.001, 0.030, 0.010), (x + 0.004, -0.008, 0.010), 0.0036, 0.0036), 0.004)
        cup = F.egg(q, (x + 0.0005, -0.012, 0.008), (0.0155, 0.0360, 0.0295))
        cup = F.smax(cup, x - 0.004 - q[:, 0], 0.003)
        d = F.smin(d, cup, 0.002)
        boom = F.chain(p, bent([(-x - 0.006, -0.030, 0.000), (-x + 0.004, -0.058, -0.045), (-0.058, -0.078, -0.090), (-0.026, -0.0800, -0.1130)], 12), [0.0021] * 12, 0.004)
        d = F.smin(d, boom, 0.002)
        return F.smin(d, F.egg(p, (-0.0230, -0.0795, -0.1145), (0.0105, 0.0075, 0.0075)), 0.002)

    def pads(p):
        q = F.at(F.mirrored(p), 0.0800 + over, -0.012, 0.008)
        r = np.hypot(q[:, 1] / 0.0330, q[:, 2] / 0.0265)
        return np.hypot((r - 0.80) * 0.029, q[:, 0]) - 0.0085

    return dark, pads


def glasses(f):
    """Round ones, from thin wire: strands of (places, radius)."""
    t = np.linspace(0, 2 * math.pi, 25)
    out = []
    for s in (-1, 1):
        x = s * (0.0325 + 0.0225 * np.cos(t))
        y = -0.0035 + 0.0195 * np.sin(t)
        z = -0.1015 + 0.0060 * (np.abs(x) / 0.055) ** 2
        out.append((np.stack([x, y, z], 1), 0.00095))
        out.append((np.array([(s * 0.0545, 0.0010, -0.0955), (s * 0.0660, 0.0030, -0.0830), (s * 0.0745, 0.0040, -0.0400), (s * 0.0770, 0.0020, 0.0000), (s * 0.0780, -0.0100, 0.0180)]), 0.0010))
    a = np.linspace(-1, 1, 7)
    out.append((np.stack([a * 0.0105, 0.0010 + 0.0030 * (1 - a * a), -0.1010 - 0.0035 * (1 - a * a)], 1), 0.0010))
    return out
