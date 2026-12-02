import { describe, expect, it } from 'vitest';
import { buildRooms, distToSegment, isConvexPolygon, itemPolygon, openingSwing, polygonTriangles, polygonsIntersect, rectPolygon, solidPolygonsIntersect, wallFrame } from './geometry';
import type { Floor, Wall } from './types';

const wall = (id: string, ax: number, ay: number, bx: number, by: number, thickness = 0.12): Wall => ({
  id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness, kind: 'ext', height: 2.7,
});

function apartment(divider = true, openings: Floor['openings'] = []): Pick<Floor, 'walls' | 'openings' | 'roomNames'> {
  const walls = [
    wall('north', 0, 0, 4, 0),
    wall('east', 4, 0, 4, 3),
    wall('south', 4, 3, 0, 3),
    wall('west', 0, 3, 0, 0),
  ];
  if (divider) walls.push({ ...wall('divider', 2, 0, 2, 3), kind: 'part' });
  return { walls, openings, roomNames: {} };
}

describe('geometry primitives', () => {
  it('uses the bounded segment for distance and returns a unit wall frame', () => {
    expect(distToSegment({ x: 4, y: 1 }, { x: 0, y: 0 }, { x: 2, y: 0 })).toBeCloseTo(Math.sqrt(5));
    const frame = wallFrame(wall('w', 1, 1, 4, 5));
    expect(Math.hypot(frame.ux, frame.uy)).toBeCloseTo(1);
    expect(Math.hypot(frame.nx, frame.ny)).toBeCloseTo(1);
  });

  it('translates and rotates custom item polygons around the item center', () => {
    const item = {
      x: 2, y: 1, w: 1, h: 1, rot: 90,
      poly: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.5, y: 1 }],
    };
    const polygon = itemPolygon(item);
    expect(polygon[0].x).toBeCloseTo(3);
    expect(polygon[0].y).toBeCloseTo(1);
    expect(polygon[2].x).toBeCloseTo(2);
    expect(polygon[2].y).toBeCloseTo(1.5);
    expect(itemPolygon({ ...item, poly: undefined })).toEqual(rectPolygon(item));
    expect(itemPolygon(item, { x: 0, y: 0 })[0].x).toBeCloseTo(1);
  });

  it('computes door hinge, leaf and swing arc from side and hinge settings', () => {
    const wall = { id: 'w', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.12, kind: 'int' as const, height: 2.7 };
    const opening = { id: 'o', wallId: 'w', type: 'door' as const, offset: 2, width: 0.8, height: 2.05, sill: 0 };

    const hingeB = openingSwing(wall, { ...opening, side: 1, hinge: 'b' });
    expect(hingeB.hinge).toEqual({ x: 2.4, y: 0 });
    expect(hingeB.leaf).toEqual({ x: 2.4, y: 0.8 });
    expect(hingeB.sweep).toBe(0);

    const hingeA = openingSwing(wall, { ...opening, side: 1, hinge: 'a' });
    expect(hingeA.hinge).toEqual({ x: 1.6, y: 0 });
    expect(hingeA.sweep).toBe(1);

    const otherSide = openingSwing(wall, { ...opening, side: -1, hinge: 'b' });
    expect(otherSide.leaf).toEqual({ x: 2.4, y: -0.8 });
  });

  it('triangulates concave contours and detects their real overlaps', () => {
    const contour = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.4 }, { x: 0.4, y: 0.4 }, { x: 0.4, y: 1 }, { x: 0, y: 1 }];
    expect(isConvexPolygon(contour)).toBe(false);
    expect(polygonTriangles(contour)).toHaveLength(4);
    const notch = [{ x: 0.5, y: 0.5 }, { x: 0.9, y: 0.5 }, { x: 0.9, y: 0.9 }, { x: 0.5, y: 0.9 }];
    const body = [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.1 }, { x: 0.5, y: 0.5 }, { x: 0.1, y: 0.5 }];
    expect(solidPolygonsIntersect(contour, notch)).toBe(false);
    expect(solidPolygonsIntersect(contour, body)).toBe(true);
    expect(isConvexPolygon(notch)).toBe(true);
  });

  it('rotates a rectangle around its center and treats touching edges as non-overlapping', () => {
    const rotated = rectPolygon({ x: 0, y: 0, w: 2, h: 1, rot: 136 });
    expect(rotated).toHaveLength(4);
    expect(Math.hypot(rotated[1].x - rotated[0].x, rotated[1].y - rotated[0].y)).toBeCloseTo(2);
    expect(polygonsIntersect(
      [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
      [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }, { x: 1, y: 1 }],
    )).toBe(false);
  });
});

describe('room extraction', () => {
  it('separates rooms at door openings but connects them through open passages', () => {
    const door = (id: string, offset: number) => ({
      id, wallId: 'divider', type: 'door' as const, offset, width: 0.7, height: 2, sill: 0,
    });
    const proem = (id: string, offset: number) => ({
      id, wallId: 'divider', type: 'proem' as const, offset, width: 0.9, height: 2.1, sill: 0,
    });
    expect(buildRooms(apartment(true, [door('door-a', 0.8), door('door-b', 2.2)])).rooms).toHaveLength(2);
    expect(buildRooms(apartment(true, [proem('proem-a', 1.5)])).rooms).toHaveLength(1);
    expect(buildRooms(apartment()).rooms).toHaveLength(2);
  });

  it('treats a window opening as passable in room extraction, as v43 does', () => {
    const window = {
      id: 'window', wallId: 'divider', type: 'window' as const, offset: 1.5, width: 0.8, height: 1.2, sill: 0.8,
    };

    expect(buildRooms(apartment(true, [window])).rooms).toHaveLength(1);
  });

  it('keeps external window openings from connecting the room to the outside', () => {
    const window = {
      id: 'window', wallId: 'north', type: 'window' as const, offset: 2, width: 0.8, height: 1.2, sill: 0.8,
    };

    expect(buildRooms(apartment(false, [window])).rooms).toHaveLength(1);
  });
});
