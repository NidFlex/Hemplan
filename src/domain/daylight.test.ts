import { describe, expect, it } from 'vitest';
import { daylightReport } from './daylight';
import type { Opening, Wall } from './types';

const walls: Wall[] = [
  { id: 'north', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'east', a: { x: 4, y: 0 }, b: { x: 4, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'south', a: { x: 4, y: 4 }, b: { x: 0, y: 4 }, thickness: 0.12, kind: 'ext', height: 2.7 },
  { id: 'west', a: { x: 0, y: 4 }, b: { x: 0, y: 0 }, thickness: 0.12, kind: 'ext', height: 2.7 },
];

function window(wallId: string): Opening {
  return { id: `win-${wallId}`, wallId, type: 'window', offset: 1, width: 1.5, height: 1.4, sill: 0.9 };
}

describe('daylight report', () => {
  it('counts glass per room and rates coverage honestly', () => {
    const report = daylightReport({ walls, openings: [window('north')], roomNames: {} });

    expect(report.rooms.length).toBeGreaterThanOrEqual(1);
    expect(report.floorGlassArea).toBeCloseTo(2.1, 2);
    const withGlass = report.rooms.find(room => room.glassArea > 0);
    expect(withGlass).toBeDefined();
    expect(withGlass!.rating).not.toBe('none');
    expect(report.coveredShare).toBeGreaterThan(0);
    expect(report.floorRatio).toBeCloseTo(2.1 / report.floorArea, 3);
  });

  it('rates rooms without glazing as none', () => {
    const report = daylightReport({ walls, openings: [], roomNames: {} });
    expect(report.rooms.every(room => room.rating === 'none')).toBe(true);
    expect(report.floorGlassArea).toBe(0);
    expect(report.coveredShare).toBe(0);
  });

  it('ignores doors as glazing', () => {
    const door: Opening = { id: 'door-1', wallId: 'west', type: 'door', offset: 1, width: 0.9, height: 2.05, sill: 0 };
    const report = daylightReport({ walls, openings: [door], roomNames: {} });
    expect(report.floorGlassArea).toBe(0);
  });
});