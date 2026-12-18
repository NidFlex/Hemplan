import { resolveItemMove, snapNodeToWall, type PlacementOptions } from './placement';
import { clampOpeningOffset, projectPointToWall, wallFrame } from './geometry';
import type { Circuit, Floor, Opening, Pt } from './types';

export type CatalogCategory = 'kitchen' | 'furniture' | 'bathroom' | 'openings' | 'technology' | 'electrical' | 'water' | 'ventilation' | 'my';

type CatalogItem = {
  id: string;
  category: CatalogCategory;
  label: string;
  kind: 'item';
  itemKind: string;
  width: number;
  depth: number;
  height: number;
  elevation: number;
  watt: number;
  color?: string;
  module?: Record<string, unknown>;
  poly?: Pt[];
  back?: number;
  libraryId?: string;
};

type CatalogElectrical = {
  id: string;
  category: 'electrical';
  label: string;
  kind: 'electrical';
  nodeKind: string;
  height: number;
  circuitKind: string | null;
};

type CatalogWater = {
  id: string;
  category: 'water';
  label: string;
  kind: 'water';
  nodeType: string;
  height: number;
  cold: boolean;
  hot: boolean;
  flow: number;
  drainDiameter: number;
};

type CatalogVentilation = {
  id: string;
  category: 'ventilation';
  label: string;
  kind: 'ventilation';
  nodeType: string;
  height: number;
  flow: number;
  diameter: number;
} | {
  id: string;
  category: 'ventilation';
  label: string;
  kind: 'shaft';
  area: number;
};

type CatalogOpening = {
  id: string;
  category: 'openings';
  label: string;
  kind: 'opening';
  openingType: Opening['type'];
  width: number;
  height: number;
  sill: number;
};

export type CatalogEntry = CatalogItem | CatalogElectrical | CatalogWater | CatalogVentilation | CatalogOpening;
export type CatalogSelection = { kind: 'item' | 'node' | 'water' | 'vent' | 'shaft' | 'opening'; id: string };

export const catalogCategories: Array<{ id: CatalogCategory; name: string }> = [
  { id: 'kitchen', name: 'Кухня' },
  { id: 'furniture', name: 'Мебель' },
  { id: 'bathroom', name: 'Санузел' },
  { id: 'openings', name: 'Двери и окна' },
  { id: 'technology', name: 'Техника' },
  { id: 'electrical', name: 'Электрика' },
  { id: 'water', name: 'Вода' },
  { id: 'ventilation', name: 'Вентиляция' },
  { id: 'my', name: 'Мои объекты' },
];

const item = (
  id: string, category: CatalogCategory, label: string, itemKind: string,
  width: number, depth: number, height: number, watt = 0,
): CatalogItem => ({ id, category, label, kind: 'item', itemKind, width, depth, height, elevation: 0, watt });

const electrical = (
  id: string, label: string, nodeKind: string, height: number, circuitKind: string | null,
): CatalogElectrical => ({ id, category: 'electrical', label, kind: 'electrical', nodeKind, height, circuitKind });

const water = (
  id: string, label: string, nodeType: string, height: number,
  cold: boolean, hot: boolean, flow: number, drainDiameter: number,
): CatalogWater => ({ id, category: 'water', label, kind: 'water', nodeType, height, cold, hot, flow, drainDiameter });

const vent = (
  id: string, label: string, nodeType: string, height: number, flow: number, diameter: number,
): CatalogVentilation => ({ id, category: 'ventilation', label, kind: 'ventilation', nodeType, height, flow, diameter });

const opening = (
  id: string, label: string, openingType: Opening['type'], width: number, height: number, sill = 0,
): CatalogOpening => ({ id, category: 'openings', label, kind: 'opening', openingType, width, height, sill });

export const catalogEntries: CatalogEntry[] = [
  item('fridge', 'kitchen', 'Холодильник', 'fridge', 0.68, 0.66, 1.9, 150),
  item('cooktop', 'kitchen', 'Варочная панель', 'cooktop', 0.6, 0.52, 0.95, 3500),
  item('oven', 'kitchen', 'Духовой шкаф', 'oven', 0.6, 0.6, 1.2, 3000),
  item('hood', 'kitchen', 'Вытяжка', 'hood', 0.6, 0.5, 2.05, 200),
  item('microwave', 'kitchen', 'СВЧ', 'mw', 0.44, 0.35, 0.35, 1200),
  item('sink', 'kitchen', 'Мойка', 'sink', 0.6, 0.45, 1, 0),
  item('dishwasher', 'kitchen', 'Посудомоечная машина', 'dw', 0.6, 0.6, 0.86, 1800),
  item('coffee', 'kitchen', 'Кофемашина', 'coffee', 0.3, 0.42, 0.4, 1300),
  item('stool', 'kitchen', 'Табурет', 'stool', 0.38, 0.38, 0.75),
  item('bed', 'furniture', 'Кровать', 'bed', 1.7, 2.1, 0.55),
  item('sofa', 'furniture', 'Диван', 'sofa', 2, 0.9, 0.85),
  item('desk', 'furniture', 'Стол', 'desk', 1.4, 0.7, 0.75),
  item('chair', 'furniture', 'Кресло', 'chair', 0.52, 0.55, 0.95),
  item('wardrobe', 'furniture', 'Шкаф', 'wardrobe', 0.8, 0.6, 2.3),
  item('nightstand', 'furniture', 'Тумба', 'night', 0.45, 0.4, 0.5),
  item('console', 'furniture', 'Тумба ТВ', 'console', 1.8, 0.4, 0.5),
  item('rug', 'furniture', 'Ковёр', 'rug', 1.6, 2.3, 0.02),
  item('plant', 'furniture', 'Растение', 'plant', 0.4, 0.4, 1.2),
  item('lamp', 'furniture', 'Торшер', 'lamp', 0.28, 0.28, 1.6, 60),
  item('tub', 'bathroom', 'Ванна', 'tub', 1.6, 0.75, 0.6),
  item('shower', 'bathroom', 'Душевая', 'shower', 0.9, 0.9, 2.1),
  item('wc', 'bathroom', 'Унитаз', 'wc', 0.4, 0.65, 0.8),
  item('basin', 'bathroom', 'Раковина', 'basin', 0.48, 0.5, 0.95),
  item('bidet', 'bathroom', 'Биде', 'bidet', 0.4, 0.6, 0.4),
  item('washer', 'bathroom', 'Стиральная машина', 'washer', 0.6, 0.6, 0.85, 2000),
  item('dryer', 'bathroom', 'Сушильная машина', 'dryer', 0.6, 0.6, 0.85, 2500),
  item('boiler', 'bathroom', 'Бойлер', 'boiler', 0.5, 0.45, 1.5, 2000),
  item('towel-rail', 'bathroom', 'Полотенцесушитель', 'towel', 0.5, 0.12, 1.8),
  item('tv', 'technology', 'Телевизор', 'tvset', 1.25, 0.08, 1.4, 150),
  item('screen', 'technology', 'Экран', 'screen', 2.2, 0.05, 1.95, 120),
  item('projector', 'technology', 'Проектор', 'ust', 0.3, 0.3, 0.66, 300),
  item('soundbar', 'technology', 'Саундбар', 'soundbar', 1, 0.1, 0.72, 120),
  item('speaker', 'technology', 'Колонка', 'alice', 0.15, 0.15, 0.22, 20),
  item('router', 'technology', 'Роутер', 'router', 0.2, 0.2, 1.2, 15),
  item('robot-vacuum', 'technology', 'Робот-пылесос', 'robot', 0.35, 0.35, 0.1, 60),
  item('air-conditioner', 'technology', 'Кондиционер', 'ac', 0.85, 0.22, 2.35, 900),
  item('charger', 'technology', 'Зарядка', 'charger', 0.2, 0.15, 0.12, 120),
  electrical('panel', 'Щиток', 'panel', 1.5, null),
  electrical('junction-box', 'Распределительная коробка', 'jbox', 2.45, 'out'),
  electrical('outlet', 'Розетка 220 В', 'outlet', 0.3, 'out'),
  electrical('outlet-380', 'Розетка 380 В', 'outlet380', 0.4, 'power'),
  electrical('usb', 'USB 5 В', 'usb', 0.95, 'out'),
  electrical('smart-outlet', 'Умная розетка', 'smart', 0.3, 'out'),
  electrical('switch', 'Выключатель', 'switch', 0.9, 'light'),
  electrical('pass-switch', 'Проходной выключатель', 'pass', 0.9, 'light'),
  electrical('light', 'Светильник', 'light', 2.6, 'light'),
  electrical('spot', 'Спот', 'spot', 2.6, 'light'),
  electrical('led', 'LED-лента', 'led', 2.4, 'light'),
  electrical('sensor', 'Датчик', 'sensor', 2.4, 'light'),
  electrical('rj45', 'Порт Cat6', 'rj45', 0.3, 'net'),
  electrical('tv-antenna', 'ТВ-антенна', 'tv', 1, 'net'),
  electrical('hdmi', 'HDMI', 'hdmi', 0.3, 'net'),
  electrical('power-outlet', 'Силовая линия 380 В', 'power', 0.3, 'power'),
  electrical('ac-outlet', 'Вывод кондиционера', 'ac_out', 2.2, 'power'),
  water('water-point', 'Водорозетка ХВ + ГВ', 'wpoint', 0.55, true, true, 0.12, 0),
  water('cold-water', 'Вывод холодной воды', 'wcold', 0.55, true, false, 0.1, 0),
  water('hot-water', 'Вывод горячей воды', 'whot', 0.55, false, true, 0.1, 0),
  water('drain', 'Слив', 'drain', 0.25, false, false, 0.1, 50),
  vent('fan', 'Вентилятор', 'fan', 2.45, 100, 125),
  vent('grille', 'Решётка', 'grille', 2.5, 0, 100),
  vent('kitchen-hood', 'Кухонная вытяжка', 'hood', 1.6, 450, 150),
  vent('supply-valve', 'Приточный клапан', 'supply', 2.2, 30, 100),
  { id: 'vent-shaft', category: 'ventilation', label: 'Вентиляционная шахта', kind: 'shaft', area: 0.026 },
  opening('door-80', 'Дверь 80 см', 'door', 0.8, 2.05),
  opening('door-90', 'Дверь 90 см', 'door', 0.9, 2.05),
  opening('door-slide', 'Дверь-купе 120 см', 'slide', 1.2, 2.05),
  opening('proem', 'Проём 100 см', 'proem', 1, 2.1),
  opening('window-120', 'Окно 120 см', 'window', 1.2, 1.4, 0.9),
  opening('window-150', 'Окно 150 см', 'window', 1.5, 1.4, 0.9),
  opening('glass-partition', 'Стеклянная перегородка', 'glass', 1, 2.1),
];

export const defaultDoorEntry: CatalogEntry = catalogEntries.find(entry => entry.id === 'door-90')!;

function nextId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function defaultCircuit(circuits: Circuit[], kind: string) {
  return circuits.find(circuit => circuit.kind === kind)?.id ?? null;
}

export function placeCatalogEntry(
  floor: Floor,
  circuits: Circuit[],
  entry: CatalogEntry,
  point: Pt,
  rotation = 0,
  options: Partial<PlacementOptions> = {},
): { floor: Floor; selection: CatalogSelection | null; error: string | null } {
  if (entry.kind === 'item') {
    const candidate = {
      id: nextId(entry.id),
      kind: entry.itemKind,
      x: point.x - entry.width / 2,
      y: point.y - entry.depth / 2,
      w: entry.width,
      h: entry.depth,
      rot: rotation,
      z0: entry.elevation,
      z1: entry.elevation + entry.height,
      label: entry.label,
      watt: entry.watt,
      color: entry.color,
      module: entry.module,
      poly: entry.poly,
      back: entry.back,
    };
    const placement = resolveItemMove(floor, candidate, { x: candidate.x, y: candidate.y }, options);
    if (!placement.ok) return { floor, selection: null, error: 'Здесь объект пересекается со стеной или другим предметом' };
    const host = placement.surfaceId ? floor.items.find(item => item.id === placement.surfaceId) : undefined;
    const placed = {
      ...candidate,
      x: placement.x,
      y: placement.y,
      rot: placement.rot,
      z0: host?.z1 ?? candidate.z0,
      z1: (host?.z1 ?? candidate.z0) + entry.height,
      hostId: host?.id,
    };
    return {
      floor: { ...floor, items: [...floor.items, placed] },
      selection: { kind: 'item', id: placed.id },
      error: null,
    };
  }

  if (entry.kind === 'opening') {
    // Дверь/окно ставится onto стену: ищем ближайшую стену в пределах допуска,
    // проецируем курсор на её ось и ограничиваем положение концами стены.
    let nearest: { wall: Floor['walls'][number]; offset: number; distance: number } | null = null;
    for (const wall of floor.walls) {
      const projection = projectPointToWall(point, wall);
      if (!nearest || projection.distance < nearest.distance) {
        nearest = { wall, offset: projection.offset, distance: projection.distance };
      }
    }
    if (!nearest || nearest.distance > 0.4) {
      return { floor, selection: null, error: 'Наведите на стену — дверь или окно ставится только в стену' };
    }
    const length = wallFrame(nearest.wall).length;
    const width = Math.min(entry.width, length);
    const draft: Opening = {
      id: nextId(entry.id),
      wallId: nearest.wall.id,
      type: entry.openingType,
      offset: nearest.offset,
      width,
      height: entry.height,
      sill: entry.sill,
      side: 1,
      hinge: 'a',
      label: entry.label,
    };
    const placed = { ...draft, offset: clampOpeningOffset(nearest.wall, draft, nearest.offset) };
    return { floor: { ...floor, openings: [...floor.openings, placed] }, selection: { kind: 'opening', id: placed.id }, error: null };
  }

  if (entry.kind === 'electrical') {
    // Розетки и выключатели ставятся на стену: узел притягивается к её грани,
    // высота установки берётся из каталога (розетка 0.3 м, выключатель 0.9 м)
    const wallPoint = snapNodeToWall(floor.walls, point);
    const node = {
      id: nextId(entry.id),
      kind: entry.nodeKind,
      x: wallPoint?.x ?? point.x,
      y: wallPoint?.y ?? point.y,
      h: entry.height,
      count: 1,
      circuitId: entry.circuitKind ? defaultCircuit(circuits, entry.circuitKind) : null,
      feedId: null,
      note: '',
      label: entry.label,
      floorId: floor.id,
    };
    return { floor: { ...floor, nodes: [...floor.nodes, node] }, selection: { kind: 'node', id: node.id }, error: null };
  }

  if (entry.kind === 'water') {
    const node = {
      id: nextId(entry.id),
      type: entry.nodeType,
      note: entry.label,
      x: point.x,
      y: point.y,
      h: entry.height,
      cold: entry.cold,
      hot: entry.hot,
      flow: entry.flow,
      drainDia: entry.drainDiameter,
    };
    return { floor: { ...floor, waterNodes: [...floor.waterNodes, node] }, selection: { kind: 'water', id: node.id }, error: null };
  }

  if (entry.kind === 'shaft') {
    const shaft = { id: nextId(entry.id), x: point.x, y: point.y, area: entry.area, label: entry.label };
    return { floor: { ...floor, shafts: [...floor.shafts, shaft] }, selection: { kind: 'shaft', id: shaft.id }, error: null };
  }

  const node = {
    id: nextId(entry.id),
    type: entry.nodeType,
    note: entry.label,
    x: point.x,
    y: point.y,
    h: entry.height,
    flow: entry.flow,
    ductDia: entry.diameter,
    shaftId: null,
    checkValve: entry.nodeType !== 'supply',
  };
  return { floor: { ...floor, ventNodes: [...floor.ventNodes, node] }, selection: { kind: 'vent', id: node.id }, error: null };
}

// Ориентировочные цены мебели и техники (Финал A из hemplan-catalog-integration.md).
// Live-интеграция Hoff/Лемана ПРО невозможна (гео-блок, анти-бот, нет публичного API
// и выгружаемых 3D-моделей), поэтому цены — собственный сид с датой актуальности;
// обновление — офлайн-импортом карточек (фаза B).
export type CatalogPrice = { price: number; brand: string; asOf: string };

export const catalogPrices: Record<string, CatalogPrice> = {
  fridge: { price: 62000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  cooktop: { price: 28000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  oven: { price: 34000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  hood: { price: 12000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  microwave: { price: 18000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  sink: { price: 6500, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  dishwasher: { price: 42000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  coffee: { price: 25000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  stool: { price: 3500, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  bed: { price: 38000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  sofa: { price: 45000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  desk: { price: 18000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  chair: { price: 9500, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  wardrobe: { price: 52000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  nightstand: { price: 12000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  console: { price: 14000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  rug: { price: 15000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  plant: { price: 4500, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  lamp: { price: 6800, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  tub: { price: 28000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  shower: { price: 35000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  wc: { price: 16000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  basin: { price: 8500, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  bidet: { price: 14000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  washer: { price: 48000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  dryer: { price: 52000, brand: 'сид · Hoff/Лемана ПРО', asOf: '2026-12-15' },
  boiler: { price: 35000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  'towel-rail': { price: 2500, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  tv: { price: 65000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  tvset: { price: 75000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  screen: { price: 45000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  projector: { price: 55000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  ust: { price: 30000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  soundbar: { price: 22000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  speaker: { price: 18000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  router: { price: 6500, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  'robot-vacuum': { price: 32000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  'air-conditioner': { price: 45000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
  ac: { price: 45000, brand: 'сид · рынок РФ', asOf: '2026-12-15' },
};

export function catalogPriceFor(entry: CatalogEntry): CatalogPrice | null {
  if (entry.kind !== 'item') return null;
  return catalogPrices[entry.itemKind] ?? catalogPrices[entry.id] ?? null;
}
