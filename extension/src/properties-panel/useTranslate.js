import { useService } from 'bpmn-js-properties-panel';
import { createTranslate } from '../services/Translate.js';

/**
 * The host's `translate` service with the English fallback of
 * `createTranslate`.
 *
 * @returns {(template: string, replacements?: Record<string, unknown>) => string}
 */
export function useTranslate() {
  return createTranslate(useService('translate', false));
}
