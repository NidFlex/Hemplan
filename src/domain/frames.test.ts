import { describe, expect, it } from 'vitest';
import { frameSchedule } from './frames';
import type { Node } from './types';

const node = (id: string, kind: string, x: number, y: number, count = 1): Node => ({
  id, kind, x, y, h: 0.3, count, circuitId: null, feedId: null, note: '', label: id, floorId: 'f1',
});

describe('frame schedule for socket blocks', () => {
  it('clusters mechanisms within 20 cm into frames and counts posts', () => {
    const nodes = [
      node('outlet-block', 'outlet', 4.3, 0.9, 2),
      node('switch-block', 'switch', 4.45, 0.9, 1),
      node('single', 'outlet', 1.0, 1.0, 1),
      node('tv', 'rj45', 6.35, 4.4, 1),
      node('tv-outlet', 'outlet', 6.2, 4.4, 2),
    ];
    expect(frameSchedule(nodes)).toEqual([
      { posts: 1, qty: 1 },
      { posts: 3, qty: 2 },
    ]);
  });

  it('ignores luminaires and panels', () => {
    expect(frameSchedule([node('light', 'light', 1, 1), node('panel', 'panel', 0, 0)])).toEqual([]);
  });
});