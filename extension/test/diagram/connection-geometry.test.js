import { describe, expect, it } from 'vitest';
import {
  getPointOnSegment,
  hasConnectionPath,
  selectLongestConnectionSegment
} from '../../src/diagram/connection-geometry.js';

const points = (...pairs) => pairs.map(([ x, y ]) => ({ x, y }));

describe('hasConnectionPath', () => {
  it('accepts two or more finite waypoints', () => {
    expect(hasConnectionPath({ waypoints: points([ 0, 0 ], [ 10, 0 ]) })).toBe(true);
  });

  it.each([
    [ 'a shape', { x: 0, y: 0, width: 10, height: 10 } ],
    [ 'nothing', undefined ],
    [ 'one waypoint', { waypoints: points([ 0, 0 ]) } ],
    [ 'a waypoint without a number', { waypoints: [ { x: 0, y: 0 }, { x: NaN, y: 0 } ] } ],
    [ 'a missing waypoint', { waypoints: [ { x: 0, y: 0 }, undefined ] } ]
  ])('rejects %s', (_, target) => {
    expect(hasConnectionPath(target)).toBe(false);
  });
});

describe('selectLongestConnectionSegment', () => {
  it('returns the longest segment with its position in the path', () => {
    const selected = selectLongestConnectionSegment(points([ 0, 0 ], [ 0, 30 ], [ 80, 30 ], [ 80, 50 ]));

    expect(selected.segmentCount).toBe(3);
    expect(selected.segment).toMatchObject({ index: 1, dx: 80, dy: 0, length: 80 });
  });

  it('prefers the horizontal one of two segments of the same length', () => {
    expect(selectLongestConnectionSegment(points([ 0, 0 ], [ 50, 0 ], [ 50, 50 ])).segment.index).toBe(0);
    expect(selectLongestConnectionSegment(points([ 0, 0 ], [ 0, 50 ], [ 50, 50 ])).segment.index).toBe(1);
  });

  it('keeps the first of two vertical segments of the same length', () => {
    expect(selectLongestConnectionSegment(points([ 0, 0 ], [ 0, 50 ], [ 10, 50 ], [ 10, 100 ])).segment.index)
      .toBe(0);
  });

  it('returns nothing for a path without length', () => {
    expect(selectLongestConnectionSegment(points([ 5, 5 ], [ 5, 5 ]))).toBeUndefined();
  });
});

describe('getPointOnSegment', () => {
  it('walks along the segment in its direction', () => {
    const { segment } = selectLongestConnectionSegment(points([ 100, 0 ], [ 0, 0 ]));

    expect(getPointOnSegment(segment, 25)).toEqual({ x: 75, y: 0 });
  });
});
