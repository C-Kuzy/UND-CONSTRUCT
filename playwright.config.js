import { defineConfig } from '@playwright/test';

const previewUrl = 'http://127.0.0.1:4173';

export default defineConfig({
    testDir: './tests/system',
    fullyParallel: true,
    workers: 2,
    use: {
        baseURL: previewUrl,
        browserName: 'chromium',
        timezoneId: 'UTC',
    },
    webServer: {
        command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
        url: previewUrl,
    },
});