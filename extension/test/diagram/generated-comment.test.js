// @vitest-environment jsdom

import '../helpers/jsdom-canvas-text.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  GENERATED_COMMENT_TYPE,
  getGeneratedCommentDimensions,
  getGeneratedCommentLines,
  getGeneratedCommentText,
  isForeignGeneratedComment,
  isGeneratedComment
} from '../../src/diagram/generated-comment.js';
import { buildDiagram, createDiagramModeler, installSvgStubs } from '../helpers/diagram.js';

installSvgStubs();

const INDENT = '\u00a0\u00a0';
const LOINC = 'http://loinc.org';

describe('isGeneratedComment', () => {
  const marked = { values: [ { $type: 'mt:Annotations' }, { $type: GENERATED_COMMENT_TYPE } ] };

  it('recognises a text annotation by its marker, also next to other extension data', () => {
    expect(isGeneratedComment({ $type: 'bpmn:TextAnnotation', extensionElements: marked })).toBe(true);
  });

  it.each([
    [ 'no business object', undefined ],
    [ 'another element with the marker', { $type: 'bpmn:Task', extensionElements: marked } ],
    [ 'a text annotation of the user', { $type: 'bpmn:TextAnnotation' } ],
    [ 'empty extension elements', { $type: 'bpmn:TextAnnotation', extensionElements: {} } ],
    [ 'other extension data only', {
      $type: 'bpmn:TextAnnotation', extensionElements: { values: [ { $type: 'mt:Annotations' } ] }
    } ]
  ])('is not true for %s', (_label, businessObject) => {
    expect(isGeneratedComment(businessObject)).toBeFalsy();
  });
});

describe('isForeignGeneratedComment', () => {
  const withMarker = ($type, element = 'bpmn:TextAnnotation') =>
    ({ $type: element, extensionElements: { values: [ { $type } ] } });

  it.each([
    [ 'with a registered descriptor', 'fm:GeneratedComment' ],
    [ 'without a descriptor', 'fm:generatedComment' ]
  ])('recognises the marker of another extension %s', (_label, $type) => {
    expect(isForeignGeneratedComment(withMarker($type))).toBe(true);
  });

  it.each([
    [ 'no business object', undefined ],
    [ 'an own generated comment', withMarker(GENERATED_COMMENT_TYPE) ],
    [ 'another element with the marker', withMarker('fm:GeneratedComment', 'bpmn:Task') ],
    [ 'a text annotation of the user', { $type: 'bpmn:TextAnnotation' } ],
    [ 'other extension data only', withMarker('fm:Other') ]
  ])('is false for %s', (_label, businessObject) => {
    expect(isForeignGeneratedComment(businessObject)).toBe(false);
  });
});

describe('getGeneratedCommentLines', () => {
  it('lists the text of each annotation before its codings, in the order of the annotations', () => {
    expect(getGeneratedCommentLines([
      { text: 'First note', codings: [ { system: LOINC, code: '1-8', display: 'Synthetic A' } ] },
      { codings: [ { system: LOINC, code: '2-6', display: 'Synthetic B' } ] },
      { text: 'Last note' }
    ])).toEqual([
      'First note',
      'LOINC: 1-8 – Synthetic A',
      'LOINC: 2-6 – Synthetic B',
      'Last note'
    ]);
  });

  it('starts a new line for each line of the text and keeps empty ones', () => {
    expect(getGeneratedCommentLines([ { text: 'one\n\nthree', codings: [] } ])).toEqual([ 'one', '', 'three' ]);
  });

  it('leaves out what a coding does not have', () => {
    expect(getGeneratedCommentLines([ { codings: [
      { system: LOINC, code: '1-8' },
      { code: 'SYN', display: 'Synthetic' },
      { code: 'SYN' }
    ] } ])).toEqual([ 'LOINC: 1-8', 'SYN – Synthetic', 'SYN' ]);
  });

  it('names the code system like the registered provider', () => {
    const registry = { listProviders: () => [ { systemUri: 'urn:example:codes', displayName: 'Example codes' } ] };

    expect(getGeneratedCommentLines([ { codings: [ { system: 'urn:example:codes', code: 'SYN' } ] } ], registry))
      .toEqual([ 'Example codes: SYN' ]);
  });
});

// Measured by the text renderer of bpmn-js, on the fixed metrics of the helper:
// 6.2 px per character, so a comment holds 51 characters next to its indent.
describe('size and line breaks', () => {
  let modeler;
  let textRenderer;

  beforeAll(async () => {
    modeler = await createDiagramModeler(buildDiagram({
      process: { nodes: [ { id: 'Synthetic', bounds: [ 100, 100, 100, 80 ] } ] }
    }));
    textRenderer = modeler.get('textRenderer');
  });

  afterAll(() => modeler.destroy());

  const getText = text => getGeneratedCommentText([ { text } ], undefined, textRenderer);
  // The height bpmn-js needs for the text in a comment of this width.
  const getHeight = (text, width) => textRenderer.getTextAnnotationBounds(
    { x: 0, y: 0, width: width - 4, height: 30 }, text
  ).height;

  it.each([ [ 'annotations', [] ], [ 'content', [ {}, { text: '', codings: [] } ] ] ])(
    'has no text without %s', (_label, annotations) => {
      expect(getGeneratedCommentText(annotations, undefined, textRenderer)).toBe('');
    }
  );

  it('indents every line, also an empty one', () => {
    expect(getText('one\n\nthree')).toBe(`${INDENT}one\n${INDENT}\n${INDENT}three`);
  });

  it('wraps a long line between words and loses none of them', () => {
    const words = Array.from({ length: 40 }, (_, index) => `word${index}`);
    const lines = getText(words.join(' ')).split('\n');

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every(line => line.startsWith(INDENT) && line.trimEnd().length <= 51 + INDENT.length)).toBe(true);
    expect(lines.flatMap(line => line.trim().split(' '))).toEqual(words);
  });

  it('breaks a word that is longer than a line', () => {
    const word = 'x'.repeat(130);
    const lines = getText(word).split('\n');

    expect(lines.map(line => line.length - INDENT.length)).toEqual([ 51, 51, 28 ]);
    expect(lines.map(line => line.slice(INDENT.length)).join('')).toBe(word);
  });

  it('gives a short text the smallest width', () => {
    const text = getText('Note');

    expect(getGeneratedCommentDimensions(text, textRenderer)).toEqual({ width: 100, height: getHeight(text, 100) });
  });

  it.each([
    [ 'one line', 'A synthetic note of one line' ],
    [ 'several lines', 'A synthetic note\nwith a second and longer line\nand a third' ],
    [ 'wrapped lines', 'synthetic note '.repeat(20) ]
  ])('takes the smallest width that needs no more height: %s', (_label, source) => {
    const text = getText(source);
    const { width, height } = getGeneratedCommentDimensions(text, textRenderer);

    expect(width).toBeGreaterThan(100);
    expect(width).toBeLessThan(350);
    expect(height).toBe(getHeight(text, 350));
    expect(getHeight(text, width)).toBe(height);
    expect(getHeight(text, width - 1)).toBeGreaterThan(height);
  });

  it('is never wider than 350', () => {
    const text = `${INDENT}${'x'.repeat(200)}`;

    expect(getGeneratedCommentDimensions(text, textRenderer).width).toBeLessThanOrEqual(350);
  });
});
