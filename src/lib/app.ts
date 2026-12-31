import { CUTOFF_F, FREEZING_WARNING_F, currentWeather, fahrenheit, findZip, formatTemperature, porchGuidance, WeatherError } from './weather'
import type { Coordinates, Reading, Unit } from './weather'

const locate = document.querySelector<HTMLButtonElement>('#locate')!
const form = document.querySelector<HTMLFormElement>('#zip-form')!
const zipInput = document.querySelector<HTMLInputElement>('#zip')!
const submit = form.querySelector<HTMLButtonElement>('button')!
const unitButtons = document.querySelectorAll<HTMLButtonElement>('button[data-unit]')
const readingPanel = document.querySelector<HTMLElement>('#reading')!
const guidancePanel = document.querySelector<HTMLElement>('.threshold')!
const actions = document.querySelector<HTMLElement>('.actions')!
const message = document.querySelector<HTMLElement>('#message')!
const messageText = document.querySelector<HTMLElement>('#message-text')!
const verdictText = document.querySelector<HTMLElement>('#verdict-text')!
const verdictPalm = document.querySelector<HTMLElement>('.verdict-palm')!
const install = document.querySelector<HTMLButtonElement>('#install')!
const storageKey = 'coldout-reading'

function readStorage(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}

function writeStorage(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* Storage may be disabled. */ }
}

function savedReading(): Reading | null {
  try {
    const value = JSON.parse(readStorage(storageKey) ?? 'null') as Reading | null
    if (value && Number.isFinite(value.celsius) && typeof value.place === 'string' && Number.isFinite(Date.parse(value.observed))) return value
  } catch { /* Ignore invalid or unavailable saved data. */ }
  return null
}

let unit: Unit = readStorage('coldout-unit') === 'C' ? 'C' : 'F'
let reading = savedReading()
let stored = Boolean(reading)

function render(animateVerdict = false) {
  const guidance = porchGuidance(unit)
  document.querySelector('#cutoff')!.textContent = guidance.range
  document.querySelector('#advice')!.textContent = guidance.advice
  for (const button of unitButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.unit === unit))
  }
  readingPanel.hidden = !reading || locate.disabled
  if (!reading || locate.disabled) return

  // Keep the first lookup ahead of the guide, then put the guide next to the result.
  if (actions.previousElementSibling !== guidancePanel) actions.before(guidancePanel)

  document.querySelector('#place')!.textContent = reading.place
  document.querySelector('#temperature')!.textContent = formatTemperature(reading.celsius, unit)
  const temperatureF = fahrenheit(reading.celsius)
  let mood = 'porch'
  let verdict = 'HELL YEAH!'
  if (temperatureF <= FREEZING_WARNING_F) {
    mood = 'cold'
    verdict = 'That beverage is beyond frosty, it’s ice!'
  } else if (temperatureF > CUTOFF_F + 1e-8) {
    mood = 'warm'
    verdict = ' Too warm! No way, José'
  }
  verdictPalm.hidden = mood !== 'warm'
  verdictText.textContent = verdict
  if (animateVerdict) readingPanel.dataset.animate = mood
  const observed = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(reading.observed))
  document.querySelector('#observed')!.textContent = `${stored ? 'Last saved reading' : 'Observed'} on ${observed}`
}

function showMessage(text: string, error = false) {
  message.dataset.error = String(error)
  messageText.textContent = text
  message.hidden = !text
}

function position(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new WeatherError('Location is unavailable in this browser. Enter a U.S. ZIP code.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(coords),
      ({ code }) => reject(new WeatherError(code === 1
        ? 'Location access was blocked. Enter a U.S. ZIP code instead.'
        : 'Your location couldn’t be found. Try again or enter a U.S. ZIP code.')),
      { timeout: 10000, maximumAge: 300000 },
    )
  })
}

async function check(label: string, getReading: () => Promise<Reading>) {
  if (locate.disabled) return
  if (!navigator.onLine) {
    showMessage('You’re offline. Reconnect to check the current temperature.', true)
    return
  }
  locate.disabled = submit.disabled = true
  readingPanel.hidden = true
  delete readingPanel.dataset.animate
  message.dataset.loading = 'true'
  showMessage(label)
  try {
    reading = await getReading()
    stored = false
    writeStorage(storageKey, JSON.stringify(reading))
    showMessage('')
  } catch (error) {
    stored = Boolean(reading)
    showMessage(error instanceof WeatherError ? error.message : 'The weather check failed. Try again shortly.', true)
  } finally {
    locate.disabled = submit.disabled = false
    delete message.dataset.loading
    render(!stored)
  }
}

document.querySelector('#replay-verdict')!.addEventListener('click', () => {
  delete readingPanel.dataset.animate
  // Commit the reset so the same CSS animation can start again.
  void readingPanel.offsetWidth
  render(true)
})

for (const button of unitButtons) {
  button.addEventListener('click', () => {
    unit = button.dataset.unit === 'C' ? 'C' : 'F'
    writeStorage('coldout-unit', unit)
    render()
  })
}

locate.addEventListener('click', () => void check('Finding your location…', async () => {
  const coordinates = await position()
  showMessage('Checking nearby weather stations…')
  return currentWeather(coordinates)
}))

form.addEventListener('submit', (event) => {
  event.preventDefault()
  const zip = zipInput.value
  void check('Checking weather for this ZIP code…', async () => {
    const place = await findZip(zip)
    return currentWeather(place, place.label)
  })
})

const share = document.querySelector<HTMLButtonElement>('#share')!
const shareStatus = document.querySelector<HTMLElement>('#share-status')!
const shareData = {
  title: 'ColdOut.beer',
  text: 'Is it cold enough for beer outside?',
  url: 'https://coldout.beer/',
}

share.hidden = false
share.addEventListener('click', async () => {
  shareStatus.textContent = ''
  if (navigator.share && (navigator.canShare?.(shareData) ?? true)) {
    try {
      await navigator.share(shareData)
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }

  try {
    await navigator.clipboard.writeText(shareData.url)
    shareStatus.textContent = 'Link copied.'
  } catch {
    shareStatus.textContent = `Copy this link to share it: ${shareData.url}`
  }
})

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>
}

let installPrompt: InstallPrompt | undefined
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  installPrompt = event as InstallPrompt
  install.hidden = false
})
install.addEventListener('click', async () => {
  const prompt = installPrompt
  installPrompt = undefined
  install.hidden = true
  await prompt?.prompt()
})
window.addEventListener('appinstalled', () => {
  installPrompt = undefined
  install.hidden = true
})

render()
if (!navigator.onLine) showMessage('You’re offline. Reconnect to check the current temperature.')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // A restricted browser can still use the online temperature checker.
  const initialPhoto = document.querySelector<HTMLImageElement>('.porch-photo img')!
  void navigator.serviceWorker.register('/sw.js').then(async () => {
    await initialPhoto.decode()
    const { active } = await navigator.serviceWorker.ready
    active?.postMessage({ type: 'cache-initial-porch-photo', url: initialPhoto.currentSrc })
  }).catch(() => {})
}
