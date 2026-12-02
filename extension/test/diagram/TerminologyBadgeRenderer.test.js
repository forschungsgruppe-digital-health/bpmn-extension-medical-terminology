// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import BpmnModeler from 'bpmn-js/lib/Modeler.js';
import { TerminologyRegistry } from '../../src/core/TerminologyRegistry.js';
import TerminologyBadgeModule from '../../src/diagram/index.js';
import { createTerminologyModule } from '../../src/services/TerminologyServices.js';

vi.mock('../../src/properties-panel/TerminologyPropertiesProvider.js', () => ({
  default: function MockTerminologyPropertiesProvider() {}
}));

import { createTerminologyPropertiesPanelModule } from '../../src/properties-panel/index.js';
import {
  getGeneratedCommentDimensions,
  isGeneratedComment
} from '../../src/diagram/generated-comment.js';
import TerminologyModdleDescriptor from '../../src/moddle/medical-terminology.json' with { type: 'json' };

const DIAGRAM = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" id="Defs">
  <bpmn:process id="P" isExecutable="false">
    <bpmn:task id="A" /><bpmn:task id="B" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="D"><bpmndi:BPMNPlane id="PL" bpmnElement="P">
    <bpmndi:BPMNShape id="A_di" bpmnElement="A"><dc:Bounds x="100" y="100" width="100" height="80"/></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="B_di" bpmnElement="B"><dc:Bounds x="300" y="100" width="100" height="80"/></bpmndi:BPMNShape>
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`;

// jsdom implements neither CSS.escape nor SVG layout, both used by diagram-js.
globalThis.CSS ??= { escape: (value) => String(value) };
SVGElement.prototype.getBBox ??= function() {
  return {
    x: 0,
    y: 0,
    width: Array.from(this.textContent || '').length * 6.2,
    height: 14
  };
};
SVGSVGElement.prototype.createSVGMatrix ??= () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
SVGSVGElement.prototype.createSVGTransform ??= () => ({ setMatrix() {}, setTranslate() {}, setScale() {}, setRotate() {}, matrix: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } });
globalThis.SVGMatrix ??= class SVGMatrix {};
if (!('transform' in SVGElement.prototype)) {
  Object.defineProperty(SVGElement.prototype, 'transform', {
    get() {
      return { baseVal: { consolidate: () => null, numberOfItems: 0, appendItem() {}, clear() {} } };
    }
  });
}

let modeler;

async function createModeler(additionalModules = [ TerminologyBadgeModule ]) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  modeler = new BpmnModeler({
    container,
    additionalModules,
    moddleExtensions: { mt: TerminologyModdleDescriptor }
  });
  await modeler.importXML(DIAGRAM);
}

function annotate(id, count, annotationText) {
  const moddle = modeler.get('moddle');
  const element = modeler.get('elementRegistry').get(id);

  modeler.get('commandStack').execute('element.updateModdleProperties', {
    element,
    moddleElement: element.businessObject,
    properties: {
      extensionElements: moddle.create('bpmn:ExtensionElements', {
        values: [
          moddle.create('mt:Annotations', {
            values: Array.from({ length: count }, (_, i) => moddle.create('mt:Annotation', {
              id: `a${i}`,
              text: Array.isArray(annotationText)
                ? annotationText[i]
                : i === 0 ? annotationText : undefined,
              codings: [ moddle.create('mt:Coding', {
                system: 'http://example.org/cs', code: `${i}`, display: `Term ${i}`
              }) ]
            }))
          })
        ]
      })
    }
  });
}

function gfx(id) {
  return modeler.get('elementRegistry').getGraphics(id);
}

function badgeCount(id) {
  const label = gfx(id).querySelector('.mt-badge')?.getAttribute('aria-label');
  return label?.split(' ')[0];
}

function overlaps(first, second) {
  return first.x < second.x + second.width
    && first.x + first.width > second.x
    && first.y < second.y + second.height
    && first.y + first.height > second.y;
}

function hasClearance(first, second, padding) {
  const horizontalGap = Math.max(
    second.x - (first.x + first.width),
    first.x - (second.x + second.width),
    0
  );
  const verticalGap = Math.max(
    second.y - (first.y + first.height),
    first.y - (second.y + second.height),
    0
  );

  return horizontalGap >= padding || verticalGap >= padding;
}

function overlapsConnection(shape, connection) {
  return connection.waypoints.slice(1).some((point, index) => {
    const previous = connection.waypoints[index];
    return lineIntersectsShape(previous, point, shape);
  });
}

function lineIntersectsShape(start, end, shape) {
  const bounds = {
    left: shape.x,
    right: shape.x + shape.width,
    top: shape.y,
    bottom: shape.y + shape.height
  };
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  let lower = 0;
  let upper = 1;

  for (const [ p, q ] of [
    [ -deltaX, start.x - bounds.left ],
    [ deltaX, bounds.right - start.x ],
    [ -deltaY, start.y - bounds.top ],
    [ deltaY, bounds.bottom - start.y ]
  ]) {
    if (p === 0) {
      if (q < 0) {
        return false;
      }
      continue;
    }

    const ratio = q / p;
    if (p < 0) {
      lower = Math.max(lower, ratio);
    } else {
      upper = Math.min(upper, ratio);
    }

    if (lower > upper) {
      return false;
    }
  }

  return true;
}

function addObstacle(id, bounds) {
  const moddle = modeler.get('moddle');
  const businessObject = moddle.create('bpmn:Task', { id });
  const shape = modeler.get('elementFactory').createShape({
    type: 'bpmn:Task',
    businessObject,
    width: bounds.width,
    height: bounds.height
  });

  return modeler.get('modeling').createShape(shape, {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2
  }, modeler.get('canvas').getRootElement());
}

afterEach(() => {
  modeler?.destroy();
  document.body.innerHTML = '';
});

describe('TerminologyBadgeRenderer', () => {
  it('is included with the terminology services module', async () => {
    await createModeler([
      createTerminologyModule({
        terminologyRegistry: new TerminologyRegistry()
      })
    ]);
    annotate('A', 1, 'note');

    expect(badgeCount('A')).toBe('1');
    expect(modeler.get('terminologyCommentVisibility')).toBeDefined();

    modeler.get('terminologyCommentVisibility').setVisible(true);

    expect(modeler.get('elementRegistry').getAll().filter(element =>
      isGeneratedComment(element.businessObject)
    )).toHaveLength(1);
  });

  it('draws no badge without annotations and still renders the shape', async () => {
    await createModeler();
    expect(gfx('A').querySelector('.mt-badge')).toBeNull();
    expect(gfx('A').querySelector('rect')).not.toBeNull();
  });

  it('shows the count and updates on change and undo/redo', async () => {
    await createModeler();

    annotate('A', 1);
    expect(badgeCount('A')).toBe('1');
    expect(badgeCount('B')).toBeUndefined();

    annotate('A', 3);
    expect(badgeCount('A')).toBe('3');

    modeler.get('commandStack').undo();
    expect(badgeCount('A')).toBe('1');
    modeler.get('commandStack').redo();
    expect(badgeCount('A')).toBe('3');
  });

  it('draws one badge per render with an accessible name', async () => {
    await createModeler();
    annotate('A', 2);
    annotate('A', 2);

    const badges = gfx('A').querySelectorAll('.mt-badge');
    expect(badges).toHaveLength(1);
    expect(badges[0].getAttribute('aria-label')).toBe('2 terminology annotation(s)');
  });

  it('is part of the SVG export and leaves the XML free of badge data', async () => {
    await createModeler();
    annotate('A', 1);

    const { svg } = await modeler.saveSVG();
    expect(svg).toContain('mt-badge');

    const { xml } = await modeler.saveXML();
    expect(xml).not.toContain('MT');
    expect(xml).not.toContain('mt-badge');
  });

  it('shows the badge after importing an annotated diagram', async () => {
    await createModeler();
    annotate('A', 2);
    const { xml } = await modeler.saveXML();

    await modeler.importXML(xml);
    expect(badgeCount('A')).toBe('2');
  });

  it('toggles badge visibility globally, fires change events, and updates SVG export without altering XML', async () => {
    await createModeler();
    annotate('A', 2);
    const badgeRenderer = modeler.get('terminologyBadgeRenderer');
    const eventBus = modeler.get('eventBus');
    const events = [];
    eventBus.on('terminology.badges.changed', (event) => events.push(event.visible));

    expect(badgeRenderer.isVisible()).toBe(true);
    expect(badgeCount('A')).toBe('2');

    // No-op when setting the same value.
    badgeRenderer.setVisible(true);
    expect(events).toEqual([]);

    const { xml: xmlBefore } = await modeler.saveXML();

    badgeRenderer.setVisible(false);
    expect(badgeRenderer.isVisible()).toBe(false);
    expect(events).toEqual([ false ]);
    expect(gfx('A').querySelector('.mt-badge')).toBeNull();
    expect(gfx('A').querySelector('rect')).not.toBeNull();

    const { svg: svgHidden } = await modeler.saveSVG();
    expect(svgHidden).not.toContain('mt-badge');

    const { xml: xmlHidden } = await modeler.saveXML();
    expect(xmlHidden).toBe(xmlBefore);

    // New annotations while hidden do not draw a badge.
    annotate('B', 1);
    expect(gfx('B').querySelector('.mt-badge')).toBeNull();

    badgeRenderer.setVisible(true);
    expect(badgeRenderer.isVisible()).toBe(true);
    expect(events).toEqual([ false, true ]);
    expect(badgeCount('A')).toBe('2');
    expect(badgeCount('B')).toBe('1');
  });

  it('respects showBadges: false from createTerminologyPropertiesPanelModule', async () => {
    await createModeler([
      TerminologyBadgeModule,
      createTerminologyPropertiesPanelModule({ showBadges: false })
    ]);
    const badgeRenderer = modeler.get('terminologyBadgeRenderer');

    expect(badgeRenderer.isVisible()).toBe(false);

    annotate('A', 1);
    expect(gfx('A').querySelector('.mt-badge')).toBeNull();

    badgeRenderer.setVisible(true);
    expect(badgeRenderer.isVisible()).toBe(true);
    expect(badgeCount('A')).toBe('1');
  });

  describe('comment block', () => {
    const generatedComments = () => modeler.get('elementRegistry').getAll()
      .filter(element => isGeneratedComment(element.businessObject));
    const annotationFor = (targetId) => {
      const target = modeler.get('elementRegistry').get(targetId);
      const association = [ ...target.incoming, ...target.outgoing ]
        .find(connection => connection.businessObject.$type === 'bpmn:Association');
      return association.source === target ? association.target : association.source;
    };
    const commentLines = (targetId) => annotationFor(targetId).businessObject.text.split('\n');

    it('creates real linked BPMN TextAnnotations from all annotated elements', async () => {
      await createModeler();
      annotate('A', 2);
      annotate('B', 1);

      const targetB = modeler.get('elementRegistry').get('B');
      modeler.get('modeling').moveShape(targetB, { x: -90, y: -45 });
      const visibility = modeler.get('terminologyCommentVisibility');
      visibility.setVisible(true);

      expect(generatedComments()).toHaveLength(2);
      expect(commentLines('A')).toEqual([ '\u00a0\u00a0cs: 0 – Term 0', '\u00a0\u00a0cs: 1 – Term 1' ]);
      expect(commentLines('B')).toEqual([ '\u00a0\u00a0cs: 0 – Term 0' ]);
      const registryElements = modeler.get('elementRegistry').getAll();
      for (const comment of generatedComments()) {
        const overlapping = registryElements.filter(element =>
          element !== comment
              && !element.labelTarget
              && element.width > 0
              && element.height > 0
              && overlaps(comment, element)
        );
        expect(overlapping).toEqual([]);
      }
      expect(gfx('A').querySelector('.mt-badge')).not.toBeNull();
      expect(gfx(annotationFor('A').id).querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(0, 0)');
      expect(gfx('A').querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe(`translate(${modeler.get('elementRegistry').get('A').width}, 0)`);
    });

    it('creates space when every nearby position is occupied', async () => {
      await createModeler();
      annotate('A', 1);
      const target = modeler.get('elementRegistry').get('A');
      const originalB = modeler.get('elementRegistry').get('B').x;
      const blocker = addObstacle('eastBlocker', {
        x: 224, y: -1000, width: 1000, height: 2000
      });
      const originalBlockerX = blocker.x;

      modeler.get('terminologyCommentVisibility').setVisible(true);

      const comment = annotationFor('A');
      expect(modeler.get('elementRegistry').get('B').x).toBeGreaterThan(originalB);
      expect(blocker.x).toBeGreaterThan(originalBlockerX);
      expect(overlaps(comment, blocker)).toBe(false);
      expect(overlaps(comment, target)).toBe(false);
      expect(comment.x).toBeGreaterThan(target.x + target.width);
    });

    it('avoids existing connections as well as shapes', async () => {
      await createModeler();
      annotate('A', 1);
      const elements = modeler.get('elementRegistry');
      const connection = modeler.get('modeling').connect(
        elements.get('A'),
        elements.get('B'),
        { type: 'bpmn:SequenceFlow' }
      );

      modeler.get('terminologyCommentVisibility').setVisible(true);

      expect(overlapsConnection(annotationFor('A'), connection)).toBe(false);
    });

    it('chooses a nearby position around a gateway name label', async () => {
      await createModeler();
      const modeling = modeler.get('modeling');
      const target = modeler.get('elementFactory').createShape({
        type: 'bpmn:ExclusiveGateway',
        businessObject: modeler.get('moddle').create('bpmn:ExclusiveGateway', {
          id: 'namedGateway',
          name: 'Gateway name'
        })
      });
      modeling.createShape(target, { x: 100, y: 400 }, modeler.get('canvas').getRootElement());
      const commentDimensions = getGeneratedCommentDimensions(
        '\u00a0\u00a0cs: 0 – Term 0',
        modeler.get('textRenderer')
      );
      const stepX = commentDimensions.width + 24;
      const stepY = commentDimensions.height + 24;
      const commentLeft = target.x + target.width + 24;
      modeling.updateLabel(target, 'Gateway name', {
        x: commentLeft,
        y: target.y + target.height / 2 - 5 * stepY - commentDimensions.height / 2,
        width: commentDimensions.width,
        height: 10 * stepY + commentDimensions.height
      });
      modeling.moveShape(target.label, {
        x: commentLeft - target.label.x,
        y: target.y + target.height / 2 - 5 * stepY - commentDimensions.height / 2 - target.label.y
      });
      annotate('namedGateway', 1);
      const otherElement = modeler.get('elementRegistry').get('B');
      modeling.moveShape(otherElement, { x: 400, y: 0 });

      modeler.get('terminologyCommentVisibility').setVisible(true);

      const comment = annotationFor('namedGateway');
      const gatewayName = target.label;
      expect(generatedComments()).toHaveLength(1);
      expect(overlaps(comment, gatewayName)).toBe(false);
      expect(hasClearance(comment, gatewayName, 10)).toBe(true);
      expect(comment.x - (commentLeft + commentDimensions.width)).toBeLessThan(30);
      expect(comment.y + comment.height / 2).toBe(target.y + target.height / 2);
      expect(otherElement.x).toBe(700);
    });

    it('avoids obstacles in the association path even when the comment box is clear', async () => {
      await createModeler();
      annotate('A', 1);
      const blocker = addObstacle('pathBlocker', {
        x: 205, y: 130, width: 15, height: 20
      });

      modeler.get('terminologyCommentVisibility').setVisible(true);

      const target = modeler.get('elementRegistry').get('A');
      const association = [ ...target.incoming, ...target.outgoing ]
        .find(connection => connection.businessObject.$type === 'bpmn:Association');
      expect(overlapsConnection(blocker, association)).toBe(false);
    });

    it('keeps generated comments to the right and docks the association at the marker center', async () => {
      await createModeler();
      annotate('A', 1);
      const target = modeler.get('elementRegistry').get('A');

      modeler.get('terminologyCommentVisibility').setVisible(true);

      const comment = annotationFor('A');
      const association = [ ...target.incoming, ...target.outgoing ]
        .find(connection => connection.businessObject.$type === 'bpmn:Association');
      const commentEndpoint = association.source === comment
        ? association.waypoints[0]
        : association.waypoints.at(-1);

      expect(comment.x).toBeGreaterThan(target.x + target.width);
      expect(commentEndpoint.x).toBe(comment.x);
      expect(commentEndpoint.y).toBe(comment.y + comment.height / 2);
    });

    it('includes annotation text as well as codings in the generated comment', async () => {
      await createModeler();
      annotate('A', 1, 'Clinical note');
      modeler.get('terminologyCommentVisibility').setVisible(true);

      expect(commentLines('A')).toEqual([ '\u00a0\u00a0Clinical note', '\u00a0\u00a0cs: 0 – Term 0' ]);
      expect(annotationFor('A').width).toBeLessThan(350);
    });

    it('keeps annotations in creation order, with text before each annotation coding', async () => {
      await createModeler();
      annotate('A', 2, [ 'First note', 'Second note' ]);
      modeler.get('terminologyCommentVisibility').setVisible(true);

      expect(commentLines('A')).toEqual([
        '\u00a0\u00a0First note',
        '\u00a0\u00a0cs: 0 – Term 0',
        '\u00a0\u00a0Second note',
        '\u00a0\u00a0cs: 1 – Term 1'
      ]);
    });

    it('keeps the comment width capped and renders every annotation line', async () => {
      await createModeler();
      const fullText = 'This annotation text must remain complete in the generated BPMN comment.';
      annotate('A', 8, fullText);
      modeler.get('terminologyCommentVisibility').setVisible(true);

      const comment = annotationFor('A');
      const textRenderer = modeler.get('textRenderer');
      const nineLinesHeight = textRenderer.getTextAnnotationBounds(
        { x: 0, y: 0, width: 350, height: 30 },
        Array(9).fill('\u00a0\u00a0x').join('\n')
      ).height;

      expect(comment.width).toBeLessThanOrEqual(350);
      expect(comment.height).toBeGreaterThan(nineLinesHeight);
      expect(comment.businessObject.text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim())
        .toContain(fullText);
      expect(comment.businessObject.text).not.toContain('…');
      expect(commentLines('A')).toHaveLength(10);
    });

    it('wraps long annotations without truncating their content', async () => {
      await createModeler();
      const fullText = Array(80).fill('synthetic clinical note').join(' ');
      annotate('A', 1, fullText);
      modeler.get('terminologyCommentVisibility').setVisible(true);

      const comment = annotationFor('A');
      const textRenderer = modeler.get('textRenderer');
      const fiveLinesHeight = textRenderer.getTextAnnotationBounds(
        { x: 0, y: 0, width: 350, height: 30 },
        Array(5).fill('\u00a0\u00a0x').join('\n')
      ).height;

      expect(comment.width).toBeLessThanOrEqual(350);
      expect(comment.height).toBeGreaterThan(fiveLinesHeight);
      expect(comment.businessObject.text.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim())
        .toContain(fullText);
      expect(comment.businessObject.text).not.toContain('…');
      expect(comment.businessObject.text.split('\n').every(line => line.startsWith('\u00a0\u00a0'))).toBe(true);

      const { xml } = await modeler.saveXML();
      expect(xml).toContain(`text="${fullText}"`);
    });

    it('indents every wrapped line consistently', async () => {
      await createModeler();
      const fullText = Array(30).fill('synthetic clinical note').join(' ');
      annotate('A', 1, fullText);
      modeler.get('terminologyCommentVisibility').setVisible(true);

      const comment = annotationFor('A');
      const lines = comment.businessObject.text.split('\n');
      const renderedLines = gfx(comment.id).querySelectorAll('.djs-visual > text.djs-label tspan');

      expect(lines.length).toBeGreaterThan(1);
      expect(lines.every(line => line.startsWith('\u00a0\u00a0'))).toBe(true);
      expect(new Set([ ...renderedLines ].map(line => line.getAttribute('x'))).size).toBe(1);
    });

    it('stores plain-text BPMN comments and includes them in SVG export', async () => {
      await createModeler();
      annotate('A', 1);
      modeler.get('terminologyCommentVisibility').setVisible(true);

      const { svg } = await modeler.saveSVG();
      expect(svg).toContain('cs: 0 – Term 0');

      const { xml } = await modeler.saveXML();
      expect(xml).toContain('<bpmn:textAnnotation');
      expect(xml).toContain('<bpmn:association');
      expect(xml).toContain('cs: 0 – Term 0');
      expect(xml).toContain('<mt:generatedComment');
      expect(xml).not.toContain('application/x-mt-terminology-reference');
    });

    it('renders the stored BPMN comment in a modeler without the terminology extension', async () => {
      await createModeler();
      annotate('A', 1);
      modeler.get('terminologyCommentVisibility').setVisible(true);
      const { xml } = await modeler.saveXML();

      const container = document.createElement('div');
      document.body.appendChild(container);
      const plainModeler = new BpmnModeler({ container });
      try {
        await plainModeler.importXML(xml);
        const comment = plainModeler.get('elementRegistry').getAll()
          .find(element => element.businessObject?.$type === 'bpmn:TextAnnotation');

        expect(comment.businessObject.text).toContain('cs: 0 – Term 0');
        expect(plainModeler.get('elementRegistry').getGraphics(comment).textContent)
          .toContain('cs: 0 – Term 0');
      } finally {
        plainModeler.destroy();
      }
    });

    it('regenerates generated comments from current mt data when toggled again', async () => {
      await createModeler();
      annotate('A', 1);
      const visibility = modeler.get('terminologyCommentVisibility');
      visibility.setVisible(true);
      const firstId = generatedComments()[0].id;

      visibility.setVisible(false);
      expect(generatedComments()).toHaveLength(0);
      expect(modeler.get('elementRegistry').getAll()
        .filter(element => element.businessObject?.$type === 'bpmn:Association')).toHaveLength(0);

      visibility.setVisible(true);
      expect(generatedComments()).toHaveLength(1);
      expect(generatedComments()[0].id).not.toBe(firstId);
      expect(commentLines('A')).toEqual([ '\u00a0\u00a0cs: 0 – Term 0' ]);
    });

    it('keeps comments synchronized when terminology data changes', async () => {
      await createModeler();
      annotate('A', 1);
      modeler.get('terminologyCommentVisibility').setVisible(true);

      annotate('A', 2);
      expect(generatedComments()).toHaveLength(1);
      expect(commentLines('A')).toEqual([ '\u00a0\u00a0cs: 0 – Term 0', '\u00a0\u00a0cs: 1 – Term 1' ]);

      annotate('A', 0);
      expect(generatedComments()).toHaveLength(0);
    });

    it('restores the global switch when importing generated comments', async () => {
      await createModeler();
      annotate('A', 1);
      modeler.get('terminologyCommentVisibility').setVisible(true);
      const { xml } = await modeler.saveXML();

      await modeler.importXML(xml);

      expect(modeler.get('terminologyCommentVisibility').isVisible()).toBe(true);
      expect(generatedComments()).toHaveLength(1);
      expect(commentLines('A')).toEqual([ '\u00a0\u00a0cs: 0 – Term 0' ]);
    });

    it('renders every displayed coding line', async () => {
      await createModeler();
      annotate('A', 9);
      modeler.get('terminologyCommentVisibility').setVisible(true);
      const lines = commentLines('A');
      expect(lines).toHaveLength(9);
      expect(lines.at(-1)).toBe('\u00a0\u00a0cs: 8 – Term 8');
    });

    it('renders generated comments independently when MT badges are turned off', async () => {
      await createModeler();
      annotate('A', 1, 'Clinical note');
      const badgeRenderer = modeler.get('terminologyBadgeRenderer');
      const commentVisibility = modeler.get('terminologyCommentVisibility');

      badgeRenderer.setVisible(false);
      expect(gfx('A').querySelector('.mt-badge')).toBeNull();

      commentVisibility.setVisible(true);
      expect(commentVisibility.isVisible()).toBe(true);
      expect(generatedComments()).toHaveLength(1);
      expect(commentLines('A')).toEqual([ '\u00a0\u00a0Clinical note', '\u00a0\u00a0cs: 0 – Term 0' ]);
      expect(gfx('A').querySelector('.mt-badge')).toBeNull();
      expect(gfx(annotationFor('A').id).querySelector('.mt-badge')).toBeNull();

      // Re-enabling badges restores them on both the annotated element and the generated comment.
      badgeRenderer.setVisible(true);
      expect(gfx('A').querySelector('.mt-badge')).not.toBeNull();
      expect(gfx(annotationFor('A').id).querySelector('.mt-badge')).not.toBeNull();
      expect(generatedComments()).toHaveLength(1);

      // Disabling badges again removes them from both without removing the generated comment.
      badgeRenderer.setVisible(false);
      expect(gfx('A').querySelector('.mt-badge')).toBeNull();
      expect(gfx(annotationFor('A').id).querySelector('.mt-badge')).toBeNull();
      expect(commentVisibility.isVisible()).toBe(true);
      expect(generatedComments()).toHaveLength(1);

      // Updating annotations keeps the comment in sync without adding badges.
      annotate('A', 2, [ 'Clinical note', 'Second note' ]);
      expect(generatedComments()).toHaveLength(1);
      expect(commentLines('A')).toEqual([
        '\u00a0\u00a0Clinical note',
        '\u00a0\u00a0cs: 0 – Term 0',
        '\u00a0\u00a0Second note',
        '\u00a0\u00a0cs: 1 – Term 1'
      ]);
      expect(gfx('A').querySelector('.mt-badge')).toBeNull();
      expect(gfx(annotationFor('A').id).querySelector('.mt-badge')).toBeNull();
    });
  });

  describe('sequence flows and connections', () => {
    function connectTasks(waypoints) {
      const elements = modeler.get('elementRegistry');
      const modeling = modeler.get('modeling');
      const connection = modeling.connect(
        elements.get('A'),
        elements.get('B'),
        { type: 'bpmn:SequenceFlow' }
      );
      if (waypoints) {
        modeling.updateWaypoints(connection, waypoints);
      }
      return connection;
    }

    it('places the badge slightly right of the midpoint on a sequence flow and updates on edits, moves, and toggles', async () => {
      await createModeler();
      const flow = connectTasks([
        { x: 200, y: 140 },
        { x: 300, y: 140 }
      ]);

      expect(gfx(flow.id).querySelector('.mt-badge')).toBeNull();
      expect(gfx(flow.id).querySelector('path')).not.toBeNull();

      annotate(flow.id, 2);
      expect(badgeCount(flow.id)).toBe('2');
      expect(gfx(flow.id).querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(264, 140)');

      const { svg } = await modeler.saveSVG();
      expect(svg).toContain('mt-badge');

      const { xml } = await modeler.saveXML();
      expect(xml).not.toContain('mt-badge');

      // Moving the target task stretches the flow to 200..400 (midpoint 300 -> badge at 314).
      modeler.get('modeling').moveShape(modeler.get('elementRegistry').get('B'), { x: 100, y: 0 });
      expect(gfx(flow.id).querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(314, 140)');

      modeler.get('commandStack').undo();
      expect(gfx(flow.id).querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(264, 140)');

      // Global visibility toggle hides and restores connection badges too.
      const badgeRenderer = modeler.get('terminologyBadgeRenderer');
      badgeRenderer.setVisible(false);
      expect(gfx(flow.id).querySelector('.mt-badge')).toBeNull();
      expect(gfx(flow.id).querySelector('path')).not.toBeNull();

      badgeRenderer.setVisible(true);
      expect(badgeCount(flow.id)).toBe('2');
      expect(gfx(flow.id).querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(264, 140)');
    });

    it('clamps short flows clear of the arrowhead, respects right-to-left direction, and picks the longest segment on bends', async () => {
      await createModeler();
      // Short 50px flow: midpoint 225, clamped to 250 - 22 = 228 so the arrowhead stays clear.
      const shortFlow = connectTasks([
        { x: 200, y: 140 },
        { x: 250, y: 140 }
      ]);
      annotate(shortFlow.id, 1);
      expect(gfx(shortFlow.id).querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(228, 140)');

      // Right-to-left flow (400 -> 200): midpoint 300, slightly right is 314.
      modeler.get('modeling').updateWaypoints(shortFlow, [
        { x: 400, y: 220 },
        { x: 200, y: 220 }
      ]);
      expect(gfx(shortFlow.id).querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(314, 220)');

      // L-bend flow: 80px vertical stub + 160px horizontal segment -> picks horizontal segment (200..360 -> 280 + 14 = 294).
      modeler.get('modeling').updateWaypoints(shortFlow, [
        { x: 200, y: 180 },
        { x: 200, y: 260 },
        { x: 360, y: 260 }
      ]);
      expect(gfx(shortFlow.id).querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(294, 260)');

      // Conditional flow from an activity keeps extra start clearance for the diamond marker.
      const moddle = modeler.get('moddle');
      modeler.get('modeling').updateProperties(shortFlow, {
        conditionExpression: moddle.create('bpmn:FormalExpression', { body: '${flag}' })
      });
      modeler.get('modeling').updateWaypoints(shortFlow, [
        { x: 260, y: 140 },
        { x: 200, y: 140 }
      ]);
      expect(gfx(shortFlow.id).querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(232, 140)');
    });

    it('creates, updates, exports, and removes generated BPMN comments on sequence flows without duplicating label badges', async () => {
      await createModeler();
      const flow = connectTasks([
        { x: 200, y: 140 },
        { x: 300, y: 140 }
      ]);
      modeler.get('modeling').updateLabel(flow, 'Clinical branch');
      annotate('A', 1, 'Task note');
      annotate(flow.id, 1, 'Flow note');

      expect(flow.label).toBeDefined();
      expect(gfx(flow.id).querySelectorAll('.mt-badge')).toHaveLength(1);
      expect(gfx(flow.label.id).querySelector('.mt-badge')).toBeNull();

      const commentVisibility = modeler.get('terminologyCommentVisibility');
      commentVisibility.setVisible(true);

      const comments = () => modeler.get('elementRegistry').getAll()
        .filter(element => isGeneratedComment(element.businessObject));
      const commentFor = (targetId) => {
        const target = modeler.get('elementRegistry').get(targetId);
        const association = [ ...target.incoming, ...target.outgoing ]
          .find(connection => connection.businessObject.$type === 'bpmn:Association');
        return association.source === target ? association.target : association.source;
      };

      expect(comments()).toHaveLength(2);
      const flowComment = commentFor(flow.id);
      expect(flowComment.businessObject.text.split('\n')).toEqual([
        '\u00a0\u00a0Flow note',
        '\u00a0\u00a0cs: 0 – Term 0'
      ]);
      expect(overlapsConnection(flowComment, flow)).toBe(false);
      expect(overlaps(flowComment, modeler.get('elementRegistry').get('A'))).toBe(false);
      expect(overlaps(flowComment, modeler.get('elementRegistry').get('B'))).toBe(false);
      expect(badgeCount(flowComment.id)).toBe('1');

      const flowAssociation = [ ...flow.incoming, ...flow.outgoing ]
        .find(connection => connection.businessObject.$type === 'bpmn:Association');
      const flowAnchor = flowAssociation.source === flow
        ? flowAssociation.waypoints[0]
        : flowAssociation.waypoints.at(-1);
      expect(flowAnchor).toEqual({ x: 250, y: 140 });

      // Live synchronization on sequence flow annotation changes.
      annotate(flow.id, 2, [ 'Flow note', 'Second flow note' ]);
      expect(badgeCount(flow.id)).toBe('2');
      expect(badgeCount(commentFor(flow.id).id)).toBe('2');
      expect(commentFor(flow.id).businessObject.text.split('\n')).toEqual([
        '\u00a0\u00a0Flow note',
        '\u00a0\u00a0cs: 0 – Term 0',
        '\u00a0\u00a0Second flow note',
        '\u00a0\u00a0cs: 1 – Term 1'
      ]);

      // Roundtrip XML import preserves generated comments on sequence flows.
      const { xml } = await modeler.saveXML();
      await modeler.importXML(xml);
      expect(modeler.get('terminologyCommentVisibility').isVisible()).toBe(true);
      expect(comments()).toHaveLength(2);
      expect(commentFor(flow.id).businessObject.text).toContain('Second flow note');

      // Turning comments off removes both generated comments and their associations.
      modeler.get('terminologyCommentVisibility').setVisible(false);
      expect(comments()).toHaveLength(0);
      expect(modeler.get('elementRegistry').getAll()
        .filter(element => element.businessObject?.$type === 'bpmn:Association')).toHaveLength(0);
    });
  });

  describe('custom user-defined elements', () => {
    const CustomDescriptor = {
      name: 'CustomClinical',
      uri: 'https://example.org/ns/custom-clinical',
      prefix: 'custom',
      types: [
        { name: 'ClinicalStep', superClass: [ 'bpmn:FlowNode' ] },
        { name: 'CareTransition', superClass: [ 'bpmn:SequenceFlow' ] }
      ]
    };

    function CustomRenderer(eventBus) {
      eventBus.on('render.shape', 1500, (event, { gfx: parentGfx, element }) => {
        if (element.type !== 'custom:ClinicalStep') {
          return undefined;
        }
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('class', 'custom-step-shape');
        rect.setAttribute('width', element.width);
        rect.setAttribute('height', element.height);
        parentGfx.appendChild(rect);
        return rect;
      });

      eventBus.on('render.connection', 1500, (event, { gfx: parentGfx, element }) => {
        if (element.type !== 'custom:CareTransition') {
          return undefined;
        }
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('class', 'custom-transition-path');
        const [ start, end ] = element.waypoints;
        path.setAttribute('d', `M ${start.x} ${start.y} L ${end.x} ${end.y}`);
        parentGfx.appendChild(path);
        return path;
      });
    }
    CustomRenderer.$inject = [ 'eventBus' ];

    it('renders MT badges and generated BPMN comments on custom shapes and custom connections', async () => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      modeler = new BpmnModeler({
        container,
        additionalModules: [
          TerminologyBadgeModule,
          { __init__: [ 'customRenderer' ], customRenderer: [ 'type', CustomRenderer ] }
        ],
        moddleExtensions: {
          mt: TerminologyModdleDescriptor,
          custom: CustomDescriptor
        }
      });
      await modeler.importXML(DIAGRAM);

      const moddle = modeler.get('moddle');
      const elementFactory = modeler.get('elementFactory');
      const modeling = modeler.get('modeling');
      const root = modeler.get('canvas').getRootElement();

      const customShape = modeling.createShape(
        elementFactory.createShape({
          type: 'custom:ClinicalStep',
          businessObject: moddle.create('custom:ClinicalStep', { id: 'Custom_1' }),
          width: 120,
          height: 80
        }),
        { x: 200, y: 300 },
        root
      );

      const customConnection = modeling.createConnection(
        customShape,
        modeler.get('elementRegistry').get('B'),
        elementFactory.createConnection({
          type: 'custom:CareTransition',
          businessObject: moddle.create('custom:CareTransition', { id: 'CustomFlow_1' })
        }),
        root
      );
      modeling.updateWaypoints(customConnection, [
        { x: 260, y: 300 },
        { x: 360, y: 300 }
      ]);

      // Plain canvas shape without a businessObject does not crash rendering.
      expect(() => modeler.get('canvas').addShape({
        id: 'PlainWidget_1',
        type: 'custom:PlainWidget',
        x: 450,
        y: 500,
        width: 60,
        height: 40
      }, root)).not.toThrow();

      annotate('Custom_1', 2, [ 'Custom step note', 'Second step note' ]);
      annotate('CustomFlow_1', 1, 'Custom flow note');

      expect(gfx('Custom_1').querySelector('.custom-step-shape')).not.toBeNull();
      expect(badgeCount('Custom_1')).toBe('2');
      expect(gfx('Custom_1').querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(120, 0)');

      expect(gfx('CustomFlow_1').querySelector('.custom-transition-path')).not.toBeNull();
      expect(badgeCount('CustomFlow_1')).toBe('1');
      expect(gfx('CustomFlow_1').querySelector('.mt-badge')?.getAttribute('transform'))
        .toBe('translate(324, 300)');

      const commentVisibility = modeler.get('terminologyCommentVisibility');
      commentVisibility.setVisible(true);

      const comments = modeler.get('elementRegistry').getAll()
        .filter(element => isGeneratedComment(element.businessObject));
      expect(comments).toHaveLength(2);

      const commentFor = (targetId) => {
        const target = modeler.get('elementRegistry').get(targetId);
        const association = [ ...target.incoming, ...target.outgoing ]
          .find(connection => connection.businessObject.$type === 'bpmn:Association');
        return association?.source === target ? association.target : association?.source;
      };

      expect(commentFor('Custom_1').businessObject.text).toContain('Custom step note');
      expect(badgeCount(commentFor('Custom_1').id)).toBe('2');
      expect(commentFor('CustomFlow_1').businessObject.text).toContain('Custom flow note');
      expect(badgeCount(commentFor('CustomFlow_1').id)).toBe('1');

      commentVisibility.setVisible(false);
      expect(modeler.get('elementRegistry').getAll()
        .filter(element => isGeneratedComment(element.businessObject))).toHaveLength(0);
    });
  });
});
