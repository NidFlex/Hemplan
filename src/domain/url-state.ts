import { z } from 'zod';

/**
 * Состояние презентации в URL (§4, Ф5). Маршруты — native History API,
 * без роутер-зависимостей: /edit, /deck/s00…s08, /story, /kiosk, /print, /how.
 * Невалидный URL никогда не роняет приложение — дефолт /edit, слайд 0.
 */
export const PresentationModes = ['edit', 'deck', 'story', 'kiosk', 'print', 'how'] as const;
export type PresentationMode = (typeof PresentationModes)[number];

export const urlStateSchema = z.object({
  mode: z.enum(PresentationModes),
  slide: z.number().int().min(0).max(8),
});

export type UrlState = z.infer<typeof urlStateSchema>;

export const defaultUrlState: UrlState = { mode: 'edit', slide: 0 };

const deckSlidePattern = /^s0?[0-8]$/;

export function parseUrlState(pathname: string): UrlState {
  const segments = pathname.split('/').filter(Boolean);
  const candidate: { mode?: PresentationMode; slide?: number } = {};

  if (segments.length > 0 && (PresentationModes as readonly string[]).includes(segments[0])) {
    candidate.mode = segments[0] as PresentationMode;
  }
  if (segments.length > 1 && candidate.mode === 'deck' && deckSlidePattern.test(segments[1])) {
    candidate.slide = Number(segments[1].slice(1));
  }

  const parsed = urlStateSchema.safeParse({ mode: candidate.mode ?? defaultUrlState.mode, slide: candidate.slide ?? defaultUrlState.slide });
  return parsed.success ? parsed.data : defaultUrlState;
}

export function serializeUrlState(state: UrlState): string {
  const mode = (PresentationModes as readonly string[]).includes(state.mode) ? state.mode : defaultUrlState.mode;
  const slide = Math.max(0, Math.min(8, Math.round(Number.isFinite(state.slide) ? state.slide : defaultUrlState.slide)));
  if (mode === 'deck') return `/deck/s${String(slide).padStart(2, '0')}`;
  return `/${mode}`;
}