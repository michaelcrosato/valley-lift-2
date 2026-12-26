"""What everybody has: arms and hands, boots, and the ways in which cloth is turned over at an edge. And how a person is
put together from their file in cast/."""

import importlib
import math
import os

import numpy as np

import cloth
import dress as D
import field as F
import hair as R
import limbs as L
import wardrobe as W
from body import BONES, STANDS, UPPER, WRIST, only, smooth, turn
from dress import Piece
from parts import noise3
from solid import CLOTH, FLESH, LEATHER, OILSKIN, RUBBER, hexc

HANGING = {"out": 0.0, "elbow": 0.0}

def skin_of(b, f, size=1.0, top=-0.20, tris=1550, glove=None, cuff=0.0):
    """Both arms from `top` metres below the shoulder joint down to the fingers. With a glove it is all glove below the
    cuff."""
    more = 0.0 if glove is None else 0.0026
    h = L.hand(size, more)
    down = np.array((0, UPPER, 0), np.float32)

    def arm(p):
        d = F.smin(b.arm(p, 0.0), h(p + down), 0.012)
        if glove is not None:
            # The cuff of a glove is wide and has a hem.
            s = F.limb(p, (0.001, -UPPER - 0.165, -0.002), (0.001, -UPPER - 0.235, -0.002), 0.0425, 0.0330, 0.86)
            s = F.smax(s, p[:, 1] + UPPER + 0.170, 0.003)
            s = F.smin(s, F.smax(F.limb(p, (0.001, -UPPER - 0.165, -0.002), (0.001, -UPPER - 0.235, -0.002), 0.0440, 0.0345, 0.86), np.abs(p[:, 1] + UPPER + 0.178) - 0.007, 0.003), 0.001)
            d = F.smin(d, s, 0.006)
        return F.smax(d, p[:, 1] - top, 0.002)

    v, q = F.mesh(arm, (-0.075, -0.66, -0.075), (0.085, top + 0.01, 0.075), 0.0014)
    v, q = F.thin(v, q, tris)
    v = F.settle(arm, v, 1, 0.0008)
    n = F.slope(arm, v, 0.0009)
    if glove is None:
        c = L.hand_colours(v + (0, UPPER, 0), f.skin, size)
        # Forearms have seen more sun on the outside.
        c = c * (1 + 0.05 * (noise3(v * 22, 6) * 2 - 1))[:, None] * (0.97 + 0.05 * smooth(-0.02, 0.03, v[:, 0]))[:, None]
    else:
        c = hexc(glove) * (0.86 + 0.26 * noise3(v * 30, 6))[:, None]
        c = c * (1 - 0.35 * smooth(-0.560, -0.600, v[:, 1]) * noise3(v * 80, 8))[:, None]
    out = []
    for s, k in ((1, "r"), (-1, "l")):
        p, nn = v * (s, 1, 1), n * (s, 1, 1)
        fore = smooth(-0.045, 0.045, -v[:, 1] - UPPER)
        w = only(f"arm-{k}", len(v)) * (1 - fore)[:, None] + only(f"fore-{k}", len(v)) * fore[:, None]
        p = p + b.joints[f"arm-{k}"]
        out.append(Piece(posed(b, p, w), q if s > 0 else q[:, ::-1], np.clip(c, 0, 1), turned(b, nn, w), w, FLESH if glove is None else LEATHER, 0.5 if glove is None else 0.72, flag="flesh" if glove is None else "none", mid=0.13, far=0.03, name="arms"))
    return out


def posed(b, v, w, start=HANGING):
    return b.bend(v, w, start, STANDS)


def turned(b, n, w, start=HANGING):
    """Normals of what `posed` moves."""
    a, z = b.matrices(start), b.matrices(STANDS)
    out = np.zeros_like(n)
    for i, j in enumerate(BONES):
        if j in a and (w[:, i] > 0).any():
            out += w[:, i, None] * (n @ (z[j][0] @ a[j][0].T).T)
    return D.unit(out)


def boots_of(b, colour="#43352a", sole="#221e1a", shaft=0.235, long=1.0, rubber=False, lace="#8a7a5c", tris=660, dirt=0.6, tops=0.0):
    upper, under = L.boot(shaft, 0.0, long, rubber)
    parts = []
    for f, tone, many, k in ((upper, colour, tris, dict(surf=RUBBER if rubber else LEATHER, rough=0.34 if rubber else 0.6, name="uppers")), (under, sole, tris // 2, dict(surf=RUBBER, rough=0.85, name="soles"))):
        v, q = F.mesh(f, (-0.075, -0.006, -0.225 * long), (0.075, shaft + 0.01, 0.105), 0.0022)
        v, q = F.thin(v, q, many)
        v = F.settle(f, v, 1, 0.0009)
        n = F.slope(f, v, 0.0012)
        parts.append((v, q, L.boot_colours(v, tone, dirt=dirt, long=long), n, k))
    ties = []
    if lace:
        ties = [R.rope(s, 0.0018, hexc(lace) * (0.8 + 0.3 * (i % 2)), 3, 0.9) for i, s in enumerate(L.laces(upper, shaft, long=long))]
    out = []
    for s, k in ((1, "r"), (-1, "l")):
        r = turn("y", -s * math.radians(b.toes))
        at = np.array((s * 0.100, 0, 0.012))
        m = np.array((s, 1, 1))

        def bone(v):
            # The shaft goes with the shin, and that is all of it: feet in the game do not roll.
            return only(f"shin-{k}", len(v))

        for v, q, c, n, how in parts:
            out.append(Piece((v * m) @ r.T + at, q if s > 0 else q[:, ::-1], c, (n * m) @ r.T, bone(v), how["surf"], how["rough"], mid=0.14, far=0.04, name=how["name"]))
        if ties:
            out.append(D.joined([Piece((t[0] * m) @ r.T + at, t[1] if s > 0 else t[1][:, ::-1], t[2], (t[3] * m) @ r.T, bone(t[0]), CLOTH, 0.85, uv=t[4], mid=0.0, far=0.0, name="laces") for t in ties]))
    return out


# How cloth is turned over at an edge: (metres into the cloth, metres off it, shade).
ROLLED = ((0.004, -0.0035, 0.45), (-0.0025, -0.0015, 0.7), (-0.0040, 0.0030, 0.95), (-0.0010, 0.0075, 1.08), (0.0060, 0.0088, 1.02), (0.0200, 0.0092, 1.0), (0.0350, 0.0090, 1.04), (0.0410, 0.0068, 1.1), (0.0425, 0.0010, 0.6))
BAND = ((0.003, -0.0030, 0.5), (-0.0015, 0.0, 0.85), (0.0005, 0.0032, 1.08), (0.0060, 0.0040, 1.0), (0.0200, 0.0040, 1.0), (0.0330, 0.0038, 1.06), (0.0350, 0.0005, 0.6))
HEM = ((0.0, 0.0, 0.9), (0.0010, 0.0016, 1.08), (0.0060, 0.0020, 1.0), (0.0130, 0.0018, 1.05), (0.0142, 0.0002, 0.72))
SLIT = ((0.004, -0.0030, 0.6), (-0.0030, -0.0008, 0.9), (-0.0034, 0.0018, 1.06), (0.0010, 0.0028, 1.0), (0.0130, 0.0024, 1.04), (0.0142, 0.0004, 0.75))
PIPED = ((0.003, -0.0030, 0.5), (-0.0030, -0.0010, 0.9), (-0.0030, 0.0025, 1.1), (0.0020, 0.0040, 1.05), (0.0070, 0.0026, 0.95), (0.0080, 0.0002, 0.7))


def below(y):
    return lambda v: v[:, 1] < y


def curls(q, seed):
    """Wool on a net that has been laid: 0 to 1, high in the middle of a curl."""
    k = noise3(q.reshape(-1, 3) * 110, seed) * 0.65 + noise3(q.reshape(-1, 3) * 220, seed + 1) * 0.35
    return k.reshape(q.shape[:2])


# The edge of a sheepskin that is turned out.
SHEEP = ((0.004, -0.006, 0.6), (-0.006, -0.002, 0.8), (-0.007, 0.005, 1.0), (0.001, 0.0095, 1.05), (0.012, 0.0095, 1.0), (0.021, 0.0050, 0.9), (0.022, -0.001, 0.55))


def legs(b, cut, colour, boots=None, over=None, into=False, tris=1350, seed=1, dirt=0.55, **k):
    """Trousers and boots, and the surface of the trousers. What is far enough under `over` is left out. They hang over
    the boots, or are stuck `into` them."""
    p, on = D.sewn(cut, tris, colour, dirt=dirt, seed=seed, name="trousers", **k)
    p = D.hemmed(p, on)
    if over is not None:
        p = D.hidden(D.tucked(p, over), over, edge=0.06)
    pair = boots_of(b, **(boots or {}))
    if into:
        # The uppers of both.
        return [D.tucked(p, D.Surface.of(*(q for q in pair if q.name == "uppers")), 0.004, 0.05), *pair], on
    return [p, *(D.tucked(q, on, 0.004) for q in pair)], on


def closed(on, y, colour, wide=0.045, x=0.006, n=24, lift=0.0032, seed=8, **k):
    """The front of something that is buttoned up: its edge runs down the middle."""
    return D.strap(on, [(x, a, -0.6) for a in np.linspace(*y, n)], (0, 0, 1), wide, colour, lift, 4, seed=seed, **{"mid": 0.0, "far": 0.0, "name": "front", **k})


def raincoat_cut(b, **k):
    """Long, and wide enough to work in and to put on over everything else."""
    slit = lambda y: np.where(y < 0.80, 0.030 * smooth(0.80, 0.55, y), y - 0.80 - 1.0)
    return W.top(b, **{"trunk": 0.044, "hem": 0.50, "sleeves": (0.084, 0.074, 0.064), "long": 0.02, "neck": 1.486, "throat": 0.022, "flare": 0.16, "gap": slit, "pinned_hem": False, "under": 0.014, "bend": 70.0, "mass": 0.75, "stiff": 60.0, **k})


def raincoat(b, cut, colour, clasps="#55585a", seed=11, tris=1900):
    """Pieces of a raincoat, and its surface."""
    how = dict(surf=OILSKIN, rough=0.44)
    dark = hexc(colour) * 0.62
    p, on = D.sewn(cut, tris, colour, fade=0.05, dirt=0.25, folds=0.7, seed=seed, swings=True, name="coat", **how)
    out = [D.hemmed(p, on, 0.012, 0.0030, 0.55, dark)]
    out.append(D.trim(p, HEM, colour, D.lower(p), on, 2, mid=0.0, far=0.0, name="hem"))
    out.append(D.trim(p, BAND, colour, D.cuffs(p), on, 3, mid=0.0, far=0.0, name="cuffs"))
    out.append(closed(on, (0.80, 1.462), colour, 0.066, 0.012, lift=0.0045, name="front", **how))
    out.append(D.collar_on(b, p, on, colour, stand=0.042, gap=0.10, thick=0.0044, lean=0.22, seed=seed, **how))
    metal = []
    for y in (0.92, 1.07, 1.22, 1.37):
        q, n, w = D.onto(on, np.array([[(-0.030, y, -0.6), (0.012, y, -0.6), (0.040, y, -0.6)]]), np.array((0, 0, 1.0)))
        z = q[0, :, 2].min() - 0.0065
        a = np.array([(-0.026, y - 0.012, z), (-0.026, y + 0.012, z), (0.030, y + 0.010, z), (0.030, y - 0.010, z), (-0.026, y - 0.012, z)])
        metal.append(D.bars(a, 0.0026, clasps, w[0, 1], 4))
    out.append(D.joined(metal))
    return out, on


def build(name, at_once=None):
    """All figures of one person: {figure: pieces}, and the module that says what they are."""
    who = importlib.import_module(f"cast.{name}")
    cuts = who.cuts()
    at_once = at_once or int(os.environ.get("AT_ONCE", 1))
    hung = cloth.drape({f"{name}/{k}": c.job for k, c in cuts.items()}, at_once)
    figures = who.wears({k: c.hung(hung[f"{name}/{k}"]) for k, c in cuts.items()})
    return {k: [D.flat(who.BODY, p) for p in pieces if p is not None and len(p.f)] for k, pieces in figures.items()}, who
