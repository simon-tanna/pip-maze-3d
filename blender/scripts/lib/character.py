"""Shared bpy helpers for the primitive-built characters (Pip, the mummy).

A character is boxes, cylinders and blobs, each rigidly weighted to one bone (one
influence per vertex), joined into one mesh, skinned to an armature of upward-pointing
bones, and animated by keyframe dicts. Material slots are named after palette keys, so
export_glb(..., profile="skinned") can rewrite their Base Color from palette.json.

Every builder starts from reset_scene(), which also forgets the material cache.
"""

import math
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

from lib.palette import rgba

FPS = 24
BONE_LENGTH = 0.08  # every bone points up (+Z) from its pivot, so local X is world X
ROUGHNESS = 0.8

_materials: dict[str, bpy.types.Material] = {}


def reset_scene(fps: int = FPS) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = fps
    _materials.clear()


def material(name: str):
    """One material per palette key; the slot name is the colour."""
    if name not in _materials:
        mat = bpy.data.materials.new(name)
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = rgba(name)
        bsdf.inputs["Roughness"].default_value = ROUGHNESS
        _materials[name] = mat
    return _materials[name]


def about(pivot, rot) -> Matrix:
    """Rotate by Euler `rot` (radians, XYZ) about the point `pivot`."""
    p = Matrix.Translation(Vector(pivot))
    return p @ Euler(rot, "XYZ").to_matrix().to_4x4() @ p.inverted()


def rigid(name: str, bm, bone: str, colour: str, xf: Matrix | None = None):
    """Turn `bm` into an object in the `colour` slot, every vertex weighted 1 to `bone`."""
    if xf is not None:
        bmesh.ops.transform(bm, matrix=xf, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material(colour))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    group = obj.vertex_groups.new(name=bone)
    group.add(list(range(len(mesh.vertices))), 1.0, "REPLACE")  # rigid: one bone, weight 1
    return obj


def box(name, lo, hi, bone, colour, bevel=0.0, *, taper=(1.0, 1.0), rot=None, xf=None):
    """A box from Blender-space corner `lo` to `hi`, weighted to `bone`.

    `taper` scales the top face's x and y about the box's axis (a jaw wider than the
    crown, a coat flaring to the knee); `rot` turns the box about its own centre; `xf`
    is a final world transform. Bevelled boxes shade smooth, like clay.
    """
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
    for v in bm.verts:
        top = v.co.z > 0
        v.co.x = lo[0] if v.co.x < 0 else hi[0]
        v.co.y = lo[1] if v.co.y < 0 else hi[1]
        v.co.z = lo[2] if v.co.z < 0 else hi[2]
        if top:
            v.co.x = cx + (v.co.x - cx) * taper[0]
            v.co.y = cy + (v.co.y - cy) * taper[1]
    if bevel > 0:
        bmesh.ops.bevel(
            bm, geom=bm.edges[:], offset=bevel, segments=3, affect="EDGES", clamp_overlap=True
        )
        for f in bm.faces:
            f.smooth = True
    if rot is not None:
        centre = [(a + b) / 2 for a, b in zip(lo, hi)]
        bmesh.ops.transform(bm, matrix=about(centre, rot), verts=bm.verts)
    return rigid(name, bm, bone, colour, xf)


def cylinder(name, centre, z0, z1, r0, r1, bone, colour, segments=24, *, xf=None):
    """A capped (truncated) cone from radius r0 at z0 to r1 at z1, smooth-sided."""
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, segments=segments, radius1=r0, radius2=r1, depth=z1 - z0
    )
    for v in bm.verts:
        v.co.x += centre[0]
        v.co.y += centre[1]
        v.co.z += (z0 + z1) / 2
    for f in bm.faces:
        f.smooth = abs(f.normal.z) < 0.9  # sides smooth, caps flat
    return rigid(name, bm, bone, colour, xf)


def blob(name, centre, radii, bone, colour, *, xf=None):
    """A smooth ellipsoid (nose, buttons)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1.0)
    for v in bm.verts:
        v.co.x = centre[0] + v.co.x * radii[0]
        v.co.y = centre[1] + v.co.y * radii[1]
        v.co.z = centre[2] + v.co.z * radii[2]
    for f in bm.faces:
        f.smooth = True
    return rigid(name, bm, bone, colour, xf)


def mirrored(side: str, x: float) -> float:
    """`x` on the character's `side`: its left (L) is Blender +X."""
    return x if side == "L" else -x


def span(side: str, a: float, b: float) -> tuple[float, float]:
    """The x interval [a, b] on the character's `side`, ordered low to high."""
    lo, hi = sorted((mirrored(side, a), mirrored(side, b)))
    return lo, hi


def join(name: str, parts: list):
    """Join `parts` into one mesh object named `name`, with face-area weighted normals."""
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = parts[0]
    obj.name = name
    obj.data.name = name
    # Face-area weighted normals: the big faces of a bevelled box shade flat and only the
    # bevels round off (plain smooth shading smears every box face).
    mod = obj.modifiers.new("weighted", "WEIGHTED_NORMAL")
    mod.mode = "FACE_AREA"
    mod.weight = 100
    mod.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def build_armature(name: str, bones: dict, bone_length: float = BONE_LENGTH):
    """An armature from {bone: (pivot head, parent)}; every bone points up, roll 0."""
    data = bpy.data.armatures.new(name)
    arm = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, (head, parent) in bones.items():
        bone = data.edit_bones.new(bone_name)
        bone.head = head
        bone.tail = (head[0], head[1], head[2] + bone_length)
        bone.roll = 0.0
        bone.use_deform = True
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
    return arm


def skin(mesh, arm) -> None:
    mesh.parent = arm
    mod = mesh.modifiers.new("Armature", "ARMATURE")
    mod.object = arm


def rest_pose(arm) -> None:
    for pb in arm.pose.bones:
        pb.location = [0, 0, 0]
        pb.rotation_euler = [0, 0, 0]
        pb.scale = [1, 1, 1]


def action(arm, name: str, keys: dict):
    """An action from {bone: {property: {frame: value}}}, with a fake user.

    Pose values are bone-local; with upward bones, local x is world x, local y is up
    (world z) and local z is backward (world -y). Leaves the armature in its rest pose.
    """
    act = bpy.data.actions.new(name)
    act.use_fake_user = True  # zero-user actions are not saved, and the exporter can't see them
    arm.animation_data.action = act
    rest_pose(arm)
    for bone, props in keys.items():
        pb = arm.pose.bones[bone]
        for prop, frames in props.items():
            for frame, value in frames.items():
                setattr(pb, prop, value)
                pb.keyframe_insert(data_path=prop, frame=frame)
    rest_pose(arm)
    return act


def _frame(a, b, up=[1.0, 0.0, 0.0]) -> Matrix:
    """A transform taking local +Z to the direction a -> b (local X kept as near `up` as it
    can be), with the origin at `a`."""
    a, b = Vector(a), Vector(b)
    z = (b - a).normalized()
    x = Vector(up) - Vector(up).dot(z) * z
    if x.length < 1e-6:
        x = Vector([0.0, 1.0, 0.0]) - z.y * z
    x.normalize()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = a
    return m


def tube(name, a, b, r0, r1, bone, colour, segments=16, *, tilt=0.0):
    """A capped, tapered tube from point `a` (radius r0) to point `b` (radius r1).

    `tilt` (radians) tips the tube's cross-section about its local X: a wrap that spirals
    instead of ringing the limb square.
    """
    length = (Vector(b) - Vector(a)).length
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=r0, radius2=r1, depth=length)
    for v in bm.verts:
        v.co.z += length / 2
    for f in bm.faces:
        f.smooth = abs(f.normal.z) < 0.9
    xf = _frame(a, b)
    if tilt:
        xf = xf @ about((0.0, 0.0, length / 2), (tilt, 0.0, 0.0))
    return rigid(name, bm, bone, colour, xf)


def bar(name, a, b, width, thick, bone, colour, *, up=[1.0, 0.0, 0.0]):
    """A flat plank from `a` to `b`, `width` along `up` (a loose bandage strip)."""
    length = (Vector(b) - Vector(a)).length
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= width
        v.co.y *= thick
        v.co.z = (v.co.z + 0.5) * length
    return rigid(name, bm, bone, colour, _frame(a, b, up))


def lathe(name, centre, profile, scale, bone, colour, segments=24, *, xf=None):
    """A smooth solid of revolution about the vertical through `centre` (x, y).

    `profile` is [(z, r)] from bottom to top; each ring is r * scale (x, y), so a lathe can
    be oval (a ribcage deeper than it is wide). Both ends are capped flat.
    """
    bm = bmesh.new()
    rings = []
    for z, r in profile:
        ring = []
        for i in range(segments):
            t = 2 * math.pi * i / segments
            ring.append(bm.verts.new((centre[0] + r * scale[0] * math.cos(t), centre[1] + r * scale[1] * math.sin(t), z)))
        rings.append(ring)
    for lo, hi in zip(rings, rings[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            bm.faces.new((lo[i], lo[j], hi[j], hi[i])).smooth = True
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bm.normal_update()
    return rigid(name, bm, bone, colour, xf)


def two_bone(shoulder, wrist, upper: float, lower: float, pole) -> Vector:
    """The elbow (or knee) of a two-bone chain from `shoulder` to `wrist`, bent towards
    `pole`. The wrist must be within reach (upper + lower)."""
    s, w = Vector(shoulder), Vector(wrist)
    d = (w - s).length
    if d >= upper + lower:
        raise ValueError(f"two_bone: {d:.3f} m is out of reach of {upper + lower:.3f} m")
    u = (w - s).normalized()
    along = (upper**2 - lower**2 + d**2) / (2 * d)
    h = math.sqrt(max(upper**2 - along**2, 0.0))
    p = Vector(pole) - Vector(pole).dot(u) * u
    return s + along * u + h * p.normalized()


# --- greyscale normal detail (a fidelity pass) -----------------------------------------

DETAIL_MARGIN_PX = 4
_detail_cache: dict[tuple, np.ndarray] = {}


def _select_only(obj) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def _unwrap(mesh, px: int) -> None:
    """One UV atlas over the whole mesh: smart islands at an even texel density, packed to
    fill the square with a DETAIL_MARGIN_PX margin."""
    if "UVMap" not in mesh.data.uv_layers:
        mesh.data.uv_layers.new(name="UVMap")
    _select_only(mesh)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0.0, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(
        rotate=True,
        rotate_method="CARDINAL",
        scale=True,
        margin_method="FRACTION",
        margin=DETAIL_MARGIN_PX / px,
        shape_method="AABB",
    )
    bpy.ops.object.mode_set(mode="OBJECT")


def _bake_heights(mesh, arm, heights: dict, img) -> None:
    """Bake the bump of every material in `heights` into `img` as tangent-space normals,
    in the rest pose. Other slots bake flat. The procedural nodes are removed afterwards."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.seed = 0
    scene.cycles.use_animated_seed = False
    scene.cycles.samples = 4
    flat = np.tile(np.array([0.5, 0.5, 1.0, 1.0], dtype=np.float32), img.size[0] * img.size[1])
    img.pixels.foreach_set(flat)  # outside the islands the map is flat
    added = []
    for slot in mesh.material_slots:
        mat = slot.material
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        before = set(nodes)
        if mat.name in heights:
            coord = nodes.new("ShaderNodeTexCoord")
            normal = heights[mat.name](nodes, links, coord.outputs["Object"])
            links.new(normal, nodes["Principled BSDF"].inputs["Normal"])
        target = nodes.new("ShaderNodeTexImage")
        target.image = img
        nodes.active = target
        added.append((mat, [n for n in nodes if n not in before]))
    pose = arm.data.pose_position
    arm.data.pose_position = "REST"
    _select_only(mesh)
    bpy.ops.object.bake(
        type="NORMAL",
        normal_space="TANGENT",
        margin=DETAIL_MARGIN_PX,
        margin_type="EXTEND",
        use_clear=False,
    )
    arm.data.pose_position = pose
    for mat, made in added:
        for n in made:
            mat.node_tree.nodes.remove(n)


def normal_detail(mesh, arm, heights: dict, name: str, px: int):
    """Greyscale normal detail, a character's fidelity pass (art direction: detail goes in
    the normal, never in painted colour).

    UV-unwraps `mesh`, bakes the procedural bump of each material in `heights`
    ({palette key: fn(nodes, links, object_coord) -> a Bump node's Normal socket}) into
    one tangent-space map `<name>` of `px`² (Cycles, CPU, fixed seed), and wires the map into those
    materials' Normal input. Slot colours are untouched, so export_glb still rewrites Base
    Color from the palette. The bake runs once per process; later builds of the same
    character (assets:test builds it once per contract case) reuse its pixels, since the
    mesh and its UVs come out the same.
    """
    _unwrap(mesh, px)
    img = bpy.data.images.new(name, px, px, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    key = (name, px, tuple(sorted(heights)))
    if key not in _detail_cache:
        _bake_heights(mesh, arm, heights, img)
        pixels = np.empty(px * px * 4, dtype=np.float32)
        img.pixels.foreach_get(pixels)
        _detail_cache[key] = pixels
    img.pixels.foreach_set(_detail_cache[key])
    with tempfile.TemporaryDirectory() as tmp:
        img.filepath_raw = str(Path(tmp) / f"{name}.png")
        img.file_format = "PNG"
        img.save()
        img.pack()  # the GLB embeds it; the temp dir goes away
    for mat_name in heights:
        mat = bpy.data.materials[mat_name]
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.interpolation = "Linear"
        nmap = nodes.new("ShaderNodeNormalMap")
        nmap.uv_map = "UVMap"
        links.new(tex.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], nodes["Principled BSDF"].inputs["Normal"])
    return img
