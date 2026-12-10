import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const annotationRequiresId = require(
  '../../lint/bpmnlint-plugin-terminology/rules/annotation-requires-id.js'
);

function lintAnnotations(annotations) {
  const reports = [];
  const rule = annotationRequiresId();

  rule.check({
    id: 'Task_1',
    extensionElements: {
      values: [{
        $type: 'mt:Annotations',
        values: annotations
      }]
    }
  }, {
    report: (...args) => reports.push(args)
  });

  return reports;
}

describe('annotation-requires-id', () => {
  it('accepts non-empty IDs containing hyphens', () => {
    expect(lintAnnotations([
      { $type: 'mt:Annotation', id: '-mt-ann-1-' }
    ])).toHaveLength(0);
  });

  it('reports annotations without a valid ID', () => {
    const reports = lintAnnotations([
      { $type: 'mt:Annotation', id: 'invalid id' },
      { $type: 'mt:Annotation' }
    ]);

    expect(reports).toHaveLength(2);
    expect(reports[0][1]).toContain('requires a non-empty valid "id" attribute');
  });

  it('reports duplicate annotation IDs within or across elements in the same diagram', () => {
    const reports = [];
    const rule = annotationRequiresId();
    const reporter = { report: (...args) => reports.push(args) };

    rule.check({
      id: 'Task_1',
      extensionElements: {
        values: [{
          $type: 'mt:Annotations',
          values: [{ $type: 'mt:Annotation', id: 'mt-ann-1' }]
        }]
      }
    }, reporter);

    rule.check({
      id: 'Task_2',
      extensionElements: {
        values: [{
          $type: 'mt:Annotations',
          values: [{ $type: 'mt:Annotation', id: 'mt-ann-1' }]
        }]
      }
    }, reporter);

    expect(reports).toHaveLength(1);
    expect(reports[0][0]).toBe('Task_2');
    expect(reports[0][1]).toContain('Duplicate mt:Annotation "id" attribute "mt-ann-1"');
  });
});
