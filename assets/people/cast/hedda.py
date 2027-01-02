"""Hedda Teske, fifty-odd: a blouse with the sleeves up, a long skirt, an apron she never takes off, a scarf round her hair."""

import numpy as np

import dress as D
import heads as H
import wardrobe as W
from body import Body
from outfit import HEM, ROLLED, boots_of, skin_of
from solid import CLOTH

BODY = Body(wide=1.06, shoulder=0.176, bust=0.036, belly=0.030, hip=0.030, strong=1.02, neck=0.056)
FACE = "hedda"

PLUM, SKIRT, APRON = "#6b4a43", "#514d48", "#b0a68f"


def cuts():
    b = BODY
    return {
        "blouse": W.top(b, trunk=0.016, hem=1.035, blouse=0.024, sleeves=(0.066, 0.060, 0.054), cuff=0.290, long=0.035, neck=1.476),
        "skirt": W.skirt(b, hem=0.330, flare=0.25),
    }


def wears(c):
    b, f = BODY, H.WHO["hedda"]
    skirt, on_skirt = D.sewn(c["skirt"], 2100, SKIRT, seed=2, dirt=0.35, swings=True, name="skirt")
    blouse, on_blouse = D.sewn(c["blouse"], 2000, PLUM, seed=4, name="shirt", fine=1.6)
    out = H.head("hedda", b, hat="scarf", colour="#7d4336")
    out += skin_of(b, f, 0.95, -0.230)
    # Stockings, between the hem and the boots.
    out.append(D.sculpted(lambda p: np.maximum(b.legs(p, 0.002, boots=False), p[:, 1] - 0.50), (-0.20, 0.10, -0.12), (0.20, 0.52, 0.14), 0.0060, 500, "#3d3835", lambda v: b.weights(v, D.STANDS), CLOTH, 0.9, mid=0.2, far=0.0, name="legs"))
    out += boots_of(b, "#3a2d25", shaft=0.200, dirt=0.4)
    out.append(D.hemmed(skirt, on_skirt, 0.012))
    out.append(D.trim(skirt, HEM, SKIRT, D.lower(skirt, 0.6), on_skirt, 2, mid=0.0, far=0.0, name="hem"))
    out.append(D.hidden(D.tucked(D.hemmed(blouse, on_blouse), on_skirt, 0.004), on_skirt, edge=0.03))
    out.append(D.trim(blouse, ROLLED, PLUM, D.cuffs(blouse), on_blouse, 6, mid=0.0, far=0.0, fine=1.6, name="cuffs"))
    out.append(D.strap(on_blouse, [(0.004, y, -0.6) for y in np.linspace(1.04, 1.452, 20)], (0, 0, 1), 0.030, PLUM, 0.0030, 4, seed=8, mid=0.0, far=0.0, fine=1.6, name="front"))
    out.append(D.buttons(on_blouse, [(0.004, y) for y in np.linspace(1.335, 1.435, 3)], 0.0055, "#3b2c2c", high=0.0066, name="buttons"))
    out.append(D.collar_on(b, blouse, on_blouse, PLUM, stand=0.024, fall=0.042, points=0.060, gap=0.05, spread=0.46, thick=0.0032, seed=6, fine=1.6))
    # The apron goes over both, tied behind.
    all_ = D.Surface.of(on_skirt, on_blouse)
    linen = dict(seed=5, fine=1.5, name="apron")
    out.append(D.patch(on_skirt, (0, 0.760), (0.400, 0.540), APRON, lift=0.0060, across=16, down=16, round_=0.05, stiff=9, mid=0.3, far=0.10, **linen))
    out.append(D.patch(on_skirt, (0.075, 0.830), (0.130, 0.120), D.hexc(APRON) * 0.97, lift=0.0140, across=8, down=8, bulge=0.004, stiff=9, mid=0.0, far=0.0, **linen))
    out.append(D.patch(all_, (0, 1.150), (0.215, 0.245), APRON, lift=0.0090, across=9, down=9, round_=0.05, stiff=9, mid=0.3, far=0.10, **linen))
    for s in (-1, 1):
        out.append(D.over(all_, s * 0.092, s * 0.060, (1.250, 1.040), APRON, 0.024, 0.0045, mid=0.2, far=0.0, **linen))
    out.append(D.belt(all_, 1.036, APRON, 0.034, lift=0.0075, mid=0.3, far=0.0, **linen))
    for s in (-1, 1):
        t = np.linspace(0, 2 * np.pi, 13)
        loop = np.stack([s * (0.004 + 0.034 * (1 - np.cos(t)) / 2 * 1.6), 1.034 + 0.017 * np.sin(t) - 0.006 * (1 - np.cos(t)), np.full(13, 0.60)], 1)
        q, _, w = D.onto(all_, loop[None], np.array((0, 0, -1.0)))
        out.append(D.bars(q[0] + (0, 0, 0.014), 0.0045, APRON, w[0, 0], 5, metal=0.0, rough=0.9, name="bow"))
        out.append(D.strap(all_, [(s * (0.006 + 0.03 * k), 1.030 - 0.15 * k, 0.6) for k in np.linspace(0, 1, 7)], (0, 0, -1), 0.018, APRON, 0.0100, 1, mid=0.0, far=0.0, **linen))
    return {"hedda": out}
