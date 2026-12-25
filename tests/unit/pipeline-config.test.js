import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const workflow = await readFile(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));

test('the pipeline uses the Vercel Node version and runs coverage and production builds', () => {
    const versions = [...workflow.matchAll(/^\s*node-version:\s*['"]?(\d+)(?:\.x)?['"]?\s*$/gm)]
        .map((match) => match[1]);
    assert.ok(versions.length > 0, 'CI must select a Node version');
    assert.ok(versions.every((version) => `${version}.x` === manifest.engines.node));
    assert.match(workflow, /^\s*run:\s*npm run test:coverage\s*$/m);
    assert.match(workflow, /^\s*run:\s*npm run build\s*$/m);
});

test('push and pull-request checks cover LIVE and develop', () => {
    for (const event of ['pull_request', 'push']) {
        const match = workflow.match(new RegExp(`^  ${event}:\\s*\\n\\s*branches:\\s*\\[([^\\]]+)\\]`, 'm'));
        assert.ok(match, `CI must define ${event} branches`);
        const branches = match[1].split(',').map((branch) => branch.trim());
        for (const branch of ['LIVE', 'develop']) {
            assert.ok(branches.includes(branch), `${event}: ${branch}`);
        }
    }
});

test('SonarQube includes the dependency manifest and lockfile in its source scope', async () => {
    const properties = await readFile(new URL('../../sonar-project.properties', import.meta.url), 'utf8');
    const sourceLine = properties.split(/\r?\n/).find((line) => line.startsWith('sonar.sources='));
    assert.ok(sourceLine, 'SonarQube must define its source scope');
    const sources = sourceLine.slice('sonar.sources='.length).split(',').map((source) => source.trim());
    for (const source of ['package.json', 'package-lock.json']) {
        assert.ok(sources.includes(source), source);
    }
});