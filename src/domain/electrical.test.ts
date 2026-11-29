import { describe, expect, it } from 'vitest';
import { calculateElectrical } from './electrical';
import type { Circuit, Floor, Node } from './types';

function node(
  id: string,
  kind: string,
  circuitId: string | null,
  extra: Partial<Node> = {},
): Node {
  return {
    id, kind, x: 0, y: 0, h: 0.3, count: 1, circuitId, feedId: null,
    note: '', label: id, floorId: 'floor-1', ...extra,
  };
}

function circuit(extra: Partial<Circuit> = {}): Circuit {
  return {
    id: 'c1', tag: 'Г1', name: 'Освещение', kind: 'light', amp: 10,
    rcd: false, leakMA: 30, direct: false, cable: '3x1.5', phase: 1, ...extra,
  };
}

function floor(overrides: Partial<Floor> = {}): Pick<Floor, 'items' | 'nodes' | 'links'> {
  return { items: [], nodes: [], links: [], ...overrides };
}

describe('v43 electrical calculation', () => {
  it('uses v43 lighting wattage, demand factor, and path length for voltage drop', () => {
    const panel = node('panel', 'panel', null);
    const light = node('light', 'light', 'c1', { count: 2, feedId: panel.id });
    const result = calculateElectrical(floor({
      nodes: [panel, light],
      links: [{
        id: 'link-1', fromId: panel.id, toId: light.id, circuitId: 'c1',
        cable: '3x1.5', waypoints: [], length: 5, role: 'tap',
      }],
    }), [circuit()]);
    const calc = result.circuits[0];

    expect(calc.installedPower).toBe(160);
    expect(calc.demandPower).toBe(144);
    expect(calc.current).toBeCloseTo(144 / (230 * 0.95));
    expect(calc.longestPath).toBe(5);
    expect(calc.cable).toBe('3x1.5');
    expect(calc.breaker?.name).toBe('S201 C10');
    expect(calc.voltageDrop).toBeCloseTo((2 * calc.current * 5 * 0.0175 / (1.5 * 230)) * 100);
    expect(result.apartmentDemandPower).toBe(72);
  });

  it('derates aluminium ampacity like v43 when selecting and checking cable section', () => {
    const result = calculateElectrical(
      floor({ nodes: [node('outlet', 'outlet', 'c1')] }),
      [circuit({ kind: 'out', amp: 20, cable: '3x2.5' })],
      { mat: 'al' },
    );

    expect(result.circuits[0].section).toBe(4);
    expect(result.circuits[0].allowedCurrent).toBeCloseTo(28 * 0.95);
    expect(result.circuits[0].currentOk).toBe(true);
  });

  it('uses the nearest appliance power and the selected manufacturer catalogue', () => {
    const result = calculateElectrical(
      floor({
        items: [{
          id: 'washer', kind: 'washer', x: 0.2, y: 0, w: 0.6, h: 0.6,
          rot: 0, z0: 0, z1: 0.85, label: 'Washer', watt: 0,
        }],
        nodes: [node('outlet', 'outlet', 'c1')],
      }),
      [circuit({ kind: 'wet', amp: 16, cable: '3x2.5', rcd: true, leakMA: 10 })],
      { brand: 'iek' },
    );

    expect(result.circuits[0].installedPower).toBe(2000);
    expect(result.circuits[0].demandPower).toBe(2000);
    expect(result.circuits[0].breaker?.name).toBe('АВДТ32 C16 10mA');
    expect(result.circuits[0].breakerModules).toBe(2);
    expect(result.manufacturer.name).toBe('IEK ВА47-29 / АВДТ32');
  });

  it('rejects invalid electrical settings instead of returning a success-shaped calculation', () => {
    expect(() => calculateElectrical(floor(), [], { kd: 1.5 })).toThrow(RangeError);
    expect(() => calculateElectrical(floor(), [], { net: 380 })).toThrow(RangeError);
    expect(() => calculateElectrical(floor(), [], { sk: 0 })).toThrow(RangeError);
  });
});
