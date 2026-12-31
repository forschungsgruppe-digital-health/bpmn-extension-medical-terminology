/**
 * Reading and writing `mt:Annotations` on BPMN business objects.
 *
 * These functions are the programmatic counterpart to the properties panel.
 * They operate directly on the moddle business object of a BPMN element, so
 * a caller that wants the change to be undoable must route it through the
 * bpmn-js command stack rather than calling {@link addAnnotation} directly.
 *
 * @module AnnotationHelper
 */

import { toXmlText } from './XmlText.js';

/**
 * A moddle element as produced by bpmn-moddle. bpmn-js publishes this type as
 * `any`, so the package declares its own minimal shape.
 *
 * @typedef {object} ModdleElement - Minimal shape shared by BPMN and terminology moddle elements.
 * @property {string} $type - Namespaced type name, for example `mt:Annotation`.
 * @property {ModdleElement} [$parent] - Owning element, maintained by the model.
 */

/**
 * The moddle factory injected by bpmn-js as the `moddle` service.
 *
 * @typedef {object} Moddle - Factory used to create BPMN and terminology moddle elements.
 * @property {(type: string, properties?: object) => ModdleElement} create
 *   Creates a new element of the given namespaced type.
 */

/**
 * A single coded concept bound to a BPMN element.
 *
 * @typedef {object} TerminologyCoding - Coded concept persisted inside a terminology annotation.
 * @property {string} system - Code system URI, for example `http://snomed.info/sct`.
 * @property {string} code - The code within that system.
 * @property {string} [display] - Human-readable label for the code.
 * @property {string} [version] - Code system version the code was taken from.
 */

const DEFAULT_ANN_PREFIX = 'mt-ann';
const ANN_ID_PATTERN = /^[A-Za-z0-9._-]+$/;

/**
 * Find the first extension element of a given namespaced type.
 *
 * @param {ModdleElement | null | undefined} bo - Business object of a BPMN
 *   element. A custom diagram element of the host may have none.
 * @param {string} type - Namespaced type name, for example `mt:Annotations`.
 * @returns {ModdleElement | undefined} The element, or `undefined` when there
 *   is no business object, it carries no `bpmn:ExtensionElements`, or
 *   nothing matches.
 * @category Internal helpers
 */
function getExtensionElement(bo, type) {
  return bo?.extensionElements?.values?.find(e => e.$type === type);
}

/**
 * Return the `mt:Annotations` container of a BPMN element, if it has one.
 *
 * @param {ModdleElement} bo - Business object of a BPMN element.
 * @returns {ModdleElement | undefined} The container, or `undefined` when the
 *   element carries no annotations yet.
 * @category Annotations
 */
export function getAnnotationsContainer(bo) {
  return getExtensionElement(bo, 'mt:Annotations');
}

/**
 * Read all annotations bound to a BPMN element.
 *
 * @param {ModdleElement} bo - Business object of a BPMN element.
 * @returns {ModdleElement[]} The `mt:Annotation` elements, in document
 *   order. An element without annotations yields an empty array, never
 *   `undefined`.
 * @example
 * ```js
 * import { getAnnotations } from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';
 *
 * const annotations = getAnnotations(element.businessObject);
 * for (const annotation of annotations) {
 *   console.log(annotation.id, annotation.codings?.length ?? 0);
 * }
 * ```
 * @category Annotations
 */
export function getAnnotations(bo) {
  const container = getAnnotationsContainer(bo);
  return container?.values || [];
}

/**
 * Collect the identifiers already taken by annotations on one BPMN element.
 *
 * Annotation `id` values must be unique across the whole BPMN diagram; when
 * minting IDs for detached elements without `$parent` links, combine the IDs
 * from every element in the diagram and pass them to {@link addAnnotation}'s
 * `existingIds` option.
 *
 * @param {ModdleElement} bo - Business object of a BPMN element.
 * @returns {string[]} Non-empty annotation identifiers on `bo`, in document order.
 * @category Annotations
 */
export function getUsedIds(bo) {
  return getAnnotations(bo)
    .map(annotation => annotation.id)
    .filter(Boolean);
}

/**
 * Read the annotations of the whole model that a BPMN element belongs to.
 *
 * The walk starts at the root that the `$parent` links of `bo` lead to, so it
 * also reaches elements without a shape in the diagram, such as a
 * `bpmn:DataObject`. A detached element yields its own annotations only.
 *
 * @param {ModdleElement} bo - Business object of a BPMN element.
 * @returns {ModdleElement[]} The `mt:Annotation` elements, in document order.
 * @internal
 */
export function getDiagramAnnotations(bo) {
  let root = bo;
  while (root?.$parent) {
    root = root.$parent;
  }

  const visited = new Set();
  const annotations = [];

  function walk(node) {
    if (!node || typeof node !== 'object' || visited.has(node)) {
      return;
    }
    visited.add(node);

    annotations.push(...getAnnotations(node));

    for (const [key, value] of Object.entries(node)) {
      if (key === '$parent' || key === 'extensionElements') {
        continue;
      }
      if (Array.isArray(value)) {
        for (const item of value) {
          walk(item);
        }
      } else if (value && typeof value === 'object' && typeof value.$type === 'string') {
        walk(value);
      }
    }
  }

  walk(root);
  return annotations;
}

function collectDiagramUsedIds(bo) {
  return getDiagramAnnotations(bo)
    .map(annotation => annotation.id)
    .filter(Boolean);
}

/**
 * Build the canonical deduplication key for a coding.
 *
 * The key is `system|code` with both parts trimmed. A coding missing either
 * part has no key and yields an empty string, which callers treat as
 * "not comparable" rather than as a key.
 *
 * @param {TerminologyCoding | undefined} coding - The coding to key.
 * @returns {string} `system|code`, or an empty string when either part is missing.
 * @internal
 */
export function getCodingKey(coding) {
  const system = (coding?.system || '').trim();
  const code = (coding?.code || '').trim();

  if (!system || !code) {
    return '';
  }

  return `${system}|${code}`;
}

/**
 * Collect the `system|code` keys bound to a single BPMN element.
 *
 * Note that the interactive properties panel enforces `system|code`
 * uniqueness per BPMN element (the same coding may be reused on other
 * elements in the same diagram).
 *
 * @param {ModdleElement} bo - Business object of a BPMN element.
 * @returns {string[]} Keys in `system|code` form, with unkeyable
 *   codings dropped. Duplicates are preserved.
 * @category Annotations
 */
export function getUsedCodingKeys(bo) {
  return getAnnotations(bo).flatMap(annotation =>
    (annotation.codings || []).map(getCodingKey).filter(Boolean)
  );
}

/**
 * Test whether a string is acceptable as an annotation identifier.
 *
 * Accepts letters, digits, dot, underscore and hyphen, after trimming. The
 * restriction keeps identifiers usable as XML attribute values without
 * escaping.
 *
 * @param {string | undefined} id - Candidate identifier.
 * @returns {boolean} `true` when the trimmed value matches the allowed pattern.
 * @internal
 */
export function isValidId(id) {
  return ANN_ID_PATTERN.test((id || '').trim());
}

/**
 * Mint an annotation identifier that does not collide with existing ones.
 *
 * Identifiers follow the pattern `mt-ann-<n>`, counting up from 1 until an
 * unused value is found.
 *
 * @param {string[]} [existingIds] - Identifiers already in use across the diagram.
 * @returns {string} An identifier not present in `existingIds`.
 * @internal
 */
export function createId(existingIds = []) {
  const normalizedBase = DEFAULT_ANN_PREFIX;
  const idsInUse = new Set(existingIds.filter(Boolean));

  let sequence = 1;
  let candidate = `${normalizedBase}-${sequence}`;

  while (idsInUse.has(candidate)) {
    sequence += 1;
    candidate = `${normalizedBase}-${sequence}`;
  }

  return candidate;
}

/**
 * Return the element's `bpmn:ExtensionElements`, creating it when absent.
 *
 * Mutates the business object. Callers that need undo support must perform
 * this through the bpmn-js command stack.
 *
 * @param {ModdleElement} bo - Business object of a BPMN element.
 * @param {Moddle} moddle - The moddle factory, injected by bpmn-js.
 * @returns {ModdleElement} The existing or newly created extension container.
 * @internal
 */
export function ensureExtensionElements(bo, moddle) {
  if (!bo.extensionElements) {
    bo.extensionElements = moddle.create('bpmn:ExtensionElements', { values: [] });
  }
  return bo.extensionElements;
}

/**
 * Return the element's `mt:Annotations` container, creating it when absent.
 *
 * Creates the surrounding `bpmn:ExtensionElements` as well if needed, and
 * wires the parent links the model expects. Mutates the business object.
 *
 * @param {ModdleElement} bo - Business object of a BPMN element.
 * @param {Moddle} moddle - The moddle factory, injected by bpmn-js.
 * @returns {ModdleElement} The existing or newly created container.
 * @category Annotations
 */
export function ensureAnnotationsContainer(bo, moddle) {
  const extElements = ensureExtensionElements(bo, moddle);
  let container = getAnnotationsContainer(bo);
  if (!container) {
    container = moddle.create('mt:Annotations', { values: [] });
    container.$parent = bo.extensionElements;
    extElements.values.push(container);
  }
  return container;
}

/**
 * Add one annotation to a BPMN element.
 *
 * Creates the `mt:Annotations` container on first use. When no identifier is
 * supplied, one is minted automatically from the IDs already present in the
 * owning moddle tree (when `$parent` links are wired) or on `bo` itself; pass
 * `existingIds` explicitly when editing detached elements that share a diagram.
 * Codings are created as `mt:Coding` children; an empty `version` is dropped
 * rather than written as an empty attribute.
 *
 * Characters that XML forbids, such as most control characters, are removed from
 * `text` and from the `display` of each coding. A tab becomes a space and a
 * carriage return a line break.
 *
 * @param {ModdleElement} bo - Business object of a BPMN element.
 * @param {Moddle} moddle - The moddle factory, injected by bpmn-js.
 * @param {object} options
 * @param {string} [options.id] - Identifier for the new annotation. Minted when
 *   omitted or blank.
 * @param {string} [options.text] - Free-text note. Omitted from the model when falsy.
 * @param {TerminologyCoding[]} [options.codings] - Codes to bind.
 * @param {string[]} [options.existingIds] - Identifiers to avoid across the
 *   diagram. Defaults to IDs reachable from `bo`'s `$parent` root (or `bo` itself).
 * @returns {ModdleElement} The created `mt:Annotation` element.
 * @example
 * ```js
 * import { addAnnotation } from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';
 *
 * addAnnotation(element.businessObject, moddle, {
 *   text: 'Primary staging investigation',
 *   codings: [ {
 *     system: 'http://snomed.info/sct',
 *     code: '363679005',
 *     display: 'Imaging (procedure)'
 *   } ]
 * });
 * ```
 * @category Annotations
 */
export function addAnnotation(bo, moddle, { id, text, codings, existingIds }) {
  const container = ensureAnnotationsContainer(bo, moddle);
  const props = {
    id: (id || '').trim() || createId(
      existingIds || collectDiagramUsedIds(bo)
    )
  };
  const cleanText = toXmlText(text);
  if (cleanText) props.text = cleanText;

  const annotation = moddle.create('mt:Annotation', props);
  annotation.$parent = container;

  if (codings && codings.length > 0) {
    annotation.codings = codings.map(c => {
      const coding = moddle.create('mt:Coding', {
        system: c.system,
        code: c.code,
        display: toXmlText(c.display),
        version: c.version || undefined
      });
      coding.$parent = annotation;
      return coding;
    });
  }

  if (!container.values) container.values = [];
  container.values.push(annotation);
  return annotation;
}

/**
 * Remove the annotation at a given position.
 *
 * Out-of-range indices and elements without a container are ignored, so the
 * call is safe against a stale index. Mutates the business object.
 *
 * With the last annotation, the empty `mt:Annotations` container is removed too,
 * and `bpmn:ExtensionElements` when nothing else is in it. A container that
 * carries attributes of another namespace stays.
 *
 * @param {ModdleElement} bo - Business object of a BPMN element.
 * @param {number} index - Zero-based position in {@link getAnnotations} order.
 * @returns {void}
 * @category Annotations
 */
export function removeAnnotation(bo, index) {
  const container = getAnnotationsContainer(bo);
  if (!container?.values || index < 0 || index >= container.values.length) return;

  container.values.splice(index, 1);
  if (container.values.length || hasForeignAttributes(container)) return;

  const { extensionElements } = bo;
  extensionElements.values.splice(extensionElements.values.indexOf(container), 1);
  if (!extensionElements.values.length && !hasForeignAttributes(extensionElements)) {
    delete bo.extensionElements;
  }
}

/**
 * Whether an element carries attributes that no descriptor knows, so removing
 * it would lose data of another tool. Namespace declarations do not count.
 *
 * @param {ModdleElement} element
 * @returns {boolean}
 * @category Internal helpers
 */
export function hasForeignAttributes(element) {
  return Object.keys(element.$attrs || {}).some(name => !/^xmlns(:|$)/.test(name));
}
