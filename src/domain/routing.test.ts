import { describe, expect, it } from 'vitest';
import { createOrthogonalRouter, routeOrthogonal } from './routing';
import type { Floor, Pt, Wall } from './types';

const divider: Wall = {
  id: 'divider', a: { x: 2, y: 0 }, b: { x: 2, y: 4 }, thickness: 0.12, kind: 'int', height: 2.7,
};

const floor = (walls: Wall[], openings: Floor['openings'] = []): Pick<Floor, 'walls' | 'openings'> => ({ walls, openings });
const routeLength = (points: Pt[]) => points.slice(1).reduce(
  (length, point, index) => length + Math.hypot(point.x - points[index].x, point.y - points[index].y),
  0,
);

describe('orthogonal cable routing', () => {
  it('finds an orthogonal detour around a wall', () => {
    const points = routeOrthogonal(floor([divider]), { x: 1, y: 2 }, { x: 3, y: 2 });

    expect(points.length).toBeGreaterThan(2);
    expect(points.every((point, index) => index === 0 ||
      Math.abs(point.x - points[index - 1].x) < 1e-6 ||
      Math.abs(point.y - points[index - 1].y) < 1e-6)).toBe(true);
    expect(points.some(point => point.y < 0 || point.y > 4)).toBe(true);
  });

  it('routes through door openings but keeps windows as obstacles', () => {
    const opening = (type: 'door' | 'window') => ({
      id: type, wallId: 'divider', type, offset: 2, width: 0.9, height: 1.8, sill: type === 'window' ? 0.8 : 0,
    });
    const start = { x: 1, y: 2.1 };
    const end = { x: 3, y: 2.1 };
    const doorRoute = routeOrthogonal(floor([divider], [opening('door')]), start, end);
    const windowRoute = routeOrthogonal(floor([divider], [opening('window')]), start, end);

    expect(routeLength(doorRoute)).toBeLessThan(routeLength(windowRoute));
    expect(doorRoute.length).toBeLessThan(windowRoute.length);
  });

  it('reuses one router for multiple routes and rejects invalid settings', () => {
    const router = createOrthogonalRouter(floor([]));

    expect(router({ x: 1, y: 1 }, { x: 3, y: 1 })).toEqual([{ x: 1, y: 1 }, { x: 3, y: 1 }]);
    expect(() => createOrthogonalRouter(floor([]), { cellSize: 0 })).toThrow(RangeError);
  });
});
