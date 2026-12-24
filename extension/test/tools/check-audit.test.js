// The decision of the dependency audit in validate.yml (tools/check-audit.mjs):
// one known false positive is left out, and only while the lockfile resolves
// that package from Simplifier. Everything else rated high or critical fails.
//
// Run: npx --workspace extension vitest run test/tools/check-audit.test.js
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { ALLOWED_ADVISORY, ALLOWED_RESOLVED, blockingFindings } from '../../../tools/check-audit.mjs';

const script = fileURLToPath(new URL('../../../tools/check-audit.mjs', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'check-audit-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** The report npm gives today: the FHIR core package and what depends on it. */
const report = (more = {}) => ({
  auditReportVersion: 2,
  vulnerabilities: {
    'hl7.fhir.r4.core': {
      name: 'hl7.fhir.r4.core',
      severity: 'critical',
      via: [{ name: 'hl7.fhir.r4.core', url: `https://github.com/advisories/${ALLOWED_ADVISORY}`, severity: 'critical' }],
      effects: ['hl7.terminology.r4', 'dvmd.kdl.r4']
    },
    'hl7.terminology.r4': { name: 'hl7.terminology.r4', severity: 'critical', via: ['hl7.fhir.r4.core'], effects: [] },
    'dvmd.kdl.r4': { name: 'dvmd.kdl.r4', severity: 'critical', via: ['hl7.fhir.r4.core'], effects: [] },
    ...more
  }
});
const lock = (resolved = ALLOWED_RESOLVED) => ({ packages: { 'node_modules/hl7.fhir.r4.core': { resolved } } });
const names = findings => findings.map(finding => finding.name).sort();

describe('blockingFindings', () => {
  it('leaves out the known false positive and what it alone affects', () => {
    expect(blockingFindings(report(), lock())).toEqual([]);
    expect(blockingFindings({ vulnerabilities: {} }, lock())).toEqual([]);
  });

  it('keeps it when the lockfile takes the package from anywhere else', () => {
    const all = ['dvmd.kdl.r4', 'hl7.fhir.r4.core', 'hl7.terminology.r4'];
    expect(names(blockingFindings(report(), lock('https://registry.npmjs.org/hl7.fhir.r4.core/-/hl7.fhir.r4.core-4.0.1.tgz')))).toEqual(all);
    expect(names(blockingFindings(report(), { packages: {} }))).toEqual(all);
  });

  it('keeps it when the package has a second advisory, or an affected package one of its own', () => {
    const second = report();
    second.vulnerabilities['hl7.fhir.r4.core'].via.push({ url: 'https://github.com/advisories/GHSA-0000-0000-0000' });
    expect(blockingFindings(second, lock())).toHaveLength(3);
    const own = report();
    own.vulnerabilities['dvmd.kdl.r4'].via.push({ url: 'https://github.com/advisories/GHSA-0000-0000-0000' });
    expect(blockingFindings(own, lock())).toHaveLength(3);
  });

  it('reports every other finding rated high or critical, and no lower one', () => {
    const more = report({
      tar: { name: 'tar', severity: 'high', via: [{ url: 'https://github.com/advisories/GHSA-0000-0000-0000' }], effects: [] },
      ms: { name: 'ms', severity: 'moderate', via: [{ url: 'https://github.com/advisories/GHSA-1111-1111-1111' }], effects: [] }
    });
    expect(names(blockingFindings(more, lock()))).toEqual(['tar']);
  });

  it('rejects the output of an audit that did not run', () => {
    expect(() => blockingFindings({ error: { code: 'ENOLOCK' } }, lock())).toThrow(/no report/);
    expect(() => blockingFindings({ message: 'request failed' }, lock())).toThrow(/no report/);
  });
});

describe('node tools/check-audit.mjs', () => {
  const run = (audit, lockfile) => {
    const files = { audit: join(scratch, 'audit.json'), lock: join(scratch, 'package-lock.json') };
    writeFileSync(files.audit, typeof audit === 'string' ? audit : JSON.stringify(audit));
    writeFileSync(files.lock, JSON.stringify(lockfile));
    const result = spawnSync(process.execPath, [script, files.audit, '--lock', files.lock], { encoding: 'utf8' });
    return { status: result.status, out: `${result.stdout}${result.stderr}` };
  };

  it('exits 0 on the known false positive alone', () => {
    const { status, out } = run(report(), lock());
    expect(out).toContain('OK   audit');
    expect(status).toBe(0);
  });

  it('exits 1 on a finding, on another source of the package and on no report', () => {
    const high = { name: 'tar', severity: 'high', via: [{ url: 'https://github.com/advisories/GHSA-0000-0000-0000' }], effects: [] };
    expect(run(report({ tar: high }), lock())).toMatchObject({ status: 1, out: expect.stringContaining('FAIL audit: 1 finding(s)') });
    expect(run(report(), lock('https://registry.npmjs.org/x.tgz'))).toMatchObject({ status: 1, out: expect.stringContaining('FAIL audit: 3 finding(s)') });
    expect(run('', lock())).toMatchObject({ status: 1, out: expect.stringContaining('FAIL audit') });
    expect(spawnSync(process.execPath, [script], { encoding: 'utf8' }).status).toBe(1);
  });
});
