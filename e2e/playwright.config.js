import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

/**
 * The browser test against the built demo: `npm run test:browser`
 * (CONTRIBUTING.md, "Browser test").
 *
 * One browser and no retries: while the test is not required, a run that fails
 * without a reason has to be seen, not hidden by a second attempt.
 */
export default defineConfig({
  testDir: '.',
  // Not `*.test.js` or `*.spec.js`: Vitest, started in the root, would take
  // the file for one of its own.
  testMatch: '*.e2e.js',
  outputDir: './results',
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL,
    // The demo follows the language of the browser.
    locale: 'en-US',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: `npm run preview --workspace=demo -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    url: BASE_URL,
    // Never test a server that serves something else on this port.
    reuseExistingServer: false
  }
});
