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
