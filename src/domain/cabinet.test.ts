import { describe, expect, it } from 'vitest';
import {
  buildCabinetParts,
  cabinetCatalogEntry,
  cabinetFootprint,
  cabinetLibraryEntry,
  cabinetTotalHeight,
  createCabinetModule,
  normalizeCabinetModule,
  setCabinetMaterial,
} from './cabinet';
import { placeCatalogEntry } from './catalog';
import { libraryEntryToCatalogEntry } from './project-library';
import { createProjectFromTemplate } from './project-templates';

describe('v43 cabinet modules', () => {
  it('creates each source preset with its dimensions, section model and full elevation', () => {
    const base = createCabinetModule('base');
    expect(base).toMatchObject({
      pre: 'base', W: 0.6, D: 0.58, H: 0.72, e: 0.1, p: 0.1, top: 1,
      s: [{ w: 1, t: 'doors', sh: 1, dr: 0, do: 'double', gl: 0 }],
      mat: 'white', tm: 'stone', bc: '#E8E6E0', fc: '#F2F0EA',
    });
    expect(cabinetTotalHeight(base)).toBeCloseTo(0.96);
    expect(createCabinetModule('slide').s).toHaveLength(3);
    expect(createCabinetModule('unknown').pre).toBe('base');
    expect(createCabinetModule('kitchen').s.some(section => section.t === 'appliance')).toBe(true);
    expect(createCabinetModule('table').s).toHaveLength(0);
    expect(createCabinetModule('bed').s).toHaveLength(0);
  });

  it('returns the v43 chamfered footprint only for skewed modules and clamps the chamfer', () => {
    expect(cabinetFootprint(createCabinetModule('base'))).toBeNull();
    const angle = createCabinetModule('angle');
    expect(cabinetFootprint(angle)).toEqual([
      { x: 0, y: 0 },
      { x: 0.9, y: 0 },
      { x: 0.9, y: 0.6 * 0.7 },
      { x: 0.9 * 0.7, y: 0.6 },
      { x: 0, y: 0.6 },
    ]);
    expect(cabinetFootprint({ ...angle, sk: 2 })?.[2]).toEqual({ x: 0.9, y: 0.6 * 0.4 });
  });

  it('preserves editable finish colors and rejects unknown material ids', () => {
    expect(setCabinetMaterial(createCabinetModule(), 'oak')).toMatchObject({
      mat: 'oak', bc: '#B98A52', fc: '#C79A62',
    });
    expect(() => setCabinetMaterial(createCabinetModule(), 'unknown')).toThrow(RangeError);
  });

  it('builds the v43 cabinet shell, doors, handles, shelves, and countertop as separate 3D parts', () => {
    const parts = buildCabinetParts(createCabinetModule('base'));
    expect(parts.filter(part => part.kind === 'side')).toHaveLength(2);
    expect(parts.filter(part => part.kind === 'door')).toHaveLength(2);
    expect(parts.filter(part => part.kind === 'handle')).toHaveLength(2);
    expect(parts.filter(part => part.kind === 'shelf')).toHaveLength(1);
    const countertop = parts.find(part => part.kind === 'countertop');
    expect(countertop).toBeDefined();
    expect(countertop?.z0).toBeCloseTo(0.92);
    expect(countertop?.z1).toBeCloseTo(0.96);
    expect(countertop?.color).toBe('#B9BFC8');

    const drawers = buildCabinetParts(createCabinetModule('drawers'));
    expect(drawers.filter(part => part.kind === 'drawer')).toHaveLength(3);
    expect(drawers.filter(part => part.kind === 'drawer-box')).toHaveLength(3);
    expect(normalizeCabinetModule({ W: -1 })).toBeNull();
  });

  it('builds table, kitchen and configurable bed geometry from the shared module model', () => {
    const table = buildCabinetParts(createCabinetModule('table'));
    expect(table.some(part => part.kind === 'tabletop')).toBe(true);
    expect(table.filter(part => part.kind === 'table-leg')).toHaveLength(4);
    expect(table.filter(part => part.kind === 'table-apron')).toHaveLength(4);

    const kitchen = buildCabinetParts(createCabinetModule('kitchen'));
    expect(kitchen.some(part => part.kind === 'built-in-appliance')).toBe(true);
    expect(kitchen.some(part => part.kind === 'sink-basin')).toBe(true);
    expect(kitchen.some(part => part.kind === 'countertop')).toBe(true);

    const bed = createCabinetModule('bed');
    const configuredBed = {
      ...bed,
      bedStorage: 'drawers' as const,
      headboardStyle: 'segmented' as const,
      headboardSegments: 4,
    };
    expect(cabinetTotalHeight(configuredBed)).toBeCloseTo(configuredBed.H + configuredBed.headboardHeight!);
    expect(buildCabinetParts(configuredBed).filter(part => part.kind === 'headboard-segment')).toHaveLength(4);
    expect(buildCabinetParts(configuredBed).some(part => part.kind === 'bed-drawer-front')).toBe(true);
  });

  it('normalizes and validates saved custom panels and extended section types', () => {
    const base = createCabinetModule('base');
    const saved = {
      ...base,
      s: [{ ...base.s[0], t: 'appliance', appliance: 'oven' }],
      customParts: [{
        id: 'shelf', name: 'Полка', xMm: 0, yMm: 0, zMm: 700,
        widthMm: 800, heightMm: 300, thicknessMm: 18, orientation: 'horizontal',
        qty: 2, material: 'mdf18', grain: 'width', edges: ['bottom'], location: 'В нише',
      }],
    };
    expect(normalizeCabinetModule(saved)?.customParts).toHaveLength(1);
    expect(normalizeCabinetModule({ ...saved, customParts: [{ ...saved.customParts[0], widthMm: -10 }] })).toBeNull();
    expect(normalizeCabinetModule({ ...saved, s: [] })).toBeNull();
  });

  it('round-trips the v43 library height and places the module at its correct elevation', () => {
    const module = createCabinetModule('base');
    const legacy = cabinetLibraryEntry(module, 'cabinet-test');
    const restored = libraryEntryToCatalogEntry(legacy);
    expect(legacy).toMatchObject({ kind: 'module', z0: 0.1, ih: 0.96 });
    expect(restored).toMatchObject({ kind: 'item', itemKind: 'module', elevation: 0.1, height: 0.86 });
    if (!restored) throw new Error('Cabinet library entry did not restore');

    const project = createProjectFromTemplate('blank');
    const placed = placeCatalogEntry(project.floors[0], project.circuits, restored, { x: 4, y: 3 });
    expect(placed.error).toBeNull();
    expect(placed.floor.items[0]).toMatchObject({
      kind: 'module', z0: 0.1, z1: 0.96, module: { pre: 'base', name: 'Нижний шкаф' },
    });
  });

  it('uses the physical cabinet height for direct placement instead of adding elevation twice', () => {
    const project = createProjectFromTemplate('blank');
    const placed = placeCatalogEntry(project.floors[0], project.circuits, cabinetCatalogEntry(createCabinetModule()), { x: 4, y: 3 });
    expect(placed.floor.items[0]).toMatchObject({ z0: 0.1, z1: 0.96 });
  });
});
