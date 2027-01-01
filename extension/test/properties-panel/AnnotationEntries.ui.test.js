// @vitest-environment jsdom

import { h } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { render, screen, within, fireEvent, waitFor, cleanup, act } from '@testing-library/preact';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BpmnModdle } from 'bpmn-moddle';
import { createAnnotationCommandStack } from '../helpers/annotation-command-stack.js';
import { setup as setupDiagnostics } from '../helpers/terminology-diagnostics.js';
import { TerminologyRequestError } from '../../src/core/TerminologyRequestError.js';
import { TerminologyRegistry } from '../../src/core/TerminologyRegistry.js';
import { FhirProvider } from '../../src/providers/FhirProvider.js';
import { StaticProvider } from '../../src/providers/StaticProvider.js';

const serviceState = vi.hoisted(() => ({
  current: {}
}));

vi.mock('bpmn-js-properties-panel', () => ({
  useService(name, strict = true) {
    if (name in serviceState.current) {
      return serviceState.current[name];
    }

    if (strict === false) {
      return undefined;
    }

    throw new Error(`Missing mocked service: ${name}`);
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
    ToggleSwitchEntry(props) {
      return h('div', {
        class: 'bio-properties-panel-entry bio-properties-panel-toggle-switch-entry',
        'data-entry-id': props.id,
        'data-inline': String(props.inline)
      }, [
        h('div', { class: 'bio-properties-panel-toggle-switch inline' }, [
          h('label', {
            class: 'bio-properties-panel-label',
            htmlFor: `bio-properties-panel-${props.id}`
          }, props.label || 'Hidden toggle label'),
          h('div', { class: 'bio-properties-panel-field-wrapper' }, [
            h('label', { class: 'bio-properties-panel-toggle-switch__switcher' }, [
              h('input', {
                id: `bio-properties-panel-${props.id}`,
                type: 'checkbox',
                checked: props.getValue(props.element),
                onChange: (event) => props.setValue(event.target.checked)
              })
            ])
          ])
        ])
      ]);
    },
    TextFieldEntry(props) {
      const [localValue, setLocalValue] = useState(props.getValue(props.element) || '');
      const error = serviceState.current.panelErrors?.[props.id]
        || (props.validate ? props.validate(localValue) : null);

      useEffect(() => {
        setLocalValue(props.getValue(props.element) || '');
      }, [ props.element, props.getValue ]);

      return h('div', {
        class: `bio-properties-panel-entry ${error ? 'has-error' : ''}`,
        'data-entry-id': props.id
      }, [
        h('div', { class: 'bio-properties-panel-textfield' }, [
          h('label', {
            class: 'bio-properties-panel-label',
            for: `bio-properties-panel-${props.id}`
          }, props.label),
          h('input', {
            id: `bio-properties-panel-${props.id}`,
            class: 'bio-properties-panel-input',
            type: 'text',
            value: localValue,
            placeholder: props.placeholder,
            onInput: (event) => {
              const value = event.target.value;
              setLocalValue(value);
              props.setValue(value, props.validate ? props.validate(value) : null);
            }
          })
        ]),
        error ? h('div', { class: 'bio-properties-panel-error' }, error) : null,
        props.description ? h('div', { class: 'bio-properties-panel-description' }, props.description) : null
      ]);
    },
    TextAreaEntry(props) {
      const [localValue, setLocalValue] = useState(props.getValue(props.element) || '');
      const error = serviceState.current.panelErrors?.[props.id]
        || (props.validate ? props.validate(localValue) : null);

      useEffect(() => {
        setLocalValue(props.getValue(props.element) || '');
      }, [ props.element, props.getValue ]);

      return h('div', {
        class: `bio-properties-panel-entry ${error ? 'has-error' : ''}`,
        'data-entry-id': props.id
      }, [
        h('div', { class: 'bio-properties-panel-textarea' }, [
          h('label', {
            class: 'bio-properties-panel-label',
            for: `bio-properties-panel-${props.id}`
          }, props.label),
          h('textarea', {
            id: `bio-properties-panel-${props.id}`,
            class: 'bio-properties-panel-input',
            rows: props.rows || 2,
            value: localValue,
            placeholder: props.placeholder,
            onInput: (event) => {
              const value = event.target.value;
              setLocalValue(value);
              props.setValue(value, props.validate ? props.validate(value) : null);
            }
          })
        ]),
        error ? h('div', { class: 'bio-properties-panel-error' }, error) : null,
        props.description ? h('div', { class: 'bio-properties-panel-description' }, props.description) : null
      ]);
    },
    useError(id) {
      return serviceState.current.panelErrors?.[id];
    },
    useShowEntryEvent(id) {
      const ref = useRef();
      (serviceState.current.showEntryRefs ??= {})[id] = ref;
      return ref;
    }
  };
});

const PROVIDERS = [
  { id: 'snomed-ct', displayName: 'SNOMED CT', systemUri: 'http://snomed.info/sct' },
  { id: 'loinc', displayName: 'LOINC', systemUri: 'http://loinc.org' },
  { id: 'ops', displayName: 'OPS', systemUri: 'http://fhir.de/CodeSystem/bfarm/ops', version: '2026' },
  { id: 'atc', displayName: 'ATC', systemUri: 'http://fhir.de/CodeSystem/bfarm/atc', version: '2026' },
  { id: 'kdl', displayName: 'KDL', systemUri: 'http://dvmd.de/fhir/CodeSystem/kdl', version: '2024' },
  { id: 'ihe-xds-type', displayName: 'IHE XDS typeCode', systemUri: 'http://ihe-d.de/CodeSystems/IHEXDStypeCode', version: '2020-02-07T07:55:58' },
  { id: 'ihe-xds-class', displayName: 'IHE XDS classCode', systemUri: 'http://ihe-d.de/CodeSystems/IHEXDSclassCode', version: '2021-06-25T13:44:47' }
];

const SEARCH_RESULTS = {
  'snomed-ct': [
    { code: '254292007', display: 'Tumor staging (tumor staging)', system: 'http://snomed.info/sct' },
    { code: '367336001', display: 'Chemotherapy (procedure)', system: 'http://snomed.info/sct' },
    { code: '359615001', display: 'Partial lobectomy of lung (procedure)', system: 'http://snomed.info/sct' },
    { code: '390906007', display: 'Follow-up encounter (procedure)', system: 'http://snomed.info/sct' }
  ],
  loinc: [
    { code: '21908-9', display: 'Stage group.clinical Cancer', system: 'http://loinc.org' },
    { code: '18748-4', display: 'Diagnostic imaging study', system: 'http://loinc.org' },
    { code: '18842-5', display: 'Discharge summary', system: 'http://loinc.org' },
    { code: '18776-5', display: 'Plan of care note', system: 'http://loinc.org' }
  ],
  ops: [
    { code: '5-324', display: 'Simple lobectomy and bilobectomy of the lung', system: 'http://fhir.de/CodeSystem/bfarm/ops', version: '2026' }
  ],
  atc: [
    { code: 'L01XA01', display: 'Cisplatin', system: 'http://fhir.de/CodeSystem/bfarm/atc', version: '2026' }
  ],
  kdl: [
    { code: 'AD010101', display: 'Medical discharge report', system: 'http://dvmd.de/fhir/CodeSystem/kdl', version: '2024' }
  ],
  'ihe-xds-type': [
    { code: 'ERGE', display: 'Diagnostic imaging results', system: 'http://ihe-d.de/CodeSystems/IHEXDStypeCode', version: '2020-02-07T07:55:58' }
  ],
  'ihe-xds-class': [
    { code: 'BEF', display: 'Clinical reports', system: 'http://ihe-d.de/CodeSystems/IHEXDSclassCode', version: '2021-06-25T13:44:47' },
    { code: 'BRI', display: 'Physician letters', system: 'http://ihe-d.de/CodeSystems/IHEXDSclassCode', version: '2021-06-25T13:44:47' }
  ]
};

let AnnotationListEntry;
let ShowAsCommentEntry;
let ShowBadgesEntry;

describe('terminology properties panel UI', () => {
  beforeAll(async () => {
    ({ AnnotationListEntry } = await import('../../src/properties-panel/entries/AnnotationListEntry.js'));
    ({ ShowAsCommentEntry } = await import('../../src/properties-panel/entries/ShowAsCommentEntry.js'));
    ({ ShowBadgesEntry } = await import('../../src/properties-panel/entries/ShowBadgesEntry.js'));
  });

  beforeEach(() => {
    globalThis.requestAnimationFrame = (callback) => {
      callback();
      return 0;
    };

    globalThis.cancelAnimationFrame = () => {};
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    serviceState.current = {};
  });

  it('presents the global comment switch with the standard inline panel layout', () => {
    const visibility = {
      isVisible: vi.fn(() => false),
      setVisible: vi.fn()
    };
    serviceState.current = {
      translate: (text) => text,
      terminologyCommentVisibility: visibility
    };
    const view = render(h(ShowAsCommentEntry, { element: {} }));

    expect(view.container.querySelector('[data-inline="true"]')).not.toBeNull();
    expect(screen.getByText('Show terminology as BPMN comments')).not.toBeNull();
    expect(view.container.querySelector('.bio-properties-panel-description')).toBeNull();

    fireEvent.click(screen.getByRole('checkbox'));

    expect(visibility.setVisible).toHaveBeenCalledWith(true);
  });

  it('reports a failed comment switch and shows the actual state again', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('synthetic failure');
    const element = {};
    const eventBus = { on: vi.fn(), off: vi.fn(), fire: vi.fn() };
    serviceState.current = {
      translate: (text) => text,
      eventBus,
      terminologyCommentVisibility: {
        isVisible: () => false,
        setVisible: () => {
          throw error;
        }
      }
    };
    render(h(ShowAsCommentEntry, { element }));

    fireEvent.click(screen.getByRole('checkbox'));

    expect(screen.getByRole('checkbox').checked).toBe(false);
    expect(eventBus.fire).toHaveBeenCalledWith('medicalTerminology.error', {
      element, error, operation: 'toggleComments'
    });
    vi.restoreAllMocks();
  });

  describe('global comment switch', () => {
    // The service and the event bus as far as the switch uses them.
    function createCommentServices({ visible = false, fail = false } = {}) {
      const listeners = new Set();
      const eventBus = {
        on: vi.fn((event, listener) => event === 'terminology.comments.changed' && listeners.add(listener)),
        off: vi.fn((event, listener) => event === 'terminology.comments.changed' && listeners.delete(listener)),
        fire: vi.fn()
      };
      const visibility = {
        isVisible: () => visible,
        setVisible: vi.fn(next => {
          if (fail) {
            throw new Error('synthetic failure');
          }
          visible = next;
          listeners.forEach(listener => listener({ visible }));
        })
      };

      return { eventBus, visibility, listeners };
    }

    it('is hidden when the diagram module is not installed', () => {
      const { eventBus } = createCommentServices();
      serviceState.current = { translate: (text) => text, eventBus };

      expect(render(h(ShowAsCommentEntry, { element: {} })).container.innerHTML).toBe('');
    });

    it('switches comments on and off', () => {
      const { eventBus, visibility } = createCommentServices();
      serviceState.current = { translate: (text) => text, eventBus, terminologyCommentVisibility: visibility };
      render(h(ShowAsCommentEntry, { element: {} }));

      fireEvent.click(screen.getByRole('checkbox'));
      expect(visibility.setVisible).toHaveBeenLastCalledWith(true);
      expect(screen.getByRole('checkbox').checked).toBe(true);

      fireEvent.click(screen.getByRole('checkbox'));
      expect(visibility.setVisible).toHaveBeenLastCalledWith(false);
      expect(screen.getByRole('checkbox').checked).toBe(false);
      expect(eventBus.fire).not.toHaveBeenCalled();
    });

    it('follows a change made elsewhere, for example by undo', async () => {
      const { eventBus, visibility } = createCommentServices();
      serviceState.current = { translate: (text) => text, eventBus, terminologyCommentVisibility: visibility };
      render(h(ShowAsCommentEntry, { element: {} }));
      expect(screen.getByRole('checkbox').checked).toBe(false);

      act(() => visibility.setVisible(true));

      await waitFor(() => expect(screen.getByRole('checkbox').checked).toBe(true));
    });

    it('stops listening when the panel closes', () => {
      const { eventBus, visibility, listeners } = createCommentServices();
      serviceState.current = { translate: (text) => text, eventBus, terminologyCommentVisibility: visibility };
      const view = render(h(ShowAsCommentEntry, { element: {} }));
      expect(listeners.size).toBe(1);

      view.unmount();

      expect(listeners.size).toBe(0);
    });

    it('works without an event bus, also when switching fails', () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { visibility } = createCommentServices({ fail: true });
      serviceState.current = { translate: (text) => text, terminologyCommentVisibility: visibility };
      render(h(ShowAsCommentEntry, { element: {} }));

      fireEvent.click(screen.getByRole('checkbox'));

      expect(visibility.setVisible).toHaveBeenCalledWith(true);
      expect(log).toHaveBeenCalledOnce();
      expect(screen.getByRole('checkbox').checked).toBe(false);
      vi.restoreAllMocks();
    });

    it('uses its own entry id unless the panel gives another one', () => {
      const { visibility } = createCommentServices();
      serviceState.current = { translate: (text) => text, terminologyCommentVisibility: visibility };
      const getEntryId = props => render(h(ShowAsCommentEntry, { element: {}, ...props }))
        .container.querySelector('[data-entry-id]').dataset.entryId;

      expect(getEntryId({})).toBe('medical-terminology-show-as-comment');
      expect(getEntryId({ id: 'host-entry' })).toBe('host-entry');
    });
  });

  it('presents the global MT badge switch with the standard inline panel layout and syncs with events', async () => {
    let visible = true;
    const listeners = new Set();
    const eventBus = {
      on: vi.fn((event, listener) => {
        if (event === 'terminology.badges.changed') {
          listeners.add(listener);
        }
      }),
      off: vi.fn((event, listener) => {
        if (event === 'terminology.badges.changed') {
          listeners.delete(listener);
        }
      })
    };
    const badgeRenderer = {
      isVisible: vi.fn(() => visible),
      setVisible: vi.fn((next) => {
        visible = Boolean(next);
        listeners.forEach((listener) => listener({ visible }));
      })
    };
    serviceState.current = {
      translate: (text) => text,
      eventBus,
      terminologyBadgeRenderer: badgeRenderer
    };
    const view = render(h(ShowBadgesEntry, { element: {} }));

    expect(view.container.querySelector('[data-inline="true"]')).not.toBeNull();
    expect(screen.getByText('Show MT badges')).not.toBeNull();
    expect(screen.getByRole('checkbox').checked).toBe(true);

    fireEvent.click(screen.getByRole('checkbox'));

    expect(badgeRenderer.setVisible).toHaveBeenCalledWith(false);
    await waitFor(() => expect(screen.getByRole('checkbox').checked).toBe(false));
  });

  it('hides the MT badge switch when the diagram module is not installed', () => {
    serviceState.current = {
      translate: (text) => text
    };
    const view = render(h(ShowBadgesEntry, { element: {} }));

    expect(view.container.innerHTML).toBe('');
  });

  it('adds and removes annotations through undo and redo, updating the panel', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(view.container, { id: 'synthetic-1', text: 'Synthetic undo', codings: [] });
    const savedXml = await serializeXml(context.moddle, context.definitions);
    context.commandStack.undo();
    await waitFor(() => expect(view.container.querySelectorAll('.annotation-item')).toHaveLength(0));
    expect(await serializeXml(context.moddle, context.definitions)).not.toContain('Synthetic undo');
    context.commandStack.redo();
    await waitFor(() => expect(view.container.querySelectorAll('.annotation-item')).toHaveLength(1));
    fireEvent.click(screen.getByTitle('Remove'));
    expect(view.container.querySelectorAll('.annotation-item')).toHaveLength(0);
    context.commandStack.undo();
    await waitFor(() => expect(view.container.querySelectorAll('.annotation-item')).toHaveLength(1));
    expect(await serializeXml(context.moddle, context.definitions)).toBe(savedXml);
    context.commandStack.redo();
    await waitFor(() => expect(view.container.querySelectorAll('.annotation-item')).toHaveLength(0));
  });

  it('edits imported text and codings, cancels drafts and undoes saved changes', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    const { rootElement: imported } = await context.moddle.fromXML(`
      <bpmn:task xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
        xmlns:mt="https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1" id="Task_Synthetic">
        <bpmn:extensionElements><mt:annotations>
          <mt:annotation id="synthetic-1" text="Synthetic imported">
            <mt:coding system="https://example.invalid/cs" code="TEST" display="Synthetic code" version="1" />
          </mt:annotation>
        </mt:annotations></bpmn:extensionElements>
      </bpmn:task>`, 'bpmn:Task');
    context.element.businessObject = imported;
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    const before = (await context.moddle.toXML(imported)).xml;
    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-1' }));
    expect(getControlByLabel(view.container, 'Free text').value).toBe('Synthetic imported');
    expect(view.container.querySelectorAll('.selected-coding')).toHaveLength(1);
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: 'Synthetic draft' } });
    fireEvent.click(screen.getByText('Cancel'));
    expect((await context.moddle.toXML(imported)).xml).toBe(before);
    expect(context.commandStack.canUndo()).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-1' }));
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: 'Synthetic edited' } });
    // The annotation's own ID and coding must not count as duplicates.
    fireEvent.click(screen.getByText('Save changes'));
    expect(view.container.querySelector('.annotation-form')).toBeNull();
    expect((await context.moddle.toXML(imported)).xml).toContain('Synthetic edited');
    expect((await context.moddle.toXML(imported)).xml).toContain('version="1"');
    context.commandStack.undo();
    await waitFor(() => expect(view.container.querySelector('.annotation-item__text').textContent).toBe('Synthetic imported'));
    expect((await context.moddle.toXML(imported)).xml).toBe(before);
    context.commandStack.redo();
    await waitFor(() => expect(view.container.querySelector('.annotation-item__text').textContent).toBe('Synthetic edited'));

    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-1' }));
    fireEvent.click(screen.getByTitle('Remove coding'));
    fireEvent.input(getControlByLabel(view.container, 'ID'), { target: { value: 'synthetic-renamed' } });
    fireEvent.click(screen.getByText('Save changes'));
    expect((await context.moddle.toXML(imported)).xml).not.toContain('<mt:coding');
    expect((await context.moddle.toXML(imported)).xml).toContain('id="synthetic-renamed"');
    context.commandStack.undo();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit annotation synthetic-1' })).toBeTruthy());
    expect((await context.moddle.toXML(imported)).xml).toContain('version="1"');
  });

  it('rejects another annotation ID when editing and keeps invalid drafts out of XML', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(view.container, { id: 'synthetic-1', text: 'Synthetic first', codings: [] });
    await createAnnotation(view.container, { id: 'synthetic-2', text: 'Synthetic second', codings: [] });
    const before = await serializeXml(context.moddle, context.definitions);
    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-1' }));
    fireEvent.input(getControlByLabel(view.container, 'ID'), { target: { value: 'synthetic-2' } });
    fireEvent.click(screen.getByText('Save changes'));
    expect(screen.getByRole('alert').textContent).toBe('ID must be unique across the diagram.');
    expect(await serializeXml(context.moddle, context.definitions)).toBe(before);
    fireEvent.input(getControlByLabel(view.container, 'ID'), { target: { value: 'synthetic-1' } });
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: '' } });
    fireEvent.click(screen.getByText('Save changes'));
    expect(screen.getByText('Please provide free text or at least one coding before saving.')).toBeTruthy();
    expect(await serializeXml(context.moddle, context.definitions)).toBe(before);
  });

  it('replaces codings while editing, allows reusing codes from another element, and rejects duplicates on the same element', async () => {
    const context = await createProcessContext([
      { id: 'Task_A', type: 'bpmn:Task' }, { id: 'Task_B', type: 'bpmn:Task' }
    ]);
    const system = 'https://example.invalid/cs';
    const terminologyRegistry = {
      listProviders: () => [{ id: 'synthetic', displayName: 'Synthetic', systemUri: system }],
      search: vi.fn(async term => ({ items: [{ system, code: term, display: `Synthetic ${term}`, version: '1' }] }))
    };
    setServices(context, { terminologyRegistry });
    const view = render(h(AnnotationListEntry, { element: context.elements.Task_B }));
    await createAnnotation(view.container, {
      id: 'synthetic-b', text: 'Synthetic other',
      codings: [{ providerId: 'synthetic', searchTerm: 'B', resultLabel: 'Synthetic B' }]
    });
    view.rerender(h(AnnotationListEntry, { element: context.elements.Task_A }));
    await createAnnotation(view.container, {
      id: 'synthetic-a', text: 'Synthetic first',
      codings: [{ providerId: 'synthetic', searchTerm: 'A', resultLabel: 'Synthetic A' }]
    });
    await createAnnotation(view.container, {
      id: 'synthetic-a2', text: 'Synthetic second on Task_A',
      codings: [{ providerId: 'synthetic', searchTerm: 'D', resultLabel: 'Synthetic D' }]
    });
    const before = await serializeXml(context.moddle, context.definitions);
    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-a' }));
    fireEvent.click(screen.getByTitle('Remove coding'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), { target: { value: 'synthetic' } });
    async function choose(code) {
      const input = getControlByLabel(view.container, 'Search');
      fireEvent.focus(input);
      fireEvent.input(input, { target: { value: code } });
      await waitFor(() => expect(view.container.querySelector('.search-suggestion__label')?.textContent).toBe(`Synthetic ${code}`));
      fireEvent.mouseDown(view.container.querySelector('.search-suggestion'));
    }
    await choose('D');
    fireEvent.click(screen.getByText('Save changes'));
    expect(screen.getByText('A terminology code with the same system and code is already used on this element.')).toBeTruthy();
    expect(await serializeXml(context.moddle, context.definitions)).toBe(before);
    fireEvent.click(screen.getByTitle('Remove coding'));
    await choose('B');
    fireEvent.click(screen.getByText('Save changes'));
    const after = await serializeXml(context.moddle, context.definitions);
    expect((after.match(/code="B"/g) || [])).toHaveLength(2);
    expect(after).not.toContain('code="A"');
    context.commandStack.undo();
    expect(await serializeXml(context.moddle, context.definitions)).toBe(before);
    context.commandStack.redo();
    expect(await serializeXml(context.moddle, context.definitions)).toBe(after);
  });

  it('discards an edit draft on element changes and undo', async () => {
    const context = await createProcessContext([
      { id: 'Task_A', type: 'bpmn:Task' }, { id: 'Task_B', type: 'bpmn:Task' }
    ]);
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.elements.Task_A }));
    await createAnnotation(view.container, { id: 'synthetic-1', text: 'Synthetic first', codings: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-1' }));
    view.rerender(h(AnnotationListEntry, { element: context.elements.Task_B }));
    await waitFor(() => expect(view.container.querySelector('.annotation-form')).toBeNull());
    view.rerender(h(AnnotationListEntry, { element: context.elements.Task_A }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-1' }));
    context.commandStack.undo();
    await waitFor(() => expect(view.container.querySelector('.annotation-form')).toBeNull());
    expect(view.container.querySelectorAll('.annotation-item')).toHaveLength(0);
  });

  it('keeps a new draft when another property of the element changes', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: 'Synthetic draft' } });
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), { target: { value: 'loinc' } });
    const search = getControlByLabel(view.container, 'Search');
    fireEvent.focus(search);
    fireEvent.input(search, { target: { value: 'Discharge' } });
    await waitFor(() => expect(view.container.querySelector('.search-suggestion')).toBeTruthy());
    fireEvent.mouseDown(view.container.querySelector('.search-suggestion'));
    await waitFor(() => expect(view.container.querySelectorAll('.selected-coding')).toHaveLength(1));

    // As the general group of the panel does when the name is edited.
    await act(async () => context.modeling.updateModdleProperties(
      context.element, context.element.businessObject, { name: 'Synthetic name' }
    ));

    expect(getControlByLabel(view.container, 'Free text').value).toBe('Synthetic draft');
    expect(view.container.querySelector('.selected-coding .coding-code').textContent).toBe('18842-5');
    expect(context.element.businessObject.extensionElements).toBeUndefined();
  });

  it('keeps an edit draft until the edited annotation itself changes', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(view.container, { id: 'synthetic-1', text: 'Synthetic first', codings: [] });
    await createAnnotation(view.container, { id: 'synthetic-2', text: 'Synthetic second', codings: [] });
    const [ first, second ] = context.element.businessObject.extensionElements.values[0].values;
    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-1' }));
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: 'Synthetic draft' } });

    // Another annotation of the same element changes.
    await act(async () => context.modeling.updateModdleProperties(context.element, second, { text: 'Synthetic other' }));
    expect(getControlByLabel(view.container, 'Free text').value).toBe('Synthetic draft');
    expect(view.container.querySelectorAll('.annotation-item__text')[1].textContent).toBe('Synthetic other');

    // The edited one changes: the draft no longer fits what is stored.
    await act(async () => context.modeling.updateModdleProperties(context.element, first, { text: 'Synthetic changed' }));
    expect(view.container.querySelector('.annotation-form')).toBeNull();
    expect(view.container.querySelector('.annotation-item__text').textContent).toBe('Synthetic changed');
  });

  it('keeps an open form when an element selected before changes', async () => {
    const context = await createProcessContext([
      { id: 'Task_A', type: 'bpmn:Task' }, { id: 'Task_B', type: 'bpmn:Task' }
    ]);
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.elements.Task_B }));
    await createAnnotation(view.container, { id: 'synthetic-b', text: 'Synthetic other', codings: [] });
    view.rerender(h(AnnotationListEntry, { element: context.elements.Task_A }));
    await createAnnotation(view.container, { id: 'synthetic-1', text: 'Synthetic first', codings: [] });
    view.rerender(h(AnnotationListEntry, { element: context.elements.Task_B }));
    // Once for a new annotation and once for a stored one.
    fireEvent.click(await screen.findByText('+ Add annotation'));
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: 'Synthetic draft' } });

    await act(async () => context.commandStack.undo()); // changes Task_A

    expect(getControlByLabel(view.container, 'Free text').value).toBe('Synthetic draft');
    fireEvent.click(screen.getByText('Cancel'));
    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-b' }));
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: 'Synthetic draft' } });

    await act(async () => context.commandStack.redo()); // changes Task_A

    expect(getControlByLabel(view.container, 'Free text').value).toBe('Synthetic draft');
  });

  it('rejects the annotation ID of another element', async () => {
    const context = await createProcessContext([
      { id: 'Task_A', type: 'bpmn:Task' }, { id: 'Task_B', type: 'bpmn:Task' }
    ]);
    setServices(context);
    await addAnnotationToElement(context, 'Task_A', { id: 'synthetic-1', text: 'Synthetic first', codings: [] });
    const before = await serializeXml(context.moddle, context.definitions);
    const view = render(h(AnnotationListEntry, { element: context.elements.Task_B }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.input(getControlByLabel(view.container, 'ID'), { target: { value: 'synthetic-1' } });
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: 'Synthetic second' } });
    // The field shows its error while typing; it is announced when saving is refused.
    expect(screen.getAllByText('ID must be unique across the diagram.')).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByText('Save annotation'));

    expect(screen.getByRole('alert').textContent).toBe('ID must be unique across the diagram.');
    expect(view.container.querySelector('.annotation-form')).not.toBeNull();
    expect(await serializeXml(context.moddle, context.definitions)).toBe(before);
    fireEvent.input(getControlByLabel(view.container, 'ID'), { target: { value: 'synthetic-2' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('neither suggests nor accepts the annotation ID of an element without a shape', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    const mt = 'https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1';
    const { rootElement: definitions } = await context.moddle.fromXML(`
      <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:mt="${mt}"
        id="Definitions_1" targetNamespace="https://example.invalid/bpmn">
        <bpmn:process id="Process_1" isExecutable="false">
          <bpmn:task id="Task_Synthetic">
            <bpmn:extensionElements><mt:annotations>
              <mt:annotation id="mt-ann-1" text="Synthetic task" />
            </mt:annotations></bpmn:extensionElements>
          </bpmn:task>
          <bpmn:dataObjectReference id="DataObjectReference_Synthetic" dataObjectRef="DataObject_Synthetic" />
          <bpmn:dataObject id="DataObject_Synthetic">
            <bpmn:extensionElements><mt:annotations>
              <mt:annotation id="mt-ann-2" text="Synthetic data object" />
            </mt:annotations></bpmn:extensionElements>
          </bpmn:dataObject>
        </bpmn:process>
      </bpmn:definitions>`);
    const [ task, reference ] = definitions.rootElements[0].flowElements;
    // As in bpmn-js: the registry holds the shapes, and the data object has none.
    context.definitions = definitions;
    context.elements = {
      [task.id]: { id: task.id, businessObject: task },
      [reference.id]: { id: reference.id, businessObject: reference }
    };
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.elements[reference.id] }));
    fireEvent.click(screen.getByText('+ Add annotation'));

    expect(getControlByLabel(view.container, 'ID').placeholder).toBe('mt-ann-3');

    fireEvent.input(getControlByLabel(view.container, 'ID'), { target: { value: 'mt-ann-2' } });
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: 'Synthetic reference' } });
    fireEvent.click(screen.getByText('Save annotation'));
    expect(screen.getByRole('alert').textContent).toBe('ID must be unique across the diagram.');
    expect(reference.extensionElements).toBeUndefined();

    fireEvent.input(getControlByLabel(view.container, 'ID'), { target: { value: '' } });
    fireEvent.click(screen.getByText('Save annotation'));
    const ids = [...(await serializeXml(context.moddle, definitions)).matchAll(/<mt:annotation id="([^"]+)"/g)]
      .map(match => match[1]);
    expect(ids.sort()).toEqual([ 'mt-ann-1', 'mt-ann-2', 'mt-ann-3' ]);
  });

  describe('Tab key in the form', () => {
    async function openForm({ id, text } = {}) {
      const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
      setServices(context);
      const view = render(h(AnnotationListEntry, { element: context.element }));
      fireEvent.click(screen.getByText('+ Add annotation'));
      if (id) fireEvent.input(getControlByLabel(view.container, 'ID'), { target: { value: id } });
      if (text) fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: text } });

      return {
        context,
        view,
        // `fireEvent` returns true when the default action was not prevented:
        // the browser then moves the focus on.
        pressTab: label => fireEvent.keyDown(getControlByLabel(view.container, label), { key: 'Tab' }),
        selectTerminology: () => fireEvent.change(
          getControlByLabel(view.container, 'Terminology'), { target: { value: 'loinc' } }
        )
      };
    }

    it('moves on from the untouched terminology list and saves nothing', async () => {
      const { context, view, pressTab } = await openForm({ text: 'Synthetic draft' });

      expect(pressTab('Terminology')).toBe(true);
      expect(getControlByLabel(view.container, 'Free text').value).toBe('Synthetic draft');
      expect(context.element.businessObject.extensionElements).toBeUndefined();
    });

    it('moves on from the terminology list and the empty search field of an empty form', async () => {
      const { view, pressTab, selectTerminology } = await openForm();

      expect(pressTab('Terminology')).toBe(true);
      selectTerminology();
      expect(pressTab('Search')).toBe(true);
      expect(view.container.querySelector('.annotation-form')).not.toBeNull();
      expect(screen.queryByText('Please provide free text or at least one coding before saving.')).toBeNull();
    });

    it('saves from the empty search field when there is something to save', async () => {
      const { context, view, pressTab, selectTerminology } = await openForm({ text: 'Synthetic draft' });
      selectTerminology();

      expect(pressTab('Search')).toBe(false);
      expect(view.container.querySelector('.annotation-form')).toBeNull();
      expect(await serializeXml(context.moddle, context.definitions)).toContain('text="Synthetic draft"');
    });

    it('moves on from the empty search field when saving fails', async () => {
      const { context, view, pressTab, selectTerminology } = await openForm({ id: 'invalid id', text: 'Synthetic draft' });
      selectTerminology();

      expect(pressTab('Search')).toBe(true);
      expect(view.container.querySelector('.annotation-form')).not.toBeNull();
      expect(context.element.businessObject.extensionElements).toBeUndefined();
    });
  });

  it('closes the form with Escape without saving', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    const text = getControlByLabel(view.container, 'Free text');
    fireEvent.input(text, { target: { value: 'Synthetic draft' } });

    expect(fireEvent.keyDown(text, { key: 'Escape' })).toBe(false);

    expect(view.container.querySelector('.annotation-form')).toBeNull();
    expect(screen.getByText('+ Add annotation')).toBeTruthy();
    expect(context.element.businessObject.extensionElements).toBeUndefined();
    expect(context.commandStack.canUndo()).toBe(false);
  });

  it('names the terminology list and says what each remove button removes', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(view.container, {
      id: 'synthetic-1',
      codings: [
        { providerId: 'ihe-xds-class', searchTerm: 'Clinical', resultLabel: 'Clinical reports' },
        { providerId: 'ihe-xds-class', searchTerm: 'Physician', resultLabel: 'Physician letters' }
      ]
    });
    await createAnnotation(view.container, { id: 'synthetic-2', text: 'Synthetic second', codings: [] });
    const [ , second ] = context.element.businessObject.extensionElements.values[0].values;
    await act(async () => context.modeling.updateModdleProperties(context.element, second, { id: undefined }));

    fireEvent.click(screen.getByRole('button', { name: 'Edit annotation synthetic-1' }));

    const names = screen.getAllByRole('button', { name: /^Remove|×/ }).map(button => button.getAttribute('aria-label'));
    expect(names).toEqual([
      'Remove annotation synthetic-1', 'Remove annotation', 'Remove coding BEF', 'Remove coding BRI'
    ]);
    expect(screen.getByRole('combobox', { name: 'Terminology' }).tagName).toBe('SELECT');

    fireEvent.click(screen.getByRole('button', { name: 'Remove coding BEF' }));
    expect(screen.queryByRole('button', { name: 'Remove coding BEF' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove annotation' }));
    expect(screen.queryByText('Synthetic second')).toBeNull();
  });

  it('puts the focus into the form when it opens and back when it closes', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(view.container, { id: 'synthetic-1', text: 'Synthetic first', codings: [] });
    await createAnnotation(view.container, { id: 'synthetic-2', text: 'Synthetic second', codings: [] });
    const press = button => {
      button.focus();
      fireEvent.click(button);
    };
    const expectFocusInForm = id => {
      expect(document.activeElement).toBe(getControlByLabel(view.container, 'ID'));
      expect(document.activeElement.value).toBe(id);
    };

    press(screen.getByText('+ Add annotation'));
    expectFocusInForm('');

    // Edit, also while the form is open, for another or for the same annotation.
    for (const id of [ 'synthetic-1', 'synthetic-2', 'synthetic-2' ]) {
      press(screen.getByRole('button', { name: `Edit annotation ${id}` }));
      expectFocusInForm(id);
    }

    press(screen.getByText('Cancel'));
    expect(document.activeElement).toBe(screen.getByText('+ Add annotation'));
  });

  it('stops listening to the terminology registry when the panel closes', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    const terminologyRegistry = { listProviders: () => PROVIDERS, search: vi.fn(), on: vi.fn(), off: vi.fn() };
    setServices(context, { terminologyRegistry });
    // The diagnostics service listens too, for as long as the modeler lives.
    terminologyRegistry.on.mockClear();
    const view = render(h(AnnotationListEntry, { element: context.element }));
    const added = terminologyRegistry.on.mock.calls;
    expect(added.map(([ event ]) => event)).toEqual([ 'provider:registered', 'provider:unregistered' ]);
    expect(terminologyRegistry.off).not.toHaveBeenCalled();

    view.unmount();

    // The same events with the same listeners.
    expect(terminologyRegistry.off.mock.calls).toEqual(added);
  });

  it('makes the result under the mouse pointer the active one', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), { target: { value: 'ihe-xds-class' } });
    const search = getControlByLabel(view.container, 'Search');
    fireEvent.focus(search);
    fireEvent.input(search, { target: { value: 'c' } });
    await waitFor(() => expect(view.container.querySelectorAll('.search-suggestion')).toHaveLength(2));
    const [ first, second ] = view.container.querySelectorAll('.search-suggestion');
    expect(first.getAttribute('aria-selected')).toBe('true');

    fireEvent.mouseMove(second);

    expect(first.getAttribute('aria-selected')).toBe('false');
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(second.className).toContain('search-suggestion--active');
    expect(search.getAttribute('aria-activedescendant')).toBe(second.id);
  });

  it('announces errors as alerts and search hints in a status region', async () => {
    const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByText('Save annotation'));

    expect(screen.getByRole('alert').textContent)
      .toBe('Please provide free text or at least one coding before saving.');

    // The region exists, empty, before its first message.
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), { target: { value: 'loinc' } });
    const status = screen.getByRole('status');
    expect(status.textContent.trim()).toBe('');
    // The fixed hint is not read again with every message.
    expect(status.contains(screen.getByText(/To submit, press Tab in the empty search field\./))).toBe(false);

    const search = getControlByLabel(view.container, 'Search');
    fireEvent.input(search, { target: { value: 'qqqq' } });
    await waitFor(() => expect(status.textContent.trim()).toBe('No matching terminology concepts found.'));
    expect(screen.getByRole('status')).toBe(status);

    fireEvent.input(search, { target: { value: 'Discharge' } });
    await waitFor(() => expect(status.textContent.trim()).toBe('Showing 1 results'));
  });

  it('recreates the staging task terminology annotation via the UI', async () => {
    const context = await createTestContext({
      id: 'Task_Staging',
      type: 'bpmn:Task',
      name: 'Perform TNM Staging'
    });

    setServices(context);

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      text: 'Clinical TNM staging to determine tumor stage',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'Tumor staging',
          resultLabel: 'Tumor staging (tumor staging)'
        },
        {
          providerId: 'loinc',
          searchTerm: 'Stage group',
          resultLabel: 'Stage group.clinical Cancer'
        }
      ]
    });

    const xml = await serializeXml(context.moddle, context.definitions);
    maybePrintXml('Task_Staging', xml);

    expect(xml).toContain('id="Task_Staging"');
    expect(xml).toContain('<mt:annotation id="mt-ann-1" text="Clinical TNM staging to determine tumor stage">');
    expect(xml).toContain('<mt:coding system="http://snomed.info/sct" code="254292007" display="Tumor staging (tumor staging)"');
    expect(xml).toContain('<mt:coding system="http://loinc.org" code="21908-9" display="Stage group.clinical Cancer"');
  });

  it('sorts the terminology dropdown alphabetically when providers change at runtime', async () => {
    const context = await createTestContext({
      id: 'Task_DynamicProviders',
      type: 'bpmn:Task',
      name: 'Dynamic Providers Task'
    });

    const providers = [PROVIDERS[0]];
    const listeners = new Map();

    const terminologyRegistry = {
      listProviders: () => providers,
      search: vi.fn(async (term, providerId) => ({
        items: SEARCH_RESULTS[providerId].filter((concept) =>
          concept.display.toLowerCase().includes(term.toLowerCase())
        )
      })),
      on(event, listener) {
        if (!listeners.has(event)) {
          listeners.set(event, new Set());
        }

        listeners.get(event).add(listener);
      },
      off(event, listener) {
        listeners.get(event)?.delete(listener);
      }
    };

    setServices(context, { terminologyRegistry });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));

    const terminologySelect = getControlByLabel(view.container, 'Terminology');
    expect(Array.from(terminologySelect.options).map(option => option.value)).toEqual(['', 'snomed-ct']);

    providers.push(PROVIDERS[1]);
    await waitFor(() => expect(listeners.get('provider:registered')).toBeDefined());
    listeners.get('provider:registered').forEach(listener => listener());

    await waitFor(() => {
      expect(Array.from(terminologySelect.options).map(option => option.value)).toEqual(['', 'loinc', 'snomed-ct']);
    });
  });

  it('groups terminology providers by source and sorts them by displayed name', async () => {
    const context = await createTestContext({
      id: 'Task_SortedProviders',
      type: 'bpmn:Task',
      name: 'Sorted Providers Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [...PROVIDERS].reverse(),
        search: vi.fn(),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));

    const terminologySelect = getControlByLabel(view.container, 'Terminology');

    expect(Array.from(terminologySelect.options).map(option => option.textContent)).toEqual([
      '– select –',
      'ATC',
      'IHE XDS classCode',
      'IHE XDS typeCode',
      'KDL',
      'LOINC',
      'OPS',
      'SNOMED CT'
    ]);
    expect(Array.from(terminologySelect.querySelectorAll('optgroup')).map(group => group.label))
      .toEqual(['Terminology servers (API)']);
  });

  it('sorts local package providers by their visible dropdown labels', async () => {
    const context = await createTestContext({
      id: 'Task_SortedPackageProviders',
      type: 'bpmn:Task',
      name: 'Sorted Package Providers Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [
          {
            id: 'pkg-kdl',
            displayName: 'dvmd.kdl.r4 (2025.0.1) — KDL',
            sourceType: 'package',
            sourceName: 'KDL',
            sourceLabel: 'dvmd.kdl.r4@2025.0.1'
          },
          {
            id: 'pkg-ihe',
            displayName: 'de.ihe-d.terminology (3.0.1) — IHE XDS Document Class',
            sourceType: 'package',
            sourceName: 'IHE XDS Document Class',
            sourceLabel: 'de.ihe-d.terminology@3.0.1'
          },
          {
            id: 'pkg-hl7',
            displayName: 'hl7.terminology.r4 (7.1.0)',
            sourceType: 'package',
            sourceName: 'HL7 Terminology R4',
            sourceLabel: 'hl7.terminology.r4@7.1.0'
          }
        ],
        search: vi.fn(),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));

    const terminologySelect = getControlByLabel(view.container, 'Terminology');

    expect(Array.from(terminologySelect.options).map(option => option.textContent)).toEqual([
      '– select –',
      'HL7 Terminology R4 (hl7.terminology.r4@7.1.0)',
      'IHE XDS Document Class (de.ihe-d.terminology@3.0.1)',
      'KDL (dvmd.kdl.r4@2025.0.1)'
    ]);
  });

  it('labels API and package providers with their source metadata', async () => {
    const context = await createTestContext({
      id: 'Task_ProviderSources',
      type: 'bpmn:Task',
      name: 'Provider Sources Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [
          { id: 'atc', displayName: 'ATC', sourceType: 'api', sourceName: 'ATC', sourceLabel: 'fhir.example.test', systemUri: 'http://fhir.de/CodeSystem/bfarm/atc' },
          { id: 'ihe-xds-class', displayName: 'IHE XDS Document Class', sourceType: 'package', sourceName: 'IHE XDS Document Class', sourceLabel: 'de.ihe-d.terminology@3.0.1', systemUri: 'http://ihe-d.de/CodeSystems/IHEXDSclassCode' }
        ],
        search: vi.fn(),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));

    const terminologySelect = getControlByLabel(view.container, 'Terminology');
    expect(Array.from(terminologySelect.querySelectorAll('optgroup')).map(group => group.label))
      .toEqual(['Terminology servers (API)', 'Installed terminology packages']);
    expect(Array.from(terminologySelect.options).map(option => option.textContent)).toEqual([
      '– select –',
      'ATC (http://fhir.de/CodeSystem/bfarm/atc, fhir.example.test)',
      'IHE XDS Document Class (de.ihe-d.terminology@3.0.1)'
    ]);
  });

  it('shows a specific message when a terminology server denies access', async () => {
    const context = await createTestContext({
      id: 'Task_ProviderAuthorizationError',
      type: 'bpmn:Task',
      name: 'Provider Authorization Error Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[0]],
        search: vi.fn(async () => {
          throw { kind: 'authorization' };
        }),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'snomed-ct' }
    });

    const searchInput = getControlByLabel(view.container, 'Search');
    fireEvent.input(searchInput, {
      target: { value: 'pneumonia' }
    });

    await waitFor(() => {
      expect(screen.getByText('SNOMED CT denied access. Check the server credentials and permissions.')).toBeTruthy();
    });
  });

  it('shows no-results status without treating an empty search as an error', async () => {
    const context = await createTestContext({
      id: 'Task_NoSearchMatches',
      type: 'bpmn:Task',
      name: 'No Search Matches Task'
    });

    const search = vi.fn(async () => ({ items: [] }));
    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search,
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'unknown term' }
    });

    await waitFor(() => {
      expect(screen.getByText('No matching terminology concepts found.')).toBeTruthy();
    });

    expect(search).toHaveBeenCalledWith('unknown term', 'loinc', expect.objectContaining({
      limit: 15,
      offset: 0,
      signal: expect.any(AbortSignal)
    }));
    expect(screen.queryByText('Please provide free text or at least one coding before saving.')).toBeNull();
  });

  it('shows the provider total when it is available', async () => {
    const context = await createTestContext({
      id: 'Task_SearchResultTotal',
      type: 'bpmn:Task',
      name: 'Search Result Total Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => ({
          items: SEARCH_RESULTS.loinc.slice(0, 2),
          total: 42
        })),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'stage' }
    });

    await waitFor(() => {
      expect(screen.getByText('Showing 2 of 42 results')).toBeTruthy();
    });
  });

  it('shows only displayed results when the provider total is unavailable', async () => {
    const context = await createTestContext({
      id: 'Task_SearchResultCountOnly',
      type: 'bpmn:Task',
      name: 'Search Result Count Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => ({
          items: SEARCH_RESULTS.loinc.slice(0, 2)
        })),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'stage' }
    });

    await waitFor(() => {
      expect(screen.getByText('Showing 2 results')).toBeTruthy();
    });

    expect(screen.queryByText(/of .* results/)).toBeNull();
  });

  it('does not call a provider or show a result status before a search term is entered', async () => {
    const context = await createTestContext({
      id: 'Task_EmptySearch',
      type: 'bpmn:Task',
      name: 'Empty Search Task'
    });

    const search = vi.fn();
    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search,
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });

    expect(search).not.toHaveBeenCalled();
    expect(screen.queryByText('No matching terminology concepts found.')).toBeNull();
  });

  it('keeps the server error visible instead of reporting a missing coding', async () => {
    const context = await createTestContext({
      id: 'Task_SearchServerError',
      type: 'bpmn:Task',
      name: 'Search Server Error Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => {
          throw { kind: 'server', status: 503 };
        }),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'pneumonia' }
    });

    await waitFor(() => {
      expect(screen.getByText('LOINC is currently unavailable (HTTP 503). Please try again later.')).toBeTruthy();
    });

    expect(view.container.querySelector('.search-input-shell').className).toContain('bio-properties-panel-input');

    expect(screen.queryByText(/Showing .* results/)).toBeNull();

    fireEvent.click(screen.getByText('Save annotation'));

    expect(screen.getByText('LOINC is currently unavailable (HTTP 503). Please try again later.')).toBeTruthy();
    expect(screen.queryByText('Please provide free text or at least one coding before saving.')).toBeNull();
    expect(screen.queryByText('Please select a coding from the search results or provide free text before saving.')).toBeNull();
  });

  it.each([400, 404, 405, 410, 413, 422])('explains HTTP %i as a configuration problem instead of an outage', async status => {
    const context = await createTestContext({
      id: `Task_SearchConfigError${status}`,
      type: 'bpmn:Task',
      name: 'Search Configuration Error Task'
    });
    const requestError = new TerminologyRequestError(
      `Terminology server terminology.example.test returned HTTP ${status}.`,
      { kind: 'server', host: 'terminology.example.test', status }
    );
    const fire = vi.spyOn(context.eventBus, 'fire');

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => {
          throw requestError;
        }),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'glucose serum plasma' }
    });

    await waitFor(() => {
      expect(screen.getByText(
        `LOINC could not answer this request (HTTP ${status}). ` +
        'The configured value set or version may not exist on this server.'
      )).toBeTruthy();
    });
    expect(screen.queryByText(/is currently unavailable/)).toBeNull();
    expect(fire).toHaveBeenCalledWith('medicalTerminology.error', {
      element: context.element,
      error: requestError,
      operation: 'search',
      providerId: 'loinc'
    });
  });

  it.each([408, 429, 500, 503])('advises to try again later for HTTP %i', async status => {
    const context = await createTestContext({ id: 'Task_SearchOutage', type: 'bpmn:Task' });
    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => {
          throw new TerminologyRequestError('synthetic outage', {
            kind: 'server', host: 'terminology.example.test', status
          });
        })
      }
    });
    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), { target: { value: 'loinc' } });
    fireEvent.input(getControlByLabel(view.container, 'Search'), { target: { value: 'glucose' } });

    expect(await screen.findByText(
      `LOINC is currently unavailable (HTTP ${status}). Please try again later.`
    )).toBeTruthy();
  });

  it('exposes the structured provider error to the host while keeping the UI fallback', async () => {
    const context = await createTestContext({
      id: 'Task_HostError',
      type: 'bpmn:Task',
      name: 'Host Error Task'
    });
    const requestError = new TerminologyRequestError(
      'Synthetic terminology server failure.',
      { kind: 'server', host: 'terminology.example.test', status: 503 }
    );
    const fire = vi.spyOn(context.eventBus, 'fire');

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => {
          throw requestError;
        }),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'synthetic failure' }
    });

    await waitFor(() => {
      expect(fire).toHaveBeenCalledWith('medicalTerminology.error', {
        element: context.element,
        error: requestError,
        operation: 'search',
        providerId: 'loinc'
      });
    });
    expect(screen.getByText('LOINC is currently unavailable (HTTP 503). Please try again later.')).toBeTruthy();
  });

  it('translates provider errors through the host translate service', async () => {
    const context = await createTestContext({
      id: 'Task_TranslatedError',
      type: 'bpmn:Task',
      name: 'Translated Error Task'
    });

    setServices(context, {
      translate: (value, replacements = {}) => `Translated: ${value.replace(/{([^}]+)}/g, (_, key) => replacements[key] ?? `{${key}}`)}`,
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => {
          throw { kind: 'network' };
        }),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('Translated: + Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Translated: Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Translated: Search'), {
      target: { value: 'synthetic failure' }
    });

    await waitFor(() => {
      expect(screen.getByText('Translated: LOINC could not be reached. Check your network connection and server URL.')).toBeTruthy();
    });
  });

  it('clears a search error when the terminology selection changes', async () => {
    const context = await createTestContext({
      id: 'Task_SearchErrorReset',
      type: 'bpmn:Task',
      name: 'Search Error Reset Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[0], PROVIDERS[1]],
        search: vi.fn(async () => {
          throw { kind: 'network' };
        }),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'synthetic search' }
    });

    await waitFor(() => {
      expect(screen.getByText('LOINC could not be reached. Check your network connection and server URL.')).toBeTruthy();
    });

    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'snomed-ct' }
    });

    expect(screen.queryByText('LOINC could not be reached. Check your network connection and server URL.')).toBeNull();
  });

  it('shows a data-specific message for an unexpected provider response', async () => {
    const context = await createTestContext({
      id: 'Task_SearchDataError',
      type: 'bpmn:Task',
      name: 'Search Data Error Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => {
          throw { kind: 'data' };
        }),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'pneumonia' }
    });

    await waitFor(() => {
      expect(screen.getByText('LOINC returned invalid terminology data. Check the server compatibility and try again.')).toBeTruthy();
    });
  });

  it('shows a proxy-specific message for a redirected Snowstorm search', async () => {
    const context = await createTestContext({
      id: 'Task_SearchRedirectError',
      type: 'bpmn:Task',
      name: 'Search Redirect Error Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => {
          throw { kind: 'redirect', status: 302 };
        }),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'pneumonia' }
    });

    await waitFor(() => {
      expect(screen.getByText('LOINC redirected the search request. Use a redirect-free endpoint or a host-owned same-origin endpoint.')).toBeTruthy();
    });
  });

  it('allows a new search and coding selection after a provider error', async () => {
    const context = await createTestContext({
      id: 'Task_SearchRecovery',
      type: 'bpmn:Task',
      name: 'Search Recovery Task'
    });

    const search = vi.fn()
      .mockRejectedValueOnce({ kind: 'network' })
      .mockResolvedValue({ items: [SEARCH_RESULTS.loinc[0]] });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search,
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });

    const searchInput = getControlByLabel(view.container, 'Search');
    fireEvent.input(searchInput, {
      target: { value: 'failed search' }
    });

    await waitFor(() => {
      expect(screen.getByText('LOINC could not be reached. Check your network connection and server URL.')).toBeTruthy();
    });

    fireEvent.input(searchInput, {
      target: { value: 'Stage group' }
    });

    const suggestion = await waitFor(() => {
      const match = view.container.querySelector('.search-suggestion');

      expect(match).toBeTruthy();
      expect(match.querySelector('.search-suggestion__label').textContent).toBe('Stage group.clinical Cancer');
      return match;
    });

    fireEvent.mouseDown(suggestion);
    await waitFor(() => expect(view.container.querySelectorAll('.selected-coding')).toHaveLength(1));
    fireEvent.click(screen.getByText('Save annotation'));

    await waitFor(() => expect(screen.getByText('+ Add annotation')).toBeTruthy());
    expect(context.element.businessObject.extensionElements).toBeTruthy();
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('reports a failed search as findings and withdraws them once the search works', async () => {
    const context = await createTestContext({
      id: 'Task_FindingLifecycle',
      type: 'bpmn:Task',
      name: 'Finding Lifecycle Task'
    });
    const message = 'LOINC could not be reached. Check your network connection and server URL.';

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn()
          .mockRejectedValueOnce(new TerminologyRequestError('Synthetic failure', {
            kind: 'network',
            host: 'tx.example.test'
          }))
          .mockResolvedValue({ items: [SEARCH_RESULTS.loinc[0]] }),
        on: vi.fn(),
        off: vi.fn()
      }
    });
    const setErrors = vi.fn();
    context.eventBus.on('propertiesPanel.setErrors', setErrors);

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    const searchInput = getControlByLabel(view.container, 'Search');
    fireEvent.input(searchInput, { target: { value: 'failed search' } });

    await waitFor(() => expect(getFindings()).toEqual([
      [ expect.stringContaining('Terminology server tx.example.test could not be reached.'), null ],
      [ message, [ 'annotation-search', 'medical-terminology' ] ]
    ]));
    // The field shows its message even if the host shows no findings in the panel.
    const field = searchInput.closest('[data-entry-id="annotation-search"]');
    expect(field.className).toContain('has-error');
    expect(within(field).getByRole('alert').textContent).toBe(message);

    fireEvent.input(searchInput, { target: { value: 'Stage group' } });

    await waitFor(() => expect(getFindings()).toEqual([]));
    // The panel adapter is the only sender of panel errors.
    expect(setErrors).not.toHaveBeenCalled();
  });

  it('withdraws the form findings with the form and never moves them to another element', async () => {
    const context = await createProcessContext([
      { id: 'Task_First', type: 'bpmn:Task', name: 'First' },
      { id: 'Task_Second', type: 'bpmn:Task', name: 'Second' }
    ]);
    setServices(context);
    const elementIds = () => serviceState.current.findings.getAll().map(({ scope }) => scope.elementId);
    const reported = new Set();
    serviceState.current.findings.subscribe(() => elementIds().forEach(id => reported.add(id)));

    const view = render(h(AnnotationListEntry, { element: context.elements.Task_First }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.click(screen.getByText('Save annotation'));
    await waitFor(() => expect(elementIds()).toEqual([ 'Task_First' ]));

    // The panel keeps the component when the selection changes.
    await act(async () => view.rerender(h(AnnotationListEntry, { element: context.elements.Task_Second })));
    expect(elementIds()).toEqual([]);
    expect(reported).toEqual(new Set([ 'Task_First' ]));

    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.click(screen.getByText('Save annotation'));
    await waitFor(() => expect(elementIds()).toEqual([ 'Task_Second' ]));
    expect(reported).toEqual(new Set([ 'Task_First', 'Task_Second' ]));

    await act(async () => view.unmount());
    expect(elementIds()).toEqual([]);
  });

  it('moves the finding of an open form along when the element gets another id', async () => {
    const context = await createTestContext({ id: 'Task_OldId', type: 'bpmn:Task' });
    setServices(context);
    const elementIds = () => serviceState.current.findings.getAll().map(({ scope }) => scope.elementId);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.click(screen.getByText('Save annotation'));
    await waitFor(() => expect(elementIds()).toEqual([ 'Task_OldId' ]));

    // bpmn-js changes the id of the same element object.
    context.element.id = 'Task_NewId';
    await act(async () => context.eventBus.fire('elements.changed', { elements: [ context.element ] }));

    // The form stays open, so its finding stays, under the new id only.
    await waitFor(() => expect(elementIds()).toEqual([ 'Task_NewId' ]));
    expect(screen.getByText('Please provide free text or at least one coding before saving.')).toBeTruthy();

    await act(async () => view.unmount());
    expect(elementIds()).toEqual([]);
  });

  it('leads propertiesPanel.showEntry to the search field and to the form message', async () => {
    const context = await createTestContext({ id: 'Task_ShowEntry', type: 'bpmn:Task' });
    setServices(context);
    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.click(screen.getByText('Save annotation'));
    const { showEntryRefs } = serviceState.current;
    expect(showEntryRefs['annotation-form'].current.textContent)
      .toBe('Please provide free text or at least one coding before saving.');
    expect(showEntryRefs['annotation-form'].current.tabIndex).toBe(-1);

    fireEvent.change(getControlByLabel(view.container, 'Terminology'), { target: { value: 'loinc' } });
    expect(showEntryRefs['annotation-search'].current).toBe(getControlByLabel(view.container, 'Search'));
  });

  it('keeps working when listeners of the host throw', async () => {
    const context = await createTestContext({ id: 'Task_HostListener', type: 'bpmn:Task' });
    const failure = new TerminologyRequestError('Synthetic failure', { kind: 'network', host: 'tx.example.test' });
    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn().mockRejectedValueOnce(failure).mockResolvedValue({ items: [SEARCH_RESULTS.loinc[0]] })
      }
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const throwing = () => { throw new Error('Synthetic listener failure'); };
    context.eventBus.on('medicalTerminology.error', throwing);
    serviceState.current.diagnosticsEventBus.on('bpmPlusDiagnostics.changed', throwing);

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.click(screen.getByText('Save annotation'));
    await waitFor(() => expect(getFindings()).toHaveLength(1));

    fireEvent.change(getControlByLabel(view.container, 'Terminology'), { target: { value: 'loinc' } });
    const searchInput = getControlByLabel(view.container, 'Search');
    const field = searchInput.closest('[data-entry-id="annotation-search"]');
    fireEvent.input(searchInput, { target: { value: 'failed search' } });
    await waitFor(() => expect(field.textContent).toContain('LOINC could not be reached.'));
    await waitFor(() => expect(getFindings()).toHaveLength(2));

    fireEvent.input(searchInput, { target: { value: 'Stage group' } });
    await waitFor(() => expect(view.container.querySelectorAll('.search-suggestion')).toHaveLength(1));
    expect(field.className).not.toContain('has-error');
    await waitFor(() => expect(getFindings()).toEqual([]));
    // Only the listener of the extension's own event ends in a rejection.
    await waitFor(() => expect(unhandled).toHaveBeenCalledTimes(1));
    process.off('unhandledRejection', unhandled);
  });

  it.each([ '', undefined ])('shows the English error when the host translates to %j', async translation => {
    const context = await createTestContext({ id: 'Task_NoTranslation', type: 'bpmn:Task' });
    setServices(context, {
      translate: () => translation,
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn().mockRejectedValue(new TerminologyRequestError('Synthetic failure', { kind: 'network' }))
      }
    });
    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.input(getControlByLabel(view.container, 'ID'), { target: { value: 'bad id!' } });
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), { target: { value: 'loinc' } });
    fireEvent.input(getControlByLabel(view.container, 'Search'), { target: { value: 'synthetic' } });

    await waitFor(() => expect(getFindings().map(([ message ]) => message)).toEqual(expect.arrayContaining([
      'ID may only contain letters, numbers, dots, underscores, and hyphens.',
      'LOINC could not be reached. Check your network connection and server URL.'
    ])));
  });

  it('shows a host message for the terminology entry next to the own one', async () => {
    const context = await createTestContext({ id: 'Task_HostError', type: 'bpmn:Task' });
    const own = 'Please provide free text or at least one coding before saving.';
    setServices(context, { panelErrors: { 'medical-terminology': 'Synthetic host error.' } });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.click(screen.getByText('Save annotation'));

    expect([ ...view.container.querySelectorAll('.bio-properties-panel-error') ].map(node => node.textContent))
      .toEqual([ own, 'Synthetic host error.' ]);

    // The panel map repeats the own message at the group entry; it shows once.
    serviceState.current.panelErrors = { 'annotation-form': own, 'medical-terminology': own };
    view.rerender(h(AnnotationListEntry, { element: context.element }));
    expect(view.container.querySelectorAll('.bio-properties-panel-error')).toHaveLength(1);
  });

  it('distinguishes an unselected result from an invalid search', async () => {
    const context = await createTestContext({
      id: 'Task_UnselectedResult',
      type: 'bpmn:Task',
      name: 'Unselected Result Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [PROVIDERS[1]],
        search: vi.fn(async () => ({ items: [SEARCH_RESULTS.loinc[0]] })),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'loinc' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Search'), {
      target: { value: 'Stage group' }
    });

    await waitFor(() => expect(view.container.querySelector('.search-suggestion')).toBeTruthy());
    fireEvent.click(screen.getByText('Save annotation'));

    expect(screen.getByText('Please select a coding from the search results or provide free text before saving.')).toBeTruthy();
    expect(screen.queryByText('LOINC could not be reached. Check your network connection and server URL.')).toBeNull();
  });

  it('hides the terminology dropdown when no providers are available', async () => {
    const context = await createTestContext({
      id: 'Task_NoProviders',
      type: 'bpmn:Task',
      name: 'No Providers Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [],
        search: vi.fn(),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));

    expect(screen.queryByLabelText('Terminology')).toBeNull();
    expect(screen.getByText('No terminology systems are available right now.')).toBeTruthy();
  });

  it('persists a manually entered ID', async () => {
    const context = await createTestContext({
      id: 'Task_CustomAnn',
      type: 'bpmn:Task',
      name: 'Configured Task'
    });

    setServices(context);

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      id: 'thorax-report-type',
      text: 'Thorax report',
      codings: []
    });

    const xml = await serializeXml(context.moddle, context.definitions);

    expect(xml).toContain('<mt:annotation id="thorax-report-type" text="Thorax report" />');
  });

  it('persists the terminology code system version in XML', async () => {
    const context = await createTestContext({
      id: 'Task_VersionedCode',
      type: 'bpmn:Task',
      name: 'Versioned Code Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => PROVIDERS,
        search: vi.fn(async (term, providerId) => ({
          items: [{
            code: '254292007',
            display: 'Tumor staging (tumor staging)',
            system: 'http://snomed.info/sct',
            version: '2024-09'
          }]
        })),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      text: 'Versioned coding',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'Tumor staging',
          resultLabel: 'Tumor staging (tumor staging)'
        }
      ]
    });

    const xml = await serializeXml(context.moddle, context.definitions);

    expect(xml).toContain('<mt:coding system="http://snomed.info/sct" version="2024-09" code="254292007" display="Tumor staging (tumor staging)"');
  });

  it('marks saved Codings yellow when their CodeSystem version is unavailable', async () => {
    const context = await createTestContext({
      id: 'Task_OutdatedCoding',
      type: 'bpmn:Task',
      name: 'Outdated Coding Task'
    });
    const isCodeSystemVersionOutdated = vi.fn((system, version) =>
      system === 'http://snomed.info/sct' && version === '2024-09'
    );

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => PROVIDERS,
        search: vi.fn(async () => ({
          items: [{
            code: '254292007',
            display: 'Tumor staging (tumor staging)',
            system: 'http://snomed.info/sct',
            version: '2024-09'
          }]
        })),
        isCodeSystemVersionOutdated,
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      text: 'Legacy coding',
      codings: [{
        providerId: 'snomed-ct',
        searchTerm: 'Tumor staging',
        resultLabel: 'Tumor staging (tumor staging)'
      }]
    });

    const outdatedCoding = annotationView.container.querySelector(
      '.annotation-item__coding--outdated'
    );
    const warning = outdatedCoding.querySelector('.coding-version-warning');

    expect(outdatedCoding).toBeTruthy();
    expect(warning).toBeTruthy();
    expect(warning.textContent).toBe('⚠');
    expect(warning.getAttribute('aria-label')).toBe('Version unavailable');
    const savedTooltip = outdatedCoding.querySelector('.coding-details');
    expect(savedTooltip.getAttribute('title'))
      .toBe('Version unavailable: "SNOMED CT 2024-09" is not installed.');
    expect(isCodeSystemVersionOutdated).toHaveBeenCalledWith(
      'http://snomed.info/sct',
      '2024-09'
    );

    fireEvent.click(annotationView.container.querySelector('.annotation-item__edit'));

    const selectedCoding = annotationView.container.querySelector('.selected-coding--outdated');
    expect(selectedCoding).toBeTruthy();
    expect(selectedCoding.querySelector('.coding-version-warning').textContent)
      .toBe('⚠');
    const selectedTooltip = selectedCoding.querySelector('.coding-details');
    expect(selectedTooltip.getAttribute('title'))
      .toBe('Version unavailable: "SNOMED CT 2024-09" is not installed.');
  });

  it('keeps saved Codings normal when their CodeSystem version remains available', async () => {
    const context = await createTestContext({
      id: 'Task_CurrentCoding',
      type: 'bpmn:Task',
      name: 'Current Coding Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => PROVIDERS,
        search: vi.fn(async () => ({
          items: [{
            code: '254292007',
            display: 'Tumor staging (tumor staging)',
            system: 'http://snomed.info/sct',
            version: '2024-09'
          }]
        })),
        isCodeSystemVersionOutdated: () => false,
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      text: 'Available coding',
      codings: [{
        providerId: 'snomed-ct',
        searchTerm: 'Tumor staging',
        resultLabel: 'Tumor staging (tumor staging)'
      }]
    });

    expect(annotationView.container.querySelector(
      '.annotation-item__coding--outdated'
    )).toBeNull();

    fireEvent.click(annotationView.container.querySelector('.annotation-item__edit'));

    expect(annotationView.container.querySelector('.selected-coding')).toBeTruthy();
    expect(annotationView.container.querySelector('.selected-coding--outdated')).toBeNull();
    expect(annotationView.container.querySelector('.annotation-form .coding-version-warning')).toBeNull();
  });

  it('keeps CodeSystem versions distinct when selecting parallel package providers', async () => {
    const context = await createTestContext({
      id: 'Task_ParallelPackageVersions',
      type: 'bpmn:Task',
      name: 'Parallel Package Versions Task'
    });
    const providers = [
      {
        id: 'pkg-acme-terminology-6-0-2',
        displayName: 'ACME Terminology (6.0.2)',
        sourceType: 'package',
        sourceName: 'ACME Terminology',
        sourceLabel: 'acme.terminology@6.0.2',
        systemUri: 'https://example.org/CodeSystem/acme'
      },
      {
        id: 'pkg-acme-terminology-7-1-0',
        displayName: 'ACME Terminology (7.1.0)',
        sourceType: 'package',
        sourceName: 'ACME Terminology',
        sourceLabel: 'acme.terminology@7.1.0',
        systemUri: 'https://example.org/CodeSystem/acme'
      }
    ];

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => providers,
        search: vi.fn(async (term, providerId) => ({
          items: [{
            code: providerId.endsWith('6-0-2') ? 'OLD' : 'NEW',
            display: providerId.endsWith('6-0-2') ? 'Legacy concept' : 'Current concept',
            system: 'https://example.org/CodeSystem/acme',
            version: providerId.endsWith('6-0-2') ? '2024.1' : '2025.1'
          }]
        }))
      }
    });

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      text: 'Parallel package version codings',
      codings: [{
        providerId: 'pkg-acme-terminology-6-0-2',
        searchTerm: 'Legacy',
        resultLabel: 'Legacy concept'
      }]
    });
    await createAnnotation(annotationView.container, {
      codings: [{
        providerId: 'pkg-acme-terminology-7-1-0',
        searchTerm: 'Current',
        resultLabel: 'Current concept'
      }]
    });

    const xml = await serializeXml(context.moddle, context.definitions);

    expect(xml).toContain('<mt:coding system="https://example.org/CodeSystem/acme" version="2024.1" code="OLD" display="Legacy concept"');
    expect(xml).toContain('<mt:coding system="https://example.org/CodeSystem/acme" version="2025.1" code="NEW" display="Current concept"');
    expect(xml).not.toContain('version="6.0.2"');
    expect(xml).not.toContain('version="7.1.0"');
  });

  it('persists the SNOMED release version in XML', async () => {
    const context = await createTestContext({
      id: 'Task_SnomedVersion',
      type: 'bpmn:Task',
      name: 'SNOMED Version Task'
    });

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => PROVIDERS,
        search: vi.fn(async () => ({
          items: [{
            code: '233604007',
            display: 'Pneumonia',
            system: 'http://snomed.info/sct',
            version: '20240901'
          }]
        })),
        on: vi.fn(),
        off: vi.fn()
      }
    });

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      text: 'SNOMED coding',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'pneumonia',
          resultLabel: 'Pneumonia'
        }
      ]
    });

    const xml = await serializeXml(context.moddle, context.definitions);

    expect(xml).toContain('<mt:coding system="http://snomed.info/sct" version="20240901" code="233604007" display="Pneumonia"');
  });

  it('uses the selected provider version when a search result omits one', async () => {
    const context = await createTestContext({
      id: 'Task_ProviderVersionFallback',
      type: 'bpmn:Task',
      name: 'Provider Version Fallback Task'
    });
    const provider = {
      ...PROVIDERS[0],
      version: '2024-09'
    };

    setServices(context, {
      terminologyRegistry: {
        listProviders: () => [provider],
        search: vi.fn(async () => ({
          items: [{
            code: '254292007',
            display: 'Tumor staging (tumor staging)',
            system: 'http://snomed.info/sct'
          }]
        }))
      }
    });

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      text: 'Provider version fallback',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'Tumor staging',
          resultLabel: 'Tumor staging (tumor staging)'
        }
      ]
    });

    const xml = await serializeXml(context.moddle, context.definitions);

    expect(xml).toContain('<mt:coding system="http://snomed.info/sct" version="2024-09" code="254292007" display="Tumor staging (tumor staging)"');
  });

  it('stores hits of a mixed value set with their own code system and version', async () => {
    const context = await createTestContext({
      id: 'Task_MixedValueSet',
      type: 'bpmn:Task',
      name: 'Mixed Value Set Task'
    });
    const terminologyRegistry = new TerminologyRegistry();
    terminologyRegistry.register(new FhirProvider({
      id: 'mixed',
      displayName: 'Mixed value set',
      systemUri: 'http://snomed.info/sct',
      valueSetUri: 'https://example.org/fhir/ValueSet/mixed',
      baseUrl: 'https://terminology.example.test/fhir',
      version: '2026',
      fetchFn: vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          resourceType: 'ValueSet',
          expansion: {
            contains: [
              { system: 'http://snomed.info/sct', code: '100001', display: 'Synthetic finding' },
              { system: 'http://loinc.org', code: '12345-6', display: 'Synthetic observation' }
            ]
          }
        })
      }))
    }));
    // Another provider knows a release of the foreign code system.
    terminologyRegistry.register(new StaticProvider('loinc', 'LOINC', 'http://loinc.org', [], '2.83'));
    setServices(context, { terminologyRegistry });

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      text: 'Synthetic mixed codings',
      codings: [
        { providerId: 'mixed', searchTerm: 'Synthetic', resultLabel: 'Synthetic finding' },
        { providerId: 'mixed', searchTerm: 'Synthetic', resultLabel: 'Synthetic observation' }
      ]
    });

    const xml = await serializeXml(context.moddle, context.definitions);

    expect(xml).toContain('<mt:coding system="http://snomed.info/sct" version="2026" code="100001" display="Synthetic finding"');
    expect(xml).toContain('<mt:coding system="http://loinc.org" code="12345-6" display="Synthetic observation"');
    expect(annotationView.container.querySelector('.coding-version-warning')).toBeNull();
  });

  it('blocks duplicate terminology codes with the same system', async () => {
    const context = await createTestContext({
      id: 'Task_DuplicateCode',
      type: 'bpmn:Task',
      name: 'Duplicate Code Task'
    });

    setServices(context);

    const view = render(h(AnnotationListEntry, { element: context.element }));

    await createAnnotation(view.container, {
      text: 'First annotation',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'Tumor staging',
          resultLabel: 'Tumor staging (tumor staging)'
        }
      ]
    });

    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.input(getControlByLabel(view.container, 'Free text'), {
      target: { value: 'Second annotation' }
    });
    fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
      target: { value: 'snomed-ct' }
    });

    const searchInput = getControlByLabel(view.container, 'Search');
    fireEvent.focus(searchInput);
    fireEvent.input(searchInput, {
      target: { value: 'Tumor staging' }
    });

    const suggestion = await waitFor(() => {
      const match = Array.from(view.container.querySelectorAll('.search-suggestion'))
        .find((node) => node.querySelector('.search-suggestion__label')?.textContent === 'Tumor staging (tumor staging)');

      expect(match).toBeTruthy();
      return match;
    });

    fireEvent.mouseDown(suggestion);
    fireEvent.click(screen.getByText('Save annotation'));

    expect(screen.getByText('A terminology code with the same system and code is already used on this element.')).toBeTruthy();

    const xml = await serializeXml(context.moddle, context.definitions);
    expect((xml.match(/<mt:annotation\b/g) || [])).toHaveLength(1);

    fireEvent.click(screen.getByTitle('Remove coding'));
    await waitFor(() => expect(getFindings()).toEqual([]));
  });

  it('marks the ID field and shows its error below the field', async () => {
    const context = await createTestContext({
      id: 'Task_InvalidAnn',
      type: 'bpmn:Task',
      name: 'Configured Task'
    });

    setServices(context);

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.input(getControlByLabel(view.container, 'ID'), {
      target: { value: 'invalid id' }
    });
    fireEvent.input(getControlByLabel(view.container, 'Free text'), {
      target: { value: 'Thorax report' }
    });
    fireEvent.click(screen.getByText('Save annotation'));

    expect(screen.getByRole('alert').textContent)
      .toBe('ID may only contain letters, numbers, dots, underscores, and hyphens.');
    expect(getControlByLabel(view.container, 'ID').closest('.bio-properties-panel-entry').className).toContain('has-error');
    await waitFor(() => expect(getFindings()).toEqual([
      [
        'ID may only contain letters, numbers, dots, underscores, and hyphens.',
        [ 'annotation-id', 'medical-terminology' ]
      ]
    ]));

    fireEvent.input(getControlByLabel(view.container, 'ID'), {
      target: { value: 'valid-id' }
    });

    await waitFor(() => expect(getFindings()).toEqual([]));
  });

  it('clears the missing-content error when free text is entered', async () => {
    const context = await createTestContext({
      id: 'Task_FormErrorReset',
      type: 'bpmn:Task',
      name: 'Form Error Reset Task'
    });

    setServices(context);

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.click(screen.getByText('Save annotation'));

    expect(screen.getByText('Please provide free text or at least one coding before saving.')).toBeTruthy();
    await waitFor(() => expect(getFindings()).toEqual([
      [
        'Please provide free text or at least one coding before saving.',
        [ 'annotation-form', 'medical-terminology' ]
      ]
    ]));

    fireEvent.input(getControlByLabel(view.container, 'Free text'), {
      target: { value: 'Obviously synthetic annotation' }
    });

    expect(screen.queryByText('Please provide free text or at least one coding before saving.')).toBeNull();
  });

  it('does not save free text of forbidden characters only', async () => {
    const context = await createTestContext({
      id: 'Task_ForbiddenCharacters',
      type: 'bpmn:Task',
      name: 'Forbidden Characters Task'
    });

    setServices(context);

    const view = render(h(AnnotationListEntry, { element: context.element }));
    fireEvent.click(screen.getByText('+ Add annotation'));
    fireEvent.input(getControlByLabel(view.container, 'Free text'), { target: { value: '\u0001 \u001F' } });
    fireEvent.click(screen.getByText('Save annotation'));

    expect(screen.getByText('Please provide free text or at least one coding before saving.')).toBeTruthy();
    expect(context.element.businessObject.extensionElements).toBeUndefined();
  });

  it('recreates the chemotherapy task without adding unsupported target data', async () => {
    const context = await createTestContext({
      id: 'Task_Chemo',
      type: 'bpmn:Task',
      name: 'Systemic Chemotherapy'
    });

    setServices(context);

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));
    await createAnnotation(annotationView.container, {
      text: 'Doublet chemotherapy for inoperable lung cancer Stage III-IV',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'Chemotherapy',
          resultLabel: 'Chemotherapy (procedure)'
        }
      ]
    });

    // One concept per annotation: the drug gets an annotation of its own.
    await createAnnotation(annotationView.container, {
      text: 'Cisplatin as active substance of the doublet chemotherapy',
      codings: [
        {
          providerId: 'atc',
          searchTerm: 'Cisplatin',
          resultLabel: 'Cisplatin'
        }
      ]
    });

    const xml = await serializeXml(context.moddle, context.definitions);
    maybePrintXml('Task_Chemo', xml);

    expect(xml).toContain('id="Task_Chemo"');
    expect(xml).toContain('<mt:annotation id="mt-ann-1" text="Doublet chemotherapy for inoperable lung cancer Stage III-IV">');
    expect(xml).toContain('<mt:coding system="http://snomed.info/sct" code="367336001" display="Chemotherapy (procedure)"');
    expect(xml).toContain('<mt:annotation id="mt-ann-2" text="Cisplatin as active substance of the doublet chemotherapy">');
    expect(xml).toContain('<mt:coding system="http://fhir.de/CodeSystem/bfarm/atc" version="2026" code="L01XA01" display="Cisplatin"');
    expect(xml).toMatch(/<mt:annotation id="mt-ann-1" [^>]*>\s*<mt:coding [^>]*code="367336001"[^>]*\/>\s*<\/mt:annotation>/);
    expect(xml).toMatch(/<mt:annotation id="mt-ann-2" [^>]*>\s*<mt:coding [^>]*code="L01XA01"[^>]*\/>\s*<\/mt:annotation>/);
  });

  it('recreates the discharge letter data object annotations via the UI', async () => {
    const context = await createTestContext({
      id: 'DataObj_DischargeLetter',
      type: 'bpmn:DataObjectReference',
      name: 'Discharge Letter'
    });

    setServices(context);

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));

    await createAnnotation(annotationView.container, {
      text: 'Medical discharge report upon completion of follow-up',
      codings: [
        {
          providerId: 'loinc',
          searchTerm: 'Discharge',
          resultLabel: 'Discharge summary'
        },
        {
          providerId: 'kdl',
          searchTerm: 'Medical discharge',
          resultLabel: 'Medical discharge report'
        }
      ]
    });

    await createAnnotation(annotationView.container, {
      codings: [
        {
          providerId: 'ihe-xds-class',
          searchTerm: 'Physician',
          resultLabel: 'Physician letters'
        }
      ]
    });

    const xml = await serializeXml(context.moddle, context.definitions);
    maybePrintXml('DataObj_DischargeLetter', xml);

    expect(xml).toContain('id="DataObj_DischargeLetter"');
    expect(xml).toContain('<mt:annotation id="mt-ann-1" text="Medical discharge report upon completion of follow-up">');
    expect(xml).toContain('<mt:coding system="http://loinc.org" code="18842-5" display="Discharge summary"');
    expect(xml).toContain('<mt:coding system="http://dvmd.de/fhir/CodeSystem/kdl" version="2024" code="AD010101" display="Medical discharge report"');
    expect(xml).toContain('<mt:annotation id="mt-ann-2">');
    expect(xml).toContain('<mt:coding system="http://ihe-d.de/CodeSystems/IHEXDSclassCode" version="2021-06-25T13:44:47" code="BRI" display="Physician letters"');
  });

  it('recreates the MRI data object annotations via the UI', async () => {
    const context = await createTestContext({
      id: 'DataObj_MRI',
      type: 'bpmn:DataObjectReference',
      name: 'MRI Scan Report'
    });

    setServices(context);

    const annotationView = render(h(AnnotationListEntry, { element: context.element }));

    await createAnnotation(annotationView.container, {
      text: 'MRI scan report of the thorax as input document for TNM staging',
      codings: [
        {
          providerId: 'loinc',
          searchTerm: 'Diagnostic imaging',
          resultLabel: 'Diagnostic imaging study'
        },
        {
          providerId: 'ihe-xds-type',
          searchTerm: 'Diagnostic imaging',
          resultLabel: 'Diagnostic imaging results'
        }
      ]
    });

    await createAnnotation(annotationView.container, {
      codings: [
        {
          providerId: 'ihe-xds-class',
          searchTerm: 'Clinical reports',
          resultLabel: 'Clinical reports'
        }
      ]
    });

    const xml = await serializeXml(context.moddle, context.definitions);
    maybePrintXml('DataObj_MRI', xml);

    expect(xml).toContain('id="DataObj_MRI"');
    expect(xml).toContain('<mt:annotation id="mt-ann-1" text="MRI scan report of the thorax as input document for TNM staging">');
    expect(xml).toContain('<mt:coding system="http://loinc.org" code="18748-4" display="Diagnostic imaging study"');
    expect(xml).toContain('<mt:coding system="http://ihe-d.de/CodeSystems/IHEXDStypeCode" version="2020-02-07T07:55:58" code="ERGE" display="Diagnostic imaging results"');
    expect(xml).toContain('<mt:coding system="http://ihe-d.de/CodeSystems/IHEXDSclassCode" version="2021-06-25T13:44:47" code="BEF" display="Clinical reports"');
  });

  it('recreates the terminology-only reference cross section via the UI', async () => {
    const context = await createProcessContext([
      { id: 'DataObj_MRI', type: 'bpmn:DataObjectReference', name: 'MRI Scan Report' },
      { id: 'Task_Staging', type: 'bpmn:Task', name: 'Perform TNM Staging' },
      { id: 'Gateway_Split', type: 'bpmn:ExclusiveGateway', name: 'Tumor Stage?' },
      { id: 'Task_Surgery', type: 'bpmn:Task', name: 'Surgical Resection' },
      { id: 'Task_Chemo', type: 'bpmn:Task', name: 'Systemic Chemotherapy' },
      { id: 'DataObj_DischargeLetter', type: 'bpmn:DataObjectReference', name: 'Discharge Letter' },
      { id: 'Task_Followup', type: 'bpmn:Task', name: 'Follow-up Assessment' }
    ]);

    setServices(context);

    await addAnnotationToElement(context, 'DataObj_MRI', {
      text: 'MRI scan report of the thorax as input document for TNM staging',
      codings: [
        {
          providerId: 'loinc',
          searchTerm: 'Diagnostic imaging',
          resultLabel: 'Diagnostic imaging study'
        },
        {
          providerId: 'ihe-xds-type',
          searchTerm: 'Diagnostic imaging',
          resultLabel: 'Diagnostic imaging results'
        }
      ]
    });
    await addAnnotationToElement(context, 'DataObj_MRI', {
      codings: [
        {
          providerId: 'ihe-xds-class',
          searchTerm: 'Clinical reports',
          resultLabel: 'Clinical reports'
        }
      ]
    });

    await addAnnotationToElement(context, 'Task_Staging', {
      text: 'Clinical TNM staging to determine tumor stage',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'Tumor staging',
          resultLabel: 'Tumor staging (tumor staging)'
        },
        {
          providerId: 'loinc',
          searchTerm: 'Stage group',
          resultLabel: 'Stage group.clinical Cancer'
        }
      ]
    });

    await addAnnotationToElement(context, 'Gateway_Split', {
      text: 'Treatment decision based on TNM stage: Stage I-II (operable) vs. Stage III-IV (inoperable)',
      codings: []
    });

    await addAnnotationToElement(context, 'Task_Surgery', {
      
      text: 'Lobectomy or pneumonectomy for operable lung cancer Stage I-II',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'Partial lobectomy',
          resultLabel: 'Partial lobectomy of lung (procedure)'
        },
        {
          providerId: 'ops',
          searchTerm: 'lobectomy',
          resultLabel: 'Simple lobectomy and bilobectomy of the lung'
        }
      ]
    });

    await addAnnotationToElement(context, 'Task_Chemo', {
      text: 'Doublet chemotherapy for inoperable lung cancer Stage III-IV',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'Chemotherapy',
          resultLabel: 'Chemotherapy (procedure)'
        }
      ]
    });
    await addAnnotationToElement(context, 'Task_Chemo', {
      text: 'Cisplatin as active substance of the doublet chemotherapy',
      codings: [
        {
          providerId: 'atc',
          searchTerm: 'Cisplatin',
          resultLabel: 'Cisplatin'
        }
      ]
    });

    await addAnnotationToElement(context, 'DataObj_DischargeLetter', {
      text: 'Medical discharge report upon completion of follow-up',
      codings: [
        {
          providerId: 'loinc',
          searchTerm: 'Discharge',
          resultLabel: 'Discharge summary'
        },
        {
          providerId: 'kdl',
          searchTerm: 'Medical discharge',
          resultLabel: 'Medical discharge report'
        }
      ]
    });
    await addAnnotationToElement(context, 'DataObj_DischargeLetter', {
      codings: [
        {
          providerId: 'ihe-xds-class',
          searchTerm: 'Physician',
          resultLabel: 'Physician letters'
        }
      ]
    });

    await addAnnotationToElement(context, 'Task_Followup', {
      text: 'Structured follow-up assessment with imaging surveillance and lab monitoring',
      codings: [
        {
          providerId: 'snomed-ct',
          searchTerm: 'Follow-up encounter',
          resultLabel: 'Follow-up encounter (procedure)'
        },
        {
          providerId: 'loinc',
          searchTerm: 'Plan of care',
          resultLabel: 'Plan of care note'
        }
      ]
    });

    const xml = await serializeXml(context.moddle, context.definitions);
    maybePrintXml('Reference_Cross_Section', xml);

    expect(xml).toContain('id="Gateway_Split"');
    expect(xml).toContain('Treatment decision based on TNM stage: Stage I-II (operable) vs. Stage III-IV (inoperable)');
    expect(xml).toContain('id="Task_Surgery"');
    expect(xml).toContain('<mt:coding system="http://fhir.de/CodeSystem/bfarm/ops" version="2026" code="5-324" display="Simple lobectomy and bilobectomy of the lung"');
    expect(xml).toContain('id="Task_Followup"');
    expect(xml).toContain('<mt:coding system="http://loinc.org" code="18776-5" display="Plan of care note"');
  });

  describe('translation through the host translate service', () => {
    const fill = (template, replacements = {}) => template.replace(/{([^}]+)}/g, (_, key) =>
      replacements[key] ?? `{${key}}`
    );
    const marked = (template, replacements) => `[de] ${fill(template, replacements)}`;

    // Texts that come from the diagram and the terminologies, not from the
    // interface: ids, free text, typed terms, provider names, codes, displays
    // and the two glyphs.
    function isData(text) {
      return [ '×', '⚠', 'Synthetic free text', 'Stage', 'mt-ann-1' ].includes(text)
        || PROVIDERS.some(provider => provider.displayName === text)
        || Object.values(SEARCH_RESULTS).flat().some(concept =>
          concept.code === text || concept.display === text
        );
    }

    function collectVisibleTexts(container) {
      const texts = [];
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);

      while (walker.nextNode()) {
        const text = walker.currentNode.textContent.trim();

        if (text && !walker.currentNode.parentElement.closest('[aria-hidden="true"]')) {
          texts.push(text);
        }
      }

      for (const node of container.querySelectorAll('*')) {
        for (const attribute of [ 'placeholder', 'title', 'aria-label', 'label' ]) {
          if (node.getAttribute(attribute)) {
            texts.push(node.getAttribute(attribute));
          }
        }
      }

      return texts;
    }

    function untranslatedTexts(container) {
      return collectVisibleTexts(container).filter(text => !text.startsWith('[de] ') && !isData(text));
    }

    async function renderMarked(registryOverrides = {}) {
      const context = await createTestContext({ id: 'Task_Translated', type: 'bpmn:Task' });

      setServices(context, {
        translate: marked,
        terminologyRegistry: {
          listProviders: () => [
            { ...PROVIDERS[1], sourceType: 'api', sourceName: 'LOINC' },
            { ...PROVIDERS[4], sourceType: 'package', sourceName: 'KDL' }
          ].map(provider => ({ ...provider, displayName: provider.sourceName })),
          search: vi.fn(async () => ({
            items: [ SEARCH_RESULTS.loinc[0], SEARCH_RESULTS.loinc[1] ],
            total: 42
          })),
          isCodeSystemVersionOutdated: () => true,
          on: vi.fn(),
          off: vi.fn()
        },
        terminologyPropertiesConfig: { serverSearchDebounceMs: 0, serverSearchMinLength: 3 },
        ...registryOverrides
      });

      return render(h(AnnotationListEntry, { element: context.element }));
    }

    function openFormAndSelect(container, providerId) {
      fireEvent.click(container.querySelector('.annotation-add-btn'));
      fireEvent.change(container.querySelector('select'), { target: { value: providerId } });
      return container.querySelector('.search-input-field');
    }

    it('passes every visible text of the list and the form to the host', async () => {
      const { container } = await renderMarked();

      expect(screen.getByText('[de] No annotations yet.')).toBeTruthy();
      expect(untranslatedTexts(container)).toEqual([]);

      fireEvent.click(container.querySelector('.annotation-add-btn'));
      expect(screen.getByText('[de] Coding (optional)')).toBeTruthy();
      expect(container.querySelector('optgroup').getAttribute('label')).toBe('[de] Terminology servers (API)');
      expect(container.querySelector('textarea').getAttribute('placeholder'))
        .toBe('[de] Description in natural language...');
      // Provider options carry terminology names and system URIs, which are data.
      expect(untranslatedTexts(container)).toEqual([ 'LOINC (http://loinc.org)' ]);

      fireEvent.change(container.querySelector('select'), { target: { value: 'loinc' } });
      const searchInput = container.querySelector('.search-input-field');
      expect(searchInput.getAttribute('placeholder')).toBe('[de] Enter term');

      fireEvent.focus(searchInput);
      fireEvent.input(searchInput, { target: { value: 'Stage' } });
      await waitFor(() => expect(screen.getByText('[de] Showing 2 of 42 results')).toBeTruthy());
      expect(screen.getByText(
        '[de] Press Tab or Enter to add an annotation (multiple entries allowed). [de] To submit, press Tab in the empty search field.'
      )).toBeTruthy();
      expect(untranslatedTexts(container)).toEqual([ 'LOINC (http://loinc.org)' ]);

      fireEvent.mouseDown(container.querySelector('.search-suggestion'));
      await waitFor(() => expect(container.querySelector('.selected-coding')).toBeTruthy());
      expect(container.querySelector('.selected-coding__remove').getAttribute('title')).toBe('[de] Remove coding');
      fireEvent.input(container.querySelector('textarea'), { target: { value: 'Synthetic free text' } });
      expect(untranslatedTexts(container)).toEqual([ 'LOINC (http://loinc.org)' ]);

      fireEvent.click(screen.getByText('[de] Save annotation'));
      await waitFor(() => expect(container.querySelector('.annotation-item--saved')).toBeTruthy());
      expect(container.querySelector('.annotation-item__edit').getAttribute('aria-label'))
        .toBe('[de] Edit annotation mt-ann-1');
      expect(container.querySelector('.annotation-item__remove').getAttribute('title')).toBe('[de] Remove');
      expect(untranslatedTexts(container)).toEqual([]);

      fireEvent.click(screen.getByText('[de] Edit'));
      expect(screen.getByText('[de] Edit annotation')).toBeTruthy();
      expect(screen.getByText('[de] Save changes')).toBeTruthy();
      expect(screen.getByText('[de] Cancel')).toBeTruthy();
      expect(untranslatedTexts(container)).toEqual([ 'LOINC (http://loinc.org)' ]);
    });

    it('fills the placeholders of status hints, tooltips and search errors', async () => {
      const search = vi.fn(async () => ({ items: [] }));
      const { container } = await renderMarked();
      serviceState.current.terminologyRegistry.search = search;
      const searchInput = openFormAndSelect(container, 'loinc');

      fireEvent.input(searchInput, { target: { value: 'St' } });
      expect(screen.getByText('[de] Enter at least 3 characters to search LOINC.')).toBeTruthy();

      fireEvent.input(searchInput, { target: { value: 'Stage' } });
      await waitFor(() => expect(screen.getByText('[de] No matching terminology concepts found.')).toBeTruthy());

      search.mockImplementation(async () => {
        throw new TerminologyRequestError('synthetic outage', { kind: 'server', status: 503 });
      });
      fireEvent.input(searchInput, { target: { value: 'Stages' } });
      await waitFor(() => expect(screen.getAllByText(
        '[de] LOINC is currently unavailable (HTTP 503). Please try again later.'
      ).length).toBeGreaterThan(0));

      search.mockImplementation(async () => ({ items: [ { ...SEARCH_RESULTS.loinc[0], version: '2.70' } ] }));
      fireEvent.focus(searchInput);
      fireEvent.input(searchInput, { target: { value: 'Stage' } });
      await waitFor(() => expect(container.querySelector('.search-suggestion')).toBeTruthy());
      fireEvent.mouseDown(container.querySelector('.search-suggestion'));
      await waitFor(() => expect(container.querySelector('.selected-coding .coding-details')).toBeTruthy());
      expect(container.querySelector('.selected-coding .coding-details').getAttribute('title'))
        .toBe('[de] Version unavailable: "LOINC 2.70" is not installed.');
      expect(container.querySelector('.coding-version-warning').getAttribute('aria-label'))
        .toBe('[de] Version unavailable');
    });

    it('shows the English text, placeholders filled, for a key the host does not translate', async () => {
      const german = { '+ Add annotation': '+ Annotation hinzufügen', 'Terminology': '' };
      const { container } = await renderMarked({
        // A lookup without a fallback of its own: undefined for unknown keys.
        translate: (template) => german[template]
      });

      expect(screen.getByText('+ Annotation hinzufügen')).toBeTruthy();
      expect(screen.getByText('No annotations yet.')).toBeTruthy();

      const searchInput = openFormAndSelect(container, 'loinc');
      expect(findLabel(container, 'Terminology')).toBeTruthy();
      fireEvent.input(searchInput, { target: { value: 'St' } });
      expect(screen.getByText('Enter at least 3 characters to search LOINC.')).toBeTruthy();
    });

    it('stays English when the host has no translate service', async () => {
      const { container } = await renderMarked({ translate: undefined });

      expect(screen.getByText('+ Add annotation')).toBeTruthy();
      const searchInput = openFormAndSelect(container, 'loinc');
      fireEvent.input(searchInput, { target: { value: 'St' } });
      expect(screen.getByText('Enter at least 3 characters to search LOINC.')).toBeTruthy();
    });

    it('translates the switches with the same fallback', () => {
      serviceState.current = {
        translate: (template) => ({ 'Show MT badges': 'MT-Badges anzeigen' })[template],
        terminologyBadgeRenderer: { isVisible: () => true, setVisible: vi.fn() },
        terminologyCommentVisibility: { isVisible: () => false, setVisible: vi.fn() }
      };
      render(h(ShowBadgesEntry, { element: {} }));
      render(h(ShowAsCommentEntry, { element: {} }));

      expect(screen.getByText('MT-Badges anzeigen')).toBeTruthy();
      expect(screen.getByText('Show terminology as BPMN comments')).toBeTruthy();
    });
  });

  describe('server search throttling', () => {
    const SERVER_PROVIDERS = [
      { ...PROVIDERS[1], sourceType: 'api', sourceName: 'LOINC', sourceLabel: 'fhir.example.test' },
      { ...PROVIDERS[2], sourceType: 'api', sourceName: 'OPS', sourceLabel: 'fhir.example.test' }
    ];
    const PACKAGE_PROVIDER = {
      ...PROVIDERS[4],
      sourceType: 'package',
      sourceName: 'KDL',
      sourceLabel: 'dvmd.kdl.r4@2026.0.0'
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });

    afterEach(() => {
      cleanup();
      vi.useRealTimers();
    });

    async function openSearch({ providers = SERVER_PROVIDERS, providerId = 'loinc', search, config } = {}) {
      const context = await createTestContext({
        id: 'Task_Throttled',
        type: 'bpmn:Task',
        name: 'Throttled Search Task'
      });
      const registrySearch = search || vi.fn(async (term, id) => ({
        items: (SEARCH_RESULTS[id] || []).filter(concept =>
          concept.display.toLowerCase().includes(term.toLowerCase())
        )
      }));

      setServices(context, {
        terminologyRegistry: {
          listProviders: () => providers,
          search: registrySearch,
          on: vi.fn(),
          off: vi.fn()
        },
        ...(config ? { terminologyPropertiesConfig: config } : {})
      });

      const view = render(h(AnnotationListEntry, { element: context.element }));
      fireEvent.click(screen.getByText('+ Add annotation'));
      fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
        target: { value: providerId }
      });

      const input = getControlByLabel(view.container, 'Search');
      fireEvent.focus(input);

      return {
        context,
        view,
        input,
        search: registrySearch,
        type: value => fireEvent.input(input, { target: { value } })
      };
    }

    async function advance(ms) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    }

    // Settles pending promises without moving the fake clock.
    async function flush() {
      await act(async () => {});
    }

    it('sends only the last term, 300 ms after the last keystroke', async () => {
      const { view, search, type } = await openSearch();

      for (const value of ['s', 'st', 'sta', 'stag', 'stage']) {
        type(value);
        await advance(100);
      }

      expect(search).not.toHaveBeenCalled();
      expect(view.container.textContent).toContain('Search (searching...)');

      await advance(199);
      expect(search).not.toHaveBeenCalled();

      await advance(1);
      expect(search).toHaveBeenCalledTimes(1);
      expect(search).toHaveBeenCalledWith('stage', 'loinc', expect.objectContaining({
        limit: 15,
        offset: 0,
        signal: expect.any(AbortSignal)
      }));
      expect(view.container.querySelector('.search-suggestion__label')?.textContent)
        .toBe('Stage group.clinical Cancer');
    });

    it('asks for three characters before a server is queried', async () => {
      const { view, search, type } = await openSearch();

      type('st');
      await advance(1000);

      expect(search).not.toHaveBeenCalled();
      expect(screen.getByText('Enter at least 3 characters to search LOINC.')).toBeTruthy();
      expect(screen.queryByText('No matching terminology concepts found.')).toBeNull();
      expect(view.container.textContent).not.toContain('(searching...)');

      type('sta');
      expect(screen.queryByText('Enter at least 3 characters to search LOINC.')).toBeNull();
      await advance(300);

      expect(search).toHaveBeenCalledTimes(1);
      expect(search).toHaveBeenCalledWith('sta', 'loinc', expect.anything());
    });

    it('counts the trimmed term towards the minimum length', async () => {
      const { search, type } = await openSearch();

      type('  st  ');
      await advance(1000);

      expect(search).not.toHaveBeenCalled();
      expect(screen.getByText('Enter at least 3 characters to search LOINC.')).toBeTruthy();
    });

    it('searches bundled package and other local providers at once from one character', async () => {
      for (const provider of [PACKAGE_PROVIDER, { ...PROVIDERS[4] }]) {
        const { search, type } = await openSearch({ providers: [provider], providerId: 'kdl' });

        type('M');
        await flush();

        expect(search).toHaveBeenCalledTimes(1);
        expect(search).toHaveBeenCalledWith('M', 'kdl', expect.anything());
        expect(screen.queryByText(/Enter at least/)).toBeNull();
        cleanup();
      }
    });

    it('aborts the running search on the next keystroke and ignores its late result', async () => {
      const pending = [];
      const errorListener = vi.fn();
      const search = vi.fn((term, id, options) => new Promise(resolve => {
        pending.push({ term, options, resolve });
      }));
      const { context, view, type } = await openSearch({ search });
      context.eventBus.on('medicalTerminology.error', errorListener);

      type('stage');
      await advance(300);
      expect(pending).toHaveLength(1);

      type('stage group');
      expect(pending[0].options.signal.aborted).toBe(true);

      await advance(300);
      expect(pending).toHaveLength(2);
      expect(pending[1].term).toBe('stage group');

      await act(async () => {
        pending[0].resolve({ items: [{ ...SEARCH_RESULTS.loinc[1] }] });
      });
      expect(view.container.querySelector('.search-suggestion')).toBeNull();

      await act(async () => {
        pending[1].resolve({ items: [{ ...SEARCH_RESULTS.loinc[0] }] });
      });
      expect(Array.from(view.container.querySelectorAll('.search-suggestion__label'))
        .map(node => node.textContent)).toEqual(['Stage group.clinical Cancer']);
      expect(errorListener).not.toHaveBeenCalled();
    });

    it('drops the previous results while the next search waits, so Enter adds none of them', async () => {
      const { view, input, type } = await openSearch();

      type('stage');
      await advance(300);
      expect(view.container.querySelectorAll('.search-suggestion')).toHaveLength(1);

      type('stage x');
      expect(view.container.querySelectorAll('.search-suggestion')).toHaveLength(0);
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(view.container.querySelectorAll('.selected-coding')).toHaveLength(0);
    });

    it('searches an accepted suggestion at once', async () => {
      const { search, input, type } = await openSearch();

      type('stage');
      await advance(300);
      expect(search).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(input, { key: 'ArrowRight' });
      await flush();

      expect(search).toHaveBeenCalledTimes(2);
      expect(search).toHaveBeenLastCalledWith('Stage group.clinical Cancer', 'loinc', expect.anything());
    });

    describe('keyboard selection', () => {
      const CONCEPTS = ['A', 'B', 'C'].map(code => ({
        system: 'https://example.invalid/CodeSystem/keyboard', code, display: `Synthetic ${code}`
      }));

      async function openResults({ search = vi.fn(async () => ({ items: CONCEPTS })) } = {}) {
        const opened = await openSearch({ search });
        opened.type('synthetic');
        await advance(300);

        return {
          ...opened,
          press: (key, init) => fireEvent.keyDown(opened.input, { key, ...init }),
          active: () => opened.view.container.querySelector('.search-suggestion--active .coding-code')?.textContent,
          selected: () => [...opened.view.container.querySelectorAll('.selected-coding .coding-code')].map(node => node.textContent)
        };
      }

      it('moves through the results without leaving the list and adds the active one with Enter', async () => {
        const { press, active, selected } = await openResults();
        expect(active()).toBe('A');

        const seen = ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown']
          .map(key => { press(key); return active(); });
        expect(seen).toEqual(['B', 'C', 'C', 'B', 'A', 'A', 'B']);

        press('Enter');
        expect(selected()).toEqual(['B']);
      });

      it('adds the first result with Enter right after the search', async () => {
        const { press, selected } = await openResults();

        press('Enter');
        expect(selected()).toEqual(['A']);
      });

      it('adds the active result with Tab, but leaves Shift+Tab to the browser', async () => {
        const { press, active, selected, input } = await openResults();
        press('ArrowDown');

        // `fireEvent` returns true when the default action was not prevented:
        // the browser then moves the focus back.
        expect(press('Tab', { shiftKey: true })).toBe(true);
        expect(selected()).toEqual([]);
        expect(input.value).toBe('synthetic');
        expect(active()).toBe('B');

        expect(press('Tab')).toBe(false);
        expect(selected()).toEqual(['B']);
      });

      it('closes only the result list with Escape and keeps the form', async () => {
        const { press, view, input, selected } = await openResults();

        press('Escape');
        expect(view.container.querySelectorAll('.search-suggestion')).toHaveLength(0);
        expect(view.container.contains(input)).toBe(true);
        expect(selected()).toEqual([]);
      });

      it('is a combobox named by its label, collapsed as long as there are no results', async () => {
        const { input } = await openSearch();

        expect(screen.getByRole('combobox', { name: 'Search' })).toBe(input);
        expect(input.getAttribute('aria-autocomplete')).toBe('list');
        expect(input.getAttribute('aria-expanded')).toBe('false');
        expect(input.hasAttribute('aria-controls')).toBe(false);
        expect(input.hasAttribute('aria-activedescendant')).toBe(false);
        expect(screen.queryByRole('listbox')).toBeNull();
      });

      it('names the list and the active result to assistive technology', async () => {
        const { press, input } = await openResults();
        const list = screen.getByRole('listbox', { name: 'Search' });
        const options = within(list).getAllByRole('option');
        const announced = () => options.findIndex(option => option.id === input.getAttribute('aria-activedescendant'));
        const marked = () => options.map(option => option.getAttribute('aria-selected'));

        expect(input.getAttribute('aria-expanded')).toBe('true');
        expect(input.getAttribute('aria-controls')).toBe(list.id);
        expect(options.map(option => option.parentElement)).toEqual([list, list, list]);
        expect(options.map(option => option.textContent)).toEqual([
          expect.stringContaining('Synthetic A'),
          expect.stringContaining('Synthetic B'),
          expect.stringContaining('Synthetic C')
        ]);
        expect(new Set(options.map(option => option.id)).size).toBe(3);

        expect(announced()).toBe(0);
        expect(marked()).toEqual(['true', 'false', 'false']);
        press('ArrowDown');
        expect(announced()).toBe(1);
        expect(marked()).toEqual(['false', 'true', 'false']);
      });

      it('collapses with Escape and opens again with an arrow key, on the same result', async () => {
        for (const key of ['ArrowDown', 'ArrowUp']) {
          const { press, input, active } = await openResults();
          press('ArrowDown');
          press('Escape');

          expect(input.getAttribute('aria-expanded')).toBe('false');
          expect(input.hasAttribute('aria-controls')).toBe(false);
          expect(input.hasAttribute('aria-activedescendant')).toBe(false);

          press(key);
          expect(input.getAttribute('aria-expanded')).toBe('true');
          expect(active()).toBe('B');
          cleanup();
        }
      });

      it.each([
        ['at the start', 0, 0],
        ['within the text', 4, 4],
        ['at the end of a selection', 0, 9]
      ])('leaves the right arrow to the text field when the cursor is %s', async (_label, start, end) => {
        const { press, input, search, active } = await openResults();
        input.setSelectionRange(start, end);

        // `fireEvent` returns false when the default action was prevented.
        expect(press('ArrowRight')).toBe(true);
        await flush();
        expect(input.value).toBe('synthetic');
        expect(search).toHaveBeenCalledTimes(1);
        expect(active()).toBe('A');
      });

      it.each(['shiftKey', 'altKey', 'ctrlKey', 'metaKey'])(
        'leaves the right arrow with %s to the text field, at the end of the text too',
        async modifier => {
          const { press, input, search, active } = await openResults();
          input.setSelectionRange(9, 9);

          expect(press('ArrowRight', { [modifier]: true })).toBe(true);
          await flush();
          expect(input.value).toBe('synthetic');
          expect(search).toHaveBeenCalledTimes(1);
          expect(active()).toBe('A');
        }
      );

      it('accepts the active result with the right arrow at the end of the text', async () => {
        const { press, input, search } = await openResults();
        input.setSelectionRange(9, 9);
        press('ArrowDown');

        expect(press('ArrowRight')).toBe(false);
        await flush();
        expect(input.value).toBe('Synthetic B');
        expect(search).toHaveBeenLastCalledWith('Synthetic B', 'loinc', expect.anything());
      });

      it.each([
        ['the middle button', { button: 1 }],
        ['the right button', { button: 2 }],
        ['Ctrl, which opens the context menu on macOS', { button: 0, ctrlKey: true }]
      ])('adds nothing when a result is clicked with %s', async (_label, init) => {
        const { selected, input } = await openResults();
        const result = within(screen.getByRole('listbox')).getAllByRole('option')[1];
        const click = eventInit => fireEvent.mouseDown(result, eventInit);

        // `false`: the default action was prevented, so the focus stays in the
        // search field and the list stays open.
        expect(click(init)).toBe(false);
        expect(selected()).toEqual([]);
        expect(input.value).toBe('synthetic');

        click({ button: 0 });
        expect(selected()).toEqual(['B']);
      });

      it('hides the results shortly after the field loses focus, but not when focus returns', async () => {
        const { view, input } = await openResults();
        const shown = () => view.container.querySelectorAll('.search-suggestion').length;

        fireEvent.blur(input);
        fireEvent.focus(input);
        await advance(200);
        expect(shown()).toBe(3);

        fireEvent.blur(input);
        await advance(200);
        expect(shown()).toBe(0);
      });

      describe('while the list is not shown', () => {
        // `press` returns false when the panel prevented the default action, so
        // `true` for Tab means that the browser moves the focus on.
        const expectKeysToAddNothing = ({ press, input, selected }) => {
          const term = input.value;

          expect(screen.queryByRole('listbox')).toBeNull();
          for (const [key, init] of [['Enter'], ['Tab'], ['Tab', { shiftKey: true }]]) {
            expect(press(key, init)).toBe(true);
            expect(selected()).toEqual([]);
          }
          expect(input.value).toBe(term);
          expect(screen.queryByRole('listbox')).toBeNull();
        };

        it('adds nothing after Escape, until an arrow key opens the list again', async () => {
          for (const [arrow, accept] of [['ArrowDown', 'Enter'], ['ArrowUp', 'Tab']]) {
            const opened = await openResults();
            opened.press('ArrowDown');
            opened.press('Escape');
            expectKeysToAddNothing(opened);

            opened.press(arrow);
            expect(opened.active()).toBe('B');
            expect(opened.press(accept)).toBe(false);
            expect(opened.selected()).toEqual(['B']);
            cleanup();
          }
        });

        it('adds nothing while a search runs, nor when its results arrive after Escape', async () => {
          const { pending, search } = createPendingSearch();
          const opened = await openResults({ search });
          expect(pending).toHaveLength(1);
          expectKeysToAddNothing(opened);

          opened.press('Escape');
          await act(async () => pending[0].resolve({ items: CONCEPTS }));
          expectKeysToAddNothing(opened);

          opened.press('ArrowDown');
          opened.press('Enter');
          expect(opened.selected()).toEqual(['A']);
        });

        it.each([
          ['without results', async () => ({ items: [] }), 'No matching terminology concepts found.'],
          ['after an error', async () => { throw new TerminologyRequestError('timeout', { kind: 'timeout' }); },
            'LOINC did not respond in time. Please try again.']
        ])('adds nothing %s, although the search before had some', async (_label, answer, message) => {
          const search = vi.fn(answer).mockImplementationOnce(async () => ({ items: CONCEPTS }));
          const opened = await openResults({ search });
          expect(opened.active()).toBe('A');

          opened.type('synthetic x');
          await advance(300);
          expect(opened.view.container.textContent).toContain(message);
          expectKeysToAddNothing(opened);
        });

        it('adds nothing after the field was left, and the active result after it was entered again', async () => {
          const opened = await openResults();
          opened.press('ArrowDown');
          opened.press('Escape');
          fireEvent.blur(opened.input);
          await advance(200);
          expectKeysToAddNothing(opened);

          fireEvent.focus(opened.input);
          expect(opened.active()).toBe('B');
          opened.press('Enter');
          expect(opened.selected()).toEqual(['B']);
        });

        it.each([
          ['after Escape', async ({ press }) => { press('Escape'); }],
          ['after the field was left', async ({ input }) => { fireEvent.blur(input); await advance(200); }]
        ])('shows no completion and leaves the right arrow to the text field %s', async (_label, close) => {
          const opened = await openResults();
          const { press, input, search, view } = opened;
          const completion = () => view.container.querySelector('.search-input-ghost__completion').textContent;
          opened.press('ArrowDown');
          expect(completion()).toBe(' B');

          await close(opened);
          expect(completion()).toBe('');

          // At the end of the text, where the key accepts a result that is shown.
          input.setSelectionRange(9, 9);
          expect(press('ArrowRight')).toBe(true);
          await flush();
          expect(input.value).toBe('synthetic');
          expect(search).toHaveBeenCalledTimes(1);
          expect(screen.queryByRole('listbox')).toBeNull();

          press('ArrowDown');
          expect(completion()).toBe(' B');
          expect(press('ArrowRight')).toBe(false);
          await flush();
          expect(input.value).toBe('Synthetic B');
        });

        it('adds nothing when the key follows at once, before the browser has painted', async () => {
          const opened = await openResults();
          // Without `act`: Preact has rendered, but runs effects after the
          // next frame, as in the browser.
          const send = async event => {
            opened.input.dispatchEvent(event);
            await Promise.resolve();
          };
          const createKey = key => new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });

          await send(createKey('Escape'));
          expect(screen.queryByRole('listbox')).toBeNull();
          await send(createKey('Enter'));
          await flush();
          expect(opened.selected()).toEqual([]);

          opened.press('ArrowDown');
          expect(opened.active()).toBe('A');
          opened.input.value = 'synthetic x';
          await send(new Event('input', { bubbles: true }));
          expect(screen.queryByRole('listbox')).toBeNull();
          await send(createKey('Enter'));
          await flush();
          expect(opened.selected()).toEqual([]);
        });
      });
    });

    it('cancels a scheduled search when the terminology changes or the panel closes', async () => {
      const { view, search, type } = await openSearch();

      type('stage');
      fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
        target: { value: 'ops' }
      });
      await advance(1000);
      expect(search).not.toHaveBeenCalled();

      type('lobectomy');
      view.unmount();
      await advance(1000);
      expect(search).not.toHaveBeenCalled();
    });

    it('takes the delay and the minimum length from the panel configuration', async () => {
      const { search, type } = await openSearch({
        config: { serverSearchDebounceMs: 0, serverSearchMinLength: 1 }
      });

      type('s');
      await flush();

      expect(search).toHaveBeenCalledTimes(1);
      expect(search).toHaveBeenCalledWith('s', 'loinc', expect.anything());
    });

    it('waits for a configured longer delay and minimum length', async () => {
      const { search, type } = await openSearch({
        config: { serverSearchDebounceMs: 800, serverSearchMinLength: 5 }
      });

      type('stag');
      await advance(1000);
      expect(search).not.toHaveBeenCalled();
      expect(screen.getByText('Enter at least 5 characters to search LOINC.')).toBeTruthy();

      type('stage');
      await advance(799);
      expect(search).not.toHaveBeenCalled();
      await advance(1);
      expect(search).toHaveBeenCalledTimes(1);
    });

    it('throttles a provider that falls back to a server (remoteSearch) and keeps its label', async () => {
      // An offline package with FHIR fallback reports no sourceType, only
      // remoteSearch.
      const fallbackProvider = { ...PROVIDERS[4], remoteSearch: true };
      const { view, search, type } = await openSearch({ providers: [fallbackProvider], providerId: 'kdl' });

      expect(Array.from(getControlByLabel(view.container, 'Terminology').options)
        .map(option => option.textContent)).toContain('KDL');

      type('M');
      await advance(1000);
      expect(search).not.toHaveBeenCalled();
      expect(screen.getByText('Enter at least 3 characters to search KDL.')).toBeTruthy();

      type('Med');
      await advance(299);
      expect(search).not.toHaveBeenCalled();
      await advance(1);
      expect(search).toHaveBeenCalledTimes(1);
      expect(search).toHaveBeenCalledWith('Med', 'kdl', expect.anything());
    });

    function createPendingSearch() {
      const pending = [];
      const search = vi.fn((term, id, options) => new Promise((resolve, reject) => {
        pending.push({ term, options, resolve, reject });
      }));

      return { pending, search };
    }

    it('sends nothing when the field is cleared before the delay ends', async () => {
      const { search, type } = await openSearch();

      type('stage');
      await advance(100);
      type('');
      await advance(1000);

      expect(search).not.toHaveBeenCalled();
    });

    it('drops shown results when the term shrinks below the minimum length', async () => {
      const { view, input, type } = await openSearch();

      type('stage');
      await advance(300);
      expect(view.container.querySelectorAll('.search-suggestion')).toHaveLength(1);

      type('st');
      expect(view.container.querySelectorAll('.search-suggestion')).toHaveLength(0);
      expect(view.container.textContent).not.toContain('(searching...)');

      fireEvent.keyDown(input, { key: 'Enter' });
      await advance(1000);

      expect(view.container.querySelectorAll('.selected-coding')).toHaveLength(0);
      expect(screen.getByText('Enter at least 3 characters to search LOINC.')).toBeTruthy();
    });

    it('aborts the waiting and the running search when the term shrinks below the minimum length', async () => {
      const { pending, search } = createPendingSearch();
      const { view, type } = await openSearch({ search });

      // A search that still waits for the delay.
      type('stage');
      await advance(100);
      type('st');
      await advance(1000);

      expect(search).not.toHaveBeenCalled();
      expect(view.container.textContent).not.toContain('(searching...)');

      // A search that is already running.
      type('stage');
      await advance(300);
      expect(pending).toHaveLength(1);
      expect(view.container.textContent).toContain('(searching...)');

      type('st');

      expect(pending[0].options.signal.aborted).toBe(true);
      expect(view.container.textContent).not.toContain('(searching...)');
    });

    it('ignores a stale result or cancellation that arrives while the next term still waits', async () => {
      const { pending, search } = createPendingSearch();
      const errorListener = vi.fn();
      const { context, view, type } = await openSearch({ search });
      context.eventBus.on('medicalTerminology.error', errorListener);

      type('stage');
      await advance(300);
      type('stage group');
      await advance(100);
      expect(pending).toHaveLength(1);

      await act(async () => {
        pending[0].resolve({ items: [{ ...SEARCH_RESULTS.loinc[1] }] });
      });

      expect(view.container.querySelector('.search-suggestion')).toBeNull();

      await advance(200);
      expect(pending).toHaveLength(2);
      type('stage group x');
      await advance(100);

      await act(async () => {
        pending[1].reject(new TerminologyRequestError('aborted', { kind: 'aborted' }));
      });

      expect(errorListener).not.toHaveBeenCalled();
      expect(view.container.querySelector('.bio-properties-panel-error')).toBeNull();
      expect(view.container.querySelector('.search-suggestion')).toBeNull();
    });

    it('keeps the minimum length for an accepted suggestion', async () => {
      const search = vi.fn(async () => ({
        items: [{ code: '2744-1', display: 'pH', system: 'http://loinc.org' }]
      }));
      const { input, type } = await openSearch({ search });

      type('stage');
      await advance(300);
      expect(search).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(input, { key: 'ArrowRight' });
      await advance(1000);

      expect(search).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Enter at least 3 characters to search LOINC.')).toBeTruthy();
    });

    it('aborts a search that a throttling fetch still holds back when the panel closes', async () => {
      // A host may move the delay into its own `fetchFn`; then only the
      // abort signal can drop the request.
      const { pending, search } = createPendingSearch();
      const { view, type } = await openSearch({
        search,
        config: { serverSearchDebounceMs: 0, serverSearchMinLength: 3 }
      });

      type('stage');
      await flush();
      expect(pending).toHaveLength(1);
      expect(pending[0].options.signal.aborted).toBe(false);

      view.unmount();

      expect(pending[0].options.signal.aborted).toBe(true);
    });

    it('aborts the running search when the panel closes and reports no error for it', async () => {
      const { pending, search } = createPendingSearch();
      const errorListener = vi.fn();
      const { context, view, type } = await openSearch({ search });
      context.eventBus.on('medicalTerminology.error', errorListener);

      type('stage');
      await advance(300);
      expect(pending).toHaveLength(1);

      view.unmount();
      expect(pending[0].options.signal.aborted).toBe(true);

      await act(async () => {
        pending[0].reject(new TerminologyRequestError('aborted', { kind: 'aborted' }));
      });
      await advance(1000);

      expect(errorListener).not.toHaveBeenCalled();
    });
  });

  describe('a provider unregistered while it is selected', () => {
    function createProvider(id, displayName, sourceType) {
      return {
        id,
        displayName,
        systemUri: `https://example.invalid/${id}`,
        sourceType,
        capabilities: { search: true },
        search: async () => ({ items: [] })
      };
    }

    it.each([
      [ 'the only server provider', [ 'api-a' ], 'api-a' ],
      [ 'one of two server providers', [ 'api-a', 'api-b' ], 'api-a' ],
      [ 'a package provider', [ 'api-a' ], 'package-a' ]
    ])('shows the placeholder again after %s is removed', async (_label, apiIds, selectedId) => {
      const { TerminologyRegistry } = await import('../../src/core/TerminologyRegistry.js');
      const registry = new TerminologyRegistry();

      registry.register(createProvider('package-a', 'Package A', 'package'));
      registry.register(createProvider('package-b', 'Package B', 'package'));
      apiIds.forEach(id => registry.register(createProvider(id, id.toUpperCase(), 'api')));

      const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
      setServices(context, { terminologyRegistry: registry });
      const view = render(h(AnnotationListEntry, { element: context.element }));
      const select = () => getControlByLabel(view.container, 'Terminology');

      fireEvent.click(screen.getByText('+ Add annotation'));
      fireEvent.change(select(), { target: { value: selectedId } });
      await waitFor(() => expect(select().value).toBe(selectedId));
      expect(findLabel(view.container, 'Search')).toBeTruthy();

      await act(async () => {
        registry.unregister(selectedId);
      });

      await waitFor(() => expect(findLabel(view.container, 'Search')).toBeUndefined());
      expect(Array.from(select().options).map(option => option.value)).not.toContain(selectedId);
      expect(select().selectedIndex).toBe(0);
      expect(select().value).toBe('');
    });

    it('leaves no server finding behind when it is removed in the moment its search fails', async () => {
      const { TerminologyRegistry } = await import('../../src/core/TerminologyRegistry.js');
      const registry = new TerminologyRegistry();
      registry.register({
        ...createProvider('api-a', 'API-A'),
        search: async () => {
          // Later than the input event, whose end lets the panel react at once.
          await new Promise(resolve => setTimeout(resolve));
          registry.unregister('api-a');
          throw new TerminologyRequestError('Synthetic failure', {
            kind: 'authorization', status: 401, host: 'tx.example.test'
          });
        }
      });

      const context = await createTestContext({ id: 'Task_Synthetic', type: 'bpmn:Task' });
      setServices(context, { terminologyRegistry: registry });
      const errorListener = vi.fn();
      context.eventBus.on('medicalTerminology.error', errorListener);
      const view = render(h(AnnotationListEntry, { element: context.element }));

      fireEvent.click(screen.getByText('+ Add annotation'));
      fireEvent.change(getControlByLabel(view.container, 'Terminology'), { target: { value: 'api-a' } });
      fireEvent.input(getControlByLabel(view.container, 'Search'), { target: { value: 'synthetic' } });
      await waitFor(() => expect(errorListener).toHaveBeenCalledTimes(1));

      expect(getFindings().filter(([ , entryIds ]) => entryIds === null)).toEqual([]);
    });
  });

  describe('results hidden by the provider (filteredOut)', () => {
    async function searchWith(result) {
      const context = await createTestContext({
        id: 'Task_Filtered',
        type: 'bpmn:Task',
        name: 'Filtered Search Task'
      });
      const search = vi.fn(async () => result);

      setServices(context, {
        terminologyRegistry: {
          listProviders: () => [PROVIDERS[1]],
          search,
          on: vi.fn(),
          off: vi.fn()
        }
      });

      const view = render(h(AnnotationListEntry, { element: context.element }));
      fireEvent.click(screen.getByText('+ Add annotation'));
      fireEvent.change(getControlByLabel(view.container, 'Terminology'), {
        target: { value: 'loinc' }
      });
      const input = getControlByLabel(view.container, 'Search');
      fireEvent.focus(input);
      fireEvent.input(input, { target: { value: 'synthetic' } });

      await waitFor(() => expect(search).toHaveBeenCalledTimes(1));

      return view;
    }

    it('explains a first page whose codes the provider hid instead of reporting no matches', async () => {
      // The server found 1831 matches, but the whole first page held codes
      // that the provider's codePattern hides (for example LOINC Parts).
      await searchWith({ concepts: [], total: 1831, filteredOut: 15 });

      await waitFor(() => expect(screen.getByText(
        'The server found matches, but LOINC hides every code on the first page of results. ' +
        'Add more words to narrow the search.'
      )).toBeTruthy());
      expect(screen.queryByText('No matching terminology concepts found.')).toBeNull();
      expect(screen.queryByText(/Showing .* results/)).toBeNull();
    });

    it('leaves the server total out of the summary when the provider hid part of the page', async () => {
      await searchWith({
        concepts: [{ ...SEARCH_RESULTS.loinc[0] }, { ...SEARCH_RESULTS.loinc[1] }],
        total: 294,
        filteredOut: 13
      });

      await waitFor(() => expect(screen.getByText('Showing 2 results')).toBeTruthy());
      expect(screen.queryByText(/of 294/)).toBeNull();
      expect(screen.queryByText(/hides every code/)).toBeNull();
    });

    it('still reports no matches when nothing was hidden', async () => {
      await searchWith({ concepts: [], total: 0, filteredOut: 0 });

      await waitFor(() => expect(screen.getByText('No matching terminology concepts found.')).toBeTruthy());
      expect(screen.queryByText(/hides every code/)).toBeNull();
    });

    it('leaves the server total out whenever the provider filters, even if this page lost nothing', async () => {
      // The first page held only term codes, but the server's total still
      // counts the Parts and Answers on pages that were never requested.
      await searchWith({
        concepts: [{ ...SEARCH_RESULTS.loinc[0] }, { ...SEARCH_RESULTS.loinc[1] }],
        total: 1831,
        filteredOut: 0
      });

      await waitFor(() => expect(screen.getByText('Showing 2 results')).toBeTruthy());
      expect(screen.queryByText(/of 1831/)).toBeNull();
    });

    it('reports no matches when the page held the whole expansion and the provider hid all of it', async () => {
      // Only Parts and Answers match, and all three fit on the first page:
      // more search words cannot surface a term code.
      await searchWith({ concepts: [], total: 3, filteredOut: 3 });

      await waitFor(() => expect(screen.getByText('No matching terminology concepts found.')).toBeTruthy());
      expect(screen.queryByText(/hides every code/)).toBeNull();
    });

    it('asks for more words when the provider hid the page and reports no total', async () => {
      await searchWith({ concepts: [], filteredOut: 15 });

      await waitFor(() => expect(screen.getByText(/hides every code on the first page/)).toBeTruthy());
      expect(screen.queryByText('No matching terminology concepts found.')).toBeNull();
    });
  });
});

async function createTestContext({ id, type, name }) {
  const context = await createProcessContext([
    { id, type, name }
  ]);

  return {
    ...context,
    element: context.elements[id]
  };
}

async function createProcessContext(elementDefinitions) {
  const { default: descriptor } = await import('../../src/moddle/medical-terminology.json');
  const moddle = new BpmnModdle({ mt: descriptor });
  const process = moddle.create('bpmn:Process', {
    id: 'Process_1',
    isExecutable: false,
    flowElements: []
  });
  const definitions = moddle.create('bpmn:Definitions', {
    id: 'Definitions_1',
    targetNamespace: 'https://example.invalid/bpmn',
    rootElements: [ process ]
  });

  process.$parent = definitions;
  const elements = {};

  for (const definition of elementDefinitions) {
    let businessObject;

    if (definition.type === 'bpmn:DataObjectReference') {
      const dataObject = moddle.create('bpmn:DataObject', {
        id: `${definition.id}_Source`
      });

      businessObject = moddle.create(definition.type, {
        id: definition.id,
        name: definition.name,
        dataObjectRef: dataObject
      });

      dataObject.$parent = process;
      businessObject.$parent = process;
      process.flowElements.push(dataObject, businessObject);
    } else {
      businessObject = moddle.create(definition.type, {
        id: definition.id,
        name: definition.name
      });
      businessObject.$parent = process;
      process.flowElements.push(businessObject);
    }

    elements[definition.id] = { id: definition.id, businessObject };
  }

  const { modeling, eventBus, commandStack } = createAnnotationCommandStack();
  vi.spyOn(modeling, 'updateModdleProperties');

  return {
    definitions,
    elements,
    eventBus,
    commandStack,
    modeling,
    moddle
  };
}

function translate(value, replacements = {}) {
  return value.replace(/{([^}]+)}/g, (_, key) => replacements[key] ?? `{${key}}`);
}

/** Messages of the findings with the entries that show them, `null` for the application. */
function getFindings() {
  return serviceState.current.findings.getAll().map(({ message, report }) => [
    message,
    report?.propertiesPanel.entryIds ?? null
  ]);
}

function setServices(context, overrides = {}) {
  const { diagnostics, eventBus, store } = setupDiagnostics({
    translate: overrides.translate || translate,
    registry: overrides.terminologyRegistry
  });
  serviceState.current = {
    findings: store,
    terminologyDiagnostics: diagnostics,
    diagnosticsEventBus: eventBus,
    moddle: context.moddle,
    modeling: context.modeling,
    eventBus: context.eventBus,
    elementRegistry: {
      forEach(callback) {
        Object.values(context.elements).forEach(callback);
      }
    },
    translate,
    terminologyRegistry: {
      listProviders: () => PROVIDERS,
      search: vi.fn(async (term, providerId) => ({
        items: SEARCH_RESULTS[providerId].filter((concept) =>
          concept.display.toLowerCase().includes(term.toLowerCase())
        )
      }))
    },
    ...overrides
  };
}

async function createAnnotation(container, config) {
  fireEvent.click(screen.getByText('+ Add annotation'));

  if (config.id) {
    fireEvent.input(getControlByLabel(container, 'ID'), {
      target: { value: config.id }
    });
  }


  if (config.text) {
    fireEvent.input(getControlByLabel(container, 'Free text'), {
      target: { value: config.text }
    });
  }

  for (let index = 0; index < config.codings.length; index++) {
    const coding = config.codings[index];

    fireEvent.change(getControlByLabel(container, 'Terminology'), {
      target: { value: coding.providerId }
    });

    const searchInput = getControlByLabel(container, 'Search');

    fireEvent.focus(searchInput);
    fireEvent.input(searchInput, {
      target: { value: coding.searchTerm }
    });

    const suggestion = await waitFor(() => {
      const match = Array.from(container.querySelectorAll('.search-suggestion'))
        .find((node) => node.querySelector('.search-suggestion__label')?.textContent === coding.resultLabel);

      expect(match).toBeTruthy();
      return match;
    });

    fireEvent.mouseDown(suggestion);

    await waitFor(() => {
      expect(container.querySelectorAll('.selected-coding')).toHaveLength(index + 1);
    });
  }

  if (config.codings.length > 0) {
    const finalSearchInput = getControlByLabel(container, 'Search');

    fireEvent.keyDown(finalSearchInput, {
      key: 'Tab'
    });
  } else {
    fireEvent.click(screen.getByText('Save annotation'));
  }

  await waitFor(() => {
    expect(screen.queryByText('+ Add annotation')).toBeTruthy();
  });
}

async function addAnnotationToElement(context, elementId, config) {
  const view = render(h(AnnotationListEntry, { element: context.elements[elementId] }));
  await createAnnotation(view.container, config);
  view.unmount();
}

function findLabel(container, labelText) {
  return Array.from(container.querySelectorAll('label'))
    .find((node) => node.textContent.trim().startsWith(labelText));
}

function getControlByLabel(container, labelText) {
  const label = findLabel(container, labelText);

  if (!label) {
    throw new Error(`Could not find label: ${labelText}`);
  }

  const row = label.closest('.form-row') || label.parentElement;
  const control = row.querySelector('select, textarea, input');

  if (!control) {
    throw new Error(`Could not find control for label: ${labelText}`);
  }

  return control;
}

async function serializeXml(moddle, definitions) {
  const { xml } = await moddle.toXML(definitions, { format: true });
  return xml;
}

function maybePrintXml(label, xml) {
  if (!process.env.PRINT_TERMINOLOGY_UI_XML) {
    return;
  }

  console.log(`\n----- ${label} -----\n${xml}\n`);
}
