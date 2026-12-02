import { autoVentilationNodes, autoWaterNodes } from './engineering';
import { buildRooms } from './geometry';
import { migrateProject } from './migrations';
import { autoLinkFloor } from './network';
import { buildTrunks } from './trunks';
import type { Project } from './types';

const wood = '#b98a52';
const fabric = '#5c7ca8';
const white = '#dde3ec';
const green = '#57a85f';
const rug = '#6e5b44';
const metal = '#8fa0bd';
const dark = '#2e3542';

type ItemSeed = {
  id: string; kind: string; x: number; y: number; w: number; h: number; label: string;
  watt?: number; z0?: number; z1?: number; color?: string; back?: number;
};

function createFloor(index: number) {
  const floorId = `floor-${index + 1}`;
  const prefix = `f${index + 1}`;
  const item = (id: string, kind: string, x: number, y: number, w: number, h: number, label: string, extra: Partial<ItemSeed> = {}): ItemSeed => ({
    id: `${prefix}-${id}`, kind, x, y, w, h, label, ...extra,
  });

  const walls = index === 0
    ? [
      { id: `${prefix}-n`, a: { x: 0, y: 0 }, b: { x: 8.2, y: 0 }, t: 0.25, kind: 'ext', h: 2.7 },
      { id: `${prefix}-w`, a: { x: 0, y: 8.2 }, b: { x: 0, y: 0 }, t: 0.25, kind: 'ext', h: 2.7 },
      { id: `${prefix}-s`, a: { x: 8.2, y: 8.2 }, b: { x: 0, y: 8.2 }, t: 0.25, kind: 'ext', h: 2.7 },
      { id: `${prefix}-terrace`, a: { x: 8.2, y: 0 }, b: { x: 8.2, y: 8.2 }, t: 0.25, kind: 'ext', h: 2.7 },
      { id: `${prefix}-rail-n`, a: { x: 8.2, y: 0 }, b: { x: 10.4, y: 0 }, t: 0.1, kind: 'part', h: 1.1 },
      { id: `${prefix}-rail-e`, a: { x: 10.4, y: 0 }, b: { x: 10.4, y: 8.2 }, t: 0.1, kind: 'part', h: 1.1 },
      { id: `${prefix}-rail-s`, a: { x: 10.4, y: 8.2 }, b: { x: 8.2, y: 8.2 }, t: 0.1, kind: 'part', h: 1.1 },
      { id: `${prefix}-v1`, a: { x: 2.2, y: 0 }, b: { x: 2.2, y: 8.2 }, t: 0.12, kind: 'int', h: 2.7 },
      { id: `${prefix}-h1`, a: { x: 0, y: 5.2 }, b: { x: 2.2, y: 5.2 }, t: 0.12, kind: 'int', h: 2.7 },
    ]
    : [
      { id: `${prefix}-n`, a: { x: 0, y: 0 }, b: { x: 10.4, y: 0 }, t: 0.25, kind: 'ext', h: 2.7 },
      { id: `${prefix}-e`, a: { x: 10.4, y: 0 }, b: { x: 10.4, y: 8.2 }, t: 0.25, kind: 'ext', h: 2.7 },
      { id: `${prefix}-s`, a: { x: 10.4, y: 8.2 }, b: { x: 0, y: 8.2 }, t: 0.25, kind: 'ext', h: 2.7 },
      { id: `${prefix}-w`, a: { x: 0, y: 8.2 }, b: { x: 0, y: 0 }, t: 0.25, kind: 'ext', h: 2.7 },
      { id: `${prefix}-v1`, a: { x: 2.6, y: 1.4 }, b: { x: 2.6, y: 8.2 }, t: 0.12, kind: 'int', h: 2.7 },
      { id: `${prefix}-hn`, a: { x: 2.6, y: 1.4 }, b: { x: 10.4, y: 1.4 }, t: 0.12, kind: 'int', h: 2.7 },
      { id: `${prefix}-v2`, a: { x: 6.8, y: 1.4 }, b: { x: 6.8, y: 8.2 }, t: 0.12, kind: 'int', h: 2.7 },
      { id: `${prefix}-hm`, a: { x: 2.6, y: 5 }, b: { x: 6.8, y: 5 }, t: 0.12, kind: 'int', h: 2.7 },
      { id: `${prefix}-vb`, a: { x: 4.6, y: 5 }, b: { x: 4.6, y: 8.2 }, t: 0.12, kind: 'int', h: 2.7 },
      { id: `${prefix}-hs`, a: { x: 6.8, y: 5 }, b: { x: 10.4, y: 5 }, t: 0.12, kind: 'int', h: 2.7 },
    ];

  const opens = index === 0
    ? [
      { id: `${prefix}-entry`, wall: `${prefix}-n`, type: 'door', off: 1.1, w: 1.0, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Входная' },
      { id: `${prefix}-win-n`, wall: `${prefix}-n`, type: 'window', off: 5.6, w: 2.4, h: 1.5, sill: 0.85 },
      { id: `${prefix}-win-s`, wall: `${prefix}-s`, type: 'window', off: 3.4, w: 2.4, h: 1.5, sill: 0.85 },
      { id: `${prefix}-win-w`, wall: `${prefix}-w`, type: 'window', off: 6.6, w: 1.2, h: 1.4, sill: 0.9 },
      { id: `${prefix}-door-living`, wall: `${prefix}-v1`, type: 'door', off: 1.6, w: 0.9, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Гостиная' },
      { id: `${prefix}-door-wc`, wall: `${prefix}-h1`, type: 'door', off: 1.1, w: 0.75, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Санузел' },
      { id: `${prefix}-terrace-door`, wall: `${prefix}-terrace`, type: 'slide', off: 4.0, w: 1.8, h: 2.1, sill: 0, side: 1, label: 'Выход на террасу' },
    ]
    : [
      { id: `${prefix}-win-master`, wall: `${prefix}-n`, type: 'window', off: 4.6, w: 1.8, h: 1.5, sill: 0.85 },
      { id: `${prefix}-win-bed2`, wall: `${prefix}-n`, type: 'window', off: 8.6, w: 1.6, h: 1.5, sill: 0.85 },
      { id: `${prefix}-win-bath`, wall: `${prefix}-s`, type: 'window', off: 6.8, w: 1.2, h: 1.2, sill: 1.1 },
      { id: `${prefix}-win-study`, wall: `${prefix}-s`, type: 'window', off: 5.0, w: 1.0, h: 1.4, sill: 0.9 },
      { id: `${prefix}-win-w`, wall: `${prefix}-w`, type: 'window', off: 6.6, w: 1.2, h: 1.4, sill: 0.9 },
      { id: `${prefix}-door-master`, wall: `${prefix}-hn`, type: 'door', off: 2.0, w: 0.9, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Мастер-спальня' },
      { id: `${prefix}-door-bed2`, wall: `${prefix}-hn`, type: 'door', off: 6.0, w: 0.9, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Спальня 2' },
      { id: `${prefix}-door-bath`, wall: `${prefix}-hm`, type: 'door', off: 1.0, w: 0.8, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Ванная' },
      { id: `${prefix}-door-study`, wall: `${prefix}-hm`, type: 'door', off: 3.2, w: 0.8, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Кабинет' },
      { id: `${prefix}-door-wardrobe`, wall: `${prefix}-hs`, type: 'door', off: 1.8, w: 0.8, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Гардеробная' },
    ];

  const items: ItemSeed[] = index === 0
    ? [
      item('hall-wardrobe', 'wardrobe', 0.25, 0.25, 1.6, 0.6, 'Шкаф прихожей', { color: wood }),
      item('hall-bench', 'desk', 0.25, 0.95, 1.2, 0.4, 'Банкетка', { color: wood, z1: 0.45 }),
      item('hall-plant', 'plant', 1.6, 4.7, 0.4, 0.4, 'Растение', { color: green }),
      item('stairs', 'stairs', 0.3, 2.6, 1.2, 2.4, 'Лестница на 2 этаж', { color: wood, z1: 3.0 }),
      item('wc-bowl', 'wc', 0.3, 5.5, 0.45, 0.6, 'Унитаз', { color: white }),
      item('wc-basin', 'basin', 1.3, 5.5, 0.55, 0.5, 'Раковина', { color: white }),
      item('wc-washer', 'washer', 0.3, 6.4, 0.6, 0.6, 'Стиральная машина', { color: white, watt: 2000 }),
      item('sink', 'sink', 2.5, 0.25, 0.6, 0.6, 'Мойка кухни', { color: metal }),
      item('dw', 'dw', 3.2, 0.25, 0.6, 0.6, 'Посудомоечная машина', { color: white, watt: 1800 }),
      item('cooktop', 'cooktop', 3.9, 0.25, 0.6, 0.55, 'Варочная панель', { color: dark, watt: 7000, z0: 0.85, z1: 0.9 }),
      item('oven', 'oven', 3.9, 0.25, 0.6, 0.6, 'Духовой шкаф', { color: dark, watt: 3000, z0: 0.25, z1: 0.85 }),
      item('fridge', 'fridge', 4.6, 0.25, 0.65, 0.65, 'Холодильник', { color: white, watt: 150 }),
      item('island', 'counter', 3.0, 1.6, 1.8, 0.9, 'Кухонный остров', { color: wood, z1: 0.95 }),
      item('stool-1', 'stool', 3.2, 2.7, 0.4, 0.4, 'Барный стул', { color: wood }),
      item('stool-2', 'stool', 3.8, 2.7, 0.4, 0.4, 'Барный стул', { color: wood }),
      item('stool-3', 'stool', 4.4, 2.7, 0.4, 0.4, 'Барный стул', { color: wood }),
      item('dining-table', 'desk', 5.6, 1.4, 1.8, 0.9, 'Обеденный стол', { color: wood }),
      item('dining-chair-1', 'chair', 5.7, 0.8, 0.4, 0.4, 'Стул', { color: wood }),
      item('dining-chair-2', 'chair', 6.3, 0.8, 0.4, 0.4, 'Стул', { color: wood }),
      item('dining-chair-3', 'chair', 6.9, 0.8, 0.4, 0.4, 'Стул', { color: wood }),
      item('dining-chair-4', 'chair', 5.7, 2.5, 0.4, 0.4, 'Стул', { color: wood }),
      item('dining-chair-5', 'chair', 6.3, 2.5, 0.4, 0.4, 'Стул', { color: wood }),
      item('dining-chair-6', 'chair', 6.9, 2.5, 0.4, 0.4, 'Стул', { color: wood }),
      item('rug', 'rug', 5.0, 4.2, 3.2, 2.6, 'Ковёр гостиной', { color: rug, z1: 0.02 }),
      item('sofa', 'sofa', 5.4, 4.6, 2.4, 1.0, 'Диван', { color: fabric, back: 0.26 }),
      item('coffee-table', 'desk', 6.0, 6.0, 1.2, 0.6, 'Журнальный стол', { color: wood, z1: 0.45 }),
      item('armchair', 'chair', 5.0, 6.2, 0.8, 0.8, 'Кресло', { color: fabric }),
      item('tv', 'tvset', 7.9, 4.7, 0.12, 1.6, 'Телевизор', { color: dark, watt: 150 }),
      item('living-plant', 'plant', 7.5, 7.5, 0.5, 0.5, 'Растение', { color: green }),
      item('floor-lamp', 'lamp', 4.6, 7.4, 0.35, 0.35, 'Торшер', { color: metal, watt: 60 }),
      item('terrace-lounge-1', 'chair', 8.6, 1.0, 0.7, 1.8, 'Шезлонг', { color: fabric }),
      item('terrace-lounge-2', 'chair', 9.5, 1.0, 0.7, 1.8, 'Шезлонг', { color: fabric }),
      item('terrace-table', 'desk', 9.0, 3.4, 0.8, 0.8, 'Столик террасы', { color: wood }),
      item('terrace-plant-1', 'plant', 8.5, 7.4, 0.5, 0.5, 'Растение', { color: green }),
      item('terrace-plant-2', 'plant', 9.7, 7.4, 0.5, 0.5, 'Растение', { color: green }),
    ]
    : [
      item('console', 'desk', 0.25, 0.3, 1.4, 0.4, 'Консоль', { color: wood, z1: 0.8 }),
      item('stairs', 'stairs', 0.3, 5.5, 1.2, 2.4, 'Лестница на 1 этаж', { color: wood, z1: 3.0 }),
      item('hall-plant', 'plant', 2.0, 7.6, 0.4, 0.4, 'Растение', { color: green }),
      item('master-bed', 'bed', 3.6, 1.8, 1.8, 2.0, 'Кровать master', { color: fabric, z1: 0.65 }),
      item('master-night-1', 'commode', 3.1, 1.8, 0.45, 0.45, 'Тумба', { color: wood }),
      item('master-night-2', 'commode', 5.5, 1.8, 0.45, 0.45, 'Тумба', { color: wood }),
      item('master-wardrobe', 'wardrobe', 2.9, 4.3, 2.4, 0.6, 'Шкаф master', { color: wood }),
      item('master-bench', 'chair', 3.8, 3.95, 1.4, 0.35, 'Банкетка', { color: fabric }),
      item('bath-tub', 'tub', 2.8, 7.2, 1.6, 0.75, 'Ванна', { color: white }),
      item('bath-wc', 'wc', 2.8, 5.3, 0.45, 0.6, 'Унитаз', { color: white }),
      item('bath-basin', 'basin', 3.7, 5.3, 0.55, 0.5, 'Раковина', { color: white }),
      item('study-desk', 'desk', 4.9, 5.3, 1.4, 0.7, 'Рабочий стол', { color: wood }),
      item('study-chair', 'chair', 5.3, 6.2, 0.45, 0.45, 'Кресло', { color: fabric }),
      item('study-shelf', 'wardrobe', 4.9, 7.4, 1.6, 0.45, 'Стеллаж', { color: wood }),
      item('bed2-bed', 'bed', 7.4, 1.8, 1.6, 2.0, 'Кровать', { color: fabric, z1: 0.65 }),
      item('bed2-night-1', 'commode', 7.0, 1.8, 0.4, 0.4, 'Тумба', { color: wood }),
      item('bed2-night-2', 'commode', 9.1, 1.8, 0.4, 0.4, 'Тумба', { color: wood }),
      item('bed2-wardrobe', 'wardrobe', 7.0, 4.3, 2.2, 0.6, 'Шкаф', { color: wood }),
      item('wardrobe-run-1', 'wardrobe', 7.0, 5.3, 2.6, 0.6, 'Гардеробная секция 1', { color: wood }),
      item('wardrobe-run-2', 'wardrobe', 7.0, 6.2, 2.6, 0.6, 'Гардеробная секция 2', { color: wood }),
      item('wardrobe-commode', 'commode', 9.7, 5.3, 0.5, 1.2, 'Комод', { color: wood }),
    ];

  const node = (id: string, kind: string, x: number, y: number, h: number, label: string, circ: string | null, count = 1) => ({
    id: `${prefix}-${id}`, type: kind, x, y, h, n: count, circ, feed: null, label,
  });
  const nodes = index === 0
    ? [
      node('panel', 'panel', 0.35, 0.35, 1.6, 'Щит этажа 1', null),
      node('jb-hall', 'jbox', 1.9, 1.5, 2.45, 'Коробка прихожей', 'c-sockets'),
      node('jb-living', 'jbox', 5.0, 3.2, 2.45, 'Коробка гостиной', 'c-sockets'),
      node('light-hall', 'light', 1.1, 1.7, 2.65, 'Свет прихожей', 'c-light'),
      node('light-wc', 'light', 1.1, 6.6, 2.65, 'Свет санузла', 'c-light'),
      node('light-stairs', 'light', 1.1, 3.8, 2.65, 'Свет лестницы', 'c-light'),
      node('light-kitchen', 'light', 3.6, 1.6, 2.65, 'Свет кухни', 'c-light'),
      node('light-dining', 'light', 6.5, 1.8, 2.65, 'Свет столовой', 'c-light'),
      node('light-living', 'light', 6.4, 5.4, 2.65, 'Свет гостиной', 'c-light', 2),
      node('light-terrace', 'light', 9.3, 4.0, 2.4, 'Свет террасы', 'c-light'),
      node('outlet-hall', 'outlet', 2.0, 1.0, 0.3, 'Розетка прихожей', 'c-sockets'),
      node('outlet-wc', 'outlet', 1.9, 6.9, 0.3, 'Розетка стиральной машины', 'c-sockets'),
      node('outlet-kitchen', 'outlet', 2.45, 1.0, 0.3, 'Розетки рабочей зоны', 'c-sockets', 2),
      node('outlet-kitchen2', 'outlet', 4.3, 0.35, 0.3, 'Розетка холодильника', 'c-sockets'),
      node('outlet-dining', 'outlet', 5.4, 0.35, 0.3, 'Розетки столовой', 'c-sockets', 2),
      node('outlet-living', 'outlet', 5.2, 7.9, 0.3, 'Розетки гостиной', 'c-sockets', 2),
      node('outlet-living2', 'outlet', 7.9, 6.9, 0.3, 'Розетки ТВ-зоны', 'c-sockets', 2),
      node('outlet-terrace', 'outlet', 8.5, 7.9, 0.3, 'Розетка террасы', 'c-sockets'),
      node('outlet-stairs', 'outlet', 0.35, 2.2, 0.3, 'Розетка лестницы', 'c-sockets'),
      node('power-cooktop', 'outlet380', 4.2, 0.9, 0.3, 'Варочная панель 7 кВт', 'c-power'),
      node('switch-hall', 'switch', 1.9, 0.4, 0.9, 'Выключатель прихожей', 'c-light'),
      node('switch-living', 'switch', 2.5, 1.3, 0.9, 'Выключатель гостиной', 'c-light'),
      node('switch-terrace', 'switch', 7.9, 3.7, 0.9, 'Выключатель террасы', 'c-light'),
      node('net-living', 'rj45', 7.9, 5.9, 0.3, 'Интернет ТВ-зоны', 'c-network'),
    ]
    : [
      node('panel', 'panel', 0.35, 0.35, 1.6, 'Щит этажа 2', null),
      node('jb-hall', 'jbox', 1.9, 2.6, 2.45, 'Коробка холла', 'c-sockets'),
      node('light-hall', 'light', 1.3, 2.0, 2.65, 'Свет холла', 'c-light'),
      node('light-stairs', 'light', 1.1, 6.7, 2.65, 'Свет лестницы', 'c-light'),
      node('light-master', 'light', 4.7, 3.0, 2.65, 'Свет master', 'c-light'),
      node('light-bath', 'light', 3.6, 6.6, 2.65, 'Свет ванной', 'c-light'),
      node('light-study', 'light', 5.7, 6.6, 2.65, 'Свет кабинета', 'c-light'),
      node('light-bed2', 'light', 8.6, 3.0, 2.65, 'Свет спальни 2', 'c-light'),
      node('light-wardrobe', 'light', 8.6, 6.6, 2.65, 'Свет гардеробной', 'c-light'),
      node('outlet-hall', 'outlet', 0.35, 3.0, 0.3, 'Розетка холла', 'c-sockets'),
      node('outlet-master', 'outlet', 2.9, 1.7, 0.3, 'Розетки master', 'c-sockets', 2),
      node('outlet-master2', 'outlet', 6.3, 4.6, 0.3, 'Розетки master', 'c-sockets', 2),
      node('outlet-bed2', 'outlet', 7.0, 1.7, 0.3, 'Розетки спальни 2', 'c-sockets', 2),
      node('outlet-bed22', 'outlet', 10.0, 4.6, 0.3, 'Розетки спальни 2', 'c-sockets', 2),
      node('outlet-study', 'outlet', 4.9, 7.9, 0.3, 'Розетки кабинета', 'c-sockets', 2),
      node('outlet-bath', 'outlet', 4.2, 5.3, 0.3, 'Розетка ванной', 'c-sockets'),
      node('outlet-wardrobe', 'outlet', 7.0, 7.9, 0.3, 'Розетка гардеробной', 'c-sockets'),
      node('switch-hall', 'switch', 2.3, 0.4, 0.9, 'Выключатель холла', 'c-light'),
      node('switch-master', 'switch', 2.9, 3.0, 0.9, 'Выключатель master', 'c-light'),
      node('switch-bed2', 'switch', 8.6, 1.7, 0.9, 'Выключатель спальни 2', 'c-light'),
      node('net-master', 'rj45', 6.3, 1.7, 0.3, 'Интернет master', 'c-network'),
      node('net-study', 'rj45', 6.3, 7.9, 0.3, 'Интернет кабинета', 'c-network'),
    ];

  return {
    id: floorId,
    name: index === 0 ? 'Этаж 1 · гостиная и терраса' : 'Этаж 2 · спальни',
    level: index,
    elevation: index * 3,
    walls,
    opens,
    items,
    nodes,
    links: [],
    circs: [],
    wn: [],
    vn: [],
    shafts: index === 0
      ? [
        { id: `${prefix}-shaft-wc`, x: 0.3, y: 7.7, area: 0.026, label: 'Шахта санузла' },
        { id: `${prefix}-shaft-kitchen`, x: 2.4, y: 0.35, area: 0.026, label: 'Шахта кухни' },
      ]
      : [
        { id: `${prefix}-shaft-bath`, x: 2.9, y: 7.9, area: 0.026, label: 'Шахта ванной' },
      ],
    trunks: [],
    names: {},
    riser: index === 0 ? { x: 0.35, y: 7.7 } : { x: 2.9, y: 7.9 },
    col: index === 0 ? { x: 0.45, y: 7.4, h: 0.6 } : { x: 3.2, y: 7.7, h: 0.6 },
  };
}

function assignRoomNames(floor: Project['floors'][number], floorIndex: number) {
  const { rooms } = buildRooms(floor);
  const roomNames = { ...floor.roomNames };
  for (const room of rooms) {
    let name: string;
    if (floorIndex === 0) {
      name = room.centroid.x > 8.2 ? 'Терраса'
        : room.centroid.x < 2.2
          ? room.centroid.y < 5.2 ? 'Прихожая и лестница' : 'Санузел гостевой'
          : 'Кухня-гостиная';
    } else {
      name = room.bbox.x < 0.5 ? 'Холл и лестница'
        : room.centroid.y > 5
          ? room.centroid.x < 4.6 ? 'Ванная master' : room.centroid.x < 6.8 ? 'Кабинет' : 'Гардеробная'
          : room.centroid.x < 6.8 ? 'Спальня master' : 'Спальня 2';
    }
    roomNames[room.key] = name;
  }
  return { ...floor, roomNames };
}

export function createStarterProject(): Project {
  const now = new Date().toISOString();
  const migrated = migrateProject({
    doc: {
      name: 'Демо-проект · двухэтажная квартира с террасой 170 м²',
      floors: [createFloor(0), createFloor(1)],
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