// @vitest-environment jsdom

import '../helpers/jsdom-canvas-text.js';
import { afterEach, describe, expect, it } from 'vitest';
import { isGeneratedComment } from '../../src/diagram/generated-comment.js';
import { getAnnotations, isValidId } from '../../src/services/AnnotationHelper.js';
import { buildDiagram, createDiagramModeler, installSvgStubs } from '../helpers/diagram.js';

installSvgStubs();

// bpmn-js copies the data of an element as the descriptor describes it. These
// tests use its clipboard and its type change, not the services of the package.
const DIAGRAM = buildDiagram({
  process: {
    nodes: [
      { id: 'Task', bounds: [ 100, 100, 100, 80 ], note: 'Synthetic note' },
      { id: 'Other', bounds: [ 300, 100, 100, 80 ] }
    ]
  }
});

let modeler;

const get = id => modeler.get('elementRegistry').get(id);
const all = filter => modeler.get('elementRegistry').getAll().filter(filter);
const comments = () => all(element => isGeneratedComment(element.businessObject));
const badges = element => modeler.get('elementRegistry').getGraphics(element).querySelectorAll('.mt-badge');

const commentsOf = target => [ ...target.incoming, ...target.outgoing ]
  .map(connection => connection.source === target ? connection.target : connection.source)
  .filter(element => isGeneratedComment(element.businessObject));

/** What an annotation says, without the objects that hold it. */
const contentOf = annotation => ({
  text: annotation.text,
  codings: annotation.codings.map(({ system, code, display, version }) => ({ system, code, display, version }))
});

function copyAndPaste(element) {
  const copyPaste = modeler.get('copyPaste');
  copyPaste.copy([ element ]);
  return copyPaste
    .paste({ element: modeler.get('canvas').getRootElement(), point: { x: 600, y: 400 } })
    .find(pasted => pasted.type === element.type);
}

afterEach(() => {
  modeler?.destroy();
  modeler = undefined;
  document.body.innerHTML = '';
});

describe('copy, paste and type change of annotated elements', () => {
  it('pastes a copy with an annotation of its own and removes it on undo', async () => {
    modeler = await createDiagramModeler(DIAGRAM);
    const task = get('Task');
    const [ original ] = getAnnotations(task.businessObject);

    const copy = copyAndPaste(task);

    expect(copy).not.toBe(task);
    const annotations = getAnnotations(copy.businessObject);
    expect(annotations).toHaveLength(1);
    const [ copied ] = annotations;
    expect(copied).not.toBe(original);
    expect(copied.$parent.$parent.$parent).toBe(copy.businessObject);
    expect(contentOf(copied)).toEqual({
      text: 'Synthetic note',
      codings: [ { system: 'http://example.org/synthetic', code: 'Task', display: 'Synthetic term', version: undefined } ]
    });
    expect(copied.codings[0]).not.toBe(original.codings[0]);
    expect(isValidId(copied.id)).toBe(true);
    expect(badges(copy)).toHaveLength(1);
    // The original is untouched.
    expect(getAnnotations(task.businessObject)).toEqual([ original ]);
    expect(contentOf(original)).toEqual(contentOf(copied));

    modeler.get('commandStack').undo();

    expect(get(copy.id)).toBeUndefined();
    expect(all(element => element.type === 'bpmn:Task').map(element => element.id)).toEqual([ 'Task', 'Other' ]);
    expect(getAnnotations(task.businessObject)).toEqual([ original ]);
  });

  it('keeps the annotation and one comment when the type changes', async () => {
    modeler = await createDiagramModeler(DIAGRAM);
    modeler.get('terminologyCommentVisibility').setVisible(true);
    const task = get('Task');
    const [ original ] = getAnnotations(task.businessObject);
    const content = contentOf(original);
    expect(commentsOf(task)).toHaveLength(1);

    const userTask = modeler.get('bpmnReplace').replaceElement(task, { type: 'bpmn:UserTask' });

    expect(userTask.type).toBe('bpmn:UserTask');
    expect(getAnnotations(userTask.businessObject)).toHaveLength(1);
    expect(contentOf(getAnnotations(userTask.businessObject)[0])).toEqual(content);
    expect(getAnnotations(userTask.businessObject)[0].id).toBe(original.id);
    expect(commentsOf(userTask)).toHaveLength(1);
    expect(comments()).toHaveLength(1);
    expect(badges(userTask)).toHaveLength(1);

    modeler.get('commandStack').undo();

    const restored = get('Task');
    expect(restored.type).toBe('bpmn:Task');
    expect(getAnnotations(restored.businessObject)).toEqual([ original ]);
    expect(contentOf(original)).toEqual(content);
    expect(commentsOf(restored)).toHaveLength(1);
    expect(comments()).toHaveLength(1);
  });

  it('pastes a copy with a comment of its own and removes both in one undo step', async () => {
    modeler = await createDiagramModeler(DIAGRAM);
    modeler.get('terminologyCommentVisibility').setVisible(true);
    const task = get('Task');
    const shapes = () => all(element => !element.waypoints && !element.labelTarget).length;
    const before = { comments: comments().length, shapes: shapes() };
    expect(before.comments).toBe(1);

    const copy = copyAndPaste(task);

    expect(commentsOf(copy)).toHaveLength(1);
    expect(commentsOf(copy)[0]).not.toBe(commentsOf(task)[0]);
    expect(comments()).toHaveLength(before.comments + 1);

    modeler.get('commandStack').undo();

    expect(get(copy.id)).toBeUndefined();
    expect(comments()).toHaveLength(before.comments);
    expect(commentsOf(task)).toHaveLength(1);
    expect(shapes()).toBe(before.shapes);
  });
});
