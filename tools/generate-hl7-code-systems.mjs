import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getHl7ExclusionReason } from '../extension/src/providers/presets/hl7-exclusions.js';
import { getUnreviewedReason } from './hl7-review.mjs';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageName = 'hl7.terminology.r4';
const packageDirectory = resolve(repositoryRoot, 'node_modules', packageName);
const targetPath = resolve(
  repositoryRoot,
  'extension/src/providers/presets/hl7-code-systems.json'
);
const checkOnly = process.argv.includes('--check');

const resourceFiles = readdirSync(packageDirectory)
  .filter(fileName => /^CodeSystem-.*\.json$/i.test(fileName))
  .sort();

if (resourceFiles.length === 0) {
  throw new Error(`No CodeSystem resources found in ${packageDirectory}.`);
}

// hl7.terminology.r4 also carries a few code systems owned by third parties.
// They are not redistributed in the bundled preset. The list and the
// "Third Party IP" check live in hl7-exclusions.js, which build-time and
// runtime package discovery share.
const allCodeSystems = resourceFiles.map(fileName =>
  JSON.parse(readFileSync(resolve(packageDirectory, fileName), 'utf8'))
);
const excludedCodeSystems = allCodeSystems
  .map(codeSystem => ({ url: codeSystem.url, reason: getHl7ExclusionReason(codeSystem) }))
  .filter(entry => entry.reason);
const codeSystems = allCodeSystems.filter(codeSystem => !getHl7ExclusionReason(codeSystem));

// Guards for package updates. A new THO release can bring content that HL7
// does not own, or change content that was reviewed. The generator stops until
// someone has reviewed it and either excluded it in hl7-exclusions.js or
// recorded the review in tools/hl7-review.mjs, which also pins what was
// reviewed (publisher, copyright statement, number of concepts).
const unreviewedCodeSystems = codeSystems
  .map(codeSystem => ({ url: codeSystem.url, reason: getUnreviewedReason(codeSystem) }))
  .filter(entry => entry.reason);

if (unreviewedCodeSystems.length > 0) {
  throw new Error(
    'hl7.terminology.r4 contains code systems that have not been reviewed for third-party rights, ' +
    'or that changed since their review: ' +
    unreviewedCodeSystems.map(entry => `${entry.url} (${entry.reason})`).join('; ') +
    '. Exclude them in extension/src/providers/presets/hl7-exclusions.js, or review their licence ' +
    'and record it in REVIEWED_NON_HL7_CODE_SYSTEMS or REVIEWED_COPYRIGHT_STATEMENTS in ' +
    'tools/hl7-review.mjs (and in THIRD_PARTY_NOTICES.md if a notice is needed).'
  );
}

// The narrative (CodeSystem.text) is HTML that the FHIR publisher generates
// from the other elements. Nothing in the extension reads it, and it is about
// half of the data, so the bundled preset leaves it out. The checks above run
// on the complete resources.
const bundledCodeSystems = codeSystems.map(({ text: _narrative, ...codeSystem }) => codeSystem);
const source = `${JSON.stringify(bundledCodeSystems)}\n`;
const exclusionSummary = excludedCodeSystems.length
  ? ` Excluded ${excludedCodeSystems.length} third-party code systems: ` +
    excludedCodeSystems.map(entry => `${entry.url} (${entry.reason})`).join('; ') + '.'
  : '';

if (checkOnly) {
  if (!existsSync(targetPath) || readFileSync(targetPath, 'utf8') !== source) {
    throw new Error(`${targetPath} is out of date. Run npm run generate:hl7.`);
  }

  console.log(`HL7 CodeSystem data is up to date (${codeSystems.length} resources).${exclusionSummary}`);
} else {
  writeFileSync(targetPath, source);
  console.log(`Generated ${codeSystems.length} HL7 CodeSystems.${exclusionSummary}`);
}
