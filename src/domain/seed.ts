import { autoVentilationNodes, autoWaterNodes } from './engineering';
import { buildRooms } from './geometry';
import { migrateProject } from './migrations';
import { autoLinkFloor } from './network';
import { shapePolygon } from './shapes';
import { buildTrunks } from './trunks';
import type { Project } from './types';

const wood = '#b98a52';
const fabric = '#5c7ca8';
const white = '#dde3ec';
const metal = '#8fa0bd';
const dark = '#2e3542';

type ItemSeed = {
  id: string; kind: string; x: number; y: number; w: number; h: number; label: string;
  watt?: number; z0?: number; z1?: number; color?: string; back?: number; rot?: number; hostId?: string;
  poly?: Array<{ x: number; y: number }>;
};

// Демо повторяет геометрию квартиры из образца: сервисный выступ слева,
// отдельные санузел и коридор, большая спальня и остеклённый эркер гостиной.
function createFloor() {
  const prefix = 'f1';
  const item = (id: string, kind: string, x: number, y: number, w: number, h: number, label: string, extra: Partial<ItemSeed> = {}): ItemSeed => ({
    id: `${prefix}-${id}`, kind, x, y, w, h, label, ...extra,
  });

  const walls = [
    { id: `${prefix}-n`, a: { x: 1.55, y: 0 }, b: { x: 6, y: 0 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-ne`, a: { x: 6, y: 0 }, b: { x: 6.6, y: 1.2 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-bay-n`, a: { x: 6.6, y: 1.2 }, b: { x: 5.8, y: 1.55 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-bay-v`, a: { x: 5.8, y: 1.55 }, b: { x: 5.8, y: 2.6 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-bay-e`, a: { x: 5.8, y: 2.6 }, b: { x: 8.9, y: 2.6 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-bay-se`, a: { x: 8.9, y: 2.6 }, b: { x: 8.1, y: 3.2 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-e`, a: { x: 8.1, y: 3.2 }, arcMid: { x: 7.75, y: 4.8 }, b: { x: 7, y: 6.4 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-se`, a: { x: 7, y: 6.4 }, b: { x: 7, y: 10 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-s`, a: { x: 7, y: 10 }, b: { x: 0.85, y: 10 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-sw`, a: { x: 0.85, y: 10 }, b: { x: 0.85, y: 6.8 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-ws`, a: { x: 0.85, y: 6.8 }, b: { x: 0, y: 6.8 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-w`, a: { x: 0, y: 6.8 }, b: { x: 0, y: 0.95 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-nw`, a: { x: 0, y: 0.95 }, b: { x: 1.55, y: 0.95 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-n-ret`, a: { x: 1.55, y: 0.95 }, b: { x: 1.55, y: 0 }, t: 0.25, kind: 'ext', h: 2.7, material: 'brick', loadBearing: true },
    { id: `${prefix}-bath-n`, a: { x: 0, y: 1.6 }, b: { x: 2.73, y: 1.6 }, t: 0.12, kind: 'int', h: 2.7, material: 'block', demolishable: true },
    { id: `${prefix}-bath-e`, a: { x: 2.73, y: 1.6 }, b: { x: 2.73, y: 4.3 }, t: 0.12, kind: 'int', h: 2.7, material: 'block', demolishable: true },
    { id: `${prefix}-bath-s`, a: { x: 0, y: 4.3 }, b: { x: 2.73, y: 4.3 }, t: 0.12, kind: 'int', h: 2.7, material: 'block', demolishable: true },
    { id: `${prefix}-corr-n`, a: { x: 2.73, y: 4.3 }, b: { x: 3.5, y: 4.3 }, t: 0.12, kind: 'int', h: 2.7, material: 'block', demolishable: true },
    { id: `${prefix}-corr-e`, a: { x: 3.5, y: 4.3 }, b: { x: 3.5, y: 6.55 }, t: 0.12, kind: 'int', h: 2.7, material: 'block', demolishable: true },
    { id: `${prefix}-bed-n`, a: { x: 0, y: 6.55 }, b: { x: 7.05, y: 6.55 }, t: 0.12, kind: 'int', h: 2.7, material: 'block', demolishable: true },
  ];

  const opens = [
    { id: `${prefix}-entry`, wall: `${prefix}-w`, type: 'door', off: 2.4, w: 0.9, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Входная' },
    { id: `${prefix}-door-bath`, wall: `${prefix}-bath-s`, type: 'door', off: 2.225, w: 0.8, h: 2.05, sill: 0, side: -1, hinge: 'a', label: 'Санузел' },
    { id: `${prefix}-door-bed`, wall: `${prefix}-bed-n`, type: 'door', off: 2.1, w: 0.85, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Спальня' },
    { id: `${prefix}-door-living`, wall: `${prefix}-corr-e`, type: 'door', off: 1.1, w: 0.9, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Гостиная' },
    { id: `${prefix}-win-n`, wall: `${prefix}-n`, type: 'window', off: 3.1, w: 1.6, h: 1.5, sill: 0.85, label: 'Окно кухни' },
    { id: `${prefix}-win-e`, wall: `${prefix}-e`, type: 'window', off: 1.4, w: 2, h: 1.5, sill: 0.85, label: 'Остекление эркера' },
    { id: `${prefix}-win-s`, wall: `${prefix}-s`, type: 'window', off: 3.1, w: 1.8, h: 1.5, sill: 0.85, label: 'Окно спальни' },
  ];

  const items: ItemSeed[] = [
    // The fridge sits beside the kitchen run; the counter turns at the bay.
    item('washer', 'washer', 1.7, 0.125, 0.55, 0.65, 'Стиральная машина', { color: white, watt: 2000 }),
    item('dryer', 'dryer', 2.25, 0.125, 0.55, 0.65, 'Сушильная машина', { color: white }),
    item('fridge', 'fridge', 1.8, 0.8, 0.8, 0.7, 'Холодильник у кухонного гарнитура', { color: white, watt: 150 }),
    item('kitchen-run', 'counter', 2.85, 0.125, 3, 1.25, 'Кухонный гарнитур со скошенным углом', {
      color: wood,
      poly: shapePolygon('angled', 3, 1.25, { armRatio: 0.24, armDepthRatio: 0.52 }) ?? undefined,
    }),
    item('sink', 'sink', 3.02, 0.16, 0.6, 0.5, 'Врезная мойка', { color: metal, z0: 0.84, z1: 0.9, hostId: `${prefix}-kitchen-run` }),
    item('dw', 'dw', 3.62, 0.16, 0.6, 0.55, 'Встроенная посудомоечная машина', { color: white, watt: 1800, z1: 0.84, hostId: `${prefix}-kitchen-run` }),
    item('oven', 'oven', 4.22, 0.16, 0.6, 0.55, 'Встроенный духовой шкаф', { color: dark, watt: 3000, z0: 0.25, z1: 0.84, hostId: `${prefix}-kitchen-run` }),
    item('cooktop', 'cooktop', 4.82, 0.16, 0.6, 0.55, 'Варочная поверхность над духовым шкафом', { color: dark, watt: 7000, z0: 0.85, z1: 0.9, hostId: `${prefix}-kitchen-run` }),
    item('microwave', 'mw', 4.22, 0.22, 0.44, 0.35, 'Встроенная СВЧ в верхнем шкафу', { color: white, watt: 1200, z0: 1.45, z1: 1.8, hostId: `${prefix}-kitchen-run` }),
    // Oval 1000 x 1600 table with six chairs, as in the reference layout
    item('dining', 'desk', 4.05, 1.75, 1.0, 1.6, 'Обеденный стол на шесть мест', { color: wood, poly: shapePolygon('round', 1.0, 1.6) ?? undefined }),
    item('chair-n1', 'chair', 4.35, 1.15, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-s1', 'chair', 4.35, 3.55, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-w1', 'chair', 3.5, 2.05, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-w2', 'chair', 3.5, 2.85, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-e1', 'chair', 5.2, 2.05, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-e2', 'chair', 5.2, 2.85, 0.4, 0.4, 'Стул', { color: wood }),
    item('sofa', 'sofa', 5.75, 2.95, 2.0, 0.9, 'Диван двухместный у эркера', { color: fabric, back: 0.2 }),
    item('tv', 'tvset', 4.0, 5.8, 1.8, 0.4, 'Тумба и телевизор', { color: dark, watt: 150 }),
    // Bedroom sized and furnished as a separate room at the south of the plan
    item('bed', 'bed', 2.55, 7.15, 2.0, 2.0, 'Двуспальная кровать 200×200', { color: fabric, z1: 0.65, rot: 180 }),
    item('wardrobe-bed', 'wardrobe', 1.0, 6.72, 0.6, 2.5, 'Встроенный платяной шкаф', { color: wood, z1: 2.4 }),
    item('toilet-table', 'desk', 5.05, 9.15, 1.3, 0.45, 'Туалетный столик с зеркалом', { color: wood, z1: 0.75 }),
    item('vanity-stool', 'stool', 5.48, 8.6, 0.42, 0.42, 'Стул туалетного столика', { color: fabric, z1: 0.48 }),
    item('bedside-left', 'desk', 2.05, 9.15, 0.45, 0.45, 'Прикроватная тумба', { color: wood }),
    item('bedside-right', 'desk', 4.6, 9.15, 0.45, 0.45, 'Прикроватная тумба', { color: wood }),
    // The bath is angled beside the basin and toilet, matching the reference plan
    item('tub', 'tub', 0.2, 2.75, 1.4, 0.75, 'Ванна 1400 мм', { color: white, rot: 35, poly: shapePolygon('round', 1.4, 0.75) ?? undefined }),
    item('basin', 'basin', 1.9, 1.95, 0.55, 0.45, 'Раковина', { color: white }),
    item('wc', 'wc', 0.35, 1.95, 0.45, 0.6, 'Унитаз с инсталляцией', { color: white }),
    item('console', 'desk', 0.15, 5.15, 0.45, 0.7, 'Консоль в прихожей', { color: wood }),
  ];

  const node = (id: string, kind: string, x: number, y: number, h: number, label: string, circ: string | null, count = 1, controls?: string[]) => ({
    id: `${prefix}-${id}`, type: kind, x, y, h, n: count, circ, feed: null, label, controls,
  });
  const spotSpecs = [
    ['spot-bath-1', 0.65, 2.05, 'Санузел'],
    ['spot-bath-2', 1.6, 2.05, 'Санузел'],
    ['spot-bath-3', 0.65, 3.55, 'Санузел'],
    ['spot-bath-4', 1.6, 3.55, 'Санузел'],
    ['light-corr', 0.8, 4.8, 'Коридор'],
    ['spot-corr-2', 1.8, 5.25, 'Коридор'],
    ['spot-corr-3', 2.8, 5.25, 'Коридор'],
    ['light-kitchen', 3.3, 0.95, 'Кухня'],
    ['spot-kitchen-2', 4.0, 0.95, 'Кухня'],
    ['spot-kitchen-3', 4.7, 0.95, 'Кухня'],
    ['spot-kitchen-4', 5.4, 0.95, 'Кухня'],
    ['spot-kitchen-5', 5.25, 1.65, 'Кухня'],
    ['spot-living-1', 3.4, 2.0, 'Гостиная'],
    ['spot-living-2', 4.5, 2.0, 'Гостиная'],
    ['spot-living-3', 5.55, 2.0, 'Гостиная'],
    ['spot-living-4', 3.45, 3.25, 'Гостиная'],
    ['spot-living-5', 5.55, 3.25, 'Гостиная'],
    ['spot-living-6', 3.45, 4.45, 'Гостиная'],
    ['spot-living-7', 5.55, 4.45, 'Гостиная'],
    ['spot-living-8', 6.45, 5.35, 'Гостиная'],
    ['spot-bed-1', 1.7, 7.35, 'Спальня'],
    ['light-bed', 3.0, 7.35, 'Спальня'],
    ['spot-bed-3', 4.45, 7.35, 'Спальня'],
    ['spot-bed-4', 5.8, 7.35, 'Спальня'],
    ['spot-bed-5', 1.7, 8.9, 'Спальня'],
    ['spot-bed-6', 3.0, 8.9, 'Спальня'],
    ['spot-bed-7', 4.45, 8.9, 'Спальня'],
    ['spot-bed-8', 5.8, 8.9, 'Спальня'],
  ] as const;
  const spotNodes = spotSpecs.map(([id, x, y, room]) =>
    node(id, 'spot', x, y, 2.65, `Точечный светильник · ${room}`, 'c-light'));
  const lights = [
    node('pendant-dining', 'light', 4.55, 2.55, 2.65, 'Подвес над обеденным столом', 'c-light'),
    node('pendant-living-1', 'light', 6.0, 3.0, 2.65, 'Подвесной светильник гостиной 1', 'c-light'),
    node('chandelier-living', 'light', 6.2, 4.35, 2.65, 'Люстра в гостиной', 'c-light'),
    node('ip44-bath-1', 'light', 0.55, 2.5, 2.65, 'Влагозащищённый светильник IP44 · санузел', 'c-light'),
    node('ip44-bath-2', 'light', 1.7, 2.5, 2.65, 'Влагозащищённый светильник IP44 · санузел', 'c-light'),
    node('ip44-bath-3', 'light', 0.55, 3.1, 2.65, 'Влагозащищённый светильник IP44 · санузел', 'c-light'),
    node('ip44-bath-4', 'light', 1.7, 3.1, 2.65, 'Влагозащищённый светильник IP44 · санузел', 'c-light'),
  ];
  const outlets = [
    ['outlet-kitchen-1', 2.95, 0.08, 0.3], ['outlet-kitchen-2', 3.45, 0.08, 1.0],
    ['outlet-kitchen-3', 3.95, 0.08, 0.3], ['outlet-kitchen-4', 4.45, 0.08, 1.0],
    ['outlet-kitchen-5', 4.95, 0.08, 0.3], ['outlet-kitchen-6', 5.45, 0.08, 1.0],
    ['outlet-kitchen-7', 5.85, 0.45, 0.3], ['outlet-fridge', 1.95, 0.85, 0.3],
    ['outlet-living-1', 7.65, 3.35, 0.3], ['outlet-living-2', 7.45, 4.25, 0.3],
    ['outlet-living-3', 7.25, 5.15, 0.3], ['outlet-living-4', 6.5, 6.45, 0.3],
    ['outlet-living-5', 5.4, 6.45, 0.3], ['outlet-living-6', 4.3, 6.45, 0.3],
    ['outlet-living-7', 3.8, 3.9, 0.3], ['outlet-living-8', 6.8, 2.65, 0.3],
    ['outlet-bed-1', 1.45, 9.92, 0.3], ['outlet-bed-2', 3.25, 9.92, 0.3],
    ['outlet-bed-3', 5.25, 9.92, 0.3], ['outlet-bed-4', 0.92, 7.5, 0.3],
    ['outlet-bed-5', 0.92, 8.6, 0.3], ['outlet-bed-6', 6.9, 8.0, 0.3],
    ['outlet-corr-1', 0.08, 5.1, 0.3], ['outlet-corr-2', 3.45, 5.7, 0.3],
    ['outlet-washer', 2.4, 0.85, 1.0], ['outlet-bath-1', 0.08, 2.25, 1.0],
    ['outlet-bath-2', 0.08, 3.55, 1.0], ['outlet-bath-3', 1.2, 1.66, 0.3],
    ['outlet-tv-1', 4.2, 5.5, 1.3], ['outlet-tv-2', 4.7, 5.5, 1.3],
    ['outlet-vanity-1', 5.15, 9.05, 0.7], ['outlet-vanity-2', 5.75, 9.05, 0.7],
  ] as const;
  const outletNodes = outlets.map(([id, x, y, height]) =>
    node(id, 'outlet', x, y, height, `Розетка 220 В h=${Math.round(height * 1000)}`, 'c-sockets'));
  const wetOutlets = [
    node('outlet-ip44-1', 'outlet', 2.67, 2.0, 1.0, 'Розетка IP44 · санузел', 'c-sockets'),
    node('outlet-ip44-2', 'outlet', 2.67, 2.8, 1.0, 'Розетка IP44 · санузел', 'c-sockets'),
    node('outlet-ip44-3', 'outlet', 2.67, 3.65, 1.0, 'Розетка IP44 · санузел', 'c-sockets'),
    node('outlet-ip44-4', 'outlet', 0.08, 1.95, 1.0, 'Розетка IP44 · санузел', 'c-sockets'),
    node('outlet-ip44-5', 'outlet', 1.7, 4.25, 1.0, 'Розетка IP44 · санузел', 'c-sockets'),
  ];
  const switches = [
    node('switch-entry', 'switch', 0.08, 4.65, 0.9, 'Выключатель коридора', 'c-light', 1, [`${prefix}-light-corr`, `${prefix}-spot-corr-2`]),
    node('switch-entry-pass', 'pass', 0.08, 5.55, 0.9, 'Проходной выключатель коридора', 'c-light', 1, [`${prefix}-light-corr`, `${prefix}-spot-corr-3`]),
    node('switch-bath', 'switch', 2.67, 3.85, 0.9, 'Выключатель санузла', 'c-light', 1, [`${prefix}-spot-bath-1`, `${prefix}-spot-bath-2`, `${prefix}-ip44-bath-1`, `${prefix}-ip44-bath-2`]),
    node('switch-bath-mirror', 'switch', 2.67, 2.85, 0.9, 'Выключатель подсветки санузла', 'c-light', 1, [`${prefix}-spot-bath-3`, `${prefix}-spot-bath-4`, `${prefix}-ip44-bath-3`, `${prefix}-ip44-bath-4`]),
    node('switch-kitchen', 'switch', 2.67, 1.85, 0.9, 'Выключатель кухни', 'c-light', 1, [`${prefix}-light-kitchen`, `${prefix}-spot-kitchen-2`, `${prefix}-spot-kitchen-3`]),
    node('switch-kitchen-work', 'switch', 2.67, 2.35, 0.9, 'Выключатель рабочей подсветки кухни', 'c-light', 1, [`${prefix}-spot-kitchen-4`, `${prefix}-spot-kitchen-5`]),
    node('switch-dining', 'switch', 3.45, 4.25, 0.9, 'Выключатель обеденной зоны', 'c-light', 1, [`${prefix}-pendant-dining`, `${prefix}-spot-living-1`]),
    node('switch-living', 'switch', 3.45, 4.75, 0.9, 'Выключатель гостиной', 'c-light', 1, [`${prefix}-pendant-living-1`, `${prefix}-spot-living-2`, `${prefix}-spot-living-3`]),
    node('switch-living-pass-1', 'pass', 3.45, 5.25, 0.9, 'Проходной выключатель гостиной 1', 'c-light', 1, [`${prefix}-pendant-living-1`, `${prefix}-chandelier-living`]),
    node('switch-living-pass-2', 'pass', 4.75, 6.48, 0.9, 'Проходной выключатель гостиной 2', 'c-light', 1, [`${prefix}-spot-living-4`, `${prefix}-spot-living-5`]),
    node('switch-living-pass-3', 'pass', 5.8, 6.48, 0.9, 'Проходной выключатель гостиной 3', 'c-light', 1, [`${prefix}-spot-living-6`, `${prefix}-spot-living-7`, `${prefix}-spot-living-8`]),
    node('switch-bedroom', 'switch', 2.1, 6.48, 0.9, 'Выключатель спальни у входа', 'c-light', 1, [`${prefix}-light-bed`, `${prefix}-spot-bed-1`, `${prefix}-spot-bed-3`, `${prefix}-spot-bed-4`]),
    node('switch-bed-left', 'pass', 2.5, 9.92, 0.9, 'Проходной выключатель у кровати', 'c-light', 1, [`${prefix}-light-bed`, `${prefix}-spot-bed-5`, `${prefix}-spot-bed-6`]),
    node('switch-bed-right', 'pass', 4.5, 9.92, 0.9, 'Проходной выключатель у кровати', 'c-light', 1, [`${prefix}-spot-bed-7`, `${prefix}-spot-bed-8`]),
  ];
  const nodes = [
    node('panel', 'panel', 0.3, 4.7, 1.6, 'Щит у входа', null),
    node('jb-living', 'jbox', 4.5, 4.0, 2.45, 'Коробка гостиной', 'c-sockets'),
    node('jb-bath', 'jbox', 2.3, 3.6, 2.45, 'Коробка санузла', 'c-sockets'),
    ...spotNodes,
    ...lights,
    ...outletNodes,
    ...wetOutlets,
    node('usb-bed', 'usb', 2.35, 9.92, 0.95, 'USB у кровати', 'c-sockets'),
    node('usb-living', 'usb', 6.3, 6.45, 0.95, 'USB у дивана', 'c-sockets'),
    node('power-cooktop', 'outlet380', 5.0, 0.08, 0.3, 'Отдельная силовая линия варочной панели 7 кВт', 'c-power'),
    ...switches,
    node('net-tv', 'rj45', 4.9, 5.5, 1.3, 'Интернет ТВ h=1300', 'c-network'),
    node('net-bed', 'rj45', 4.9, 8.7, 0.3, 'Интернет спальни h=300', 'c-network'),
    node('net-work', 'rj45', 5.8, 0.08, 0.3, 'Сетевая точка рабочей зоны кухни', 'c-network'),
  ];

  return {
    id: 'floor-1',
    name: 'Этаж 1 · квартира по дизайн-проекту',
    level: 0,
    elevation: 0,
    walls,
    opens,
    items,
    nodes,
    links: [],
    circs: [],
    wn: [],
    vn: [{
      id: `${prefix}-hood`,
      type: 'hood',
      note: 'Кухонная вытяжка над варочной панелью',
      x: 5.12,
      y: 0.42,
      h: 1.6,
      flow: 450,
      ductDia: 150,
      shaftId: `${prefix}-shaft-kitchen`,
      checkValve: true,
    }],
    shafts: [
      { id: `${prefix}-shaft-bath`, x: 0.3, y: 3.85, area: 0.026, label: 'Шахта санузла' },
      { id: `${prefix}-shaft-kitchen`, x: 2.8, y: 0.3, area: 0.026, label: 'Шахта кухни' },
    ],
    trunks: [],
    names: {},
    riser: { x: 0.3, y: 3.85 },
    col: { x: 0.5, y: 3.85, h: 0.6 },
  };
}

function assignRoomNames(floor: Project['floors'][number]) {
  const { rooms } = buildRooms(floor);
  const roomNames = { ...floor.roomNames };
  for (const room of rooms) {
    const { x, y } = room.centroid;
    const name = x < 2.73 && y < 4.3 ? 'Санузел'
      : x < 3.5 && y < 6.55 ? 'Коридор'
        : y > 6.55 ? 'Спальня'
          : 'Кухня-гостиная';
    roomNames[room.key] = name;
  }
  return { ...floor, roomNames };
}

export function createStarterProject(): Project {
  const now = new Date().toISOString();
  const migrated = migrateProject({
    doc: {
      name: 'Демо · квартира по дизайн-проекту 62 м²',
      floors: [createFloor()],
      circuits: [
        { id: 'c-light', tag: 'QF1', name: 'Освещение', kind: 'light', amp: 10, cable: '3x1.5', phase: 1 },
        { id: 'c-sockets', tag: 'QF2', name: 'Розеточные группы', kind: 'out', amp: 16, rcd: true, leakMA: 30, cable: '3x2.5', phase: 2 },
        { id: 'c-power', tag: 'QF3', name: 'Кухонная техника', kind: 'power', amp: 32, direct: true, cable: '3x6', phase: 3 },
        { id: 'c-network', tag: 'QF4', name: 'Слаботочная сеть', kind: 'net', amp: 0, cable: 'utp', phase: 1 },
      ],
    },
    set: {
      net: 230, material: 'cu', demandFactor: 0.5, spareCable: 0.15,
      voltageDropLimit: 3, brand: 'abb', transformerKva: 630,
      transformerUk: 5.5, feederLength: 40, feederSection: 95,
      pressure: 3, slope: 0.03, pipe: 'pp', wallHeight: 2.7,
      airChanges: 0.35, maxVelocity: 3, stove: 'el', checkValves: true,
    },
    lib: [],
  });

  const floors = migrated.floors.map(sourceFloor => {
    const namedFloor = assignRoomNames(sourceFloor);
    const linkedFloor = autoLinkFloor(namedFloor, migrated.circuits);
    const wateredFloor = autoWaterNodes(linkedFloor).floor;
    const ventilatedFloor = autoVentilationNodes(wateredFloor, migrated.settings).floor;
    return buildTrunks(ventilatedFloor);
  });
  return {
    ...migrated,
    id: `starter-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    createdAt: now,
    updatedAt: now,
    floors,
  };
}