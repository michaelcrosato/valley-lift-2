"""Builds people: everything one person is seen in, near, at middle distance and from afar, in one file.

  blender -b --factory-startup -P assets/people/figure.py -- <built folder> dagny ...

src/view/figure.ts reads them. For every figure there are three shapes, "dagny", "dagny-mid" and "dagny-far", in the pose
of body.STANDS, and with the first of them where everything turns.
"""

import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "blender"), os.path.join(HERE, "..", "places")]
import kit  # noqa: E402

# How far off something shades something else on a person, metres.
REACH = 0.3


def model(name):
    import dress as D
    import heads as H
    import outfit
    from body import BONE, BONES
    from solid import Model

    figures, who = outfit.build(name)
    m = Model()
    m.apart = True
    places = {**who.BODY.joints, **H.joints(who.FACE)}
    # A skirt hangs from the joints of the legs.
    for part in ("lf", "rf", "lb", "rb"):
        places[f"skirt-{part}"] = who.BODY.joints[f"leg-{part[0]}"]
    for figure, pieces in figures.items():
        for level in ("", "-mid", "-far"):
            m.node(figure + level)
            for p in pieces:
                q = D.simpler(p, {"": 1.0, "-mid": p.mid, "-far": p.far}[level])
                if q is not None:
                    least = q.least(q.v) if callable(q.least) else q.least
                    left, right = (q.w[:, [BONE[f"arm-{s}"], BONE[f"fore-{s}"]]].sum(1) for s in "lr")
                    m.add(q.v, q.f, q.c, q.surf, q.rough, q.metal, q.flag, uv=q.uv, n=q.n, scale=q.fine, least=least, bones=q.w, apart=right - left)
        # Whoever has no headset needs a hand to speak on the radio.
        headset = any(p.name == "headset" for p in pieces)
        m.nodes[figure]["extras"] = {"joints": [[round(float(x), 5) for x in places[b]] for b in BONES], "headset": headset}
    return m


def main():
    built, *names = kit.args()
    os.makedirs(built, exist_ok=True)
    for name in names:
        t = time.time()
        m = model(name)
        made = time.time() - t
        m.smooth()
        m.bake(26, REACH)
        tris = m.write(os.path.join(built, f"{name}.glb"))
        print(f"{name}: {tris} triangles, {time.time() - t:.0f} s, {made:.0f} of them before the shade")


if __name__ == "__main__":
    main()
