import { describe, expect, it } from 'vitest';
import { layoutElectricalBoard } from './board';
import { calculateElectrical } from './electrical';
import type { Circuit } from './types';

function makeCircuit(id: string, kind: string, overrides: Partial<Circuit> = {}): Circuit {
  return {
    id,
    tag: `Г${id}`,
    name: `Группа ${id}`,
    kind,
    amp: 16,
    rcd: true,
    leakMA: 30,
    direct: false,
    cable: '3x2.5',
    phase: 1,
    ...overrides,
  };
}

describe('v43 modular electrical-board layout', () => {
  it('packs the input devices and circuit breakers into 12-module DIN rails', () => {
    const circuits = Array.from({ length: 10 }, (_, index) => makeCircuit(`c${index + 1}`, 'wet'));
    circuits.push(makeCircuit('network', 'net', { rcd: false }));
    const calculation = calculateElectrical({ items: [], nodes: [], links: [] }, circuits);
    const layout = layoutElectricalBoard(calculation);

    expect(layout).toMatchObject({
      brand: 'ABB System pro M',
      enclosureModules: 36,
      requiredModules: 28,
      reserveModules: 8,
    });
    expect(layout.devices).toHaveLength(13);
    expect(layout.devices.map(device => device.kind)).not.toContain('net');
    expect(layout.rails.map(rail => rail.usedModules)).toEqual([12, 12, 4]);
    expect(layout.rails.map(rail => rail.freeModules)).toEqual([0, 0, 8]);
    expect(layout.rails.flatMap(rail => rail.devices).reduce((sum, device) => sum + device.modules, 0))
      .toBe(layout.requiredModules);
    expect(layout.devices.find(device => device.id === 'circuit-c1')).toMatchObject({
      label: 'Гc1', modules: 2, kind: 'wet', detail: 'Группа c1 · 16 А · УЗО 30 мА',
    });
  });

  it('shows fixed input protection and available module slots even when there are no circuits', () => {
    const calculation = calculateElectrical({ items: [], nodes: [], links: [] }, []);
    const layout = layoutElectricalBoard(calculation);

    expect(layout.rails).toHaveLength(1);
    expect(layout.rails[0]).toMatchObject({ usedModules: 8, freeModules: 4 });
    expect(layout.devices.map(device => device.id)).toEqual([
      'main-breaker', 'surge-protector', 'voltage-relay',
    ]);
  });

  it('rejects unusable DIN rail capacities', () => {
    const calculation = calculateElectrical({ items: [], nodes: [], links: [] }, []);
    expect(() => layoutElectricalBoard(calculation, 0)).toThrow(RangeError);
    expect(() => layoutElectricalBoard(calculation, 1.5)).toThrow(RangeError);
  });
});
