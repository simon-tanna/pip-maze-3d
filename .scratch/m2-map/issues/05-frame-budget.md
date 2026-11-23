# What frame-time budget do spikes and a mummy need, and which headroom option pays for it?

Type: task
Status: open
Blocked by:

## Question

M1's frame is about 10.4 ms on the MacBook: bloom is about 3.3 ms, the shadow map refresh about 0.9 ms, the empty scene plus post chain 8.7 ms, and all scene geometry about 1.7 ms (`docs/perf/vines-bench.md`). Levels 2–4 add up to 17 v2 traps plus as many wall spikes as floor spikes (about 23 hazards on level 4, ADR 0003), a second skinned mesh, and another moving shadow caster. This ticket **absorbs** [20: Frame-time headroom and a trustworthy bench](../../m1-slice/issues/20-frame-time-headroom.md). Read it for the detail. The reference patch it cites, in an old session's temp scratchpad, no longer exists, so start the bench interleaving from scratch.

The agent does this part alone (AFK):

1. Make the bench trustworthy: interleave baseline and candidate pass by pass (ABBA), discard slow-regime pairs, and add the fenced `readPixels` GPU metric.
2. Measure the candidate headroom options: bloom at half resolution or with fewer mips, and a static shadow map (`autoUpdate = false` plus `needsUpdate`, with a path for moving casters).
3. Find the first-coin-pickup hitch (650–800 ms) and warm it at boot.
4. Estimate milestone-2 load with stand-ins: a second `loadCharacter('pip')` instance walking a loop, and level-4-density spike placeholders (box clusters for floor spikes, paired wall-mounted clusters for wall spikes) on a level-4 seed.

The human then decides which headroom options to take. Record the numbers and that decision as the answer.
