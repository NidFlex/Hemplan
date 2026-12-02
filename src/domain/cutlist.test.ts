import { describe, expect, it } from 'vitest';
import { createCabinetModule } from './cabinet';
import { buildCutList, cutSummary, defaultCutOptions, moduleFromItem, packPanels } from './cutlist';
import type { Item } from './types';

describe('furniture cut list', () => {
  it('produces panels, edges and hardware for a cabinet preset', () => {
    const parts = buildCutList(createCabinetModule('base'));
    const side = parts.find(part => part.id === 'side');
    expect(side).toMatchObject({ qty: 2, width: 580, height: 720, material: 'ЛДСП 16' });
    expect(parts.some(part => part.id === 'back')).toBe(true);
    expect(parts.some(part => part.id === 'brace' && part.qty === 4)).toBe(true);
    expect(parts.some(part => part.id === 'hinge' && part.qty === 4)).toBe(true);
    const summary = cutSummary(parts);
    expect(summary.area).toBeGreaterThan(0);
    expect(summary.edge).toBeGreaterThan(0);
  });

  it('drops reinforcement when toggles are off', () => {
    const parts = buildCutList(createCabinetModule('base'), { ...defaultCutOptions, backPanel: false, rails: false, cornerBraces: false, shelfSupport: false });
    expect(parts.some(part => part.id === 'back')).toBe(false);
    expect(parts.some(part => part.id === 'rail')).toBe(false);
    expect(parts.some(part => part.id === 'brace')).toBe(false);
  });

  it('packs panels inside sheets without overlaps and reports waste', () => {
    const parts = buildCutList(createCabinetModule('slide'));
    const pack = packPanels(parts);
    expect(pack.sheets).toBeGreaterThan(0);
    expect(pack.waste).toBeGreaterThan(0);
    expect(pack.waste).toBeLessThan(1);
    for (const placement of pack.placements) {
      expect(placement.x + placement.w).toBeLessThanOrEqual(2750);
      expect(placement.y + placement.h).toBeLessThanOrEqual(1850);
    }
    for (let i = 0; i < pack.placements.length; i++) {
      for (let j = i + 1; j < pack.placements.length; j++) {
        const a = pack.placements[i];
        const b = pack.placements[j];
        if (a.sheet !== b.sheet) continue;
        const overlaps = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlaps).toBe(false);
      }
    }
  });

  it('derives a box-furniture module from a placed wardrobe', () => {
    const item: Item = {
      id: 'w', kind: 'wardrobe', x: 0, y: 0, w: 1.2, h: 0.6, rot: 0, z0: 0, z1: 2.0, label: 'Шкаф', watt: 0,
    };
    const module = moduleFromItem(item);
    expect(module).not.toBeNull();
    expect(module!.W).toBe(1.2);
    expect(module!.H).toBe(2);
    expect(moduleFromItem({ ...item, kind: 'sofa' })).toBeNull();
  });
});