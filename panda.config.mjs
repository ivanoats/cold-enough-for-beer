import { defineConfig } from '@pandacss/dev'
import { verdantPreset } from '@sustainablewebsites/verdant-design'

export default defineConfig({
  presets: ['@pandacss/dev/presets', verdantPreset],
  include: ['./src/**/*.{astro,ts}'],
  outdir: 'styled-system',
})
