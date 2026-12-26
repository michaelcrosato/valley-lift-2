"""Yara, thirty-something: a green field jacket with too much in its pockets, and a muffler."""

import numpy as np

import dress as D
import gear as G
import heads as H
import wardrobe as W
from body import Body
from outfit import BAND, HEM, closed, legs, raincoat, raincoat_cut, skin_of
from solid import KNIT

BODY = Body(wide=0.91, shoulder=0.170, bust=0.022, hip=0.016, waist=0.012, strong=0.90, neck=0.049)
FACE = "yara"

GREEN, LEGS, HIDE, TEAL, SLATE = "#61604a", "#4b4843", "#7d6443", "#4c5f5c", "#4d5355"


def cuts():
    b = BODY
    return {
        "trousers": W.trousers(b, end=0.066, long=0.050),
        "jacket": W.top(b, trunk=0.028, hem=0.845, sleeves=(0.076, 0.064, 0.054), long=0.035, neck=1.482, throat=0.015, flare=0.10, pinned_hem=False, under=0.008, bend=16.0, mass=0.5, stiff=30.0),
        "raincoat": raincoat_cut(b),
    }


def wears(c):
    b, f = BODY, H.WHO["yara"]
    boots = dict(colour="#352b25")
    jacket, on = D.sewn(c["jacket"], 2300, GREEN, seed=2, swings=True, name="jacket")
    below, _ = legs(b, c["trousers"], LEGS, boots, on, seed=3)
    worn = [D.hemmed(jacket, on, 0.010, 0.0030, 0.55)]
    worn.append(D.trim(jacket, HEM, GREEN, D.lower(jacket), on, 3, mid=0.0, far=0.0, name="hem"))
    worn.append(D.trim(jacket, BAND, GREEN, D.cuffs(jacket), on, 4, mid=0.0, far=0.0, name="cuffs"))
    worn.append(closed(on, (0.850, 1.455), GREEN, 0.052, 0.008, lift=0.0042))
    for s in (-1, 1):
        for y, wide, high in ((0.950, 0.125, 0.140), (1.255, 0.092, 0.100)):
            x = s * (0.108 if y < 1.1 else 0.084)
            worn.append(D.patch(on, (x, y), (wide, high), GREEN, lift=0.0050, bulge=0.007, seed=int(y * 10) + s, mid=0.2, far=0.0, name="pocket"))
            worn.append(D.patch(on, (x, y + high * 0.44), (wide + 0.007, 0.042), D.hexc(GREEN) * 0.94, lift=0.0115, down=3, round_=0.20, seed=int(y * 10) + 3 + s, mid=0.0, far=0.0, name="pocket"))
    worn.append(D.buttons(on, [(s * x, y) for s in (-1, 1) for x, y in ((0.108, 0.998), (0.084, 1.286))], 0.0070, "#34382a", high=0.0150, name="buttons"))
    neck = D.neckline(b)
    wool = dict(surf=KNIT, rough=0.92)
    worn.append(D.sculpted(D.wound(((0.090, 1.490, 0.020, 0.026), (0.076, 1.524, 0.012, 0.022)), seed=4), (-0.16, 1.40, -0.15), (0.16, 1.59, 0.18), 0.0028, 1100, TEAL, neck, shade=lambda v, n: 0.72 + 0.28 * D.smooth(-0.4, 0.5, n[:, 1]), mid=0.2, far=0.06, name="muffler", **wool))
    worn += G.tail(on, [(0.046 - 0.022 * k, 1.478 - 0.250 * k, -0.6) for k in np.linspace(0, 1, 14)], TEAL, seed=12)
    hands = skin_of(b, f, 0.93, -0.430, glove=HIDE)
    coat, on_coat = raincoat(b, c["raincoat"], SLATE)
    low, _ = legs(b, c["trousers"], LEGS, boots, on_coat, seed=3)
    return {
        "yara": H.head("yara", b) + hands + below + worn,
        "yara-coat": H.head("yara", b, hat="hood", colour=SLATE) + hands + low + coat,
    }
