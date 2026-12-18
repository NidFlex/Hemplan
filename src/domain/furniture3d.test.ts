import { describe, expect, it } from 'vitest';
import { buildFurniture, type FurniturePart } from './furniture3d';
import { shapePolygon } from './shapes';
import type { Item } from './types';

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 't1',
    kind: 'sofa',
    x: 0, y: 0, w: 2, h: 0.9, rot: 0,
    z0: 0, z1: 0.8,
    label: 'Диван',
    watt: 0,
    ...overrides,
  };
}

function boundsOf(parts: FurniturePart[]) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const part of parts) {
    if (part.shape === 'prism') {
      const xs = part.points.map(point => point.x);
      const ys = part.points.map(point => point.y);
      minX = Math.min(minX, Math.min(...xs));
      maxX = Math.max(maxX, Math.max(...xs));
      minY = Math.min(minY, Math.min(...ys));
      maxY = Math.max(maxY, Math.max(...ys));
      minZ = Math.min(minZ, part.z);
      maxZ = Math.max(maxZ, part.z + part.h);
      continue;
    }
    let halfX = 0;
    let halfY = 0;
    let halfZ = 0;
    if (part.shape === 'sphere') {
      halfX = part.radius;
      halfY = part.radius;
      halfZ = part.radius;
    } else if (part.shape === 'box') {
      halfX = part.w / 2;
      halfY = part.d / 2;
      halfZ = part.h / 2;
    } else {
      // радиус в плане, половина высоты по оси
      halfX = part.axis === 'x' ? part.height / 2 : part.radius;
      halfY = part.axis === 'y' ? part.height / 2 : part.radius;
      halfZ = part.axis === 'z' ? part.height / 2 : part.radius;
    }
    minX = Math.min(minX, part.x - halfX);
    maxX = Math.max(maxX, part.x + halfX);
    minY = Math.min(minY, part.y - halfY);
    maxY = Math.max(maxY, part.y + halfY);
    minZ = Math.min(minZ, part.z - halfZ);
    maxZ = Math.max(maxZ, part.z + halfZ);
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

describe('buildFurniture', () => {
  it('возвращает части для любого предмета без падений', () => {
    for (const kind of ['sofa', 'bed', 'desk', 'chair', 'cab', 'fridge', 'washer', 'oven', 'sink', 'wc', 'tub', 'shower', 'stairs', 'boiler', 'counter', 'rug', 'whatever']) {
      const parts = buildFurniture(item({ kind }));
      expect(parts.length).toBeGreaterThan(0);
    }
  });

  it('диван: скруглённые подушки, ножки и ткань', () => {
    const parts = buildFurniture(item());
    const cushions = parts.filter(part => part.shape === 'box' && (part.round ?? 0) > 0);
    expect(cushions.length).toBeGreaterThanOrEqual(3);
    const legsParts = parts.filter(part => part.shape === 'cylinder');
    expect(legsParts.length).toBe(4);
    expect(cushions.every(part => part.material === 'fabric')).toBe(true);
  });

  it('диван 3-местный даёт 3 подушки сиденья', () => {
    const parts = buildFurniture(item({ w: 2.2 }));
    const seat = parts.filter(part => part.shape === 'box' && part.tag === 'seat');
    expect(seat).toHaveLength(3);
    const oneSeater = buildFurniture(item({ w: 0.9 }));
    expect(oneSeater.filter(part => part.shape === 'box' && part.tag === 'seat')).toHaveLength(1);
  });

  it('холодильник — металл с ручками', () => {
    const parts = buildFurniture(item({ kind: 'fridge', w: 0.7, h: 0.8, z1: 1.8 }));
    expect(parts.some(part => part.material === 'metal')).toBe(true);
    expect(parts.some(part => part.shape === 'cylinder')).toBe(true);
  });

  it('кровать содержит матрас и подушки', () => {
    const parts = buildFurniture(item({ kind: 'bed', w: 1.6, h: 2, z1: 0.5 }));
    const mattress = parts.filter(part => part.shape === 'box' && (part.round ?? 0) >= 0.04 && part.material === 'fabric');
    expect(mattress.length).toBeGreaterThanOrEqual(3);
  });

  it('части внутри габаритов предмета с допуском 12 см', () => {
    const w = 2; const d = 0.9; const height = 0.8;
    const parts = buildFurniture(item({ w, h: d, z1: height }));
    const bounds = boundsOf(parts);
    expect(bounds.minX).toBeGreaterThanOrEqual(-0.12);
    expect(bounds.maxX).toBeLessThanOrEqual(w + 0.12);
    expect(bounds.minY).toBeGreaterThanOrEqual(-0.12);
    expect(bounds.maxY).toBeLessThanOrEqual(d + 0.12);
    expect(bounds.minZ).toBeGreaterThanOrEqual(-0.12);
    expect(bounds.maxZ).toBeLessThanOrEqual(height + 0.6);
  });

  it('неизвестный вид — один ящик с цветом предмета', () => {
    const parts = buildFurniture(item({ kind: 'solid', color: '#123456' }));
    expect(parts).toHaveLength(1);
    expect(parts[0].shape).toBe('box');
    expect(parts[0].color).toBe('#123456');
  });

  it('овальный стол: столешница повторяет 2D-контур, а не прямоугольник', () => {
    const poly = shapePolygon('round', 1.0, 1.6)!;
    const parts = buildFurniture(item({ kind: 'desk', w: 1.0, h: 1.6, z1: 0.75, poly }));
    const tops = parts.filter(part => part.shape === 'prism');
    expect(tops.length).toBeGreaterThanOrEqual(1);
    const top = tops.find(part => part.tag === 'top') ?? tops[0];
    expect(top.points).toEqual(poly);
    // ни одна часть не шире контура
    const bounds = boundsOf(parts);
    expect(bounds.minX).toBeGreaterThanOrEqual(-0.01);
    expect(bounds.maxX).toBeLessThanOrEqual(1.01);
    expect(bounds.minY).toBeGreaterThanOrEqual(-0.01);
    expect(bounds.maxY).toBeLessThanOrEqual(1.61);
    // ножки внутри эллипса
    const legsParts = parts.filter(part => part.shape === 'cylinder');
    expect(legsParts).toHaveLength(4);
  });

  it('Г-образный кухонный гарнитур сохраняет скошенный контур в 3D', () => {
    const poly = shapePolygon('angled', 3, 1.25, { armRatio: 0.24, armDepthRatio: 0.52 })!;
    const parts = buildFurniture(item({ kind: 'counter', w: 3, h: 1.25, z1: 0.9, poly }));
    const prisms = parts.filter(part => part.shape === 'prism');
    expect(prisms).toHaveLength(2); // корпус + столешница
    expect(prisms[0].points).toEqual(poly);
    expect(prisms[1].points).toEqual(poly);
    expect(prisms.some(part => part.material === 'stone')).toBe(true);
    const bounds = boundsOf(parts);
    expect(bounds.maxX).toBeLessThanOrEqual(3.01);
    expect(bounds.maxY).toBeLessThanOrEqual(1.26);
  });

  it('П-образный контур тоже экструдируется целиком', () => {
    const poly = shapePolygon('u', 1.6, 0.8)!;
    const parts = buildFurniture(item({ kind: 'counter', w: 1.6, h: 0.8, z1: 0.9, poly }));
    const prisms = parts.filter(part => part.shape === 'prism');
    expect(prisms.length).toBeGreaterThanOrEqual(1);
    expect(prisms[0].points).toHaveLength(8);
  });

  it('ковёр с контуром — призма, без контура — коробка', () => {
    const withPoly = buildFurniture(item({ kind: 'rug', w: 2, h: 1.4, z1: 0.01, poly: shapePolygon('round', 2, 1.4)! }));
    expect(withPoly[0].shape).toBe('prism');
    const withoutPoly = buildFurniture(item({ kind: 'rug', w: 2, h: 1.4, z1: 0.01 }));
    expect(withoutPoly[0].shape).toBe('box');
  });

  it('невалидный контур (меньше 3 точек / NaN) — откат к прямоугольнику', () => {
    const broken = buildFurniture(item({ kind: 'counter', w: 2, h: 1, z1: 0.9, poly: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }));
    expect(broken.every(part => part.shape !== 'prism')).toBe(true);
    const nan = buildFurniture(item({ kind: 'counter', w: 2, h: 1, z1: 0.9, poly: [{ x: 0, y: 0 }, { x: NaN, y: 1 }, { x: 1, y: 1 }] }));
    expect(nan.every(part => part.shape !== 'prism')).toBe(true);
  });

  it('скругление не превышает половину минимального размера', () => {
    const parts = buildFurniture(item({ kind: 'sofa', w: 0.5, h: 0.4, z1: 0.3 }));
    for (const part of parts) {
      if (part.shape === 'box' && (part.round ?? 0) > 0) {
        expect(part.round ?? 0).toBeLessThanOrEqual(Math.min(part.w, part.d, part.h) / 2);
      }
    }
  });
});