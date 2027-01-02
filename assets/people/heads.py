"""Everybody's head: the numbers of each face, and how their hair is worn."""

import math

import numpy as np

import field as F
import hair as R
import hats as T
import head as H
from body import BONE, BONES, Body, STANDS, only, smooth, strongest
from dress import Piece, joined, rigid
from parts import noise3
from solid import CLOTH, FLESH, HAIR, KNIT, OILSKIN, PAINT, RUBBER, hexc

# Where the axes of a head are in those of a body.
AT = np.array((0, 1.648, -0.004))
JAW = np.array((0, -0.012, 0.002))

Fc = H.Face
WHO = {
    "dagny": Fc(skin="#cfa286", years=0.55, male=0.2, wide=0.955, short=0.009, nose_long=1.5, nose_bridge=1.0, jaw=2.0, chin=1.0, cheek=1.0, lips=-0.6, mouth_wide=0.8, smile=-0.6, brow_up=-0.5, eye_open=-0.7, iris="#66747a", lip="#a5695c", neck=0.049, lash="#4a3a30"),
    "emil": Fc(skin="#d0a287", years=1.0, male=0.75, wide=0.96, short=0.003, nose_long=4.0, nose_wide=1.2, nose_bridge=1.0, nose_hook=1.5, jaw=-1.0, chin=-0.5, cheek=0.5, lips=-1.2, smile=0.6, brow_up=1.0, eye_open=0.2, iris="#5a748c", lip="#b07a6c", neck=0.052, lash="#6a5a50"),
    "ylva": Fc(skin="#d9ac91", years=0.0, male=0.1, wide=0.95, short=0.012, nose_long=-1.0, nose_bridge=-0.5, jaw=0.0, cheek=1.5, lips=0.5, mouth_wide=0.5, smile=0.4, eye_open=0.8, iris="#6a8a6c", lip="#b56a62", neck=0.046, lash="#4a382a"),
    "tilda": Fc(skin="#dcb196", grown=0.0, years=0.0, wide=0.98, short=0.013, nose_long=-1.0, nose_wide=-0.5, lips=0.3, mouth_wide=2.0, smile=1.4, eye_open=1.5, iris="#7a6238", lip="#c07468", neck=0.042, lash="#5a3a24", freckles=1.0, big=1.14),
    "hedda": Fc(skin="#cd9d80", years=0.7, male=0.0, fat=0.9, wide=0.99, short=0.010, nose_wide=1.0, jaw=0.5, cheek=1.5, lips=-0.3, mouth_wide=1.0, smile=0.8, eye_open=-0.2, iris="#6a8a6c", lip="#b06a60", neck=0.053, lash="#4a3a30"),
    "casper": Fc(skin="#d8ab90", years=0.0, male=0.45, wide=0.945, short=0.006, nose_long=2.0, nose_bridge=0.5, jaw=-0.5, chin=0.5, cheek=0.5, lips=0.2, mouth_wide=0.5, smile=0.0, brow_up=0.5, eye_open=0.8, iris="#6a8a6c", lip="#b56f66", neck=0.051, lash="#4a382a"),
    "oleg": Fc(skin="#cc9b7d", years=0.6, male=1.0, fat=0.7, wide=1.02, short=0.002, nose_long=2.5, nose_wide=3.0, nose_bridge=1.0, jaw=3.0, chin=1.0, cheek=1.0, lips=0.2, mouth_wide=1.5, smile=0.4, brow_up=-1.0, eye_open=-0.6, iris="#5b4a34", lip="#a8685c", stubble=0.3, neck=0.064, lash="#4a3a30"),
    "yara": Fc(skin="#80594a", years=0.25, male=0.05, wide=0.965, short=0.010, nose_long=0.0, nose_wide=1.8, nose_bridge=-0.5, jaw=0.5, cheek=2.0, lips=1.6, mouth_wide=1.2, smile=0.2, eye_open=0.3, iris="#3a261a", lip="#7c4238", neck=0.046, lash="#1c120c"),
}
HAIRS = {"dagny": "#b3a78f", "emil": "#d8d4cb", "ylva": "#c9a56a", "tilda": "#a4532c", "hedda": "#8d8880", "casper": "#93754a", "oleg": "#8b7d6b", "yara": "#2a211c"}


# ---- bones


def mouth(f, q):
    """The line on which the lips meet, `q` from the middle, and half its length."""
    w = 0.0250 + f.mouth_wide * 0.001 - 0.003 * (1 - f.grown)
    return -0.0715 + f.smile * 0.001 * smooth(0.4, 1, np.clip(q / w, 0, 1.2)), w


def bones_of(b, f, v, jaw=True):
    """For skin and beards, given in the axes of the head: the neck, the head, and the jaw below the line of the lips."""
    w = b.weights(v + AT, STANDS)
    if not jaw:
        return w
    q, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    mid, wide = mouth(f, q)
    soft = 0.0009 + 0.024 * smooth(wide * 0.9, wide + 0.020, q)
    k = smooth(soft, -soft, y - mid) * smooth(0.000, -0.050, z) * smooth(-0.150, -0.112, y)
    h = w[:, BONE["head"]].copy()
    w[:, BONE["jaw"]] = h * k
    w[:, BONE["head"]] = h * (1 - k)
    return strongest(w)


def hanging(v, top=1.60, low=1.42):
    """What begins at the head and lies on the back or the shoulder."""
    k = smooth(low, top, v[:, 1])
    w = np.zeros((len(v), len(BONES)))
    w[:, BONE["head"]], w[:, BONE["chest"]] = k, 1 - k
    return w


# ---- pieces, in the axes of the head


def face(b, f, tris=4600, step=0.0012, low=-0.215):
    """Skin, eyes, lids and lashes. Gives the pieces, the head without ears, and the skin with its neck. `low` is how far
    down the skin goes, for those who wear their collar open."""
    h, bare = H.sculpt(f), H.sculpt(f, False)
    off = AT.astype(np.float32)
    neck = lambda p: F.smin(h(p), b.throat(p + off), 0.022)
    g = neck if low > -0.22 else lambda p: F.smin(neck(p), b.trunk(p + off), 0.03)
    v, q = F.mesh(g, (-0.10, low, -0.15), (0.10, 0.13, 0.12), step)
    x, y, z = v.T
    eyes = np.exp(-(((np.abs(x) - 0.03) / 0.022) ** 2 + ((y - 0.003) / 0.018) ** 2)) * (z < -0.05)
    lips = np.exp(-((x / 0.026) ** 2 + ((y + 0.0715) / 0.010) ** 2)) * (z < -0.07)
    nose = 0.7 * np.exp(-((x / 0.018) ** 2 + ((y + 0.040) / 0.022) ** 2)) * (z < -0.07)
    ears = 0.35 * (np.abs(x) > 0.069) * (y < 0.03)
    v, q = F.thin(v, q, tris, np.clip(np.maximum(np.maximum(eyes, lips), np.maximum(nose, ears)), 0, 1), 2.0)
    v = F.settle(g, v, 2, 0.0008)
    n = F.slope(g, v, 0.0010)
    # The eyes are never quite in the dark, or everybody looks as if they had not slept.
    eye = f.fit(np.array((H.EYE,)))[0] + AT
    lit = lambda p: 0.58 + 0.27 * np.exp(-(((np.abs(p[:, 0]) - eye[0]) / 0.024) ** 2 + ((p[:, 1] - eye[1]) / 0.019) ** 2)) * (p[:, 2] < -0.045)
    out = [Piece(v, q, H.colours(f, v, n), n, bones_of(b, f, v), FLESH, 0.48, flag="flesh", rest=v, mid=0.11, far=0.022, least=lit, name="skin")]
    ev, eq, ec, en = H.eyeball(f)
    for s, k in ((-1, "l"), (1, "r")):
        o = np.array((s * H.EYE[0], H.EYE[1], H.EYE[2]))
        out.append(rigid((ev + o, eq, ec, en, np.zeros((len(ev), 2))), f"eye-{k}", PAINT, 0.10, mid=0.0, far=0.0, least=0.55, name="eyes"))
        for i, (lv, lq, lc, ln) in enumerate(H.lashes(f, s)):
            out.append(rigid((lv + o, lq, lc, ln, np.zeros((len(lv), 2))), "lids" if i == 0 else "head", HAIR, 0.6, mid=0.0, far=0.0, least=0.6, name="lashes"))
        lv, lq, lc, ln = lid(f, s)
        out.append(rigid((lv + o, lq, lc, ln, np.zeros((len(lv), 2))), "lids", FLESH, 0.48, flag="flesh", mid=0.0, far=0.0, least=0.75, name="lids"))
    return out, bare, g


def lid(f, side):
    """The part of an upper lid that is hidden while the eye is open: a shell round the eyeball, from its middle. It
    turns about the line through both eyes."""
    r, us = 13.45, np.linspace(-13.0, 13.2, 11)
    high, _ = H.lid_lines(f, us)
    rho = np.sqrt(r * r - us**2)
    first = np.arcsin(np.clip(high / rho, -1, 1))
    rows = []
    for t in (0.0, 0.25, 0.5, 0.8):
        a = first + t
        rows.append(np.stack([us, rho * np.sin(a), -rho * np.cos(a)], 1))
    v = np.concatenate(rows) * 0.001
    n = v / np.linalg.norm(v, axis=1, keepdims=True)
    m = len(us)
    q = np.array([(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(3) for j in range(m - 1)])
    c = hexc(f.skin) * (0.90, 0.80, 0.78)
    c = np.concatenate([np.tile(c * k, (m, 1)) for k in (0.55, 0.95, 1.0, 1.0)])
    q = F.triangles(q)
    a, b_, e = (v[q[:, i]] for i in range(3))
    if ((np.cross(b_ - a, e - a) * n[q].mean(1)).sum(1) > 0).mean() < 0.5:
        q = q[:, ::-1]
    v[:, 0] *= side
    n[:, 0] *= side
    return v, (q if side > 0 else q[:, ::-1]), c, n


def shell(f, lo, hi, step, tris, colour, surf=CLOTH, rough=0.8, vary=0.10, seed=3, e=0.0012, w=None, keep=None, **k):
    """A hat, or anything else that is a field, on the head."""
    v, q = F.mesh(f, lo, hi, step)
    v, q = F.thin(v, q, tris, None if keep is None else keep(v))
    v = F.settle(f, v, 1, e)
    n = F.slope(f, v, e)
    c = hexc(colour) if isinstance(colour, str) else colour(v)
    c = np.clip(c * (1 + vary * (noise3(v * 30, seed) * 2 - 1)[:, None]), 0, 1)
    from dress import boxed

    p = Piece(v, q, np.broadcast_to(c, v.shape).copy(), n, only("head", len(v)) if w is None else w(v), surf, rough, **k)
    src, tri, uv = boxed(v, q)
    return Piece(v[src], tri, p.c[src], n[src], p.w[src], surf, rough, p.metal, p.flag, uv, None, p.mid, p.far, p.least, p.name)


def locks(part, w=None, **k):
    """Loose hair, from hair.py."""
    p = rigid(part, "head", HAIR, 0.45, mid=0.0, far=0.0, least=0.5, name="locks")
    if w is not None:
        p.w = w(p.v)
    for a, b in k.items():
        setattr(p, a, b)
    return p


def cap_of(h, comb, line, thick, colour, seed, tris=1900, **k):
    """The mass of combed hair, and the field on which more may lie."""
    f = R.mass(h, comb, line, thick, seed, **k)
    v, q = F.mesh(f, (-0.12, -0.15, -0.14), (0.12, 0.16, 0.15), 0.0018)
    g = R.grows(v.astype(np.float32), line, seed)
    v, q, _ = F.keep(v, q, g > -0.006)
    v, q = F.thin(v, q, tris)
    v = F.settle(f, v, 1, 0.001)
    n = F.slope(f, v, 0.0012)
    base = R.mass(h, comb, line, thick, seed, **{**k, "groove": 0.0})
    u, along, _ = comb.frame(v)
    return base, Piece(v, q, R.shade(v, comb, colour, seed, line=line), n, only("head", len(v)), HAIR, 0.45, uv=np.stack([u, along], 1), mid=0.14, far=0.03, name="hair")


def without(p, hat, by=-0.001):
    """Leaves out what is inside a hat."""
    inside = F._run(hat, p.v.astype(np.float32)) < -by
    f = p.f[~inside[p.f].any(1)]
    used = np.unique(f)
    new = np.full(len(p.v), -1)
    new[used] = np.arange(len(used))
    return Piece(p.v[used], new[f], p.c[used], p.n[used], p.w[used], p.surf, p.rough, p.metal, p.flag, None if p.uv is None else p.uv[used], None, p.mid, p.far, p.least, p.name)


HATS = {
    "cap": lambda dome: (T.flat_cap(dome), ((-0.13, -0.02, -0.17), (0.13, 0.14, 0.15), 0.0020, 1800, "#7c7467"), {"rough": 0.85}),
    "beanie": lambda dome: (T.beanie(dome), ((-0.13, -0.02, -0.14), (0.13, 0.20, 0.16), 0.0020, 1800, "#8a3d2c"), {"surf": KNIT, "rough": 0.9}),
    "souwester": lambda dome: (T.souwester(dome), ((-0.22, -0.10, -0.20), (0.22, 0.16, 0.26), 0.0022, 1900, "#d8a419"), {"surf": OILSKIN, "rough": 0.50}),
    "hood": lambda dome: (T.hood(), ((-0.14, -0.17, -0.16), (0.14, 0.18, 0.18), 0.0022, 2000, "#4f5638"), {"surf": OILSKIN, "rough": 0.42}),
}


def head(name, b, hat=None, colour=None, headset=False, tris=4600, low=-0.215):
    """All pieces of somebody's head, in the axes of their body."""
    f = WHO[name]
    out, bare, g = face(b, f, tris, low=low)
    col, rng, E = hexc(HAIRS[name]), np.random.default_rng(5), []
    skull, dome = bare, lambda p: bare(p) - 0.0085
    skin = out[0]

    def grow(comb, line, thick, seed, tone=col, tris=1900, **k):
        """The mass of their hair. Where it begins, the skin under it already has its colour."""
        a = 0.75 * smooth(-0.0035, 0.0040, R.grows(skin.v.astype(np.float32), line, seed))[:, None]
        skin.c = skin.c * (1 - a) + tone * 0.62 * a
        return cap_of(bare, comb, line, thick, tone, seed, tris, **k)

    def brows(tone, thick, **how):
        skin.c = R.under_brows(skin.v, skin.c, f, tone, thick, **how)
        return locks(R.brows(bare, f, tone, thick, 3, **how))

    back = lambda v: hanging(v + AT)
    if name in ("dagny", "ylva"):
        comb = R.Combed(((0, -0.030, -0.090), (0, -0.030, 0.108)))
        skull, c = grow(comb, "woman", 0.0105, 11)
        E += [c, locks(R.wisps(skull, comb, "woman", col, rng)), locks(R.fringe(g, skull, comb, "woman", col, rng, 64))]
        for s in (-1, 1):
            i = np.arange(5)
            roots = F.settle(skull, np.stack([s * (0.058 + 0.004 * i), 0.040 - 0.010 * i, -0.058 + 0.012 * i], 1), 12, 0.001)
            E.append(locks(R.loose(g, roots, (s * 0.10, -1, 0.30), col * 1.05, rng, seed=60 + s)))
        z = np.linspace(0, 1, 14)
        path = np.stack([0 * z, -0.030 - 0.30 * z, 0.100 + 0.030 * np.sin(z * 2.2) - 0.01 * z], 1)
        E.append(locks(R.braid(path, 0.050 if name == "dagny" else 0.056, col, 3), back, mid=0.16, far=0.05, name="braid"))
        E.append(brows(col * 0.62, 1.1, high=-0.0016, tilt=-0.0026) if name == "dagny" else brows(col * 0.62, 0.95, arch=0.0008))
    if name == "tilda":
        comb = R.Combed(((-0.010, 0.10, -0.05), (-0.070, -0.030, 0.050)), ((0.010, 0.10, -0.05), (0.070, -0.030, 0.050)))
        skull, c = grow(comb, "woman", 0.0100, 12, part=0.008)
        E += [c, locks(R.wisps(skull, comb, "woman", col, rng, 60, (0.05, 0.10)))]
        E.append(locks(R.fringe(g, skull, comb, "woman", col, rng, 80, (0.022, 0.040), up=(0.004, 0.014), lift=0.0012)))
        for s in (-1, 1):
            i = np.arange(6)
            roots = F.settle(skull, np.stack([s * (0.030 + 0.007 * i), 0.060 - 0.009 * i, -0.075 + 0.010 * i], 1), 12, 0.001)
            E.append(locks(R.loose(g, roots, (s * 0.25, -1, 0.1), col * 1.05, rng, (0.03, 0.06), seed=60 + s)))
            z = np.linspace(0, 1, 14)
            path = np.stack([s * (0.076 + 0.024 * np.sin(z * 1.7)), -0.030 - 0.21 * z, 0.050 - 0.055 * z], 1)
            E.append(locks(R.braid(path, 0.036, col, 3, back=(s, 0, 0.3), tie="#b5402c"), back, mid=0.16, far=0.05, name="braid"))
        E.append(brows(col * 0.72, 0.8, arch=0.0012))
    if name in ("yara", "hedda"):
        comb = R.Combed(((0, -0.030, -0.090), (0, 0.030, 0.112)))
        skull, c = grow(comb, "woman", 0.0100, 13)
        E += [c, locks(R.wisps(skull, comb, "woman", col, rng)), locks(R.fringe(g, skull, comb, "woman", col, rng, 64))]
        if hat != "scarf":
            E.append(locks(R.bun((0, 0.030, 0.112), 0.036, col, 4), mid=0.16, far=0.05, name="bun"))
        E.append(brows(col * 0.9 if name == "yara" else hexc("#66594a"), 1.0, arch=0.0006))
    if name == "emil":
        comb = R.Combed(((0.030, 0.02, -0.090), (-0.03, -0.030, 0.10)))
        skull, c = grow(comb, "old", 0.0065, 14)
        E += [c, locks(R.wisps(skull, comb, "old", col, rng, 60, (0.03, 0.06), (0.004, 0.008), (-3.1, 3.1)))]
        E.append(locks(R.fringe(g, skull, comb, "old", col, rng, 80, (0.012, 0.022), end=2.6)))
        E.append(brows(col * 0.88, 1.4, arch=0.0008))
        E.append(locks(R.moustache(g, col, 5), mid=0.10, far=0.05))
        hat = hat or "cap"
    if name == "casper":
        comb = R.Combed(((0.015, 0.110, 0.045), (0.0, -0.10, -0.030)))
        skull, c = grow(comb, "man", 0.0150, 15, groove=0.004)
        E += [c, locks(R.wisps(skull, comb, "man", col, rng, 120, (0.045, 0.085), (0.008, 0.014), (-3.1, 3.1), (0.004, 0.075), 0.004))]
        n = 44
        a = rng.uniform(-1.35, 1.35, n)
        roots = F.settle(skull, R.around("man", a, rng.uniform(0.012, 0.040, n)), 14, 0.001)
        way = lambda p: np.stack([p[:, 0] * 3 - 0.25, -np.ones(len(p)), -0.1 * np.ones(len(p))], 1)
        E.append(locks(R.loose(g, roots, way, col, rng, (0.036, 0.062), 0.0062, 0.005, 0.9, 0.35, 6)))
        E.append(brows(col * 0.62, 1.15))
    if name == "oleg":
        comb = R.Combed(((0.01, 0.00, -0.090), (0.0, -0.030, 0.105)))
        skull, c = grow(comb, "old", 0.0075, 16)
        E += [c, locks(R.wisps(skull, comb, "old", col, rng, 90, (0.025, 0.045), (0.005, 0.009), (-3.1, 3.1), (0.004, 0.05)))]
        E.append(locks(R.fringe(g, skull, comb, "old", col, rng, 80, (0.010, 0.018), end=2.6)))
        line, cb = R.beard_line(), R.Combed(((0, 0.02, -0.09), (0, -0.135, -0.03)))
        full = lambda p: (0.0050 + 0.0105 * smooth(-0.030, -0.100, p[:, 1]) * smooth(0.010, -0.045, p[:, 2])).astype(np.float32)
        bb, c = grow(cb, line, full, 17, col * 0.92, 1500, groove=0.003)
        c.w = bones_of(b, f, c.v)
        E.append(c)
        n = 80
        roots = np.stack([rng.uniform(-0.060, 0.060, n), rng.uniform(-0.115, -0.055, n), np.full(n, -0.10)], 1)
        roots = F.settle(bb, roots, 20, 0.001)
        roots = roots[line(roots) > 0.003]
        pa, ou = R.grown(bb, roots, cb.way, rng.uniform(0.020, 0.035, len(roots)), lambda t: 0.0014, 5, curl=0.2)
        E.append(locks(R.ribbons(pa, ou, 0.0060, R.tones(col * 0.92, len(roots), rng), 0.2, 0.68, 0.2), lambda v: bones_of(b, f, v)))
        E.append(locks(R.moustache(g, col * 0.95, 5, 0.024, 1.2)))
        E.append(brows(col * 0.66, 1.5))
    if hat == "scarf":
        t = T.scarf(dome)
        edge = lambda v: T.scarf_edge(v.astype(np.float32))
        # It is hemmed, and the hem is a little lighter.
        tint = lambda v: hexc(colour or "#8c4a3a") * (1 + 0.12 * smooth(0.012, 0.004, edge(v)))[:, None]
        # What little hair is seen goes on for a while under its edge.
        E = [without(x, t, 0.008) for x in E]
        near = lambda v: 0.5 * np.exp(-(((edge(v) - 0.0115) / 0.004) ** 2))
        E.append(shell(t, (-0.13, -0.20, -0.12), (0.13, 0.16, 0.16), 0.0018, 4000, tint, CLOTH, 0.8, keep=near, mid=0.14, far=0.04, name="hat"))
    elif hat:
        bobble = hat == "bobble"
        t, (lo, hi, step, many, tone), how = HATS["beanie" if bobble else hat](dome)
        if bobble:
            t = T.beanie(dome, bobble=True)
        if hat != "hood":
            E = [without(x, t) for x in E]
        tone = colour or tone
        tint = (lambda v: np.where((v[:, 1] > 0.137)[:, None], hexc("#cdbf9f"), hexc(tone))) if bobble else tone
        sway = (lambda v: hanging(v + AT, 1.60, 1.47)) if hat == "hood" else None
        E.append(shell(t, lo, hi, step, many, tint, **{"mid": 0.14, "far": 0.04, "name": "hat", "w": sway, **how}))
    if name == "emil":
        E.append(joined([rigid(R.rope(c, r, hexc("#4a4640"), 5, 1.0), "head", CLOTH, 0.32, metal=0.7, mid=0.0, far=0.0, least=0.6, name="glasses") for c, r in T.glasses(f)]))
    if headset:
        dark, pads = T.headset(skull, 0.0)
        E.append(shell(dark, (-0.13, -0.11, -0.14), (0.13, 0.17, 0.06), 0.0015, 1250, "#2b2d28", RUBBER, 0.5, 0.05, mid=0.16, far=0.05, name="headset"))
        E.append(shell(pads, (-0.12, -0.06, -0.04), (0.12, 0.04, 0.06), 0.0016, 340, "#3a3a36", CLOTH, 0.7, 0.05, mid=0.0, far=0.0, name="headset"))
    done = []
    for p in out + E:
        if len(p.f):
            p.v, p.n = f.fit(p.v, p.n)
            p.v = p.v + AT
            done.append(p)
    return done


def joints(name):
    """Where what moves in a face turns, in the axes of the body."""
    f = WHO[name]
    eye = f.fit(np.array((H.EYE,)))[0] + AT
    jaw = f.fit(JAW[None])[0] + AT
    return {"jaw": tuple(jaw), "lids": (0.0, eye[1], eye[2]), "eye-r": tuple(eye), "eye-l": (-eye[0], eye[1], eye[2])}
