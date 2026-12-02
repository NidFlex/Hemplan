import { createCabinetModule, normalizeCabinetModule, type CabinetModule } from './cabinet';
import type { Item } from './types';

export type EdgeSpec = {
  side: 'top' | 'bottom' | 'left' | 'right';
  lengthMm: number;
  thickness: 0.4 | 2;
};

export type DrillHole = {
  x: number;
  y: number;
  d: number;
  kind: 'confirmat' | 'pilot' | 'system' | 'cup' | 'handle';
};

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
  grain: 'height' | 'width' | 'none';
  edges: EdgeSpec[];
  holes: DrillHole[];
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
  const push = (part: Omit<CutPart, 'grain' | 'edges' | 'holes'> & Partial<Pick<CutPart, 'grain' | 'edges' | 'holes'>>) =>
    parts.push({ grain: 'none', edges: [], holes: [], ...part });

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
  push({ id: 'confirmat', name: 'Конфирмат 7×50', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: panelCount * 4, edgeMm: 0, kind: 'hardware', grain: 'none' });
  push({ id: 'hinge', name: 'Петля накладная', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: doorCount * 2, edgeMm: 0, kind: 'hardware', grain: 'none' });
  push({ id: 'slide-run', name: 'Направляющие ящика', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: drawerCount * 2, edgeMm: 0, kind: 'hardware', grain: 'none' });
  push({ id: 'shelf-pin', name: 'Полкодержатель', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: shelfCount * 4, edgeMm: 0, kind: 'hardware', grain: 'none' });
  push({ id: 'handle', name: 'Ручка', material: 'Крепёж', thickness: 0, width: 0, height: 0, qty: doorCount + drawerCount, edgeMm: 0, kind: 'hardware', grain: 'none' });

  // Текстура: у боковин/фасадов волокно вдоль высоты детали, у полок/царг —
  // вдоль ширины; ДВП, короба, металл и крепёж без текстуры (можно поворачивать)
  const grainRules: Array<[string, CutPart['grain']]> = [
    ['drawer-box', 'none'],
    ['side', 'height'],
    ['door-', 'height'],
    ['drawer-', 'height'],
    ['slide', 'height'],
    ['shelf-', 'width'],
    ['support-', 'width'],
    ['rail', 'width'],
    ['top', 'width'],
    ['plinth', 'width'],
    ['counter', 'width'],
  ];
  for (const part of parts) {
    part.grain = grainRules.find(([prefix]) => part.id.startsWith(prefix))?.[1] ?? 'none';
  }
  assignEdgesAndHoles(parts, module);
  return parts;
}

export const holeKindNames: Record<DrillHole['kind'], string> = {
  confirmat: 'Конфирмат Ø7 сквозной',
  pilot: 'Присадка Ø5 глухая',
  system: 'Системный ряд Ø5 (шаг 32)',
  cup: 'Чашка петли Ø35',
  handle: 'Ручка Ø5',
};

function assignEdgesAndHoles(parts: CutPart[], module: CabinetModule) {
  const ct = 16;
  const H = mm(module.H);
  const D = mm(module.D);
  const shelfZs: number[] = [];
  for (const section of module.s) {
    for (let k = 1; k <= section.sh; k++) {
      shelfZs.push(Math.round(ct + (H - ct * 2) * k / (section.sh + 1)));
    }
  }
  for (const part of parts) {
    if (part.kind === 'hardware') continue;
    const { width: w, height: h } = part;
    const frontFour = (): EdgeSpec[] => (['top', 'bottom', 'left', 'right'] as const).map(side => ({
      side,
      lengthMm: side === 'top' || side === 'bottom' ? w : h,
      thickness: 2 as const,
    }));
    if (part.id.startsWith('door-') || part.id.startsWith('drawer-') && !part.id.startsWith('drawer-box') || part.id === 'slide') {
      part.edges = frontFour();
      const cups: DrillHole[] = [
        { x: 22, y: 100, d: 35, kind: 'cup' },
        { x: 22, y: h - 100, d: 35, kind: 'cup' },
      ];
      if (h > 1200) cups.push({ x: 22, y: Math.round(h / 2), d: 35, kind: 'cup' });
      const handle: DrillHole[] = part.id.startsWith('drawer-')
        ? [{ x: Math.round(w / 2) - 80, y: Math.round(h / 2), d: 5, kind: 'handle' }, { x: Math.round(w / 2) + 80, y: Math.round(h / 2), d: 5, kind: 'handle' }]
        : [{ x: w - 25, y: Math.round(h / 2) - 80, d: 5, kind: 'handle' }, { x: w - 25, y: Math.round(h / 2) + 80, d: 5, kind: 'handle' }];
      part.holes = [...cups, ...handle];
    } else if (part.id === 'side') {
      part.edges = [{ side: 'left', lengthMm: h, thickness: 0.4 }];
      const holes: DrillHole[] = [
        { x: Math.round(D / 2), y: 8, d: 7, kind: 'confirmat' },
        { x: Math.round(D / 2), y: H - 8, d: 7, kind: 'confirmat' },
        ...shelfZs.map(z => ({ x: Math.round(D / 2), y: z, d: 7, kind: 'confirmat' as const })),
      ];
      for (let y = 100; y <= H - 100; y += 32) holes.push({ x: 37, y, d: 5, kind: 'system' });
      part.holes = holes;
    } else if (part.id === 'top' || part.id.startsWith('shelf-') || part.id === 'rail' || part.id.startsWith('support-')) {
      part.edges = [{ side: 'bottom', lengthMm: w, thickness: 0.4 }];
      part.holes = [
        { x: 8, y: Math.round(h / 2), d: 5, kind: 'pilot' },
        { x: w - 8, y: Math.round(h / 2), d: 5, kind: 'pilot' },
      ];
    } else if (part.id === 'plinth') {
      part.edges = [{ side: 'bottom', lengthMm: w, thickness: 0.4 }];
      part.holes = [
        { x: 8, y: Math.round(h / 2), d: 5, kind: 'pilot' },
        { x: w - 8, y: Math.round(h / 2), d: 5, kind: 'pilot' },
      ];
    } else if (part.id.startsWith('drawer-box')) {
      part.edges = [{ side: 'top', lengthMm: w, thickness: 0.4 }];
      part.holes = [
        { x: 8, y: 8, d: 5, kind: 'pilot' },
        { x: w - 8, y: 8, d: 5, kind: 'pilot' },
        { x: 8, y: h - 8, d: 5, kind: 'pilot' },
        { x: w - 8, y: h - 8, d: 5, kind: 'pilot' },
      ];
    }
    part.edgeMm = part.edges.reduce((sum, edge) => sum + edge.lengthMm, 0);
  }
}

export function edgeSummary(parts: CutPart[]) {
  const thin = parts.reduce((sum, part) => sum + part.edges.filter(edge => edge.thickness === 0.4).reduce((s, edge) => s + edge.lengthMm, 0) * part.qty, 0) / 1000;
  const thick = parts.reduce((sum, part) => sum + part.edges.filter(edge => edge.thickness === 2).reduce((s, edge) => s + edge.lengthMm, 0) * part.qty, 0) / 1000;
  return { thin, thick };
}

export function partLabel(part: CutPart, index: number) {
  return `${String(index + 1).padStart(2, '0')}·${part.id.replace(/[^a-z0-9-]/gi, '').slice(0, 8).toUpperCase()}`;
}

export type CutPlacement = {
  partId: string;
  sheet: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rotated: boolean;
  grain: CutPart['grain'];
};
export type CutPack = { placements: CutPlacement[]; sheets: number; waste: number; oversized: CutPart[] };

type FreeRect = { x: number; y: number; w: number; h: number };
type Orientation = { w: number; h: number; rotated: boolean };

function orientations(part: CutPart): Orientation[] {
  // Текстура листа вдоль длины (X). Деталь с волокном вдоль высоты кладём
  // высотой по X (поворот 90°), с волокном вдоль ширины — как есть.
  if (part.grain === 'height') return [{ w: part.height, h: part.width, rotated: true }];
  if (part.grain === 'width') return [{ w: part.width, h: part.height, rotated: false }];
  return [
    { w: part.width, h: part.height, rotated: false },
    { w: part.height, h: part.width, rotated: true },
  ];
}

export function packPanels(parts: CutPart[], sheetW = 2750, sheetH = 1850, kerf = 4): CutPack {
  const pieces: Array<{ partId: string; grain: CutPart['grain']; options: Orientation[] }> = [];
  const oversized: CutPart[] = [];
  for (const part of parts) {
    if (part.material !== 'ЛДСП 16') continue;
    const options = orientations(part).filter(option => option.w <= sheetW && option.h <= sheetH);
    if (options.length === 0) {
      if (!oversized.some(candidate => candidate.id === part.id)) oversized.push(part);
      continue;
    }
    for (let index = 0; index < part.qty; index++) {
      pieces.push({ partId: part.id, grain: part.grain, options });
    }
  }
  pieces.sort((a, b) => (b.options[0].w * b.options[0].h) - (a.options[0].w * a.options[0].h));

  const sheetsFree: FreeRect[][] = [];
  const placements: CutPlacement[] = [];
  let usedArea = 0;

  for (const piece of pieces) {
    let best: { sheet: number; free: number; option: Orientation; score: number; tie: number } | null = null;
    const consider = (sheet: number) => {
      sheetsFree[sheet].forEach((free, freeIndex) => {
        for (const option of piece.options) {
          const ow = option.w + kerf;
          const oh = option.h + kerf;
          if (ow > free.w || oh > free.h) continue;
          const score = free.w * free.h - ow * oh;
          const tie = Math.min(free.w - ow, free.h - oh);
          if (!best || score < best.score || (score === best.score && tie < best.tie)) {
            best = { sheet, free: freeIndex, option, score, tie };
          }
        }
      });
    };
    for (let sheet = 0; sheet < sheetsFree.length; sheet++) consider(sheet);
    if (!best) {
      sheetsFree.push([{ x: 0, y: 0, w: sheetW, h: sheetH }]);
      consider(sheetsFree.length - 1);
    }
    if (!best) continue;
    const choice = best as { sheet: number; free: number; option: Orientation; score: number; tie: number };
    const free = sheetsFree[choice.sheet][choice.free];
    const ow = choice.option.w + kerf;
    const oh = choice.option.h + kerf;
    placements.push({
      partId: piece.partId,
      sheet: choice.sheet,
      x: free.x,
      y: free.y,
      w: choice.option.w,
      h: choice.option.h,
      rotated: choice.option.rotated,
      grain: piece.grain,
    });
    usedArea += choice.option.w * choice.option.h;

    // Гильотинный сплит: один сквозной рез делит свободный прямоугольник на два
    const rightW = free.w - ow;
    const bottomH = free.h - oh;
    const vertical: FreeRect[] = [
      { x: free.x + ow, y: free.y, w: rightW, h: free.h },
      { x: free.x, y: free.y + oh, w: ow, h: bottomH },
    ];
    const horizontal: FreeRect[] = [
      { x: free.x, y: free.y + oh, w: free.w, h: bottomH },
      { x: free.x + ow, y: free.y, w: rightW, h: oh },
    ];
    const maxArea = (rects: FreeRect[]) => Math.max(...rects.map(rect => rect.w * rect.h));
    const split = maxArea(vertical) >= maxArea(horizontal) ? vertical : horizontal;
    sheetsFree[choice.sheet].splice(choice.free, 1, ...split.filter(rect => rect.w > 0 && rect.h > 0));
  }

  const sheets = sheetsFree.length;
  const waste = sheets ? Math.max(0, 1 - usedArea / (sheets * sheetW * sheetH)) : 0;
  return { placements, sheets, waste, oversized };
}

export function cutSummary(parts: CutPart[]) {
  const panels = parts.filter(part => part.material === 'ЛДСП 16');
  const area = panels.reduce((sum, part) => sum + part.width * part.height * part.qty, 0) / 1e6;
  const edge = parts.reduce((sum, part) => sum + part.edgeMm * part.qty, 0) / 1000;
  return { area, edge };
}