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
  watt?: number; z0?: number; z1?: number; color?: string; back?: number; rot?: number;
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
    // Laundry and kitchen cabinets follow the north side of the plan
    item('washer', 'washer', 1.7, 0.125, 0.55, 0.65, 'Стиральная машина', { color: white, watt: 2000 }),
    item('dryer', 'dryer', 2.25, 0.125, 0.55, 0.65, 'Сушильная машина', { color: white }),
    item('sink', 'sink', 2.82, 0.125, 0.6, 0.6, 'Кухонная мойка', { color: metal }),
    item('dw', 'dw', 3.42, 0.125, 0.6, 0.6, 'Посудомоечная машина', { color: white, watt: 1800 }),
    item('cooktop', 'cooktop', 4.02, 0.125, 0.6, 0.6, 'Варочная поверхность', { color: dark, watt: 7000, z0: 0.85, z1: 0.9 }),
    item('oven', 'oven', 4.02, 0.125, 0.6, 0.6, 'Духовой шкаф под столешницей', { color: dark, watt: 3000, z0: 0.25, z1: 0.85 }),
    item('fridge', 'fridge', 4.62, 0.125, 0.65, 0.7, 'Холодильник', { color: white, watt: 150 }),
    item('tall', 'wardrobe', 5.27, 0.125, 0.6, 0.6, 'Шкаф-колонна со СВЧ', { color: wood }),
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
  const nodes = [
    node('panel', 'panel', 0.3, 4.7, 1.6, 'Щит у входа', null),
    node('jb-living', 'jbox', 4.5, 4.0, 2.45, 'Коробка гостиной', 'c-sockets'),
    node('jb-bath', 'jbox', 2.3, 3.6, 2.45, 'Коробка санузла', 'c-sockets'),
    node('light-kitchen', 'light', 4.1, 1.0, 2.65, 'Свет кухни', 'c-light'),
    node('light-dining', 'light', 4.5, 3.0, 2.65, 'Свет столовой', 'c-light'),
    node('light-living', 'light', 6.5, 4.0, 2.65, 'Свет гостиной', 'c-light', 2),
    node('light-bed', 'light', 3.5, 8.0, 2.65, 'Свет спальни', 'c-light'),
    node('light-corr', 'light', 1.3, 4.8, 2.65, 'Свет коридора', 'c-light'),
    node('light-bath', 'light', 1.3, 2.85, 2.65, 'Свет санузла', 'c-light'),
    node('outlet-kitchen', 'outlet', 2.8, 0.9, 0.3, 'Розетки рабочей зоны h=300', 'c-sockets', 2),
    node('outlet-kitchen2', 'outlet', 4.1, 0.9, 1.0, 'Розетки столешницы h=1000', 'c-sockets', 2),
    node('outlet-fridge', 'outlet', 4.8, 0.9, 0.3, 'Розетка холодильника h=300', 'c-sockets'),
    node('outlet-tv', 'outlet', 4.7, 5.5, 1.3, 'Розетки ТВ h=1300', 'c-sockets', 2),
    node('outlet-living', 'outlet', 7.3, 3.7, 0.3, 'Розетки гостиной h=300', 'c-sockets', 2),
    node('outlet-bed', 'outlet', 1.5, 7.3, 0.3, 'Розетки спальни h=300', 'c-sockets', 2),
    node('outlet-bed2', 'outlet', 4.9, 8.7, 0.7, 'Розетки туалетного столика h=700', 'c-sockets', 2),
    node('outlet-corr', 'outlet', 0.3, 5.7, 0.3, 'Розетка коридора h=300', 'c-sockets'),
    node('outlet-washer', 'outlet', 2.4, 0.85, 1.0, 'Розетка стиральной машины h=1000', 'c-sockets'),
    node('outlet-bath', 'outlet', 1.0, 3.55, 1.0, 'Розетка полотенцесушителя h=1000', 'c-sockets'),
    node('power-cooktop', 'outlet380', 4.1, 0.5, 0.3, 'Варочная панель 7 кВт', 'c-power'),
    node('switch-entry', 'switch', 0.3, 4.6, 0.9, 'Выключатель коридора h=900', 'c-light', 1, [`${prefix}-light-corr`]),
    node('switch-living', 'switch', 2.9, 4.0, 0.9, 'Выключатель гостиной h=900', 'c-light', 1, [`${prefix}-light-living`, `${prefix}-light-dining`]),
    node('switch-kitchen', 'switch', 2.7, 1.0, 0.9, 'Выключатель кухни h=900', 'c-light', 1, [`${prefix}-light-kitchen`]),
    node('switch-bed', 'switch', 1.5, 6.7, 0.9, 'Выключатель спальни h=900', 'c-light', 1, [`${prefix}-light-bed`]),
    node('switch-bath', 'switch', 2.4, 3.95, 0.9, 'Выключатель санузла h=900', 'c-light', 1, [`${prefix}-light-bath`]),
    node('net-tv', 'rj45', 4.9, 5.5, 1.3, 'Интернет ТВ h=1300', 'c-network'),
    node('net-bed', 'rj45', 4.9, 8.7, 0.3, 'Интернет спальни h=300', 'c-network'),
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
    vn: [],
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