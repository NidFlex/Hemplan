import { describe, expect, it } from 'vitest';
import { buildRooms } from './geometry';
import { autoVentilationNodes, autoWaterNodes } from './engineering';
import type { Floor } from './types';

function floor(name: string): Floor {
  const projectFloor: Floor = {
    id: 'floor-1', name: 'Этаж 1', level: 0, elevation: 0,
    walls: [
      { id: 'north', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
      { id: 'east', a: { x: 4, y: 0 }, b: { x: 4, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
      { id: 'south', a: { x: 4, y: 4 }, b: { x: 0, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
      { id: 'west', a: { x: 0, y: 4 }, b: { x: 0, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
    ],
    openings: [], items: [], nodes: [], links: [], waterNodes: [], ventNodes: [], shafts: [],
    trunks: [], riser: { x: 0, y: 0 }, collector: { x: 0, y: 0, h: 0 }, roomNames: {},
  };
  const room = buildRooms(projectFloor).rooms[0];
  if (room) projectFloor.roomNames[room.key] = name;
  return projectFloor;
}

describe('automatic engineering node creation', () => {
  it('creates water points for supported fixtures only once and keeps legacy defaults', () => {
    const projectFloor = floor('Санузел');
    projectFloor.items = [
      { id: 'sink', kind: 'sink', x: 1, y: 1, w: 0.6, h: 0.5, rot: 0, z0: 0, z1: 1, label: 'Мойка', watt: 0 },
      { id: 'wc', kind: 'wc', x: 2, y: 1, w: 0.6, h: 0.7, rot: 0, z0: 0, z1: 0.8, label: 'Унитаз', watt: 0 },
      { id: 'sofa', kind: 'sofa', x: 2, y: 2, w: 1, h: 0.6, rot: 0, z0: 0, z1: 0.8, label: 'Диван', watt: 0 },
    ];
    const first = autoWaterNodes(projectFloor);
    const second = autoWaterNodes(first.floor);

    expect(first.added).toBe(2);
    expect(first.floor.waterNodes.map(node => node.itemId)).toEqual(['sink', 'wc']);
    expect(first.floor.waterNodes[0]).toMatchObject({ cold: true, hot: true, flow: 0.12, drainDia: 50, note: 'Мойка' });
    expect(first.floor.waterNodes[1]).toMatchObject({ cold: true, hot: false, flow: 0.1, drainDia: 110 });
    expect(second.added).toBe(0);
    expect(second.floor.waterNodes).toHaveLength(2);
  });

  it('seeds room-appropriate exhaust and supply nodes idempotently', () => {
    const projectFloor = floor('Большая комната');
    const first = autoVentilationNodes(projectFloor);
    const second = autoVentilationNodes(first.floor);

    expect(first.addedShafts).toBe(2);
    expect(first.addedNodes).toBe(2);
    expect(first.floor.ventNodes.map(node => node.type)).toEqual(['fan', 'supply']);
    expect(first.floor.ventNodes[0]).toMatchObject({ flow: 60, ductDia: 125, checkValve: true });
    expect(first.floor.ventNodes[1]).toMatchObject({ flow: 30, ductDia: 100, checkValve: false });
    expect(second.addedNodes).toBe(0);
    expect(second.addedShafts).toBe(0);
  });

  it('uses the kitchen hood preset and links it to the kitchen shaft', () => {
    const result = autoVentilationNodes(floor('Кухня'));
    const hood = result.floor.ventNodes[0];

    expect(hood).toMatchObject({ type: 'hood', flow: 450, ductDia: 150 });
    expect(hood.shaftId).toBe(result.floor.shafts[1].id);
  });
});
