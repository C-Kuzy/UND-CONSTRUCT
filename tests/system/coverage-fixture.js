import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test as base } from '@playwright/test';
import { createCoverageWriter } from './coverage-writer.js';

export const test = base.extend({
    context: async ({ context }, use) => {
        if (process.env.VITE_COVERAGE !== 'true') { await use(context); return; }
        const output = join(process.cwd(), '.nyc_output');
        await mkdir(output, { recursive: true });
        const writer = createCoverageWriter((coverage) =>
            writeFile(join(output, `${randomUUID()}.json`), JSON.stringify(coverage)));
        await context.exposeFunction('saveTestCoverage', writer.save);
        await context.addInitScript(() => {
            window.addEventListener('beforeunload', () => {
                if (window.__coverage__) { window.saveTestCoverage(window.__coverage__).catch((error) => { console.error('Failed to save coverage during page unload:', error); }); }
            });
        });

        await use(context);
        const finalSaves = [];
        for (const page of context.pages()) {
            if (!page.isClosed()) {
                const coverage = await page.evaluate(() => window.__coverage__);
                if (coverage) { finalSaves.push(writer.save(coverage)); }
            }
        }
        await Promise.allSettled(finalSaves);
        await writer.flush();
    },
});
export const expect = test.expect;