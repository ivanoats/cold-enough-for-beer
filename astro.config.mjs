import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://coldout.beer',
  build: { inlineStylesheets: 'never' },
})
