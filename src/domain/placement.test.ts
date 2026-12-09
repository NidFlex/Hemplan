import { describe, expect, it } from 'vitest';
import { findClashes, resolveItemMove, snapNodeToWall } from './placement';
import type { Floor, Item, Wall } from './types';

const wall: Wall = {
  id: 'wall', a: { x: 0, y: 0 }, b: { x: 0, y: 4 }, thickness: 0.12, kind: 'int', height: 2.7,
};

const item = (id: string, values: Partial<Item> = {}): Item => ({
  id, kind: 'sofa', x: 1, y: 1, w: 1, h: 0.6, rot: 0, z0: 0, z1: 0.85, label: id, watt: 0, ...values,
});

const floor = (walls: Wall[], items: Item[] = []): Pick<Floor, 'walls' | 'items'> => ({ walls, items });

describe('placement physics', () => {
  it('rejects wall intersections and preserves the last valid position', () => {
    const sofa = item('sofa', { y: 0.7 });
    const crossWall: Wall = {
      id: 'cross-wall', a: { x: 0, y: 1.5 }, b: { x: 4, y: 1.5 }, thickness: 0.12, kind: 'int', height: 2.7,
    };
    const result = resolveItemMove(floor([wall, crossWall], [sofa]), sofa, { x: -0.3, y: 1.2 }, { magnet: false, blockCollisions: true });

    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ x: 1, y: 0.7, rot: 0 });
  });

  it('snaps furniture to a nearby wall with the source wall alignment behavior', () => {
    const sofa = item('sofa', { w: 0.6, h: 1.2 });
    const result = resolveItemMove(floor([wall], [sofa]), sofa, { x: 0.04, y: 1.4 });

    expect(result.ok).toBe(true);
    expect(result.magnet).toBe(true);
    expect(result.rot).toBe(180);
    expect(result.x).toBeCloseTo(0.06);
  });

  it('ignores vertically separated items but blocks overlapping items', () => {
    const sofa = item('sofa');
    const mounted = item('mounted', { kind: 'mw', x: 2, z0: 1.15, z1: 1.5 });
    const sameLevel = item('other', { x: 2 });
    const raised = resolveItemMove(floor([], [sofa, mounted]), sofa, { x: 2, y: 1 }, { magnet: false, blockCollisions: true });
    const overlapping = resolveItemMove(floor([], [sofa, sameLevel]), sofa, { x: 2, y: 1 }, { magnet: false, blockCollisions: true });

    expect(raised.ok).toBe(true);
    expect(overlapping.ok).toBe(false);
  });

  it('returns the supporting item for equipment placed on a surface', () => {
    const counter = item('counter', { kind: 'counter', x: 2, y: 2, w: 1.2, h: 0.6, z1: 0.86 });
    const coffee = item('coffee', { kind: 'coffee', z0: 0.92, z1: 1.27, w: 0.3, h: 0.3 });
    const result = resolveItemMove(floor([], [counter, coffee]), coffee, { x: 2.3, y: 2.1 }, { magnet: false });

    expect(result).toMatchObject({ ok: true, surfaceId: 'counter' });
  });
});

describe('flush corner magnet', () => {
  it('snaps a wardrobe flush to both walls of a corner', () => {
    const walls = [
      { id: 'h', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.12, kind: 'int' as const, height: 2.7 },
      { id: 'v', a: { x: 0, y: 0 }, b: { x: 0, y: 4 }, thickness: 0.12, kind: 'int' as const, height: 2.7 },
    ];
    const wardrobe = item('wardrobe', { kind: 'wardrobe', w: 0.6, h: 1.8, x: 0.15, y: 0.1 });
    const result = resolveItemMove(floor(walls, []), wardrobe, { x: 0.15, y: 0.1 });
    expect(result.ok).toBe(true);
    expect(result.x).toBeCloseTo(0.06);
    expect(result.y).toBeCloseTo(0.06);
  });
});

describe('unlocking movement of an already invalid item', () => {
  it('follows the pointer when the item currently overlaps, so the conflict can be fixed', () => {
    const sofa = item('sofa', { x: 1, y: 1 });
    const blocking = item('other', { x: 1.5, y: 1 });
    const floorWithConflict = floor([], [sofa, blocking]);
    const result = resolveItemMove(floorWithConflict, sofa, { x: 3, y: 3 }, { magnet: false, blockCollisions: true });
    expect(result.unlocked).toBe(true);
    expect(result).toMatchObject({ x: 3, y: 3, ok: true });
    const stillBad = resolveItemMove(floorWithConflict, sofa, { x: 1.6, y: 1 }, { magnet: false, blockCollisions: true });
    expect(stillBad.unlocked).toBe(true);
    expect(stillBad.ok).toBe(false);
    expect(stillBad.x).toBe(1.6);
  });

  it('keeps normal locking for a valid item', () => {
    const sofa = item('sofa', { x: 1, y: 1 });
    const blocking = item('other', { x: 3, y: 1 });
    const result = resolveItemMove(floor([], [sofa, blocking]), sofa, { x: 3, y: 1 }, { magnet: false, blockCollisions: true });
    expect(result.unlocked).toBeUndefined();
    expect(result.ok).toBe(false);
    expect(result.x).toBe(1);
  });
});

describe('free intersection by default', () => {
  it('lets furniture pass through other items and flags the clash', () => {
    const sofa = item('sofa', { x: 1, y: 1 });
    const blocking = item('other', { x: 3, y: 1 });
    const result = resolveItemMove(floor([], [sofa, blocking]), sofa, { x: 3, y: 1 }, { magnet: false });
    expect(result.ok).toBe(true);
    expect(result.clash).toBe(true);
    expect(result).toMatchObject({ x: 3, y: 1 });
  });

  it('lets furniture pass through walls and flags the clash', () => {
    const sofa = item('sofa', { x: 1, y: 1 });
    const result = resolveItemMove(floor([wall], [sofa]), sofa, { x: -0.3, y: 1 }, { magnet: false });
    expect(result.ok).toBe(true);
    expect(result.clash).toBe(true);
    expect(result.x).toBe(-0.3);
  });

  it('still magnets to walls in free mode', () => {
    const sofa = item('sofa', { w: 0.6, h: 1.2 });
    const result = resolveItemMove(floor([wall], [sofa]), sofa, { x: 0.04, y: 1.4 });
    expect(result.ok).toBe(true);
    expect(result.magnet).toBe(true);
    expect(result.x).toBeCloseTo(0.06);
  });
});

describe('wall mounting for electrical nodes', () => {
  it('snaps a node near a wall onto its face and keeps far points free', () => {
    const walls = [wall];
    const near = snapNodeToWall(walls, { x: 0.2, y: 2 });
    expect(near).not.toBeNull();
    expect(near!.x).toBeCloseTo(0.08);
    expect(near!.y).toBeCloseTo(2);
    const otherSide = snapNodeToWall(walls, { x: -0.2, y: 2 });
    expect(otherSide!.x).toBeCloseTo(-0.08);
    expect(snapNodeToWall(walls, { x: 1.5, y: 2 })).toBeNull();
  });
});

describe('clash inventory for plan highlighting', () => {
  it('reports overlapping same-level items once and skips hosts, flat items, and vertical separation', () => {
    const sofa = item('sofa');
    const overlap = item('overlap', { x: 1.5 });
    const raised = item('raised', { x: 1.5, z0: 1.2, z1: 1.6 });
    const rug = item('rug', { kind: 'rug', x: 1.5, z0: 0, z1: 0.02 });
    const counter = item('counter', { kind: 'counter', x: 3, w: 1.2, z1: 0.86 });
    const coffee = item('coffee', { kind: 'coffee', x: 3.2, w: 0.3, h: 0.3, z0: 0.86, z1: 1.2, hostId: 'counter' });

    const clashes = findClashes(floor([], [sofa, overlap, raised, rug, counter, coffee]));

    expect(clashes).toEqual([{ aId: 'sofa', bId: 'overlap', kind: 'item' }]);
  });

  it('uses the actual contour for collisions instead of the bounding box', () => {
    const contour = item('contour', {
      kind: 'solid', x: 0, y: 0, w: 1, h: 1,
      poly: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.4 }, { x: 0.4, y: 0.4 }, { x: 0.4, y: 1 }, { x: 0, y: 1 }],
    });
    const inNotch = item('in-notch', { x: 0.5, y: 0.5, w: 0.4, h: 0.4 });
    const inBody = item('in-body', { x: 0.1, y: 0.1, w: 0.4, h: 0.4 });

    expect(resolveItemMove(floor([], [contour, inNotch]), inNotch, { x: 0.5, y: 0.5 }, { magnet: false, blockCollisions: true }).ok).toBe(true);
    expect(resolveItemMove(floor([], [contour, inBody]), inBody, { x: 0.1, y: 0.1 }, { magnet: false, blockCollisions: true }).ok).toBe(false);
    expect(findClashes(floor([], [contour, inNotch]))).toEqual([]);
    expect(findClashes(floor([], [contour, inBody]))).toEqual([{ aId: 'contour', bId: 'in-body', kind: 'item' }]);
  });

  it('reports wall intersections but exempts wall-mounted kinds', () => {
    const sofa = item('sofa', { x: -0.3, y: 1 });
    const hood = item('hood', { kind: 'hood', x: -0.3, y: 2 });

    const clashes = findClashes(floor([wall], [sofa, hood]));

    expect(clashes).toEqual([{ aId: 'sofa', kind: 'wall' }]);
  });
});
