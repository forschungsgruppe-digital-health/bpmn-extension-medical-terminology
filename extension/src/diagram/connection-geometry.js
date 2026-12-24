/**
 * @typedef {{ x: number, y: number }} Point
 * @typedef {{ index: number, start: Point, end: Point, dx: number, dy: number, length: number }} Segment
 */

/**
 * Whether an element or a geometry is a connection with a drawable path.
 *
 * @param {{ waypoints?: unknown } | null | undefined} target
 * @returns {boolean}
 */
export function hasConnectionPath(target) {
  return Boolean(
    Array.isArray(target?.waypoints)
      && target.waypoints.length >= 2
      && target.waypoints.every(point => Number.isFinite(point?.x) && Number.isFinite(point?.y))
  );
}

/**
 * The longest straight segment of a connection: the part with the most room
 * for a badge or an association, away from the bends. Of two segments of the
 * same length the horizontal one wins, and of two such the later one.
 *
 * @param {Point[]} waypoints
 * @returns {{ segment: Segment, segmentCount: number } | undefined} `undefined`
 *   when every waypoint is the same point.
 */
export function selectLongestConnectionSegment(waypoints) {
  let best;

  for (let index = 1; index < waypoints.length; index++) {
    const start = waypoints[index - 1];
    const end = waypoints[index];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const candidate = { index: index - 1, start, end, dx, dy, length: Math.hypot(dx, dy) };

    if (
      !best
      || candidate.length > best.length
      || candidate.length === best.length && Math.abs(dx) >= Math.abs(dy)
    ) {
      best = candidate;
    }
  }

  if (!best || best.length === 0) {
    return undefined;
  }

  return { segment: best, segmentCount: waypoints.length - 1 };
}

/**
 * The point at `distance` from the start of a segment.
 *
 * @param {Segment} segment
 * @param {number} distance
 * @returns {Point}
 */
export function getPointOnSegment(segment, distance) {
  const ratio = distance / segment.length;

  return {
    x: segment.start.x + segment.dx * ratio,
    y: segment.start.y + segment.dy * ratio
  };
}
