import { selfAndAllChildren } from 'diagram-js/lib/util/Elements.js';

const COMMENT_GAP = 30;
const COMMENT_PADDING = 10;
const BADGE_RADIUS = 12;
const SEARCH_STEP = 10;
const MAX_SEARCH_STEPS_X = 40;
const MAX_SEARCH_STEPS_Y = 30;
const HORIZONTAL_COST = 3;

const MAX_SPACE_ATTEMPTS = 4;
const CONNECTION_MIN_STEP_X = -2;

export function selectLongestConnectionSegment(waypoints) {
  const segments = [];

  for (let index = 1; index < waypoints.length; index++) {
    const start = waypoints[index - 1];
    const end = waypoints[index];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    segments.push({
      index: index - 1,
      start,
      end,
      dx,
      dy,
      length: Math.hypot(dx, dy)
    });
  }

  let best = segments[0];
  for (const candidate of segments.slice(1)) {
    if (candidate.length > best.length) {
      best = candidate;
    } else if (
      candidate.length === best.length
      && Math.abs(candidate.dx) >= Math.abs(candidate.dy)
    ) {
      best = candidate;
    }
  }

  if (!best || best.length === 0) {
    return undefined;
  }

  return {
    segment: best,
    segmentCount: segments.length
  };
}

export function getCommentTargetAnchor(target) {
  if (Array.isArray(target.waypoints) && target.waypoints.length >= 2) {
    const selected = selectLongestConnectionSegment(target.waypoints);
    if (!selected) {
      return {
        x: Math.round(target.waypoints[0].x),
        y: Math.round(target.waypoints[0].y),
        segmentIndex: 0
      };
    }

    const { segment } = selected;
    return {
      x: Math.round(segment.start.x + segment.dx / 2),
      y: Math.round(segment.start.y + segment.dy / 2),
      segmentIndex: segment.index
    };
  }

  return {
    x: target.x + target.width,
    y: target.y + target.height / 2,
    segmentIndex: -1
  };
}

export function getGeneratedCommentAssociationWaypoints(target, comment) {
  const anchor = getCommentTargetAnchor(target);
  return [
    { x: anchor.x, y: anchor.y },
    { x: comment.x, y: comment.y + comment.height / 2 }
  ];
}

export function placeGeneratedComment(target, comment, elementRegistry, canvas, spaceTool, modeling) {
  let position = findFreePosition(target, comment, elementRegistry);
  if (position) {
    return position;
  }

  if (!spaceTool || !modeling) {
    throw new Error('No collision-free position found for generated terminology comment.');
  }

  const root = getSpaceRoot(target, canvas.getRootElement());
  const elements = selfAndAllChildren(root, true);

  for (let attempt = 0; attempt < MAX_SPACE_ATTEMPTS; attempt++) {
    const anchor = getCommentTargetAnchor(target);
    const horizontal = spaceTool.calculateAdjustments(
      elements,
      'x',
      comment.width + COMMENT_GAP,
      anchor.x
    );

    if (horizontal.movingShapes.length || horizontal.resizingShapes.length) {
      modeling.createSpace(
        horizontal.movingShapes,
        horizontal.resizingShapes,
        { x: comment.width + COMMENT_GAP, y: 0 },
        'e',
        anchor.x
      );
    } else if (Array.isArray(target.waypoints)) {
      const vertical = spaceTool.calculateAdjustments(
        elements,
        'y',
        comment.height + COMMENT_GAP,
        anchor.y
      );
      if (!vertical.movingShapes.length && !vertical.resizingShapes.length) {
        break;
      }
      modeling.createSpace(
        vertical.movingShapes,
        vertical.resizingShapes,
        { x: 0, y: comment.height + COMMENT_GAP },
        's',
        anchor.y
      );
    } else {
      break;
    }

    position = findFreePosition(target, comment, elementRegistry);
    if (position) {
      return position;
    }
  }

  throw new Error('Unable to create a collision-free position for generated terminology comment.');
}

function findFreePosition(target, comment, elementRegistry) {
  const isConnectionTarget = Array.isArray(target.waypoints) && target.waypoints.length >= 2;
  const anchor = getCommentTargetAnchor(target);
  const obstacles = elementRegistry.getAll().filter(element =>
    (isConnectionTarget || element !== target)
      && (element.waypoints || (element.width > 0 && element.height > 0))
      && !isAncestor(element, target)
  );
  const pathObstacles = obstacles.filter(element => !element.labelTarget);
  const containerBounds = getContainerBounds(target);
  const preferredPosition = {
    x: anchor.x + COMMENT_GAP + comment.width / 2,
    y: anchor.y
  };
  const minStepX = isConnectionTarget ? CONNECTION_MIN_STEP_X : 0;
  const candidates = [];

  for (let stepX = minStepX; stepX <= MAX_SEARCH_STEPS_X; stepX++) {
    for (let stepY = -MAX_SEARCH_STEPS_Y; stepY <= MAX_SEARCH_STEPS_Y; stepY++) {
      candidates.push({
        x: preferredPosition.x + stepX * SEARCH_STEP,
        y: preferredPosition.y + stepY * SEARCH_STEP,
        cost: Math.abs(stepX) * HORIZONTAL_COST + Math.abs(stepY)
      });
    }
  }

  candidates.sort((first, second) => first.cost - second.cost);

  return candidates.find(candidate =>
    fitsInContainer(candidate, comment, containerBounds)
      && !obstacles.some(obstacle => overlaps(candidate, comment, obstacle))
      && hasClearAssociationPath(target, anchor, candidate, comment, pathObstacles)
  );
}

function getSpaceRoot(target, canvasRoot) {
  for (let parent = target.parent; parent && parent !== canvasRoot; parent = parent.parent) {
    if (hasBounds(parent)) {
      return parent;
    }
  }

  return canvasRoot;
}

function getContainerBounds(target) {
  for (let parent = target.parent; parent; parent = parent.parent) {
    if (hasBounds(parent)) {
      return {
        left: parent.x,
        top: parent.y,
        right: parent.x + parent.width,
        bottom: parent.y + parent.height
      };
    }
  }
}

function hasBounds(element) {
  return Number.isFinite(element.x)
    && Number.isFinite(element.y)
    && Number.isFinite(element.width)
    && Number.isFinite(element.height)
    && element.width > 0
    && element.height > 0;
}

function isAncestor(candidate, element) {
  for (let parent = element.parent; parent; parent = parent.parent) {
    if (parent === candidate) {
      return true;
    }
  }

  return false;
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

  return bounds.left < obstacle.x + obstacle.width
    && bounds.right > obstacle.x
    && bounds.top < obstacle.y + obstacle.height
    && bounds.bottom > obstacle.y;
}

function getBounds(position, shape, padding = 0, badge = 0) {
  return {
    left: position.x - shape.width / 2 - Math.max(padding, badge),
    right: position.x + shape.width / 2 + padding,
    top: position.y - shape.height / 2 - Math.max(padding, badge),
    bottom: position.y + shape.height / 2 + padding
  };
}

function hasClearAssociationPath(target, anchor, position, comment, obstacles) {
  const [ start, end ] = getGeneratedCommentAssociationWaypoints(target, {
    x: position.x - comment.width / 2,
    y: position.y - comment.height / 2,
    width: comment.width,
    height: comment.height
  });

  return !obstacles.some(obstacle =>
    obstacle.waypoints
      ? connectionIntersectsSegment(
        obstacle.waypoints,
        start,
        end,
        obstacle === target ? anchor.segmentIndex : -1
      )
      : segmentIntersectsBounds(start, end, {
        left: obstacle.x,
        right: obstacle.x + obstacle.width,
        top: obstacle.y,
        bottom: obstacle.y + obstacle.height
      })
  );
}

function connectionIntersectsSegment(waypoints, start, end, anchoredSegmentIndex = -1) {
  for (let index = 1; index < waypoints.length; index++) {
    const segmentStart = waypoints[index - 1];
    const segmentEnd = waypoints[index];

    if (index - 1 === anchoredSegmentIndex) {
      if (orientation(segmentStart, segmentEnd, end) === 0) {
        return true;
      }
      continue;
    }

    const sharesSourceDockingPoint = samePoint(segmentStart, start)
      || samePoint(segmentEnd, start);

    if (segmentsIntersect(start, end, segmentStart, segmentEnd)
      && !sharesSourceDockingPoint) {
      return true;
    }
  }

  return false;
}

function samePoint(first, second) {
  return first.x === second.x && first.y === second.y;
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
