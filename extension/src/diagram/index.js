import ForeignExtensionCopy from './ForeignExtensionCopy.js';
import ForeignNamespaceGuard from './ForeignNamespaceGuard.js';
import TerminologyBadgeRenderer from './TerminologyBadgeRenderer.js';
import TerminologyCommentVisibility from './TerminologyCommentVisibility.js';

/**
 * @typedef {Object} TerminologyBadgeModuleDefinition - bpmn-js module for terminology badges and generated comments.
 * @property {string[]} __init__ - Services initialized when the modeler starts.
 * @property {[string, Function]} terminologyBadgeRenderer - Badge renderer registration.
 * @property {[string, Function]} terminologyCommentVisibility - Global generated-comment manager.
 * @property {[string, Function]} terminologyForeignNamespaceGuard - Keeps a diagram storable that binds `mt` to a foreign namespace.
 * @property {[string, Function]} terminologyForeignExtensionCopy - Keeps extension data of packages that are not loaded on a type change.
 */

/**
 * bpmn-js module that draws round `MT` badges and manages generated BPMN
 * TextAnnotations. It also keeps a diagram storable that binds `mt` to a
 * foreign namespace, and keeps extension data of packages that are not loaded
 * when the type of an element changes. It is included by the terminology
 * services module.
 *
 * @type {TerminologyBadgeModuleDefinition}
 * @category Diagram
 */
const TerminologyBadgeModule = {
  __init__: [
    'terminologyBadgeRenderer',
    'terminologyCommentVisibility',
    'terminologyForeignNamespaceGuard',
    'terminologyForeignExtensionCopy'
  ],
  terminologyBadgeRenderer: [ 'type', TerminologyBadgeRenderer ],
  terminologyCommentVisibility: [ 'type', TerminologyCommentVisibility ],
  terminologyForeignNamespaceGuard: [ 'type', ForeignNamespaceGuard ],
  terminologyForeignExtensionCopy: [ 'type', ForeignExtensionCopy ]
};

export default TerminologyBadgeModule;
