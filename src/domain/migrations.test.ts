import { describe, expect, it } from 'vitest';
import { migrateProject } from './migrations';
import { validateProject } from './schema';

describe('v43 project migration', () => {
  it('maps legacy field names, preserves unknown fields, and forces 380 V directly to the panel', () => {
    const migrated = migrateProject({
      doc: {
        name: 'Проверка v43',
        walls: [{ id: 'w1', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, t: 0.2, kind: 'ext', h: 2.7, vendorFlag: 'keep' }],
        opens: [{ id: 'o1', wall: 'w1', type: 'door', off: 1, w: 0.8, h: 2.05, sill: 0 }],
        items: [{ id: 'i1', kind: 'sofa', x: 1, y: 1, w: 2, h: 0.9, rot: 136, z0: 0, ih: 0.8, watt: 0 }],
        nodes: [
          { id: 'panel', type: 'panel', x: 0.2, y: 0.2, h: 1.6, n: 1, circ: null, feed: null },
          { id: 'box', type: 'jbox', x: 1, y: 1, h: 2.4, n: 1, circ: null, feed: 'panel' },
          { id: 'three-phase', type: 'outlet380', x: 2, y: 1, h: 0.3, n: 1, circ: 'c1', feed: 'box' },
        ],
        links: [{
          id: 'link1', from: 'box', to: 'three-phase', circ: 'c1', cable: '5x6', len: 2,
          wp: [{ x: 0.2, y: 0.2 }, { x: 1.5, y: 0.25 }, { x: 2, y: 1 }],
        }],
        trunks: [{
          id: 'trunk-1', sys: 'water', level: 'floor', wp: [{ x: 0.7, y: 0.7 }, { x: 2, y: 1 }],
          members: ['water-1'], manual: true, label: 'Магистраль ВК', parent: 'trunk-root',
        }],
        circs: [{ id: 'c1', tag: 'Г1', name: 'Плита', kind: 'power', amp: 32, rc: false, leak: 30, direct: false, cable: '5x6', phase: 1 }],
        wn: [], vn: [], shafts: [], names: {},
        riser: { x: 0.5, y: 0.5 }, col: { x: 0.7, y: 0.7, h: 0.6 },
        customDocumentField: { keep: true },
      },
      set: { theme: 'paper' },
      lib: [],
    });
    const floor = migrated.floors[0];
    expect(floor.walls[0].thickness).toBe(0.2);
    expect(floor.openings[0].wallId).toBe('w1');
    expect(floor.items[0].z1).toBe(0.8);
    expect(floor.nodes[2].feedId).toBe('panel');
    expect(floor.links[0].fromId).toBe('panel');
    expect(floor.links[0].waypoints).toEqual([{ x: 1.5, y: 0.25 }]);
    expect(floor.trunks[0]).toMatchObject({
      system: 'water',
      level: 'floor',
      parentId: 'trunk-root',
      manual: true,
    });
    expect(floor.walls[0].extra?.vendorFlag).toBe('keep');
    expect(floor.extra?.customDocumentField).toEqual({ keep: true });
    expect(migrated.settings.theme).toBe('paper');
    expect(validateProject(JSON.parse(JSON.stringify(migrated)))).toEqual(migrated);
  });

  it('rejects malformed current-schema documents with validation details', () => {
    expect(() => validateProject({ schemaVersion: 1, floors: [] })).toThrow();
  });

  it('migrates custom contour polygons and drops degenerate ones', () => {
    const migrated = migrateProject({
      doc: {
        walls: [],
        items: [
          {
            id: 'contour', kind: 'solid', x: 1, y: 1, w: 1, h: 1, z0: 0, ih: 0.9, col: '#9B6BFF',
            poly: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.6 }, { x: 0.4, y: 1 }, { x: 0, y: 0.6 }],
          },
          { id: 'broken', kind: 'solid', x: 0, y: 0, w: 1, h: 1, poly: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
        ],
      },
    });
    const items = migrated.floors[0].items;
    expect(items[0].poly).toHaveLength(5);
    expect(items[0].poly?.[3]).toEqual({ x: 0.4, y: 1 });
    expect(items[0].extra?.poly).toBeUndefined();
    expect(items[1].poly).toBeUndefined();
    expect(validateProject(JSON.parse(JSON.stringify(migrated)))).toEqual(migrated);
  });

  it('maps the custom backrest depth and drops invalid values', () => {
    const migrated = migrateProject({
      doc: {
        walls: [],
        items: [
          { id: 'sofa', kind: 'sofa', x: 0, y: 0, w: 2, h: 0.9, back: 0.3 },
          { id: 'bad', kind: 'sofa', x: 0, y: 0, w: 2, h: 0.9, back: 'x' },
        ],
      },
    });
    expect(migrated.floors[0].items[0].back).toBe(0.3);
    expect(migrated.floors[0].items[1].back).toBeUndefined();
  });

  it('keeps the legacy absolute item top elevation when migrating ih', () => {
    const migrated = migrateProject({
      doc: {
        walls: [],
        items: [{ id: 'mounted', kind: 'mw', x: 0, y: 0, w: 0.4, h: 0.35, z0: 1.15, ih: 1.5 }],
      },
    });
    expect(migrated.floors[0].items[0].z0).toBe(1.15);
    expect(migrated.floors[0].items[0].z1).toBe(1.5);
  });

  it('migrates v43 water settings, pipe diameter, note, and 3D drain waypoints', () => {
    const migrated = migrateProject({
      doc: {
        walls: [],
        wn: [{
          id: 'drain-1', type: 'drain', item: 'sink', x: 2, y: 3, h: 0.25,
          cold: false, hot: false, q: 0.1, drain: 50, du: 25, note: 'Слив мойки',
          dwp: [{ x: 2, y: 3, z: 0.05 }, { x: 0, y: 3, z: 0.05 }],
        }],
      },
      set: { pipe: 'pex', press: 2.5, slope: 0.04, leak: 0, filter: 1 },
    });

    expect(migrated.settings).toMatchObject({ pipe: 'pex', press: 2.5, slope: 0.04 });
    expect(migrated.floors[0].waterNodes[0]).toMatchObject({
      itemId: 'sink',
      note: 'Слив мойки',
      pipeDia: 25,
      drainWaypoints: [{ x: 2, y: 3, z: 0.05 }, { x: 0, y: 3, z: 0.05 }],
    });
    expect(validateProject(JSON.parse(JSON.stringify(migrated)))).toEqual(migrated);
  });

  it('migrates the saved floors included by the v43 JSON export', () => {
    const migrated = migrateProject({
      doc: { name: 'Этаж два', walls: [], circs: [] },
      floors: [
        { name: 'Первый', data: { walls: [], opens: [], items: [], nodes: [], links: [], circs: [], wn: [], vn: [], shafts: [], names: {} } },
        { name: 'Второй', data: { walls: [], opens: [], items: [], nodes: [], links: [], circs: [{ id: 'c2', tag: 'Г2', name: 'Второй этаж', kind: 'out', amp: 16 }], wn: [], vn: [], shafts: [], names: {} } },
      ],
      set: {},
      lib: [],
    });
    expect(migrated.floors.map(floor => floor.name)).toEqual(['Первый', 'Второй']);
    expect(migrated.circuits.map(circuit => circuit.id)).toEqual(['c2']);
  });
});
