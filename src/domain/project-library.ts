import type { CatalogEntry } from './catalog';
import type { Item } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function cloneRecord(value: Record<string, unknown>) {
  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
}

export function saveItemToProjectLibrary(item: Item): Record<string, unknown> {
  return {
    id: item.id,
    name: item.label,
    kind: item.kind,
    w: item.w,
    h: item.h,
    col: item.color ?? null,
    z0: item.z0,
    ih: item.z1 - item.z0,
    watt: item.watt,
    m: item.module ? cloneRecord(item.module) : null,
    poly: item.poly ? JSON.parse(JSON.stringify(item.poly)) as Array<{ x: number; y: number }> : null,
  };
}

export function libraryEntryToCatalogEntry(value: Record<string, unknown>): CatalogEntry | null {
  const id = value.id;
  const label = value.name;
  const kind = value.kind;
  const width = value.w;
  const depth = value.h;
  const elevation = value.z0 ?? 0;
  const height = value.ih ?? 0.9;
  const watt = value.watt ?? 0;
  const color = typeof value.col === 'string' && /^#[\da-f]{6}$/i.test(value.col) ? value.col : undefined;
  if (typeof id !== 'string' || typeof label !== 'string' || typeof kind !== 'string' ||
      !finite(width) || width <= 0 || !finite(depth) || depth <= 0 ||
      !finite(elevation) || !finite(height) || height <= 0 || !finite(watt) || watt < 0) {
    return null;
  }
  const module = isRecord(value.m) ? cloneRecord(value.m) : undefined;
  const poly = Array.isArray(value.poly)
    ? value.poly.filter(point => isRecord(point) && finite(point.x) && finite(point.y))
      .map(point => ({ x: Number(point.x), y: Number(point.y) }))
    : [];
  const placementHeight = kind === 'module' && module && finite(module.e)
    ? height - module.e
    : height;
  if (!finite(placementHeight) || placementHeight <= 0) return null;
  return {
    id: `library-${id}`,
    category: 'my',
    kind: 'item',
    itemKind: kind,
    label,
    width,
    depth,
    height: placementHeight,
    elevation,
    watt,
    color,
    module,
    poly: poly.length >= 3 ? poly : undefined,
    libraryId: id,
  };
}
