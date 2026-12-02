import { createCabinetModule, normalizeCabinetModule, type CabinetModule } from './cabinet';
import type { Item } from './types';

export type CutPart = {
  id: string;
  name: string;
  material: string;
  thickness: number;
  width: number;
  height: number;
  qty: number;
  edgeMm: number;
  kind: 'panel' | 'back' | 'brace' | 'rail' | 'support' | 'hardware';
};

export type CutOptions = {
  backPanel: boolean;
  rails: boolean;
  cornerBraces: boolean;
  shelfSupport: boolean;
};

export const defaultCutOptions: CutOptions = {
  backPanel: true,
  rails: true,
  cornerBraces: true,
  shelfSupport: true,
};

export const cutOptionNames: Record<keyof CutOptions, string> = {
  backPanel: 'Задняя стенка (жёсткость корпуса)',
  rails: 'Царги под крышей и дном',
  cornerBraces: 'Металлические косынки по углам',
  shelfSupport: 'Средняя опора широких полок',
};

export function moduleFromItem(item: Item): CabinetModule | null {
  if (item.module) return normalizeCabinetModule(item.module);
  if (!['wardrobe', 'cab', 'commode', 'desk'].includes(item.kind)) return null;
  const base = createCabinetModule('base');
  const height = Math.max(0.2, item.z1 - item.z0);
  const s = item.kind === 'commode'
    ? [{ w: 1, t: 'drawers' as const, sh: 0, dr: 3, do: 'none' as const, gl: 0 }]
    : item.kind === 'wardrobe' || item.kind === 'cab'
      ? [{ w: 1, t: 'hang' as const, sh: 1, dr: 0, do: 'double' as const, gl: 0 }]
      : [{ w: 1, t: 'shelves' as const, sh: 2, dr: 0, do: 'none' as const, gl: 0 }];
  return { ...base, name: item.label, W: item.w, D: item.h, H: height, e: 0, p: 0, top: 0, s };
}

const mm = (value: number) => Math.round(value * 1000);

export function buildCutList(module: CabinetModule, options: CutOptions = defaultCutOptions): CutPart[] {
  const parts: CutPart[] = [];
  const W = mm(module.W);
  const D = mm(module.D);
  const H = mm(module.H);
  const ct = 16;
  const inner = W - ct * 2;
  const push = (part: CutPart) => parts.push(part);

  push({ id: 'side', name: 'Боковина', material: 'ЛДСП 16', thickness: 16, width: D, height: H, qty: 2, edgeMm: H, kind: 'panel' });
  push({ id: 'top', name: 'Крыша / дно', material: 'ЛДСП 16', thickness: 16, width: inner, height: D, qty: 2, edgeMm: inner, kind: 'panel' });
  if (module.p > 0) {
    push({ id: 'plinth', name: 'Цоколь', material: 'ЛДСП 16', thickness: 16, width: W - 40, height: mm(module.p) - 20, qty: 2, edgeMm: W - 40, kind: 'panel' });
  }
  if (options.backPanel) {
    push({ id: 'back', name: 'Задняя стенка', material: 'ДВП 4', thickness: 4, width: W - 20, height: H - 20, qty: 1, edgeMm: 0, kind: 'back' });
  }
  if (options.rails) {
    push({ id: 'rail', name: 'Царга', material: 'ЛДСП 16', thickness: 16, width: inner, height: 80, qty: 2, edgeMm: inner, kind: 'rail' });
  }
  if (options.cornerBraces) {
    push({ id: 'brace', name: 'Косынка угла', material: 'Металл 2', thickness: 2, width: 100, height: 100, qty: 4, edgeMm: 0, kind: 'brace' });
  }

  const total = module.s.reduce((sum, section) => sum + section.w, 0) || 1;
  module.s.forEach((section, index) => {
    const sw = Math.round(inner * section.w / total);
    const shelfWidth = sw - 20;
    if (section.sh > 0) {
      push({ id: `shelf-${index}`, name: `Полка секции ${index + 1}`, material: 'ЛДСП 16', thickness: 16, width: shelfWidth, height: D - 40, qty: section.sh, edgeMm: shelfWidth, kind: 'panel' });
      if (options.shelfSupport && shelfWidth > 800) {
        push({ id: `support-${index}`, name: `Опора полок секции ${index + 1}`, material: 'ЛДСП 16', thickness: 16, width: shelfWidth - 40, height: 60, qty: section.sh, edgeMm: 0, kind: 'support' });
      }
    }
    if (section.dr > 0) {
      const drawerHeight = Math.round((H - ct * 2) * (section.t === 'drawers' ? 1 : 0.42) / section.dr) - 8;
      push({ id: `drawer-${index}`, name: `Фасад ящика секции ${index + 1}`, material: 'ЛДСП 16', thickness: 16, width: sw - 8, height: Math.max(60, drawerHeight), qty: section.dr, edgeMm: 2 * (sw - 8 + Math.max(60, drawerHeight)), kind: 'panel' });
      push({ id: `drawer-box-${index}`, name: `Короб ящика секции ${index + 1}`, material: 'ЛДСП 16', thickness: 16, width: sw - 60, height: 120, qty: section.dr * 2, edgeMm: 0, kind: 'panel' });
    }
    if (section.do !== 'none' && !module.sl) {
      const leaves = section.do === 'double' ? 2 : 1;
      const leafWidth = Math.round(sw / leaves) - 8;
      push({ id: `door-${index}`, name: `Фасад двери секции ${index + 1}`, material: 'ЛДСП 16', thickness: 16, width: leafWidth, height: H - 8, qty: leaves, edgeMm: 2 * (leafWidth + H - 8), kind: 'panel' });
    }
  });
  if (module.sl) {
    const leaves = Math.max(2, Math.min(4, Math.round(module.W / 0.8)));
    push({ id: 'slide', name: 'Полотно купе', material: 'ЛДСП 16', thickness: 16, width: Math.round(W / leaves) - 8, height: H - 20, qty: leaves, edgeMm: 2 * (Math.round(W / leaves) - 8 + H - 20), kind: 'panel' });
  }
  if (module.top && module.tm !== 'none') {
    push({ id: 'counter', name: 'Столешница', material: 'Столешница 38', thickness: 38, width: W + mm(module.ov) * 2, height: D + mm(module.ov), qty: 1, edgeMm: 2 * (W + D), kind: 'panel' });
  }

  const panelCount = parts.filter(part => part.kind === 'panel').reduce((sum, part) => sum + part.qty, 0);
  const doorCount = parts.filter(part => part.id.startsWith('door-') || part.id === 'slide').reduce((sum, part) => sum + part.qty, 0);
  const drawerCount = parts.filter(part => part.id.startsWith('drawer-') && !part.id.startsWith('drawer-box')).reduce((sum, part) => sum + part.qty, 0);
  const shelfCount = parts.filter(part => part.id.startsWith('shelf-')).reduce((sum, part) => sum + part.qty, 0);
  push({ id: 'confirmat', name: 'Конфирмат 7×50', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: panelCount * 4, edgeMm: 0, kind: 'hardware' });
  push({ id: 'hinge', name: 'Петля накладная', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: doorCount * 2, edgeMm: 0, kind: 'hardware' });
  push({ id: 'slide-run', name: 'Направляющие ящика', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: drawerCount * 2, edgeMm: 0, kind: 'hardware' });
  push({ id: 'shelf-pin', name: 'Полкодержатель', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: shelfCount * 4, edgeMm: 0, kind: 'hardware' });
  push({ id: 'handle', name: 'Ручка', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: doorCount + drawerCount, edgeMm: 0, kind: 'hardware' });
  return parts;
}

export type CutPlacement = { partId: string; sheet: number; x: number; y: number; w: number; h: number };
export type CutPack = { placements: CutPlacement[]; sheets: number; waste: number; oversized: CutPart[] };

export function packPanels(parts: CutPart[], sheetW = 2750, sheetH = 1850, kerf = 4): CutPack {
  const rects: Array<{ partId: string; w: number; h: number }> = [];
  const oversized: CutPart[] = [];
  for (const part of parts) {
    if (part.material !== 'ЛДСП 16') continue;
    for (let index = 0; index < part.qty; index++) {
      if (part.width > sheetW || part.height > sheetH) {
        if (!oversized.some(candidate => candidate.id === part.id)) oversized.push(part);
        continue;
      }
      rects.push({ partId: part.id, w: part.width, h: part.height });
    }
  }
  rects.sort((a, b) => b.h - a.h || b.w - a.w);
  const placements: CutPlacement[] = [];
  let sheet = 0;
  let x = 0;
  let y = 0;
  let rowH = 0;
  let usedArea = 0;
  for (const rect of rects) {
    if (x + rect.w > sheetW) {
      x = 0;
      y += rowH + kerf;
      rowH = 0;
    }
    if (y + rect.h > sheetH) {
      sheet += 1;
      x = 0;
      y = 0;
      rowH = 0;
    }
    placements.push({ partId: rect.partId, sheet, x, y, w: rect.w, h: rect.h });
    usedArea += rect.w * rect.h;
    x += rect.w + kerf;
    rowH = Math.max(rowH, rect.h);
  }
  const sheets = rects.length ? sheet + 1 : 0;
  const waste = sheets ? Math.max(0, 1 - usedArea / (sheets * sheetW * sheetH)) : 0;
  return { placements, sheets, waste, oversized };
}

export function cutSummary(parts: CutPart[]) {
  const panels = parts.filter(part => part.material === 'ЛДСП 16');
  const area = panels.reduce((sum, part) => sum + part.width * part.height * part.qty, 0) / 1e6;
  const edge = parts.reduce((sum, part) => sum + part.edgeMm * part.qty, 0) / 1000;
  return { area, edge };
}