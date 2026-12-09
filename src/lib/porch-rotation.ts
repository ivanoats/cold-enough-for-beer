import { porchPhotos, porchPhotoSizes, porchPhotoSources } from './porch-photos'

const frame = document.querySelector<HTMLElement>('.porch-photo')!
const control = document.querySelector<HTMLButtonElement>('#porch-rotation-toggle')!
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const interval = 6000

// The first image is already in the HTML. Shuffle the other scenes in place.
const order = porchPhotos.slice(1)
for (let index = order.length - 1; index > 0; index--) {
  const other = Math.floor(Math.random() * (index + 1))
  ;[order[index], order[other]] = [order[other], order[index]]
}
order.push(porchPhotos[0])

let next = 0
let timer: number | undefined
let loading = false
let paused = reducedMotion.matches
let visible = false

function canRotate() {
  return !paused && !reducedMotion.matches && !document.hidden && navigator.onLine && visible
}

function schedule() {
  window.clearTimeout(timer)
  if (canRotate() && !loading) timer = window.setTimeout(rotate, interval)
}

async function rotate() {
  if (!canRotate()) return
  loading = true
  const photo = order[next]
  const { src, srcset } = porchPhotoSources(photo.name)
  const image = new Image()
  image.alt = photo.alt
  image.decoding = 'async'
  image.fetchPriority = 'low'
  image.style.objectPosition = photo.position
  image.sizes = porchPhotoSizes
  image.srcset = srcset
  image.src = src

  try {
    await image.decode()
    if (canRotate()) {
      frame.querySelector('img')!.replaceWith(image)
      next = (next + 1) % order.length
    }
  } catch {
    // Keep the current scene if the next one cannot be loaded.
    next = (next + 1) % order.length
  } finally {
    loading = false
    schedule()
  }
}

function syncControl() {
  control.hidden = reducedMotion.matches
  control.textContent = paused ? 'Resume photos' : 'Pause photos'
}

control.addEventListener('click', () => {
  paused = !paused
  syncControl()
  schedule()
})
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) paused = true
  syncControl()
  schedule()
})
document.addEventListener('visibilitychange', schedule)
window.addEventListener('online', schedule)
window.addEventListener('offline', schedule)
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  schedule()
}).observe(frame)

syncControl()
