import { defineConfig } from 'vitest/config';

/**
 * Test and coverage configuration of the published package.
 *
 * `npm test` runs without coverage; `npm run test:coverage` measures it and
 * enforces the floors below. The policy is documented in the "Test coverage"
 * section of docs-site/src/content/docs/contributing.md.
 */
export default defineConfig({
  test: {
    // The UI tests need a few seconds with coverage on a busy machine; the
    // default of 5 seconds made them time out there.
    testTimeout: 15_000,

    coverage: {
      // Istanbul instead of V8: V8 reports no counters for unused default
      // arguments and some untaken `else` paths, so it counts them as covered.
      // The version of @vitest/coverage-istanbul must equal the one of vitest.
      provider: 'istanbul',

      // The number describes what consumers run: every shipped source file,
      // including files that no test loads. JSON data (such as the generated
      // presets/hl7-code-systems.json) and type declarations contain no code.
      // demo/, tools/ and the private lint plugin are not shipped and lie
      // outside this package or its `src`, so they do not raise or lower it.
      include: ['src/**/*.js'],
      // The pattern above also matches the start of "….json". Without this
      // line, Istanbul instruments the generated terminology data in every
      // test file, which takes about 4 seconds each.
      exclude: ['src/**/*.json'],
      reportsDirectory: './coverage',
      reporter: ['text-summary', 'html', 'lcovonly', 'json-summary'],

      // Floors, about one point below the measured value, so that an ordinary
      // change does not fail by rounding. Raise them by hand after a real
      // improvement; `autoUpdate` stays off because it would rewrite this file.
      thresholds: {
        statements: 92.5,
        branches: 86.5,
        functions: 95,
        lines: 93,

        // Reads and writes the clinical data in the diagram.
        'src/services/Annotation*.js': { statements: 96.5, branches: 89, functions: 100, lines: 97 },
        // Contracts that every provider and host builds on.
        'src/core/**': { statements: 96.5, branches: 89, functions: 100, lines: 97.5 }
      }
    }
  }
});
