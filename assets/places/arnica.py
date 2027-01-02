"""Arnica: the one hut on a summer pasture, and a horn twice as long as whoever blows it. Laid out by
src/features/arnica/layout.json. Everything faces -z."""

import math

import numpy as np
from countryside import DARKWOOD, SILVER, pole
from parts import *  # noqa: F403
from solid import Model
from teasel import cot

GROUND = 0.0
REACH = 1.5

LAYOUT = layout("arnica")
SPRUCE, CANE, BRASS = "#c39a62", "#8a6a3c", "#b08a45"


def hut(m, w, h, l):
    """A log hut, and what somebody who has nobody to talk to hangs on its wall."""
    out = cot(m, w, h, l, 4, "hut-in")
    # A yoke for two pails, and a coil of rope.
    with m.put(-w / 2 - 0.16, 1.55, -0.9, -90):
        pole(m, (-0.55, 0, 0), (0.55, 0.02, 0), 0.032, 8, OLDWOOD)
        for s in (-1, 1):
            m.tube([(s * 0.5, 0, -0.02), (s * 0.5, -0.34, -0.03)], 0.006, 5, colour=IRONGREY, surf=IRON, metal=0.6, rough=0.6)
        a = np.linspace(0, 2 * math.pi * 3, 60)
        m.tube([(1.15 + 0.17 * math.cos(t), -0.05 + 0.22 * math.sin(t), -0.02 - 0.012 * i / 10) for i, t in enumerate(a)], 0.011, 6, colour="#b9a67c", surf=SACK, rough=0.95)
    return out


def horn(m, w, h, l):
    """A young spruce that grew on a slope, sawn in half, hollowed out, and bound with cane. It rests in two forks."""
    # From the mouthpiece down to the bell, which turns up at the end as the trunk did.
    spine = [(0, 1.475, -0.30), (0, 1.13, -1.10), (0, 0.76, -1.95), (0, 0.44, -2.70), (0, 0.27, -3.10), (0, 0.205, -3.36), (0, 0.235, -3.56), (0, 0.33, -3.72)]
    wide = [0.017, 0.022, 0.030, 0.042, 0.055, 0.074, 0.098, 0.128]
    p = np.array(spine)
    t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    fine = np.linspace(0, t[-1], 44)
    q = np.stack([np.interp(fine, t, p[:, k]) for k in range(3)], 1)
    r = np.interp(fine, t, wide)
    m.tube([tuple(a) for a in q], [float(a) for a in r], 14, colour=SPRUCE, surf=TIMBER, rough=0.5, tint=lambda v: 0.86 + 0.22 * noise3(v * 7.0, 61))
    # Into the bell one sees from ahead.
    way = unit(q[-1] - q[-2])
    up = unit(vec(0, way[2], -way[1]))
    side = vec(1, 0, 0)
    rows = [(0.128, 0.0), (0.110, -0.02), (0.085, -0.16), (0.05, -0.32), (0.0, -0.34)]
    ring = [[tuple(q[-1] + way * b + (side * math.cos(a) + up * math.sin(a)) * c) for a in np.linspace(0, 2 * math.pi, 15)] for c, b in rows]
    m.grid(np.array(ring), both=True, colour="#5a4426", surf=TIMBER, rough=0.9, smooth=60)
    for i in range(5, 42, 6):
        a, b = q[i], q[i] + unit(q[i + 1] - q[i]) * 0.035
        m.tube([tuple(a), tuple(b)], float(r[i]) + 0.004, 14, colour=CANE, surf=SACK, rough=0.7)
    m.tube([(0, 1.475, -0.30), (0, 1.505, -0.235)], [0.014, 0.02], 10, colour=BRASS, surf=METAL, metal=0.8, rough=0.35)
    for z, y in ((-1.32, 1.0), (-2.72, 0.40)):
        for s in (-1, 1):
            pole(m, (s * 0.16, 0, z), (-s * 0.055, y + 0.09, z), 0.016, 6, OLDWOOD)


def cans(m, w, h, l):
    """Three cans of milk in the shade, one of them without its lid, and a pail."""
    for i, x in enumerate((-0.5, -0.02, 0.45)):
        with m.put(x, 0, 0.04 * (i - 1)):
            m.lathe([(0, 0.01), (0.155, 0.01), (0.165, 0.03), (0.165, 0.40), (0.15, 0.45), (0.095, 0.52), (0.09, 0.58), (0.108, 0.60)], (0, 0, 0), None, 20, colour="#9aa0a0", surf=METAL, metal=0.75, rough=0.42, tint=grime(0.0, 0.3, 0.3, 0.1, 40 + i))
            if i != 1:
                m.lathe([(0.112, 0.585), (0.116, 0.63), (0.05, 0.65), (0, 0.65)], (0, 0, 0), None, 20, colour="#8d9392", surf=METAL, metal=0.75, rough=0.4)
            else:
                m.lathe([(0.088, 0.56), (0, 0.56)], (0, 0, 0), None, 16, colour="#efe9da", surf=PAINT, rough=0.2)
            m.tube([(-0.165, 0.36, 0), (-0.215, 0.33, 0), (-0.215, 0.25, 0), (-0.165, 0.22, 0)], 0.008, 6, colour=IRONGREY, surf=METAL, metal=0.7, rough=0.5)


def drystone(m, w, h, l):
    """What keeps the wind off the bench."""
    with m.put(0, -0.15, 0):
        stones(m, w, h + 0.15, l, 12)


THINGS = {"hut": hut, "horn": horn, "cans": cans, "drystone": drystone}


def build():
    m = Model().node("place")
    for t in LAYOUT["things"]:
        with m.put(t["x"], 0, t["z"], t["turn"]):
            out = THINGS[t["what"]](m, *t["size"])
            if out is not None:
                smoke = m.frame[0] @ vec(*out) + m.frame[1]
    m.node("smoke", smoke)
    return m
