import { describe, expect, it } from 'vitest';
import { calculateWater } from './water';
import type { Floor, WaterNode } from './types';

function waterNode(extra: Partial<WaterNode> = {}): WaterNode {
  return {
    id: 'water-1', type: 'wpoint', x: 2, y: 3, h: 1, cold: true, hot: true,
    flow: 0.12, drainDia: 50, ...extra,
  };
}

function floor(overrides: Partial<Floor> = {}): Pick<Floor, 'items' | 'waterNodes' | 'riser' | 'collector'> {
  return {
    items: [],
    waterNodes: [],
    riser: { x: 0, y: 0 },
    collector: { x: 0.5, y: 1, h: 0.4 },
    ...overrides,
  };
}

describe('v43 water calculation', () => {
  it('calculates cold/hot lengths, fixture speed and pressure using the selected pipe', () => {
    const result = calculateWater(floor({ waterNodes: [waterNode()] }), { pipe: 'pp', press: 3 });
    const fixture = result.fixtures[0];
    const expectedLength = (1.5 + 2 + 0.6) * 1.12;

    expect(result.coldFlow).toBe(0.12);
    expect(result.hotFlow).toBe(0.12);
    expect(fixture.coldLength).toBeCloseTo(expectedLength);
    expect(fixture.hotLength).toBeCloseTo(expectedLength);
    expect(fixture.pipeDiameter).toBe(16);
    expect(fixture.velocity).toBeCloseTo((0.12 / 1000) / (Math.PI * (10.6 / 1000) ** 2 / 4));
    expect(fixture.pressureDrop).toBeGreaterThan(0);
    expect(result.pipeName).toBe('PP-R');
  });

  it('uses the 3D manual drain route and evaluates drain fall by its actual length', () => {
    const fixture = waterNode({
      cold: false,
      hot: false,
      flow: 0,
      drainWaypoints: [
        { x: 2, y: 3, z: 0.05 },
        { x: 0, y: 3, z: 0.05 },
        { x: 0, y: 0, z: 0.05 },
      ],
    });
    const result = calculateWater(floor({ waterNodes: [fixture] }), { leak: 0, filter: 0, slope: 0.03 });

    expect(result.fixtures[0].drainLength).toBe(5);
    expect(result.fixtures[0].drainDrop).toBeCloseTo(0.15);
    expect(result.fixtures[0].drainSlopeOk).toBe(true);
    expect(result.drainLength).toBe(5);
  });

  it('honors manually selected diameter, appliance label, and v43 material-cost options', () => {
    const result = calculateWater(
      floor({
        items: [{
          id: 'sink', kind: 'sink', x: 1, y: 2, w: 0.6, h: 0.6, rot: 0,
          z0: 0, z1: 1, label: 'Мойка кухни', watt: 0,
        }],
        waterNodes: [waterNode({ itemId: 'sink', note: '', pipeDia: 25, drainDia: 0 })],
      }),
      { pipe: 'pex', leak: 0, filter: 0 },
    );

    expect(result.fixtures[0].name).toBe('Мойка кухни');
    expect(result.fixtures[0].pipeDiameter).toBe(25);
    expect(result.pipeName).toBe('PEX-a');
    expect(result.estimatedCost).toBeCloseTo((result.coldLength + result.hotLength) * 78 + 2 * 450 + 4800);
  });

  it('reports insufficient pressure and rejects unsupported settings', () => {
    const result = calculateWater(floor({ waterNodes: [waterNode()] }), { press: 0, filter: 0, leak: 0 });

    expect(result.pressureOk).toBe(false);
    expect(() => calculateWater(floor(), { pipe: 'unknown' })).toThrow(RangeError);
    expect(() => calculateWater(floor(), { press: -1 })).toThrow(RangeError);
  });
});
