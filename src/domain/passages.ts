import { buildRooms, distToSegment, openingSwing, roomAt } from './geometry';
import type { Floor, Item } from './types';

// Нормы проходов: СП 54.13330.2022 / СНиП 31-01-2003 (минимум 90 см),
// комфортная эргономика интерьера: магистральный проход 120 см,
// между мебелью 60–90 см, зона открывания двери свободна.
export const passageNorms = {
  min: 0.9,
  comfort: 1.2,
  between: 0.6,
};

export type PassageFinding = {
  kind: 'swing' | 'gap' | 'corridor';
  severity: 'fail' | 'warn';
  message: string;
  itemIds: string[];
};

const gapKinds = new Set(['wardrobe', 'cab', 'bed', 'sofa', 'tub', 'washer', 'fridge', 'counter', 'desk']);
const swingExempt = new Set(['rug', 'plant', 'lamp', 'tvset', 'screen', 'mirror', 'ac', 'hood', 'shelf', 'towel']);

function bboxGap(a: Item, b: Item): number {
  const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), 0);
  const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h), 0);
  return Math.hypot(dx, dy);
}

function rectsOverlap(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) {
  return a.x < b.x + b.w - 0.02 && b.x < a.x + a.w - 0.02 && a.y < b.y + b.h - 0.02 && b.y < a.y + a.h - 0.02;
}

export function checkPassages(floor: Floor): PassageFinding[] {
  const findings: PassageFinding[] = [];
  const { rooms, grid } = buildRooms(floor);

  for (const opening of floor.openings) {
    if (opening.type !== 'door') continue;
    const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
    if (!wall) continue;
    const swing = openingSwing(wall, opening);
    const xs = [swing.hinge.x, swing.jamb.x, swing.leaf.x];
    const ys = [swing.hinge.y, swing.jamb.y, swing.leaf.y];
    const zone = {
      x: Math.min(...xs),
      y: Math.min(...ys),
      w: Math.max(...xs) - Math.min(...xs),
      h: Math.max(...ys) - Math.min(...ys),
    };
    for (const item of floor.items) {
      if (swingExempt.has(item.kind) || item.z0 > 1.0) continue;
      if (rectsOverlap({ x: item.x, y: item.y, w: item.w, h: item.h }, zone)) {
        findings.push({
          kind: 'swing',
          severity: 'fail',
          message: `«${item.label}» стоит в зоне открывания двери «${opening.label || 'дверь'}»`,
          itemIds: [item.id],
        });
      }
    }
  }

  const solid = floor.items.filter(item => gapKinds.has(item.kind));
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i];
      const b = solid[j];
      if (a.z1 <= b.z0 + 0.01 || b.z1 <= a.z0 + 0.01) continue;
      if (grid && roomAt(grid, a.x + a.w / 2, a.y + a.h / 2) !== roomAt(grid, b.x + b.w / 2, b.y + b.h / 2)) continue;
      const gap = bboxGap(a, b);
      if (gap > 0.05 && gap < passageNorms.between - 0.005) {
        findings.push({
          kind: 'gap',
          severity: 'warn',
          message: `Проход между «${a.label}» и «${b.label}» — ${Math.round(gap * 100)} см (минимум 60 см)`,
          itemIds: [a.id, b.id],
        });
      }
    }
  }

  if (grid) {
    const clearance = passageNorms.min / 2;
    const cell = grid.cell;
    for (const room of rooms) {
      const roomIndex = rooms.indexOf(room);
      const centers = floor.openings
        .filter(opening => opening.type === 'door' || opening.type === 'slide' || opening.type === 'proem')
        .map(opening => {
          const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
          if (!wall) return null;
          const dx = wall.b.x - wall.a.x;
          const dy = wall.b.y - wall.a.y;
          const length = Math.hypot(dx, dy) || 1;
          const cx = wall.a.x + dx / length * opening.offset;
          const cy = wall.a.y + dy / length * opening.offset;
          if (roomAt(grid, cx, cy) !== room.id && roomAt(grid, cx + (-dy / length) * 0.3, cy + (dx / length) * 0.3) !== room.id
            && roomAt(grid, cx - (-dy / length) * 0.3, cy - (dx / length) * 0.3) !== room.id) return null;
          return { x: cx, y: cy };
        })
        .filter((center): center is { x: number; y: number } => center != null);
      if (centers.length < 2) continue;

      const blocked = (x: number, y: number) => {
        for (const wall of floor.walls) {
          if (distToSegment({ x, y }, wall.a, wall.b) <= wall.thickness / 2 + clearance - 0.02) return true;
        }
        for (const item of floor.items) {
          if (item.z0 > 1.0 || item.kind === 'rug') continue;
          if (x > item.x - clearance + 0.02 && x < item.x + item.w + clearance - 0.02
            && y > item.y - clearance + 0.02 && y < item.y + item.h + clearance - 0.02) return true;
        }
        return false;
      };
      const indexOf = (x: number, y: number) => {
        const ix = Math.floor((x - grid.x0) / cell);
        const iy = Math.floor((y - grid.y0) / cell);
        if (ix < 0 || iy < 0 || ix >= grid.width || iy >= grid.height) return -1;
        return iy * grid.width + ix;
      };
      const startNear = (center: { x: number; y: number }) => {
        for (let radius = 0.2; radius <= 1.5; radius += 0.1) {
          for (let angle = 0; angle < 8; angle++) {
            const x = center.x + Math.cos(angle * Math.PI / 4) * radius;
            const y = center.y + Math.sin(angle * Math.PI / 4) * radius;
            const index = indexOf(x, y);
            if (index >= 0 && grid.roomIndex[index] === roomIndex && !blocked(x, y)) return index;
          }
        }
        return -1;
      };
      const starts = centers.map(startNear);
      if (starts.some(start => start < 0)) {
        const blockedByItem = centers.some(center => floor.items.some(item =>
          item.z0 <= 1.0 && item.kind !== 'rug'
          && Math.hypot(item.x + item.w / 2 - center.x, item.y + item.h / 2 - center.y) < 1.0));
        if (blockedByItem) {
          findings.push({
            kind: 'corridor',
            severity: 'fail',
            message: `В помещении «${room.name}» дверь заблокирована мебелью — нет подхода 90 см`,
            itemIds: [],
          });
        }
        continue;
      }
      const seen = new Uint8Array(grid.width * grid.height);
      const queue: number[] = [starts[0]];
      seen[starts[0]] = 1;
      for (let head = 0; head < queue.length; head++) {
        const current: number = queue[head];
        const ix: number = current % grid.width;
        const iy: number = Math.floor(current / grid.width);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx: number = ix + dx;
          const ny: number = iy + dy;
          if (nx < 0 || ny < 0 || nx >= grid.width || ny >= grid.height) continue;
          const next = ny * grid.width + nx;
          if (seen[next] || grid.roomIndex[next] !== roomIndex) continue;
          const x = grid.x0 + (nx + 0.5) * cell;
          const y = grid.y0 + (ny + 0.5) * cell;
          if (blocked(x, y)) continue;
          seen[next] = 1;
          queue.push(next);
        }
      }
      for (let k = 1; k < starts.length; k++) {
        if (!seen[starts[k]]) {
          findings.push({
            kind: 'corridor',
            severity: 'warn',
            message: `В помещении «${room.name}» нет сквозного прохода 90 см между дверями`,
            itemIds: [],
          });
          break;
        }
      }
    }
  }
  return findings;
}