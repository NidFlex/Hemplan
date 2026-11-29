import { describe, expect, it } from 'vitest';
import { buildRooms } from './geometry';
import { calculateVentilation } from './ventilation';
import type { Floor, Shaft, VentNode, Wall } from './types';

const walls: Wall[] = [
  { id: 'north', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'east', a: { x: 4, y: 0 }, b: { x: 4, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'south', a: { x: 4, y: 4 }, b: { x: 0, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'west', a: { x: 0, y: 4 }, b: { x: 0, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
];

function ventNode(extra: Partial<VentNode> = {}): VentNode {
  return {
    id: 'vent-1', type: 'hood', x: 2, y: 2, h: 1.6, flow: 450, ductDia: 150,
    shaftId: 'shaft-1', checkValve: true, ...extra,
  };
}

function floor(name: string, nodes: VentNode[], shafts: Shaft[] = []): Pick<Floor, 'walls' | 'openings' | 'roomNames' | 'ventNodes' | 'shafts'> {
  const base = { walls, openings: [], roomNames: {}, ventNodes: nodes, shafts };
  const key = buildRooms(base).rooms[0]?.key;
  return { ...base, roomNames: key ? { [key]: name } : {} };
}

describe('v43 ventilation calculation', () => {
  it('applies room exhaust requirements and sizes exhaust ducts from flow and velocity', () => {
    const shaft = { id: 'shaft-1', x: 3, y: 3, area: 0.026, label: 'ВШ-1' };
    const result = calculateVentilation(
      floor('Кухня', [
        ventNode(),
        ventNode({ id: 'supply-1', type: 'supply', x: 1, y: 1, h: 2.2, flow: 54, shaftId: null, checkValve: false }),
      ], [shaft]),
      { stove: 'gas', vel: 3, wallH: 2.7, check: 1 },
    );
    const duct = result.ducts[0];

    expect(result.rooms[0].requiredExhaust).toBe(90);
    expect(result.rooms[0].exhaust).toBe(450);
    expect(result.rooms[0].supply).toBe(54);
    expect(result.totalRequired).toBe(90);
    expect(result.totalExhaust).toBe(450);
    expect(result.balanced).toBe(false);
    expect(duct.diameter).toBe(250);
    expect(duct.velocity).toBeCloseTo((450 / 3600) / (Math.PI * (0.25 ** 2) / 4));
    expect(result.shafts[0].capacity).toBe(112);
    expect(result.shafts[0].withinCapacity).toBe(false);
  });

  it('uses grille flow and 3D manual duct waypoints for length, pressure loss, and cost', () => {
    const result = calculateVentilation(
      floor('Ванная', [ventNode({
        type: 'grille', flow: 0, ductDia: 150,
        waypoints: [{ x: 2, y: 2, z: 2.5 }, { x: 3, y: 2, z: 2.5 }, { x: 3, y: 3, z: 2.7 }],
      })]),
      { check: 0 },
    );
    const duct = result.ducts[0];
    const grilleFlow = Math.round(3600 * Math.PI * (150 / 1000) ** 2 / 4 * 0.85);

    expect(duct.flow).toBe(grilleFlow);
    expect(duct.length).toBeCloseTo(2.53);
    expect(duct.pressureLoss).toBeCloseTo(duct.length * 2.1 + 12 + 8);
    expect(result.rooms[0].requiredExhaust).toBe(50);
    expect(result.estimatedCost).toBeCloseTo(duct.length * 180 + 780);
  });

  it('reports unmet room flow, unbalanced supply, and invalid engineering settings', () => {
    const result = calculateVentilation(floor('Кухня', [ventNode({ flow: 20, shaftId: null })]));

    expect(result.rooms[0].requiredExhaust).toBe(60);
    expect(result.rooms[0].meetsRequirement).toBe(false);
    expect(result.balanced).toBe(false);
    expect(() => calculateVentilation(floor('Кухня', []), { vel: 0 })).toThrow(RangeError);
    expect(() => calculateVentilation(floor('Кухня', []), { stove: 'induction' })).toThrow(RangeError);
  });
});
