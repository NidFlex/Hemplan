import { describe, expect, it } from 'vitest';
import {
  filletRoute,
  insertRoutePoint,
  moveRouteSegment,
  moveRouteVertex,
  orthogonalizeRoute,
  prepareRouteSegment,
} from './route-editing';
import type { RoutePoint } from './types';

const route: RoutePoint[] = [
  { x: 0, y: 0, z: 2 },
  { x: 2, y: 0, z: 2 },
  { x: 2, y: 2, z: 2 },
];

describe('orthogonal route editing', () => {
  it('does not add elevation fields to a 2D route', () => {
    expect(orthogonalizeRoute([{ x: 0, y: 0 }, { x: 2, y: 1 }])).toEqual([
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
    ]);
  });

  it('rounds route corners while preserving endpoints and height', () => {
    const result = filletRoute(route, 0.5);

    expect(result[0]).toEqual(route[0]);
    expect(result[result.length - 1]).toEqual(route[route.length - 1]);
    expect(result).toHaveLength(7);
    expect(result[2]).toMatchObject({ x: 1.71875, y: 0.03125, z: 2 });
    expect(result.slice(1, -1)).not.toContainEqual(route[1]);
  });

  it('leaves route geometry unchanged when the fillet radius is disabled', () => {
    expect(filletRoute(route, 0)).toEqual(route);
  });

  it('inserts an orthogonal elbow without introducing diagonal segments', () => {
    const result = insertRoutePoint(route, 0, { x: 1, y: 0.5 });

    expect(result).toEqual([
      { x: 0, y: 0, z: 2 },
      { x: 1, y: 0, z: 2 },
      { x: 1, y: 0.5, z: 2 },
      { x: 2, y: 0.5, z: 2 },
      { x: 2, y: 2, z: 2 },
    ]);
  });

  it('moves an elbow and keeps adjacent segments orthogonal', () => {
    const result = moveRouteVertex(route, 1, { x: 1, y: 1 });

    expect(result).toEqual([
      { x: 0, y: 0, z: 2 },
      { x: 1, y: 0, z: 2 },
      { x: 1, y: 1, z: 2 },
      { x: 2, y: 1, z: 2 },
      { x: 2, y: 2, z: 2 },
    ]);
  });

  it('isolates a dragged segment from adjacent collinear segments', () => {
    const source: RoutePoint[] = [
      { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 },
    ];
    const prepared = prepareRouteSegment(source, 0, true);
    const result = moveRouteSegment(prepared.points, prepared.index, true, 0.5);

    expect(result[0].y).toBe(0);
    expect(result[1].y).toBe(0.5);
    expect(result[2].y).toBe(0.5);
    expect(result[result.length - 1].y).toBe(1);
  });
});
