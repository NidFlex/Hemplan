/**
 * Тиры качества рендера (§6, Ф8): T0 — экономный (интегрированная графика,
 * без теней), T1 — сбалансированный, T2 — полный. Легаси-значения
 * 'fast'/'balanced'/'high' продолжают работать (старые сохранённые настройки).
 */
export type QualityTier = 'T0' | 'T1' | 'T2';

export interface TierParams {
  /** Верхняя граница devicePixelRatio для Canvas. */
  dprCap: number;
  /** Тени включены на этом тире. */
  shadows: boolean;
  /** Множитель свечения линий (сценарный glow ограничивается сверху 100). */
  glowScale: number;
}

export const TIERS: Record<QualityTier, TierParams> = {
  T0: { dprCap: 1, shadows: false, glowScale: 0.5 },
  T1: { dprCap: 1.6, shadows: true, glowScale: 1 },
  T2: { dprCap: 2, shadows: true, glowScale: 1.25 },
};

const LEGACY_QUALITY: Record<string, QualityTier> = {
  fast: 'T0',
  balanced: 'T1',
  high: 'T2',
};

/** Любое сохранённое значение → тир; неизвестное → T1 (сбалансированный). */
export function resolveTier(quality: string): QualityTier {
  return LEGACY_QUALITY[quality] ?? 'T1';
}