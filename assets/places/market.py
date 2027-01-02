"""Sorrel on a market day: four tables out of the school's cellar, a cloth on each, and little flags that somebody has kept
for this. Sizes are in src/features/market/stalls.ts too."""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model
from wares import BLUE, MADDER, ONE, OUT, SKY, SUN

WIDE, DEEP, HIGH = 1.9, 0.72, 0.78
THICK = 0.030
# One length of flags, as long as it is before it is pulled to where it ends, how high it is tied, and how far it hangs.
SPAN, UP, SAG = 9.2, 3.1, 0.42


def trestle(m):
    """Three boards on two trestles. The boards were a stage once."""
    rng = np.random.default_rng(1001)
    old = {"surf": PLANKS, "rough": 0.78}
    each = DEEP / 3
    for i in range(3):
        m.box((WIDE + rng.uniform(-0.02, 0.02), THICK, each - 0.004), (rng.uniform(-0.01, 0.01), HIGH - THICK / 2, (i - 1) * each), None, 0.004, along=0, colour=shades(rng, "#9a7d55", 0.1), tint=grime(0.6, 0.9, 0.1, 0.16, i), **old)
    low = HIGH - THICK
    for s in (-1, 1):
        x = s * 0.66
        m.box((0.062, 0.058, DEEP - 0.06), (x, low - 0.029, 0), None, 0.004, along=2, colour=shades(rng, "#84694a", 0.1), **old)
        for a in (-1, 1):
            for b in (-1, 1):
                foot, head = vec(x + a * 0.13, 0, b * 0.33), vec(x + a * 0.022, low - 0.03, b * 0.27)
                m.tube([foot, head], [0.021, 0.019], 4, colour=shades(rng, "#84694a", 0.1), surf=TIMBER, rough=0.85, smooth=1)
            m.box((0.018, 0.040, 0.58), (x + a * 0.094, 0.24, 0), None, 0.002, along=2, colour=shades(rng, "#84694a", 0.1), **old)


def runner(m, colour, stripe, seed):
    """A cloth over the table that comes down a good way in front, and a hand's width behind."""
    rng = np.random.default_rng(seed)
    w, top = WIDE * 0.80, HIGH + 0.004
    front, back = -DEEP / 2 - 0.006, DEEP / 2 + 0.006
    line = [(back + 0.004, top - 0.15), (back + 0.004, top - 0.05), (back - 0.004, top - 0.004)]
    line += [(z, top) for z in np.linspace(back - 0.03, front + 0.03, 7)]
    line += [(front + 0.004, top - 0.004), *[(front - 0.006, top - q) for q in np.linspace(0.05, 0.40, 6)]]
    xs = np.linspace(-w / 2, w / 2, 27)

    def hangs(x, z, y):
        # It falls in folds where nothing holds it.
        loose = max(0.0, (top - 0.03 - y) / 0.37)
        fold = 0.016 * loose * math.sin(x * 17 + seed) + 0.008 * loose * math.sin(x * 41 + 2 * seed)
        return (x * (1 - 0.012 * loose), y + 0.006 * loose * math.sin(x * 9), z + (fold - 0.012 * loose) * (1 if z < 0 else -1))

    def woven(v):
        v = np.asarray(v)
        k = np.ones((len(v), 3))
        for at in (0.30, 0.37):
            near = np.abs(np.abs(v[:, 0]) / w - at) < 0.022
            k[near] = np.asarray(hexc(stripe)) / np.maximum(hexc(colour), 0.02)
        return k * (0.94 + 0.12 * noise3(v * 5, seed))[:, None]

    m.grid([[hangs(x, z, y) for x in xs] for z, y in line], both=True, colour=shades(rng, colour, 0.04), surf=CLOTH, rough=0.95, smooth=75, flag="cloth", least=0.35, tint=woven)


def post(m):
    """A bean pole. The string goes twice round it and over its end."""
    rng = np.random.default_rng(1030)
    m.tube([(0, -0.3, 0), (0.014, UP * 0.5, 0.01), (0, UP + 0.06, 0)], [0.030, 0.026, 0.021], 7, colour=shades(rng, "#b09a72", 0.06), surf=TIMBER, rough=0.85)
    m.lathe([(0.026, UP - 0.010), (0.029, UP), (0.026, UP + 0.010)], (0, 0, 0), None, 7, colour="#a08a5f", surf=SACK, rough=0.95)


def flags(m, k):
    """One length of them, held at both ends and hanging between them. It swings as a whole."""
    rng = np.random.default_rng(1040 + k)
    line = lambda u: vec((u - 0.5) * SPAN, -4 * SAG * u * (1 - u), 0)
    m.tube([line(u) for u in np.linspace(0, 1, 19)], 0.0045, 4, caps=False, colour="#8b7a58", surf=SACK, rough=0.95)
    colours = (MADDER, "#e5dcc4", BLUE, SUN, "#e5dcc4", "#5d7a4a", SKY)
    count = 21
    for i in range(count):
        u = (i + 0.72) / (count + 0.44)
        a, b = line(u - 0.0125), line(u + 0.0125)
        tip = (a + b) / 2 - vec(0, 0.24 * rng.uniform(0.9, 1.06), 0) + vec(rng.uniform(-0.02, 0.02), 0, rng.uniform(-0.02, 0.02))
        bend = vec(0, 0, rng.uniform(-0.022, 0.022))
        rows = [[a * (1 - t) + tip * t + bend * 4 * t * (1 - t), ((a + b) / 2) * (1 - t) + tip * t - bend * 3 * t * (1 - t), b * (1 - t) + tip * t + bend * 2 * t * (1 - t)] for t in (0, 0.33, 0.66, 0.97)]
        m.grid(rows, both=True, colour=shades(rng, colours[(i + 3 * k) % 7], 0.07), surf=CLOTH, rough=0.95, flag="cloth", least=0.55)


def stone(m):
    """So that it does not look sad."""
    chip(m, (0.15, 0.085, 0.11), (0, 0.040, 0), None, 1051, "#a7a091")


def cash(m):
    """Dagny's own box. It was made for ammunition."""
    m.box((0.215, 0.105, 0.135), (0, 0.0525, 0), None, 0.006, colour=OLIVE, surf=WORN, rough=0.55, metal=0.25)
    m.box((0.222, 0.022, 0.142), (0, 0.112, 0), None, 0.006, colour=shades(np.random.default_rng(1061), OLIVE, 0.06), surf=WORN, rough=0.55, metal=0.25)
    m.tube([(-0.05, 0.122, 0), (-0.046, 0.146, 0), (0.046, 0.146, 0), (0.05, 0.122, 0)], 0.0045, 6, colour=IRONGREY, surf=METAL, metal=0.7, rough=0.5)
    m.box((0.030, 0.040, 0.008), (0, 0.098, -0.072), None, 0.002, colour=IRONGREY, surf=METAL, metal=0.7, rough=0.45)


def yarn(m):
    """A piece of the blue wool, from 0 upwards, and the plaster that holds the whole of it to the windscreen."""
    m.tube([(0, 0, 0), (0.0009, 0.016, 0.0006), (-0.0008, 0.031, -0.0005), (0, 0.046, 0)], [0.0034, 0.0039, 0.0036, 0.0034], 6, colour="#3a63a0", surf=KNIT, rough=0.95, smooth=80, least=0.5)


def plaster(m):
    m.box((0.034, 0.013, 0.0016), (0, 0, 0), None, 0.0006, colour="#d9c8a8", surf=CLOTH, rough=0.9, least=0.4)


CLOTHS = {"peaches": ("#d9d0b8", MADDER), "carved": (MADDER, "#e5dcc4"), "cloth": ("#e0d7bf", BLUE), "cheese": (SKY, "#e9e2cc")}


def build():
    m = Model()
    m.node("trestle")
    trestle(m)
    for i, (ware, (colour, stripe)) in enumerate(CLOTHS.items()):
        m.node(f"runner-{ware}")
        runner(m, colour, stripe, 1010 + i)
        for k in range(3):
            m.node(f"{ware}-{k + 1}")
            OUT[ware](m, k)
        # And one of them, as it lies in the grass.
        m.node(f"{ware}-one")
        ONE[ware](m)
    m.node("post")
    post(m)
    for k in range(2):
        m.node(f"flags-{k + 1}")
        flags(m, k)
    m.node("stone")
    stone(m)
    m.node("cash")
    cash(m)
    m.node("yarn")
    yarn(m)
    m.node("plaster")
    plaster(m)
    return m
