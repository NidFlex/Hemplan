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
const green = '#57a85f';
const metal = '#8fa0bd';
const dark = '#2e3542';

type ItemSeed = {
  id: string; kind: string; x: number; y: number; w: number; h: number; label: string;
  watt?: number; z0?: number; z1?: number; color?: string; back?: number; rot?: number;
  poly?: Array<{ x: number; y: number }>;
};

// Демо повторяет планировочное решение образца дизайн-проекта (otdl.ru/files/310):
// угловой эркер справа, кухня-гостиная с овальным столом, санузел с круглой джакузи,
// спальня 200×200, шкафы до потолка вплотную к стенам, экспликация помещений.
function createFloor() {
  const prefix = 'f1';
  const item = (id: string, kind: string, x: number, y: number, w: number, h: number, label: string, extra: Partial<ItemSeed> = {}): ItemSeed => ({
    id: `${prefix}-${id}`, kind, x, y, w, h, label, ...extra,
  });

  const walls = [
    { id: `${prefix}-n`, a: { x: 0, y: 0 }, b: { x: 6.2, y: 0 }, t: 0.25, kind: 'ext', h: 2.7 },
    { id: `${prefix}-ne`, a: { x: 6.2, y: 0 }, b: { x: 7.6, y: 1.6 }, t: 0.25, kind: 'ext', h: 2.7 },
    { id: `${prefix}-e`, a: { x: 7.6, y: 1.6 }, b: { x: 7.2, y: 4.6 }, t: 0.25, kind: 'ext', h: 2.7 },
    { id: `${prefix}-se`, a: { x: 7.2, y: 4.6 }, b: { x: 6.6, y: 7.4 }, t: 0.25, kind: 'ext', h: 2.7 },
    { id: `${prefix}-s`, a: { x: 6.6, y: 7.4 }, b: { x: 1.2, y: 7.4 }, t: 0.25, kind: 'ext', h: 2.7 },
    { id: `${prefix}-sw`, a: { x: 1.2, y: 7.4 }, b: { x: 1.2, y: 6.2 }, t: 0.25, kind: 'ext', h: 2.7 },
    { id: `${prefix}-ws`, a: { x: 1.2, y: 6.2 }, b: { x: 0, y: 6.2 }, t: 0.25, kind: 'ext', h: 2.7 },
    { id: `${prefix}-w`, a: { x: 0, y: 6.2 }, b: { x: 0, y: 0 }, t: 0.25, kind: 'ext', h: 2.7 },
    { id: `${prefix}-bath-h`, a: { x: 0, y: 2.6 }, b: { x: 2.6, y: 2.6 }, t: 0.12, kind: 'int', h: 2.7 },
    { id: `${prefix}-bath-v`, a: { x: 2.6, y: 0 }, b: { x: 2.6, y: 2.6 }, t: 0.12, kind: 'int', h: 2.7 },
    { id: `${prefix}-corr-h`, a: { x: 0, y: 5.2 }, b: { x: 4.2, y: 5.2 }, t: 0.12, kind: 'int', h: 2.7 },
    { id: `${prefix}-corr-v`, a: { x: 2.6, y: 2.6 }, b: { x: 2.6, y: 5.2 }, t: 0.12, kind: 'int', h: 2.7 },
    { id: `${prefix}-bed-v`, a: { x: 4.2, y: 5.2 }, b: { x: 4.2, y: 7.4 }, t: 0.12, kind: 'int', h: 2.7 },
  ];

  const opens = [
    { id: `${prefix}-entry`, wall: `${prefix}-w`, type: 'door', off: 2.3, w: 0.9, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Входная' },
    { id: `${prefix}-door-bath`, wall: `${prefix}-bath-h`, type: 'door', off: 1.3, w: 0.75, h: 2.05, sill: 0, side: -1, hinge: 'a', label: 'Санузел' },
    { id: `${prefix}-door-bed`, wall: `${prefix}-corr-h`, type: 'door', off: 1.3, w: 0.8, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Спальня' },
    { id: `${prefix}-door-living`, wall: `${prefix}-corr-v`, type: 'door', off: 1.3, w: 0.9, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Гостиная' },
    { id: `${prefix}-win-n`, wall: `${prefix}-n`, type: 'window', off: 4.4, w: 1.6, h: 1.5, sill: 0.85, label: 'Окно кухни' },
    { id: `${prefix}-win-e`, wall: `${prefix}-e`, type: 'window', off: 1.5, w: 1.8, h: 1.5, sill: 0.85, label: 'Окно гостиной' },
    { id: `${prefix}-win-s`, wall: `${prefix}-s`, type: 'window', off: 2.6, w: 1.6, h: 1.5, sill: 0.85, label: 'Окно спальни' },
  ];

  const items: ItemSeed[] = [
    // Кухня вплотную к северной стене
    item('sink', 'sink', 2.8, 0.125, 0.6, 0.6, 'Мойка подстольного монтажа', { color: metal }),
    item('dw', 'dw', 3.4, 0.125, 0.6, 0.6, 'Посудомоечная машина', { color: white, watt: 1800 }),
    item('cooktop', 'cooktop', 4.0, 0.125, 0.6, 0.6, 'Варочная поверхность', { color: dark, watt: 7000, z0: 0.85, z1: 0.9 }),
    item('oven', 'oven', 4.0, 0.125, 0.6, 0.6, 'Духовой шкаф под столешницей', { color: dark, watt: 3000, z0: 0.25, z1: 0.85 }),
    item('fridge', 'fridge', 4.6, 0.125, 0.7, 0.7, 'Холодильник с ледогенератором', { color: white, watt: 150 }),
    item('tall', 'wardrobe', 5.3, 0.125, 0.6, 0.6, 'Шкаф-колонна со СВЧ', { color: wood }),
    // Овальный обеденный стол и стулья
    item('dining', 'desk', 4.2, 2.2, 1.0, 1.6, 'Обеденный стол овальный', { color: wood, poly: shapePolygon('round', 1.0, 1.6) ?? undefined }),
    item('chair-n', 'chair', 4.5, 1.7, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-s', 'chair', 4.5, 3.9, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-w1', 'chair', 3.7, 2.5, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-w2', 'chair', 3.7, 3.1, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-e1', 'chair', 5.3, 2.5, 0.4, 0.4, 'Стул', { color: wood }),
    item('chair-e2', 'chair', 5.3, 3.1, 0.4, 0.4, 'Стул', { color: wood }),
    // Гостиная у эркера
    item('sofa', 'sofa', 6.1, 2.2, 0.9, 2.0, 'Диван', { color: fabric, back: 0.26 }),
    item('coffee', 'coffee', 5.4, 3.5, 0.6, 0.6, 'Журнальный столик 60 см', { color: wood, z1: 0.45 }),
    item('tv', 'tvset', 5.6, 4.7, 1.2, 0.4, 'Подвесной ТВ / тумба', { color: dark, watt: 150 }),
    // Спальня: кровать 200×200 и шкафы до потолка вплотную
    item('bed', 'bed', 1.75, 5.275, 2.0, 2.0, 'Спальное место 200×200', { color: fabric, z1: 0.65 }),
    item('wardrobe-bed', 'wardrobe', 0.125, 5.275, 0.6, 0.8, 'Платяной шкаф до потолка', { color: wood }),
    item('toilet-table', 'desk', 3.76, 5.6, 0.38, 1.0, 'Туалетный столик с зеркалом', { color: wood, z1: 0.75 }),
    // Коридор
    item('console', 'desk', 2.8, 4.6, 0.4, 0.5, 'Консоль с зеркалом', { color: wood, z1: 0.8 }),
    item('wardrobe-corr', 'wardrobe', 0.125, 4.5, 0.6, 0.6, 'Шкаф для верхней одежды', { color: wood }),
    // Санузел: круглая джакузи, инсталляция, стиральная машина
    item('jacuzzi', 'tub', 0.3, 0.3, 1.4, 1.4, 'Джакузи округлой формы', { color: white, poly: shapePolygon('round', 1.4, 1.4) ?? undefined }),
    item('wc', 'wc', 2.0, 0.125, 0.45, 0.6, 'Унитаз с инсталляцией', { color: white }),
    item('basin', 'basin', 1.9, 1.3, 0.55, 0.5, 'Раковина над стиральной машиной', { color: white }),
    item('washer', 'washer', 1.94, 1.94, 0.6, 0.6, 'Стиральная машина', { color: white, watt: 2000 }),
    item('plant', 'plant', 6.9, 6.6, 0.4, 0.4, 'Растение', { color: green }),
  ];

  const node = (id: string, kind: string, x: number, y: number, h: number, label: string, circ: string | null, count = 1, controls?: string[]) => ({
    id: `${prefix}-${id}`, type: kind, x, y, h, n: count, circ, feed: null, label, controls,
  });
  const nodes = [
    node('panel', 'panel', 0.3, 2.9, 1.6, 'Щит в фальш-стене', null),
    node('jb-living', 'jbox', 4.4, 2.4, 2.45, 'Коробка гостиной', 'c-sockets'),
    node('jb-bath', 'jbox', 2.3, 2.3, 2.45, 'Коробка санузла', 'c-sockets'),
    node('light-kitchen', 'light', 4.4, 1.0, 2.65, 'Свет кухни', 'c-light'),
    node('light-dining', 'light', 4.7, 3.0, 2.65, 'Свет столовой', 'c-light'),
    node('light-living', 'light', 6.4, 3.4, 2.65, 'Свет гостиной', 'c-light', 2),
    node('light-bed', 'light', 2.7, 6.3, 2.65, 'Свет спальни', 'c-light'),
    node('light-corr', 'light', 1.3, 3.9, 2.65, 'Свет коридора', 'c-light'),
    node('light-bath', 'light', 1.3, 1.3, 2.65, 'Свет санузла', 'c-light'),
    node('outlet-kitchen', 'outlet', 2.8, 0.9, 0.3, 'Розетки рабочей зоны h=300', 'c-sockets', 2),
    node('outlet-kitchen2', 'outlet', 4.3, 0.9, 1.0, 'Розетки столешницы h=1000', 'c-sockets', 2),
    node('outlet-fridge', 'outlet', 4.9, 0.9, 0.3, 'Розетка холодильника h=300', 'c-sockets'),
    node('outlet-tv', 'outlet', 6.2, 4.4, 1.3, 'Розетки ТВ h=1300', 'c-sockets', 2),
    node('outlet-living', 'outlet', 6.6, 2.2, 0.3, 'Розетки гостиной h=300', 'c-sockets', 2),
    node('outlet-bed', 'outlet', 1.6, 5.5, 0.3, 'Розетки спальни h=300', 'c-sockets', 2),
    node('outlet-bed2', 'outlet', 3.9, 6.8, 0.7, 'Розетки туалетного столика h=700', 'c-sockets', 2),
    node('outlet-corr', 'outlet', 0.3, 4.9, 0.3, 'Розетка коридора h=300', 'c-sockets'),
    node('outlet-washer', 'outlet', 2.3, 1.7, 1.0, 'Розетка стиральной машины h=1000', 'c-sockets'),
    node('outlet-bath', 'outlet', 1.0, 2.3, 1.0, 'Розетка полотенцесушителя h=1000', 'c-sockets'),
    node('power-cooktop', 'outlet380', 4.3, 0.5, 0.3, 'Варочная панель 7 кВт', 'c-power'),
    node('switch-entry', 'switch', 0.3, 3.4, 0.9, 'Выключатель коридора h=900', 'c-light', 1, [`${prefix}-light-corr`]),
    node('switch-living', 'switch', 2.9, 3.6, 0.9, 'Выключатель гостиной h=900', 'c-light', 1, [`${prefix}-light-living`, `${prefix}-light-dining`]),
    node('switch-kitchen', 'switch', 4.45, 0.9, 0.9, 'Выключатель кухни h=900', 'c-light', 1, [`${prefix}-light-kitchen`]),
    node('switch-bed', 'switch', 1.6, 5.4, 0.9, 'Выключатель спальни h=900', 'c-light', 1, [`${prefix}-light-bed`]),
    node('switch-bath', 'switch', 1.6, 2.4, 0.9, 'Выключатель санузла h=900', 'c-light', 1, [`${prefix}-light-bath`]),
    node('net-tv', 'rj45', 6.35, 4.4, 1.3, 'Интернет ТВ h=1300', 'c-network'),
    node('net-bed', 'rj45', 4.05, 6.8, 0.3, 'Интернет спальни h=300', 'c-network'),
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
      { id: `${prefix}-shaft-bath`, x: 0.3, y: 2.3, area: 0.026, label: 'Шахта санузла' },
      { id: `${prefix}-shaft-kitchen`, x: 2.8, y: 0.3, area: 0.026, label: 'Шахта кухни' },
    ],
    trunks: [],
    names: {},
    riser: { x: 0.3, y: 2.3 },
    col: { x: 0.5, y: 2.3, h: 0.6 },
  };
}

function assignRoomNames(floor: Project['floors'][number]) {
  const { rooms } = buildRooms(floor);
  const roomNames = { ...floor.roomNames };
  for (const room of rooms) {
    const { x, y } = room.centroid;
    const name = x < 2.6 && y < 2.6 ? 'Санузел'
      : x < 2.6 && y < 5.2 ? 'Коридор'
        : y > 5.2 ? 'Спальня'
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