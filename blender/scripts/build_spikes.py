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

Materials are flat Principled BSDFs with palette inputs, each named after its palette
key; steel is reserved for blades and spikes. No baked atlas: the parts are small.

Blender is Z-up and export_yup maps Blender (x, y, z) to three.js (x, z, -y).

Run: pnpm assets:build (runs every build_*.py)
"""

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


def build_spikes() -> None:
    reset_scene()
    build_floor_plate(material("STEEL_DARK", roughness=0.55, metallic=0.6))
    build_floor_cone(material("STEEL_LIGHT", roughness=0.35, metallic=0.35))
    export_glb(OUT)


def main() -> None:
    build_spikes()


if __name__ == "__main__":
    main()
