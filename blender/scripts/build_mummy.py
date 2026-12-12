"""Build the mummy (v1) from primitives and export it skinned.

The shape is map ticket 04 (amended) and the mummy look prototype's preset (map ticket 10):
  * faces Blender -Y (three +Z, south), origin between the feet at Z = 0, 2.1 m tall; a
    lean figure 0.38 m across the chest, the spine hunched 18 deg forward (6 at the waist,
    12 at the upper back) and the head lifted 23 deg, so the eyes face the 65 deg camera;
  * the arms reach forward, elbows bent out and down, the claw tips 0.54 m ahead of the
    centre; the whole body fits 0.8 m across (BODY_CAPSULE, r 0.4);
  * a lathed torso (narrow waist, wide ribcage, 2 dark rib bands), a long oval skull with
    a brow ridge, INK sockets and CURSE eyes over a CURSE_DARK ring, a jaw hanging open
    0.09 m over an INK mouth, clawed hands (four fingers curled 37 deg, BONE claws);
  * 5 spiral wraps (0.075 m, 16 deg tilt) per limb segment, alternating LINEN and
    LINEN_DARK, and one loose strip off the hip, 0.86 m and curling at the tip;
  * 17 snake_case bones (BONES), every part rigidly weighted to one bone;
  * clips idle, walk, chase, alert (exactly 350 ms) and search (1.2 s), at 60 fps so the
    alert lands on a whole frame; slots LINEN, LINEN_DARK, CURSE, CURSE_DARK, INK, BONE.

The 17 bones have no strip bone, so the loose strip rides the hips: the clips swing it
with the hips' roll and yaw, not the prototype's independent 45 deg swing.

Look-dev renders: pnpm assets:render mummy (the pair shot puts it a tile north of Pip).
Run: pnpm assets:build (every builder) -> public/models/characters/mummy.glb
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

from lib.character import (  # noqa: E402
    about,
    action,
    bar,
    blob,
    box,
    build_armature,
    join,
    lathe,
    mirrored,
    normal_detail,
    reset_scene,
    skin,
    tube,
    two_bone,
)
from lib.bake import bump, noise, threshold  # noqa: E402
from lib.gltf import export_glb  # noqa: E402
from lib.paths import MODELS_DIR  # noqa: E402

OUT = MODELS_DIR / "characters" / "mummy.glb"
CLIPS = ("idle", "walk", "chase", "alert", "search")
FPS = 60  # alert is 350 ms: 21 frames at 60 fps (8.4 at 24)

# Proportions: fractions of the build height (the prototype's), then the preset.
H = 2.01  # build height; the hunch and the lifted head bring the figure to about 2.1 m
ANKLE_Z = 0.06 * H
KNEE_Z = ANKLE_Z + 0.235 * H
HIP_Z = KNEE_Z + 0.245 * H
WAIST_Z = HIP_Z + 0.10
CHEST_Z = HIP_Z + 0.32
NECK_Z = HIP_Z + 0.31 * H  # top of the torso, the head's pivot
NECK = 0.05 * H
SKULL_RZ = 0.075 * H
SKULL = [0.72 * SKULL_RZ, 0.86 * SKULL_RZ, SKULL_RZ]
UPPER_ARM, FOREARM, HAND = 0.17 * H, 0.15 * H, 0.055 * H
LEG_X = 0.10
LEG_R = 0.05 * H
TORSO_W, TORSO_D = 0.38 / 2, 0.43 / 2
ARM_R = 0.09
REACH = 0.54
WRAPS, WRAP_W, WRAP_TILT = 5, 0.075, math.radians(16.0)
EYE_R, EYE_SPACING = 0.05 / 2, 0.1
JAW_OPEN = 0.09
FINGER_CURL = math.radians(37.0)
STRIP_LENGTH = 0.86

# The rest pose: hunch at the waist and the upper back, then the head lifts.
SPINE_HUNCH, CHEST_HUNCH, HEAD_LIFT = math.radians(6.0), math.radians(12.0), math.radians(-23.0)
M_SPINE = about([0.0, 0.0, WAIST_Z], (SPINE_HUNCH, 0.0, 0.0))
M_CHEST = M_SPINE @ about([0.0, 0.0, CHEST_Z], (CHEST_HUNCH, 0.0, 0.0))
M_HEAD = M_CHEST @ about([0.0, 0.0, NECK_Z], (HEAD_LIFT, 0.0, 0.0))

SHOULDER_X, SHOULDER_Z = 0.20, HIP_Z + 0.58
HAND_PITCH = math.radians(25.0)  # the palm points forward and down


def _v(m: Matrix, p) -> list[float]:
    return list(m @ Vector(p))


def _hand_dirs():
    """Unit directions of the palm, the curled fingers and the claws (forward is -Y)."""

    def d(pitch):
        return Vector((0.0, -math.cos(pitch), -math.sin(pitch)))

    return d(HAND_PITCH), d(HAND_PITCH + FINGER_CURL), d(HAND_PITCH + FINGER_CURL + math.radians(25.0))


PALM, FINGER, CLAW = 0.6 * HAND, 0.5 * HAND, 0.022
FINGER_R = 0.011


def _hand_reach() -> float:
    """How far ahead of the wrist the claw tips land."""
    palm, finger, claw = _hand_dirs()
    tip = PALM * palm + FINGER * finger + CLAW * claw
    return -tip.y


def _arm(side: str):
    """Shoulder, elbow and wrist of one arm: the claws land REACH ahead of the centre."""
    s = Vector(_v(M_CHEST, [mirrored(side, SHOULDER_X), 0.0, SHOULDER_Z]))
    w = Vector((mirrored(side, 0.17), -(REACH - _hand_reach()), s.z - 0.50))
    e = two_bone(s, w, UPPER_ARM, FOREARM, (mirrored(side, 0.8), 0.5, -1.0))
    return s, e, w


ARM = {s: _arm(s) for s in ("L", "R")}

# name: (pivot head in Blender space, parent). Vectors are lists so the colour-literal test
# never reads them as RGB.
BONES: dict[str, tuple[list[float], str | None]] = {
    "root": ([0.0, 0.0, 0.0], None),
    "hips": ([0.0, 0.0, HIP_Z], "root"),
    "spine": ([0.0, 0.0, WAIST_Z], "hips"),
    "chest": (_v(M_SPINE, [0.0, 0.0, CHEST_Z]), "spine"),
    "head": (_v(M_CHEST, [0.0, 0.0, NECK_Z]), "chest"),
}
for _s in ("L", "R"):
    _sh, _el, _wr = ARM[_s]
    BONES[f"arm_{_s}"] = (list(_sh), "chest")
    BONES[f"forearm_{_s}"] = (list(_el), f"arm_{_s}")
    BONES[f"hand_{_s}"] = (list(_wr), f"forearm_{_s}")
for _s in ("L", "R"):
    _x = mirrored(_s, LEG_X)
    BONES[f"leg_{_s}"] = ([_x, 0.0, HIP_Z], "root")
    BONES[f"shin_{_s}"] = ([_x, 0.0, KNEE_Z], f"leg_{_s}")
    BONES[f"foot_{_s}"] = ([_x, 0.0, ANKLE_Z], f"shin_{_s}")


class _Wraps:
    """Spiral wraps down a limb segment, alternating LINEN and LINEN_DARK along the body."""

    def __init__(self):
        self.n = 0

    def segment(self, name, a, b, r0, r1, bone) -> list:
        a, b = Vector(a), Vector(b)
        parts = []
        for i in range(WRAPS):
            t0 = (i + 0.5) / WRAPS - WRAP_W / 2 / (b - a).length
            t1 = t0 + WRAP_W / (b - a).length
            ra, rb = r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1
            colour = "LINEN" if self.n % 2 else "LINEN_DARK"
            self.n += 1
            parts.append(
                tube(f"{name}_wrap{i}", a.lerp(b, t0), a.lerp(b, t1), ra + 0.014, rb + 0.014, bone, colour, 14, tilt=WRAP_TILT)
            )
        return parts


def build_leg(s: str, wraps: _Wraps) -> list:
    x = mirrored(s, LEG_X)
    hip, knee, ankle = [x, 0.0, HIP_Z], [x, 0.0, KNEE_Z], [x, 0.0, ANKLE_Z]
    r_hip, r_knee, r_ankle = LEG_R, 0.7 * LEG_R, 0.5 * LEG_R
    parts = [
        tube(f"thigh_{s}", hip, knee, r_hip, r_knee, f"leg_{s}", "LINEN"),
        blob(f"knee_{s}", knee, [r_knee * 1.1] * 3, f"shin_{s}", "LINEN"),
        tube(f"shin_{s}", knee, ankle, r_knee, r_ankle, f"shin_{s}", "LINEN"),
        box(f"foot_{s}", (x - 0.055, -0.20, 0.0), (x + 0.055, 0.05, ANKLE_Z + 0.01), f"foot_{s}", "LINEN", 0.03, taper=(0.8, 0.7)),
    ]
    parts += wraps.segment(f"thigh_{s}", hip, knee, r_hip, r_knee, f"leg_{s}")
    parts += wraps.segment(f"shin_{s}", knee, ankle, r_knee, r_ankle, f"shin_{s}")
    return parts


def build_arm(s: str, wraps: _Wraps) -> list:
    sh, el, wr = ARM[s]
    r_sh, r_el, r_wr = ARM_R, 0.78 * ARM_R, 0.55 * ARM_R
    parts = [
        blob(f"shoulder_{s}", sh, [r_sh * 1.05] * 3, f"arm_{s}", "LINEN"),
        tube(f"upper_arm_{s}", sh, el, r_sh, r_el, f"arm_{s}", "LINEN"),
        blob(f"elbow_{s}", el, [r_el * 1.1] * 3, f"forearm_{s}", "LINEN"),
        tube(f"forearm_{s}", el, wr, r_el, r_wr, f"forearm_{s}", "LINEN"),
    ]
    parts += wraps.segment(f"upper_arm_{s}", sh, el, r_sh, r_el, f"arm_{s}")
    parts += wraps.segment(f"forearm_{s}", el, wr, r_el, r_wr, f"forearm_{s}")
    # The clawed hand: a palm, four fingers curled down and a BONE claw on each.
    palm, finger, claw = _hand_dirs()
    knuckle = wr + PALM * palm
    parts.append(tube(f"palm_{s}", wr - 0.01 * palm, knuckle, r_wr, 0.85 * r_wr, f"hand_{s}", "LINEN", 12))
    for i in range(4):
        dx = mirrored(s, (i - 1.5) * 0.022)
        k = knuckle + Vector((dx, 0.0, 0.0))
        tip = k + FINGER * finger
        parts.append(tube(f"finger_{s}{i}", k, tip, FINGER_R, 0.8 * FINGER_R, f"hand_{s}", "LINEN", 8))
        parts.append(tube(f"claw_{s}{i}", tip, tip + CLAW * claw, 0.8 * FINGER_R, 0.002, f"hand_{s}", "BONE", 8))
    return parts


def build_body() -> list:
    """Pelvis, lathed torso and rib bands, neck. The torso is built upright and hunched."""
    parts = [
        lathe("pelvis", (0.0, 0.0), [(HIP_Z - 0.10, 0.62), (HIP_Z, 0.80), (HIP_Z + 0.10, 0.70)], (TORSO_W, TORSO_D), "hips", "LINEN"),
        lathe(
            "waist",
            (0.0, 0.0),
            [(HIP_Z + 0.06, 0.70), (WAIST_Z + 0.04, 0.60), (CHEST_Z - 0.06, 0.66), (CHEST_Z + 0.02, 0.80)],
            (TORSO_W, TORSO_D),
            "spine",
            "LINEN",
            xf=M_SPINE,
        ),
        lathe(
            "ribcage",
            (0.0, 0.0),
            [(CHEST_Z - 0.02, 0.80), (CHEST_Z + 0.10, 0.96), (CHEST_Z + 0.20, 1.0), (NECK_Z - 0.06, 0.90), (NECK_Z, 0.50)],
            (TORSO_W, TORSO_D),
            "chest",
            "LINEN",
            xf=M_CHEST,
        ),
    ]
    for i, z in enumerate((CHEST_Z + 0.09, CHEST_Z + 0.17)):
        parts.append(lathe(f"rib_{i}", (0.0, 0.0), [(z, 1.0), (z + 0.035, 1.02)], (TORSO_W * 1.0, TORSO_D * 1.0), "chest", "LINEN_DARK", xf=M_CHEST))
    parts.append(lathe("waist_wrap", (0.0, 0.0), [(WAIST_Z, 0.64), (WAIST_Z + 0.07, 0.64)], (TORSO_W, TORSO_D), "spine", "LINEN_DARK", xf=M_SPINE @ about([0, 0, WAIST_Z], (WRAP_TILT, 0, 0))))
    return parts


def build_head() -> list:
    """The long oval skull, brow ridge, sunk eyes and the open jaw, lifted on the hunch."""
    c = [0.0, -0.01, NECK_Z + NECK + SKULL_RZ]
    eye_z = c[2] + 0.015
    front = c[1] - SKULL[1]
    xf = M_HEAD
    parts = [
        tube("neck", _v(M_CHEST, [0.0, 0.0, NECK_Z - 0.03]), _v(M_HEAD, [0.0, -0.005, NECK_Z + NECK + 0.04]), 0.055, 0.05, "head", "LINEN", 12),
        blob("skull", c, SKULL, "head", "LINEN", xf=xf),
        box("brow", (-0.085, front - 0.012, eye_z + 0.03), (0.085, front + 0.03, eye_z + 0.058), "head", "LINEN", 0.012, xf=xf),
        blob("mouth", [0.0, front + 0.05, c[2] - 0.115], [0.05, 0.035, 0.055], "head", "INK", xf=xf),
        blob("jaw", [0.0, c[1] - 0.04, c[2] - SKULL_RZ - JAW_OPEN + 0.035], [0.07, 0.085, 0.032], "head", "LINEN", xf=xf),
    ]
    for i in range(4):
        x = (i - 1.5) * 0.02
        parts.append(box(f"tooth_{i}", (x - 0.007, front - 0.004, c[2] - 0.105), (x + 0.007, front + 0.006, c[2] - 0.085), "head", "BONE", xf=xf))
    for s in ("L", "R"):
        ex = mirrored(s, EYE_SPACING / 2)
        parts.append(blob(f"socket_{s}", [ex, front + 0.028, eye_z], [0.038, 0.024, 0.032], "head", "INK", xf=xf))
        parts.append(blob(f"eye_ring_{s}", [ex, front + 0.01, eye_z], [EYE_R * 1.3, 0.006, EYE_R * 1.3], "head", "CURSE_DARK", xf=xf))
        parts.append(blob(f"eye_{s}", [ex, front + 0.002, eye_z], [EYE_R, 0.012, EYE_R], "head", "CURSE", xf=xf))
    # One spiral wrap round the crown, above the brow, hugging the skull's taper.
    def ring(z: float) -> float:
        return math.sqrt(max(1 - ((z - c[2]) / SKULL_RZ) ** 2, 0.0)) + 0.08

    z0, z1 = c[2] + 0.05, c[2] + 0.10
    tilt = about([0.0, c[1], (z0 + z1) / 2], (WRAP_TILT, 0.0, 0.0))
    parts.append(lathe("crown_wrap", (0.0, c[1]), [(z0, ring(z0)), (z1, ring(z1))], (SKULL[0], SKULL[1]), "head", "LINEN_DARK", xf=xf @ tilt))
    return parts


def build_strip() -> list:
    """The loose strip off the right hip, trailing down and back, curling at the tip."""
    p = Vector((mirrored("R", 0.17), 0.06, HIP_Z + 0.02))
    pitches = (8, 12, 16, 20, 26, 40, 70, 105)  # degrees back from straight down
    seg = STRIP_LENGTH / len(pitches)
    parts = []
    for i, deg in enumerate(pitches):
        a = math.radians(deg)
        q = p + seg * Vector((0.0, math.sin(a), -math.cos(a)))
        parts.append(bar(f"strip_{i}", p, q, 0.06, 0.012, "hips", "LINEN_DARK" if i % 2 else "LINEN"))
        p = q
    return parts


def build_mesh() -> list:
    wraps = _Wraps()
    parts = []
    for s in ("L", "R"):
        parts += build_leg(s, wraps)
    for s in ("L", "R"):
        parts += build_arm(s, wraps)
    return parts + build_body() + build_head() + build_strip()


# Clips at 60 fps: {bone: {property: {frame: value}}}. Bone-local, every bone pointing up:
# local x is world x, local y is up, local z is backward. A positive x rotation tips an
# upright bone's top forward, swings a hanging limb backward and points a foot's toes down;
# a negative x rotation raises the forward-reaching arms. Loops end on their first pose.
ZERO = [0.0, 0.0, 0.0]
REST = [1.0, 1.0, 1.0]


def _side(left: dict) -> dict:
    """Mirror a left-side rotation key set to the right (y and z flip)."""
    return {f: [v[0], -v[1], -v[2]] for f, v in left.items()}


IDLE = {
    # Two seconds: a slow breath through the ribcage; the head lolls, the claws flex.
    "chest": {"scale": {0: REST, 60: [1.02, 1.035, 1.02], 120: REST}},
    "hips": {"rotation_euler": {0: ZERO, 60: [0, 0.04, 0], 120: ZERO}},
    "head": {"rotation_euler": {0: ZERO, 40: [-0.05, 0.06, 0], 90: [0.02, -0.04, 0.03], 120: ZERO}},
    "arm_L": {"rotation_euler": {0: ZERO, 60: [-0.05, 0, 0.03], 120: ZERO}},
    "arm_R": {"rotation_euler": _side({0: ZERO, 66: [-0.04, 0, 0.03], 120: ZERO})},
    "hand_L": {"rotation_euler": {0: ZERO, 70: [0.12, 0, 0], 120: ZERO}},
    "hand_R": {"rotation_euler": {0: ZERO, 50: [0.12, 0, 0], 120: ZERO}},
}

# Walk (patrol and return): 48 frames for two 400 ms steps, the game drives it by step
# progress. A stiff, short, dragging stride (22 deg range), a dip as each foot lands (the
# drag), a 6 deg roll and the knee barely lifting the swinging foot.
STRIDE = math.radians(22.0) / 2
WALK = {
    "leg_L": {"rotation_euler": {0: [-STRIDE, 0, 0], 24: [STRIDE, 0, 0], 48: [-STRIDE, 0, 0]}},
    "leg_R": {"rotation_euler": {0: [STRIDE, 0, 0], 24: [-STRIDE, 0, 0], 48: [STRIDE, 0, 0]}},
    "shin_L": {"rotation_euler": {0: [0.05, 0, 0], 24: [0.05, 0, 0], 36: [0.3, 0, 0], 48: [0.05, 0, 0]}},
    "shin_R": {"rotation_euler": {0: [0.05, 0, 0], 12: [0.3, 0, 0], 24: [0.05, 0, 0], 48: [0.05, 0, 0]}},
    # Feet stay flat: each cancels its leg and shin.
    "foot_L": {"rotation_euler": {0: [STRIDE - 0.05, 0, 0], 24: [-STRIDE - 0.05, 0, 0], 36: [-0.3, 0, 0], 48: [STRIDE - 0.05, 0, 0]}},
    "foot_R": {"rotation_euler": {0: [-STRIDE - 0.05, 0, 0], 12: [-0.3, 0, 0], 24: [STRIDE - 0.05, 0, 0], 48: [-STRIDE - 0.05, 0, 0]}},
    "hips": {
        "location": {0: [0, -0.03, 0], 12: [0, 0.02, 0], 24: [0, -0.03, 0], 36: [0, 0.02, 0], 48: [0, -0.03, 0]},
        "rotation_euler": {0: [0, 0.08, 0.105], 24: [0, -0.08, -0.105], 48: [0, 0.08, 0.105]},
    },
    "chest": {"rotation_euler": {0: [0, -0.06, -0.04], 24: [0, 0.06, 0.04], 48: [0, -0.06, -0.04]}},
    "head": {"rotation_euler": {0: [0.03, 0, 0], 12: [-0.02, 0, 0], 24: [0.03, 0, 0], 36: [-0.02, 0, 0], 48: [0.03, 0, 0]}},
    "arm_L": {"rotation_euler": {0: [0.06, 0, 0], 24: [-0.06, 0, 0], 48: [0.06, 0, 0]}},
    "arm_R": {"rotation_euler": {0: [-0.06, 0, 0], 24: [0.06, 0, 0], 48: [-0.06, 0, 0]}},
    "hand_L": {"rotation_euler": {0: ZERO, 30: [0.1, 0, 0], 48: ZERO}},
    "hand_R": {"rotation_euler": {0: ZERO, 6: [0.1, 0, 0], 48: ZERO}},
}

# Chase: 36 frames for two 300 ms steps. A lunge: the spine leans 14 deg further, a 35 deg
# stride with the swinging foot lifted 0.08 m, a 0.09 m bob, and the arms raised 22 deg
# (the elbows bend to keep the claws near their reach).
CSTRIDE = math.radians(35.0) / 2
LEAN, ARM_RAISE = math.radians(14.0), math.radians(22.0)
CHASE = {
    "spine": {"rotation_euler": {0: [LEAN, 0.06, 0], 18: [LEAN, -0.06, 0], 36: [LEAN, 0.06, 0]}},
    "head": {"rotation_euler": {0: [-0.16, 0, 0], 9: [-0.12, 0, 0], 18: [-0.16, 0, 0], 27: [-0.12, 0, 0], 36: [-0.16, 0, 0]}},
    "leg_L": {
        "rotation_euler": {0: [-CSTRIDE, 0, 0], 18: [CSTRIDE, 0, 0], 36: [-CSTRIDE, 0, 0]},
        "location": {0: ZERO, 18: ZERO, 27: [0, 0.08, 0], 36: ZERO},
    },
    "leg_R": {
        "rotation_euler": {0: [CSTRIDE, 0, 0], 18: [-CSTRIDE, 0, 0], 36: [CSTRIDE, 0, 0]},
        "location": {0: ZERO, 9: [0, 0.08, 0], 18: ZERO, 36: ZERO},
    },
    "shin_L": {"rotation_euler": {0: [0.05, 0, 0], 18: [0.05, 0, 0], 27: [0.5, 0, 0], 36: [0.05, 0, 0]}},
    "shin_R": {"rotation_euler": {0: [0.05, 0, 0], 9: [0.5, 0, 0], 18: [0.05, 0, 0], 36: [0.05, 0, 0]}},
    "foot_L": {"rotation_euler": {0: [CSTRIDE - 0.05, 0, 0], 18: [-CSTRIDE - 0.05, 0, 0], 27: [-0.5, 0, 0], 36: [CSTRIDE - 0.05, 0, 0]}},
    "foot_R": {"rotation_euler": {0: [-CSTRIDE - 0.05, 0, 0], 9: [-0.5, 0, 0], 18: [CSTRIDE - 0.05, 0, 0], 36: [-CSTRIDE - 0.05, 0, 0]}},
    "hips": {
        "location": {0: [0, -0.04, 0], 9: [0, 0.05, 0], 18: [0, -0.04, 0], 27: [0, 0.05, 0], 36: [0, -0.04, 0]},
        "rotation_euler": {0: [0, 0.12, 0.08], 18: [0, -0.12, -0.08], 36: [0, 0.12, 0.08]},
    },
    "arm_L": {"rotation_euler": {0: [-ARM_RAISE - 0.08, 0, 0], 18: [-ARM_RAISE + 0.08, 0, 0], 36: [-ARM_RAISE - 0.08, 0, 0]}},
    "arm_R": {"rotation_euler": {0: [-ARM_RAISE + 0.08, 0, 0], 18: [-ARM_RAISE - 0.08, 0, 0], 36: [-ARM_RAISE + 0.08, 0, 0]}},
    "forearm_L": {"rotation_euler": {0: [0.25, 0, 0], 36: [0.25, 0, 0]}},
    "forearm_R": {"rotation_euler": {0: [0.25, 0, 0], 36: [0.25, 0, 0]}},
    "hand_L": {"rotation_euler": {0: [-0.2, 0, 0], 36: [-0.2, 0, 0]}},
    "hand_R": {"rotation_euler": {0: [-0.2, 0, 0], 36: [-0.2, 0, 0]}},
}

# Alert: a one-shot rear-up over exactly 350 ms (21 frames), peaking at 44% (frame 9):
# back 30 deg (spine and chest), up 0.13 m on its toes, the arms flung up 45 deg; it ends
# coming forward again, into the chase lean.
REAR, RISE, ARM_FLING = math.radians(30.0), 0.13, math.radians(45.0)
ALERT = {
    "root": {"location": {0: ZERO, 9: [0, RISE, 0], 21: [0, 0.02, 0]}},
    "foot_L": {"rotation_euler": {0: ZERO, 9: [0.35, 0, 0], 21: [0.05, 0, 0]}},
    "foot_R": {"rotation_euler": {0: ZERO, 9: [0.35, 0, 0], 21: [0.05, 0, 0]}},
    "spine": {"rotation_euler": {0: ZERO, 9: [-REAR / 2, 0, 0], 21: [0.1, 0, 0]}},
    "chest": {"rotation_euler": {0: ZERO, 9: [-REAR / 2, 0, 0], 21: [0.02, 0, 0]}},
    "head": {"rotation_euler": {0: ZERO, 9: [-0.15, 0, 0], 21: [-0.08, 0, 0]}},
    "arm_L": {"rotation_euler": {0: ZERO, 9: [-ARM_FLING, 0, 0.1], 21: [-0.4, 0, 0]}},
    "arm_R": {"rotation_euler": {0: ZERO, 9: [-ARM_FLING, 0, -0.1], 21: [-0.4, 0, 0]}},
    "forearm_L": {"rotation_euler": {0: ZERO, 9: [-0.2, 0, 0], 21: [0.2, 0, 0]}},
    "forearm_R": {"rotation_euler": {0: ZERO, 9: [-0.2, 0, 0], 21: [0.2, 0, 0]}},
    "hand_L": {"rotation_euler": {0: ZERO, 9: [-0.35, 0, 0], 21: [-0.15, 0, 0]}},
    "hand_R": {"rotation_euler": {0: ZERO, 9: [-0.35, 0, 0], 21: [-0.15, 0, 0]}},
}

# Search: a 1.2 s loop (72 frames). The head swivels 53 deg each way, the chest carrying
# a third of it.
SWIVEL = math.radians(53.0)
SEARCH = {
    "chest": {"rotation_euler": {0: ZERO, 18: [0, SWIVEL / 3, 0], 36: ZERO, 54: [0, -SWIVEL / 3, 0], 72: ZERO}},
    "head": {
        "rotation_euler": {
            0: [-0.05, 0, 0],
            18: [-0.08, 2 * SWIVEL / 3, 0.05],
            36: [-0.05, 0, 0],
            54: [-0.08, -2 * SWIVEL / 3, -0.05],
            72: [-0.05, 0, 0],
        }
    },
    "arm_L": {"rotation_euler": {0: [-0.1, 0, 0], 36: [-0.04, 0, 0], 72: [-0.1, 0, 0]}},
    "arm_R": {"rotation_euler": {0: [-0.04, 0, 0], 36: [-0.1, 0, 0], 72: [-0.04, 0, 0]}},
    "hips": {"rotation_euler": {0: ZERO, 18: [0, -0.05, 0], 54: [0, 0.05, 0], 72: ZERO}},
}


# --- fidelity pass: greyscale normal detail ---------------------------------------------
# Map ticket 04: the fidelity pass adds normal detail only, never colour. Each recipe is a
# procedural height in object space (rest pose, metres) through a Bump node; build() bakes
# them all into one tangent-space map. Wave texture BANDS repeat every 2*pi / (20 * scale)
# metres.
DETAIL_PX = 1024


def _period(metres: float) -> float:
    """The Wave texture scale whose bands repeat every `metres`."""
    return 2 * math.pi / (20 * metres)


def _wave(nodes, links, coord, period: float, axis: str, distortion=0.0, detail=0.0):
    node = nodes.new("ShaderNodeTexWave")
    node.wave_type = "BANDS"
    node.bands_direction = axis
    node.wave_profile = "SIN"
    node.inputs["Scale"].default_value = _period(period)
    node.inputs["Distortion"].default_value = distortion
    node.inputs["Detail"].default_value = detail
    node.inputs["Detail Scale"].default_value = 1.5
    links.new(coord, node.inputs["Vector"])
    return node.outputs["Fac"]


def _sum(nodes, links, terms):
    """sum(weight * socket) over `terms` [(socket, weight)]."""
    total = None
    for socket, weight in terms:
        mul = nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        links.new(socket, mul.inputs[0])
        mul.inputs[1].default_value = weight
        if total is None:
            total = mul.outputs[0]
            continue
        add = nodes.new("ShaderNodeMath")
        add.operation = "ADD"
        links.new(total, add.inputs[0])
        links.new(mul.outputs[0], add.inputs[1])
        total = add.outputs[0]
    return total


def _weave(nodes, links, coord):
    """Linen threads about 6 mm apart: weft round the body (Z bands), warp down it."""
    return _sum(
        nodes,
        links,
        [
            (_wave(nodes, links, coord, 0.006, "Z", distortion=0.6, detail=1.0), 0.5),
            (_wave(nodes, links, coord, 0.007, "X", distortion=0.6, detail=1.0), 0.25),
            (_wave(nodes, links, coord, 0.007, "Y", distortion=0.6, detail=1.0), 0.25),
        ],
    )


def _creases(nodes, links, coord, scale: float, squash: float):
    """Folds pulled round the body: noise squashed along Z, kept to its ridges."""
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.0, 1.0, squash)
    links.new(coord, mapping.inputs["Vector"])
    ridges = threshold(nodes, links, noise(nodes, links, scale, 4.0, mapping.outputs["Vector"], 1.5), 0.5, 0.7, 1.0)
    return ridges


def _linen(nodes, links, coord):
    """The body's linen: layered bandage edges about 5 cm apart, wobbling as they wind,
    over creases and the weave."""
    strata = threshold(nodes, links, _wave(nodes, links, coord, 0.05, "Z", distortion=4.0, detail=2.0), 0.35, 0.6, 1.0)
    height = _sum(nodes, links, [(strata, 1.0), (_creases(nodes, links, coord, 9.0, 3.0), 0.6), (_weave(nodes, links, coord), 0.35)])
    return bump(nodes, links, height, 1.0, 0.004)


def _linen_dark(nodes, links, coord):
    """The wraps and rib bands: already layers in geometry, so creases and weave only."""
    height = _sum(nodes, links, [(_creases(nodes, links, coord, 14.0, 2.0), 0.8), (_weave(nodes, links, coord), 0.45)])
    return bump(nodes, links, height, 1.0, 0.004)


def _bone(nodes, links, coord):
    """Pitted, weathered bone on the teeth and claws."""
    pits = threshold(nodes, links, noise(nodes, links, 70.0, 3.0, coord), 0.45, 0.7, 1.0)
    return bump(nodes, links, pits, 0.6, 0.002)


DETAIL = {"LINEN": _linen, "LINEN_DARK": _linen_dark, "BONE": _bone}


def build():
    """Build the mummy in a fresh scene (export is separate, so tests can break it first)."""
    reset_scene(FPS)
    arm = build_armature("mummy_rig", BONES)
    mesh = join("mummy", build_mesh())
    skin(mesh, arm)
    normal_detail(mesh, arm, DETAIL, "mummy_normal", DETAIL_PX)
    arm.animation_data_create()
    idle = action(arm, "idle", IDLE)
    for name, keys in (("walk", WALK), ("chase", CHASE), ("alert", ALERT), ("search", SEARCH)):
        action(arm, name, keys)
    arm.animation_data.action = idle
    bpy.context.scene.frame_set(0)
    return arm, mesh


if __name__ == "__main__":
    build()
    export_glb(OUT, profile="skinned", clips=CLIPS)
