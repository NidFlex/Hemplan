import { frameSchedule } from './frames';
import { buildRooms } from './geometry';
import type { ElectricalCalculation } from './electrical';
import type { VentilationCalculation } from './ventilation';
import type { WaterCalculation } from './water';
import type { Floor } from './types';

export type PrintSystem = 'elec' | 'water' | 'vent' | 'lighting' | 'sockets';

export const lightKinds = ['light', 'spot', 'led', 'sensor'];
export const switchKinds = ['switch', 'pass'];
export const socketKinds = ['outlet', 'outlet_hi', 'outlet380', 'usb', 'smart', 'rj45', 'tv', 'hdmi'];
export type PrintSheetTable = { title: string; headers: string[]; rows: string[][] };
export type PrintSheetMetric = { label: string; value: string };
export type PrintSheetHeightRow = { name: string; level: string; quantity: string };

export type PrintSheetData = {
  projectName: string;
  floorName: string;
  floorLevel: number;
  elevation: number;
  generatedAt: string;
  system: PrintSystem;
  title: string;
  metrics: PrintSheetMetric[];
  tables: PrintSheetTable[];
  heights: PrintSheetHeightRow[];
  notes: string[];
};

type Calculations = {
  electrical: ElectricalCalculation | null;
  water: WaterCalculation | null;
  ventilation: VentilationCalculation | null;
};

const numberText = (value: number, digits = 2) =>
  value.toLocaleString('ru-RU', { maximumFractionDigits: digits });

function heightRows(floor: Floor, system: PrintSystem): PrintSheetHeightRow[] {
  const rows: PrintSheetHeightRow[] = [];
  if (system === 'elec') {
    floor.nodes.forEach(node => rows.push({
      name: node.label || node.kind,
      level: `${numberText(node.h)} м`,
      quantity: String(node.count || 1),
    }));
  } else if (system === 'lighting') {
    floor.nodes.filter(node => [...lightKinds, ...switchKinds].includes(node.kind)).forEach(node => rows.push({
      name: node.label || node.kind,
      level: `${numberText(node.h)} м`,
      quantity: String(node.count || 1),
    }));
  } else if (system === 'sockets') {
    floor.nodes.filter(node => socketKinds.includes(node.kind)).forEach(node => rows.push({
      name: node.label || node.kind,
      level: `${numberText(node.h)} м`,
      quantity: String(node.count || 1),
    }));
  } else if (system === 'water') {
    floor.waterNodes.forEach(node => rows.push({
      name: node.note || node.type,
      level: `${numberText(node.h)} м`,
      quantity: '1',
    }));
  } else {
    floor.ventNodes.forEach(node => rows.push({
      name: node.note || node.type,
      level: `${numberText(node.h)} м`,
      quantity: '1',
    }));
    floor.shafts.forEach(shaft => rows.push({
      name: shaft.label || 'Вентиляционная шахта',
      level: 'по высоте стены',
      quantity: '1',
    }));
  }
  floor.trunks.filter(trunk => trunk.system === system || (system === 'water' && trunk.system === 'drain')).forEach(trunk => rows.push({
    name: `${trunk.label} · уровень трассы`,
    level: typeof trunk.level === 'number'
      ? `${numberText(trunk.level)} м`
      : trunk.level === 'floor' ? 'в стяжке' : trunk.level === 'wall' ? 'по стене' : 'за потолком',
    quantity: String(Math.max(1, trunk.members.length)),
  }));
  return rows;
}

export function createPrintSheetData(
  projectName: string,
  floor: Floor,
  system: PrintSystem,
  calculations: Calculations,
  generatedAt = new Date().toLocaleDateString('ru-RU'),
): PrintSheetData {
  let title: string;
  let metrics: PrintSheetMetric[];
  let tables: PrintSheetTable[];
  const explication: PrintSheetTable = {
    title: 'Экспликация помещений',
    headers: ['№', 'Наименование', 'Площадь, м²'],
    rows: buildRooms(floor).rooms.map((room, index) => [
      String(index + 1),
      room.name,
      numberText(room.area, 2),
    ]),
  };
  if (system === 'elec') {
    const calculation = calculations.electrical;
    if (!calculation) throw new RangeError('Расчёт ЭМ недоступен: исправьте ошибки входных данных.');
    title = 'Электрика квартиры: план, высоты установки, расчёт групп';
    metrics = [
      { label: 'Расчётная нагрузка', value: `${numberText(calculation.apartmentDemandPower, 0)} Вт` },
      { label: 'Ток ввода', value: `${numberText(calculation.inputCurrent, 1)} А` },
      { label: 'Вводной автомат', value: `C${calculation.mainBreakerCurrent} · ${calculation.mainCable}` },
      { label: 'Щит', value: `${calculation.enclosureSize} модулей · ${numberText(calculation.totalMaterialCost, 0)} ₽` },
    ];
    tables = [{
      title: 'Расчёт групп и линий',
      headers: ['Группа', 'Нагрузка, Вт', 'Ток, А', 'Кабель', 'Длина, м', 'ΔU, %', 'Ik, А', 'Аппарат'],
      rows: calculation.circuits.map(result => [
        `${result.circuit.tag} · ${result.circuit.name}`,
        numberText(result.demandPower, 0),
        numberText(result.current, 1),
        `${result.cable} · ${numberText(result.section, 1)} мм²`,
        numberText(result.totalLength, 1),
        numberText(result.voltageDrop, 2),
        numberText(result.shortCircuitCurrent, 0),
        result.breaker?.name ?? '—',
      ]),
    }];
  } else if (system === 'water') {
    const calculation = calculations.water;
    if (!calculation) throw new RangeError('Расчёт ВК недоступен: исправьте ошибки входных данных.');
    title = 'Водоснабжение и канализация: план, высоты, расчёт';
    metrics = [
      { label: 'Расход ХВ / ГВ', value: `${numberText(calculation.coldFlow, 2)} / ${numberText(calculation.hotFlow, 2)} л/с` },
      { label: 'Длина труб', value: `${numberText(calculation.coldLength + calculation.hotLength, 1)} м` },
      { label: 'Давление доступно / требуется', value: `${numberText(calculation.availablePressure, 2)} / ${numberText(calculation.requiredPressure, 2)} бар` },
      { label: 'Материалы и оборудование', value: `${numberText(calculation.estimatedCost, 0)} ₽` },
    ];
    tables = [{
      title: 'Расчёт сантехнических точек и сливов',
      headers: ['Точка', 'Расход, л/с', 'Труба, мм', 'Скорость, м/с', 'Потеря, бар', 'Слив, мм', 'Длина слива, м', 'Перепад, м'],
      rows: calculation.fixtures.map(result => [
        result.name,
        numberText(result.flow, 3),
        String(result.pipeDiameter),
        numberText(result.velocity, 2),
        numberText(result.pressureDrop, 3),
        result.drainDiameter ? String(result.drainDiameter) : '—',
        result.drainDiameter ? numberText(result.drainLength, 1) : '—',
        result.drainDiameter ? numberText(result.drainDrop, 2) : '—',
      ]),
    }];
  } else if (system === 'lighting') {
    const lights = floor.nodes.filter(node => lightKinds.includes(node.kind));
    const switches = floor.nodes.filter(node => switchKinds.includes(node.kind));
    const groups = switches.filter(node => node.controls?.length);
    title = 'Освещение: группы выключателей и светильники';
    metrics = [
      { label: 'Светильников', value: String(lights.reduce((sum, node) => sum + (node.count || 1), 0)) },
      { label: 'Выключателей', value: String(switches.reduce((sum, node) => sum + (node.count || 1), 0)) },
      { label: 'Групп освещения', value: String(groups.length) },
    ];
    tables = [{
      title: 'Группы освещения (выключатель → светильники)',
      headers: ['Выключатель', 'Высота, м', 'Светильники группы'],
      rows: switches.map(node => [
        node.label || node.kind,
        numberText(node.h),
        (node.controls ?? []).map(id => floor.nodes.find(candidate => candidate.id === id)?.label ?? id).join(', ') || '—',
      ]),
    }];
  } else if (system === 'sockets') {
    const sockets = floor.nodes.filter(node => socketKinds.includes(node.kind));
    const frames = frameSchedule(floor.nodes);
    title = 'Розетки: высоты установки и рамки';
    metrics = [
      { label: 'Розеток и механизмов', value: String(sockets.reduce((sum, node) => sum + (node.count || 1), 0)) },
      { label: 'Рамок', value: String(frames.reduce((sum, frame) => sum + frame.qty, 0)) },
      { label: 'Слаботочных точек', value: String(sockets.filter(node => ['rj45', 'tv', 'hdmi'].includes(node.kind)).reduce((sum, node) => sum + (node.count || 1), 0)) },
    ];
    tables = [{
      title: 'Рамки и посты (блоки механизмов)',
      headers: ['Рамка', 'Кол-во, шт'],
      rows: frames.map(frame => [`${frame.posts} пост${frame.posts === 1 ? '' : frame.posts < 5 ? 'а' : 'ов'}`, String(frame.qty)]),
    }];
  } else {
    const calculation = calculations.ventilation;
    if (!calculation) throw new RangeError('Расчёт ОВ недоступен: исправьте ошибки входных данных.');
    title = 'Вентиляция: план, высоты, расчёт воздухообмена';
    metrics = [
      { label: 'Расход вытяжки / притока', value: `${numberText(calculation.totalExhaust, 0)} / ${numberText(calculation.totalSupply, 0)} м³/ч` },
      { label: 'Требуемая вытяжка', value: `${numberText(calculation.totalRequired, 0)} м³/ч` },
      { label: 'Воздуховоды', value: `${numberText(calculation.ductLength, 1)} м · ${calculation.profileName}` },
      { label: 'Оборудование и материалы', value: `${numberText(calculation.estimatedCost, 0)} ₽` },
    ];
    tables = [
      {
        title: 'Баланс воздуха по помещениям',
        headers: ['Помещение', 'Площадь, м²', 'Объём, м³', 'Расход треб., м³/ч', 'Вытяжка, м³/ч', 'Приток, м³/ч', 'Кратность, 1/ч', 'Проверка'],
        rows: calculation.rooms.map(room => [
          room.name,
          numberText(room.area, 1),
          numberText(room.volume, 1),
          numberText(room.requiredExhaust, 0),
          numberText(room.exhaust, 0),
          numberText(room.supply, 0),
          numberText(room.airChanges, 2),
          room.meetsRequirement ? 'Соответствует' : 'Недостаточно',
        ]),
      },
      {
        title: 'Воздуховоды и шахты',
        headers: ['Участок', 'Расход, м³/ч', 'Диаметр, мм', 'Скорость, м/с', 'Длина, м', 'Потеря, Па', 'Проверка'],
        rows: [
          ...calculation.ducts.map(duct => [
            duct.node.note || duct.node.type,
            numberText(duct.flow, 0),
            String(duct.diameter),
            numberText(duct.velocity, 2),
            numberText(duct.length, 1),
            numberText(duct.pressureLoss, 1),
            duct.withinVelocityLimit ? 'Скорость в норме' : 'Превышена скорость',
          ]),
          ...calculation.shafts.map(shaft => [
            shaft.shaft.label || 'Шахта',
            numberText(shaft.flow, 0),
            '—', '—', '—', '—',
            shaft.withinCapacity ? 'Ёмкость достаточна' : 'Ёмкость превышена',
          ]),
        ],
      },
    ];
  }
  if (system === 'elec') {
    tables.push({
      title: 'Рамки и посты (блоки механизмов)',
      headers: ['Рамка', 'Кол-во, шт'],
      rows: frameSchedule(floor.nodes).map(frame => [`${frame.posts} пост${frame.posts === 1 ? '' : frame.posts < 5 ? 'а' : 'ов'}`, String(frame.qty)]),
    });
  }
  tables = [explication, ...tables];
  const heights = heightRows(floor, system);
  if (!heights.length) heights.push({ name: 'Инженерные точки и трассы не заданы', level: '—', quantity: '—' });
  const notes = [
    'Все размеры даны от уровня чистого пола.',
    'Привязки даны по центру одиночных механизмов, групп розеток и блоков с выключателями.',
    'Точное расположение механизмов определяется после перепланировки и выравнивания стен; отступ от оси угла стены — не менее 150 мм.',
    'Подводки выполнить скрыто.',
  ];
  if (system === 'elec' || system === 'sockets') {
    notes.push('Высота расположения розеток h=300 мм от уровня чистого пола, если не указано иное.');
    notes.push('Расположение розеток на кухне дополнительно уточнить после заказа кухонного гарнитура.');
  }
  if (system === 'lighting') {
    notes.push('Высота расположения всех выключателей h=900 мм, если не указано иное.');
    notes.push('Группы освещения показаны пунктиром от выключателя к светильникам; место расположения люстры согласовать с точкой крепления люстры.');
  }
  return {
    projectName,
    floorName: floor.name,
    floorLevel: floor.level,
    elevation: floor.elevation,
    generatedAt,
    system,
    title,
    metrics,
    tables,
    heights,
    notes,
  };
}

export { printSheetLegend, type LegendEntry } from './legend';

export type PrintNodeMark = { id: string; x: number; y: number; h: number; kind: string };

export function printablePlanSystems(system: PrintSystem): string[] {
  if (system === 'elec') return ['elec', 'electrical', 'lighting', 'sockets'];
  if (system === 'water') return ['water', 'drain'];
  return [system];
}

export function printablePlanSvg(svg: SVGSVGElement, system: PrintSystem, nodes: PrintNodeMark[] = []): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const viewBox = svg.viewBox.baseVal;
  if (viewBox.width <= 0 || viewBox.height <= 0) {
    throw new RangeError('Не удалось определить границы плана для печати.');
  }
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', '1400');
  clone.setAttribute('height', String(Math.round(1400 * viewBox.height / viewBox.width)));
  clone.querySelectorAll<SVGElement>('[data-kind="plan-grid"]').forEach(element => element.remove());
  const background = clone.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'rect');
  background.setAttribute('x', String(viewBox.x));
  background.setAttribute('y', String(viewBox.y));
  background.setAttribute('width', String(viewBox.width));
  background.setAttribute('height', String(viewBox.height));
  background.setAttribute('fill', '#ffffff');
  const definitions = clone.querySelector('defs');
  clone.insertBefore(background, definitions?.nextSibling ?? clone.firstChild);
  const keepSystems = printablePlanSystems(system);
  clone.querySelectorAll<SVGElement>('[data-system]').forEach(element => {
    if (!keepSystems.includes(element.getAttribute('data-system') ?? '')) element.remove();
  });
  clone.querySelectorAll<SVGElement>('[data-resize-corner]').forEach(element => element.remove());
  clone.querySelectorAll<SVGElement>('[data-kind="item-annotation"]').forEach(element => element.remove());
  if (system === 'elec') {
    // На листе электрики мебель не нужна: только контур, узлы и трассы
    clone.querySelectorAll<SVGElement>('[data-kind="item"]').forEach(element => element.remove());
  }
  const marked = system === 'elec'
    ? nodes
    : system === 'sockets'
      ? nodes.filter(node => socketKinds.includes(node.kind))
      : system === 'lighting'
        ? nodes.filter(node => [...lightKinds, ...switchKinds].includes(node.kind))
        : [];
  for (const node of marked) {
    const mark = clone.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'text');
    mark.setAttribute('x', String(node.x + 0.1));
    mark.setAttribute('y', String(node.y - 0.12));
    mark.setAttribute('font-size', '0.085');
    mark.setAttribute('fill', '#596579');
    mark.setAttribute('font-family', 'monospace');
    mark.textContent = `h=${node.h.toFixed(2)}`;
    clone.appendChild(mark);
  }
  clone.querySelectorAll<SVGElement>('[fill="#0b121e"], [fill="#111b2a"], [fill="#101825"]').forEach(element => {
    element.setAttribute('fill', element.getAttribute('fill') === '#0b121e' ? '#ffffff' : '#f5f7fa');
  });
  clone.querySelectorAll<SVGElement>('[stroke="#111b2a"]').forEach(element => element.setAttribute('stroke', '#ffffff'));
  clone.querySelectorAll<SVGElement>('[stroke="#243247"]').forEach(element => element.setAttribute('stroke', '#e5e9ef'));
  clone.querySelectorAll<SVGElement>('[stroke="#34445d"]').forEach(element => element.setAttribute('stroke', '#d2d9e3'));
  clone.querySelectorAll<SVGElement>('.plan-room-name').forEach(element => element.setAttribute('fill', '#263243'));
  clone.querySelectorAll<SVGElement>('.plan-room-area').forEach(element => element.setAttribute('fill', '#596579'));
  clone.querySelectorAll<SVGElement>('.plan-dimension').forEach(element => {
    element.setAttribute('fill', '#596579');
    element.setAttribute('stroke', '#ffffff');
  });
  clone.querySelectorAll<SVGElement>('.plan-item-label').forEach(element => element.setAttribute('fill', '#20242c'));
  return new XMLSerializer().serializeToString(clone);
}
