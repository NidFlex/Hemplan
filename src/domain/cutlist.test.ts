import { describe, expect, it } from 'vitest';
import { buildCabinetParts, createCabinetModule, normalizeCabinetModule } from './cabinet';
import { buildCutList, cutSummary, edgeSummary, moduleFromItem, packPanels } from './cutlist';
import type { Item } from './types';

describe('furniture cut list', () => {
  it('creates a cabinet parts list with real reinforcement locations and edge totals', () => {
    const parts = buildCutList(createCabinetModule('base'));
    expect(parts.find(part => part.id === 'side')).toMatchObject({
      qty: 2, width: 580, height: 720, material: 'ЛДСП 16 мм',
      location: 'Левая и правая стороны корпуса',
    });
    expect(parts.some(part => part.id === 'back')).toBe(true);
    expect(parts.find(part => part.id === 'corner-brace')).toMatchObject({
      qty: 4, location: 'Внутри корпуса, по верхним углам',
    });
    expect(parts.find(part => part.id === 'hinge-0')?.qty).toBe(4);
    expect(cutSummary(parts).area).toBeGreaterThan(0);
    expect(cutSummary(parts).edge).toBeGreaterThan(0);
  });

  it('uses the saved reinforcement settings and keeps the model and cut list in sync', () => {
    const module = {
      ...createCabinetModule('base'),
      back: 0,
      reinforcement: { rails: false, cornerBraces: false, shelfSupport: false },
    };
    const parts = buildCutList(module);
    const preview = buildCabinetParts(module);
    expect(parts.some(part => part.kind === 'back' || part.kind === 'rail' || part.kind === 'brace' || part.kind === 'support')).toBe(false);
    expect(preview.some(part => ['back', 'reinforcement-rail', 'corner-brace', 'shelf-support'].includes(part.kind))).toBe(false);
  });

  it('packs material groups on their correct stock sizes without overlap', () => {
    const parts = buildCutList(createCabinetModule('slide'));
    const pack = packPanels(parts);
    expect(pack.sheets).toBeGreaterThan(0);
    expect(pack.sheetSpecs.some(sheet => sheet.material === 'ЛДСП 16 мм')).toBe(true);
    expect(pack.sheetSpecs.some(sheet => sheet.material === 'ХДФ 4 мм')).toBe(true);
    expect(pack.waste).toBeGreaterThan(0);
    expect(pack.waste).toBeLessThan(1);
    for (const placement of pack.placements) {
      const sheet = pack.sheetSpecs[placement.sheet];
      expect(sheet.material).toBe(placement.material);
      expect(placement.x + placement.w).toBeLessThanOrEqual(sheet.width);
      expect(placement.y + placement.h).toBeLessThanOrEqual(sheet.height);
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

  it('aligns textured parts with stock grain and rotates only grain-free parts', () => {
    const parts = buildCutList(createCabinetModule('base'));
    const pack = packPanels(parts);
    const side = parts.find(part => part.id === 'side')!;
    const sidePlacements = pack.placements.filter(placement => placement.partId === 'side');
    expect(sidePlacements).toHaveLength(side.qty);
    for (const placement of sidePlacements) {
      expect(placement.w).toBe(side.height);
      expect(placement.h).toBe(side.width);
      expect(placement.rotated).toBe(true);
    }
    const shelf = parts.find(part => part.id.startsWith('shelf-'))!;
    for (const placement of pack.placements.filter(candidate => candidate.partId === shelf.id)) {
      expect(placement.w).toBe(shelf.width);
      expect(placement.rotated).toBe(false);
    }
  });

  it('produces a guillotine-separable layout on every stock sheet', () => {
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

  it('reports edge banding and reinforcement locations without drilling data', () => {
    const parts = buildCutList(createCabinetModule('base'));
    const door = parts.find(part => part.id.startsWith('door-'))!;
    expect(door.edges).toHaveLength(4);
    expect(door.edges.every(edge => edge.thickness === 2)).toBe(true);
    const side = parts.find(part => part.id === 'side')!;
    expect(side.edges).toEqual([{ side: 'left', lengthMm: side.height, thickness: 0.4 }]);
    expect(parts.some(part => part.id === 'rail-top' && part.location.includes('Под крышей'))).toBe(true);
    expect(parts.every(part => !('holes' in part))).toBe(true);
    expect(edgeSummary(parts).thin).toBeGreaterThan(0);
    expect(edgeSummary(parts).thick).toBeGreaterThan(0);
  });

  it('builds kitchen modules with appliance and sink bays and estimates their clearances', () => {
    const kitchen = createCabinetModule('kitchen');
    const parts = buildCutList(kitchen);
    expect(kitchen.s.some(section => section.t === 'appliance' && section.appliance === 'oven')).toBe(true);
    expect(parts.some(part => part.id.startsWith('appliance-bay-') && part.location.includes('сверить паспорт'))).toBe(true);
    expect(parts.some(part => part.id.startsWith('sink-') && part.location.includes('шаблону мойки'))).toBe(true);
    expect(buildCabinetParts(kitchen).some(part => part.kind === 'built-in-appliance')).toBe(true);
    expect(buildCabinetParts(kitchen).some(part => part.kind === 'sink-basin')).toBe(true);
    const pack = packPanels(parts);
    expect(pack.sheetSpecs.some(sheet => sheet.material === 'Столешница 38 мм')).toBe(true);
  });

  it('builds parametric tables, shelving and beds with mechanism-specific parts', () => {
    const table = buildCutList(createCabinetModule('table'));
    expect(table.some(part => part.id === 'table-leg' && part.qty === 4)).toBe(true);
    expect(table.some(part => part.id === 'table-apron-long')).toBe(true);
    expect(packPanels(table).oversized).toHaveLength(0);

    const shelf = buildCutList(createCabinetModule('shelf'));
    expect(shelf.some(part => part.id.startsWith('shelf-'))).toBe(true);
    expect(shelf.some(part => part.id === 'back')).toBe(true);

    const bed = createCabinetModule('bed');
    const liftBed = { ...bed, bedStorage: 'lift' as const, headboardStyle: 'segmented' as const, reinforcement: { rails: true, cornerBraces: true, shelfSupport: true } };
    const bedParts = buildCutList(liftBed);
    expect(bedParts.some(part => part.id === 'headboard' && part.qty === liftBed.headboardSegments)).toBe(true);
    expect(bedParts.some(part => part.id === 'bed-lift-platform')).toBe(true);
    expect(bedParts.some(part => part.id === 'bed-lift-kit')).toBe(true);
    expect(buildCabinetParts(liftBed).some(part => part.kind === 'bed-lift-platform')).toBe(true);
    expect(packPanels(bedParts).oversized).toHaveLength(0);

    const drawerBed = buildCutList({ ...bed, bedStorage: 'drawers' });
    expect(drawerBed.some(part => part.id === 'bed-drawer-front')).toBe(true);
    expect(drawerBed.some(part => part.id === 'bed-drawer-slide')).toBe(true);
  });

  it('includes custom panels in the assembly, cut list and material-specific cutting map', () => {
    const base = createCabinetModule('table');
    const module = {
      ...base,
      customParts: [{
        id: 'shelf-custom',
        name: 'Усиленная полка',
        xMm: 0,
        yMm: 0,
        zMm: 700,
        widthMm: 900,
        heightMm: 300,
        thicknessMm: 18,
        orientation: 'horizontal' as const,
        qty: 2,
        material: 'plywood18',
        grain: 'width' as const,
        edges: ['bottom'] as Array<'bottom'>,
        location: 'Под столешницей',
      }],
    };
    const normalized = normalizeCabinetModule(module);
    expect(normalized?.customParts).toHaveLength(1);
    const parts = buildCutList(normalized!);
    const custom = parts.find(part => part.id === 'custom-shelf-custom');
    expect(custom).toMatchObject({ material: 'Фанера 18 мм', width: 900, height: 300, qty: 2, location: 'Под столешницей' });
    const pack = packPanels(parts);
    expect(pack.sheetSpecs.some(sheet => sheet.material === 'Фанера 18 мм' && sheet.width === 2440 && sheet.height === 1220)).toBe(true);
    expect(buildCabinetParts(normalized!).some(part => part.kind === 'custom-panel')).toBe(true);
  });

  it('keeps older placed wardrobes compatible with module generation', () => {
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
