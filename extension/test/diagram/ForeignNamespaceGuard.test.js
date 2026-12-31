// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import BpmnModeler from 'bpmn-js/lib/Modeler.js';
import { afterEach, describe, expect, it } from 'vitest';
import { getGeneratedPrefix } from '../../src/diagram/ForeignNamespaceGuard.js';
import descriptor from '../../src/moddle/medical-terminology.json';
import { saveAnnotation } from '../../src/services/AnnotationModeling.js';
import { getAnnotations } from '../../src/services/AnnotationHelper.js';
import { openModeler } from '../helpers/headless-modeler.js';

const V1 = descriptor.uri;
const V2 = V1.replace(/v1$/, 'v2');
const EXAMPLE = readFileSync(
  resolve(import.meta.dirname, '../../../examples/valid/lung-cancer-staging-annotated.bpmn'),
  'utf8'
);
const FOREIGN = EXAMPLE.replace(`xmlns:mt="${V1}"`, `xmlns:mt="${V2}"`);
const WARNING = /prefix "mt" is bound to the namespace ".*\/v2".*kept on save/;

const countAnnotations = xml => (xml.match(/<mt:annotation /g) || []).length;

describe('ForeignNamespaceGuard', () => {
  let open;

  afterEach(() => {
    open?.destroy();
    open = undefined;
  });

  it('the example binds mt to the namespace of the descriptor', () => {
    expect(FOREIGN).not.toBe(EXAMPLE);
    expect(countAnnotations(EXAMPLE)).toBe(10);
  });

  it('saves a diagram that binds mt to a foreign namespace and keeps its annotations', async () => {
    open = await openModeler(FOREIGN);

    expect(open.warnings.filter(message => WARNING.test(message))).toHaveLength(1);

    open.modeling.updateProperties(open.element('Task_Staging'), { name: 'Renamed' });
    const xml = await open.exportXml();

    expect(xml).toContain('name="Renamed"');
    expect(xml).toContain(`xmlns:mt="${V2}"`);
    expect(countAnnotations(xml)).toBe(10);

    open.destroy();
    open = await openModeler(xml);

    expect(open.warnings.filter(message => WARNING.test(message))).toHaveLength(1);
    expect(countAnnotations(await open.exportXml())).toBe(10);
  });

  it('writes a new annotation in the namespace of the descriptor next to the foreign data', async () => {
    open = await openModeler(FOREIGN);

    const task = open.element('Task_Staging');

    expect(getAnnotations(task.businessObject)).toHaveLength(0);
    saveAnnotation(task, open.moddle, open.modeling, { id: 'own', text: 'Synthetic note', codings: [] });

    const xml = await open.exportXml();

    expect(countAnnotations(xml)).toBe(10);
    expect(xml).toContain(`xmlns:mt_1="${V1}"`);
    expect(xml).toContain('<mt_1:annotation id="own"');

    open.destroy();
    open = await openModeler(xml);

    expect(getAnnotations(open.element('Task_Staging').businessObject).map(annotation => annotation.id))
      .toEqual([ 'own' ]);
  });

  it('adds no warning and no declaration to a diagram in the namespace of the descriptor', async () => {
    open = await openModeler(EXAMPLE);

    expect(open.warnings).toEqual([]);
    expect(await open.exportXml()).not.toMatch(/xmlns:ns\d/);
  });

  it('does nothing while the descriptor is not registered', async () => {
    const container = document.createElement('div');
    const { default: TerminologyBadgeModule } = await import('../../src/diagram/index.js');
    const modeler = new BpmnModeler({ container, additionalModules: [ TerminologyBadgeModule ] });

    const { warnings } = await modeler.importXML(FOREIGN);
    const { xml } = await modeler.saveXML();

    expect(warnings).toEqual([]);
    expect(xml).not.toMatch(/xmlns:ns\d/);
    expect(countAnnotations(xml)).toBe(10);
    modeler.destroy();
  });

  it.each([
    [ 'a file that uses ns0 itself', 'xmlns:ns0="http://example.org/other" ', '<ns0:data />' ],
    [ 'a foreign default namespace before it', 'xmlns="http://example.org/default" ', '' ]
  ])('finds the generated prefix in %s', async (_label, declaration, data) => {
    open = await openModeler(FOREIGN
      .replace('xmlns:mt=', `${declaration}xmlns:mt=`)
      .replace('<mt:annotations>', `${data}<mt:annotations>`));

    expect(open.warnings.filter(message => WARNING.test(message))).toHaveLength(1);

    expect(open.modeler.getDefinitions().$attrs['xmlns:ns1']).toBe(V2);
    expect(countAnnotations(await open.exportXml())).toBe(10);
  });

  it('warns that the data cannot be kept when the file declares the generated prefix after mt', async () => {
    open = await openModeler(FOREIGN.replace(
      `xmlns:mt="${V2}"`,
      `xmlns:mt="${V2}" xmlns:ns0="http://example.org/other"`
    ));

    expect(open.warnings.filter(message => WARNING.test(message))).toHaveLength(0);
    expect(open.warnings.filter(message => /prefix "mt" is bound to the namespace ".*\/v2".*cannot be kept unchanged on save.*"ns0"/.test(message)))
      .toHaveLength(1);
    expect(open.modeler.getDefinitions().$attrs['xmlns:ns0']).toBe('http://example.org/other');
  });

  it('warns when the foreign namespace has a second prefix before mt', async () => {
    open = await openModeler(FOREIGN.replace('xmlns:mt=', `xmlns:other="${V2}" xmlns:mt=`));

    expect(open.warnings.filter(message => WARNING.test(message))).toHaveLength(1);

    const xml = await open.exportXml();

    expect((xml.match(/<other:annotation /g) || [])).toHaveLength(10);
    expect(xml).toContain(`xmlns:other="${V2}"`);
  });
});

describe('getGeneratedPrefix', () => {
  const packages = [ { prefix: 'bpmn', uri: 'http://bpmn' }, { prefix: 'mt', uri: V1 } ];

  it.each([
    [ 'the first collision', { 'xmlns:mt': V2 }, 'ns0' ],
    [ 'a collision after another one', { 'xmlns:bpmn': 'http://other', 'xmlns:mt': V2 }, 'ns1' ],
    [ 'a namespace that was renamed before', { 'xmlns:bpmn': V2, 'xmlns:mt': V2 }, 'ns0' ],
    [ 'the namespace of the descriptor', { 'xmlns:mt': V1 }, undefined ],
    [ 'a known namespace under the prefix', { 'xmlns:mt': 'http://bpmn' }, 'bpmn' ],
    [ 'no declaration', { id: 'Definitions_1' }, undefined ]
  ])('returns the prefix for %s', (_label, attrs, expected) => {
    expect(getGeneratedPrefix(attrs, packages, 'mt')).toBe(expected);
  });
});
