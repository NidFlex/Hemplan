import { buildRooms } from './geometry';
import type { Floor, Room } from './types';

/**
 * Освещение rooms по остеклению (§4, Ф4).
 * Честная аппроксимация: отношение площади остекления к площади помещения
 * (window-to-floor ratio). Это НЕ замена нормативного расчёта КЕО — оценка
 * для UI-подсказок, помечена в тексте отчёта.
 */
export type DaylightRating = 'none' | 'low' | 'moderate' | 'high';

export type RoomDaylight = {
  roomId: string;
  name: string;
  area: number;
  glassArea: number;
  ratio: number;
  rating: DaylightRating;
  windows: number;
};

export type DaylightReport = {
  rooms: RoomDaylight[];
  floorGlassArea: number;
  floorArea: number;
  floorRatio: number;
  coveredShare: number;
};

const GLASS_TYPES = new Set(['window', 'slide', 'glass']);

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function ratingOf(ratio: number): DaylightRating {
  if (ratio <= 0) return 'none';
  if (ratio < 0.1) return 'low';
  if (ratio < 0.2) return 'moderate';
  return 'high';
}

function roomContains(room: Room, x: number, y: number): boolean {
  return x >= room.bbox.x && x <= room.bbox.x + room.bbox.w && y >= room.bbox.y && y <= room.bbox.y + room.bbox.h;
}

function nearestRoom(rooms: Room[], x: number, y: number): Room | null {
  let best: Room | null = null;
  let bestDist = Infinity;
  for (const room of rooms) {
    const dist = (room.centroid.x - x) ** 2 + (room.centroid.y - y) ** 2;
    if (dist < bestDist) { bestDist = dist; best = room; }
  }
  return best;
}

export function daylightReport(floor: Pick<Floor, 'walls' | 'openings' | 'roomNames'>): DaylightReport {
  const { rooms } = buildRooms(floor);
  const wallById = new Map(floor.walls.map(wall => [wall.id, wall]));
  const glassByRoom = new Map<string, number>();
  const windowsByRoom = new Map<string, number>();

  for (const opening of floor.openings) {
    if (!GLASS_TYPES.has(opening.type)) continue;
    const wall = wallById.get(opening.wallId);
    if (!wall) continue;
    const dx = wall.b.x - wall.a.x;
    const dy = wall.b.y - wall.a.y;
    const len = Math.hypot(dx, dy);
    const t = len > 0 ? Math.min((opening.offset + opening.width / 2) / len, 1) : 0;
    const point = { x: wall.a.x + dx * t, y: wall.a.y + dy * t };
    const inside = rooms.find(room => roomContains(room, point.x, point.y));
    const room = inside ?? nearestRoom(rooms, point.x, point.y);
    if (!room) continue;
    glassByRoom.set(room.id, (glassByRoom.get(room.id) ?? 0) + opening.width * opening.height);
    windowsByRoom.set(room.id, (windowsByRoom.get(room.id) ?? 0) + 1);
  }

  const rows: RoomDaylight[] = rooms.map(room => {
    const glassArea = glassByRoom.get(room.id) ?? 0;
    const ratio = room.area > 0 ? glassArea / room.area : 0;
    return {
      roomId: room.id,
      name: room.name,
      area: round2(room.area),
      glassArea: round2(glassArea),
      ratio: round4(ratio),
      rating: ratingOf(ratio),
      windows: windowsByRoom.get(room.id) ?? 0,
    };
  });

  const floorGlassArea = rows.reduce((sum, row) => sum + row.glassArea, 0);
  const floorArea = rows.reduce((sum, row) => sum + row.area, 0);
  const covered = rows.filter(row => row.windows > 0).length;

  return {
    rooms: rows,
    floorGlassArea: round2(floorGlassArea),
    floorArea: round2(floorArea),
    floorRatio: floorArea > 0 ? round4(floorGlassArea / floorArea) : 0,
    coveredShare: rows.length ? Math.round((covered / rows.length) * 100) / 100 : 0,
  };
}