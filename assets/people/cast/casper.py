"""Casper Teske, nineteen. As he comes: in the coat the Basin Authority gives its soldiers, too big for him and with the
buttons cut off, on somebody who wants nobody to notice. And as he is at home: his father's jacket, and a hat off the same
needles as his sister's."""

import numpy as np

import dress as D
import gear as G
import heads as H
import wardrobe as W
from body import Body, smooth
from outfit import BAND, HEM, closed, legs, skin_of
from solid import CLOTH, LEATHER

BODY = Body(wide=0.90, shoulder=0.182, neck=0.052, strong=0.88)
FACE = "casper"

ISSUE, HIS = "#605d57", "#5f4b39"


def cuts():
    b = BODY
    slit = lambda y: np.where(y < 0.88, 0.035 * smooth(0.88, 0.60, y), y - 0.88 - 1.0)
    return {
        "trousers": W.trousers(b, end=0.200, long=0.065, hem=0.016),
        "coat": W.top(b, trunk=0.036, hem=0.52, sleeves=(0.084, 0.073, 0.064), cuff=0.510, long=0.045, neck=1.486, throat=0.017, flare=0.15, gap=slit, girt=1.030, pinned_hem=False, under=0.008, bend=16.0, mass=0.6, stiff=30.0),
        "jacket": W.top(b, trunk=0.030, hem=0.90, sleeves=(0.080, 0.068, 0.058), long=0.035, neck=1.482, throat=0.015, flare=0.05, pinned_hem=False, under=0.008, bend=18.0, mass=0.55, stiff=30.0),
    }


def wears(c):
    b, f = BODY, H.WHO["casper"]
    neck, lo, hi = D.neckline(b), (-0.17, 1.34, -0.17), (0.17, 1.58, 0.17)
    coat, on = D.sewn(c["coat"], 2500, ISSUE, seed=2, dirt=0.35, swings=True, name="coat")
    boots = dict(colour="#2d2723", dirt=0.8)
    below, _ = legs(b, c["trousers"], "#4a4741", boots, on, True, seed=3, dirt=0.8)
    issue = [D.hemmed(coat, on, 0.012, 0.0032, 0.55)]
    issue.append(D.trim(coat, HEM, ISSUE, D.lower(coat), on, 3, mid=0.0, far=0.0, name="hem"))
    issue.append(D.trim(coat, BAND, ISSUE, D.cuffs(coat), on, 4, mid=0.0, far=0.0, name="cuffs"))
    issue.append(closed(on, (0.88, 1.455), ISSUE, 0.058, 0.030, lift=0.0040))
    trunk, _ = D.split(on)
    issue.append(D.belt(trunk, 1.030, "#3a2f26", 0.044, lift=0.0055, surf=LEATHER, rough=0.6, mid=0.25, far=0.05, name="belt"))
    issue.append(D.buckle(trunk, 1.030, "#6f7170", 0.050, 0.052, lift=0.0115))
    issue.append(G.threads(on, [(s * 0.056, y) for s in (-1, 1) for y in (1.115, 1.190, 1.265, 1.340)]))
    # One shoulder strap is left, and where the badge was the cloth has not faded.
    issue.append(D.strap(on, [(x, 1.90, 0.012) for x in np.linspace(0.168, 0.080, 8)], (0, -1, 0), 0.044, D.hexc(ISSUE) * 0.86, 0.0055, 2, seed=14, mid=0.2, far=0.0, name="strap"))
    issue.append(D.patch(on, (0.010, 1.275), (0.060, 0.074), D.hexc(ISSUE) * 0.66, "left", 0.0004, round_=0.5, seed=15, mid=0.0, far=0.0, name="badge"))
    for s in (-1, 1):
        issue.append(D.patch(on, (s * 0.118, 0.915), (0.135, 0.056), ISSUE, lift=0.0050, down=3, round_=0.10, seed=16 + s, mid=0.0, far=0.0, name="pocket"))
    issue.append(D.collar_on(b, coat, on, ISSUE, stand=0.050, gap=0.12, thick=0.0056, lean=0.26, seed=7))

    jacket, on_jacket = D.sewn(c["jacket"], 2200, HIS, seed=5, name="jacket")
    low, _ = legs(b, c["trousers"], "#524d42", dict(colour="#352b25"), on_jacket, True, seed=6)
    his = [D.hemmed(jacket, on_jacket, 0.010, 0.0032, 0.55)]
    his.append(D.trim(jacket, HEM, HIS, D.lower(jacket), on_jacket, 3, mid=0.0, far=0.0, name="hem"))
    his.append(D.trim(jacket, BAND, HIS, D.cuffs(jacket), on_jacket, 4, mid=0.0, far=0.0, name="cuffs"))
    his.append(closed(on_jacket, (0.905, 1.455), HIS, 0.050, 0.008, lift=0.0040))
    his.append(D.buttons(on_jacket, [(0.008, y) for y in np.linspace(0.97, 1.40, 5)], 0.0092, "#2f2620", high=0.0100, name="buttons"))
    for s in (-1, 1):
        his.append(D.patch(on_jacket, (s * 0.110, 1.020), (0.120, 0.125), HIS, lift=0.0045, bulge=0.004, seed=16 + s, mid=0.2, far=0.0, name="pocket"))
        his.append(D.patch(on_jacket, (s * 0.110, 1.085), (0.126, 0.040), D.hexc(HIS) * 0.95, lift=0.0085, down=3, seed=18 + s, mid=0.0, far=0.0, name="pocket"))
    his.append(D.collar_on(b, jacket, on_jacket, D.hexc(HIS) * 0.82, stand=0.030, fall=0.058, points=0.082, gap=0.05, spread=0.46, thick=0.0052, seed=8))
    his.append(D.sculpted(D.collar(b, R=0.066, base=1.476, stand=0.028, fall=0.036, points=0.056, gap=0.20, spread=0.55, seed=9), lo, hi, 0.0020, 420, "#8f8a78", neck, CLOTH, 0.88, mid=0.0, far=0.0, fine=1.8, name="collar"))
    hands = skin_of(b, f, 0.98, -0.440)
    return {
        "casper": H.head("casper", b) + hands + below + issue,
        "casper-home": H.head("casper", b, hat="beanie", colour="#7f3b2e") + hands + low + his,
    }
