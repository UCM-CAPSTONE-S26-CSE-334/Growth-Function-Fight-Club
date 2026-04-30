import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',

  // Each test gets 30 seconds; the fake-clock makes simulations instant
  // so in practice tests finish in well under a second each.
  timeout: 30_000,

  // list   → human-readable terminal output on every run
  // html   → playwright-report/index.html, always written, never auto-opened
  //          (open:'never' prevents Playwright from launching a browser tab in CI)
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],

  use: {
    baseURL: 'http://localhost:5000',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // Playwright starts (or reuses) the Express server automatically.
  // OPENROUTER_API_KEY is set to a dummy value because E2E tests intercept
  // the /AiResponse/ route in the browser before the server ever receives it,
  // so no real API calls are made.
  webServer: {
    command: 'node src/server.js',
    url: 'http://localhost:5000',
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
    env: {
      PORT: '5000',
      OPENROUTER_API_KEY: 'test-not-needed',
    },
  },
});
