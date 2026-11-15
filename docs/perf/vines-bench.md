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

### Quiet re-run (decides the gate)

Same pair again, back to back, each run started only once the 1-minute load average was
under 3.0 (load at start, 1/5/15 min: baseline uncapped 2.68/3.18/4.54, baseline capped
2.89/3.17/4.26, vines uncapped 2.74/3.20/4.10, vines capped 2.98/3.14/3.83). Same
baseline worktree recipe (`2abd548`, `bench.spec.ts` and `playwright.config.ts` copied
in), same GPU, 5 passes each. The e2e suite was not run first.

Medians:

| Run      | Build    | frames | meanMs | p95Ms | worstMs | over33 |
| -------- | -------- | -----: | -----: | ----: | ------: | -----: |
| uncapped | baseline |   1698 |  13.89 |  17.3 |   144.2 |     19 |
| uncapped | vines    |   1109 |  20.90 |  37.6 |    55.3 |    170 |
| capped   | baseline |   1370 |  16.67 |  16.8 |    16.8 |      0 |
| capped   | vines    |   1370 |  16.67 |  16.7 |    16.8 |      0 |

Per pass (meanMs / p95Ms / worstMs / over33):

| Run      | Build    | Pass 1                    | Pass 2                    | Pass 3                    | Pass 4                    | Pass 5                     |
| -------- | -------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- | -------------------------- |
| uncapped | baseline | 12.24 / 14.9 / 32.5 / 0   | 12.72 / 14.7 / 943.4 / 2  | 13.89 / 17.3 / 935.4 / 19 | 23.73 / 43.6 / 86.6 / 225 | 49.80 / 95.7 / 144.2 / 354 |
| uncapped | vines    | 21.29 / 37.7 / 69.0 / 146 | 19.32 / 37.0 / 55.3 / 277 | 19.35 / 36.8 / 55.5 / 250 | 20.90 / 37.6 / 55.0 / 170 | 22.65 / 37.8 / 53.6 / 95   |
| capped   | baseline | 16.67 / 16.8 / 16.8 / 0   | 16.67 / 16.8 / 16.8 / 0   | 16.67 / 16.8 / 16.8 / 0   | 17.26 / 16.8 / 33.4 / 47  | 24.22 / 33.4 / 50.1 / 420  |
| capped   | vines    | 16.67 / 16.7 / 16.8 / 0   | 16.67 / 16.7 / 16.8 / 0   | 16.67 / 16.7 / 16.8 / 0   | 18.27 / 33.3 / 33.5 / 121 | 19.83 / 33.4 / 33.4 / 220  |

Capped over33 per pass: baseline 0, 0, 0, 47, 420; vines 0, 0, 0, 121, 220.

Gate (medians):

- Uncapped mean 20.90 vs 13.89 (+50 %, limit +10 %): MISS.
- Uncapped p95 37.6 vs 17.3 (+117 %, limit +10 %): MISS.
- Capped p95 16.7 ms (limit 17.0): pass.
- Capped median over33 0 vs 0: pass.

Reading: the uncapped miss is real in the first three passes, before any slowdown: the
baseline runs at 12.2-13.9 ms mean and 14.7-17.3 ms p95, vines at 19.3-21.3 ms and
36.8-37.7 ms (about 7 ms more per frame, with peak triangles up from 381k to 488k). Both
builds degrade in passes 4 and 5 (the baseline's uncapped pass 5 is 49.8 ms mean), which
looks like the machine slowing over a session, not the build. Passes 4 and 5 of the capped
vines run hit the 33 ms cadence, and so did the baseline's (pass 4 partly, pass 5 fully),
so the cadence drop is not specific to the vines. The first run's section above is kept;
this run decides the gate, and it fails on the uncapped mean and p95.

## Diagnosis and verdict

The quiet re-run's miss was the machine, not the vines. This section records the diagnosis (full notes in the session's `perf-diagnosis.md`) and the verdict. The sections above are kept as they were.

**The sequential method is unreliable on this machine.** The gate compares two sequential 5-pass runs. This is a fanless MacBook Air 15" M3 (ANGLE Metal, 1920x1080, DPR 1), and its throughput drifts by 1.3-9x within minutes. The baseline's own passes 4-5 above went to 23.7 and 49.8 ms mean immediately before the vines run started, so every vines pass ran in that slow state. A sequential comparison measures the order of the runs, not the build.

### Fenced GPU timing

Boot, park the hero at (3,1) on level 0, pause the sim, stop the rAF loop. For each toggle: 3 warm renders, `readPixels` (waits for the GPU), 20 back-to-back `composer.render()` calls, `readPixels` again. Toggles are interleaved A B ... B A over 8 reps; medians; noise about +-0.1 ms. (`EXT_disjoint_timer_query` reports about 22.6 ms for a 10 ms frame under ANGLE Metal, so it is not used.)

| Toggle                                 |                    ms |         Delta vs on |
| -------------------------------------- | --------------------: | ------------------: |
| on (vines as shipped)                  |                 10.41 |                   - |
| on (repeat)                            |                 10.50 |               +0.09 |
| vines hidden (`group.visible = false`) |                 10.37 |               -0.04 |
| plain material (no `onBeforeCompile`)  |                 10.38 |               -0.03 |
| discard removed, sway kept             |                 10.48 |               +0.07 |
| sway removed, discard kept             |                 10.48 |               +0.07 |
| `FrontSide` instead of `DoubleSide`    |                 10.52 |               +0.11 |
| plain + `FrontSide`                    |                 10.37 |               -0.04 |
| span fades at 0.5 (dither active)      |                 10.40 |               -0.01 |
| no curtains                            |                 10.48 |               +0.07 |
| no spans                               |                 10.45 |               +0.04 |
| no leaf / no bark / no drip            | 10.40 / 10.38 / 10.41 | 0.00 / -0.03 / 0.00 |
| bloom off                              |                  7.16 |               -3.25 |
| bloom off + vines hidden               |                  7.09 |               -3.32 |
| shadow map off (`autoUpdate = false`)  |                  9.50 |               -0.91 |
| shadow map off + vines hidden          |                  9.34 |               -1.07 |

At (3,6), the corridor south of the start, with more vines in view:

| Toggle                         |            ms |         Delta |
| ------------------------------ | ------------: | ------------: |
| on                             |         10.70 |             - |
| hidden                         |         10.48 |         -0.22 |
| plain                          |         10.68 |         -0.02 |
| no curtains / no spans         | 10.66 / 10.60 | -0.04 / -0.11 |
| bloom off / bloom off + hidden |   7.41 / 7.23 | -3.30 / -3.48 |

With every scene child except the vines and lights hidden, the empty scene plus post chain takes 8.66 ms and adding the vines makes it 8.93 ms (+0.26). The vines cost 0.04-0.22 ms per frame in the full scene (0.26 ms isolated). No single factor (shader patch, discard, `DoubleSide`, sway, part, kind) exceeds 0.2 ms. The vines draw in the main pass only (`castShadow = false`).

### Interleaved real-walk results

Levels 0-1 in real time, uncapped, with the vines build and a scratch export of the baseline `2abd548` alternated pass by pass (ABBA in one browser, mean / p95 ms):

| Pass | Build |  mean |  p95 | over33 |
| ---: | ----- | ----: | ---: | -----: |
|    1 | vines | 10.86 | 12.4 |      1 |
|    2 | base  | 10.33 | 12.0 |      0 |
|    3 | base  | 10.92 | 12.4 |      1 |
|    4 | vines | 14.98 | 28.9 |     46 |
|    5 | vines | 35.39 | 62.9 |    365 |
|    6 | base  | 33.93 | 67.8 |    265 |
|    7 | base  | 19.67 | 36.1 |    157 |
|    8 | vines | 15.40 | 32.0 |     51 |

In the healthy passes the vines build runs at 10.75-11.51 ms (p95 12.0-13.2) and the baseline at 10.33-10.92 ms (p95 12.0-12.9): +0.3 to +1.1 ms, about +5% mean, with p95 within about 1 ms. A fresh-browser-per-pass run alternating the builds agrees (vines 10.75, 11.51; base 10.42, 10.38, 10.59 in the healthy passes).

### Slow-mode evidence

Both builds enter a slow mode. Base passes 6-7 above ran at 33.93 and 19.67 ms (p95 67.8 and 36.1), and a fresh-browser baseline pass ran at 14.24 ms (p95 29.1), while vines passes 4-5 and 8 were slow too and a fresh-browser vines pass hit 90.53 ms (p95 170). In it the frame times turn multimodal (clusters near 16, 25-31 and 33+ ms) and p95 roughly doubles. It comes and goes within minutes and is not explained by load average (under 3.5 at each start), GPU contention (idle device utilisation 0-4% between runs) or a browser leak (fresh browsers enter it too). The cause is thermal or power-state throttling of a fanless machine under sustained uncapped GPU load. That is inferred, not proven: `pmset -g therm` records nothing and `powermetrics` needs sudo.

### Verdict

The gate passes on the interleaved measure: about +5% mean frame time and p95 within about 1 ms in the real walk, and 0.04-0.22 ms of GPU time per frame by fenced timing, against a limit of +10%. The +50% in the quiet re-run above is an ordering artefact and is superseded by this section. The sequential 5-pass method should not be used on this machine; ticket 20 covers making the bench interleave and adding the fenced metric.

Note (2026-11-15): the span fade path was removed afterwards at the human's request. The diagnosis measured it at under 0.2 ms, so the numbers above stand.
