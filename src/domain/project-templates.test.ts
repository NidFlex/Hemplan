import { describe, expect, it } from 'vitest';
import { createProjectFromTemplate } from './project-templates';

describe('project templates', () => {
  it('creates a new editable project with a closed outline and a distinct identity', () => {
    const first = createProjectFromTemplate('blank');
    const second = createProjectFromTemplate('blank');
    const floor = first.floors[0];

    expect(first.id).not.toBe(second.id);
    expect(first.schemaVersion).toBeGreaterThan(0);
    expect(first.floors).toHaveLength(1);
    expect(floor.walls).toHaveLength(4);
    expect(floor.openings).toHaveLength(0);
  });

  it('keeps template openings attached to their partition walls', () => {
    const studio = createProjectFromTemplate('studio').floors[0];
    const apartment = createProjectFromTemplate('two-bedroom').floors[0];
    const wallIds = new Set(apartment.walls.map(wall => wall.id));

    expect(studio.openings).toHaveLength(1);
    expect(studio.walls.some(wall => wall.id === studio.openings[0].wallId)).toBe(true);
    expect(apartment.openings.length).toBeGreaterThan(5);
    expect(apartment.openings.every(opening => wallIds.has(opening.wallId))).toBe(true);
  });
});
