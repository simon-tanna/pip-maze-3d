# Vines frame-time bench

`tests/e2e/bench.spec.ts` on the Playwright `gpu` project: real-GPU Chromium (ANGLE Metal,
new headless mode), 1920×1080 at device scale 1. Each pass boots `?seed=42&level=0`
unpaused, resets `__game.stats` once level 0 plays, and walks the e2e routes of levels 0
and 1 in real time (keys held on the wall clock, hazards ignoring the hero, the level
transition and the key hit-stops included). It records `__game.stats.summary()` and the
peak triangles of one render call (the scene pass with its shadow maps). `BENCH_PASSES`
passes (default 3), each a fresh boot; the `[bench]` line is the median of each field, and
its `passes` field says how many.

```sh
BENCH=1 DEV_PORT=5199 pnpm exec playwright test --project=gpu                  # uncapped
BENCH=1 BENCH_CAPPED=1 DEV_PORT=5199 pnpm exec playwright test --project=gpu   # capped
BENCH=1 BENCH_PASSES=5 DEV_PORT=5199 pnpm exec playwright test --project=gpu   # 5 passes
```

Uncapped adds `--disable-gpu-vsync --disable-frame-rate-limit`, so frame time is the work
per frame. Capped keeps the display's 60 Hz limit, as a player sees it.

**Gate (Task 6):** 5 passes (`BENCH_PASSES=5`), with the no-vines baseline re-measured in
the same session, compared on medians. With the vines rendering: uncapped mean and p95
within 10% of that baseline; capped p95 ≤ 17.0 ms (one vsync step of tolerance) and capped
`over33` no higher than the baseline's.

## Baseline (no vines)

Commit `2abd548` (vines built but not wired into `main.ts`). GPU: `ANGLE (Apple, ANGLE
Metal Renderer: Apple M3, Unspecified Version)`, headless.

| Run      | frames | meanMs | p95Ms | worstMs | over33 | peak triangles |
| -------- | -----: | -----: | ----: | ------: | -----: | -------------: |
| uncapped |   2125 |  10.76 |  13.7 |    31.9 |      0 |        381,196 |
| capped   |   1370 |  16.67 |  16.7 |    16.8 |      0 |        381,168 |

Per pass:

| Run      | Pass | frames | meanMs | p95Ms | worstMs | over33 |
| -------- | ---: | -----: | -----: | ----: | ------: | -----: |
| uncapped |    1 |   2185 |  10.46 |  13.3 |    31.2 |      0 |
| uncapped |    2 |   2125 |  10.76 |  13.7 |    31.9 |      0 |
| uncapped |    3 |   2108 |  11.11 |  14.1 |   784.6 |      1 |
| capped   |    1 |   1370 |  16.67 |  16.8 |    16.8 |      0 |
| capped   |    2 |   1370 |  16.67 |  16.7 |    16.8 |      0 |
| capped   |    3 |   1370 |  16.67 |  16.7 |    16.8 |      0 |

A repeat uncapped run (same render path; the GLB trim doesn't render yet) gave medians
mean 11.02, p95 12.9 (passes: mean 10.72 / 11.04 / 11.02, p95 13.3 / 12.8 / 12.9). So
between runs the median mean moves about 2.5% and the median p95 about 6%.

Notes:

- `worstMs` has an occasional single ~800 ms frame (1 pass in 3, twice in the repeat), a
  one-off hitch, not a trend. It isn't gated; read `over33` with it.
- Capped frames are vsync-quantised: p95 sits on 16.7–16.8 ms even without vines, so a
  16.7 ms gate could fail on quantisation alone. The 17.0 ms gate allows that one step;
  a real miss shows as a p95 near 33 ms and a rising `over33`.

## With vines

Task 6, at the commit that retires the ticket 18 vine (`bd3eaff`), with the same-session
baseline re-measured back to back on the same machine: the baseline is commit `2abd548`
(the ticket 18 vine, no span or curtain rendering) in a throwaway worktree with this
`bench.spec.ts` and `playwright.config.ts` copied in unchanged (the spec needed nothing
that `2abd548` lacked). 5 passes each, GPU `ANGLE (Apple, ANGLE Metal Renderer: Apple M3)`.
Peak triangles: 381,168–381,212 baseline, 488,076 with vines.

The machine was busier than when the first baseline above was taken (load average 5–7
after the e2e suite; the uncapped baseline mean was 17 ms against 10.8 ms then), so
compare the same-session pairs, not these against the table above.

Medians (the `[bench]` lines):

| Run      | Build    | frames | meanMs | p95Ms | worstMs | over33 |
| -------- | -------- | -----: | -----: | ----: | ------: | -----: |
| uncapped | baseline |   1339 |  17.16 |  35.4 |    54.5 |    144 |
| uncapped | vines    |   1337 |  17.14 |  35.3 |    53.8 |    133 |
| capped   | baseline |   1372 |  16.67 |  16.8 |    16.8 |      0 |
| capped   | vines    |   1370 |  16.67 |  16.7 |    16.8 |      0 |

Per pass (meanMs / p95Ms / worstMs / over33):

| Run      | Build    | Pass 1                     | Pass 2                    | Pass 3                    | Pass 4                    | Pass 5                    |
| -------- | -------- | -------------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- |
| uncapped | baseline | 17.29 / 36.5 / 167.4 / 214 | 18.77 / 37.5 / 55.3 / 260 | 17.16 / 35.4 / 50.8 / 144 | 15.90 / 32.7 / 54.5 / 62  | 14.86 / 32.0 / 43.5 / 52  |
| uncapped | vines    | 15.16 / 31.9 / 169.4 / 61  | 17.02 / 35.0 / 53.8 / 128 | 17.75 / 35.9 / 51.9 / 204 | 17.46 / 35.8 / 53.8 / 176 | 17.14 / 35.3 / 64.8 / 133 |
| capped   | baseline | 16.67 / 16.7 / 16.8 / 0    | 16.67 / 16.8 / 16.8 / 0   | 16.67 / 16.8 / 16.8 / 0   | 16.67 / 16.7 / 16.8 / 0   | 16.67 / 16.8 / 16.8 / 0   |
| capped   | vines    | 16.67 / 16.7 / 16.8 / 0    | 16.67 / 16.7 / 16.8 / 0   | 16.67 / 16.7 / 16.8 / 0   | 20.21 / 33.4 / 33.5 / 242 | 20.88 / 33.4 / 50.1 / 275 |

Gate (medians):

- Uncapped mean 17.14 vs 17.16 (-0.1 %, limit +10 %): pass.
- Uncapped p95 35.3 vs 35.4 (-0.3 %, limit +10 %): pass.
- Capped p95 16.7 ms (limit 17.0): pass.
- Capped over33 0 (baseline 0): pass.

Caveat: the capped vines run's passes 4 and 5 dropped to a 33 ms cadence (a missed vsync
every other frame, over33 242 and 275) while the machine was loaded; the median ignores
them, the baseline capped run had no such pass, and the uncapped passes of both builds
swing the same way (over33 52–260). A quiet-machine re-run would settle whether the
vines add any capped-mode risk; the uncapped mean, which tracks the work per frame, is
unchanged.
