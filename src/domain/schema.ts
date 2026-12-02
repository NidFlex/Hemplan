import { z } from 'zod';

const finite = z.number().finite();
const ptSchema = z.object({ x: finite, y: finite }).strict();
const extraSchema = z.record(z.string(), z.unknown()).optional();

export const wallSchema = z.object({
  id: z.string().min(1),
  a: ptSchema,
  b: ptSchema,
  arcMid: ptSchema.optional(),
  thickness: finite.nonnegative(),
  kind: z.enum(['ext', 'int', 'part']),
  height: finite.nonnegative(),
  material: z.enum(['concrete', 'brick', 'block', 'gypsum', 'wood', 'glass', 'other']).optional(),
  loadBearing: z.boolean().optional(),
  demolishable: z.boolean().optional(),
  extra: extraSchema,
}).strict();

export const openingSchema = z.object({
  id: z.string().min(1),
  wallId: z.string().min(1),
  type: z.enum(['door', 'window', 'slide', 'proem', 'glass']),
  offset: finite.nonnegative(),
  width: finite.positive(),
  height: finite.nonnegative(),
  sill: finite.nonnegative(),
  side: finite.optional(),
  hinge: z.enum(['a', 'b']).optional(),
  mount: z.enum(['center', 'side-a', 'side-b']).optional(),
  label: z.string().optional(),
  gap: finite.nonnegative().optional(),
  extra: extraSchema,
}).strict();

const itemSchema = z.object({
  id: z.string().min(1),
  kind: z.string().min(1),
  x: finite,
  y: finite,
  w: finite.positive(),
  h: finite.positive(),
  rot: finite,
  z0: finite,
  z1: finite,
  label: z.string(),
  watt: finite,
  color: z.string().regex(/^#[\da-f]{6}$/i).optional(),
  hostId: z.string().optional(),
  insetId: z.string().optional(),
  locked: z.boolean().optional(),
  module: z.record(z.string(), z.unknown()).optional(),
  poly: z.array(ptSchema).optional(),
  back: finite.nonnegative().optional(),
  extra: extraSchema,
}).strict();

const nodeSchema = z.object({
  id: z.string().min(1),
  kind: z.string().min(1),
  x: finite,
  y: finite,
  h: finite,
  count: finite.nonnegative(),
  circuitId: z.string().nullable(),
  feedId: z.string().nullable(),
  controls: z.array(z.string()).optional(),
  note: z.string(),
  label: z.string(),
  floorId: z.string().min(1),
  extra: extraSchema,
}).strict();

const waterNodeSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  itemId: z.string().optional(),
  note: z.string().optional(),
  x: finite,
  y: finite,
  h: finite,
  cold: z.boolean(),
  hot: z.boolean(),
  flow: finite.nonnegative(),
  pipeDia: finite.nonnegative().optional(),
  drainDia: finite.nonnegative(),
  waypoints: z.array(ptSchema).optional(),
  drainWaypoints: z.array(ptSchema.extend({ z: finite.optional() })).optional(),
  extra: extraSchema,
}).strict();

const ventNodeSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  note: z.string().optional(),
  x: finite,
  y: finite,
  h: finite,
  flow: finite.nonnegative(),
  ductDia: finite.nonnegative(),
  shaftId: z.string().nullable(),
  checkValve: z.boolean(),
  waypoints: z.array(ptSchema.extend({ z: finite.optional() })).optional(),
  extra: extraSchema,
}).strict();

const shaftSchema = z.object({
  id: z.string().min(1),
  x: finite,
  y: finite,
  area: finite.nonnegative(),
  label: z.string(),
  extra: extraSchema,
}).strict();

const circuitSchema = z.object({
  id: z.string().min(1),
  tag: z.string(),
  name: z.string(),
  kind: z.string(),
  amp: finite.nonnegative(),
  rcd: z.boolean(),
  leakMA: finite.nonnegative(),
  direct: z.boolean(),
  cable: z.string(),
  phase: finite,
  extra: extraSchema,
}).strict();

const linkSchema = z.object({
  id: z.string().min(1),
  fromId: z.string().min(1),
  toId: z.string().min(1),
  circuitId: z.string().nullable(),
  cable: z.string(),
  waypoints: z.array(ptSchema),
  length: finite.nonnegative(),
  role: z.enum(['trunk', 'branch', 'tap']),
  extra: extraSchema,
}).strict();

const trunkSchema = z.object({
  id: z.string().min(1),
  system: z.enum(['elec', 'water', 'drain', 'vent']),
  level: z.union([z.enum(['floor', 'wall', 'ceil']), finite]),
  waypoints: z.array(ptSchema),
  members: z.array(z.string()),
  manual: z.boolean(),
  label: z.string(),
  parentId: z.string().optional(),
  extra: extraSchema,
}).strict();

const floorSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  level: finite,
  elevation: finite,
  walls: z.array(wallSchema),
  openings: z.array(openingSchema),
  items: z.array(itemSchema),
  nodes: z.array(nodeSchema),
  links: z.array(linkSchema),
  waterNodes: z.array(waterNodeSchema),
  ventNodes: z.array(ventNodeSchema),
  shafts: z.array(shaftSchema),
  trunks: z.array(trunkSchema),
  riser: ptSchema,
  collector: ptSchema.extend({ h: finite }),
  roomNames: z.record(z.string(), z.string()),
  extra: extraSchema,
}).strict();

export const projectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  schemaVersion: z.number().int().positive(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  settings: z.record(z.string(), z.unknown()),
  floors: z.array(floorSchema).min(1),
  library: z.array(z.record(z.string(), z.unknown())),
  variants: z.record(z.string(), z.unknown()),
  circuits: z.array(circuitSchema),
  extra: extraSchema,
}).strict();

export type ParsedProject = z.infer<typeof projectSchema>;

export function validateProject(input: unknown): ParsedProject {
  return projectSchema.parse(input);
}
