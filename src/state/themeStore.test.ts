import { describe, expect, it } from 'vitest';
import { useThemeStore } from './themeStore';

describe('theme store', () => {
  it('switches between the four design themes', () => {
    useThemeStore.getState().setTheme('paper');
    expect(useThemeStore.getState().theme).toBe('paper');
    useThemeStore.getState().setTheme('ember');
    expect(useThemeStore.getState().theme).toBe('ember');
    useThemeStore.getState().setTheme('orchid');
    expect(useThemeStore.getState().theme).toBe('orchid');
  });

  it('falls back to midnight on an unknown id', () => {
    useThemeStore.getState().setTheme('paper');
    useThemeStore.getState().setTheme('neon' as never);
    expect(useThemeStore.getState().theme).toBe('midnight');
  });
});