import { itemPolygon, projectPointToWall, solidPolygonsIntersect, wallFrameAt, wallPolygon } from './geometry';
import type { Floor, Item, Pt } from './types';

const wallMountedKinds = new Set(['ac', 'panel', 'towel', 'hood', 'screen', 'shelf']);
const flatKinds = new Set(['rug']);
const surfaceMountedKinds = new Set(['coffee', 'mw', 'tvset', 'soundbar', 'ust', 'alice', 'router', 'lamp', 'plant', 'charger', 'cooktop', 'oven', 'sink']);
const surfaceKinds = new Set(['counter', 'desk', 'console', 'commode', 'night', 'podium', 'shelf', 'bed', 'module']);

export type PlacementOptions = {
  magnetDistance: number;
  wallGap: number;
  magnet: boolean;
  alignToWall: boolean;
  blockCollisions: boolean;
};

export const defaultPlacementOptions: PlacementOptions = {
  magnetDistance: 0.12,
  wallGap: 0,
  magnet: true,
  alignToWall: true,
  blockCollisions: false,
};

export type ItemPlacement = {
  x: number;
  y: number;
  rot: number;
  ok: boolean;
  magnet: boolean;
  surfaceId?: string;
  unlocked?: boolean;
  clash?: boolean;
};

function collidesWithWall(floor: Pick<Floor, 'walls'>, item: Item, x: number, y: number, rot: number) {
  if (wallMountedKinds.has(item.kind)) return false;
  const polygon = itemPolygon({ ...item, x, y, rot });
  return floor.walls.some(wall => solidPolygonsIntersect(polygon, wallPolygon(wall)));
}

function collidesWithItem(floor: Pick<Floor, 'items'>, item: Item, x: number, y: number, rot: number) {
  if (flatKinds.has(item.kind)) return false;
  const polygon = itemPolygon({ ...item, x, y, rot });
  return floor.items.some(other => {
    if (other.id === item.id || other.hostId === item.id || item.hostId === other.id || flatKinds.has(other.kind)) return false;
    if (item.z1 <= other.z0 + 0.01 || other.z1 <= item.z0 + 0.01) return false;
    return solidPolygonsIntersect(polygon, itemPolygon(other));
  });
}

function nearestWall(floor: Pick<Floor, 'walls'>, point: Pt) {
  let nearest: { wall: Floor['walls'][number]; ux: number; uy: number; nx: number; ny: number; x: number; y: number; t: number; distance: number } | null = null;
  for (const wall of floor.walls) {
    const projection = projectPointToWall(point, wall);
    const frame = wallFrameAt(wall, projection.offset);
    const { x, y } = projection.point;
    const { ux, uy } = frame;
    const t = projection.offset;
    const distance = projection.distance;
    if (!nearest || distance < nearest.distance) {
      nearest = { wall, ux, uy, nx: -uy, ny: ux, x, y, t, distance };
    }
  }
  return nearest;
}

function magnetPosition(
  floor: Pick<Floor, 'walls'>,
  item: Item,
  x: number,
  y: number,
  options: PlacementOptions,
) {
  if (!options.magnet) return null;
  const center = { x: x + item.w / 2, y: y + item.h / 2 };
  const nearest = nearestWall(floor, center);
  if (!nearest) return null;
  const { wall, ux, uy, nx, ny } = nearest;
  const dot = (center.x - nearest.x) * nx + (center.y - nearest.y) * ny;
  const side = dot >= 0 ? 1 : -1;
  let rot = item.rot;
  if (options.alignToWall && !wallMountedKinds.has(item.kind)) {
    rot = Math.atan2(uy, ux) * 180 / Math.PI;
    if (item.h > item.w) rot += 90;
  }
  const angle = rot * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  let halfNormal = Math.abs(item.w / 2 * (cos * nx + sin * ny)) +
    Math.abs(item.h / 2 * (-sin * nx + cos * ny));
  if (wallMountedKinds.has(item.kind)) halfNormal = Math.min(item.w, item.h) * 0.25;
  const gap = Math.abs(dot) - wall.thickness / 2 - halfNormal;
  if (gap > Math.max(0, options.magnetDistance) || gap < -0.14) return null;
  const target = wallMountedKinds.has(item.kind)
    ? wall.thickness / 2 + halfNormal * 0.4
    : wall.thickness / 2 + halfNormal + options.wallGap;
  let centerX = nearest.x + nx * side * target;
  let centerY = nearest.y + ny * side * target;
  // Угловой магнит: вторая перпендикулярная стена — вплотную к обеим
  for (const other of floor.walls) {
    if (other.id === wall.id) continue;
    const projection = projectPointToWall({ x: centerX, y: centerY }, other);
    const frame = wallFrameAt(other, projection.offset);
    if (Math.abs(frame.nx * nx + frame.ny * ny) > 0.2) continue;
    const halfOther = Math.abs(item.w / 2 * (cos * frame.nx + sin * frame.ny)) +
      Math.abs(item.h / 2 * (-sin * frame.nx + cos * frame.ny));
    const dotOther = (centerX - projection.point.x) * frame.nx + (centerY - projection.point.y) * frame.ny;
    const sideOther = dotOther >= 0 ? 1 : -1;
    const gapOther = Math.abs(dotOther) - other.thickness / 2 - halfOther;
    if (gapOther > Math.max(0, options.magnetDistance) || gapOther < -0.14) continue;
    const targetOther = other.thickness / 2 + halfOther + options.wallGap;
    centerX = projection.point.x + frame.nx * sideOther * targetOther;
    centerY = projection.point.y + frame.ny * sideOther * targetOther;
  }
  const projection = projectPointToWall({ x: centerX, y: centerY }, wall);
  const wallFrame = wallFrameAt(wall, projection.offset);
  centerX = projection.point.x + wallFrame.nx * side * target;
  centerY = projection.point.y + wallFrame.ny * side * target;
  return { x: centerX - item.w / 2, y: centerY - item.h / 2, rot };
}

function findSurface(floor: Pick<Floor, 'items'>, item: Item, x: number, y: number) {
  if (!surfaceMountedKinds.has(item.kind)) return undefined;
  const centerX = x + item.w / 2, centerY = y + item.h / 2;
  return floor.items
    .filter(other => other.id !== item.id && surfaceKinds.has(other.kind) && !other.hostId)
    .filter(other => centerX >= other.x && centerX <= other.x + other.w && centerY >= other.y && centerY <= other.y + other.h)
    .sort((a, b) => b.z1 - a.z1)[0]?.id;
}

export function snapNodeToWall(walls: Pick<Floor, 'walls'>['walls'], point: Pt, tolerance = 0.3): Pt | null {
  const nearest = nearestWall({ walls }, point);
  if (!nearest || nearest.distance > tolerance) return null;
  const dot = (point.x - nearest.x) * nearest.nx + (point.y - nearest.y) * nearest.ny;
  const side = dot >= 0 ? 1 : -1;
  const offset = nearest.wall.thickness / 2 + 0.02;
  return { x: nearest.x + nearest.nx * side * offset, y: nearest.y + nearest.ny * side * offset };
}

export type Clash = { aId: string; bId?: string; kind: 'wall' | 'item' };

export function findClashes(floor: Pick<Floor, 'walls' | 'items'>): Clash[] {
  const out: Clash[] = [];
  const solid = floor.items.filter(item => !flatKinds.has(item.kind));
  for (let i = 0; i < solid.length; i++) {
    const a = solid[i];
    const polygon = itemPolygon(a);
    if (!wallMountedKinds.has(a.kind) && floor.walls.some(wall => solidPolygonsIntersect(polygon, wallPolygon(wall)))) {
      out.push({ aId: a.id, kind: 'wall' });
    }
    for (let j = i + 1; j < solid.length; j++) {
      const b = solid[j];
      if (a.hostId === b.id || b.hostId === a.id || (a.hostId && a.hostId === b.hostId)) continue;
      if (a.z1 <= b.z0 + 0.005 || b.z1 <= a.z0 + 0.005) continue;
      if (solidPolygonsIntersect(polygon, itemPolygon(b))) out.push({ aId: a.id, bId: b.id, kind: 'item' });
    }
  }
  return out;
}

export function resolveItemMove(
  floor: Pick<Floor, 'walls' | 'items'>,
  item: Item,
  position: Pt,
  options: Partial<PlacementOptions> = {},
): ItemPlacement {
  const settings = { ...defaultPlacementOptions, ...options };
  // Свободное пересечение (по умолчанию): предмет следует за курсором сквозь
  // другие объекты, конфликт только подсвечивается. Магнит к стенам сохраняется.
  if (!settings.blockCollisions) {
    const magnet = magnetPosition(floor, item, position.x, position.y, settings);
    let x = magnet?.x ?? position.x;
    let y = magnet?.y ?? position.y;
    let rot = magnet?.rot ?? item.rot;
    let usedMagnet = Boolean(magnet);
    if (usedMagnet && collidesWithWall(floor, item, x, y, rot)) {
      x = position.x;
      y = position.y;
      rot = item.rot;
      usedMagnet = false;
    }
    const clash = collidesWithWall(floor, item, x, y, rot) || collidesWithItem(floor, item, x, y, rot);
    return { x, y, rot, ok: true, magnet: usedMagnet, clash, surfaceId: findSurface(floor, item, x, y) };
  }
  // Предмет уже стоит неверно (например, после поворота залез на соседа):
  // не блокируем тягу — следуем за курсором, чтобы конфликт можно было исправить
  const currentInvalid = collidesWithWall(floor, item, item.x, item.y, item.rot)
    || collidesWithItem(floor, item, item.x, item.y, item.rot);
  if (currentInvalid) {
    const ok = !collidesWithWall(floor, item, position.x, position.y, item.rot)
      && !collidesWithItem(floor, item, position.x, position.y, item.rot);
    return {
      x: position.x,
      y: position.y,
      rot: item.rot,
      ok,
      magnet: false,
      unlocked: true,
      surfaceId: ok ? findSurface(floor, item, position.x, position.y) : undefined,
    };
  }
  const magnet = magnetPosition(floor, item, position.x, position.y, settings);
  let x = magnet?.x ?? position.x;
  let y = magnet?.y ?? position.y;
  let rot = magnet?.rot ?? item.rot;

  if (magnet && collidesWithWall(floor, item, x, y, rot)) {
    return { x: item.x, y: item.y, rot: item.rot, ok: false, magnet: false };
  }

  if (collidesWithWall(floor, item, x, y, rot)) {
    if (!collidesWithWall(floor, item, x, item.y, rot) && !collidesWithItem(floor, item, x, item.y, rot)) {
      y = item.y;
    } else if (!collidesWithWall(floor, item, item.x, y, rot) && !collidesWithItem(floor, item, item.x, y, rot)) {
      x = item.x;
    } else {
      return { x: item.x, y: item.y, rot: item.rot, ok: false, magnet: false };
    }
  }

  if (collidesWithItem(floor, item, x, y, rot)) {
    return { x: item.x, y: item.y, rot: item.rot, ok: false, magnet: Boolean(magnet) };
  }
  return { x, y, rot, ok: true, magnet: Boolean(magnet), surfaceId: findSurface(floor, item, x, y) };
}
