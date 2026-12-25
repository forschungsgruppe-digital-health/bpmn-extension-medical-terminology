import fc from 'fast-check';

/**
 * fast-check with a fixed seed: the quality gate must not fail at random on an
 * unrelated change. Explore other inputs with, for example,
 * `FC_SEED=$RANDOM FC_RUNS=5000 npx vitest run test/regression`; a failure
 * prints the shrunk counterexample.
 */
fc.configureGlobal({
  seed: Number(process.env.FC_SEED) || 1,
  numRuns: Number(process.env.FC_RUNS) || 200
});

/** Any well-formed Unicode string, with XML special characters over-represented. */
export const anyText = fc.oneof(
  fc.string({ unit: 'binary' }),
  fc.string({ unit: fc.constantFrom('<', '>', '&', '"', "'", '\n', ']]>', '&#10;', '&amp;', '{', ' ', 'ä', '😀') })
);

/** Like {@link anyText}, with control characters, noncharacters and lone surrogates over-represented. */
export const controlText = fc.oneof(
  anyText,
  fc.string({ unit: 'binary-ascii' }),
  fc.string({ unit: fc.constantFrom('a', ' ', '\t', '\r', '\n', '\0', '\v', '\f', '\x1F', '\uFFFE', '\uFFFF', '\uD83D', '\uDE00') })
);

// The `Char` production of XML 1.0; no other character may occur, not even as a
// character reference. Written from the specification, not from the code under test.
const isXmlChar = codePoint =>
  codePoint === 0x9 || codePoint === 0xA || codePoint === 0xD ||
  (codePoint >= 0x20 && codePoint <= 0xD7FF) ||
  (codePoint >= 0xE000 && codePoint <= 0xFFFD) ||
  codePoint >= 0x10000;

const keepXmlChars = text => [...text].filter(char => isXmlChar(char.codePointAt(0))).join('');

/** What an annotation stores for a given text or display. */
export const storedText = text =>
  keepXmlChars(text).replaceAll('\r\n', '\n').replaceAll('\r', '\n').replaceAll('\t', ' ');

/**
 * Text that comes back unchanged from any XML parser. Tab and carriage return
 * are left out as well: bpmn-moddle writes them unescaped, and a conforming
 * parser reads an unescaped one in an attribute as a space.
 */
export const xmlText = anyText.filter(text => keepXmlChars(text) === text && !/[\t\r]/.test(text));

export { fc };
