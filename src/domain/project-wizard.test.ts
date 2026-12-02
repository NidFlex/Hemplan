import { describe, expect, it } from 'vitest';
import { buildWizardProject, defaultWizardOptions, suggestRoomName, wizardRooms } from './project-wizard';
import { validateProject } from './schema';

describe('new project wizard', () => {
  it('builds a valid blank project with sized contour and per-room engineering', () => {
    const project = buildWizardProject({
      ...defaultWizardOptions,
      width: 8,
      depth: 6,
      name: 'Мой проект',
    });

    expect(project.name).toBe('Мой проект');
    expect(validateProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
    const floor = project.floors[0];
    expect(floor.walls).toHaveLength(4);
    expect(floor.walls[1].b).toEqual({ x: 8, y: 6 });
    expect(floor.nodes.some(node => node.kind === 'panel')).toBe(true);
    for (const node of floor.nodes.filter(candidate => candidate.kind !== 'panel')) {
      expect(floor.links.some(link => link.toId === node.id)).toBe(true);
    }
    expect(floor.ventNodes.length).toBeGreaterThan(0);
    expect(project.circuits).toHaveLength(4);
  });

  it('keeps template layouts and applies custom room names', () => {
    const rooms = wizardRooms({ templateId: 'one-bedroom', width: 9, depth: 6.5 });
    expect(rooms.length).toBeGreaterThanOrEqual(3);
    const names = Object.fromEntries(rooms.map(room => [room.key, 'Своё имя']));
    const project = buildWizardProject({ ...defaultWizardOptions, templateId: 'one-bedroom', roomNames: names });
    expect(Object.values(project.floors[0].roomNames)).toContain('Своё имя');
    expect(project.floors[0].walls.length).toBeGreaterThan(4);
  });

  it('suggests bathroom for small rooms and living room for the largest', () => {
    const rooms = wizardRooms({ templateId: 'one-bedroom', width: 9, depth: 6.5 });
    const small = rooms.reduce((best, room) => room.area < best.area ? room : best, rooms[0]);
    const large = rooms.reduce((best, room) => room.area > best.area ? room : best, rooms[0]);
    expect(suggestRoomName(small, 0, rooms)).toBe('Санузел');
    expect(suggestRoomName(large, 1, rooms)).toBe('Гостиная');
  });

  it('skips engineering when toggles are off', () => {
    const project = buildWizardProject({ ...defaultWizardOptions, electrical: false, ventilation: false });
    const floor = project.floors[0];
    expect(floor.nodes).toHaveLength(0);
    expect(floor.ventNodes).toHaveLength(0);
    expect(floor.links).toHaveLength(0);
  });
});