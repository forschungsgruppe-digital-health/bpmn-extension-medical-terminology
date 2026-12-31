import { defineConfig } from 'vitest/config';

/**
 * Test and coverage configuration of the published package.
 *
 * `npm test` runs without coverage; `npm run test:coverage` measures it and
 * enforces the floors below, over both projects together. The policy is
 * documented in docs/testing.md.
 */
export default defineConfig({
  test: {
    // The UI tests need a few seconds with coverage on a busy machine; the
    // default of 5 seconds made them time out there.
    testTimeout: 15_000,

    // Two projects, because one resolution does not serve both: the tests in
    // `default` replace the properties panel with stand-ins and stop loading
    // with the settings of `panel`.
    projects: [
      {
        extends: true,
        test: { name: 'default', include: ['test/**/*.test.js'], exclude: ['test/panel/**'] }
      },
      {
        // The real properties panel in a real modeler, without stand-ins.
        extends: true,
        // The ES modules of the panel need the resolution of a bundler.
        resolve: { mainFields: ['module', 'main'] },
        test: {
          name: 'panel',
          include: ['test/panel/**/*.test.js'],
          server: { deps: { inline: [/properties-panel/] } }
        }
      }
    ],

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
