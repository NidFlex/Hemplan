import { buildRooms } from './geometry';
import type { Floor, Opening, Wall } from './types';

// Каталог отделочных материалов (Финал A из hemplan-catalog-integration.md).
// Цены — сид (источник: розничные ориентиры РФ, дата 15.12.2026), версионируются
// полем priceAsOf; live-интеграция Hoff/Лемана нереалистична (гео-блок, нет API),
// поэтому каталог собственный и обновляется офлайн-импортом.
// Расход считается по нормам: площадь × (1 + запас на резку/подгонку),
// запас — отраслевая норма (СП/сметные нормативы, округлено).

export type FinishMaterialKind = 'tile' | 'paint' | 'wallpaper' | 'laminate' | 'putty' | 'grout' | 'other';
export type FinishSurface = 'wall' | 'floor';
export type FinishUnit = 'm2' | 'm' | 'pcs' | 'pack';

export type FinishMaterial = {
  id: string;
  name: string;
  kind: FinishMaterialKind;
  unit: FinishUnit;
  pricePerUnit: number; // ₽ за единицу
  priceAsOf: string;    // ISO-дата цены (версионирование)
  wastage: number;      // доля запаса, 0.1 = 10%
  color: string;        // свотч для отображения на плане
  brand?: string;
  article?: string;
  surfaces: FinishSurface[]; // на какие поверхности можно назначать
};

export const FINISH_PRICE_AS_OF = '2026-12-15';

export const finishMaterials: FinishMaterial[] = [
  {
    id: 'tile-600', name: 'Плитка керамическая 60×60', kind: 'tile', unit: 'm2',
    pricePerUnit: 1650, priceAsOf: FINISH_PRICE_AS_OF, wastage: 0.1,
    color: '#d8d4cf', brand: 'сид (Hoff/Лемана ПРО)', article: 'PL-600',
    surfaces: ['wall', 'floor'],
  },
  {
    id: 'paint-wall', name: 'Краска интерьерная (моющаяся)', kind: 'paint', unit: 'm2',
    pricePerUnit: 520, priceAsOf: FINISH_PRICE_AS_OF, wastage: 0.05,
    color: '#e8e6e1', surfaces: ['wall'],
  },
  {
    id: 'wallpaper', name: 'Обои флизелиновые под покраску', kind: 'wallpaper', unit: 'm2',
    pricePerUnit: 780, priceAsOf: FINISH_PRICE_AS_OF, wastage: 0.1,
    color: '#cfd8dc', surfaces: ['wall'],
  },
  {
    id: 'laminate-32', name: 'Ламинат 32/33 класс, 12 мм', kind: 'laminate', unit: 'm2',
    pricePerUnit: 1250, priceAsOf: FINISH_PRICE_AS_OF, wastage: 0.08,
    color: '#b98a5a', surfaces: ['floor'],
  },
  {
    id: 'putty', name: 'Шпаклёвка финишная', kind: 'putty', unit: 'm2',
    pricePerUnit: 210, priceAsOf: FINISH_PRICE_AS_OF, wastage: 0.05,
    color: '#f2f0ec', surfaces: ['wall'],
  },
  {
    id: 'grout', name: 'Затирка для плитки', kind: 'grout', unit: 'm2',
    pricePerUnit: 95, priceAsOf: FINISH_PRICE_AS_OF, wastage: 0.05,
    color: '#ffffff', surfaces: ['wall', 'floor'],
  },
];

export function findFinishMaterial(id: string): FinishMaterial | undefined {
  return finishMaterials.find(material => material.id === id);
}

// Площадь стены: длина × высота − проёмы на этой стене (окна/двери).
// Для криволинейных стен (arcMid) используется хорда — консервативная оценка, точная
// длина дуги добавится в фазе импорта геометрии.
export function wallSurfaceArea(wall: Wall, openings: Opening[] = []): number {
  const length = Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y);
  const gross = Math.max(0, length * wall.height);
  const cut = openings
    .filter(opening => opening.wallId === wall.id)
    .reduce((sum, opening) => sum + Math.max(0, opening.width * opening.height), 0);
  return Math.max(0, gross - cut);
}

// Площадь пола: сумма площадей комнат из построения контуров (buildRooms).
export function floorSurfaceArea(floor: Floor): number {
  const { rooms } = buildRooms(floor);
  return rooms.reduce((sum, room) => sum + room.area, 0);
}

export type FinishAssignments = {
  wall?: string;  // id материала для стен
  floor?: string; // id материала для пола
};

// Выбор пользователя хранится в Floor.extra.finishAssignments (extra — свободный
// record в схеме, миграция не нужна). Невалидные id отбрасываются → дефолты фазы A.
export function readFinishAssignments(floor: Floor): FinishAssignments {
  const raw = (floor.extra as { finishAssignments?: FinishAssignments } | undefined)?.finishAssignments;
  return {
    wall: raw?.wall && findFinishMaterial(raw.wall) ? raw.wall : undefined,
    floor: raw?.floor && findFinishMaterial(raw.floor) ? raw.floor : undefined,
  };
}

// Запись выбора: чистая функция для updateFloor (сохраняет прочие ключи Floor.extra
// и второй выбор; невалидный materialId не записывается).
export function assignFinishMaterial(floor: Floor, surface: FinishSurface, materialId: string): Floor {
  if (!findFinishMaterial(materialId)) return floor;
  return {
    ...floor,
    extra: {
      ...floor.extra,
      finishAssignments: { ...readFinishAssignments(floor), [surface]: materialId },
    },
  };
}

export type FinishPlanRow = {
  material: FinishMaterial;
  surface: FinishSurface;
  area: number;        // чистая площадь по геометрии, м²
  quantity: number;    // с запасом (норма расхода), м²
  cost: number;        // quantity × pricePerUnit, ₽
  note: string;
};

export type FinishPlan = {
  rows: FinishPlanRow[];
  total: number;
  wallArea: number;
  floorArea: number;
};

// Расчёт отделки по нормам. По умолчанию: стены — краска, пол — ламинат.
// Переопределение — id материала из каталога; UI выбора хранит его в Floor.extra.
export function planFinishes(floor: Floor, assignments: FinishAssignments = {}): FinishPlan {
  const wallMaterial = findFinishMaterial(assignments.wall ?? 'paint-wall') ?? findFinishMaterial('paint-wall')!;
  const floorMaterial = findFinishMaterial(assignments.floor ?? 'laminate-32') ?? findFinishMaterial('laminate-32')!;

  const wallArea = floor.walls.reduce(
    (sum, wall) => sum + wallSurfaceArea(wall, floor.openings), 0,
  );
  const floorArea = floorSurfaceArea(floor);

  const rows: FinishPlanRow[] = [];
  if (wallArea > 0) {
    rows.push({
      material: wallMaterial,
      surface: 'wall',
      area: round1(wallArea),
      quantity: round1(wallArea * (1 + wallMaterial.wastage)),
      cost: round1(wallArea * (1 + wallMaterial.wastage)) * wallMaterial.pricePerUnit,
      note: `Запас ${Math.round(wallMaterial.wastage * 100)}% · цена на ${wallMaterial.priceAsOf}`,
    });
  }
  if (floorArea > 0) {
    rows.push({
      material: floorMaterial,
      surface: 'floor',
      area: round1(floorArea),
      quantity: round1(floorArea * (1 + floorMaterial.wastage)),
      cost: round1(floorArea * (1 + floorMaterial.wastage)) * floorMaterial.pricePerUnit,
      note: `Запас ${Math.round(floorMaterial.wastage * 100)}% · цена на ${floorMaterial.priceAsOf}`,
    });
  }

  return {
    rows,
    total: rows.reduce((sum, row) => sum + row.cost, 0),
    wallArea: round1(wallArea),
    floorArea: round1(floorArea),
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}