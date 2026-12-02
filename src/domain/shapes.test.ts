import { describe, expect, it } from 'vitest';
import { polyBounds } from './geometry';
import { shapePolygon } from './shapes';

describe('furniture shape presets', () => {
  it('returns null for rectangles and keeps every preset inside its footprint', () => {
    expect(shapePolygon('rect', 1.4, 0.7)).toBeNull();
    for (const shape of ['u', 'l', 'round'] as const) {
      const polygon = shapePolygon(shape, 1.4, 0.7);
      expect(polygon).not.toBeNull();
      const bounds = polyBounds(polygon!);
      expect(bounds.x).toBeCloseTo(0);
      expect(bounds.y).toBeCloseTo(0);
      expect(bounds.w).toBeCloseTo(1.4);
      expect(bounds.h).toBeCloseTo(0.7);
    }
  });

  it('cuts a notch for U and L shapes and approximates an ellipse for round', () => {
    const u = shapePolygon('u', 1.6, 0.8)!;
    expect(u).toHaveLength(8);
    expect(u.some(point => point.y > 0 && point.y < 0.8 && point.x > 0 && point.x < 1.6)).toBe(true);
    const l = shapePolygon('l', 1.6, 0.8)!;
    expect(l).toHaveLength(6);
    const round = shapePolygon('round', 1.2, 1.2)!;
    expect(round).toHaveLength(24);
    expect(round[0].x).toBeCloseTo(1.2);
    expect(round[6].y).toBeCloseTo(1.2);
  });
});