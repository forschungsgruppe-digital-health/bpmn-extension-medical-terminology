import { describe, expect, it } from 'vitest';
import { formatCoverageSummary } from '../../../tools/coverage-summary.mjs';

const metrics = (covered, total) => ({
  statements: { covered, total }, branches: { covered, total }, functions: { covered, total }, lines: { covered, total }
});

describe('coverage-summary', () => {
  const markdown = formatCoverageSummary({
    total: metrics(16, 20),
    '/runner/work/repo/extension/src/index.js': metrics(1, 1),
    '/runner/work/repo/extension/src/core/a.js': metrics(5, 10),
    '/runner/work/repo/extension/src/core/nested/b.js': metrics(9, 9),
    '/runner/work/repo/extension/src/core/types.js': metrics(0, 0)
  });

  it('adds the files of a directory up and does not average their percentages', () => {
    expect(markdown).toContain('| `src/core/` | 73.7 % | 73.7 % | 73.7 % | 73.7 % |');
    expect(markdown).toContain('| `src/` | 100.0 % |');
    expect(markdown).toContain('| **All files** | 80.0 % |');
  });

  it('lists only files with open branches and prints no local path', () => {
    expect(markdown).toContain('1 files with the lowest branch coverage');
    expect(markdown).toContain('| `src/core/a.js` | 50.0 % |');
    expect(markdown).not.toContain('b.js');
    expect(markdown).not.toContain('/runner/');
  });
});
