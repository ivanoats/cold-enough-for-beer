import { afterEach, describe, expect, it, vi } from 'vitest'
import { currentWeather, fahrenheit, findZip, formatTemperature, porchVerdict } from '../../src/lib/weather'

const coordinates = { latitude: 47.6062, longitude: -122.3321 }
const stationsUrl = 'https://api.weather.gov/test-stations'
const timestamp = new Date().toISOString()

afterEach(() => vi.unstubAllGlobals())

describe('ZIP lookup', () => {
  it('converts the returned coordinates and formats the place', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ places: [{
      latitude: '47.6062', longitude: '-122.3321', 'place name': 'Seattle', 'state abbreviation': 'WA',
    }] }))
    vi.stubGlobal('fetch', fetch)
    await expect(findZip('98101')).resolves.toEqual({ ...coordinates, label: 'Seattle, WA' })
    expect(fetch).toHaveBeenCalledWith('https://api.zippopotam.us/us/98101', expect.objectContaining({ signal: expect.any(AbortSignal) }))
  })

  it.each([404, 503])('reports ZIP service status %s', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status })))
    await expect(findZip('00000')).rejects.toThrow(status === 404 ? 'wasn’t found' : 'unavailable')
  })

  it('treats a result without a place as unknown', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ places: [] })))
    await expect(findZip('00000')).rejects.toThrow('wasn’t found')
  })
})

describe('station observations', () => {
  function mockStations(observations: Record<string, () => Response | Promise<Response>>) {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/points/')) return Response.json({ properties: { observationStations: stationsUrl } })
      if (url === stationsUrl) return Response.json({
        features: Object.keys(observations).map(name => ({ properties: { stationIdentifier: name, name } })),
      })
      return observations[url.split('/')[4]]()
    }))
  }

  function reading(celsius: number | null, observed = timestamp) {
    return Response.json({ properties: { temperature: { value: celsius }, timestamp: observed } })
  }

  it('returns the closest usable reading without waiting for a stalled farther request', async () => {
    mockStations({ near: () => reading(5), far: () => new Promise(() => {}) })
    await expect(currentWeather(coordinates)).resolves.toEqual({ celsius: 5, place: 'near', observed: timestamp })
  })

  it('skips missing and stale readings and uses the caller’s place label', async () => {
    mockStations({
      missing: () => reading(null),
      stale: () => reading(3, '2000-01-01T00:00:00.000Z'),
      fresh: () => reading(1),
      ignored: () => { throw new Error('The fourth station should never be requested') },
    })
    await expect(currentWeather(coordinates, 'Seattle, WA')).resolves.toEqual({
      celsius: 1, place: 'Seattle, WA', observed: timestamp,
    })
    expect(fetch).toHaveBeenCalledTimes(5)
  })

  it('reports when no recent reading survives a failed and an invalid station response', async () => {
    mockStations({ failed: () => new Response(null, { status: 500 }), invalid: () => reading(2, 'invalid') })
    await expect(currentWeather(coordinates)).rejects.toThrow('No recent temperature')
  })

  it.each([404, 500])('reports points service status %s', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status })))
    await expect(currentWeather(coordinates)).rejects.toThrow(status === 404 ? 'doesn’t cover' : 'unavailable')
  })

  it('reports a failed station list', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({ properties: { observationStations: stationsUrl } }))
      .mockResolvedValueOnce(new Response(null, { status: 503 })))
    await expect(currentWeather(coordinates)).rejects.toThrow('Weather stations are unavailable')
  })
})

it('formats Fahrenheit and Celsius with their expected precision', () => {
  expect(fahrenheit(0)).toBe(32)
  expect(formatTemperature(7.8, 'F')).toBe('46.04°F')
  expect(formatTemperature(7.8, 'C')).toBe('7.8°C')
})

it.each([
  [32, 'cold'],
  [32.01, 'porch'],
  [46, 'porch'],
  [46.99, 'porch'],
  [47, 'meh'],
  [50, 'meh'],
  [50.01, 'warm'],
  [51, 'warm'],
])('matches the verdict to the displayed %s°F', (degrees, expected) => {
  const celsius = (degrees - 32) * 5 / 9
  expect(formatTemperature(celsius, 'F')).toBe(`${degrees}°F`)
  expect(porchVerdict(celsius)).toBe(expected)
})
