"""Procedurally build the spike trap's parts and export them as one .glb.

One scene, one GLB (public/models/hazards/spikes.glb) with the node contract in
src/render/spike-kit.ts (`SPIKE_NODES`, checked by tests/unit/spikes-glb.test.ts), each
modelled in place in a tile's local frame: centred on the origin, base on the floor
(Blender z = 0). M2 ticket 13; the sizes are the spike look preset (map ticket 07,
src/render/look/spike.ts).

  * `floor_plate`: a 1.76 m square plate, PLATE_TOP thick, with a 0.07 m wide frame
    standing 0.07 m above it round the edge. `STEEL_DARK`; render heats the frame (and
    only the frame) through the telegraph.
  * `floor_cone`: one cone, base r 0.115 on the origin, tip 1.25 m up. `STEEL_LIGHT` at
    metalness 0.35 and roughness 0.35 (0.85 read as dark blobs from above). Render draws a
    4 × 4 grid of them rising through the plate.
  * `wall_frame` (ticket 14): a slot frame on the tile's north wall face (three z = -1,
    Blender y = +1), looking south: a 0.08 m rim 1 cm proud of the face round a slot plate
    4 mm proud, both set 3 cm into the wall, sized round 6 staggered cones across
    0.35-1.0 m and kept well below the cap lip (LIP_BOTTOM), so the chamber kit's contract
    is unchanged. `STEEL_DARK`; render heats the rim (and only the rim).
  * `wall_cone`: one cone, base r 0.08 on the origin, pointing south (three +z, Blender
    -y), tip 0.95 m out. `STEEL_LIGHT` like the floor cone.

Materials are flat Principled BSDFs with palette inputs, each named after its palette
key; steel is reserved for blades and spikes. No baked atlas: the parts are small.

Blender is Z-up and export_yup maps Blender (x, y, z) to three.js (x, z, -y).

Run: pnpm assets:build (runs every build_*.py)
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402

from lib.gltf import export_glb  # noqa: E402
from lib.palette import rgba  # noqa: E402
from lib.paths import MODELS_DIR  # noqa: E402

OUT = MODELS_DIR / "hazards" / "spikes.glb"

# Mirrored in src/render/spike-kit.ts (SPIKE_PLATE_TOP, SPIKE_KIT_SIZES).
PLATE_SIZE = 1.76
PLATE_TOP = 0.04
FRAME_WIDTH = 0.07
FRAME_HEIGHT = 0.07
CONE_RADIUS = 0.115
CONE_HEIGHT = 1.25
CONE_SEGMENTS = 16

# The wall spike. Mirrored in src/render/spike-kit.ts (SPIKE_KIT_SIZES, WALL_*, wallFrameRect).
WALL_FACE = 1.0  # the face plane, half a tile from the centre
WALL_LOW = 0.35
WALL_HIGH = 1.0
WALL_CONE_RADIUS = 0.08
WALL_REACH = 0.95
WALL_STAGGER = 0.16
WALL_FRAME_PROUD = 0.01
WALL_SLOT_PROUD = 0.004
WALL_FRAME_DEPTH = 0.03
WALL_FRAME_PAD = 0.12
WALL_FRAME_RIM = 0.08


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(key: str, roughness: float, metallic: float):
    """Principled BSDF named after palette key `key`, with its base colour from palette.json."""
    mat = bpy.data.materials.new(key)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba(key)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def add_box(bm, lo, hi) -> None:
    """An axis-aligned box from Blender-space corner `lo` to `hi`, into `bm`."""
    verts = [
        bm.verts.new((hi[0] if i & 1 else lo[0], hi[1] if i & 2 else lo[1], hi[2] if i & 4 else lo[2]))
        for i in range(8)
    ]
    for face in ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)):
        bm.faces.new([verts[i] for i in face])


def make_object(name: str, bm, mat, smooth: bool = False) -> bpy.types.Object:
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_floor_plate(mat) -> None:
    bm = bmesh.new()
    o = PLATE_SIZE / 2
    i = o - FRAME_WIDTH
    top = PLATE_TOP + FRAME_HEIGHT
    add_box(bm, (-o, -o, 0), (o, o, PLATE_TOP))  # the plate
    add_box(bm, (-o, -o, PLATE_TOP), (o, -i, top))  # frame: south
    add_box(bm, (-o, i, PLATE_TOP), (o, o, top))  # north
    add_box(bm, (-o, -i, PLATE_TOP), (-i, i, top))  # west
    add_box(bm, (i, -i, PLATE_TOP), (o, i, top))  # east
    make_object("floor_plate", bm, mat)


def build_floor_cone(mat) -> None:
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=CONE_SEGMENTS,
                          radius1=CONE_RADIUS, radius2=0.0, depth=CONE_HEIGHT,
                          matrix=Matrix.Translation((0, 0, CONE_HEIGHT / 2)))
    make_object("floor_cone", bm, mat, smooth=True)


def build_wall_frame(mat) -> None:
    # Blender y runs north, so the north face is y = +WALL_FACE and "proud" is -y.
    inner_w = WALL_STAGGER + WALL_CONE_RADIUS + WALL_FRAME_PAD
    inner_lo = WALL_LOW - WALL_CONE_RADIUS - WALL_FRAME_PAD
    inner_hi = WALL_HIGH + WALL_CONE_RADIUS + WALL_FRAME_PAD
    outer_w = inner_w + WALL_FRAME_RIM
    outer_lo = inner_lo - WALL_FRAME_RIM
    outer_hi = inner_hi + WALL_FRAME_RIM
    back = WALL_FACE + WALL_FRAME_DEPTH
    rim = WALL_FACE - WALL_FRAME_PROUD
    slot = WALL_FACE - WALL_SLOT_PROUD
    bm = bmesh.new()
    add_box(bm, (-inner_w, slot, inner_lo), (inner_w, back, inner_hi))  # the slot plate
    add_box(bm, (-outer_w, rim, outer_lo), (outer_w, back, inner_lo))  # rim: bottom
    add_box(bm, (-outer_w, rim, inner_hi), (outer_w, back, outer_hi))  # top
    add_box(bm, (-outer_w, rim, inner_lo), (-inner_w, back, inner_hi))  # west
    add_box(bm, (inner_w, rim, inner_lo), (outer_w, back, inner_hi))  # east
    make_object("wall_frame", bm, mat)


def build_wall_cone(mat) -> None:
    bm = bmesh.new()
    # Along Blender z, base on the origin; then +90° about x turns +z into -y (three +z).
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=CONE_SEGMENTS,
                          radius1=WALL_CONE_RADIUS, radius2=0.0, depth=WALL_REACH,
                          matrix=Matrix.Rotation(math.radians(90), 4, "X")
                          @ Matrix.Translation((0, 0, WALL_REACH / 2)))
    make_object("wall_cone", bm, mat, smooth=True)


def build_spikes() -> None:
    reset_scene()
    steel_dark = material("STEEL_DARK", roughness=0.55, metallic=0.6)
    steel_light = material("STEEL_LIGHT", roughness=0.35, metallic=0.35)
    build_floor_plate(steel_dark)
    build_floor_cone(steel_light)
    build_wall_frame(steel_dark)
    build_wall_cone(steel_light)
    export_glb(OUT)


def main() -> None:
    build_spikes()


if __name__ == "__main__":
    main()
