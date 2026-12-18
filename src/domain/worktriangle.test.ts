import { describe, expect, it } from 'vitest';
import { workTriangle } from './worktriangle';
import type { Item } from './types';

function item(id: string, kind: string, x: number, y: number): Item {
  return { id, kind, x, y, w: 0.6, h: 0.5, rot: 0, z0: 0, z1: 0.9, label: kind, watt: 0 };
}

describe('kitchen work triangle', () => {
  it('measures perimeter and rates a classic triangle as ok', () => {
    const report = workTriangle({
      items: [
        item('sink-1', 'sink', 1, 1),
        item('cook-1', 'cooktop', 3, 1),
        item('fridge-1', 'fridge', 2, 3),
      ],
    });

    expect(report.present).toBe(true);
    expect(report.missing).toEqual([]);
    expect(report.perimeter).toBeCloseTo(2 + Math.sqrt(5) * 2, 2);
    expect(report.rating).toBe('ok');
  });

  it('falls back oven for cooktop when no cooktop placed', () => {
    const report = workTriangle({
      items: [
        item('sink-1', 'sink', 1, 1),
        item('oven-1', 'oven', 3, 1),
        item('fridge-1', 'fridge', 2, 3),
      ],
    });
    expect(report.present).toBe(true);
    expect(report.rating).toBe('ok');
  });

  it('reports missing roles and neutral rating', () => {
    const report = workTriangle({ items: [item('sink-1', 'sink', 1, 1)] });
    expect(report.present).toBe(false);
    expect(report.rating).toBe('none');
    expect(report.missing).toEqual(['cook', 'fridge']);
    expect(report.perimeter).toBe(0);
  });

  it('rates crowded and spread triangles', () => {
    const tight = workTriangle({
      items: [
        item('sink-1', 'sink', 1, 1),
        item('cook-1', 'cooktop', 1.5, 1),
        item('fridge-1', 'fridge', 1.2, 1.8),
      ],
    });
    expect(tight.rating).toBe('tight');

    const spread = workTriangle({
      items: [
        item('sink-1', 'sink', 0, 0),
        item('cook-1', 'cooktop', 6, 0),
        item('fridge-1', 'fridge', 3, 6),
      ],
    });
    expect(spread.rating).toBe('spread');
  });
});