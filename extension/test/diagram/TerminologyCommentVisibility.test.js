// @vitest-environment jsdom

import '../helpers/jsdom-canvas-text.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isGeneratedComment } from '../../src/diagram/generated-comment.js';
import { TERMINOLOGY_ERROR_EVENT } from '../../src/properties-panel/error-contract.js';
import { getAnnotations } from '../../src/services/AnnotationHelper.js';
import { deleteAnnotation, saveAnnotation } from '../../src/services/AnnotationModeling.js';
import { buildDiagram, createDiagramModeler, installSvgStubs } from '../helpers/diagram.js';

installSvgStubs();

let modeler;

const get = id => modeler.get('elementRegistry').get(id);
const all = filter => modeler.get('elementRegistry').getAll().filter(filter);
const switchComments = visible => modeler.get('terminologyCommentVisibility').setVisible(visible);
const isVisible = () => modeler.get('terminologyCommentVisibility').isVisible();
const comments = () => all(element => isGeneratedComment(element.businessObject));
const exportXml = async () => (await modeler.saveXML({ format: true })).xml;
const boundsOf = ({ x, y, width, height }) => ({ x, y, width, height });

const boundsById = () => new Map(all(element => Number.isFinite(element.x))
  .map(element => [ element.id, boundsOf(element) ]));

const commentsOf = id => {
  const target = get(id);
  return [ ...target.incoming, ...target.outgoing ]
    .map(connection => connection.source === target ? connection.target : connection.source)
    .filter(element => isGeneratedComment(element.businessObject));
};

function overlaps(first, second) {
  return first.x < second.x + second.width
    && first.x + first.width > second.x
    && first.y < second.y + second.height
    && first.y + first.height > second.y;
}

function contains(outer, inner) {
  return inner.x >= outer.x
    && inner.y >= outer.y
    && inner.x + inner.width <= outer.x + outer.width
    && inner.y + inner.height <= outer.y + outer.height;
}

/** Shapes covered by a generated comment, apart from areas such as pools and lanes. */
function coveredShapes() {
  return comments().flatMap(comment => all(element =>
    element !== comment
      && !element.waypoints
      && element.width > 0
      && ![ 'bpmn:Participant', 'bpmn:Lane', 'bpmn:Group' ].includes(element.type)
      && !contains(element, comment)
      && overlaps(comment, element)
  ).map(element => element.id));
}

function expectOneCommentPerAnnotation() {
  const targets = all(element =>
    !element.labelTarget && getAnnotations(element.businessObject).length > 0);
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    expect(commentsOf(target.id), target.id).toHaveLength(1);
  }
  expect(comments()).toHaveLength(targets.length);
}

function annotate(id, text) {
  const element = get(id);
  const [ annotation ] = getAnnotations(element.businessObject);
  return saveAnnotation(
    element, modeler.get('moddle'), modeler.get('modeling'),
    { id: `${id}_annotation`, text, codings: [] }, annotation || null
  );
}

// Decimals: bpmn-js rounds bounds on import and writes the rounded values as
// soon as it moves a shape.
const LANES = {
  pools: [ {
    id: 'Pool',
    bounds: [ 100, 80, 900, 300 ],
    lanes: [
      { id: 'Lane_A', bounds: [ 130, 80, 870, 150 ], nodes: [ 'Start', 'Task_A' ] },
      { id: 'Lane_B', bounds: [ 130, 230, 870, 150 ], nodes: [ 'Task_B' ] }
    ],
    nodes: [
      { id: 'Start', type: 'startEvent', name: 'Synthetic start', bounds: [ 180, 137, 36, 36 ], label: [ 160.4, 180.6, 77, 14 ] },
      { id: 'Task_A', bounds: [ 300, 115, 100, 80 ], note: 'Synthetic note A' },
      { id: 'Task_B', bounds: [ 480, 265, 100, 80 ], note: 'Synthetic note B' }
    ],
    flows: [
      { id: 'Flow_1', from: 'Start', to: 'Task_A', waypoints: [ [ 216, 155 ], [ 300, 155 ] ] },
      { id: 'Flow_2', from: 'Task_A', to: 'Task_B', waypoints: [ [ 400, 155 ], [ 440, 155 ], [ 440, 305 ], [ 480, 305 ] ] }
    ]
  } ]
};

/** Tasks in rows close to each other, so comments need additional space. */
function denseRow(id, y, options = {}) {
  const nodes = [ 0, 1, 2, 3, 4, 5 ].map(index => ({
    id: `${id}_${index}`,
    bounds: [ 160.5 + index * 130, y + 20, 100, 80 ],
    note: options.annotated?.includes(index) ? `Synthetic note ${id} ${index}` : undefined
  }));
  return {
    id,
    bounds: [ 100, y, 860, 120 ],
    nodes,
    flows: nodes.slice(1).map((node, index) => ({
      id: `${id}_flow_${index}`,
      from: nodes[index].id,
      to: node.id,
      waypoints: [ [ 260.5 + index * 130, y + 60 ], [ 290.5 + index * 130, y + 60 ] ]
    })),
    ...options.pool
  };
}

const DENSE = {
  pools: [
    denseRow('Upper', 80, { annotated: [ 0, 2, 5 ] }),
    denseRow('Lower', 260, { annotated: [ 1, 2 ] })
  ],
  messageFlows: [
    { id: 'Message_1', from: 'Upper_1', to: 'Lower_1', waypoints: [ [ 340.5, 180 ], [ 340.5, 280 ] ] },
    { id: 'Message_2', from: 'Lower_3', to: 'Upper_3', waypoints: [ [ 600.5, 280 ], [ 600.5, 180 ] ] },
    { id: 'Message_3', from: 'Upper_4', to: 'Lower_4', waypoints: [ [ 730.5, 180 ], [ 730.5, 280 ] ] }
  ]
};

/** Shapes other than pools that one of these shapes lies on. */
const coveredBy = shapes => shapes.flatMap(shape => all(element =>
  element !== shape && !element.waypoints && element.width > 0
    && element.type !== 'bpmn:Participant' && overlaps(shape, element)
).map(element => element.id));

/**
 * Text annotations in a free position near their element, below its own comment
 * or below the pool; nothing is moved for them. With a marker they are comments
 * of another extension, as the FHIR mapping extension places them.
 */
function addNotes(ids, marker) {
  const moddle = modeler.get('moddle');
  const modeling = modeler.get('modeling');

  return ids.map(id => {
    const target = get(id);
    const candidates = [ 66, 110 ].map(offset => ({
      x: target.x + target.width + 30, y: target.y + offset, width: 200, height: 24
    }));
    const businessObject = moddle.create('bpmn:TextAnnotation', {
      text: `Synthetic mapping ${id}`,
      extensionElements: marker && moddle.create('bpmn:ExtensionElements', {
        values: [ moddle.createAny(marker, 'http://example.org/other-extension') ]
      })
    });
    const note = modeling.createShape(
      { type: 'bpmn:TextAnnotation', businessObject },
      candidates.find(bounds => !coveredBy([ bounds ]).length),
      modeler.get('canvas').getRootElement(), { autoResize: false }
    );
    modeling.connect(target, note, { type: 'bpmn:Association' });
    return note;
  });
}

afterEach(() => {
  modeler?.destroy();
  modeler = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('generated comment placement', () => {
  it('places comments of elements in lanes without inserting space that is not needed', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    const pool = boundsOf(get('Pool'));

    switchComments(true);

    expectOneCommentPerAnnotation();
    expect(isVisible()).toBe(true);
    expect(coveredShapes()).toEqual([]);
    expect(boundsOf(get('Pool'))).toEqual(pool);
    comments().forEach(comment => expect(contains(pool, comment)).toBe(true));
  });

  it('places comments of elements in nested lanes', async () => {
    modeler = await createDiagramModeler(buildDiagram({
      pools: [ {
        id: 'Pool',
        bounds: [ 100, 80, 700, 300 ],
        lanes: [ {
          id: 'Outer',
          bounds: [ 130, 80, 670, 300 ],
          note: 'Synthetic outer lane',
          lanes: [
            { id: 'Inner_A', bounds: [ 160, 80, 640, 150 ], nodes: [ 'Task_A' ], note: 'Synthetic inner lane' },
            { id: 'Inner_B', bounds: [ 160, 230, 640, 150 ], nodes: [ 'Task_B' ] }
          ]
        } ],
        nodes: [
          { id: 'Task_A', bounds: [ 220, 115, 100, 80 ], note: 'Synthetic note A' },
          { id: 'Task_B', bounds: [ 220, 265, 100, 80 ], note: 'Synthetic note B' }
        ]
      } ]
    }));

    switchComments(true);

    expectOneCommentPerAnnotation();
    expect(coveredShapes()).toEqual([]);
    expect(contains(get('Pool'), commentsOf('Task_A')[0])).toBe(true);
    for (const lane of [ 'Outer', 'Inner_A' ]) {
      expect(overlaps(get('Pool'), commentsOf(lane)[0])).toBe(false);
    }
  });

  it('places comments of lanes and pools beside the pool and keeps them on re-import', async () => {
    const diagram = structuredClone(LANES);
    diagram.pools[0].note = 'Synthetic pool note';
    diagram.pools[0].lanes.forEach(lane => {
      lane.note = `Synthetic note ${lane.id}`;
    });
    modeler = await createDiagramModeler(buildDiagram(diagram));

    switchComments(true);

    expectOneCommentPerAnnotation();
    expect(coveredShapes()).toEqual([]);
    for (const id of [ 'Pool', 'Lane_A', 'Lane_B' ]) {
      const [ comment ] = commentsOf(id);
      expect(comment.x).toBeGreaterThan(get('Pool').x + get('Pool').width);
      expect(comment.businessObject.$parent.$type).toBe('bpmn:Collaboration');
    }

    const { warnings } = await modeler.importXML(await exportXml());
    expect(warnings).toEqual([]);
    expect(isVisible()).toBe(true);
    expectOneCommentPerAnnotation();
  });

  it('places the comment of a vertical lane below the pool', async () => {
    modeler = await createDiagramModeler(buildDiagram({
      pools: [ {
        id: 'Pool',
        vertical: true,
        bounds: [ 100, 80, 400, 600 ],
        lanes: [
          { id: 'Lane_A', bounds: [ 100, 110, 200, 570 ], nodes: [ 'Task_A' ], note: 'Synthetic lane' },
          { id: 'Lane_B', bounds: [ 300, 110, 200, 570 ], nodes: [ 'Task_B' ] }
        ],
        nodes: [
          { id: 'Task_A', bounds: [ 150, 160, 100, 80 ], note: 'Synthetic note A' },
          { id: 'Task_B', bounds: [ 350, 160, 100, 80 ], note: 'Synthetic note B' }
        ]
      } ]
    }));

    switchComments(true);

    expectOneCommentPerAnnotation();
    expect(coveredShapes()).toEqual([]);
    expect(commentsOf('Lane_A')[0].y).toBeGreaterThan(get('Pool').y + get('Pool').height);
  });

  it('places comments between message flows that cross two pools', async () => {
    modeler = await createDiagramModeler(buildDiagram({
      pools: [
        {
          id: 'Upper',
          bounds: [ 100, 80, 500, 160 ],
          nodes: [
            { id: 'Upper_1', bounds: [ 160, 120, 100, 80 ], note: 'Synthetic note 1' },
            { id: 'Upper_2', bounds: [ 290, 120, 100, 80 ] }
          ]
        },
        {
          id: 'Lower',
          bounds: [ 100, 300, 500, 160 ],
          nodes: [
            { id: 'Lower_1', bounds: [ 160, 340, 100, 80 ], note: 'Synthetic note 2' },
            { id: 'Lower_2', bounds: [ 290, 340, 100, 80 ] }
          ]
        }
      ],
      messageFlows: [
        { id: 'Message_1', from: 'Upper', to: 'Lower_1', waypoints: [ [ 275, 240 ], [ 275, 320 ], [ 230, 320 ], [ 230, 340 ] ] },
        { id: 'Message_2', from: 'Lower_2', to: 'Upper_2', waypoints: [ [ 340, 340 ], [ 340, 200 ] ] },
        { id: 'Message_3', from: 'Upper_2', to: 'Lower', waypoints: [ [ 380, 200 ], [ 380, 300 ] ], note: 'Synthetic message' }
      ]
    }));

    switchComments(true);

    expectOneCommentPerAnnotation();
    expect(coveredShapes()).toEqual([]);
    // Space is inserted across the whole diagram, so straight flows stay straight.
    expect(new Set(get('Message_2').waypoints.map(point => point.x)).size).toBe(1);
  });

  it('places the comment of a message flow inside a pool that it crosses', async () => {
    modeler = await createDiagramModeler(buildDiagram({
      pools: [ 0, 1, 2 ].map(index => ({
        id: `Pool_${index}`,
        bounds: [ 100, 80 + index * 260, 2000, 240 ],
        nodes: [ { id: `Task_${index}`, bounds: [ index === 1 ? 160 : 400, 160 + index * 260, 100, 80 ] } ]
      })),
      messageFlows: [ {
        id: 'Message', from: 'Task_0', to: 'Task_2', waypoints: [ [ 450, 240 ], [ 450, 680 ] ], note: 'Synthetic message'
      } ]
    }));
    const xml = await exportXml();

    switchComments(true);

    expectOneCommentPerAnnotation();
    expect(contains(get('Pool_1'), commentsOf('Message')[0])).toBe(true);
    expect(coveredShapes()).toEqual([]);
    switchComments(false);
    expect(await exportXml()).toBe(xml);
  });

  it('inserts space in dense pools and keeps connections docked', async () => {
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const { width } = get('Upper');

    switchComments(true);

    expectOneCommentPerAnnotation();
    expect(coveredShapes()).toEqual([]);
    expect(get('Upper').width).toBeGreaterThan(width);
    for (const connection of all(element => element.type === 'bpmn:SequenceFlow')) {
      const { source, target, waypoints } = connection;
      expect(waypoints[0].x).toBeCloseTo(source.x + source.width, -0.5);
      expect(waypoints.at(-1).x).toBeCloseTo(target.x, -0.5);
    }
  });

  it('uses the least covering position, without useless space, when nothing is free', async () => {
    const diagram = structuredClone(LANES);
    // Higher than the whole pool: no amount of horizontal space can help.
    delete diagram.pools[0].nodes[2].note;
    diagram.pools[0].nodes[1].note = Array(140).fill('synthetic clinical note').join(' ');
    modeler = await createDiagramModeler(buildDiagram(diagram));
    const pool = boundsOf(get('Pool'));

    switchComments(true);

    expectOneCommentPerAnnotation();
    expect(commentsOf('Task_A')[0].height).toBeGreaterThan(pool.height);
    expect(boundsOf(get('Pool'))).toEqual(pool);
  });

  it('inserts space for an element in an expanded subprocess', async () => {
    modeler = await createDiagramModeler(buildDiagram({
      process: {
        nodes: [
          {
            id: 'Sub', type: 'subProcess', bounds: [ 100, 100, 180, 200 ],
            content: { nodes: [ { id: 'Inner', bounds: [ 130, 160, 100, 80 ], note: 'Synthetic note' } ] }
          },
          { id: 'Next', bounds: [ 320, 160, 100, 80 ] },
          { id: 'Boundary', type: 'boundaryEvent', host: 'Sub', bounds: [ 262, 182, 36, 36 ] }
        ],
        flows: [ { id: 'Flow', from: 'Sub', to: 'Next', waypoints: [ [ 280, 200 ], [ 320, 200 ] ] } ]
      }
    }));
    const xml = await exportXml();

    switchComments(true);

    expectOneCommentPerAnnotation();
    expect(contains(get('Sub'), commentsOf('Inner')[0])).toBe(true);
    expect(overlaps(get('Sub'), get('Next'))).toBe(false);
    expect(get('Boundary').x + 18).toBe(get('Sub').x + get('Sub').width);
    switchComments(false);
    expect(await exportXml()).toBe(xml);
  });

  it('moves the label of a connection with the part of the line next to it', async () => {
    // The space for the comment is inserted between the ends of the flow. The
    // label lies near the right end, so it moves as far as the right task.
    const xml = buildDiagram({
      process: {
        nodes: [
          {
            id: 'Sub', type: 'subProcess', bounds: [ 100, 100, 260, 200 ],
            content: { nodes: [ { id: 'Inner', bounds: [ 130, 150, 100, 80 ], note: 'Synthetic note beside the task' } ] }
          },
          { id: 'Left', bounds: [ 100, 400, 100, 80 ] },
          { id: 'Right', bounds: [ 700, 400, 100, 80 ] }
        ],
        flows: [ { id: 'Flow', from: 'Left', to: 'Right', waypoints: [ [ 200, 440 ], [ 700, 440 ] ] } ]
      }
    })
      .replace('id="Flow"', 'id="Flow" name="Synthetic"')
      .replace('</bpmndi:BPMNEdge>', `<bpmndi:BPMNLabel>
        <dc:Bounds x="620" y="450" width="50" height="14" /></bpmndi:BPMNLabel></bpmndi:BPMNEdge>`);
    modeler = await createDiagramModeler(xml);
    const before = { label: get('Flow_label').x, right: get('Right').x };

    switchComments(true);

    const moved = get('Right').x - before.right;
    expect(moved).toBeGreaterThan(0);
    expect(get('Flow_label').x - before.label).toBe(moved);
  });
});

describe('failures while changing generated comments', () => {
  it.each([
    [ 'planning', () => {
      const textRenderer = modeler.get('textRenderer');
      const { getTextAnnotationBounds } = textRenderer;
      let calls = 0;
      vi.spyOn(textRenderer, 'getTextAnnotationBounds').mockImplementation((...args) => {
        if (++calls > 12) {
          throw new Error('synthetic failure');
        }
        return getTextAnnotationBounds.apply(textRenderer, args);
      });
      return () => vi.restoreAllMocks();
    } ],
    [ 'adding a shape', () => {
      let added = 0;
      const fail = () => {
        if (++added === 3) {
          throw new Error('synthetic failure');
        }
      };
      modeler.get('eventBus').on('shape.added', fail);
      return () => modeler.get('eventBus').off('shape.added', fail);
    } ],
    [ 'adding a connection', () => {
      let added = 0;
      const fail = () => {
        if (++added === 2) {
          throw new Error('synthetic failure');
        }
      };
      modeler.get('eventBus').on('connection.add', fail);
      return () => modeler.get('eventBus').off('connection.add', fail);
    } ],
    [ 'starting the command', () => {
      const fail = () => {
        throw new Error('synthetic failure');
      };
      const event = 'commandStack.terminologyComments.update.preExecute';
      modeler.get('eventBus').on(event, fail);
      return () => modeler.get('eventBus').off(event, fail);
    } ]
  ])('leaves diagram, history and switch as they were when %s fails', async (_, inject) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    modeler.get('modeling').moveShape(get('Upper_5'), { x: 10, y: 0 });
    modeler.get('commandStack').undo();
    const xml = await exportXml();
    const elements = all(() => true);
    const events = [];
    modeler.get('eventBus').on('terminology.comments.changed', ({ visible }) => events.push(visible));
    const release = inject();
    const create = vi.spyOn(modeler.get('bpmnFactory'), 'create');

    expect(() => switchComments(true)).toThrow('synthetic failure');
    expect(await exportXml()).toBe(xml);

    expect(all(() => true)).toEqual(elements);
    const planned = create.mock.results.map(result => result.value)
      .filter(({ $type }) => [ 'bpmn:TextAnnotation', 'bpmn:Association' ].includes($type));
    expect(planned.length).toBeGreaterThan(0);
    planned.forEach(({ id }) => expect(modeler.get('moddle').ids.assigned(id)).toBe(false));
    expect(isVisible()).toBe(false);
    expect(events).toEqual([ false ]);
    expect(modeler.get('commandStack').canUndo()).toBe(false);
    expect(modeler.get('commandStack').canRedo()).toBe(true);

    release();
    switchComments(true);
    expectOneCommentPerAnnotation();
    expect(isVisible()).toBe(true);
    switchComments(false);
    expect(await exportXml()).toBe(xml);
  });

  it('keeps all comments when switching off fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const original = await exportXml();
    switchComments(true);
    const xml = await exportXml();
    let removed = 0;
    const fail = () => {
      if (++removed === 2) {
        throw new Error('synthetic failure');
      }
    };
    modeler.get('eventBus').on('shape.remove', fail);

    expect(() => switchComments(false)).toThrow('synthetic failure');

    expect(await exportXml()).toBe(xml);
    expect(isVisible()).toBe(true);
    switchComments(false);
    expect(await exportXml()).toBe(original);
  });

  it('keeps the annotation of the user when its comment cannot be refreshed', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    modeler = await createDiagramModeler(buildDiagram(LANES));
    switchComments(true);
    const errors = [];
    modeler.get('eventBus').on(TERMINOLOGY_ERROR_EVENT, event => errors.push(event));
    vi.spyOn(modeler.get('textRenderer'), 'getTextAnnotationBounds').mockImplementation(() => {
      throw new Error('synthetic failure');
    });

    annotate('Task_A', 'Changed synthetic note');

    expect(getAnnotations(get('Task_A').businessObject)[0].text).toBe('Changed synthetic note');
    expect(commentsOf('Task_A')).toHaveLength(1);
    expect(errors).toMatchObject([ { operation: 'refreshComments', element: get('Task_A') } ]);
    expect(consoleError).toHaveBeenCalled();

    vi.restoreAllMocks();
    annotate('Task_A', 'Changed synthetic note again');
    expect(commentsOf('Task_A')[0].businessObject.text).toContain('note again');
  });
});

describe('undo and redo of the comment switch', () => {
  it('makes switching on and off one step each and keeps the switch in line', async () => {
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const commandStack = modeler.get('commandStack');
    const events = [];
    modeler.get('eventBus').on('terminology.comments.changed', ({ visible }) => events.push(visible));
    const off = await exportXml();

    switchComments(true);
    const on = await exportXml();
    commandStack.undo();
    expect(await exportXml()).toBe(off);
    expect(isVisible()).toBe(false);
    expect(commandStack.canUndo()).toBe(false);

    commandStack.redo();
    expect(await exportXml()).toBe(on);
    expect(isVisible()).toBe(true);
    expect(commandStack.canRedo()).toBe(false);

    switchComments(false);
    expect(await exportXml()).toBe(off);
    commandStack.undo();
    expect(await exportXml()).toBe(on);
    expect(isVisible()).toBe(true);
    commandStack.redo();
    expect(await exportXml()).toBe(off);
    expect(isVisible()).toBe(false);

    expect(events).toEqual([ true, false, true, false, true, false ]);
  });

  it('undoes a changed annotation and its comment in one step', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    switchComments(true);
    const before = await exportXml();

    annotate('Task_A', 'A completely different synthetic note');
    const after = await exportXml();
    expect(commentsOf('Task_A')[0].businessObject.text).toContain('different');

    modeler.get('commandStack').undo();
    expect(await exportXml()).toBe(before);
    modeler.get('commandStack').redo();
    expect(await exportXml()).toBe(after);
  });

  it('remembers the switch without any annotation', async () => {
    const diagram = structuredClone(LANES);
    diagram.pools[0].nodes.forEach(node => delete node.note);
    modeler = await createDiagramModeler(buildDiagram(diagram));
    const commandStack = modeler.get('commandStack');

    switchComments(true);
    annotate('Task_A', 'Synthetic note');
    expect(commentsOf('Task_A')).toHaveLength(1);

    commandStack.undo();
    expect(comments()).toHaveLength(0);
    expect(isVisible()).toBe(true);
    commandStack.undo();
    expect(isVisible()).toBe(false);
    commandStack.redo();
    commandStack.redo();
    expect(isVisible()).toBe(true);
    expect(commentsOf('Task_A')).toHaveLength(1);
  });

  it('is off after the import of a diagram without comments', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    switchComments(true);
    expect(isVisible()).toBe(true);
    const announced = [];
    modeler.get('eventBus').on('terminology.comments.changed', event => announced.push(event.visible));

    const diagram = structuredClone(LANES);
    diagram.pools[0].nodes.forEach(node => delete node.note);
    await modeler.importXML(buildDiagram(diagram));

    expect(comments()).toHaveLength(0);
    expect(isVisible()).toBe(false);
    expect(announced.at(-1)).toBe(false);
  });
});

describe('layout after switching comments off', () => {
  it.each([ [ 'lanes', LANES ], [ 'dense pools', DENSE ] ])(
    'exports the same XML after switching on and off three times (%s)',
    async (_, diagram) => {
      modeler = await createDiagramModeler(buildDiagram(diagram));
      const xml = await exportXml();
      const positions = [];

      for (let round = 0; round < 3; round++) {
        switchComments(true);
        positions.push(comments().map(boundsOf));
        switchComments(false);
        expect(await exportXml()).toBe(xml);
      }
      expect(positions[1]).toEqual(positions[0]);
      expect(positions[2]).toEqual(positions[0]);
    }
  );

  it('restores decimals of an external label that was moved', async () => {
    const pool = denseRow('Row', 80, { annotated: [ 0 ] });
    pool.bounds = [ 100, 80, 960, 120 ];
    pool.nodes.push({
      id: 'End', type: 'endEvent', name: 'Synthetic end', bounds: [ 960, 122, 36, 36 ], label: [ 945.4, 165.6, 66, 14 ]
    });
    modeler = await createDiagramModeler(buildDiagram({ pools: [ pool ] }));
    const xml = await exportXml();
    expect(xml).toContain('x="945.4"');

    switchComments(true);
    expect(get('End').x).toBeGreaterThan(960);
    switchComments(false);

    expect(await exportXml()).toBe(xml);
  });

  it('keeps text annotations of the user', async () => {
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const modeling = modeler.get('modeling');
    const note = modeling.createShape(
      { type: 'bpmn:TextAnnotation' }, { x: 1100, y: 60 }, modeler.get('canvas').getRootElement()
    );
    modeling.connect(get('Upper_5'), note, { type: 'bpmn:Association' });
    const xml = await exportXml();

    switchComments(true);
    switchComments(false);

    expect(get(note.id)).toBe(note);
    expect(await exportXml()).toBe(xml);
  });

  it('keeps shapes that were moved, added and deleted in between', async () => {
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const modeling = modeler.get('modeling');
    const before = boundsById();
    switchComments(true);

    modeling.moveShape(get('Upper_4'), { x: 10, y: 5 });
    modeling.removeElements([ get('Lower_4') ]);
    const added = modeling.createShape(
      { type: 'bpmn:TextAnnotation' }, { x: get('Lower').x + get('Lower').width + 200, y: 320 },
      modeler.get('canvas').getRootElement()
    );
    const gap = added.x - get('Lower').x - get('Lower').width;
    switchComments(false);

    expect(get('Upper_4').x).toBe(before.get('Upper_4').x + 10);
    expect(get('Upper_4').y).toBe(before.get('Upper_4').y + 5);
    expect(get('Lower_4')).toBeUndefined();
    expect(added.x - get('Lower').x - get('Lower').width).toBe(gap);
    for (const [ id, bounds ] of before) {
      if (get(id) && id !== 'Upper_4') {
        expect(boundsOf(get(id)), id).toEqual(bounds);
      }
    }
  });

  it('keeps the size of a pool that was resized in between', async () => {
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const { width } = get('Upper');
    const { width: lowerWidth } = get('Lower');
    switchComments(true);

    const pool = get('Upper');
    modeler.get('modeling').resizeShape(pool, { ...boundsOf(pool), width: pool.width + 70 });
    switchComments(false);

    expect(get('Upper').width).toBe(width + 70);
    expect(get('Lower').width).toBe(lowerWidth);
    switchComments(true);
    switchComments(false);
    expect(get('Upper').width).toBe(width + 70);
  });

  it('does not narrow a pool that was extended beside space of a longer pool', async () => {
    const short = denseRow('Short', 80);
    const long = denseRow('Long', 260);
    long.bounds = [ 100, 260, 1290, 120 ];
    long.nodes.push(
      { id: 'Long_6', bounds: [ 1110, 280, 100, 80 ], note: 'Synthetic note' },
      { id: 'Long_7', bounds: [ 1240, 280, 100, 80 ] }
    );
    modeler = await createDiagramModeler(buildDiagram({ pools: [ short, long ] }));
    const pool = get('Short');
    const { x: neighbourX } = get('Long_7');
    switchComments(true);
    expect(get('Long_7').x).toBeGreaterThan(neighbourX + 40);
    expect(pool.width).toBe(860);

    // Space was inserted between both tasks of the longer pool. The new right edge
    // of the short pool and a new event lie inside of it.
    const end = get('Long_7').x - 30;
    const event = modeler.get('modeling').createShape(
      { type: 'bpmn:IntermediateThrowEvent' }, { x: end - 20, y: 320 }, get('Long')
    );
    modeler.get('modeling').resizeShape(pool, { ...boundsOf(pool), width: end - 5 - pool.x });
    const extended = pool.width;
    switchComments(false);

    expect(pool.width).toBe(extended);
    expect(get('Long_7').x).toBeLessThan(end + 30);
    for (const id of [ 'Long_6', 'Long_7' ]) {
      expect(overlaps(event, get(id)), id).toBe(false);
    }
  });

  it('restores a pool that was moved as a whole at its new position', async () => {
    modeler = await createDiagramModeler(buildDiagram({ pools: DENSE.pools }));
    const before = boundsById();
    switchComments(true);

    modeler.get('modeling').moveElements([ get('Lower') ], { x: 45, y: 30 });
    switchComments(false);

    for (const [ id, bounds ] of before) {
      const [ x, y ] = id.startsWith('Lower') ? [ 45, 30 ] : [ 0, 0 ];
      expect(boundsOf(get(id)), id).toEqual({ ...bounds, x: bounds.x + x, y: bounds.y + y });
    }
  });

  it('keeps waypoints that were changed in between', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    annotate('Lane_A', 'Synthetic lane note');
    const flow = get('Flow_2');
    switchComments(true);

    const [ first, second, third, last ] = flow.waypoints;
    modeler.get('modeling').updateWaypoints(flow, [
      first, { x: 460, y: second.y }, { x: 460, y: third.y }, last
    ]);
    const waypoints = flow.waypoints.map(({ x, y }) => [ x, y ]);
    switchComments(false);

    expect(flow.waypoints.map(({ x, y }) => [ x, y ])).toEqual(waypoints);
  });

  it('leaves content inside of inserted space free of overlaps', async () => {
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const modeling = modeler.get('modeling');
    const { x: neighbourX } = get('Upper_1');
    switchComments(true);
    expect(get('Upper_1').x).toBeGreaterThan(neighbourX + 130);

    const added = modeling.createShape({ type: 'bpmn:Task' }, {
      x: get('Upper_0').x + get('Upper_0').width + 65,
      y: get('Upper_0').y + 40
    }, get('Upper'));
    switchComments(false);
    const { width } = get('Upper');

    expect(overlaps(added, get('Upper_0'))).toBe(false);
    expect(overlaps(added, get('Upper_1'))).toBe(false);
    expect(get('Upper_1').x).toBeGreaterThan(neighbourX);
    const xml = await exportXml();
    switchComments(true);
    switchComments(false);
    expect(get('Upper').width).toBe(width);
    expect(await exportXml()).toBe(xml);
  });

  it('ignores a generated comment that was moved in between', async () => {
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const xml = await exportXml();
    switchComments(true);

    modeler.get('modeling').moveElements([ commentsOf('Upper_0')[0] ], { x: 60, y: -150 });
    switchComments(false);

    expect(await exportXml()).toBe(xml);
  });

  describe('with text annotations in the inserted space', () => {
    const IDS = [ 'Upper_0', 'Upper_2', 'Lower_1' ];
    const FOREIGN_MARKER = 'x:generatedComment';
    const removeNotes = notes => modeler.get('modeling').removeElements(notes);

    beforeEach(async () => {
      modeler = await createDiagramModeler(buildDiagram(DENSE));
    });

    it.each([
      [ 'own, foreign', 'own, foreign' ],
      [ 'own, foreign', 'foreign, own' ],
      [ 'foreign, own', 'own, foreign' ],
      [ 'foreign, own', 'foreign, own' ]
    ])('restores the layout beside comments of another extension (on: %s, off: %s)', async (on, off) => {
      const xml = await exportXml();
      let foreign;
      const show = { own: () => switchComments(true), foreign: () => { foreign = addNotes(IDS, FOREIGN_MARKER); } };
      const hide = { own: () => switchComments(false), foreign: () => removeNotes(foreign) };

      on.split(', ').forEach(name => show[name]());
      off.split(', ').forEach(name => hide[name]());

      expect(await exportXml()).toBe(xml);
    });

    it('restores the layout around moved shapes beside a comment of another extension', () => {
      const before = boundsById();
      switchComments(true);
      const foreign = addNotes(IDS, FOREIGN_MARKER);
      const modeling = modeler.get('modeling');
      modeling.connect(get('Upper_flow_0'), foreign[0], { type: 'bpmn:Association' });
      modeling.moveElements([ get('Upper_0'), get('Upper_1') ], { x: 0, y: -5 });

      switchComments(false);
      removeNotes(foreign);

      before.get('Upper_0').y -= 5;
      before.get('Upper_1').y -= 5;
      expect(boundsById()).toEqual(before);
    });

    it('keeps space for text annotations of the user', () => {
      const { width } = get('Upper');
      switchComments(true);
      const notes = addNotes(IDS);

      switchComments(false);

      expect(get('Upper').width).toBeGreaterThan(width);
      expect(coveredBy(notes)).toEqual([]);
    });

    it('keeps comments of another extension free while annotations change', () => {
      switchComments(true);
      const foreign = addNotes(IDS, FOREIGN_MARKER);

      for (const text of [ 'Short', Array(12).fill('longer synthetic note').join(' '), 'Short' ]) {
        annotate('Upper_0', text);
        expect(coveredBy(foreign), text).toEqual([]);
      }
    });
  });

  it('cannot restore space that was saved with the diagram', async () => {
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const { width } = get('Upper');
    switchComments(true);
    const { width: extended } = get('Upper');

    await modeler.importXML(await exportXml());
    switchComments(false);

    expect(comments()).toHaveLength(0);
    expect(extended).toBeGreaterThan(width);
    expect(get('Upper').width).toBe(extended);
    // The space is reused and does not grow any further.
    switchComments(true);
    switchComments(false);
    expect(get('Upper').width).toBe(extended);
  });
});

describe('refreshing visible comments', () => {
  it('does not accumulate space when an annotation changes repeatedly', async () => {
    modeler = await createDiagramModeler(buildDiagram(DENSE));
    const xml = await exportXml();
    const texts = [ 'Short', Array(12).fill('longer synthetic note').join(' '), 'Medium synthetic note' ];
    switchComments(true);

    const widths = [];
    for (let round = 0; round < 4; round++) {
      texts.forEach(text => annotate('Upper_2', text));
      widths.push(get('Upper').width);
      expect(commentsOf('Upper_2')).toHaveLength(1);
      expect(coveredShapes()).toEqual([]);
    }
    expect(new Set(widths).size).toBe(1);

    const annotations = get('Upper_2').businessObject;
    annotate('Upper_2', getAnnotations(annotations)[0].text);
    switchComments(false);
    modeler.get('commandStack').undo();
    while (modeler.get('commandStack').canUndo()) {
      modeler.get('commandStack').undo();
    }
    expect(await exportXml()).toBe(xml);
  });

  it('gives inserted space back when the annotation is removed', async () => {
    const diagram = { pools: [ denseRow('Row', 80) ] };
    modeler = await createDiagramModeler(buildDiagram(diagram));
    const before = [ ...boundsById().values() ];
    switchComments(true);

    for (const id of [ 'Row_1', 'Row_3', 'Row_1' ]) {
      annotate(id, 'Synthetic note');
      expect(get('Row').width).toBeGreaterThan(860);
      deleteAnnotation(get(id), modeler.get('modeling'), getAnnotations(get(id).businessObject)[0]);
      expect(comments()).toHaveLength(0);
      expect([ ...boundsById().values() ]).toEqual(before);
    }
  });

  it('keeps the position of a comment that the user moved', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    switchComments(true);
    const [ comment ] = commentsOf('Task_B');
    modeler.get('modeling').moveElements([ comment ], { x: 90, y: 0 });

    annotate('Task_B', 'Synthetic note C');

    const [ refreshed ] = commentsOf('Task_B');
    expect(refreshed).not.toBe(comment);
    expect(refreshed.x).toBe(comment.x);
  });

  it('refreshes a comment when only spaces of the annotation changed', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    switchComments(true);

    annotate('Task_A', 'Synthetic T 2');
    annotate('Task_A', 'Synthetic T2');

    expect(commentsOf('Task_A')[0].businessObject.text).toContain('Synthetic T2');
  });

  it('keeps text the user typed into a comment until its annotation changes', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    switchComments(true);
    const [ comment ] = commentsOf('Task_A');

    modeler.get('modeling').updateProperties(comment, { text: 'Typed by the user' });
    modeler.get('modeling').moveShape(get('Task_A'), { x: 0, y: 5 });
    expect(commentsOf('Task_A').map(({ id }) => id)).toEqual([ comment.id ]);
    expect(comment.businessObject.text).toBe('Typed by the user');

    annotate('Task_A', 'Changed synthetic note');
    expect(commentsOf('Task_A')[0].businessObject.text).toContain('Changed synthetic note');
  });

  it('keeps a comment that the user associates with another element', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    const xml = await exportXml();
    switchComments(true);
    const [ comment ] = commentsOf('Task_A');

    modeler.get('modeling').connect(get('Start'), comment, { type: 'bpmn:Association' });
    expect(commentsOf('Task_A').map(({ id }) => id)).toEqual([ comment.id ]);
    expect(commentsOf('Start').map(({ id }) => id)).toEqual([ comment.id ]);

    switchComments(false);
    expect(await exportXml()).toBe(xml);
  });

  it('removes the comment together with its deleted target', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    switchComments(true);

    modeler.get('modeling').removeElements([ get('Task_A') ]);
    expectOneCommentPerAnnotation();
    expect(comments()).toHaveLength(1);

    modeler.get('commandStack').undo();
    expectOneCommentPerAnnotation();
    expect(comments()).toHaveLength(2);
  });

  it('refreshes a comment when annotations change without a command', async () => {
    modeler = await createDiagramModeler(buildDiagram(LANES));
    switchComments(true);
    const [ annotation ] = getAnnotations(get('Task_A').businessObject);

    annotation.text = 'Directly changed synthetic note';
    modeler.get('eventBus').fire('element.changed', { element: get('Task_A') });

    expect(commentsOf('Task_A')[0].businessObject.text).toContain('Directly changed');
  });
});
