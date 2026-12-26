"""Dagny Hale, fifty or so: a sheepskin vest that has been through as much as she has, and a headset."""

import numpy as np

import dress as D
import heads as H
import wardrobe as W
from body import Body, smooth
from outfit import ROLLED, SHEEP, SLIT, below, boots_of, curls, skin_of
from solid import CLOTH, FLEECE, LEATHER

BODY = Body(wide=0.92, shoulder=0.170, bust=0.022, hip=0.014, waist=0.010, strong=0.92, neck=0.054)
FACE = "dagny"

LINEN, HIDE, WOOL = "#a9a18a", "#58412f", "#cfc3a6"


def cuts():
    b = BODY
    return {
        "trousers": W.trousers(b, waist=1.045, end=0.070, long=0.045),
        "shirt": W.top(b, trunk=0.015, hem=1.028, blouse=0.022, sleeves=(0.062, 0.057, 0.052), cuff=0.285, long=0.035, neck=1.476, gap=lambda y: np.where(y > 1.385, 0.125 * np.sqrt(np.maximum(y - 1.385, 0)), y - 1.385)),
        "vest": W.top(b, trunk=0.030, hem=0.93, arms=False, shoulder=-0.012, neck=1.482, throat=0.022, gap=lambda y: 0.040 + 0.045 * smooth(1.0, 1.45, y), pinned_hem=False, under=0.012, flare=0.12, bend=40.0, mass=0.8, stiff=60.0),
    }


def wears(c):
    b = BODY
    trousers, on_legs = D.sewn(c["trousers"], 2600, "#55524a", CLOTH, dirt=0.55, seed=1, name="trousers")
    shirt, on_shirt = D.sewn(c["shirt"], 2600, LINEN, CLOTH, seed=2, name="shirt", fine=1.8)
    # Leather that has been worn for years lies on the shoulders.
    D.pressed(c["vest"], on_shirt, lambda v: smooth(1.30, 1.38, v[:, 1]))
    vest, on_vest = D.sewn(c["vest"], 1500, HIDE, LEATHER, 0.68, fade=0.18, seed=3, name="vest")
    out = H.head("dagny", b, headset=True, low=-0.30)
    out[0] = D.hidden(out[0], on_shirt, edge=0.035)
    out += skin_of(b, H.WHO["dagny"], 0.92, -0.225)
    out += [D.tucked(p, on_legs, 0.004) for p in boots_of(b)]
    slit = lambda v: (np.abs(v[:, 0]) < 0.060) & (v[:, 2] < 0) & (v[:, 1] < 1.474) & (v[:, 1] > 1.30)
    out.append(D.trim(shirt, SLIT, LINEN, slit, on_shirt, 10, mid=0.0, far=0.0, fine=1.8, name="slit"))
    out.append(D.trim(shirt, ROLLED, LINEN, lambda v: (np.abs(v[:, 0]) > 0.17) & (v[:, 1] < 1.25), on_shirt, 6, mid=0.0, far=0.0, fine=1.8, name="cuffs"))
    out.append(D.hidden(D.tucked(D.hemmed(trousers, on_legs), on_vest), on_vest, edge=0.06))
    belt = D.belt(on_legs, 1.026, "#4a3322", surf=LEATHER, rough=0.5, mid=0.0, far=0.0, name="belt")
    out.append(D.tucked(belt, on_vest))
    out.append(D.hidden(D.tucked(D.tucked(D.hemmed(shirt, on_shirt), D.Surface.of(belt), 0.002), on_vest), on_vest, edge=0.06))
    out.append(D.hemmed(vest, on_vest, 0.010, 0.005, 0.62, "#a4977a", below(1.10)))
    out.append(D.buckle(on_legs, 1.026))
    # The vest is lined with sheepskin, and one sees it wherever there is an edge.
    wool = lambda q: curls(q, 7)
    holes = (W.off_arm(b, vest.rest) > -0.035) & (vest.rest[:, 1] > 1.09)
    fronts = ~holes & (vest.v[:, 2] < 0.0) & (vest.v[:, 1] < 1.46) & (np.abs(vest.v[:, 0]) < 0.125)
    fur = dict(surf=FLEECE, rough=0.95, name="fleece")
    out.append(D.trim(vest, SHEEP, WOOL, fronts, on_vest, 3, wool, mid=0.2, far=0.0, **fur))
    out.append(D.trim(vest, [(a * 0.6, u * 0.6, s) for a, u, s in SHEEP], WOOL, holes, on_vest, 3, wool, mid=0.0, far=0.0, **fur))
    neck = D.neckline(b)
    out.append(D.sculpted(D.collar(b, R=0.070, base=1.472, stand=0.028, fall=0.040, points=0.066, seed=4), (-0.14, 1.36, -0.14), (0.14, 1.54, 0.16), 0.0020, 900, LINEN, neck, CLOTH, 0.88, mid=0.2, far=0.0, fine=1.8, name="collar"))
    out.append(D.sculpted(D.collar(b, R=0.090, base=1.478, stand=0.034, fall=0.072, points=0.118, out=0.62, thick=0.017, gap=0.62, spread=0.22, rough_=0.0040, wob=0.004, seed=5), (-0.20, 1.32, -0.18), (0.20, 1.58, 0.20), 0.0024, 1700, WOOL, neck, vary=0.16, mid=0.2, far=0.05, **fur))
    out.append(D.buttons(on_shirt, [(0.004, a) for a in np.linspace(1.09, 1.355, 4)], 0.0052, "#6e6654", name="buttons"))
    out.append(D.strap(on_shirt, [(0.004, a, -0.6) for a in np.linspace(1.050, 1.390, 18)], (0, 0, 1), 0.030, LINEN, 0.0016, 3, seed=8, mid=0.0, far=0.0, fine=1.8, name="strip"))
    return {"dagny": out}
