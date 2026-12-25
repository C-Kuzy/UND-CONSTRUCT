import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCoverageWriter } from '../system/coverage-writer.js';

test('coverage flush waits for all pending writes and ignores empty data', async () => {
    const writes = [];
    const writer = createCoverageWriter((coverage) => new Promise((resolve) => { writes.push({ coverage, resolve }); }));
    await writer.save(null);
    const first = writer.save({ id: 1 });
    const second = writer.save({ id: 2 });
    let flushed = false;
    const flush = writer.flush().then(() => { flushed = true; });
    await Promise.resolve();
    assert.equal(writes.length, 2);
    assert.equal(flushed, false);
    writes[0].resolve();
    await first;
    assert.equal(flushed, false);
    writes[1].resolve();
    await Promise.all([second, flush]);
    assert.equal(flushed, true);
});

test('coverage flush reports failed writes even when the caller handled the rejection', async () => {
    const failure = new Error('disk unavailable');
    const writer = createCoverageWriter(() => { throw failure; });
    await assert.rejects(writer.save({ id: 1 }), /disk unavailable/);
    await assert.rejects(writer.flush(), (error) => {
        assert.ok(error instanceof AggregateError);
        assert.deepEqual(error.errors, [failure]);
        return true;
    });
});