import { describe, expect, it } from 'vitest';
import { calculateElectrical } from './electrical';
import { validateProject } from './schema';
import { createStarterProject } from './seed';
import { calculateVentilation } from './ventilation';
import { calculateWater } from './water';

describe('starter project', () => {
  it('creates a valid two-floor model populated with all three engineering systems', () => {
    const project = createStarterProject();

    expect(project.name).toContain('96 м²');
    expect(project.floors).toHaveLength(2);
    expect(validateProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
    for (const floor of project.floors) {
      expect(floor.items.length).toBeGreaterThan(0);
      expect(floor.nodes.some(node => node.kind === 'panel')).toBe(true);
      expect(floor.waterNodes.length).toBeGreaterThan(0);
      expect(floor.ventNodes.length).toBeGreaterThan(0);
      expect(floor.trunks.length).toBeGreaterThan(0);
      expect(calculateElectrical(floor, project.circuits, project.settings).installedPower).toBeGreaterThan(0);
      expect(calculateWater(floor, project.settings).fixtures.length).toBeGreaterThan(0);
      expect(calculateVentilation(floor, project.settings).ducts.length).toBeGreaterThan(0);
    }
  });
});
