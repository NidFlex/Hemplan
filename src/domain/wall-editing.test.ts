import { describe, expect, it } from 'vitest';
import { clampOpeningsToWalls, moveWallEndpoint, setWallLength, translateWallConnected } from './wall-editing';
import type { Opening, Wall } from './types';

const wall = (id: string, ax: number, ay: number, bx: number, by: number): Wall => ({
  id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness: 0.12, kind: 'int', height: 2.7,
});

describe('wall endpoint editing', () => {
  it('keeps the shared corner joined when dragging an endpoint', () => {
    const walls = [wall('h', 0, 0, 4, 0), wall('v', 4, 0, 4, 3)];
    const next = moveWallEndpoint(walls, 'h', 'b', { x: 5, y: 1 }, 0.05);
    const h = next.find(w => w.id === 'h')!;
    const v = next.find(w => w.id === 'v')!;
    expect(h.b).toEqual({ x: 5, y: 1 });
    expect(v.a).toEqual({ x: 5, y: 1 });
  });

  it('snaps a dragged endpoint to another wall endpoint', () => {
    const walls = [wall('h', 0, 0, 4, 0), wall('target', 6, 2, 6, 5)];
    const next = moveWallEndpoint(walls, 'h', 'b', { x: 6.04, y: 2.03 }, 0.1);
    expect(next.find(w => w.id === 'h')!.b).toEqual({ x: 6, y: 2 });
  });

  it('sets an exact length along the wall direction and preserves joints', () => {
    const walls = [wall('h', 0, 0, 4, 0), wall('v', 4, 0, 4, 3)];
    const next = setWallLength(walls, 'h', 6, 0.05);
    const h = next.find(w => w.id === 'h')!;
    expect(h.b.x).toBeCloseTo(6);
    expect(h.b.y).toBeCloseTo(0);
    expect(next.find(w => w.id === 'v')!.a).toEqual({ x: 6, y: 0 });
  });
});

describe('whole-wall translation', () => {
  it('stretches connected walls so corners stay attached', () => {
    const walls = [wall('h', 0, 0, 4, 0), wall('v', 4, 0, 4, 3), wall('free', 10, 10, 12, 10)];
    const next = translateWallConnected(walls, 'h', { x: 0, y: 1 });
    expect(next.find(w => w.id === 'h')!.a).toEqual({ x: 0, y: 1 });
    expect(next.find(w => w.id === 'h')!.b).toEqual({ x: 4, y: 1 });
    expect(next.find(w => w.id === 'v')!.a).toEqual({ x: 4, y: 1 });
    expect(next.find(w => w.id === 'v')!.b).toEqual({ x: 4, y: 3 });
    expect(next.find(w => w.id === 'free')!.a).toEqual({ x: 10, y: 10 });
  });
});

describe('opening clamping', () => {
  it('keeps openings inside a shortened wall', () => {
    const walls = [wall('h', 0, 0, 2, 0)];
    const openings: Opening[] = [{ id: 'd', wallId: 'h', type: 'door', offset: 1.8, width: 0.9, height: 2.05, sill: 0 }];
    const next = clampOpeningsToWalls(openings, walls);
    expect(next[0].width).toBe(0.9);
    expect(next[0].offset).toBeLessThanOrEqual(2 - 0.45);
    expect(next[0].offset).toBeGreaterThanOrEqual(0.45);
  });

  it('shrinks an opening wider than the wall', () => {
    const walls = [wall('h', 0, 0, 0.5, 0)];
    const openings: Opening[] = [{ id: 'd', wallId: 'h', type: 'door', offset: 0.25, width: 0.9, height: 2.05, sill: 0 }];
    const next = clampOpeningsToWalls(openings, walls);
    expect(next[0].width).toBe(0.5);
  });
});
