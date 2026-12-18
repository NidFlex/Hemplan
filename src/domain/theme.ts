/**
 * Дизайн-токены тем (ТЗ v9 §5.2–5.3).
 *
 * Единственный источник правды для значений, которые нужны в JS-слое
 * (подкраска canvas-карточек ShareKit, проверка контраста, темы оболочки).
 * CSS-слой дублирует те же значения в src/styles/tokens.css — значения
 * сверяются тестом theme.test.ts, чтобы расхождение было дефектом сборки.
 *
 * Только hex/sRGB: никаких oklch и space-separated rgb в DOM-стилях,
 * которые попадают в html2canvas (дефект D2, §12.9).
 */

export type ThemeId = 'midnight' | 'ember' | 'orchid' | 'paper'

export interface ThemeTokens {
  bg: string
  surface: string
  overlay: string
  line: string
  text: string
  muted: string
  dom: string
  select: string
}

export const THEMES: Record<ThemeId, ThemeTokens> = {
  midnight: {
    bg: '#080d16',
    surface: '#0a101c',
    overlay: '#101a2c',
    line: '#1d2c44',
    text: '#e8edf7',
    muted: '#8fa3bf',
    dom: '#57e6bf',
    select: '#39e6b0',
  },
  ember: {
    bg: '#0b0704',
    surface: '#160f08',
    overlay: '#221609',
    line: '#3d2a15',
    text: '#fff3e4',
    muted: '#c0a583',
    dom: '#ffb347',
    select: '#ffb347',
  },
  orchid: {
    bg: '#08050c',
    surface: '#120a1a',
    overlay: '#1c1028',
    line: '#33204a',
    text: '#f6ecff',
    muted: '#b39ac9',
    dom: '#e879f9',
    select: '#e879f9',
  },
  paper: {
    bg: '#f7f4ee',
    surface: '#ffffff',
    overlay: '#efe9df',
    line: '#d8d0c2',
    text: '#17130c',
    muted: '#5c5546',
    dom: '#0f6b5c',
    select: '#0f6b5c',
  },
}

/** Семантика статуса (§5.3). В paper-теме затемнены на 15%. */
export const SEMANTIC: Record<ThemeId, { success: string; warn: string; danger: string; info: string }> = {
  midnight: { success: '#4ade80', warn: '#ffb347', danger: '#ff6b57', info: '#5d8fff' },
  ember: { success: '#4ade80', warn: '#ffd166', danger: '#ff6b57', info: '#5d8fff' },
  orchid: { success: '#4ade80', warn: '#ffb347', danger: '#ff6b57', info: '#5d8fff' },
  paper: { success: '#1e9e54', warn: '#b06e00', danger: '#c2402e', info: '#2f5fc4' },
}

/** Инженерные акценты — наследуются из кода 3D-сцены (§1.2, §5.3). */
export const ENGINEERING_ACCENTS = {
  water: '#56c9d8',
  hot: '#e18a64',
  drain: '#8fa0b8',
  vent: '#a4d17c',
  elec: '#d7854c',
  shaft: '#a777ff',
  glass: '#43b9d1',
  panel: '#ffac57',
  node: '#5d8fff',
  heat: '#ff3d8a',
  linen: '#e8eef5',
} as const

/** Акценты комнат (§5.3). Цвет всегда сопровождается подписью и номером. */
export const ROOM_ACCENTS = {
  plan: '#57e6bf',
  living: '#5d8fff',
  master: '#ffac57',
  second: '#a777ff',
  balcony1: '#a4d17c',
  kitchen: '#d7854c',
  bath: '#56c9d8',
  balcony2: '#ff3d8a',
} as const

/* ------------------------- цвет: разбор и контраст ------------------------- */

export interface Rgb {
  r: number
  g: number
  b: number
}

/** Разбирает '#rrggbb' или '#rgb' в {r,g,b} (0..255). Бросает на мусоре. */
export function parseHex(hex: string): Rgb {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) throw new RangeError(`Не hex-цвет: ${hex}`)
  const h = m[1]
  if (h.length === 3) {
    return {
      r: parseInt(h[0] + h[0], 16),
      g: parseInt(h[1] + h[1], 16),
      b: parseInt(h[2] + h[2], 16),
    }
  }
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  }
}

/** Относительная яркость по WCAG 2.x (линейзация каналов). */
export function luminance({ r, g, b }: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** Контраст-коэффициент по WCAG (1..21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(parseHex(a))
  const lb = luminance(parseHex(b))
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

/** Контраст-пара проходит порог (по умолчанию 4.5:1, §10.1). */
export function contrastOk(a: string, b: string, min = 4.5): boolean {
  return contrastRatio(a, b) >= min
}

/**
 * hex-вариант CSS-цвета для DOM-стилей в PDF-пайплайне (дефект D2).
 * Принимает '#rrggbb', '#rgb', 'rgb(r, g, b)' (с запятыми или пробелами,
 * включая CSS Color 4 space-separated с альфой). Возвращает '#rrggbb'
 * (альфа отбрасывается: печать и html2canvas работают по непрозрачным
 * слоям). Существующая доменная shade() не ломается — это отдельный хелпер.
 */
export function toHexSafe(color: string): string {
  const s = color.trim()
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) {
    const { r, g, b } = parseHex(s)
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
  }
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+[\d.]+%?)?\s*\)$/i.exec(s)
  if (!m) throw new RangeError(`Не разбираемый цвет: ${color}`)
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  const r = clamp(Number(m[1]))
  const g = clamp(Number(m[2]))
  const b = clamp(Number(m[3]))
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
}