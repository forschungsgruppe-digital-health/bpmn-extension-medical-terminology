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

// Not allowed in XML 1.0, even as a character reference.
const XML_ILLEGAL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/;

/**
 * Text that comes back unchanged from any XML parser. Tab and carriage return
 * are left out as well: bpmn-moddle writes them unescaped, and a conforming
 * parser reads an unescaped one in an attribute as a space.
 */
export const xmlText = anyText.filter(text => !XML_ILLEGAL.test(text) && !/[\t\r]/.test(text));

export { fc };
