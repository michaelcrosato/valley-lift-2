"""What a crash leaves of a Heron's rotor: stubs for the hub, and the pieces that fly off."""

import numpy as np
from parts import *  # noqa: F403
from solid import METAL, Model, hexc, rot, vec

BLADE, WHITE, YELLOW, SKIN_INSIDE, CORE = "#2e302d", "#d8d6cc", "#dba02a", "#8b8f86", "#b09a63"

# The same blade section as in heron.py: how far back along the chord, and how thick there.
CHORD = np.array([0, 0.012, 0.05, 0.11, 0.17, 0.23, 0.29, 0.35, 0.42, 0.49, 0.56, 0.63, 0.70, 0.77, 0.84, 0.92, 1.0])
THICK = 2.97 * np.sqrt(CHORD) - 1.26 * CHORD - 3.52 * CHORD**2 + 2.84 * CHORD**3 - 1.036 * CHORD**4


def paint(s):
    return YELLOW if s > 6.42 else WHITE if s > 6.12 else BLADE


def blade(m, spans, seed, chord=0.42, torn=(False, True), bend=0.0, twist=0.0, middle=0.0, place=None, colour=paint):
    """A length of blade along -z, `spans` metres from the hub. A torn end has its skins peeled apart and its spar
    sticking out. `bend` lifts the far end so many metres and `twist` turns it so many radians, both mostly near it."""
    rng = np.random.default_rng(seed)
    s = np.asarray(spans, dtype=float)
    first, last = s[0], s[-1]
    q = (CHORD - 0.27) * chord
    tears = []
    for end, open_ in zip((first, last), torn):
        if not open_:
            tears.append(None)
            continue
        # A break runs slantwise and jumps at every rib.
        slant = np.cumsum(rng.normal(0, 0.03, len(q)))
        ragged = 0.03 + np.clip(slant - slant.min(), 0, 0.2) + 0.09 * rng.random(len(q)) ** 2.5
        tears.append((end, ragged))

    def shape(at, x, y):
        """Puts points of the section `at` metres out where the bent blade has them."""
        t = np.clip((at - first) / max(last - first, 0.1), 0, 1.25)
        a = np.radians(np.interp(at, [0.9, 6.9], [5.5, -2.0])) + twist * t**2.4
        buckle = 0.012 * np.sin(at * 9 + seed) * t
        out = np.column_stack([x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a) + bend * t**2.2 + buckle, -(at - middle)])
        return place(out) if place else out

    for up in (1, -1):
        rows_, cols = [], []
        thick = THICK * 0.12 * chord * (0.55 if up > 0 else -0.35)
        curl = np.interp(CHORD, np.linspace(0, 1, 5), 0.01 + 0.09 * rng.random(5) ** 1.5)
        slide = rng.normal(0, 0.004, len(q))

        def peel(tear, way):
            end, ragged = tear
            for t in (1.0, 0.66, 0.33) if way < 0 else (0.33, 0.66, 1.0):
                at = end + way * ragged * t
                y = thick + up * curl * t**2 * (0.5 + ragged * 2)
                rows_.append(np.concatenate([shape(a, np.array([x]), np.array([h])) for a, x, h in zip(at, q + slide * t, y)]))
                cols.append(np.tile(hexc(SKIN_INSIDE if t > 0.9 else colour(end)), (len(q), 1)))

        if tears[0]:
            peel(tears[0], -1)
        for at in s:
            rows_.append(shape(np.full(len(q), at), q, thick))
            cols.append(np.tile(hexc(colour(at - 0.0005)), (len(q), 1)))
        if tears[1]:
            peel(tears[1], 1)
        m.grid(np.array(rows_), flip=up < 0, both=True, colour=np.concatenate(cols), rough=0.5, smooth=50)

    for tear, way in zip(tears, (-1, 1)):
        if tear is None:
            at = first if way < 0 else last
            ring = np.concatenate([shape(np.full(len(q), at), q, THICK * 0.12 * chord * 0.55), shape(np.full(len(q), at), q, -THICK * 0.12 * chord * 0.35)[::-1][1:-1]])
            face = tuple(range(len(ring)))
            m.add(ring, [face, face[::-1]], colour=colour(at), rough=0.5, smooth=1)
            continue
        end, ragged = tear
        reach = 0.16 + 0.26 * rng.random()
        path = [shape(np.array([end - way * 0.12 + way * k * (reach + 0.12) / 3]), np.array([-0.05 * chord]), np.array([0.05 * k**2 * (rng.random() - 0.35) * reach]))[0] for k in range(4)]
        m.tube(path, [0.019, 0.019, 0.016, 0.008], 6, colour="#a9aca6", surf=METAL, rough=0.35, metal=0.9)
        # The foam between the skins breaks off in lumps.
        for k in range(3):
            x = chord * (0.02 + 0.2 * k + 0.1 * rng.random())
            at = shape(np.array([end + way * (0.02 + 0.09 * rng.random())]), np.array([x]), np.array([0.0]))[0]
            m.box((0.07, 0.022, 0.12 + 0.1 * rng.random()), at, rot(x=rng.uniform(-14, 14), y=rng.uniform(-25, 25)), 0.006, colour=CORE, rough=0.95)


def sheet(m, wide, long, seed, outside, crumple=1.0):
    """A torn piece of the skin, painted outside and primed inside."""
    rng = np.random.default_rng(seed)
    n, k = 9, 7
    u, v = np.meshgrid(np.linspace(-0.5, 0.5, k), np.linspace(-0.5, 0.5, n))
    edge = np.maximum(np.abs(u), np.abs(v)) * 2
    ragged = rng.normal(0, 0.05, (n, k)) * (edge > 0.95)
    x = (u + ragged) * wide
    z = (v + np.roll(ragged, 3, 0)) * long
    y = 0.16 * wide * (np.cos(u * 3.6) - 0.8)
    for _ in range(3):
        a = rng.uniform(0, 2 * np.pi)
        d = u * np.cos(a) + v * np.sin(a) - rng.uniform(-0.25, 0.25)
        y += crumple * 0.22 * wide * np.abs(d) * rng.choice([-1, 1])
    p = np.dstack([x, y - y.mean(), z])
    m.grid(p, colour=outside, rough=0.5, smooth=24)
    m.grid(p - [0, 0.004, 0], flip=True, colour="#7f866b", rough=0.75, smooth=24)


def build():
    m = Model()
    m.apart = True
    m.node("stubs")
    for k, (end, bend, twist, lag, seed) in enumerate(((2.65, -0.62, 0.55, 15, 3), (1.6, 0.2, -0.5, -9, 5), (3.3, 0.5, 0.9, 6, 8), (1.18, -0.05, -0.2, -22, 11))):
        about, turned = rot(y=90 * k), rot(y=lag)
        hinge = vec(0, 0, -0.62)
        spans = np.concatenate([[0.94], np.linspace(1.15, end, max(3, int((end - 1.15) / 0.28) + 2))]) if end > 1.3 else np.array([0.94, 1.06, end])
        blade(m, spans, seed, bend=bend, twist=twist, torn=(False, True), place=lambda p, r=about, t=turned, h=hinge: ((p - h) @ t.T + h) @ r.T)

    m.node("blade-length", (8, 0, 0))
    with m.put(8, 0, 0):
        blade(m, np.linspace(3.0, 5.2, 9), 21, torn=(True, True), bend=0.22, twist=0.35, middle=4.1)
    m.node("blade-tip", (12, 0, 0))
    with m.put(12, 0, 0):
        blade(m, [4.9, 5.2, 5.6, 6.0, 6.12, 6.121, 6.42, 6.421, 6.7, 6.9], 27, torn=(True, False), bend=-0.12, twist=-0.2, middle=5.95)
    m.node("tail-blade", (16, 0, 0))
    with m.put(16, 0, 0):
        blade(m, [0.2, 0.45, 0.7, 1.02, 1.021, 1.3], 33, chord=0.2, torn=(True, False), bend=0.1, twist=0.3, middle=0.75, colour=lambda s: YELLOW if s > 1.02 else BLADE)
    m.node("panel", (20, 0, 0))
    with m.put(20, 0, 0):
        sheet(m, 0.62, 0.8, 41, "#565b38")
    m.node("panel-pale", (23, 0, 0))
    with m.put(23, 0, 0):
        sheet(m, 0.4, 0.62, 47, "#cfc7a9", 1.3)
    return m
