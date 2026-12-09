import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const paths = (await readdir(dist, { recursive: true }))
  .filter((path) => /^(index\.html|manifest\.webmanifest|_astro\/.+\.(?:css|js)|images\/.+\.(?:png|webp))$/.test(path))
  .sort()
const hash = createHash('sha256')
for (const path of paths) hash.update(await readFile(new URL(path, dist)))

const version = hash.digest('hex').slice(0, 16)
const files = paths
  .filter((path) => !path.startsWith('images/porches/'))
  .map((path) => path === 'index.html' ? '/' : `/${path}`)
await writeFile(new URL('sw.js', dist), `const prefix = 'coldout-shell-'
const cacheName = prefix + '${version}'
const shell = ${JSON.stringify(files)}
const initialPhotos = ['/images/porches/craftsman-320.webp', '/images/porches/craftsman-500.webp']

async function cachePhoto(path) {
  const cache = await caches.open(cacheName)
  if (await cache.match(path)) return
  // The page has already decoded this candidate. Reuse its HTTP cache entry.
  const response = await fetch(path, { cache: 'force-cache', mode: 'no-cors' })
  if (response.ok) await cache.put(path, response)
}

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'cache-initial-porch-photo' || typeof event.data.url !== 'string') return
  const path = initialPhotos.find((candidate) => new URL(candidate, self.location.origin).href === event.data.url)
  if (path) event.waitUntil(cachePhoto(path).catch(() => {}))
})

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(shell.map((path) => new Request(path, { cache: 'reload' })))
  ))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter((name) => name.startsWith(prefix) && name !== cacheName)
      .map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(cacheName)).match('/')))
  } else if (initialPhotos.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName)
      const cached = await cache.match(url.pathname)
      if (cached) return cached
      try {
        const response = await fetch(request)
        if (response.ok) await cache.put(url.pathname, response.clone())
        return response
      } catch {
        const other = initialPhotos.find((path) => path !== url.pathname)
        return (await cache.match(other)) ?? Response.error()
      }
    })())
  } else if (shell.includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(async (cache) =>
      (await cache.match(url.pathname)) ?? fetch(request)
    ))
  }
})
`)
