// @vitest-environment jsdom

// What a reader copies from the schema page has to work with the installed
// versions of bpmn-moddle and bpmn-js.
import '../helpers/jsdom-canvas-text.js';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BpmnModdle } from 'bpmn-moddle';
import { describe, expect, it } from 'vitest';
import descriptor from '../../src/moddle/medical-terminology.json' with { type: 'json' };
import { getAnnotations } from '../../src/services/AnnotationHelper.js';
import { createDiagramModeler, installSvgStubs } from '../helpers/diagram.js';

installSvgStubs();

const ROOT = resolve(import.meta.dirname, '../../..');
const PAGE = 'docs-site/src/content/docs/schema.md';
const read = file => readFileSync(resolve(ROOT, file), 'utf8');
const codeBlocks = file => [ ...read(file).matchAll(/```\w+\n([\s\S]*?)```/g) ].map(([ , code ]) => code);

describe('the samples for bpmn-moddle', () => {
  const samples = [ PAGE, 'schema/README.md' ].flatMap(file => codeBlocks(file)
    .filter(code => code.includes("from 'bpmn-moddle'"))
    .map(code => [ file, code ]));

  it('exist on the schema page', () => {
    expect(samples.map(([ file ]) => file)).toContain(PAGE);
  });

  it.each(samples)('run in Node.js as they are (%s)', (_file, code) => {
    // Through stdin: Node.js then finds the packages of the workspace without a temporary file.
    const { status, stderr } = spawnSync(process.execPath, [ '--input-type=module', '-' ], {
      cwd: ROOT, encoding: 'utf8', input: code
    });
    expect(status, stderr).toBe(0);
  });
});

describe('the XML example of the schema page', () => {
  it('is read without a warning', async () => {
    const xml = codeBlocks(PAGE).find(code => code.startsWith('<?xml'));
    const { rootElement, warnings } = await new BpmnModdle({ mt: descriptor }).fromXML(xml);

    expect(warnings).toEqual([]);
    expect(rootElement.rootElements[0].flowElements.flatMap(getAnnotations)).toHaveLength(1);
  });

  it('comes with a link to an annotated diagram that bpmn-js opens', async () => {
    const [ , file ] = read(PAGE).match(/\/blob\/main\/(examples\/[^)]+\.bpmn)\)/) || [];
    expect(file).toBeDefined();

    const modeler = await createDiagramModeler(read(file));
    const annotated = modeler.get('elementRegistry')
      .filter(element => !element.labelTarget && getAnnotations(element.businessObject).length);
    modeler.destroy();
    expect(annotated.length).toBeGreaterThan(0);
  });
});
