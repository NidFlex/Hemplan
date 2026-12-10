import { mixColor, shade } from './color';
import type { Item } from './types';

export type ItemPart = {
  x: number;
  y: number;
  w: number;
  d: number;
  z0: number;
  z1: number;
  color: string;
  bias: number;
};

const glassColor = '#43b9d1';
const floorColor = '#172233';

export function buildItemParts(item: Item, baseColor: string): ItemPart[] {
  const { w, h } = item;
  const z0 = item.z0;
  const z1 = Math.max(z0 + 0.03, item.z1);
  const height = z1 - z0;
  const hostBias = item.hostId ? 0.006 : 0;
  const box = (
    x: number, y: number, bw: number, bd: number,
    bz0: number, bz1: number, color: string, bias = 0,
  ): ItemPart => ({
    x, y, w: Math.max(0.01, bw), d: Math.max(0.01, bd),
    z0: bz0, z1: bz1, color, bias: bias + hostBias,
  });

  switch (item.kind) {
    case 'wc':
      return [
        box(0, 0, w, h * 0.3, z0, z0 + height * 0.55, baseColor),
        box(w * 0.08, h * 0.3, w * 0.84, h * 0.7, z0, z0 + height * 0.42, mixColor(baseColor, '#ffffff', 0.3), 0.003),
      ];
    case 'tub':
      return [
        box(0, 0, w, h, z0, z1, baseColor),
        box(0.08, 0.08, w - 0.16, h - 0.16, z1 - 0.12, z1 - 0.02, glassColor, 0.004),
      ];
    case 'shower':
      return [
        box(0, 0, w, h, z0, z0 + 0.06, mixColor(baseColor, '#ffffff', 0.3)),
        box(0, 0, 0.04, h, z0, z1, glassColor, 0.003),
        box(0, 0, w, 0.04, z0, z1, glassColor, 0.003),
      ];
    case 'basin':
    case 'sink':
      return [
        box(0, 0, w, h, z0, z1, baseColor),
        box(w * 0.14, h * 0.16, w * 0.72, h * 0.6, z1 - 0.05, z1 - 0.005, floorColor, 0.004),
      ];
    case 'washer':
    case 'dryer':
    case 'dw':
    case 'oven':
    case 'mw':
      return [
        box(0, 0, w, h, z0, z1, baseColor),
        box(w * 0.12, -0.014, w * 0.76, h * 0.06, z0 + height * 0.25, z0 + height * 0.78, mixColor(baseColor, '#000000', 0.4), 0.004),
      ];
    case 'sofa': {
      const back = Math.min(item.back ?? 0.22, h * 0.3);
      const arm = Math.min(0.18, w * 0.12);
      const seat = z0 + height * 0.48;
      const cushionTop = seat + Math.min(0.12, height * 0.18);
      return [
        box(0, 0, w, h, z0, seat, baseColor),
        box(0, 0, w, back, seat, z1, shade(baseColor, 0.82), 0.003),
        box(0, back, arm, h - back, seat, z0 + height * 0.82, shade(baseColor, 0.9), 0.003),
        box(w - arm, back, arm, h - back, seat, z0 + height * 0.82, shade(baseColor, 0.9), 0.003),
        box(arm + 0.04, back + 0.04, w - arm * 2 - 0.08, h - back - 0.08, seat, cushionTop, mixColor(baseColor, '#ffffff', 0.2), 0.004),
      ];
    }
    case 'bed':
    case 'mattress':
      return [
        box(0, 0, w, h, z0, z1, baseColor),
        box(0.06, h - 0.45, w - 0.12, 0.4, z1, z1 + 0.08, mixColor(baseColor, '#ffffff', 0.5), 0.004),
      ];
    case 'desk':
      return [
        box(0, 0, w, h, z1 - 0.05, z1, baseColor, 0.003),
        box(0.04, 0.04, 0.06, h - 0.08, z0, z1 - 0.05, shade(baseColor, 0.7)),
        box(w - 0.1, 0.04, 0.06, h - 0.08, z0, z1 - 0.05, shade(baseColor, 0.7)),
      ];
    case 'table':
      return [
        box(0, 0, w, h, z1 - 0.05, z1, baseColor, 0.003),
        box(0.04, 0.04, 0.06, 0.06, z0, z1 - 0.05, shade(baseColor, 0.7)),
        box(w - 0.1, 0.04, 0.06, 0.06, z0, z1 - 0.05, shade(baseColor, 0.7)),
        box(0.04, h - 0.1, 0.06, 0.06, z0, z1 - 0.05, shade(baseColor, 0.7)),
        box(w - 0.1, h - 0.1, 0.06, 0.06, z0, z1 - 0.05, shade(baseColor, 0.7)),
      ];
    case 'counter':
      return [box(0, 0, w, h, z1 - 0.05, z1, baseColor, 0.003)];
    case 'hood':
      return [
        box(0, 0, w, h, z0, z0 + height * 0.35, baseColor),
        box(w * 0.32, h * 0.2, w * 0.36, h * 0.5, z0 + height * 0.35, z1, shade(baseColor, 0.8), 0.003),
      ];
    case 'commode':
      return [
        box(0, 0, w, h, z0, z1, baseColor),
        ...[0, 1, 2].map(index => box(
          w * 0.06, -0.012, w * 0.88, 0.02,
          z0 + height * (0.08 + index * 0.3), z0 + height * (0.3 + index * 0.3),
          mixColor(baseColor, '#ffffff', 0.16), 0.004,
        )),
      ];
    case 'stairs': {
      const steps = 8;
      return Array.from({ length: steps }, (_, index) => box(
        0, index * h / steps, w, h / steps,
        z0 + index * height / steps, z0 + (index + 1) * height / steps,
        shade(baseColor, 0.8 + index * 0.03),
      ));
    }
    case 'fridge':
    case 'wardrobe':
    case 'cab':
    case 'boiler':
      return [
        box(0, 0, w, h, z0, z1, baseColor),
        box(w * 0.06, -0.014, w * 0.88, 0.02, z0 + 0.05, z1 - 0.05, mixColor(baseColor, '#ffffff', 0.14), 0.004),
      ];
    default:
      return [box(0, 0, w, h, z0, z1, baseColor)];
  }
}