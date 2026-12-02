import { distanceToWall, projectPointToWall, wallBounds } from './geometry';
import type { Floor, Pt } from './types';

export type RoutingOptions = {
  cellSize: number;
  wallClearance: number;
  turnPenalty: number;
  allowWallCrossing: boolean;
};

export const defaultRoutingOptions: RoutingOptions = {
  cellSize: 0.12,
  wallClearance: 0.06,
  turnPenalty: 0.9,
  allowWallCrossing: false,
};

type RouteGrid = {
  x0: number;
  y0: number;
  cell: number;
  width: number;
  height: number;
  blocked: Uint8Array;
};

function buildRouteGrid(
  floor: Pick<Floor, 'walls' | 'openings'>,
  options: RoutingOptions,
): RouteGrid {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const wall of floor.walls) {
    const bounds = wallBounds(wall);
    minX = Math.min(minX, bounds.x);
    minY = Math.min(minY, bounds.y);
    maxX = Math.max(maxX, bounds.x + bounds.w);
    maxY = Math.max(maxY, bounds.y + bounds.h);
  }
  if (!floor.walls.length) {
    minX = 0;
    minY = 0;
    maxX = 10;
    maxY = 9;
  }

  const margin = 0.5;
  const x0 = minX - margin;
  const y0 = minY - margin;
  const cell = options.cellSize;
  const width = Math.max(2, Math.ceil((maxX - minX + margin * 2) / cell));
  const height = Math.max(2, Math.ceil((maxY - minY + margin * 2) / cell));
  const blocked = new Uint8Array(width * height);
  const wallOpenings = floor.openings
    .filter(opening => opening.type !== 'window' && opening.type !== 'glass')
    .map(opening => {
      const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
      if (!wall) return null;
      return {
        wall,
        offset: opening.offset,
        halfWidth: opening.width / 2,
      };
    })
    .filter((opening): opening is NonNullable<typeof opening> => opening !== null);
  const glazedOpenings = floor.openings
    .filter(opening => opening.type === 'window' || opening.type === 'glass')
    .map(opening => {
      const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
      return wall ? { wall, offset: opening.offset, halfWidth: opening.width / 2 } : null;
    })
    .filter((opening): opening is NonNullable<typeof opening> => opening !== null);

  if (!options.allowWallCrossing) {
    for (const wall of floor.walls) {
      const bounds = wallBounds(wall);
      const extent = wall.thickness / 2 + options.wallClearance;
      const minCellX = Math.max(0, Math.floor((bounds.x - extent - x0) / cell));
      const maxCellX = Math.min(width - 1, Math.ceil((bounds.x + bounds.w + extent - x0) / cell));
      const minCellY = Math.max(0, Math.floor((bounds.y - extent - y0) / cell));
      const maxCellY = Math.min(height - 1, Math.ceil((bounds.y + bounds.h + extent - y0) / cell));
      for (let y = minCellY; y <= maxCellY; y++) {
        for (let x = minCellX; x <= maxCellX; x++) {
          const point = { x: x0 + (x + 0.5) * cell, y: y0 + (y + 0.5) * cell };
          if (distanceToWall(point, wall) > extent) continue;
          const hasOpening = wallOpenings.some(candidate => {
            if (candidate.wall.id !== wall.id) return false;
            const projected = projectPointToWall(point, wall);
            return Math.abs(projected.offset - candidate.offset) <= candidate.halfWidth &&
              projected.distance <= wall.thickness / 2 + options.wallClearance + 0.03;
          });
          if (!hasOpening) blocked[y * width + x] = 1;
        }
      }
    }
  } else {
    for (const { wall, offset, halfWidth } of glazedOpenings) {
      const bounds = wallBounds(wall);
      const extent = wall.thickness / 2 + options.wallClearance;
      const minCellX = Math.max(0, Math.floor((bounds.x - extent - x0) / cell));
      const maxCellX = Math.min(width - 1, Math.ceil((bounds.x + bounds.w + extent - x0) / cell));
      const minCellY = Math.max(0, Math.floor((bounds.y - extent - y0) / cell));
      const maxCellY = Math.min(height - 1, Math.ceil((bounds.y + bounds.h + extent - y0) / cell));
      for (let y = minCellY; y <= maxCellY; y++) {
        for (let x = minCellX; x <= maxCellX; x++) {
          const point = { x: x0 + (x + 0.5) * cell, y: y0 + (y + 0.5) * cell };
          if (distanceToWall(point, wall) > extent) continue;
          const projected = projectPointToWall(point, wall);
          if (Math.abs(projected.offset - offset) <= halfWidth) blocked[y * width + x] = 1;
        }
      }
    }
  }
  return { x0, y0, cell, width, height, blocked };
}

function orthogonalize(points: Pt[]): Pt[] {
  const result: Pt[] = [];
  for (const point of points) {
    const previous = result[result.length - 1];
    if (previous && Math.abs(previous.x - point.x) > 1e-6 && Math.abs(previous.y - point.y) > 1e-6) {
      result.push({ x: point.x, y: previous.y });
    }
    result.push(point);
  }
  for (let index = result.length - 2; index > 0; index--) {
    const previous = result[index - 1];
    const current = result[index];
    const next = result[index + 1];
    if ((previous.x === current.x && current.x === next.x) ||
      (previous.y === current.y && current.y === next.y) ||
      (previous.x === current.x && previous.y === current.y) ||
      (next.x === current.x && next.y === current.y)) {
      result.splice(index, 1);
    }
  }
  return result;
}

function routeOnGrid(
  grid: RouteGrid,
  start: Pt,
  end: Pt,
  settings: RoutingOptions,
): Pt[] {
  const { width, height, cell, x0, y0, blocked } = grid;
  const cellAt = (point: Pt) => {
    const x = Math.max(0, Math.min(width - 1, Math.floor((point.x - x0) / cell)));
    const y = Math.max(0, Math.min(height - 1, Math.floor((point.y - y0) / cell)));
    return x + y * width;
  };
  const startCell = cellAt(start);
  const endCell = cellAt(end);
  if (startCell === endCell) return orthogonalize([start, end]);

  const dx = [1, -1, 0, 0];
  const dy = [0, 0, 1, -1];
  const scores = new Float64Array(width * height * 4).fill(Infinity);
  const previous = new Int32Array(scores.length).fill(-1);
  const closed = new Uint8Array(scores.length);
  const heapState: number[] = [];
  const heapScore: number[] = [];
  const push = (state: number, score: number) => {
    let index = heapState.length;
    heapState.push(state);
    heapScore.push(score);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heapScore[parent] <= heapScore[index]) break;
      [heapState[parent], heapState[index]] = [heapState[index], heapState[parent]];
      [heapScore[parent], heapScore[index]] = [heapScore[index], heapScore[parent]];
      index = parent;
    }
  };
  const pop = () => {
    const state = heapState[0];
    const lastState = heapState.pop()!;
    const lastScore = heapScore.pop()!;
    if (heapState.length) {
      heapState[0] = lastState;
      heapScore[0] = lastScore;
      let index = 0;
      while (true) {
        const left = index * 2 + 1, right = left + 1;
        let smallest = index;
        if (left < heapState.length && heapScore[left] < heapScore[smallest]) smallest = left;
        if (right < heapState.length && heapScore[right] < heapScore[smallest]) smallest = right;
        if (smallest === index) break;
        [heapState[index], heapState[smallest]] = [heapState[smallest], heapState[index]];
        [heapScore[index], heapScore[smallest]] = [heapScore[smallest], heapScore[index]];
        index = smallest;
      }
    }
    return state;
  };
  const goalX = endCell % width, goalY = Math.floor(endCell / width);
  const startX = startCell % width, startY = Math.floor(startCell / width);
  const heuristic = (cellIndex: number) => Math.abs(cellIndex % width - goalX) + Math.abs(Math.floor(cellIndex / width) - goalY);
  for (let direction = 0; direction < 4; direction++) {
    scores[startCell * 4 + direction] = 0;
    push(startCell * 4 + direction, heuristic(startCell));
  }

  let goalState = -1;
  let visitedCount = 0;
  const maxVisited = width * height * 4;
  while (heapState.length && visitedCount < maxVisited) {
    const state = pop();
    if (closed[state]) continue;
    closed[state] = 1;
    visitedCount++;
    const currentCell = Math.floor(state / 4);
    const direction = state % 4;
    if (currentCell === endCell) {
      goalState = state;
      break;
    }
    const currentX = currentCell % width, currentY = Math.floor(currentCell / width);
    for (let nextDirection = 0; nextDirection < 4; nextDirection++) {
      if ((nextDirection ^ 1) === direction) continue;
      const nextX = currentX + dx[nextDirection], nextY = currentY + dy[nextDirection];
      if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height) continue;
      const nextCell = nextX + nextY * width;
      const nearEndpoint = Math.abs(nextX - startX) + Math.abs(nextY - startY) <= 2 ||
        Math.abs(nextX - goalX) + Math.abs(nextY - goalY) <= 2;
      if (blocked[nextCell] && nextCell !== endCell && !nearEndpoint) continue;
      const nextState = nextCell * 4 + nextDirection;
      if (closed[nextState]) continue;
      const nextScore = scores[state] + 1 + (nextDirection === direction ? 0 : settings.turnPenalty);
      if (nextScore >= scores[nextState]) continue;
      scores[nextState] = nextScore;
      previous[nextState] = state;
      push(nextState, nextScore + heuristic(nextCell));
    }
  }

  if (goalState < 0) {
    return orthogonalize([start, { x: end.x, y: start.y }, end]);
  }
  const cells: number[] = [];
  for (let state = goalState; state >= 0; state = previous[state]) cells.push(Math.floor(state / 4));
  cells.reverse();
  const path = cells.map(cellIndex => ({
    x: x0 + (cellIndex % width + 0.5) * cell,
    y: y0 + (Math.floor(cellIndex / width) + 0.5) * cell,
  }));
  path[0] = start;
  path[path.length - 1] = end;
  return orthogonalize(path);
}

export function createOrthogonalRouter(
  floor: Pick<Floor, 'walls' | 'openings'>,
  options: Partial<RoutingOptions> = {},
): (start: Pt, end: Pt) => Pt[] {
  const settings = { ...defaultRoutingOptions, ...options };
  if (!Number.isFinite(settings.cellSize) || settings.cellSize <= 0 ||
    !Number.isFinite(settings.wallClearance) || settings.wallClearance < 0 ||
    !Number.isFinite(settings.turnPenalty) || settings.turnPenalty < 0 ||
    typeof settings.allowWallCrossing !== 'boolean') {
    throw new RangeError('Route settings must be finite and non-negative, with a positive cell size');
  }
  const grid = buildRouteGrid(floor, settings);
  return (start, end) => routeOnGrid(grid, start, end, settings);
}

export function routeOrthogonal(
  floor: Pick<Floor, 'walls' | 'openings'>,
  start: Pt,
  end: Pt,
  options: Partial<RoutingOptions> = {},
): Pt[] {
  return createOrthogonalRouter(floor, options)(start, end);
}
