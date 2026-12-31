// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { currentWeather, findZip, WeatherError } from '../../src/lib/weather'

vi.mock('../../src/lib/weather', { spy: true })

const html = readFileSync('dist/index.html', 'utf8')
const reading = { celsius: 4, observed: '2026-01-01T12:00:00.000Z', place: 'Seattle, WA' }
const element = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!

beforeEach(() => {
  vi.resetModules()
  vi.resetAllMocks()
  document.documentElement.innerHTML = html
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it.each([
  [0, 'That beverage is beyond frosty, it’s ice!'],
  [(46 - 32) * 5 / 9, 'HELL YEAH!'],
  [7.78, 'HELL YEAH!'],
  [7.8, 'HELL YEAH!'],
  [9, "Meh. - your beer won't be warm, but it won't be cold"],
  [11, 'Too warm! No way, José'],
])('renders a saved verdict at %s°C and allows replay', async (celsius, verdict) => {
  localStorage.setItem('coldout-reading', JSON.stringify({ ...reading, celsius }))
  await import('../../src/lib/app')
  expect(element('#verdict-text').textContent?.trim()).toBe(verdict)
  expect(element('.verdict-palm').hidden).toBe(celsius !== 11)
  expect(element('#observed').textContent).toContain('Last saved reading')
  expect(element('#reading').dataset.animate).toBeUndefined()
  element('#replay-verdict').click()
  expect(element('#reading').dataset.animate).toBeDefined()
  element('[data-unit="C"]').click()
  expect(element('#verdict-text').textContent?.trim()).toBe(verdict)
  expect(element('#cutoff').textContent).toBe('0°C to ≈7.8°C')
  expect(element('[data-unit="C"]').getAttribute('aria-pressed')).toBe('true')
  expect(localStorage.getItem('coldout-unit')).toBe('C')
})

it('checks a ZIP code, announces the lookup, and saves the reading', async () => {
  const place = { latitude: 47, longitude: -122, label: 'Seattle, WA' }
  vi.mocked(findZip).mockResolvedValue(place)
  vi.mocked(currentWeather).mockResolvedValue(reading)
  localStorage.setItem('coldout-reading', 'malformed')
  await import('../../src/lib/app')
  expect(element('#reading').hidden).toBe(true)
  element<HTMLInputElement>('#zip').value = '98101'
  element('#zip-form').dispatchEvent(new Event('submit', { cancelable: true }))
  expect(element('#message').dataset.loading).toBe('true')
  expect(element<HTMLButtonElement>('#locate').disabled).toBe(true)
  await vi.waitFor(() => expect(element('#reading').hidden).toBe(false))
  expect(findZip).toHaveBeenCalledWith('98101')
  expect(currentWeather).toHaveBeenCalledWith(place, place.label)
  expect(element('#temperature').textContent).toBe('39.2°F')
  expect(element('#message').hidden).toBe(true)
  expect(JSON.parse(localStorage.getItem('coldout-reading')!)).toEqual(reading)
})

it('keeps the porch advice in the selected unit even before a lookup', async () => {
  localStorage.setItem('coldout-unit', 'C')
  await import('../../src/lib/app')
  expect(element('#cutoff').textContent).toBe('0°C to ≈7.8°C')
  expect(element('#advice').textContent).toBe('At 0°C or below, bring it inside. ≈8.3°C to 10°C is “Meh.” Above 10°C is too warm.')
  element('[data-unit="F"]').click()
  expect(element('#cutoff').textContent).toBe('32–46°F')
  expect(element('#advice').textContent).toBe('At 32°F or below, bring it inside. 47–50°F is “Meh.” Above 50°F is too warm.')
})

it.each([1, 2])('handles geolocation error %s and restores the controls', async code => {
  vi.stubGlobal('navigator', {
    onLine: true,
    geolocation: { getCurrentPosition: (_success: unknown, fail: (error: { code: number }) => void) => fail({ code }) },
  })
  await import('../../src/lib/app')
  element('#locate').click()
  await vi.waitFor(() => expect(element('#message').dataset.error).toBe('true'))
  expect(element('#message-text').textContent).toContain(code === 1 ? 'blocked' : 'couldn’t be found')
  expect(element<HTMLButtonElement>('#locate').disabled).toBe(false)
})

it('looks up the browser position and restores a saved result after a weather error', async () => {
  const coords = { latitude: 47, longitude: -122 }
  vi.stubGlobal('navigator', {
    onLine: true,
    geolocation: { getCurrentPosition: (ok: (position: { coords: typeof coords }) => void) => ok({ coords }) },
  })
  localStorage.setItem('coldout-reading', JSON.stringify(reading))
  vi.mocked(currentWeather).mockRejectedValue(new WeatherError('Station unavailable'))
  await import('../../src/lib/app')
  element('#locate').click()
  await vi.waitFor(() => expect(element('#message-text').textContent).toBe('Station unavailable'))
  expect(currentWeather).toHaveBeenCalledWith(coords)
  expect(element('#reading').hidden).toBe(false)
})

it('shows an offline message without requesting weather', async () => {
  vi.stubGlobal('navigator', { onLine: false })
  await import('../../src/lib/app')
  element('#locate').click()
  expect(element('#message-text').textContent).toContain('You’re offline')
  expect(currentWeather).not.toHaveBeenCalled()
})

it('uses native sharing and does not copy the link after cancellation', async () => {
  const share = vi.fn().mockRejectedValue(new DOMException('Canceled', 'AbortError'))
  const writeText = vi.fn()
  vi.stubGlobal('navigator', { onLine: true, share, canShare: () => true, clipboard: { writeText } })
  await import('../../src/lib/app')
  element('#share').click()
  await vi.waitFor(() => expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://coldout.beer/' })))
  expect(writeText).not.toHaveBeenCalled()
})

it.each([true, false])('offers a link when clipboard access is %s', async allowed => {
  const writeText = allowed ? vi.fn().mockResolvedValue(undefined) : vi.fn().mockRejectedValue(new Error('Denied'))
  vi.stubGlobal('navigator', { onLine: true, clipboard: { writeText } })
  await import('../../src/lib/app')
  element('#share').click()
  await vi.waitFor(() => expect(element('#share-status').textContent)
    .toBe(allowed ? 'Link copied.' : 'Copy this link to share it: https://coldout.beer/'))
})

it('exposes an available installation prompt and registers the production service worker', async () => {
  const register = vi.fn().mockResolvedValue({})
  const postMessage = vi.fn()
  const image = element<HTMLImageElement>('.porch-photo img')
  const url = 'https://coldout.beer/images/porches/craftsman-320.webp'
  Object.defineProperties(image, {
    decode: { value: vi.fn().mockResolvedValue(undefined) },
    currentSrc: { value: url },
  })
  vi.stubEnv('PROD', true)
  vi.stubGlobal('navigator', {
    onLine: true,
    serviceWorker: { register, ready: Promise.resolve({ active: { postMessage } }) },
  })
  await import('../../src/lib/app')
  expect(register).toHaveBeenCalledWith('/sw.js')
  await vi.waitFor(() => expect(postMessage).toHaveBeenCalledWith({ type: 'cache-initial-porch-photo', url }))
  const prompt = vi.fn().mockResolvedValue(undefined)
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt })
  window.dispatchEvent(event)
  expect(element('#install').hidden).toBe(false)
  element('#install').click()
  expect(prompt).toHaveBeenCalledOnce()
  window.dispatchEvent(new Event('appinstalled'))
  expect(element('#install').hidden).toBe(true)
})
