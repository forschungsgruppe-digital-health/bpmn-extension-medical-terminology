// @vitest-environment jsdom

import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import BpmnModeler from 'bpmn-js/lib/Modeler.js';
import { TerminologyRegistry } from '../../src/core/TerminologyRegistry.js';
import { isGeneratedComment } from '../../src/diagram/generated-comment.js';
import TerminologyModdleDescriptor from '../../src/moddle/medical-terminology.json' with { type: 'json' };
import { MEDICAL_TERMINOLOGY_ENTRY_ID } from '../../src/properties-panel/error-contract.js';
import { saveAnnotation } from '../../src/services/AnnotationModeling.js';
import { createTerminologyModule } from '../../src/services/TerminologyServices.js';

const modelerRef = vi.hoisted(() => ({
  current: null
}));

vi.mock('bpmn-js-properties-panel', () => ({
  useService(name, strict = true) {
    return modelerRef.current.get(name, strict);
  }
}));

vi.mock('@bpmn-io/properties-panel/preact/hooks', () => ({
  useEffect,
  useRef,
  useState
}));

vi.mock('@bpmn-io/properties-panel', async (importOriginal) => {
  const original = await importOriginal();

  return {
    ...original,
    ToggleSwitchEntry(props) {
      return h('div', {
        'data-entry-id': props.id,
        'data-inline': String(props.inline)
      }, [
        h('label', { htmlFor: `toggle-${props.id}` }, props.label),
        h('input', {
          id: `toggle-${props.id}`,
          type: 'checkbox',
          checked: props.getValue(props.element),
          onChange: (event) => props.setValue(event.target.checked)
        })
      ]);
    }
  };
});

let createTerminologyPropertiesPanelModule;
let ShowAsCommentEntry;

const DIAGRAM = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" id="Defs">
  <bpmn:process id="P" isExecutable="false">
    <bpmn:task id="A" /><bpmn:task id="B" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="D"><bpmndi:BPMNPlane id="PL" bpmnElement="P">
    <bpmndi:BPMNShape id="A_di" bpmnElement="A"><dc:Bounds x="100" y="100" width="100" height="80"/></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="B_di" bpmnElement="B"><dc:Bounds x="320" y="100" width="100" height="80"/></bpmndi:BPMNShape>
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`;

const CustomDescriptor = {
  name: 'CustomClinical',
  uri: 'https://example.org/ns/custom-clinical',
  prefix: 'custom',
  types: [
    { name: 'ClinicalNode', superClass: [ 'bpmn:FlowNode' ] },
    { name: 'CareLink', superClass: [ 'bpmn:FlowElement' ] }
  ]
};

function CustomRenderer(eventBus) {
  eventBus.on('render.shape', 1500, (event, { gfx, element }) => {
    if (element.type !== 'custom:ClinicalNode') {
      return undefined;
    }
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('width', element.width);
    rect.setAttribute('height', element.height);
    gfx.appendChild(rect);
    return rect;
  });

  eventBus.on('render.connection', 1500, (event, { gfx, element }) => {
    if (element.type !== 'custom:CareLink') {
      return undefined;
    }
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const [ start, end ] = element.waypoints;
    path.setAttribute('d', `M ${start.x} ${start.y} L ${end.x} ${end.y}`);
    gfx.appendChild(path);
    return path;
  });
}
CustomRenderer.$inject = [ 'eventBus' ];

globalThis.CSS ??= { escape: (value) => String(value) };
SVGElement.prototype.getBBox ??= function() {
  return {
    x: 0,
    y: 0,
    width: Array.from(this.textContent || '').length * 6.2,
    height: 14
  };
};
SVGSVGElement.prototype.createSVGMatrix ??= () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
SVGSVGElement.prototype.createSVGTransform ??= () => ({
  setMatrix() {},
  setTranslate() {},
  setScale() {},
  setRotate() {},
  matrix: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
});
globalThis.SVGMatrix ??= class SVGMatrix {};
if (!('transform' in SVGElement.prototype)) {
  Object.defineProperty(SVGElement.prototype, 'transform', {
    get() {
      return { baseVal: { consolidate: () => null, numberOfItems: 0, appendItem() {}, clear() {} } };
    }
  });
}

let modeler;

beforeAll(async () => {
  ({ createTerminologyPropertiesPanelModule } = await import('../../src/properties-panel/index.js'));
  ({ ShowAsCommentEntry } = await import('../../src/properties-panel/entries/ShowAsCommentEntry.js'));
});

afterEach(() => {
  cleanup();
  modeler?.destroy();
  modeler = null;
  modelerRef.current = null;
  document.body.innerHTML = '';
});

describe('Generated BPMN comments via code activation and UI toggle', () => {
  it('renders comments for sequence flows and code-enabled custom elements when toggled in the UI', async () => {
    const canvasContainer = document.createElement('div');
    document.body.appendChild(canvasContainer);

    modeler = new BpmnModeler({
      container: canvasContainer,
      additionalModules: [
        { propertiesPanel: [ 'value', { registerProvider() {} } ] },
        createTerminologyModule({
          terminologyRegistry: new TerminologyRegistry()
        }),
        createTerminologyPropertiesPanelModule({
          includeTypes: [ 'custom:ClinicalNode', 'custom:CareLink' ]
        }),
        { __init__: [ 'customRenderer' ], customRenderer: [ 'type', CustomRenderer ] }
      ],
      moddleExtensions: {
        mt: TerminologyModdleDescriptor,
        custom: CustomDescriptor
      }
    });
    modelerRef.current = modeler;

    await modeler.importXML(DIAGRAM);

    const moddle = modeler.get('moddle');
    const modeling = modeler.get('modeling');
    const elementFactory = modeler.get('elementFactory');
    const elementRegistry = modeler.get('elementRegistry');
    const provider = modeler.get('terminologyPropertiesProvider');
    const root = modeler.get('canvas').getRootElement();

    const sequenceFlow = modeling.connect(
      elementRegistry.get('A'),
      elementRegistry.get('B'),
      { type: 'bpmn:SequenceFlow' }
    );
    modeling.updateWaypoints(sequenceFlow, [
      { x: 200, y: 140 },
      { x: 320, y: 140 }
    ]);

    const customNode = modeling.createShape(
      elementFactory.createShape({
        type: 'custom:ClinicalNode',
        businessObject: moddle.create('custom:ClinicalNode', { id: 'CustomNode_1' }),
        width: 120,
        height: 80
      }),
      { x: 160, y: 340 },
      root
    );

    const customLink = modeling.createConnection(
      customNode,
      elementRegistry.get('B'),
      elementFactory.createConnection({
        type: 'custom:CareLink',
        businessObject: moddle.create('custom:CareLink', { id: 'CustomLink_1' })
      }),
      root
    );
    modeling.updateWaypoints(customLink, [
      { x: 220, y: 340 },
      { x: 380, y: 340 }
    ]);

    // Verify all three element types expose the annotation editor when enabled in code.
    for (const target of [ sequenceFlow, customNode, customLink ]) {
      const groups = provider.getGroups(target)([]);
      expect(groups[0].entries.some(entry => entry.id === MEDICAL_TERMINOLOGY_ENTRY_ID)).toBe(true);
    }

    saveAnnotation(sequenceFlow, moddle, modeling, {
      id: 'ann-flow-1',
      text: 'Synthetic branch condition',
      codings: []
    });
    saveAnnotation(customNode, moddle, modeling, {
      id: 'ann-node-1',
      text: 'Synthetic custom step',
      codings: []
    });
    saveAnnotation(customLink, moddle, modeling, {
      id: 'ann-link-1',
      text: 'Synthetic custom transition',
      codings: []
    });

    // Render the real UI switch entry and toggle it ON.
    render(h(ShowAsCommentEntry, { element: sequenceFlow }));
    const checkbox = screen.getByLabelText('Show terminology as BPMN comments');
    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);
    await waitFor(() => expect(checkbox.checked).toBe(true));

    const generatedComments = () => elementRegistry.getAll()
      .filter(element => isGeneratedComment(element.businessObject));
    expect(generatedComments()).toHaveLength(3);

    const commentTexts = generatedComments().map(comment => comment.businessObject.text);
    expect(commentTexts.some(text => text.includes('Synthetic branch condition'))).toBe(true);
    expect(commentTexts.some(text => text.includes('Synthetic custom step'))).toBe(true);
    expect(commentTexts.some(text => text.includes('Synthetic custom transition'))).toBe(true);

    // Toggling OFF in the UI removes all generated comments and associations.
    fireEvent.click(checkbox);
    await waitFor(() => expect(checkbox.checked).toBe(false));
    expect(generatedComments()).toHaveLength(0);
  });
});
