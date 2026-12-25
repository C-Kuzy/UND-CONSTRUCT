# Getting Started

This guide runs the Under Construction Template locally. Commands are run from the repository root.

## Requirements

- Node.js 24 and its included npm. The project's `engines.node` setting selects the same major version for Vercel builds.
- Git, if you are cloning the repository.

## Install and run

Clone or download the repository, open its root directory, and install the locked dependencies:

```bash
npm ci
npm run dev
```

Open the URL Vite prints, normally `http://localhost:3000`. The server does not open a browser automatically. Press `Ctrl+C` in the terminal to stop it.

In VS Code, install the recommended **Tailwind CSS IntelliSense** extension. The workspace opens `coming-soon.css` in Tailwind CSS mode so the editor recognizes Tailwind's directives; reload the editor after installing if needed.

## Build and preview

```bash
npm run build
npm run preview
```

The production build is written to `dist/`. Open `http://localhost:8080` to review it locally. The local preview serves the built files; Vercel additionally applies the redirects and clean URLs in `vercel.json`.

Check the homepage and the EULA, FAQ, and T-Rex Dino links in the footer. The homepage and game show the visitor's local date and time; neither page uses a release countdown.

Continue with [Customization](./CUSTOMIZATION.md), [Testing](./TESTING.md), and [Deployment](./DEPLOYMENT.md).
