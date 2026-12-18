import type { Item, Pt } from './types';

/**
 * Реалистичные параметрические модели мебели для 3D-сцены.
 *
 * Координатная система детали — локальная для предмета:
 *   X — вдоль ширины item.w, Y — вдоль глубины item.h, Z — вверх от z0 предмета.
 * x/y/z в части — ЦЕНТР детали. Возвращаемые части рендерятся в группе,
 * которая стоит в (item.x, item.y, item.z0) и повёрнута на item.rot.
 */

export type MaterialKey =
  | 'wood' | 'fabric' | 'metal' | 'glass' | 'stone' | 'porcelain' | 'plastic' | 'leather' | 'matte';

export type BoxPart = {
  shape: 'box';
  x: number; y: number; z: number;
  w: number; d: number; h: number;
  color: string;
  material: MaterialKey;
  /** радиус скругления (0 — обычная коробка); для диванных подушек/матрасов */
  round?: number;
  /** смисловый тег части (seat/pillow/mattress/door…) — для рендера и тестов */
  tag?: string;
};

export type CylinderPart = {
  shape: 'cylinder';
  x: number; y: number; z: number;
  radius: number;
  height: number;
  color: string;
  material: MaterialKey;
  /** ось цилиндра: 'y' — вертикальная (по умолчанию), 'x'/'z' — горизонтальные */
  axis?: 'x' | 'y' | 'z';
};

export type SpherePart = {
  shape: 'sphere';
  x: number; y: number; z: number;
  radius: number;
  color: string;
  material: MaterialKey;
};

/**
 * Призма — тело, выдавленное из 2D-контура предмета (item.poly).
 * points — контур в локальных координатах плана (как в Plan2D),
 * z — низ тела, h — высота. Экструдируется вверх по Z.
 */
export type PrismPart = {
  shape: 'prism';
  points: Pt[];
  /** центр габарита контура (для подсветки/тестов) */
  x: number; y: number;
  /** низ призмы по Z */
  z: number;
  h: number;
  color: string;
  material: MaterialKey;
  tag?: string;
};

export type FurniturePart = BoxPart | CylinderPart | SpherePart | PrismPart;

const clampSize = (value: number) => Math.max(0.005, value);

function box(
  x: number, y: number, z: number,
  w: number, d: number, h: number,
  color: string, material: MaterialKey, round = 0, tag?: string,
): BoxPart {
  return {
    shape: 'box',
    x, y, z,
    w: clampSize(w), d: clampSize(d), h: clampSize(h),
    color, material,
    round: round > 0 ? Math.min(round, Math.min(w, d, h) / 2) : 0,
    tag,
  };
}

function cylinder(
  x: number, y: number, z: number,
  radius: number, height: number,
  color: string, material: MaterialKey, axis: 'x' | 'y' | 'z' = 'y',
): CylinderPart {
  return {
    shape: 'cylinder',
    x, y, z,
    radius: Math.max(0.004, radius),
    height: clampSize(height),
    color, material, axis,
  };
}

function sphere(
  x: number, y: number, z: number,
  radius: number, color: string, material: MaterialKey,
): SpherePart {
  return { shape: 'sphere', x, y, z, radius: Math.max(0.004, radius), color, material };
}

/** Валидный 2D-контур предмета (то же, что рисует Plan2D). */
export function validFootprint(item: Item): Pt[] | null {
  const poly = item.poly;
  if (!poly || poly.length < 3) return null;
  if (!poly.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))) return null;
  return poly;
}

function footprintCenter(points: Pt[]): { x: number; y: number } {
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

function prism(
  points: Pt[], z: number, h: number,
  color: string, material: MaterialKey, tag?: string,
): PrismPart {
  const center = footprintCenter(points);
  return {
    shape: 'prism',
    points,
    x: center.x, y: center.y,
    z, h: clampSize(h),
    color, material, tag,
  };
}

/** Контур, уменьшенный в factor раз вокруг центра габарита (для внутренних полостей). */
function scaleFootprint(points: Pt[], factor: number): Pt[] {
  const center = footprintCenter(points);
  return points.map(point => ({
    x: center.x + (point.x - center.x) * factor,
    y: center.y + (point.y - center.y) * factor,
  }));
}

const WOOD_DARK = '#5b4636';
const WOOD_OAK = '#c29262';
const VENEER = '#d3b183';
const FABRIC_GREY = '#8d97ad';
const FABRIC_LIGHT = '#e9e7e0';
const STEEL = '#d7dbe0';
const STEEL_DARK = '#9aa2ac';
const PORCELAIN = '#f2f2ef';
const STONE_DARK = '#3b3f45';
const GLASS_TINT = '#a8c8d8';
const PLASTIC_DARK = '#2b3038';
const METAL_LEG = '#4c5258';

/** Ноги-шпильки по углам основания. */
function legs(w: number, d: number, height: number, inset = 0.08, radius = 0.025): CylinderPart[] {
  const r = Math.min(radius, Math.max(0.008, Math.min(w, d) * 0.12));
  const xs = [inset, w - inset];
  const ys = [inset, d - inset];
  return xs.flatMap(x => ys.map(y => cylinder(x, y, height / 2, r, height, METAL_LEG, 'metal')));
}

export function buildFurniture(item: Item): FurniturePart[] {
  const w = Math.max(0.05, item.w);
  const d = Math.max(0.05, item.h);
  const height = Math.max(0.03, item.z1 - item.z0);
  const color = item.color;
  /** 2D-контур предмета — 3D-тело строится по нему, а не по прямоугольнику */
  const poly = validFootprint(item);

  switch (item.kind) {
    case 'sofa': {
      const fabric = color ?? FABRIC_GREY;
      const armW = Math.min(0.24, w * 0.16);
      const backD = Math.min(item.back ?? 0.24, d * 0.35);
      const seatTop = Math.min(0.46, Math.max(0.3, height * 0.55));
      const legH = Math.min(0.14, seatTop * 0.35);
      const cushionH = Math.max(0.1, seatTop - legH);
      const inner = w - armW * 2;
      const count = inner > 1.5 ? 3 : inner > 1 ? 2 : 1;
      const cushionW = (inner - 0.02 * (count - 1)) / count;
      const parts: FurniturePart[] = [
        ...legs(w, d, legH),
        ...Array.from({ length: count }, (_, index) => box(
          armW + cushionW / 2 + index * (cushionW + 0.02),
          (d - backD) / 2,
          legH + cushionH / 2,
          cushionW, d - backD, cushionH,
          fabric, 'fabric', 0.06, 'seat',
        )),
        // спинка
        box(w / 2, d - backD / 2, (seatTop + height) / 2, w - armW * 2, backD, height - seatTop, fabric, 'fabric', 0.05),
        // подлокотники
        box(armW / 2, d / 2, (legH + seatTop + 0.16) / 2, armW, d, seatTop + 0.16 - legH, fabric, 'fabric', 0.06),
        box(w - armW / 2, d / 2, (legH + seatTop + 0.16) / 2, armW, d, seatTop + 0.16 - legH, fabric, 'fabric', 0.06),
      ];
      return parts;
    }
    case 'bed':
    case 'mattress': {
      const frameH = Math.min(0.3, height * 0.6);
      const mattressH = Math.max(0.14, height - frameH);
      const headD = Math.min(0.12, d * 0.2);
      const fabric = color ?? FABRIC_LIGHT;
      const parts: FurniturePart[] = [
        box(w / 2, d / 2, frameH / 2, w, d, frameH, WOOD_OAK, 'wood'),
        box(w / 2, d / 2, frameH + mattressH / 2, w - 0.04, d - headD - 0.04, mattressH, fabric, 'fabric', 0.05, 'mattress'),
        // изголовье
        box(w / 2, headD / 2, frameH + (height + 0.45) / 2 - 0.0, w, headD, height - frameH + 0.45, '#98a2b6', 'fabric', 0.04),
        // подушки
        box(w * 0.25, headD + 0.28, frameH + mattressH + 0.07, w * 0.4, 0.5, 0.12, '#f4f3ee', 'fabric', 0.06, 'pillow'),
        box(w * 0.75, headD + 0.28, frameH + mattressH + 0.07, w * 0.4, 0.5, 0.12, '#f4f3ee', 'fabric', 0.06, 'pillow'),
      ];
      return parts;
    }
    case 'desk':
    case 'table': {
      const topH = 0.04;
      const legH = height - topH;
      const legR = Math.min(0.028, Math.max(0.008, Math.min(w, d) * 0.12));
      // ножки внутри контура (доли габарита, а не фиксированный отступ от углов)
      const legXs = [w * 0.22, w * 0.78];
      const legYs = [d * 0.22, d * 0.78];
      const footLegs = legXs.flatMap(x => legYs.map(y => cylinder(x, y, legH / 2, legR, legH, METAL_LEG, 'metal')));
      const top = poly
        ? prism(poly, height - topH, topH, WOOD_OAK, 'wood', 'top')
        : box(w / 2, d / 2, height - topH / 2, w + 0.02, d + 0.02, topH, WOOD_OAK, 'wood', 0.01);
      return [top, ...footLegs];
    }
    case 'chair': {
      const seatH = Math.min(0.45, height * 0.55);
      return [
        box(w / 2, d / 2, seatH, w, d, 0.06, color ?? '#8d97ad', 'fabric', 0.03),
        box(w / 2, 0.04, seatH + (height - seatH) / 2, w * 0.9, 0.06, height - seatH, color ?? '#8d97ad', 'fabric', 0.02),
        ...legs(w, d, seatH - 0.03, 0.05, 0.02),
      ];
    }
    case 'cab':
    case 'wardrobe':
    case 'commode': {
      const plinthH = Math.min(0.08, height * 0.15);
      const wood = color ?? VENEER;
      const doors = w > 0.85 ? 2 : 1;
      const doorW = (w - 0.03 * (doors + 1)) / doors;
      const parts: FurniturePart[] = [
        box(w / 2, d / 2, plinthH / 2, w, d, plinthH, WOOD_DARK, 'wood'),
        box(w / 2, d / 2, (height + plinthH) / 2, w, d - 0.02, height - plinthH, wood, 'wood'),
        // фасады спереди (сторона y=0) + ручки
        ...Array.from({ length: doors }, (_, index) => {
          const cx = 0.03 + doorW / 2 + index * (doorW + 0.03);
          return box(
            cx, 0.011, (height + plinthH) / 2,
            doorW, 0.022, height - plinthH - 0.02,
            shadeLight(wood, 0.1), 'wood',
          );
        }),
        ...Array.from({ length: doors }, (_, index) => cylinder(
          0.03 + doorW + 0.03 * index + (doors > 1 ? -0.04 : doorW - 0.05),
          0.03, (height + plinthH) / 2,
          0.008, Math.min(0.2, height * 0.3), STEEL_DARK, 'metal', 'z',
        )),
      ];
      return parts;
    }
    case 'fridge': {
      const parts: FurniturePart[] = [
        box(w / 2, d / 2, height / 2, w, d, height, STEEL, 'metal'),
        box(w / 2, 0.011, height * 0.62, w - 0.02, 0.022, height * 0.34, shadeLight(STEEL, 0.06), 'metal'),
        box(w / 2, 0.011, height * 0.26, w - 0.02, 0.022, height * 0.3, shadeLight(STEEL, 0.06), 'metal'),
        cylinder(w * 0.12, 0.028, height * 0.62, 0.01, height * 0.3, STEEL_DARK, 'metal', 'z'),
        cylinder(w * 0.12, 0.028, height * 0.26, 0.01, height * 0.26, STEEL_DARK, 'metal', 'z'),
        ...legs(w, d, Math.min(0.06, height * 0.04), 0.05, 0.015),
      ];
      return parts;
    }
    case 'washer':
    case 'dryer':
    case 'dw':
    case 'oven':
    case 'mw': {
      const body = color ?? STEEL;
      const doorH = Math.min(height * 0.6, 0.55);
      const doorW = Math.min(w * 0.72, 0.55);
      const isRound = item.kind === 'washer' || item.kind === 'dryer';
      const parts: FurniturePart[] = [
        box(w / 2, d / 2, height / 2, w, d, height, body, 'metal'),
        box(w / 2, 0.011, height - doorH / 2 - 0.04, w - 0.04, 0.022, doorH, PLASTIC_DARK, isRound ? 'glass' : 'glass'),
        cylinder(w / 2, 0.02, height - doorH / 2 - 0.04, Math.min(doorW, doorH) / 2 - 0.03, 0.012, '#1d232b', 'glass', 'z'),
        cylinder(w / 2, 0.026, height - 0.06, 0.008, w * 0.6, STEEL_DARK, 'metal', 'x'),
      ];
      return parts;
    }
    case 'hood': {
      return [
        box(w / 2, d / 2, height * 0.8, w, d, height * 0.4, STEEL_DARK, 'metal'),
        box(w / 2, d / 2, height * 0.3, w * 0.6, d * 0.7, height * 0.5, STEEL, 'metal'),
      ];
    }
    case 'sink':
    case 'basin': {
      const bowlH = Math.min(0.18, height * 0.6);
      return [
        box(w / 2, d / 2, height - bowlH / 2, w, d, bowlH, PORCELAIN, 'porcelain', 0.02),
        box(w / 2, d / 2, height - bowlH + 0.02, w * 0.7, d * 0.66, bowlH - 0.04, '#d8dcd8', 'porcelain', 0.02),
        cylinder(w / 2, d - 0.05, height + 0.12, 0.014, 0.24, STEEL, 'metal'),
        cylinder(w / 2, d - 0.05 - 0.06, height + 0.22, 0.012, 0.12, STEEL, 'metal', 'y'),
        sphere(w / 2, d / 2, height - bowlH + 0.03, 0.02, '#c9ced2', 'metal'),
      ];
    }
    case 'wc': {
      const bowlH = Math.min(0.42, height * 0.6);
      return [
        box(w / 2, d * 0.32, bowlH / 2, w * 0.82, d * 0.62, bowlH, PORCELAIN, 'porcelain', 0.03),
        box(w / 2, d * 0.32, bowlH + 0.02, w * 0.88, d * 0.68, 0.03, '#e8e8e4', 'porcelain', 0.015),
        box(w / 2, d - 0.07, bowlH + 0.16, w * 0.8, 0.14, 0.3, PORCELAIN, 'porcelain', 0.02),
      ];
    }
    case 'tub': {
      const inner = 0.1;
      return [
        box(w / 2, d / 2, height / 2, w, d, height, PORCELAIN, 'porcelain', 0.04),
        box(w / 2, d / 2, height - 0.04, w - inner * 2, d - inner * 2, 0.08, '#e3e6e4', 'porcelain', 0.03),
      ];
    }
    case 'shower': {
      return [
        box(w / 2, d / 2, 0.03, w, d, 0.06, PORCELAIN, 'porcelain', 0.01),
        box(0.02, d / 2, height / 2, 0.015, d, height, GLASS_TINT, 'glass'),
        box(w / 2, 0.02, height / 2, w, 0.015, height, GLASS_TINT, 'glass'),
        cylinder(w / 2, d / 2, height - 0.04, 0.012, Math.max(w, d) * 0.8, STEEL, 'metal', 'x'),
      ];
    }
    case 'stairs': {
      const steps = 8;
      return Array.from({ length: steps }, (_, index) => box(
        w / 2, (index + 0.5) * d / steps, (index + 0.5) * height / steps,
        w, d / steps, height / steps,
        shadeLight(WOOD_OAK, index * 0.02), 'wood',
      ));
    }
    case 'boiler': {
      return [
        cylinder(w / 2, d / 2, height / 2, Math.min(w, d) / 2, height, STEEL, 'metal'),
        sphere(w / 2, d / 2, height - 0.02, Math.min(w, d) / 2, STEEL_DARK, 'metal'),
      ];
    }
    case 'counter': {
      const topH = Math.min(0.04, height * 0.2);
      const bodyH = height - topH;
      return poly
        ? [
          prism(poly, 0, bodyH, VENEER, 'wood', 'body'),
          prism(poly, bodyH, topH, STONE_DARK, 'stone', 'top'),
        ]
        : [
          box(w / 2, d / 2, bodyH / 2, w, d, bodyH, VENEER, 'wood'),
          box(w / 2, d / 2, height - topH / 2, w + 0.02, d + 0.02, topH, STONE_DARK, 'stone'),
        ];
    }
    case 'rug': {
      return [poly
        ? prism(poly, 0, 0.01, color ?? '#a8b2c4', 'fabric')
        : box(w / 2, d / 2, 0.005, w, d, 0.01, color ?? '#a8b2c4', 'fabric')];
    }
    case 'tub': {
      const inner = 0.1;
      const bodyH = Math.max(0.05, height - 0.08);
      return poly
        ? [
          prism(poly, 0, bodyH, PORCELAIN, 'porcelain'),
          prism(scaleFootprint(poly, Math.max(0.5, 1 - (inner * 2) / Math.max(w, d))), bodyH, 0.08, '#e3e6e4', 'porcelain'),
        ]
        : [
          box(w / 2, d / 2, height / 2, w, d, height, PORCELAIN, 'porcelain', 0.04),
          box(w / 2, d / 2, height - 0.04, w - inner * 2, d - inner * 2, 0.08, '#e3e6e4', 'porcelain', 0.03),
        ];
    }
    default: {
      const base = color ?? (item.kind === 'solid' ? '#9b6bff' : WOOD_OAK);
      return [poly
        ? prism(poly, 0, height, base, item.kind === 'solid' ? 'matte' : 'wood')
        : box(w / 2, d / 2, height / 2, w, d, height, base, item.kind === 'solid' ? 'matte' : 'wood')];
    }
  }
}

/** Светлее исходного цвета на share части (аналог shade в canvas-рендере). */
function shadeLight(hex: string, share: number) {
  const value = parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 0xff;
  const g = (value >> 8) & 0xff;
  const b = value & 0xff;
  const lift = (channel: number) => Math.min(255, Math.round(channel + (255 - channel) * share));
  return `#${((lift(r) << 16) | (lift(g) << 8) | lift(b)).toString(16).padStart(6, '0')}`;
}