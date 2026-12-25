import { expect, test } from './coverage-fixture.js';

const headingName = /^website coming soon$/i;
const linearRgb = Array.from({ length: 256 }, (_, channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
});

test('the headline stays visible and in place through former slide changes and release midnight', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-31T23:59:35Z') });
    await page.clock.pauseAt(new Date('2026-12-31T23:59:40Z'));
    await page.goto('/');

    const heading = page.getByRole('heading', { name: headingName, level: 1 });
    const clock = page.locator('header time');
    await expect(heading).toBeVisible();
    await expect(clock).toBeVisible();
    await expect(clock).toHaveText('December : 31 : 2026 | TOD ⟿ 23 : 59 : 40');
    const originalBounds = await heading.boundingBox();

    for (const elapsed of [15_500, 4_500, 15_500, 30_000]) {
        await page.clock.runFor(elapsed);
        await expect(page.getByRole('main')).toHaveText('Website Coming Soon');
        await expect(page.getByText(/Release Date/i)).toHaveCount(0);
        await expect(heading).toBeVisible();
        expect(await heading.boundingBox()).toEqual(originalBounds);
    }

    await expect(clock).toHaveText('January : 01 : 2027 | TOD ⟿ 00 : 00 : 45');
});

test.describe('in New York time', () => {
    test.use({ timezoneId: 'America/New_York' });

    test('the header clock follows local time and ticks at the second boundary', async ({ page }) => {
        await page.clock.install({ time: new Date('2027-01-01T04:59:54Z') });
        await page.clock.pauseAt(new Date('2027-01-01T04:59:59.250Z'));
        await page.goto('/');

        const clock = page.locator('header time');
        await expect(clock).toHaveText('December : 31 : 2026 | TOD ⟿ 23 : 59 : 59');
        await page.clock.runFor(749);
        await expect(clock).toHaveText('December : 31 : 2026 | TOD ⟿ 23 : 59 : 59');

        await page.clock.runFor(1);
        await expect(clock).toHaveText('January : 01 : 2027 | TOD ⟿ 00 : 00 : 00');
        await expect(clock).toHaveAttribute('datetime', '2027-01-01T05:00:00.000Z');
    });
});

test('each word has its own glitch phase with reduced-motion and forced-colors support', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const heading = page.getByRole('heading', { name: headingName, level: 1 });
    const words = heading.locator('.headline-word');
    const glitchAnimations = () => words.evaluateAll((elements) =>
        elements.map((element) => element.getAnimations({ subtree: true }).length)
    );

    await expect(heading).toBeVisible();
    await expect(page.locator('header time')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Pause glitch' })).toHaveCount(0);
    expect(await glitchAnimations()).toEqual([0, 0, 0]);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(glitchAnimations).toEqual([3, 3, 3]);
    const phases = await heading.locator('.headline-glitch').evaluateAll((layers) =>
        layers.map((layer) => getComputedStyle(layer, '::before').animationDelay)
    );
    expect(new Set(phases).size).toBe(3);
    expect(await heading.evaluate((element) => element.getAnimations().length)).toBe(0);
    expect(await words.evaluateAll((elements) => elements.map((word) => word.getAnimations().length)))
        .toEqual([0, 0, 0]);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(glitchAnimations).toEqual([0, 0, 0]);
    await expect(heading).toBeVisible();

    await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' });
    await expect.poll(glitchAnimations).toEqual([0, 0, 0]);
    await expect(heading).toBeVisible();
});

test('brief gaps stay within 2 by 2 pixels on every word at mobile and desktop widths', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.page-fade-overlay')).opacity === '0');

    const heading = page.getByRole('heading', { name: headingName, level: 1 });
    await heading.locator('.headline-glitch').evaluateAll((layers) => {
        layers.forEach((layer) => layer.getAnimations({ subtree: true }).forEach((animation) => animation.pause()));
    });
    const letters = heading.locator('.headline-ink');
    const intervals = await letters.evaluateAll((elements) => elements.map((element) => {
        element.style.animationDelay = '0s';
        const animation = element.getAnimations()[0];
        animation.pause();
        animation.currentTime = 0;
        const duration = animation.effect.getTiming().duration;
        const starts = [];
        const lengths = [];
        let active = false;

        for (let time = 10; time <= duration; time += 10) {
            animation.currentTime = time;
            const visible = !getComputedStyle(element).maskPosition.replaceAll(' ', '').includes('-2px');
            if (visible && !active) starts.push(time);
            if (!visible && active) lengths.push(time - starts.at(-1));
            active = visible;
        }
        return { starts, lengths, duration };
    }));
    for (const { starts, lengths, duration } of intervals) {
        expect(starts.length).toBeGreaterThanOrEqual(2);
        expect(lengths).toHaveLength(starts.length);
        for (const length of lengths) {
            expect(length).toBeGreaterThan(0);
            expect(length).toBeLessThanOrEqual(100);
        }
        for (let index = 0; index < starts.length; index += 1) {
            const next = starts[index + 1] ?? starts[0] + duration;
            expect(next - starts[index]).toBeGreaterThanOrEqual(1000);
        }
    }

    for (const width of [320, 767, 768, 1280]) {
        await page.setViewportSize({ width, height: 720 });
        await letters.evaluateAll((elements) => {
            elements.forEach((element) => {
                element.style.animationDelay = '0s';
                element.getAnimations()[0].pause();
            });
        });

        const bounds = await heading.boundingBox();
        const x = Math.max(0, Math.floor(bounds.x) - 4);
        const y = Math.max(0, Math.floor(bounds.y) - 4);
        const clip = {
            x,
            y,
            width: Math.min(width, Math.ceil(bounds.x + bounds.width) + 4) - x,
            height: Math.min(720, Math.ceil(bounds.y + bounds.height) + 4) - y,
        };
        const frames = [];
        for (const time of [0, 60, 120, 2060, 2120]) {
            await letters.evaluateAll((elements, time) => {
                elements.forEach((element) => { element.getAnimations()[0].currentTime = time; });
            }, time);
            frames.push((await page.screenshot({ clip })).toString('base64'));
        }

        const differences = await heading.evaluate(async (element, { clip, frames }) => {
            const canvas = new OffscreenCanvas(clip.width, clip.height);
            const context = canvas.getContext('2d', { willReadFrequently: true });
            const readFrame = async (frame) => {
                const response = await fetch('data:image/png;base64,' + frame);
                const bitmap = await createImageBitmap(await response.blob());
                context.drawImage(bitmap, 0, 0);
                bitmap.close();
                return context.getImageData(0, 0, clip.width, clip.height).data;
            };
            const baseline = await readFrame(frames[0]);
            const rectangles = Array.from(element.querySelectorAll('.headline-ink'), (ink) =>
                ink.getBoundingClientRect().toJSON()
            );

            return Promise.all(frames.slice(1).map(async (frame) => {
                const pixels = await readFrame(frame);
                const changes = rectangles.map(() => []);

                for (let y = 0; y < clip.height; y += 1) {
                    for (let x = 0; x < clip.width; x += 1) {
                        const i = (y * clip.width + x) * 4;
                        if (baseline[i] === pixels[i] && baseline[i + 1] === pixels[i + 1] && baseline[i + 2] === pixels[i + 2]) {
                            continue;
                        }

                        const index = rectangles.findIndex((rect) =>
                            x + clip.x >= Math.floor(rect.left) && x + clip.x < Math.ceil(rect.right) &&
                            y + clip.y >= Math.floor(rect.top) && y + clip.y < Math.ceil(rect.bottom)
                        );
                        if (index >= 0) changes[index].push([x, y]);
                    }
                }

                return changes.map((points) => {
                    if (points.length === 0) return { count: 0 };
                    const xs = points.map(([x]) => x);
                    const ys = points.map(([, y]) => y);
                    return {
                        count: points.length,
                        width: Math.max(...xs) - Math.min(...xs) + 1,
                        height: Math.max(...ys) - Math.min(...ys) + 1,
                    };
                });
            }));
        }, { clip, frames });

        for (const index of [0, 2]) {
            for (const change of differences[index]) {
                expect(change.count, `${width}px viewport`).toBeGreaterThan(0);
                expect(change.width, `${width}px viewport`).toBeLessThanOrEqual(2);
                expect(change.height, `${width}px viewport`).toBeLessThanOrEqual(2);
            }
        }
        for (const index of [1, 3]) {
            expect(differences[index].map(({ count }) => count)).toEqual([0, 0, 0]);
        }
    }
});

test('the glitch animates transforms on dim color fringes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');

    const heading = page.getByRole('heading', { name: headingName, level: 1 });
    await expect(heading).toHaveCSS('color', 'rgb(255, 255, 255)');
    const { animations, paints } = await heading.evaluate((element) => {
        const keyframeMetadata = ['offset', 'computedOffset', 'easing', 'composite'];
        const animations = Array.from(element.querySelectorAll('.headline-glitch'))
            .flatMap((layer) => layer.getAnimations({ subtree: true }))
            .map(({ effect }) => ({
            duration: effect.getTiming().duration,
            properties: [...new Set(effect.getKeyframes().flatMap((frame) =>
                Object.keys(frame).filter((key) => !keyframeMetadata.includes(key))
            ))],
            }));
        const paints = Array.from(element.querySelectorAll('.headline-glitch')).flatMap((layer) =>
            ['::before', '::after'].flatMap((pseudo) => {
                const style = getComputedStyle(layer, pseudo);
                return [style.color, ...(style.textShadow.match(/rgba?\([^)]+\)/g) ?? [])];
            })
        );
        return { animations, paints };
    });

    expect(animations).toHaveLength(6);
    for (const animation of animations) {
        expect(animation.properties).toEqual(['transform']);
        expect(animation.duration).toBeGreaterThanOrEqual(1000);
        expect(animation.duration).toBeLessThan(1500);
    }

    const layers = heading.locator('.headline-glitch');
    for (const layer of await layers.all()) {
        await expect(layer).toHaveCSS('mix-blend-mode', 'lighten');
    }

    const palette = [...new Set(paints)].map((paint) => paint.match(/\d+/g).slice(0, 3).map((channel) => linearRgb[Number(channel)]));
    expect(palette).toHaveLength(3);
    for (const [red, green, blue] of palette) { expect(red / (red + green + blue)).toBeLessThan(0.8); }

    // Bound the brightness even where the lightened fringe colors overlap.
    const [red, green, blue] = [0, 1, 2].map((index) => Math.max(...palette.map((color) => color[index])));
    expect(0.2126 * red + 0.7152 * green + 0.0722 * blue).toBeLessThan(0.1);
});

test('rendered glitch frames stay within luminance and red saturation limits', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await page.waitForFunction(() => {
        const overlay = document.querySelector('.page-fade-overlay');
        return !overlay || getComputedStyle(overlay).opacity === '0';
    });

    const heading = page.getByRole('heading', { name: headingName, level: 1 });
    await heading.locator('.headline-ink').evaluateAll((elements) => { elements.forEach((element) => { element.style.maskImage = 'none'; }); });
    const bounds = await heading.boundingBox();
    const clip = {
        x: Math.floor(bounds.x) - 16,
        y: Math.floor(bounds.y) - 16,
        width: Math.ceil(bounds.width) + 32,
        height: Math.ceil(bounds.height) + 32,
    };
    const duration = await heading.evaluate((element) => {
        const animations = Array.from(element.querySelectorAll('.headline-glitch'))
            .flatMap((layer) => layer.getAnimations({ subtree: true }));
        animations.forEach((animation) => animation.pause());
        return Math.max(...animations.map((animation) => animation.effect.getTiming().duration));
    });

    const frames = [];
    for (let sample = 0; sample < 16; sample += 1) {
        await heading.evaluate((element, time) => {
            for (const layer of element.querySelectorAll('.headline-glitch')) {
                for (const animation of layer.getAnimations({ subtree: true })) {
                    animation.currentTime = time;
                }
            }
        }, duration * sample / 16);
        frames.push((await page.screenshot({ clip })).toString('base64'));
    }
    expect(new Set(frames).size).toBeGreaterThan(8);

    const { luminanceChange, redShare } = await page.evaluate(async ({ frames, width, height, linearRgb }) => {
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d', { willReadFrequently: true });
        const minimum = new Float64Array(width * height).fill(1);
        const maximum = new Float64Array(width * height);
        let redShare = 0;

        for (const frame of frames) {
            const response = await fetch('data:image/png;base64,' + frame);
            const bitmap = await createImageBitmap(await response.blob());
            context.drawImage(bitmap, 0, 0);
            bitmap.close();
            const { data } = context.getImageData(0, 0, width, height);

            for (let i = 0, pixel = 0; i < data.length; i += 4, pixel += 1) {
                const red = linearRgb[data[i]];
                const green = linearRgb[data[i + 1]];
                const blue = linearRgb[data[i + 2]];
                const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
                minimum[pixel] = Math.min(minimum[pixel], luminance);
                maximum[pixel] = Math.max(maximum[pixel], luminance);
                redShare = Math.max(redShare, red / (red + green + blue || 1));
            }
        }

        const luminanceChange = maximum.reduce((peak, value, pixel) =>
            Math.max(peak, value - minimum[pixel]), 0
        );
        return { luminanceChange, redShare };
    }, { frames, width: clip.width, height: clip.height, linearRgb });

    expect(luminanceChange).toBeLessThan(0.1);
    expect(redShare).toBeLessThan(0.8);
});

test('the headline and clock fit without overlap across viewport sizes', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-09-30T23:59:00Z'));
    await page.goto('/');

    const heading = page.getByRole('heading', { name: headingName, level: 1 });
    const clock = page.locator('header time');
    await expect(clock).toHaveText('September : 30 : 2026 | TOD ⟿ 23 : 59 : 00');
    for (const { width, height, lines } of [
        { width: 240, height: 568, lines: 3 },
        { width: 320, height: 240, lines: 3 },
        { width: 375, height: 667, lines: 3 },
        { width: 540, height: 870, lines: 3 },
        { width: 639, height: 600, lines: 3 },
        { width: 640, height: 600, lines: 3 },
        { width: 767, height: 600, lines: 3 },
        { width: 768, height: 600, lines: 1 },
        { width: 1280, height: 720, lines: 1 },
    ]) {
        await page.setViewportSize({ width, height });
        await expect(clock).toBeVisible();

        const layout = await heading.evaluate((element) => {
            const time = document.querySelector('header time');
            const date = time.querySelector('[data-clock-date]').getBoundingClientRect();
            const tod = time.querySelector('[data-clock-time]').getBoundingClientRect();
            const headline = element.getBoundingClientRect();
            const header = document.querySelector('header').getBoundingClientRect();
            const footer = document.querySelector('footer').getBoundingClientRect();
            const clockFontSize = Number.parseFloat(getComputedStyle(time).fontSize);

            time.hidden = true;
            const headlineTopWithoutClock = element.getBoundingClientRect().top;
            time.hidden = false;

            return {
                lines: new Set(Array.from(element.children, (word) => word.getBoundingClientRect().top)).size,
                pageWidth: document.documentElement.scrollWidth,
                viewportWidth: document.documentElement.clientWidth,
                headline: headline.toJSON(),
                headerBottom: header.bottom,
                footerTop: footer.top,
                date: date.toJSON(),
                tod: tod.toJSON(),
                clockFontSize,
                headlineTopWithoutClock,
            };
        });
        expect(layout.lines, `${width}px wide`).toBe(lines);
        expect(layout.pageWidth, `${width}px wide`).toBe(layout.viewportWidth);
        expect(layout.headerBottom, `${width}px wide`).toBeLessThan(layout.headline.top);
        expect(layout.headline.bottom, `${width}px wide`).toBeLessThan(layout.footerTop);
        expect(layout.headline.left, `${width}px wide`).toBeGreaterThanOrEqual(0);
        expect(layout.headline.right, `${width}px wide`).toBeLessThanOrEqual(width);
        expect(layout.headline.top, `${width}px wide`).toBe(layout.headlineTopWithoutClock);
        expect(layout.clockFontSize, `${width}px wide`).toBeGreaterThanOrEqual(width < 640 ? 14 : 16);
        for (const part of [layout.date, layout.tod]) {
            expect(part.left, `${width}px wide`).toBeGreaterThanOrEqual(0);
            expect(part.right, `${width}px wide`).toBeLessThanOrEqual(width);
        }
        if (width < 640) { expect(layout.date.bottom, `${width}px wide`).toBeLessThanOrEqual(layout.tod.top); }
        else { expect(layout.date.top, `${width}px wide`).toBe(layout.tod.top); }
    }

    await page.setViewportSize({ width: 320, height: 240 });
    await page.keyboard.press('End');
    await expect(page.getByRole('link', { name: 'T-Rex Dino' })).toBeInViewport();
});

test.describe('with JavaScript disabled', () => {
    test.use({ javaScriptEnabled: false });

    test('the headline and navigation work on first load', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('heading', { name: headingName })).toBeVisible();
        await expect(page.locator('header time')).toBeHidden();
        await page.getByRole('link', { name: 'FAQ' }).click();
        await expect(page.getByRole('heading', { name: 'Frequently Asked Questions (FAQ)' })).toBeVisible();
    });
});

const sitePages = [
    { label: 'EULA', path: '/docs/EULA/EULA.html', heading: 'End User License Agreement' },
    { label: 'FAQ', path: '/docs/FAQ/FAQ.html', heading: 'Frequently Asked Questions (FAQ)' },
    { label: 'T-Rex Dino', path: '/games/dino/dino.html', heading: 'T-Rex Dino' },
];

test('links that require native browser behavior do not start a page fade', async ({ page }) => {
    await page.goto('/');
    const results = await page.evaluate(() => {
        const cases = [
            { href: '' },
            { href: '#details' },
            { href: '/docs/FAQ/FAQ.html', target: '_blank' },
            { href: '/docs/FAQ/FAQ.html', download: true },
            { href: '/docs/FAQ/FAQ.html', button: 1 },
            { href: '/docs/FAQ/FAQ.html', ctrlKey: true },
            { href: '/docs/FAQ/FAQ.html', metaKey: true },
            { href: '/docs/FAQ/FAQ.html', shiftKey: true },
            { href: '/docs/FAQ/FAQ.html', altKey: true },
            { href: '/docs/FAQ/FAQ.html', alreadyPrevented: true },
        ];

        return cases.map(({ href, target, download, alreadyPrevented, ...mouseOptions }) => {
            const anchor = document.createElement('a');
            anchor.href = href;
            if (target) anchor.target = target;
            if (download) anchor.download = '';
            if (alreadyPrevented) anchor.addEventListener('click', (event) => event.preventDefault());
            document.body.append(anchor);

            let handledByTransition;
            document.addEventListener('click', (event) => {
                handledByTransition = event.defaultPrevented;
                event.preventDefault(); // Do not actually open tabs or downloads in this test.
            }, { once: true });
            anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...mouseOptions }));
            anchor.remove();
            return handledByTransition;
        });
    });

    expect(results).toEqual([false, false, false, false, false, false, false, false, false, true]);
    await expect(page.locator('.page-fade-overlay')).toHaveClass(/page-fade-overlay--clear/);
});

test('the footer links turn red on hover', async ({ page }) => {
    await page.goto('/');

    for (const name of ['LinkedIn', 'GitHub', 'Contact', 'EULA', 'FAQ', 'T-Rex Dino']) {
        const link = page.getByRole('link', { name, exact: true });
        await link.hover();
        await expect(link).toHaveCSS('color', 'rgb(255, 0, 0)');
    }
});

for (const destination of sitePages) {
    test(`keyboard navigation opens ${destination.label} and its return link goes home`, async ({ page }) => {
        await page.goto('/');
        await page.getByRole('link', { name: destination.label, exact: true }).focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(destination.path);
        await expect(page.getByRole('heading', { name: destination.heading, level: 1 })).toBeVisible();
        await page.getByRole('link', { name: /back to main page/i }).click();
        await expect(page).toHaveURL('/');
        await expect(page.getByRole('heading', { name: headingName, level: 1 })).toBeVisible();
    });
}

test('a modified Dino click opens a new tab and the built game responds to input', async ({ page, context }) => {
    await page.goto('/');
    const [dinoTab] = await Promise.all([
        context.waitForEvent('page'),
        page.getByRole('link', { name: 'T-Rex Dino' }).click({ modifiers: ['ControlOrMeta'] }),
    ]);

    await expect(page).toHaveURL('/');
    await expect(dinoTab).toHaveURL('/games/dino/dino.html');
    await expect(dinoTab.locator('header time')).toHaveText(/TOD ⟿ \d{2} : \d{2} : \d{2}/);
    await expect(dinoTab.locator('canvas')).toBeVisible();
    const blue = dinoTab.getByRole('button', { name: 'Blue' });
    await blue.click();
    await expect(blue).toHaveClass(/\bactive\b/);
    await expect(blue).toHaveAttribute('aria-pressed', 'true');
});

test('clean URLs serve their own pages and unknown paths return 404', async ({ request }) => {
    for (const { path, heading } of sitePages) {
        const response = await request.get(path.replace(/\.html$/, ''), { headers: { accept: 'text/html' } });
        expect(response.ok(), path).toBe(true);
        expect(await response.text()).toContain(heading);
    }
    const response = await request.get('/missing-page', { headers: { accept: 'text/html' } });
    expect(response.status()).toBe(404);
});

test('direct clean URLs load their page assets and return home', async ({ page }) => {
    const failures = [];
    const loadedTypes = new Set();
    page.on('requestfailed', (request) => failures.push(`${request.url()}: ${request.failure()?.errorText}`));
    page.on('response', (response) => {
        if (response.url().startsWith('http://127.0.0.1:4173/')) {
            if (response.status() >= 400) failures.push(`${response.status()}: ${response.url()}`);
            else loadedTypes.add(response.request().resourceType());
        }
    });
    page.on('pageerror', (error) => failures.push(error.message));

    for (const { path, heading } of sitePages) {
        await page.goto(path.replace(/\.html$/, ''));
        await expect(page.getByRole('heading', { name: heading })).toBeVisible();
        await page.getByRole('link', { name: /Back to Main Page/ }).click();
        await expect(page.getByRole('heading', { name: headingName })).toBeVisible();
    }

    expect([...loadedTypes]).toContain('stylesheet');
    expect([...loadedTypes]).toContain('script');
    expect(failures).toEqual([]);
});
