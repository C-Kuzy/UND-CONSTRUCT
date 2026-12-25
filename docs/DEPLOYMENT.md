# Deployment

## Vercel

1. Connect or import the repository into a Vercel project and select the repository root as its root directory.
2. The committed `vercel.json` uses the **Other** framework preset, installs the lockfile with `npm ci --include=dev`, runs `npm run build`, and publishes `dist/`. The install includes the build tools, and `package.json` selects Node.js 24.
3. Create a preview deployment and review its build log and generated URL before using the production domain. Confirm that the production branch in Vercel is the branch you intend to publish.

Vercel serves these public routes:

| Page | Clean URL |
| --- | --- |
| Coming Soon | `/` |
| EULA | `/docs/EULA/EULA` |
| FAQ | `/docs/FAQ/FAQ` |
| T-Rex Dino | `/games/dino/dino` |

The site links to the built `.html` files. With `cleanUrls` enabled, Vercel redirects those requests to their extensionless URLs. The configuration also redirects the corresponding older `/lib/` page URLs to the current pages. Content-hashed assets receive a long-lived cache header; HTML pages use Vercel's default caching behavior.

If the Vercel CLI is installed, `vercel dev --local` uses the configured Vite development command to exercise the local routes without opening a browser. It is a local check; also review a preview deployment before publishing.

On the preview deployment, open each page directly and from the homepage, return to the homepage, check the clock and Dino controls, and check the browser console and network panel for failed assets. Revisit these checks after changing a public path or adding an entry point.

[Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json) · [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

## Other static hosts

Run `npm run build` and publish the contents of `dist/`. The built page links are relative, but clean URLs, legacy redirects, cache headers, and the production branch behavior depend on the host; configure and verify those separately if needed.
