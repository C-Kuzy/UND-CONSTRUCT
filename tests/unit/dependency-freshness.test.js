import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dependencyFreshness } from '../../.github/scripts/check-dependencies.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const checker = resolve(root, '.github/scripts/check-dependencies.js');
const scratch = mkdtempSync(join(tmpdir(), 'und-dependency-tests-'));
const registryStub = join(scratch, 'npm-stub.mjs');
writeFileSync(registryStub, `
import { readFileSync } from 'node:fs';
const lock = JSON.parse(readFileSync(process.env.TASK_LOCKFILE, 'utf8'));
const requested = process.argv.at(-3);
const entry = lock.packages['node_modules/' + requested]
    ?? Object.values(lock.packages).find((item) => item.name === requested);
if (!entry || (entry.name && entry.name !== requested)) {
    console.error('Unknown registry package: ' + requested);
    process.exit(1);
}
if (process.env.TASK_REGISTRY_MODE === 'offline') {
    console.error('Registry unavailable');
    process.exit(1);
}
if (process.env.TASK_REGISTRY_MODE === 'invalid') {
    process.stdout.write('not json');
    process.exit(0);
}
const locked = entry.version;
const major = Number(locked.split('.')[0]);
const versions = [locked, ...[1, 2, 3].map((offset) => (major + offset) + '.0.0')];
const offset = Number(process.env.TASK_REGISTRY_MODE);
console.log(JSON.stringify({ 'dist-tags.latest': versions[offset], versions }));
`);
after(() => rmSync(scratch, { recursive: true, force: true }));

function runChecker({ mode = '0', script = checker, projectRoot = root, withNpm = true } = {}) {
    const env = {
        ...process.env,
        TASK_LOCKFILE: join(projectRoot, 'package-lock.json'),
        TASK_REGISTRY_MODE: mode,
    };
    if (withNpm) env.npm_execpath = registryStub;
    else delete env.npm_execpath;
    const result = spawnSync(process.execPath, [script], { cwd: projectRoot, env, encoding: 'utf8' });
    if (result.error) throw result.error;
    return result;
}

function makeProject(name, manifest, packages) {
    const projectRoot = join(scratch, name);
    const script = join(projectRoot, '.github/scripts/check-dependencies.js');
    mkdirSync(dirname(script), { recursive: true });
    copyFileSync(checker, script);
    writeFileSync(join(projectRoot, 'package.json'), JSON.stringify({ type: 'module', ...manifest }));
    writeFileSync(join(projectRoot, 'package-lock.json'), JSON.stringify({ packages }));
    return { script, projectRoot };
}

const publishedVersions = [
    '1.9.0', '1.10.0', '1.10.1', '2.0.0-rc.1', '2.0.0', '2.0.1', '2.1.0',
];

test('the npm latest release is current even if another channel has a newer release', () => {
    assert.deepEqual(dependencyFreshness('2.0.1', '2.0.1', publishedVersions), {
        releasesBehind: 0, withinLimit: true,
    });
});

test('the freshness rule allows exactly two newer stable releases', () => {
    assert.deepEqual(dependencyFreshness('1.10.1', '2.0.1', publishedVersions), {
        releasesBehind: 2, withinLimit: true,
    });
});

test('the freshness rule rejects three newer stable releases across a major update', () => {
    assert.deepEqual(dependencyFreshness('1.10.0', '2.0.1', publishedVersions), {
        releasesBehind: 3, withinLimit: false,
    });
});

test('a missing latest release fails the check', () => {
    assert.throws(() => dependencyFreshness('1.10.1', '2.0.2', publishedVersions), /stable npm latest/);
});

test('invalid or prerelease versions and invalid release lists are rejected', () => {
    for (const [locked, latest, versions] of [
        ['1.0.0-rc.1', '2.0.1', publishedVersions],
        ['1.10.1', '2.0.0-rc.1', publishedVersions],
        ['1.10.1', '2.0.1', null],
        ['01.2.3', '2.0.1', publishedVersions],
    ]) {
        assert.throws(() => dependencyFreshness(locked, latest, versions), /stable locked version/);
    }
});

test('build metadata is accepted and versions beyond npm latest are ignored', () => {
    assert.deepEqual(dependencyFreshness('1.0.0+build.1', '1.1.0+build.2', [
        '1.0.0+build.1', '1.1.0+build.2', '1.2.0', '1.3.0-rc.1',
    ]), { releasesBehind: 1, withinLimit: true });
});

test('the CLI checks locked dependencies and enforces the two-release limit', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const names = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.optionalDependencies })
        .sort((first, second) => first.localeCompare(second, 'en'));
    for (const [mode, status, label] of [['0', 0, '0 stable releases behind'], ['2', 0, '2 stable releases behind'], ['3', 1, 'exceeds the limit of 2']]) {
        const result = runChecker({ mode });
        assert.equal(result.status, status, result.stderr);
        const lines = (status ? result.stderr : result.stdout).trim().split('\n');
        assert.equal(lines.length, names.length);
        for (const [index, name] of names.entries()) {
            assert.ok(lines[index].startsWith(`${name} `), lines[index]);
            assert.match(lines[index], new RegExp(label));
        }
    }
});

test('the CLI reports missing npm, invalid registry responses, and registry failures', () => {
    for (const [options, message] of [
        [{ withNpm: false }, /Run this check with npm run check:dependencies/],
        [{ mode: 'invalid' }, /SyntaxError/],
        [{ mode: 'offline' }, /Registry unavailable/],
    ]) {
        const result = runChecker(options);
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, message);
    }
});

test('the CLI rejects a dependency missing from the lockfile', () => {
    const project = makeProject('missing-lock', { dependencies: { 'missing-package': '^1.0.0' } }, {});
    const result = runChecker(project);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Missing locked version for missing-package/);
});

test('the CLI checks each dependency section and resolves npm aliases', () => {
    const project = makeProject('aliases', {
        dependencies: { 'alias-package': 'npm:real-package@^1.0.0' },
        devDependencies: { 'dev-package': '^2.0.0' },
        optionalDependencies: { 'optional-package': '^3.0.0' },
    }, {
        'node_modules/alias-package': { name: 'real-package', version: '1.0.0' },
        'node_modules/dev-package': { version: '2.0.0' },
        'node_modules/optional-package': { version: '3.0.0' },
    });
    const result = runChecker({ ...project, mode: '2' });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.trim().split('\n').map((line) => line.split(' ')[0]), [
        'alias-package', 'dev-package', 'optional-package',
    ]);
    assert.match(result.stdout, /2 stable releases behind/);
});

test('the CLI reports dependency names in alphabetical order across sections', () => {
    const project = makeProject('alphabetical', {
        dependencies: { 'alpha.thing': '^1.0.0', 'alpha2': '^1.0.0', zebra: '^1.0.0' },
        devDependencies: { 'alpha_thing': '^1.0.0', '@scope/zeta': '^1.0.0' },
        optionalDependencies: { 'alpha-thing': '^1.0.0', alpha10: '^1.0.0' },
    }, Object.fromEntries([
        'alpha.thing', 'alpha2', 'zebra', 'alpha_thing', '@scope/zeta', 'alpha-thing', 'alpha10',
    ].map((name) => [`node_modules/${name}`, { version: '1.0.0' }])));
    const result = runChecker(project);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.trim().split('\n').map((line) => line.split(' ')[0]), [
        '@scope/zeta', 'alpha_thing', 'alpha-thing', 'alpha.thing', 'alpha10', 'alpha2', 'zebra',
    ]);
});