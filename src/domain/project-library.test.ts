import { describe, expect, it } from 'vitest';
import { libraryEntryToCatalogEntry, saveItemToProjectLibrary } from './project-library';
import { placeCatalogEntry } from './catalog';
import { createProjectFromTemplate } from './project-templates';
import type { Item } from './types';

describe('project object library', () => {
  it('saves an item as a reusable legacy-compatible entry and restores its dimensions', () => {
    const source: Item = {
      id: 'item-custom-1',
      kind: 'module',
      x: 2,
      y: 1,
      w: 0.8,
      h: 0.6,
      rot: 15,
      z0: 0.75,
      z1: 1.65,
      label: 'Шкаф на заказ',
      watt: 12,
      color: '#a05028',
      module: { sections: [{ width: 0.4 }] },
    };
    const saved = saveItemToProjectLibrary(source);
    source.module!.sections = [];
    const catalogEntry = libraryEntryToCatalogEntry(saved);

    expect(saved).toMatchObject({ id: 'item-custom-1', name: 'Шкаф на заказ', kind: 'module', w: 0.8, h: 0.6, z0: 0.75, col: '#a05028' });
    expect(saved.ih).toBeCloseTo(0.9);
    expect(saved.m).toEqual({ sections: [{ width: 0.4 }] });
    if (!catalogEntry || catalogEntry.kind !== 'item') throw new Error('Saved item was not accepted by the project library');
    expect(catalogEntry).toMatchObject({ itemKind: 'module', width: 0.8, depth: 0.6, elevation: 0.75, color: '#a05028' });
    expect(catalogEntry.height).toBeCloseTo(0.9);

    const project = createProjectFromTemplate('blank');
    const placed = placeCatalogEntry(project.floors[0], project.circuits, catalogEntry, { x: 4, y: 3 });
    expect(placed.floor.items[0]).toMatchObject({ kind: 'module', label: 'Шкаф на заказ', z0: 0.75, z1: 1.65 });
  });

  it('supports valid legacy library objects and ignores malformed entries', () => {
    expect(libraryEntryToCatalogEntry({ id: 'old', name: 'Старый объект', kind: 'desk', w: 1, h: 0.5 }))
      .toMatchObject({ category: 'my', itemKind: 'desk', height: 0.9, elevation: 0 });
    expect(libraryEntryToCatalogEntry({ id: 'broken', name: 'Без габаритов', kind: 'chair' })).toBeNull();
  });
});
