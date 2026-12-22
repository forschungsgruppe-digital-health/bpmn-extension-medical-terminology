/**
 * Trial of bpm-plus-diagnostics (issue #129): findings as markers in the
 * diagram, as messages in the properties panel and as a list below the canvas.
 *
 * app.js loads this file only while `DEMO_FEATURES.showDiagnostics` is on. The
 * stylesheets come with it: the one for the panel also adds an icon to the
 * messages of the terminology extension.
 */
import { readDisplays } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import FindingsListModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import ImportModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/import';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel/properties-panel.css';

import TerminologyFindingsModule from './terminology-findings.js';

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

export const diagnosticsModules = [
  CanvasModule,
  FindingsListModule,
  ImportModule,
  PanelAdapterModule,
  TerminologyFindingsModule
];

/**
 * Show the findings list in `container`. The stylesheet of the page gives the
 * container its height, a lower one while the list is collapsed.
 *
 * @param {import('bpmn-js/lib/Modeler').default} modeler
 * @param {HTMLElement} container
 */
export function mountFindingsList(modeler, container) {
  if (!readDisplays(DIAGNOSTICS_CONFIG).findingsList) {
    return;
  }

  const applyHeight = ({ collapsed }) => {
    container.classList.toggle('app-findings--collapsed', collapsed);
  };
  const list = modeler.get('bpmPlusDiagnosticsFindingsList').mount(container, { onToggle: applyHeight });

  applyHeight({ collapsed: list.isCollapsed() });
  container.hidden = false;

  // The canvas got lower. The list reports later changes of its height itself.
  modeler.get('canvas').resized();
}
