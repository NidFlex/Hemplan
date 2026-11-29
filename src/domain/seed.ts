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
      { id: `${prefix}-sink`, kind: 'sink', x: 0.55, y: 0.55, w: 0.6, h: 0.5, label: 'Мойка кухни', watt: 0 },
      { id: `${prefix}-dw`, kind: 'dw', x: 1.3, y: 0.55, w: 0.6, h: 0.5, label: 'Посудомоечная машина', watt: 1800 },
      { id: `${prefix}-tub`, kind: 'tub', x: 0.55, y: 3.65, w: 1.6, h: 0.7, label: 'Ванна', watt: 0 },
      { id: `${prefix}-wc`, kind: 'wc', x: 0.65, y: 4.55, w: 0.45, h: 0.55, label: 'Унитаз', watt: 0 },
    ]
    : [
      { id: `${prefix}-basin`, kind: 'basin', x: 0.55, y: 0.55, w: 0.5, h: 0.55, label: 'Раковина', watt: 0 },
      { id: `${prefix}-shower`, kind: 'shower', x: 1.25, y: 0.55, w: 0.9, h: 0.9, label: 'Душевая', watt: 0 },
      { id: `${prefix}-washer`, kind: 'washer', x: 0.55, y: 1.7, w: 0.6, h: 0.6, label: 'Стиральная машина', watt: 2000 },
      { id: `${prefix}-wc`, kind: 'wc', x: 1.35, y: 1.7, w: 0.45, h: 0.55, label: 'Унитаз', watt: 0 },
    ];
  const livingItems = index === 0
    ? [
      { id: `${prefix}-fridge`, kind: 'fridge', x: 0.55, y: 1.35, w: 0.65, h: 0.65, label: 'Холодильник', watt: 150 },
      { id: `${prefix}-cooktop`, kind: 'cooktop', x: 1.95, y: 0.62, w: 0.65, h: 0.55, label: 'Варочная панель', watt: 7000 },
      { id: `${prefix}-sofa`, kind: 'sofa', x: 4.2, y: 1.2, w: 2, h: 0.9, label: 'Диван', watt: 0 },
      { id: `${prefix}-table`, kind: 'desk', x: 5.1, y: 4.1, w: 1.4, h: 0.7, label: 'Обеденный стол', watt: 0 },
    ]
    : [
      { id: `${prefix}-bed`, kind: 'bed', x: 4.2, y: 1.15, w: 2, h: 1.6, label: 'Кровать', watt: 0 },
      { id: `${prefix}-desk`, kind: 'desk', x: 5.1, y: 4.15, w: 1.4, h: 0.7, label: 'Рабочий стол', watt: 0 },
      { id: `${prefix}-oven`, kind: 'oven', x: 2.1, y: 2.4, w: 0.6, h: 0.6, label: 'Духовой шкаф', watt: 3000 },
      { id: `${prefix}-wardrobe`, kind: 'wardrobe', x: 6.65, y: 1.2, w: 0.8, h: 1.8, label: 'Шкаф', watt: 0 },
    ];

  const nodes = [
    { id: `${prefix}-panel`, type: 'panel', x: 0.35, y: 0.35, h: 1.6, label: `Щит · этаж ${index + 1}` },
    { id: `${prefix}-jb-light`, type: 'jbox', x: 2.5, y: 0.55, h: 2.2, circ: 'c-light', label: 'Коробка освещения' },
    { id: `${prefix}-jb-socket`, type: 'jbox', x: 4.1, y: 2.6, h: 2.2, circ: 'c-sockets', label: 'Коробка розеток' },
    { id: `${prefix}-light`, type: 'light', x: 5.15, y: 2.3, h: 2.65, n: 2, circ: 'c-light', label: 'Потолочный свет' },
    { id: `${prefix}-outlet-kitchen`, type: 'outlet', x: 2.8, y: 1.05, h: 0.3, circ: 'c-sockets', label: 'Розетка рабочей зоны' },
    { id: `${prefix}-outlet-room`, type: 'outlet', x: 6.6, y: 3.45, h: 0.3, n: 2, circ: 'c-sockets', label: 'Розетки комнаты' },
    { id: `${prefix}-power`, type: 'outlet380', x: 2.75, y: 1.3, h: 0.3, circ: 'c-power', label: index === 0 ? 'Варочная панель 7 кВт' : 'Духовой шкаф' },
    { id: `${prefix}-network`, type: 'rj45', x: 6.5, y: 3.8, h: 0.3, circ: 'c-network', label: 'Интернет' },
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
      { id: `${prefix}-wall-mid-a`, a: { x: 3.25, y: 0 }, b: { x: 3.25, y: 2.35 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: `${prefix}-wall-mid-b`, a: { x: 3.25, y: 3.25 }, b: { x: 3.25, y: 6 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: `${prefix}-wall-bath-n`, a: { x: 0.2, y: 3.1 }, b: { x: 2.2, y: 3.1 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: `${prefix}-wall-bath-e`, a: { x: 2.2, y: 3.1 }, b: { x: 2.2, y: 5.4 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: `${prefix}-wall-bath-s`, a: { x: 2.2, y: 5.4 }, b: { x: 0.2, y: 5.4 }, t: 0.12, kind: 'part', h: 2.7 },
    ],
    opens: [
      { id: `${prefix}-window-1`, wall: `${prefix}-wall-n`, type: 'window', off: 4.8, w: 1.4, h: 1.4, sill: 0.85 },
      { id: `${prefix}-window-2`, wall: `${prefix}-wall-s`, type: 'window', off: 4.9, w: 1.3, h: 1.4, sill: 0.85 },
      { id: `${prefix}-bath-door`, wall: `${prefix}-wall-bath-e`, type: 'door', off: 1.2, w: 0.75, h: 2.05, sill: 0 },
    ],
    items: [...wetFixtures, ...livingItems],
    nodes,
    links: [],
    circs: [],
    wn: [],
    vn: [],
    shafts: [
      { id: `${prefix}-shaft-bath`, x: 0.3, y: 2.8, area: 0.026, label: 'Вытяжная шахта санузла' },
      { id: `${prefix}-shaft-kitchen`, x: 0.3, y: 2.4, area: 0.026, label: 'Вытяжная шахта кухни' },
    ],
    trunks: [],
    names: {},
    riser: { x: 0.35, y: 2.75 },
    col: { x: 0.4, y: 2.5, h: 0.6 },
  };
}

function assignRoomNames(floor: Project['floors'][number], floorIndex: number) {
  const { rooms } = buildRooms(floor);
  const roomNames = { ...floor.roomNames };
  for (const room of rooms) {
    const name = floorIndex === 0
      ? room.centroid.x < 3 ? 'Санузел' : 'Кухня-гостиная'
      : room.centroid.x < 3 ? 'Санузел' : 'Спальня';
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
