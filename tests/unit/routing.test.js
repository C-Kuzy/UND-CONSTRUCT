import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import playwrightConfig from '../../playwright.config.js';

delete process.env.VITE_COVERAGE;
const { default: viteConfig } = await import('../../vite.config.js');
const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const vercelConfig = JSON.parse(await readFile(new URL('../../vercel.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const lockfile = JSON.parse(await readFile(new URL('../../package-lock.json', import.meta.url), 'utf8'));

test('Vite serves and builds the four HTML entry points from web/', async () => {
    const webRoot = resolve(projectRoot, 'web');
    const expectedPages = ['index.html', 'docs/EULA/EULA.html', 'docs/FAQ/FAQ.html', 'games/dino/dino.html'];
    const entryPoints = Object.values(viteConfig.build.rolldownOptions.input);
    assert.equal(viteConfig.root, webRoot);
    assert.equal(viteConfig.appType, 'mpa');
    assert.deepEqual(entryPoints.sort(), expectedPages.map((page) => resolve(webRoot, page)).sort());
    for (const entryPoint of entryPoints) { assert.ok((await stat(entryPoint)).isFile(), entryPoint); }
});

test('Vercel uploads the same output directory that Vite builds', () => {
    assert.equal(
        resolve(projectRoot, vercelConfig.outputDirectory),
        resolve(viteConfig.root, viteConfig.build.outDir),
    );
});

test('Vercel uses the locked Node version and production build settings', () => {
    assert.equal(manifest.engines.node, '24.x');
    assert.equal(lockfile.packages[''].engines.node, manifest.engines.node);
    assert.equal(vercelConfig.installCommand, 'npm ci --include=dev');
    assert.equal(vercelConfig.buildCommand, 'npm run build');
    assert.match(vercelConfig.devCommand, /--port \$PORT\b/);
});

test('normal builds do not include test coverage instrumentation or source maps', () => {
    assert.equal(viteConfig.build.sourcemap, false);
    assert.equal(viteConfig.plugins.flat(Infinity).some((plugin) => plugin.name === 'vite:istanbul'), false);
});

test('browser tests use an isolated localhost preview of the built site', () => {
    assert.equal(playwrightConfig.use.baseURL, 'http://127.0.0.1:4173');
    assert.equal(playwrightConfig.webServer.url, playwrightConfig.use.baseURL);
    assert.match(playwrightConfig.webServer.command, /npm run build/);
    assert.match(playwrightConfig.webServer.command, /--strictPort/);
});

test('each old Vercel page URL redirects to its new clean URL', () => {
    const destinations = [ '/docs/EULA/EULA', '/docs/FAQ/FAQ', '/games/dino/dino' ];

    assert.equal(vercelConfig.cleanUrls, true);
    for (const destination of destinations) {
        const redirects = vercelConfig.redirects.filter(({ source }) => source === `/lib${destination}`);
        assert.equal(redirects.length, 1, destination);
        assert.equal(redirects[0].destination, destination);
    }
});
