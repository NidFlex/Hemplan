import { projectSchema } from './schema';
import type { Circuit, Floor, Item, Link, Opening, Project, Pt, Shaft, System, Trunk, VentNode, Wall, WaterNode, Node } from './types';

export const CURRENT_SCHEMA_VERSION = 1;

type Dict = Record<string, unknown>;

function object(value: unknown): Dict {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Dict : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function number(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function bool(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function point(value: unknown, fallback: Pt = { x: 0, y: 0 }): Pt {
  const source = object(value);
  return { x: number(source.x, fallback.x), y: number(source.y, fallback.y) };
}

function routePoint(value: unknown): Pt & { z?: number } {
  const source = object(value);
  return {
    ...point(source),
    z: typeof source.z === 'number' && Number.isFinite(source.z) ? source.z : undefined,
  };
}

function mapPoly(value: unknown): Array<{ x: number; y: number }> | undefined {
  if (!Array.isArray(value)) return undefined;
  const points = value
    .map(point => object(point))
    .filter(point => Number.isFinite(point.x) && Number.isFinite(point.y))
    .map(point => ({ x: Number(point.x), y: Number(point.y) }));
  return points.length >= 3 ? points : undefined;
}

function extras(source: Dict, recognized: string[]): Record<string, unknown> | undefined {
  const retained = Object.fromEntries(Object.entries(source).filter(([key]) => !recognized.includes(key)));
  const existing = object(source.extra);
  const extra = { ...retained, ...existing };
  return Object.keys(extra).length ? extra : undefined;
}

function mapWall(value: unknown, index: number): Wall {
  const source = object(value);
  const kind = source.kind === 'int' || source.kind === 'part' ? source.kind : 'ext';
  const material = ['concrete', 'brick', 'block', 'gypsum', 'wood', 'glass', 'other'].includes(String(source.material))
    ? source.material as Wall['material']
    : kind === 'ext' ? 'concrete' : kind === 'part' ? 'gypsum' : 'brick';
  return {
    id: text(source.id, `wall-${index + 1}`),
    a: point(source.a),
    b: point(source.b),
    arcMid: source.arcMid && typeof source.arcMid === 'object' ? point(source.arcMid) : undefined,
    thickness: number(source.thickness ?? source.t, 0.12),
    kind,
    height: number(source.height ?? source.h, 2.7),
    material,
    loadBearing: bool(source.loadBearing, kind === 'ext'),
    demolishable: bool(source.demolishable, kind === 'part'),
    extra: extras(source, ['id', 'a', 'b', 'arcMid', 'thickness', 't', 'kind', 'height', 'h', 'material', 'loadBearing', 'demolishable', 'extra']),
  };
}

function mapOpening(value: unknown, index: number): Opening {
  const source = object(value);
  const type = ['door', 'window', 'slide', 'proem', 'glass'].includes(String(source.type))
    ? source.type as Opening['type']
    : 'door';
  return {
    id: text(source.id, `opening-${index + 1}`),
    wallId: text(source.wallId ?? source.wall, ''),
    type,
    offset: Math.max(0, number(source.offset ?? source.off, 0)),
    width: Math.max(0.01, number(source.width ?? source.w, 0.8)),
    height: Math.max(0, number(source.height ?? source.h, 2.05)),
    sill: Math.max(0, number(source.sill, 0)),
    side: typeof source.side === 'number' ? source.side : undefined,
    hinge: source.hinge === 'b' ? 'b' : source.hinge === 'a' ? 'a' : undefined,
    mount: source.mount === 'side-a' || source.mount === 'side-b' ? source.mount : source.mount === 'center' ? 'center' : undefined,
    gap: typeof source.gap === 'number' ? Math.max(0, source.gap) : undefined,
    label: typeof source.label === 'string' ? source.label : undefined,
    extra: extras(source, ['id', 'wallId', 'wall', 'type', 'offset', 'off', 'width', 'w', 'height', 'h', 'sill', 'side', 'hinge', 'mount', 'gap', 'label', 'extra']),
  };
}

function mapItem(value: unknown, index: number): Item {
  const source = object(value);
  const z0 = number(source.z0, 0);
  const height = Math.max(0, number(source.z1, number(source.ih, z0 + 0.8)));
  return {
    id: text(source.id, `item-${index + 1}`),
    kind: text(source.kind, 'module'),
    x: number(source.x, 0),
    y: number(source.y, 0),
    w: Math.max(0.01, number(source.w, 0.6)),
    h: Math.max(0.01, number(source.h, 0.6)),
    rot: number(source.rot, 0),
    z0,
    z1: height,
    label: text(source.label, text(source.kind, 'Предмет')),
    watt: number(source.watt, 0),
    color: typeof (source.color ?? source.col) === 'string' && /^#[\da-f]{6}$/i.test(String(source.color ?? source.col))
      ? String(source.color ?? source.col)
      : undefined,
    hostId: typeof (source.hostId ?? source.host) === 'string' ? String(source.hostId ?? source.host) : undefined,
    insetId: typeof (source.insetId ?? source.inset) === 'string' ? String(source.insetId ?? source.inset) : undefined,
    locked: typeof source.locked === 'boolean' ? source.locked : undefined,
    module: Object.keys(object(source.m)).length ? object(source.m) : undefined,
    poly: mapPoly(source.poly),
    back: Number.isFinite(source.back) ? Math.max(0, Number(source.back)) : undefined,
    extra: extras(source, ['id', 'kind', 'x', 'y', 'w', 'h', 'rot', 'z0', 'z1', 'ih', 'label', 'watt', 'color', 'col', 'hostId', 'host', 'insetId', 'inset', 'locked', 'm', 'poly', 'back', 'extra']),
  };
}

function mapNode(value: unknown, index: number, floorId: string): Node {
  const source = object(value);
  return {
    id: text(source.id, `node-${index + 1}`),
    kind: text(source.kind ?? source.type, 'outlet'),
    x: number(source.x, 0),
    y: number(source.y, 0),
    h: number(source.h, 0.3),
    count: Math.max(0, number(source.count ?? source.n, 1)),
    circuitId: typeof (source.circuitId ?? source.circ) === 'string' ? String(source.circuitId ?? source.circ) : null,
    feedId: typeof (source.feedId ?? source.feed) === 'string' ? String(source.feedId ?? source.feed) : null,
    note: text(source.note, ''),
    label: text(source.label, text(source.type, 'Узел')),
    floorId,
    controls: Array.isArray(source.controls) ? source.controls.filter((id): id is string => typeof id === 'string') : undefined,
    extra: extras(source, ['id', 'kind', 'type', 'x', 'y', 'h', 'count', 'n', 'circuitId', 'circ', 'feedId', 'feed', 'note', 'label', 'floorId', 'controls', 'extra']),
  };
}

function mapWaterNode(value: unknown, index: number): WaterNode {
  const source = object(value);
  return {
    id: text(source.id, `water-${index + 1}`),
    type: text(source.type, 'wpoint'),
    itemId: typeof (source.itemId ?? source.item) === 'string' ? String(source.itemId ?? source.item) : undefined,
    note: typeof source.note === 'string' ? source.note : undefined,
    x: number(source.x, 0),
    y: number(source.y, 0),
    h: number(source.h, 0),
    cold: bool(source.cold),
    hot: bool(source.hot),
    flow: Math.max(0, number(source.flow ?? source.q, 0)),
    pipeDia: Math.max(0, number(source.pipeDia ?? source.du, 0)),
    drainDia: Math.max(0, number(source.drainDia ?? source.drain, 0)),
    waypoints: Array.isArray(source.waypoints ?? source.wp) ? array(source.waypoints ?? source.wp).map(p => point(p)) : undefined,
    drainWaypoints: Array.isArray(source.drainWaypoints ?? source.dwp) ? array(source.drainWaypoints ?? source.dwp).map(routePoint) : undefined,
    extra: extras(source, ['id', 'type', 'itemId', 'item', 'note', 'x', 'y', 'h', 'cold', 'hot', 'flow', 'q', 'pipeDia', 'du', 'drainDia', 'drain', 'waypoints', 'wp', 'drainWaypoints', 'dwp', 'extra']),
  };
}

function mapVentNode(value: unknown, index: number): VentNode {
  const source = object(value);
  return {
    id: text(source.id, `vent-${index + 1}`),
    type: text(source.type, 'fan'),
    note: typeof source.note === 'string' ? source.note : undefined,
    x: number(source.x, 0),
    y: number(source.y, 0),
    h: number(source.h, 0),
    flow: Math.max(0, number(source.flow ?? source.q, 0)),
    ductDia: Math.max(0, number(source.ductDia ?? source.du, 0)),
    shaftId: typeof (source.shaftId ?? source.shaft) === 'string' ? String(source.shaftId ?? source.shaft) : null,
    checkValve: bool(source.checkValve ?? source.check),
    waypoints: Array.isArray(source.waypoints ?? source.wp) ? array(source.waypoints ?? source.wp).map(routePoint) : undefined,
    extra: extras(source, ['id', 'type', 'note', 'x', 'y', 'h', 'flow', 'q', 'ductDia', 'du', 'shaftId', 'shaft', 'checkValve', 'check', 'waypoints', 'wp', 'extra']),
  };
}

function mapCircuit(value: unknown, index: number): Circuit {
  const source = object(value);
  return {
    id: text(source.id, `circuit-${index + 1}`),
    tag: text(source.tag, `Г${index + 1}`),
    name: text(source.name, `Группа ${index + 1}`),
    kind: text(source.kind, 'out'),
    amp: Math.max(0, number(source.amp, 16)),
    rcd: bool(source.rcd ?? source.rc),
    leakMA: Math.max(0, number(source.leakMA ?? source.leak, 30)),
    direct: bool(source.direct),
    cable: text(source.cable, '3x2.5'),
    phase: number(source.phase, 1),
    extra: extras(source, ['id', 'tag', 'name', 'kind', 'amp', 'rcd', 'rc', 'leakMA', 'leak', 'direct', 'cable', 'phase', 'extra']),
  };
}

function roleFor(fromId: string, toId: string, nodes: Node[]): Link['role'] {
  const from = nodes.find(node => node.id === fromId);
  const to = nodes.find(node => node.id === toId);
  if (from && to && ['panel', 'jbox'].includes(from.kind) && ['panel', 'jbox'].includes(to.kind)) return 'trunk';
  if (from?.kind === 'jbox' || to?.kind === 'jbox') return 'branch';
  return 'tap';
}

function mapLink(value: unknown, index: number, nodes: Node[]): Link {
  const source = object(value);
  const toId = text(source.toId ?? source.to, `node-${index + 1}`);
  const to = nodes.find(node => node.id === toId);
  const panel = nodes.find(node => node.kind === 'panel');
  const is380 = to?.kind === 'outlet380';
  const fromId = is380 && panel ? panel.id : text(source.fromId ?? source.from, '');
  const from = nodes.find(node => node.id === fromId);
  const rawWaypoints = Array.isArray(source.waypoints ?? source.wp)
    ? array(source.waypoints ?? source.wp).map(p => point(p))
    : [];
  const hasSavedEndpoints = rawWaypoints.length >= 2 && from && to &&
    Math.hypot(rawWaypoints[0].x - from.x, rawWaypoints[0].y - from.y) < 0.07 &&
    Math.hypot(rawWaypoints[rawWaypoints.length - 1].x - to.x, rawWaypoints[rawWaypoints.length - 1].y - to.y) < 0.07;
  if (is380 && panel) to.feedId = panel.id;
  return {
    id: text(source.id, `link-${index + 1}`),
    fromId,
    toId,
    circuitId: typeof (source.circuitId ?? source.circ) === 'string' ? String(source.circuitId ?? source.circ) : null,
    cable: text(source.cable, ''),
    waypoints: hasSavedEndpoints ? rawWaypoints.slice(1, -1) : rawWaypoints,
    length: Math.max(0, number(source.length ?? source.len, 0)),
    role: is380 ? 'tap' : roleFor(fromId, toId, nodes),
    extra: extras(source, ['id', 'fromId', 'from', 'toId', 'to', 'circuitId', 'circ', 'cable', 'waypoints', 'wp', 'length', 'len', 'role', 'extra']),
  };
}

function validSystem(value: unknown): System {
  return value === 'water' || value === 'drain' || value === 'vent' ? value : 'elec';
}

function mapTrunk(value: unknown, index: number): Trunk {
  const source = object(value);
  const rawLevel = source.level;
  return {
    id: text(source.id, `trunk-${index + 1}`),
    system: validSystem(source.system ?? source.sys),
    level: rawLevel === 'floor' || rawLevel === 'wall' || rawLevel === 'ceil' ? rawLevel : number(rawLevel, 0),
    waypoints: array(source.waypoints ?? source.wp).map(p => point(p)),
    members: array(source.members).filter((member): member is string => typeof member === 'string'),
    manual: bool(source.manual),
    label: text(source.label, `Магистраль ${index + 1}`),
    parentId: typeof source.parentId === 'string'
      ? source.parentId
      : typeof source.parent === 'string' ? source.parent : undefined,
    extra: extras(source, ['id', 'system', 'sys', 'level', 'waypoints', 'wp', 'members', 'manual', 'label', 'parentId', 'parent', 'extra', 'key']),
  };
}

function mapShaft(value: unknown, index: number): Shaft {
  const source = object(value);
  return {
    id: text(source.id, `shaft-${index + 1}`),
    x: number(source.x, 0),
    y: number(source.y, 0),
    area: Math.max(0, number(source.area, 0)),
    label: text(source.label, 'Шахта'),
    extra: extras(source, ['id', 'x', 'y', 'area', 'label', 'extra']),
  };
}

function mapFloor(source: Dict, index: number): Floor {
  const id = text(source.id, `floor-${index + 1}`);
  const nodes = array(source.nodes).map((value, nodeIndex) => mapNode(value, nodeIndex, id));
  const links = array(source.links).map((value, linkIndex) => mapLink(value, linkIndex, nodes));
  return {
    id,
    name: text(source.name, `Этаж ${index + 1}`),
    level: number(source.level, index),
    elevation: number(source.elevation, 0),
    walls: array(source.walls).map(mapWall),
    openings: array(source.openings ?? source.opens).map(mapOpening),
    items: array(source.items).map(mapItem),
    nodes,
    links,
    waterNodes: array(source.waterNodes ?? source.wn).map(mapWaterNode),
    ventNodes: array(source.ventNodes ?? source.vn).map(mapVentNode),
    shafts: array(source.shafts).map(mapShaft),
    trunks: array(source.trunks).map(mapTrunk),
    riser: point(source.riser, { x: 0.55, y: 3.72 }),
    collector: { ...point(source.collector ?? source.col, { x: 0.95, y: 3.35 }), h: number(object(source.collector ?? source.col).h, 0.6) },
    roomNames: Object.fromEntries(Object.entries(object(source.roomNames ?? source.names)).filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
    extra: extras(source, ['id', 'name', 'level', 'elevation', 'walls', 'openings', 'opens', 'items', 'nodes', 'links', 'waterNodes', 'wn', 'ventNodes', 'vn', 'shafts', 'trunks', 'riser', 'collector', 'col', 'roomNames', 'names', 'circuits', 'extra']),
  };
}

export function migrateProject(input: unknown): Project {
  const raw = object(input);
  if (typeof raw.schemaVersion === 'number') {
    if (raw.schemaVersion !== CURRENT_SCHEMA_VERSION) {
      throw new Error(`Unsupported project schema version: ${raw.schemaVersion}`);
    }
    return projectSchema.parse(raw) as Project;
  }

  const doc = object(raw.doc ?? raw);
  const circuits = array(doc.circuits ?? doc.circs).map(mapCircuit);
  const savedFloors = array(raw.floors)
    .map(object)
    .filter(floor => floor.data !== null && typeof floor.data === 'object')
    .map((floor): Dict => ({ ...object(floor.data), id: floor.id, name: floor.name }));
  const embeddedFloors = array(doc.floors).map(object);
  const floorCandidates: Dict[] = savedFloors.length
    ? savedFloors
    : embeddedFloors.length
      ? embeddedFloors
      : [doc];
  const projectCircuits = new Map(circuits.map(circuit => [circuit.id, circuit]));
  for (const floor of floorCandidates) {
    for (const circuit of array(floor.circuits ?? floor.circs).map(mapCircuit)) {
      projectCircuits.set(circuit.id, circuit);
    }
  }
  circuits.splice(0, circuits.length, ...projectCircuits.values());
  const now = new Date().toISOString();
  const project: Project = {
    id: text(doc.id, `v43-${Math.abs(hashString(JSON.stringify(doc))).toString(36)}`),
    name: text(doc.name, 'Импортированный проект'),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    createdAt: text(doc.createdAt, now),
    updatedAt: text(doc.updatedAt, now),
    settings: object(raw.settings ?? raw.set),
    floors: floorCandidates.map(mapFloor),
    library: array(raw.library ?? raw.lib).map(value => object(value)),
    variants: object(raw.variants),
    circuits,
    extra: extras(raw, ['doc', 'set', 'settings', 'lib', 'library', 'variants', 'extra']),
  };
  return projectSchema.parse(project) as Project;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash >>> 0;
}
