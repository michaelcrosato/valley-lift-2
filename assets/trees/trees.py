"""Trees, in three steps.

    blender -b -P assets/trees/trees.py -- <out folder> <built folder> [kinds]

1. Branches are modelled needle by needle and leaf by leaf, then photographed onto one sheet (leaves.py).
2. Trees and bushes are grown from a trunk, limbs and bent cards that show those branches (grow.py), and it is worked out
   how much light gets to every leaf (light.py): trees.glb, two sizes of each.
3. Each is photographed from 64 directions, for forests in the distance (far.py).

With `kinds`, such as "poplar,birch", only the pictures of these are made anew, for trying things out. "models" leaves all
pictures as they are.
"""

import json
import os
import sys

import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(here, "../blender"), here]
import far  # noqa: E402
import grow  # noqa: E402
import kit  # noqa: E402
import leaves  # noqa: E402
from glb import Glb  # noqa: E402
from leaves import KINDS  # noqa: E402


def game(a):
    """Blender's up is z and the game's is y."""
    return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)


def write(path, trees):
    """Every corner has a place, a direction, a spot on the sheet, a colour that is none (how open it is to the sky, how
    much it sways, a number of its own) and four numbers for the sun. See src/features/forest/view/tree.glsl.ts."""
    glb, meshes, nodes = Glb(), [], []
    for name, tree in trees.items():
        v, n, c, sun = tree.done
        uv, f = np.concatenate(tree.uv), np.concatenate(tree.f)
        attributes = {
            "POSITION": glb.places(game(v)),
            "NORMAL": glb.directions(game(n)),
            "TEXCOORD_0": glb.spots(uv),
            "COLOR_0": glb.shares(np.concatenate([c, np.ones((len(c), 1))], 1)),
            "_SUN": glb.shares(np.concatenate([sun[:, :1], game(sun[:, 1:]) * 0.5 + 0.5], 1)),
        }
        meshes.append({"name": name, "primitives": [{"attributes": attributes, "indices": glb.order(f.ravel(), len(v))}]})
        nodes.append({"name": name, "mesh": len(meshes) - 1})
    glb.save(path, nodes, meshes, list(range(len(nodes))))


def main():
    out, built, *more = kit.args()
    only = [] if more == ["models"] else more[0].split(",") if more else KINDS
    os.makedirs(built, exist_ok=True)
    if only:
        leaves.sheet(out, None if only == KINDS else only)
    grow.Tree.solid = np.load(os.path.join(out, "solid.npy"))
    known = os.path.join(out, "cells", "far.json")
    info = json.load(open(known)) if os.path.exists(known) else {}
    for kind in only:
        info[kind] = far.far(kind, grow.build(kind, True), out)
        print(f"tree far: {kind} {info[kind]}", flush=True)
    with open(known, "w") as f:
        json.dump(info, f)
    trees = {f"{kind}-{size}": grow.build(kind, size == "near") for kind in KINDS for size in ("near", "mid")}
    write(os.path.join(built, "trees.glb"), trees)
    about = {kind: {**info[kind], **{size: sum(len(f) for f in trees[f"{kind}-{size}"].f) for size in ("near", "mid")}} for kind in KINDS}
    with open(os.path.join(built, "trees.json"), "w") as f:
        json.dump(about, f, indent=1)
    print("trees:", about, flush=True)


main()
