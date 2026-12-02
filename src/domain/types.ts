export type Pt = { x: number; y: number };
export type System = 'elec' | 'water' | 'drain' | 'vent';
export type RouteRole = 'trunk' | 'branch' | 'tap';
export type WallMaterial = 'concrete' | 'brick' | 'block' | 'gypsum' | 'wood' | 'glass' | 'other';

export type Wall = {
  id: string;
  a: Pt;
  b: Pt;
  arcMid?: Pt;
  thickness: number;
  kind: 'ext' | 'int' | 'part';
  height: number;
  material?: WallMaterial;
  loadBearing?: boolean;
  demolishable?: boolean;
  extra?: Record<string, unknown>;
};

export type Opening = {
  id: string;
  wallId: string;
  type: 'door' | 'window' | 'slide' | 'proem' | 'glass';
  offset: number;
  width: number;
  height: number;
  sill: number;
  side?: number;
  hinge?: 'a' | 'b';
  mount?: 'center' | 'side-a' | 'side-b';
  gap?: number;
  label?: string;
  extra?: Record<string, unknown>;
};

export type Item = {
  id: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  z0: number;
  z1: number;
  label: string;
  watt: number;
  color?: string;
  hostId?: string;
  insetId?: string;
  locked?: boolean;
  module?: Record<string, unknown>;
  poly?: Pt[];
  back?: number;
  extra?: Record<string, unknown>;
};

export type Node = {
  id: string;
  kind: string;
  x: number;
  y: number;
  h: number;
  count: number;
  circuitId: string | null;
  feedId: string | null;
  note: string;
  label: string;
  floorId: string;
  controls?: string[];
  extra?: Record<string, unknown>;
};

export type WaterNode = {
  id: string;
  type: string;
  itemId?: string;
  note?: string;
  x: number;
  y: number;
  h: number;
  cold: boolean;
  hot: boolean;
  flow: number;
  pipeDia?: number;
  drainDia: number;
  waypoints?: Pt[];
  drainWaypoints?: RoutePoint[];
  extra?: Record<string, unknown>;
};

export type RoutePoint = Pt & { z?: number };

export type VentNode = {
  id: string;
  type: string;
  note?: string;
  x: number;
  y: number;
  h: number;
  flow: number;
  ductDia: number;
  shaftId: string | null;
  checkValve: boolean;
  waypoints?: RoutePoint[];
  extra?: Record<string, unknown>;
};

export type Shaft = {
  id: string;
  x: number;
  y: number;
  area: number;
  label: string;
  extra?: Record<string, unknown>;
};

export type Circuit = {
  id: string;
  tag: string;
  name: string;
  kind: string;
  amp: number;
  rcd: boolean;
  leakMA: number;
  direct: boolean;
  cable: string;
  phase: number;
  extra?: Record<string, unknown>;
};

export type Link = {
  id: string;
  fromId: string;
  toId: string;
  circuitId: string | null;
  cable: string;
  waypoints: Pt[];
  length: number;
  role: RouteRole;
  extra?: Record<string, unknown>;
};

export type Trunk = {
  id: string;
  system: System;
  level: number | 'floor' | 'wall' | 'ceil';
  waypoints: Pt[];
  members: string[];
  manual: boolean;
  label: string;
  parentId?: string;
  extra?: Record<string, unknown>;
};

export type Floor = {
  id: string;
  name: string;
  level: number;
  elevation: number;
  walls: Wall[];
  openings: Opening[];
  items: Item[];
  nodes: Node[];
  links: Link[];
  waterNodes: WaterNode[];
  ventNodes: VentNode[];
  shafts: Shaft[];
  trunks: Trunk[];
  riser: Pt;
  collector: Pt & { h: number };
  roomNames: Record<string, string>;
  extra?: Record<string, unknown>;
};

export type Project = {
  id: string;
  name: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  settings: Record<string, unknown>;
  floors: Floor[];
  library: Record<string, unknown>[];
  variants: Record<string, unknown>;
  circuits: Circuit[];
  extra?: Record<string, unknown>;
};

export type Room = {
  id: string;
  key: string;
  name: string;
  area: number;
  centroid: Pt;
  bbox: { x: number; y: number; w: number; h: number };
};
