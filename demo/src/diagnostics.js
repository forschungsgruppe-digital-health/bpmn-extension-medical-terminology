/**
 * Displays of bpm-plus-diagnostics: findings as markers in the diagram, as
 * messages in the properties panel and as a list below the canvas. The
 * terminology extension reports its findings itself.
 *
 * app.js loads this file only while `DEMO_FEATURES.showDiagnostics` is on. The
 * stylesheets come with it: the one for the panel also adds an icon to the
 * messages of the terminology extension.
 */
import { readDisplays } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule, { BpmPlusDiagnosticsMarkers } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import FindingsListModule, { BpmPlusDiagnosticsFindingsList } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import ImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel/properties-panel.css';

import { GERMAN } from './diagnostics-i18n.js';
import { createTranslate } from './panel-i18n.js';

// The recommended set of the library's integration guide. The banner and the
// toast would also need code of their own here.
export const DIAGNOSTICS_CONFIG = Object.freeze({
  displays: {
    markers: true,
    propertiesPanel: true,
    findingsList: true,
    banner: false,
    toast: false,
    counter: false
  },
  findingsList: { collapsible: true, collapsed: false },

  // The top right corner of a shape holds the MT badge.
  markers: { corner: 'bottom-left' }
});

/**
 * The modules for the modeler, with German texts for the markers and the list.
 *
 * bpmn-js also asks its `translate` service for "Message" and "Error", but
 * means parts of BPMN. The last module therefore keeps a `translate` of its own
 * for the two displays (`__exports__`: only these services are visible outside).
 *
 * @param {() => string} getLanguage
 */
export function createDiagnosticsModules(getLanguage) {
  return [
    CanvasModule,
    FindingsListModule,
    ImportModule,
    PanelAdapterModule,
    {
      __exports__: [ 'bpmPlusDiagnosticsMarkers', 'bpmPlusDiagnosticsFindingsList' ],
      bpmPlusDiagnosticsMarkers: [ 'type', BpmPlusDiagnosticsMarkers ],
      bpmPlusDiagnosticsFindingsList: [ 'type', BpmPlusDiagnosticsFindingsList ],
      translate: [ 'value', createTranslate(GERMAN, getLanguage) ]
    }
  ];
}

/**
 * Show the findings list in `container`. The stylesheet of the page gives the
 * container its height, a lower one while the list is collapsed.
 *
 * Call it again after the language has changed: the list reads its labels only
 * once, so a new one takes the place and the state of the old one.
 *
 * @param {import('bpmn-js/lib/Modeler').default} modeler
 * @param {HTMLElement} container
 * @param {string} language
 */
export function showFindings(modeler, container, language) {
  modeler.get('bpmPlusDiagnosticsMarkers').refresh();

  if (!readDisplays(DIAGNOSTICS_CONFIG).findingsList) {
    return;
  }

  const lists = modeler.get('bpmPlusDiagnosticsFindingsList');
  const [ previous ] = lists.getLists();
  const state = previous && { collapsed: previous.isCollapsed(), filter: previous.getFilter() };
  const applyHeight = ({ collapsed }) => {
    container.classList.toggle('app-findings--collapsed', collapsed);
  };

  previous?.destroy();
  const list = lists.mount(container, { ...state, onToggle: applyHeight });

  applyHeight({ collapsed: list.isCollapsed() });
  container.lang = language;
  container.hidden = false;

  // The canvas got lower. The list reports later changes of its height itself.
  modeler.get('canvas').resized();
}
