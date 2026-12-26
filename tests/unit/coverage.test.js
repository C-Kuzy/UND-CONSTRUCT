import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { addLcov, checkCoverage, checkFileCoverage } from '../coverage/check.js';

const source = resolve('web/example.js');
const summary = (covered, total) => ({
    total: { lines: { covered, total }, branches: { covered, total } },
    [source]: {},
});

test('coverage accepts exactly 85% and rejects a result just below it', () => {
    assert.doesNotThrow(() => checkCoverage(summary(85, 100), [source]));
    assert.throws(() => checkCoverage(summary(8499, 10000), [source]), /below 85%/);
});

test('coverage rejects missing, extra, or empty application data', () => {
    assert.throws(() => checkCoverage(summary(100, 100), [source, 'web/missing.js']), /missing/);
    assert.throws(() => checkCoverage(summary(100, 100), ['web/other.js']), /unexpected/);
    assert.throws(() => checkCoverage(summary(0, 0), [source]), /empty/);
    assert.throws(() => checkCoverage({}, [source]), /missing/);
});

test('unit coverage is included and incomplete or duplicate reports are rejected', () => {
    const data = summary(90, 100);
    addLcov(data, 'SF:.github/scripts/example.js\nLF:10\nLH:8\nBRF:4\nBRH:3\nend_of_record\n');
    assert.deepEqual(data.total.lines, { covered: 98, total: 110 });
    assert.deepEqual(data.total.branches, { covered: 93, total: 104 });
    assert.deepEqual(data[resolve('.github/scripts/example.js')], {
        lines: { covered: 8, total: 10 }, branches: { covered: 3, total: 4 },
    });
    assert.doesNotThrow(() => checkCoverage(data, [source, '.github/scripts/example.js']));
    assert.throws(() => addLcov(data, 'SF:.github/scripts/example.js\nLF:1\nLH:1\nBRF:1\nBRH:1\nend_of_record'), /Duplicate/);
    assert.throws(() => addLcov(data, 'SF:.github/scripts/invalid.js\nLF:1\nend_of_record'), /Invalid/);
    assert.throws(() => addLcov(data, ''), /No unit-test coverage/);
});

test('the per-file gate rejects low, missing, or invalid coverage even when the total passes', () => {
    const data = summary(100, 100);
    data[source] = { lines: { covered: 85, total: 100 }, branches: { covered: 85, total: 100 } };
    assert.doesNotThrow(() => checkFileCoverage(data, [source]));
    data[source].lines.covered = 84;
    assert.doesNotThrow(() => checkCoverage(data, [source]));
    assert.throws(() => checkFileCoverage(data, [source]), /lines coverage 84.00% is below 85%/);
    data[source].lines.covered = 85;
    data[source].branches.covered = 84;
    assert.throws(() => checkFileCoverage(data, [source]), /branches coverage 84.00% is below 85%/);
    data[source].branches = { covered: 0, total: 0 };
    assert.doesNotThrow(() => checkFileCoverage(data, [source]));
    data[source].lines = { covered: 0, total: 0 };
    assert.throws(() => checkFileCoverage(data, [source]), /empty lines/);
    assert.throws(() => checkFileCoverage(data, ['web/missing.js']), /missing/);
    assert.throws(() => checkFileCoverage(data, []), /No individual coverage sources/);
});