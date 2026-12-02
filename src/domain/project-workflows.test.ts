import { describe, expect, it } from 'vitest';
import { createStarterProject } from './seed';
import {
  addProjectFloor,
  removeProjectFloor,
  renameProjectFloor,
  restoreProjectVariant,
  saveProjectVariant,
} from './project-workflows';

describe('project floor and variant workflows', () => {
  it('creates a blank floor or a geometry-only copy with independent identifiers', () => {
    const project = createStarterProject();
    const source = project.floors[0];
    const blank = addProjectFloor(project, source, false);
    const copied = addProjectFloor(project, source, true);

    const blankFloor = blank.project.floors[blank.project.floors.length - 1];
    const copiedFloor = copied.project.floors[copied.project.floors.length - 1];
    expect(blankFloor).toMatchObject({
      id: blank.floorId, level: 1, elevation: 3, walls: expect.arrayContaining([expect.any(Object)]),
      items: [], nodes: [], openings: [],
    });
    expect(copiedFloor).toMatchObject({
      id: copied.floorId, walls: expect.any(Array), openings: expect.any(Array),
      items: [], links: [], waterNodes: [], ventNodes: [], trunks: [],
    });
    expect(copiedFloor.walls.map(wall => wall.id)).not.toContain(source.walls[0].id);
  });

  it('renames floors and prevents removing the final remaining floor', () => {
    const base = createStarterProject();
    const project = addProjectFloor(base, base.floors[0], false).project;
    const renamed = renameProjectFloor(project, project.floors[0].id, '  Мансарда  ');
    expect(renamed.floors[0].name).toBe('Мансарда');
    expect(() => renameProjectFloor(project, project.floors[0].id, '  ')).toThrow('не может быть пустым');

    const remaining = removeProjectFloor(project, project.floors[0].id).project;
    expect(() => removeProjectFloor(remaining, remaining.floors[0].id)).toThrow('последний этаж');
  });

  it('restores a full-project variant snapshot without retaining later mutations', () => {
    const base = createStarterProject();
    const project = addProjectFloor(base, base.floors[0], false).project;
    const snapshot = saveProjectVariant(project, 'A', '2026-11-29T12:00:00.000Z');
    const changed = {
      ...snapshot,
      floors: snapshot.floors.slice(0, 1),
      settings: { ...snapshot.settings, net: 400 },
    };
    const restored = restoreProjectVariant(changed, 'A');

    expect(restored.floors).toHaveLength(2);
    expect(restored.settings.net).toBe(230);
    expect(snapshot.variants.A).toMatchObject({ version: 1, savedAt: '2026-11-29T12:00:00.000Z' });
  });
});
