"""The skinned export profile fails loudly on every character-contract violation.

Each case builds a character (Pip: build_pip.build, with clips idle, walk and win; the mummy:
build_mummy.build, with its five clips), breaks one rule, and expects export_glb(...,
profile="skinned", clips=...) to raise ExportContractError without writing a file. The
unbroken builds must export. Exits non-zero on any failure.

Run: pnpm assets:test
"""

import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy  # noqa: E402

import build_mummy  # noqa: E402
import build_pip  # noqa: E402
from lib.gltf import ExportContractError, export_glb  # noqa: E402

# name: (builder, the clips its export expects)
CHARACTERS = {
    "pip": (build_pip.build, build_pip.CLIPS),
    "mummy": (build_mummy.build, build_mummy.CLIPS),
}


def second_armature(arm, mesh):
    extra = bpy.data.objects.new("prop_rig", bpy.data.armatures.new("prop_rig"))
    bpy.context.scene.collection.objects.link(extra)


def hidden_rig(arm, mesh):
    arm.hide_set(True)


def no_animation_data(arm, mesh):
    arm.animation_data_clear()


def no_fake_user(arm, mesh):
    bpy.data.actions["walk"].use_fake_user = False


def unexpected_clip(arm, mesh):
    act = bpy.data.actions.new("wave")
    act.use_fake_user = True


def missing_clip(arm, mesh):
    bpy.data.actions.remove(bpy.data.actions["walk"])


def renamed_clip(arm, mesh):
    bpy.data.actions["walk"].name = "Walk"


def off_palette_material(arm, mesh):
    mesh.material_slots[0].material = bpy.data.materials.new("Material.001")


def _mesh_object(name, material=None):
    obj = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    bpy.context.scene.collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)
    return obj


def _off_palette(name):
    return bpy.data.materials.new(name)  # node tree with a Principled BSDF by default


def off_palette_curve(arm, mesh):
    curve = bpy.data.objects.new("rope", bpy.data.curves.new("rope", "CURVE"))
    curve.data.materials.append(_off_palette("Material.002"))
    bpy.context.scene.collection.objects.link(curve)


def slotless_mesh(arm, mesh):
    _mesh_object("bare")


def empty_slot(arm, mesh):
    mesh.data.materials.append(None)


def helper_off_palette(arm, mesh):
    _mesh_object("_cutter", _off_palette("Material.003"))


def orphan_off_palette(arm, mesh):
    _off_palette("Material.004").use_fake_user = True


def missing_alert(arm, mesh):
    bpy.data.actions.remove(bpy.data.actions["alert"])


def renamed_alert(arm, mesh):
    bpy.data.actions["alert"].name = "Alert"


def search_without_fake_user(arm, mesh):
    bpy.data.actions["search"].use_fake_user = False


def missing_win(arm, mesh):
    bpy.data.actions.remove(bpy.data.actions["win"])


def pip_clips_only(arm, mesh):
    """The mummy's actions under Pip's clip list (idle, walk, win) must not export."""


BROKEN = [
    second_armature,
    hidden_rig,
    no_animation_data,
    no_fake_user,
    unexpected_clip,
    missing_clip,
    renamed_clip,
    off_palette_material,
    off_palette_curve,
    slotless_mesh,
    empty_slot,
]

# Mummy-only breaks: its extra clips, and its five clips checked against Pip's three.
MUMMY_BROKEN = [missing_alert, renamed_alert, search_without_fake_user]
# Pip-only breaks: his extra clip (m3 ticket 14).
PIP_BROKEN = [missing_win]

# Off-palette materials that nothing exported uses: the export must ignore them.
UNEXPORTED = [helper_off_palette, orphan_off_palette]


def _expect_refusal(failures, label, build, breaker, clips, out: Path) -> None:
    build_result = build()
    breaker(*build_result)
    try:
        export_glb(out, profile="skinned", clips=clips)
    except ExportContractError as err:
        if out.exists():
            failures.append(f"{label}: raised but wrote {out.name}")
        else:
            print(f"[ok] {label}: {err}")
        return
    except Exception as err:  # noqa: BLE001 - any other error is a contract hole
        failures.append(f"{label}: raised {type(err).__name__}: {err}")
        return
    failures.append(f"{label}: exported without complaint")


def main() -> None:
    failures = []
    cases = 0
    with tempfile.TemporaryDirectory() as tmp:
        for name, (build, clips) in CHARACTERS.items():
            breakers = BROKEN + {"mummy": MUMMY_BROKEN, "pip": PIP_BROKEN}[name]
            for i, breaker in enumerate(breakers):
                out = Path(tmp) / f"{name}_broken_{i}.glb"
                _expect_refusal(failures, f"{name} {breaker.__name__}", build, breaker, clips, out)
                cases += 1

            for case in UNEXPORTED:
                out = Path(tmp) / f"{name}_{case.__name__}.glb"
                build_result = build()
                case(*build_result)
                try:
                    export_glb(out, profile="skinned", clips=clips)
                except Exception as err:  # noqa: BLE001
                    failures.append(f"{name} {case.__name__}: raised {type(err).__name__}: {err}")
                else:
                    print(f"[ok] {name} {case.__name__}: exports")
                cases += 1

            out = Path(tmp) / f"{name}.glb"
            build()
            try:
                export_glb(out, profile="skinned", clips=clips)
                print(f"[ok] the unbroken {name} build exports")
            except ExportContractError as err:
                failures.append(f"unbroken {name} build: {err}")
            cases += 1

        out = Path(tmp) / "mummy_pip_clips.glb"
        _expect_refusal(failures, "mummy pip_clips_only", build_mummy.build, pip_clips_only, build_pip.CLIPS, out)
        cases += 1

    for f in failures:
        print(f"[FAIL] {f}")
    if failures:
        sys.exit(1)
    print(f"[test] {cases} cases passed")


if __name__ == "__main__":
    main()
