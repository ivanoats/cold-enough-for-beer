import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.{ts,mjs}',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4319',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4319 --ignore-lock',
    url: 'http://127.0.0.1:4319/',
  },
})
