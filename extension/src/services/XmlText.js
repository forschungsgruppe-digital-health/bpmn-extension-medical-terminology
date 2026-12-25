// Everything outside the `Char` production of XML 1.0: such a character may not
// occur in an XML file, not even as a character reference. With the `u` flag the
// surrogate range matches only a surrogate without its partner.
const FORBIDDEN_IN_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu;

/**
 * Turn free text into text that survives in an XML attribute.
 *
 * Removes the characters that XML 1.0 forbids: one of them is enough to make
 * other tools reject the whole diagram. bpmn-moddle writes a tab and a carriage
 * return unescaped, and an XML parser reads both as a space, so a carriage
 * return becomes a line break and a tab becomes a space here.
 *
 * @template T
 * @param {T} value - Text as typed, pasted or returned by a terminology server.
 * @returns {T} The cleaned text. A value that is not a string is returned as it is.
 */
export function toXmlText(value) {
  if (typeof value !== 'string') return value;

  return /** @type {T} */ (value
    .replace(FORBIDDEN_IN_XML, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' '));
}
