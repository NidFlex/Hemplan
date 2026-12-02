import type { ElectricalCalculation } from './electrical';
import { frameSchedule } from './frames';
import type { Floor } from './types';
import type { VentilationCalculation } from './ventilation';
import type { WaterCalculation } from './water';

export type SpecificationRow = {
  position: number;
  designation: string;
  name: string;
  brand: string;
  article: string;
  quantity: number;
  unit: string;
  note: string;
};

export type ProjectEstimate = {
  electricalMaterials: number;
  waterMaterials: number;
  ventilationMaterials: number;
  materialTotal: number;
  installation: number;
  overheadPercent: number;
  overhead: number;
  profitPercent: number;
  profit: number;
  vatPercent: number;
  vat: number;
  cableLength: number;
  total: number;
};

const cableCatalog: Record<string, { name: string; brand: string }> = {
  '3x1.5': { name: 'ВВГнг-LS 3×1.5', brand: 'Кабельный завод' },
  '3x2.5': { name: 'ВВГнг-LS 3×2.5', brand: 'Кабельный завод' },
  '3x4': { name: 'ВВГнг-LS 3×4', brand: 'Кабельный завод' },
  '3x6': { name: 'ВВГнг-LS 3×6', brand: 'Кабельный завод' },
  '3x10': { name: 'ВВГнг-LS 3×10', brand: 'Кабельный завод' },
  '5x6': { name: 'ВВГнг-LS 5×6', brand: 'Кабельный завод' },
  '5x10': { name: 'ВВГнг-LS 5×10', brand: 'Кабельный завод' },
  utp: { name: 'UTP cat6', brand: 'Кабельный завод' },
  coax: { name: 'SAT-703', brand: 'Кабельный завод' },
};

function isEnabled(settings: Record<string, unknown>, key: string, legacyKey: string, fallback: boolean) {
  const value = settings[key] ?? settings[legacyKey];
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === 0) return value === 1;
  return fallback;
}

function countNodes(floor: Floor, kinds: string[]) {
  return floor.nodes
    .filter(node => kinds.includes(node.kind))
    .reduce((sum, node) => sum + (node.count || 1), 0);
}

export function buildSpecification(
  floor: Floor,
  settings: Record<string, unknown>,
  electrical: ElectricalCalculation,
  water: WaterCalculation,
  ventilation: VentilationCalculation,
): SpecificationRow[] {
  const rows: SpecificationRow[] = [];
  const factory = electrical.manufacturer.name.split(' ')[0];
  const add = (
    designation: string, name: string, brand: string, article: string,
    quantity: number, unit: string, note: string,
  ) => rows.push({ position: rows.length + 1, designation, name, brand, article, quantity, unit, note });

  add('ЩК1', `Щиток квартирный ${electrical.enclosureSize} модулей IP41`, factory, electrical.enclosure.article, 1, 'шт', 'ГОСТ 32395');
  add('QF0', `Автомат вводной 2P C${electrical.mainBreakerCurrent} + УЗО 300 мА`, factory, electrical.manufacturer.main.article, 1, 'компл', 'Селективный ввод');
  add('FV1', 'УЗИП класс II T2', factory, electrical.manufacturer.surgeProtector.article, 1, 'компл', 'ГОСТ IEC 61643-11');
  add('KV1', 'Реле контроля напряжения', factory, electrical.manufacturer.voltageRelay.article, 1, 'шт', 'Обрыв нейтрали');

  const breakerRows = new Map<string, { breaker: NonNullable<ElectricalCalculation['circuits'][number]['breaker']>; tags: string[]; count: number }>();
  for (const result of electrical.circuits) {
    if (!result.breaker) continue;
    const current = breakerRows.get(result.breaker.article) ?? { breaker: result.breaker, tags: [], count: 0 };
    current.tags.push(result.circuit.tag);
    current.count++;
    breakerRows.set(result.breaker.article, current);
  }
  for (const item of breakerRows.values()) {
    add(item.tags.join(','), `Автомат ${item.breaker.name}`, factory, item.breaker.article, item.count, 'шт', 'Хар-ка C');
  }

  for (const [cable, length] of Object.entries(electrical.cableLengths)) {
    const entry = cableCatalog[cable];
    if (entry) {
      add(`W${rows.length + 1}`, entry.name, entry.brand, cable, Math.ceil(length), 'м', `Запас ${Math.round(settingRate(settings, 'spareCable', 'spare', 0.15) * 100)}%`);
    }
  }

  add('JB', 'Коробка распределительная IP40', factory, settings.brand === 'iek' ? 'KM41231' : '1SL0322A00', electrical.junctionBoxCount, 'шт', 'ГОСТ IEC 60670-1');
  add('X', 'Клемма WAGO 221-415', 'WAGO', '221-415', electrical.junctionBoxCount * 4, 'шт', 'Распайка');
  add('XS', 'Розетка 16А с з/к', 'Legrand / Schneider', '—', countNodes(floor, ['outlet', 'outlet_hi', 'outlet380', 'usb', 'smart']), 'шт', 'ГОСТ IEC 60884-1');
  add('SA', 'Выключатель / проходной', 'Legrand / Schneider', '—', countNodes(floor, ['switch', 'pass']), 'шт', 'h=0.9 м');
  add('EL', 'Светильник, спот, LED', 'по проекту', '—', countNodes(floor, ['light', 'spot', 'led', 'sensor']), 'шт', 'СанПиН 1.2.3685-21');
  add('XP', 'Розетка cat6 / ТВ / HDMI', 'Legrand', '—', countNodes(floor, ['rj45', 'tv', 'hdmi']), 'шт', 'Отдельная трасса');
  for (const frame of frameSchedule(floor.nodes)) {
    add('XR', `Рамка ${frame.posts} пост${frame.posts === 1 ? '' : frame.posts < 5 ? 'а' : 'ов'}`, 'Legrand / Schneider', '—', frame.qty, 'шт', 'Блок механизмов ≤20 см');
  }

  add('WP', `Труба ${water.pipeName} Ø16`, 'Valtec', `${water.pipeName}-16`, Math.ceil(water.coldLength + water.hotLength), 'м', 'СП 30');
  add('WK', 'Кран шаровой 1/2″', 'Valtec', 'VT.214.N.04', water.fixtures.length * 2, 'шт', 'На подводке');
  add('WS', 'Счётчик воды 1/2″', 'Бетар', 'СВ-15', 2, 'шт', 'ХВ + ГВ');
  if (isEnabled(settings, 'filter', 'filter', true)) add('WF', 'Фильтр + редуктор', 'Honeywell', 'FK06-1/2AA', 1, 'компл', `${settingNumber(settings, 'pressure', 'press', 3)} бар`);
  if (isEnabled(settings, 'leakProtection', 'leak', true)) add('WL', 'Защита от протечек', 'Нептун', 'ProW+', 1, 'компл', 'Краны + датчики');

  const drainLengths = new Map<number, number>();
  for (const fixture of water.fixtures) {
    if (fixture.drainDiameter > 0) {
      drainLengths.set(fixture.drainDiameter, (drainLengths.get(fixture.drainDiameter) ?? 0) + fixture.drainLength);
    }
  }
  add('WD', 'Труба канализационная Ø50', 'Ostendorf', 'PVC-HT-50', Math.ceil(drainLengths.get(50) ?? 0), 'м', `Уклон ${settingNumber(settings, 'drainSlope', 'slope', 0.03) * 100}%`);
  add('WD', 'Труба канализационная Ø110', 'Ostendorf', 'PVC-HT-110', Math.ceil((drainLengths.get(110) ?? 0) + 1), 'м', 'Уклон 0.02');

  const ductLengths = new Map<number, number>();
  for (const duct of ventilation.ducts) {
    ductLengths.set(duct.diameter, (ductLengths.get(duct.diameter) ?? 0) + duct.length);
  }
  for (const [diameter, length] of ductLengths) {
    add('VD', `Воздуховод Ø${diameter}`, 'Вентс', `PVC-${diameter}`, Math.ceil(length), 'м', 'СП 60');
  }
  const fanCount = floor.ventNodes.filter(node => node.type === 'fan').length;
  const hoodCount = floor.ventNodes.filter(node => node.type === 'hood').length;
  const supplyCount = floor.ventNodes.filter(node => node.type === 'supply').length;
  if (fanCount) add('VF', 'Вентилятор канальный', 'Вентс', 'Silenta 100', fanCount, 'шт', '≤35 дБА');
  if (hoodCount) add('VH', 'Вытяжка кухонная', 'Elica', 'DWB 66', hoodCount, 'шт', '450 м³/ч');
  if (supplyCount) add('VS', 'Клапан приточный', 'Air-Box', 'КИВ-125', supplyCount, 'шт', '30–60 м³/ч');
  const cabinetCount = floor.items.filter(item => item.kind === 'module').length;
  if (cabinetCount) add('FM', 'Модули мебели по конструктору', 'Столярное производство', 'по чертежу', cabinetCount, 'шт', 'Деталировка в JSON');

  return rows;
}

function settingNumber(settings: Record<string, unknown>, key: string, legacyKey: string, fallback: number) {
  const value = settings[key] ?? settings[legacyKey];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function settingRate(settings: Record<string, unknown>, key: string, legacyKey: string, fallback: number) {
  const value = settingNumber(settings, key, legacyKey, fallback);
  if (value < 0 || value > 1) throw new RangeError(`Estimate rate "${key}" must be between 0 and 1`);
  return value;
}

export function calculateProjectEstimate(
  floor: Floor,
  settings: Record<string, unknown>,
  electrical: ElectricalCalculation,
  water: WaterCalculation,
  ventilation: VentilationCalculation,
): ProjectEstimate {
  const overheadPercent = settingRate(settings, 'overhead', 'overhead', 0.12);
  const profitPercent = settingRate(settings, 'profit', 'profit', 0.1);
  const vatPercent = settingRate(settings, 'vat', 'vat', 0.2);
  const electricalMaterials = electrical.totalMaterialCost;
  const waterMaterials = water.estimatedCost;
  const ventilationMaterials = ventilation.estimatedCost;
  const materialTotal = electricalMaterials + waterMaterials + ventilationMaterials;
  const cableLength = Object.values(electrical.cableLengths).reduce((sum, length) => sum + length, 0);
  const installation = floor.nodes.length * 350 +
    floor.waterNodes.length * 450 +
    floor.ventNodes.length * 300 +
    cableLength * 80 +
    floor.items.length * 120;
  const overhead = installation * overheadPercent;
  const profit = (materialTotal + installation + overhead) * profitPercent;
  const vat = (materialTotal + installation + overhead + profit) * vatPercent;
  return {
    electricalMaterials,
    waterMaterials,
    ventilationMaterials,
    materialTotal,
    installation,
    overheadPercent,
    overhead,
    profitPercent,
    profit,
    vatPercent,
    vat,
    cableLength,
    total: materialTotal + installation + overhead + profit + vat,
  };
}

function csvCell(value: string | number) {
  const text = String(value);
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function specificationToCsv(rows: SpecificationRow[]): string {
  const lines = [
    ['Поз', 'Обозначение', 'Наименование', 'Марка', 'Артикул', 'Кол', 'Ед', 'Примечание'],
    ...rows.map(row => [
      row.position, row.designation, row.name, row.brand, row.article,
      row.quantity, row.unit, row.note,
    ]),
  ];
  return `\uFEFF${lines.map(line => line.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
