"""Oleg, fifty, broad, a baker: sleeves up, braces, gloves he takes off for nobody, and an apron, also on days without flour.
When it rains, a coat for fishermen."""

import numpy as np

import dress as D
import heads as H
import wardrobe as W
from body import Body
from outfit import ROLLED, legs, raincoat, raincoat_cut, skin_of
from solid import LEATHER

BODY = Body(wide=1.12, shoulder=0.197, neck=0.062, belly=0.042, strong=1.08)
FACE = "oleg"

SHIRT, LEGS, HIDE, TAR, LINEN = "#5b5b58", "#504c40", "#7d6443", "#3b3e37", "#c9bda4"


def cuts():
    b = BODY
    return {
        "trousers": W.trousers(b, end=0.064, long=0.050),
        "shirt": W.top(b, trunk=0.016, hem=1.028, blouse=0.026, sleeves=(0.070, 0.064, 0.058), cuff=0.290, long=0.035, neck=1.478),
        "raincoat": raincoat_cut(b, trunk=0.032),
        "apron": W.apron(b, hem=0.43),
    }


def wears(c):
    b, f = BODY, H.WHO["oleg"]
    boots = dict(colour="#352b25")
    shirt, on = D.sewn(c["shirt"], 2200, SHIRT, seed=2, name="shirt", fine=1.6)
    below, on_legs = legs(b, c["trousers"], LEGS, boots, None, seed=3)
    belt = D.belt(on_legs, 1.026, "#3f2f22", surf=LEATHER, rough=0.5, mid=0.2, far=0.0, name="belt")
    worn = [belt, D.buckle(on_legs, 1.026)]
    worn.append(D.tucked(D.hemmed(shirt, on), D.Surface.of(belt), 0.002))
    worn.append(D.trim(shirt, ROLLED, SHIRT, D.cuffs(shirt), on, 6, mid=0.0, far=0.0, fine=1.6, name="cuffs"))
    worn.append(D.strap(on, [(0.004, y, -0.6) for y in np.linspace(1.050, 1.452, 20)], (0, 0, 1), 0.032, SHIRT, 0.0030, 4, seed=8, mid=0.0, far=0.0, fine=1.6, name="front"))
    worn.append(D.buttons(on, [(0.004, y) for y in np.linspace(1.10, 1.42, 5)], 0.0056, "#2e3236", high=0.0066, name="buttons"))
    all_ = D.Surface.of(on, on_legs)
    for s in (-1, 1):
        worn.append(D.over(all_, s * 0.090, s * 0.040, (1.052, 1.052), "#5c4535", 0.036, 0.0050, seed=9 + s, mid=0.25, far=0.0, name="strap"))
        worn += [D.clip(all_, s * 0.090, 1.050), D.clip(all_, s * 0.040, 1.050, True)]
    worn.append(D.collar_on(b, shirt, on, SHIRT, stand=0.026, fall=0.044, points=0.064, gap=0.06, spread=0.54, thick=0.0034, seed=6, fine=1.6))
    apron, on_apron = D.sewn(c["apron"], 1300, LINEN, seed=14, fine=1.5, swings=True, name="apron", mid=0.35, far=0.12)
    worn.append(D.hemmed(apron, on_apron, 0.010))
    front = D.Surface.of(on, on_legs, on_apron)
    linen = dict(seed=15, fine=1.5, name="apron")
    # Its upper half is cut separately, and hangs from two bands that cross behind.
    worn.append(D.patch(front, (0, 1.165), (0.270, 0.290), LINEN, lift=0.0105, across=10, down=10, round_=0.06, stiff=9, mid=0.3, far=0.12, **linen))
    for s in (-1, 1):
        worn.append(D.over(all_, s * 0.112, -s * 0.050, (1.285, 1.045), LINEN, 0.026, 0.0085, mid=0.25, far=0.0, **linen))
    worn.append(D.belt(front, 1.034, LINEN, 0.036, lift=0.0085, mid=0.3, far=0.0, **linen))
    coat, on_coat = raincoat(b, c["raincoat"], TAR)
    low, _ = legs(b, c["trousers"], LEGS, boots, on_coat, seed=3)
    return {
        "oleg": H.head("oleg", b) + skin_of(b, f, 1.08, -0.230) + skin_of(b, f, 1.08, -0.445, glove=HIDE) + below + worn,
        "oleg-coat": H.head("oleg", b, hat="souwester", colour="#46433a") + skin_of(b, f, 1.08, -0.430, glove=HIDE) + low + coat,
    }
