import type { Circuit, Floor, Link, Node } from './types';

type Device = { name: string; article: string; modules: number; price: number };
type DeviceBrand = {
  name: string;
  mcb: Record<number, Device>;
  rcd: Record<number, Device>;
  rcd10: Record<number, Device>;
  main: Device;
  surgeProtector: Device;
  voltageRelay: Device;
  enclosures: Record<number, Device>;
};

const cableCatalog: Record<string, { section: number; price: number; name: string }> = {
  '3x1.5': { section: 1.5, price: 52, name: 'ВВГнг-LS 3×1.5' },
  '3x2.5': { section: 2.5, price: 78, name: 'ВВГнг-LS 3×2.5' },
  '3x4': { section: 4, price: 126, name: 'ВВГнг-LS 3×4' },
  '3x6': { section: 6, price: 184, name: 'ВВГнг-LS 3×6' },
  '3x10': { section: 10, price: 310, name: 'ВВГнг-LS 3×10' },
  '5x6': { section: 6, price: 290, name: 'ВВГнг-LS 5×6' },
  '5x10': { section: 10, price: 520, name: 'ВВГнг-LS 5×10' },
  utp: { section: 0, price: 38, name: 'UTP cat6' },
  coax: { section: 0, price: 34, name: 'SAT-703' },
};

const device = (name: string, article: string, modules: number, price: number): Device => ({
  name, article, modules, price,
});

const deviceBrands: Record<string, DeviceBrand> = {
  abb: {
    name: 'ABB System pro M',
    mcb: {
      10: device('S201 C10', '2CDS251001R0104', 1, 1450),
      16: device('S201 C16', '2CDS251001R0164', 1, 1490),
      25: device('S201 C25', '2CDS251001R0254', 1, 1640),
      32: device('S202 C32', '2CDS252001R0324', 2, 3180),
      40: device('S202 C40', '2CDS252001R0404', 2, 3390),
      63: device('S202 C63', '2CDS252001R0634', 2, 4100),
    },
    rcd: {
      10: device('DS201 C10 A30', '2CSF201103R1100', 2, 5400),
      16: device('DS201 C16 A30', '2CSF201103R1160', 2, 5400),
      25: device('DS201 C25 A30', '2CSF201103R1250', 2, 5900),
    },
    rcd10: {
      10: device('DS201 C10 A10', '2CSF201102R1100', 2, 6100),
      16: device('DS201 C16 A10', '2CSF201102R1160', 2, 6100),
    },
    main: device('S202 C40 + F202 40/0.3', '2CDS252001R0404+2CSF202103R1400', 4, 11200),
    surgeProtector: device('OVR T2 1N 40-275', '2CTB815102R0500', 2, 9800),
    voltageRelay: device('CM-ENE реле U', '1SVR730130R0100', 2, 8400),
    enclosures: {
      24: device('UK624', '1SL0824A00', 0, 3900),
      36: device('UK636', '1SL0836A00', 0, 5200),
      54: device('UK654', '1SL0854A00', 0, 7400),
      72: device('UK672', '1SL0872A00', 0, 9600),
    },
  },
  sch: {
    name: 'Schneider Acti9',
    mcb: {
      10: device('iC60N C10 1P', 'A9F74110', 1, 1320),
      16: device('iC60N C16 1P', 'A9F74116', 1, 1360),
      25: device('iC60N C25 1P', 'A9F74125', 1, 1490),
      32: device('iC60N C32 2P', 'A9F74232', 2, 2900),
      40: device('iC60N C40 2P', 'A9F74240', 2, 3100),
      63: device('iC60N C63 2P', 'A9F74263', 2, 3800),
    },
    rcd: {
      10: device('iDPN N C10 30mA', 'A9D11810', 2, 4900),
      16: device('iDPN N C16 30mA', 'A9D11816', 2, 4900),
      25: device('iDPN N C25 30mA', 'A9D11825', 2, 5400),
    },
    rcd10: {
      10: device('iDPN N C10 10mA', 'A9D31810', 2, 5600),
      16: device('iDPN N C16 10mA', 'A9D31816', 2, 5600),
    },
    main: device('iC60N C40 + iID 40A 300mA', 'A9F74240+A9R11440', 4, 10400),
    surgeProtector: device('iPRD 40r 1N+N', 'A9L40601', 2, 9100),
    voltageRelay: device('iMN + iMSU', 'A9A26948+A9A26960', 2, 7800),
    enclosures: {
      24: device('Resi9 24', 'A9H20224', 0, 3600),
      36: device('Resi9 36', 'A9H20236', 0, 4800),
      54: device('Resi9 54', 'A9H20254', 0, 6900),
      72: device('Resi9 72', 'A9H20272', 0, 9100),
    },
  },
  iek: {
    name: 'IEK ВА47-29 / АВДТ32',
    mcb: {
      10: device('ВА47-29 1П C10', 'MVA20-1-010-C', 1, 290),
      16: device('ВА47-29 1П C16', 'MVA20-1-016-C', 1, 310),
      25: device('ВА47-29 1П C25', 'MVA20-1-025-C', 1, 350),
      32: device('ВА47-29 2П C32', 'MVA20-2-032-C', 2, 690),
      40: device('ВА47-29 2П C40', 'MVA20-2-040-C', 2, 740),
      63: device('ВА47-29 2П C63', 'MVA20-2-063-C', 2, 900),
    },
    rcd: {
      10: device('АВДТ32 C10 30mA', 'MAD22-2-010-C-030', 2, 1490),
      16: device('АВДТ32 C16 30mA', 'MAD22-2-016-C-030', 2, 1490),
      25: device('АВДТ32 C25 30mA', 'MAD22-2-025-C-030', 2, 1640),
    },
    rcd10: {
      10: device('АВДТ32 C10 10mA', 'MAD22-2-010-C-010', 2, 1720),
      16: device('АВДТ32 C16 10mA', 'MAD22-2-016-C-010', 2, 1720),
    },
    main: device('ВА47-29 2П C40 + ВД1-63', 'MVA20-2-040-C+MVD10-2-040-300', 4, 2600),
    surgeProtector: device('ОПС1-C 1P+N', 'MOP10-1-C', 2, 2900),
    voltageRelay: device('РН-113', 'MRN10-1-113', 2, 2400),
    enclosures: {
      24: device('ЩРН-П-24', 'MBK10-24-PRO', 0, 1250),
      36: device('ЩРН-П-36', 'MBK10-36-PRO', 0, 1780),
      54: device('ЩРН-П-54', 'MBK10-54-PRO', 0, 2600),
      72: device('ЩРН-П-72', 'MBK10-72-PRO', 0, 3400),
    },
  },
};

const allowedCurrentByMaterial: Record<string, Record<number, number>> = {
  cu: { 1.5: 19, 2.5: 27, 4: 38, 6: 46, 10: 70 },
  al: { 2.5: 20, 4: 28, 6: 36, 10: 50 },
};

const defaultApplianceWatts: Record<string, number> = {
  lamp: 60, fridge: 150, washer: 2000, dryer: 2500, dw: 1800, oven: 3000,
  cooktop: 3500, hood: 200, mw: 1200, coffee: 1300, tvset: 150, screen: 120,
  ust: 300, alice: 20, soundbar: 120, router: 15, robot: 60, ac: 900, charger: 120, boiler: 2000,
};

const nodeGroups: Record<string, 'panel' | 'jbox' | 'out' | 'switch' | 'light' | 'net' | 'power'> = {
  panel: 'panel', jbox: 'jbox', outlet: 'out', outlet_hi: 'out', outlet380: 'out', usb: 'out',
  smart: 'out', switch: 'switch', pass: 'switch', light: 'light', spot: 'light', led: 'light',
  sensor: 'light', rj45: 'net', tv: 'net', hdmi: 'net', power: 'power', ac_out: 'power',
};

export type ElectricalSettings = {
  net: 230 | 400;
  material: 'cu' | 'al';
  demandFactor: number;
  spareCable: number;
  voltageDropLimit: number;
  brand: 'abb' | 'sch' | 'iek';
  transformerKva: number;
  transformerUk: number;
  feederLength: number;
  feederSection: number;
};

export const defaultElectricalSettings: ElectricalSettings = {
  net: 230,
  material: 'cu',
  demandFactor: 0.5,
  spareCable: 0.15,
  voltageDropLimit: 3,
  brand: 'abb',
  transformerKva: 630,
  transformerUk: 5.5,
  feederLength: 40,
  feederSection: 95,
};

export type ElectricalCircuitResult = {
  circuit: Circuit;
  nodes: Node[];
  junctionBoxes: Node[];
  count: number;
  directCount: number;
  installedPower: number;
  demandPower: number;
  current: number;
  cable: string;
  section: number;
  allowedCurrent: number;
  totalLength: number;
  longestPath: number;
  voltageDrop: number;
  shortCircuitCurrent: number;
  shortCircuitRatio: number;
  breaker: Device | null;
  breakerModules: number;
  breakerPrice: number;
  loadOk: boolean;
  currentOk: boolean;
  voltageDropOk: boolean;
  tripsOnShortCircuit: boolean;
};

export type ElectricalCalculation = {
  circuits: ElectricalCircuitResult[];
  installedPower: number;
  demandPower: number;
  apartmentDemandPower: number;
  inputCurrent: number;
  mainBreakerCurrent: number;
  mainCable: string;
  breakerModules: number;
  requiredModules: number;
  enclosureSize: number;
  enclosure: Device;
  manufacturer: DeviceBrand;
  cableLengths: Record<string, number>;
  cableCost: number;
  junctionBoxCount: number;
  pointCount: number;
  phaseLoads: [number, number, number];
  phaseImbalancePercent: number;
  totalMaterialCost: number;
};

function readSetting<K extends keyof ElectricalSettings>(
  settings: Record<string, unknown>,
  key: K,
): ElectricalSettings[K] {
  const raw = settings[key];
  if (raw === undefined) return defaultElectricalSettings[key];
  if (key === 'net') {
    if (raw === 230 || raw === 400) return raw as ElectricalSettings[K];
    throw new RangeError('Electrical network voltage must be 230 V or 400 V');
  }
  if (key === 'material') {
    if (raw === 'cu' || raw === 'al') return raw as ElectricalSettings[K];
    throw new RangeError('Conductor material must be copper or aluminium');
  }
  if (key === 'brand') {
    if (raw === 'abb' || raw === 'sch' || raw === 'iek') return raw as ElectricalSettings[K];
    throw new RangeError(`Unsupported electrical-device brand: ${String(raw)}`);
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    throw new RangeError(`Electrical setting "${key}" must be a finite number`);
  }
  if ((key === 'transformerKva' || key === 'feederSection') && raw === 0) {
    throw new RangeError(`Electrical setting "${key}" must be greater than zero`);
  }
  if (raw < 0 || (key === 'demandFactor' && raw > 1)) {
    throw new RangeError(`Electrical setting "${key}" is outside its valid range`);
  }
  return raw as ElectricalSettings[K];
}

function resolveSettings(settings: Record<string, unknown>): ElectricalSettings {
  return {
    net: readSetting(settings, 'net'),
    material: readSetting(settings, 'material'),
    demandFactor: readSetting(settings, 'demandFactor'),
    spareCable: readSetting(settings, 'spareCable'),
    voltageDropLimit: readSetting(settings, 'voltageDropLimit'),
    brand: readSetting(settings, 'brand'),
    transformerKva: readSetting(settings, 'transformerKva'),
    transformerUk: readSetting(settings, 'transformerUk'),
    feederLength: readSetting(settings, 'feederLength'),
    feederSection: readSetting(settings, 'feederSection'),
  };
}

function normalizeSettings(settings: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = { ...settings };
  if ('mat' in normalized && !('material' in normalized)) normalized.material = normalized.mat;
  if ('kd' in normalized && !('demandFactor' in normalized)) normalized.demandFactor = normalized.kd;
  if ('spare' in normalized && !('spareCable' in normalized)) normalized.spareCable = normalized.spare;
  if ('duLim' in normalized && !('voltageDropLimit' in normalized)) normalized.voltageDropLimit = normalized.duLim;
  if ('sk' in normalized && !('transformerKva' in normalized)) normalized.transformerKva = normalized.sk;
  if ('uk' in normalized && !('transformerUk' in normalized)) normalized.transformerUk = normalized.uk;
  if ('feed' in normalized && !('feederLength' in normalized)) normalized.feederLength = normalized.feed;
  if ('feedS' in normalized && !('feederSection' in normalized)) normalized.feederSection = normalized.feedS;
  return normalized;
}

function nodePower(node: Node, items: Floor['items']): number {
  const group = nodeGroups[node.kind];
  const count = node.count || 1;
  if (group === 'light') return (node.kind === 'led' ? 25 : node.kind === 'spot' ? 12 : 80) * count;
  if (group !== 'out' && group !== 'power') return 0;
  let nearest: Floor['items'][number] | undefined;
  let nearestDistance = Infinity;
  for (const item of items) {
    const watts = item.watt || defaultApplianceWatts[item.kind] || 0;
    if (!watts) continue;
    const distance = Math.hypot(item.x + item.w / 2 - node.x, item.y + item.h / 2 - node.y);
    if (distance < 1.1 && distance < nearestDistance) {
      nearest = item;
      nearestDistance = distance;
    }
  }
  const applianceWatts = nearest ? nearest.watt || defaultApplianceWatts[nearest.kind] || 0 : 0;
  return applianceWatts > 0 ? applianceWatts : 150 * count;
}

function pathLength(node: Node, links: Link[], nodesById: Map<string, Node>): number {
  let length = 0;
  let current: Node | undefined = node;
  const visited = new Set<string>();
  while (current && !visited.has(current.id) && visited.size < 40) {
    visited.add(current.id);
    const link = links.find(candidate => candidate.toId === current?.id);
    if (!link) break;
    length += link.length;
    current = nodesById.get(link.fromId);
    if (current?.kind === 'panel') break;
  }
  return length;
}

export function calculateElectrical(
  floor: Pick<Floor, 'items' | 'nodes' | 'links'>,
  circuits: Circuit[],
  rawSettings: Record<string, unknown> = {},
): ElectricalCalculation {
  const settings = resolveSettings(normalizeSettings(rawSettings));
  const manufacturer = deviceBrands[settings.brand];
  const voltage = 230;
  const resistivity = settings.material === 'cu' ? 0.0175 : 0.028;
  const allowedCurrent = Object.fromEntries(
    Object.entries(allowedCurrentByMaterial[settings.material])
      .map(([section, current]) => [section, settings.material === 'al' ? current * 0.95 : current]),
  ) as Record<number, number>;
  const nodesById = new Map(floor.nodes.map(node => [node.id, node]));
  const results: ElectricalCircuitResult[] = [];
  const cableLengths: Record<string, number> = {};
  const phaseLoads: [number, number, number] = [0, 0, 0];
  let installedPower = 0, demandPower = 0, breakerModules = 0, breakerCost = 0;

  for (const circuit of circuits) {
    const consumers = floor.nodes.filter(node =>
      node.circuitId === circuit.id && node.kind !== 'panel' && node.kind !== 'jbox');
    const junctionBoxes = floor.nodes.filter(node => node.circuitId === circuit.id && node.kind === 'jbox');
    const circuitLinks = floor.links.filter(link => link.circuitId === circuit.id);
    const count = consumers.reduce((sum, node) => sum + (node.count || 1), 0);
    let circuitPower = consumers.reduce((sum, node) => sum + nodePower(node, floor.items), 0);
    if (circuit.kind === 'net') circuitPower = 60;
    const directCount = consumers.filter(node => {
      const feed = node.feedId ? nodesById.get(node.feedId) : undefined;
      return feed?.kind === 'panel';
    }).length;
    const totalLength = circuitLinks.reduce((sum, link) => sum + link.length, 0);
    const demandFactor = circuit.kind === 'power' || circuit.kind === 'wet'
      ? 1
      : circuit.kind === 'light' ? 0.9 : 0.7;
    const circuitDemand = circuitPower * demandFactor;
    const current = circuit.kind === 'net' ? 0 : circuitDemand / (voltage * 0.95);
    let section = Number.parseFloat(circuit.cable.split('x')[1]) || 2.5;
    let cable = circuit.cable;

    if (circuit.kind !== 'net') {
      const sections = settings.material === 'cu' ? [1.5, 2.5, 4, 6, 10] : [2.5, 4, 6, 10];
      for (const candidate of sections) {
        if ((allowedCurrent[candidate] || 0) >= Math.max(circuit.amp, current * 1.15) && candidate >= section) {
          section = candidate;
          break;
        }
        if (candidate === sections[sections.length - 1]) section = candidate;
      }
      cable = `${settings.net === 230 ? '3x' : '5x'}${section}`;
      if (!cableCatalog[cable]) cable = `3x${section}`;
      if (!cableCatalog[cable]) cable = '3x6';
    }

    const longestPath = consumers.reduce((longest, node) =>
      Math.max(longest, pathLength(node, floor.links, nodesById)), 0) || totalLength;
    const voltageDrop = circuit.kind === 'net'
      ? 0
      : (2 * current * longestPath * resistivity) / (section * voltage) * 100;
    const transformerImpedance = (settings.transformerUk / 100) * 0.16 / (settings.transformerKva / 1000);
    const transformerResistance = transformerImpedance * 0.3;
    const transformerReactance = transformerImpedance * 0.95;
    const feederResistance = resistivity * 2 * settings.feederLength / settings.feederSection;
    const feederReactance = 0.00008 * settings.feederLength;
    const branchResistance = section > 0 ? resistivity * 2 * longestPath / section : 1;
    const branchReactance = 0.00008 * longestPath;
    const resistance = transformerResistance + feederResistance + branchResistance;
    const reactance = transformerReactance + feederReactance + branchReactance;
    const shortCircuitCurrent = circuit.kind === 'net'
      ? 0
      : voltage / Math.sqrt(resistance * resistance + reactance * reactance);
    const shortCircuitRatio = circuit.amp > 0 ? shortCircuitCurrent / circuit.amp : 0;
    let breaker: Device | null = null;
    if (circuit.kind !== 'net') {
      breaker = circuit.rcd
        ? circuit.leakMA <= 10
          ? manufacturer.rcd10[circuit.amp] || manufacturer.rcd[circuit.amp]
          : manufacturer.rcd[circuit.amp]
        : manufacturer.mcb[circuit.amp];
      breaker ??= manufacturer.mcb[16];
      breakerModules += breaker.modules;
      breakerCost += breaker.price;
    }

    installedPower += circuitPower;
    demandPower += circuitDemand;
    if (circuit.phase >= 1 && circuit.phase <= 3) phaseLoads[circuit.phase - 1] += circuitDemand;
    const pricedCable = circuit.kind === 'net'
      ? consumers.some(node => node.kind === 'tv') ? 'coax' : 'utp'
      : cable;
    cableLengths[pricedCable] = (cableLengths[pricedCable] || 0) + totalLength;

    results.push({
      circuit,
      nodes: consumers,
      junctionBoxes,
      count,
      directCount,
      installedPower: circuitPower,
      demandPower: circuitDemand,
      current,
      cable,
      section,
      allowedCurrent: allowedCurrent[section] || 0,
      totalLength,
      longestPath,
      voltageDrop,
      shortCircuitCurrent,
      shortCircuitRatio,
      breaker,
      breakerModules: breaker?.modules ?? 0,
      breakerPrice: breaker?.price ?? 0,
      loadOk: circuit.kind === 'net' || current <= circuit.amp * 1.02,
      currentOk: circuit.kind === 'net' || (allowedCurrent[section] || 0) >= circuit.amp,
      voltageDropOk: voltageDrop <= settings.voltageDropLimit,
      tripsOnShortCircuit: shortCircuitRatio >= 5 || circuit.kind === 'net',
    });
  }

  const apartmentDemandPower = demandPower * settings.demandFactor;
  const inputCurrent = settings.net === 230
    ? apartmentDemandPower / (voltage * 0.95)
    : apartmentDemandPower / (Math.sqrt(3) * 400 * 0.95);
  const mainBreakerCurrent = inputCurrent <= 25 ? 25 : inputCurrent <= 32 ? 32 : inputCurrent <= 40 ? 40 : 63;
  const mainCable = settings.net === 230
    ? mainBreakerCurrent <= 32 ? '3x6' : '3x10'
    : mainBreakerCurrent <= 32 ? '5x6' : '5x10';
  const requiredModules = breakerModules + 8;
  const enclosureSize = [24, 36, 54, 72].find(size => size >= requiredModules) ?? 72;
  const enclosure = manufacturer.enclosures[enclosureSize];
  const cableCost = Object.entries(cableLengths).reduce(
    (sum, [key, length]) => sum + length * (cableCatalog[key]?.price ?? 60),
    0,
  );
  const junctionBoxCount = floor.nodes.filter(node => node.kind === 'jbox').length;
  const pointCount = floor.nodes
    .filter(node => node.kind !== 'panel' && node.kind !== 'jbox')
    .reduce((sum, node) => sum + (node.count || 1), 0);
  const phaseImbalance = Math.max(...phaseLoads) - Math.min(...phaseLoads);
  const boardCost = breakerCost + enclosure.price + manufacturer.main.price +
    manufacturer.surgeProtector.price + manufacturer.voltageRelay.price;

  return {
    circuits: results,
    installedPower,
    demandPower,
    apartmentDemandPower,
    inputCurrent,
    mainBreakerCurrent,
    mainCable,
    breakerModules,
    requiredModules,
    enclosureSize,
    enclosure,
    manufacturer,
    cableLengths,
    cableCost,
    junctionBoxCount,
    pointCount,
    phaseLoads,
    phaseImbalancePercent: demandPower > 0 ? phaseImbalance / demandPower * 100 : 0,
    totalMaterialCost: boardCost + cableCost + junctionBoxCount * (settings.brand === 'iek' ? 95 : 290),
  };
}
