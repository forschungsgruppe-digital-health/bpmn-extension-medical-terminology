import { getAnnotations } from '../services/AnnotationHelper.js';
import { is } from 'bpmn-js/lib/util/ModelUtil.js';
import { selectLongestConnectionSegment } from './comment-placement.js';
import { isGeneratedComment } from './generated-comment.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BADGE_RADIUS = 12;
const BADGE_TEXT = 'MT';
const CONNECTION_BADGE_OFFSET = 14;
const CONNECTION_START_CLEARANCE = BADGE_RADIUS + 4;
const CONNECTION_MARKER_START_CLEARANCE = BADGE_RADIUS + 16;
const CONNECTION_END_CLEARANCE = BADGE_RADIUS + 10;
const CONNECTION_BEND_CLEARANCE = BADGE_RADIUS + 4;
// Above bpmn-js' own renderer (1000) and typical custom renderers (1500), so
// the badge is added to whatever the other renderers draw without replacing them.
const BADGE_RENDER_PRIORITY = 2000;

/**
 * Draws a small round `MT` badge on every shape or connection that carries
 * terminology annotations, as well as on generated comment shapes.
 *
 * The badge is real SVG inside the element's graphics, so it is part of the SVG
 * export. It does not replace any renderer: it re-fires `render.shape` or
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
  this._translate = translate;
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
  if (!element || element.labelTarget) {
    return false;
  }

  const isShape = !element.waypoints && Boolean(element.width);
  const isConnection = Array.isArray(element.waypoints) && element.waypoints.length >= 2;
  if (!isShape && !isConnection) {
    return false;
  }

  return Boolean(
    getAnnotations(element.businessObject).length || isGeneratedComment(element.businessObject)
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
        this._graphicsFactory.update(
          element.waypoints ? 'connection' : 'shape',
          element,
          gfx
        );
      }
    });
};

TerminologyBadgeRenderer.prototype._delegateRender = function(eventName, gfx, element, attrs) {
  this._drawing = true;
  try {
    return this._eventBus.fire(eventName, { gfx, element, attrs });
  } finally {
    this._drawing = false;
  }
};

TerminologyBadgeRenderer.prototype.drawShape = function(gfx, element, attrs) {
  const shape = this._delegateRender('render.shape', gfx, element, attrs);

  if (isGeneratedComment(element.businessObject)) {
    const target = getCommentTarget(element);
    const annotations = target ? getAnnotations(target.businessObject) : [];
    if (annotations.length) {
      gfx.appendChild(this._createBadge({ x: 0, y: 0 }, annotations.length));
    }
  } else {
    const annotations = getAnnotations(element.businessObject);
    gfx.appendChild(this._createBadge({ x: element.width, y: 0 }, annotations.length));
  }

  return shape;
};

TerminologyBadgeRenderer.prototype.drawConnection = function(gfx, element, attrs) {
  const connection = this._delegateRender('render.connection', gfx, element, attrs);
  const annotations = getAnnotations(element.businessObject);
  if (annotations.length) {
    const position = getConnectionBadgePosition(element);
    gfx.appendChild(this._createBadge(position, annotations.length));
  }

  return connection;
};

TerminologyBadgeRenderer.prototype._createBadge = function(position, count) {
  const label = this._translate('{count} terminology annotation(s)', { count });

  const group = document.createElementNS(SVG_NS, 'g');
  group.setAttribute('class', 'mt-badge');
  group.setAttribute('role', 'img');
  group.setAttribute('aria-label', label);
  // Anchor comment badges at (0, 0), shape badges at the top-right corner, and
  // connection badges slightly right of the longest segment's midpoint.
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

function getConnectionBadgePosition(element) {
  const waypoints = element.waypoints;
  const selected = selectLongestConnectionSegment(waypoints);
  if (!selected) {
    return { x: roundCoordinate(waypoints[0].x), y: roundCoordinate(waypoints[0].y) };
  }

  const { segment: chosen, segmentCount } = selected;
  const isFirst = chosen.index === 0;
  const isLast = chosen.index === segmentCount - 1;
  const minDistance = isFirst
    ? (hasConnectionStartMarker(element)
      ? CONNECTION_MARKER_START_CLEARANCE
      : CONNECTION_START_CLEARANCE)
    : CONNECTION_BEND_CLEARANCE;
  const maxDistance = chosen.length - (isLast ? CONNECTION_END_CLEARANCE : CONNECTION_BEND_CLEARANCE);

  const isMostlyHorizontal = Math.abs(chosen.dx) >= Math.abs(chosen.dy);
  const signedOffset = isMostlyHorizontal && chosen.dx < 0
    ? -CONNECTION_BADGE_OFFSET
    : CONNECTION_BADGE_OFFSET;
  const preferredDistance = chosen.length / 2 + signedOffset;

  const distance = minDistance <= maxDistance
    ? Math.min(Math.max(preferredDistance, minDistance), maxDistance)
    : Math.min(Math.max((minDistance + maxDistance) / 2, 0), chosen.length);

  const ratio = distance / chosen.length;
  return {
    x: roundCoordinate(chosen.start.x + chosen.dx * ratio),
    y: roundCoordinate(chosen.start.y + chosen.dy * ratio)
  };
}

function hasConnectionStartMarker(element) {
  const bo = element.businessObject;
  const sourceBo = element.source?.businessObject;
  if (!bo || !sourceBo) {
    return false;
  }

  const isConditionalFromActivity = Boolean(bo.conditionExpression)
    && is(sourceBo, 'bpmn:Activity');
  const isDefaultFlow = sourceBo.default === bo
    && (is(sourceBo, 'bpmn:Gateway') || is(sourceBo, 'bpmn:Activity'));

  return isConditionalFromActivity || isDefaultFlow;
}

function roundCoordinate(value) {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}
