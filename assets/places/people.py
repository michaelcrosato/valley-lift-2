"""The people of the first job, each as eleven stiff pieces that turn at the joints (src/view/figure.ts moves them).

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
SMILE = "#3a231b"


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


def person(m, name, skin, hair, top, legs, boots="#3a3029", style="short", sleeves="long", build=1.0, seed=0, extra=()):
    cloth = {"surf": CLOTH, "rough": 0.93}
    canvas = {"surf": CANVAS, "rough": 0.9}
    flesh = {"surf": PAINT, "rough": 0.62, "colour": skin}

    def at(joint):
        pivot, parent = JOINTS[joint]
        m.node(f"{name}.{joint}", pivot, f"{name}.{parent}" if parent else None)

    b = build
    at("hips")
    loft(m, [(0, 0.80, 0.005, 0.10, 0.085), (0, 0.84, 0.005, 0.155 * b, 0.115 * b), (0, 0.92, 0.008, 0.170 * b, 0.128 * b), (0, 1.00, 0.004, 0.158 * b, 0.115 * b), (0, 1.05, 0, 0.150 * b, 0.108 * b)], colour=legs, folds=0.02, seed=seed, **canvas)
    loft(m, [(0, 1.005, 0, 0.162 * b, 0.119 * b), (0, 1.045, 0, 0.160 * b, 0.117 * b)], colour="#2f2720", surf=PAINT, rough=0.5)
    m.box((0.05, 0.035, 0.012), (0, 1.025, -0.121 * b), None, 0.003, colour=STEEL, surf=METAL, metal=0.7, rough=0.4)

    at("chest")
    long = 0.94 if "coat" in extra else 1.0
    loft(m, [(0, long, 0.0, 0.168 * b, 0.124 * b), (0, 1.06, 0.0, 0.164 * b, 0.120 * b), (0, 1.16, 0.0, 0.172 * b, 0.122 * b), (0, 1.27, 0.002, 0.188 * b, 0.130 * b, 0.92), (0, 1.36, 0.006, 0.204 * b, 0.124 * b, 0.88), (0, 1.415, 0.010, 0.196 * b, 0.106 * b, 0.92), (0, 1.448, 0.012, 0.150 * b, 0.086), (0, 1.470, 0.012, 0.100, 0.076), (0, 1.488, 0.010, 0.072, 0.066)], 18, 0.028, seed, colour=top, **cloth)
    # Collar, front seam, pockets.
    loft(m, [(0, 1.455, 0.010, 0.086, 0.078), (0, 1.50, 0.012, 0.076, 0.070), (0, 1.515, 0.012, 0.070, 0.064)], 14, 0, caps=False, colour=np.asarray(hexc(top)) * 0.86, **cloth)
    m.box((0.018, 0.40, 0.012), (0, 1.22, -0.127 * b), rot(x=1.5), 0.002, colour=np.asarray(hexc(top)) * 0.72, **cloth)
    for s in (-1, 1):
        m.box((0.085, 0.095, 0.018), (s * 0.088, 1.30, -0.121 * b), rot(x=4, y=-s * 14), 0.006, colour=np.asarray(hexc(top)) * 0.9, **cloth)
        m.box((0.09, 0.03, 0.02), (s * 0.088, 1.345, -0.122 * b), rot(x=4, y=-s * 14), 0.004, colour=np.asarray(hexc(top)) * 0.8, **cloth)

    at("head")
    loft(m, [(0, 1.44, 0.012, 0.058, 0.060), (0, 1.52, 0.006, 0.053, 0.056), (0, 1.58, 0.004, 0.055, 0.060)], 12, caps=False, **flesh)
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
    if style == "bun":
        m.ball((0.046, 0.044, 0.040), (0, 1.665, 0.128), None, 6, 10, colour=hair, **cloth)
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
        cap(0.021, 1.632, 1.688, "#8a3d2c")
        loft(m, [(0, 1.655, 0.002, 0.099, 0.120), (0, 1.690, 0.002, 0.099, 0.120)], 18, caps=False, colour="#77321f", **cloth)
    if "scarf" in extra:
        cap(0.018, 1.56, 1.712, "#41626b")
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

    for s, side in ((-1, "l"), (1, "r")):
        at(f"arm-{side}")
        x = s * 0.195
        loft(m, [(x + s * 0.020, 1.105, 0.01, 0.050 * b, 0.050 * b), (x + s * 0.019, 1.18, 0.01, 0.055 * b, 0.055 * b), (x + s * 0.014, 1.30, 0.01, 0.060 * b, 0.063 * b), (x + s * 0.003, 1.365, 0.01, 0.062 * b, 0.067 * b), (x - s * 0.008, 1.410, 0.01, 0.054 * b, 0.060 * b), (x - s * 0.026, 1.436, 0.01, 0.030, 0.036)], 12, 0.05, seed + s, colour=top, **cloth)
        at(f"fore-{side}")
        x = s * 0.216
        if sleeves == "long":
            loft(m, [(x + s * 0.004, 0.905, 0.004, 0.037, 0.040), (x + s * 0.004, 0.93, 0.004, 0.043 * b, 0.045 * b), (x + s * 0.002, 1.03, 0.007, 0.047 * b, 0.049 * b), (x, 1.13, 0.01, 0.050 * b, 0.051 * b), (x, 1.165, 0.01, 0.038, 0.040)], 12, 0.05, seed + s * 2, colour=top, **cloth)
        else:
            loft(m, [(x + s * 0.004, 0.905, 0.004, 0.024, 0.029), (x + s * 0.003, 0.97, 0.005, 0.029, 0.034), (x + s * 0.002, 1.05, 0.008, 0.038, 0.040), (x, 1.12, 0.01, 0.038, 0.040)], 11, caps=False, **flesh)
            loft(m, [(x, 1.060, 0.009, 0.050 * b, 0.051 * b), (x, 1.085, 0.01, 0.053 * b, 0.054 * b), (x, 1.13, 0.01, 0.050 * b, 0.051 * b), (x, 1.165, 0.01, 0.038, 0.040)], 12, 0.04, seed + s * 2, colour=np.asarray(hexc(top)) * 0.93, **cloth)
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
        loft(m, [(x + s * 0.004, 0.47, -0.002, 0.058 * b, 0.060 * b), (x + s * 0.004, 0.52, -0.002, 0.063 * b, 0.065 * b), (x + s * 0.003, 0.64, 0.0, 0.071 * b, 0.076 * b), (x + s * 0.001, 0.80, 0.002, 0.083 * b, 0.092 * b), (x - s * 0.006, 0.90, 0.006, 0.082 * b, 0.098 * b), (x - s * 0.016, 0.945, 0.006, 0.050, 0.070)], 13, 0.03, seed + s * 3, colour=legs, **canvas)
        if "pockets" in extra:
            m.box((0.03, 0.15, 0.12), (x + s * 0.080 * b, 0.68, 0.0), None, 0.008, colour=np.asarray(hexc(legs)) * 0.92, **canvas)
        at(f"shin-{side}")
        x = s * 0.100
        loft(m, [(x, 0.135, 0.014, 0.052, 0.058), (x, 0.17, 0.012, 0.060 * b, 0.066 * b), (x, 0.30, 0.012, 0.058 * b, 0.064 * b), (x, 0.42, 0.004, 0.060 * b, 0.064 * b), (x, 0.50, -0.002, 0.060 * b, 0.063 * b), (x, 0.535, -0.002, 0.044, 0.048)], 13, 0.045, seed + s * 4, colour=legs, **canvas)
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
    if "vest" in extra:
        loft(m, [(0, 1.02, 0.0, 0.180 * b, 0.136 * b), (0, 1.16, 0.0, 0.185 * b, 0.136 * b), (0, 1.27, 0.002, 0.199 * b, 0.143 * b, 0.92), (0, 1.35, 0.006, 0.196 * b, 0.136 * b, 0.90), (0, 1.43, 0.010, 0.150 * b, 0.112 * b, 0.95), (0, 1.462, 0.012, 0.108, 0.092)], 18, 0.012, seed, caps=False, colour="#ebe6d8", **cloth)
        for y in (1.09,):
            loft(m, [(0, y, 0.0, 0.187 * b, 0.140 * b), (0, y + 0.045, 0.0, 0.189 * b, 0.141 * b)], 18, 0, caps=False, colour=ORANGE, surf=CLOTH, rough=0.8)
        hand(m, (0, 1.29, 0.153 * b), np.eye(3), 0.21, back=None)
        hand(m, (0.085, 1.31, -0.146 * b), rot(y=170), 0.085, back=None)
    if "coat" in extra:
        loft(m, [(0, 0.80, 0.006, 0.190 * b, 0.146 * b), (0, 0.92, 0.004, 0.184 * b, 0.140 * b), (0, 1.02, 0.0, 0.174 * b, 0.128 * b)], 18, 0.04, seed + 9, caps=False, colour=top, **cloth)
    if "jacket" in extra:
        loft(m, [(0, 0.965, 0.0, 0.176 * b, 0.132 * b), (0, 1.0, 0.0, 0.180 * b, 0.135 * b), (0, 1.05, 0.0, 0.173 * b, 0.128 * b)], 18, 0.03, seed + 5, caps=False, colour=np.asarray(hexc(top)) * 0.85, **cloth)


def build():
    m = Model()
    m.apart = True
    person(m, "dagny", "#d3a182", "#b3a78f", "#7b4a2e", "#4b5257", "#43352a", "braid", "rolled", 1.0, 1, ("headset", "jacket", "pockets"))
    person(m, "maren", "#e2b799", "#5a3b28", "#5f8b8f", "#5b5a52", "#4a3b2e", "bun", "rolled", 0.95, 2, ("coat", "glasses"))
    person(m, "tobin", "#a8754f", "#1f1a17", "#5d6440", "#5b5645", "#3a3029", "short", "rolled", 1.06, 3, ("cap", "gloves", "pockets", "beard"))
    person(m, "ansa", "#e0b08c", "#a4532c", "#6b3b30", "#46505a", "#3a3029", "braid", "long", 0.97, 4, ("beanie", "gloves", "pockets"))
    person(m, "oleg", "#dcae8f", "#6e655a", "#48586a", "#50503f", "#352b25", "short", "long", 1.08, 5, ("vest", "gloves", "beard"))
    person(m, "yara", "#8f5d40", "#221a17", "#7a6a4a", "#454b4a", "#352b25", "bun", "long", 0.95, 6, ("vest", "gloves", "scarf"))
    return m
