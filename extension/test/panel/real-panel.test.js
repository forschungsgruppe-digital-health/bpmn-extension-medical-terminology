// @vitest-environment jsdom

// The annotation form in the real properties panel. Nothing of
// bpmn-js-properties-panel or @bpmn-io/properties-panel is replaced here, so
// this file runs in the Vitest project `panel` (extension/vitest.config.js).
import '../helpers/jsdom-canvas-text.js';
import { afterEach, describe, expect, it } from 'vitest';
import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';
import {
  TerminologyModdleDescriptor,
  TerminologyPropertiesPanelModule,
  createDefaultTerminologyModule,
  getAnnotations
} from '../../src/index.js';
import { buildDiagram, installSvgStubs } from '../helpers/diagram.js';

installSvgStubs();

// jsdom has no layout. The panel scrolls to the entry it shows and, in older
// versions, observes its size and visibility.
Element.prototype.scrollIntoView ??= () => {};
for (const name of [ 'IntersectionObserver', 'ResizeObserver' ]) {
  globalThis[name] ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

const DIAGRAM = buildDiagram({
  process: {
    nodes: [
      { id: 'Annotated', bounds: [ 100, 100, 100, 80 ], note: 'Synthetic note' },
      { id: 'Plain', bounds: [ 300, 100, 100, 80 ] }
    ]
  }
});

let modeler;
let panel;

// The panel renders and runs its effects with a delay, and a busy machine
// stretches that delay. So nothing here reads the panel after a fixed wait:
// every state that the panel reaches later is polled for with waitFor.
const WAIT_LIMIT = 5000;
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

/** Wait until `read` returns something, and return it. */
async function waitFor(read, description) {
  const end = Date.now() + WAIT_LIMIT;
  for (;;) {
    const result = read();
    if (result) {
      return result;
    }
    if (Date.now() > end) {
      throw new Error(`Not in the panel: ${description}`);
    }
    await pause(20);
  }
}

/** The modules of the Quick Start in the README. */
async function openModeler() {
  const container = document.createElement('div');
  panel = document.createElement('div');
  document.body.append(container, panel);

  modeler = new BpmnModeler({
    container,
    propertiesPanel: { parent: panel },
    additionalModules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      TerminologyPropertiesPanelModule,
      createDefaultTerminologyModule()
    ],
    moddleExtensions: { mt: TerminologyModdleDescriptor }
  });
  await modeler.importXML(DIAGRAM);
}

async function select(id) {
  const element = modeler.get('elementRegistry').get(id);
  // Let the panel finish its first rendering before the selection changes.
  await pause(100);
  modeler.get('selection').select(element);
  await waitFor(
    // The field "ID" of the group "General" tells which element the panel shows.
    () => group() && panel.querySelector('#bio-properties-panel-id')?.value === id,
    `the group of "${id}"`
  );
  // The form closes itself in an effect that Preact runs up to 100 ms after
  // the rendering, and a click before that is lost. No element shows that the
  // effect ran. A timer that is due later runs later, on a busy machine too.
  await pause(250);
  return element;
}

const group = () => panel.querySelector('[data-group-id="group-medical-terminology"]');
const dot = () => group()?.querySelector('.bio-properties-panel-group-header .bio-properties-panel-dot');
const byLabel = (text) => {
  const label = [ ...group().querySelectorAll('label') ].find(label => label.textContent === text);
  return label && group().querySelector(`#${CSS.escape(label.getAttribute('for'))}`);
};
const button = text => [ ...group().querySelectorAll('button') ].find(button => button.textContent.trim() === text);
const savedAnnotations = () => [ ...(group()?.querySelectorAll('.annotation-item--saved') ?? []) ];

function type(field, value) {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

function choose(field, value) {
  field.value = value;
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

afterEach(() => {
  modeler?.destroy();
  modeler = undefined;
  document.body.innerHTML = '';
});

// Several waits of up to WAIT_LIMIT each can add up on a busy machine.
describe('annotation form in the real properties panel', { timeout: 60_000 }, () => {
  it('shows the annotation, both switches and the dot of an annotated task', async () => {
    await openModeler();

    await select('Annotated');
    await waitFor(() => savedAnnotations().length === 1, 'the saved annotation');
    // The panel sets the dot of the group in a delayed effect.
    await waitFor(dot, 'the dot of the group');

    expect(group().querySelector('.bio-properties-panel-group-header-title').textContent)
      .toBe('Medical terminology');
    expect(savedAnnotations()).toHaveLength(1);
    expect(group().querySelector('.annotation-item__text').textContent).toBe('Synthetic note');
    expect(group().querySelector('.annotation-item__coding .coding-code').textContent).toBe('Annotated');
    expect(byLabel('Show MT badges')).toMatchObject({ type: 'checkbox', checked: true });
    expect(byLabel('Show terminology as BPMN comments')).toMatchObject({ type: 'checkbox', checked: false });
  });

  it('adds an annotation with free text and a code, and takes it back on undo', async () => {
    await openModeler();

    const task = await select('Plain');
    await waitFor(() => button('+ Add annotation'), 'the button "+ Add annotation"');
    expect(savedAnnotations()).toHaveLength(0);
    expect(dot()).toBeNull();

    button('+ Add annotation').click();
    // Both text fields are entries of the panel library.
    const id = await waitFor(() => byLabel('ID'), 'the field "ID"');
    const text = await waitFor(() => byLabel('Free text'), 'the field "Free text"');
    expect(id.tagName).toBe('INPUT');
    expect(text.tagName).toBe('TEXTAREA');
    type(text, 'Synthetic free text');

    choose(group().querySelector('.annotation-form select'), 'ihe-xds-class');
    const search = await waitFor(() => group().querySelector('input[placeholder="Enter term"]'), 'the search field');
    type(search, 'ADM');
    const hit = await waitFor(
      () => [ ...group().querySelectorAll('.search-suggestion') ]
        .find(suggestion => suggestion.querySelector('.coding-code')?.textContent === 'ADM'),
      'the search result ADM'
    );
    hit.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    await waitFor(() => group().querySelector('.selected-coding .coding-code')?.textContent === 'ADM', 'the selected code');

    button('Save annotation').click();
    await waitFor(() => savedAnnotations().length === 1, 'the saved annotation');
    await waitFor(dot, 'the dot of the group');

    expect(group().querySelector('.annotation-item__text').textContent).toBe('Synthetic free text');
    expect(group().querySelector('.annotation-item__coding .coding-code').textContent).toBe('ADM');
    const [ annotation ] = getAnnotations(task.businessObject);
    expect(annotation.text).toBe('Synthetic free text');
    expect(annotation.codings.map(({ code }) => code)).toEqual([ 'ADM' ]);

    modeler.get('commandStack').undo();

    expect(getAnnotations(task.businessObject)).toEqual([]);
    await waitFor(() => savedAnnotations().length === 0 && !dot(), 'the empty group');
  });
});
