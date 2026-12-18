import { describe, expect, it } from 'vitest';
import { catalogEntries, placeCatalogEntry } from './catalog';
import { createProjectFromTemplate } from './project-templates';
import { createStarterProject } from './seed';

describe('placement catalog', () => {
  it('creates furniture with source dimensions and power, while rejecting collisions', () => {
    const project = createProjectFromTemplate('blank');
    const fridge = catalogEntries.find(entry => entry.id === 'fridge');
    if (!fridge) throw new Error('Fridge catalog entry is missing');

    const first = placeCatalogEntry(project.floors[0], project.circuits, fridge, { x: 4, y: 3 });
    expect(first.error).toBeNull();
    expect(first.floor.items[0]).toMatchObject({
      kind: 'fridge', label: 'Холодильник', watt: 150, w: 0.68, h: 0.66,
    });
    expect(first.selection).toMatchObject({ kind: 'item', id: first.floor.items[0].id });

    const overlapping = placeCatalogEntry(first.floor, project.circuits, fridge, { x: 4, y: 3 }, 0, { blockCollisions: true });
    expect(overlapping.error).toContain('пересекается');
    expect(overlapping.floor.items).toHaveLength(1);

    const freeOverlap = placeCatalogEntry(first.floor, project.circuits, fridge, { x: 4, y: 3 });
    expect(freeOverlap.error).toBeNull();
    expect(freeOverlap.floor.items).toHaveLength(2);
  });

  it('places a door onto the nearest wall and clamps it within the wall', () => {
    const project = createProjectFromTemplate('blank');
    const floor = project.floors[0];
    const door = catalogEntries.find(entry => entry.id === 'door-90');
    if (!door) throw new Error('Door catalog entry is missing');
    const wall = floor.walls[0];
    const result = placeCatalogEntry(floor, project.circuits, door, { x: (wall.a.x + wall.b.x) / 2, y: wall.a.y });
    expect(result.error).toBeNull();
    expect(result.selection).toMatchObject({ kind: 'opening' });
    const placed = result.floor.openings.at(-1)!;
    expect(placed).toMatchObject({ type: 'door', wallId: wall.id, width: 0.9 });
    expect(placed.offset).toBeGreaterThanOrEqual(placed.width / 2);
  });

  it('creates circuit-assigned electrical points and engineering nodes with their defaults', () => {
    const project = createStarterProject();
    const floor = project.floors[0];
    const outlet = catalogEntries.find(entry => entry.id === 'outlet');
    const waterPoint = catalogEntries.find(entry => entry.id === 'water-point');
    const ventNode = catalogEntries.find(entry => entry.id === 'fan');
    const shaft = catalogEntries.find(entry => entry.id === 'vent-shaft');
    if (!outlet || !waterPoint || !ventNode || !shaft) throw new Error('Expected catalog entry is missing');

    const electrical = placeCatalogEntry(floor, project.circuits, outlet, { x: 7, y: 5 });
    expect(electrical.floor.nodes.at(-1)).toMatchObject({
      kind: 'outlet', circuitId: 'c-sockets', floorId: floor.id, label: 'Розетка 220 В',
    });
    const water = placeCatalogEntry(floor, project.circuits, waterPoint, { x: 7, y: 5 });
    expect(water.floor.waterNodes.at(-1)).toMatchObject({ cold: true, hot: true, flow: 0.12 });
    const ventilation = placeCatalogEntry(floor, project.circuits, ventNode, { x: 7, y: 5 });
    expect(ventilation.floor.ventNodes.at(-1)).toMatchObject({ type: 'fan', flow: 100, ductDia: 125 });
    const ventilationShaft = placeCatalogEntry(floor, project.circuits, shaft, { x: 7, y: 5 });
    expect(ventilationShaft.floor.shafts.at(-1)).toMatchObject({ area: 0.026, label: 'Вентиляционная шахта' });
  });
});
