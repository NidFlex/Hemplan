import { describe, expect, it } from 'vitest';
import { clipNearPlane, projectPoint3D, toCameraSpace } from './isometric';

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

describe('walk-through camera', () => {
  const camera = { x: 0, y: 0, z: 1.6, yaw: 0, pitch: 0 };

  it('measures forward distance along the view direction', () => {
    const ahead = toCameraSpace({ x: 0, y: 3, z: 1.6 }, camera);
    const behind = toCameraSpace({ x: 0, y: -3, z: 1.6 }, camera);
    expect(ahead.forward).toBeCloseTo(3);
    expect(behind.forward).toBeCloseTo(-3);
  });

  it('clips geometry behind the near plane instead of inverting it', () => {
    const spaces = [
      { right: -1, up: 0, forward: 2 },
      { right: 1, up: 0, forward: 2 },
      { right: 1, up: 0, forward: -2 },
      { right: -1, up: 0, forward: -2 },
    ];
    const clipped = clipNearPlane(spaces, 0.05);
    expect(clipped.length).toBe(4);
    for (const space of clipped) {
      expect(space.forward).toBeGreaterThanOrEqual(0.05);
    }
  });

  it('drops faces entirely behind the camera', () => {
    const spaces = [
      { right: -1, up: 0, forward: -1 },
      { right: 1, up: 0, forward: -1 },
      { right: 0, up: 1, forward: -2 },
    ];
    expect(clipNearPlane(spaces, 0.05).length).toBe(0);
  });
});
