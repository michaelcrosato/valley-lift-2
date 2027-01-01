"""What hangs on a line under a helicopter, and the ring at the other end of the line. Each load stands on 0. Where its line
is made fast, how big it is and what it weighs is in the LOADS of the feature that has it."""

import math

import numpy as np
from ferry import hull
from furniture import round_table
from parts import *  # noqa: F403
from solid import Model

REACH = 0.9
GROUND = 0.0

# The reel: how high its axle is, how big its cheeks are, and where the line is made fast. Also in src/features/wire/sim.ts.
AXLE, CHEEK, EYE = 0.68, 0.54, 1.47
HALF = 0.27  # from the middle to the inside of a cheek
SIDE = 0.40  # and to the frame
COPPER = "#b4683a"
FRAME = {"colour": "#5b6242", "surf": WORN, "rough": 0.55, "metal": 0.15}


def bar(m, a, b, wide, thick, **k):
    """A flat bar from a to b, its thin side along x."""
    a, b = vec(*a), vec(*b)
    d = b - a
    m.box((thick, float(np.linalg.norm(d)), wide), (a + b) / 2, rot(x=math.degrees(math.atan2(d[2], d[1]))), 0.003, **k)


def bolt(m, at, side, r=0.016, **k):
    k = {"colour": IRONGREY, "surf": METAL, "metal": 0.7, "rough": 0.5, **k}
    m.lathe([(r, 0), (r, 0.010), (r * 0.6, 0.014), (0, 0.014)], at, rot(z=-90 * side), 6, **k)


def stand(m):
    """The frame that holds the axle, stands on two runners, and has an eye at the top."""
    rng = np.random.default_rng(101)
    for s in (-1, 1):
        x = s * SIDE
        # Runners off an old sledge, turned up at their ends.
        m.box((0.11, 0.085, 1.10), (x, 0.0425, 0), None, 0.008, colour=shades(rng, OLDWOOD, 0.08), surf=PLANKS, rough=0.9, along=2, tint=grime(0.0, 0.3, 0.45, 0.15, 5 + s))
        for e in (-1, 1):
            m.box((0.11, 0.085, 0.16), (x, 0.062, e * 0.605), rot(x=-e * 17), 0.008, colour=shades(rng, OLDWOOD, 0.08), surf=PLANKS, rough=0.9, along=2)
        for e in (-1, 1):
            bar(m, (x, 0.08, e * 0.50), (x, EYE - 0.12, e * 0.03), 0.055, 0.010, **FRAME)
            bar(m, (x - s * 0.022, 0.09, e * 0.50), (x - s * 0.022, EYE - 0.13, e * 0.045), 0.010, 0.044, **FRAME)
            m.box((0.09, 0.012, 0.13), (x, 0.091, e * 0.50), None, 0.003, **FRAME)
            bolt(m, (x, 0.097, e * 0.545), 0, 0.013)
        m.box((0.012, EYE - 0.18, 0.075), (x + s * 0.004, 0.085 + (EYE - 0.18) / 2, 0), None, 0.003, **FRAME)
        m.box((0.010, 0.05, 0.74), (x + s * 0.004, 0.36, 0), None, 0.003, **FRAME)
        # The bearing, black with grease.
        m.lathe([(0.085, 0), (0.085, 0.034), (0.062, 0.048), (0.040, 0.048), (0.040, 0.075), (0, 0.075)], (x + s * 0.008, AXLE, 0), rot(z=-90 * s), 16, colour="#2b2a26", surf=METAL, metal=0.5, rough=0.4)
        for a in range(4):
            t = math.radians(45 + 90 * a)
            bolt(m, (x + s * 0.040, AXLE + 0.068 * math.sin(t), 0.068 * math.cos(t)), s, 0.010)
    for e in (-1, 1):
        m.box((2 * SIDE + 0.10, 0.075, 0.095), (0, 0.128, e * 0.47), None, 0.007, colour=shades(rng, OLDWOOD, 0.1), surf=PLANKS, rough=0.9, along=0, tint=grime(0.0, 0.4, 0.4, 0.15, 11 + e))
    # Across the top, with the eye the line is made fast in.
    m.tube([(-SIDE - 0.05, EYE - 0.12, 0), (SIDE + 0.05, EYE - 0.12, 0)], 0.030, 12, **FRAME)
    for s in (-1, 1):
        m.box((0.03, 0.12, 0.13), (s * SIDE, EYE - 0.12, 0), None, 0.006, **FRAME)
    m.slab([(-0.09, -0.02), (0.09, -0.02), (0.045, 0.10), (0.02, 0.125), (-0.02, 0.125), (-0.045, 0.10)], 0.022, (0, EYE - 0.105, 0), None, 0.004, **{**FRAME, "colour": "#4a5038"})
    a = np.linspace(math.radians(-55), math.radians(235), 15)
    m.tube([(0, EYE + 0.022 + 0.052 * math.sin(t), 0.040 * math.cos(t)) for t in a], 0.011, 8, colour=STEEL, surf=METAL, metal=0.8, rough=0.35)
    m.tube([(0, EYE - 0.020, -0.062), (0, EYE - 0.020, 0.062)], 0.012, 8, colour=STEEL, surf=METAL, metal=0.8, rough=0.4)
    # Whose it was before it changed hands: a white shield on a tin plate.
    m.box((0.012, 0.21, 0.19), (SIDE + 0.022, 0.36, 0.0), None, 0.003, **{**FRAME, "colour": "#666d4a"})
    shield = [(-0.062, 0.075), (0.062, 0.075), (0.062, 0.0), (0.045, -0.045), (0, -0.082), (-0.045, -0.045), (-0.062, 0.0)]
    m.slab(shield, 0.003, (SIDE + 0.030, 0.36, 0), rot(y=90), 0, colour="#dcd6c2", surf=WORN, rough=0.7)
    m.slab([(x * 0.62, y * 0.62) for x, y in shield], 0.003, (SIDE + 0.0315, 0.36, 0), rot(y=90), 0, colour="#666d4a", surf=WORN, rough=0.6)


def cheek(m, s, rng, gone=()):
    """One wooden side of the drum: six boards cut round, two across them, and an iron plate with the axle in it. Of the
    boards that are `gone` there are only stumps."""
    x, thick, n = s * (HALF + 0.018), 0.036, 6
    for i in range(n):
        lo, hi = -CHEEK + 2 * CHEEK * i / n + 0.002, -CHEEK + 2 * CHEEK * (i + 1) / n - 0.002
        z = np.linspace(lo, hi, 7)
        y = np.sqrt(np.maximum(CHEEK**2 - z**2, 0.0))
        if i in gone:
            # Snapped where the board across them ends.
            snap = 0.235 + 0.07 + rng.uniform(0, 0.05, 7)
            y = np.minimum(y, snap)
        outline = [(a, -b) for a, b in zip(z, y)] + [(a, b) for a, b in zip(z[::-1], y[::-1])]
        m.slab(outline, thick, (x, AXLE, 0), rot(y=90), 0.004, colour=shades(rng, "#a98c60", 0.13), surf=PLANKS, rough=0.88, along=1)
    for e in (-1, 1):
        m.box((0.028, 0.115, 0.92), (x + s * 0.031, AXLE + e * 0.235, 0), None, 0.005, colour=shades(rng, "#9c8058", 0.08), surf=PLANKS, rough=0.88, along=2)
        for z in np.linspace(-0.38, 0.38, 5):
            bolt(m, (x + s * 0.045, AXLE + e * 0.235, z), s, 0.011)
    m.lathe([(0.115, 0), (0.115, 0.012), (0.05, 0.014), (0.05, 0.05), (0, 0.05)], (x + s * 0.018, AXLE, 0), rot(z=-90 * s), 14, colour="#3a3a36", surf=METAL, metal=0.6, rough=0.55)


def drum_(m):
    """What turns: two cheeks and the wire wound between them, fresh from the works and not yet brown."""
    rng = np.random.default_rng(102)
    for s in (-1, 1):
        cheek(m, s, rng)
    wound_(m, 102)
    # Its end is tucked under a nail.
    m.tube([(HALF - 0.05, AXLE + 0.30, -0.31), (HALF - 0.02, AXLE + 0.38, -0.27), (HALF + 0.040, AXLE + 0.41, -0.22), (HALF + 0.046, AXLE + 0.36, -0.16)], 0.0045, 6, colour=COPPER, surf=METAL, metal=0.85, rough=0.35)


def wound_(m, seed, deep=0.435):
    """The wire on the drum, fresh from the works and not yet brown."""
    rng = np.random.default_rng(seed)
    turns = 27
    step = 2 * (HALF - 0.004) / turns
    profile = [(0.10, -HALF + 0.004)]
    for i in range(turns):
        at = -HALF + 0.004 + step * i
        out = deep - 0.010 * float(rng.uniform())
        profile += [(out - 0.007, at + 0.05 * step), (out, at + 0.5 * step), (out - 0.007, at + 0.95 * step)]
    profile.append((0.10, HALF - 0.004))

    def rubbed(v):
        # Brighter where it was rubbed on the way, darker between.
        a = np.arctan2(v[:, 2], v[:, 1] - AXLE)
        k = 0.9 + 0.22 * noise3(np.column_stack([v[:, 0] * 40, a * 2.2, 0 * a]), 103)
        return np.column_stack([k, k * 0.98, k * 0.95])

    m.lathe(profile, (0, AXLE, 0), rot(z=-90), 40, colour=COPPER, surf=METAL, metal=0.85, rough=0.36, smooth=80, tint=rubbed, least=0.45)


def warp(m, name, fn):
    """Bends everything a node has so far."""
    for ch in m.nodes[name]["chunks"]:
        ch["v"] = fn(ch["v"])


# How far the top of the frame has gone to one side.
LEAN = 0.27


def dropped(m):
    """The same after a fall: the frame has given way to one side, a cheek has lost its boards, and wire has sprung out."""
    stand(m)

    def leans(v):
        y = v[:, 1]
        up = smooth(0.05, 1.45, y)
        # One side has buckled, the other has gone with it.
        side = smooth(-0.1, 0.5, v[:, 0])
        out = v.copy()
        out[:, 0] += LEAN * up + 0.09 * side * np.sin(np.pi * np.clip(y / 1.3, 0, 1))
        out[:, 2] += 0.16 * up * side + 0.12 * side * np.sin(np.pi * np.clip(y / 1.2, 0, 1))
        out[:, 1] -= 0.10 * up * (0.3 + side)
        # A runner has come up at one end.
        out[:, 1] += 0.10 * smooth(0.25, 0.7, v[:, 2]) * smooth(0.2, -0.3, v[:, 0]) * smooth(0.5, 0.0, y)
        return out

    warp(m, m.at, leans)
    lean = LEAN * float(smooth(0.05, 1.45, np.array([AXLE]))[0]) + 0.02
    m.node("reel-broken-drum", (lean, AXLE - 0.04, 0), "reel-broken")
    rng = np.random.default_rng(104)
    # It sits askew on its axle, and would wobble if it were turned.
    with m.put(lean, AXLE - 0.04, 0, r=rot(z=-7, y=3)), m.put(0, -AXLE, 0):
        for s in (-1, 1):
            cheek(m, s, rng, gone=(0, 1) if s > 0 else (5,))
        wound_(m, 105, 0.42)
        copper = {"colour": COPPER, "surf": METAL, "metal": 0.85, "rough": 0.35}
        # Loops that have jumped off it, each round its own middle.
        for i in range(15):
            r, x = rng.uniform(0.44, 0.44 + 0.022 * i), rng.uniform(-HALF, HALF + 0.12)
            slip, tip = rng.uniform(0.0, 0.16), rng.uniform(-0.42, 0.42)
            a0 = rng.uniform(0, 2 * math.pi)
            a = np.linspace(a0, a0 + rng.uniform(3.4, 6.1), 26)
            wob = rng.uniform(0.01, 0.035)
            m.tube([(x + tip * math.sin(t - a0) * 0.5 + wob * math.sin(3 * t), AXLE + slip * math.sin(a0) + (r + wob * math.sin(2 * t + i)) * math.sin(t), slip * math.cos(a0) + (r + wob * math.cos(3 * t)) * math.cos(t)) for t in a], 0.0045, 5, **copper)
        # And the end, which points at whoever comes near it.
        m.tube([(0.10, AXLE + 0.42, 0.05), (0.16, AXLE + 0.56, 0.16), (0.24, AXLE + 0.60, 0.33), (0.20, AXLE + 0.50, 0.50), (0.09, AXLE + 0.48, 0.55)], 0.0045, 6, **copper)


def rag(m):
    """One of Emil's handkerchiefs, tied to the wire by a corner. It flies towards -z from there."""
    side = 0.34
    rows = np.linspace(0.02, 1, 13)
    out = side * math.sqrt(2)
    p = [[(0, side / math.sqrt(2) * t * (1 - abs(2 * u - 1)) * 0.94, -out * u) for u in rows] for t in np.linspace(-1, 1, 7)]
    m.grid(p, both=True, colour="#b3271f", flag="wave", surf=CLOTH, rough=0.95, least=0.85, tint=lambda v: 0.86 + 0.28 * noise3(v * 6.0, 106))
    m.ball((0.020, 0.024, 0.022), (0, 0, 0), None, 5, 8, colour="#a3241d", surf=CLOTH, rough=0.95, least=0.8)
    for s in (-1, 1):
        m.tube([(0, 0, 0), (0.006 * s, 0.026 * s, 0.018), (0.012 * s, 0.040 * s, 0.045)], [0.010, 0.013, 0.004], 5, squash=0.5, colour="#a3241d", surf=CLOTH, rough=0.95, least=0.8)


def ring(m):
    """The upper end of the line: a ring for the hook, a swivel, and the eye of the rope. The ring hangs in 0."""
    steel = {"colour": STEEL, "surf": METAL, "metal": 0.8, "rough": 0.35}
    a = np.linspace(0, 2 * math.pi, 21)
    m.tube([(0.062 * math.cos(t), -0.062 + 0.062 * math.sin(t), 0) for t in a], 0.013, 9, caps=False, **steel)
    m.lathe([(0.0, -0.20), (0.026, -0.20), (0.030, -0.17), (0.030, -0.145), (0.018, -0.13), (0.018, -0.115), (0, -0.115)], (0, 0, 0), None, 12, **{**steel, "colour": "#6d706c"})
    b = np.linspace(math.radians(100), math.radians(440), 17)
    m.tube([(0, -0.245 + 0.045 * math.sin(t), 0.032 * math.cos(t)) for t in b], 0.012, 8, caps=False, colour="#b9a271", surf=SACK, rough=0.95)
    m.lathe([(0.013, -0.42), (0.019, -0.40), (0.020, -0.31), (0.015, -0.29)], (0, 0, 0), None, 9, colour="#4b3a28", surf=SACK, rough=0.95)


# Four drums of lamp oil in a net: how far from the middle each stands, how high their lids are, and where the four corners
# of the net come together once it is drawn up. The last two are also in src/features/oil/net.ts.
APART, LID, GATHER = 0.302, 0.885, 1.78
# Half a side of the net while it lies flat, and into how many meshes it is knotted.
NET, MESHES = 1.62, 18
MANILA = {"colour": "#8f7850", "surf": SACK, "rough": 0.95, "smooth": 100}
THICK = 0.0078


def ways(u, v):
    """Which way a knot of the net lies from its middle, how far that is, and how far it is from there to the outside of the
    drums."""
    r = math.hypot(u, v)
    if r < 1e-9:
        return vec(1, 0, 0), 0.0, 9.0
    x, z = sorted((abs(u) / r, abs(v) / r), reverse=True)
    round_ = 0.298 + 0.012
    out = (APART + round_) / x
    if out * z > APART:
        c = APART * (x + z)
        out = c + math.sqrt(max(c * c - 2 * APART**2 + round_**2, 0.0))
    return vec(u / r, 0, v / r), r, out


def taut(u, v):
    """Where a knot is while the net hangs: it goes under the drums, up their sides, and together above them."""
    d, r, out = ways(u, v)
    up = r - out
    if up <= 0:
        return d * r + vec(0, 0.006, 0)
    if up <= LID:
        return d * out + vec(0, up + 0.006, 0)
    t = min((up - LID) / math.hypot(out, GATHER - LID), 1.0)
    return d * out * (1 - t) + vec(0, LID + (GATHER - LID) * t, 0)


def slack(u, v):
    """And while nothing pulls at it: what was above the drums has come down on their lids, any old how."""
    d, r, out = ways(u, v)
    rest = r - out - LID
    if rest <= 0:
        return taut(u, v)
    n = noise3(np.array([[u * 2.1 + 3, 0.2, v * 2.1], [u * 2.1, 5.2, v * 2.1 + 7], [u * 4, 9.0, v * 4]]), 541)
    k = smooth(0.0, 0.25, rest)
    aside = vec(-d[2], 0, d[0])
    return d * (out - rest * 0.94) + aside * (n[0] - 0.5) * 0.42 * k + vec(0, LID + 0.012 + 0.10 * n[2] * k, 0)


def flat(u, v):
    """And once it has been opened: on the ground, a little crumpled."""
    n = noise3(np.array([[u * 1.1 + 3, 0.2, v * 1.1], [u * 1.1, 5.2, v * 1.1 + 7], [u * 3, 9.0, v * 3], [u * 3.1, 2.0, v * 3.1]]), 542)
    much = smooth(0.4, 1.4, math.hypot(u, v))
    return vec(u + (0.34 * (n[0] - 0.5) + 0.09 * (n[3] - 0.5)) * much, 0.008 + 0.035 * max(0.0, n[2] - 0.4) * much, v + 0.34 * (n[1] - 0.5) * much)


def straightened(p, least=0.0035):
    """Leaves out points of a line that hardly change where it goes."""
    if len(p) < 3:
        return p
    a, b = p[0], p[-1]
    along = unit(b - a) if np.linalg.norm(b - a) > 1e-9 else vec(1, 0, 0)
    off = [np.linalg.norm((q - a) - along * np.dot(q - a, along)) for q in p[1:-1]]
    i = int(np.argmax(off))
    if off[i] < least:
        return [a, b]
    return straightened(p[: i + 2], least)[:-1] + straightened(p[i + 1 :], least)


def knotted(m, where, keep=lambda up: True):
    """The part of the net for which `keep` says yes, by how far a knot is above the lower edge of the drums. Lines both
    ways, a thicker one round the outside, and a knot wherever two cross."""
    lines = np.linspace(-NET, NET, MESHES + 1)
    fine = np.linspace(-NET, NET, 6 * MESHES + 1)
    above = lambda u, v: ways(u, v)[1] - ways(u, v)[2]
    for swap in (False, True):
        for i, a in enumerate(lines):
            run = []
            thick = THICK * (1.75 if i in (0, MESHES) else 1.0)
            for b in [*fine, None]:
                q = (a, b) if swap else (b, a)
                if b is not None and keep(above(*q)):
                    run.append(where(*q))
                    continue
                if len(run) > 1:
                    m.tube(straightened(run), thick, 5 if i in (0, MESHES) else 4, caps=False, **MANILA)
                run = []
    for a in lines:
        for b in lines:
            if keep(above(a, b)):
                m.ball(0.0155, where(a, b), rot(y=45), 2, 4, **{**MANILA, "colour": "#84703f"})


def splice(m, a, b, **k):
    """A rope with an eye spliced into its end at `b`."""
    a, b = vec(*a), vec(*b)
    m.tube([a, a * 0.5 + b * 0.5, a * 0.22 + b * 0.78, a * 0.08 + b * 0.92, b], [0.0135, 0.0135, 0.0135, 0.0195, 0.0165], 7, **{**MANILA, "colour": "#7f6a44", **k})


def thimble(m, at, r=0.045, turn=0.0):
    a = np.linspace(0, 2 * math.pi, 15)
    side = vec(math.cos(turn), 0, math.sin(turn))
    m.tube([vec(*at) + side * r * math.cos(t) + vec(0, r * math.sin(t), 0) for t in a], r * 0.21, 7, caps=False, colour=STEEL, surf=METAL, metal=0.8, rough=0.38, smooth=80)


CORNERS = [(x, z) for x in (-1, 1) for z in (-1, 1)]
# Which way the drop on the side of each drum looks.
LOOKS = (200, 95, -70, 15)


def drums(m, k=None):
    for i, (x, z) in enumerate(CORNERS):
        if k is None or k == i:
            oil_drum(m, i, (x * APART, 0.012, z * APART), rot(y=LOOKS[i]))


def spilt(m, seed):
    """What has run out of them: a pool with an arm that found its way downhill."""
    rng = np.random.default_rng(seed)
    n = 30
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    lobe = np.exp(-((((a - 2.2 + math.pi) % (2 * math.pi) - math.pi) / 0.34) ** 2))
    r = 0.80 + 0.13 * np.sin(2 * a + rng.uniform(0, 6)) + 0.09 * np.sin(5 * a + rng.uniform(0, 6)) + 0.05 * np.sin(9 * a) + 0.62 * lobe
    ring = lambda k, y: [(k * q * math.cos(t), y, k * q * math.sin(t)) for q, t in zip(r, a)]
    v = [(0, 0.005, 0), *ring(0.55, 0.005), *ring(0.97, 0.004), *ring(1.0, 0.0)]
    f = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    for k in range(2):
        f += [(1 + k * n + i, 1 + k * n + (i + 1) % n, 1 + (k + 1) * n + (i + 1) % n, 1 + (k + 1) * n + i) for i in range(n)]
    m.add(v, f, colour="#1a140d", surf=PAINT, rough=0.07, smooth=60, least=0.8)


def netted(m):
    """The net with the drums in it. What is above the lids comes down when nothing pulls at it, and is pulled up again."""
    m.node("oil")
    drums(m)
    knotted(m, taut, lambda up: up <= LID + 1e-6)
    m.node("oil-top", (0, LID, 0), "oil")
    knotted(m, taut, lambda up: up >= LID - 0.03)
    for x, z in CORNERS:
        at = taut(x * NET, z * NET)
        thimble(m, at + vec(0, 0.02, 0), 0.026, math.atan2(z, x) + math.pi / 2)
        splice(m, at + vec(0, 0.025, 0), (0.012 * x, GATHER, 0.012 * z))
    thimble(m, (0, GATHER + 0.035, 0), 0.048)
    m.node("oil-loose", (0, 0, 0), "oil")
    knotted(m, slack, lambda up: up >= LID - 0.03)
    rng = np.random.default_rng(543)
    for x, z in CORNERS:
        at = slack(x * NET, z * NET)
        b = rng.uniform(0, 2 * math.pi)
        run = [at, at + vec(0.10 * math.cos(b), 0.012, 0.10 * math.sin(b)), at + vec(0.17 * math.cos(b + 1.1), 0.02, 0.17 * math.sin(b + 1.1)), at + vec(0.12 * math.cos(b + 2.4), 0.03, 0.12 * math.sin(b + 2.4)), vec(0.05 * x, LID + 0.05, 0.05 * z)]
        m.tube(run, [0.0135, 0.0135, 0.0135, 0.0195, 0.0165], 6, **{**MANILA, "colour": "#7f6a44"})
    with m.put(0, LID + 0.05, 0, r=rot(x=78)):
        thimble(m, (0, 0, 0), 0.048)
    m.node("oil-pool", (0, 0, 0), "oil")
    spilt(m, 544)


def opened(m):
    """The net on the ground, and on it as many of the drums as nobody has rolled away yet."""
    m.node("oil-open")
    knotted(m, flat)
    rng = np.random.default_rng(545)
    for x, z in CORNERS:
        at = flat(x * NET, z * NET)
        b = math.atan2(z, x) + rng.uniform(-0.7, 0.7)
        c = b + rng.choice((-1, 1)) * rng.uniform(0.9, 1.6)
        run = [at, at + vec(0.16 * math.cos(b), 0.006, 0.16 * math.sin(b)), at + vec(0.16 * math.cos(b) + 0.15 * math.cos(c), 0.004, 0.16 * math.sin(b) + 0.15 * math.sin(c)), at + vec(0.10 * math.cos(b) + 0.32 * math.cos(c), 0.006, 0.10 * math.sin(b) + 0.32 * math.sin(c))]
        m.tube(run, [0.0135, 0.0135, 0.0185, 0.0160], 6, **{**MANILA, "colour": "#7f6a44"})
    for i in range(4):
        x, z = CORNERS[i]
        m.node(f"oil-open-{i}", (x * APART, 0, z * APART), "oil-open")
        drums(m, i)
    m.node("oil-open-pool", (0, 0, 0), "oil-open")
    spilt(m, 544)


def build():
    m = Model()
    m.apart = True
    netted(m)
    opened(m)
    m.node("reel")
    stand(m)
    m.node("reel-drum", (0, AXLE, 0), "reel")
    drum_(m)
    # While it is a table. Under the bar across the top there is just room for a hand.
    m.node("reel-board", (0, AXLE + CHEEK, 0), "reel")
    with m.put(0, AXLE + CHEEK, 0):
        table_top(m)
    m.node("reel-broken")
    dropped(m)
    m.node("rag")
    rag(m)
    m.node("ring")
    ring(m)
    round_table(m)
    hull(m)
    return m
