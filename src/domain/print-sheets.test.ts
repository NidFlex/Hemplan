import { describe, expect, it } from 'vitest';
import { calculateElectrical } from './electrical';
import { createProjectFromTemplate } from './project-templates';
import { createPrintSheetData, printablePlanSystems } from './print-sheets';
import { calculateVentilation } from './ventilation';
import { calculateWater } from './water';

describe('printable engineering sheets', () => {
  it('includes drainage nodes on water plans and strips unrelated systems', () => {
    expect(printablePlanSystems('water')).toEqual(['water', 'drain']);
    expect(printablePlanSystems('lighting')).toEqual(['lighting']);
    expect(printablePlanSystems('elec')).toEqual(['elec', 'electrical', 'lighting', 'sockets']);
  });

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
    expect(sheet.tables.find(table => table.title === 'Расчёт групп и линий')?.headers).toContain('ΔU, %');
    expect(sheet.tables[0].title).toBe('Экспликация помещений');
    expect(sheet.notes.length).toBeGreaterThan(3);
  });

  it('builds separate lighting and sockets sheets with notes and groups', () => {
    const project = createProjectFromTemplate('blank');
    const floor = {
      ...project.floors[0],
      nodes: [
        { id: 'sw', kind: 'switch', x: 1, y: 1, h: 0.9, count: 1, circuitId: null, feedId: null, note: '', label: 'Выключатель', floorId: 'floor-1', controls: ['lt'] },
        { id: 'lt', kind: 'light', x: 2, y: 2, h: 2.65, count: 1, circuitId: null, feedId: null, note: '', label: 'Светильник', floorId: 'floor-1' },
        { id: 'out', kind: 'outlet', x: 3, y: 1, h: 0.3, count: 2, circuitId: null, feedId: null, note: '', label: 'Розетки', floorId: 'floor-1' },
      ],
    };
    const calculations = { electrical: null, water: null, ventilation: null };
    const lighting = createPrintSheetData(project.name, floor, 'lighting', calculations);
    expect(lighting.title).toContain('Освещение');
    expect(lighting.tables.some(table => table.title.includes('Группы освещения'))).toBe(true);
    expect(lighting.notes.some(note => note.includes('h=900'))).toBe(true);
    expect(lighting.heights.map(row => row.name)).toEqual(['Выключатель', 'Светильник']);

    const sockets = createPrintSheetData(project.name, floor, 'sockets', calculations);
    expect(sockets.title).toContain('Розетки');
    expect(sockets.tables.some(table => table.title.includes('Рамки'))).toBe(true);
    expect(sockets.tables.filter(table => table.title.includes('Рамки'))).toHaveLength(1);
    expect(sockets.notes.some(note => note.includes('h=300'))).toBe(true);
    expect(sockets.heights.map(row => row.name)).toEqual(['Розетки']);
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
