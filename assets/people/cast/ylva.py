"""Ylva Teske, twenty: she holds the bridge for the Front, in a jacket that was made for somebody else. Later with a hat her
mother has knitted, and in the rain with a coat over all of it."""

import numpy as np

import dress as D
import gear as G
import heads as H
import wardrobe as W
from body import Body
from outfit import BAND, closed, legs, raincoat, raincoat_cut, skin_of
from solid import CANVAS

BODY = Body(wide=0.90, shoulder=0.169, bust=0.016, hip=0.010, waist=0.010, strong=0.90, neck=0.050)
FACE = "ylva"

OLIVE, RED, GLOVE, SLING, RAIN, LEGS = "#66614b", "#94352a", "#4d4636", "#5b4d34", "#57553c", "#514b41"


def cuts():
    b = BODY
    return {
        "trousers": W.trousers(b, end=0.235, long=0.070, thigh=0.022, knee=0.032, hem=0.014),
        "jacket": W.top(b, trunk=0.030, hem=0.955, blouse=0.045, sleeves=(0.080, 0.067, 0.054), long=0.045, neck=1.482, throat=0.015, under=0.008, bend=14.0, mass=0.45, stiff=30.0),
        "raincoat": raincoat_cut(b),
    }


def armed(b, on, seed, thick=0.0):
    """The band that says whose side she is on, and the rifle. Over something `thick` they lie further out."""
    trunk, sleeves = D.split(on)
    out = [D.round_arm(b, sleeves, "l", 0.135, RED, 0.074, 0.0052 + thick, seed=seed, mid=0.3, far=0.1, name="band")]
    out += G.rifle(trunk)
    # Over the shoulder it lies on what already goes with the arm.
    shoulders = D.split(on, 0.9)[0]
    out.append(D.sling(shoulders, (-0.112, 1.440, 0.020), (0.150, 1.000, 0.020), SLING, 0.030, 0.0060 + thick, surf=CANVAS, rough=0.85, seed=seed + 1, mid=0.25, far=0.0, name="strap"))
    return out


def wears(c):
    b, f = BODY, H.WHO["ylva"]
    boots = dict(colour="#33291f", shaft=0.285, dirt=0.5)
    jacket, on = D.sewn(c["jacket"], 2300, OLIVE, seed=2, name="jacket")
    below, on_legs = legs(b, c["trousers"], LEGS, boots, on, True, seed=3)
    for s, side in ((-1, "left"), (1, "right")):
        below.append(D.patch(on_legs, (0.005, 0.690), (0.135, 0.150), LEGS, side, 0.006, bulge=0.010, seed=5, mid=0.2, far=0.0, name="pocket"))
        below.append(D.patch(on_legs, (0.005, 0.755), (0.142, 0.050), D.hexc(LEGS) * 0.95, side, 0.012, down=3, seed=6, mid=0.0, far=0.0, name="pocket"))
    worn = [D.hemmed(jacket, on)]
    worn.append(D.trim(jacket, BAND, D.hexc(OLIVE) * 0.92, D.lower(jacket), on, 5, mid=0.0, far=0.0, name="hem"))
    worn.append(D.trim(jacket, BAND, D.hexc(OLIVE) * 0.92, D.cuffs(jacket), on, 4, mid=0.0, far=0.0, name="cuffs"))
    worn.append(closed(on, (0.965, 1.488), OLIVE, 0.050, 0.008, lift=0.0040))
    for s in (-1, 1):
        worn.append(D.patch(on, (s * 0.083, 1.265), (0.095, 0.108), OLIVE, lift=0.0042, bulge=0.005, seed=9 + s, mid=0.2, far=0.0, name="pocket"))
        worn.append(D.patch(on, (s * 0.083, 1.318), (0.102, 0.040), D.hexc(OLIVE) * 0.95, lift=0.0085, down=3, round_=0.24, seed=12 + s, mid=0.0, far=0.0, name="pocket"))
    worn.append(D.buttons(on, [(s * 0.083, 1.306) for s in (-1, 1)], 0.0068, "#3b3a2c", high=0.0120, name="buttons"))
    neck = D.neckline(b)
    worn.append(D.collar_on(b, jacket, on, OLIVE, stand=0.030, fall=0.052, points=0.076, gap=0.05, spread=0.48, thick=0.0046, seed=4))
    # A pullover, of which one sees the neck.
    worn.append(D.sculpted(D.upright(b, R=0.0635, base=1.462, stand=0.036, thick=0.0080, gap=0.0, lean=0.0, seed=7), (-0.12, 1.42, -0.10), (0.12, 1.54, 0.12), 0.0024, 360, "#7b725f", neck, H.KNIT, 0.9, mid=0.0, far=0.0, name="collar"))
    worn += armed(b, on, 20)
    hands = skin_of(b, f, 0.92, -0.430, glove=GLOVE)
    coat, on_coat = raincoat(b, c["raincoat"], RAIN)
    # Under a coat one sees little of the rest.
    low, _ = legs(b, c["trousers"], LEGS, boots, on_coat, True, seed=3)
    return {
        "ylva": H.head("ylva", b, headset=True) + hands + below + worn,
        "ylva-hat": H.head("ylva", b, hat="bobble", colour="#7f3b2e", headset=True) + hands + below + worn,
        "ylva-coat": H.head("ylva", b, hat="hood", colour=RAIN) + hands + low + coat + armed(b, on_coat, 30, 0.004),
    }
