export const MEDICAL_TERMINOLOGY_ENTRY_ID = 'medical-terminology';
export const ANNOTATION_ID_ENTRY_ID = 'annotation-id';
export const ANNOTATION_SEARCH_ENTRY_ID = 'annotation-search';
export const ANNOTATION_FORM_ENTRY_ID = 'annotation-form';

/**
 * bpmn-js EventBus event fired when an operation of the extension fails, for
 * example a terminology search; `operation` names it. Nothing is fired when a
 * later search works; the findings of the service `bpmPlusDiagnostics` cover both.
 *
 * @category Properties panel
 */
export const TERMINOLOGY_ERROR_EVENT = 'medicalTerminology.error';
