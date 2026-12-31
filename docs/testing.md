# Testing and checks

What `npm run validate` runs, how to run and read the tests, and which tests run
only by hand. Setup and pull requests are in [Contributing](../CONTRIBUTING.md).

## The full gate

```bash
npm run validate
```

Run it before you push. Continuous integration runs the same npm scripts, so a
green run here is a green run there. It runs these steps in this order and stops
at the first that fails:

| Step | Fails the gate | What it checks |
|---|---|---|
| `npm run check:packages` | yes | The published package, read from its manifest and from the files `npm pack --dry-run` reports: an accepted name, a `license` and a `LICENSE` file, entry points and `exports` targets that are in the tarball, imports that resolve, and the bpmn.io UI stack as peer dependencies. The private lint plugin is not checked. |
| `npm run versions` | yes | Package, lockfile, moddle descriptor, generated XSD and release metadata carry the version in `.release-please-manifest.json`. It compares the files that `release-please-config.json` lists. |
| `npm run test:tools` | yes | The tests of the release tools and workflows, for example that no job that can publish runs code of the repository. |
| `npm run generate:hl7:check` | yes | The committed HL7 CodeSystem resource is what the generator produces from the installed `hl7.terminology.r4`. Regenerate with `npm run generate:hl7`. |
| `npm run check:conformance` | | The nine steps below. |
| 1. `npm run lint:bpmn` | yes | bpmnlint with `.bpmnlintrc` over the diagrams in `examples/valid/` and `docs/`: BPMN structure, and the rules of the terminology plugin. |
| 2. `npm run check:roundtrip` | yes | Each diagram is parsed with the `mt:` descriptor, written, parsed and written again. Both results must be equal, and no extension element may be lost. This is the check that proves the extension data; `-- --strict` also fails on parse warnings. |
| 3. `npm run xsd:gen:check` | yes | `schema/medical-terminology.xsd` is what `tools/moddle-to-xsd.mjs` generates from the descriptor. Regenerate with `npm run xsd:gen`. |
| 4. `npm run xsd:ext` | yes | Each example is valid against the BPMN schema and the schema of the extension together. |
| 5. `npm run check:xsd` | no | Each example is valid against the BPMN schema of the OMG. It only reports: that schema accepts any content under `extensionElements`, so a green result says nothing about `mt:` data. `bash tools/validate-xsd.sh --strict` fails on an invalid core. |
| 6. `npm run docs:defaults:check` | yes | The generated page of the default configuration matches the configuration the code assembles. Regenerate with `npm run docs:defaults`. |
| 7. `npm run docs:namespace:check` | yes | The generated namespace reference matches the descriptor and the XSD. Regenerate with `npm run docs:namespace`. |
| 8. `npm run check:namespace` | yes | Descriptor, XSD, examples, documentation and package metadata use the same `mt:` namespace URI. |
| 9. `npm run check:demo-gates` | yes | No workflow, local action, npm script or committed env file sets a demo terminology variable that a shared build may not set. It recognises the usual forms of an assignment, not every one; a review still has to look. See [Demo release gates](../CONTRIBUTING.md#demo-release-gates). |
| `npm run test:coverage` | yes | The Vitest suite, with the [coverage floors](#test-coverage). `npm test` runs it without coverage. |

`npm run lint:bpmn`, `npm run check:roundtrip`, `npm run xsd:ext` and
`npm run check:xsd` also take files or directories of your own, for example
`npm run check:roundtrip -- my-diagram.bpmn`. A path that does not exist or
holds no diagram fails. `npm run lint:invalid` lints the negative fixtures in
`examples/invalid/`, which must fail.

`npm run verify` is an older name for `npm run validate`. The pre-push hook and
the editor task still call it.

The repository has no JavaScript linter. Match the style of the file you edit.

### Git hooks

`npm ci` turns on the hooks in `.githooks/`; `npm run hooks:install` does it
again.

- **pre-commit** runs the conformance checks when a `.bpmn` file or the moddle
  descriptor is staged, and the package check when a `package.json` is staged.
- **pre-push** runs the full gate.

Without Node.js on the `PATH` a hook prints a notice and lets you through.
`git commit --no-verify` and `git push --no-verify` skip a hook once: use them
for unfinished work on your own branch, not to get a failing change past review.
The single checks are also tasks in VS Code (**Terminal → Run Task…**).

## Tests

```bash
npm test
```

This runs Vitest over `extension/test/`: adapters, providers, the registry, the
configuration, the services, the entries of the properties panel, the Vite
plugin, the CLI, the lint rules and the tools. Run one file with
`npx vitest run extension/test/core/TerminologyRegistry.test.js`.

`extension/vitest.config.js` has two projects. `default` holds almost every
test; its tests of the panel replace the packages of the properties panel with
stand-ins. `panel` (`extension/test/panel/`) opens the annotation form in the
real properties panel of a real modeler, so a fault that breaks the form only
there fails the gate. Run it alone with `npx vitest run --project panel` in
`extension/`.

- **Every new function gets a unit test.** Behaviour that crosses a layer gets a
  test that crosses it too, without a mock in between.
- **Before you refactor, pin the behaviour.** Write tests for what the code does
  today, also where it looks wrong. Correct it afterwards in a change of its own.
- **For a fix, add a test that fails without it.**

### Test coverage

```bash
npm run test:coverage   # then open extension/coverage/index.html
```

The same suite with Istanbul coverage, over both projects together. It fails
below a floor in `extension/vitest.config.js`. A pull request shows the table in the summary of
the `validate` run, with the HTML reports as the artifacts
`coverage-report-node-22` and `coverage-report-node-24`.

- **What counts:** every JavaScript file under `extension/src/`, also one that no
  test loads. The demo, `tools/` and the lint plugin do not count.
- **What is not measured:** code that a test starts in a child process. The CLI
  in `src/cli/` therefore shows 0 %, although its tests run it.
- **Floors** are about one point below the measured value, stricter for
  `src/core/` and the annotation services. Never lower a floor to merge a
  change; add the missing test. After a clear improvement, raise it by hand.
- **A covered line is not a tested line.** Assert the behaviour.
- `@vitest/coverage-istanbul` must have exactly the version of `vitest`. Update
  both together.

### Regression tests

`extension/test/regression/` compares with reviewed files or with generated
input. A difference there is a change for users:

| Test | Protects | On an intended change |
|---|---|---|
| `public-api.test.js` | Exports of every `exports` subpath, declared types and moddle types | An added export or declared type only needs the updated file. Removing or renaming something is a breaking change and needs sign-off. So does a new moddle type or a new child element in one: see [Changing the format later](../docs-site/src/content/docs/schema.md#changing-the-format-later). |
| `annotation-xml.golden.test.js` | Exported BPMN XML after adding, editing and removing an annotation | Diagrams saved by users change. Explain why in the pull request. |
| `*.property.test.js` | Round trip and URL building for arbitrary text, with fast-check | Fix the code or narrow the property with a reason. |

Update the reviewed files in `extension/`, and check the diff before you commit
it:

```bash
npx vitest run test/regression -u
```

The property tests use a fixed seed, so they cannot fail at random. Try other
input with `FC_SEED=42 FC_RUNS=5000 npx vitest run test/regression`.

## Mutation test

A mutation test changes the source in many small ways and runs the tests against
each change, a *mutant*. A mutant that no test notices *survives*: the line may
be covered, but nothing asserts what it does. Run it by hand before each larger
release. It is not a dependency, not a script and not part of continuous
integration, because it takes about 12 minutes and its result needs a reader.

It covers the modules that decide which clinical data is read, sent and written:
both server adapters, the terminology configuration, `src/core/`, the annotation
services and the configuration of the panel. Use a fresh clone, so that nothing
of it gets into your working copy:

```bash
git clone https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology.git mutation-test
cd mutation-test
npm ci --ignore-scripts
npm install --no-save --ignore-scripts @stryker-mutator/core@10.2.0 @stryker-mutator/vitest-runner@10.2.0
```

Add two files at its root. `vitest.stryker.config.js` leaves out the tests of
the demo, because one of them fails in the copy that
[Stryker](https://stryker-mutator.io/) tests in, and the tests of the tools, the
packages, the examples and the whole panel, to save time:

```js
import { configDefaults, defineConfig } from 'vitest/config';
import base from './extension/vitest.config.js';

// One run without the two projects of the package.
const { projects, ...test } = base.test;

export default defineConfig({
  test: {
    ...test,
    include: ['extension/test/**/*.test.js'],
    exclude: [...configDefaults.exclude, 'extension/test/{cli,demo,examples,integration,panel,tools,vite}/**']
  }
});
```

`stryker.config.json` names the modules. The ignored folders hold symbolic links
that Stryker cannot copy:

```json
{
  "testRunner": "vitest",
  "vitest": { "configFile": "vitest.stryker.config.js" },
  "mutate": [
    "extension/src/adapters/*.js",
    "extension/src/config/terminology-config.js",
    "extension/src/core/*.js",
    "extension/src/properties-panel/config.js",
    "extension/src/services/Annotation*.js"
  ],
  "ignorePatterns": [".agents", ".claude"],
  "reporters": ["clear-text", "html"]
}
```

Then run it and open `reports/mutation/mutation.html`:

```bash
npx stryker run
```

How to read the result:

- **Survived** and **no coverage** are the two groups to look at. Start with
  code that decides about a code, a code system, a version or a kind of error; a
  wrong result there reaches the diagram.
- **Not every survivor is a gap.** Some mutants change only the wording of a
  message or behave exactly like the original. Do not write a test only to
  remove such a mutant.
- **A real gap** gets a test of the behaviour. If that test shows a defect, open
  an issue for it.
- **The score is for comparison, not a target.** In December 2026 it was 82 % for
  2126 mutants (adapters 85 %, `src/core/` 85 %, terminology configuration 78 %,
  annotation services 80 %, panel configuration 82 %), in 12 minutes on a
  laptop. A module well below that deserves a look.

## Browser test

```bash
npx playwright install chromium   # once, and after an update of Playwright
npm run test:browser
```

The interface tests of the Vitest suite run in jsdom, which computes no layout
and moves no cursor in a text field. This command builds the demo and tests it
with [Playwright](https://playwright.dev/) in Chromium (`e2e/`): open a diagram,
search a code and accept it with the keyboard, show the comments, export the
XML. It uses the bundled terminologies. A request to any other host is blocked
and fails the test.

It is not part of `npm run validate`, and its workflow `browser-test` is not
required for a merge. Look at a failure all the same: the workflow attaches the
trace as `browser-test-results`; open it with
`npx playwright show-trace <trace.zip>`.

The plan is to make the test part of the gate once it has run for two weeks
without a false failure: a run that fails although the change is not to blame,
for example because of a time limit, and passes when it is repeated. Retries are
off, so that such a run is visible. The workflow has run since 25 December 2026;
`gh run list --workflow browser-test.yml` lists the runs. A maintainer decides.
Then move the job from `browser-test.yml` to `validate.yml` and add it to the
`needs` of the job `validate`. The ruleset on `main` stays as it is, because it
requires only the check `validate`.
