import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test as base } from '@playwright/test';

export const test = base.extend({
    context: async ({ context }, use) => {
        if (process.env.VITE_COVERAGE !== 'true') { await use(context); return; }
        const output = join(process.cwd(), '.nyc_output');
        await mkdir(output, { recursive: true });
        await context.exposeFunction('saveTestCoverage', async (coverage) => {
            if (coverage) { await writeFile(join(output, `${randomUUID()}.json`), JSON.stringify(coverage)); }
        });
        await context.addInitScript(() => {
            window.addEventListener('beforeunload', () => { if (window.__coverage__) window.saveTestCoverage(window.__coverage__); });
        });

        await use(context);
        for (const page of context.pages()) {
            if (!page.isClosed()) {
                const coverage = await page.evaluate(() => window.__coverage__);
                if (coverage) { await writeFile(join(output, `${randomUUID()}.json`), JSON.stringify(coverage)); }
            }
        }
    },
});
export const expect = test.expect;