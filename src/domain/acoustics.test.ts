import { describe, expect, it } from 'vitest';
import { acousticReport } from './acoustics';
import { buildRooms } from './geometry';
import type { Floor, Item, Wall } from './types';

const walls: Wall[] = [
  { id: 'north', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'east', a: { x: 4, y: 0 }, b: { x: 4, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'south', a: { x: 4, y: 4 }, b: { x: 0, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'west', a: { x: 0, y: 4 }, b: { x: 0, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'mid', a: { x: 2, y: 0 }, b: { x: 2, y: 4 }, thickness: 0.12, kind: 'int', height: 2.7 },
];

function item(id: string, kind: string, x: number, y: number): Item {
  return { id, kind, x, y, w: 0.6, h: 0.5, rot: 0, z0: 0, z1: 0.9, label: kind, watt: 0 };
}

function namedFloor(material: Wall['material']): Pick<Floor, 'walls' | 'openings' | 'items' | 'roomNames'> {
  const base = { walls, openings: [], items: [], roomNames: {} as Record<string, string> };
  const { rooms } = buildRooms(base);
  const left = rooms.find(room => room.centroid.x < 2);
  const right = rooms.find(room => room.centroid.x >= 2);
  if (!left || !right) throw new Error('test floor must split into two rooms');
  return {
    ...base,
    walls: walls.map(wall => (wall.id === 'mid' ? { ...wall, material } : wall)),
    roomNames: { [left.key]: 'Кухня', [right.key]: 'Спальня' },
    items: [item('cook-1', 'cooktop', 1, 2)],
  };
}

describe('acoustic adjacency', () => {
  it('detects kitchen-bedroom adjacency across a glass wall as a conflict', () => {
    const report = acousticReport(namedFloor('glass'));
    const pair = report.pairs.find(entry => entry.isolation === 'weak');
    expect(pair).toBeDefined();
    expect(report.conflicts).toBeGreaterThanOrEqual(1);
    expect(report.noisyRooms.length).toBeGreaterThanOrEqual(1);
    expect(report.quietRooms.length).toBeGreaterThanOrEqual(1);
  });

  it('rates a brick partition as good isolation without conflicts', () => {
    const report = acousticReport(namedFloor('brick'));
    const adjacency = report.pairs.find(entry => entry.wallMaterial === 'brick');
    expect(adjacency).toBeDefined();
    expect(adjacency!.isolation).toBe('good');
    expect(report.conflicts).toBe(0);
  });

  it('classifies rooms by noisy items even without names', () => {
    const base = { walls, openings: [], items: [item('wc-1', 'wc', 3, 2)], roomNames: {} as Record<string, string> };
    const report = acousticReport(base);
    const bathroomRoom = report.noisyRooms.length;
    expect(bathroomRoom).toBeGreaterThanOrEqual(1);
  });
});