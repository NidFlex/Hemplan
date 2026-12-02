import { describe, expect, it } from 'vitest';
import { buildItemParts } from './item-models';
import type { Item } from './types';

const item = (kind: string, values: Partial<Item> = {}): Item => ({
  id: 'item', kind, x: 0, y: 0, w: 1, h: 0.6, rot: 0, z0: 0, z1: 0.85, label: kind, watt: 0, ...values,
});

describe('v43 item model decomposition', () => {
  it('splits a toilet into tank and lighter bowl', () => {
    const parts = buildItemParts(item('wc'), '#56aebe');
    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatchObject({ d: 0.18, z1: 0.4675 });
    expect(parts[1]).toMatchObject({ y: 0.18, d: 0.42 });
    expect(parts[1].color).not.toBe('#56aebe');
  });

  it('adds a dark front door to appliances and a glass water surface to tubs', () => {
    const washer = buildItemParts(item('washer'), '#8997aa');
    expect(washer[1]).toMatchObject({ y: -0.014, w: 0.76 });
    expect(washer[1].z0).toBeCloseTo(0.2125);
    const tub = buildItemParts(item('tub', { w: 1.6, h: 0.75 }), '#56aebe');
    expect(tub[1]).toMatchObject({ x: 0.08, y: 0.08, d: 0.59, color: '#43b9d1' });
    expect(tub[1].w).toBeCloseTo(1.44);
  });

  it('builds sofa cushions and arms, bed pillow above the body, and desk legs under the top', () => {
    const sofa = buildItemParts(item('sofa'), '#b78354');
    expect(sofa).toHaveLength(5);
    expect(sofa[1]).toMatchObject({ w: 1, d: 0.18, z0: 0.408, z1: 0.85 });
    expect(sofa[4]).toMatchObject({ x: 0.16, y: 0.22, w: 0.68 });
    expect(sofa[4].d).toBeCloseTo(0.34);
    const bed = buildItemParts(item('bed', { h: 2 }), '#b78354');
    expect(bed[1]).toMatchObject({ y: 1.55, z0: 0.85 });
    expect(bed[1].z1).toBeCloseTo(0.93);
    const desk = buildItemParts(item('desk'), '#b78354');
    expect(desk).toHaveLength(3);
    expect(desk[0].z0).toBeCloseTo(0.8);
    expect(desk[1].z1).toBeCloseTo(0.8);
    expect(buildItemParts(item('counter'), '#b78354')).toHaveLength(1);
  });

  it('gives commodes three drawer fronts and tall cabinets a door panel', () => {
    expect(buildItemParts(item('commode'), '#b78354')).toHaveLength(4);
    const fridge = buildItemParts(item('fridge', { z1: 1.9 }), '#8997aa');
    expect(fridge[1]).toMatchObject({ y: -0.014, z0: 0.05 });
    expect(fridge[1].z1).toBeCloseTo(1.85);
  });

  it('falls back to a single box, enforces minimum height, and biases hosted items', () => {
    expect(buildItemParts(item('plant'), '#78634a')).toHaveLength(1);
    const flat = buildItemParts(item('plant', { z0: 1, z1: 1 }), '#78634a');
    expect(flat[0].z1).toBeCloseTo(1.03);
    const hosted = buildItemParts(item('mw', { hostId: 'counter' }), '#8997aa');
    expect(hosted[0].bias).toBeCloseTo(0.006);
    expect(hosted[1].bias).toBeCloseTo(0.01);
  });
});