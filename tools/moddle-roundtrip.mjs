#!/usr/bin/env node
/**
 * Lossless / stability roundtrip check for BPMN files carrying the clinical
 * `mt:` extensions (BLOCKING on instability).
 *
 * The standard BPMN20.xsd cannot validate extension content (it passes via the
 * schema's `processContents="lax"` rule), so the *extension* correctness is
 * checked here instead, with the real moddle metamodel registered.
 *
 * For each file:
 *   1. parse (fromXML) with the `mt:` moddle extension registered
 *   2. serialize (toXML, formatted)        -> A
 *   3. re-parse A and re-serialize          -> B
 *   4. assert A === B                        (stable / idempotent serialization)
 *   5. compare extension-element count input vs A (detect dropped elements)
 *   6. surface bpmn-moddle parse warnings    (unknown/unparsable extension content)
 *
 * Severity:
 *   FAIL (exit 1) always : serialization is not stable (A !== B)
 *   FAIL (exit 1) always : a registered extension element was dropped on parse
 *   FAIL (exit 1) always : the diagram cannot be written back
 *   FAIL (exit 1) always : a given path does not exist, or there is no diagram to check
 *   WARN (exit 0) default : bpmn-moddle parse warnings  ->  with `--strict`, these FAIL
 *
 * Usage: node tools/moddle-roundtrip.mjs [--strict] [file or directory ...]
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BpmnModdle } from 'bpmn-moddle';
import { bpmnFilesOrExit } from './bpmn-files.mjs';
import { bindingProblems } from './lib/config.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// Load the shipped moddle descriptors via fs (portable across Node 18/20/22 —
// avoids JSON import-attribute syntax differences).
const mt = JSON.parse(readFileSync(join(here, '../extension/src/moddle/medical-terminology.json'), 'utf8'));

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const files = bpmnFilesOrExit('roundtrip', args.filter((a) => !a.startsWith('--')));

/** Count `<mt:*>` element openings in a serialized document. */
const extCount = (xml) => (xml.match(/<mt:[A-Za-z]/g) || []).length;

/**
 * The declarations that bind a registered prefix such as `mt` to another
 * namespace. moddle cannot write such data back, but its error names a prefix
 * ("ns0") that is not in the file.
 */
function reboundPrefixes(xml, moddle) {
  const declarations = [...xml.matchAll(/\sxmlns:([^\s=]+)=(["'])(.*?)\2/gs)]
    .map(([, prefix, , uri]) => ({ prefix, uri }));
  return new Set(bindingProblems(declarations, moddle.getPackages()));
}

let failures = 0;
let warningsTotal = 0;

console.log(`roundtrip: checking ${files.length} file(s)${strict ? ' (strict)' : ''}…\n`);

for (const file of files) {
  const xml = readFileSync(file, 'utf8');
  const moddle = new BpmnModdle({ mt });

  let rootElement;
  let warnings = [];
  try {
    ({ rootElement, warnings = [] } = await moddle.fromXML(xml));
  } catch (err) {
    console.log(`✖ ${file}\n    parse error: ${err.message}`);
    failures++;
    continue;
  }

  let a;
  let b;
  try {
    ({ xml: a } = await moddle.toXML(rootElement, { format: true }));
    const reparsed = await moddle.fromXML(a);
    ({ xml: b } = await moddle.toXML(reparsed.rootElement, { format: true }));
  } catch (err) {
    console.log(`✖ ${file}\n    cannot be written back: ${err.message}`);
    for (const problem of reboundPrefixes(xml, moddle)) console.log(`    ${problem}`);
    failures++;
    continue;
  }

  const stable = a === b;
  const inCount = extCount(xml);
  const outCount = extCount(a);
  const droppedKnown = inCount > outCount; // an extension element vanished on parse

  const hardFail = !stable || droppedKnown;
  const lossy = warnings.length > 0;
  warningsTotal += warnings.length;

  const status = hardFail || (strict && lossy) ? '✖' : lossy ? '⚠' : '✓';
  console.log(`${status} ${file}`);
  console.log(`    stable=${stable}  extension-elements ${inCount} -> ${outCount}`);

  if (!stable) {
    console.log('    serialization is NOT idempotent (re-serializing changed the output)');
  }
  if (droppedKnown) {
    console.log(`    registered extension element(s) were dropped on parse (${inCount} -> ${outCount})`);
  }
  if (warnings.length) {
    for (const w of warnings) {
      const msg = String(w.message || w).split('\n')[0];
      console.log(`    warning: ${msg}`);
    }
  }
  console.log('');

  if (hardFail) failures++;
  else if (strict && lossy) failures++;
}

if (warningsTotal && !strict) {
  console.log(
    `roundtrip: ${warningsTotal} parse warning(s) — non-fatal (extension content the moddle model does not define).`
  );
  console.log('roundtrip: run with --strict to treat these as failures.');
}

if (failures) {
  console.error(`\nroundtrip: ${failures} file(s) failed.`);
  process.exit(1);
}
console.log('roundtrip: OK.');
