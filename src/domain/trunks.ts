import { routeOrthogonal } from './routing';
import { orthogonalizeRoute } from './route-editing';
import type { Floor, Pt, System, Trunk } from './types';

type TrunkSystem = Extract<System, 'elec' | 'water' | 'vent'>;
type TrunkPath = { id: string; system: TrunkSystem; points: Pt[] };
type TreeEntry = { system: System; trunk: Trunk };
type Projection = { trunk: Trunk; point: Pt };

export type TrunkTap = { trunkId: string; point: Pt };

function pathLength(points: Pt[]) {
  let length = 0;
  for (let index = 0; index < points.length - 1; index++) {
    length += Math.hypot(points[index + 1].x - points[index].x, points[index + 1].y - points[index].y);
  }
  return length;
}

function routeFor(
  floor: Floor,
  manual: Pt[] | undefined,
  start: Pt,
  end: Pt,
  system: TrunkSystem,
): Pt[] {
  if (manual && manual.length > 1) {
    const points = manual.map(({ x, y }) => ({ x, y }));
    points[0] = { x: start.x, y: start.y };
    points[points.length - 1] = { x: end.x, y: end.y };
    return orthogonalizeRoute(points);
  }
  return routeOrthogonal(floor, start, end, { allowWallCrossing: system !== 'elec' })
    .map(({ x, y }) => ({ x, y }));
}

function collectPaths(floor: Floor): TrunkPath[] {
  const paths: TrunkPath[] = [];
  const nodesById = new Map(floor.nodes.map(node => [node.id, node]));
  for (const node of floor.nodes) {
    if (node.kind === 'panel') continue;
    const chain: Array<{ from: typeof node; to: typeof node }> = [];
    let current = node;
    const visited = new Set<string>();
    while (!visited.has(current.id) && visited.size < 40) {
      visited.add(current.id);
      const feed = current.feedId ? nodesById.get(current.feedId) : undefined;
      if (!feed || feed.id === current.id) break;
      chain.unshift({ from: feed, to: current });
      current = feed;
      if (feed.kind === 'panel') break;
    }
    if (!chain.length) continue;

    const points: Pt[] = [];
    for (const segment of chain) {
      const link = floor.links.find(candidate =>
        candidate.fromId === segment.from.id && candidate.toId === segment.to.id);
      const manual = link?.waypoints.length
        ? [segment.from, ...link.waypoints, segment.to]
        : undefined;
      const route = routeFor(floor, manual, segment.from, segment.to, 'elec');
      points.push(...(points.length ? route.slice(1) : route));
    }
    if (points.length > 1) paths.push({ id: node.id, system: 'elec', points });
  }

  for (const node of floor.waterNodes) {
    if (!node.cold && !node.hot) continue;
    const end = { x: node.x, y: node.y };
    const points = routeFor(floor, node.waypoints, floor.collector, end, 'water');
    if (points.length > 1) paths.push({ id: node.id, system: 'water', points });
  }

  for (const node of floor.ventNodes) {
    if (node.type === 'supply') continue;
    const shaft = floor.shafts.find(candidate => candidate.id === node.shaftId);
    if (!shaft) continue;
    const points = routeFor(floor, node.waypoints, shaft, node, 'vent');
    if (points.length > 1) paths.push({ id: node.id, system: 'vent', points });
  }
  return paths;
}

function treeFoot(point: Pt, tree: TreeEntry[], system: System, tolerance: number): Projection | null {
  let best: Projection | null = null;
  let bestDistance = tolerance;
  for (const entry of tree) {
    if (entry.system !== system) continue;
    const points = entry.trunk.waypoints;
    for (let index = 0; index < points.length - 1; index++) {
      const start = points[index];
      const end = points[index + 1];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const lengthSquared = dx * dx + dy * dy;
      if (lengthSquared < 1e-9) continue;
      const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
      const projection = { x: start.x + dx * t, y: start.y + dy * t };
      const distance = Math.hypot(point.x - projection.x, point.y - projection.y);
      if (distance < bestDistance) {
        best = { trunk: entry.trunk, point: projection };
        bestDistance = distance;
      }
    }
  }
  return best;
}

export function areTrunksParallel(
  a: { points: Pt[] },
  b: { points: Pt[] },
  tolerance = 0.35,
  minOverlap = 0.5,
): boolean {
  for (let i = 0; i < a.points.length - 1; i++) {
    const a1 = a.points[i];
    const a2 = a.points[i + 1];
    const adx = a2.x - a1.x;
    const ady = a2.y - a1.y;
    if (Math.hypot(adx, ady) < 1e-6) continue;
    const horizontal = Math.abs(adx) >= Math.abs(ady);
    const aAxis = horizontal ? (a1.y + a2.y) / 2 : (a1.x + a2.x) / 2;
    const aMin = horizontal ? Math.min(a1.x, a2.x) : Math.min(a1.y, a2.y);
    const aMax = horizontal ? Math.max(a1.x, a2.x) : Math.max(a1.y, a2.y);
    for (let j = 0; j < b.points.length - 1; j++) {
      const b1 = b.points[j];
      const b2 = b.points[j + 1];
      const bdx = b2.x - b1.x;
      const bdy = b2.y - b1.y;
      if (Math.hypot(bdx, bdy) < 1e-6) continue;
      if (horizontal !== (Math.abs(bdx) >= Math.abs(bdy))) continue;
      const bAxis = horizontal ? (b1.y + b2.y) / 2 : (b1.x + b2.x) / 2;
      if (Math.abs(aAxis - bAxis) > tolerance) continue;
      const bMin = horizontal ? Math.min(b1.x, b2.x) : Math.min(b1.y, b2.y);
      const bMax = horizontal ? Math.max(b1.x, b2.x) : Math.max(b1.y, b2.y);
      if (Math.min(aMax, bMax) - Math.max(aMin, bMin) >= minOverlap) return true;
    }
  }
  return false;
}

export function findTrunkTap(
  point: Pt,
  memberId: string,
  system: System,
  trunks: Trunk[],
  tolerance = 0.7,
): TrunkTap | null {
  const tree = trunks
    .filter(trunk => trunk.system === system &&
      (trunk.manual || trunk.members.length >= 2) &&
      trunk.members.includes(memberId))
    .map(trunk => ({ system, trunk }));
  const projection = treeFoot(point, tree, system, tolerance);
  return projection ? { trunkId: projection.trunk.id, point: projection.point } : null;
}

function addMember(trunk: Trunk, memberId: string) {
  if (!trunk.members.includes(memberId)) trunk.members.push(memberId);
}

function containsTrunk(container: Trunk, candidate: Trunk, tolerance: number) {
  return candidate.waypoints.every(point =>
    treeFoot(point, [{ system: container.system, trunk: container }], container.system, tolerance) !== null);
}

export function detachTrunkMember(floor: Floor, memberId: string): Floor {
  const trunks = floor.trunks.flatMap(trunk => {
    const members = trunk.members.filter(id => id !== memberId);
    return trunk.manual || members.length >= 2 ? [{ ...trunk, members }] : [];
  });
  const trunkIds = new Set(trunks.map(trunk => trunk.id));
  return {
    ...floor,
    trunks: trunks.map(trunk => trunk.parentId && !trunkIds.has(trunk.parentId)
      ? { ...trunk, parentId: undefined }
      : trunk),
  };
}

export function buildTrunks(floor: Floor, tolerance = 0.35): Floor {
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new RangeError('Trunk tolerance must be a non-negative finite number');
  }
  const manual = floor.trunks
    .filter(trunk => trunk.manual && trunk.waypoints.length > 1)
    .map(trunk => ({ ...trunk, waypoints: trunk.waypoints.map(point => ({ ...point })), members: [...trunk.members] }));
  const result = [...manual];
  const tree: TreeEntry[] = manual.map(trunk => ({
    system: trunk.system,
    trunk,
  }));
  const usedIds = new Set(floor.trunks.map(trunk => trunk.id));
  const paths = collectPaths(floor).sort((a, b) => pathLength(a.points) - pathLength(b.points));
  let sequence = 0;

  for (const path of paths) {
    const points = path.points.map(point => ({ ...point }));
    const matched = new Set<Trunk>();
    let lastMatch: Projection | null = null;
    let firstFree = -1;
    for (let index = 0; index < points.length; index++) {
      const projection = treeFoot(points[index], tree, path.system, tolerance);
      if (!projection) {
        firstFree = index;
        break;
      }
      lastMatch = projection;
      matched.add(projection.trunk);
      points[index] = { ...projection.point };
    }
    for (const trunk of matched) addMember(trunk, path.id);
    if (firstFree < 0) continue;

    const startIndex = lastMatch ? Math.max(0, firstFree - 1) : 0;
    const branch = orthogonalizeRoute(points.slice(startIndex));
    if (branch.length < 2) continue;
    let id = `trunk-auto-${++sequence}`;
    while (usedIds.has(id)) id = `trunk-auto-${++sequence}`;
    usedIds.add(id);
    const trunk: Trunk = {
      id,
      system: path.system,
      level: path.system === 'water' ? 'floor' : 'ceil',
      waypoints: branch,
      members: [path.id],
      manual: false,
      label: `Магистраль ${path.system === 'elec' ? 'ЭМ' : path.system === 'water' ? 'ВК' : 'ОВ'} ${result.length + 1}`,
      ...(lastMatch ? { parentId: lastMatch.trunk.id } : {}),
    };
    result.push(trunk);
    tree.push({ system: path.system, trunk });
  }

  for (let index = 0; index < result.length; index++) {
    const parent = result[index];
    if (parent.manual) continue;
    for (let candidateIndex = result.length - 1; candidateIndex > index; candidateIndex--) {
      const candidate = result[candidateIndex];
      if (candidate.manual || parent.system !== candidate.system) continue;
      if (!containsTrunk(parent, candidate, tolerance)) continue;
      candidate.members.forEach(member => addMember(parent, member));
      result.splice(candidateIndex, 1);
    }
  }

  return { ...floor, trunks: result };
}
