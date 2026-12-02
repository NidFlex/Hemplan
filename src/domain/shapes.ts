import type { Pt } from './types';

export type FurnitureShape = 'rect' | 'u' | 'l' | 'round';

export const furnitureShapeNames: Record<FurnitureShape, string> = {
  rect: 'Прямоугольный',
  u: 'П-образный',
  l: 'Г-образный',
  round: 'Круглый / овальный',
};

export function shapePolygon(shape: FurnitureShape, w: number, d: number): Pt[] | null {
  if (shape === 'rect') return null;
  if (shape === 'u') {
    const arm = Math.max(0.08, w * 0.22);
    const depth = Math.max(0.08, d * 0.45);
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: d },
      { x: w - arm, y: d },
      { x: w - arm, y: d - depth },
      { x: arm, y: d - depth },
      { x: arm, y: d },
      { x: 0, y: d },
    ];
  }
  if (shape === 'l') {
    const armX = Math.max(0.08, w * 0.45);
    const armY = Math.max(0.08, d * 0.45);
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: armY },
      { x: armX, y: armY },
      { x: armX, y: d },
      { x: 0, y: d },
    ];
  }
  const points: Pt[] = [];
  const segments = 24;
  for (let index = 0; index < segments; index++) {
    const angle = index / segments * Math.PI * 2;
    points.push({ x: w / 2 + Math.cos(angle) * w / 2, y: d / 2 + Math.sin(angle) * d / 2 });
  }
  return points;
}