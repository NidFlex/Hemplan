import { describe, expect, it } from 'vitest';
import { calculateElectrical } from './electrical';
import { createProjectFromTemplate } from './project-templates';
import { createPrintSheetData } from './print-sheets';
import { calculateVentilation } from './ventilation';
import { calculateWater } from './water';

describe('printable engineering sheets', () => {
  it('builds a system-specific report with floor heights, trunk levels and calculation rows', () => {
    const project = createProjectFromTemplate('blank');
    const floor = project.floors[0];
    const electrical = calculateElectrical(floor, project.circuits, project.settings);
    const water = calculateWater(floor, project.settings);
    const ventilation = calculateVentilation(floor, project.settings);
    const floorWithPoints = {
      ...floor,
      nodes: [{
        id: 'outlet-1', kind: 'outlet', x: 2, y: 3, h: 0.3, count: 2,
        circuitId: null, feedId: null, note: '', label: 'Розетка', floorId: floor.id,
      }],
      trunks: [{
        id: 'trunk-1', system: 'elec' as const, level: 'ceil' as const, waypoints: [{ x: 1, y: 1 }, { x: 2, y: 1 }],
        members: ['outlet-1'], manual: true, label: 'Магистраль',
      }],
    };

    const sheet = createPrintSheetData(
      project.name,
      floorWithPoints,
      'elec',
      { electrical, water, ventilation },
      '01.01.2026',
    );

    expect(sheet).toMatchObject({
      projectName: project.name,
      floorName: floor.name,
      system: 'elec',
      generatedAt: '01.01.2026',
    });
    expect(sheet.heights).toEqual([
      { name: 'Розетка', level: '0,3 м', quantity: '2' },
      { name: 'Магистраль · уровень трассы', level: 'за потолком', quantity: '1' },
    ]);
    expect(sheet.tables[0].headers).toContain('ΔU, %');
  });

  it('reports an unavailable system calculation instead of making an empty sheet', () => {
    const project = createProjectFromTemplate('blank');

    expect(() => createPrintSheetData(project.name, project.floors[0], 'water', {
      electrical: null,
      water: null,
      ventilation: null,
    })).toThrow(/Расчёт ВК недоступен/);
  });
});
