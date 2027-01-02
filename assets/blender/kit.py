"""Helpers shared by the Blender scripts: empty scenes, meshes from numpy, tiling noise, and data renders."""

import os
import struct
import sys
import tempfile
import zlib

import bpy
import numpy as np


def args():
    """What came after "--" on the command line."""
    return sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def reset(samples=16):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = False
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 0
    s.cycles.pixel_filter_type = "BLACKMAN_HARRIS"
    s.cycles.filter_width = 1.3
    s.render.film_transparent = True
    s.view_settings.view_transform = "Raw"
    s.world = bpy.data.worlds.new("none")
    return s


# ---- numbers


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def srgb(r, g, b):
    """A colour given as 0-255 sRGB, as the linear numbers renderers use."""
    c = np.array([r, g, b], dtype=np.float64) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def noise(u, v, period, seed):
    """Gradient noise that repeats every `period` cells. u and v count cells."""
    rng = np.random.default_rng(seed)
    ang = rng.random((period, period)) * 2 * np.pi
    gx, gy = np.cos(ang), np.sin(ang)
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - iu, v - iv
    su, sv = fu**3 * (fu * (fu * 6 - 15) + 10), fv**3 * (fv * (fv * 6 - 15) + 10)

    def g(du, dv):
        i, j = (iu + du) % period, (iv + dv) % period
        return gx[j, i] * (fu - du) + gy[j, i] * (fv - dv)

    return mix(mix(g(0, 0), g(1, 0), su), mix(g(0, 1), g(1, 1), su), sv) * 1.5


def fbm(u, v, period, octaves, seed, gain=0.5):
    """u and v run 0 to 1 over the tile."""
    total, amp = 0.0, 1.0
    for o in range(octaves):
        p = period * 2**o
        total = total + amp * noise(u * p, v * p, p, seed * 131 + o)
        amp *= gain
    return total


def cells(u, v, nu, nv, seed, jitter=0.9):
    """Tiling Voronoi. Returns (nearest distance, second distance, cell number, offset u, offset v)."""
    rng = np.random.default_rng(seed)
    px, py = 0.5 + (rng.random((nv, nu)) - 0.5) * jitter, 0.5 + (rng.random((nv, nu)) - 0.5) * jitter
    x, y = u * nu, v * nv
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    d1 = np.full(x.shape, 9.0)
    d2 = np.full(x.shape, 9.0)
    best = np.zeros(x.shape, dtype=int)
    ox = np.zeros(x.shape)
    oy = np.zeros(x.shape)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx, cy = (ix + dx) % nu, (iy + dy) % nv
            qx = ix + dx + px[cy, cx] - x
            qy = iy + dy + py[cy, cx] - y
            d = np.hypot(qx, qy)
            nearer = d < d1
            d2 = np.where(nearer, d1, np.minimum(d2, d))
            best = np.where(nearer, cy * nu + cx, best)
            ox = np.where(nearer, -qx, ox)
            oy = np.where(nearer, -qy, oy)
            d1 = np.where(nearer, d, d1)
    return d1, d2, best, ox, oy


# ---- meshes


def mesh(name, verts, faces, col=None, smooth_shade=False, collection=None):
    """An object from arrays: verts (n,3), faces (m,3) or (m,4), col (n,3) linear."""
    verts = np.asarray(verts, dtype=np.float32)
    faces = np.asarray(faces, dtype=np.int32)
    me = bpy.data.meshes.new(name)
    k = faces.shape[1]
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", verts.ravel())
    me.loops.add(faces.size)
    me.loops.foreach_set("vertex_index", faces.ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", np.arange(0, faces.size, k, dtype=np.int32))
    if smooth_shade:
        me.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
    me.update(calc_edges=True)
    if col is not None:
        a = me.attributes.new("col", "FLOAT_COLOR", "POINT")
        rgba = np.ones((len(verts), 4), dtype=np.float32)
        rgba[:, :3] = col
        a.data.foreach_set("color", rgba.ravel())
    ob = bpy.data.objects.new(name, me)
    (collection or bpy.context.scene.collection).objects.link(ob)
    return ob


def many(proto_v, proto_f, pos, rot, scale):
    """Copies one small mesh many times into arrays. rot is (n,3,3), scale (n,) or (n,3)."""
    n, k = len(pos), len(proto_v)
    scale = np.asarray(scale)
    s = scale[:, None, None] if scale.ndim == 1 else scale[:, None, :]
    v = np.einsum("nij,nkj->nki", rot, proto_v[None] * s) + pos[:, None, :]
    f = proto_f[None] + (np.arange(n) * k)[:, None, None]
    return v.reshape(-1, 3), f.reshape(-1, proto_f.shape[1])


def turn(yaw, pitch=None, roll=None):
    """Rotation matrices: roll about x, then pitch about y, then yaw about z."""
    n = len(yaw)
    pitch = np.zeros(n) if pitch is None else pitch
    roll = np.zeros(n) if roll is None else roll
    cy, sy, cp, sp, cr, sr = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch), np.cos(roll), np.sin(roll)
    m = np.empty((n, 3, 3))
    m[:, 0] = np.stack([cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr], 1)
    m[:, 1] = np.stack([sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr], 1)
    m[:, 2] = np.stack([-sp, cp * sr, cp * cr], 1)
    return m


# ---- renders that hold data


def material(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new("ShaderNodeOutputMaterial")
    emit = t.nodes.new("ShaderNodeEmission")
    t.links.new(emit.outputs[0], out.inputs[0])
    t.links.new(build(t), emit.inputs[0])
    return m


def show_colour(t):
    a = t.nodes.new("ShaderNodeAttribute")
    a.attribute_name = "col"
    return a.outputs["Color"]


def show_normal(t):
    """The normal, always facing the camera, squeezed into 0 to 1."""
    geo = t.nodes.new("ShaderNodeNewGeometry")
    flip = t.nodes.new("ShaderNodeMix")
    flip.data_type = "VECTOR"
    neg = t.nodes.new("ShaderNodeVectorMath")
    neg.operation = "SCALE"
    neg.inputs["Scale"].default_value = -1
    t.links.new(geo.outputs["Normal"], neg.inputs[0])
    sep = t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(geo.outputs["Normal"], sep.inputs[0])
    under = t.nodes.new("ShaderNodeMath")
    under.operation = "LESS_THAN"
    under.inputs[1].default_value = 0
    t.links.new(sep.outputs["Z"], under.inputs[0])
    t.links.new(under.outputs[0], flip.inputs[0])
    t.links.new(geo.outputs["Normal"], flip.inputs[4])
    t.links.new(neg.outputs[0], flip.inputs[5])
    half = t.nodes.new("ShaderNodeVectorMath")
    half.operation = "MULTIPLY_ADD"
    half.inputs[1].default_value = (0.5, 0.5, 0.5)
    half.inputs[2].default_value = (0.5, 0.5, 0.5)
    t.links.new(flip.outputs[1], half.inputs[0])
    return half.outputs[0]


def show_height_and_shade(distance, samples=12):
    """Height in red, how open it is to the sky in green."""

    def build(t):
        geo = t.nodes.new("ShaderNodeNewGeometry")
        sep = t.nodes.new("ShaderNodeSeparateXYZ")
        t.links.new(geo.outputs["Position"], sep.inputs[0])
        ao = t.nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples = samples
        ao.inputs["Distance"].default_value = distance
        com = t.nodes.new("ShaderNodeCombineXYZ")
        t.links.new(sep.outputs["Z"], com.inputs[0])
        t.links.new(ao.outputs["AO"], com.inputs[1])
        return com.outputs[0]

    return build


def render(mat, w, h, samples):
    """Renders with one material on everything. Returns (h,w,4) floats, first row at the top."""
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.cycles.samples = samples
    bpy.context.view_layer.material_override = mat
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_depth = "32"
    s.render.image_settings.color_mode = "RGBA"
    path = os.path.join(tempfile.mkdtemp(prefix="vl-"), "a.exr")
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return read(path)


def read(path):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1].astype(np.float64)


def write_png(path, a):
    """Writes 0 to 1 floats, (h,w,3) or (h,w,4), as an 8-bit PNG."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    rng = np.random.default_rng(1)
    # A grain of noise hides the steps between the 256 levels.
    b = np.clip(a * 255 + rng.random(a.shape) * 0.999, 0, 255.999).astype(np.uint8)
    h, w, c = b.shape
    raw = np.concatenate([np.zeros((h, 1), dtype=np.uint8), b.reshape(h, w * c)], axis=1).tobytes()

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, {3: 2, 4: 6}[c], 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(raw, 4)))
        f.write(chunk(b"IEND", b""))


def top_camera(size, height=50.0):
    """Looks straight down on a square of this size. The picture's top is +y."""
    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO"
    cam.ortho_scale = size
    cam.clip_end = height * 2
    ob = bpy.data.objects.new("cam", cam)
    ob.location = (0, 0, height)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.scene.camera = ob
    return ob
