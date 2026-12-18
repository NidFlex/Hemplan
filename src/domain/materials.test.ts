import { describe, expect, it } from 'vitest';
import type { Floor, Opening, Wall } from './types';
import {
  assignFinishMaterial,
  findFinishMaterial,
  finishMaterials,
  planFinishes,
  readFinishAssignments,
  wallSurfaceArea,
  FINISH_PRICE_AS_OF,
} from './materials';

function wall(id: string, a: { x: number; y: number }, b: { x: number; y: number }, height = 2.7): Wall {
  return { id, a, b, thickness: 0.12, kind: 'ext', height };
}

function opening(wallId: string, width: number, height: number): Opening {
  return { id: `open-${wallId}`, wallId, type: 'window', offset: 0.2, width, height, sill: 0.9 };
}

function floorOf(walls: Wall[], openings: Opening[] = []): Floor {
  return {
    id: 'floor-test', name: 'Тест', level: 0, elevation: 0,
    walls, openings, items: [], nodes: [], links: [],
    waterNodes: [], ventNodes: [], shafts: [], trunks: [],
    riser: { x: 0.5, y: 3.7 }, collector: { x: 0.9, y: 3.3, h: 0.6 },
    roomNames: {},
  };
}

describe('каталог материалов', () => {
  it('содержит плитку, краску, ламинат и запас по нормам', () => {
    const ids = finishMaterials.map(material => material.id);
    expect(ids).toContain('tile-600');
    expect(ids).toContain('paint-wall');
    expect(ids).toContain('laminate-32');
    for (const material of finishMaterials) {
      expect(material.pricePerUnit).toBeGreaterThan(0);
      expect(material.wastage).toBeGreaterThanOrEqual(0);
      expect(material.wastage).toBeLessThan(0.5);
      expect(material.priceAsOf).toBe(FINISH_PRICE_AS_OF);
    }
  });

  it('поиск материала по id', () => {
    expect(findFinishMaterial('tile-600')?.name).toContain('Плитка');
    expect(findFinishMaterial('nope')).toBeUndefined();
  });
});

describe('площади поверхностей', () => {
  it('стена: длина × высота минус проём', () => {
    const wallSpec = wall('w1', { x: 0, y: 0 }, { x: 4, y: 0 }, 2.7);
    const withWindow = [opening('w1', 1.5, 1.4)];
    // 4×2.7 = 10.8 м²; проём 1.5×1.4 = 2.1 м² → 8.7 м²
    expect(wallSurfaceArea(wallSpec)).toBeCloseTo(10.8, 5);
    expect(wallSurfaceArea(wallSpec, withWindow)).toBeCloseTo(8.7, 5);
  });

  it('площадь не уходит в минус при большом проёме', () => {
    const wallSpec = wall('w1', { x: 0, y: 0 }, { x: 2, y: 0 }, 2.5);
    expect(wallSurfaceArea(wallSpec, [opening('w1', 5, 5)])).toBe(0);
  });

  it('пол: сумма площадей комнат из контуров', () => {
    // Замкнутый прямоугольник 5×4 м = 20 м².
    const rect = [
      wall('w1', { x: 0, y: 0 }, { x: 5, y: 0 }),
      wall('w2', { x: 5, y: 0 }, { x: 5, y: 4 }),
      wall('w3', { x: 5, y: 4 }, { x: 0, y: 4 }),
      wall('w4', { x: 0, y: 4 }, { x: 0, y: 0 }),
    ];
    const plan = planFinishes(floorOf(rect));
    // buildRooms — сеточная оценка; допускаем погрешность сетки ±10%.
    expect(plan.floorArea).toBeGreaterThan(16);
    expect(plan.floorArea).toBeLessThan(24);
  });
});

describe('смета отделки по нормам', () => {
  it('по умолчанию: стены — краска, пол — ламинат, с запасом', () => {
    const rect = [
      wall('w1', { x: 0, y: 0 }, { x: 4, y: 0 }, 2.7),
      wall('w2', { x: 4, y: 0 }, { x: 4, y: 3 }, 2.7),
      wall('w3', { x: 4, y: 3 }, { x: 0, y: 3 }, 2.7),
      wall('w4', { x: 0, y: 3 }, { x: 0, y: 0 }, 2.7),
    ];
    const plan = planFinishes(floorOf(rect));
    const paint = plan.rows.find(row => row.surface === 'wall');
    const laminate = plan.rows.find(row => row.surface === 'floor');
    expect(paint?.material.id).toBe('paint-wall');
    expect(laminate?.material.id).toBe('laminate-32');
    // Периметр (4+3)×2 = 14 м × 2.7 = 37.8 м²; краска +5% → 39.69 ≈ 39.7
    expect(paint?.quantity).toBeCloseTo(39.7, 1);
    // Ламинат +8%: quantity ≥ area
    expect(laminate!.quantity).toBeGreaterThanOrEqual(laminate!.area);
    // Итог = сумма строк
    expect(plan.total).toBeCloseTo(paint!.cost + laminate!.cost, 2);
  });

  it('переопределение: стены — плитка, цена и запас плитки', () => {
    const rect = [
      wall('w1', { x: 0, y: 0 }, { x: 4, y: 0 }, 2.7),
      wall('w2', { x: 4, y: 0 }, { x: 4, y: 3 }, 2.7),
      wall('w3', { x: 4, y: 3 }, { x: 0, y: 3 }, 2.7),
      wall('w4', { x: 0, y: 3 }, { x: 0, y: 0 }, 2.7),
    ];
    const plan = planFinishes(floorOf(rect), { wall: 'tile-600' });
    const tile = plan.rows.find(row => row.material.id === 'tile-600');
    expect(tile).toBeDefined();
    // 37.8 × 1.1 = 41.58 → 41.6 м² × 1650 ₽
    expect(tile!.quantity).toBeCloseTo(41.6, 1);
    expect(tile!.cost).toBeCloseTo(41.6 * 1650, 2);
  });

  it('пустой этаж — пустой план', () => {
    const plan = planFinishes(floorOf([]));
    expect(plan.rows).toHaveLength(0);
    expect(plan.total).toBe(0);
  });

  it('неизвестный id материала → фолбэк на дефолт', () => {
    const rect = [wall('w1', { x: 0, y: 0 }, { x: 2, y: 0 }, 2.7)];
    const plan = planFinishes(floorOf(rect), { wall: 'nope' });
    expect(plan.rows[0].material.id).toBe('paint-wall');
  });
});

describe('выбор материалов (Floor.extra.finishAssignments)', () => {
  it('без выбора → undefined (будут применены дефолты)', () => {
    const assignments = readFinishAssignments(floorOf([]));
    expect(assignments.wall).toBeUndefined();
    expect(assignments.floor).toBeUndefined();
  });

  it('валидные id читаются, невалидные отбрасываются', () => {
    const withChoice: Floor = {
      ...floorOf([]),
      extra: { finishAssignments: { wall: 'tile-600', floor: 'nope' } },
    };
    const assignments = readFinishAssignments(withChoice);
    expect(assignments.wall).toBe('tile-600');
    expect(assignments.floor).toBeUndefined();
  });

  it('выбор уходит в план отделки', () => {
    const rect = [
      wall('w1', { x: 0, y: 0 }, { x: 4, y: 0 }, 2.7),
      wall('w2', { x: 4, y: 0 }, { x: 4, y: 3 }, 2.7),
      wall('w3', { x: 4, y: 3 }, { x: 0, y: 3 }, 2.7),
      wall('w4', { x: 0, y: 3 }, { x: 0, y: 0 }, 2.7),
    ];
    const chosen = { ...floorOf(rect), extra: { finishAssignments: { wall: 'tile-600', floor: 'laminate-32' } } };
    const plan = planFinishes(chosen, readFinishAssignments(chosen));
    const tile = plan.rows.find(row => row.surface === 'wall');
    expect(tile?.material.id).toBe('tile-600');
  });

  it('assignFinishMaterial записывает выбор, сохраняя второй и прочие ключи extra', () => {
    const base = { ...floorOf([]), extra: { note: 'demo' } };
    const chosen = assignFinishMaterial(base, 'wall', 'tile-600');
    expect(readFinishAssignments(chosen).wall).toBe('tile-600');
    expect(chosen.extra?.note).toBe('demo');
    const both = assignFinishMaterial(chosen, 'floor', 'laminate-32');
    const assignments = readFinishAssignments(both);
    expect(assignments.wall).toBe('tile-600');
    expect(assignments.floor).toBe('laminate-32');
    expect(both.extra?.note).toBe('demo');
  });

  it('невалидный materialId не записывается', () => {
    const unchanged = assignFinishMaterial(floorOf([]), 'wall', 'nope');
    expect(readFinishAssignments(unchanged).wall).toBeUndefined();
  });
});