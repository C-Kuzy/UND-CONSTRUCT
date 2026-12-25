import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.VITE_COVERAGE = 'true';
const { default: viteConfig } = await import('../../vite.config.js');

test('coverage builds instrument the site and produce source maps', () => {
    assert.equal(viteConfig.build.sourcemap, true);
    assert.equal(viteConfig.plugins.flat(Infinity).filter((plugin) => plugin.name === 'vite:istanbul').length, 1);
});