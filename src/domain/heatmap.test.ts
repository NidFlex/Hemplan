import { describe, expect, it } from 'vitest';
import { buildRooms } from './geometry';
import { calculateRoomHeatmap } from './heatmap';
import type { Floor, Item, Node, Wall } from './types';

const wall = (id: string, ax: number, ay: number, bx: number, by: number): Wall => ({
  id, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness: 0.12, kind: 'ext', height: 2.7,
});

function roomFloor(nodes: Node[], items: Item[] = []): Pick<Floor, 'walls' | 'openings' | 'roomNames' | 'nodes' | 'items'> {
  return {
    walls: [
      wall('north', 0, 0, 4, 0),
      wall('east', 4, 0, 4, 3),
      wall('south', 4, 3, 0, 3),
      wall('west', 0, 3, 0, 0),
    ],
    openings: [],
    roomNames: {},
    nodes,
    items,
  };
}

function node(id: string, kind: string, x: number, y: number, count = 1): Node {
  return {
    id, kind, x, y, h: 0.3, count, circuitId: null, feedId: null,
    note: '', label: id, floorId: 'floor-1',
  };
}

function appliance(id: string, x: number, y: number, watt: number): Item {
  return { id, kind: 'oven', x, y, w: 0.6, h: 0.6, rot: 0, z0: 0, z1: 0.85, label: id, watt };
}

describe('room thermal load heatmap', () => {
  it('flags rooms whose outlet load density exceeds the v43 threshold', () => {
    const floor = roomFloor(
      [node('out-a', 'outlet', 1, 1), node('out-b', 'outlet', 1.4, 1)],
      [appliance('oven', 0.8, 0.8, 2000)],
    );

    const heatmap = calculateRoomHeatmap(floor);
    const entries = Object.values(heatmap);
    const area = buildRooms(floor).rooms[0].area;

    expect(entries).toHaveLength(1);
    expect(entries[0].power).toBe(4000);
    expect(entries[0].opacity).toBeCloseTo((4000 / area - 140) / 700, 5);
  });

  it('ignores low-density lighting and empty rooms', () => {
    expect(calculateRoomHeatmap(roomFloor([]))).toEqual({});
    expect(calculateRoomHeatmap(roomFloor([
      node('light-a', 'light', 1, 1),
      node('light-b', 'spot', 2, 1),
      node('light-c', 'led', 3, 1),
    ]))).toEqual({});
  });

  it('uses the 150 W fallback for outlets without a nearby appliance and clamps opacity', () => {
    const floor = roomFloor([node('out', 'outlet', 1, 1, 40)]);
    const heatmap = calculateRoomHeatmap(floor);
    const entries = Object.values(heatmap);

    expect(entries).toHaveLength(1);
    expect(entries[0].power).toBe(6000);
    expect(entries[0].opacity).toBe(0.42);
  });
});