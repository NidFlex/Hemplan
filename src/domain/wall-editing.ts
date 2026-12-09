import { clampOpeningOffset, snapPointToWallNetwork, translateWall, wallFrame } from './geometry';
import type { Opening, Pt, Wall } from './types';

const JOINT_EPSILON = 0.02;

type WallEnd = 'a' | 'b';

function samePoint(first: Pt, second: Pt): boolean {
  return Math.hypot(first.x - second.x, first.y - second.y) <= JOINT_EPSILON;
}

// Стены, которые делят точку с данным концом — общий угол или стык.
export function wallsSharingPoint(walls: Wall[], point: Pt, excludeId: string): Array<{ id: string; end: WallEnd }> {
  const shared: Array<{ id: string; end: WallEnd }> = [];
  for (const wall of walls) {
    if (wall.id === excludeId) continue;
    if (samePoint(wall.a, point)) shared.push({ id: wall.id, end: 'a' });
    if (samePoint(wall.b, point)) shared.push({ id: wall.id, end: 'b' });
  }
  return shared;
}

// Привязка конца стены к сети остальных стен. Концы (углы) в приоритете —
// стены стыкуются в углах; иначе ближайшая проекция на ось стены.
export function snapWallEndpoint(walls: Wall[], wallId: string, target: Pt, tolerance: number): Pt {
  const others = walls.filter(wall => wall.id !== wallId);
  let corner: Pt | null = null;
  let cornerDistance = tolerance;
  for (const wall of others) {
    for (const point of [wall.a, wall.b]) {
      const distance = Math.hypot(point.x - target.x, point.y - target.y);
      if (distance <= cornerDistance) {
        corner = point;
        cornerDistance = distance;
      }
    }
  }
  if (corner) return corner;
  return snapPointToWallNetwork(target, others, tolerance) ?? target;
}

// Тяга конца стены: соседние стены, делящие этот угол, следуют за ним.
export function moveWallEndpoint(
  walls: Wall[],
  wallId: string,
  end: WallEnd,
  target: Pt,
  tolerance: number,
): Wall[] {
  const wall = walls.find(candidate => candidate.id === wallId);
  if (!wall) return walls;
  const original = end === 'a' ? wall.a : wall.b;
  const snapped = snapWallEndpoint(walls, wallId, target, tolerance);
  const connected = wallsSharingPoint(walls, original, wallId);
  return walls.map(candidate => {
    if (candidate.id === wallId) return { ...candidate, [end]: snapped };
    const joint = connected.find(link => link.id === candidate.id);
    if (!joint) return candidate;
    return { ...candidate, [joint.end]: snapped };
  });
}

// Перемещение стены целиком: пристыкованные стены растягиваются, углы не рвутся.
export function translateWallConnected(walls: Wall[], wallId: string, delta: Pt): Wall[] {
  const wall = walls.find(candidate => candidate.id === wallId);
  if (!wall) return walls;
  const connectedA = wallsSharingPoint(walls, wall.a, wallId);
  const connectedB = wallsSharingPoint(walls, wall.b, wallId);
  const shift = (point: Pt): Pt => ({ x: point.x + delta.x, y: point.y + delta.y });
  return walls.map(candidate => {
    if (candidate.id === wallId) return translateWall(candidate, delta);
    const jointA = connectedA.find(link => link.id === candidate.id);
    const jointB = connectedB.find(link => link.id === candidate.id);
    if (!jointA && !jointB) return candidate;
    let a = candidate.a;
    let b = candidate.b;
    if (jointA) {
      if (jointA.end === 'a') a = shift(a); else b = shift(b);
    }
    if (jointB) {
      if (jointB.end === 'a') a = shift(a); else b = shift(b);
    }
    return { ...candidate, a, b, arcMid: candidate.arcMid ? shift(candidate.arcMid) : undefined };
  });
}

// После изменения геометрии стены проёмы остаются в её пределах.
export function clampOpeningsToWalls(openings: Opening[], walls: Wall[]): Opening[] {
  return openings.map(opening => {
    const wall = walls.find(candidate => candidate.id === opening.wallId);
    if (!wall) return opening;
    const length = wallFrame(wall).length;
    const width = Math.min(opening.width, length);
    const offset = clampOpeningOffset(wall, { ...opening, width }, opening.offset);
    return width === opening.width && offset === opening.offset ? opening : { ...opening, width, offset };
  });
}

// Точная длина стены из инспектора: конец b откладывается вдоль направления,
// привязка к сети и сохранение стыков — как при тяге конца.
export function setWallLength(
  walls: Wall[],
  wallId: string,
  length: number,
  tolerance: number,
): Wall[] {
  const wall = walls.find(candidate => candidate.id === wallId);
  if (!wall || wall.arcMid) return walls;
  const frame = wallFrame(wall);
  const target = {
    x: wall.a.x + frame.ux * Math.max(0.1, length),
    y: wall.a.y + frame.uy * Math.max(0.1, length),
  };
  return moveWallEndpoint(walls, wallId, 'b', target, tolerance);
}
