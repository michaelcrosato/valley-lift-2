"""The people of the valley, each as eleven stiff pieces that turn at the joints (src/view/figure.ts moves them).

They face -z and stand on 0. Joints are named the same for everyone.
"""

import math

import numpy as np
from parts import *  # noqa: F403
from solid import Model

REACH = 0.3

JOINTS = {
    "hips": ((0, 0.95, 0), None),
    "chest": ((0, 1.08, 0.01), "hips"),
    "head": ((0, 1.50, 0.0), "chest"),
    "arm-l": ((-0.195, 1.405, 0.01), "chest"),
    "fore-l": ((-0.215, 1.135, 0.01), "arm-l"),
    "arm-r": ((0.195, 1.405, 0.01), "chest"),
    "fore-r": ((0.215, 1.135, 0.01), "arm-r"),
    "leg-l": ((-0.095, 0.915, 0), "hips"),
    "shin-l": ((-0.10, 0.50, 0), "leg-l"),
    "leg-r": ((0.095, 0.915, 0), "hips"),
    "shin-r": ((0.10, 0.50, 0), "leg-r"),
}


def loft(m, rings, sides=14, folds=0.0, seed=0, caps=True, **k):
    """A closed tube through rings (x, y, z, half width, half depth[, squareness]) stacked upwards."""
    v, uv = [], []
    for i, r in enumerate(rings):
        x, y, z, a, b = r[:5]
        p = r[5] if len(r) > 5 else 1.0
        for j in range(sides + 1):
            t = 2 * math.pi * j / sides
            c, s = math.cos(t), math.sin(t)
            c, s = math.copysign(abs(c) ** p, c), math.copysign(abs(s) ** p, s)
            f = 1 + folds * math.sin(j % sides * 2.3 + i * 1.9 + seed) * math.sin(i * 1.3 + (j % sides) * 0.7 + seed * 2)
            v.append((x + a * c * f, y, z + b * s * f))
            uv.append((t * (a + b) / 2, y))
    w = sides + 1
    f = [(i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1) for i in range(len(rings) - 1) for j in range(sides)]
    k.setdefault("smooth", 75)
    m.add(v, f, uv=uv, **k)
    if caps:
        for i in (0, len(rings) - 1):
            q = [i * w + j for j in range(sides)]
            m.add([v[a] for a in q], [tuple(range(sides)) if i == 0 else tuple(range(sides))[::-1]], **{**k, "smooth": 1})


APRON = "#d9d2bf"


def rifle(m, at, r):
    """An old bolt rifle, lying along y in the frame of r, muzzle up."""
    q = lambda *p: vec(*at) + r @ vec(*p)
    wood = {"colour": "#6a4427", "surf": PLANKS, "rough": 0.6}
    iron = {"colour": "#2f3130", "surf": METAL, "metal": 0.7, "rough": 0.45}
    m.box((0.034, 0.20, 0.062), q(0, -0.42, 0.018), r @ rot(x=7), 0.010, **wood)
    m.box((0.030, 0.16, 0.042), q(0, -0.26, 0.0), r @ rot(x=-3), 0.008, **wood)
    m.box((0.034, 0.46, 0.040), q(0, 0.03, 0.0), r, 0.008, **wood)
    m.tube([q(0, -0.16, -0.022), q(0, 0.60, -0.022)], 0.0095, 8, **iron)
    m.box((0.026, 0.17, 0.034), q(0, -0.16, -0.020), r, 0.006, **iron)
    m.tube([q(0.012, -0.19, -0.018), q(0.052, -0.20, -0.004)], 0.006, 6, **iron)
    m.ball(0.011, q(0.056, -0.20, -0.002), None, 5, 8, **iron)
    m.box((0.004, 0.016, 0.016), q(0, 0.585, -0.036), r, 0, **iron)


def person(m, name, skin, hair, top, legs, boots="#3a3029", style="short", sleeves="long", build=1.0, seed=0, extra=(), head=1.0, wear="#41626b"):
    oiled = "oilskin" in extra
    cloth = {"surf": CLOTH, "rough": 0.93}
    canvas = {"surf": CANVAS, "rough": 0.9}
    flesh = {"surf": PAINT, "rough": 0.62, "colour": skin}
    # What they wear on top. An oilskin shines.
    worn = {"surf": PAINT, "rough": 0.44} if oiled else cloth

    def at(joint):
        pivot, parent = JOINTS[joint]
        m.node(f"{name}.{joint}", pivot, f"{name}.{parent}" if parent else None)

    b = build
    at("hips")
    loft(m, [(0, 0.80, 0.005, 0.10, 0.085), (0, 0.84, 0.005, 0.155 * b, 0.115 * b), (0, 0.92, 0.008, 0.170 * b, 0.128 * b), (0, 1.00, 0.004, 0.158 * b, 0.115 * b), (0, 1.05, 0, 0.150 * b, 0.108 * b)], colour=legs, folds=0.02, seed=seed, least=0.6, **canvas)
    loft(m, [(0, 1.005, 0, 0.162 * b, 0.119 * b), (0, 1.045, 0, 0.160 * b, 0.117 * b)], colour="#2f2720", surf=PAINT, rough=0.5, least=0.6)
    # Whoever bends down opens a gap at the waist. There is more of the jacket in there.
    m.ball((0.159 * b, 0.105, 0.116 * b), (0, 1.075, 0.003), None, 8, 18, colour=np.asarray(hexc(top)) * 0.92, least=0.7, **worn)
    m.box((0.05, 0.035, 0.012), (0, 1.025, -0.121 * b), None, 0.003, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)

    at("chest")
    long = 0.94 if "coat" in extra else 1.0
    loft(m, [(0, long, 0.0, 0.168 * b, 0.124 * b), (0, 1.06, 0.0, 0.164 * b, 0.120 * b), (0, 1.16, 0.0, 0.172 * b, 0.122 * b), (0, 1.27, 0.002, 0.188 * b, 0.130 * b, 0.92), (0, 1.36, 0.006, 0.204 * b, 0.124 * b, 0.88), (0, 1.415, 0.010, 0.196 * b, 0.106 * b, 0.92), (0, 1.448, 0.012, 0.150 * b, 0.086), (0, 1.470, 0.012, 0.100, 0.076), (0, 1.488, 0.010, 0.072, 0.066)], 18, 0.045 if oiled else 0.028, seed, colour=top, **worn)
    # Collar, front seam, pockets.
    loft(m, [(0, 1.455, 0.010, 0.086, 0.078), (0, 1.50, 0.012, 0.076, 0.070), (0, 1.515, 0.012, 0.070, 0.064)], 14, 0, caps=False, colour=np.asarray(hexc(top)) * 0.86, **worn)
    m.box((0.018, 0.40, 0.012), (0, 1.22, -0.127 * b), rot(x=1.5), 0.002, colour=np.asarray(hexc(top)) * 0.72, least=0.6, **worn)
    for s in (-1, 1):
        # Half of each is inside the chest, and nothing should come out of there black.
        m.box((0.085, 0.095, 0.018), (s * 0.088, 1.30, -0.121 * b), rot(x=4, y=-s * 14), 0.006, colour=np.asarray(hexc(top)) * 0.9, least=0.7, **worn)
        m.box((0.09, 0.03, 0.02), (s * 0.088, 1.345, -0.122 * b), rot(x=4, y=-s * 14), 0.004, colour=np.asarray(hexc(top)) * 0.8, least=0.7, **worn)

    at("head")
    # Short, or it comes out of the collar when they bend down and look up.
    loft(m, [(0, 1.476, 0.010, 0.049, 0.051), (0, 1.52, 0.006, 0.053, 0.056), (0, 1.58, 0.004, 0.055, 0.060)], 12, caps=False, **flesh)
    # Skull and face from rings, narrower at the chin.
    loft(m, [(0, 1.535, -0.052, 0.020, 0.016), (0, 1.548, -0.046, 0.040, 0.036), (0, 1.570, -0.032, 0.056, 0.058), (0, 1.605, -0.014, 0.067, 0.082), (0, 1.645, -0.004, 0.073, 0.094), (0, 1.690, 0.000, 0.075, 0.097), (0, 1.725, 0.004, 0.068, 0.088), (0, 1.752, 0.006, 0.046, 0.060), (0, 1.763, 0.006, 0.014, 0.018)], 16, **flesh)
    m.slab([(0, 0.0), (0.017, 0.0), (0.006, 0.052), (-0.004, 0.056)], 0.024, (0, 1.612, -0.094), rot(y=90), 0.006, **flesh)
    m.box((0.088, 0.013, 0.02), (0, 1.678, -0.089), None, 0.005, colour=np.asarray(hexc(hair)) * 0.8, **cloth)
    m.box((0.040, 0.006, 0.010), (0, 1.588, -0.0905), None, 0.002, colour=np.asarray(hexc(skin)) * 0.62, surf=PAINT, rough=0.5)
    for s in (-1, 1):
        m.ball((0.013, 0.008, 0.008), (s * 0.030, 1.655, -0.0905), None, 4, 8, colour="#e6e1d8", surf=PAINT, rough=0.25)
        m.ball((0.0062, 0.0066, 0.005), (s * 0.030, 1.655, -0.0965), None, 4, 6, colour="#2b221c", surf=PAINT, rough=0.15)
        m.ball((0.010, 0.026, 0.017), (s * 0.074, 1.640, 0.006), None, 5, 8, **flesh)

    def cap(grow, low, front, colour, **kk):
        """Hair or a hat: the skull, larger, cut off below a line that rises towards the face."""
        rings, sides = 9, 18
        v = []
        for i in range(rings):
            u = i / (rings - 1)
            for j in range(sides + 1):
                t = 2 * math.pi * j / sides
                face = 0.5 - 0.5 * math.sin(t)
                y0 = low + (front - low) * face**1.6
                y = y0 + (1.768 + grow * 0.7 - y0) * math.sin(u * math.pi / 2)
                h = max(0.0, min(1.0, (y - 1.655) / (1.768 + grow * 0.7 - 1.655)))
                r = math.sqrt(max(0.0, 1 - h * h)) if y > 1.655 else 1.0 - 0.10 * (1.655 - y) / 0.1
                v.append((math.cos(t) * (0.0755 + grow) * r, y, 0.004 + math.sin(t) * (0.0975 + grow) * r))
        w = sides + 1
        f = [(i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1) for i in range(rings - 1) for j in range(sides)]
        m.add(v, f, colour=colour, smooth=80, **{**cloth, **kk})

    if style != "bald":
        cap(0.012, 1.585, 1.708, hair)
    if style == "shaggy":
        # Two years without a barber: over the ears, into the neck and into the eyes.
        hat = "beanie" in extra
        cap(0.016, 1.560, 1.704, hair)
        locks = np.random.default_rng(seed)
        for i in range(44):
            # Flat strands that lie on the head, their tips a little apart. Ahead is where sin(a) is -1.
            a = 2 * math.pi * (i + locks.uniform(-0.4, 0.4)) / 44
            ahead = max(0.0, -math.sin(a))
            tip = 1.556 + 0.128 * ahead**1.5 + locks.uniform(-0.012, 0.012)
            w = locks.uniform(0.006, 0.011)
            r = 0.0755 + (0.012 if hat else 0.0195)
            if hat and tip > 1.60:
                continue
            with m.put(r * math.cos(a), tip, 0.004 + (r + 0.022) * math.sin(a), 90 + math.degrees(a)):
                m.slab([(-w, 0.070), (w, 0.070), (w * 0.9, 0.020), (locks.uniform(-0.005, 0.005), -0.012), (-w * 0.9, 0.020)], 0.005, (0, 0, 0), rot(x=-4, z=locks.uniform(-12, 12)), 0, colour=np.asarray(hexc(hair)) * locks.uniform(0.86, 1.02), least=0.6, smooth=80, **cloth)
    if style == "bun":
        m.ball((0.046, 0.044, 0.040), (0, 1.665, 0.128), None, 6, 10, colour=hair, **cloth)
    if style == "plaits":
        for side in (-1, 1):
            for i in range(6):
                m.ball((0.020 - i * 0.0010, 0.022, 0.019), (side * (0.078 + 0.004 * i) + 0.003 * (-1) ** i, 1.600 - i * 0.031, 0.030 + 0.006 * math.sin(i)), None, 4, 8, colour=np.asarray(hexc(hair)) * (0.92 + 0.08 * (i % 2)), **cloth)
            m.ball((0.017, 0.010, 0.017), (side * 0.099, 1.430, 0.034), None, 4, 8, colour="#b5402c", **cloth)
    if style == "braid":
        for i in range(7):
            m.ball((0.024 - i * 0.0012, 0.026, 0.022), (0.004 * (-1) ** i, 1.60 - i * 0.036, 0.098 + 0.016 * math.sin(i * 0.8)), None, 4, 8, colour=np.asarray(hexc(hair)) * (0.92 + 0.08 * (i % 2)), **cloth)
    if "beard" in extra:
        loft(m, [(0, 1.524, -0.050, 0.022, 0.020), (0, 1.542, -0.047, 0.046, 0.042), (0, 1.566, -0.034, 0.060, 0.061), (0, 1.580, -0.022, 0.064, 0.064)], 14, 0.03, seed, colour=np.asarray(hexc(hair)) * 1.5, **cloth)
        for s in (-1, 1):
            m.box((0.016, 0.085, 0.045), (s * 0.066, 1.605, -0.022), rot(z=s * 4), 0.006, colour=np.asarray(hexc(hair)) * 1.5, **cloth)
    if "cap" in extra:
        cap(0.020, 1.640, 1.700, "#5b6140")
        m.slab([(-0.072, 0), (0.072, 0), (0.058, 0.055), (0.02, 0.078), (-0.02, 0.078), (-0.058, 0.055)], 0.008, (0, 1.703, -0.092), rot(x=-98), 0.002, colour="#4b5034", **cloth)
    if "beanie" in extra:
        cap(0.021, 1.632, 1.688, wear)
        loft(m, [(0, 1.655, 0.002, 0.099, 0.120), (0, 1.690, 0.002, 0.099, 0.120)], 18, caps=False, colour=np.asarray(hexc(wear)) * 0.86, **cloth)
        m.ball(0.030, (0, 1.795, 0.004), None, 6, 9, colour="#e4dccb", **cloth)
    if "scarf" in extra:
        cap(0.018, 1.56, 1.712, wear)
        m.ball((0.024, 0.018, 0.014), (0, 1.528, -0.074), None, 5, 8, colour=np.asarray(hexc(wear)) * 0.9, **cloth)
        for side in (-1, 1):
            m.slab([(-0.012, 0), (0.012, 0), (0.026, -0.070), (-0.014, -0.078)], 0.008, (side * 0.012, 1.522, -0.082), rot(z=side * 20, x=-14), 0, colour=wear, **cloth)
    if "flatcap" in extra:
        cap(0.024, 1.664, 1.700, wear)
        m.lathe([(0, 0.012), (0.080, 0.009), (0.112, 0.000), (0.116, -0.012), (0.104, -0.020)], (0, 1.760, -0.004), rot(x=-9), 20, colour=wear, **cloth)
        m.slab([(-0.074, 0), (0.074, 0), (0.062, 0.040), (0.024, 0.060), (-0.024, 0.060), (-0.062, 0.040)], 0.012, (0, 1.708, -0.094), rot(x=-104), 0.003, colour=np.asarray(hexc(wear)) * 0.85, **cloth)
    if "souwester" in extra:
        # A hat for boats: the brim is short over the eyes and long down the neck.
        cap(0.026, 1.655, 1.705, wear, **worn)
        rings = []
        for u in np.linspace(0, 1, 4):
            ring = []
            for a in np.linspace(0, 2 * math.pi, 25):
                back = 0.5 + 0.5 * math.sin(a)
                out = 0.020 + u * (0.036 + 0.075 * back**1.5)
                ring.append(((0.0755 + 0.006 + out) * math.cos(a), 1.702 - 0.040 * back - u * (0.012 + 0.085 * back**1.3), 0.004 + (0.0975 + 0.006 + out) * math.sin(a)))
            rings.append(ring)
        m.grid(rings, both=True, colour=np.asarray(hexc(wear)) * 0.94, least=0.6, **worn)
    if "hood" in extra:
        # Up, and a little ahead of the face, so that one sees out of it as out of a window. Rings from the edge to the back.
        rings = []
        for z, half, low, high in ((-0.070, 0.082, 1.528, 1.782), (-0.112, 0.090, 1.514, 1.800), (-0.104, 0.099, 1.502, 1.812), (-0.050, 0.108, 1.482, 1.822), (0.020, 0.112, 1.470, 1.818), (0.080, 0.106, 1.474, 1.798), (0.125, 0.082, 1.490, 1.752), (0.152, 0.040, 1.545, 1.690), (0.158, 0.004, 1.60, 1.63)):
            mid, tall = (low + high) / 2, (high - low) / 2
            ring = []
            for a in np.linspace(0, 2 * math.pi, 27):
                # Wider at the cheeks than at the top, and drawn in under the chin.
                w = half * (1 - 0.16 * max(0, math.sin(a)) - 0.22 * max(0, -math.sin(a)) ** 2)
                f = 1 + 0.018 * math.sin(a * 5 + z * 40 + seed)
                ring.append((w * f * math.cos(a), mid + tall * f * math.sin(a), z + 0.030 * math.sin(a) * (1 if z < 0 else 0)))
            rings.append(ring)
        m.grid(rings, both=True, colour=wear, least=0.6, smooth=80, **worn)
        loft(m, [(0, 1.440, 0.016, 0.128, 0.112), (0, 1.478, 0.018, 0.112, 0.106), (0, 1.512, 0.018, 0.100, 0.100)], 18, 0.02, seed + 21, caps=False, colour=np.asarray(hexc(wear)) * 0.92, least=0.6, **worn)
    if "moustache" in extra:
        for side in (-1, 1):
            m.tube([(side * 0.002, 1.602, -0.103), (side * 0.020, 1.600, -0.100), (side * 0.038, 1.591, -0.090), (side * 0.046, 1.594, -0.083)], [0.0085, 0.0085, 0.006, 0.0025], 7, colour=np.asarray(hexc(hair)) * 1.02, **cloth)
    if "headset" in extra:
        band = [(0.092 * math.cos(a), 1.655 + 0.128 * math.sin(a), 0.004) for a in np.linspace(0.02, math.pi - 0.02, 13)]
        m.tube(band, 0.009, 6, colour="#23241f", surf=PAINT, rough=0.5)
        for s in (-1, 1):
            m.lathe([(0, 0), (0.036, 0.002), (0.038, 0.018), (0.028, 0.032), (0, 0.034)], (s * 0.080, 1.645, 0.004), rot(z=-90 * s), 12, colour="#2b2d28", surf=PAINT, rough=0.55)
        m.tube([(-0.105, 1.635, -0.01), (-0.098, 1.600, -0.07), (-0.050, 1.585, -0.118), (-0.022, 1.587, -0.126)], 0.004, 5, colour="#23241f", surf=PAINT)
        m.ball(0.011, (-0.018, 1.588, -0.126), None, 5, 8, colour="#141412", surf=CLOTH, rough=1)
        m.tube([(-0.10, 1.62, 0.02), (-0.11, 1.50, 0.05), (-0.09, 1.46, 0.09)], 0.004, 5, colour="#23241f", surf=RUBBER)
    if "glasses" in extra:
        for s in (-1, 1):
            m.tube([(s * 0.030 + 0.021 * math.cos(a), 1.655 + 0.017 * math.sin(a), -0.103) for a in np.linspace(0, 2 * math.pi, 11)], 0.0022, 4, caps=False, colour="#2a2622", surf=METAL, metal=0.5)
            m.tube([(s * 0.051, 1.657, -0.102), (s * 0.077, 1.650, 0.0)], 0.0022, 4, caps=False, colour="#2a2622", surf=METAL, metal=0.5)
        m.tube([(-0.010, 1.660, -0.104), (0, 1.664, -0.106), (0.010, 1.660, -0.104)], 0.0022, 4, caps=False, colour="#2a2622", surf=METAL, metal=0.5)
    if head != 1.0:
        # A child's head is nearly as big as a grown-up's.
        neck = vec(0, 1.47, 0.008)
        for ch in m.nodes[f"{name}.head"]["chunks"]:
            ch["v"] = (ch["v"] - neck) * head + neck

    # Arms and legs move away from what shades them while they hang straight, and a ball in each joint keeps it closed when
    # it bends.
    cloth_, canvas_ = {**worn, "least": 0.75}, {**canvas, "least": 0.6}
    for s, side in ((-1, "l"), (1, "r")):
        at(f"arm-{side}")
        x = s * 0.195
        loft(m, [(x + s * 0.0205, 1.098, 0.01, 0.028, 0.028), (x + s * 0.020, 1.122, 0.01, 0.050 * b, 0.050 * b), (x + s * 0.019, 1.18, 0.01, 0.055 * b, 0.055 * b), (x + s * 0.014, 1.30, 0.01, 0.060 * b, 0.063 * b), (x + s * 0.003, 1.365, 0.01, 0.062 * b, 0.067 * b), (x - s * 0.008, 1.410, 0.01, 0.054 * b, 0.060 * b), (x - s * 0.026, 1.436, 0.01, 0.030, 0.036)], 12, 0.05, seed + s, colour=top, **cloth_)
        at(f"fore-{side}")
        x = s * 0.216
        m.ball(0.0505 * b, (x, 1.135, 0.01), None, 7, 10, colour=np.asarray(hexc(top)) * (1 if sleeves == "long" else 0.93), **cloth_)
        if sleeves == "long":
            loft(m, [(x + s * 0.004, 0.905, 0.004, 0.037, 0.040), (x + s * 0.004, 0.93, 0.004, 0.043 * b, 0.045 * b), (x + s * 0.002, 1.03, 0.007, 0.047 * b, 0.049 * b), (x, 1.13, 0.01, 0.050 * b, 0.051 * b), (x, 1.165, 0.01, 0.038, 0.040)], 12, 0.05, seed + s * 2, colour=top, **cloth_)
        else:
            loft(m, [(x + s * 0.004, 0.905, 0.004, 0.024, 0.029), (x + s * 0.003, 0.97, 0.005, 0.029, 0.034), (x + s * 0.002, 1.05, 0.008, 0.038, 0.040), (x, 1.12, 0.01, 0.038, 0.040)], 11, caps=False, **flesh)
            loft(m, [(x, 1.060, 0.009, 0.050 * b, 0.051 * b), (x, 1.085, 0.01, 0.053 * b, 0.054 * b), (x, 1.13, 0.01, 0.050 * b, 0.051 * b), (x, 1.165, 0.01, 0.038, 0.040)], 12, 0.04, seed + s * 2, colour=np.asarray(hexc(top)) * 0.93, **cloth_)
        glove = "gloves" in extra
        h = {"colour": "#8a6b42", "surf": CANVAS, "rough": 0.85} if glove else flesh
        g = 1.15 if glove else 1.0
        x += s * 0.004
        loft(m, [(x - s * 0.004, 0.800, -0.012, 0.010 * g, 0.026 * g), (x - s * 0.003, 0.830, -0.010, 0.013 * g, 0.036 * g), (x, 0.870, -0.004, 0.016 * g, 0.041 * g), (x, 0.900, 0.002, 0.018 * g, 0.034 * g), (x, 0.920, 0.004, 0.022 * g, 0.027 * g)], 10, **h)
        # Fingers half closed, and a thumb.
        for i in range(4):
            z = 0.018 - i * 0.017
            m.tube([(x - s * 0.003, 0.812, z - 0.006), (x - s * 0.006, 0.782, z - 0.007), (x - s * 0.018, 0.758, z - 0.006)], [0.0085 * g, 0.008 * g, 0.006 * g], 6, **h)
        m.tube([(x - s * 0.004, 0.880, -0.034), (x - s * 0.010, 0.850, -0.050), (x - s * 0.018, 0.826, -0.054)], [0.011 * g, 0.0095 * g, 0.007 * g], 6, **h)

        at(f"leg-{side}")
        x = s * 0.095
        loft(m, [(x + s * 0.004, 0.462, -0.002, 0.034, 0.034), (x + s * 0.004, 0.486, -0.002, 0.060 * b, 0.062 * b), (x + s * 0.004, 0.52, -0.002, 0.063 * b, 0.065 * b), (x + s * 0.003, 0.64, 0.0, 0.071 * b, 0.076 * b), (x + s * 0.001, 0.80, 0.002, 0.083 * b, 0.092 * b), (x - s * 0.006, 0.90, 0.006, 0.082 * b, 0.098 * b), (x - s * 0.016, 0.945, 0.006, 0.050, 0.070)], 13, 0.03, seed + s * 3, colour=legs, **canvas_)
        if "pockets" in extra:
            m.box((0.03, 0.15, 0.12), (x + s * 0.080 * b, 0.68, 0.0), None, 0.008, colour=np.asarray(hexc(legs)) * 0.92, least=0.6, **canvas)
        at(f"shin-{side}")
        x = s * 0.100
        m.ball(0.0615 * b, (x, 0.50, -0.002), None, 7, 10, colour=legs, **canvas_)
        loft(m, [(x, 0.135, 0.014, 0.052, 0.058), (x, 0.17, 0.012, 0.060 * b, 0.066 * b), (x, 0.30, 0.012, 0.058 * b, 0.064 * b), (x, 0.42, 0.004, 0.060 * b, 0.064 * b), (x, 0.50, -0.002, 0.060 * b, 0.063 * b), (x, 0.535, -0.002, 0.044, 0.048)], 13, 0.045, seed + s * 4, colour=legs, **canvas_)
        bt = {"colour": boots, "surf": PAINT, "rough": 0.62}
        loft(m, [(x, 0.03, 0.016, 0.045, 0.052), (x, 0.10, 0.014, 0.047, 0.054), (x, 0.20, 0.012, 0.050, 0.056)], 12, **bt)
        # The foot: rings from heel to toe, laid over.
        foot = [(-0.062, 0.030, 0.036, 0.040), (-0.030, 0.036, 0.044, 0.048), (0.040, 0.040, 0.046, 0.044), (0.110, 0.034, 0.050, 0.032), (0.165, 0.026, 0.044, 0.022), (0.192, 0.020, 0.024, 0.010)]
        v = []
        for q, y, half, tall in foot:
            for j in range(11):
                t = 2 * math.pi * j / 10
                yy = y + tall * math.sin(t)
                v.append((x + half * math.cos(t), max(0.022, yy), -q + 0.012))
        f = [(i * 11 + j, i * 11 + j + 1, (i + 1) * 11 + j + 1, (i + 1) * 11 + j) for i in range(len(foot) - 1) for j in range(10)]
        m.add(v, f, smooth=70, **bt)
        m.slab([(-0.040, -0.075), (0.040, -0.075), (0.050, 0.03), (0.050, 0.13), (0.030, 0.19), (-0.030, 0.19), (-0.050, 0.13), (-0.050, 0.03)], 0.026, (x, 0.013, 0.0), rot(x=-90), 0, colour="#191613", surf=RUBBER, rough=0.9)

    m.node(f"{name}.chest")
    if "muffler" in extra:
        # A scarf wound twice round the neck, one end down the front.
        for i, (y, grow) in enumerate(((1.468, 0.030), (1.500, 0.022))):
            a = np.linspace(0, 2 * math.pi, 19)
            m.tube([((0.080 + grow) * math.cos(q), y + 0.008 * math.sin(q * 2 + i), 0.010 + (0.072 + grow) * math.sin(q)) for q in a], 0.026, 7, caps=False, colour=np.asarray(hexc(wear)) * (1 - 0.08 * i), **cloth)
        m.slab([(-0.036, 0), (0.036, 0), (0.042, -0.24), (-0.034, -0.25)], 0.018, (0.045, 1.475, -0.118 * b - 0.012), rot(x=3, z=-6), 0.004, colour=wear, **cloth)
    if "apron" in extra:
        # It lies on the body, so it takes the body's depth at each height.
        ys = [0.40, 0.58, 0.80, 0.96, 1.03, 1.16, 1.27, 1.36]
        deep = [0.205, 0.190, 0.162, 0.135, 0.124, 0.126, 0.134, 0.128]
        wide = [0.235, 0.225, 0.205, 0.180, 0.166, 0.174, 0.190, 0.200]
        sheet = []
        for y in np.linspace(1.02, 1.36, 5):
            # Over the pockets of what she wears under it.
            d, w = np.interp(y, ys, deep) * b + np.interp(y, [1.02, 1.12], [0.014, 0.030]), np.interp(y, ys, wide) * b + 0.03
            sheet.append([(x, y, 0.004 - d * math.sqrt(1 - (x / w) ** 2)) for x in np.linspace(-0.105, 0.105, 7)])
        m.grid(sheet, both=True, colour=APRON, **cloth)
        loft(m, [(0, 1.005, 0, 0.180 * b, 0.140 * b), (0, 1.040, 0, 0.180 * b, 0.140 * b)], 18, 0, caps=False, colour="#cdc5b0", **cloth)
    if "satchel" in extra:
        strap = [(-0.120, 1.440, 0.03), (-0.085, 1.415, -0.090 * b), (0.02, 1.27, -0.142 * b), (0.135 * b, 1.10, -0.110 * b), (0.190 * b, 1.00, -0.02)]
        m.tube(strap, 0.016, 6, squash=0.35, colour="#4a3322", surf=PAINT, rough=0.6)
        m.tube([(-0.120, 1.440, 0.03), (-0.075, 1.40, 0.115 * b), (0.05, 1.24, 0.140 * b), (0.150 * b, 1.08, 0.105 * b), (0.190 * b, 1.00, 0.03)], 0.016, 6, squash=0.35, colour="#4a3322", surf=PAINT, rough=0.6)
        m.box((0.085, 0.20, 0.24), (0.225 * b, 0.905, 0.01), rot(z=4), 0.022, colour="#6b482c", surf=PAINT, rough=0.55)
        m.box((0.020, 0.13, 0.22), (0.272 * b, 0.945, 0.01), rot(z=4), 0.008, colour="#5a3b23", surf=PAINT, rough=0.55)
        m.box((0.008, 0.030, 0.028), (0.285 * b, 0.885, 0.01), rot(z=4), 0.002, colour="#a98a4a", surf=METAL, metal=0.7, rough=0.4)
    if "rifle" in extra:
        rifle(m, (0.02, 1.24, 0.178 * b), rot(z=28))
        m.tube([(-0.250, 1.62, 0.150 * b), (-0.150, 1.455, 0.04), (-0.095, 1.40, -0.100 * b), (0.03, 1.22, -0.142 * b), (0.150 * b, 1.06, -0.080 * b), (0.185 * b, 0.96, 0.04), (0.180, 0.90, 0.160 * b)], 0.013, 6, squash=0.35, colour="#5b4a30", surf=CANVAS, rough=0.9)
    if "band" in extra:
        m.node(f"{name}.arm-l")
        loft(m, [(-0.212, 1.225, 0.01, 0.064 * b, 0.066 * b), (-0.206, 1.300, 0.01, 0.066 * b, 0.069 * b)], 14, 0, caps=False, colour="#b5352a", **cloth)
        m.node(f"{name}.chest")
    if "coat" in extra:
        loft(m, [(0, 0.80, 0.006, 0.190 * b, 0.146 * b), (0, 0.92, 0.004, 0.184 * b, 0.140 * b), (0, 1.02, 0.0, 0.174 * b, 0.128 * b)], 18, 0.04, seed + 9, caps=False, colour=top, **cloth)
    if oiled:
        # Long, and wide enough to work in. It closes in front, and its skirts go with the legs.
        c, dark = np.asarray(hexc(top)), np.asarray(hexc(top)) * 0.45
        for y in (1.02, 1.14, 1.26, 1.38):
            m.box((0.050, 0.012, 0.012), (0.004, y, -0.134 * b), rot(x=2), 0.002, colour="#3a3d3f", surf=METAL, metal=0.5, rough=0.45, least=0.7)
        m.node(f"{name}.hips")
        loft(m, [(0, 0.80, 0.005, 0.232 * b, 0.180 * b, 0.44), (0, 0.87, 0.005, 0.224 * b, 0.170 * b, 0.46), (0, 0.94, 0.004, 0.212 * b, 0.159 * b, 0.52), (0, 1.00, 0.002, 0.194 * b, 0.145 * b, 0.72), (0, 1.065, 0, 0.177 * b, 0.131 * b)], 36, 0.016, seed + 12, caps=False, colour=top, least=0.6, **worn)
        for s, side in ((-1, "l"), (1, "r")):
            m.node(f"{name}.leg-{side}")
            x, flat = s * 0.088, 0.42
            loft(m, [(x + s * 0.014, 0.505, 0.006, 0.136 * b, 0.184 * b, flat), (x + s * 0.008, 0.68, 0.006, 0.130 * b, 0.170 * b, flat), (x, 0.84, 0.006, 0.120 * b, 0.153 * b, flat), (x - s * 0.004, 0.945, 0.004, 0.110 * b, 0.141 * b, flat), (x - s * 0.008, 0.990, 0.002, 0.099 * b, 0.133 * b, flat), (x - s * 0.010, 1.022, 0.002, 0.088 * b, 0.113 * b, flat)], 26, 0.045, seed + 13 + s, colour=top, least=0.6, **worn)
            loft(m, [(x + s * 0.014, 0.500, 0.006, 0.128 * b, 0.174 * b, flat), (x + s * 0.014, 0.512, 0.006, 0.128 * b, 0.174 * b, flat)], 20, 0, colour=dark, **cloth)
        m.node(f"{name}.chest")
    if "issue" in extra:
        # The coat the Basin Authority gives its soldiers, on one who wants nobody to notice: the buttons are cut off, and
        # the badge is, but the cloth under it has not faded.
        thread, dark = {"colour": "#cfc6ae", **cloth}, np.asarray(hexc(top)) * 0.62
        loft(m, [(0, 1.452, 0.014, 0.098, 0.090), (0, 1.505, 0.018, 0.094, 0.088), (0, 1.552, 0.026, 0.100, 0.094)], 18, 0.02, seed + 11, caps=False, colour=np.asarray(hexc(top)) * 0.84, **cloth)
        loft(m, [(0, 1.550, 0.026, 0.097, 0.091), (0, 1.505, 0.018, 0.090, 0.084), (0, 1.462, 0.014, 0.093, 0.085)], 18, 0.02, seed + 11, caps=False, colour=dark, **cloth)
        for y in (1.10, 1.18, 1.26, 1.34):
            for s in (-1, 1):
                m.box((0.007, 0.012, 0.010), (s * 0.052, y, -0.131 * b), rot(x=2, z=s * 24), 0, **thread)
                m.box((0.012, 0.006, 0.010), (s * 0.052, y - 0.004, -0.131 * b), rot(x=2, z=-s * 15), 0, **thread)
        # One shoulder strap is left.
        m.box((0.052, 0.010, 0.120), (0.128, 1.452, 0.010), rot(z=-19), 0.004, colour=np.asarray(hexc(top)) * 0.80, **cloth)
        m.node(f"{name}.arm-l")
        m.slab([(-0.030, 0.038), (0.030, 0.038), (0.030, -0.006), (0, -0.044), (-0.030, -0.006)], 0.006, (-0.272 * b, 1.285, 0.010), rot(y=90), 0, colour=dark, **cloth)
        m.node(f"{name}.hips")
        loft(m, [(0, 0.84, 0.004, 0.13 * b, 0.110 * b), (0, 0.90, 0.004, 0.168 * b, 0.112 * b), (0, 0.95, 0.004, 0.170 * b, 0.114 * b), (0, 1.035, 0, 0.167 * b, 0.123 * b)], 20, 0.025, seed + 12, caps=False, colour=top, least=0.6, **cloth)
        loft(m, [(0, 1.004, 0, 0.176 * b, 0.133 * b), (0, 1.012, 0, 0.180 * b, 0.137 * b), (0, 1.046, 0, 0.178 * b, 0.135 * b), (0, 1.054, 0, 0.170 * b, 0.127 * b)], 20, 0, caps=False, colour="#3a2f26", surf=PAINT, rough=0.5)
        m.box((0.046, 0.052, 0.012), (0, 1.029, -0.140 * b), None, 0.004, colour="#6f7170", surf=METAL, metal=0.6, rough=0.5, least=0.6)
        for s, side in ((-1, "l"), (1, "r")):
            # The skirts of the coat go with the legs, so that he can walk and sit in it. They lap over in the middle.
            m.node(f"{name}.leg-{side}")
            x = s * 0.088
            flat = 0.42
            loft(m, [(x + s * 0.010, 0.520, 0.006, 0.120 * b, 0.166 * b, flat), (x + s * 0.006, 0.68, 0.006, 0.118 * b, 0.158 * b, flat), (x, 0.84, 0.006, 0.113 * b, 0.146 * b, flat), (x - s * 0.004, 0.945, 0.004, 0.104 * b, 0.135 * b, flat), (x - s * 0.008, 0.990, 0.002, 0.094 * b, 0.127 * b, flat), (x - s * 0.010, 1.022, 0.002, 0.084 * b, 0.108 * b, flat)], 24, 0.018, seed + 13 + s, colour=top, least=0.6, **cloth)
            loft(m, [(x + s * 0.010, 0.516, 0.006, 0.112 * b, 0.156 * b, flat), (x + s * 0.010, 0.526, 0.006, 0.112 * b, 0.156 * b, flat)], 20, 0, colour=dark * 0.5, **cloth)
        m.node(f"{name}.chest")
    if "jacket" in extra:
        loft(m, [(0, 0.965, 0.0, 0.176 * b, 0.132 * b), (0, 1.0, 0.0, 0.180 * b, 0.135 * b), (0, 1.05, 0.0, 0.173 * b, 0.128 * b)], 18, 0.03, seed + 5, caps=False, colour=np.asarray(hexc(top)) * 0.85, **cloth)


def skirt(m, name, colour, b, seed, apron=None):
    """Hangs from the hips. Each half of it goes with the leg that is inside it: src/view/figure.ts sees to that. An apron
    lies on it, so it has the same corners as the skirt has in front, and the two never cut through each other."""
    m.node(f"{name}.skirt")
    rings = [(0.40, 0.01, 0.235, 0.205), (0.58, 0.01, 0.225, 0.190), (0.80, 0.008, 0.205, 0.162), (0.96, 0.004, 0.180, 0.135), (1.03, 0.0, 0.166, 0.122)]
    sides, folds = 22, 0.055
    cloth = {"surf": CLOTH, "rough": 0.95, "smooth": 75}

    def at(i, j, out):
        y, z, wide, deep = rings[i]
        t = 2 * math.pi * j / sides
        f = 1 + folds * math.sin(j % sides * 2.3 + i * 1.9 + seed) * math.sin(i * 1.3 + (j % sides) * 0.7 + seed * 2)
        return vec((wide * b * f + out) * math.cos(t), y, z + (deep * b * f + out) * math.sin(t))

    around = [[at(i, j, 0) for j in range(sides + 1)] for i in range(len(rings))]
    m.grid(around, flip=True, colour=colour, **cloth)
    m.grid([[at(i, j, -0.004) for j in range(sides + 1)] for i in range(len(rings))], colour=np.asarray(hexc(colour)) * 0.5, **cloth)
    if apron:
        front = range(14, 20)
        high = lambda i, k, out: [at(i, j, out) * (1 - k) + at(i + 1, j, out) * k for j in front]
        m.grid([high(0, 0.55, 0.013), high(1, 0, 0.013), high(2, 0, 0.013), high(3, 0, 0.013), high(3, 0.86, 0.013)], both=True, colour=apron, **cloth)


def build():
    m = Model()
    m.apart = True
    person(m, "dagny", "#d3a182", "#b3a78f", "#7b4a2e", "#4b5257", "#43352a", "braid", "rolled", 1.0, 1, ("headset", "jacket", "pockets"))
    # Emil Wick, sixty, in his walking coat, with his tools at his side.
    person(m, "emil", "#dcb294", "#d8d4cb", "#6d5a45", "#4a4a4c", "#4a3526", "short", "long", 0.94, 2, ("coat", "glasses", "moustache", "flatcap", "satchel"), wear="#7c7467")
    # Ylva Teske holds the bridge for the Front. Twice, because she puts a hat on.
    for name, hat in (("ylva", ()), ("ylva-hat", ("beanie",))):
        person(m, name, "#e3b99c", "#c9a56a", "#5f6446", "#4f4a40", "#33291f", "braid", "long", 0.96, 4, ("headset", "jacket", "gloves", "pockets", "rifle", "band", *hat), wear="#8a3d2c")
    # Tilda is eleven and wears somebody else's jersey.
    person(m, "tilda", "#e6bfa2", "#a4532c", "#c9953a", "#4b5a6b", "#a3372a", "plaits", "long", 0.86, 6, ("jacket",), head=1.16)
    person(m, "hedda", "#d6a88a", "#8d8880", "#6f4a52", "#54484a", "#352b25", "bun", "rolled", 1.14, 7, ("scarf", "apron"), wear="#8c4a3a")
    skirt(m, "hedda", "#4d5563", 1.14, 7, APRON)
    # Casper Teske, her son, nineteen: as he comes, in the coat of the wrong side, and as he is at home, in his father's
    # jacket and a hat off the same needles as his sister's.
    person(m, "casper", "#e0b598", "#93754a", "#5e6772", "#45484d", "#2d2723", "shaggy", "long", 0.95, 9, ("issue",))
    person(m, "casper-home", "#e0b598", "#93754a", "#6f5038", "#565041", "#352b25", "shaggy", "long", 0.98, 9, ("jacket", "pockets", "beanie"), wear="#8a3d2c")
    person(m, "oleg", "#dcae8f", "#6e655a", "#48586a", "#50503f", "#352b25", "short", "rolled", 1.08, 5, ("gloves", "beard", "jacket"))
    # What they put on when it rains. Tilda's was bought for her to grow into.
    person(m, "tilda-coat", "#e6bfa2", "#a4532c", "#d8a419", "#4b5a6b", "#a3372a", "plaits", "long", 1.06, 6, ("oilskin", "souwester"), head=1.16, wear="#d8a419")
    person(m, "ylva-coat", "#e3b99c", "#c9a56a", "#4f5638", "#4f4a40", "#33291f", "braid", "long", 1.04, 4, ("oilskin", "hood", "gloves", "rifle", "band"), wear="#4f5638")
    person(m, "oleg-coat", "#dcae8f", "#6e655a", "#33423f", "#50503f", "#352b25", "short", "long", 1.14, 5, ("oilskin", "souwester", "gloves", "beard"), wear="#2c3230")
    person(m, "yara-coat", "#8f5d40", "#221a17", "#3f566b", "#454b4a", "#352b25", "bald", "long", 1.02, 8, ("oilskin", "hood", "gloves"), wear="#3f566b")
    person(m, "yara", "#8f5d40", "#221a17", "#5c6b48", "#454b4a", "#352b25", "bun", "long", 0.95, 8, ("gloves", "muffler", "pockets"), wear="#3f6f73")
    return m
