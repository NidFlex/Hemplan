import { buildRooms, roomAt } from './geometry';
import type { Floor, Room, Wall } from './types';

/**
 * Акустика планировки (§4, Ф4): смежность «шумных» и «тихих» помещений
 * через общие стены. Оценка по материалу стены (конкретный классификатор
 * звукоизоляции, не лабораторное измерение).
 */
export type Isolation = 'good' | 'medium' | 'weak';
export type AcousticPair = {
  roomId: string;
  roomName: string;
  otherId: string;
  otherName: string;
  noisyRole: 'source' | 'receiver';
  wallMaterial: string;
  isolation: Isolation;
  conflict: boolean;
};

export type AcousticReport = {
  pairs: AcousticPair[];
  noisyRooms: string[];
  quietRooms: string[];
  conflicts: number;
};

const NOISY_ITEM_KINDS = new Set(['tub', 'shower', 'wc', 'washer', 'dryer', 'cooktop', 'oven', 'hood', 'ac', 'speaker', 'soundbar', 'tvset', 'screen', 'ust', 'robot']);
const NOISY_NAME = /кух|ванн|сануз|прихож|коридор|гардероб/i;
const QUIET_NAME = /спальн|гостин|детск|кабинет|рабоч|гостиная/i;

function isolationOf(wall: Wall): Isolation {
  const material = wall.material ?? 'other';
  switch (material) {
    case 'concrete':
    case 'brick':
    case 'block':
      return 'good';
    case 'glass':
      return 'weak';
    default:
      return 'medium';
  }
}

function classify(room: Room, items: Floor['items']): 'noisy' | 'quiet' | null {
  const hasNoisy = items.some(item => NOISY_ITEM_KINDS.has(item.kind) && item.x >= room.bbox.x && item.x <= room.bbox.x + room.bbox.w && item.y >= room.bbox.y && item.y <= room.bbox.y + room.bbox.h);
  if (hasNoisy || NOISY_NAME.test(room.name)) return 'noisy';
  if (QUIET_NAME.test(room.name)) return 'quiet';
  return null;
}

export function acousticReport(floor: Pick<Floor, 'walls' | 'openings' | 'items' | 'roomNames'>): AcousticReport {
  const { rooms, grid } = buildRooms(floor);
  const byId = new Map(rooms.map(room => [room.id, room]));
  const noisyRooms: string[] = [];
  const quietRooms: string[] = [];
  const roleById = new Map<string, 'noisy' | 'quiet'>();

  for (const room of rooms) {
    const role = classify(room, floor.items);
    if (role === 'noisy') { noisyRooms.push(room.id); roleById.set(room.id, 'noisy'); }
    if (role === 'quiet') { quietRooms.push(room.id); roleById.set(room.id, 'quiet'); }
  }

  const pairs: AcousticPair[] = [];
  const seen = new Set<string>();

  for (const wall of floor.walls) {
    if (wall.kind === 'ext') continue;
    const dx = wall.b.x - wall.a.x;
    const dy = wall.b.y - wall.a.y;
    const len = Math.hypot(dx, dy);
    if (len <= 0) continue;
    const nx = -dy / len;
    const ny = dx / len;
    const offset = wall.thickness / 2 + 0.3;
    const mid = { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 };
    const leftId = roomAt(grid, mid.x + nx * offset, mid.y + ny * offset);
    const rightId = roomAt(grid, mid.x - nx * offset, mid.y - ny * offset);
    if (!leftId || !rightId || leftId === rightId) continue;
    const key = leftId < rightId ? `${leftId}|${rightId}` : `${rightId}|${leftId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const left = byId.get(leftId)!;
    const right = byId.get(rightId)!;
    const leftRole = roleById.get(leftId) ?? null;
    const rightRole = roleById.get(rightId) ?? null;
    const conflict =
      (leftRole === 'noisy' && rightRole === 'quiet') ||
      (rightRole === 'noisy' && leftRole === 'quiet')
      ? isolationOf(wall) === 'weak'
      : false;

    const noisyRole = leftRole === 'noisy' ? 'source' : rightRole === 'noisy' ? 'receiver' : 'source';
    pairs.push({
      roomId: left.id,
      roomName: left.name,
      otherId: right.id,
      otherName: right.name,
      noisyRole,
      wallMaterial: wall.material ?? 'other',
      isolation: isolationOf(wall),
      conflict,
    });
  }

  return {
    pairs,
    noisyRooms,
    quietRooms,
    conflicts: pairs.filter(pair => pair.conflict).length,
  };
}