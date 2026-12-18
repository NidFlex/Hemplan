import { describe, expect, it } from 'vitest';
import { buildRooms, clampOpeningOffset, distToSegment, isConvexPolygon, itemPolygon, openingSwing, polygonTriangles, polygonsIntersect, projectPointToWall, rectPolygon, snapPointToWallNetwork, solidPolygonsIntersect, translateWall, wallFrame, wallFrameAt, wallPointAt, wallRenderGeometry, wallRenderSegments } from './geometry';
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

  it('snaps wall endpoints and junctions to the existing wall network within a screen-derived tolerance', () => {
    const horizontal = wall('h', 0, 0, 4, 0);
    expect(snapPointToWallNetwork({ x: 2.03, y: 0.02 }, [horizontal], 0.05)).toEqual({ x: 2.03, y: 0 });
    expect(snapPointToWallNetwork({ x: 4.02, y: 0.01 }, [horizontal], 0.05)).toEqual({ x: 4, y: 0 });
    expect(snapPointToWallNetwork({ x: 4.2, y: 0.2 }, [horizontal], 0.05)).toBeNull();
  });

  it('translates straight and curved walls without changing their shape or mutating the source', () => {
    const straight = wall('straight', 1, 2, 4, 2);
    const movedStraight = translateWall(straight, { x: 0.25, y: -0.1 });
    expect(movedStraight.a).toEqual({ x: 1.25, y: 1.9 });
    expect(movedStraight.b).toEqual({ x: 4.25, y: 1.9 });
    expect(straight.a).toEqual({ x: 1, y: 2 });
    expect(wallFrame(movedStraight).length).toBeCloseTo(wallFrame(straight).length);

    const curved: Wall = {
      ...wall('curved', 0, 0, 4, 0),
      arcMid: { x: 2, y: 1 },
    };
    const movedCurved = translateWall(curved, { x: -0.3, y: 0.4 });
    expect(movedCurved.arcMid).toEqual({ x: 1.7, y: 1.4 });
    expect(wallFrame(movedCurved).length).toBeCloseTo(wallFrame(curved).length);
  });

  it('keeps connected corners square and clips wall outlines to the joined footprint', () => {
    const horizontal = wall('h', 0, 0, 3, 0, 0.2);
    const vertical = wall('v', 0, 0, 0, 2, 0.2);
    const horizontalGeometry = wallRenderGeometry(horizontal, [horizontal, vertical]);
    const verticalGeometry = wallRenderGeometry(vertical, [horizontal, vertical]);
    const segments = [horizontalGeometry, verticalGeometry].flatMap(geometry =>
      [...geometry.outlinePath.matchAll(/M\s*(-?[\d.]+)\s+(-?[\d.]+)\s+L\s*(-?[\d.]+)\s+(-?[\d.]+)/g)]
        .map(match => ({
          dx: Math.abs(Number(match[1]) - Number(match[3])),
          dy: Math.abs(Number(match[2]) - Number(match[4])),
        })));
    expect(segments.length).toBeGreaterThan(0);
    expect(segments.every(segment => segment.dx < 1e-8 || segment.dy < 1e-8)).toBe(true);
    expect(horizontalGeometry.polygon[0]).toEqual({ x: 0.1, y: 0.1 });
    expect(verticalGeometry.polygon[0]).toEqual({ x: -0.1, y: -0.1 });
  });

  it('joins oblique wall endpoints at matching miter points', () => {
    const horizontal = wall('h', -3, 0, 0, 0, 0.2);
    const diagonal = wall('d', 0, 0, -1, 1, 0.2);
    const horizontalPolygon = wallRenderGeometry(horizontal, [horizontal, diagonal]).polygon;
    const diagonalPolygon = wallRenderGeometry(diagonal, [horizontal, diagonal]).polygon;

    expect(horizontalPolygon[1].x).toBeCloseTo(diagonalPolygon[0].x);
    expect(horizontalPolygon[1].y).toBeCloseTo(diagonalPolygon[0].y);
    expect(horizontalPolygon[2].x).toBeCloseTo(diagonalPolygon[3].x);
    expect(horizontalPolygon[2].y).toBeCloseTo(diagonalPolygon[3].y);
    expect(horizontalPolygon[1].x).toBeLessThan(-0.2);
  });

  it('fills the missing quadrant at an orthogonal wall corner without drawing false inner caps', () => {
    const horizontal = wall('h', 0, 0, 3, 0, 0.2);
    const vertical = wall('v', 0, 0, 0, 2, 0.1);
    const geometries = [
      wallRenderGeometry(horizontal, [horizontal, vertical]),
      wallRenderGeometry(vertical, [horizontal, vertical]),
    ];
    const segments = geometries.flatMap(geometry =>
      [...geometry.outlinePath.matchAll(/M\s*(-?[\d.]+)\s+(-?[\d.]+)\s+L\s*(-?[\d.]+)\s+(-?[\d.]+)/g)]
        .map(match => [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])]));

    expect(segments.some(([x1, y1, x2, y2]) =>
      Math.abs(x1) < 1e-8 && Math.abs(x2) < 1e-8 && Math.min(y1, y2) < -1e-8)).toBe(false);
    expect(segments.some(([x1, y1, x2, y2]) =>
      Math.abs(y1) < 1e-8 && Math.abs(y2) < 1e-8 && Math.min(x1, x2) < -1e-8)).toBe(false);
  });

  it('extends only joined endpoints and uses the adjoining wall thickness', () => {
    const isolated = wall('isolated', 0, 0, 3, 0, 0.12);
    const isolatedPolygon = wallRenderGeometry(isolated, [isolated]).polygon;
    expect(Math.min(...isolatedPolygon.map(point => point.x))).toBeCloseTo(0);
    expect(Math.max(...isolatedPolygon.map(point => point.x))).toBeCloseTo(3);

    const horizontal = wall('h', 0, 0, 3, 0, 0.2);
    const vertical = wall('v', 0, 0, 0, 2, 0.1);
    const horizontalPolygon = wallRenderGeometry(horizontal, [horizontal, vertical]).polygon;
    const verticalPolygon = wallRenderGeometry(vertical, [horizontal, vertical]).polygon;
    expect(Math.min(...horizontalPolygon.map(point => point.x))).toBeCloseTo(-0.05);
    expect(Math.min(...verticalPolygon.map(point => point.y))).toBeCloseTo(-0.1);
  });

  it('hides the end cap where a branch wall butts into the middle of a primary wall', () => {
    const main = wall('main', 0, 0, 4, 0, 0.2);
    const branch = wall('branch', 2, 1, 2, 0, 0.1);
    const branchGeometry = wallRenderGeometry(branch, [main, branch]);
    const segments = [...branchGeometry.outlinePath.matchAll(/M\s*(-?[\d.]+)\s+(-?[\d.]+)\s+L\s*(-?[\d.]+)\s+(-?[\d.]+)/g)]
      .map(match => [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])]);
    expect(segments.some(([x1, y1, x2, y2]) => Math.abs(y1) < 1e-8 && Math.abs(y2) < 1e-8 && Math.abs(x1 - x2) > 0.05)).toBe(false);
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

  it('keeps dragged openings within the wall while preserving a valid center offset', () => {
    const host = wall('host', 0, 0, 4, 0);
    const opening = { id: 'o', wallId: 'host', type: 'door' as const, offset: 2, width: 0.8, height: 2.05, sill: 0 };

    expect(clampOpeningOffset(host, opening, -1)).toBeCloseTo(0.4);
    expect(clampOpeningOffset(host, opening, 2.7)).toBeCloseTo(2.7);
    expect(clampOpeningOffset(host, opening, 5)).toBeCloseTo(3.6);
  });

  it('keeps door mounting position independent from swing direction on thick curved walls', () => {
    const curvedWall: Wall = {
      id: 'arc',
      a: { x: 0, y: 0 },
      arcMid: { x: 1, y: 1 },
      b: { x: 2, y: 0 },
      thickness: 0.2,
      kind: 'int',
      height: 2.7,
    };
    const offset = Math.PI / 2;
    const center = wallPointAt(curvedWall, offset);
    const frame = wallFrameAt(curvedWall, offset);
    const projection = projectPointToWall({ x: center.x + frame.nx * 0.25, y: center.y + frame.ny * 0.25 }, curvedWall);
    const door = { id: 'door', wallId: 'arc', type: 'door' as const, offset, width: 0.8, height: 2, sill: 0 };
    const sideA = openingSwing(curvedWall, { ...door, mount: 'side-a', side: 1 });
    const otherSwing = openingSwing(curvedWall, { ...door, mount: 'side-a', side: -1 });

    expect(wallFrame(curvedWall).length).toBeCloseTo(Math.PI);
    expect(projection.offset).toBeCloseTo(offset);
    expect(projection.distance).toBeCloseTo(0.25);
    expect(sideA.center.x).toBeCloseTo(center.x);
    expect(sideA.center.y).toBeCloseTo(center.y + 0.1);
    expect(otherSwing.center).toEqual(sideA.center);
    expect(otherSwing.leaf.y).not.toBeCloseTo(sideA.leaf.y);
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
  it('uses the curved wall boundary when extracting room bounds and areas', () => {
    const curved: Pick<Floor, 'walls' | 'openings' | 'roomNames'> = {
      walls: [
        { ...wall('arc', 0, 0, 2, 0, 0.1), arcMid: { x: 1, y: 1 } },
        wall('left', 0, 0, 0, -2, 0.1),
        wall('bottom', 0, -2, 2, -2, 0.1),
        wall('right', 2, -2, 2, 0, 0.1),
      ],
      openings: [],
      roomNames: {},
    };

    const rooms = buildRooms(curved).rooms;

    expect(rooms).toHaveLength(1);
    expect(rooms[0].area).toBeGreaterThan(3.5);
    expect(rooms[0].bbox.y).toBeLessThan(-1.9);
  });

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

describe('wall render segments (3D joints match 2D)', () => {
  it('extends wall ends into the corner miter instead of leaving a gap', () => {
    const walls = [wall('north', 0, 0, 4, 0), wall('east', 4, 0, 4, 3)];
    const north = wallRenderSegments(walls[0], walls);
    const east = wallRenderSegments(walls[1], walls);
    const northEnd = north[north.length - 1].polygon;
    const eastStart = east[0].polygon;
    // Стык продлён за конец оси на половину толщины соседней стены (митра).
    expect(Math.max(...northEnd.map(point => point.x))).toBeGreaterThan(4.05);
    expect(Math.min(...eastStart.map(point => point.y))).toBeLessThan(-0.05);
  });

  it('subdivides long walls into short segments for stable depth sorting', () => {
    const walls = [wall('long', 0, 0, 6, 0)];
    const segments = wallRenderSegments(walls[0], walls, [], 0.6);
    expect(segments.length).toBeGreaterThanOrEqual(10);
    for (const segment of segments) {
      expect(segment.to - segment.from).toBeLessThanOrEqual(0.61);
    }
  });
});
