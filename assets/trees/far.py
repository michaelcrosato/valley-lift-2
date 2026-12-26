"""Photographs every tree from 64 directions, for the forests in the distance: far-<kind>-colour, far-<kind>-shape."""

import os

import bpy
import kit
import numpy as np
from leaves import fill
from mathutils import Matrix

VIEWS = 8
VIEW_PX = 160


def picture(path, data):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = "Non-Color" if data else "sRGB"
    return img


def cut_out(name, out, emit):
    """Shows `emit` where the branch picture is solid, nothing elsewhere, and no card that is seen edge-on: the game leaves
    those out as well."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    end, hole, light, choose = (t.nodes.new(k) for k in ("ShaderNodeOutputMaterial", "ShaderNodeBsdfTransparent", "ShaderNodeEmission", "ShaderNodeMixShader"))
    shape = t.nodes.new("ShaderNodeTexImage")
    shape.image = picture(os.path.join(out, "sheet-shape.png"), True)
    sep = t.nodes.new("ShaderNodeSeparateColor")
    t.links.new(shape.outputs["Color"], sep.inputs[0])
    geo = t.nodes.new("ShaderNodeNewGeometry")
    across = t.nodes.new("ShaderNodeVectorMath")
    across.operation = "DOT_PRODUCT"
    t.links.new(geo.outputs["True Normal"], across.inputs[0])
    t.links.new(geo.outputs["Incoming"], across.inputs[1])
    seen = t.nodes.new("ShaderNodeMath")
    seen.operation = "ABSOLUTE"
    t.links.new(across.outputs["Value"], seen.inputs[0])
    shown = t.nodes.new("ShaderNodeMapRange")
    shown.interpolation_type = "SMOOTHSTEP"
    shown.inputs["From Min"].default_value, shown.inputs["From Max"].default_value = 0.06, 0.26
    t.links.new(seen.outputs[0], shown.inputs[0])
    much = t.nodes.new("ShaderNodeMath")
    much.operation = "MULTIPLY"
    t.links.new(sep.outputs["Blue"], much.inputs[0])
    # The bark is seen from any side. It fills the last quarter of the sheet.
    uv = t.nodes.new("ShaderNodeUVMap")
    where = t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(uv.outputs[0], where.inputs[0])
    wood = t.nodes.new("ShaderNodeMath")
    wood.operation = "GREATER_THAN"
    wood.inputs[1].default_value = 0.75
    t.links.new(where.outputs["X"], wood.inputs[0])
    either = t.nodes.new("ShaderNodeMath")
    either.operation = "MAXIMUM"
    t.links.new(shown.outputs[0], either.inputs[0])
    t.links.new(wood.outputs[0], either.inputs[1])
    t.links.new(either.outputs[0], much.inputs[1])
    solid = t.nodes.new("ShaderNodeMath")
    solid.operation = "GREATER_THAN"
    solid.inputs[1].default_value = 0.4
    t.links.new(much.outputs[0], solid.inputs[0])
    t.links.new(solid.outputs[0], choose.inputs[0])
    t.links.new(hole.outputs[0], choose.inputs[1])
    t.links.new(light.outputs[0], choose.inputs[2])
    t.links.new(choose.outputs[0], end.inputs[0])
    t.links.new(emit(t, sep), light.inputs[0])
    return m


def far_colour(out):
    def emit(t, sep):
        c = t.nodes.new("ShaderNodeTexImage")
        c.image = picture(os.path.join(out, "sheet-colour.png"), False)
        a = t.nodes.new("ShaderNodeAttribute")
        a.attribute_name = "col"
        s = t.nodes.new("ShaderNodeSeparateColor")
        t.links.new(a.outputs["Color"], s.inputs[0])
        mul = t.nodes.new("ShaderNodeVectorMath")
        mul.operation = "SCALE"
        t.links.new(c.outputs["Color"], mul.inputs[0])
        t.links.new(s.outputs["Red"], mul.inputs["Scale"])
        return mul.outputs[0]

    return cut_out("far colour", out, emit)


def far_normal(out):
    def emit(t, sep):
        """The direction the leaf faces, in the tree's own space."""
        geo = t.nodes.new("ShaderNodeNewGeometry")
        flip = t.nodes.new("ShaderNodeVectorMath")
        flip.operation = "SCALE"
        side = t.nodes.new("ShaderNodeMath")
        side.operation = "MULTIPLY_ADD"
        side.inputs[1].default_value, side.inputs[2].default_value = -2, 1
        t.links.new(geo.outputs["Backfacing"], side.inputs[0])
        t.links.new(geo.outputs["Normal"], flip.inputs[0])
        t.links.new(side.outputs[0], flip.inputs["Scale"])
        own = t.nodes.new("ShaderNodeVectorTransform")
        own.vector_type, own.convert_from, own.convert_to = "NORMAL", "WORLD", "OBJECT"
        t.links.new(flip.outputs[0], own.inputs[0])
        half = t.nodes.new("ShaderNodeVectorMath")
        half.operation = "MULTIPLY_ADD"
        half.inputs[1].default_value = half.inputs[2].default_value = (0.5, 0.5, 0.5)
        t.links.new(own.outputs[0], half.inputs[0])
        return half.outputs[0]

    return cut_out("far normal", out, emit)


def view_direction(i, j):
    """Direction from the tree to the eye for picture i, j. The 64 are spread over the half of the sky above."""
    p, q = (i + 0.5) / VIEWS * 2 - 1, (j + 0.5) / VIEWS * 2 - 1
    x, y = (p + q) / 2, (p - q) / 2
    d = np.array([x, y, 1 - abs(x) - abs(y)])
    return d / np.linalg.norm(d)


def every_view():
    return [view_direction(i, j) for j in range(VIEWS) for i in range(VIEWS)]


def across(d):
    """What is right and what is up in a picture taken from there."""
    right = np.cross([0, 0, 1.0], d)
    right /= np.linalg.norm(right)
    return right, np.cross(d, right)


def model(name, tree):
    """The tree as Blender's own mesh."""
    v, n, c, _ = tree.done
    uv, f = np.concatenate(tree.uv), np.concatenate(tree.f)
    me = kit.mesh(name, v, f, None, True).data
    layer = me.uv_layers.new(name="uv")
    # Blender counts v upward, pictures count it downward.
    loops = uv[f.ravel()].copy()
    loops[:, 1] = 1 - loops[:, 1]
    layer.data.foreach_set("uv", loops.astype(np.float32).ravel())
    a = me.color_attributes.new("col", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.concatenate([c, np.ones((len(c), 1))], 1).astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices(n)
    return me


def far(kind, tree, out):
    s = kit.reset()
    s.cycles.transparent_max_bounces = 64
    me = model(kind, tree)
    bpy.data.objects.remove(bpy.data.objects[kind])
    v = tree.done[0]
    middle = (v[:, 2].min() + v[:, 2].max()) / 2
    # As large as the tree is from any side. What reaches over the edge would float above the tree in the next picture.
    reach = max(np.abs((v - [0, 0, middle]) @ way).max() for d in every_view() for way in across(d))
    size = 2 * reach * (1 + 3 / VIEW_PX)
    for j in range(VIEWS):
        for i in range(VIEWS):
            d = view_direction(i, j)
            right, up = across(d)
            m = np.eye(4)
            m[:3, :3] = np.stack([right, up, d])
            centre = np.array([(i - VIEWS / 2 + 0.5) * size, (VIEWS / 2 - 0.5 - j) * size, 0])
            m[:3, 3] = centre - m[:3, :3] @ np.array([0, 0, middle])
            one = bpy.data.objects.new(f"{kind} {i} {j}", me)
            bpy.context.scene.collection.objects.link(one)
            one.matrix_basis = Matrix(m.tolist())
    kit.top_camera(size * VIEWS, 60)
    px = VIEWS * VIEW_PX
    c = kit.render(far_colour(out), px, px, 40)
    n = kit.render(far_normal(out), px, px, 40)
    a = np.clip(c[..., 3], 0, 1)
    safe = np.maximum(a, 1e-3)[..., None]
    colour = fill(np.clip(c[..., :3] / safe, 0, 1), a)
    nn = fill(n[..., :3] / safe * 2 - 1, a)
    # Blender's up is z and the game's is y: (x, y, z) becomes (x, z, -y).
    nn = np.dstack([nn[..., 0], nn[..., 2], -nn[..., 1]])
    nn /= np.abs(nn).sum(2)[..., None] + 1e-6
    x, z, y = nn[..., 0], nn[..., 2], nn[..., 1]
    ox = np.where(y >= 0, x, (1 - np.abs(z)) * np.where(x >= 0, 1, -1))
    oz = np.where(y >= 0, z, (1 - np.abs(x)) * np.where(z >= 0, 1, -1))
    kit.write_png(os.path.join(out, f"far-{kind}-colour.png"), kit.to_srgb(colour))
    kit.write_png(os.path.join(out, f"far-{kind}-shape.png"), np.dstack([ox * 0.5 + 0.5, oz * 0.5 + 0.5, a]))
    return {"size": round(float(size), 3), "middle": round(float(middle), 3)}
