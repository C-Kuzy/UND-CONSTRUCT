# Testing

Use Node.js 24 and install dependencies with `npm ci` before running these commands from the repository root.

```bash
npm test
npm run test:coverage
npm run build
```

- `npm run test:unit` checks routing, configuration, dependency freshness, and coverage edge cases.
- `npm run test:system` builds the site and runs Playwright against an isolated local preview. It checks the clock, headline, navigation, page transitions, and Dino game at mobile and desktop sizes.
- `npm run test:coverage` runs both suites and writes LCOV reports to `coverage/`. It requires at least 85% combined line and branch coverage across website JavaScript, `.github/scripts/`, and the build and test configurations, as well as 85% for each of `transitions.js`, `game.js`, `check-dependencies.js`, and `vite.config.js`.
- `npm run build` checks the ordinary production build without test instrumentation or source maps.

Playwright installs its matching Chromium shell when the system tests start. If Linux is missing browser libraries, run `npx playwright install --with-deps --only-shell chromium`. See [Playwright browser setup](https://playwright.dev/docs/browsers).

`npm run check:dependencies` compares direct dependencies with the npm registry and requires them to be no more than two stable releases behind the latest release.

Local Vite preview does not execute Vercel's redirect rules. Review the built pages locally, then use the route checks in [Deployment](./DEPLOYMENT.md) on a Vercel preview deployment.
