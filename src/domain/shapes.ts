import type { Pt } from './types';

export type FurnitureShape = 'rect' | 'u' | 'l' | 'angled' | 'round' | 'rounded' | 'bowed';

export type FurnitureShapeOptions = {
  armRatio?: number;
  armDepthRatio?: number;
  cornerRadiusRatio?: number;
  bowDepthRatio?: number;
};

export const furnitureShapeNames: Record<FurnitureShape, string> = {
  rect: 'Прямоугольный',
  u: 'П-образный',
  l: 'Г-образный',
  angled: 'Г-образный со скошенным углом',
  round: 'Круглый / овальный',
  rounded: 'Скруглённый прямоугольник',
  bowed: 'Дугообразный фасад',
};

function ratio(value: number | undefined, fallback: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value ?? fallback));
}

export function shapePolygon(
  shape: FurnitureShape,
  w: number,
  d: number,
  options: FurnitureShapeOptions = {},
): Pt[] | null {
  if (shape === 'rect') return null;
  if (shape === 'u') {
    const arm = Math.max(0.04, w * ratio(options.armRatio, 0.22, 0.08, 0.48));
    const depth = Math.max(0.04, d * ratio(options.armDepthRatio, 0.45, 0.12, 0.8));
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
    const armX = Math.max(0.04, w * ratio(options.armRatio, 0.45, 0.12, 0.8));
    const armY = Math.max(0.04, d * ratio(options.armDepthRatio, 0.45, 0.12, 0.8));
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: armY },
      { x: armX, y: armY },
      { x: armX, y: d },
      { x: 0, y: d },
    ];
  }
  if (shape === 'angled') {
    const armX = Math.max(0.04, w * ratio(options.armRatio, 0.22, 0.12, 0.48));
    const armY = Math.max(0.04, d * ratio(options.armDepthRatio, 0.48, 0.12, 0.8));
    const bevel = Math.min(w * 0.1, d * 0.16);
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: armY },
      { x: w - bevel, y: d },
      { x: w - armX, y: d },
      { x: w - armX, y: armY },
      { x: 0, y: armY },
    ];
  }
  if (shape === 'bowed') {
    const bowDepth = ratio(options.bowDepthRatio, 0.32, 0.08, 0.48);
    const frontStart = w * (1 - bowDepth);
    const segments = 10;
    return [
      { x: 0, y: 0 },
      { x: frontStart, y: 0 },
      ...Array.from({ length: segments - 1 }, (_, index) => {
        const t = (index + 1) / segments;
        return { x: frontStart + (w - frontStart) * Math.sin(Math.PI * t), y: d * t };
      }),
      { x: frontStart, y: d },
      { x: 0, y: d },
    ];
  }
  if (shape === 'rounded') {
    const corner = Math.min(w, d) * ratio(options.cornerRadiusRatio, 0.18, 0.04, 0.48);
    const corners = [
      { x: w - corner, y: corner, start: -Math.PI / 2 },
      { x: w - corner, y: d - corner, start: 0 },
      { x: corner, y: d - corner, start: Math.PI / 2 },
      { x: corner, y: corner, start: Math.PI },
    ];
    return corners.flatMap(({ x, y, start }) =>
      Array.from({ length: 4 }, (_, index) => {
        const angle = start + index / 3 * Math.PI / 2;
        return { x: x + Math.cos(angle) * corner, y: y + Math.sin(angle) * corner };
      }));
  }
  const points: Pt[] = [];
  const segments = 24;
  for (let index = 0; index < segments; index++) {
    const angle = index / segments * Math.PI * 2;
    points.push({ x: w / 2 + Math.cos(angle) * w / 2, y: d / 2 + Math.sin(angle) * d / 2 });
  }
  return points;
}

export function shapeOptionsFromPolygon(
  shape: FurnitureShape,
  w: number,
  d: number,
  points?: Pt[],
): FurnitureShapeOptions {
  if (!points || w <= 0 || d <= 0) return {};
  if (shape === 'u' && points.length === 8) {
    return {
      armRatio: (w - points[3].x) / w,
      armDepthRatio: (d - points[4].y) / d,
    };
  }
  if (shape === 'l' && points.length === 6) {
    return {
      armRatio: points[3].x / w,
      armDepthRatio: points[2].y / d,
    };
  }
  if (shape === 'angled' && points.length === 7) {
    return {
      armRatio: (w - points[4].x) / w,
      armDepthRatio: points[2].y / d,
    };
  }
  if (shape === 'rounded' && points.length === 16) {
    return { cornerRadiusRatio: (w - points[0].x) / Math.min(w, d) };
  }
  if (shape === 'bowed' && points.length === 13) {
    return { bowDepthRatio: 1 - points[1].x / w };
  }
  return {};
}