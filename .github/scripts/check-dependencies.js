import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const MAX_RELEASES_BEHIND = 2;
const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function versionParts(version) {
    return STABLE_VERSION.exec(version)?.slice(1).map(Number);
}

function compareVersions([major, minor, patch], [otherMajor, otherMinor, otherPatch]) {
    return major - otherMajor || minor - otherMinor || patch - otherPatch;
}

export function dependencyFreshness(lockedVersion, latestVersion, publishedVersions) {
    const locked = versionParts(lockedVersion);
    const latest = versionParts(latestVersion);
    if (!locked || !latest || !Array.isArray(publishedVersions) || !publishedVersions.includes(latestVersion)) {
        throw new Error('Expected a stable locked version and a stable npm latest version in the release list.');
    }

    const releasesBehind = publishedVersions.filter((version) => {
        const parts = versionParts(version);
        return parts && compareVersions(parts, locked) > 0 && compareVersions(parts, latest) <= 0;
    }).length;

    return { releasesBehind, withinLimit: releasesBehind <= MAX_RELEASES_BEHIND };
}

async function checkDependencies() {
    const npmPath = process.env.npm_execpath;
    if (!npmPath) { throw new Error('Run this check with npm run check:dependencies.'); }

    const [manifest, lockfile] = await Promise.all([
        readFile(new URL('../../package.json', import.meta.url), 'utf8'),
        readFile(new URL('../../package-lock.json', import.meta.url), 'utf8'),
    ]);
    const { dependencies, devDependencies, optionalDependencies } = JSON.parse(manifest);
    const { packages } = JSON.parse(lockfile);
    const names = Object.keys({ ...dependencies, ...devDependencies, ...optionalDependencies })
        .sort((first, second) => first.localeCompare(second, 'en'));
    const checks = await Promise.all(names.map(async (name) => {
        const entry = packages?.[`node_modules/${name}`];
        if (!entry?.version) { throw new Error(`Missing locked version for ${name}.`); }
        const { stdout } = await run(process.execPath, [
            npmPath, 'view', '--json', '--prefer-online', '--', entry.name ?? name, 'dist-tags.latest', 'versions',
        ], { timeout: 30_000 });
        const { 'dist-tags.latest': latest, versions } = JSON.parse(stdout);
        return { name, locked: entry.version, latest, ...dependencyFreshness(entry.version, latest, versions) };
    }));

    for (const { name, locked, latest, releasesBehind, withinLimit } of checks) {
        const status = `${name} ${locked} (latest ${latest}, ${releasesBehind} stable releases behind)`;
        if (withinLimit) { console.log(status); }
        else {
            console.error(`${status} exceeds the limit of ${MAX_RELEASES_BEHIND} releases.`);
            process.exitCode = 1;
        }
    }
}

if (import.meta.main) { await checkDependencies(); }