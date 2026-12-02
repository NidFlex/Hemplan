import { describe, expect, it } from 'vitest';
import { calculateElectrical } from './electrical';
import { checkPassages } from './passages';
import { findClashes } from './placement';
import { validateProject } from './schema';
import { createStarterProject } from './seed';
import { calculateVentilation } from './ventilation';
import { calculateWater } from './water';

describe('designer starter project', () => {
  it('creates a valid apartment matching the design-project sample with full engineering', () => {
    const project = createStarterProject();

    expect(project.name).toContain('62 м²');
    expect(project.floors).toHaveLength(1);
    expect(validateProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
    const floor = project.floors[0];
    expect(floor.items.length).toBeGreaterThan(0);
    expect(floor.nodes.some(node => node.kind === 'panel')).toBe(true);
    expect(floor.waterNodes.length).toBeGreaterThan(0);
    expect(floor.ventNodes.length).toBeGreaterThan(0);
    expect(floor.trunks.length).toBeGreaterThan(0);
    for (const node of floor.nodes.filter(candidate => candidate.kind !== 'panel')) {
      expect(floor.links.some(link => link.toId === node.id)).toBe(true);
    }
    expect(calculateElectrical(floor, project.circuits, project.settings).installedPower).toBeGreaterThan(0);
    expect(calculateWater(floor, project.settings).fixtures.length).toBeGreaterThan(0);
    expect(calculateVentilation(floor, project.settings).ducts.length).toBeGreaterThan(0);
    expect(Object.values(floor.roomNames)).toEqual(expect.arrayContaining(['Санузел', 'Коридор', 'Спальня', 'Кухня-гостиная']));
  });

  it('places furniture flush to walls without clashes and with clear door swings', () => {
    const project = createStarterProject();
    const floor = project.floors[0];
    expect(findClashes(floor)).toEqual([]);
    const findings = checkPassages(floor);
    expect(findings.filter(finding => finding.severity === 'fail')).toEqual([]);
    const wardrobe = floor.items.find(item => item.id === 'f1-wardrobe-bed')!;
    expect(wardrobe.x).toBeCloseTo(0.125);
  });
});