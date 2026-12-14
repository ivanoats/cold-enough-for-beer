import { chromium, expect, test } from '@playwright/test'
import pa11y from 'pa11y'

test('Pa11y checks the built homepage against WCAG 2 AA', async ({ baseURL }) => {
  test.setTimeout(45_000)
  const { issues } = await pa11y(baseURL, {
    standard: 'WCAG2AA',
    timeout: 30_000,
    chromeLaunchConfig: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || chromium.executablePath(),
    },
  })
  expect(issues).toEqual([])
})
