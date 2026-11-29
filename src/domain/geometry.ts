import type { Floor, Opening, Pt, Room, Wall } from './types';

const EPSILON = 1e-9;

export function wallFrame(wall: Wall) {
  const dx = wall.b.x - wall.a.x;
  const dy = wall.b.y - wall.a.y;
  const length = Math.hypot(dx, dy);
  if (length <= EPSILON) {
    throw new RangeError(`Wall "${wall.id}" has zero length`);
  }
  return { length, ux: dx / length, uy: dy / length, nx: -dy / length, ny: dx / length };
}

export function wallPolygon(wall: Wall): Pt[] {
  const frame = wallFrame(wall);
  const half = wall.thickness / 2;
  return [
    { x: wall.a.x + frame.nx * half, y: wall.a.y + frame.ny * half },
    { x: wall.b.x + frame.nx * half, y: wall.b.y + frame.ny * half },
    { x: wall.b.x - frame.nx * half, y: wall.b.y - frame.ny * half },
    { x: wall.a.x - frame.nx * half, y: wall.a.y - frame.ny * half },
  ];
}

export function distToSegment(point: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared <= EPSILON) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

export function rectPolygon(item: Pick<Floor['items'][number], 'x' | 'y' | 'w' | 'h' | 'rot'>): Pt[] {
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  const angle = item.rot * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [
    { x: item.x, y: item.y },
    { x: item.x + item.w, y: item.y },
    { x: item.x + item.w, y: item.y + item.h },
    { x: item.x, y: item.y + item.h },
  ].map(({ x, y }) => {
    const dx = x - cx;
    const dy = y - cy;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  });
}

export function polygonsIntersect(a: Pt[], b: Pt[]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  for (const polygon of [a, b]) {
    for (let i = 0; i < polygon.length; i++) {
      const current = polygon[i];
      const next = polygon[(i + 1) % polygon.length];
      const axis = { x: -(next.y - current.y), y: next.x - current.x };
      let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
      for (const point of a) {
        const projection = point.x * axis.x + point.y * axis.y;
        aMin = Math.min(aMin, projection);
        aMax = Math.max(aMax, projection);
      }
      for (const point of b) {
        const projection = point.x * axis.x + point.y * axis.y;
        bMin = Math.min(bMin, projection);
        bMax = Math.max(bMax, projection);
      }
      if (aMax <= bMin + EPSILON || bMax <= aMin + EPSILON) return false;
    }
  }
  return true;
}

export function polyBounds(points: Pt[]) {
  if (!points.length) throw new RangeError('Cannot find bounds of an empty polygon');
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

type RoomGrid = {
  x0: number;
  y0: number;
  cell: number;
  width: number;
  height: number;
  roomIndex: Int32Array;
  roomIds: string[];
};

export function buildRooms(floor: Pick<Floor, 'walls' | 'openings' | 'roomNames'>): { rooms: Room[]; grid: RoomGrid | null } {
  if (floor.walls.length === 0) return { rooms: [], grid: null };
  const margin = 0.6;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const wall of floor.walls) {
    minX = Math.min(minX, wall.a.x - wall.thickness, wall.b.x - wall.thickness);
    minY = Math.min(minY, wall.a.y - wall.thickness, wall.b.y - wall.thickness);
    maxX = Math.max(maxX, wall.a.x + wall.thickness, wall.b.x + wall.thickness);
    maxY = Math.max(maxY, wall.a.y + wall.thickness, wall.b.y + wall.thickness);
  }
  const x0 = minX - margin;
  const y0 = minY - margin;
  const spanX = maxX - minX + margin * 2;
  const spanY = maxY - minY + margin * 2;
  const cell = Math.max(0.05, spanX / 300, spanY / 300);
  const width = Math.ceil(spanX / cell);
  const height = Math.ceil(spanY / cell);
  const cellCount = width * height;
  const blocked = new Uint8Array(cellCount);
  const labels = new Int32Array(cellCount).fill(-3);
  const cellPoint = (x: number, y: number): Pt => ({ x: x0 + (x + 0.5) * cell, y: y0 + (y + 0.5) * cell });

  for (const wall of floor.walls) {
    const half = wall.thickness / 2;
    const minCellX = Math.max(0, Math.floor((Math.min(wall.a.x, wall.b.x) - half - x0) / cell));
    const maxCellX = Math.min(width - 1, Math.ceil((Math.max(wall.a.x, wall.b.x) + half - x0) / cell));
    const minCellY = Math.max(0, Math.floor((Math.min(wall.a.y, wall.b.y) - half - y0) / cell));
    const maxCellY = Math.min(height - 1, Math.ceil((Math.max(wall.a.y, wall.b.y) + half - y0) / cell));
    for (let y = minCellY; y <= maxCellY; y++) {
      for (let x = minCellX; x <= maxCellX; x++) {
        if (distToSegment(cellPoint(x, y), wall.a, wall.b) <= half) blocked[y * width + x] = 1;
      }
    }
  }

  for (const opening of floor.openings) {
    const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
    if (!wall || wall.kind === 'ext') continue;
    const frame = wallFrame(wall);
    const center = { x: wall.a.x + frame.ux * opening.offset, y: wall.a.y + frame.uy * opening.offset };
    const halfWidth = opening.width / 2;
    const halfThickness = wall.thickness / 2 + cell;
    const extentX = Math.abs(frame.ux) * halfWidth + Math.abs(frame.nx) * halfThickness;
    const extentY = Math.abs(frame.uy) * halfWidth + Math.abs(frame.ny) * halfThickness;
    const minCellX = Math.max(0, Math.floor((center.x - extentX - x0) / cell));
    const maxCellX = Math.min(width - 1, Math.ceil((center.x + extentX - x0) / cell));
    const minCellY = Math.max(0, Math.floor((center.y - extentY - y0) / cell));
    const maxCellY = Math.min(height - 1, Math.ceil((center.y + extentY - y0) / cell));
    for (let y = minCellY; y <= maxCellY; y++) {
      for (let x = minCellX; x <= maxCellX; x++) {
        const index = y * width + x;
        const point = cellPoint(x, y);
        const dx = point.x - center.x;
        const dy = point.y - center.y;
        if (Math.abs(dx * frame.ux + dy * frame.uy) <= halfWidth &&
          Math.abs(dx * frame.nx + dy * frame.ny) <= halfThickness) blocked[index] = 0;
      }
    }
  }

  const queue = new Int32Array(cellCount);
  const flood = (seed: number, label: number) => {
    let head = 0;
    let tail = 0;
    let sumX = 0, sumY = 0;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    labels[seed] = label;
    queue[tail++] = seed;
    while (head < tail) {
      const index = queue[head++];
      const point = cellPoint(index % width, Math.floor(index / width));
      sumX += point.x;
      sumY += point.y;
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
      const x = index % width;
      const y = Math.floor(index / width);
      const visit = (next: number) => {
        if (!blocked[next] && labels[next] === -3) {
          labels[next] = label;
          queue[tail++] = next;
        }
      };
      if (x > 0) visit(index - 1);
      if (x < width - 1) visit(index + 1);
      if (y > 0) visit(index - width);
      if (y < height - 1) visit(index + width);
    }
    return {
      label,
      count: tail,
      centroid: { x: sumX / tail, y: sumY / tail },
      bbox: { x: minX - cell / 2, y: minY - cell / 2, w: maxX - minX + cell, h: maxY - minY + cell },
    };
  };

  const borderSeeds = new Set<number>();
  for (let x = 0; x < width; x++) {
    borderSeeds.add(x);
    borderSeeds.add((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    borderSeeds.add(y * width);
    borderSeeds.add(y * width + width - 1);
  }
  for (const seed of borderSeeds) {
    if (!blocked[seed] && labels[seed] === -3) flood(seed, -1);
  }

  const components: ReturnType<typeof flood>[] = [];
  let label = 0;
  for (let index = 0; index < cellCount; index++) {
    if (!blocked[index] && labels[index] === -3) {
      const component = flood(index, label++);
      if (component.count * cell * cell >= 0.45) components.push(component);
    }
  }
  components.sort((a, b) => b.count - a.count);
  const oldToNew = new Map(components.map((component, index) => [component.label, index]));
  const roomIndex = new Int32Array(cellCount).fill(-1);
  for (let i = 0; i < labels.length; i++) {
    const index = oldToNew.get(labels[i]);
    if (index !== undefined) roomIndex[i] = index;
  }
  const rooms = components.map((component, index): Room => {
    const key = `${Math.round(component.centroid.x * 2) / 2}_${Math.round(component.centroid.y * 2) / 2}`;
    return {
      id: `room-${index + 1}`,
      key,
      name: floor.roomNames[key] || `Помещение ${index + 1}`,
      area: component.count * cell * cell,
      centroid: component.centroid,
      bbox: component.bbox,
    };
  });
  return { rooms, grid: { x0, y0, cell, width, height, roomIndex, roomIds: rooms.map(room => room.id) } };
}

export function roomAt(grid: RoomGrid | null, x: number, y: number): string | null {
  if (!grid) return null;
  const ix = Math.floor((x - grid.x0) / grid.cell);
  const iy = Math.floor((y - grid.y0) / grid.cell);
  if (ix < 0 || iy < 0 || ix >= grid.width || iy >= grid.height) return null;
  const roomIndex = grid.roomIndex[iy * grid.width + ix];
  return roomIndex >= 0 ? grid.roomIds[roomIndex] : null;
}

export function isInsideFloor(grid: RoomGrid | null, rect: { x: number; y: number; w: number; h: number; rot: number }): boolean {
  const corners = rectPolygon(rect);
  const roomId = roomAt(grid, corners[0].x, corners[0].y);
  return roomId !== null && corners.every(point => roomAt(grid, point.x, point.y) === roomId);
}

export function openingCenter(wall: Wall, opening: Opening): Pt {
  const frame = wallFrame(wall);
  return { x: wall.a.x + frame.ux * opening.offset, y: wall.a.y + frame.uy * opening.offset };
}
