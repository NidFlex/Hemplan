import type { Floor, WaterNode } from './types';

type PipeCatalogEntry = {
  name: string;
  resistance: number;
  pricePerMeter: number;
  internalDiameter: Record<number, number>;
};

const pipes: Record<string, PipeCatalogEntry> = {
  pp: { name: 'PP-R', resistance: 0.007, pricePerMeter: 52, internalDiameter: { 16: 10.6, 20: 13.2, 25: 16.6, 32: 21.2 } },
  pex: { name: 'PEX-a', resistance: 0.005, pricePerMeter: 78, internalDiameter: { 16: 12, 20: 15, 25: 19, 32: 25 } },
  mp: { name: 'Металлопластик', resistance: 0.004, pricePerMeter: 96, internalDiameter: { 16: 12, 20: 16, 25: 20, 32: 26 } },
  ss: { name: 'Гофрированная нержавеющая сталь', resistance: 0.02, pricePerMeter: 210, internalDiameter: { 16: 13, 20: 17, 25: 22, 32: 28 } },
};

const fixtureNames: Record<string, string> = {
  wpoint: 'Водорозетка ХВ+ГВ',
  wcold: 'Вывод холодной воды',
  whot: 'Вывод горячей воды',
  drain: 'Слив',
};

export type WaterCalculationSettings = {
  pipe: string;
  pressure: number;
  slope: number;
  leakProtection: boolean;
  filter: boolean;
};

export const defaultWaterCalculationSettings: WaterCalculationSettings = {
  pipe: 'pp',
  pressure: 3,
  slope: 0.03,
  leakProtection: true,
  filter: true,
};

export type WaterFixtureResult = {
  node: WaterNode;
  name: string;
  flow: number;
  coldLength: number;
  hotLength: number;
  pipeDiameter: number;
  velocity: number;
  pressureDrop: number;
  drainDiameter: number;
  drainLength: number;
  drainDrop: number;
  velocityOk: boolean;
  drainSlopeOk: boolean | null;
};

export type WaterCalculation = {
  fixtures: WaterFixtureResult[];
  coldFlow: number;
  hotFlow: number;
  coldLength: number;
  hotLength: number;
  drainLength: number;
  mainDiameter: number;
  mainVelocity: number;
  requiredPressure: number;
  availablePressure: number;
  pressureOk: boolean;
  pipeName: string;
  estimatedCost: number;
};

function manhattan(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function routeLength(node: WaterNode, riser: { x: number; y: number }): number {
  const points = node.drainWaypoints;
  if (!points || points.length < 2) {
    return manhattan(node, riser) + Math.max(0, node.h - 0.05);
  }
  let length = 0;
  for (let index = 0; index < points.length - 1; index++) {
    const from = points[index];
    const to = points[index + 1];
    length += Math.hypot(to.x - from.x, to.y - from.y) + Math.abs((to.z || 0) - (from.z || 0));
  }
  return length;
}

function numericSetting(
  settings: Record<string, unknown>,
  currentKey: string,
  legacyKey: string,
  fallback: number,
): number {
  const raw = settings[currentKey] ?? settings[legacyKey];
  if (raw === undefined) return fallback;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
    throw new RangeError(`Water setting "${currentKey}" must be a non-negative finite number`);
  }
  return raw;
}

function flagSetting(
  settings: Record<string, unknown>,
  key: 'leakProtection' | 'filter',
  fallback: boolean,
): boolean {
  const legacyKey = key === 'leakProtection' ? 'leak' : key;
  const raw = settings[key] ?? settings[legacyKey];
  if (raw === undefined) return fallback;
  if (typeof raw === 'boolean') return raw;
  if (raw === 0 || raw === 1) return raw === 1;
  throw new RangeError(`Water setting "${key}" must be a boolean`);
}

function resolveSettings(raw: Record<string, unknown>): WaterCalculationSettings {
  const pipe = raw.pipe ?? defaultWaterCalculationSettings.pipe;
  if (typeof pipe !== 'string' || !pipes[pipe]) {
    throw new RangeError(`Unsupported water pipe: ${String(pipe)}`);
  }
  const pressure = numericSetting(raw, 'pressure', 'press', defaultWaterCalculationSettings.pressure);
  const slope = numericSetting(raw, 'slope', 'slope', defaultWaterCalculationSettings.slope);
  return {
    pipe,
    pressure,
    slope,
    leakProtection: flagSetting(raw, 'leakProtection', defaultWaterCalculationSettings.leakProtection),
    filter: flagSetting(raw, 'filter', defaultWaterCalculationSettings.filter),
  };
}

function fixtureName(node: WaterNode, items: Floor['items']): string {
  if (node.note) return node.note;
  const item = node.itemId ? items.find(candidate => candidate.id === node.itemId) : undefined;
  return item?.label ?? fixtureNames[node.type] ?? node.type;
}

export function calculateWater(
  floor: Pick<Floor, 'items' | 'waterNodes' | 'riser' | 'collector'>,
  rawSettings: Record<string, unknown> = {},
): WaterCalculation {
  const settings = resolveSettings(rawSettings);
  const pipe = pipes[settings.pipe];
  const fixtures: WaterFixtureResult[] = [];
  let coldFlow = 0, hotFlow = 0, coldLength = 0, hotLength = 0, drainLength = 0;

  for (const node of floor.waterNodes) {
    const flow = node.flow || 0;
    const supplyDistance = manhattan(node, floor.collector) + Math.abs(node.h - floor.collector.h);
    const fixtureColdLength = node.cold ? supplyDistance * 1.12 : 0;
    const fixtureHotLength = node.hot ? supplyDistance * 1.12 : 0;
    if (node.cold) {
      coldLength += fixtureColdLength;
      coldFlow += flow;
    }
    if (node.hot) {
      hotLength += fixtureHotLength;
      hotFlow += flow;
    }

    const diameterFlow = Math.sqrt((4 * flow) / (Math.PI * 1.6 * 1000)) * 1000;
    const pipeDiameter = node.pipeDia || (diameterFlow <= 11 ? 16 : diameterFlow <= 14 ? 20 : diameterFlow <= 18 ? 25 : 32);
    const internalDiameter = pipe.internalDiameter[pipeDiameter] || 13;
    const velocity = flow > 0
      ? (flow / 1000) / (Math.PI * Math.pow(internalDiameter / 1000, 2) / 4)
      : 0;
    const length = Math.max(fixtureColdLength, fixtureHotLength);
    const pressureDrop = length > 0
      ? pipe.resistance * Math.pow(velocity, 1.9) * length * 1000 /
        Math.pow(internalDiameter, 1.1) / 98000
      : 0;
    const hasDrain = node.drainDia > 0;
    const fixtureDrainLength = hasDrain ? routeLength(node, floor.riser) : 0;
    const drainDrop = fixtureDrainLength * settings.slope;
    drainLength += fixtureDrainLength;

    fixtures.push({
      node,
      name: fixtureName(node, floor.items),
      flow,
      coldLength: fixtureColdLength,
      hotLength: fixtureHotLength,
      pipeDiameter,
      velocity,
      pressureDrop,
      drainDiameter: node.drainDia,
      drainLength: fixtureDrainLength,
      drainDrop,
      velocityOk: velocity <= 2.5,
      drainSlopeOk: hasDrain ? drainDrop < 0.35 : null,
    });
  }

  const mainFlow = Math.max(coldFlow, hotFlow);
  const mainDiameterFlow = Math.sqrt((4 * mainFlow) / (Math.PI * 1.8 * 1000)) * 1000;
  const mainDiameter = mainDiameterFlow <= 13 ? 20 : mainDiameterFlow <= 17 ? 25 : 32;
  const mainInternalDiameter = pipe.internalDiameter[mainDiameter] || 16.6;
  const mainVelocity = mainFlow > 0
    ? (mainFlow / 1000) / (Math.PI * Math.pow(mainInternalDiameter / 1000, 2) / 4)
    : 0;
  let worstFixture: WaterFixtureResult | undefined;
  for (const fixture of fixtures) {
    if (!worstFixture || fixture.pressureDrop > worstFixture.pressureDrop) worstFixture = fixture;
  }
  const trunkLength = manhattan(floor.collector, floor.riser) + 1;
  const trunkDrop = pipe.resistance * Math.pow(mainVelocity, 1.9) * trunkLength * 1000 /
    Math.pow(mainInternalDiameter, 1.1) / 98000;
  const elevationDrop = worstFixture ? Math.max(0, worstFixture.node.h - floor.collector.h) / 10 : 0;
  const requiredPressure = (worstFixture?.pressureDrop ?? 0) + trunkDrop + elevationDrop + 0.2 +
    (settings.filter ? 0.15 : 0);
  const valveCount = fixtures.length * 2 + (settings.leakProtection ? 2 : 0) + (settings.filter ? 2 : 0);
  const pipeCost = (coldLength + hotLength) * pipe.pricePerMeter + drainLength * 130;
  const equipmentCost = valveCount * 450 +
    (settings.leakProtection ? 18500 : 0) +
    (settings.filter ? 7400 : 0) +
    4800;

  return {
    fixtures,
    coldFlow,
    hotFlow,
    coldLength,
    hotLength,
    drainLength,
    mainDiameter,
    mainVelocity,
    requiredPressure,
    availablePressure: settings.pressure,
    pressureOk: requiredPressure <= settings.pressure,
    pipeName: pipe.name,
    estimatedCost: pipeCost + equipmentCost,
  };
}
