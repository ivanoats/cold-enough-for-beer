// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { porchPhotos } from '../../src/lib/porch-photos'

let setVisible: (visible: boolean) => void
let motion: EventTarget & { matches: boolean }
const image = () => document.querySelector<HTMLImageElement>('.porch-photo img')!
const toggle = () => document.querySelector<HTMLButtonElement>('#porch-rotation-toggle')!

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  document.body.innerHTML = `
    <div class="porch-photo">
      <img src="/images/porches/craftsman-500.webp" alt="${porchPhotos[0].alt}">
      <button id="porch-rotation-toggle" hidden>Pause photos</button>
    </div>`
  motion = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', vi.fn(() => motion))
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: (entries: Pick<IntersectionObserverEntry, 'isIntersecting'>[]) => void) {
      setVisible = isIntersecting => callback([{ isIntersecting }])
    }
    observe() {}
  })
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('loads each scene in turn, and pauses while the frame is out of view', async () => {
  const decode = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('Image', function () { return Object.assign(document.createElement('img'), { decode }) })
  await import('../../src/lib/porch-rotation')
  await vi.advanceTimersByTimeAsync(6000)
  expect(decode).not.toHaveBeenCalled()
  setVisible(true)
  const seen = new Set([image().alt])
  for (let index = 0; index < 5; index++) {
    await vi.advanceTimersByTimeAsync(6000)
    seen.add(image().alt)
    expect(image().srcset).toMatch(/-320\.webp 320w, .*?-500\.webp 500w/)
    expect(image().fetchPriority).toBe('low')
  }
  expect(seen).toEqual(new Set(porchPhotos.map(photo => photo.alt)))
  setVisible(false)
  await vi.advanceTimersByTimeAsync(12000)
  expect(decode).toHaveBeenCalledTimes(5)
  setVisible(true)
  await vi.advanceTimersByTimeAsync(6000)
  expect(image().alt).toBe(porchPhotos[0].alt)
})

it('keeps the current image after a decode error and respects pause and reduced motion', async () => {
  const decode = vi.fn().mockRejectedValueOnce(new Error('Image unavailable')).mockResolvedValue(undefined)
  vi.stubGlobal('Image', function () { return Object.assign(document.createElement('img'), { decode }) })
  await import('../../src/lib/porch-rotation')
  setVisible(true)
  await vi.advanceTimersByTimeAsync(6000)
  expect(image().alt).toBe(porchPhotos[0].alt)

  toggle().click()
  expect(toggle().textContent).toBe('Resume photos')
  await vi.advanceTimersByTimeAsync(12000)
  expect(decode).toHaveBeenCalledOnce()
  toggle().click()
  await vi.advanceTimersByTimeAsync(6000)
  expect(image().alt).not.toBe(porchPhotos[0].alt)

  motion.matches = true
  motion.dispatchEvent(new Event('change'))
  expect(toggle().hidden).toBe(true)
  await vi.advanceTimersByTimeAsync(12000)
  expect(decode).toHaveBeenCalledTimes(2)
})
