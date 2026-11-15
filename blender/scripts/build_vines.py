"""Procedurally build the liana spans and wall curtains and export them as one .glb.

One scene, one GLB (public/models/vines.glb) with the nodes of the contract in
src/render/vines.ts (checked by tests/unit/vines-glb.test.ts): `vine_span_<i>_bark`,
`_leaf` and `_drip` for each span variant, and `vine_curtain_<i>_leaf` and `_drip` for
each curtain variant. Ticket 19 (not in v2): lianas sagging across corridors, and
curtains of tendrils down south faces, after the human's reference sheet. Purely visual.
Each node is one mesh with one flat Principled material whose colour comes from the
palette: bark BARK, leaves and outer tendrils MOSS_LIGHT, drips and inner tendrils MOSS.
No lights, no textures. Shapes are chunky so they read from the chase camera (~16 m up).

Frames (three.js, after export_yup maps Blender (x, y, z) to three (x, z, -y)); the
builder works in three terms through `at(x, up, south)`:
  * span: origin at the corridor centre at cap height, the gap from x = -1 to +1. 2-3
    braided bark tubes sag along a curve whose lowest point is SPAN_SAGS[i] below the cap,
    then splay into roots that lie on both caps out to SPAN_ANCHOR_REACH. Inside the gap
    nothing goes below SPAN_MIN_Y (1.6 m above the floor); on the caps everything rests
    on the cap top; everything stays within SPAN_HALF_DEPTH of the corridor's axis.
  * curtain: ticket 18's vine frame. Origin at the top of a south face's edge; tendrils
    hang down at most CURTAIN_LENGTH, CURTAIN_WIDTH wide, between z = 0 and CURTAIN_REACH,
    and in front of the cap lip (LIP_REACH) beside it.

Builds are deterministic: the irregular shapes come from a seeded `random.Random`.

Run: ./blender/blender.sh --background --factory-startup --python-exit-code 1 \
       --python blender/scripts/build_vines.py
"""

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

from lib.gltf import export_glb  # noqa: E402
from lib.palette import rgba  # noqa: E402
from lib.paths import MODELS_DIR  # noqa: E402

OUT = MODELS_DIR / "vines.glb"

SPAN_VARIANTS = 4  # mirrored in src/core/decor.ts, as is CURTAIN_VARIANTS
CURTAIN_VARIANTS = 4
SPAN_GAP_HALF = 1.0  # mirrored in src/render/vines.ts, as are the other SPAN_* and CURTAIN_*
SPAN_ANCHOR_REACH = 1.3
SPAN_MIN_Y = -0.6
SPAN_HALF_DEPTH = 0.35
CURTAIN_LENGTH = 1.8
CURTAIN_WIDTH = 1.1
CURTAIN_REACH = 0.16
LIP_DEPTH = 0.14  # the cap lip's depth below the cap (WALL_HEIGHT - LIP_BOTTOM)
LIP_CLEAR = 0.052  # past the lip's LIP_REACH (5 cm)

SPAN_SAGS = [0.34, 0.56, 0.43, 0.5]  # the bark's lowest point below the cap, by variant
SPAN_STRANDS = [3, 2, 3, 3]
BRAID = 0.07  # how far each strand winds off the braid's centre
SMOOTH_ANGLE = math.radians(50)

# Geometry budget (tests/unit/vines-glb.test.ts): at most 2,500 triangles per span variant
# and per curtain variant, all parts summed. Tendrils are ringed about every TENDRIL_STEP,
# thin tubes get few sides (`thin_sides`), and a span's bark strand has BARK_RINGS rings of
# BARK_SIDES.
TENDRIL_STEP = 0.1
BARK_RINGS = 32
BARK_SIDES = 6
SPAN_LEAF_STATIONS = 4
CURTAIN_LEAF_STATIONS = 3


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name: str, colour: str, roughness: float):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba(colour)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def canonical(bm):
    """The same triangles in a fixed order: verts by position, faces by their verts, each
    face's loop starting at its lowest vert (winding kept). Frees `bm`."""
    def key(co):
        return tuple(round(c, 5) for c in co)

    order = sorted(bm.verts, key=lambda v: key(v.co))
    index = {v: i for i, v in enumerate(order)}
    faces = []
    for f in bm.faces:
        ids = [index[v] for v in f.verts]
        start = ids.index(min(ids))
        faces.append(ids[start:] + ids[:start])
    faces.sort()
    out = bmesh.new()
    verts = [out.verts.new(v.co) for v in order]
    for ids in faces:
        out.faces.new([verts[i] for i in ids])
    bm.free()
    return out


def new_object(name: str, bm, mat):
    mesh = bpy.data.meshes.new(name)
    # Triangulate, then sort verts and faces by position: some bmesh ops order their output
    # by pointer, which varies run to run, and the GLB must rebuild byte-identically.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="FIXED", ngon_method="EAR_CLIP")
    bm = canonical(bm)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth_by_angle(angle=SMOOTH_ANGLE)
    return obj


def at(x: float, up: float, south: float) -> Vector:
    """A Blender point from three-frame terms: x, up (three y) and south (three z)."""
    return Vector((x, -south, up))


def smooth(t: float) -> float:
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def tube(bm, path, radii, segments: int) -> None:
    """A closed tube along `path` (Blender points) with a radius per point, capped at both
    ends, its rings carried along by parallel transport so they don't twist."""
    angles = [math.tau * i / segments for i in range(segments)]
    normal = None
    rings = []
    for k, p in enumerate(path):
        t = (path[min(k + 1, len(path) - 1)] - path[max(k - 1, 0)]).normalized()
        if normal is None:
            normal = t.cross(Vector((0, 0, 1)))
            if normal.length < 1e-3:
                normal = t.cross(Vector((1, 0, 0)))
        normal = (normal - t * normal.dot(t)).normalized()
        binormal = t.cross(normal)
        r = radii[k]
        rings.append([bm.verts.new(p + r * (math.cos(a) * normal + math.sin(a) * binormal))
                      for a in angles])
    for ra, rb in zip(rings, rings[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))  # outward: around × along
    start, end = bm.verts.new(path[0]), bm.verts.new(path[-1])
    for i in range(segments):
        j = (i + 1) % segments
        bm.faces.new((start, rings[0][j], rings[0][i]))
        bm.faces.new((end, rings[-1][i], rings[-1][j]))


def thin_sides(radius: float) -> int:
    """Sides for a tube under 2 cm: 3 below 1.8 cm, else 4."""
    return 3 if radius < 0.018 else 4


def leaf(bm, base, along, up, length: float, width: float, droop: float, fold: float,
         fits, stations: int = SPAN_LEAF_STATIONS) -> None:
    """A broad leaf from `base`: a blade `length` long along `along`, `width` across, its
    face towards `up`, the tip drooping `droop` (a share of the length) and its edges
    folded `fold` below the midrib so it reads as a ridge, with `stations` rows of verts
    between base and tip. Shrunk until every point `fits`; skipped if it never does."""
    along = along.normalized()
    up = (up - along * up.dot(along)).normalized()
    side = along.cross(up)  # side × along = up: the faces below wind towards `up`
    for scale in [1.0, 0.85, 0.7, 0.55]:
        size, w = length * scale, width * scale
        rows_at = []
        for k in range(1, stations + 1):
            u = k / (stations + 1)
            c = base + along * size * u - up * droop * size * u * u
            half = w / 2 * math.sin(math.pi * u ** 0.8)
            rows_at.append((c - side * half - up * fold * half, c,
                            c + side * half - up * fold * half))
        tip = base + along * size - up * droop * size
        if all(fits(co) for co in (base, tip, *(p for s in rows_at for p in s))):
            break
    else:
        return
    b, t = bm.verts.new(base), bm.verts.new(tip)
    rows = [[bm.verts.new(co) for co in s] for s in rows_at]
    bm.faces.new((b, rows[0][1], rows[0][0]))
    bm.faces.new((b, rows[0][2], rows[0][1]))
    for (l0, m0, r0), (l1, m1, r1) in zip(rows, rows[1:]):
        bm.faces.new((l0, m0, m1, l1))
        bm.faces.new((m0, r0, r1, m1))
    bm.faces.new((rows[-1][0], rows[-1][1], t))
    bm.faces.new((rows[-1][1], rows[-1][2], t))


def drip(bm, top, length: float, radius: float, rng: random.Random) -> None:
    """A moss drip: a short tapered tuft hanging from `top` (a Blender point)."""
    steps = 3
    lean = Vector((rng.uniform(-0.02, 0.02), 0, 0))
    path = [top + lean * (k / steps) - Vector((0, 0, length * k / steps)) for k in range(steps + 1)]
    radii = [radius * (1 - 0.85 * k / steps) for k in range(steps + 1)]
    tube(bm, path, radii, thin_sides(radius))


# ---- spans -------------------------------------------------------------------------


def sag_shape(x: float, low_x: float) -> float:
    """1 at `low_x`, falling to 0 with zero slope at the gap's edges; 0 on the caps."""
    if abs(x) >= SPAN_GAP_HALF:
        return 0.0
    half = SPAN_GAP_HALF + low_x if x < low_x else SPAN_GAP_HALF - low_x
    u = (x - low_x) / half
    return (1 - u * u) ** 2


class Span:
    """One span variant's braid: where each bark strand runs, as functions of x."""

    def __init__(self, variant: int, rng: random.Random):
        self.strands = SPAN_STRANDS[variant]
        self.low_x = rng.uniform(-0.25, 0.25)
        self.turns = rng.uniform(0.9, 1.4)  # braid turns across the gap
        self.phase = rng.uniform(0, math.tau)
        self.radii = [0.058 - 0.008 * s + rng.uniform(-0.004, 0.004) for s in range(self.strands)]
        spread = [-1.0, 1.0, 0.15][: self.strands]
        self.splay = [0.16 * d + rng.uniform(-0.03, 0.03) for d in spread]
        self.ends = [(rng.uniform(1.16, 1.26), rng.uniform(1.16, 1.26)) for _ in range(self.strands)]
        # Fit the braid's centre sag so the bark's lowest point lands on SPAN_SAGS[variant].
        target = SPAN_SAGS[variant]
        self.sag = target - BRAID - max(self.radii)
        for _ in range(3):
            self.sag += target + self.lowest()

    def braid_weight(self, x: float) -> float:
        """1 across the gap, easing to 0 by its edges, where the strands lie flat."""
        return 1 - smooth((abs(x) - 0.75) / (SPAN_GAP_HALF - 0.75))

    def centre(self, x: float, rest: float) -> float:
        return rest - (self.sag + rest) * sag_shape(x, self.low_x)

    def strand(self, s: int, x: float):
        """Strand `s` at x: its (up, south) and radius."""
        end = self.ends[s][0 if x < 0 else 1]
        # Full thickness across the gap, tapering along the cap to a root tip lying on it.
        r = self.radii[s] * (1 - 0.75 * smooth((abs(x) - SPAN_GAP_HALF) / (end - SPAN_GAP_HALF)))
        theta = self.phase + math.pi * self.turns * x + math.tau * s / self.strands
        w = self.braid_weight(x)
        up = self.centre(x, r + 0.005) + BRAID * w * math.sin(theta)
        south = BRAID * w * math.cos(theta) + self.splay[s] * (1 - w)
        return up, south, r

    def lowest(self) -> float:
        return min(self.strand(s, x / 100)[0] - self.strand(s, x / 100)[2]
                   for s in range(self.strands) for x in range(-99, 100))

    def top(self, x: float) -> float:
        return max(self.strand(s, x)[0] + self.strand(s, x)[2] for s in range(self.strands))

    def bottom(self, x: float):
        """The lowest strand's underside at x: (up, south)."""
        s = min(range(self.strands), key=lambda s: self.strand(s, x)[0] - self.strand(s, x)[2])
        up, south, r = self.strand(s, x)
        return up - r, south


def span_fits(co) -> bool:
    x, south, up = co.x, -co.y, co.z
    if abs(x) > SPAN_ANCHOR_REACH - 0.02 or abs(south) > SPAN_HALF_DEPTH - 0.02:
        return False
    return up >= SPAN_MIN_Y + 0.02 if abs(x) < SPAN_GAP_HALF else up >= 0.0


def keep_clear(bm) -> None:
    """The span frame's limits as a last guard: on the caps nothing sinks into the stone,
    and in the gap nothing hangs below SPAN_MIN_Y."""
    for v in bm.verts:
        floor = 0.004 if abs(v.co.x) >= SPAN_GAP_HALF else SPAN_MIN_Y + 0.005
        v.co.z = max(v.co.z, floor)


def span_bark(span: Span, rng: random.Random):
    bm = bmesh.new()
    for s in range(span.strands):
        left, right = span.ends[s]
        xs = [-left + (left + right) * k / (BARK_RINGS - 1) for k in range(BARK_RINGS)]
        path, radii = [], []
        for x in xs:
            up, south, r = span.strand(s, x)
            path.append(at(x, up, south))
            radii.append(r)
        tube(bm, path, radii, BARK_SIDES)
    for side in (-1, 1):  # a root forking off along each cap
        s = rng.randrange(span.strands)
        up, south, r = span.strand(s, side * 1.02)
        fork = rng.choice((-1, 1)) * rng.uniform(0.08, 0.13)
        reach = rng.uniform(1.18, 1.27)
        path, radii = [], []
        for k in range(5):
            t = k / 4
            x = side * (1.02 + (reach - 1.02) * t)
            rr = 0.7 * r * (1 - 0.8 * t)
            path.append(at(x, rr + 0.004, south + fork * smooth(t * 1.3)))
            radii.append(rr)
        tube(bm, path, radii, 6)
    return bm


def u_loop(span: Span, x1: float, x2: float, depth: float, south: float):
    """A tendril path hanging from the braid at x1 and x2 in a U below it."""
    steps = max(5, round(abs(x2 - x1) / TENDRIL_STEP))
    y1, y2 = span.bottom(x1)[0] + 0.02, span.bottom(x2)[0] + 0.02
    floor = SPAN_MIN_Y + 0.03
    while depth > 0.03:
        ys = [y1 + (y2 - y1) * k / steps - depth * math.sin(math.pi * k / steps)
              for k in range(steps + 1)]
        if min(ys) >= floor:
            break
        depth *= 0.85
    ys = [max(y1 + (y2 - y1) * k / steps - depth * math.sin(math.pi * k / steps), floor)
          for k in range(steps + 1)]
    return [at(x1 + (x2 - x1) * k / steps, ys[k], south) for k in range(steps + 1)]


def span_leaf(span: Span, rng: random.Random):
    bm = bmesh.new()
    clusters = [rng.choice((-1, 1)) * rng.uniform(0.72, 0.92),
                span.low_x + rng.uniform(-0.35, 0.35)]
    if rng.random() < 0.6:
        clusters.append(-clusters[0] * rng.uniform(0.75, 1.0))
    for cx in clusters:
        base_up = span.top(cx) - 0.02
        count = rng.randint(3, 5)
        yaw0 = rng.uniform(0, math.tau)
        for n in range(count):
            yaw = yaw0 + math.tau * n / count + rng.uniform(-0.3, 0.3)
            along = at(math.cos(yaw), rng.uniform(0.1, 0.35), math.sin(yaw) * 0.7)
            base = at(cx, base_up, rng.uniform(-0.03, 0.03))
            leaf(bm, base, along, at(0, 1, 0),
                 rng.uniform(0.26, 0.34), rng.uniform(0.13, 0.17), rng.uniform(0.3, 0.6),
                 0.25, span_fits)
    for n in range(3):  # the outer tendril loops, two in front and one behind
        x1 = rng.uniform(-0.92, 0.3)
        x2 = min(x1 + rng.uniform(0.45, 0.9), 0.92)
        south = (-1 if n == 1 else 1) * rng.uniform(0.1, 0.16)
        path = u_loop(span, x1, x2, rng.uniform(0.22, 0.38), south)
        tube(bm, path, [0.02] * len(path), thin_sides(0.02))
        for t in [0.3, 0.7]:  # small leaves along the loop
            p = path[round(t * (len(path) - 1))]
            leaf(bm, p, at(rng.uniform(-1, 1), 0.4, south * 4), at(0, 1, 0), 0.12, 0.07, 0.3, 0.2, span_fits)
    return bm


def span_drip(span: Span, rng: random.Random):
    bm = bmesh.new()
    for _ in range(rng.randint(6, 9)):  # moss dripping off the braid's underside
        x = rng.uniform(-0.85, 0.85)
        up, south = span.bottom(x)
        length = min(rng.uniform(0.12, 0.22), up + 0.01 - SPAN_MIN_Y - 0.03)
        if length < 0.04:
            continue
        for _ in range(rng.randint(1, 2)):
            top = at(x + rng.uniform(-0.03, 0.03), up + 0.02, south + rng.uniform(-0.02, 0.02))
            drip(bm, top, length * rng.uniform(0.7, 1.0), rng.uniform(0.024, 0.032), rng)
    # An inner tendril spiralling round the braid.
    turns, phase = rng.uniform(2.0, 3.0), rng.uniform(0, math.tau)
    reach = BRAID + 0.06
    rings = 31  # about TENDRIL_STEP along the spiral
    path = []
    for k in range(rings):
        x = -0.92 + 1.84 * k / (rings - 1)
        mid = span.centre(x, max(span.radii) + 0.005)
        theta = phase + math.pi * turns * x
        w = span.braid_weight(x)
        path.append(at(x, mid + reach * w * math.sin(theta) + (1 - w) * 0.03,
                       reach * w * math.cos(theta)))
    tube(bm, path, [0.012] * len(path), thin_sides(0.012))
    for _ in range(rng.randint(1, 2)):  # and small inner loops close under it
        x1 = rng.uniform(-0.7, 0.4)
        path = u_loop(span, x1, x1 + rng.uniform(0.25, 0.4), rng.uniform(0.08, 0.14),
                      rng.uniform(-0.03, 0.03))
        tube(bm, path, [0.012] * len(path), thin_sides(0.012))
    return bm


def build_span(variant: int, mats, rng: random.Random) -> None:
    span = Span(variant, rng)
    for part, bm in (("bark", span_bark(span, rng)), ("leaf", span_leaf(span, rng)),
                     ("drip", span_drip(span, rng))):
        keep_clear(bm)
        obj = new_object(f"vine_span_{variant}_{part}", bm, mats[part])
        obj.location.x = 3 * variant
    print(f"build_vines: span {variant}: {span.strands} strands, "
          f"lowest bark {span.lowest():.3f} m (target -{SPAN_SAGS[variant]})")


# ---- curtains ----------------------------------------------------------------------


def curtain_fits(co) -> bool:
    x, south, up = co.x, -co.y, co.z
    if abs(x) > CURTAIN_WIDTH / 2 - 0.015 or not 0.0 <= south <= CURTAIN_REACH - 0.005:
        return False
    if up > 0.04 or up < -CURTAIN_LENGTH + 0.01:
        return False
    return up < -LIP_DEPTH - 0.03 or south >= LIP_CLEAR


def strand_path(x0: float, length: float, south: float, bow: float, sway: float,
                rng: random.Random):
    """A tendril from just over the cap edge straight down the face, swaying in x and
    bowing south a little."""
    steps = max(4, round(length / TENDRIL_STEP))
    phase = rng.uniform(0, math.tau)
    return [at(x0 + sway * math.sin(phase + 4.5 * k / steps),
               0.025 - (length + 0.025) * k / steps,
               south + bow * math.sin(math.pi * k / steps))
            for k in range(steps + 1)]


def curtain_leaf(variant: int, rng: random.Random):
    bm = bmesh.new()
    count = [6, 8, 5, 7][variant]  # tendrils
    longest = rng.randrange(1, count - 1)
    for s in range(count):
        x0 = -0.3 + 0.6 * s / (count - 1) + rng.uniform(-0.03, 0.03)
        length = rng.uniform(1.6, 1.74) if s == longest else rng.uniform(0.8, 1.6)
        path = strand_path(x0, length, 0.08, 0.03, 0.04, rng)
        radii = [0.016 * (1 - 0.6 * k / (len(path) - 1)) for k in range(len(path))]
        tube(bm, path, radii, thin_sides(radii[0]))
        for k in range(1, len(path) - 1):  # a leaf about every 10 cm, alternating sides
            p = path[k]
            if p.z > -0.12:
                continue
            side = 1 if (k + s) % 2 else -1
            leaf(bm, p, at(side * 0.8, -0.6, 0.12), at(0, 0, 1),
                 rng.uniform(0.12, 0.17), rng.uniform(0.07, 0.09), 0.2, 0.15, curtain_fits,
                 CURTAIN_LEAF_STATIONS)
    return bm


def curtain_drip(rng: random.Random):
    bm = bmesh.new()
    # A garland along the cap edge that the tendrils hang from.
    half = CURTAIN_WIDTH / 2 - 0.08
    dip = rng.uniform(0.03, 0.06)
    rings = 11
    path = [at(-half + 2 * half * k / (rings - 1),
               -0.02 - dip * math.sin(math.pi * k / (rings - 1)), 0.09)
            for k in range(rings)]
    tube(bm, path, [0.02] * len(path), thin_sides(0.02))
    for k in range(1, rings - 1, 2):
        p = path[k] + Vector((rng.uniform(-0.03, 0.03), 0, 0))
        drip(bm, p - Vector((0, 0, 0.015)), rng.uniform(0.08, 0.14), 0.018, rng)
    # Darker inner strands between and just behind the tendrils, with drips.
    for _ in range(rng.randint(2, 3)):
        x0 = rng.uniform(-0.32, 0.32)
        path = strand_path(x0, rng.uniform(0.8, 1.4), 0.065, 0.015, 0.03, rng)
        tube(bm, path, [0.012] * len(path), thin_sides(0.012))
        for k in range(2, len(path) - 1, rng.randint(3, 4)):
            drip(bm, path[k], rng.uniform(0.06, 0.1), 0.016, rng)
    return bm


def build_curtain(variant: int, mats, rng: random.Random) -> None:
    for part, bm in (("leaf", curtain_leaf(variant, rng)), ("drip", curtain_drip(rng))):
        obj = new_object(f"vine_curtain_{variant}_{part}", bm, mats[part])
        obj.location.x, obj.location.y = 3 * variant, 3


def build_vines() -> None:
    reset_scene()
    rng = random.Random(19)
    mats = {"bark": material("vine_bark", "BARK", 0.9),
            "leaf": material("vine_leaf", "MOSS_LIGHT", 0.8),
            "drip": material("vine_drip", "MOSS", 0.85)}
    for variant in range(SPAN_VARIANTS):
        build_span(variant, mats, rng)
    for variant in range(CURTAIN_VARIANTS):
        build_curtain(variant, mats, rng)
    export_glb(OUT)


if __name__ == "__main__":
    build_vines()
