"""Builds models. Every file in assets/places is one: it has a build() that returns a Model, and may say

  REACH   how far it looks for things that shade it, metres (1.5)
  GROUND  the height of the ground it stands on, which shades it too (none)

  blender -b --factory-startup -P assets/blender/model.py -- <built folder> larkspur sorrel ...
"""

import importlib
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "places")]
import kit  # noqa: E402


def main():
    built, *names = kit.args()
    os.makedirs(built, exist_ok=True)
    for name in names:
        t = time.time()
        model = importlib.import_module(name)
        m = model.build()
        m.smooth()
        m.bake(26, getattr(model, "REACH", 1.5), ground=getattr(model, "GROUND", None))
        tris = m.write(os.path.join(built, f"{name}.glb"))
        print(f"{name}: {tris} triangles, {time.time() - t:.0f} s")


main()
