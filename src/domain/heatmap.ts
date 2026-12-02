import { buildRooms, roomAt } from './geometry';
import type { Floor } from './types';

export type RoomHeat = { power: number; opacity: number };

export function calculateRoomHeatmap(
  floor: Pick<Floor, 'walls' | 'openings' | 'roomNames' | 'nodes' | 'items'>,
): Record<string, RoomHeat> {
  const { rooms, grid } = buildRooms(floor);
  const heatmap: Record<string, RoomHeat> = {};
  for (const room of rooms) {
    let power = 0;
    for (const node of floor.nodes) {
      if (roomAt(grid, node.x, node.y) !== room.id) continue;
      if (['outlet', 'outlet380', 'power'].includes(node.kind)) {
        let maxWatt = 0;
        for (const item of floor.items) {
          const itemWatt = item.watt || 0;
          if (itemWatt <= 0) continue;
          const distance = Math.hypot(item.x + item.w / 2 - node.x, item.y + item.h / 2 - node.y);
          if (distance < 1.1 && itemWatt > maxWatt) maxWatt = itemWatt;
        }
        power += Math.max(maxWatt, 150) * (node.count || 1);
      } else if (['light', 'spot', 'led'].includes(node.kind)) {
        const watt = node.kind === 'led' ? 25 : node.kind === 'spot' ? 12 : 80;
        power += watt * (node.count || 1);
      }
    }
    const density = power / Math.max(1, room.area);
    if (density > 140) {
      heatmap[room.id] = { power, opacity: Math.min(0.42, Math.max(0.05, (density - 140) / 700)) };
    }
  }
  return heatmap;
}