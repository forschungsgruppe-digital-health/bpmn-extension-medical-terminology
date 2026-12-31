import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, it } from 'vitest';

// The contract test of the public API records names only. This one compiles a
// host that uses the package, so a wrong type in the declarations fails here.
it('compiles a TypeScript host against the published types', () => {
  const file = fileURLToPath(new URL('./consumer.ts', import.meta.url));
  const program = ts.createProgram([ file ], {
    noEmit: true,
    strict: true,
    noImplicitOverride: true,
    skipLibCheck: true,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    target: ts.ScriptTarget.ES2022,
    // No ambient type packages: the host needs only the package itself.
    types: []
  });

  const errors = ts.getPreEmitDiagnostics(program)
    .map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'));

  expect(errors).toEqual([]);
  // The package name resolved to the declarations this repository ships.
  expect(program.getSourceFiles().map(({ fileName }) => fileName))
    .toContain(fileURLToPath(new URL('../../src/types.d.ts', import.meta.url)));
});
