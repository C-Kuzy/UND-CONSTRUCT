import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { addLcov, checkCoverage, checkFileCoverage } from './check.js';

const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run coverage with npm run test:coverage.');

function run(args, env = process.env) {
    const result = spawnSync(process.execPath, args, { stdio: 'inherit', env });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
}

function javascriptFiles(directory) {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return javascriptFiles(path);
        return entry.isFile() && /\.[cm]?js$/.test(entry.name) ? [resolve(path)] : [];
    });
}

rmSync('.nyc_output', { recursive: true, force: true });
rmSync('coverage', { recursive: true, force: true });
run([npm, 'run', 'test:system'], { ...process.env, VITE_COVERAGE: 'true' });
run([resolve('node_modules/nyc/bin/nyc.js'), 'report', '--reporter=text', '--reporter=lcov', '--reporter=json-summary']);
const unitTests = readdirSync('tests/unit').filter((name) => name.endsWith('.test.js'))
    .map((name) => join('tests/unit', name));
run([
    '--experimental-test-coverage', '--test-coverage-include=.github/scripts/**/*.js',
    '--test-coverage-include=.github/scripts/**/*.cjs', '--test-coverage-include=.github/scripts/**/*.mjs',
    '--test-coverage-include=vite.config.js', '--test-coverage-include=playwright.config.js',
    '--test-reporter=spec', '--test-reporter-destination=stdout',
    '--test-reporter=lcov', '--test-reporter-destination=coverage/unit-lcov.info',
    '--test', ...unitTests,
]);

const summary = JSON.parse(readFileSync('coverage/coverage-summary.json', 'utf8'));
addLcov(summary, readFileSync('coverage/unit-lcov.info', 'utf8'));
checkCoverage(summary, [
    ...javascriptFiles('web'), ...javascriptFiles('.github/scripts'),
    resolve('vite.config.js'), resolve('playwright.config.js'),
]);
const protectedSources = [
    'web/effects/transitions.js', 'web/games/dino/effects/game.js',
    '.github/scripts/check-dependencies.js', 'vite.config.js',
];
checkFileCoverage(summary, protectedSources);
for (const metric of ['lines', 'branches']) {
    const { covered, total } = summary.total[metric];
    console.log(`Combined ${metric} coverage: ${(covered / total * 100).toFixed(2)}% (${covered}/${total}), minimum 85%.`);
}
console.log('Each requested file also meets the 85% line and branch coverage minimum.');
