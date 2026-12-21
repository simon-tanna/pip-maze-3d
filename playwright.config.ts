import { defineConfig, devices } from '@playwright/test';

/** `DEV_PORT` (default 5180) runs e2e against this checkout's own dev server. */
const url = `http://localhost:${process.env['DEV_PORT'] ?? 5180}`;

/**
 * The `gpu` project's Chromium: real WebGL through ANGLE on Metal (never SwiftShader).
 * Uncapped by default (no frame-rate limit, no GPU vsync), so frame time measures the
 * GPU's work; `BENCH_CAPPED=1` keeps the display's frame-rate limit, as a player has it.
 */
const GPU_ARGS = [
  '--use-angle=metal',
  '--enable-gpu',
  '--ignore-gpu-blocklist',
  ...(process.env['BENCH_CAPPED'] === '1'
    ? []
    : ['--disable-gpu-vsync', '--disable-frame-rate-limit']),
];

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // One SwiftShader boot can take ~20 s under parallel workers; a spec may boot twice and walk.
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: url,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['bench.spec.ts', 'nfr.spec.ts', 'heroes.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        // Software WebGL so headless runs work without a GPU.
        launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
      },
    },
    {
      // `BENCH=1 pnpm exec playwright test --project=gpu bench`: the frame-time bench, alone.
      // `pnpm exec playwright test --project=gpu post-identity`: the post chain's pixel
      // identity on the real GPU (M2 ticket 01).
      // `NFR=1 pnpm exec playwright test --project=gpu nfr`: M2's NFR measurements (ticket 20).
      name: 'gpu',
      testMatch: ['bench.spec.ts', 'post-identity.spec.ts', 'nfr.spec.ts', 'heroes.spec.ts'],
      fullyParallel: false,
      use: {
        ...devices['Desktop Chrome'],
        // Full Chromium in new headless mode: the headless shell has no GPU process.
        channel: 'chromium',
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
        launchOptions: { args: GPU_ARGS },
      },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    url,
    reuseExistingServer: !process.env['CI'],
  },
});
