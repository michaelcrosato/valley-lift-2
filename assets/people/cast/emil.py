"""Emil Wick, sixty, in the coat in which he walks: buttoned up, a collar and tie under it, his tools at his side."""

import numpy as np

import dress as D
import gear as G
import heads as H
import wardrobe as W
from body import Body, smooth
from outfit import BAND, HEM, closed, legs, skin_of
from solid import CLOTH, LEATHER

BODY = Body(wide=0.93, shoulder=0.178, neck=0.053, belly=0.012, strong=0.9)
FACE = "emil"

COAT, LINEN = "#685a49", "#b0a792"


def cuts():
    b = BODY
    slit = lambda y: np.where(y < 0.86, 0.040 * smooth(0.86, 0.60, y), y - 0.86 - 1.0)
    return {
        "trousers": W.trousers(b, end=0.062, long=0.050),
        "coat": W.top(b, trunk=0.030, hem=0.66, sleeves=(0.078, 0.066, 0.056), long=0.035, neck=1.484, throat=0.015, flare=0.13, gap=slit, pinned_hem=False, under=0.010, bend=16.0, mass=0.55, stiff=30.0),
    }


def wears(c):
    b, f = BODY, H.WHO["emil"]
    coat, on = D.sewn(c["coat"], 2300, COAT, seed=2, dirt=0.12, swings=True, name="coat")
    out = H.head("emil", b)
    out += skin_of(b, f, 0.96, -0.440)
    below, _ = legs(b, c["trousers"], "#4e4943", dict(colour="#4a3526", dirt=0.75), on, seed=3, dirt=0.7)
    out += below
    out.append(D.hemmed(coat, on, 0.010, 0.0032, 0.55))
    out.append(D.trim(coat, HEM, COAT, D.lower(coat), on, 3, mid=0.0, far=0.0, name="hem"))
    out.append(D.trim(coat, BAND, COAT, D.cuffs(coat), on, 4, mid=0.0, far=0.0, name="cuffs"))
    out.append(closed(on, (0.86, 1.452), COAT, 0.052, 0.010, lift=0.0042))
    out.append(D.buttons(on, [(0.010, y) for y in np.linspace(0.93, 1.40, 5)], 0.0095, "#3b2f25", high=0.0105, name="buttons"))
    for s in (-1, 1):
        out.append(D.patch(on, (s * 0.115, 0.955), (0.130, 0.050), COAT, lift=0.0045, slant=0.0, round_=0.10, down=3, seed=9, mid=0.0, far=0.0, name="pocket"))
    out.append(D.patch(on, (-0.082, 1.270), (0.088, 0.024), COAT, lift=0.0035, slant=0.25, round_=0.06, down=2, seed=10, mid=0.0, far=0.0, name="pocket"))
    neck = D.neckline(b)
    lo, hi = (-0.17, 1.34, -0.17), (0.17, 1.56, 0.17)
    out.append(D.sculpted(D.collar(b, R=0.066, base=1.480, stand=0.030, fall=0.036, points=0.056, gap=0.10, spread=0.50, seed=4), lo, hi, 0.0020, 520, LINEN, neck, CLOTH, 0.8, mid=0.2, far=0.0, fine=2.0, name="collar"))
    out.append(D.collar_on(b, coat, on, COAT, stand=0.030, fall=0.060, points=0.084, gap=0.05, spread=0.46, thick=0.0052, seed=5))
    # A tie, because one never knows.
    out.append(D.sculpted(lambda p: D.F.egg(p, (0, 1.466, -0.0585), (0.0105, 0.0125, 0.0085)), (-0.03, 1.44, -0.09), (0.03, 1.49, -0.03), 0.0018, 110, "#4d2f2c", neck, CLOTH, 0.7, mid=0.0, far=0.0, fine=2.0, name="tie"))
    trunk, _ = D.split(on)
    out += G.satchel(trunk)
    out.append(D.sling(trunk, (-0.108, 1.440, 0.020), (0.150, 0.965, 0.030), "#46331f", 0.034, 0.0062, surf=LEATHER, rough=0.92, seed=12, mid=0.25, far=0.0, name="strap"))
    return {"emil": out}
