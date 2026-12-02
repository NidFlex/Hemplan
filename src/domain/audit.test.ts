import { describe, expect, it } from 'vitest';
import { buildRooms } from './geometry';
import { calculateElectrical } from './electrical';
import { auditProject } from './audit';
import { calculateVentilation } from './ventilation';
import { calculateWater } from './water';
import type { Circuit, Floor } from './types';

function kitchenFloor(): Floor {
  const base: Floor = {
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
  const room = roomKey(base);
  base.roomNames[room] = 'Кухня';
  return base;
}

function roomKey(floor: Floor): string {
  return buildRooms(floor).rooms[0].key;
}

describe('project audit', () => {
  it('reports the v43 rule set and flags electrical disconnection and outlet shortage', () => {
    const floor = kitchenFloor();
    floor.nodes = [{
      id: 'outlet-1', kind: 'outlet', x: 2, y: 2, h: 0.3, count: 1,
      circuitId: null, feedId: null, note: '', label: 'Розетка', floorId: floor.id,
    }];
    const circuits: Circuit[] = [];
    const findings = auditProject(
      floor,
      circuits,
      calculateElectrical(floor, circuits),
      calculateWater(floor),
      calculateVentilation(floor),
    );

    expect(findings.map(finding => finding.title)).toContain('Связность сети');
    expect(findings.map(finding => finding.title)).toContain('Проходы и зоны дверей');
    expect(findings).toHaveLength(16);
    expect(findings.find(finding => finding.title === 'Связность сети')?.status).toBe('fail');
    expect(findings.find(finding => finding.title === 'Насыщенность розетками')?.status).toBe('warn');
  });

  it('detects an item collision only when vertical ranges overlap', () => {
    const floor = kitchenFloor();
    floor.items = [
      { id: 'a', kind: 'desk', x: 1, y: 1, w: 1, h: 1, rot: 0, z0: 0, z1: 0.8, label: 'Стол', watt: 0 },
      { id: 'b', kind: 'chair', x: 1.5, y: 1.5, w: 0.8, h: 0.8, rot: 0, z0: 0, z1: 1, label: 'Стул', watt: 0 },
    ];
    const circuits: Circuit[] = [];
    const inputs = [
      calculateElectrical(floor, circuits),
      calculateWater(floor),
      calculateVentilation(floor),
    ] as const;
    const collision = () => auditProject(floor, circuits, ...inputs)
      .find(finding => finding.title === 'Пересечения с учётом высоты');

    expect(collision()?.status).toBe('fail');
    floor.items[1].z0 = 0.81;
    expect(collision()?.status).toBe('pass');
  });

  it('flags feed cycles even when the cycle reaches the panel', () => {
    const floor = kitchenFloor();
    floor.nodes = [
      {
        id: 'panel', kind: 'panel', x: 0.5, y: 0.5, h: 0, count: 1,
        circuitId: null, feedId: 'box', note: '', label: 'Щит', floorId: floor.id,
      },
      {
        id: 'box', kind: 'jbox', x: 1, y: 1, h: 1.8, count: 1,
        circuitId: null, feedId: 'panel', note: '', label: 'Коробка', floorId: floor.id,
      },
    ];
    const circuits: Circuit[] = [];
    const findings = auditProject(
      floor,
      circuits,
      calculateElectrical(floor, circuits),
      calculateWater(floor),
      calculateVentilation(floor),
    );
    const connectivity = findings.find(finding => finding.title === 'Связность сети');

    expect(connectivity?.status).toBe('fail');
    expect(connectivity?.value).toContain('узлов в циклах');
    expect(connectivity?.rows).toContainEqual({ label: 'Щит', value: 'цикл питания', status: 'fail' });
  });
});
