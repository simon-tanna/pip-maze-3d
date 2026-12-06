# 19: Death by mummy

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** A mummy kill flashes Pip `CURSE` and knocks Pip away from the mummy. See the spec's _Render → Death by mummy_ and map ticket 09.

- A `flashColor` uniform in the `hero-rim` patch (no new program). `look.hero.curseFlash` 1.6 (range 0–1.99). The knockback runs along `hero − from`, falling back to opposite-facing within 0.05 m.
- The `CURSE` flash goes through the same reduced-motion gate as `CREAM` (see M1 ticket 15's open question).
- Expose the flash colour and strength through `__game`.
- Amend `palette.json`'s `$comment` reservation and the M1 art-direction issue.

**Blocked by:** 11

**Status:** ready-for-agent

- [ ] Unit tests: from behind, the knockback goes away from the mummy; coincident centres fall back to opposite-facing; the program key is unchanged
- [ ] E2e on level 4: a contact kill shows the `CURSE` flash
- [ ] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off on `curseFlash`

## Comments
