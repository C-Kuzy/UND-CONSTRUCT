import { expect, test } from './coverage-fixture.js';

test('the game reports a missing canvas instead of starting', async ({ page }) => {
    await page.route('**/games/dino/dino.html', async (route) => {
        const response = await route.fetch();
        const html = await response.text();
        const canvas = /<canvas\b[^>]*\bid="dino-canvas"[^>]*><\/canvas>/;
        expect(html).toMatch(canvas);
        await route.fulfill({ response, body: html.replace(canvas, '') });
    });
    const error = page.waitForEvent('pageerror');
    await page.goto('/games/dino/dino.html');
    expect((await error).message).toBe('Dino canvas not found.');
    await expect(page.locator('#dino-canvas')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'T-Rex Dino' })).toBeVisible();
});

test('the game reports an unavailable 2D canvas context', async ({ page }) => {
    await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...options) {
            if (this.id === 'dino-canvas' && type === '2d') return null;
            return original.call(this, type, ...options);
        };
    });
    const error = page.waitForEvent('pageerror');
    await page.goto('/games/dino/dino.html');
    expect((await error).message).toBe('2D context could not be created.');
    await expect(page.locator('#dino-canvas')).toBeVisible();
    await expect(page.locator('#game-score')).toHaveText('0');
});

test('the game runs and its jump, speed, and color controls respond', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.clock.install({ time: new Date('2026-12-24T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-24T00:00:05Z'));
    await page.goto('/games/dino/dino.html');
    await page.clock.runFor(300);

    const canvas = page.locator('#dino-canvas');
    const score = page.locator('#game-score');
    await expect(canvas).toBeVisible();
    expect(Number(await score.textContent())).toBeGreaterThan(0);

    const dinoHeight = () => canvas.evaluate((element) => {
        const { width, height } = element;
        const pixels = element.getContext('2d').getImageData(0, 0, width, height).data;
        let total = 0;
        let count = 0;

        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < Math.min(width, 200); x += 1) {
                const index = (y * width + x) * 4;
                const red = pixels[index];
                const green = pixels[index + 1];
                const blue = pixels[index + 2];
                if (y < height - 54 && red > 150 && green > red + 15 && blue > 130 && green > blue + 10) {
                    total += y;
                    count += 1;
                }
            }
        }
        return count ? total / count : null;
    });

    const standingHeight = await dinoHeight();
    expect(standingHeight).not.toBeNull();
    await page.getByRole('button', { name: 'Jump' }).dispatchEvent('click');
    await page.clock.runFor(180);
    expect(await dinoHeight()).toBeLessThan(standingHeight - 20);

    await page.clock.runFor(1000);
    expect(await dinoHeight()).toBeGreaterThan(standingHeight - 5);
    await canvas.focus();
    await page.keyboard.press('ArrowUp');
    await page.clock.runFor(180);
    expect(await dinoHeight()).toBeLessThan(standingHeight - 20);

    await page.clock.runFor(1000);
    expect(await dinoHeight()).toBeGreaterThan(standingHeight - 5);
    await canvas.dispatchEvent('pointerdown', { pointerType: 'touch' });
    await page.clock.runFor(180);
    expect(await dinoHeight()).toBeLessThan(standingHeight - 20);

    const regular = page.getByRole('button', { name: 'Regular 1.72x' });
    await regular.focus();
    await page.keyboard.press('Space');
    await expect(regular).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Fast 2.25x' })).toHaveAttribute('aria-pressed', 'false');

    const blue = page.getByRole('button', { name: 'Blue', exact: true });
    await blue.focus();
    await page.keyboard.press('Enter');
    await expect(blue).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Forest' })).toHaveAttribute('aria-pressed', 'false');
    expect(errors).toEqual([]);
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1920, height: 1080 }]) {
    test(`background choices update the page and scene without highlighting game objects at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.addInitScript(() => {
            Math.random = () => 0.5;
            window.recordedStrokes = [];
            const originalStroke = CanvasRenderingContext2D.prototype.stroke;
            CanvasRenderingContext2D.prototype.stroke = function (...args) {
                window.recordedStrokes.push(this.strokeStyle);
                return originalStroke.apply(this, args);
            };
        });
        await page.clock.install({ time: new Date('2026-12-24T00:00:00Z') });
        await page.clock.pauseAt(new Date('2026-12-24T00:00:05Z'));
        await page.goto('/games/dino/dino.html');
        await page.clock.runFor(2500);

        const group = page.getByRole('group', { name: 'Background color' });
        const colors = ['Dark Grey', 'Light Grey', 'White', 'Red', 'Green', 'Blue', 'Yellow', 'Purple', 'Orange', 'Forest'];
        await expect(group.getByRole('button')).toHaveCount(colors.length);
        await expect(group.getByRole('button', { name: 'Forest' })).toHaveAttribute('aria-pressed', 'true');

        const frame = () => page.evaluate(() => {
            const canvas = document.querySelector('#dino-canvas');
            return {
                pageColor: getComputedStyle(document.body).backgroundColor,
                skyPixel: Array.from(canvas.getContext('2d').getImageData(1, 1, 1, 1).data),
                strokes: [...new Set(window.recordedStrokes)].sort(),
                score: Number(document.querySelector('#game-score').textContent),
            };
        });
        const initial = await frame();
        let previous = initial;

        for (const name of colors) {
            const button = group.getByRole('button', { name, exact: true });
            const color = await button.getAttribute('data-color');
            const rgb = [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16));
            await page.evaluate(() => { window.recordedStrokes = []; });
            await button.dispatchEvent('click');
            await page.clock.runFor(50);

            const current = await frame();
            await expect(button).toHaveAttribute('aria-pressed', 'true');
            expect(await group.locator('[aria-pressed="true"]').count()).toBe(1);
            expect(current.pageColor).toBe(`rgb(${rgb.join(', ')})`);
            expect(current.skyPixel).not.toEqual(previous.skyPixel);
            expect(current.strokes).toEqual(initial.strokes);
            previous = current;
        }

        expect(previous.score).toBeGreaterThan(initial.score);
        await page.setViewportSize({ width: viewport.width + 50, height: viewport.height });
        await page.clock.runFor(50);
        const resized = await frame();
        expect(resized.pageColor).toBe(previous.pageColor);
        expect(resized.strokes).toEqual(initial.strokes);
    });
}

test('the header remains readable against a light background choice', async ({ page }) => {
    await page.goto('/games/dino/dino.html');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.page-fade-overlay')).opacity === '0');
    await page.getByRole('button', { name: 'White', exact: true }).click();
    const label = await page.locator('.site-name').boundingBox();
    const pixel = await page.screenshot({
        clip: { x: Math.floor(label.x) - 2, y: Math.floor(label.y + label.height / 2), width: 1, height: 1 },
    });
    const contrast = await page.evaluate(async (image) => {
        const response = await fetch(`data:image/png;base64,${image}`);
        const bitmap = await createImageBitmap(await response.blob());
        const canvas = new OffscreenCanvas(1, 1);
        const context = canvas.getContext('2d');
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        const background = Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
        const foreground = getComputedStyle(document.querySelector('.site-name')).color.match(/\d+/g).map(Number);
        const luminance = (color) => color.reduce((sum, value, index) => {
            const channel = value / 255;
            const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
            return sum + linear * [0.2126, 0.7152, 0.0722][index];
        }, 0);
        const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
        return (values[0] + 0.05) / (values[1] + 0.05);
    }, pixel.toString('base64'));
    expect(contrast).toBeGreaterThanOrEqual(4.5);
});

test('desktop layout fills the available space without overflow', async ({ page }) => {
    await page.goto('/games/dino/dino.html');
    for (const viewport of [
        { width: 851, height: 768 },
        { width: 1024, height: 768 },
        { width: 1280, height: 720 },
        { width: 1920, height: 1080 },
        { width: 2560, height: 1440 },
        { width: 3840, height: 2160 },
    ]) {
        await page.setViewportSize(viewport);
        const layout = await page.evaluate(() => {
            const canvas = document.querySelector('#dino-canvas');
            const rect = canvas.getBoundingClientRect();
            const overlappingSpeedLabels = [...document.querySelectorAll('.mode-option')].some((button) => {
                const [label, speed] = [...button.children].map((child) => child.getBoundingClientRect());
                return label.right > speed.left;
            });
            return {
                viewportWidth: document.documentElement.clientWidth,
                contentWidth: document.documentElement.scrollWidth,
                x: rect.x,
                width: rect.width,
                height: rect.height,
                bottom: rect.bottom,
                pixels: canvas.width * canvas.height,
                settingsBottom: document.querySelector('.settings').getBoundingClientRect().bottom,
                overlappingSpeedLabels,
            };
        });
        expect(layout.contentWidth, `${viewport.width}px overflow`).toBe(layout.viewportWidth);
        expect(layout.x).toBeLessThanOrEqual(40);
        expect(layout.width).toBeGreaterThan(viewport.width * 0.9);
        expect(layout.height).toBeGreaterThan(viewport.height * 0.3);
        expect(layout.bottom).toBeLessThanOrEqual(viewport.height);
        expect(layout.pixels).toBeLessThanOrEqual(8_000_000);
        expect(layout.overlappingSpeedLabels).toBe(false);
        if (viewport.width >= 1280) expect(layout.settingsBottom).toBeLessThanOrEqual(viewport.height);
    }
});

test('the dinosaur can jump on a wide, short desktop screen', async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 500 });
    await page.clock.install({ time: new Date('2026-12-24T00:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-24T00:00:05Z'));
    await page.goto('/games/dino/dino.html');
    await page.clock.runFor(200);

    const dinoHeight = () => page.locator('#dino-canvas').evaluate((canvas) => {
        const width = Math.min(canvas.width, 500);
        const pixels = canvas.getContext('2d').getImageData(0, 0, width, canvas.height).data;
        let yTotal = 0;
        let count = 0;
        let top = canvas.height;
        for (let index = 0; index < pixels.length; index += 4) {
            const red = pixels[index];
            const green = pixels[index + 1];
            const blue = pixels[index + 2];
            if (red > 150 && green > red + 15 && blue > 130 && green > blue + 10) {
                const y = Math.floor(index / 4 / width);
                yTotal += y;
                top = Math.min(top, y);
                count += 1;
            }
        }
        return count ? { center: yTotal / count, top } : null;
    });

    const standing = await dinoHeight();
    expect(standing).not.toBeNull();
    await page.getByRole('button', { name: 'Jump' }).dispatchEvent('click');
    await page.clock.runFor(180);
    const airborne = await dinoHeight();
    expect(airborne.center).toBeLessThan(standing.center - 20);
    expect(airborne.top).toBeGreaterThan(3);
    await page.clock.runFor(1000);
    expect((await dinoHeight()).center).toBeGreaterThan(standing.center - 5);
});

test.describe('on a high-density display', () => {
    test.use({ deviceScaleFactor: 2 });

    test('large canvases stay within the pixel budget and remain responsive', async ({ page }) => {
        await page.setViewportSize({ width: 3840, height: 2160 });
        await page.clock.install({ time: new Date('2026-12-24T00:00:00Z') });
        await page.clock.pauseAt(new Date('2026-12-24T00:00:05Z'));
        await page.goto('/games/dino/dino.html');
        await page.clock.runFor(50);

        const dimensions = await page.locator('#dino-canvas').evaluate((canvas) => {
            const rect = canvas.getBoundingClientRect();
            return { pixels: canvas.width * canvas.height, nativePixels: rect.width * rect.height * 4 };
        });
        expect(dimensions.nativePixels).toBeGreaterThan(8_000_000);
        expect(dimensions.pixels).toBeLessThanOrEqual(8_000_000);
        await page.getByRole('button', { name: 'Red', exact: true }).dispatchEvent('click');
        await expect(page.getByRole('button', { name: 'Red', exact: true })).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 0, 0)');
    });
});

for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 500 },
]) {
    test(`a timed jump clears an obstacle on a ${viewport.width} by ${viewport.height} desktop`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.addInitScript(() => { Math.random = () => 0.5; });
        await page.clock.install({ time: new Date('2026-12-24T00:00:00Z') });
        await page.clock.pauseAt(new Date('2026-12-24T00:00:05Z'));
        await page.goto('/games/dino/dino.html');
        await page.clock.runFor(5050);
        await page.getByRole('button', { name: 'Jump' }).dispatchEvent('click');
        await page.clock.runFor(1100);

        await expect(page.locator('#game-streak')).toHaveText('1');
        await expect(page.locator('#game-help')).toHaveText('Tap the scene or press Space / ↑ to jump.');
    });
}

for (const { obstacle, randomValue } of [
    { obstacle: 'cactus', randomValue: 0.1 },
    { obstacle: 'rock', randomValue: 0.5 },
]) {
    test(`a ${obstacle} collision restarts the run and permits jumping again`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.addInitScript((value) => { Math.random = () => value; }, randomValue);
        await page.clock.install({ time: new Date('2026-12-24T00:00:00Z') });
        await page.clock.pauseAt(new Date('2026-12-24T00:00:05Z'));
        await page.goto('/games/dino/dino.html');
        await page.clock.runFor(8000);

        await expect(page.locator('#game-help')).toHaveText('Run restarted. Jump to keep going.');
        await page.clock.runFor(200);
        await expect(page.locator('#game-score')).not.toHaveText('0');
        await page.getByRole('button', { name: 'Jump' }).dispatchEvent('click');
        await page.getByRole('button', { name: 'Jump' }).dispatchEvent('click');
        await expect(page.locator('#game-help')).toHaveText('Tap the scene or press Space / ↑ to jump.');
    });
}

for (const { mode, jumpAt } of [
    { mode: 'Casual 1x', jumpAt: 4250 },
    { mode: 'Regular 1.72x', jumpAt: 3200 },
    { mode: 'Fast 2.25x', jumpAt: 2850 },
]) {
    test(`a timed jump clears an obstacle in ${mode} mode`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.addInitScript(() => { Math.random = () => 0.5; });
        await page.clock.install({ time: new Date('2026-12-24T00:00:00Z') });
        await page.clock.pauseAt(new Date('2026-12-24T00:00:05Z'));
        await page.goto('/games/dino/dino.html');
        await page.getByRole('button', { name: mode }).dispatchEvent('click');

        await page.clock.runFor(jumpAt);
        await page.locator('#dino-canvas').dispatchEvent('pointerdown');
        await page.clock.runFor(1100);

        await expect(page.locator('#game-streak')).toHaveText('1');
        await expect(page.locator('#game-help')).toHaveText('Tap the scene or press Space / ↑ to jump.');
    });
}

test('the game controls remain reachable on narrow and short screens', async ({ page }) => {
    await page.goto('/games/dino/dino.html');

    for (const { width, height } of [
        { width: 320, height: 240 },
        { width: 390, height: 844 },
        { width: 667, height: 320 },
        { width: 1280, height: 720 },
    ]) {
        await page.setViewportSize({ width, height });
        const dimensions = await page.evaluate(() => ({
            content: document.documentElement.scrollWidth,
            viewport: document.documentElement.clientWidth,
        }));
        expect(dimensions.content, `${width}px wide`).toBe(dimensions.viewport);

        const jump = page.getByRole('button', { name: 'Jump' });
        await jump.scrollIntoViewIfNeeded();
        await expect(jump).toBeInViewport();

        const blue = page.getByRole('button', { name: 'Blue', exact: true });
        await blue.scrollIntoViewIfNeeded();
        await expect(blue).toBeInViewport();

        const back = page.getByRole('link', { name: '← Back to Main Page' });
        await back.scrollIntoViewIfNeeded();
        await expect(back).toBeInViewport();
    }
});
