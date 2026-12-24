import { is } from 'bpmn-js/lib/util/ModelUtil.js';
import { AnnotationListEntry } from './entries/AnnotationListEntry.js';
import { ShowAsCommentEntry, SHOW_AS_COMMENT_ENTRY_ID } from './entries/ShowAsCommentEntry.js';
import { ShowBadgesEntry, SHOW_BADGES_ENTRY_ID } from './entries/ShowBadgesEntry.js';
import { resolveTerminologyPropertiesConfig } from './config.js';
import { MEDICAL_TERMINOLOGY_ENTRY_ID } from './error-contract.js';
import { createTranslate } from '../services/Translate.js';

const LOW_PRIORITY = 500;

function getTypePrefix(type) {
  const separatorIndex = typeof type === 'string' ? type.indexOf(':') : -1;
  return separatorIndex > 0 ? type.slice(0, separatorIndex) : '';
}

/**
 * Match an element against a configured type name.
 *
 * Exact matches apply across all namespaces, to the Moddle type of the
 * business object (`$type`, e.g. `cp:QualityIndicator`) and to the type of the
 * diagram element (`element.type`), which an element factory of the host may
 * set to a name of its own. Inherited matches via `ModelUtil.is()` stay within
 * the same namespace (e.g. `bpmn:UserTask` matches `bpmn:Task`,
 * `custom:SpecialStep` matches `custom:Step`), so foreign extension subclasses
 * that inherit from a BPMN base type are not enabled implicitly by BPMN
 * defaults.
 */
function matchesConfiguredType(element, configuredType) {
  const actualType = element?.businessObject?.$type;

  if (actualType === configuredType || element?.type === configuredType) {
    return true;
  }

  return Boolean(actualType)
    && getTypePrefix(actualType) === getTypePrefix(configuredType)
    && is(element, configuredType);
}

/**
 * Annotations are stored under `bpmn:extensionElements` of the business
 * object. A custom diagram element without a business object, with a plain
 * object in its place, or of a Moddle type that does not derive from
 * `bpmn:BaseElement` has no such place, so it gets no editor.
 */
function canStoreAnnotations(element) {
  const businessObject = element?.businessObject;

  return typeof businessObject?.$instanceOf === 'function'
    && businessObject.$instanceOf('bpmn:BaseElement');
}

export default function TerminologyPropertiesProvider(propertiesPanel, translate, terminologyPropertiesConfig) {
  propertiesPanel.registerProvider(LOW_PRIORITY, this);
  this._translate = createTranslate(translate);
  this._config = resolveTerminologyPropertiesConfig(terminologyPropertiesConfig);
}

TerminologyPropertiesProvider.$inject = ['propertiesPanel', 'translate', 'terminologyPropertiesConfig'];

TerminologyPropertiesProvider.prototype.getGroups = function (element) {
  const translate = this._translate;
  const config = this._config;

  return function (groups) {
    const isTargetType = [...config.targetTypes, ...config.includeTypes]
      .some(type => matchesConfiguredType(element, type));
    const isExcludedType = config.excludeTypes.some(type => matchesConfiguredType(element, type));
    const entries = [
      { id: SHOW_BADGES_ENTRY_ID, component: ShowBadgesEntry },
      { id: SHOW_AS_COMMENT_ENTRY_ID, component: ShowAsCommentEntry }
    ];

    if (config.showAnnotations && isTargetType && !isExcludedType && canStoreAnnotations(element)) {
      entries.push({
        id: MEDICAL_TERMINOLOGY_ENTRY_ID,
        component: AnnotationListEntry,
        isEdited: () => {
          const ext = element.businessObject.extensionElements;
          return ext?.values?.some(v => v.$type === 'mt:Annotations' && v.values?.length > 0);
        }
      });
    }

    groups.push({
      id: 'medical-terminology',
      label: translate('Medical terminology'),
      entries
    });

    return groups;
  };
};
