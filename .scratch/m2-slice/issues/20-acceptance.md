# 20: Acceptance

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** The human plays levels 0–4 and signs off milestone 2. See the spec's _Acceptance_ and _Non-functional requirements_.

- Run the full suite.
- Play levels 0–4 on the MacBook (M3) at 1080p, DPR 1, bloom on, in Chromium, plus one full Safari run.
- Record each playtest check with its measure and a verdict (wall-spike difficulty, self-thinning from 10's harness, key 2, edge markers). The thresholds are the human's call. Each fail gets a follow-up ticket.
- Record the frame time, load (the median of three warm reloads via `__game`), and the first-coin recheck.
- Collect the sign-offs from 13, 14, 16, 18 and 19.
- Production deploys (`pnpm run deploy`) are allowed from here.

**Blocked by:** all

**Status:** ready-for-human

- [ ] The frame-time summary for a full levels 0–4 run is recorded (target p95 ≤ 16.7 ms, soft gate)
- [ ] Load under 3 s is recorded
- [ ] The playtest checks are recorded with their measures and verdicts
- [ ] The first-coin hitch recheck is recorded
- [ ] Every sign-off is recorded
- [ ] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass
- [ ] The human signs off milestone 2

## Comments
