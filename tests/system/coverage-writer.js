export function createCoverageWriter(writeCoverage) {
    const pending = new Set();
    const failures = [];

    function save(coverage) {
        if (!coverage) return Promise.resolve();
        const write = Promise.resolve().then(() => writeCoverage(coverage));
        pending.add(write);
        write.then(
            () => { pending.delete(write); },
            (error) => { pending.delete(write); failures.push(error); },
        );
        return write;
    }

    async function flush() {
        while (pending.size) { await Promise.allSettled([...pending]); }
        if (failures.length) { throw new AggregateError(failures, 'Failed to save test coverage.'); }
    }
    return { save, flush };
}