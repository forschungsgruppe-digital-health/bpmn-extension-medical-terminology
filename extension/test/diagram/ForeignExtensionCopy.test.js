// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { getAnnotations } from '../../src/services/AnnotationHelper.js';
import { openModeler } from '../helpers/headless-modeler.js';

const FOREIGN = `<fhir:mapping resource="Observation" status="draft">
          <fhir:path lang="en">Observation.code</fhir:path>
          <fhir:group><fhir:item value="1" /></fhir:group>
        </fhir:mapping>`;

const DIAGRAM = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:fhir="http://example.org/synthetic/fhir"
  xmlns:mt="https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1"
  id="Definitions_1" targetNamespace="http://example.org/synthetic">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:task id="Task_1" name="Synthetic task">
      <bpmn:extensionElements>
        <mt:annotations>
          <mt:annotation id="note" text="Synthetic note" />
        </mt:annotations>
        ${FOREIGN}
      </bpmn:extensionElements>
    </bpmn:task>
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_1">
    <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Process_1">
      <bpmndi:BPMNShape id="Task_1_di" bpmnElement="Task_1">
        <dc:Bounds x="160" y="80" width="100" height="80" />
      </bpmndi:BPMNShape>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

const compact = xml => xml.replace(/>\s+</g, '><').trim();
const foreignData = xml => compact(xml).match(/<fhir:mapping.*?<\/fhir:mapping>/g) || [];

/** Pass the clipboard on as JSON, as applications do between two windows. */
function throughJson(tree, moddle) {
  return JSON.parse(JSON.stringify(tree), (_key, value) => {
    if (value && typeof value === 'object' && value.$type) {
      const { $type, ...attrs } = value;

      return moddle.create($type, attrs);
    }
    return value;
  });
}

describe('ForeignExtensionCopy', () => {
  let open;

  afterEach(() => {
    open?.destroy();
    open = undefined;
  });

  const replaceTask = () => open.modeler.get('bpmnReplace')
    .replaceElement(open.element('Task_1'), { type: 'bpmn:BusinessRuleTask' });

  it('keeps data of a package that is not loaded when the type of the element changes', async () => {
    open = await openModeler(DIAGRAM);
    const before = foreignData(await open.exportXml());

    expect(before).toHaveLength(1);
    expect(before[0]).toContain('resource="Observation" status="draft"');
    expect(before[0]).toContain('<fhir:path lang="en">Observation.code</fhir:path>');
    expect(before[0]).toContain('<fhir:group><fhir:item value="1" /></fhir:group>');

    const replaced = replaceTask();
    const xml = await open.exportXml();

    expect(xml).toContain('<bpmn:businessRuleTask id="Task_1"');
    expect(foreignData(xml)).toEqual(before);
    expect(getAnnotations(replaced.businessObject).map(annotation => annotation.id)).toEqual([ 'note' ]);
  });

  it('copies the data instead of moving it, so that undo restores the old element', async () => {
    open = await openModeler(DIAGRAM);
    const before = await open.exportXml();
    const source = open.element('Task_1').businessObject.extensionElements.values[1];

    const copy = replaceTask().businessObject.extensionElements.values[1];

    expect(copy).not.toBe(source);
    expect(copy.$children[0]).not.toBe(source.$children[0]);
    expect(copy.$children[0].$parent).toBe(copy);
    expect(copy.$parent.$type).toBe('bpmn:ExtensionElements');

    open.commandStack.undo();

    expect(await open.exportXml()).toBe(before);
  });

  it('lets a listener of another package copy its own data first', async () => {
    open = await openModeler(DIAGRAM);
    open.modeler.get('eventBus').on('moddleCopy.canCopyProperty', ({ property }) => {
      if (property?.$type === 'fhir:mapping') {
        return open.moddle.createAny('fhir:mapping', 'http://example.org/synthetic/fhir', { resource: 'Own copy' });
      }
    });

    replaceTask();

    const xml = await open.exportXml();

    expect(xml).toContain('<fhir:mapping resource="Own copy" />');
    expect(xml).not.toContain('Observation.code');
  });

  it('keeps such data out of the clipboard, which stays readable as JSON', async () => {
    open = await openModeler(DIAGRAM);
    const copyPaste = open.modeler.get('copyPaste');
    const tree = copyPaste.copy([ open.element('Task_1') ]);

    const restored = throughJson(tree, open.moddle);
    const [ descriptor ] = restored[0];

    expect(descriptor.businessObject.extensionElements.values.map(value => value.$type))
      .toEqual([ 'mt:Annotations' ]);

    copyPaste.paste({ element: open.element('Process_1'), point: { x: 500, y: 300 } });

    const xml = await open.exportXml();

    expect(xml.match(/<mt:annotations>/g)).toHaveLength(2);
    expect(foreignData(xml)).toHaveLength(1);
  });

  it('protects a type change again after copy and paste', async () => {
    open = await openModeler(DIAGRAM);
    const copyPaste = open.modeler.get('copyPaste');
    const before = foreignData(await open.exportXml());

    copyPaste.copy([ open.element('Task_1') ]);
    copyPaste.paste({ element: open.element('Process_1'), point: { x: 500, y: 300 } });
    replaceTask();

    expect(foreignData(await open.exportXml())).toEqual(before);
  });
});
