import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

function verifyLockfile(manifest, lockfile) {
    const root = lockfile.packages?.[''];
    assert.ok(root, 'The lockfile must include the root package');
    assert.equal(root.name, manifest.name);
    assert.equal(root.version, manifest.version);
    for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
        const expected = manifest[section] ?? {};
        assert.deepEqual(root[section] ?? {}, expected, `${section} differs from the lockfile`);
        for (const name of Object.keys(expected)) { assert.ok(lockfile.packages[`node_modules/${name}`]?.version, `Missing locked version for ${name}`); }
    }
}

test('the lockfile matches the manifest and resolves every direct dependency', async () => {
    const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
    const lockfile = JSON.parse(await readFile(new URL('../../package-lock.json', import.meta.url), 'utf8'));
    verifyLockfile(manifest, lockfile);
});

test('the lockfile check rejects missing packages and mismatched dependencies', () => {
    const manifest = { name: 'example', version: '1.0.0', devDependencies: { tool: '^1.0.0' } };
    const lockfile = { packages: { '': { ...manifest }, 'node_modules/tool': { version: '1.2.0' }, } };
    assert.doesNotThrow(() => verifyLockfile(manifest, lockfile));
    assert.throws(() => verifyLockfile(manifest, {}), /root package/);
    assert.throws(() => verifyLockfile(manifest, { packages: { '': { ...manifest } } }), /Missing locked version/);
    assert.throws(() => verifyLockfile({ ...manifest, devDependencies: { tool: '^2.0.0' } }, lockfile), /differs from the lockfile/);
});