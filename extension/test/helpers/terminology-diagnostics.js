import { BpmPlusDiagnostics } from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';
import EventBus from 'diagram-js/lib/core/EventBus';
import TerminologyDiagnostics from '../../src/properties-panel/TerminologyDiagnostics.js';

const interpolate = (text, replacements = {}) => text.replace(/{([^}]+)}/g, (_, key) => replacements[key]);

/**
 * The reporting service of one diagram with the real store, service and event bus.
 */
export function setup({ store, registry, translate = interpolate, eventBus = new EventBus() } = {}) {
  const service = new BpmPlusDiagnostics(eventBus, { bpmPlusDiagnostics: { store } });
  const injector = { get: (name) => (name === 'terminologyRegistry' ? registry : undefined) };

  return {
    diagnostics: new TerminologyDiagnostics(service, translate, eventBus, injector),
    eventBus,
    store: service.getStore()
  };
}
