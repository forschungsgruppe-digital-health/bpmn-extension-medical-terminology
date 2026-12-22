import { getDi, is } from 'bpmn-js/lib/util/ModelUtil.js';
import { hasBounds, samePoint } from './diagram-layout.js';

const COMMENT_GAP = 30;
const COMMENT_PADDING = 10;
const BADGE_RADIUS = 12;
const SEARCH_STEP = 10;
const MAX_SEARCH_STEPS_X = 40;
const MAX_SEARCH_STEPS_Y = 30;
const HORIZONTAL_COST = 3;
const SPACE_STEP = 10;

// Offsets from the preferred position, closest first.
const SEARCH_OFFSETS = [];
for (let stepX = 0; stepX <= MAX_SEARCH_STEPS_X; stepX++) {
  for (let stepY = -MAX_SEARCH_STEPS_Y; stepY <= MAX_SEARCH_STEPS_Y; stepY++) {
    SEARCH_OFFSETS.push({
      x: stepX * SEARCH_STEP,
      y: stepY * SEARCH_STEP,
      cost: stepX * HORIZONTAL_COST + Math.abs(stepY)
    });
  }
}
SEARCH_OFFSETS.sort((first, second) => first.cost - second.cost);

function isConnectionTarget(target) {
  return Boolean(
    Array.isArray(target?.waypoints)
      && target.waypoints.length >= 2
      && target.waypoints.every(point => Number.isFinite(point?.x) && Number.isFinite(point?.y))
  );
}

function getConnectionMidpoint(waypoints) {
  const segments = [];
  let totalLength = 0;

  for (let index = 1; index < waypoints.length; index++) {
    const start = waypoints[index - 1];
    const end = waypoints[index];
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    segments.push({ start, end, length });
    totalLength += length;
  }

  if (totalLength === 0) {
    return { x: waypoints[0].x, y: waypoints[0].y };
  }

  let remaining = totalLength / 2;
  for (const segment of segments) {
    if (remaining <= segment.length) {
      const ratio = segment.length > 0 ? remaining / segment.length : 0;
      return {
        x: Math.round(segment.start.x + (segment.end.x - segment.start.x) * ratio),
        y: Math.round(segment.start.y + (segment.end.y - segment.start.y) * ratio)
      };
    }
    remaining -= segment.length;
  }

  const last = waypoints[waypoints.length - 1];
  return { x: last.x, y: last.y };
}

function getTargetAnchor(target, geometry) {
  if (isConnectionTarget(geometry)) {
    return getConnectionMidpoint(geometry.waypoints);
  }

  if (isVerticalLane(target)) {
    return {
      x: geometry.x + geometry.width / 2,
      y: geometry.y + geometry.height
    };
  }

  return {
    x: geometry.x + geometry.width,
    y: geometry.y + geometry.height / 2
  };
}

function isVerticalLane(target) {
  return is(target, 'bpmn:Lane') && getDi(target)?.isHorizontal === false;
}

/**
 * Parent shape of a target's comment. Lanes fill their pool up to the border,
 * so the comment of a lane is placed beside the pool, like that of the pool.
 */
export function getGeneratedCommentParent(target) {
  let parent = target.parent;
  if (is(target, 'bpmn:Lane')) {
    while (is(parent, 'bpmn:Lane') || is(parent, 'bpmn:Participant')) {
      parent = parent.parent;
    }
  }
  return parent;
}

export function getGeneratedCommentAssociationWaypoints(target, targetGeometry, comment) {
  return [
    getTargetAnchor(target, targetGeometry),
    { x: comment.x, y: comment.y + comment.height / 2 }
  ];
}

/**
 * Find bounds for the comment of a target. Space is only inserted when it is
 * known to help, and only as much as needed. If there is no collision-free
 * position at all, the comment goes where it covers the least.
 *
 * @param {any} target
 * @param {{ width: number, height: number }} size
 * @param {import('./diagram-layout.js').CommentSpace} space
 * @returns {{ x: number, y: number, width: number, height: number }}
 */
export function placeGeneratedComment(target, size, space) {
  const free = findFreePosition(target, size, space.geometry);
  if (free) {
    return toBounds(free, size);
  }

  const { x: start } = getTargetAnchor(target, space.geometry.get(target));
  const maximum = Math.ceil((size.width + COMMENT_GAP + COMMENT_PADDING) / SPACE_STEP);
  const tryWith = steps =>
    findFreePosition(target, size, space.preview(start, steps * SPACE_STEP, target));

  let position = tryWith(maximum);
  if (position) {
    let low = 1;
    let high = maximum;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      const candidate = tryWith(middle);
      if (candidate) {
        position = candidate;
        high = middle;
      } else {
        low = middle + 1;
      }
    }
    space.insert(start, high * SPACE_STEP, target);
    return toBounds(position, size);
  }

  const fallback = findLeastCoveringPosition(target, size, space.geometry);
  if (fallback.covered > 0) {
    const spaced = findLeastCoveringPosition(
      target, size, space.preview(start, maximum * SPACE_STEP, target)
    );
    if (spaced.covered === 0) {
      space.insert(start, maximum * SPACE_STEP, target);
      return toBounds(spaced, size);
    }
  }
  return toBounds(fallback, size);
}

/** Whether a comment at the given bounds is free of collisions. */
export function isFreePosition(target, bounds, geometry) {
  const position = {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2
  };
  return isFree(getPlacementContext(target, bounds, geometry, position), position);
}

function toBounds(position, { width, height }) {
  return {
    x: Math.round(position.x - width / 2),
    y: Math.round(position.y - height / 2),
    width,
    height
  };
}

function findFreePosition(target, comment, geometry) {
  const context = getPlacementContext(target, comment, geometry);
  return getCandidates(context).find(candidate => isFree(context, candidate));
}

function isFree({ comment, anchor, containerBounds, obstacles }, position) {
  return fitsInContainer(position, comment, containerBounds)
    && !obstacles.some(obstacle => overlaps(position, comment, obstacle))
    && hasClearAssociationPath(anchor, position, comment, obstacles);
}

function getCandidates({ preferredPosition }) {
  return SEARCH_OFFSETS.map(({ x, y }) => ({
    x: preferredPosition.x + x,
    y: preferredPosition.y + y
  }));
}

function getPreferredPosition(target, comment, anchor) {
  const position = { x: anchor.x + COMMENT_GAP + comment.width / 2, y: anchor.y };
  const verticalOffset = COMMENT_GAP + comment.height / 2;
  if (target.waypoints) {
    position.y -= verticalOffset;
  } else if (isVerticalLane(target)) {
    position.y += verticalOffset;
  }
  return position;
}

/** Obstacles around the search window, or around one given position. */
function getPlacementContext(target, comment, geometry, position) {
  const parent = getGeneratedCommentParent(target);
  const enclosing = getSelfAndAncestors(parent);
  const pathExempt = new Set([ target, ...getSelfAndAncestors(target.parent) ]);
  const isMessageFlow = is(target, 'bpmn:MessageFlow');
  const anchor = getTargetAnchor(target, geometry.get(target));
  const preferredPosition = getPreferredPosition(target, comment, anchor);
  const searchArea = position
    ? getSearchArea(position, comment, anchor, 0, 0)
    : getSearchArea(preferredPosition, comment, anchor, MAX_SEARCH_STEPS_X, MAX_SEARCH_STEPS_Y);
  const obstacles = [];

  for (const [ element, current ] of geometry) {
    // Lanes and groups partition an area, they do not occupy it.
    if (element === target
      || element.hidden
      || enclosing.includes(element)
      || is(element, 'bpmn:Group') && !element.labelTarget
      || is(element, 'bpmn:Lane') && !element.labelTarget
      || !current.waypoints && !(current.width > 0 && current.height > 0)
      || !getSharedArea(getExtent(current), searchArea)) {
      continue;
    }

    // A message flow may cross pools, so its comment may lie inside of one.
    const isCrossedPool = isMessageFlow && is(element, 'bpmn:Participant') && !element.labelTarget;
    obstacles.push({
      ...current,
      blocksPath: !element.labelTarget && !isCrossedPool && !pathExempt.has(element),
      isCrossedPool
    });
  }

  const container = enclosing.find(hasBounds);
  const containerGeometry = container && geometry.get(container);

  return {
    comment,
    anchor,
    preferredPosition,
    obstacles,
    containerBounds: containerGeometry && toEdges(containerGeometry)
  };
}

/** Everything a comment or its association can touch, with some margin. */
function getSearchArea(position, comment, anchor, stepsX, stepsY) {
  const box = getBounds(position, comment, SEARCH_STEP * 2);
  return {
    left: Math.min(box.left, anchor.x - SEARCH_STEP),
    right: Math.max(box.right + stepsX * SEARCH_STEP, anchor.x + SEARCH_STEP),
    top: Math.min(box.top - stepsY * SEARCH_STEP, anchor.y - SEARCH_STEP),
    bottom: Math.max(box.bottom + stepsY * SEARCH_STEP, anchor.y + SEARCH_STEP)
  };
}

/** Bounding box, widened so that straight lines have an area as well. */
function getExtent(geometry) {
  if (!geometry.waypoints) {
    return toEdges(geometry);
  }
  const xs = geometry.waypoints.map(point => point.x);
  const ys = geometry.waypoints.map(point => point.y);
  return {
    left: Math.min(...xs) - 1,
    right: Math.max(...xs) + 1,
    top: Math.min(...ys) - 1,
    bottom: Math.max(...ys) + 1
  };
}

/**
 * Position that covers the smallest area of other shapes, then crosses the
 * fewest connections, then is closest to the target.
 */
function findLeastCoveringPosition(target, comment, geometry) {
  const context = getPlacementContext(target, comment, geometry);
  const { anchor, containerBounds, obstacles } = context;
  let best;

  for (const candidate of getCandidates(context)) {
    const box = getBounds(candidate, comment);
    let covered = containerBounds
      ? comment.width * comment.height - getSharedArea(box, containerBounds)
      : 0;
    let crossed = 0;
    for (const obstacle of obstacles) {
      if (obstacle.waypoints || obstacle.isCrossedPool) {
        crossed += overlaps(candidate, comment, obstacle) ? 1 : 0;
      } else {
        covered += getSharedArea(box, toEdges(obstacle));
      }
    }
    if (best && covered > best.covered) {
      continue;
    }
    crossed += obstacles.filter(obstacle =>
      blocksAssociationPath(anchor, candidate, comment, obstacle)).length;
    if (!best || covered < best.covered || crossed < best.crossed) {
      best = { ...candidate, covered, crossed };
    }
  }
  return best;
}

function getSharedArea(first, second) {
  const width = Math.min(first.right, second.right) - Math.max(first.left, second.left);
  const height = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
  return width > 0 && height > 0 ? width * height : 0;
}

function getSelfAndAncestors(element) {
  const result = [];
  for (let current = element; current; current = current.parent) {
    result.push(current);
  }
  return result;
}

function toEdges({ x, y, width, height }) {
  return { left: x, right: x + width, top: y, bottom: y + height };
}

function fitsInContainer(position, comment, bounds) {
  if (!bounds) {
    return true;
  }

  const commentBounds = getBounds(position, comment, COMMENT_PADDING, BADGE_RADIUS);
  return commentBounds.left >= bounds.left
    && commentBounds.top >= bounds.top
    && commentBounds.right <= bounds.right
    && commentBounds.bottom <= bounds.bottom;
}

function overlaps(position, comment, obstacle) {
  const bounds = getBounds(position, comment, COMMENT_PADDING, BADGE_RADIUS);

  if (obstacle.waypoints) {
    return connectionIntersectsBounds(obstacle.waypoints, bounds);
  }

  const isOverlapping = bounds.left < obstacle.x + obstacle.width
    && bounds.right > obstacle.x
    && bounds.top < obstacle.y + obstacle.height
    && bounds.bottom > obstacle.y;
  return isOverlapping && !(obstacle.isCrossedPool
    && fitsInContainer(position, comment, toEdges(obstacle)));
}

function getBounds(position, shape, padding = 0, badge = 0) {
  return {
    left: position.x - shape.width / 2 - Math.max(padding, badge),
    right: position.x + shape.width / 2 + padding,
    top: position.y - shape.height / 2 - Math.max(padding, badge),
    bottom: position.y + shape.height / 2 + padding
  };
}

function hasClearAssociationPath(anchor, position, comment, obstacles) {
  return !obstacles.some(obstacle =>
    blocksAssociationPath(anchor, position, comment, obstacle));
}

function blocksAssociationPath(start, position, comment, obstacle) {
  if (!obstacle.blocksPath) {
    return false;
  }
  const end = { x: position.x - comment.width / 2, y: position.y };

  return obstacle.waypoints
    ? connectionIntersectsSegment(obstacle.waypoints, start, end)
    : segmentIntersectsBounds(start, end, toEdges(obstacle));
}

function connectionIntersectsSegment(waypoints, start, end) {
  for (let index = 1; index < waypoints.length; index++) {
    const segmentStart = waypoints[index - 1];
    const segmentEnd = waypoints[index];
    const sharesSourceDockingPoint = samePoint(segmentStart, start)
      || samePoint(segmentEnd, start);

    if (segmentsIntersect(start, end, segmentStart, segmentEnd)
      && !sharesSourceDockingPoint) {
      return true;
    }
  }

  return false;
}

function connectionIntersectsBounds(waypoints, bounds) {
  for (let index = 1; index < waypoints.length; index++) {
    const start = waypoints[index - 1];
    const end = waypoints[index];
    if (segmentIntersectsBounds(start, end, bounds)) {
      return true;
    }
  }

  return false;
}

function segmentIntersectsBounds(start, end, bounds) {
  if (pointInBounds(start, bounds) || pointInBounds(end, bounds)) {
    return true;
  }

  const topLeft = { x: bounds.left, y: bounds.top };
  const topRight = { x: bounds.right, y: bounds.top };
  const bottomLeft = { x: bounds.left, y: bounds.bottom };
  const bottomRight = { x: bounds.right, y: bounds.bottom };

  return segmentsIntersect(start, end, topLeft, topRight)
    || segmentsIntersect(start, end, topRight, bottomRight)
    || segmentsIntersect(start, end, bottomRight, bottomLeft)
    || segmentsIntersect(start, end, bottomLeft, topLeft);
}

function pointInBounds(point, bounds) {
  return point.x >= bounds.left && point.x <= bounds.right
    && point.y >= bounds.top && point.y <= bounds.bottom;
}

function segmentsIntersect(a, b, c, d) {
  const orientationA = orientation(a, b, c);
  const orientationB = orientation(a, b, d);
  const orientationC = orientation(c, d, a);
  const orientationD = orientation(c, d, b);

  if (orientationA !== orientationB && orientationC !== orientationD) {
    return true;
  }

  return orientationA === 0 && onSegment(a, c, b)
    || orientationB === 0 && onSegment(a, d, b)
    || orientationC === 0 && onSegment(c, a, d)
    || orientationD === 0 && onSegment(c, b, d);
}

function orientation(a, b, point) {
  const crossProduct = (b.y - a.y) * (point.x - b.x)
    - (b.x - a.x) * (point.y - b.y);

  return crossProduct === 0 ? 0 : crossProduct > 0 ? 1 : 2;
}

function onSegment(start, point, end) {
  return point.x <= Math.max(start.x, end.x)
    && point.x >= Math.min(start.x, end.x)
    && point.y <= Math.max(start.y, end.y)
    && point.y >= Math.min(start.y, end.y);
}
