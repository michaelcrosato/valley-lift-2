"""Small repeating textures for things people made: paint, canvas, planks, iron, plaster, stone.

  blender -b --factory-startup -P assets/surfaces/surfaces.py -- <out folder> [pixels] [names]

Colour is a tint to multiply the model's own colour with, so one weave serves every tent. The shape picture holds the
slope in red and green, and in blue how rough it is compared with the model's own roughness (half means the same).
"""

import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "blender"))
import kit  # noqa: E402
from kit import cells, fbm, mix, noise, smooth  # noqa: E402

N = 512


def uv():
    a = (np.arange(N) + 0.5) / N
    return np.meshgrid(a, a)


def slope(h, size, strength=1.0):
    """Slopes of a height in metres on a tile of `size` metres. Rows run downward, +v is up."""
    d = size / N
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * d) * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * d) * strength
    k = 1 / np.sqrt(dx**2 + dy**2 + 1)
    return -dx * k, -dy * k


def grey(a):
    return np.repeat(np.asarray(a)[..., None], 3, 2)


def scratches(seed, count, long, wide):
    """Thin straight marks at random. 1 on a mark."""
    rng = np.random.default_rng(seed)
    u, v = uv()
    out = np.zeros_like(u)
    for _ in range(count):
        cx, cy, a, l, s = rng.random(), rng.random(), rng.normal(0.4, 0.9), rng.uniform(0.2, 1) * long, rng.uniform(0.2, 1)
        x, y = (u - cx + 0.5) % 1 - 0.5, (v - cy + 0.5) % 1 - 0.5
        along, off = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
        out = np.maximum(out, s * smooth(wide, 0, np.abs(off)) * smooth(l, l * 0.8, np.abs(along)))
    return out


def paint(u, v):
    n = fbm(u, v, 4, 5, 1)
    peel = fbm(u, v, 40, 2, 2)
    s = scratches(3, 26, 0.12, 0.0016)
    return grey(0.93 + 0.05 * n + 0.10 * s), peel * 0.00016, 0.5 + 0.16 * n + 0.12 * s, 1.0


def metal(u, v):
    n = fbm(u, v, 3, 5, 5)
    brush = fbm(u, v * 0 + v, 6, 1, 6) * 0 + noise(u * 4, v * 128, 128, 7) * 0.6 + noise(u * 8, v * 256, 256, 8) * 0.4
    s = scratches(9, 40, 0.15, 0.0014)
    return grey(0.84 + 0.08 * n + 0.05 * brush + 0.1 * s), brush * 0.00006, 0.5 + 0.22 * n - 0.1 * s, 1.0


def canvas(u, v):
    k = 88
    warp, weft = np.sin(u * k * 2 * np.pi), np.sin(v * k * 2 * np.pi)
    over = np.sin(u * k * np.pi) * np.sin(v * k * np.pi) > 0
    weave = np.where(over, np.abs(np.cos(u * k * np.pi)) ** 0.5, np.abs(np.cos(v * k * np.pi)) ** 0.5)
    slub = noise(u * 16, v * 128, 128, 11) * 0.5 + noise(u * 128, v * 16, 128, 12) * 0.5
    fold = fbm(u, v, 3, 4, 13)
    stain = smooth(0.15, 0.6, fbm(u, v, 2, 4, 14))
    c = 0.86 + 0.09 * (weave - 0.6) + 0.05 * slub + 0.05 * fold - 0.07 * stain
    del warp, weft
    return grey(c), weave * 0.0003 + fold * 0.004, 0.5 + 0.1 * slub, 0.5


def planks(u, v):
    k = 6
    x = u * k
    i = np.floor(x).astype(int) % k
    f = x - np.floor(x)
    rng = np.random.default_rng(21)
    tone, shift, warm = rng.random(k)[i], rng.random(k)[i], rng.random(k)[i]
    grain = noise(u * 48 + 0.0, (v + shift) % 1 * 3, 48, 22) * 0.5 + noise(u * 128, (v + shift) % 1 * 4, 128, 23) * 0.35
    ring = np.sin((f - 0.5) * 9 + 2.4 * noise(u * k, (v + shift) % 1 * 2, 6, 24) + tone * 7) * 0.5
    gap = smooth(0.0, 0.03, f) * smooth(1.0, 0.97, f)
    ends = (v + shift) % 1
    cut = smooth(0.0, 0.004, ends) * smooth(1.0, 0.996, ends)
    solid = gap * cut
    nail = np.zeros_like(u)
    for e in (0.022, 0.978):
        for q in (0.25, 0.75):
            nail = np.maximum(nail, smooth(0.030, 0.022, np.hypot((f - q), (ends - e) * k)))
    base = 0.70 + 0.2 * (tone - 0.5) + 0.10 * grain + 0.07 * ring
    c = np.dstack([base * (1.02 + 0.05 * warm), base * 0.99, base * (0.96 - 0.05 * warm)])
    c = c * (0.25 + 0.75 * solid)[..., None] * (1 - 0.45 * nail)[..., None]
    return c, solid * 0.006 + grain * 0.0006 + ring * 0.0003 - nail * 0.001, 0.5 + 0.12 * grain, 1.2


def iron(u, v):
    k = 13
    wave = np.sin(u * k * 2 * np.pi)
    n = fbm(u, v, 3, 5, 31)
    drip = fbm(u, v * 0 + 0.5, 32, 2, 32) * 0.6 + noise(u * 64, v * 2, 64, 33) * 0.6
    rust = smooth(0.12, 0.62, n * 0.75 + drip * 0.45)
    zinc = np.array([0.80, 0.82, 0.83]) * (0.92 + 0.12 * n)[..., None]
    red = np.array([0.52, 0.30, 0.19]) * (0.85 + 0.4 * fbm(u, v, 16, 3, 34))[..., None]
    lap = smooth(0.0, 0.012, v) * 0.5 + 0.5
    return mix(zinc, red, rust[..., None]) * lap[..., None] * (0.86 + 0.14 * wave)[..., None], wave * 0.0085, 0.38 + 0.35 * rust, 1.0


def plaster(u, v):
    n = fbm(u, v, 3, 5, 41)
    fine = fbm(u, v, 24, 4, 42)
    d1, d2, *_ = cells(u + 0.03 * fbm(u, v, 5, 3, 43), v + 0.03 * fbm(u, v, 5, 3, 44), 4, 4, 45)
    crack = smooth(0.018, 0.0, d2 - d1) * smooth(0.0, 0.4, n)
    fell = smooth(0.52, 0.60, n + 0.25 * fine)
    c = np.array([0.90, 0.885, 0.86]) * (0.94 + 0.07 * n + 0.05 * fine)[..., None]
    c = mix(c, np.array([0.62, 0.55, 0.47]) * (0.9 + 0.3 * fine)[..., None], fell[..., None])
    return c * (1 - 0.35 * crack)[..., None], fine * 0.0016 - crack * 0.002 - fell * 0.008, 0.5 + 0.08 * fine, 2.0


def slate(u, v):
    rows, cols = 10, 7
    y = v * rows
    j = np.floor(y).astype(int) % rows
    fy = y - np.floor(y)
    rng = np.random.default_rng(51)
    x = u * cols + 0.5 * (j % 2) + 0.12 * (rng.random(rows)[j] - 0.5)
    i = np.floor(x).astype(int) % cols
    fx = x - np.floor(x)
    tone, lean = rng.random((rows, cols))[j, i], rng.random((rows, cols))[j, i]
    gap = smooth(0.0, 0.03, fx) * smooth(1.0, 0.97, fx)
    lip = smooth(0.0, 0.05, fy)
    grain = fbm(u, v, 20, 4, 52)
    moss = smooth(0.30, 0.62, fbm(u, v, 9, 5, 53) + 0.34 * smooth(0.5, 0.0, fy))
    c = np.array([0.66, 0.67, 0.70]) * (0.78 + 0.42 * tone + 0.12 * grain)[..., None]
    c = mix(c, np.array([0.46, 0.49, 0.28]) * (0.8 + 0.4 * grain)[..., None], (moss * 0.42)[..., None])
    h = (1 - fy) * 0.012 * (0.8 + 0.4 * lean) * lip + grain * 0.0014
    return c * (0.3 + 0.7 * gap * (0.55 + 0.45 * lip))[..., None], h * (0.4 + 0.6 * gap), 0.42 + 0.14 * grain + 0.2 * moss, 1.6


def stone(u, v):
    w = 0.028
    d1, d2, cell, ox, oy = cells(u + w * fbm(u, v, 6, 3, 61), v + w * fbm(u, v, 6, 3, 62), 6, 9, 63, 0.75)
    rng = np.random.default_rng(64)
    t, warm = rng.random(54)[cell], rng.random(54)[cell]
    edge = smooth(0.02, 0.16, d2 - d1)
    g = fbm(u, v, 14, 5, 65)
    c = np.dstack([0.70 + 0.09 * warm, 0.68 + 0.02 * warm, 0.64 - 0.05 * warm]) * (0.72 + 0.38 * t + 0.16 * g)[..., None]
    mortar = np.array([0.60, 0.57, 0.52]) * (0.85 + 0.2 * g)[..., None]
    lichen = smooth(0.35, 0.7, fbm(u, v, 5, 5, 66) + 0.2 * g)
    c = mix(c, np.array([0.78, 0.77, 0.62]), (0.35 * lichen)[..., None])
    return mix(mortar * 0.7, c, edge[..., None]), edge * 0.022 + g * 0.004 + (ox * (t - 0.5) + oy * (warm - 0.5)) * 0.012 * edge, 0.5 + 0.1 * g, 1.6


def concrete(u, v):
    n = fbm(u, v, 3, 6, 71)
    fine = fbm(u, v, 48, 3, 72)
    d1, *_ = cells(u, v, 22, 22, 73)
    pit = smooth(0.12, 0.05, d1) * (np.random.default_rng(74).random((22 * 22))[cells(u, v, 22, 22, 73)[2]] > 0.7)
    oil = smooth(0.25, 0.62, fbm(u, v, 2, 5, 75))
    c = np.array([0.80, 0.79, 0.76]) * (0.92 + 0.12 * n + 0.07 * fine - 0.3 * pit - 0.25 * oil)[..., None]
    return c, fine * 0.0006 - pit * 0.003 + n * 0.001, 0.5 + 0.1 * fine - 0.14 * oil, 2.0


def matting(u, v):
    """Pierced steel planking: the army's instant airfield."""
    planks_ = 2
    x = u * planks_
    fx = x - np.floor(x)
    k = 8
    rows = np.zeros_like(u)
    hole = np.zeros_like(u)
    for r, sx in enumerate((0.2, 0.5, 0.8)):
        y = v * k + (0.5 if r % 2 else 0.0)
        fy = y - np.floor(y) - 0.5
        d = np.hypot((fx - sx) * 0.4, fy * 0.8 / k)
        hole = np.maximum(hole, smooth(0.035, 0.031, d))
        rows = np.maximum(rows, smooth(0.050, 0.036, d))
    rib = np.maximum(smooth(0.030, 0.012, np.abs(fx - 0.35)), smooth(0.030, 0.012, np.abs(fx - 0.65)))
    seam = smooth(0.02, 0.0, np.minimum(fx, 1 - fx))
    n = fbm(u, v, 4, 5, 81)
    rust = smooth(-0.1, 0.45, n + 0.3 * fbm(u, v, 24, 3, 82))
    steel = mix(np.array([0.50, 0.50, 0.47]), np.array([0.44, 0.27, 0.17]), (rust * 0.75)[..., None]) * (0.9 + 0.2 * n)[..., None]
    worn = smooth(0.1, 0.5, fbm(u, v, 6, 4, 83)) * (1 - rust)
    steel = mix(steel, np.array([0.70, 0.69, 0.66]), (worn * 0.5)[..., None])
    mud = np.array([0.30, 0.235, 0.165]) * (0.8 + 0.4 * fbm(u, v, 20, 3, 84))[..., None]
    c = mix(steel * (1 - 0.6 * seam)[..., None], mud, hole[..., None])
    return c, rib * 0.006 + (rows - hole) * 0.004 - hole * 0.012 - seam * 0.006, 0.36 + 0.3 * rust + 0.25 * hole, 0.8


def sack(u, v):
    k = 60
    weave = np.sin(u * k * 2 * np.pi) * np.sin(v * k * 2 * np.pi)
    n = fbm(u, v, 5, 5, 91)
    c = np.array([0.80, 0.77, 0.70]) * (0.86 + 0.10 * weave + 0.16 * n)[..., None]
    return c, weave * 0.0005 + n * 0.006, 0.5 + 0.05 * weave, 0.5


def rubber(u, v):
    n = fbm(u, v, 5, 5, 101)
    g = fbm(u, v, 60, 2, 102)
    return grey(0.86 + 0.10 * n + 0.07 * g), g * 0.0002 + n * 0.001, 0.5 + 0.16 * n, 0.5


def cloth(u, v):
    k = 104
    twill = np.sin((u + v) * k * 2 * np.pi)
    fold = fbm(u, v, 3, 3, 111)
    n = fbm(u, v, 8, 4, 112)
    return grey(0.88 + 0.03 * twill + 0.07 * n + 0.05 * fold), twill * 0.00005 + fold * 0.0045, 0.5 + 0.05 * n, 0.3


def worn(u, v):
    """Old paint: chipped, with rust running from the chips."""
    # Small chips, in clusters where hands, boots and stones have been.
    n = fbm(u, v, 24, 5, 121, 0.6) + 0.5 * smooth(-0.15, 0.6, fbm(u, v, 3, 3, 127)) - 0.3
    bare, edge = np.quantile(n, (0.975, 0.955))
    chip = smooth(bare - 0.02, bare + 0.03, n)
    primer = smooth(edge - 0.02, edge + 0.02, n)
    run = smooth(0.2, 0.7, noise(u * 32, v * 2, 32, 122) + 0.6 * fbm(u, v, 4, 4, 123))
    body = grey(0.92 + 0.07 * fbm(u, v, 3, 5, 124))
    rust = np.array([0.50, 0.29, 0.18]) * (0.8 + 0.5 * fbm(u, v, 30, 3, 125))[..., None]
    c = mix(body * mix(1, np.array([0.86, 0.74, 0.64]), (run * 0.22)[..., None]), np.array([0.74, 0.66, 0.58]), primer[..., None])
    c = mix(c, rust, chip[..., None])
    return c, -chip * 0.0006 + fbm(u, v, 40, 2, 126) * 0.0001, 0.5 + 0.35 * chip, 1.0


class Relief:
    """A tile built up from small pieces laid on top of each other, each with its own height and colour. What lies on top
    is what you see, as in a photograph of a heap."""

    def __init__(self, floor):
        self.h = np.full((N, N), float(floor))
        self.c = np.zeros((N, N, 3))
        self.own = np.full((N, N), -1)
        self.count = 0

    def lay(self, x, y, reach, shape):
        """Puts down one piece around x, y (0 to 1, y up). `reach` is how far it goes, as a share of the tile. `shape` takes
        offsets and returns (inside, height, colour)."""
        r = int(np.ceil(reach * N)) + 1
        i, j = int(x * N), int((1 - y) * N)
        q = np.arange(-r, r + 1)
        dx, dy = np.meshgrid((q + i + 0.5) / N - x, (1 - y) - (q + j + 0.5) / N)
        inside, h, c = shape(dx, dy)
        rows, cols = np.ix_((q + j) % N, (q + i) % N)
        up = inside & (h > self.h[rows, cols])
        self.h[rows, cols] = np.where(up, h, self.h[rows, cols])
        self.c[rows, cols] = np.where(up[..., None], c, self.c[rows, cols])
        self.own[rows, cols] = np.where(up, self.count, self.own[rows, cols])
        self.count += 1

    def shade(self, wide, deep):
        """Darker where something close by stands higher. 0 to 1."""
        k = 2 * np.pi * np.fft.fftfreq(N) * wide
        soft = np.exp(-(k[None] ** 2 + k[:, None] ** 2) / 2)
        low = np.real(np.fft.ifft2(np.fft.fft2(self.h) * soft))
        return np.clip(1 - (low - self.h) / deep, 0.12, 1.15)


def timber(u, v):
    """Bare timber that has stood in the weather: silver, split along the grain. For logs, poles and rails."""
    rng = np.random.default_rng(131)
    wander = 0.035 * noise(u * 3, v * 2, 3 * 2, 132)
    x = u + wander
    fibre = noise(x * 96, v * 2, 96, 133) * 0.55 + noise(x * 32, v * 2, 32, 134) * 0.5 + noise(x * 256, v * 4, 256, 135) * 0.3
    band = noise(x * 9, v * 1, 9, 136)
    crack = np.zeros_like(u)
    for _ in range(46):
        cx, cy, long, wide = rng.random(), rng.random(), rng.uniform(0.05, 0.30), rng.uniform(0.0012, 0.0045)
        off, along = (x - cx + 0.5) % 1 - 0.5, (v - cy + 0.5) % 1 - 0.5
        t = np.clip(1 - np.abs(along) / long, 0, 1) ** 0.6
        crack = np.maximum(crack, smooth(1.0, 0.45, np.abs(off + 0.004 * np.sin(along * 40 + cx * 9)) / np.maximum(wide * t, 1e-5)) * (t > 0))
    knot = np.zeros_like(u)
    for _ in range(4):
        cx, cy, r = rng.random(), rng.random(), rng.uniform(0.012, 0.024)
        d = np.hypot((x - cx + 0.5) % 1 - 0.5, ((v - cy + 0.5) % 1 - 0.5) * 0.6) / r
        knot = np.maximum(knot, smooth(1.3, 0.7, d) * (0.75 + 0.25 * np.sin(d * 14)))
    base = 0.78 + 0.13 * fibre + 0.10 * band
    c = np.dstack([base * (1.0 + 0.05 * band), base * 0.985, base * (0.95 - 0.05 * band)])
    c = c * (1 - 0.58 * crack)[..., None] * (1 - np.array([0.40, 0.46, 0.50]) * knot[..., None])
    return c, fibre * 0.0009 - crack * 0.0045, 0.5 + 0.1 * fibre, 1.0


def shingle(u, v):
    """Split wooden shingles, silver on the sunny side and mossy where the wet stays."""
    rows = 11
    rng = np.random.default_rng(141)
    y = v * rows
    j = np.floor(y).astype(int) % rows
    fy = y - np.floor(y)
    h, tone, warm, off = (np.zeros_like(u) for _ in range(4))
    for r in range(rows):
        edges = np.cumsum(rng.uniform(0.7, 1.5, 17))
        edges = edges / edges[-1]
        start = rng.random()
        x = (u - start) % 1
        i = np.minimum(np.searchsorted(edges, x), 16)
        left = np.where(i > 0, edges[i - 1], 0.0)
        f = (x - left) / (edges[i] - left)
        a, b, lift, ragged = rng.random(17)[i], rng.random(17)[i], rng.random(17)[i], rng.uniform(0, 0.16, 17)[i]
        gap = smooth(0.0, 0.07, f) * smooth(1.0, 0.93, f)
        foot = ragged + 0.02 * noise(u * 128, v * 0 + r / rows, 128, 142 + r)
        lip = smooth(foot, foot + 0.045, fy)
        here = j == r
        h = np.where(here, (0.006 + 0.010 * (1 - fy) + 0.005 * lift + 0.004 * (f - 0.5) * (a - 0.5)) * gap * lip, h)
        tone, warm, off = np.where(here, a, tone), np.where(here, b, warm), np.where(here, gap * (0.3 + 0.7 * lip), off)
    grain = noise(u * 160, v * 6, 160, 156) * 0.6 + noise(u * 64, v * 4, 64, 157) * 0.5
    moss = smooth(0.30, 0.66, fbm(u, v, 7, 5, 158) + 0.30 * smooth(0.55, 0.05, fy))
    base = 0.62 + 0.34 * tone + 0.12 * grain
    c = np.dstack([base * (0.99 + 0.10 * warm), base * (0.97 + 0.03 * warm), base * (0.94 - 0.05 * warm)])
    c = mix(c, np.array([0.30, 0.32, 0.17]) * (0.8 + 0.5 * tone)[..., None], (0.62 * moss)[..., None])
    return c * (0.22 + 0.78 * off)[..., None], h + grain * 0.0006 + moss * 0.002, 0.5 + 0.1 * grain, 1.5


def drystone(u, v):
    """Field stones laid flat without mortar. Between them it is dark, and small ones are wedged into the gaps."""
    rng = np.random.default_rng(161)
    size = 1.5
    r = Relief(-0.07)
    grit, rough = fbm(u, v, 18, 5, 162), fbm(u, v, 40, 4, 165)
    hues = np.array([[1.0, 0.965, 0.90], [0.95, 0.955, 0.95], [1.0, 0.93, 0.82], [0.90, 0.92, 0.94]])

    def lay(x, y, w, t, deep):
        """One stone: a block with worn corners and a face that is nearly flat."""
        tilt, lean, wob = rng.normal(0, 0.035), rng.normal(0, 0.07, 2), rng.uniform(0, 6.28, 4)
        cut = rng.uniform(1.30, 1.75, 4)
        colour = hues[rng.choice(4, p=(0.45, 0.25, 0.18, 0.12))] * rng.uniform(0.66, 0.98)

        def stone_(dx, dy):
            a, b = (dx * np.cos(tilt) + dy * np.sin(tilt)) / w, (dy * np.cos(tilt) - dx * np.sin(tilt)) / t
            a = a + 0.05 * np.sin(4 * b + wob[0]) * t / w + 0.02 * np.sin(11 * b + wob[1]) * t / w
            b = b + 0.07 * np.sin(3 * a + wob[2]) + 0.035 * np.sin(8 * a + wob[3])
            # Straight sides, with each corner knocked off differently.
            d = np.maximum(np.abs(a) ** 1.0, np.abs(b))
            for k, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
                d = np.maximum(d, (sx * a * min(1.0, 2.2 * t / w) + (1 - min(1.0, 2.2 * t / w)) * (sx * a > 0) * np.abs(a) + sy * b) / cut[k])
            hh = deep + 0.024 * (1 - np.clip(d, 0, 1) ** 7) + (lean[0] * a * w + lean[1] * b * t) * size * 0.5
            return d < 1, hh, np.broadcast_to(colour, (*dx.shape, 3))

        r.lay(x % 1, y % 1, max(w, t) * 1.15, stone_)

    # Small ones first, further in.
    for _ in range(420):
        lay(rng.random(), rng.random(), rng.uniform(0.012, 0.034), rng.uniform(0.008, 0.018), rng.uniform(-0.046, -0.030))
    y = 0.0
    tops = np.cumsum(rng.uniform(0.6, 1.5, 12))
    for top in tops / tops[-1]:
        tall = top - y
        x, end = rng.random(), 0.0
        while end < 0.985:
            wide = min(rng.uniform(1.0, 3.6) * tall, 1 - end)
            if 1 - end - wide < 0.05:
                wide = 1 - end
            if tall > 0.085 and wide > 0.10 and rng.random() < 0.3:
                # Two thin ones in place of a thick one.
                f = rng.uniform(0.4, 0.6)
                for q, k in ((f / 2, f), ((1 + f) / 2, 1 - f)):
                    lay(x + end + wide / 2, y + tall * q, wide / 2 - 0.002, tall * k / 2 - 0.001, rng.uniform(-0.016, 0.010))
            else:
                lay(x + end + wide / 2, y + tall / 2, wide / 2 - 0.002, tall / 2 * rng.uniform(0.96, 1.08) - 0.001, rng.uniform(-0.016, 0.012))
            end += wide
        y = top
    dark = r.own < 0
    c = np.where(dark[..., None], np.array([0.20, 0.175, 0.14]), r.c * (0.95 + 0.20 * grit + 0.12 * rough)[..., None])
    pale = smooth(0.30, 0.50, fbm(u, v, 9, 5, 163) + 0.22 * rough) * ~dark
    rust = smooth(0.50, 0.66, fbm(u, v, 13, 4, 164) + 0.2 * rough) * ~dark
    moss = smooth(0.42, 0.80, fbm(u, v, 5, 5, 166) + 0.2 * grit)
    c = mix(c, np.array([0.80, 0.81, 0.71]), (0.42 * pale)[..., None])
    c = mix(c, np.array([0.66, 0.47, 0.22]), (0.42 * rust)[..., None])
    c = mix(c, np.array([0.33, 0.35, 0.17]), (0.55 * moss)[..., None])
    return c * r.shade(8, 0.040)[..., None], r.h + (grit * 0.004 + rough * 0.002) * ~dark, 0.5 + 0.08 * grit, size


def squared(u, v):
    """Squared stone in courses, its face as the hammer left it, in lime mortar that the rain has washed back a little.
    Here and there one stone is as tall as two courses."""
    rng = np.random.default_rng(191)
    size, rows, joint = 2.4, 10, 0.0055
    grit, pits, big = fbm(u, v, 22, 5, 192), fbm(u, v, 60, 3, 193), fbm(u, v, 7, 5, 194)
    r = Relief(-0.016)
    hues = np.array([[1.0, 0.965, 0.905], [0.975, 0.965, 0.935], [1.0, 0.94, 0.855], [0.945, 0.95, 0.94]])

    def lay(x0, x1, y0, y1):
        a, b = (x1 - x0) / 2 * size - joint, (y1 - y0) / 2 * size - joint
        colour = hues[rng.choice(4, p=(0.46, 0.28, 0.13, 0.13))] * np.clip(rng.normal(0.82, 0.095), 0.60, 1.0)
        wob, proud, lean, worn = rng.uniform(0, 6.28, 4), rng.uniform(0.35, 1.0), rng.normal(0, 0.035, 2), rng.uniform(0.012, 0.030)

        def stone_(dx, dy):
            x, y = dx * size, dy * size
            x = x + 0.004 * np.sin(y * 23 + wob[0]) + 0.0025 * np.sin(y * 61 + wob[1])
            y = y + 0.004 * np.sin(x * 14 + wob[2]) + 0.0025 * np.sin(x * 43 + wob[3])
            # Metres in from the edge, with the corners worn round.
            qx, qy = np.abs(x) - a + worn, np.abs(y) - b + worn
            d = worn - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)
            face = 0.013 * smooth(0, 0.022, d) + 0.017 * proud * smooth(0.0, 0.11, d)
            return d > 0, face + lean[0] * x + lean[1] * y, np.broadcast_to(colour, (*dx.shape, 3))

        r.lay((x0 + x1) / 2 % 1, (y0 + y1) / 2 % 1, max(x1 - x0, y1 - y0) / 2 * 1.02, stone_)

    tops = np.cumsum(rng.uniform(0.75, 1.3, rows))
    tops = np.concatenate([[0], tops / tops[-1]])
    for j in range(0, rows, 2):
        # Tall ones first, then what is left between them, in both courses.
        at = np.sort((rng.random() + np.array([0, 0.5]) + rng.uniform(-0.12, 0.12, 2)) % 1)
        tall = [(p, p + rng.uniform(0.19, 0.29)) for p in at]
        for p, q in tall:
            lay(p, q, tops[j], tops[j + 2])
        for k in (j, j + 1):
            for (_, p), (q, _) in zip(tall, (tall[1], (tall[0][0] + 1, 0))):
                n = max(1, round((q - p) / rng.uniform(0.15, 0.25)))
                w = np.cumsum(rng.uniform(0.6, 1.5, n))
                w = p + (q - p) * np.concatenate([[0], w / w[-1]])
                for x0, x1 in zip(w, w[1:]):
                    lay(x0, x1, tops[k], tops[k + 1])
    mortar = r.own < 0
    c = np.where(mortar[..., None], np.array([0.74, 0.71, 0.64]) * (0.92 + 0.3 * grit)[..., None], r.c * (0.97 + 0.17 * grit + 0.10 * pits + 0.06 * big)[..., None])
    pale = smooth(0.22, 0.46, fbm(u, v, 8, 5, 195) + 0.16 * grit)
    rust = smooth(0.46, 0.66, fbm(u, v, 10, 4, 196) + 0.2 * grit) * ~mortar
    soot = smooth(0.30, 0.62, fbm(u, v, 3, 5, 197) + 0.12 * grit)
    c = mix(c, np.array([0.83, 0.82, 0.74]), (0.30 * pale)[..., None])
    c = mix(c, np.array([0.66, 0.53, 0.37]), (0.26 * rust)[..., None])
    c = mix(c, np.array([0.42, 0.40, 0.36]), (0.42 * soot)[..., None])
    h = r.h + (big * 0.012 + grit * 0.0055 + pits * 0.002) * np.where(mortar, 0.25, 1)
    return c * r.shade(4, 0.036)[..., None], h * 0.8, 0.5 + 0.09 * grit, size


def boulder(u, v):
    """Weathered boulder: rough, a crack or two, and pale crusts of lichen."""
    big, mid, fine = fbm(u, v, 2, 6, 171, 0.55), fbm(u, v, 9, 5, 179), fbm(u, v, 34, 4, 172)
    # Ridges where it broke along its grain.
    ridge = 1 - np.abs(fbm(u + 0.05 * big, v * 1.0, 5, 5, 183)) * 2.2
    d1, d2, *_ = cells(u + 0.05 * mid, v + 0.09 * mid, 2, 3, 174)
    crack = smooth(0.022, 0.0, d2 - d1) * smooth(0.10, 0.45, fbm(u, v, 3, 2, 175))
    grey = 0.68 + 0.16 * big + 0.09 * mid + 0.09 * fine + 0.05 * ridge
    c = np.dstack([grey * 1.02, grey * 0.985, grey * 0.925])
    crust = smooth(0.18, 0.30, fbm(u, v, 7, 6, 176, 0.62) + 0.10 * fine)
    spots = smooth(0.30, 0.38, fbm(u, v, 23, 4, 177, 0.6))
    gold = smooth(0.40, 0.50, fbm(u, v, 11, 5, 178, 0.6))
    moss = smooth(0.34, 0.62, fbm(u, v, 4, 6, 184, 0.6))
    c = mix(c, np.array([0.79, 0.80, 0.70]) * (0.94 + 0.2 * fine)[..., None], (0.62 * crust)[..., None])
    c = mix(c, np.array([0.40, 0.39, 0.35]), (0.42 * spots * (1 - crust))[..., None])
    c = mix(c, np.array([0.64, 0.45, 0.20]) * (0.9 + 0.3 * fine)[..., None], (0.42 * gold)[..., None])
    c = mix(c, np.array([0.30, 0.33, 0.15]) * (0.9 + 0.5 * fine)[..., None], (0.6 * moss)[..., None])
    c = c * (1 - 0.6 * crack)[..., None]
    return c, big * 0.050 + mid * 0.016 + ridge * 0.012 + fine * 0.0055 - crack * 0.014 + crust * 0.002, 0.5 + 0.1 * fine, 2.2


def hay(u, v):
    """Dry grass that hangs: thousands of stalks, most of them pointing down."""
    rng = np.random.default_rng(181)
    r = Relief(-0.02)
    tones = np.array([[0.90, 0.80, 0.56], [0.80, 0.74, 0.50], [0.98, 0.90, 0.68], [0.68, 0.66, 0.46], [0.74, 0.60, 0.40], [0.62, 0.64, 0.44]])
    n = 5200
    for k in range(n):
        lie = rng.normal(0, 0.30) if rng.random() < 0.86 else rng.uniform(-1.5, 1.5)
        long, wide = rng.uniform(0.05, 0.21), rng.uniform(0.0014, 0.0034)
        bow, z = rng.normal(0, 0.10), 0.030 * (k / n) ** 1.3 + rng.normal(0, 0.002)
        tone = tones[rng.integers(len(tones))] * rng.uniform(0.72, 1.12)
        s, co = np.sin(lie), np.cos(lie)

        def stalk(dx, dy):
            along, off = dx * s + dy * co, dx * co - dy * s
            t = along / long
            off = off - bow * long * (t * t - 0.3)
            w = wide * (1 - 0.35 * np.abs(t))
            q = np.clip(np.abs(off) / w, 0, 1)
            return (np.abs(off) < w) & (np.abs(t) < 1), z + 0.0022 * np.sqrt(1 - q * q) + 0.006 * t, np.broadcast_to(tone, (*dx.shape, 3))

        r.lay(rng.random(), rng.random(), long * (np.abs(s) + 0.15) if np.abs(s) > co else long * 1.02, stalk)
    dark = r.own < 0
    c = np.where(dark[..., None], np.array([0.25, 0.20, 0.12]), r.c)
    lump = fbm(u, v, 4, 3, 182)
    return c * r.shade(5, 0.018)[..., None] * (0.98 + 0.12 * lump)[..., None], r.h + lump * 0.006, 0.5 + 0.0 * u, 0.8


def hair(u, v):
    """Strands along v, a few of them together."""
    x = u + 0.006 * fbm(u, v, 3, 3, 201)
    lock = noise(x * 22, v * 2, 22, 202)
    fine = noise(x * 90, v * 3, 90, 203) * 0.6 + noise(x * 170, v * 4, 170, 204) * 0.5
    return grey(0.86 + 0.13 * lock + 0.16 * fine), lock * 0.00050 + fine * 0.00028, 0.5 - 0.08 * lock + 0.10 * fine, 0.12


def knit(u, v):
    """Plain stitches: rows of small V, one over the other."""
    n, m = 20, 28
    a, b = (u * n) % 1, v * m
    arm = np.abs(a - 0.5) * 2
    # Each stitch is two arms that lean together at the bottom.
    row = (b - 0.75 * arm) % 1
    across = np.sin(np.pi * np.clip((arm - 0.06) / 0.92, 0, 1))
    along = np.sin(np.pi * row)
    h = np.clip(across, 0, 1) ** 0.7 * np.clip(along, 0, 1) ** 0.55
    fuzz = fbm(u, v, 60, 3, 211)
    return grey(0.56 + 0.48 * h + 0.07 * fuzz + 0.05 * fbm(u, v, 4, 3, 212)), h * 0.0013 + fuzz * 0.00012, 0.5 + 0.08 * fuzz, 0.12


def flesh(u, v):
    """Skin: pores, the fine net of creases between them, and a blush that is never even."""
    f, f2, *_ = cells(u, v, 88, 88, 221)
    net = smooth(0.16, 0.0, f2 - f)
    pore = smooth(0.30, 0.05, f)
    n = fbm(u, v, 5, 4, 222)
    c = grey(0.955 - 0.05 * net - 0.05 * pore) * (1 + np.array([0.015, -0.035, -0.045]) * n[..., None])
    return c, -net * 0.00006 - pore * 0.00005 + fbm(u, v, 14, 3, 223) * 0.00016, 0.5 + 0.06 * n + 0.05 * net, 0.12


def leather(u, v):
    """Grain, and creases where it has been bent for years."""
    f, f2, *_ = cells(u, v, 100, 100, 231)
    grain = smooth(0.0, 0.30, f2 - f)
    # Creases run across each other in many short pieces.
    lie = lambda s, k: smooth(0.16, 0.0, np.abs(noise(u * 9 + v * 5 * k, v * 9 - u * 5 * k, 9, s))) * smooth(-0.1, 0.5, noise(u * 6, v * 6, 6, s + 1))
    crease = np.maximum(lie(232, 0), lie(236, 0) * 0.8)
    n = fbm(u, v, 3, 5, 234)
    return grey(0.86 + 0.07 * grain - 0.09 * crease + 0.10 * n), grain * 0.00016 - crease * 0.00035 + n * 0.0010, 0.5 + 0.10 * n - 0.05 * grain, 0.3


def oilskin(u, v):
    """Cloth soaked with oil: smooth, with sharp crumples that stay in it."""
    a, b = noise(u * 4, v * 4, 4, 241), noise(u * 7, v * 7, 7, 242)
    soft = noise(u * 11, v * 11, 11, 243)
    crumple = smooth(0.34, 0.0, np.abs(a + 0.25 * soft)) * 0.8 + smooth(0.30, 0.0, np.abs(b + 0.2 * soft)) * 0.5
    weave = np.sin(u * 150 * 2 * np.pi) * np.sin(v * 150 * 2 * np.pi)
    return grey(0.93 + 0.045 * crumple + 0.03 * a + 0.015 * weave), crumple * 0.0013 + a * 0.0011 + weave * 0.00004, 0.5 + 0.12 * crumple + 0.08 * b, 0.4


def fleece(u, v):
    """The inside of a sheepskin: wool in tufts, each curled up in itself."""
    u2, v2 = u + 0.012 * fbm(u, v, 9, 3, 251), v + 0.012 * fbm(u, v, 9, 3, 252)
    f, f2, cell, du, dv = cells(u2, v2, 22, 22, 253)
    far, way = np.hypot(du, dv), np.arctan2(dv, du)
    curl = 0.5 + 0.5 * np.sin(way + far * 13 + cell * 40)
    tuft = smooth(-0.05, 0.75, f2 - f)
    n, fuzz = fbm(u, v, 6, 3, 254), fbm(u, v, 48, 3, 255)
    return grey(0.72 + 0.17 * tuft + 0.10 * curl * tuft + 0.08 * n + 0.08 * fuzz), tuft * 0.0011 + curl * tuft * 0.0005 + fuzz * 0.00045, 0.5 + 0.08 * fuzz, 0.12


ALL = [paint, metal, canvas, planks, iron, plaster, slate, stone, concrete, matting, sack, rubber, cloth, worn, timber, shingle, drystone, boulder, hay, squared, hair, knit, flesh, leather, oilskin, fleece]


def main():
    global N
    args = kit.args()
    out = args[0]
    N = int(args[1]) if len(args) > 1 else 512
    only = args[2:]
    u, v = uv()
    v = 1 - v
    for make in ALL:
        if only and make.__name__ not in only:
            continue
        colour, height, rough, size = make(u, v)
        nx, ny = slope(height, size)
        kit.write_png(os.path.join(out, f"{make.__name__}-colour.png"), np.clip(colour, 0, 1))
        kit.write_png(os.path.join(out, f"{make.__name__}-shape.png"), np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, np.clip(rough, 0, 1)]))
        print("surface:", make.__name__, flush=True)


main()
