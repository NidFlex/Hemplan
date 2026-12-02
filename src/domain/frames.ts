import type { Node } from './types';

export type FrameEntry = { posts: number; qty: number };

const frameKinds = new Set(['outlet', 'outlet_hi', 'outlet380', 'usb', 'smart', 'switch', 'pass', 'rj45', 'tv', 'hdmi']);

// Блок (рамка) — механизмы в пределах 20 см друг от друга; посты = сумма механизмов блока
export function frameSchedule(nodes: Node[]): FrameEntry[] {
  const members = nodes.filter(node => frameKinds.has(node.kind));
  const clusters: Node[][] = [];
  for (const node of members) {
    const cluster = clusters.find(candidate => candidate.some(other => Math.hypot(other.x - node.x, other.y - node.y) <= 0.2));
    if (cluster) cluster.push(node);
    else clusters.push([node]);
  }
  const counts = new Map<number, number>();
  for (const cluster of clusters) {
    const posts = cluster.reduce((sum, node) => sum + (node.count || 1), 0);
    counts.set(posts, (counts.get(posts) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([posts, qty]) => ({ posts, qty }));
}