"""Builds the places and what is in them.

  blender -b --factory-startup -P assets/places/places.py -- <built folder> [larkspur fennick bridge freight ...]
"""

import importlib
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "blender"))
import kit  # noqa: E402

# How far each model looks for things that shade it, metres.
REACH = {"larkspur": 1.8, "fennick": 3.0, "bridge": 5.0, "freight": 0.8, "people": 0.3}


def main():
    built, *names = kit.args()
    os.makedirs(built, exist_ok=True)
    for name in names or REACH:
        t = time.time()
        m = importlib.import_module(name).build()
        m.smooth()
        m.bake(26, REACH[name], ground=-0.02 if name in ("larkspur", "fennick") else None)
        tris = m.write(os.path.join(built, f"{name}.glb"))
        print(f"{name}: {tris} triangles, {time.time() - t:.0f} s")


main()
