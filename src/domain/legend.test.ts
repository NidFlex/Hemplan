import { describe, expect, it } from 'vitest';
import { printSheetLegend, systemLegend } from './legend';

describe('system legend shared by plan, help and print sheets', () => {
  it('exports per-system legend entries with the plan colors', () => {
    const elec = printSheetLegend('elec');
    expect(elec.map(entry => entry.label)).toContain('Слаботочка');
    expect(elec.find(entry => entry.label === 'Слаботочка')?.color).toBe('#20e3d6');
    expect(elec.map(entry => entry.label)).not.toContain('Вода ХВ/ГВ');
    expect(elec.some(entry => entry.label === 'Магистрали ЭМ (пучки)')).toBe(true);
    expect(elec.map(entry => entry.label)).toContain('Электрощит');
    expect(elec.map(entry => entry.label)).toContain('Распределительные коробки');

    const water = printSheetLegend('water');
    expect(water.map(entry => entry.label)).toContain('Канализация');
    expect(water.map(entry => entry.label)).not.toContain('Освещение');

    const vent = printSheetLegend('vent');
    expect(vent.map(entry => entry.label)).toContain('Вентиляция');
    expect(vent.map(entry => entry.label)).not.toContain('Розетки 220 В');
  });

  it('keeps every sheet color identical to the on-plan legend and marks conflicts', () => {
    for (const system of ['elec', 'water', 'vent'] as const) {
      const rows = printSheetLegend(system);
      expect(rows[0].label).toBe(system === 'elec' ? 'Стены и проёмы' : 'Стены, проёмы, мебель');
      expect(rows[rows.length - 1].label).toBe('Конфликт / нет питания');
      for (const row of rows.slice(1, -1)) {
        if (row.label === 'Электрощит' || row.label === 'Распределительные коробки') continue;
        if (row.label.startsWith('Магистрали')) {
          expect(row.color).toBe(systemLegend.find(entry => entry.label === 'Магистрали')?.color);
        } else {
          expect(systemLegend.some(entry => entry.color === row.color && entry.label === row.label)).toBe(true);
        }
      }
    }
  });
});