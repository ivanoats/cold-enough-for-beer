# Is it cold enough to store beer outside?

[![Netlify Status](https://api.netlify.com/api/v1/badges/587dbd3a-d501-4721-b79e-f22c0a69e001/deploy-status)](https://app.netlify.com/projects/cold-enough-for-beer/deploys)

[ColdOut.beer](https://coldout.beer) uses the latest nearby National Weather Service observation to check for porch weather. Use browser geolocation or enter a U.S. ZIP code. The interface uses Astro, TypeScript, PandaCSS, and the [Verdant Design System](https://verdant-design.org).

The verdict uses the displayed Fahrenheit reading, rounded to hundredths. Switching to Celsius keeps the same verdict.

| Temperature | Verdict |
| --- | --- |
| 32°F or below | Bring it inside |
| Above 32°F and below 47°F | HELL YEAH! |
| 47°F through 50°F | Meh. |
| Above 50°F | Too warm! No way, José |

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

## Tests and CI

Run `npm test` to build the app and run its unit tests. For the full CI sequence:

```sh
npm run check
npm run build
npm run test:coverage
npx playwright install chromium
npm run test:a11y
npm run test:smoke
```

To check accessibility locally after installing Chromium, run `npm run build && npm run test:a11y`. Playwright starts an Astro preview of `dist/` and Pa11y checks the homepage over HTTP using HTML CodeSniffer and WCAG 2 AA. Accessibility errors and timeouts (30 seconds) fail the check. Rebuild after editing the site.

GitHub Actions runs these checks for pull requests and pushes to `main`. Coverage must reach at least 75% for statements, branches, functions, and lines across all application TypeScript in `src/lib/`, including files without tests. LCOV output is written to `coverage/lcov.info`. The smoke tests serve the production build and mock the external weather and ZIP APIs so the result is repeatable.
