"""Clothes that really hang: a garment is laid round a body and Blender's cloth solver lets it fall.

Every garment falls in a Blender of its own, several at a time, and what comes out is kept in ~/.cache/valley-lift/cloth
under a fingerprint of everything that went in. So a change of somebody's nose does not drape their trousers again.

  blender -b --factory-startup -P assets/people/cloth.py -- <what to drape>.npz <result>.npz
"""

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(os.path.expanduser("~"), ".cache", "valley-lift", "cloth")
# Change this when the solver is set up differently.
VERSION = 3
KEYS = 13
HOW = {"frames": 60, "mass": 0.35, "stiff": 20.0, "bend": 6.0, "damp": 5.0, "rub": 8.0, "gap": 0.004, "itself": True, "quality": 6, "gravity": 1.0, "grow": 0.0, "seed": 0}


def order(v, q, pins, shape, tris, moves=None, **how):
    """What is to be draped.

    v, q     the garment as it is cut: its edges want to stay as long as they are here
    pins     per corner, how firmly it is held where `moves` puts it, 0 to 1
    shape    (from 0 to 1) -> where the corners of the body are at that time, and `tris` its triangles
    moves    the same for the garment, for those of its corners that are held
    """
    at = np.linspace(0, 1, KEYS)
    v = np.asarray(v, np.float32)
    path = np.stack([np.asarray(moves(t), np.float32) for t in at]) if moves else np.repeat(v[None], KEYS, 0)
    path[0] = v
    body = np.stack([np.asarray(shape(t), np.float32) for t in at])
    return {"q": np.asarray(q, np.int32), "pins": np.asarray(pins, np.float32), "path": path, "body": body, "tris": np.asarray(tris, np.int32), "how": json.dumps({**HOW, **how}, sort_keys=True)}


def fingerprint(job):
    h = hashlib.sha256(str(VERSION).encode())
    for k in sorted(job):
        a = job[k]
        h.update(k.encode())
        # A tenth of a millimetre here or there is the same garment.
        h.update(a.encode() if isinstance(a, str) else np.round(np.asarray(a, np.float64) * 1e4).astype(np.int64).tobytes())
    return h.hexdigest()[:24]


def drape(jobs, at_once=None):
    """Lets all of them fall, as many at a time as there are cores to spare. {name: order} -> {name: places}"""
    import bpy

    os.makedirs(CACHE, exist_ok=True)
    out, running, waiting = {}, {}, []
    for name, job in jobs.items():
        file = os.path.join(CACHE, f"{fingerprint(job)}.npz")
        if os.path.exists(file):
            out[name] = np.load(file)["v"].astype(np.float64)
        else:
            waiting.append((name, job, file))
    if not waiting:
        return out
    at_once = at_once or max(1, os.cpu_count() or 2)
    print(f"cloth: {len(waiting)} of {len(jobs)} garments to drape, {at_once} at a time", flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        while waiting or running:
            while waiting and len(running) < at_once:
                name, job, file = waiting.pop(0)
                src, dst = os.path.join(tmp, f"{len(out)}-{name}.npz".replace("/", "-")), f"{file}.{os.getpid()}.npz"
                np.savez(src, **job)
                p = subprocess.Popen([bpy.app.binary_path, "-b", "--factory-startup", "-t", "1", "-P", os.path.abspath(__file__), "--", src, dst], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
                running[name] = (p, dst, file, time.time())
            time.sleep(0.2)
            for name, (p, dst, file, since) in list(running.items()):
                if p.poll() is None:
                    # Its words have to go somewhere, or it stops to wait for a reader.
                    os.set_blocking(p.stdout.fileno(), False)
                    p.stdout.read()
                    continue
                if not os.path.exists(dst):
                    raise RuntimeError(f"cloth: {name} went wrong\n{(p.stdout.read() or b'').decode()[-2000:]}")
                os.replace(dst, file)
                out[name] = np.load(file)["v"].astype(np.float64)
                del running[name]
                print(f"cloth: {name}, {time.time() - since:.0f} s", flush=True)
    return out


def _keys(o, path, frames):
    """Takes an object's corners through a path in the course of so many frames."""
    for i, v in enumerate(path):
        k = o.shape_key_add(name=str(i), from_mix=False)
        k.interpolation = "KEY_LINEAR"
        k.data.foreach_set("co", v.astype(np.float32).ravel())
    keys = o.data.shape_keys
    keys.use_relative = False
    first, last = keys.key_blocks[0].frame, keys.key_blocks[-1].frame
    for frame, at in ((1, first), (frames, last)):
        keys.eval_time = at
        keys.keyframe_insert("eval_time", frame=frame)
    for c in _curves(keys.animation_data.action):
        for p in c.keyframe_points:
            p.interpolation = "LINEAR"


def _curves(act):
    """All curves of an animation, wherever this version of Blender keeps them."""
    if hasattr(act, "fcurves"):
        return list(act.fcurves)
    return [c for layer in act.layers for strip in layer.strips for bag in strip.channelbags for c in bag.fcurves]


def _fall(job):
    import bpy

    import field as F

    bpy.ops.wm.read_factory_settings(use_empty=True)
    how = json.loads(str(job["how"]))
    path, body, pins, frames = job["path"], job["body"], job["pins"], how["frames"]
    scene = bpy.context.scene
    # The arms come down in the first half, and then it hangs until it is quiet.
    moving = frames // 2
    scene.frame_start, scene.frame_end = 1, frames
    scene.render.fps = 24
    scene.gravity = (0, -9.81 * how["gravity"], 0)
    b = F.to_blender(body[0], job["tris"], "body")
    c = b.modifiers.new("solid", "COLLISION")
    c.settings.thickness_outer = how["gap"]
    c.settings.thickness_inner = 0.02
    c.settings.cloth_friction = how["rub"]
    o = F.to_blender(path[0], job["q"], "cloth")
    g = o.vertex_groups.new(name="pin")
    level = np.clip((pins * 20).round().astype(int), 0, 20)
    for k in range(1, 21):
        i = np.flatnonzero(level == k)
        if len(i):
            g.add(i.tolist(), k / 20, "REPLACE")
    m = o.modifiers.new("cloth", "CLOTH")
    s = m.settings
    s.quality = how["quality"]
    s.mass = how["mass"]
    s.tension_stiffness = s.compression_stiffness = how["stiff"]
    s.shear_stiffness = how["stiff"] * 0.4
    s.bending_stiffness = how["bend"]
    s.tension_damping = s.compression_damping = s.shear_damping = how["damp"]
    s.bending_damping = 0.5
    s.air_damping = 1.0
    s.vertex_group_mass = "pin"
    s.pin_stiffness = 1.0
    s.shrink_min = -how["grow"]
    k = m.collision_settings
    k.collision_quality = 3
    k.distance_min = how["gap"]
    k.use_self_collision = how["itself"]
    k.self_distance_min = how["gap"]
    k.self_friction = 5
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    # Only shape keys may move things: whoever writes into the mesh itself stops the solver.
    _keys(b, body, moving)
    _keys(o, path, moving)
    for n in range(1, frames + 1):
        scene.frame_set(n)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    out = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", out)
    e.to_mesh_clear()
    return out.reshape(-1, 3)


if __name__ == "__main__" and "--" in sys.argv:
    sys.path.insert(0, HERE)
    src, dst = sys.argv[sys.argv.index("--") + 1 :]
    with np.load(src) as f:
        done = _fall({k: f[k] for k in f.files})
    np.savez(dst, v=done)
