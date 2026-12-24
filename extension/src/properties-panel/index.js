import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';
import TerminologyDiagnostics from './TerminologyDiagnostics.js';
import TerminologyPropertiesProvider from './TerminologyPropertiesProvider.js';
import { resolveTerminologyPropertiesConfig } from './config.js';

/**
 * @typedef {Object} TerminologyPropertiesPanelModuleDefinition - bpmn-js dependency-injection module for the terminology properties group.
 * @property {object[]} __depends__ - Panel adapter of bpm-plus-diagnostics, which brings the service `bpmPlusDiagnostics` along.
 * @property {string[]} __init__ - Services initialized when the modeler starts.
 * @property {[string, Function]} terminologyPropertiesProvider - Provider service registration.
 * @property {[string, Function]} terminologyDiagnostics - Service that reports the problems of this extension as findings.
 * @property {[string, object]} terminologyPropertiesConfig - Resolved properties-panel configuration value.
 */

/**
 * Build a properties-panel module with host-provided display options.
 * @param {object} [config] - Terminology properties-panel configuration overrides.
 * @param {boolean} [config.showAnnotations=true] - Show the terminology annotation entry.
 * @param {boolean} [config.showBadges=true] - Show round `MT` badges on annotated BPMN shapes, on annotated connections and on generated BPMN comment shapes.
 * @param {string[]} [config.targetTypes] - Replace the default annotatable types: BPMN types or custom types of the host, as `prefix:Name` (for example `bpmn:Task` or `custom:ClinicalNode`).
 * @param {string[]} [config.includeTypes] - Add BPMN or custom types to the defaults or `targetTypes` override.
 * @param {string[]} [config.excludeTypes] - Exclude BPMN or custom types after defaults, `targetTypes`, and `includeTypes`.
 * @param {number} [config.serverSearchDebounceMs=300] - Milliseconds a search with a provider that
 *   queries a terminology server (`sourceType: 'api'`, such as the FHIR and Snowstorm providers and
 *   providers loaded on demand, or `remoteSearch: true`, such as an offline package with FHIR
 *   fallback) waits after the last keystroke; only the last term is sent. `0` searches on every
 *   keystroke. Local providers always search at once.
 * @param {number} [config.serverSearchMinLength=3] - Minimum number of characters before such a
 *   provider is queried; shorter terms show a hint instead. Local providers search from one character.
 * @example
 * ```js
 * createTerminologyPropertiesPanelModule({
 *   includeTypes: ['bpmn:Participant'],
 *   excludeTypes: ['bpmn:UserTask'],
 *   serverSearchDebounceMs: 300,
 *   serverSearchMinLength: 3
 * });
 * ```
 * @returns {TerminologyPropertiesPanelModuleDefinition}
 */
export function createTerminologyPropertiesPanelModule(config = {}) {
  return {
    __depends__: [PanelAdapterModule],
    __init__: ['terminologyPropertiesProvider'],
    terminologyDiagnostics: ['type', TerminologyDiagnostics],
    terminologyPropertiesProvider: ['type', TerminologyPropertiesProvider],
    terminologyPropertiesConfig: ['value', resolveTerminologyPropertiesConfig(config)]
  };
}

/**
 * Default bpmn-js properties-panel module for medical terminology annotations.
 *
 * @type {TerminologyPropertiesPanelModuleDefinition}
 * @category Properties panel
 */
const TerminologyPropertiesPanelModule = createTerminologyPropertiesPanelModule();

export default TerminologyPropertiesPanelModule;
