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

Playwright installs its matching Chromium shell when the system tests start. If Linux is missing browser libraries, run `./node_modules/.bin/playwright install --with-deps --only-shell chromium`. See [Playwright browser setup](https://playwright.dev/docs/browsers).

`npm run check:dependencies` compares direct dependencies with the npm registry and requires them to be no more than two stable releases behind the latest release.

Local Vite preview does not execute Vercel's redirect rules. Review the built pages locally, then use the route checks in [Deployment](./DEPLOYMENT.md) on a Vercel preview deployment.

## GitHub Actions

The workflow installs the locked dependencies without running package lifecycle scripts, then uses the installed Playwright binary to set up Chromium. It runs the coverage suite and ordinary production build on Node.js 24 for pushes and pull requests to LIVE and develop. It also checks dependency freshness for LIVE, and Dependabot schedules grouped weekly npm updates targeting that branch.

## SonarQube quality gate

The pipeline sends the LCOV reports to SonarQube and waits for the project's quality gate. The built-in Sonar way gate requires 80% coverage on new code; assign a custom gate with an 85% coverage condition for new and overall code if your plan supports it. Retain the desired reliability, security, and maintainability conditions, and disable the option that ignores coverage on small changes. Pull-request gates evaluate new-code conditions, while the local check also evaluates the complete tested codebase and enforces its own 85% minimum.

For SonarQube Cloud, use CI-based analysis and turn off automatic analysis in the project's **Administration → Analysis Method** settings. Automatic analysis cannot import the coverage reports and conflicts with the workflow scan. See [SonarQube Cloud JavaScript coverage](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/test-coverage/javascript-typescript-test-coverage).

The project key, organization key, and US region are set in `sonar-project.properties`. Update these values when using this template with another SonarQube Cloud project.

Make sure the project's main branch has an analysis, then analyze the pull request's target branch, such as `develop`. Install the [SonarScanner CLI](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/scanners/sonarscanner-cli), follow the connection instructions for the SonarQube project, and run the following from the target branch. The explicit settings also work when that branch does not yet contain `sonar-project.properties`:

```sh
npm run test:coverage
sonar-scanner \
  -Dsonar.projectKey=C-Kuzy_UND-CONSTRUCT \
  -Dsonar.organization=c-kuzy-osc-92 \
  -Dsonar.region=us \
  -Dsonar.branch.name=develop \
  -Dsonar.sources=web,.github,vite.config.js,playwright.config.js,package.json,package-lock.json \
  -Dsonar.tests=tests \
  -Dsonar.javascript.lcov.reportPaths=coverage/lcov.info,coverage/unit-lcov.info
```

For SonarQube Server, update the project settings and supply the server address with `-Dsonar.host.url=YOUR_SERVER_URL`. Replace `develop` with the pull request's target branch when needed, and confirm its analysis has completed before running the pull request. Branch and pull-request analysis require a supported edition or plan.