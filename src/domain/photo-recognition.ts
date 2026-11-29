import type { CatalogCategory, CatalogEntry } from './catalog';

export type PhotoGroup = 'furn' | 'tech' | 'bath' | 'deco';
export type PhotoProfile = {
  label: string;
  category: CatalogCategory;
  height: number;
  depth: number;
  elevation: number;
  watt: number;
};

const profileData = {
  tvset: ['Телевизор', 'technology', 1.4, 0.08, 0.7, 150],
  screen: ['Экран', 'technology', 1.95, 0.05, 0.65, 120],
  fridge: ['Холодильник', 'kitchen', 1.9, 0.65, 0, 150],
  washer: ['Стиральная машина', 'bathroom', 0.85, 0.6, 0, 2000],
  dryer: ['Сушильная машина', 'bathroom', 0.85, 0.6, 0, 2500],
  dw: ['Посудомойка', 'kitchen', 0.86, 0.6, 0.1, 1800],
  oven: ['Духовка', 'kitchen', 1.2, 0.6, 0.6, 3000],
  mw: ['СВЧ', 'kitchen', 1.5, 0.35, 1.15, 1200],
  cooktop: ['Варочная', 'kitchen', 0.95, 0.52, 0.9, 3500],
  hood: ['Вытяжка', 'kitchen', 2.05, 0.5, 1.5, 200],
  coffee: ['Кофемашина', 'kitchen', 1.27, 0.4, 0.92, 1300],
  ac: ['Кондиционер', 'technology', 2.35, 0.22, 2.1, 900],
  robot: ['Робот-пылесос', 'technology', 0.1, 0.35, 0, 60],
  alice: ['Колонка', 'technology', 0.22, 0.15, 0, 20],
  soundbar: ['Саундбар', 'technology', 0.72, 0.1, 0.62, 120],
  router: ['Роутер', 'technology', 1.2, 0.2, 0.95, 15],
  ust: ['Проектор', 'technology', 0.66, 0.3, 0.5, 300],
  commode: ['Комод', 'furniture', 0.9, 0.45, 0, 0],
  wardrobe: ['Шкаф', 'furniture', 2.3, 0.6, 0, 0],
  cab: ['Пенал', 'furniture', 2.1, 0.6, 0, 0],
  night: ['Тумба', 'furniture', 0.5, 0.4, 0, 0],
  shelf: ['Полка', 'furniture', 1.7, 0.28, 1.4, 0],
  desk: ['Стол', 'furniture', 0.75, 0.7, 0, 0],
  chair: ['Кресло', 'furniture', 0.95, 0.55, 0, 0],
  stool: ['Стул', 'furniture', 0.75, 0.4, 0, 0],
  sofa: ['Диван', 'furniture', 0.85, 0.9, 0, 0],
  bed: ['Кровать', 'furniture', 0.55, 2.1, 0, 0],
  mattress: ['Матрас', 'furniture', 0.57, 2, 0.35, 0],
  console: ['Тумба ТВ', 'furniture', 0.5, 0.4, 0, 0],
  rug: ['Ковёр', 'furniture', 0.02, 2, 0, 0],
  plant: ['Растение', 'furniture', 1.2, 0.4, 0, 0],
  lamp: ['Торшер', 'furniture', 1.6, 0.3, 0, 60],
  tub: ['Ванна', 'bathroom', 0.6, 0.75, 0, 0],
  shower: ['Душевая', 'bathroom', 2.1, 0.9, 0, 0],
  wc: ['Унитаз', 'bathroom', 0.8, 0.65, 0, 0],
  bidet: ['Биде', 'bathroom', 0.4, 0.6, 0, 0],
  basin: ['Раковина', 'bathroom', 0.95, 0.5, 0.82, 0],
  sink: ['Мойка', 'kitchen', 1, 0.5, 0.86, 0],
  boiler: ['Бойлер', 'bathroom', 1.5, 0.45, 0.3, 2000],
  towel: ['Полотенцесушитель', 'bathroom', 1.8, 0.12, 0.9, 0],
} as const satisfies Record<string, readonly [string, CatalogCategory, number, number, number, number]>;

export type PhotoObjectKind = keyof typeof profileData;
export type PhotoFilter = 'auto' | PhotoGroup;

export type PhotoFeatures = {
  ar: number;
  fill: number;
  corner: number;
  lum: number;
  sat: number;
  green: number;
  blue: number;
  warm: number;
  hb: number;
  vb: number;
  ring: number;
  edge: number;
  pal: Array<{ n: number; c: string }>;
  bw: number;
  bh: number;
  bounds: { x: number; y: number; width: number; height: number };
  horizontalPeaks: number[];
  verticalPeaks: number[];
  ringRadius: number;
};

type Range = readonly [number, number];
type PhotoSignature = {
  ar: Range;
  fill?: Range;
  lum?: Range;
  sat?: Range;
  corner?: Range;
  ring?: Range;
  hb?: Range;
  vb?: Range;
  edge?: Range;
  dark?: number;
  green?: number;
  blue?: number;
  warm?: number;
  g: PhotoGroup;
};

const signatures = {
  tvset: { ar: [1.3, 2.4], fill: [0.8, 1], dark: 0.72, sat: [0, 0.35], ring: [0, 0.3], hb: [0, 1], g: 'tech' },
  screen: { ar: [1.2, 2.2], fill: [0.85, 1], dark: 0.6, sat: [0, 0.25], ring: [0, 0.25], hb: [0, 0], g: 'tech' },
  fridge: { ar: [0.4, 0.8], fill: [0.85, 1], lum: [0.45, 0.95], sat: [0, 0.25], hb: [0, 2], vb: [0, 1], g: 'tech' },
  washer: { ar: [0.75, 1.25], fill: [0.8, 1], lum: [0.5, 0.98], sat: [0, 0.25], ring: [0.4, 1], g: 'tech' },
  dryer: { ar: [0.75, 1.25], fill: [0.8, 1], lum: [0.5, 0.98], sat: [0, 0.25], ring: [0.4, 1], g: 'tech' },
  dw: { ar: [0.7, 1.2], fill: [0.8, 1], lum: [0.35, 0.9], sat: [0, 0.3], hb: [1, 3], g: 'tech' },
  oven: { ar: [0.8, 1.3], fill: [0.8, 1], dark: 0.45, ring: [0, 0.35], hb: [0, 2], g: 'tech' },
  mw: { ar: [1.2, 2], fill: [0.8, 1], dark: 0.4, sat: [0, 0.35], hb: [0, 1], g: 'tech' },
  cooktop: { ar: [1.1, 1.8], fill: [0.85, 1], dark: 0.6, ring: [0.25, 1], g: 'tech' },
  hood: { ar: [1.1, 2.4], fill: [0.5, 0.9], lum: [0.4, 0.95], sat: [0, 0.3], g: 'tech' },
  coffee: { ar: [0.45, 0.95], fill: [0.6, 0.95], dark: 0.45, sat: [0, 0.4], g: 'tech' },
  ac: { ar: [2.4, 5], fill: [0.7, 1], lum: [0.6, 1], sat: [0, 0.2], g: 'tech' },
  robot: { ar: [0.85, 1.2], fill: [0.5, 0.85], dark: 0.5, ring: [0.45, 1], corner: [0, 0.5], g: 'tech' },
  alice: { ar: [0.5, 1.3], fill: [0.5, 0.9], dark: 0.4, ring: [0.3, 1], g: 'tech' },
  soundbar: { ar: [3, 10], fill: [0.7, 1], dark: 0.5, g: 'tech' },
  router: { ar: [0.8, 2.4], fill: [0.35, 0.8], vb: [1, 6], g: 'tech' },
  ust: { ar: [0.9, 1.7], fill: [0.6, 0.95], ring: [0.3, 1], g: 'tech' },
  commode: { ar: [0.8, 1.7], fill: [0.85, 1], hb: [2, 8], warm: 0.25, g: 'furn' },
  wardrobe: { ar: [0.35, 1.1], fill: [0.85, 1], vb: [1, 4], hb: [0, 2], g: 'furn' },
  cab: { ar: [0.25, 0.75], fill: [0.85, 1], hb: [0, 3], g: 'furn' },
  night: { ar: [0.7, 1.4], fill: [0.8, 1], hb: [1, 3], g: 'furn' },
  shelf: { ar: [1.4, 6], fill: [0.3, 0.8], hb: [1, 6], g: 'furn' },
  desk: { ar: [1.3, 3], fill: [0.3, 0.75], hb: [0, 1], g: 'furn' },
  chair: { ar: [0.6, 1.3], fill: [0.3, 0.7], corner: [0, 0.55], g: 'furn' },
  stool: { ar: [0.6, 1.2], fill: [0.25, 0.6], ring: [0.25, 1], g: 'furn' },
  sofa: { ar: [1.5, 3.2], fill: [0.6, 0.95], sat: [0.05, 0.6], hb: [0, 2], g: 'furn' },
  bed: { ar: [0.55, 1.1], fill: [0.8, 1], lum: [0.5, 1], sat: [0, 0.35], hb: [0, 2], g: 'furn' },
  mattress: { ar: [0.6, 1.1], fill: [0.9, 1], lum: [0.6, 1], sat: [0, 0.2], hb: [0, 1], g: 'furn' },
  console: { ar: [1.8, 4.5], fill: [0.75, 1], hb: [0, 2], g: 'furn' },
  rug: { ar: [0.5, 2], fill: [0.9, 1], edge: [0, 0.25], g: 'deco' },
  plant: { ar: [0.4, 1.3], fill: [0.25, 0.75], green: 0.2, g: 'deco' },
  lamp: { ar: [0.15, 0.7], fill: [0.15, 0.6], g: 'deco' },
  tub: { ar: [1.5, 3], fill: [0.8, 1], lum: [0.6, 1], sat: [0, 0.2], g: 'bath' },
  shower: { ar: [0.7, 1.3], fill: [0.5, 0.95], blue: 0.12, sat: [0, 0.4], g: 'bath' },
  wc: { ar: [0.45, 0.95], fill: [0.35, 0.8], lum: [0.65, 1], sat: [0, 0.18], ring: [0.2, 1], g: 'bath' },
  bidet: { ar: [0.5, 1], fill: [0.4, 0.85], lum: [0.65, 1], sat: [0, 0.18], ring: [0.25, 1], g: 'bath' },
  basin: { ar: [0.7, 1.6], fill: [0.4, 0.9], lum: [0.6, 1], sat: [0, 0.2], ring: [0.3, 1], g: 'bath' },
  sink: { ar: [0.8, 1.6], fill: [0.5, 0.95], lum: [0.4, 0.9], sat: [0, 0.25], ring: [0.25, 1], g: 'bath' },
  boiler: { ar: [0.35, 0.85], fill: [0.75, 1], lum: [0.6, 1], sat: [0, 0.2], g: 'bath' },
  towel: { ar: [0.5, 2], fill: [0.3, 0.8], hb: [2, 8], sat: [0, 0.4], g: 'bath' },
} as const satisfies Record<PhotoObjectKind, PhotoSignature>;

export type PhotoSuggestion = { kind: PhotoObjectKind; score: number; confidence: number; reasons: string[] };

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function hex(r: number, g: number, b: number) {
  return `#${[r, g, b].map(value => clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0')).join('')}`;
}

export function extractPhotoFeatures(width: number, height: number, pixels: ArrayLike<number>): PhotoFeatures {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3 ||
      pixels.length !== width * height * 4) {
    throw new RangeError('Размеры изображения или длина массива пикселей некорректны');
  }
  const pixel = (x: number, y: number): [number, number, number] => {
    const index = (y * width + x) * 4;
    return [pixels[index], pixels[index + 1], pixels[index + 2]];
  };
  const corners = [pixel(1, 1), pixel(width - 2, 1), pixel(1, height - 2), pixel(width - 2, height - 2)];
  const background = [0, 0, 0];
  corners.forEach(color => color.forEach((value, index) => { background[index] += value / 4; }));
  const mask = new Uint8Array(width * height);
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = pixel(x, y);
      const distance = Math.abs(color[0] - background[0]) + Math.abs(color[1] - background[1]) + Math.abs(color[2] - background[2]);
      if (distance > 60) {
        mask[y * width + x] = 1;
        count++;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }
  if (count < width * height * 0.03) {
    minX = 0; minY = 0; maxX = width - 1; maxY = height - 1;
    count = width * height;
    mask.fill(1);
  }
  const boxWidth = Math.max(1, maxX - minX + 1);
  const boxHeight = Math.max(1, maxY - minY + 1);
  const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
  let lum = 0;
  let sat = 0;
  let green = 0;
  let blue = 0;
  let warm = 0;
  let samples = 0;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!mask[y * width + x]) continue;
      const color = pixel(x, y);
      const maximum = Math.max(...color);
      const minimum = Math.min(...color);
      lum += (maximum + minimum) / 2 / 255;
      sat += maximum > 0 ? (maximum - minimum) / maximum : 0;
      if (color[1] > color[0] * 1.15 && color[1] > color[2] * 1.1) green++;
      if (color[2] > color[0] * 1.12 && color[2] > color[1] * 1.02) blue++;
      if (color[0] > color[2] * 1.2) warm++;
      samples++;
      const key = `${color[0] >> 5},${color[1] >> 5},${color[2] >> 5}`;
      const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      bucket.n++;
      bucket.r += color[0]; bucket.g += color[1]; bucket.b += color[2];
      buckets.set(key, bucket);
    }
  }
  samples = Math.max(1, samples);
  lum /= samples; sat /= samples; green /= samples; blue /= samples; warm /= samples;
  const palette = [...buckets.values()]
    .map(bucket => ({ n: bucket.n, c: hex(bucket.r / bucket.n, bucket.g / bucket.n, bucket.b / bucket.n) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);

  const edges = new Float32Array(width * height);
  const rowEdges: number[] = [];
  const columnEdges: number[] = [];
  let edgeSum = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const current = pixel(x, y);
      const right = pixel(x + 1, y);
      const below = pixel(x, y + 1);
      const energy = current.reduce((sum, value, index) => sum + Math.abs(value - right[index]) + Math.abs(value - below[index]), 0);
      edges[y * width + x] = energy;
      edgeSum += energy;
    }
  }
  for (let y = minY + 1; y < maxY; y++) {
    let sum = 0;
    for (let x = minX; x <= maxX; x++) sum += edges[y * width + x];
    rowEdges.push(sum / boxWidth);
  }
  for (let x = minX + 1; x < maxX; x++) {
    let sum = 0;
    for (let y = minY; y <= maxY; y++) sum += edges[y * width + x];
    columnEdges.push(sum / boxHeight);
  }
  const peaks = (values: number[]) => {
    const average = values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
    const found: number[] = [];
    for (let index = 1; index < values.length - 1; index++) {
      if (values[index] > average * 1.6 && values[index] > 50 &&
          values[index] >= values[index - 1] && values[index] >= values[index + 1]) found.push(index);
    }
    const filtered: number[] = [];
    found.forEach(value => {
      if (!filtered.length || value - filtered[filtered.length - 1] > Math.max(3, values.length * 0.09)) filtered.push(value);
    });
    return filtered;
  };
  const horizontalPeaks = peaks(rowEdges);
  const verticalPeaks = peaks(columnEdges);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  let ring = 0;
  let bestRadius = 0;
  for (let radius = Math.min(boxWidth, boxHeight) * 0.18; radius < Math.min(boxWidth, boxHeight) * 0.46; radius += 2) {
    let sum = 0;
    let samplesOnRing = 0;
    for (let index = 0; index < 28; index++) {
      const angle = index / 28 * 6.2832;
      const x = Math.round(centerX + Math.cos(angle) * radius);
      const y = Math.round(centerY + Math.sin(angle) * radius * 0.95);
      if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) continue;
      sum += edges[y * width + x];
      samplesOnRing++;
    }
    const value = samplesOnRing ? sum / samplesOnRing : 0;
    if (value > ring) { ring = value; bestRadius = radius; }
  }
  const averageEdge = edgeSum / (width * height);
  const ringFeature = clamp(ring / Math.max(30, averageEdge * 2.2), 0, 1);
  let cornerFill = 0;
  let cornerSamples = 0;
  [[minX, minY], [maxX, minY], [minX, maxY], [maxX, maxY]].forEach(([cornerX, cornerY]) => {
    for (let dy = 0; dy < Math.max(2, boxHeight * 0.12); dy++) {
      for (let dx = 0; dx < Math.max(2, boxWidth * 0.12); dx++) {
        const x = clamp(Math.round(cornerX + (cornerX === minX ? dx : -dx)), 0, width - 1);
        const y = clamp(Math.round(cornerY + (cornerY === minY ? dy : -dy)), 0, height - 1);
        cornerFill += mask[y * width + x];
        cornerSamples++;
      }
    }
  });
  cornerFill /= Math.max(1, cornerSamples);
  return {
    ar: boxWidth / boxHeight,
    fill: count / (boxWidth * boxHeight),
    corner: cornerFill,
    lum, sat, green, blue, warm,
    hb: horizontalPeaks.length,
    vb: verticalPeaks.length,
    ring: ringFeature,
    edge: clamp(averageEdge / 120, 0, 1),
    pal: palette,
    bw: boxWidth,
    bh: boxHeight,
    bounds: { x: minX, y: minY, width: boxWidth, height: boxHeight },
    horizontalPeaks: horizontalPeaks.map(value => minY + value + 1),
    verticalPeaks: verticalPeaks.map(value => minX + value + 1),
    ringRadius: bestRadius,
  };
}

export function classifyPhoto(features: PhotoFeatures, filter: PhotoFilter = 'auto'): PhotoSuggestion[] {
  const scored = (Object.entries(signatures) as Array<[PhotoObjectKind, PhotoSignature]>)
    .filter(([, signature]) => filter === 'auto' || signature.g === filter)
    .map(([kind, signature]) => {
      let score = 1;
      const reasons: string[] = [];
      const range = (value: number, expected: Range | undefined, weight: number, reason: string) => {
        if (!expected) return;
        if (value >= expected[0] && value <= expected[1]) {
          score += weight;
          reasons.push(reason);
        } else {
          const distance = value < expected[0] ? expected[0] - value : value - expected[1];
          score -= weight * clamp(distance / Math.max(0.25, (expected[1] - expected[0]) * 0.9), 0, 1.5);
        }
      };
      range(features.ar, signature.ar, 2.4, 'пропорции');
      range(features.fill, signature.fill, 1.5, 'заполнение');
      range(features.lum, signature.lum, 1.2, 'светлота');
      range(features.sat, signature.sat, 1, 'насыщенность');
      range(features.corner, signature.corner, 0.9, 'углы');
      range(features.ring, signature.ring, 1.6, 'круглые формы');
      range(features.hb, signature.hb, 1.5, 'гориз. разделы');
      range(features.vb, signature.vb, 1.2, 'верт. разделы');
      range(features.edge, signature.edge, 0.8, 'детализация');
      if (signature.dark !== undefined) {
        if (features.lum < 1 - signature.dark) { score += 1.4; reasons.push('тёмная поверхность'); }
        else score -= 1.2;
      }
      if (signature.green !== undefined) {
        if (features.green > signature.green) { score += 1.6; reasons.push('зелёный'); }
        else score -= 1.4;
      }
      if (signature.blue !== undefined) {
        if (features.blue > signature.blue) { score += 1.2; reasons.push('стекло/голубой'); }
        else score -= 1;
      }
      if (signature.warm !== undefined) {
        if (features.warm > signature.warm) { score += 0.9; reasons.push('дерево/тёплый'); }
        else score -= 0.7;
      }
      return { kind, score, reasons };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  if (!scored.length) return [];
  const maximum = Math.max(0.001, scored[0].score);
  const weights = scored.map(item => Math.exp((item.score - maximum) / 1.4));
  const total = weights.reduce((sum, value) => sum + value, 0);
  return scored.map((item, index) => ({ ...item, confidence: weights[index] / total }));
}

export function createPhotoCatalogEntry(
  kind: PhotoObjectKind,
  features: PhotoFeatures,
  height: number,
  depth: number,
  label: string,
  color: string | null,
): Extract<CatalogEntry, { kind: 'item' }> {
  if (!Number.isFinite(height) || !Number.isFinite(depth) || height <= 0 || depth <= 0) {
    throw new RangeError('Высота и глубина объекта должны быть положительными числами');
  }
  const { label: defaultLabel, category, elevation, watt } = getPhotoProfile(kind);
  const validColor = color && /^#[\da-f]{6}$/i.test(color) ? color : undefined;
  return {
    id: `photo-${kind}`,
    category,
    label: label.trim().slice(0, 80) || defaultLabel,
    kind: 'item',
    itemKind: kind,
    width: clamp(height * features.ar, 0.15, 4),
    depth: clamp(depth, 0.05, 1.2),
    height: clamp(height, 0.1, 2.6),
    elevation,
    watt,
    color: validColor,
  };
}

export const photoObjectKinds = Object.keys(profileData) as PhotoObjectKind[];
export const photoObjectLabels = Object.fromEntries(
  Object.entries(profileData).map(([kind, profile]) => [kind, profile[0]]),
) as Record<PhotoObjectKind, string>;

export function getPhotoProfile(kind: PhotoObjectKind): PhotoProfile {
  const [label, category, height, depth, elevation, watt] = profileData[kind];
  return { label, category, height, depth, elevation, watt };
}
