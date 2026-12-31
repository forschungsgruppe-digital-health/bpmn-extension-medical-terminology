import { is } from 'bpmn-js/lib/util/ModelUtil.js';

const FIRST = 5000;
const LAST = 1;

// Below the default of 1000, so that a package that copies its own data wins.
const LOW_PRIORITY = 100;

const CLIPBOARD_EVENTS = [ 'copyPaste.copyElement', 'copyPaste.pasteElement' ];

/**
 * Keeps extension data of packages that are not loaded when the type of an
 * element changes.
 *
 * bpmn-js skips elements without a descriptor when it copies the properties of
 * a business object. This service answers `moddleCopy.canCopyProperty` with a
 * deep copy for each such element directly in `bpmn:ExtensionElements`.
 *
 * It does nothing during copy and paste: the clipboard would then hold
 * elements without a descriptor, which applications that pass the clipboard on
 * as JSON cannot read back.
 *
 * @param {import('diagram-js/lib/core/EventBus.js').default} eventBus
 * @param {import('bpmn-js/lib/model/Types.js').Moddle} moddle
 */
export default function ForeignExtensionCopy(eventBus, moddle) {
  let clipboard = false;

  eventBus.on(CLIPBOARD_EVENTS, FIRST, () => {
    clipboard = true;
  });
  eventBus.on([ ...CLIPBOARD_EVENTS, 'copyPaste.elementsCopied', 'commandStack.elements.paste.postExecuted' ], LAST, () => {
    clipboard = false;
  });

  eventBus.on('moddleCopy.canCopyProperty', LOW_PRIORITY, ({ parent, property, propertyName }) => {
    if (clipboard || propertyName !== 'values' || !isGeneric(property) || !is(parent, 'bpmn:ExtensionElements')) {
      return undefined;
    }

    return copyGeneric(moddle, property);
  });
}

ForeignExtensionCopy.$inject = [ 'eventBus', 'moddle' ];

function isGeneric(element) {
  return Boolean(element?.$descriptor?.isGeneric);
}

/**
 * Copy an element without a descriptor with its namespace, attributes, text
 * and children.
 *
 * @internal
 * @param {import('bpmn-js/lib/model/Types.js').Moddle} moddle
 * @param {import('bpmn-js/lib/model/Types.js').ModdleElement} element
 * @returns {import('bpmn-js/lib/model/Types.js').ModdleElement}
 */
export function copyGeneric(moddle, element) {
  const { $type, $children, ...properties } = element;
  const copy = moddle.createAny($type, element.$descriptor.ns.uri, properties);

  if ($children) {
    copy.$children = $children.map(child => {
      const childCopy = copyGeneric(moddle, child);

      childCopy.$parent = copy;
      return childCopy;
    });
  }

  return copy;
}
