#!/usr/bin/env node
// Decides the dependency audit of the gate (validate.yml, job
// "BPMN conformance & conventions"): reads the report of
// `npm audit --omit=dev --audit-level=high --json` and fails on every finding
// rated high or critical, except the one known false positive.
//
// The npm package named hl7.fhir.r4.core on npmjs.com is malicious
// (GHSA-qg8x-2hq5-hwf3). This repository installs a data-only FHIR package of
// that name from Simplifier, pinned by the lockfile. npm audit cannot tell the
// two apart, so that finding, and the packages affected only through it, are
// left out while the lockfile still resolves the package from Simplifier.
//
// Usage: node tools/check-audit.mjs <audit.json> [--lock <package-lock.json>]
// Exit 0: nothing left. Exit 1: a finding, or no readable report.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const ALLOWED_ADVISORY = 'GHSA-qg8x-2hq5-hwf3';
export const ALLOWED_PACKAGE = 'hl7.fhir.r4.core';
export const ALLOWED_RESOLVED = 'https://packages.simplifier.net/hl7.fhir.r4.core/4.0.1';

/**
 * The findings rated high or critical that fail the gate.
 * @param {object} audit the JSON report of `npm audit`
 * @param {object} lockfile the parsed package-lock.json
 * @returns {object[]} the remaining findings
 * @throws {Error} when the report has no list of vulnerabilities
 */
export function blockingFindings(audit, lockfile) {
  // When npm audit itself fails (registry not reachable, unreadable lockfile),
  // its output has no list of vulnerabilities.
  if (!audit || audit.error || typeof audit.vulnerabilities !== 'object' || audit.vulnerabilities === null) {
    throw new Error(`npm audit returned no report: ${JSON.stringify(audit, null, 2)}`);
  }
  const vulnerabilities = { ...audit.vulnerabilities };
  const core = vulnerabilities[ALLOWED_PACKAGE];
  const resolved = lockfile?.packages?.[`node_modules/${ALLOWED_PACKAGE}`]?.resolved;
  const affected = new Set([ALLOWED_PACKAGE, ...(core?.effects || [])]);
  const isOnlyAllowedFinding = core?.via?.length === 1 &&
    Boolean(core.via[0]?.url?.includes(ALLOWED_ADVISORY)) &&
    [...affected].filter(name => name !== ALLOWED_PACKAGE).every(name => (vulnerabilities[name]?.via || []).every(
      entry => typeof entry === 'string' && affected.has(entry)
    ));
  if (isOnlyAllowedFinding && resolved === ALLOWED_RESOLVED) {
    for (const name of affected) delete vulnerabilities[name];
  }
  return Object.values(vulnerabilities).filter(finding => finding.severity === 'high' || finding.severity === 'critical');
}

function main(argv) {
  const lockAt = argv.indexOf('--lock');
  const lockFile = lockAt === -1 ? 'package-lock.json' : argv[lockAt + 1];
  const [reportFile] = argv.filter((arg, index) => arg !== '--lock' && (lockAt === -1 || index !== lockAt + 1));
  if (!reportFile || !lockFile) {
    console.error('Usage: node tools/check-audit.mjs <audit.json> [--lock <package-lock.json>]');
    return 1;
  }
  let remaining;
  try {
    remaining = blockingFindings(JSON.parse(readFileSync(reportFile, 'utf8')), JSON.parse(readFileSync(lockFile, 'utf8')));
  } catch (error) {
    console.error(`FAIL audit: ${error.message}`);
    return 1;
  }
  if (remaining.length) {
    console.error(JSON.stringify(remaining, null, 2));
    console.error(`FAIL audit: ${remaining.length} finding(s) rated high or critical in the shipped dependencies`);
    return 1;
  }
  console.log('OK   audit: no finding rated high or critical in the shipped dependencies');
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
