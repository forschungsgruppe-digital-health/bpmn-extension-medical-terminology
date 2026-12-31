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

// The panel runs its effects with a delay.
const settle = () => new Promise(resolve => setTimeout(resolve, 100));

/** Wait until `read` returns something, and return it. */
async function waitFor(read, description) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const result = read();
    if (result) {
      return result;
    }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error(`Not in the panel: ${description}`);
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
  await settle();
  modeler.get('selection').select(element);
  await settle();
  return element;
}

const group = () => panel.querySelector('[data-group-id="group-medical-terminology"]');
const dot = () => group().querySelector('.bio-properties-panel-group-header .bio-properties-panel-dot');
const byLabel = (text) => {
  const label = [ ...group().querySelectorAll('label') ].find(label => label.textContent === text);
  return label && group().querySelector(`#${CSS.escape(label.getAttribute('for'))}`);
};
const button = text => [ ...group().querySelectorAll('button') ].find(button => button.textContent.trim() === text);
const savedAnnotations = () => [ ...group().querySelectorAll('.annotation-item--saved') ];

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

describe('annotation form in the real properties panel', () => {
  it('shows the annotation, both switches and the dot of an annotated task', async () => {
    await openModeler();

    await select('Annotated');

    expect(group().querySelector('.bio-properties-panel-group-header-title').textContent)
      .toBe('Medical terminology');
    expect(savedAnnotations()).toHaveLength(1);
    expect(group().querySelector('.annotation-item__text').textContent).toBe('Synthetic note');
    expect(group().querySelector('.annotation-item__coding .coding-code').textContent).toBe('Annotated');
    expect(byLabel('Show MT badges')).toMatchObject({ type: 'checkbox', checked: true });
    expect(byLabel('Show terminology as BPMN comments')).toMatchObject({ type: 'checkbox', checked: false });
    expect(dot()).not.toBeNull();
  });

  it('adds an annotation with free text and a code, and takes it back on undo', async () => {
    await openModeler();

    const task = await select('Plain');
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
    await settle();

    expect(group().querySelector('.annotation-item__text').textContent).toBe('Synthetic free text');
    expect(group().querySelector('.annotation-item__coding .coding-code').textContent).toBe('ADM');
    expect(dot()).not.toBeNull();
    const [ annotation ] = getAnnotations(task.businessObject);
    expect(annotation.text).toBe('Synthetic free text');
    expect(annotation.codings.map(({ code }) => code)).toEqual([ 'ADM' ]);

    modeler.get('commandStack').undo();
    await settle();

    expect(getAnnotations(task.businessObject)).toEqual([]);
    expect(savedAnnotations()).toHaveLength(0);
    expect(dot()).toBeNull();
  });
});
