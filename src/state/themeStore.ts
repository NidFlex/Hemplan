import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { THEMES, type ThemeId } from '../domain/theme';

/**
 * Выбор темы (§5.2, Ф6): четыре темы из domain/theme.ts, персист в
 * localStorage под отдельным ключом — не смешивается с данными проекта.
 */
export interface ThemeState {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    set => ({
      theme: 'midnight',
      setTheme: (theme) => set({ theme: THEMES[theme] ? theme : 'midnight' }),
    }),
    { name: 'hemplan:theme:v1' },
  ),
);