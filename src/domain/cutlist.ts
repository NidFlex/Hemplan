import { createCabinetModule, normalizeCabinetModule, type CabinetModule, type FurniturePanel } from './cabinet';
import type { Item } from './types';

export type EdgeSpec = {
  side: 'top' | 'bottom' | 'left' | 'right';
  lengthMm: number;
  thickness: 0.4 | 2;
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
  location: string;
  stockWidth: number;
  stockHeight: number;
};

type Board = { name: string; thickness: number; width: number; height: number };

const boards: Record<string, Board> = {
  ldsp16: { name: 'ЛДСП 16 мм', thickness: 16, width: 2750, height: 1850 },
  ldsp18: { name: 'ЛДСП 18 мм', thickness: 18, width: 2750, height: 1850 },
  mdf18: { name: 'МДФ 18 мм', thickness: 18, width: 2800, height: 2070 },
  plywood18: { name: 'Фанера 18 мм', thickness: 18, width: 2440, height: 1220 },
  hdf4: { name: 'ХДФ 4 мм', thickness: 4, width: 2440, height: 1220 },
  counter38: { name: 'Столешница 38 мм', thickness: 38, width: 4100, height: 800 },
};

const mm = (value: number) => Math.round(value * 1000);
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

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

function panel(
  module: CabinetModule,
  id: string,
  name: string,
  width: number,
  height: number,
  qty: number,
  location: string,
  options: {
    board?: string;
    thickness?: number;
    kind?: CutPart['kind'];
    grain?: CutPart['grain'];
    edges?: FurniturePanel['edges'];
    edgeThickness?: 0.4 | 2;
  } = {},
): CutPart | null {
  if (width <= 0 || height <= 0 || qty <= 0) return null;
  const boardId = options.board ?? module.board ?? 'ldsp16';
  const stock = boards[boardId] ?? boards.ldsp16;
  const edgeThickness = options.edgeThickness ?? 0.4;
  const edges = (options.edges ?? []).map(side => ({
    side,
    lengthMm: side === 'top' || side === 'bottom' ? width : height,
    thickness: edgeThickness,
  }));
  return {
    id,
    name,
    material: stock.name,
    thickness: options.thickness ?? stock.thickness,
    width,
    height,
    qty,
    edgeMm: edges.reduce((sum, edge) => sum + edge.lengthMm, 0),
    kind: options.kind ?? 'panel',
    grain: options.grain ?? 'none',
    edges,
    location,
    stockWidth: stock.width,
    stockHeight: stock.height,
  };
}

function hardware(id: string, name: string, qty: number, location: string): CutPart {
  return {
    id, name, material: 'Фурнитура', thickness: 0, width: 0, height: 0, qty,
    edgeMm: 0, kind: 'hardware', grain: 'none', edges: [], location,
    stockWidth: 0, stockHeight: 0,
  };
}

function panelFromCustom(custom: FurniturePanel): CutPart | null {
  const stock = boards[custom.material];
  if (!stock) return null;
  const edges = custom.edges.map(side => ({
    side,
    lengthMm: side === 'top' || side === 'bottom' ? custom.widthMm : custom.heightMm,
    thickness: 0.4 as const,
  }));
  return {
    id: `custom-${custom.id}`,
    name: custom.name,
    material: stock.name,
    thickness: custom.thicknessMm,
    width: custom.widthMm,
    height: custom.heightMm,
    qty: custom.qty,
    edgeMm: edges.reduce((sum, edge) => sum + edge.lengthMm, 0),
    kind: 'panel',
    grain: custom.grain,
    edges,
    location: custom.location,
    stockWidth: stock.width,
    stockHeight: stock.height,
  };
}

export function buildCutList(module: CabinetModule): CutPart[] {
  const parts: CutPart[] = [];
  const W = mm(module.W);
  const D = mm(module.D);
  const H = mm(module.H);
  const board = boards[module.board ?? 'ldsp16'] ?? boards.ldsp16;
  const thickness = board.thickness;
  const inner = Math.max(20, W - thickness * 2);
  const add = (part: CutPart | null) => { if (part) parts.push(part); };
  const addPanel = (
    id: string, name: string, width: number, height: number, qty: number, location: string,
    options: Parameters<typeof panel>[7] = {},
  ) => add(panel(module, id, name, width, height, qty, location, options));

  if (module.pre === 'table') {
    const legWidth = Math.min(80, Math.round(W / 8), Math.round(D / 8));
    const apron = clamp(mm(module.apronHeight ?? 0.12), 60, Math.round(H * 0.65));
    addPanel('tabletop', 'Столешница', W + mm(module.ov) * 2, D + mm(module.ov) * 2, 1, 'Рабочая поверхность', {
      board: 'counter38', grain: 'width', edges: ['top', 'bottom', 'left', 'right'], edgeThickness: 2,
    });
    addPanel('table-leg', 'Ножка', legWidth, H, module.legs ?? 4, 'От пола до нижней стороны столешницы', {
      grain: 'height',
    });
    addPanel('table-apron-long', 'Царга продольная', W - legWidth * 2, apron, 2, 'Продольные стороны под столешницей', {
      grain: 'width', edges: ['bottom'],
    });
    addPanel('table-apron-short', 'Царга поперечная', D - legWidth * 2, apron, 2, 'Торцевые стороны под столешницей', {
      grain: 'width', edges: ['bottom'],
    });
    if (module.reinforcement?.rails !== false) {
      addPanel('table-crossbar', 'Поперечина усиления', D - legWidth * 2, 60, 1, 'По центру между продольными царгами', {
        kind: 'support',
      });
    }
    if (module.reinforcement?.cornerBraces !== false) {
      parts.push(hardware('table-corner-brace', 'Уголок крепления царги', 8, 'По два на каждый угол столешницы'));
    }
  } else if (module.pre === 'bed') {
    const frame = Math.min(70, Math.round(W / 12), Math.round(D / 16));
    const headboardHeight = mm(module.headboardHeight ?? 0.9);
    addPanel('bed-side-rail', 'Боковая царга кровати', D, H, 2, 'Левая и правая сторона основания', {
      grain: 'width', edges: ['top'],
    });
    addPanel('bed-end-rail', 'Торцевая царга кровати', W - frame * 2, H, 2, 'Изножье и основание изголовья', {
      grain: 'width', edges: ['top'],
    });
    const segments = module.headboardStyle === 'segmented' ? module.headboardSegments ?? 3 : 1;
    addPanel('headboard', module.headboardStyle === 'segmented' ? 'Сегмент изголовья' : 'Панель изголовья', Math.round(W / segments), headboardHeight, segments, 'Над торцевой царгой у головы', {
      grain: 'height', edges: ['top', 'left', 'right'],
    });
    if (module.headboardStyle === 'winged') {
      addPanel('headboard-wing', 'Боковое крыло изголовья', 180, headboardHeight, 2, 'По краям изголовья', {
        grain: 'height', edges: ['top', 'left'],
      });
    }
    if (module.headboardStyle === 'shelves') {
      addPanel('headboard-shelf', 'Полка изголовья', Math.min(240, Math.round(W / 4)), 200, 2, 'Слева и справа от изголовья', {
        grain: 'width', edges: ['bottom'],
      });
    }
    if (module.bedStorage === 'lift') {
      addPanel('bed-lift-platform', 'Секция подъёмного основания', Math.ceil((W - frame * 2) / 2), D - frame * 2, 2, 'Две секции на раме подъёмного механизма', {
        grain: 'height',
      });
      parts.push(hardware('bed-lift-kit', 'Комплект подъёмного механизма', 1, 'Пара газлифтов, петли и крепёж; подобрать по массе матраса'));
    } else {
      addPanel('bed-slat', 'Ламель основания', W - frame * 2, 35, module.bedSlatCount ?? 14, 'Поперёк кровати, с равномерным шагом', {
        grain: 'width',
      });
    }
    if (module.reinforcement?.rails !== false) {
      addPanel('bed-center-support', 'Центральная балка усиления', D - frame * 2, 50, 1, 'Продольно по центру под основанием', {
        grain: 'width', kind: 'support',
      });
      addPanel('bed-support-leg', 'Опора центральной балки', 60, Math.max(60, mm(module.e)), 2, 'Под центральной балкой на 1/4 и 3/4 длины', {
        grain: 'height', kind: 'support',
      });
    }
    if (module.bedStorage === 'drawers') {
      const count = module.bedDrawerCount ?? 2;
      addPanel('bed-drawer-front', 'Фасад выдвижного ящика', 320, Math.max(100, H - 80), count, 'По длинным сторонам основания', {
        grain: 'height', edges: ['top', 'bottom', 'left', 'right'], edgeThickness: 2,
      });
      addPanel('bed-drawer-side', 'Боковина короба ящика', Math.round(D / count * 0.7), Math.max(100, H - 100), count * 2, 'Короба ящиков, продольные стенки', {
        grain: 'width',
      });
      parts.push(hardware('bed-drawer-slide', 'Комплект направляющих ящика', count, 'Подобрать по длине и расчётной нагрузке'));
    } else if (module.bedStorage === 'sliding') {
      addPanel('bed-storage-panel', 'Сдвижная панель хранения', D - frame * 2, Math.max(100, H - 80), 2, 'На длинных сторонах основания', {
        grain: 'height', edges: ['top', 'bottom'],
      });
      parts.push(hardware('bed-sliding-kit', 'Направляющие сдвижных панелей', 2, 'По одной паре на каждую сторону'));
    } else if (module.bedStorage === 'trundle') {
      addPanel('bed-trundle-side', 'Боковина выкатного основания', Math.round(D * 0.55), 100, 2, 'Левая и правая сторона выкатного основания', {
        grain: 'width',
      });
      addPanel('bed-trundle-end', 'Торец выкатного основания', Math.round(W * 0.84), 100, 2, 'Изголовье и изножье выкатного основания', {
        grain: 'width',
      });
      parts.push(hardware('bed-trundle-wheels', 'Мебельные ролики', 4, 'По углам выкатного основания'));
    }
  } else {
    addPanel('side', 'Боковина', D, H, 2, 'Левая и правая стороны корпуса', {
      grain: 'height', edges: ['left'],
    });
    addPanel('top-bottom', 'Крыша / дно', inner, D, 2, 'Верхняя и нижняя панели между боковинами', {
      grain: 'width', edges: ['bottom'],
    });
    const dividerCount = Math.max(0, module.s.length - 1);
    if (dividerCount) {
      addPanel('divider', 'Вертикальная перегородка', D, H - thickness * 2, dividerCount, 'Между соседними секциями корпуса', {
        grain: 'height',
      });
    }
    if (module.p > 0) {
      addPanel('plinth', 'Цокольная планка', W - 40, Math.max(40, mm(module.p) - 20), 2, 'Передняя и задняя стороны цоколя', {
        grain: 'width', edges: ['bottom'],
      });
    }
    if (module.back) {
      const backWidth = W - 20;
      const backHeight = H - 20;
      const stock = boards.hdf4;
      let columns = Math.max(1, Math.ceil(backWidth / stock.width));
      let rows = Math.max(1, Math.ceil(backHeight / stock.width));
      while (Math.min(backWidth / columns, backHeight / rows) > stock.height) {
        if (backWidth / columns >= backHeight / rows) columns += 1;
        else rows += 1;
      }
      const segmentWidth = Math.ceil(backWidth / columns);
      const segmentHeight = Math.ceil(backHeight / rows);
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          addPanel(
            rows * columns === 1 ? 'back' : `back-${row + 1}-${column + 1}`,
            rows * columns === 1 ? 'Задняя стенка' : `Сегмент задней стенки ${row + 1}.${column + 1}`,
            segmentWidth,
            segmentHeight,
            1,
            rows * columns === 1 ? 'Задняя плоскость корпуса' : `Задняя плоскость корпуса; стык сегментов ряд ${row + 1}`,
            { board: 'hdf4', kind: 'back' },
          );
        }
      }
    }
    if (module.reinforcement?.rails !== false) {
      addPanel('rail-top', 'Верхняя царга усиления', inner, 80, 1, 'Под крышей, вдоль задней стороны', {
        kind: 'rail', grain: 'width',
      });
      addPanel('rail-bottom', 'Нижняя царга усиления', inner, 80, 1, 'Над дном, вдоль задней стороны', {
        kind: 'rail', grain: 'width',
      });
    }
    if (module.reinforcement?.cornerBraces !== false) {
      parts.push(hardware('corner-brace', 'Уголок усиления корпуса', 4, 'Внутри корпуса, по верхним углам'));
    }

    const total = module.s.reduce((sum, section) => sum + section.w, 0) || 1;
    module.s.forEach((section, index) => {
      const sectionWidth = Math.round(inner * section.w / total);
      const shelfWidth = sectionWidth - 20;
      if (section.t === 'appliance') {
        parts.push(hardware(
          `appliance-bay-${index}`,
          `Ниша: ${section.appliance ?? 'встроенная техника'}`,
          1,
          `Секция ${index + 1}; проём ориентировочно ${sectionWidth}×${H} мм, сверить паспорт техники`,
        ));
      }
      if (section.t === 'sink') {
        parts.push(hardware(`sink-${index}`, 'Мойка и комплект подключения', 1, `Секция ${index + 1}; вырез столешницы выполнять по шаблону мойки`));
      }
      if (section.sh > 0 && section.t !== 'appliance' && section.t !== 'sink') {
        addPanel(`shelf-${index}`, `Полка секции ${index + 1}`, shelfWidth, D - 40, section.sh, `Секция ${index + 1}; съёмные полки`, {
          grain: 'width', edges: ['bottom'],
        });
        if (module.reinforcement?.shelfSupport !== false && shelfWidth > 800) {
          addPanel(`shelf-support-${index}`, `Опора широкой полки ${index + 1}`, shelfWidth - 40, 60, section.sh, `Под каждой полкой секции ${index + 1}, по центру пролёта`, {
            kind: 'support', grain: 'width',
          });
        }
      }
      if (section.dr > 0) {
        const drawerCount = Math.floor(section.dr);
        const drawerHeight = Math.max(60, Math.round((H - thickness * 2) * (section.t === 'drawers' ? 1 : 0.42) / drawerCount) - 8);
        addPanel(`drawer-front-${index}`, `Фасад ящика секции ${index + 1}`, sectionWidth - 8, drawerHeight, drawerCount, `Секция ${index + 1}; лицевые панели ящиков`, {
          grain: 'height', edges: ['top', 'bottom', 'left', 'right'], edgeThickness: 2,
        });
        addPanel(`drawer-side-${index}`, `Боковина короба ящика ${index + 1}`, D - 80, drawerHeight - 20, drawerCount * 2, `Секция ${index + 1}; короба ящиков`, {
          grain: 'height',
        });
        addPanel(`drawer-bottom-${index}`, `Дно короба ящика ${index + 1}`, sectionWidth - 80, D - 100, drawerCount, `Секция ${index + 1}; дно каждого короба`, {
          board: 'hdf4', kind: 'back',
        });
        parts.push(hardware(`drawer-slides-${index}`, 'Комплект направляющих ящика', drawerCount, `Секция ${index + 1}; длину подобрать по глубине корпуса`));
      }
      if (section.do !== 'none' && !module.sl && section.t !== 'appliance') {
        const leaves = section.do === 'double' ? 2 : 1;
        const leafWidth = Math.round(sectionWidth / leaves) - 8;
        addPanel(`door-${index}`, `Фасад двери секции ${index + 1}`, leafWidth, H - 8, leaves, `Секция ${index + 1}; навесные фасады`, {
          grain: 'height', edges: ['top', 'bottom', 'left', 'right'], edgeThickness: 2,
        });
        parts.push(hardware(`hinge-${index}`, 'Петля мебельная с доводчиком', leaves * (H > 1500 ? 3 : 2), `Секция ${index + 1}; количество уточнить по высоте и массе фасада`));
      }
    });
    if (module.sl) {
      const leaves = clamp(Math.round(module.W / 0.8), 2, 4);
      addPanel('sliding-door', 'Полотно двери-купе', Math.round(W / leaves) - 8, H - 20, leaves, 'Передняя плоскость шкафа-купе', {
        grain: 'height', edges: ['top', 'bottom', 'left', 'right'], edgeThickness: 2,
      });
      parts.push(hardware('sliding-track', 'Комплект верхней и нижней направляющей', 1, 'По ширине проёма; подобрать ролики под массу фасадов'));
    }
    if (module.top && module.tm !== 'none') {
      addPanel('counter', 'Столешница', W + mm(module.ov) * 2, D + mm(module.ov), 1, 'Сверху корпуса; вырезы мойки/техники не включены', {
        board: 'counter38', grain: 'width', edges: ['top', 'bottom', 'left', 'right'], edgeThickness: 2,
      });
    }
  }

  for (const custom of module.customParts ?? []) add(panelFromCustom(custom));

  const panelCount = parts.filter(part => part.kind !== 'hardware').reduce((sum, part) => sum + part.qty, 0);
  if (panelCount > 0) parts.push(hardware('assembly-fasteners', 'Крепёж сборки', panelCount * 4, 'Количество ориентировочное; подобрать по материалу и узлам сборки'));
  return parts;
}

export function edgeSummary(parts: CutPart[]) {
  const thin = parts.reduce((sum, part) => sum + part.edges.filter(edge => edge.thickness === 0.4).reduce((s, edge) => s + edge.lengthMm, 0) * part.qty, 0) / 1000;
  const thick = parts.reduce((sum, part) => sum + part.edges.filter(edge => edge.thickness === 2).reduce((s, edge) => s + edge.lengthMm, 0) * part.qty, 0) / 1000;
  return { thin, thick };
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
  material: string;
};

export type CutSheet = { index: number; material: string; thickness: number; width: number; height: number };
export type CutPack = { placements: CutPlacement[]; sheets: number; waste: number; oversized: CutPart[]; sheetSpecs: CutSheet[] };

type FreeRect = { x: number; y: number; w: number; h: number };
type Orientation = { w: number; h: number; rotated: boolean };
type PackPiece = { partId: string; material: string; grain: CutPart['grain']; options: Orientation[] };

function orientations(part: CutPart): Orientation[] {
  if (part.grain === 'height') return [{ w: part.height, h: part.width, rotated: true }];
  if (part.grain === 'width') return [{ w: part.width, h: part.height, rotated: false }];
  return [
    { w: part.width, h: part.height, rotated: false },
    { w: part.height, h: part.width, rotated: true },
  ];
}

function packGroup(pieces: PackPiece[], width: number, height: number, kerf: number, sheetOffset: number) {
  pieces.sort((a, b) => b.options[0].w * b.options[0].h - a.options[0].w * a.options[0].h);
  const freeRects: FreeRect[][] = [];
  const placements: CutPlacement[] = [];
  let usedArea = 0;
  for (const piece of pieces) {
    let best: { sheet: number; free: number; option: Orientation; score: number; tie: number } | null = null;
    const consider = (sheet: number) => {
      freeRects[sheet].forEach((free, freeIndex) => {
        for (const option of piece.options) {
          const w = option.w + kerf;
          const h = option.h + kerf;
          if (w > free.w || h > free.h) continue;
          const score = free.w * free.h - w * h;
          const tie = Math.min(free.w - w, free.h - h);
          if (!best || score < best.score || (score === best.score && tie < best.tie)) {
            best = { sheet, free: freeIndex, option, score, tie };
          }
        }
      });
    };
    for (let sheet = 0; sheet < freeRects.length; sheet++) consider(sheet);
    if (!best) {
      freeRects.push([{ x: 0, y: 0, w: width, h: height }]);
      consider(freeRects.length - 1);
    }
    if (!best) continue;
    const choice = best as { sheet: number; free: number; option: Orientation; score: number; tie: number };
    const free = freeRects[choice.sheet][choice.free];
    const usedW = choice.option.w + kerf;
    const usedH = choice.option.h + kerf;
    placements.push({
      partId: piece.partId,
      sheet: sheetOffset + choice.sheet,
      x: free.x,
      y: free.y,
      w: choice.option.w,
      h: choice.option.h,
      rotated: choice.option.rotated,
      grain: piece.grain,
      material: piece.material,
    });
    usedArea += choice.option.w * choice.option.h;
    const rightW = free.w - usedW;
    const bottomH = free.h - usedH;
    const vertical: FreeRect[] = [
      { x: free.x + usedW, y: free.y, w: rightW, h: free.h },
      { x: free.x, y: free.y + usedH, w: usedW, h: bottomH },
    ];
    const horizontal: FreeRect[] = [
      { x: free.x, y: free.y + usedH, w: free.w, h: bottomH },
      { x: free.x + usedW, y: free.y, w: rightW, h: usedH },
    ];
    const maxArea = (rects: FreeRect[]) => Math.max(...rects.map(rect => rect.w * rect.h));
    const split = maxArea(vertical) >= maxArea(horizontal) ? vertical : horizontal;
    freeRects[choice.sheet].splice(choice.free, 1, ...split.filter(rect => rect.w > 0 && rect.h > 0));
  }
  const usedSheets = freeRects.length;
  return { placements, usedSheets, usedArea };
}

export function packPanels(parts: CutPart[], defaultW = 2750, defaultH = 1850, kerf = 4): CutPack {
  const groups = new Map<string, { material: string; thickness: number; width: number; height: number; pieces: PackPiece[] }>();
  const oversized: CutPart[] = [];
  for (const part of parts) {
    if (part.kind === 'hardware' || part.width <= 0 || part.height <= 0) continue;
    const width = part.stockWidth || defaultW;
    const height = part.stockHeight || defaultH;
    const options = orientations(part).filter(option => option.w <= width && option.h <= height);
    if (!options.length) {
      if (!oversized.some(candidate => candidate.id === part.id)) oversized.push(part);
      continue;
    }
    const key = `${part.material}:${part.thickness}:${width}:${height}`;
    let group = groups.get(key);
    if (!group) {
      group = { material: part.material, thickness: part.thickness, width, height, pieces: [] };
      groups.set(key, group);
    }
    for (let index = 0; index < part.qty; index++) {
      group.pieces.push({ partId: part.id, material: part.material, grain: part.grain, options });
    }
  }

  const placements: CutPlacement[] = [];
  const sheetSpecs: CutSheet[] = [];
  let totalArea = 0;
  let usedArea = 0;
  for (const group of groups.values()) {
    const result = packGroup(group.pieces, group.width, group.height, kerf, sheetSpecs.length);
    placements.push(...result.placements);
    usedArea += result.usedArea;
    for (let index = 0; index < result.usedSheets; index++) {
      sheetSpecs.push({
        index: sheetSpecs.length,
        material: group.material,
        thickness: group.thickness,
        width: group.width,
        height: group.height,
      });
      totalArea += group.width * group.height;
    }
  }
  const sheets = sheetSpecs.length;
  const waste = totalArea ? Math.max(0, 1 - usedArea / totalArea) : 0;
  return { placements, sheets, waste, oversized, sheetSpecs };
}

export function cutSummary(parts: CutPart[]) {
  const panels = parts.filter(part => part.kind !== 'hardware');
  const area = panels.reduce((sum, part) => sum + part.width * part.height * part.qty, 0) / 1e6;
  const edge = parts.reduce((sum, part) => sum + part.edgeMm * part.qty, 0) / 1000;
  return { area, edge };
}
