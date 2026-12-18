import type { Floor, Item } from './types';

/**
 * Рабочий треугольник кухни (§4, Ф4): мойка — варочная панель — холодильник.
 * Периметр классического «кухонного треугольника» по центрам предметов.
 * Ориентиры (отраслевая гигиеника, не норматив СНиП):
 * 3.5–8 м — нормально; < 3.5 — тесно; > 8 — далеко.
 */
export type TriangleRole = 'sink' | 'cook' | 'fridge';
export type TriangleRating = 'ok' | 'tight' | 'spread' | 'none';

export type WorkTriangleReport = {
  present: boolean;
  points: Array<{ role: TriangleRole; itemId: string; x: number; y: number }>;
  perimeter: number;
  rating: TriangleRating;
  missing: TriangleRole[];
};

const KINDS_BY_ROLE: Record<TriangleRole, string[]> = {
  sink: ['sink'],
  cook: ['cooktop', 'oven'],
  fridge: ['fridge'],
};

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function workTriangle(floor: Pick<Floor, 'items'>): WorkTriangleReport {
  const picked: Array<{ role: TriangleRole; item: Item }> = [];
  const missing: TriangleRole[] = [];

  for (const role of ['sink', 'cook', 'fridge'] as const) {
    const kinds = KINDS_BY_ROLE[role];
    const item = floor.items.find(candidate => kinds.includes(candidate.kind));
    if (item) picked.push({ role, item });
    else missing.push(role);
  }

  const points = picked.map(({ role, item }) => ({ role, itemId: item.id, x: item.x, y: item.y }));

  let perimeter = 0;
  if (points.length === 3) {
    const [a, b, c] = points;
    perimeter = distance(a, b) + distance(b, c) + distance(c, a);
    perimeter = Math.round(perimeter * 100) / 100;
  }

  const present = points.length === 3;
  const rating: TriangleRating = !present
    ? 'none'
    : perimeter < 3.5
      ? 'tight'
      : perimeter > 8
        ? 'spread'
        : 'ok';

  return { present, points, perimeter, rating, missing };
}