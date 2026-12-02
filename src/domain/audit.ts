import { buildRooms, polygonsIntersect, rectPolygon, roomAt } from './geometry';
import { checkPassages, passageNorms } from './passages';
import type { Circuit, Floor, Item, Node } from './types';
import type { ElectricalCalculation } from './electrical';
import type { WaterCalculation } from './water';
import type { VentilationCalculation } from './ventilation';

export type AuditStatus = 'pass' | 'warn' | 'fail' | 'info';

export type AuditRow = {
  label: string;
  value: string;
  status: AuditStatus;
};

export type AuditFinding = {
  id: string;
  group: string;
  title: string;
  status: AuditStatus;
  value: string;
  norm: string;
  rows: AuditRow[];
  fixes: string[];
  references: string[];
};

function format(value: number, maximumFractionDigits = 1) {
  return value.toLocaleString('ru-RU', { maximumFractionDigits });
}

function objectBoundsOverlapArea(a: Item, b: Item): number {
  const width = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return width * height;
}

function hasPowerPath(node: Node, nodeById: Map<string, Node>): boolean {
  const visited = new Set<string>();
  let current: Node | undefined = node;
  while (current) {
    if (current.kind === 'panel') return true;
    if (visited.has(current.id)) return false;
    visited.add(current.id);
    current = current.feedId ? nodeById.get(current.feedId) : undefined;
  }
  return false;
}

function findFeedCycleNodes(nodes: Node[]): Node[] {
  const nodeById = new Map(nodes.map(node => [node.id, node]));
  const states = new Map<string, 'active' | 'done'>();
  const path: string[] = [];
  const cycleIds = new Set<string>();

  function visit(id: string) {
    const state = states.get(id);
    if (state === 'done') return;
    if (state === 'active') {
      const start = path.indexOf(id);
      path.slice(start).forEach(cycleId => cycleIds.add(cycleId));
      return;
    }

    states.set(id, 'active');
    path.push(id);
    const feedId = nodeById.get(id)?.feedId;
    if (feedId && nodeById.has(feedId)) visit(feedId);
    path.pop();
    states.set(id, 'done');
  }

  nodes.forEach(node => visit(node.id));
  return nodes.filter(node => cycleIds.has(node.id));
}

function overlappingItems(items: Item[]) {
  const collisions: Array<[Item, Item]> = [];
  for (let first = 0; first < items.length; first++) {
    const a = items[first];
    if (a.kind === 'rug') continue;
    for (let second = first + 1; second < items.length; second++) {
      const b = items[second];
      if (b.kind === 'rug') continue;
      if (a.hostId === b.id || b.hostId === a.id || (a.hostId && a.hostId === b.hostId)) continue;
      if (a.z1 <= b.z0 + 0.005 || b.z1 <= a.z0 + 0.005) continue;
      if (polygonsIntersect(rectPolygon(a), rectPolygon(b)) && objectBoundsOverlapArea(a, b) > 0.004) {
        collisions.push([a, b]);
      }
    }
  }
  return collisions;
}

function outletRequirement(name: string, area: number): number {
  return /кухн/i.test(name)
    ? 6
    : /сануз/i.test(name)
      ? 2
      : /лоджи/i.test(name)
        ? 1
        : Math.max(2, Math.round(area / 4));
}

export function auditProject(
  floor: Floor,
  circuits: Circuit[],
  electrical: ElectricalCalculation,
  water: WaterCalculation,
  ventilation: VentilationCalculation,
): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const add = (
    group: string,
    title: string,
    status: AuditStatus,
    value: string,
    norm: string,
    rows: AuditRow[] = [],
    fixes: string[] = [],
    references: string[] = [],
  ) => findings.push({
    id: `${findings.length + 1}-${title}`,
    group,
    title,
    status,
    value,
    norm,
    rows,
    fixes,
    references,
  });

  const { rooms, grid } = buildRooms(floor);
  const totalArea = rooms.reduce((sum, room) => sum + room.area, 0);
  add(
    'Паспорт',
    'Сводка проекта',
    'pass',
    `${format(totalArea)} м² · ${rooms.length} помещений`,
    'Обмерный план',
    [
      { label: 'Площадь', value: `${format(totalArea)} м²`, status: 'info' },
      { label: 'Модулей конструктора', value: String(floor.items.filter(item => item.kind === 'module').length), status: 'info' },
      { label: 'Своих контуров', value: String(floor.items.filter(item => item.kind === 'solid').length), status: 'info' },
      { label: 'Распределительных коробок', value: String(electrical.junctionBoxCount), status: 'info' },
      { label: 'Санприборов', value: String(water.fixtures.length), status: 'info' },
      { label: 'Вытяжка', value: `${ventilation.totalExhaust} м³/ч`, status: 'info' },
    ],
    [],
    ['ГОСТ 21.613', 'ГОСТ 21.601', 'ГОСТ 21.602'],
  );

  const nodeById = new Map(floor.nodes.map(node => [node.id, node]));
  const unpoweredNodes = floor.nodes.filter(node => node.kind !== 'panel' && !hasPowerPath(node, nodeById));
  const cycleNodes = findFeedCycleNodes(floor.nodes);
  const cycleIds = new Set(cycleNodes.map(node => node.id));
  const connectivityRows = [
    ...unpoweredNodes.filter(node => !cycleIds.has(node.id)).map(node => ({
      label: node.label,
      value: 'нет пути до щита',
      status: 'fail' as const,
    })),
    ...cycleNodes.map(node => ({
      label: node.label,
      value: 'цикл питания',
      status: 'fail' as const,
    })),
  ];
  add(
    'Электрика',
    'Связность сети',
    unpoweredNodes.length || cycleNodes.length ? 'fail' : 'pass',
    [
      unpoweredNodes.length ? `${unpoweredNodes.length} без пути до щита` : '',
      cycleNodes.length ? `${cycleNodes.length} узлов в циклах` : '',
    ].filter(Boolean).join(' · ') || 'Путь до щита найден',
    'Каждый узел должен иметь путь до щита',
    connectivityRows,
    ['Назначьте питание', 'Проверьте связи и циклы'],
    ['ПУЭ 7.1.4'],
  );

  const junctionBoxes = floor.nodes.filter(node => node.kind === 'jbox');
  const junctionRows = junctionBoxes.map(box => {
    const branches = floor.nodes.filter(node => node.feedId === box.id).length;
    return {
      label: box.label,
      value: `${branches} отводов`,
      status: branches > 8 || branches === 0 ? 'warn' as const : 'pass' as const,
    };
  });
  const overloadedBoxes = junctionRows.filter(row => row.status === 'warn').length;
  add(
    'Электрика',
    'Загрузка распредкоробок',
    overloadedBoxes ? 'warn' : 'pass',
    `${junctionBoxes.length} коробок${overloadedBoxes ? ` · требуют проверки ${overloadedBoxes}` : ''}`,
    'Не более 8 отводов; обеспечить доступ для ревизии',
    junctionRows,
    ['Разделите перегруженную коробку', 'Удалите неиспользуемую коробку'],
    ['ПУЭ 2.1.23'],
  );

  const nonNetworkCircuits = electrical.circuits.filter(result => result.circuit.kind !== 'net');
  const overloaded = nonNetworkCircuits.filter(result => !result.loadOk);
  add(
    'Электрика',
    'Автомат против нагрузки',
    overloaded.length ? 'fail' : 'pass',
    overloaded.length ? `${overloaded.length} групп с перегрузкой` : 'Все группы в пределах номинала',
    'Iрасч ≤ Iном',
    nonNetworkCircuits.map(result => ({
      label: result.circuit.tag,
      value: `${format(result.current)} / ${result.circuit.amp} А`,
      status: result.loadOk ? 'pass' : 'fail',
    })),
    ['Увеличьте номинал после проверки кабеля', 'Разделите группу'],
    ['ПУЭ 3.1.4'],
  );

  const undersized = nonNetworkCircuits.filter(result => !result.currentOk);
  add(
    'Электрика',
    'Сечение по допустимому току',
    undersized.length ? 'fail' : 'pass',
    undersized.length ? `${undersized.length} несоответствий` : 'Подобранные сечения проходят проверку модели',
    'Iдоп ≥ Iном',
    nonNetworkCircuits.map(result => ({
      label: `${result.circuit.tag} · ${result.cable}`,
      value: `${format(result.allowedCurrent)} ≥ ${result.circuit.amp} А`,
      status: result.currentOk ? 'pass' : 'fail',
    })),
    ['Увеличьте сечение кабеля'],
    ['ПУЭ табл. 1.3.4'],
  );

  const excessVoltageDrop = nonNetworkCircuits.filter(result => !result.voltageDropOk);
  add(
    'Электрика',
    'Падение напряжения',
    excessVoltageDrop.length ? 'warn' : 'pass',
    excessVoltageDrop.length ? `${excessVoltageDrop.length} групп выше лимита` : 'В пределах заданного лимита',
    'ΔU ≤ заданного лимита',
    nonNetworkCircuits.map(result => ({
      label: result.circuit.tag,
      value: `${format(result.voltageDrop, 2)}% · ${format(result.longestPath)} м`,
      status: result.voltageDropOk ? 'pass' : 'warn',
    })),
    ['Проверьте длину трассы и увеличьте сечение'],
    ['ГОСТ 32144-2013'],
  );

  const shortCircuitFailures = nonNetworkCircuits.filter(result => !result.tripsOnShortCircuit);
  add(
    'Электрика',
    'Отключение при коротком замыкании',
    shortCircuitFailures.length ? 'fail' : 'pass',
    shortCircuitFailures.length ? `${shortCircuitFailures.length} групп требуют проверки` : 'Расчётное условие отключения выполнено',
    'Ik ≥ 5·Iном (упрощённый критерий v43)',
    nonNetworkCircuits.map(result => ({
      label: result.circuit.tag,
      value: `${format(result.shortCircuitCurrent, 0)} А · ${format(result.shortCircuitRatio)}×`,
      status: result.tripsOnShortCircuit ? 'pass' : 'fail',
    })),
    ['Проверьте полное сопротивление петли и аппарат защиты'],
    ['ПУЭ 1.7.79'],
  );

  const wetCircuits = circuits.filter(circuit => circuit.kind === 'wet');
  const unprotectedWet = wetCircuits.filter(circuit => !circuit.rcd || circuit.leakMA > 10);
  add(
    'Электрика',
    'Дифзащита мокрых зон',
    unprotectedWet.length ? 'fail' : 'pass',
    unprotectedWet.length ? `${unprotectedWet.length} групп без требуемой защиты модели` : 'Все мокрые группы соответствуют модели',
    'Для мокрых зон: УЗО ≤10 мА',
    wetCircuits.map(circuit => ({
      label: circuit.tag,
      value: circuit.rcd ? `${circuit.leakMA} мА` : 'нет',
      status: circuit.rcd && circuit.leakMA <= 10 ? 'pass' : 'fail',
    })),
    ['Добавьте дифзащиту с уставкой до 10 мА'],
    ['ПУЭ 7.1.47'],
  );

  add(
    'Водопровод',
    'Напор у дальнего прибора',
    water.pressureOk ? 'pass' : 'fail',
    `${format(water.requiredPressure, 2)} / ${format(water.availablePressure)} бар`,
    'Доступный напор не ниже расчётной потребности',
    water.fixtures.map(fixture => ({
      label: fixture.name,
      value: `${format(fixture.pressureDrop, 2)} бар · v ${format(fixture.velocity, 2)} м/с`,
      status: fixture.velocityOk ? 'pass' : 'warn',
    })),
    ['Проверьте давление на вводе', 'Проверьте диаметр и длину труб'],
    ['СП 30.13330.2020'],
  );

  const badDrains = water.fixtures.filter(fixture => fixture.drainSlopeOk === false);
  const drains = water.fixtures.filter(fixture => fixture.drainDiameter > 0);
  add(
    'Канализация',
    'Уклон выпуска',
    badDrains.length ? 'warn' : 'pass',
    badDrains.length ? `${badDrains.length} сливов требуют перепада/подиума` : 'Расчётные перепады в пределах модели',
    'Ограничение перепада v43: менее 0,35 м',
    drains.map(fixture => ({
      label: fixture.name,
      value: `Ø${fixture.drainDiameter} · ${format(fixture.drainLength, 2)} м · ${format(fixture.drainDrop, 2)} м`,
      status: fixture.drainSlopeOk ? 'pass' : 'warn',
    })),
    ['Скорректируйте трассу или предусмотрите подиум'],
    ['СП 30.13330.2020'],
  );

  const insufficientRooms = ventilation.rooms.filter(room => !room.meetsRequirement);
  add(
    'Вентиляция',
    'Вытяжка по помещениям',
    insufficientRooms.length ? 'fail' : 'pass',
    `${ventilation.rooms.length - insufficientRooms.length} из ${ventilation.rooms.length} помещений в норме модели`,
    'Нормы v43: кухня 60/90, санузел 50, жилые помещения 0,35 1/ч',
    ventilation.rooms.map(room => ({
      label: room.name,
      value: `${room.exhaust} / ${room.requiredExhaust} м³/ч`,
      status: room.meetsRequirement ? 'pass' : 'fail',
    })),
    ['Добавьте вытяжной узел', 'Увеличьте расход'],
    ['СП 54 прил. К', 'СП 60'],
  );

  const fastDucts = ventilation.ducts.filter(duct => !duct.withinVelocityLimit);
  add(
    'Вентиляция',
    'Скорость в каналах',
    fastDucts.length ? 'warn' : 'pass',
    fastDucts.length ? `${fastDucts.length} каналов выше заданного лимита` : 'Скорость каналов в пределах модели',
    'Скорость ≤ заданного значения ×1,15',
    ventilation.ducts.map(duct => ({
      label: duct.node.note || duct.node.type,
      value: `Ø${duct.diameter} · ${format(duct.velocity, 2)} м/с`,
      status: duct.withinVelocityLimit ? 'pass' : 'warn',
    })),
    ['Увеличьте диаметр воздуховода'],
    ['СП 60 п. 7.11'],
  );

  const roomBalanceRows = ventilation.rooms
    .filter(room => room.supply > 0 || room.exhaust > 0)
    .map(room => ({
      label: room.name,
      value: `${room.supply} / ${room.exhaust} м³/ч`,
      status: room.supply >= room.exhaust * 0.9 ? 'pass' as const : 'warn' as const,
    }));
  add(
    'Вентиляция',
    'Баланс приток / вытяжка',
    ventilation.balanced ? 'pass' : 'warn',
    `${ventilation.totalSupply} / ${ventilation.totalExhaust} м³/ч`,
    'Приток ≥90% вытяжки',
    roomBalanceRows,
    ['Добавьте или настройте приточные клапаны'],
    ['СП 60 п. 7.4'],
  );

  const clashes = overlappingItems(floor.items);
  add(
    'План',
    'Пересечения с учётом высоты',
    clashes.length ? 'fail' : 'pass',
    clashes.length ? `${clashes.length} пар пересечений` : 'Наложений нет',
    'Предметы не пересекаются в одном вертикальном диапазоне',
    clashes.map(([first, second]) => ({
      label: `${first.label} ↔ ${second.label}`,
      value: `${format(objectBoundsOverlapArea(first, second), 2)} м²`,
      status: 'fail',
    })),
    ['Разнесите предметы', 'Проверьте отметки и вложенность'],
    ['Проверка геометрии проекта'],
  );

  const outletRows = rooms.map(room => {
    const outlets = floor.nodes
      .filter(node => ['outlet', 'outlet_hi', 'outlet380', 'usb', 'smart'].includes(node.kind) &&
        roomAt(grid, node.x, node.y) === room.id)
      .reduce((sum, node) => sum + (node.count || 1), 0);
    const required = outletRequirement(room.name, room.area);
    return {
      label: room.name,
      value: `${outlets} / ${required} розеток`,
      status: outlets >= required ? 'pass' as const : 'warn' as const,
    };
  });
  const roomsBelowOutletTarget = outletRows.filter(row => row.status === 'warn').length;
  add(
    'План',
    'Насыщенность розетками',
    roomsBelowOutletTarget ? 'warn' : 'pass',
    `${rooms.length - roomsBelowOutletTarget} из ${rooms.length} помещений`,
    'Модель v43: кухня ≥6, санузел ≥2, лоджия ≥1, остальные — по площади',
    outletRows,
    ['Добавьте розетки в помещения с дефицитом'],
    ['СП 256 п. 15.2'],
  );

  const passages = checkPassages(floor);
  add(
    'Эргономика',
    'Проходы и зоны дверей',
    passages.some(finding => finding.severity === 'fail') ? 'fail' : passages.length ? 'warn' : 'pass',
    passages.length ? `${passages.length} замечаний` : 'проходы свободны',
    `СП 54.13330.2022 / СНиП 31-01-2003: проход ≥${Math.round(passageNorms.min * 100)} см; комфорт ${Math.round(passageNorms.comfort * 100)} см; между мебелью ≥${Math.round(passageNorms.between * 100)} см; зона открывания двери свободна`,
    passages.map(finding => ({
      label: finding.message,
      value: finding.kind === 'swing' ? 'зона двери' : finding.kind === 'gap' ? 'узкий проход' : 'нет прохода',
      status: finding.severity,
    })),
    ['Отодвиньте мебель из проходов и зоны открывания дверей', 'Проверьте магистральные проходы 120 см'],
    ['СП 54.13330.2022', 'СНиП 31-01-2003'],
  );

  return findings;
}
