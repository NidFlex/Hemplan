import { describe, expect, it } from 'vitest';
import { buildSpecification, calculateProjectEstimate, specificationToCsv } from './commercial';
import { calculateElectrical } from './electrical';
import { createStarterProject } from './seed';
import { calculateVentilation } from './ventilation';
import { calculateWater } from './water';

function reports() {
  const project = createStarterProject();
  const floor = project.floors[0];
  return {
    project,
    floor,
    electrical: calculateElectrical(floor, project.circuits, project.settings),
    water: calculateWater(floor, project.settings),
    ventilation: calculateVentilation(floor, project.settings),
  };
}

describe('v43 commercial schedules', () => {
  it('builds a numbered specification from board devices, cable, points, fixtures, and duct sizes', () => {
    const { project, floor, electrical, water, ventilation } = reports();
    const rows = buildSpecification(floor, project.settings, electrical, water, ventilation);
    const byDesignation = (designation: string) => rows.filter(row => row.designation === designation);

    expect(rows[0]).toMatchObject({ position: 1, designation: 'ЩК1', article: electrical.enclosure.article });
    expect(rows.some(row => row.designation === 'QF1' && row.name.includes('S201'))).toBe(true);
    expect(byDesignation('XS')[0].quantity).toBe(
      floor.nodes.filter(node => ['outlet', 'outlet_hi', 'outlet380', 'usb', 'smart'].includes(node.kind))
        .reduce((sum, node) => sum + (node.count || 1), 0),
    );
    expect(byDesignation('WP')[0].quantity).toBe(Math.ceil(water.coldLength + water.hotLength));
    expect(rows.filter(row => row.designation === 'VD').length).toBeGreaterThan(0);
    expect(rows.map(row => row.position)).toEqual(rows.map((_, index) => index + 1));
  });

  it('calculates materials, installation, overhead, profit, and VAT from the project metrics', () => {
    const { project, floor, electrical, water, ventilation } = reports();
    const estimate = calculateProjectEstimate(floor, project.settings, electrical, water, ventilation);
    const expectedInstallation = floor.nodes.length * 350 +
      floor.waterNodes.length * 450 +
      floor.ventNodes.length * 300 +
      Object.values(electrical.cableLengths).reduce((sum, length) => sum + length, 0) * 80 +
      floor.items.length * 120;
    const preTax = estimate.materialTotal + expectedInstallation + expectedInstallation * 0.12;

    expect(estimate.installation).toBeCloseTo(expectedInstallation);
    expect(estimate.overhead).toBeCloseTo(expectedInstallation * 0.12);
    expect(estimate.profit).toBeCloseTo(preTax * 0.1);
    expect(estimate.vat).toBeCloseTo((preTax + preTax * 0.1) * 0.2);
    expect(estimate.total).toBeCloseTo(estimate.materialTotal + estimate.installation + estimate.overhead + estimate.profit + estimate.vat);
    expect(() => calculateProjectEstimate(floor, { overhead: 1.2 }, electrical, water, ventilation)).toThrow(RangeError);
  });

  it('exports semicolon CSV with UTF-8 BOM and escaped quotes and separators', () => {
    const csv = specificationToCsv([{
      position: 1, designation: 'QF1', name: 'Автомат "C16"; тест',
      brand: 'ABB', article: 'A;1', quantity: 2, unit: 'шт', note: 'Хар-ка C',
    }]);

    expect(csv.startsWith('\uFEFFПоз;Обозначение;Наименование')).toBe(true);
    expect(csv).toContain('"Автомат ""C16""; тест"');
    expect(csv).toContain('"A;1"');
    expect(csv.endsWith('\r\n')).toBe(true);
  });
});
