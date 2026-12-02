import { buildRooms, roomAt } from './geometry';
import type { Circuit, Floor, Link, Node, Pt } from './types';

function manhattan(a: Pt, b: Pt) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function linkColor(circuitKind: string | undefined, role: Link['role']): string {
  if (role === 'trunk') return '#d7854c';
  if (circuitKind === 'net') return '#20e3d6';
  if (circuitKind === 'light') return '#ffca64';
  if (circuitKind === 'power') return '#ff9e3d';
  return '#5d8fff';
}

function linkRole(from: Node, to: Node): Link['role'] {
  const junctionTypes = new Set(['panel', 'jbox']);
  if (junctionTypes.has(from.kind) && junctionTypes.has(to.kind)) return 'trunk';
  if (from.kind === 'jbox' || to.kind === 'jbox') return 'branch';
  return 'tap';
}

function nearestJunction(
  node: Node,
  junctions: Node[],
  grid: ReturnType<typeof buildRooms>['grid'],
) {
  const nodeRoom = roomAt(grid, node.x, node.y);
  let best: Node | undefined;
  let bestDistance = Infinity;
  for (const junction of junctions) {
    const sameRoom = roomAt(grid, junction.x, junction.y) === nodeRoom;
    const distance = manhattan(node, junction) +
      (sameRoom ? 0 : 2.2) +
      (junction.circuitId === node.circuitId ? 0 : 0.6);
    if (distance < bestDistance) {
      best = junction;
      bestDistance = distance;
    }
  }
  return best;
}

export function autoLinkFloor(floor: Floor, circuits: Circuit[], spare = 0.15): Floor {
  const panel = floor.nodes.find(node => node.kind === 'panel');
  if (!panel) return floor;
  const circuitById = new Map(circuits.map(circuit => [circuit.id, circuit]));
  const rooms = buildRooms(floor);
  const junctions = floor.nodes.filter(node => node.kind === 'jbox');
  const nodes = floor.nodes.map(node => {
    if (node.kind === 'panel') return node;
    const currentFeed = floor.nodes.find(candidate => candidate.id === node.feedId);
    if (currentFeed && currentFeed.id !== node.id) return node;
    if (node.kind === 'jbox' || node.kind === 'outlet380') return { ...node, feedId: panel.id };
    const circuit = node.circuitId ? circuitById.get(node.circuitId) : undefined;
    if (circuit && (circuit.kind === 'power' || circuit.cable.startsWith('5x') || circuit.direct)) {
      return { ...node, feedId: panel.id };
    }
    return { ...node, feedId: nearestJunction(node, junctions, rooms.grid)?.id ?? panel.id };
  });
  const nodeById = new Map(nodes.map(node => [node.id, node]));
  const oldWaypoints = new Map(floor.links.map(link => [`${link.fromId}:${link.toId}`, link.waypoints]));
  const links: Link[] = [];

  for (const node of nodes) {
    if (node.kind === 'panel') continue;
    const from = node.feedId ? nodeById.get(node.feedId) : undefined;
    if (!from || from.id === node.id) continue;
    const circuit = node.circuitId ? circuitById.get(node.circuitId) : undefined;
    const cable = node.kind === 'rj45' ? 'utp' : node.kind === 'tv' ? 'coax' : circuit?.cable ?? '3x2.5';
    const waypoints = oldWaypoints.get(`${from.id}:${node.id}`) ?? [];
    links.push({
      id: `link-${from.id}-${node.id}`,
      fromId: from.id,
      toId: node.id,
      circuitId: node.circuitId,
      cable,
      waypoints,
      length: Math.max(0.35, Math.round((manhattan(node, from) + Math.abs(node.h - from.h)) * (1 + spare) * 100) / 100),
      role: linkRole(from, node),
    });
  }
  return { ...floor, nodes, links };
}
