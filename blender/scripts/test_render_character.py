"""Character look-dev renders: render_character writes every shot for a named character.

Renders Pip at a small scale into a temp dir and checks the files, their sizes, that the
game shot frames Pip from the in-game camera at game scale, and that the pair shot holds
both characters (the second one tile north) inside the frame. The ticket's "about 90 px"
is Pip's 1.5 m at the camera's ~58 px/m; the 66 deg pitch foreshortens him to ~60 px.
Exits non-zero on any failure.

Run: pnpm assets:test
"""

import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy  # noqa: E402

from render_character import GAME_PITCH_DEG, SHOTS, render_all  # noqa: E402

EXPECTED = ("front", "three-quarter", "side", "back", "walk", "game", "game-zoom", "pair", "pair-zoom")


def main() -> None:
    failures = []
    if tuple(SHOTS) != EXPECTED:
        failures.append(f"shots are {tuple(SHOTS)}, expected {EXPECTED}")
    if not 64.0 <= GAME_PITCH_DEG <= 67.0:
        failures.append(f"game camera pitch {GAME_PITCH_DEG:.1f} deg is not about 65 deg")

    with tempfile.TemporaryDirectory() as tmp:
        report = render_all("pip", Path(tmp), "t", scale=0.25, samples=1)
        for shot in EXPECTED:
            path = Path(tmp) / f"t-{shot}.png"
            if not path.exists():
                failures.append(f"{shot}: {path.name} was not written")
                continue
            img = bpy.data.images.load(str(path))
            w, h = img.size
            if w <= 0 or h <= 0:
                failures.append(f"{shot}: empty image")
            print(f"[ok] {shot}: {path.name} {w}x{h}")
        # Pip has a `win` clip (m3 ticket 14), so his renders add its strip.
        win = Path(tmp) / "t-win.png"
        if report["strips"] != ["walk", "win"]:
            failures.append(f"strips are {report['strips']}, expected walk and win")
        if not win.exists():
            failures.append(f"win: {win.name} was not written")
        else:
            print(f"[ok] win: {win.name}")
        # The game frame is 1920x1080 at scale 1; Pip's projected height is measured there.
        px = report["game_height_px_1080"]
        if not 50 <= px <= 100:
            failures.append(f"Pip is {px:.0f} px tall in the 1080p game shot, not game scale")
        else:
            print(f"[ok] Pip is {px:.0f} px tall in the 1080p game shot")
        # Pair shot: the partner stays where the game shot framed Pip, and the named
        # character stands one tile (2 m) north, so it projects higher up the frame.
        near, far = report["pair_partner_ndc"], report["pair_character_ndc"]
        for label, b in (("partner", near), ("character", far)):
            if not (0.0 <= b[0] and 0.0 <= b[1] and b[2] <= 1.0 and b[3] <= 1.0):
                failures.append(f"pair shot: the {label} leaves the frame {b}")
        if not far[1] > near[1]:
            failures.append(f"pair shot: the character is not north of the partner {far} {near}")
        else:
            print("[ok] pair shot: both in frame, the character one tile north")

    for f in failures:
        print(f"[FAIL] {f}")
    if failures:
        sys.exit(1)
    print("[test] render_character passed")


if __name__ == "__main__":
    main()
