#!/usr/bin/env node
/**
 * Print the test coverage of the published package as Markdown, for the job
 * summary of the validate workflow. Reads the `json-summary` report that
 * `npm run test:coverage` writes. Thresholds are enforced by Vitest, not here.
 *
 * Usage: node tools/coverage-summary.mjs [coverage-summary.json]
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const METRICS = ['statements', 'branches', 'functions', 'lines'];
const LOWEST_FILES = 10;

const percent = ({ covered, total }) => total === 0 ? '–' : `${(100 * covered / total).toFixed(1)} %`;
const row = (label, metrics) => `| ${label} | ${METRICS.map(metric => percent(metrics[metric])).join(' | ')} |`;
const table = (heading, rows) => [
  `| ${heading} | Statements | Branches | Functions | Lines |`,
  '|---|---:|---:|---:|---:|',
  ...rows
];

/**
 * @param {Record<string, Record<string, { covered: number, total: number }>>} summary
 *   Parsed coverage-summary.json: `total` plus one entry per absolute file path.
 * @returns {string} Markdown with one table per directory and one for the files
 *   with the lowest branch coverage.
 */
export function formatCoverageSummary({ total, ...entries }) {
  const files = Object.entries(entries).map(([path, metrics]) => ({
    path: path.replaceAll('\\', '/').replace(/^.*\/src\//, 'src/'),
    metrics
  }));
  const directories = new Map();

  for (const { path, metrics } of files) {
    const [, directory, ...rest] = path.split('/');
    const label = `src/${rest.length ? `${directory}/` : ''}`;
    if (!directories.has(label)) {
      directories.set(label, Object.fromEntries(METRICS.map(metric => [metric, { covered: 0, total: 0 }])));
    }
    for (const metric of METRICS) {
      directories.get(label)[metric].covered += metrics[metric].covered;
      directories.get(label)[metric].total += metrics[metric].total;
    }
  }

  const branchRate = ({ metrics: { branches } }) => branches.covered / branches.total;
  const lowest = files
    .filter(({ metrics }) => metrics.branches.covered < metrics.branches.total)
    .sort((a, b) => branchRate(a) - branchRate(b) || a.path.localeCompare(b.path))
    .slice(0, LOWEST_FILES);

  return [
    '### Test coverage of the published package',
    '',
    ...table('Directory', [
      ...[...directories].sort(([a], [b]) => a.localeCompare(b)).map(([label, metrics]) => row(`\`${label}\``, metrics)),
      row('**All files**', total)
    ]),
    '',
    `<details><summary>${lowest.length} files with the lowest branch coverage</summary>`,
    '',
    ...table('File', lowest.map(({ path, metrics }) => row(`\`${path}\``, metrics))),
    '',
    '</details>',
    '',
    'Code that tests start in a child process, such as `src/cli/`, is not measured.',
    ''
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const path = process.argv[2] || resolve(repoRoot, 'extension/coverage/coverage-summary.json');

  if (existsSync(path)) {
    process.stdout.write(formatCoverageSummary(JSON.parse(readFileSync(path, 'utf8'))));
  } else {
    // Vitest writes no report when a test fails.
    console.log('No coverage report was written: a test or an earlier step failed.');
  }
}
