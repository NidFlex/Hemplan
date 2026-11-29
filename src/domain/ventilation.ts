import { buildRooms, roomAt } from './geometry';
import type { Floor, Pt, RoutePoint, Shaft, VentNode } from './types';

type DuctProfile = {
  name: string;
  sizes: number[];
  price: Record<number, number>;
};

const ductProfile: DuctProfile = {
  name: 'Круглый ПВХ',
  sizes: [100, 125, 150, 160, 200, 250],
  price: { 100: 180, 125: 230, 150: 290, 160: 320, 200: 430, 250: 560 },
};

export type VentilationSettings = {
  airChanges: number;
  maxVelocity: number;
  wallHeight: number;
  stove: 'gas' | 'el';
  checkValves: boolean;
};

export const defaultVentilationSettings: VentilationSettings = {
  airChanges: 0.35,
  maxVelocity: 3,
  wallHeight: 2.7,
  stove: 'el',
  checkValves: true,
};

export type VentilationRoomResult = {
  roomId: string;
  name: string;
  area: number;
  volume: number;
  requiredExhaust: number;
  exhaust: number;
  supply: number;
  airChanges: number;
  meetsRequirement: boolean;
};

export type VentilationDuctResult = {
  node: VentNode;
  flow: number;
  diameter: number;
  velocity: number;
  length: number;
  pressureLoss: number;
  withinVelocityLimit: boolean;
  shaft: Shaft | null;
};

export type VentilationShaftResult = {
  shaft: Shaft;
  flow: number;
  capacity: number;
  withinCapacity: boolean;
};

export type VentilationCalculation = {
  rooms: VentilationRoomResult[];
  ducts: VentilationDuctResult[];
  shafts: VentilationShaftResult[];
  totalExhaust: number;
  totalSupply: number;
  totalRequired: number;
  balanced: boolean;
  ductLength: number;
  profileName: string;
  estimatedCost: number;
};

function readNumber(
  raw: Record<string, unknown>,
  key: string,
  legacyKey: string,
  fallback: number,
  mustBePositive = false,
) {
  const value = raw[key] ?? raw[legacyKey];
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (mustBePositive && value === 0)) {
    throw new RangeError(`Ventilation setting "${key}" is outside its valid range`);
  }
  return value;
}

function readCheckValveSetting(raw: Record<string, unknown>): boolean {
  const value = raw.checkValves ?? raw.check ?? defaultVentilationSettings.checkValves;
  if (typeof value === 'boolean') return value;
  if (value === 0 || value === 1) return value === 1;
  throw new RangeError('Ventilation setting "check" must be a boolean');
}

function resolveSettings(raw: Record<string, unknown>): VentilationSettings {
  const stove = raw.stove ?? defaultVentilationSettings.stove;
  if (stove !== 'gas' && stove !== 'el') throw new RangeError('Ventilation stove type must be "gas" or "el"');
  return {
    airChanges: readNumber(raw, 'airChanges', 'air', defaultVentilationSettings.airChanges),
    maxVelocity: readNumber(raw, 'maxVelocity', 'vel', defaultVentilationSettings.maxVelocity, true),
    wallHeight: readNumber(raw, 'wallHeight', 'wallH', defaultVentilationSettings.wallHeight),
    stove,
    checkValves: readCheckValveSetting(raw),
  };
}

function roomNeed(name: string, area: number, settings: VentilationSettings): number {
  if (/лоджи|балкон/i.test(name)) return 0;
  if (/кухн/i.test(name)) return settings.stove === 'gas' ? 90 : 60;
  if (/сануз|ванн/i.test(name)) return 50;
  if (/гардероб|кладов/i.test(name)) return Math.round(area * 1.5 * settings.airChanges * 2.7);
  if (/прихож|коридор/i.test(name)) return 0;
  return Math.max(30, Math.round(area * 2.7 * settings.airChanges));
}

export function requiredVentilation(name: string, area: number, rawSettings: Record<string, unknown> = {}) {
  return roomNeed(name, area, resolveSettings(rawSettings));
}

function manhattan(a: Pt, b: Pt) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function routeLength(points: RoutePoint[]): number {
  let length = 0;
  for (let index = 0; index < points.length - 1; index++) {
    const from = points[index];
    const to = points[index + 1];
    length += Math.hypot(to.x - from.x, to.y - from.y) + Math.abs((to.z || 0) - (from.z || 0));
  }
  return length;
}

function effectiveFlow(node: VentNode): number {
  if (node.type !== 'grille') return node.flow || 0;
  const diameter = node.ductDia || 100;
  return Math.round(3600 * Math.PI * Math.pow(diameter / 1000, 2) / 4 * 0.85);
}

export function calculateVentilation(
  floor: Pick<Floor, 'walls' | 'openings' | 'roomNames' | 'ventNodes' | 'shafts'>,
  rawSettings: Record<string, unknown> = {},
): VentilationCalculation {
  const settings = resolveSettings(rawSettings);
  const { rooms: planRooms, grid } = buildRooms(floor);
  const shaftsById = new Map(floor.shafts.map(shaft => [shaft.id, shaft]));
  const flowsByNodeId = new Map(floor.ventNodes.map(node => [node.id, effectiveFlow(node)]));
  const rooms: VentilationRoomResult[] = [];
  const shaftLoads = new Map(floor.shafts.map(shaft => [shaft.id, { flow: 0 }]));
  let totalExhaust = 0, totalSupply = 0, totalRequired = 0;

  for (const room of planRooms) {
    const requiredExhaust = roomNeed(room.name, room.area, settings);
    const roomNodes = floor.ventNodes.filter(node => roomAt(grid, node.x, node.y) === room.id);
    let exhaust = 0, supply = 0;
    for (const node of roomNodes) {
      const flow = flowsByNodeId.get(node.id) ?? 0;
      if (node.type === 'supply') {
        supply += flow;
      } else {
        exhaust += flow;
        const shaftLoad = node.shaftId ? shaftLoads.get(node.shaftId) : undefined;
        if (shaftLoad) shaftLoad.flow += flow;
      }
    }
    const volume = room.area * 2.7;
    totalRequired += requiredExhaust;
    totalExhaust += exhaust;
    totalSupply += supply;
    rooms.push({
      roomId: room.id,
      name: room.name,
      area: room.area,
      volume,
      requiredExhaust,
      exhaust,
      supply,
      airChanges: room.area > 0 ? exhaust / volume : 0,
      meetsRequirement: requiredExhaust <= 0 || exhaust >= requiredExhaust * 0.93,
    });
  }

  const ducts: VentilationDuctResult[] = [];
  for (const node of floor.ventNodes) {
    if (node.type === 'supply') continue;
    const flow = flowsByNodeId.get(node.id) ?? 0;
    if (flow <= 0) continue;
    const requiredDiameter = Math.sqrt(4 * flow / (Math.PI * settings.maxVelocity * 3600)) * 1000;
    const diameter = ductProfile.sizes.find(size => size >= requiredDiameter) ??
      ductProfile.sizes[ductProfile.sizes.length - 1];
    const velocity = (flow / 3600) / (Math.PI * Math.pow(diameter / 1000, 2) / 4);
    const shaft = node.shaftId ? shaftsById.get(node.shaftId) ?? null : null;
    const directLength = shaft
      ? (manhattan(node, shaft) + Math.abs(node.h - settings.wallHeight)) * 1.15
      : 1.5;
    const length = node.waypoints && node.waypoints.length > 1
      ? routeLength(node.waypoints) * 1.15
      : directLength;
    const pressureLoss = length * 2.1 + (node.checkValve ? 12 : 0) + (node.type === 'hood' ? 25 : 8);
    ducts.push({
      node,
      flow,
      diameter,
      velocity,
      length,
      pressureLoss,
      withinVelocityLimit: velocity <= settings.maxVelocity * 1.15,
      shaft,
    });
  }

  const shafts = floor.shafts.map(shaft => {
    const flow = shaftLoads.get(shaft.id)?.flow ?? 0;
    const capacity = Math.round(3600 * shaft.area * 1.2);
    return { shaft, flow, capacity, withinCapacity: flow <= capacity };
  });
  const ductLength = ducts.reduce((sum, duct) => sum + duct.length, 0);
  const ductCost = ducts.reduce((sum, duct) => sum + duct.length * (ductProfile.price[duct.diameter] || 250), 0);
  const equipmentCost = floor.ventNodes.reduce((sum, node) =>
    sum + (node.type === 'fan' ? 2600 : node.type === 'hood' ? 12000 : node.type === 'supply' ? 3400 : 780), 0);
  const checkValveCost = settings.checkValves
    ? floor.ventNodes.filter(node => node.type !== 'supply').length * 680
    : 0;

  return {
    rooms,
    ducts,
    shafts,
    totalExhaust,
    totalSupply,
    totalRequired,
    balanced: totalSupply >= totalExhaust * 0.9,
    ductLength,
    profileName: ductProfile.name,
    estimatedCost: ductCost + equipmentCost + checkValveCost,
  };
}
