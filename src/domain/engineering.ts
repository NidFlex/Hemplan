import { buildRooms, roomAt } from './geometry';
import { requiredVentilation } from './ventilation';
import type { Floor, Shaft, VentNode, WaterNode } from './types';

type PlumbingDefaults = {
  cold: boolean;
  hot: boolean;
  flow: number;
  drainDia: number;
  height: number;
};

const plumbingByItem: Record<string, PlumbingDefaults> = {
  sink: { cold: true, hot: true, flow: 0.12, drainDia: 50, height: 0.55 },
  basin: { cold: true, hot: true, flow: 0.07, drainDia: 50, height: 0.55 },
  tub: { cold: true, hot: true, flow: 0.18, drainDia: 50, height: 0.6 },
  shower: { cold: true, hot: true, flow: 0.12, drainDia: 50, height: 1.1 },
  wc: { cold: true, hot: false, flow: 0.1, drainDia: 110, height: 0.2 },
  bidet: { cold: true, hot: true, flow: 0.07, drainDia: 50, height: 0.4 },
  washer: { cold: true, hot: false, flow: 0.1, drainDia: 50, height: 0.75 },
  dw: { cold: true, hot: false, flow: 0.1, drainDia: 50, height: 0.4 },
  boiler: { cold: true, hot: true, flow: 0.1, drainDia: 0, height: 1.5 },
  towel: { cold: false, hot: true, flow: 0.05, drainDia: 0, height: 1 },
};

function nextId(prefix: string, used: Set<string>) {
  let index = 1;
  while (used.has(`${prefix}-${index}`)) index++;
  const id = `${prefix}-${index}`;
  used.add(id);
  return id;
}

export type WaterSeedResult = { floor: Floor; added: number };

export function autoWaterNodes(floor: Floor): WaterSeedResult {
  const usedIds = new Set(floor.waterNodes.map(node => node.id));
  const existingItems = new Set(floor.waterNodes.flatMap(node => node.itemId ? [node.itemId] : []));
  const addedNodes: WaterNode[] = [];

  for (const item of floor.items) {
    const defaults = plumbingByItem[item.kind];
    if (!defaults || existingItems.has(item.id)) continue;
    existingItems.add(item.id);
    addedNodes.push({
      id: nextId('water', usedIds),
      type: 'wpoint',
      itemId: item.id,
      note: item.label,
      x: item.x + item.w / 2,
      y: item.y + item.h / 2,
      h: defaults.height,
      cold: defaults.cold,
      hot: defaults.hot,
      flow: defaults.flow,
      pipeDia: 0,
      drainDia: defaults.drainDia,
    });
  }

  return {
    floor: addedNodes.length ? { ...floor, waterNodes: [...floor.waterNodes, ...addedNodes] } : floor,
    added: addedNodes.length,
  };
}

function autoShaft(id: string, x: number, y: number, label: string): Shaft {
  return { id, x, y, area: 0.026, label };
}

export type VentSeedResult = {
  floor: Floor;
  addedNodes: number;
  addedShafts: number;
};

export function autoVentilationNodes(
  floor: Floor,
  settings: Record<string, unknown> = {},
): VentSeedResult {
  const shaftIds = new Set(floor.shafts.map(shaft => shaft.id));
  let shafts = floor.shafts;
  let addedShafts = 0;
  if (shafts.length === 0) {
    shafts = [
      autoShaft(nextId('shaft', shaftIds), 0.42, 3.62, 'ВШ-1 санузел'),
      autoShaft(nextId('shaft', shaftIds), 0.42, 4.3, 'ВШ-2 кухня'),
    ];
    addedShafts = shafts.length;
  }

  const { rooms, grid } = buildRooms(floor);
  const nodeIds = new Set(floor.ventNodes.map(node => node.id));
  const nodes = [...floor.ventNodes];
  let addedNodes = 0;
  const addNode = (node: Omit<VentNode, 'id'>) => {
    nodes.push({ ...node, id: nextId('vent', nodeIds) });
    addedNodes++;
  };

  for (const room of rooms) {
    const required = requiredVentilation(room.name, room.area, settings);
    if (required <= 0) continue;
    const roomNodes = nodes.filter(node => roomAt(grid, node.x, node.y) === room.id);
    const hasExhaust = roomNodes.some(node => node.type !== 'supply');
    const isKitchen = /кухн/i.test(room.name);
    const isBathroom = /сануз/i.test(room.name);

    if (!hasExhaust) {
      const type = isKitchen ? 'hood' : 'fan';
      const shaft = isKitchen ? shafts[1] || shafts[0] : shafts[0];
      addNode({
        type,
        note: `Вытяжка ${room.name}`,
        x: room.centroid.x,
        y: room.bbox.y + 0.4,
        h: type === 'hood' ? 1.6 : 2.45,
        flow: type === 'hood' ? 450 : isBathroom ? 100 : 60,
        ductDia: type === 'hood' ? 150 : 125,
        shaftId: shaft?.id ?? null,
        checkValve: true,
      });
    }

    if (/больш|малая|спальн/i.test(room.name) &&
        !roomNodes.some(node => node.type === 'supply')) {
      addNode({
        type: 'supply',
        note: 'КИВ-125',
        x: room.bbox.x + room.bbox.w - 0.35,
        y: room.bbox.y + room.bbox.h - 0.3,
        h: 2.2,
        flow: Math.max(30, required),
        ductDia: 100,
        shaftId: null,
        checkValve: false,
      });
    }
  }

  return {
    floor: addedNodes || addedShafts ? { ...floor, shafts, ventNodes: nodes } : floor,
    addedNodes,
    addedShafts,
  };
}
