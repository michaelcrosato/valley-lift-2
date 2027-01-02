"""Tilda, eleven: somebody else's jersey, dungarees, and red boots. Her raincoat was bought for her to grow into."""

import numpy as np

import dress as D
import heads as H
import wardrobe as W
from body import Body
from outfit import BAND, ROLLED, legs, raincoat, raincoat_cut, skin_of
from solid import KNIT, METAL

BODY = Body(wide=0.84, shoulder=0.160, neck=0.046, strong=0.84, toes=6)
FACE = "tilda"

OCHRE, DENIM, YELLOW = "#a67f45", "#4e5256", "#bd8f2c"
RED = dict(colour="#8a362a", sole="#2a201c", shaft=0.330, rubber=True, lace=None, dirt=0.7, tris=620)


def cuts():
    b = BODY
    return {
        "trousers": W.trousers(b, waist=1.075, thigh=0.022, knee=0.026, hem=0.010, end=0.285, long=0.045),
        "jersey": W.top(b, trunk=0.026, hem=0.975, blouse=0.030, sleeves=(0.074, 0.064, 0.056), cuff=0.440, long=0.050, neck=1.478, throat=0.012, under=0.004, bend=9.0, mass=0.5, stiff=16.0),
        "raincoat": raincoat_cut(b, hem=0.46, trunk=0.052, sleeves=(0.098, 0.088, 0.078), cuff=0.52),
    }


def wears(c):
    b, f = BODY, H.WHO["tilda"]
    jersey, on = D.sewn(c["jersey"], 2100, OCHRE, KNIT, 0.92, seed=2, name="shirt")
    below, on_legs = legs(b, c["trousers"], DENIM, RED, None, True, seed=3, dirt=0.35)
    worn = [D.hidden(D.tucked(D.hemmed(jersey, on), on_legs, 0.004, 0.05), on_legs, edge=0.03)]
    worn.append(D.trim(jersey, ROLLED, OCHRE, D.cuffs(jersey), on, 4, surf=KNIT, mid=0.0, far=0.0, name="cuffs"))
    worn.append(D.collar_on(b, jersey, on, OCHRE, stand=0.022, gap=0.0, thick=0.0085, lean=0.55, seed=7, surf=KNIT, rough=0.92))
    # The bib, with its pocket, and the straps that hold it.
    all_ = D.Surface.of(on, on_legs)
    bib = dict(seed=5, mid=0.25, far=0.06, name="bib")
    worn.append(D.patch(all_, (0, 1.155), (0.205, 0.230), DENIM, lift=0.0080, across=8, down=8, round_=0.06, stiff=8, **bib))
    worn.append(D.patch(all_, (0, 1.180), (0.105, 0.095), D.hexc(DENIM) * 1.06, lift=0.0125, bulge=0.004, stiff=8, seed=6, mid=0.0, far=0.0, name="pocket"))
    worn.append(D.patch(all_, (0, 1.130), (0.150, 0.180), DENIM, "back", 0.0080, across=6, down=6, round_=0.10, stiff=8, **bib))
    for s in (-1, 1):
        worn.append(D.over(all_, s * 0.082, s * 0.055, (1.235, 1.190), DENIM, 0.034, 0.0060, seed=8 + s, mid=0.2, far=0.0, name="strap"))
    worn.append(D.buttons(all_, [(s * 0.082, 1.245) for s in (-1, 1)], 0.0100, "#8f8a78", high=0.0150, surf=METAL, metal=0.7, holes=False, name="buttons"))
    worn.append(D.belt(on_legs, 1.052, DENIM, 0.040, lift=0.0045, seed=9, mid=0.0, far=0.0, name="belt"))
    hands = skin_of(b, f, 0.86, -0.380)
    coat, on_coat = raincoat(b, c["raincoat"], YELLOW, "#6b6a60")
    low, _ = legs(b, c["trousers"], DENIM, RED, on_coat, True, seed=3, dirt=0.35)
    return {
        "tilda": H.head("tilda", b) + hands + below + worn,
        "tilda-coat": H.head("tilda", b, hat="souwester", colour=YELLOW) + skin_of(b, f, 0.86, -0.455) + low + coat,
    }
