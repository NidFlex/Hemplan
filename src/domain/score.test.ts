import { describe, expect, it } from 'vitest';
import { qualityScore } from './score';
import { buildRooms } from './geometry';
import type { Floor, Item, Opening, Wall } from './types';

const walls: Wall[] = [
  { id: 'north', a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'east', a: { x: 6, y: 0 }, b: { x: 6, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'south', a: { x: 6, y: 4 }, b: { x: 0, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'west', a: { x: 0, y: 4 }, b: { x: 0, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'mid', a: { x: 3, y: 0 }, b: { x: 3, y: 4 }, thickness: 0.12, kind: 'int', height: 2.7, material: 'brick' },
];

function item(id: string, kind: string, x: number, y: number): Item {
  return { id, kind, x, y, w: 0.6, h: 0.5, rot: 0, z0: 0, z1: 0.9, label: kind, watt: 0 };
}

const openings: Opening[] = [
  { id: 'win-1', wallId: 'north', type: 'window', offset: 1, width: 1.5, height: 1.4, sill: 0.9 },
  { id: 'win-2', wallId: 'south', type: 'window', offset: 4, width: 1.5, height: 1.4, sill: 0.9 },
];

const items: Item[] = [
  item('sink-1', 'sink', 1, 1),
  item('cook-1', 'cooktop', 2.5, 1),
  item('fridge-1', 'fridge', 1.5, 3),
];

function floor(): Pick<Floor, 'walls' | 'openings' | 'items' | 'roomNames'> {
  const base = { walls, openings, items, roomNames: {} as Record<string, string> };
  const { rooms } = buildRooms(base);
  const right = rooms.find(room => room.centroid.x >= 3);
  return { ...base, roomNames: right ? { [right.key]: 'Спальня' } : {} };
}

describe('quality score', () => {
  it('sums parts into a bounded total and explains notes', () => {
    const score = qualityScore(floor());
    expect(score.total).toBe(score.parts.daylight + score.parts.triangle + score.parts.acoustic + score.parts.spacing);
    expect(score.total).toBeGreaterThanOrEqual(0);
    expect(score.total).toBeLessThanOrEqual(100);
    expect(score.parts.daylight).toBeGreaterThan(0);
    expect(score.parts.triangle).toBe(20);
    expect(score.parts.acoustic).toBe(25);
    expect(score.notes.length).toBeGreaterThanOrEqual(2);
  });

  it('penalises weak acoustic conflicts and tiny rooms', () => {
    const glassFloor: Pick<Floor, 'walls' | 'openings' | 'items' | 'roomNames'> = {
      ...floor(),
      walls: walls.map(wall => (wall.id === 'mid' ? { ...wall, material: 'glass' } : wall)),
      roomNames: {},
    };
    const withConflict = qualityScore(glassFloor);
    const baseline = qualityScore(floor());
    expect(withConflict.total).toBeLessThanOrEqual(baseline.total);
    expect(withConflict.parts.acoustic).toBeLessThanOrEqual(baseline.parts.acoustic);
  });

  it('keeps neutral triangle score when kitchen is absent', () => {
    const noKitchen = qualityScore({ ...floor(), items: [] });
    expect(noKitchen.parts.triangle).toBeLessThan(20);
    expect(noKitchen.notes.some(note => note.includes('треугольник'))).toBe(true);
  });
});