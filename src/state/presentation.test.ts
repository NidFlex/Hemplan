import { describe, expect, it } from 'vitest';
import { usePresentationStore } from './presentation';

describe('presentation store', () => {
  it('clamps slides into the deck range 0..8', () => {
    usePresentationStore.getState().setSlide(12);
    expect(usePresentationStore.getState().slide).toBe(8);
    usePresentationStore.getState().setSlide(-4);
    expect(usePresentationStore.getState().slide).toBe(0);
    usePresentationStore.getState().setSlide(4.6);
    expect(usePresentationStore.getState().slide).toBe(5);
  });

  it('resets slide when leaving deck mode', () => {
    usePresentationStore.getState().setMode('deck');
    usePresentationStore.getState().setSlide(3);
    expect(usePresentationStore.getState()).toMatchObject({ mode: 'deck', slide: 3 });
    usePresentationStore.getState().setMode('story');
    expect(usePresentationStore.getState()).toMatchObject({ mode: 'story', slide: 0 });
  });

  it('syncs from a parsed URL without crashing on junk', () => {
    const state = usePresentationStore.getState().syncFromUrl('/deck/s06');
    expect(state).toEqual({ mode: 'deck', slide: 6 });
    expect(usePresentationStore.getState().syncToUrl()).toBe('/deck/s06');
    usePresentationStore.getState().syncFromUrl('/nonsense');
    expect(usePresentationStore.getState().syncToUrl()).toBe('/edit');
  });
});