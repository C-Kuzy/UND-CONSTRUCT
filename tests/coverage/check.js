import { resolve } from 'node:path';

export function addLcov(summary, report) {
    let records = 0;
    for (const block of report.split('end_of_record')) {
        const fields = Object.fromEntries(block.trim().split(/\r?\n/)
            .filter((line) => /^(SF|LF|LH|BRF|BRH):/.test(line))
            .map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)]));
        if (!fields.SF) continue;
        const source = resolve(fields.SF);
        if (summary[source]) throw new Error(`Duplicate coverage source: ${source}`);

        const fileCoverage = {};
        for (const [metric, found, hit] of [['lines', 'LF', 'LH'], ['branches', 'BRF', 'BRH']]) {
            if (!/^\d+$/.test(fields[found] ?? '') || !/^\d+$/.test(fields[hit] ?? '')) {
                throw new Error(`Invalid LCOV ${metric} coverage for ${source}.`);
            }
            const total = Number(fields[found]);
            const covered = Number(fields[hit]);
            if (covered > total) throw new Error(`Invalid LCOV ${metric} coverage for ${source}.`);
            fileCoverage[metric] = { covered, total };
            summary.total[metric].total += total;
            summary.total[metric].covered += covered;
        }
        summary[source] = fileCoverage;
        records += 1;
    }
    if (!records) throw new Error('No unit-test coverage was reported.');
}

function checkMetrics(metrics, label, minimum, allowNoBranches = false) {
    for (const metric of ['lines', 'branches']) {
        const { covered, total } = metrics?.[metric] ?? {};
        if (!Number.isInteger(total) || total < 0 || !Number.isInteger(covered) || covered < 0 || covered > total) {
            throw new Error(`Invalid or empty ${metric} coverage for ${label}.`);
        }
        if (total === 0 && allowNoBranches && metric === 'branches') continue;
        if (total === 0) throw new Error(`Invalid or empty ${metric} coverage for ${label}.`);
        const percentage = covered / total * 100;
        if (percentage < minimum) {
            throw new Error(`${label} ${metric} coverage ${percentage.toFixed(2)}% is below ${minimum}%.`);
        }
    }
}

export function checkCoverage(summary, sources, minimum = 85) {
    if (!summary?.total || sources.length === 0) { throw new Error('Coverage data or application sources are missing.'); }

    const expected = new Set(sources.map((source) => resolve(source)));
    const reported = new Set(Object.keys(summary).filter((key) => key !== 'total').map((key) => resolve(key)));
    const missing = [...expected].filter((source) => !reported.has(source));
    const unexpected = [...reported].filter((source) => !expected.has(source));
    if (missing.length || unexpected.length) { throw new Error(`Coverage sources do not match configured files: missing ${missing.join(', ') || 'none'}; unexpected ${unexpected.join(', ') || 'none'}.`); }
    checkMetrics(summary.total, 'Combined', minimum);
}

export function checkFileCoverage(summary, sources, minimum = 85) {
    if (!sources.length) throw new Error('No individual coverage sources were specified.');
    for (const source of sources) {
        const path = resolve(source);
        if (!summary?.[path]) throw new Error(`Coverage is missing for ${path}.`);
        checkMetrics(summary[path], path, minimum, true);
    }
}
