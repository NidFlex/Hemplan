import type { CatalogEntry } from './catalog';

export type CabinetSection = {
  w: number;
  t: 'doors' | 'drawers' | 'shelves' | 'open' | 'hang' | 'mix' | 'corner' | 'appliance' | 'sink';
  sh: number;
  dr: number;
  do: 'none' | 'single' | 'double';
  gl: number;
  appliance?: 'oven' | 'dishwasher' | 'fridge' | 'microwave' | 'washer';
};

export type FurniturePanel = {
  id: string;
  name: string;
  xMm: number;
  yMm: number;
  zMm: number;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  orientation: 'vertical' | 'horizontal';
  qty: number;
  material: string;
  grain: 'height' | 'width' | 'none';
  edges: Array<'top' | 'bottom' | 'left' | 'right'>;
  location: string;
};

export type FurnitureReinforcement = {
  rails: boolean;
  cornerBraces: boolean;
  shelfSupport: boolean;
};

export type CabinetPart = {
  x: number;
  y: number;
  w: number;
  d: number;
  z0: number;
  z1: number;
  color: string;
  kind: string;
};

export type CabinetModule = Record<string, unknown> & {
  pre: string;
  name: string;
  W: number;
  D: number;
  H: number;
  e: number;
  p: number;
  sk: number;
  s: CabinetSection[];
  top: number;
  tm: string;
  ov: number;
  back: number;
  mat: string;
  bc: string;
  fc: string;
  sl: number;
  gap: number;
  hd: string;
  board?: string;
  reinforcement?: FurnitureReinforcement;
  customParts?: FurniturePanel[];
  legs?: number;
  apronHeight?: number;
  headboardHeight?: number;
  headboardStyle?: 'flat' | 'winged' | 'segmented' | 'shelves';
  headboardSegments?: number;
  bedStorage?: 'none' | 'lift' | 'drawers' | 'sliding' | 'trundle';
  bedDrawerCount?: number;
  bedSlatCount?: number;
};

type CabinetPreset = Pick<CabinetModule, 'pre' | 'name' | 'W' | 'D' | 'H' | 'e' | 'p' | 's' | 'top' | 'back'> &
  Partial<Pick<CabinetModule, 'sk' | 'sl'>>;

const presets: Record<string, CabinetPreset> = {
  base: { pre: 'base', name: 'Нижний шкаф', W: 0.6, D: 0.58, H: 0.72, e: 0.1, p: 0.1, s: [{ w: 1, t: 'doors', sh: 1, dr: 0, do: 'double', gl: 0 }], top: 1, back: 1 },
  drawers: { pre: 'drawers', name: 'Тумба с ящиками', W: 0.8, D: 0.58, H: 0.72, e: 0.1, p: 0.1, s: [{ w: 1, t: 'drawers', sh: 0, dr: 3, do: 'none', gl: 0 }], top: 1, back: 1 },
  wall: { pre: 'wall', name: 'Верхний шкаф', W: 0.8, D: 0.34, H: 0.72, e: 1.45, p: 0, s: [{ w: 1, t: 'doors', sh: 2, dr: 0, do: 'double', gl: 0 }], top: 0, back: 1 },
  tall: { pre: 'tall', name: 'Пенал', W: 0.6, D: 0.6, H: 2.2, e: 0, p: 0.08, s: [{ w: 1, t: 'mix', sh: 3, dr: 2, do: 'double', gl: 0 }], top: 0, back: 1 },
  open: { pre: 'open', name: 'Открытые полки', W: 0.45, D: 0.32, H: 0.9, e: 1.4, p: 0, s: [{ w: 1, t: 'open', sh: 2, dr: 0, do: 'none', gl: 0 }], top: 0, back: 1 },
  corner: { pre: 'corner', name: 'Угловой модуль', W: 0.9, D: 0.9, H: 0.72, e: 0.1, p: 0.1, s: [{ w: 1, t: 'corner', sh: 1, dr: 0, do: 'single', gl: 0 }], top: 1, back: 0 },
  slide: { pre: 'slide', name: 'Шкаф-купе', W: 2.4, D: 0.62, H: 2.4, e: 0, p: 0.06, s: [{ w: 1, t: 'hang', sh: 1, dr: 0, do: 'none', gl: 0 }, { w: 1, t: 'shelves', sh: 5, dr: 0, do: 'none', gl: 0 }, { w: 1, t: 'hang', sh: 1, dr: 0, do: 'none', gl: 0 }], top: 0, back: 1, sl: 1 },
  sink: { pre: 'sink', name: 'Под мойку', W: 0.8, D: 0.58, H: 0.72, e: 0.1, p: 0.1, s: [{ w: 1, t: 'open', sh: 0, dr: 0, do: 'double', gl: 0 }], top: 1, back: 0 },
  island: { pre: 'island', name: 'Остров / бар', W: 1.8, D: 0.9, H: 0.9, e: 0, p: 0.1, s: [{ w: 1, t: 'drawers', sh: 0, dr: 2, do: 'none', gl: 0 }, { w: 1, t: 'open', sh: 1, dr: 0, do: 'none', gl: 0 }], top: 1, back: 1 },
  tv: { pre: 'tv', name: 'ТВ-тумба', W: 1.8, D: 0.42, H: 0.45, e: 0.15, p: 0, s: [{ w: 1, t: 'open', sh: 0, dr: 0, do: 'none', gl: 0 }, { w: 1, t: 'drawers', sh: 0, dr: 2, do: 'none', gl: 0 }, { w: 1, t: 'open', sh: 0, dr: 0, do: 'none', gl: 0 }], top: 1, back: 0 },
  angle: { pre: 'angle', name: 'Скошенный модуль', W: 0.9, D: 0.6, H: 0.72, e: 0.1, p: 0.1, s: [{ w: 1, t: 'shelves', sh: 2, dr: 0, do: 'single', gl: 0 }], top: 1, back: 1, sk: 0.3 },
  kitchen: {
    pre: 'kitchen', name: 'Кухонная линия', W: 3, D: 0.6, H: 0.72, e: 0.1, p: 0.1,
    s: [
      { w: 1, t: 'sink', sh: 0, dr: 0, do: 'double', gl: 0 },
      { w: 1, t: 'appliance', sh: 0, dr: 0, do: 'none', gl: 0, appliance: 'dishwasher' },
      { w: 1, t: 'drawers', sh: 0, dr: 3, do: 'none', gl: 0 },
      { w: 1, t: 'appliance', sh: 0, dr: 0, do: 'none', gl: 0, appliance: 'oven' },
      { w: 1, t: 'doors', sh: 1, dr: 0, do: 'single', gl: 0 },
    ],
    top: 1, back: 0,
  },
  table: { pre: 'table', name: 'Стол с царгами', W: 1.4, D: 0.7, H: 0.72, e: 0, p: 0, s: [], top: 1, back: 0 },
  shelf: { pre: 'shelf', name: 'Стеллаж', W: 1.2, D: 0.35, H: 1.8, e: 0, p: 0, s: [{ w: 1, t: 'open', sh: 4, dr: 0, do: 'none', gl: 0 }], top: 0, back: 1 },
  bed: { pre: 'bed', name: 'Кровать с основанием', W: 1.6, D: 2, H: 0.38, e: 0, p: 0, s: [], top: 0, back: 0 },
};

const materials: Record<string, { body: string; front: string }> = {
  white: { body: '#E8E6E0', front: '#F2F0EA' },
  graphite: { body: '#2E3542', front: '#3A4352' },
  oak: { body: '#B98A52', front: '#C79A62' },
  walnut: { body: '#6E4A2E', front: '#7E5836' },
  sage: { body: '#7E8F76', front: '#8CA083' },
  navy: { body: '#2A3A5C', front: '#33456B' },
  terra: { body: '#A65A42', front: '#B96A4F' },
  concrete: { body: '#8E949C', front: '#9AA1A9' },
  cream: { body: '#DCD2BC', front: '#E7DFCB' },
  black: { body: '#1B1F27', front: '#242A34' },
};

const topThickness: Record<string, number> = { stone: 0.04, wood: 0.04, steel: 0.02, dark: 0.04, none: 0 };

export const cabinetPresetNames: Record<string, string> = Object.fromEntries(
  Object.entries(presets).map(([id, preset]) => [id, preset.name]),
);

export const cabinetMaterialNames: Record<string, string> = {
  white: 'Белый матовый', graphite: 'Графит', oak: 'Дуб', walnut: 'Орех',
  sage: 'Шалфей', navy: 'Тёмно-синий', terra: 'Терракота', concrete: 'Бетон',
  cream: 'Крем', black: 'Чёрный глянец',
};

export const cabinetTopNames: Record<string, string> = {
  stone: 'Камень', wood: 'Дерево', steel: 'Нержавейка', dark: 'Тёмный камень', none: 'Без столешницы',
};

export const cabinetBoardNames: Record<string, string> = {
  ldsp16: 'ЛДСП 16 мм',
  ldsp18: 'ЛДСП 18 мм',
  mdf18: 'МДФ 18 мм',
  plywood18: 'Фанера 18 мм',
  hdf4: 'ХДФ 4 мм',
  counter38: 'Столешница 38 мм',
};

export const cabinetBoardThickness: Record<string, number> = {
  ldsp16: 16,
  ldsp18: 18,
  mdf18: 18,
  plywood18: 18,
  hdf4: 4,
  counter38: 38,
};

export const furnitureApplianceNames: Record<NonNullable<CabinetSection['appliance']>, string> = {
  oven: 'Духовой шкаф',
  dishwasher: 'Посудомоечная машина',
  fridge: 'Холодильник',
  microwave: 'Микроволновая печь',
  washer: 'Стиральная машина',
};

export const furnitureHeadboardNames: Record<NonNullable<CabinetModule['headboardStyle']>, string> = {
  flat: 'Прямая панель',
  winged: 'С боковыми крыльями',
  segmented: 'Сегментированная',
  shelves: 'С боковыми полками',
};

export const furnitureBedStorageNames: Record<NonNullable<CabinetModule['bedStorage']>, string> = {
  none: 'Без хранения',
  lift: 'Подъёмное основание',
  drawers: 'Выдвижные ящики',
  sliding: 'Выдвижные панели',
  trundle: 'Выкатное спальное место',
};

export const cabinetSectionTypes: Record<CabinetSection['t'], string> = {
  doors: 'С дверями', drawers: 'Ящики', shelves: 'Полки', open: 'Открытая',
  hang: 'Штанга', mix: 'Полки + ящики', corner: 'Угловая',
  appliance: 'Встроенная техника', sink: 'Модуль под мойку',
};

export const cabinetDoorTypes: Record<CabinetSection['do'], string> = {
  none: 'Нет', single: 'Одна', double: 'Две',
};

export function createCabinetModule(presetId = 'base'): CabinetModule {
  const preset = presets[presetId] ?? presets.base;
  const material = materials.white;
  return {
    ...JSON.parse(JSON.stringify(preset)) as CabinetPreset,
    tm: 'stone',
    ov: 0.02,
    mat: 'white',
    bc: material.body,
    fc: material.front,
    gap: 0.004,
    hd: 'bar',
    board: 'ldsp16',
    reinforcement: { rails: true, cornerBraces: true, shelfSupport: true },
    customParts: [],
    legs: 4,
    apronHeight: 0.12,
    headboardHeight: 0.9,
    headboardStyle: 'flat',
    headboardSegments: 3,
    bedStorage: 'none',
    bedDrawerCount: 2,
    bedSlatCount: 14,
    back: preset.back ?? 1,
    sl: preset.sl ?? 0,
    sk: preset.sk ?? 0,
  };
}

export function cloneCabinetModule(module: CabinetModule): CabinetModule {
  return JSON.parse(JSON.stringify(module)) as CabinetModule;
}

export function cabinetTotalHeight(module: CabinetModule): number {
  return module.e + module.p + module.H +
    (module.pre === 'bed' ? module.headboardHeight ?? 0.9 : 0) +
    (module.top ? topThickness[module.tm] ?? 0 : 0);
}

export function cabinetFootprint(module: CabinetModule): Array<{ x: number; y: number }> | null {
  const chamfer = Math.max(0, Math.min(0.6, module.sk || 0));
  if (chamfer <= 0) return null;
  return [
    { x: 0, y: 0 },
    { x: module.W, y: 0 },
    { x: module.W, y: module.D * (1 - chamfer) },
    { x: module.W * (1 - chamfer), y: module.D },
    { x: 0, y: module.D },
  ];
}

export function setCabinetMaterial(module: CabinetModule, materialId: string): CabinetModule {
  const material = materials[materialId];
  if (!material) throw new RangeError(`Unknown cabinet material: ${materialId}`);
  return { ...module, mat: materialId, bc: material.body, fc: material.front };
}

export function cabinetLibraryEntry(module: CabinetModule, id = `cabinet-${crypto.randomUUID()}`): Record<string, unknown> {
  return {
    id,
    name: module.name,
    kind: 'module',
    w: module.W,
    h: module.D,
    col: null,
    z0: module.e,
    ih: cabinetTotalHeight(module),
    watt: 0,
    m: cloneCabinetModule(module),
    poly: null,
  };
}

export function cabinetCatalogEntry(module: CabinetModule): CatalogEntry {
  return {
    id: `cabinet-${crypto.randomUUID()}`,
    category: 'my',
    kind: 'item',
    itemKind: 'module',
    label: module.name,
    width: module.W,
    depth: module.D,
    height: cabinetTotalHeight(module) - module.e,
    elevation: module.e,
    watt: 0,
    module: cloneCabinetModule(module),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validFurniturePanel(value: unknown): value is FurniturePanel {
  if (!isRecord(value)) return false;
  return typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.name === 'string' && value.name.trim().length > 0 &&
    finite(value.xMm) && value.xMm >= -1000 && value.xMm <= 6000 &&
    finite(value.yMm) && value.yMm >= -1000 && value.yMm <= 6000 &&
    finite(value.zMm) && value.zMm >= -1000 && value.zMm <= 6000 &&
    finite(value.widthMm) && value.widthMm > 0 && value.widthMm <= 6000 &&
    finite(value.heightMm) && value.heightMm > 0 && value.heightMm <= 6000 &&
    finite(value.thicknessMm) && value.thicknessMm > 0 && value.thicknessMm <= 100 &&
    (value.orientation === 'vertical' || value.orientation === 'horizontal') &&
    finite(value.qty) && value.qty >= 1 && value.qty <= 500 &&
    typeof value.material === 'string' && value.material in cabinetBoardNames &&
    (value.grain === 'height' || value.grain === 'width' || value.grain === 'none') &&
    Array.isArray(value.edges) && value.edges.every(edge => edge === 'top' || edge === 'bottom' || edge === 'left' || edge === 'right') &&
    typeof value.location === 'string';
}

function validSection(value: unknown): value is CabinetSection {
  if (!isRecord(value)) return false;
  return finite(value.w) && value.w > 0 &&
    (value.t === 'doors' || value.t === 'drawers' || value.t === 'shelves' || value.t === 'open' || value.t === 'hang' || value.t === 'mix' || value.t === 'corner' || value.t === 'appliance' || value.t === 'sink') &&
    finite(value.sh) && finite(value.dr) &&
    (value.do === 'none' || value.do === 'single' || value.do === 'double') &&
    (value.gl === undefined || finite(value.gl)) &&
    (value.appliance === undefined || value.appliance === 'oven' || value.appliance === 'dishwasher' || value.appliance === 'fridge' || value.appliance === 'microwave' || value.appliance === 'washer');
}

export function normalizeCabinetModule(value: unknown): CabinetModule | null {
  if (!isRecord(value) || !finite(value.W) || value.W <= 0 ||
      !finite(value.D) || value.D <= 0 || !finite(value.H) || value.H <= 0 ||
      !finite(value.e) || !finite(value.p) || !Array.isArray(value.s) ||
      !value.s.length && value.pre !== 'table' && value.pre !== 'bed' ||
      value.s.length > 20 || !value.s.every(validSection) ||
      value.customParts !== undefined && (!Array.isArray(value.customParts) || value.customParts.length > 100 || !value.customParts.every(validFurniturePanel))) {
    return null;
  }
  const defaults = createCabinetModule(typeof value.pre === 'string' ? value.pre : 'base');
  const topMaterial = typeof value.tm === 'string' && value.tm in topThickness ? value.tm : defaults.tm;
  const reinforcement = isRecord(value.reinforcement)
    ? {
        rails: value.reinforcement.rails !== false,
        cornerBraces: value.reinforcement.cornerBraces !== false,
        shelfSupport: value.reinforcement.shelfSupport !== false,
      }
    : defaults.reinforcement;
  const headboardStyles = ['flat', 'winged', 'segmented', 'shelves'] as const;
  const bedStorageTypes = ['none', 'lift', 'drawers', 'sliding', 'trundle'] as const;
  const requestedLegs = finite(value.legs) ? value.legs : defaults.legs ?? 4;
  const legs = [2, 4, 6].reduce((closest, candidate) =>
    Math.abs(candidate - requestedLegs) < Math.abs(closest - requestedLegs) ? candidate : closest, 4);
  const validColor = (candidate: unknown, fallback: string) =>
    typeof candidate === 'string' && /^#[0-9a-f]{6}$/i.test(candidate) ? candidate : fallback;
  return {
    ...defaults,
    ...value,
    pre: typeof value.pre === 'string' ? value.pre : defaults.pre,
    name: typeof value.name === 'string' ? value.name : defaults.name,
    W: value.W,
    D: value.D,
    H: value.H,
    e: value.e,
    p: Math.max(0, value.p),
    sk: finite(value.sk) ? Math.max(0, Math.min(0.6, value.sk)) : 0,
    s: value.s.map(section => ({
      ...section,
      w: Math.max(0.01, Math.min(20, section.w)),
      sh: Math.max(0, Math.min(50, Math.floor(section.sh))),
      dr: Math.max(0, Math.min(50, Math.floor(section.dr))),
      gl: finite(section.gl) ? section.gl : 0,
    })),
    top: value.top === 1 || value.top === true ? 1 : 0,
    tm: topMaterial,
    ov: finite(value.ov) ? value.ov : defaults.ov,
    back: value.back === 1 || value.back === true ? 1 : 0,
    mat: typeof value.mat === 'string' ? value.mat : defaults.mat,
    bc: validColor(value.bc, defaults.bc),
    fc: validColor(value.fc, defaults.fc),
    sl: value.sl === 1 || value.sl === true ? 1 : 0,
    gap: finite(value.gap) ? Math.max(0, value.gap) : defaults.gap,
    hd: typeof value.hd === 'string' ? value.hd : defaults.hd,
    board: typeof value.board === 'string' && value.board in cabinetBoardNames ? value.board : defaults.board,
    reinforcement,
    customParts: Array.isArray(value.customParts) ? value.customParts.map(part => ({ ...part, edges: [...part.edges] })) : [],
    legs,
    apronHeight: finite(value.apronHeight) ? Math.max(0.04, Math.min(0.4, value.apronHeight)) : defaults.apronHeight,
    headboardHeight: finite(value.headboardHeight) ? Math.max(0.2, Math.min(2, value.headboardHeight)) : defaults.headboardHeight,
    headboardStyle: headboardStyles.includes(value.headboardStyle as typeof headboardStyles[number]) ? value.headboardStyle as CabinetModule['headboardStyle'] : defaults.headboardStyle,
    headboardSegments: finite(value.headboardSegments) ? Math.max(1, Math.min(8, Math.floor(value.headboardSegments))) : defaults.headboardSegments,
    bedStorage: bedStorageTypes.includes(value.bedStorage as typeof bedStorageTypes[number]) ? value.bedStorage as CabinetModule['bedStorage'] : defaults.bedStorage,
    bedDrawerCount: finite(value.bedDrawerCount) ? Math.max(1, Math.min(6, Math.floor(value.bedDrawerCount))) : defaults.bedDrawerCount,
    bedSlatCount: finite(value.bedSlatCount) ? Math.max(4, Math.min(30, Math.floor(value.bedSlatCount))) : defaults.bedSlatCount,
  };
}

function mixCabinetColor(first: string, second: string, factor: number): string {
  const firstHex = Number.parseInt(first.slice(1), 16);
  const secondHex = Number.parseInt(second.slice(1), 16);
  const channels = [16, 8, 0].map(shift => {
    const start = (firstHex >> shift) & 255;
    const end = (secondHex >> shift) & 255;
    return Math.max(0, Math.min(255, Math.round(start + (end - start) * factor))).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

function customPanelParts(module: CabinetModule): CabinetPart[] {
  return (module.customParts ?? []).map(panel => {
    const x = panel.xMm / 1000;
    const y = panel.yMm / 1000;
    const z0 = panel.zMm / 1000;
    const thickness = panel.thicknessMm / 1000;
    return {
      x,
      y,
      w: panel.widthMm / 1000,
      d: panel.orientation === 'vertical' ? thickness : panel.heightMm / 1000,
      z0,
      z1: z0 + (panel.orientation === 'vertical' ? panel.heightMm : panel.thicknessMm) / 1000,
      color: module.fc,
      kind: 'custom-panel',
    };
  });
}

function buildTableParts(module: CabinetModule): CabinetPart[] {
  const { W, D, H, e, bc, fc } = module;
  const topThickness = module.top ? Math.max(0.025, topThicknessFor(module)) : 0.04;
  const apron = Math.max(0.06, Math.min(module.apronHeight ?? 0.12, H * 0.65));
  const legWidth = Math.min(0.08, W / 8, D / 8);
  const legCount = module.legs ?? 4;
  const parts: CabinetPart[] = [{
    x: -module.ov, y: -module.ov, w: W + module.ov * 2, d: D + module.ov * 2, z0: e + H, z1: e + H + topThickness,
    color: module.tm === 'wood' ? '#B07C46' : fc, kind: 'tabletop',
  }];
  const legXs = legCount === 2 ? [(W - legWidth) / 2] : [0.03, W - legWidth - 0.03];
  const legYs = legCount === 6 ? [0.03, D / 2 - legWidth / 2, D - legWidth - 0.03] : [0.03, D - legWidth - 0.03];
  for (const x of legXs) {
    for (const y of legYs) {
      parts.push({ x, y, w: legWidth, d: legWidth, z0: e, z1: e + H, color: bc, kind: 'table-leg' });
    }
  }
  parts.push(
    { x: legWidth, y: 0.03, w: W - legWidth * 2, d: legWidth, z0: e + H - apron, z1: e + H, color: bc, kind: 'table-apron' },
    { x: legWidth, y: D - legWidth - 0.03, w: W - legWidth * 2, d: legWidth, z0: e + H - apron, z1: e + H, color: bc, kind: 'table-apron' },
    { x: 0.03, y: legWidth, w: legWidth, d: D - legWidth * 2, z0: e + H - apron, z1: e + H, color: bc, kind: 'table-apron' },
    { x: W - legWidth - 0.03, y: legWidth, w: legWidth, d: D - legWidth * 2, z0: e + H - apron, z1: e + H, color: bc, kind: 'table-apron' },
  );
  if (module.reinforcement?.cornerBraces !== false) {
    for (const x of [legWidth, W - legWidth - 0.065]) {
      for (const y of [legWidth, D - legWidth - 0.065]) {
        parts.push(
          { x, y, w: 0.06, d: 0.02, z0: e + H - apron + 0.02, z1: e + H - apron + 0.08, color: '#798391', kind: 'corner-brace' },
          { x, y, w: 0.02, d: 0.06, z0: e + H - apron + 0.02, z1: e + H - apron + 0.08, color: '#798391', kind: 'corner-brace' },
        );
      }
    }
  }
  if (module.reinforcement?.rails !== false) {
    parts.push({
      x: W * 0.48, y: legWidth, w: W * 0.04, d: D - legWidth * 2,
      z0: e + H - apron * 0.7, z1: e + H - apron * 0.7 + 0.06,
      color: mixCabinetColor(bc, '#000000', 0.16), kind: 'table-crossbar',
    });
  }
  return [...parts, ...customPanelParts(module)];
}

function topThicknessFor(module: CabinetModule): number {
  return topThickness[module.tm] ?? 0.04;
}

function buildBedParts(module: CabinetModule): CabinetPart[] {
  const { W, D, H, e, bc, fc } = module;
  const frame = Math.min(0.07, W / 12, D / 16);
  const baseTop = e + H;
  const dark = mixCabinetColor(bc, '#000000', 0.18);
  const parts: CabinetPart[] = [
    { x: 0, y: 0, w: frame, d: D, z0: e, z1: baseTop, color: bc, kind: 'bed-rail' },
    { x: W - frame, y: 0, w: frame, d: D, z0: e, z1: baseTop, color: bc, kind: 'bed-rail' },
    { x: frame, y: 0, w: W - frame * 2, d: frame, z0: e, z1: baseTop, color: bc, kind: 'bed-rail' },
    { x: frame, y: D - frame, w: W - frame * 2, d: frame, z0: e, z1: baseTop, color: bc, kind: 'bed-rail' },
  ];

  if (module.bedStorage === 'lift') {
    parts.push({ x: frame, y: frame, w: W - frame * 2, d: D - frame * 2, z0: baseTop - 0.025, z1: baseTop + 0.02, color: fc, kind: 'bed-lift-platform' });
    parts.push({ x: frame, y: frame, w: 0.025, d: D - frame * 2, z0: e + 0.08, z1: baseTop - 0.03, color: '#667080', kind: 'bed-lift-mechanism' });
  } else {
    const slats = Math.max(4, Math.min(30, module.bedSlatCount ?? 14));
    for (let index = 0; index < slats; index++) {
      const y = frame + (D - frame * 2 - 0.035) * index / Math.max(1, slats - 1);
      parts.push({ x: frame, y, w: W - frame * 2, d: 0.035, z0: baseTop - 0.055, z1: baseTop - 0.035, color: mixCabinetColor(bc, '#ffffff', 0.12), kind: 'bed-slat' });
    }
  }

  if (module.reinforcement?.rails !== false) {
    parts.push(
      { x: W / 2 - 0.025, y: frame, w: 0.05, d: D - frame * 2, z0: e + 0.04, z1: baseTop - 0.03, color: dark, kind: 'bed-center-support' },
      { x: W / 2 - 0.035, y: D * 0.25, w: 0.07, d: 0.07, z0: 0, z1: e + 0.06, color: dark, kind: 'bed-support-leg' },
      { x: W / 2 - 0.035, y: D * 0.75, w: 0.07, d: 0.07, z0: 0, z1: e + 0.06, color: dark, kind: 'bed-support-leg' },
    );
  }

  const headboardHeight = module.headboardHeight ?? 0.9;
  const headboardTop = baseTop + headboardHeight;
  const headboardStyle = module.headboardStyle ?? 'flat';
  if (headboardStyle === 'segmented') {
    const segments = Math.max(1, Math.min(8, module.headboardSegments ?? 3));
    const segmentWidth = W / segments;
    for (let index = 0; index < segments; index++) {
      parts.push({
        x: index * segmentWidth + 0.004, y: 0, w: segmentWidth - 0.008, d: frame,
        z0: baseTop, z1: headboardTop, color: index % 2 ? mixCabinetColor(fc, '#ffffff', 0.08) : fc,
        kind: 'headboard-segment',
      });
    }
  } else {
    parts.push({ x: 0, y: 0, w: W, d: frame, z0: baseTop, z1: headboardTop, color: fc, kind: 'headboard' });
  }
  if (headboardStyle === 'winged') {
    parts.push(
      { x: 0, y: 0, w: frame, d: 0.18, z0: baseTop, z1: headboardTop * 0.98, color: bc, kind: 'headboard-wing' },
      { x: W - frame, y: 0, w: frame, d: 0.18, z0: baseTop, z1: headboardTop * 0.98, color: bc, kind: 'headboard-wing' },
    );
  } else if (headboardStyle === 'shelves') {
    parts.push(
      { x: 0, y: 0.04, w: Math.min(0.24, W / 4), d: 0.2, z0: baseTop + headboardHeight * 0.62, z1: baseTop + headboardHeight * 0.62 + 0.025, color: bc, kind: 'headboard-shelf' },
      { x: W - Math.min(0.24, W / 4), y: 0.04, w: Math.min(0.24, W / 4), d: 0.2, z0: baseTop + headboardHeight * 0.62, z1: baseTop + headboardHeight * 0.62 + 0.025, color: bc, kind: 'headboard-shelf' },
    );
  }

  const drawerCount = Math.max(1, Math.min(6, module.bedDrawerCount ?? 2));
  if (module.bedStorage === 'drawers') {
    for (let index = 0; index < drawerCount; index++) {
      const y = frame + (D - frame * 2) * (index + 0.5) / drawerCount;
      const side = index % 2 === 0 ? -0.025 : W - 0.015;
      parts.push({ x: side, y: y - 0.16, w: 0.015, d: 0.32, z0: e + 0.04, z1: baseTop - 0.04, color: fc, kind: 'bed-drawer-front' });
    }
  } else if (module.bedStorage === 'sliding') {
    parts.push(
      { x: -0.018, y: frame, w: 0.02, d: D - frame * 2, z0: e + 0.04, z1: baseTop - 0.04, color: fc, kind: 'bed-storage-panel' },
      { x: W - 0.002, y: frame, w: 0.02, d: D - frame * 2, z0: e + 0.04, z1: baseTop - 0.04, color: fc, kind: 'bed-storage-panel' },
    );
  } else if (module.bedStorage === 'trundle') {
    parts.push({ x: W * 0.08, y: D * 0.48, w: W * 0.84, d: D * 0.56, z0: Math.max(0, e - 0.16), z1: Math.max(0.05, e - 0.1), color: mixCabinetColor(bc, '#ffffff', 0.1), kind: 'bed-trundle' });
  }
  return [...parts, ...customPanelParts(module)];
}

export function buildCabinetParts(module: CabinetModule): CabinetPart[] {
  if (module.pre === 'table') return buildTableParts(module);
  if (module.pre === 'bed') return buildBedParts(module);
  const parts: CabinetPart[] = [];
  const { W, D, H, e, p, gap, bc, fc } = module;
  const thickness = 0.018;
  const z0 = e + p;
  const z1 = z0 + H;
  const inner = mixCabinetColor(bc, '#ffffff', 0.16);
  if (p > 0) parts.push({
    x: 0.02, y: 0.03, w: W - 0.04, d: D - 0.05, z0: e, z1: e + p,
    color: mixCabinetColor(bc, '#000000', 0.45), kind: 'plinth',
  });
  parts.push(
    { x: 0, y: 0, w: thickness, d: D, z0, z1, color: bc, kind: 'side' },
    { x: W - thickness, y: 0, w: thickness, d: D, z0, z1, color: bc, kind: 'side' },
    { x: thickness, y: 0, w: W - 2 * thickness, d: D, z0: z1 - thickness, z1, color: bc, kind: 'top' },
    { x: thickness, y: 0, w: W - 2 * thickness, d: D, z0, z1: z0 + thickness, color: bc, kind: 'bottom' },
  );
  if (module.back) parts.push({
    x: thickness, y: D - 0.012, w: W - 2 * thickness, d: 0.012, z0, z1,
    color: mixCabinetColor(bc, '#000000', 0.18), kind: 'back',
  });
  if (module.reinforcement?.rails !== false) {
    parts.push(
      { x: thickness, y: 0.025, w: W - thickness * 2, d: 0.07, z0: z1 - thickness - 0.08, z1: z1 - thickness, color: inner, kind: 'reinforcement-rail' },
      { x: thickness, y: D - 0.095, w: W - thickness * 2, d: 0.07, z0: z0 + thickness, z1: z0 + thickness + 0.08, color: inner, kind: 'reinforcement-rail' },
    );
  }
  if (module.reinforcement?.cornerBraces !== false) {
    for (const x of [thickness, W - thickness - 0.08]) {
      for (const y of [0.025, D - 0.095]) {
        parts.push({ x, y, w: 0.08, d: 0.07, z0: z1 - 0.1, z1: z1 - 0.08, color: '#798391', kind: 'corner-brace' });
      }
    }
  }

  const totalWidth = module.s.reduce((sum, section) => sum + section.w, 0) || 1;
  const innerWidth = W - 2 * thickness;
  let sectionX = thickness;
  for (let index = 0; index < module.s.length; index++) {
    const section = module.s[index];
    const sectionWidth = innerWidth * section.w / totalWidth;
    if (index > 0) parts.push({
      x: sectionX - thickness / 2, y: 0.01, w: thickness, d: D - 0.02,
      z0: z0 + thickness, z1: z1 - thickness, color: bc, kind: 'divider',
    });
    const lower = z0 + thickness;
    const upper = z1 - thickness;
    const insideHeight = upper - lower;
    const drawerCount = Math.floor(section.dr);
    const shelfCount = Math.floor(section.sh);
    const drawerHeight = section.t === 'drawers'
      ? insideHeight
      : section.t === 'mix'
        ? Math.min(insideHeight * 0.42, drawerCount * 0.18)
        : 0;
    if (drawerCount > 0 && drawerHeight > 0) {
      const height = drawerHeight / drawerCount;
      for (let drawerIndex = 0; drawerIndex < drawerCount; drawerIndex++) {
        const drawerZ = lower + drawerIndex * height;
        parts.push(
          { x: sectionX + gap, y: 0.008, w: sectionWidth - 2 * gap, d: 0.02, z0: drawerZ + gap, z1: drawerZ + height - gap, color: fc, kind: 'drawer' },
          { x: sectionX + 0.02, y: 0.03, w: sectionWidth - 0.04, d: D - 0.08, z0: drawerZ + 0.01, z1: drawerZ + height - 0.02, color: mixCabinetColor(bc, '#000000', 0.1), kind: 'drawer-box' },
        );
        if (module.hd !== 'none') parts.push({
          x: sectionX + sectionWidth * 0.3, y: -0.008, w: sectionWidth * 0.4, d: 0.012,
          z0: drawerZ + height * 0.5 - 0.008, z1: drawerZ + height * 0.5 + 0.008,
          color: mixCabinetColor(fc, '#ffffff', 0.5), kind: 'handle',
        });
      }
    }

    const shelfBase = lower + drawerHeight;
    if (section.t === 'appliance') {
      const applianceHeight = section.appliance === 'fridge' ? insideHeight * 0.94 : section.appliance === 'microwave' ? insideHeight * 0.38 : insideHeight * 0.82;
      const applianceZ = section.appliance === 'microwave' ? upper - applianceHeight : lower + (insideHeight - applianceHeight) / 2;
      parts.push({
        x: sectionX + gap, y: 0.025, w: sectionWidth - gap * 2, d: D - 0.07,
        z0: applianceZ, z1: applianceZ + applianceHeight,
        color: section.appliance === 'fridge' ? '#B8C0CA' : '#303741',
        kind: 'built-in-appliance',
      });
    }
    if (section.t === 'sink') {
      parts.push({
        x: sectionX + sectionWidth * 0.14, y: D * 0.16, w: sectionWidth * 0.72, d: D * 0.56,
        z0: z1 - 0.12, z1: z1 - 0.04, color: '#737E8A', kind: 'sink-basin',
      });
    }
    if (section.t === 'hang') {
      parts.push({
        x: sectionX + 0.02, y: D * 0.45, w: sectionWidth - 0.04, d: 0.025,
        z0: upper - 0.12, z1: upper - 0.095, color: mixCabinetColor(bc, '#ffffff', 0.35), kind: 'rail',
      });
      if (shelfCount > 0) parts.push({
        x: sectionX + 0.01, y: 0.02, w: sectionWidth - 0.02, d: D - 0.05,
        z0: upper - 0.3, z1: upper - 0.282, color: inner, kind: 'shelf',
      });
    } else if (section.t === 'corner') {
      parts.push({
        x: sectionX + 0.01, y: 0.02, w: sectionWidth - 0.02, d: D - 0.05,
        z0: lower + insideHeight * 0.45, z1: lower + insideHeight * 0.468, color: inner, kind: 'shelf',
      });
    } else if (shelfCount > 0 && section.t !== 'drawers' && section.t !== 'appliance' && section.t !== 'sink') {
      for (let shelfIndex = 1; shelfIndex <= shelfCount; shelfIndex++) {
        const shelfZ = shelfBase + (upper - shelfBase) * shelfIndex / (shelfCount + 1);
        parts.push({
          x: sectionX + 0.01, y: 0.02, w: sectionWidth - 0.02, d: D - 0.05,
          z0: shelfZ, z1: shelfZ + 0.018, color: inner, kind: 'shelf',
        });
        if (module.reinforcement?.shelfSupport !== false && sectionWidth > 0.8) {
          parts.push({
            x: sectionX + sectionWidth / 2 - 0.012, y: 0.025, w: 0.024, d: D - 0.06,
            z0: shelfZ - 0.04, z1: shelfZ, color: mixCabinetColor(bc, '#000000', 0.12), kind: 'shelf-support',
          });
        }
      }
    }

    if (section.do !== 'none' && !module.sl) {
      const doorCount = section.do === 'double' ? 2 : 1;
      const doorWidth = sectionWidth / doorCount;
      for (let doorIndex = 0; doorIndex < doorCount; doorIndex++) {
        parts.push({
          x: sectionX + doorIndex * doorWidth + gap, y: -0.018,
          w: doorWidth - 2 * gap, d: 0.018, z0: lower + gap, z1: upper - gap,
          color: section.gl ? mixCabinetColor(fc, '#7FC8DC', 0.55) : fc, kind: 'door',
        });
        if (module.hd !== 'none') parts.push({
          x: sectionX + doorIndex * doorWidth + (doorIndex === 0 ? doorWidth - 0.05 : 0.02),
          y: -0.03, w: 0.016, d: 0.014, z0: upper - 0.22, z1: upper - 0.06,
          color: mixCabinetColor(fc, '#ffffff', 0.5), kind: 'handle',
        });
      }
    }
    sectionX += sectionWidth;
  }

  if (module.sl) {
    const panelCount = Math.max(2, Math.min(4, Math.round(W / 0.8)));
    const panelWidth = W / panelCount;
    for (let index = 0; index < panelCount; index++) parts.push({
      x: index * panelWidth + gap, y: -0.022 - (index % 2) * 0.02,
      w: panelWidth - 2 * gap, d: 0.018, z0: z0 + 0.01, z1: z1 - 0.01,
      color: index % 2 ? mixCabinetColor(fc, '#ffffff', 0.08) : fc, kind: 'sliding-door',
    });
    parts.push({
      x: 0, y: -0.05, w: W, d: 0.02, z0: z1 - 0.03, z1,
      color: mixCabinetColor(bc, '#000000', 0.3), kind: 'sliding-track',
    });
  }
  const countertopThickness = module.top ? topThickness[module.tm] ?? 0 : 0;
  if (countertopThickness > 0) {
    const countertopColors: Record<string, string> = {
      stone: '#B9BFC8', wood: '#B07C46', steel: '#A8B2BE', dark: '#4A5260',
    };
    parts.push({
      x: -module.ov, y: -module.ov, w: W + 2 * module.ov, d: D + module.ov + 0.01,
      z0: z1, z1: z1 + countertopThickness,
      color: countertopColors[module.tm] ?? '#B9BFC8', kind: 'countertop',
    });
  }
  return [...parts, ...customPanelParts(module)];
}
