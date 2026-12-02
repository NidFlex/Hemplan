import { describe, expect, it } from 'vitest';
import { calculateElectrical } from './electrical';
import { buildRooms } from './geometry';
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
    const rooms = buildRooms(floor).rooms;
    expect(rooms).toHaveLength(4);
    expect(rooms.find(room => room.name === 'Санузел')?.area).toBeCloseTo(6.44, 0);
    expect(rooms.find(room => room.name === 'Коридор')?.area).toBeCloseTo(6.96, 0);
    expect(rooms.find(room => room.name === 'Кухня-гостиная')?.area).toBeCloseTo(27.01, 0);
    expect(rooms.find(room => room.name === 'Спальня')?.area).toBeCloseTo(19.09, 0);
    const bathroom = rooms.find(room => room.name === 'Санузел')!;
    expect(bathroom.bbox.y).toBeCloseTo(1.6, 0);
    expect(bathroom.bbox.y + bathroom.bbox.h).toBeCloseTo(4.3, 0);
  });

  it('places furniture flush to walls without clashes and with clear door swings', () => {
    const project = createStarterProject();
    const floor = project.floors[0];
    expect(findClashes(floor)).toEqual([]);
    const findings = checkPassages(floor);
    expect(findings.filter(finding => finding.severity === 'fail')).toEqual([]);
    const wardrobe = floor.items.find(item => item.id === 'f1-wardrobe-bed')!;
    expect(wardrobe).toMatchObject({ x: 1, y: 6.72, w: 0.6, h: 2.5, z1: 2.4 });
    const table = floor.items.find(item => item.id === 'f1-dining')!;
    expect(table).toMatchObject({ x: 4.05, y: 1.75, w: 1, h: 1.6 });
    const sofa = floor.items.find(item => item.id === 'f1-sofa')!;
    expect(sofa).toMatchObject({ x: 5.75, y: 2.95, w: 2, h: 0.9 });
    expect(sofa.poly).toBeUndefined();
    expect(floor.items.filter(item => item.kind === 'washer' || item.kind === 'dryer')).toHaveLength(2);
    expect(floor.items.find(item => item.id === 'f1-tub')).toMatchObject({ w: 1.4, h: 0.75, rot: 35 });
    const kitchen = floor.items.find(item => item.id === 'f1-kitchen-run')!;
    expect(kitchen.poly).toHaveLength(7);
    expect(floor.items.filter(item => item.hostId === kitchen.id).map(item => item.kind))
      .toEqual(expect.arrayContaining(['sink', 'dw', 'oven', 'cooktop', 'mw']));
    expect(floor.items.find(item => item.id === 'f1-fridge')?.x).toBeLessThan(kitchen.x);
  });

  it('places the reference lighting and electrical point counts with valid switch groups', () => {
    const floor = createStarterProject().floors[0];
    const spots = floor.nodes.filter(node => node.kind === 'spot');
    const lights = floor.nodes.filter(node => node.kind === 'light');
    const switches = floor.nodes.filter(node => node.kind === 'switch' || node.kind === 'pass');
    const controlledLights = new Set(switches.flatMap(node => node.controls ?? []));

    expect(spots).toHaveLength(28);
    expect(lights.filter(node => node.label.includes('IP44'))).toHaveLength(4);
    expect(lights.filter(node => node.label.includes('Подвес')).length).toBe(2);
    expect(lights.filter(node => node.label.includes('Люстра'))).toHaveLength(1);
    expect(floor.nodes.filter(node => node.kind === 'outlet' && !node.label.includes('IP44'))).toHaveLength(32);
    expect(floor.nodes.filter(node => node.kind === 'outlet' && node.label.includes('IP44'))).toHaveLength(5);
    expect(floor.nodes.filter(node => node.kind === 'rj45')).toHaveLength(3);
    expect(floor.nodes.filter(node => node.kind === 'usb')).toHaveLength(2);
    expect(switches).toHaveLength(14);
    expect([...spots, ...lights].every(node => controlledLights.has(node.id))).toBe(true);
    expect(switches.flatMap(node => node.controls ?? []).every(id => floor.nodes.some(node => node.id === id))).toBe(true);
  });
});