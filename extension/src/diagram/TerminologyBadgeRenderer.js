import { getAnnotations } from '../services/AnnotationHelper.js';
import { is } from 'bpmn-js/lib/util/ModelUtil.js';
import { isGeneratedComment } from './generated-comment.js';
import {
  getPointOnSegment,
  hasConnectionPath,
  selectLongestConnectionSegment
} from './connection-geometry.js';
import { createTranslate } from '../services/Translate.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BADGE_RADIUS = 12;
const BADGE_TEXT = 'MT';
// On a connection the badge sits a little past the middle of the longest
// segment, where an association of a generated comment docks, and keeps clear
// of what bpmn-js draws at the ends of the path.
const CONNECTION_BADGE_OFFSET = 14;
const CONNECTION_START_CLEARANCE = BADGE_RADIUS + 4;
// Diamond of a conditional flow, slash of a default flow.
const CONNECTION_START_MARKER_CLEARANCE = BADGE_RADIUS + 16;
// Arrowhead.
const CONNECTION_END_CLEARANCE = BADGE_RADIUS + 10;
const CONNECTION_BEND_CLEARANCE = BADGE_RADIUS + 4;
// Above bpmn-js' own renderer (1000), so the badge is added to whatever the
// other renderers draw without replacing them.
const BADGE_RENDER_PRIORITY = 2000;

/**
 * Draws a small round `MT` badge on every shape and connection that carries
 * terminology annotations, and on generated comments.
 *
 * The badge is real SVG inside the element's graphics, so it is part of the
 * SVG export. It does not replace any renderer: it re-fires `render.shape` or
 * `render.connection` to let the other renderers draw the element first and
 * appends the badge afterwards.
 *
 * @param {import('diagram-js/lib/core/EventBus.js').default} eventBus
 * @param {import('diagram-js/lib/core/ElementRegistry.js').default} elementRegistry
 * @param {import('diagram-js/lib/core/GraphicsFactory.js').default} graphicsFactory
 * @param {Function} translate - Host `translate(template, replacements)` service.
 * @param {import('didi').Injector} [injector]
 */
export default function TerminologyBadgeRenderer(
  eventBus,
  elementRegistry,
  graphicsFactory,
  translate,
  injector
) {
  this._eventBus = eventBus;
  this._elementRegistry = elementRegistry;
  this._graphicsFactory = graphicsFactory;
  this._translate = createTranslate(translate);
  this._drawing = false;

  const propertiesConfig = injector?.get('terminologyPropertiesConfig', false);
  this._visible = Boolean(propertiesConfig?.showBadges ?? true);

  eventBus.on('render.shape', BADGE_RENDER_PRIORITY, (event, context) => {
    if (this._drawing || !this.canRender(context.element)) {
      return undefined;
    }

    return this.drawShape(context.gfx, context.element, context.attrs);
  });

  eventBus.on('render.connection', BADGE_RENDER_PRIORITY, (event, context) => {
    if (this._drawing || !this.canRender(context.element)) {
      return undefined;
    }

    return this.drawConnection(context.gfx, context.element, context.attrs);
  });
}

TerminologyBadgeRenderer.$inject = [
  'eventBus',
  'elementRegistry',
  'graphicsFactory',
  'translate',
  'injector'
];

TerminologyBadgeRenderer.prototype.isVisible = function() {
  return this._visible;
};

/**
 * Show or hide `MT` badges across the diagram and re-render affected elements.
 *
 * @param {boolean} visible
 */
TerminologyBadgeRenderer.prototype.setVisible = function(visible) {
  const next = Boolean(visible);
  if (next === this._visible) {
    return;
  }

  this._visible = next;
  this._refreshBadges();
  this._eventBus.fire('terminology.badges.changed', { visible: next });
};

TerminologyBadgeRenderer.prototype._isBadgeTarget = function(element) {
  // The label of an element is drawn as a shape of its own with the same
  // business object; the badge belongs to the element.
  if (!element || element.labelTarget) {
    return false;
  }

  if (element.waypoints) {
    return hasConnectionPath(element) && getAnnotations(element.businessObject).length > 0;
  }

  return Boolean(
    element.width &&
    (getAnnotations(element.businessObject).length || isGeneratedComment(element.businessObject))
  );
};

TerminologyBadgeRenderer.prototype.canRender = function(element) {
  return this._visible && this._isBadgeTarget(element);
};

TerminologyBadgeRenderer.prototype._refreshBadges = function() {
  this._elementRegistry.getAll()
    .filter(element => this._isBadgeTarget(element))
    .forEach(element => {
      const gfx = this._elementRegistry.getGraphics(element);
      if (gfx) {
        this._graphicsFactory.update(element.waypoints ? 'connection' : 'shape', element, gfx);
      }
    });
};

/** Let the other renderers draw the element; ours stays out of this round. */
TerminologyBadgeRenderer.prototype._drawWithOtherRenderers = function(type, gfx, element, attrs) {
  this._drawing = true;
  try {
    return this._eventBus.fire(type, { gfx, element, attrs });
  } finally {
    this._drawing = false;
  }
};

TerminologyBadgeRenderer.prototype.drawShape = function(gfx, element, attrs) {
  const shape = this._drawWithOtherRenderers('render.shape', gfx, element, attrs);

  if (isGeneratedComment(element.businessObject)) {
    const target = getCommentTarget(element);
    const annotations = target ? getAnnotations(target.businessObject) : [];
    if (annotations.length) {
      // At the marker of the TextAnnotation.
      gfx.appendChild(this._createBadge({ x: 0, y: 0 }, annotations.length));
    }
  } else {
    const annotations = getAnnotations(element.businessObject);
    // At the top-right corner.
    gfx.appendChild(this._createBadge({ x: element.width, y: 0 }, annotations.length));
  }

  return shape;
};

TerminologyBadgeRenderer.prototype.drawConnection = function(gfx, element, attrs) {
  const connection = this._drawWithOtherRenderers('render.connection', gfx, element, attrs);
  const annotations = getAnnotations(element.businessObject);

  gfx.appendChild(this._createBadge(getConnectionBadgePosition(element), annotations.length));

  return connection;
};

/**
 * @param {{ x: number, y: number }} position - Badge centre, relative to the
 *   element's graphics: a shape's graphics start at its top-left corner, a
 *   connection's at the origin of the diagram.
 * @param {number} count
 */
TerminologyBadgeRenderer.prototype._createBadge = function(position, count) {
  const label = this._translate('{count} terminology annotation(s)', { count });

  const group = document.createElementNS(SVG_NS, 'g');
  group.setAttribute('class', 'mt-badge');
  group.setAttribute('role', 'img');
  group.setAttribute('aria-label', label);
  // Events still reach the element underneath.
  group.setAttribute('transform', `translate(${position.x}, ${position.y})`);

  const title = document.createElementNS(SVG_NS, 'title');
  title.textContent = label;

  const circle = document.createElementNS(SVG_NS, 'circle');
  circle.setAttribute('r', BADGE_RADIUS);
  circle.setAttribute('fill', '#ffffff');
  circle.setAttribute('stroke', '#333333');
  circle.setAttribute('stroke-width', 1.5);

  const textNode = document.createElementNS(SVG_NS, 'text');
  textNode.setAttribute('y', 4);
  textNode.setAttribute('text-anchor', 'middle');
  textNode.setAttribute('font-family', 'Arial, sans-serif');
  textNode.setAttribute('font-size', 11);
  textNode.setAttribute('font-weight', 'bold');
  textNode.setAttribute('fill', '#222222');
  textNode.textContent = BADGE_TEXT;

  group.append(title, circle, textNode);
  return group;
};

function getCommentTarget(annotation) {
  const association = [ ...(annotation.incoming || []), ...(annotation.outgoing || []) ]
    .find(connection => is(connection, 'bpmn:Association'));

  if (!association) {
    return undefined;
  }

  return association.source === annotation ? association.target : association.source;
}

/**
 * Badge centre on a connection: `CONNECTION_BADGE_OFFSET` to the right of the
 * middle of the longest segment (further along a vertical one). On a short
 * segment the badge moves towards the middle of what the clearances leave, so
 * that the arrowhead, a bend and a start marker stay visible.
 */
function getConnectionBadgePosition(element) {
  const { waypoints } = element;
  const selected = selectLongestConnectionSegment(waypoints);

  if (!selected) {
    return { x: roundCoordinate(waypoints[0].x), y: roundCoordinate(waypoints[0].y) };
  }

  const { segment, segmentCount } = selected;
  const isFirst = segment.index === 0;
  const isLast = segment.index === segmentCount - 1;
  const startClearance = isFirst
    ? (hasStartMarker(element) ? CONNECTION_START_MARKER_CLEARANCE : CONNECTION_START_CLEARANCE)
    : CONNECTION_BEND_CLEARANCE;
  const maxDistance = segment.length - (isLast ? CONNECTION_END_CLEARANCE : CONNECTION_BEND_CLEARANCE);
  // "To the right" on the screen: against the direction of a segment that
  // runs from right to left.
  const runsLeft = Math.abs(segment.dx) >= Math.abs(segment.dy) && segment.dx < 0;
  const preferredDistance = segment.length / 2 + (runsLeft ? -CONNECTION_BADGE_OFFSET : CONNECTION_BADGE_OFFSET);
  const distance = startClearance <= maxDistance
    ? Math.min(Math.max(preferredDistance, startClearance), maxDistance)
    : Math.min(Math.max((startClearance + maxDistance) / 2, 0), segment.length);
  const point = getPointOnSegment(segment, distance);

  return { x: roundCoordinate(point.x), y: roundCoordinate(point.y) };
}

/**
 * Whether bpmn-js draws a marker at the start of the connection: the diamond
 * of a conditional flow that leaves an activity, or the slash of the default
 * flow of a gateway or an activity.
 */
function hasStartMarker(element) {
  const flow = element.businessObject;
  const source = element.source?.businessObject;

  if (!flow || !source) {
    return false;
  }

  return Boolean(flow.conditionExpression) && is(source, 'bpmn:Activity')
    || source.default === flow && (is(source, 'bpmn:Gateway') || is(source, 'bpmn:Activity'));
}

function roundCoordinate(value) {
  const rounded = Math.round(value * 100) / 100;

  return Object.is(rounded, -0) ? 0 : rounded;
}
