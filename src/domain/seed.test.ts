import { describe, expect, it } from 'vitest';
import { calculateElectrical } from './electrical';
import { checkPassages } from './passages';
import { findClashes } from './placement';
import { validateProject } from './schema';
import { createStarterProject } from './seed';
import { calculateVentilation } from './ventilation';
import { calculateWater } from './water';

describe('designer starter project', () => {
  it('creates a valid two-floor duplex with terrace and fully wired engineering', () => {
    const project = createStarterProject();

    expect(project.name).toContain('170 м²');
    expect(project.floors).toHaveLength(2);
    expect(validateProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
    for (const floor of project.floors) {
      expect(floor.items.length).toBeGreaterThan(0);
      expect(floor.nodes.some(node => node.kind === 'panel')).toBe(true);
      expect(floor.waterNodes.length).toBeGreaterThan(0);
      expect(floor.ventNodes.length).toBeGreaterThan(0);
      expect(floor.trunks.length).toBeGreaterThan(0);
      expect(floor.items.some(item => item.kind === 'stairs')).toBe(true);
      for (const node of floor.nodes.filter(candidate => candidate.kind !== 'panel')) {
        expect(floor.links.some(link => link.toId === node.id)).toBe(true);
      }
      expect(calculateElectrical(floor, project.circuits, project.settings).installedPower).toBeGreaterThan(0);
      expect(calculateWater(floor, project.settings).fixtures.length).toBeGreaterThan(0);
      expect(calculateVentilation(floor, project.settings).ducts.length).toBeGreaterThan(0);
    }
    expect(Object.values(project.floors[0].roomNames)).toEqual(expect.arrayContaining(['Терраса', 'Кухня-гостиная', 'Прихожая и лестница', 'Санузел гостевой']));
    expect(Object.values(project.floors[1].roomNames)).toEqual(expect.arrayContaining(['Спальня master', 'Спальня 2', 'Гардеробная', 'Кабинет']));
  });

  it('places every furniture piece without clashes, like a designer plan', () => {
    const project = createStarterProject();
    for (const floor of project.floors) {
      expect(findClashes(floor)).toEqual([]);
    }
  });

  it('keeps door swing zones clear and no blocked doors in the demo', () => {
    const project = createStarterProject();
    for (const floor of project.floors) {
      const findings = checkPassages(floor);
      expect(findings.filter(finding => finding.severity === 'fail')).toEqual([]);
    }
  });
});