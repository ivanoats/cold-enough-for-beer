export const FREEZING_WARNING_F = 32
export const CUTOFF_F = 46

export type Unit = 'F' | 'C'
export type Coordinates = { latitude: number; longitude: number }
export type Reading = { celsius: number; place: string; observed: string }

type Station = { properties: { stationIdentifier: string; name: string } }
type Observation = { properties: { temperature: { value: number | null }; timestamp: string } }
type Point = { properties: { observationStations: string } }
type ZipResult = {
  places: { latitude: string; longitude: string; 'place name': string; 'state abbreviation': string }[]
}

export class WeatherError extends Error {}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new WeatherError(String(response.status))
  return response.json() as Promise<T>
}

export async function findZip(zip: string) {
  try {
    const { places } = await getJson<ZipResult>(`https://api.zippopotam.us/us/${zip}`)
    const place = places[0]
    if (!place) throw new WeatherError('404')
    return {
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      label: `${place['place name']}, ${place['state abbreviation']}`,
    }
  } catch (error) {
    if (error instanceof WeatherError && error.message === '404') {
      throw new WeatherError('That ZIP code wasn’t found. Check it and try again.')
    }
    throw new WeatherError('ZIP lookup is unavailable right now. Try using your location.')
  }
}

export async function currentWeather({ latitude, longitude }: Coordinates, label?: string): Promise<Reading> {
  const base = 'https://api.weather.gov'
  let point: Point
  try {
    point = await getJson<Point>(`${base}/points/${latitude.toFixed(4)},${longitude.toFixed(4)}`)
  } catch (error) {
    if (error instanceof WeatherError && error.message === '404') {
      throw new WeatherError('The National Weather Service doesn’t cover this location. Try a U.S. ZIP code.')
    }
    throw new WeatherError('The National Weather Service is unavailable right now. Try again shortly.')
  }

  try {
    const { features } = await getJson<{ features: Station[] }>(point.properties.observationStations)
    // Nearby stations can omit temperature, even when they report other conditions.
    // Start lookups together, then prefer the closest usable reading.
    const readings = features.slice(0, 3).map(async ({ properties }) => {
      try {
        const url = `${base}/stations/${encodeURIComponent(properties.stationIdentifier)}/observations/latest`
        const { properties: { temperature, timestamp } } = await getJson<Observation>(url)
        const age = Date.now() - Date.parse(timestamp)
        if (temperature.value === null || !Number.isFinite(temperature.value) || !Number.isFinite(age) || age > 3 * 60 * 60 * 1000) return null
        return { celsius: temperature.value, observed: timestamp, place: label ?? properties.name }
      } catch {
        return null
      }
    })
    for (const pending of readings) {
      const reading = await pending
      if (reading) return reading
    }
  } catch {
    throw new WeatherError('Weather stations are unavailable right now. Try again shortly.')
  }
  throw new WeatherError('No recent temperature was available nearby. Try again shortly.')
}

export function fahrenheit(celsius: number) {
  return celsius * 9 / 5 + 32
}

export function formatTemperature(celsius: number, unit: Unit) {
  const value = unit === 'F' ? fahrenheit(celsius) : celsius
  const formatted = new Intl.NumberFormat('en-US', { maximumFractionDigits: unit === 'F' ? 2 : 1 }).format(value)
  return `${formatted}°${unit}`
}

export function porchGuidance(unit: Unit) {
  const celsius = unit === 'C'
  const lower = celsius ? (FREEZING_WARNING_F - 32) * 5 / 9 : FREEZING_WARNING_F
  const upper = celsius ? formatTemperature((CUTOFF_F - 32) * 5 / 9, unit) : `${CUTOFF_F}°F`
  const freezing = `${lower}°${unit}`
  return {
    range: celsius ? `${lower} to ≈${upper}` : `${lower}–${upper}`,
    advice: `Above ${freezing} and up to ${celsius ? 'about ' : ''}${upper}. At ${freezing} or below, bring it inside.`,
  }
}
