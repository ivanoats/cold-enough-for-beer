import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function mockWeather(page: Page, celsius: number) {
  await page.route('https://api.zippopotam.us/us/98101', route => route.fulfill({
    json: { places: [{ latitude: '47.6062', longitude: '-122.3321', 'place name': 'Seattle', 'state abbreviation': 'WA' }] },
  }))
  await page.route('https://api.weather.gov/points/*', route => route.fulfill({
    json: { properties: { observationStations: 'https://api.weather.gov/test-stations' } },
  }))
  await page.route('https://api.weather.gov/test-stations', route => route.fulfill({
    json: { features: [{ properties: { stationIdentifier: 'TEST', name: 'Seattle test station' } }] },
  }))
  await page.route('https://api.weather.gov/stations/TEST/observations/latest', route => route.fulfill({
    json: { properties: { temperature: { value: celsius }, timestamp: new Date().toISOString() } },
  }))
}

test('mobile ZIP lookup, settings, and offline reload', async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 820 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockWeather(page, 4)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Is it cold enough for beer?' })).toBeVisible()
  await expect(page.locator('.porch-photo img')).toBeVisible()
  expect(await page.locator('.porch-photo img').evaluate(img => (img as HTMLImageElement).decode().then(() => true))).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await expect(page.locator('.actions ~ .threshold')).toBeVisible()

  await page.getByLabel('Or enter a U.S. ZIP code').fill('98101')
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(page.locator('#place')).toHaveText('Seattle, WA')
  await expect(page.locator('#verdict')).toBeVisible()
  await expect(page.locator('#verdict-text')).toHaveText('HELL YEAH!')
  await expect(page.locator('#temperature')).toHaveText('39.2°F')
  await expect(page.locator('.weather + .threshold + .actions')).toBeVisible()
  await expect(page.locator('#advice')).toBeInViewport()

  await page.getByRole('button', { name: 'Celsius' }).click()
  await expect(page.locator('#temperature')).toHaveText('4°C')
  await expect(page.locator('#advice')).toContainText('≈8.3°C to 10°C')
  await page.getByText('Dark', { exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme-resolved', 'dark')

  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await page.waitForFunction(async () => {
    const photo = document.querySelector<HTMLImageElement>('.porch-photo img')!
    return Boolean(await caches.match(new URL(photo.currentSrc).pathname))
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Last saved reading', { exact: false })).toBeVisible()
  await page.locator('.porch-photo img').evaluate(img => (img as HTMLImageElement).decode())
  await expect(page.locator('#temperature')).toHaveText('4°C')
  await expect(page.locator('#advice')).toContainText('≈8.3°C to 10°C')
  await expect(page.locator('html')).toHaveAttribute('data-theme-resolved', 'dark')
})

test('a long saved temperature fits above the verdict on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.addInitScript(() => {
    localStorage.setItem('coldout-reading', JSON.stringify({
      celsius: -39.13, place: 'Seattle-Tacoma International Airport, Washington', observed: new Date().toISOString(),
    }))
  })
  await page.goto('/')
  const temperature = page.locator('#temperature')
  await expect(temperature).toHaveText('-38.43°F')
  await expect(temperature).toBeInViewport({ ratio: 1 })
  const value = await temperature.boundingBox()
  const verdict = await page.locator('#verdict').boundingBox()
  expect(value!.y + value!.height).toBeLessThanOrEqual(verdict!.y)
})

test('geolocation shows the freezing verdict', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 47.6062, longitude: -122.3321 })
  await mockWeather(page, 0)
  await page.goto('/')
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.locator('#place')).toHaveText('Seattle test station')
  await expect(page.locator('#temperature')).toHaveText('32°F')
  await expect(page.locator('#verdict-text')).toHaveText('That beverage is beyond frosty, it’s ice!')
})

test('a station reading of 7.78°C displays 46°F and gets the porch verdict', async ({ page }) => {
  await mockWeather(page, 7.78)
  await page.goto('/')
  await page.locator('#zip').fill('98101')
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(page.locator('#temperature')).toHaveText('46°F')
  await expect(page.locator('#verdict-text')).toHaveText('HELL YEAH!')
})

test('an unknown ZIP shows an error and can be retried', async ({ page }) => {
  await mockWeather(page, 10)
  await page.route('https://api.zippopotam.us/us/00000', route => route.fulfill({ status: 404 }))
  await page.goto('/')
  const zip = page.getByLabel('Or enter a U.S. ZIP code')
  const check = page.getByRole('button', { name: 'Check', exact: true })
  await zip.fill('00000')
  await check.click()
  await expect(page.locator('#message')).toContainText('That ZIP code wasn’t found')
  await expect(check).toBeEnabled()
  await zip.fill('98101')
  await check.click()
  await expect(page.locator('#temperature')).toHaveText('50°F')
  await expect(page.locator('#verdict-text')).toHaveText("Meh. - your beer won't be warm, but it won't be cold")
  await expect(page.locator('#reading')).toHaveAttribute('data-animate', 'meh')
})
