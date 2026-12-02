import { describe, expect, it } from 'vitest';
import { createCabinetModule } from './cabinet';
import { buildCutList, cutSummary, defaultCutOptions, edgeSummary, moduleFromItem, packPanels, partLabel } from './cutlist';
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

  it('aligns textured parts with the sheet grain and rotates only grain-free ones', () => {
    const parts = buildCutList(createCabinetModule('base'));
    const pack = packPanels(parts);
    const side = parts.find(part => part.id === 'side')!;
    const sidePlacements = pack.placements.filter(placement => placement.partId === 'side');
    expect(sidePlacements.length).toBe(side.qty);
    for (const placement of sidePlacements) {
      expect(placement.w).toBe(side.height);
      expect(placement.h).toBe(side.width);
      expect(placement.rotated).toBe(true);
    }
    const shelf = parts.find(part => part.id.startsWith('shelf-'))!;
    for (const placement of pack.placements.filter(placement => placement.partId === shelf.id)) {
      expect(placement.w).toBe(shelf.width);
      expect(placement.rotated).toBe(false);
    }
  });

  it('produces a guillotine-separable layout on every sheet', () => {
    const pack = packPanels(buildCutList(createCabinetModule('slide')));
    const separable = (rects: Array<{ x: number; y: number; w: number; h: number }>): boolean => {
      if (rects.length <= 1) return true;
      const xs = [...new Set(rects.map(rect => rect.x + rect.w))];
      for (const x of xs) {
        const left = rects.filter(rect => rect.x + rect.w <= x);
        const right = rects.filter(rect => rect.x >= x);
        if (left.length && right.length && left.length + right.length === rects.length) {
          if (separable(left) && separable(right)) return true;
        }
      }
      const ys = [...new Set(rects.map(rect => rect.y + rect.h))];
      for (const y of ys) {
        const top = rects.filter(rect => rect.y + rect.h <= y);
        const bottom = rects.filter(rect => rect.y >= y);
        if (top.length && bottom.length && top.length + bottom.length === rects.length) {
          if (separable(top) && separable(bottom)) return true;
        }
      }
      return false;
    };
    for (let sheet = 0; sheet < pack.sheets; sheet++) {
      expect(separable(pack.placements.filter(placement => placement.sheet === sheet))).toBe(true);
    }
  });

  it('specs edge banding per side and drilling coordinates inside each part', () => {
    const parts = buildCutList(createCabinetModule('base'));
    const door = parts.find(part => part.id.startsWith('door-'))!;
    expect(door.edges).toHaveLength(4);
    expect(door.edges.every(edge => edge.thickness === 2)).toBe(true);
    expect(door.holes.filter(hole => hole.kind === 'cup')).toHaveLength(2);
    const side = parts.find(part => part.id === 'side')!;
    expect(side.edges).toEqual([{ side: 'left', lengthMm: side.height, thickness: 0.4 }]);
    expect(side.holes.filter(hole => hole.kind === 'confirmat').length).toBeGreaterThanOrEqual(3);
    const system = side.holes.filter(hole => hole.kind === 'system');
    expect(system.length).toBeGreaterThan(5);
    expect(system[1].y - system[0].y).toBe(32);
    for (const part of parts) {
      for (const hole of part.holes) {
        expect(hole.x).toBeGreaterThanOrEqual(0);
        expect(hole.y).toBeGreaterThanOrEqual(0);
        expect(hole.x).toBeLessThanOrEqual(part.width);
        expect(hole.y).toBeLessThanOrEqual(part.height);
      }
    }
    const summary = edgeSummary(parts);
    expect(summary.thin).toBeGreaterThan(0);
    expect(summary.thick).toBeGreaterThan(0);
    expect(partLabel(parts[0], 0)).toMatch(/^01·/);
    expect(partLabel(parts[1], 1)).toMatch(/^02·/);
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