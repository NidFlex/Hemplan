import { autoVentilationNodes, autoWaterNodes } from './engineering';
import { buildRooms } from './geometry';
import { migrateProject } from './migrations';
import { autoLinkFloor } from './network';
import { buildTrunks } from './trunks';
import type { Project } from './types';

function createFloor(index: number) {
  const floorId = `floor-${index + 1}`;
  const prefix = `f${index + 1}`;
  const wetFixtures = index === 0
    ? [
      { id: `${prefix}-sink`, kind: 'sink', x: 0.25, y: 0.25, w: 0.6, h: 0.5, label: 'Мойка кухни', watt: 0 },
      { id: `${prefix}-dw`, kind: 'dw', x: 0.95, y: 0.25, w: 0.6, h: 0.5, label: 'Посудомоечная машина', watt: 1800 },
      { id: `${prefix}-tub`, kind: 'tub', x: 0.25, y: 4.9, w: 1.6, h: 0.7, label: 'Ванна', watt: 0 },
      { id: `${prefix}-wc`, kind: 'wc', x: 0.3, y: 3.35, w: 0.45, h: 0.55, label: 'Унитаз', watt: 0 },
      { id: `${prefix}-basin`, kind: 'basin', x: 1.4, y: 3.3, w: 0.5, h: 0.55, label: 'Раковина', watt: 0 },
      { id: `${prefix}-washer`, kind: 'washer', x: 1.6, y: 5.2, w: 0.6, h: 0.6, label: 'Стиральная машина', watt: 2000 },
    ]
    : [
      { id: `${prefix}-basin`, kind: 'basin', x: 0.25, y: 3.3, w: 0.5, h: 0.55, label: 'Раковина', watt: 0 },
      { id: `${prefix}-shower`, kind: 'shower', x: 1.2, y: 3.3, w: 0.9, h: 0.9, label: 'Душевая', watt: 0 },
      { id: `${prefix}-washer`, kind: 'washer', x: 0.3, y: 5.2, w: 0.6, h: 0.6, label: 'Стиральная машина', watt: 2000 },
      { id: `${prefix}-wc`, kind: 'wc', x: 1.5, y: 5.2, w: 0.45, h: 0.55, label: 'Унитаз', watt: 0 },
    ];
  const livingItems = index === 0
    ? [
      { id: `${prefix}-fridge`, kind: 'fridge', x: 1.75, y: 0.25, w: 0.65, h: 0.65, label: 'Холодильник', watt: 150 },
      { id: `${prefix}-cooktop`, kind: 'cooktop', x: 0.25, y: 1.15, w: 0.6, h: 0.55, z0: 0.85, ih: 0.9, label: 'Варочная панель', watt: 7000 },
      { id: `${prefix}-oven`, kind: 'oven', x: 0.25, y: 1.15, w: 0.6, h: 0.6, z0: 0.25, ih: 0.85, label: 'Духовой шкаф', watt: 3000 },
      { id: `${prefix}-hall-wardrobe`, kind: 'wardrobe', x: 2.8, y: 0.25, w: 1.2, h: 0.6, label: 'Шкаф прихожей', watt: 0 },
      { id: `${prefix}-sofa`, kind: 'sofa', x: 5.0, y: 2.3, w: 2, h: 0.9, label: 'Диван', watt: 0 },
      { id: `${prefix}-table`, kind: 'desk', x: 5.3, y: 4.4, w: 1.4, h: 0.7, label: 'Обеденный стол', watt: 0 },
      { id: `${prefix}-tvset`, kind: 'tvset', x: 7.6, y: 2.2, w: 0.1, h: 1.25, label: 'Телевизор', watt: 150 },
    ]
    : [
      { id: `${prefix}-office-desk`, kind: 'desk', x: 0.3, y: 0.3, w: 1.4, h: 0.7, label: 'Рабочий стол', watt: 0 },
      { id: `${prefix}-commode`, kind: 'commode', x: 1.9, y: 0.3, w: 0.6, h: 0.45, label: 'Комод', watt: 0 },
      { id: `${prefix}-hall-wardrobe`, kind: 'wardrobe', x: 2.8, y: 0.25, w: 1.2, h: 0.6, label: 'Шкаф прихожей', watt: 0 },
      { id: `${prefix}-bed`, kind: 'bed', x: 5.0, y: 1.0, w: 2, h: 1.6, label: 'Кровать', watt: 0 },
      { id: `${prefix}-desk`, kind: 'desk', x: 4.6, y: 4.6, w: 1.4, h: 0.7, label: 'Туалетный столик', watt: 0 },
      { id: `${prefix}-wardrobe`, kind: 'wardrobe', x: 6.9, y: 4.3, w: 0.8, h: 1.4, label: 'Шкаф спальни', watt: 0 },
    ];

  const nodes = [
    { id: `${prefix}-panel`, type: 'panel', x: 3.5, y: 0.35, h: 1.6, label: `Щит · этаж ${index + 1}` },
    { id: `${prefix}-jb-light`, type: 'jbox', x: 3.5, y: 2.6, h: 2.45, circ: 'c-light', label: 'Коробка освещения' },
    { id: `${prefix}-jb-socket`, type: 'jbox', x: 4.7, y: 2.6, h: 2.2, circ: 'c-sockets', label: 'Коробка розеток' },
    { id: `${prefix}-light-room`, type: 'light', x: 1.3, y: 1.5, h: 2.65, circ: 'c-light', label: index === 0 ? 'Свет кухни' : 'Свет кабинета' },
    { id: `${prefix}-light-living`, type: 'light', x: 6.2, y: 3.0, h: 2.65, n: 2, circ: 'c-light', label: index === 0 ? 'Свет гостиной' : 'Свет спальни' },
    { id: `${prefix}-light-hall`, type: 'light', x: 3.5, y: 4.6, h: 2.65, circ: 'c-light', label: 'Свет коридора' },
    { id: `${prefix}-light-bath`, type: 'light', x: 1.3, y: 4.4, h: 2.65, circ: 'c-light', label: 'Свет санузла' },
    { id: `${prefix}-outlet-room`, type: 'outlet', x: 0.35, y: 0.9, h: 0.3, circ: 'c-sockets', label: index === 0 ? 'Розетка рабочей зоны' : 'Розетка кабинета' },
    { id: `${prefix}-outlet-room2`, type: 'outlet', x: 2.2, y: 0.35, h: 0.3, circ: 'c-sockets', label: 'Розетка у холодильника' },
    { id: `${prefix}-outlet-living`, type: 'outlet', x: 4.6, y: 1.0, h: 0.3, n: 2, circ: 'c-sockets', label: 'Розетки ТВ-зоны' },
    { id: `${prefix}-outlet-living2`, type: 'outlet', x: 7.6, y: 4.6, h: 0.3, n: 2, circ: 'c-sockets', label: 'Розетки у окна' },
    { id: `${prefix}-outlet-hall`, type: 'outlet', x: 3.0, y: 5.6, h: 0.3, circ: 'c-sockets', label: 'Розетка коридора' },
    { id: `${prefix}-outlet-bath`, type: 'outlet', x: 1.9, y: 3.35, h: 0.3, circ: 'c-sockets', label: 'Розетка стиральной машины' },
    { id: `${prefix}-power`, type: 'outlet380', x: 0.6, y: 1.45, h: 0.3, circ: 'c-power', label: 'Варочная панель 7 кВт' },
    { id: `${prefix}-network`, type: 'rj45', x: 7.6, y: 3.6, h: 0.3, circ: 'c-network', label: 'Интернет' },
    { id: `${prefix}-tv`, type: 'tv', x: 7.5, y: 2.8, h: 1.0, circ: 'c-network', label: 'ТВ-антенна' },
  ];

  return {
    id: floorId,
    name: `Этаж ${index + 1}`,
    level: index,
    elevation: index * 3,
    walls: [
      { id: `${prefix}-wall-n`, a: { x: 0, y: 0 }, b: { x: 8, y: 0 }, t: 0.2, kind: 'ext', h: 2.7 },
      { id: `${prefix}-wall-e`, a: { x: 8, y: 0 }, b: { x: 8, y: 6 }, t: 0.2, kind: 'ext', h: 2.7 },
      { id: `${prefix}-wall-s`, a: { x: 8, y: 6 }, b: { x: 0, y: 6 }, t: 0.2, kind: 'ext', h: 2.7 },
      { id: `${prefix}-wall-w`, a: { x: 0, y: 6 }, b: { x: 0, y: 0 }, t: 0.2, kind: 'ext', h: 2.7 },
      { id: `${prefix}-wall-v1`, a: { x: 2.6, y: 0 }, b: { x: 2.6, y: 6 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: `${prefix}-wall-v2`, a: { x: 4.4, y: 0 }, b: { x: 4.4, y: 6 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: `${prefix}-wall-h1`, a: { x: 0, y: 3 }, b: { x: 2.6, y: 3 }, t: 0.12, kind: 'part', h: 2.7 },
    ],
    opens: [
      { id: `${prefix}-window-n-room`, wall: `${prefix}-wall-n`, type: 'window', off: 1.3, w: 1.2, h: 1.4, sill: 0.85 },
      { id: `${prefix}-window-n-living`, wall: `${prefix}-wall-n`, type: 'window', off: 5.9, w: 1.6, h: 1.4, sill: 0.85 },
      { id: `${prefix}-window-s-living`, wall: `${prefix}-wall-s`, type: 'window', off: 2.1, w: 1.6, h: 1.4, sill: 0.85 },
      { id: `${prefix}-window-s-bath`, wall: `${prefix}-wall-s`, type: 'window', off: 6.7, w: 0.9, h: 1.2, sill: 1.1 },
      { id: `${prefix}-door-room`, wall: `${prefix}-wall-v1`, type: 'door', off: 1.4, w: 0.8, h: 2.05, sill: 0 },
      { id: `${prefix}-door-bath`, wall: `${prefix}-wall-v1`, type: 'door', off: 4.6, w: 0.75, h: 2.05, sill: 0 },
      { id: `${prefix}-door-living`, wall: `${prefix}-wall-v2`, type: 'door', off: 3.0, w: 1.0, h: 2.05, sill: 0 },
      { id: `${prefix}-door-entry`, wall: `${prefix}-wall-s`, type: 'door', off: 4.5, w: 0.9, h: 2.05, sill: 0 },
    ],
    items: [...wetFixtures, ...livingItems],
    nodes,
    links: [],
    circs: [],
    wn: [],
    vn: [],
    shafts: [
      { id: `${prefix}-shaft-bath`, x: 0.3, y: 5.7, area: 0.026, label: 'Вытяжная шахта санузла' },
      { id: `${prefix}-shaft-room`, x: 0.3, y: 2.7, area: 0.026, label: index === 0 ? 'Вытяжная шахта кухни' : 'Вытяжная шахта кабинета' },
    ],
    trunks: [],
    names: {},
    riser: { x: 0.35, y: 5.6 },
    col: { x: 0.4, y: 5.3, h: 0.6 },
  };
}

function assignRoomNames(floor: Project['floors'][number], floorIndex: number) {
  const { rooms } = buildRooms(floor);
  const roomNames = { ...floor.roomNames };
  for (const room of rooms) {
    const name = room.centroid.x < 2.6
      ? room.centroid.y < 3 ? (floorIndex === 0 ? 'Кухня' : 'Кабинет') : 'Санузел'
      : room.centroid.x < 4.4
        ? 'Коридор'
        : floorIndex === 0 ? 'Гостиная' : 'Спальня';
    roomNames[room.key] = name;
  }
  return { ...floor, roomNames };
}

export function createStarterProject(): Project {
  const now = new Date().toISOString();
  const migrated = migrateProject({
    doc: {
      name: 'Демо-проект · двухуровневая квартира 96 м²',
      floors: [createFloor(0), createFloor(1)],
      circuits: [
        { id: 'c-light', tag: 'QF1', name: 'Освещение этажей', kind: 'light', amp: 10, cable: '3x1.5', phase: 1 },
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

  const floors = migrated.floors.map((sourceFloor, index) => {
    const namedFloor = assignRoomNames(sourceFloor, index);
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