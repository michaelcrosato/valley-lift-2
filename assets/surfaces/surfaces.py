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
    k = 70
    twill = np.sin((u + v) * k * 2 * np.pi)
    fold = fbm(u, v, 3, 3, 111)
    n = fbm(u, v, 8, 4, 112)
    return grey(0.88 + 0.05 * twill + 0.07 * n + 0.05 * fold), twill * 0.00012 + fold * 0.0045, 0.5 + 0.05 * n, 0.3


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


ALL = [paint, metal, canvas, planks, iron, plaster, slate, stone, concrete, matting, sack, rubber, cloth, worn]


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
