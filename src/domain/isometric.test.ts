import { describe, expect, it } from 'vitest';
import { projectPoint3D } from './isometric';

describe('isometric projection', () => {
  const camera = { rotation: 0, tilt: 45, zoom: 1, center: { x: 0, y: 0 } };
  const viewport = { width: 800, height: 500, scale: 50 };

  it('projects height upwards and preserves the center of the plan at zero height', () => {
    const floor = projectPoint3D({ x: 0, y: 0, z: 0 }, camera, viewport);
    const raised = projectPoint3D({ x: 0, y: 0, z: 2 }, camera, viewport);

    expect(floor).toMatchObject({ x: 400, y: 260 });
    expect(raised.y).toBeLessThan(floor.y);
    expect(raised.depth).toBeGreaterThan(floor.depth);
  });

  it('rotates plan coordinates around the camera center', () => {
    const point = projectPoint3D(
      { x: 2, y: 0, z: 0 },
      { ...camera, rotation: 90 },
      viewport,
    );

    expect(point.x).toBeCloseTo(400);
    expect(point.y).toBeGreaterThan(260);
  });
});
