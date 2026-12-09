# Is it cold enough to store beer outside?

[ColdOut.beer](https://coldout.beer) uses the latest nearby National Weather Service observation to check for porch weather above 32°F and up to 46°F. Use browser geolocation or enter a U.S. ZIP code. The interface uses Astro, TypeScript, PandaCSS, and the [Verdant Design System](https://verdant-design.org).

Use Node.js 24.

```sh
npm ci
npm run dev
npm run check
npm run build
npm run preview
```

The Astro entry point is `src/pages/index.astro`. Deploy the static production build from `dist/`. Service-worker registration runs only in the production build and requires HTTPS or localhost. After a successful visit, the installed app can open offline and show the last saved reading with its observation time. A new weather check requires an internet connection.

ZIP lookups use Zippopotam.us. Coordinates go to the National Weather Service for the weather check. The browser stores the unit preference and latest displayed observation locally.
