# Mummy look prototype

Type: prototype
Status: resolved
Blocked by: 04

## Question

Build a throwaway prototype of the mummy that [What is the mummy in 3D?](04-mummy-in-3d.md) settled, on a `prototype/mummy-in-3d` branch (not merged), the way [Spike look prototype](07-spike-look-prototype.md) did for spikes. Then tune the numbers live with the human. Ticket 04 settled the shape of the look: a hunched linen figure, `CURSE` eyes as the only emissive, a `CURSE_DARK` rim, DOM pops that show through walls, and a 300 ms crumble. This ticket decides only **how much** of each, and records the chosen preset as JSON for the spec and the bpy mummy's v1 pass to build against.

The stand-in is cheap: three.js primitives (or a quick bpy blockout) in the settled proportions, with no rig and no clips. Building the real mummy (`build_mummy.py`, 13 bones, five clips) is spec work, not this ticket.

- **Silhouette:** height 1.6 / 1.8 / 2.0 m (lean 1.8), hunch angle, and arm reach (lean ≤ 0.55 m from centre). Show a ghost of `BODY_CAPSULE` (r 0.4) and of Pip's at 0.8 m apart, so "the arms touch at the kill" can be judged. Does it read as bigger than Pip and as distinct from him at the 65° pitch?
- **Eyes:** eye size, and the patrol glow (lean 0.8, below bloom), alert peak (lean 3.5), chase hold (lean 2.5), and the search fade. Does a small emissive survive bloom at the game camera's distance, and does patrol → alert read at a glance?
- **Rim:** `CURSE_DARK` rim strength and power against Pip's `CREAM` rim. Does the mummy separate from sandstone in the shade of the south faces without reading as a light?
- **Gait feel:** a procedural bob or lean on the stand-in, driven by step progress at v2's cadences (patrol 400 ms step + 200 ms stand, chase 300 + 150). Does stop-and-drag read as a shamble, and does chase read as a different gait?
- **Turning:** `turnMs` (lean 150), and the alert turn to face the hero inside the 350 ms.
- **Pops:** the "!" and "?" size, rise distance and fade (v2: 600 ms, Cubic-out). Do they read through a 2.2 m wall?
- **Crumble:** the squash target (v2: 40%), sink depth, and the `LINEN`/`BONE` dust count over 300 ms.
- Include a level-4 seed with Pip, vines, decor, flames and spikes in view, and dev keys that force each state (patrol / alert / chase / search / return / crumble), so the look is judged in context and not on an empty floor.

Record the human-chosen preset as JSON in the answer (it becomes the starting `look/mummy.ts`), plus any shape change the prototype forces back onto ticket 04's answer.

## Answer

Prototype: branch `prototype/mummy-in-3d` (730f8e4, not merged), `pnpm prototype:mummy`. It is built on the spike prototype (ticket 07's tuned spikes in view) and runs a primitive mummy stand-in on a rough port of v2's mummy AI, on a level-4 seed with Pip, vines, decor, flames and spikes. Dev keys force each state, place Pip in a mummy's sight (`T`), show a pair shot at 0.8 m and 2 m (`P`), draw `BODY_CAPSULE` ghosts (`H`), and freeze time at contact.

The first stand-in was boxes. Partway through, the human asked for a more realistic, less square figure from two concept references (a wrapped head with glowing eyes in dark sockets and a gaping jaw; a lean wrapped body with bent arms). The stand-in was rebuilt to match, then retuned. The preset below is the second pass.

### Chosen preset (human, tuned live)

```json
{
  "height": 2.1,
  "hunchDeg": 18,
  "headDropDeg": -23,
  "torsoWidth": 0.38,
  "torsoDepth": 0.43,
  "reach": 0.54,
  "armRadius": 0.09,
  "armDropDeg": 11,
  "bands": 5,
  "wrapWidth": 0.075,
  "wrapTiltDeg": 16,
  "ribs": 2,
  "jawOpen": 0.09,
  "fingerCurlDeg": 37,
  "footLift": 0.08,
  "stripLength": 0.86,
  "stripSwingDeg": 45,
  "eyeSize": 0.05,
  "eyeSpacing": 0.1,
  "eyeDepth": 0.01,
  "patrolGlow": 1.85,
  "alertPeak": 4.3,
  "alertPeakAt": 0.44,
  "chaseGlow": 5.35,
  "searchFadeMs": 1200,
  "rimStrength": 0.6,
  "rimPower": 2.5,
  "roughness": 0.9,
  "walkBob": 0.05,
  "walkRollDeg": 6,
  "walkStrideDeg": 22,
  "dragDip": 0.03,
  "chaseLeanDeg": 14,
  "chaseBob": 0.09,
  "chaseStrideDeg": 35,
  "chaseArmRaiseDeg": 22,
  "turnMs": 150,
  "alertTurnMs": 200,
  "rearDeg": 30,
  "rearRise": 0.13,
  "rearArmDeg": 45,
  "searchSwivelDeg": 53,
  "popSize": 34,
  "popRise": 28,
  "popMs": 600,
  "popLift": 0.25,
  "crumbleSquash": 0.4,
  "crumbleSink": 0.25,
  "crumbleMs": 300,
  "dustCount": 14,
  "dustSize": 0.15,
  "dustLifeMs": 700
}
```

How to read it against ticket 04's starting points:

- **Silhouette:** **2.1 m**, past ticket 04's 1.6–2.0 options, with a lighter hunch (18°). A lean body: 0.38 m across the chest, narrower than the 0.8 m capsule, with thick arms (0.09 m). The hand tip still lands **0.54 m** ahead of the centre (the reach lean holds), with the elbows bent out and down to get there.
- **Eyes:** 0.05 m, 0.1 m apart, slightly proud of their sockets. Patrol **1.85** (ticket 04 leaned 0.8), just under the project's bloom ≥ 2 line. Chase **5.35**, held. The alert peak (4.3 at 44% of the 350 ms) is _below_ chase, so alert reads as a ramp up into chase rather than a spike above it. The search fade stays at 1.2 s.
- **Rim:** unchanged at `CURSE_DARK` 0.6 / power 2.5, linen roughness 0.9.
- **Gait:** the starting values hold (walk bob 0.05, roll 6°, stride 22°, drag dip 0.03). Chase stride 35°, foot lift 0.08 m (the trailing foot drags).
- **Turning:** unchanged: `turnMs` 150, the alert turn to the hero over 200 ms, rear-up 30° with a 0.13 m rise. The search swivel is 53°.
- **Pops:** unchanged from the starting values (34 px, 28 px rise, v2's 600 ms Cubic-out, 0.25 m above the crown).
- **Crumble:** unchanged (squash to 40%, 0.25 m sink, 300 ms), with dust at 14 motes, 0.15 m, 700 ms.

### Shape changes back onto ticket 04

- **The head lifts; it doesn't drop.** With the head pitched forward on top of the hunch, a mummy facing the camera has its face turned away from the 65° pitch and the eyes don't show. The chosen head pitch is −23° (craned up), so the face and eyes read. Ticket 04's "hunched forward" holds for the spine only.
- **Taller:** 2.1 m, not about 1.8.
- **Body and head detail for the bpy builder,** from the concept references: a lathed torso (narrow waist, wider ribcage) with 2 rib bands across the chest; a long oval skull with a brow ridge, deep `INK` sockets with the eyes sunk in them, and a jaw hanging open (0.09 m) over an `INK` mouth; tapered two-segment limbs with round elbows and knees; clawed hands (four fingers, curled 37°); feet.
- **Bandages:** 5 wraps per limb segment, 0.075 m wide, spiralling (16° tilt), alternating `LINEN` and `LINEN_DARK`. That's more and wider than ticket 04's "bands over a `LINEN` body". The loose strip is longer (0.86 m) and swings 45°, curling at the tip.
- **Patrol glow:** 1.85, not about 0.8. The eyes are lit on patrol, no longer near-dark.

Prototype proportions the preset doesn't carry (fractions of height): thigh 0.245, shin 0.235, torso 0.31, neck 0.05, skull vertical radius 0.075 (width 0.72× and depth 0.86× of that), upper arm 0.17, forearm 0.15, hand 0.055, leg radius 0.05, foot 0.06. Arms and legs are two-bone IK in the prototype: hands to `reach`, feet planted. The real rig gets the same targets from its clips.

Not judged here: whether a mummy can spot Pip before the player sees it, and whether off-screen pops need edge indicators. That is [Does the player see a mummy before it sees them?](08-mummy-readability.md), which extends this branch.
