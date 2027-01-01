import { getDi, is } from 'bpmn-js/lib/util/ModelUtil.js';

/**
 * Pure geometry of one BPMN plane. Generated comments are planned on this copy,
 * so nothing in the diagram changes before the whole plan is known to work.
 *
 * @typedef {{ x: number, y: number, width: number, height: number }} Bounds
 * @typedef {{ x: number, y: number, original?: { x: number, y: number } }} Waypoint
 * @typedef {Bounds | { waypoints: Waypoint[] }} Geometry
 */

export function readGeometry(element) {
  if (element.waypoints) {
    return { waypoints: element.waypoints.map(copyWaypoint) };
  }

  const { x, y, width, height } = element;
  return { x, y, width, height };
}

export function sameGeometry(first, second) {
  if (!first || !second || Boolean(first.waypoints) !== Boolean(second.waypoints)) {
    return false;
  }

  if (first.waypoints) {
    return first.waypoints.length === second.waypoints.length
      && first.waypoints.every((point, index) => samePoint(point, second.waypoints[index]));
  }

  return samePoint(first, second)
    && first.width === second.width
    && first.height === second.height;
}

export function samePoint(first, second) {
  return first.x === second.x && first.y === second.y;
}

export function hasBounds(element) {
  return !element.waypoints
    && Number.isFinite(element.x)
    && Number.isFinite(element.y)
    && element.width > 0
    && element.height > 0;
}

/**
 * Shapes that enclose other content and therefore grow when space is inserted
 * inside them, while every other shape keeps its size.
 */
export function isResizable(element) {
  return !element.labelTarget && !element.waypoints && (
    is(element, 'bpmn:Participant')
      || is(element, 'bpmn:Lane')
      || is(element, 'bpmn:Group')
      || (is(element, 'bpmn:SubProcess') && Boolean(getDi(element)?.isExpanded))
  );
}

/** Outermost enclosing shape (usually the pool), or undefined on the bare plane. */
function getFrame(element) {
  let frame;
  for (let current = element; current; current = current.parent) {
    if (isResizable(current) && hasBounds(current)) {
      frame = current;
    }
  }
  return frame;
}

/**
 * Shift everything beyond a vertical line by `delta`. Shapes that span the line
 * and enclose content are resized, all others keep their position; labels and
 * boundary events follow the element they belong to.
 *
 * @param {Map<any, Geometry>} geometry updated in place
 * @param {number} delta
 * @param {(x: number, element: any) => boolean} isBeyond
 * @param {(x: number, element: any) => boolean} [isInStrip] marks waypoints inside
 *   space that is being removed; bends of a connection crossing it are squeezed
 */
export function displace(geometry, delta, isBeyond, isInStrip = () => false) {
  const offsets = new Map();
  const next = new Map();

  const offsetOf = shape => {
    if (!offsets.has(shape)) {
      offsets.set(shape, calculateOffset(shape));
    }
    return offsets.get(shape);
  };

  const byPosition = (x, element) => ({ x: isBeyond(x, element) ? delta : 0, width: 0 });

  const calculateOffset = shape => {
    const bounds = geometry.get(shape);
    const owner = shape.labelTarget || shape.host;
    const ownerGeometry = owner && geometry.get(owner);

    if (ownerGeometry) {
      const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
      if (ownerGeometry.waypoints) {
        return byPosition(getNearestPoint(ownerGeometry.waypoints, center).x, shape);
      }
      return isResizable(owner)
        ? byPosition(center.x, shape)
        : { x: offsetOf(owner).x, width: 0 };
    }

    const offset = byPosition(bounds.x, shape);
    if (!offset.x && isResizable(shape) && isBeyond(bounds.x + bounds.width, shape)) {
      offset.width = delta;
    }
    return offset;
  };

  // The end of a connection stays docked to its shape.
  const isEndMoved = (shape, point, connection) =>
    shape && !shape.waypoints && geometry.has(shape) && !isResizable(shape)
      ? offsetOf(shape).x !== 0
      : isBeyond(point.x, connection);

  for (const [ element, current ] of geometry) {
    if (current.waypoints) {
      const waypoints = displaceWaypoints(current.waypoints, delta, {
        startMoved: isEndMoved(element.source, current.waypoints[0], element),
        endMoved: isEndMoved(element.target, current.waypoints.at(-1), element),
        isBeyond: x => isBeyond(x, element),
        isInStrip: x => isInStrip(x, element)
      });
      if (waypoints) {
        next.set(element, { waypoints });
      }
      continue;
    }

    const offset = offsetOf(element);
    if (offset.x || offset.width) {
      next.set(element, {
        ...current,
        x: current.x + offset.x,
        width: current.width + offset.width
      });
    }
  }

  for (const [ element, changed ] of next) {
    geometry.set(element, changed);
  }
}

function displaceWaypoints(waypoints, delta, { startMoved, endMoved, isBeyond, isInStrip }) {
  const last = waypoints.length - 1;
  const { start, end: endDock } = getDockedWaypoints(waypoints);
  const moved = waypoints.map((point, index) =>
    index <= start ? startMoved : index >= endDock ? endMoved : isBeyond(point.x));
  const squeezed = waypoints.map((point, index) =>
    index > start && index < endDock && isInStrip(point.x));
  if (!moved.includes(true) && !squeezed.includes(true)) {
    return undefined;
  }

  const xs = waypoints.map((point, index) => point.x + (moved[index] ? delta : 0));
  for (let first = 1; first < last; first++) {
    if (!squeezed[first]) {
      continue;
    }
    let end = first;
    while (squeezed[end + 1]) {
      end++;
    }
    const before = first - 1;
    const after = end + 1;
    if (moved[before] !== moved[after] && waypoints[before].x !== waypoints[after].x) {
      const ratio = (xs[after] - xs[before]) / (waypoints[after].x - waypoints[before].x);
      for (let index = first; index <= end; index++) {
        xs[index] = Math.round(xs[before] + (waypoints[index].x - waypoints[before].x) * ratio);
      }
    }
    first = end;
  }

  return waypoints.flatMap((point, index) => {
    const shift = xs[index] - point.x;
    const result = [ {
      ...point,
      x: xs[index],
      ...(point.original && { original: { ...point.original, x: point.original.x + shift } })
    } ];

    // Keep a vertical segment orthogonal when only one of its ends moves.
    const following = waypoints[index + 1];
    if (following && following.x === point.x && following.y !== point.y && xs[index + 1] !== xs[index]) {
      const y = Math.round((point.y + following.y) / 2);
      result.push({ x: xs[index], y }, { x: xs[index + 1], y });
    }
    return result;
  });
}

/**
 * The ends of a connection and the vertical segments next to them move with the
 * shapes they are docked to: indexes up to `start` and from `end`.
 */
function getDockedWaypoints(waypoints) {
  const last = waypoints.length - 1;
  let start = 0;
  while (start + 1 < last && waypoints[start + 1].x === waypoints[start].x) {
    start++;
  }
  let end = last;
  while (end - 1 > start && waypoints[end - 1].x === waypoints[end].x) {
    end--;
  }
  return { start, end };
}

// Distance kept between content the user changed and its neighbours when
// inserted space is removed.
const CONTENT_PADDING = 10;

/**
 * The layout of one plane together with the space inserted for comments.
 *
 * `record` is immutable and describes the inserted space:
 * - `strips`: free vertical strips `{ at, size }` that were inserted,
 * - `expected`: geometry as the comment rendering left it,
 * - `base`: geometry without any inserted space.
 *
 * An element whose current geometry differs from `expected` was changed by the
 * user. A pool that was moved as a whole moves its coordinate system along.
 */
export class CommentSpace {
  constructor(elements, record, isGenerated = () => false, isForeignComment = () => false) {
    this.geometry = new Map(elements.map(element => [ element, readGeometry(element) ]));
    this.record = record;
    this._isGenerated = isGenerated;
    this._isForeignComment = isForeignComment;
    this._holdsSpace = () => true;
  }

  insert(at, size, frameOf) {
    const cut = at - this._getFrameShift(frameOf).x;

    if (!this.record) {
      const base = new Map([ ...this.geometry ].filter(([ element ]) => !this._isGenerated(element)));
      this.record = { base, expected: base, strips: [] };
    }

    const expected = new Map(this.record.expected);
    this._displace(size, x => x > cut);
    displace(expected, size, x => x > cut);

    let merged = false;
    const strips = this.record.strips.map(strip => {
      if (!merged && strip.at <= cut && cut <= strip.at + strip.size) {
        merged = true;
        return { at: strip.at, size: strip.size + size };
      }
      return strip.at > cut ? { at: strip.at + size, size: strip.size } : strip;
    });
    if (!merged) {
      strips.push({ at: cut, size });
    }
    this.record = { ...this.record, expected, strips };
  }

  /** Geometry after inserting space, without inserting it. */
  preview(at, size, frameOf) {
    const cut = at - this._getFrameShift(frameOf).x;
    const current = this.geometry;
    this.geometry = new Map(current);
    try {
      this._displace(size, x => x > cut);
      return this.geometry;
    } finally {
      this.geometry = current;
    }
  }

  /** Give back the inserted space a removed comment occupied. */
  reclaim(bounds, frameOf) {
    const left = bounds.x - this._getFrameShift(frameOf).x;
    this._collapse(strip => strip.at < left + bounds.width && left < strip.at + strip.size);
  }

  /**
   * Give back all inserted space and forget about it. Generated comments of
   * other extensions hold none of it: their own switch removes them later, and
   * then nobody would know about the space any more.
   */
  restore() {
    this._holdsSpace = element =>
      ![ element, element.source, element.target ].some(this._isForeignComment);
    this._collapse(() => true);
    this.record = undefined;
  }

  _collapse(isAffected) {
    // Later strips first, so the position of the remaining ones stays valid.
    const affected = (this.record?.strips || []).filter(isAffected)
      .sort((first, second) => second.at - first.at);
    affected.forEach(strip => this._collapseStrip(strip));

    if (this.record && !this.record.strips.length) {
      for (const [ element, base ] of this.record.base) {
        if (this.geometry.has(element) && this._isUnchanged(element)) {
          this.geometry.set(element, translate(base, this._getFrameShift(element)));
        }
      }
      this.record = undefined;
    }
  }

  _collapseStrip(strip) {
    const { size, cut } = this._getRemovableSpace(strip);
    if (size <= 0) {
      return;
    }

    const isBeyond = x => x > cut;
    const isInStrip = x => x > strip.at && x < strip.at + strip.size;
    const expected = new Map(this.record.expected);
    this._displace(-size, isBeyond, isInStrip);
    displace(expected, -size, isBeyond, isInStrip);

    this.record = {
      ...this.record,
      expected,
      strips: this.record.strips.flatMap(other => {
        if (other === strip) {
          return size < strip.size ? [ { at: strip.at, size: strip.size - size } ] : [];
        }
        return [ other.at > strip.at ? { at: other.at - size, size: other.size } : other ];
      })
    };
  }

  _displace(delta, isBeyond, isInStrip = () => false) {
    const shifts = new Map([ ...this.geometry.keys() ]
      .map(element => [ element, this._getFrameShift(element).x ]));
    displace(
      this.geometry,
      delta,
      (x, element) => isBeyond(x - shifts.get(element)),
      (x, element) => isInStrip(x - shifts.get(element))
    );
  }

  /**
   * How much of a strip can be removed, and where, without pushing content the
   * user added or changed into its neighbours. Unchanged content always fits,
   * because it returns to where it was.
   */
  _getRemovableSpace(strip) {
    const end = strip.at + strip.size;
    const changed = this._getChangedContent(strip);
    if (!changed.length) {
      return { size: strip.size, cut: end };
    }

    // Content right of the cut moves. Changed content may end up on either side.
    const cuts = [ end, strip.at, ...changed
      .map(({ element, bounds }) => bounds.x - this._getFrameShift(element).x - 0.5)
      .filter(x => x > strip.at && x < end) ];
    let best = { size: 0, cut: end };
    for (const cut of new Set(cuts)) {
      const size = Math.floor(Math.min(strip.size, this._getFreeDistance(changed, cut, strip)));
      if (size > best.size) {
        best = { size, cut };
      }
    }
    return best;
  }

  /** Changed shapes, and bends of changed connections that only visit the strip. */
  _getChangedContent(strip) {
    const changed = [];
    for (const [ element, current ] of this.geometry) {
      // Labels follow the element they belong to.
      if (element.labelTarget || is(element, 'bpmn:Lane')
        || this._isUnchanged(element) || !this._holdsSpace(element)) {
        continue;
      }
      if (current.waypoints) {
        const origin = strip.at + this._getFrameShift(element).x;
        changed.push(...getTurningBounds(current.waypoints, origin, strip.size)
          .map(bounds => ({ element, bounds })));
      } else {
        changed.push({ element, bounds: current });
      }
    }
    return changed;
  }

  /** How far everything beyond the cut can move left before it meets content. */
  _getFreeDistance(changed, cut, strip) {
    const moved = this._probe(cut);
    let distance = Infinity;
    const limit = (left, right) => {
      if (left <= right) {
        distance = Math.min(distance, Math.max(0, right - left - CONTENT_PADDING));
      }
    };

    for (const { element, bounds } of changed) {
      const [ isLeftMoved, isRightMoved ] = element.waypoints
        ? [ moved.isBeyond(bounds.x, element), moved.isBeyond(bounds.x, element) ]
        : moved.edges(element);
      const right = bounds.x + bounds.width;

      if (isRightMoved && !isLeftMoved && !this._isWidenedBy(strip, element)) {
        return 0;
      }

      for (const [ other, current ] of this.geometry) {
        if (other === element || is(other, 'bpmn:Lane') || is(other, 'bpmn:Group')
          || !this._holdsSpace(other)) {
          continue;
        }

        if (current.waypoints) {
          if (element.waypoints || other.source === element || other.target === element) {
            continue;
          }
          for (const segment of moved.segments(other)) {
            if (segment.top < bounds.y + bounds.height && segment.bottom > bounds.y) {
              if (segment.isMoved && !isRightMoved) {
                limit(right, segment.left);
              } else if (segment.isFixed && isLeftMoved) {
                limit(segment.right, bounds.x);
              }
            }
          }
          continue;
        }

        const [ isOtherLeftMoved, isOtherRightMoved ] = moved.edges(other);
        const otherRight = current.x + current.width;
        if (isAncestor(other, element)) {
          if (isOtherRightMoved && !isRightMoved) {
            limit(right, otherRight);
          }
          if (isLeftMoved && !isOtherLeftMoved) {
            limit(current.x, bounds.x);
          }
        } else if (isAncestor(element, other)) {
          if (isRightMoved && !isOtherRightMoved) {
            limit(otherRight, right);
          }
          if (isOtherLeftMoved && !isLeftMoved) {
            limit(bounds.x, current.x);
          }
        } else if (current.y < bounds.y + bounds.height && current.y + current.height > bounds.y) {
          if (isOtherLeftMoved && !isRightMoved) {
            limit(right, current.x);
          }
          if (isLeftMoved && !isOtherRightMoved) {
            limit(otherRight, bounds.x);
          }
        }
      }
    }
    return distance;
  }

  /**
   * Whether a strip runs through a shape. Removing it narrows only such shapes.
   * One edge inside the strip is not enough: the user put it there.
   */
  _isWidenedBy({ at, size }, element) {
    const covers = (bounds, shift = 0) => Boolean(bounds)
      && bounds.x - shift <= at && bounds.x + bounds.width - shift >= at + size;
    return covers(this.geometry.get(element), this._getFrameShift(element).x)
      || covers(this.record.expected.get(element));
  }

  /** Find out what moves for a cut by moving a copy of the geometry. */
  _probe(cut) {
    const { geometry } = this;
    this.geometry = new Map(geometry);
    this._displace(-1, x => x > cut);
    const probed = this.geometry;
    this.geometry = geometry;

    const isBeyond = (x, element) => x - this._getFrameShift(element).x > cut;
    return {
      isBeyond,
      edges: shape => {
        const before = geometry.get(shape);
        const after = probed.get(shape);
        return [ after.x !== before.x, after.x + after.width !== before.x + before.width ];
      },
      segments: connection => {
        const { waypoints } = geometry.get(connection);
        const isMoved = waypoints.map(point => isBeyond(point.x, connection));
        return waypoints.slice(1).map((end, index) => {
          const start = waypoints[index];
          return {
            left: Math.min(start.x, end.x),
            right: Math.max(start.x, end.x),
            top: Math.min(start.y, end.y),
            bottom: Math.max(start.y, end.y),
            isMoved: isMoved[index] && isMoved[index + 1],
            isFixed: !isMoved[index] && !isMoved[index + 1]
          };
        });
      }
    };
  }

  _isUnchanged(element) {
    const expected = this.record?.expected.get(element);
    return Boolean(expected) && !this._isGenerated(element) && sameGeometry(
      this.geometry.get(element),
      translate(expected, this._getFrameShift(element))
    );
  }

  /** How far the user moved the enclosing pool as a whole. */
  _getFrameShift(element) {
    const frame = getFrame(element);
    const expected = frame && this.record?.expected.get(frame);
    const current = frame && this.geometry.get(frame);
    if (!expected || !current
      || expected.width !== current.width
      || expected.height !== current.height) {
      return { x: 0, y: 0 };
    }
    return { x: current.x - expected.x, y: current.y - expected.y };
  }
}

function translate(geometry, { x, y }) {
  if (!x && !y) {
    return geometry;
  }
  const move = point => ({ ...point, x: point.x + x, y: point.y + y });
  return geometry.waypoints
    ? {
      waypoints: geometry.waypoints.map(point => ({
        ...move(point),
        ...(point.original && { original: move(point.original) })
      }))
    }
    : move(geometry);
}

function copyWaypoint(point) {
  return {
    x: point.x,
    y: point.y,
    ...(point.original && { original: { x: point.original.x, y: point.original.y } })
  };
}

/**
 * Bends of a connection that enters the strip and leaves it on the same side.
 * A connection that crosses the strip is squeezed instead.
 */
function getTurningBounds(waypoints, origin, size) {
  const docked = getDockedWaypoints(waypoints);
  const isInside = ({ x }) => x > origin && x < origin + size;
  const isLeft = ({ x }) => x <= origin + size / 2;
  const result = [];

  for (let first = docked.start + 1; first < docked.end; first++) {
    if (!isInside(waypoints[first])) {
      continue;
    }
    let end = first;
    while (end + 1 < docked.end && isInside(waypoints[end + 1])) {
      end++;
    }
    if (isLeft(waypoints[first - 1]) === isLeft(waypoints[end + 1])) {
      const xs = waypoints.slice(first, end + 1).map(point => point.x);
      const ys = waypoints.slice(first, end + 1).map(point => point.y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      result.push({ x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y });
    }
    first = end;
  }
  return result;
}

function isAncestor(candidate, element) {
  for (let parent = element.parent; parent; parent = parent.parent) {
    if (parent === candidate) {
      return true;
    }
  }
  return false;
}

function getNearestPoint(waypoints, point) {
  let nearest = waypoints[0];
  let shortest = Infinity;

  for (let index = 1; index < waypoints.length; index++) {
    const start = waypoints[index - 1];
    const deltaX = waypoints[index].x - start.x;
    const deltaY = waypoints[index].y - start.y;
    const squaredLength = deltaX ** 2 + deltaY ** 2;
    const ratio = squaredLength
      ? Math.min(1, Math.max(0,
        ((point.x - start.x) * deltaX + (point.y - start.y) * deltaY) / squaredLength))
      : 0;
    const candidate = { x: start.x + ratio * deltaX, y: start.y + ratio * deltaY };
    const distance = Math.hypot(point.x - candidate.x, point.y - candidate.y);
    if (distance < shortest) {
      nearest = candidate;
      shortest = distance;
    }
  }
  return nearest;
}
