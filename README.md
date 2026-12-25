<div align="center">

# **UNDER CONSTRUCTION TEMPLATE**

| **PROJECT SUPPORT** | **PROJECT CREATED** | **LAST UPDATED** | **VERSION** |
| --- | --- | --- | --- |
| C-Kuzy UC Applications | January 8, 2026 | December 24, 2026 | [1.0.0](./package.json) |

A customizable Coming Soon page for a website that is still being built.

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat&logo=vite&logoColor=white)](https://vite.dev/)
[![Vercel](https://img.shields.io/badge/Hosting-Vercel-000000?style=flat&logo=vercel&logoColor=white)](https://vercel.com/)
[![Website status](https://img.shields.io/website?url=https%3A%2F%2Fckouznetsov.vercel.app%2F&label=Status&up_message=Live&up_color=0fff01&down_message=Down&down_color=fd0f0f&style=flat)](https://ckouznetsov.vercel.app/)
[![License: C-Kuzy Solutions EULA](https://img.shields.io/badge/License-EULA-orange.svg)](./LICENSE)

</div>

## **OVERVIEW**

This template gives visitors a live place to land while a website is taking shape. Replace the example branding, links, and page content with the details for the project you plan to launch.

The homepage keeps **Website Coming Soon** on screen with a glitch effect and a local date and time clock. It also includes a T-Rex Dino game and dedicated EULA and FAQ pages. The clock is informational; it does not control a release date or transition to another slide.

The idea began with wanting to build anticipation while taking the time needed to put a project together. What started as a single placeholder became a reusable, multi-page site with its own build, tests, and deployment configuration.

## **FEATURES**

- **A Glitch Styled `Website Coming Soon` Headline** with colored glitch accents and reduced-motion support.
- **Local date and time** on the homepage and Dino page.
- **T-Rex Dino game** with keyboard and touch controls, background colors, and speed settings.
- **EULA and FAQ pages** explaining the template's licensing terms and common questions.
- **Responsive layout** for mobile and desktop, built with Vite and Tailwind CSS.
- **Vercel-ready build** with unit tests, Playwright browser tests, and coverage checks.

## **GETTING STARTED**

Use Node.js 24 and npm from the repository root:

```bash
npm ci
npm run dev
```

Open the local URL printed in the terminal, usually `http://localhost:3000`. The development server does not open a browser automatically. See [Getting Started](./docs/GETTING-STARTED.md) for installation, build, and local preview instructions.

## **EULA + FAQ**

The [EULA page](./web/docs/EULA/EULA.html) presents the template's terms, including attribution and substantial-use requirements. The [FAQ page](./web/docs/FAQ/FAQ.html) answers common questions about those terms, modifications, and licensing contact information. They are included so visitors and people reusing the template can find the information directly on the site.

Read the repository's [LICENSE](./LICENSE) before reusing the software. The [customization guide](./docs/CUSTOMIZATION.md) explains where to review the EULA and FAQ when preparing a new site.

<div align="center">
  <h3>EULA PAGE</h3>
  <img src="https://github.com/user-attachments/assets/13789043-c8e0-477f-9fde-d11653022f13" alt="EULA page preview" width="800">
  <h3>FAQ PAGE</h3>
  <img src="https://github.com/user-attachments/assets/a3658013-f14c-4ad1-a55b-7fc19ddbd79c" alt="FAQ page preview" width="800">
</div>

## **DOCUMENTATION**

- [Getting Started](./docs/GETTING-STARTED.md): install, run, build, and preview the site.
- [Customization](./docs/CUSTOMIZATION.md): update branding, links, the EULA, FAQ, and pages.
- [Deployment](./docs/DEPLOYMENT.md): publish to Vercel or another static host.
- [Testing](./docs/TESTING.md): run unit, browser, coverage, and dependency checks.

## **PROJECT STRUCTURE**

```text
UND-CONSTRUCT/
├── docs/                       # Setup, customization, deployment, and testing guides
├── web/                        # Vite website source
│   ├── index.html              # Coming Soon page
│   ├── assets/                 # Image assets
│   ├── design/                 # Coming Soon and glitch styles
│   ├── effects/                # Local clock and page transitions
│   ├── docs/                   # EULA and FAQ pages
│   └── games/dino/             # T-Rex Dino page and game
├── tests/                      # Unit, system, and coverage checks
├── .github/scripts/            # Dependency freshness helper
├── vite.config.js              # Multi-page build configuration
├── vercel.json                 # Vercel build and routing configuration
├── package.json                # Commands, Node version, and dependencies
├── package-lock.json           # Locked npm dependencies
└── LICENSE                     # C-Kuzy Solutions EULA
```
