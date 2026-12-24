/**
 * Texts of the terminology interface go through the host's bpmn-js
 * `translate(template, replacements)` service. The English text is the key;
 * values that change (a provider name, a count) are `{placeholders}`.
 */

const PLACEHOLDER = /{([^}]+)}/g;

/**
 * Fill the `{placeholders}` of an English template. A placeholder without a
 * replacement stays as written.
 *
 * @param {string} template
 * @param {Record<string, unknown>} [replacements]
 * @returns {string}
 */
export function formatTemplate(template, replacements = {}) {
  return String(template).replace(PLACEHOLDER, (placeholder, key) =>
    replacements?.[key] === undefined || replacements[key] === null
      ? placeholder
      : String(replacements[key])
  );
}

/**
 * Wrap the host's `translate` service so that a text is never lost: when the
 * host has no service, or its service returns nothing usable for a key (not a
 * string, or an empty one), the English template is shown with its
 * placeholders filled.
 *
 * @param {((template: string, replacements?: Record<string, unknown>) => unknown) | null | undefined} hostTranslate
 * @returns {(template: string, replacements?: Record<string, unknown>) => string}
 */
export function createTranslate(hostTranslate) {
  return function translate(template, replacements) {
    const translated = typeof hostTranslate === 'function'
      ? hostTranslate(template, replacements)
      : undefined;

    return typeof translated === 'string' && translated.trim()
      ? translated
      : formatTemplate(template, replacements);
  };
}
