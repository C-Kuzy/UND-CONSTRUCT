import { expect, test } from './coverage-fixture.js';

test('a transition loaded before the body reuses existing styles and creates one overlay', async ({ page }) => {
    await page.route('**/', async (route) => {
        const response = await route.fetch();
        const html = await response.text();
        const moduleScript = /<script type="module" crossorigin src="([^"]*\/transitions-[^"]+\.js)"><\/script>/;
        expect(html).toMatch(moduleScript);
        const earlyScript = '<style id="global-page-transition-style">.page-fade-overlay { pointer-events: none; }</style>'
            + '<script>window.bodyBeforeTransition = document.body === null;</script><script src="$1"></script>';
        await route.fulfill({ response, body: html.replace(moduleScript, earlyScript) });
    });

    await page.goto('/');
    expect(await page.evaluate(() => window.bodyBeforeTransition)).toBe(true);
    await expect(page.locator('#global-page-transition-style')).toHaveCount(1);
    expect(await page.locator('#global-page-transition-style').textContent())
        .toBe('.page-fade-overlay { pointer-events: none; }');
    await expect(page.locator('.page-fade-overlay')).toHaveCount(1);
    await expect(page.locator('.page-fade-overlay')).toHaveClass(/page-fade-overlay--clear/);
});

test('a transition ignores later clicks until the first navigation completes', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-24T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-24T00:00:05Z'));
    await page.goto('/');
    await page.getByRole('link', { name: 'FAQ', exact: true }).dispatchEvent('click');
    await page.getByRole('link', { name: 'EULA', exact: true }).dispatchEvent('click');
    await expect(page.locator('.page-fade-overlay')).not.toHaveClass(/page-fade-overlay--clear/);

    await page.clock.runFor(520);
    await expect(page).toHaveURL('/docs/FAQ/FAQ.html');
    await expect(page.getByRole('heading', { name: 'Frequently Asked Questions (FAQ)' })).toBeVisible();
});

test('clicks dispatched from a non-element target are ignored', async ({ page }) => {
    await page.goto('/');
    const defaultWasAllowed = await page.evaluate(() => {
        const click = new MouseEvent('click', { bubbles: true, cancelable: true });
        return document.dispatchEvent(click);
    });
    expect(defaultWasAllowed).toBe(true);
    await expect(page).toHaveURL('/');
    await expect(page.locator('.page-fade-overlay')).toHaveClass(/page-fade-overlay--clear/);
});