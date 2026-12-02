import { is } from 'bpmn-js/lib/util/ModelUtil.js';
import { AnnotationListEntry } from './entries/AnnotationListEntry.js';
import { ShowAsCommentEntry, SHOW_AS_COMMENT_ENTRY_ID } from './entries/ShowAsCommentEntry.js';
import { ShowBadgesEntry, SHOW_BADGES_ENTRY_ID } from './entries/ShowBadgesEntry.js';
import { resolveTerminologyPropertiesConfig } from './config.js';
import { MEDICAL_TERMINOLOGY_ENTRY_ID } from './error-contract.js';

const LOW_PRIORITY = 500;

function matchesElementType(element, type) {
  return Boolean(
    is(element, type)
    || element?.type === type
    || element?.businessObject?.$type === type
  );
}

export default function TerminologyPropertiesProvider(propertiesPanel, translate, terminologyPropertiesConfig) {
  propertiesPanel.registerProvider(LOW_PRIORITY, this);
  this._translate = translate;
  this._config = resolveTerminologyPropertiesConfig(terminologyPropertiesConfig);
}

TerminologyPropertiesProvider.$inject = ['propertiesPanel', 'translate', 'terminologyPropertiesConfig'];

TerminologyPropertiesProvider.prototype.getGroups = function (element) {
  const translate = this._translate;
  const config = this._config;

  return function (groups) {
    const isTargetType = [...config.targetTypes, ...config.includeTypes]
      .some(type => matchesElementType(element, type));
    const isExcludedType = config.excludeTypes.some(type => matchesElementType(element, type));
    const entries = [
      { id: SHOW_BADGES_ENTRY_ID, component: ShowBadgesEntry },
      { id: SHOW_AS_COMMENT_ENTRY_ID, component: ShowAsCommentEntry }
    ];

    if (config.showAnnotations && isTargetType && !isExcludedType) {
      entries.push({
        id: MEDICAL_TERMINOLOGY_ENTRY_ID,
        component: AnnotationListEntry,
        isEdited: () => {
          const ext = element.businessObject?.extensionElements;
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
