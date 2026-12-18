import { create } from 'zustand';
import {
  parseUrlState,
  serializeUrlState,
  type PresentationMode,
  type UrlState,
} from '../domain/url-state';

/**
 * Presentation-store (§4, Ф5): режим и слайд колоды. URL — источник истины
 * для маршрутов; персист в localStorage не пишут (сознательно: состояние
 * презентации не входит в данные проекта).
 */
interface PresentationState {
  mode: PresentationMode;
  slide: number;
  setMode: (mode: PresentationMode) => void;
  setSlide: (slide: number) => void;
  syncFromUrl: (pathname?: string) => UrlState;
  syncToUrl: () => string;
}

export const usePresentationStore = create<PresentationState>((set, get) => ({
  mode: 'edit',
  slide: 0,

  setMode(mode) {
    set({ mode, slide: mode === 'deck' ? get().slide : 0 });
  },

  setSlide(slide) {
    const clamped = Math.max(0, Math.min(8, Math.round(slide)));
    set({ slide: clamped });
  },

  syncFromUrl(pathname) {
    const resolved = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
    const state = parseUrlState(resolved);
    set(state);
    return state;
  },

  syncToUrl() {
    const { mode, slide } = get();
    return serializeUrlState({ mode, slide });
  },
}));