import { describe, expect, it } from 'vitest';
import { polyBounds } from './geometry';
import { shapeOptionsFromPolygon, shapePolygon } from './shapes';

describe('furniture shape presets', () => {
  it('returns null for rectangles and keeps every preset inside its footprint', () => {
    expect(shapePolygon('rect', 1.4, 0.7)).toBeNull();
    for (const shape of ['u', 'l', 'angled', 'round', 'rounded', 'bowed'] as const) {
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
    const angled = shapePolygon('angled', 3, 1.25, { armRatio: 0.24, armDepthRatio: 0.52 })!;
    expect(angled).toHaveLength(7);
    expect(angled[2].x).toBe(3);
    expect(angled[3].x).toBeLessThan(angled[2].x);
    const round = shapePolygon('round', 1.2, 1.2)!;
    expect(round).toHaveLength(24);
    expect(round[0].x).toBeCloseTo(1.2);
    expect(round[6].y).toBeCloseTo(1.2);
  });

  it('creates circular beds, curved-front cabinets, and configurable corner forms', () => {
    const circle = shapePolygon('round', 1.2, 1.2)!;
    expect(circle).toHaveLength(24);
    const bowed = shapePolygon('bowed', 1.2, 0.7, { bowDepthRatio: 0.4 })!;
    expect(bowed).toHaveLength(13);
    expect(Math.max(...bowed.map(point => point.x))).toBeCloseTo(1.2);
    expect(bowed.some(point => point.x > 1.1 && point.y > 0.2 && point.y < 0.5)).toBe(true);

    const shapes = [
      ['l', 2.4, 1.6, { armRatio: 0.36, armDepthRatio: 0.62 }],
      ['u', 2.4, 1.6, { armRatio: 0.3, armDepthRatio: 0.55 }],
      ['angled', 3, 1.25, { armRatio: 0.24, armDepthRatio: 0.52 }],
      ['rounded', 1.2, 0.6, { cornerRadiusRatio: 0.3 }],
      ['bowed', 1.2, 0.6, { bowDepthRatio: 0.4 }],
    ] as const;
    for (const [shape, width, depth, options] of shapes) {
      const polygon = shapePolygon(shape, width, depth, options)!;
      const restored = shapeOptionsFromPolygon(shape, width, depth, polygon);
      const restoredPolygon = shapePolygon(shape, width, depth, restored)!;
      expect(restoredPolygon).toHaveLength(polygon.length);
      restoredPolygon.forEach((point, index) => {
        expect(point.x).toBeCloseTo(polygon[index].x, 12);
        expect(point.y).toBeCloseTo(polygon[index].y, 12);
      });
    }
  });
});