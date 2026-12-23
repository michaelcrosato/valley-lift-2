"""What gets carried. Each stands on 0 and is about as big as two people can lift."""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 0.8


def straps(m, w, h, l, colour="#3c4030", at=(-0.26, 0.26)):
    for x in at:
        x *= w
        m.box((0.045, 0.006, l + 0.012), (x, h + 0.003, 0), None, 0, colour=colour, surf=CLOTH, rough=0.9)
        for s in (-1, 1):
            m.box((0.045, h - 0.05, 0.006), (x, h / 2 + 0.025, s * (l / 2 + 0.003)), None, 0, colour=colour, surf=CLOTH, rough=0.9)
        m.box((0.06, 0.05, 0.02), (x, h * 0.62, -l / 2 - 0.012), None, 0.004, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)


def cart(m):
    """A flat hand cart, pushed from the +z end. Its deck is level with the Heron's cabin floor."""
    m.node("cart")
    top = 0.80
    rng = np.random.default_rng(2)
    for i in range(7):
        m.box((0.136, 0.034, 1.28), (-0.42 + i * 0.14, top - 0.017, 0), None, 0.004, colour=shades(rng, "#a08a64", 0.1), surf=PLANKS, rough=0.85, tint=grime(0.5, 0.9, 0.3, 0.15, i))
    frame = {"colour": "#5d6440", "surf": WORN, "rough": 0.55, "metal": 0.1}
    for s in (-1, 1):
        m.box((0.05, 0.07, 1.30), (s * 0.44, top - 0.07, 0), None, 0.006, **frame)
        for z in (-0.45, 0.45):
            m.box((0.05, 0.50, 0.06), (s * 0.37, 0.43, z), None, 0.006, **frame)
        m.tube([(s * 0.40, top - 0.06, 0.62), (s * 0.44, 0.98, 0.70), (s * 0.45, 1.05, 0.735)], 0.019, 7, **frame)
        m.tube([(s * 0.37, 0.24, -0.44), (s * 0.37, top - 0.1, 0.40)], 0.014, 6, **frame)
    m.tube([(-0.47, 1.05, 0.735), (0.47, 1.05, 0.735)], 0.021, 8, colour="#2a2b27", surf=RUBBER, rough=0.8)
    for z in (-0.64, 0.64):
        m.box((0.93, 0.07, 0.05), (0, top - 0.07, z), None, 0.006, **frame)
    for name, z in (("axle-front", -0.45), ("axle-rear", 0.45)):
        m.node(name, (0, 0.20, z), "cart")
        m.tube([(-0.44, 0.20, z), (0.44, 0.20, z)], 0.016, 7, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)
        for s in (-1, 1):
            wheel(m, (s * 0.46, 0.20, z), s, 0.20, 0.075, "#8a3a26")


def build():
    m = Model()
    m.apart = True
    cart(m)
    m.node("medicine")
    crate(m, (0.86, 0.62, 0.72), "#d8cfb8", 11, mark=hand)
    straps(m, 0.86, 0.62, 0.72)

    # Plasma travels in a padded white cold box.
    m.node("plasma")
    m.box((0.82, 0.54, 0.62), (0, 0.31, 0), None, 0.035, colour="#e9ebe8", surf=PAINT, rough=0.45)
    m.box((0.85, 0.09, 0.65), (0, 0.60, 0), None, 0.03, colour="#d8641c", surf=PAINT, rough=0.45)
    for s in (-1, 1):
        m.box((0.09, 0.05, 0.6), (s * 0.3, 0.025, 0), None, 0.005, colour="#33352f", surf=RUBBER, rough=0.9)
        m.box((0.10, 0.10, 0.02), (s * 0.24, 0.54, -0.325), None, 0.006, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)
        m.tube([(s * 0.415, 0.42, -0.12), (s * 0.47, 0.42, -0.10), (s * 0.47, 0.42, 0.10), (s * 0.415, 0.42, 0.12)], 0.013, 6, colour="#33352f", surf=RUBBER)
        hand(m, (0, 0.31, s * 0.313), rot(y=0 if s > 0 else 180), 0.34)
    m.box((0.10, 0.06, 0.01), (0.27, 0.40, -0.313), None, 0, colour="#8fd0ff", surf=PAINT, flag="glow")

    m.node("flour")
    pallet(m, 0.96, 0.80, seed=3)
    rng = np.random.default_rng(4)
    for i in range(4):
        for j in range(2):
            c = shades(rng, "#d9ceb0", 0.06)
            with m.put(0, 0.15 + i * 0.15, 0, 90 * (i % 2)):
                bag(m, ((j - 0.5) * 0.42, 0.07, 0), 90 + rng.uniform(-5, 5), 0, c, (0.78, 0.19, 0.42), i * 2 + j)

    m.node("blankets")
    rng = np.random.default_rng(6)
    for i in range(3):
        for j in range(2):
            c = ("#7b3a2b", "#48586a", "#8a7a4f", "#5c6b4a", "#94826a", "#5b4a63")[(i * 2 + j) % 6]
            m.box((0.44, 0.19, 0.66), ((j - 0.5) * 0.46, 0.10 + i * 0.195, rng.uniform(-0.02, 0.02)), rot(y=rng.uniform(-3, 3)), 0.055, colour=c, surf=CLOTH, rough=0.96)
    straps(m, 0.92, 0.60, 0.68, "#b9a57a")

    m.node("pump")
    pallet(m, 0.96, 0.74, seed=8)
    m.lathe([(0, 0), (0.17, 0), (0.18, 0.02), (0.18, 0.36), (0.15, 0.39), (0, 0.39)], (0.02, 0.42, 0), rot(z=90), 18, colour="#3e6d84", surf=WORN, rough=0.5)
    m.lathe([(0, 0), (0.22, 0.01), (0.25, 0.05), (0.25, 0.12), (0.21, 0.17), (0, 0.18)], (0.10, 0.42, 0), rot(z=-90), 20, colour="#47606b", surf=WORN, rough=0.5, metal=0.2)
    m.tube([(0.20, 0.62, 0), (0.20, 0.82, 0)], [0.08, 0.08], 12, colour="#47606b", surf=WORN, rough=0.5, metal=0.2)
    m.lathe([(0.12, 0), (0.12, 0.03), (0.08, 0.03)], (0.20, 0.81, 0), None, 14, colour=STEEL, surf=METAL, metal=0.7, rough=0.5)
    for x in (-0.28, 0.02):
        m.box((0.09, 0.14, 0.40), (x, 0.21, 0), None, 0.01, colour="#33352f", surf=PAINT, rough=0.6)
    m.box((0.18, 0.13, 0.12), (-0.18, 0.63, 0), None, 0.015, colour="#33352f", surf=PAINT, rough=0.5)

    m.node("tools")
    m.box((0.90, 0.44, 0.52), (0, 0.27, 0), None, 0.02, colour="#5d6440", surf=WORN, rough=0.5)
    m.box((0.92, 0.10, 0.54), (0, 0.52, 0), None, 0.02, colour="#666d47", surf=WORN, rough=0.5)
    for s in (-1, 1):
        m.box((0.08, 0.05, 0.5), (s * 0.34, 0.025, 0), None, 0, colour=OLDWOOD, surf=PLANKS, rough=0.9)
        m.box((0.05, 0.10, 0.02), (s * 0.26, 0.47, -0.275), None, 0.004, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)
        m.tube([(s * 0.45, 0.36, -0.10), (s * 0.50, 0.34, -0.09), (s * 0.50, 0.34, 0.09), (s * 0.45, 0.36, 0.10)], 0.012, 6, colour=STEEL, surf=METAL, metal=0.6)
    m.box((0.7, 0.05, 0.05), (0.02, 0.60, 0.1), rot(y=6), 0.01, colour="#8a6a42", surf=PLANKS, rough=0.8)
    m.box((0.14, 0.05, 0.06), (0.36, 0.61, 0.06), rot(y=6), 0.01, colour=IRONGREY, surf=METAL, metal=0.7, rough=0.5)
    return m
