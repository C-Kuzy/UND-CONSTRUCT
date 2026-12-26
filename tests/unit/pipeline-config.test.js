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
    const activities = workflow.match(/^  pull_request:\s*\n\s*branches:[^\n]*\n\s*types:\s*\[([^\]]+)\]/m);
    assert.ok(activities, 'CI must define pull request activity types');
    const types = activities[1].split(',').map((type) => type.trim());
    for (const type of ['opened', 'synchronize', 'reopened', 'edited']) {
        assert.ok(types.includes(type), `pull_request activity: ${type}`);
    }
});

test('the free plan scans LIVE and its pull requests while both branches keep CI checks', () => {
    const testJob = workflow.match(/^  test:\n([\s\S]*?)^    steps:/m);
    assert.ok(testJob, 'CI must define the build and test job');
    assert.doesNotMatch(testJob[1], /^\s*if:/m, 'Build and test must run on both branches');

    const sonarStep = workflow.match(/- name: SonarQube scan and quality gate\s*\n\s*if:\s*([^\n]+)/);
    assert.ok(sonarStep, 'The SonarQube step must define its eligible events');
    const condition = sonarStep[1].match(/^github\.ref == '([^']+)' \|\| \(github\.event_name == '([^']+)' && github\.base_ref == '([^']+)'\)$/);
    assert.ok(condition, 'The SonarQube condition must check the main ref and pull request target');
    const [, mainRef, pullRequestEvent, mainBase] = condition;
    const shouldScan = ({ ref, event, base = '' }) =>
        ref === mainRef || (event === pullRequestEvent && base === mainBase);

    for (const [event, ref, base, expected] of [
        ['push', 'refs/heads/LIVE', '', true],
        ['push', 'refs/heads/develop', '', false],
        ['pull_request', 'refs/pull/9/merge', 'LIVE', true],
        ['pull_request', 'refs/pull/9/merge', 'develop', false],
        ['workflow_dispatch', 'refs/heads/LIVE', '', true],
        ['workflow_dispatch', 'refs/heads/develop', '', false],
        ['schedule', 'refs/heads/LIVE', '', true],
        ['schedule', 'refs/heads/develop', '', false],
    ]) {
        assert.equal(shouldScan({ event, ref, base }), expected, `${event}: ${base || ref}`);
    }
});

test('CI uses the lockfile without running dependency scripts or fetching tools on demand', () => {
    const commands = [...workflow.matchAll(/^\s*-\s*run:\s*(.+)$/gm)].map((match) => match[1].trim());
    const installs = commands.filter((command) => /^npm (?:ci|install)\b/.test(command));
    assert.ok(installs.length > 0, 'CI must install dependencies');
    for (const command of installs) {
        assert.match(command, /^npm ci\b/, 'CI must install from the lockfile');
        assert.match(command, /(?:^|\s)--ignore-scripts(?:\s|$)/, 'CI must skip dependency lifecycle scripts');
    }
    assert.ok(commands.includes('./node_modules/.bin/playwright install --with-deps --only-shell chromium'));
    assert.ok(commands.every((command) => !/\bnpx\b/.test(command)), 'CI must not fetch tools on demand');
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

test('SonarQube has project identification, a region, and a required quality gate', async () => {
    const properties = await readFile(new URL('../../sonar-project.properties', import.meta.url), 'utf8');
    const entries = new Map(properties.split(/\r?\n/).filter((line) => line.includes('='))
        .map((line) => {
            const separator = line.indexOf('=');
            return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
        }));
    assert.match(entries.get('sonar.projectKey') ?? '', /^[A-Za-z0-9_.:-]+$/);
    assert.match(entries.get('sonar.organization') ?? '', /^[a-z0-9][a-z0-9-]*[a-z0-9]$/);
    assert.equal(entries.get('sonar.region'), 'us');
    assert.equal(entries.get('sonar.qualitygate.wait'), 'true');
    assert.match(workflow, /uses:\s*SonarSource\/sonarqube-scan-action@/);
});