// @vitest-environment jsdom

import { h } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../helpers/jsdom-canvas-text.js';
import BpmnModeler from 'bpmn-js/lib/Modeler.js';

const activeModelerRef = vi.hoisted(() => ({ current: null }));

// bpmn-js-properties-panel and @bpmn-io/properties-panel/preact/hooks use
// extensionless/directory ESM imports that require a bundler (covered by
// package-consumer.integration.test.js). Provide thin shims here so the real
// extension barrel and TerminologyPropertiesPanelModule run unmocked.
vi.mock('bpmn-js-properties-panel', () => ({
  useService(name, strict = true) {
    return activeModelerRef.current.get(name, strict);
  }
}));

vi.mock('@bpmn-io/properties-panel/preact/hooks', () => ({
  useEffect,
  useLayoutEffect,
  useRef,
  useState
}));

vi.mock('@bpmn-io/properties-panel', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    TextFieldEntry(props) {
      return h('input', {
        id: `bio-properties-panel-${props.id}`,
        type: 'text',
        value: props.getValue(props.element) || '',
        onInput: (event) => props.setValue(event.target.value)
      });
    },
    TextAreaEntry(props) {
      return h('textarea', {
        id: `bio-properties-panel-${props.id}`,
        value: props.getValue(props.element) || '',
        onInput: (event) => props.setValue(event.target.value)
      });
    },
    useError() {
      return undefined;
    },
    useShowEntryEvent() {
      return useRef();
    }
  };
});

import {
  TERMINOLOGY_ERROR_EVENT,
  TerminologyModdleDescriptor,
  TerminologyPropertiesPanelModule,
  createDefaultTerminologyModule,
  createTerminologyPropertiesPanelModule,
  getAnnotations
} from '../../src/index.js';
import { isGeneratedComment } from '../../src/diagram/generated-comment.js';
import { MEDICAL_TERMINOLOGY_ENTRY_ID } from '../../src/properties-panel/error-contract.js';
import { SHOW_AS_COMMENT_ENTRY_ID } from '../../src/properties-panel/entries/ShowAsCommentEntry.js';
import { SHOW_BADGES_ENTRY_ID } from '../../src/properties-panel/entries/ShowBadgesEntry.js';
import { saveAnnotation } from '../../src/services/AnnotationModeling.js';

// jsdom does not implement CSS.escape or SVG geometry methods used by diagram-js.
globalThis.CSS ??= { escape: (value) => String(value) };
SVGElement.prototype.getBBox ??= function () {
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

const COLLABORATION_DIAGRAM = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
  xmlns:mt="https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1"
  id="Defs_Integration">
  <bpmn:collaboration id="Collab_1">
    <bpmn:participant id="Participant_1" name="Clinic" processRef="Process_1" />
  </bpmn:collaboration>
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:startEvent id="Start_1">
      <bpmn:outgoing>Flow_1</bpmn:outgoing>
    </bpmn:startEvent>
    <bpmn:task id="Task_1" name="Review">
      <bpmn:incoming>Flow_1</bpmn:incoming>
      <bpmn:outgoing>Flow_2</bpmn:outgoing>
    </bpmn:task>
    <bpmn:userTask id="UserTask_1" name="Confirm">
      <bpmn:extensionElements>
        <mt:annotations>
          <mt:annotation id="ann-existing-user-task" text="Synthetic existing note">
            <mt:coding system="http://www.whocc.no/atc" code="A10BA02" display="Metformin" />
          </mt:annotation>
        </mt:annotations>
      </bpmn:extensionElements>
      <bpmn:incoming>Flow_2</bpmn:incoming>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_1" sourceRef="Start_1" targetRef="Task_1" />
    <bpmn:sequenceFlow id="Flow_2" sourceRef="Task_1" targetRef="UserTask_1" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_1">
    <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Collab_1">
      <bpmndi:BPMNShape id="Participant_1_di" bpmnElement="Participant_1" isHorizontal="true">
        <dc:Bounds x="80" y="60" width="620" height="220" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Start_1_di" bpmnElement="Start_1">
        <dc:Bounds x="130" y="142" width="36" height="36" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_1_di" bpmnElement="Task_1">
        <dc:Bounds x="230" y="120" width="100" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="UserTask_1_di" bpmnElement="UserTask_1">
        <dc:Bounds x="410" y="120" width="100" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_1_di" bpmnElement="Flow_1">
        <di:waypoint x="166" y="160" />
        <di:waypoint x="230" y="160" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_2_di" bpmnElement="Flow_2">
        <di:waypoint x="330" y="160" />
        <di:waypoint x="410" y="160" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

let activeModelers = [];

async function mountModeler({
  panelModule = TerminologyPropertiesPanelModule,
  terminologyModule = createDefaultTerminologyModule(),
  xml = COLLABORATION_DIAGRAM,
  options = {}
} = {}) {
  const canvasEl = document.createElement('div');
  document.body.append(canvasEl);

  const registeredProviders = [];
  const propertiesPanelService = {
    registerProvider(priority, provider) {
      registeredProviders.push({ priority, provider });
    }
  };

  const modeler = new BpmnModeler({
    ...options,
    container: canvasEl,
    additionalModules: [
      { propertiesPanel: [ 'value', propertiesPanelService ] },
      panelModule,
      terminologyModule
    ],
    moddleExtensions: {
      mt: TerminologyModdleDescriptor
    }
  });
  activeModelers.push(modeler);
  activeModelerRef.current = modeler;
  await modeler.importXML(xml);

  return { modeler, canvasEl, registeredProviders };
}

function getTerminologyEntryIds(modeler, element) {
  const provider = modeler.get('terminologyPropertiesProvider');
  const groups = provider.getGroups(element)([]);
  const group = groups.find(entry => entry.id === 'medical-terminology');

  return group ? group.entries.map(entry => entry.id) : [];
}

function renderAnnotationEntry(modeler, element) {
  const entry = modeler.get('terminologyPropertiesProvider').getGroups(element)([])
    .find(group => group.id === 'medical-terminology')
    .entries.find(item => item.id === MEDICAL_TERMINOLOGY_ENTRY_ID);

  return render(h(entry.component, { element, id: entry.id }));
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/fhir+json' }
  });
}

afterEach(() => {
  cleanup();
  for (const modeler of activeModelers) {
    modeler.destroy();
  }
  activeModelers = [];
  activeModelerRef.current = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('lib integration: BpmnModeler + BpmnPropertiesPanelModule + terminology modules', () => {
  it('wires the quick-start setup with offline defaults, zero network calls, and root vs target panel entries', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('Offline defaults must not call fetch');
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { modeler } = await mountModeler();
    const registry = modeler.get('terminologyRegistry');
    const elementRegistry = modeler.get('elementRegistry');

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(registry.listProviders().map(provider => provider.id)).toEqual([
      'hl7-terminology-r4-package',
      'ihe-xds-class',
      'ihe-xds-type',
      'kdl'
    ]);
    expect(modeler.get('terminologyProviderLoader', false)).toBeFalsy();

    // Collaboration root and Participant show global switches only; default targets also show editor.
    expect(getTerminologyEntryIds(modeler, elementRegistry.get('Collab_1'))).toEqual([
      SHOW_BADGES_ENTRY_ID,
      SHOW_AS_COMMENT_ENTRY_ID
    ]);
    expect(getTerminologyEntryIds(modeler, elementRegistry.get('Participant_1'))).toEqual([
      SHOW_BADGES_ENTRY_ID,
      SHOW_AS_COMMENT_ENTRY_ID
    ]);
    for (const targetId of [ 'Start_1', 'Task_1', 'UserTask_1', 'Flow_1' ]) {
      expect(getTerminologyEntryIds(modeler, elementRegistry.get(targetId))).toEqual([
        SHOW_BADGES_ENTRY_ID,
        SHOW_AS_COMMENT_ENTRY_ID,
        MEDICAL_TERMINOLOGY_ENTRY_ID
      ]);
    }

    // Offline bundled search works immediately and preserves mt: data in XML.
    const kdlResults = await registry.search('Entlassungsbericht', 'kdl', { limit: 5, offset: 0 });
    expect(kdlResults.concepts.length).toBeGreaterThan(0);

    const task = elementRegistry.get('Task_1');
    const chosen = kdlResults.concepts[0];
    saveAnnotation(task, modeler.get('moddle'), modeler.get('modeling'), {
      id: 'ann-kdl-1',
      text: 'Synthetic discharge summary',
      codings: [ chosen ]
    });

    const { xml } = await modeler.saveXML({ format: true });
    const { svg } = await modeler.saveSVG();

    expect(svg).toContain('mt-badge');
    expect(xml).toContain('id="ann-kdl-1"');
    expect(xml).toContain(`code="${chosen.code}"`);
    expect(xml).toContain('system="http://www.whocc.no/atc"');
    expect(xml).not.toContain('mt-badge');

    // Existing outdated local version check works against the modeler's registry.
    expect(registry.isCodeSystemVersionOutdated('http://dvmd.de/fhir/CodeSystem/kdl', '1999')).toBe(true);
    expect(registry.isCodeSystemVersionOutdated('http://dvmd.de/fhir/CodeSystem/kdl', chosen.version)).toBe(false);
    expect(warnSpy).toBeDefined();
  });

  it('applies panel options (showBadges: false, showAnnotations: false, includeTypes/excludeTypes) inside a live modeler', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { modeler } = await mountModeler({
      panelModule: createTerminologyPropertiesPanelModule({
        showBadges: false,
        includeTypes: [ 'bpmn:Participant' ],
        excludeTypes: [ 'bpmn:UserTask' ]
      })
    });

    const elementRegistry = modeler.get('elementRegistry');
    const badgeRenderer = modeler.get('terminologyBadgeRenderer');

    expect(badgeRenderer.isVisible()).toBe(false);
    expect(elementRegistry.getGraphics('UserTask_1').querySelector('.mt-badge')).toBeNull();

    expect(getTerminologyEntryIds(modeler, elementRegistry.get('Participant_1'))).toContain(MEDICAL_TERMINOLOGY_ENTRY_ID);
    expect(getTerminologyEntryIds(modeler, elementRegistry.get('Task_1'))).toContain(MEDICAL_TERMINOLOGY_ENTRY_ID);
    expect(getTerminologyEntryIds(modeler, elementRegistry.get('UserTask_1'))).not.toContain(MEDICAL_TERMINOLOGY_ENTRY_ID);

    // Existing XML data on excluded UserTask stays intact and badges can still be toggled on at runtime.
    badgeRenderer.setVisible(true);
    expect(elementRegistry.getGraphics('UserTask_1').querySelector('.mt-badge')).not.toBeNull();
    const { xml } = await modeler.saveXML({ format: true });
    expect(xml).toContain('id="ann-existing-user-task"');

    // showAnnotations: false keeps both global switches while hiding the editor everywhere.
    const { modeler: hiddenEditorModeler } = await mountModeler({
      panelModule: createTerminologyPropertiesPanelModule({ showAnnotations: false })
    });
    const hiddenRegistry = hiddenEditorModeler.get('elementRegistry');
    expect(getTerminologyEntryIds(hiddenEditorModeler, hiddenRegistry.get('Task_1'))).toEqual([
      SHOW_BADGES_ENTRY_ID,
      SHOW_AS_COMMENT_ENTRY_ID
    ]);
    expect(getAnnotations(hiddenRegistry.get('UserTask_1').businessObject)).toHaveLength(1);
    hiddenEditorModeler.get('terminologyCommentVisibility').setVisible(true);
    expect(
      hiddenRegistry.getAll().filter(el => isGeneratedComment(el.businessObject))
    ).toHaveLength(1);
  });

  it('roundtrips generated comments through XML export, plain bpmn-js viewer, re-import, and toggle-off', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const { modeler } = await mountModeler();
    const commentVisibility = modeler.get('terminologyCommentVisibility');
    const elementRegistry = modeler.get('elementRegistry');

    expect(commentVisibility.isVisible()).toBe(false);
    commentVisibility.setVisible(true);

    const generated = elementRegistry.getAll().filter(el => isGeneratedComment(el.businessObject));
    expect(generated).toHaveLength(1);
    expect(generated[0].businessObject.text).toContain('Synthetic existing note');

    const { xml } = await modeler.saveXML({ format: true });
    expect(xml).toContain('<bpmn:textAnnotation');
    expect(xml).toContain('<bpmn:association');
    expect(xml).toContain('<mt:generatedComment');

    // A plain BpmnModeler without the terminology extension still displays the comment text.
    const plainContainer = document.createElement('div');
    document.body.appendChild(plainContainer);
    const plainModeler = new BpmnModeler({ container: plainContainer });
    activeModelers.push(plainModeler);
    await plainModeler.importXML(xml);
    const plainComment = plainModeler.get('elementRegistry').getAll()
      .find(el => el.businessObject?.$type === 'bpmn:TextAnnotation');
    expect(plainComment?.businessObject.text).toContain('Synthetic existing note');

    // Re-importing into a terminology-enabled modeler restores the global comment switch automatically.
    const { modeler: reloaded } = await mountModeler({ xml });
    expect(reloaded.get('terminologyCommentVisibility').isVisible()).toBe(true);

    reloaded.get('terminologyCommentVisibility').setVisible(false);
    expect(
      reloaded.get('elementRegistry').getAll().filter(el => isGeneratedComment(el.businessObject))
    ).toHaveLength(0);
    expect(getAnnotations(reloaded.get('elementRegistry').get('UserTask_1').businessObject)).toHaveLength(1);
  });

  it('persists FHIR used-codesystem versions, respects overrides/ATC-GM, and enforces loader guards in a live modeler', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = [];

    const fetchFn = vi.fn(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      requests.push(url);

      if (url.includes('/CodeSystem?url=')) {
        return jsonResponse({
          resourceType: 'Bundle',
          entry: [
            {
              resource: {
                resourceType: 'CodeSystem',
                url: 'http://fhir.de/CodeSystem/bfarm/alpha-id',
                title: 'Alpha-ID-SE',
                version: '2026'
              }
            }
          ]
        });
      }

      if (url.includes('http%3A%2F%2Ffhir.de%2FValueSet%2Fbfarm%2Fops')) {
        return jsonResponse({
          resourceType: 'ValueSet',
          expansion: {
            total: 1,
            parameter: [
              { name: 'used-codesystem', valueUri: 'http://fhir.de/CodeSystem/bfarm/ops|2026' }
            ],
            contains: [
              { system: 'http://fhir.de/CodeSystem/bfarm/ops', code: '5-324', display: 'Lobektomie (synthetisch)' }
            ]
          }
        });
      }

      if (url.includes('http%3A%2F%2Ffhir.de%2FValueSet%2Fbfarm%2Fatc')) {
        return jsonResponse({
          resourceType: 'ValueSet',
          expansion: {
            total: 1,
            contains: [
              { system: 'http://fhir.de/CodeSystem/bfarm/atc', version: '2026', code: 'A10BA02', display: 'Metformin' }
            ]
          }
        });
      }

      if (url.includes('http%3A%2F%2Ffhir.de%2FValueSet%2Fbfarm%2Ficd-10-gm')) {
        return jsonResponse({
          resourceType: 'ValueSet',
          expansion: {
            total: 1,
            contains: [
              { system: 'http://fhir.de/CodeSystem/bfarm/icd-10-gm', version: '2025', code: 'C34.9', display: 'Synthetic diagnosis' }
            ]
          }
        });
      }

      return jsonResponse({ resourceType: 'ValueSet', expansion: { total: 0, contains: [] } });
    });

    const { modeler } = await mountModeler({
      terminologyModule: createDefaultTerminologyModule({
        serverConfig: { fhirBaseUrl: 'https://tx.example.test/fhir' },
        fetchFn,
        fhirProviderOverrides: [
          { id: 'icd-10-gm', expandParameters: { valueSetVersion: '2025' } }
        ],
        packageProviderOptions: {
          'ihe-xds-class': { componentLabel: 'XDS-Dokumentenklasse' }
        }
      })
    });

    const registry = modeler.get('terminologyRegistry');
    const loader = modeler.get('terminologyProviderLoader');
    const providerIds = registry.listProviders().map(provider => provider.id);

    expect(providerIds).toEqual(expect.arrayContaining([ 'loinc', 'icd-10-gm', 'ops', 'atc' ]));
    expect(providerIds).not.toContain('snomed-ct');
    expect(registry.getProvider('ihe-xds-class').sourceName).toBe('XDS-Dokumentenklasse');

    // OPS unpinned expansion populates mt:coding/@version from used-codesystem.
    const opsResult = await registry.search('Lobektomie', 'ops', { limit: 15, offset: 0 });
    expect(opsResult.concepts[0].version).toBe('2026');
    expect(requests.at(-1)).not.toContain('valueSetVersion=');

    // ATC-GM uses BfArM ValueSet and CodeSystem while existing WHO-ATC stays intact in XML.
    const atcResult = await registry.search('Metformin', 'atc', { limit: 15, offset: 0 });
    expect(atcResult.concepts[0].system).toBe('http://fhir.de/CodeSystem/bfarm/atc');

    // Pinned ICD-10-GM sends valueSetVersion=2025.
    const icdResult = await registry.search('C34', 'icd-10-gm', { limit: 15, offset: 0 });
    expect(requests.at(-1)).toContain('valueSetVersion=2025');
    expect(icdResult.concepts[0].version).toBe('2025');

    saveAnnotation(modeler.get('elementRegistry').get('Task_1'), modeler.get('moddle'), modeler.get('modeling'), {
      id: 'ann-fhir-1',
      text: 'Synthetic FHIR codings',
      codings: [ opsResult.concepts[0], atcResult.concepts[0], icdResult.concepts[0] ]
    });

    const { xml } = await modeler.saveXML({ format: true });
    expect(xml).toContain('system="http://fhir.de/CodeSystem/bfarm/ops" version="2026"');
    expect(xml).toContain('system="http://fhir.de/CodeSystem/bfarm/atc" version="2026"');
    expect(xml).toContain('system="http://fhir.de/CodeSystem/bfarm/icd-10-gm" version="2025"');
    expect(xml).toContain('system="http://www.whocc.no/atc"');

    // Dynamic loader blocks SNOMED CT without edition and loads other CodeSystems on demand.
    await expect(loader.ensureProvider('http://snomed.info/sct')).rejects.toThrow(
      /SNOMED CT is not loaded dynamically/
    );
    const loadedProvider = await loader.ensureProvider('http://fhir.de/CodeSystem/bfarm/alpha-id');
    expect(loadedProvider.id).toBe('dyn-alpha-id-se');
    expect(registry.getProvider('dyn-alpha-id-se')).toBe(loadedProvider);
  });

  it('enforces SNOMED edition/Snowstorm branch guards and supports disabling all default groups', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = [];
    const fetchFn = vi.fn(async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      requests.push(url);
      return jsonResponse({
        resourceType: 'ValueSet',
        expansion: {
          total: 1,
          contains: [
            {
              system: 'http://snomed.info/sct',
              version: 'http://snomed.info/sct/11000274103/version/20260815',
              code: '359615001',
              display: 'Partial lobectomy of lung (procedure)'
            }
          ]
        }
      });
    });

    // FHIR SNOMED with edition sends edition valueSet + activeOnly=true and persists edition version URI.
    const { modeler: snomedModeler } = await mountModeler({
      terminologyModule: createDefaultTerminologyModule({
        serverConfig: { fhirBaseUrl: 'https://tx.example.test/fhir' },
        snomedConfig: { edition: '11000274103' },
        fetchFn
      })
    });
    const snomedResult = await snomedModeler.get('terminologyRegistry')
      .search('lobectomy', 'snomed-ct', { limit: 15, offset: 0 });
    expect(requests.at(-1)).toContain(encodeURIComponent('http://snomed.info/sct/11000274103?fhir_vs'));
    expect(requests.at(-1)).toContain('activeOnly=true');
    expect(snomedResult.concepts[0].version).toBe('http://snomed.info/sct/11000274103/version/20260815');

    // Snowstorm without branch disables SNOMED CT with zero requests.
    const snowstormFetch = vi.fn(() => {
      throw new Error('Snowstorm without branch must not send requests');
    });
    const { modeler: noBranchModeler } = await mountModeler({
      terminologyModule: createDefaultTerminologyModule({
        snomedConfig: { transport: 'snowstorm', baseUrl: 'https://snowstorm.example.test' },
        fetchFn: snowstormFetch
      })
    });
    expect(
      noBranchModeler.get('terminologyRegistry').listProviders().map(provider => provider.id)
    ).not.toContain('snomed-ct');
    expect(snowstormFetch).not.toHaveBeenCalled();

    // Disabling all groups + auto-discovery leaves an empty registry while keeping the modeler usable.
    const { modeler: emptyModeler } = await mountModeler({
      terminologyModule: createDefaultTerminologyModule({
        enableFhirDefaults: false,
        enableSnomed: false,
        enablePackageDefaults: false,
        packageAutoDiscovery: false,
        loaderConfig: false
      })
    });
    expect(emptyModeler.get('terminologyRegistry').listProviders()).toEqual([]);
    expect(emptyModeler.get('terminologyProviderLoader', false)).toBeFalsy();
  });

  it('propagates provider search errors to TERMINOLOGY_ERROR_EVENT on the live modeler eventBus and recovers on retry', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let shouldFail = true;

    const fetchFn = vi.fn(async () => {
      if (shouldFail) {
        return jsonResponse({ resourceType: 'OperationOutcome', issue: [] }, 404);
      }
      return jsonResponse({
        resourceType: 'ValueSet',
        expansion: {
          total: 1,
          contains: [
            {
              system: 'http://fhir.de/CodeSystem/bfarm/icd-10-gm',
              version: '2025',
              code: 'C34.9',
              display: 'Synthetic diagnosis'
            }
          ]
        }
      });
    });

    const { modeler } = await mountModeler({
      panelModule: createTerminologyPropertiesPanelModule({ serverSearchDebounceMs: 0 }),
      terminologyModule: createDefaultTerminologyModule({
        serverConfig: { fhirBaseUrl: 'https://tx.example.test/fhir' },
        fetchFn
      })
    });

    const eventBus = modeler.get('eventBus');
    const errorEvents = [];
    eventBus.on(TERMINOLOGY_ERROR_EVENT, (payload) => {
      errorEvents.push(payload);
    });

    const task = modeler.get('elementRegistry').get('Task_1');
    const { container, getByText } = renderAnnotationEntry(modeler, task);

    fireEvent.click(getByText('+ Add annotation'));
    const select = container.querySelector('select');
    fireEvent.change(select, { target: { value: 'icd-10-gm' } });

    const searchInput = container.querySelector('.search-input-field');
    fireEvent.focus(searchInput);
    fireEvent.input(searchInput, { target: { value: 'C34' } });

    await waitFor(() => {
      expect(errorEvents).toHaveLength(1);
      expect(container.textContent).toContain('HTTP 404');
    });
    expect(errorEvents[0]).toMatchObject({
      element: task,
      operation: 'search',
      providerId: 'icd-10-gm'
    });

    // Recover once the terminology server responds normally again.
    shouldFail = false;
    fireEvent.focus(searchInput);
    fireEvent.input(searchInput, { target: { value: 'C34.9' } });

    await waitFor(() => {
      expect(container.textContent).toContain('Synthetic diagnosis');
      expect(container.textContent).not.toContain('HTTP 404');
    });
  });

  it('sends form errors to the panel through bpm-plus-diagnostics and keeps errors of the host', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { modeler } = await mountModeler();
    const eventBus = modeler.get('eventBus');
    const task = modeler.get('elementRegistry').get('Task_1');
    modeler.get('selection').select(task);

    // What the panel receives: it listens with the default priority.
    let panelErrors = {};
    eventBus.on('propertiesPanel.setErrors', ({ errors }) => {
      panelErrors = errors;
    });
    eventBus.fire('propertiesPanel.setErrors', { errors: { name: 'Synthetic host error.' } });

    const { container, getByText, unmount } = renderAnnotationEntry(modeler, task);
    fireEvent.click(getByText('+ Add annotation'));
    fireEvent.input(container.querySelector('#bio-properties-panel-annotation-id'), {
      target: { value: 'invalid id' }
    });

    const message = 'ID may only contain letters, numbers, dots, underscores, and hyphens.';
    await waitFor(() => expect(panelErrors).toEqual({
      name: 'Synthetic host error.',
      'annotation-id': message,
      'medical-terminology': message
    }));
    expect(modeler.get('bpmPlusDiagnostics').getByElement('Task_1').map(finding => finding.source).sort())
      .toEqual([ 'external', 'medical-terminology' ]);

    unmount();
    await waitFor(() => expect(panelErrors).toEqual({ name: 'Synthetic host error.' }));
  });

  it('shows the error of the host when both name the same entry, and keeps it when the form closes', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { modeler } = await mountModeler();
    const eventBus = modeler.get('eventBus');
    const task = modeler.get('elementRegistry').get('Task_1');
    modeler.get('selection').select(task);
    let panelErrors = {};
    eventBus.on('propertiesPanel.setErrors', ({ errors }) => {
      panelErrors = errors;
    });

    const { container, getByText, unmount } = renderAnnotationEntry(modeler, task);
    fireEvent.click(getByText('+ Add annotation'));
    fireEvent.input(container.querySelector('#bio-properties-panel-annotation-id'), {
      target: { value: 'invalid id' }
    });
    await waitFor(() => expect(panelErrors).toHaveProperty('annotation-id'));

    eventBus.fire('propertiesPanel.setErrors', { errors: { 'annotation-id': 'Synthetic host error.' } });
    await waitFor(() => expect(panelErrors).toEqual({
      'annotation-id': 'Synthetic host error.',
      'medical-terminology': 'ID may only contain letters, numbers, dots, underscores, and hyphens.'
    }));

    unmount();
    await waitFor(() => expect(panelErrors).toEqual({ 'annotation-id': 'Synthetic host error.' }));
  });

  it('reports findings also when the host turns the panel display off', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { modeler } = await mountModeler({
      options: { bpmPlusDiagnostics: { displays: { propertiesPanel: false } } }
    });
    const setErrors = vi.fn();
    modeler.get('eventBus').on('propertiesPanel.setErrors', setErrors);
    const task = modeler.get('elementRegistry').get('Task_1');

    const { container, getByText } = renderAnnotationEntry(modeler, task);
    fireEvent.click(getByText('+ Add annotation'));
    fireEvent.click(getByText('Save annotation'));

    const message = 'Please provide free text or at least one coding before saving.';
    await waitFor(() => expect(modeler.get('bpmPlusDiagnostics').getAll().map(finding => finding.message))
      .toEqual([ message ]));
    expect(container.textContent).toContain(message);
    expect(setErrors).not.toHaveBeenCalled();
  });

  it('keeps focus inside the properties panel container after save and delete so Ctrl+Z/Ctrl+Y work immediately', async () => {
    const { modeler } = await mountModeler();
    const commandStack = modeler.get('commandStack');
    const task = modeler.get('elementRegistry').get('Task_1');
    const groups = modeler.get('terminologyPropertiesProvider').getGroups(task)([]);
    const entry = groups
      .find(group => group.id === 'medical-terminology')
      .entries.find(item => item.id === MEDICAL_TERMINOLOGY_ENTRY_ID);

    // Mirror bpmn-js-properties-panel's setupKeyboard container binding.
    const panelContainer = document.createElement('div');
    document.body.append(panelContainer);
    panelContainer.addEventListener('keydown', (event) => {
      if (event.ctrlKey && event.key.toLowerCase() === 'z') {
        commandStack.undo();
        event.preventDefault();
      }
      if (event.ctrlKey && event.key.toLowerCase() === 'y') {
        commandStack.redo();
        event.preventDefault();
      }
    });

    const { container, getByText } = render(
      h(entry.component, { element: task, id: entry.id }),
      { container: panelContainer }
    );

    fireEvent.click(getByText('+ Add annotation'));
    const textArea = container.querySelector('#bio-properties-panel-annotation-text');
    fireEvent.input(textArea, { target: { value: 'Undoable note' } });

    const saveButton = getByText('Save annotation');
    saveButton.focus();
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(getAnnotations(task.businessObject)).toHaveLength(1);
      expect(panelContainer.contains(document.activeElement)).toBe(true);
      expect(document.activeElement).toBe(container.querySelector('.annotation-add-btn'));
    });

    // Trigger Ctrl+Z directly on the currently focused element without switching selection.
    fireEvent.keyDown(document.activeElement, { key: 'z', ctrlKey: true });

    await waitFor(() => {
      expect(getAnnotations(task.businessObject)).toHaveLength(0);
      expect(container.textContent).toContain('No annotations yet.');
    });

    // Trigger Ctrl+Y directly afterwards to restore the annotation.
    fireEvent.keyDown(document.activeElement, { key: 'y', ctrlKey: true });

    await waitFor(() => {
      expect(getAnnotations(task.businessObject)).toHaveLength(1);
      expect(container.textContent).toContain('Undoable note');
    });

    // Removing the annotation must also keep focus inside the panel container for immediate undo.
    const removeButton = container.querySelector('.annotation-item__remove');
    removeButton.focus();
    fireEvent.click(removeButton);

    await waitFor(() => {
      expect(getAnnotations(task.businessObject)).toHaveLength(0);
      expect(panelContainer.contains(document.activeElement)).toBe(true);
      expect(document.activeElement).toBe(container.querySelector('.annotation-add-btn'));
    });

    fireEvent.keyDown(document.activeElement, { key: 'z', ctrlKey: true });

    await waitFor(() => {
      expect(getAnnotations(task.businessObject)).toHaveLength(1);
      expect(container.textContent).toContain('Undoable note');
    });
  });
});
