import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const paths = (await readdir(dist, { recursive: true }))
  .filter((path) => /^(index\.html|manifest\.webmanifest|_astro\/.+\.(?:css|js)|images\/.+\.(?:png|webp))$/.test(path))
  // Precache the initial scene only. The rotation fetches other scenes on demand.
  .filter((path) => !path.startsWith('images/porches/') || path === 'images/porches/craftsman-320.webp')
  .sort()
const hash = createHash('sha256')
for (const path of paths) hash.update(await readFile(new URL(path, dist)))

const version = hash.digest('hex').slice(0, 16)
const files = paths.map((path) => path === 'index.html' ? '/' : `/${path}`)
await writeFile(new URL('sw.js', dist), `const prefix = 'coldout-shell-'
const cacheName = prefix + '${version}'
const shell = ${JSON.stringify(files)}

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
  } else if (url.pathname === '/images/porches/craftsman-500.webp') {
    event.respondWith(fetch(request).catch(async () =>
      (await caches.open(cacheName)).match('/images/porches/craftsman-320.webp')
    ))
  } else if (shell.includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(async (cache) =>
      (await cache.match(url.pathname)) ?? fetch(request)
    ))
  }
})
`)
