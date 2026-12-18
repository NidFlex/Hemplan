import { describe, expect, it } from 'vitest';
import { defaultUrlState, parseUrlState, serializeUrlState } from './url-state';

describe('url-state routing', () => {
  it('parses deck slides and mode routes', () => {
    expect(parseUrlState('/deck/s03')).toEqual({ mode: 'deck', slide: 3 });
    expect(parseUrlState('/deck/s00')).toEqual({ mode: 'deck', slide: 0 });
    expect(parseUrlState('/deck/s08')).toEqual({ mode: 'deck', slide: 8 });
    expect(parseUrlState('/story')).toEqual({ mode: 'story', slide: 0 });
    expect(parseUrlState('/kiosk')).toEqual({ mode: 'kiosk', slide: 0 });
    expect(parseUrlState('/print')).toEqual({ mode: 'print', slide: 0 });
    expect(parseUrlState('/how')).toEqual({ mode: 'how', slide: 0 });
    expect(parseUrlState('/')).toEqual(defaultUrlState);
    expect(parseUrlState('/edit')).toEqual(defaultUrlState);
  });

  it('falls back to defaults for invalid routes', () => {
    expect(parseUrlState('/deck/s99')).toEqual({ mode: 'deck', slide: 0 });
    expect(parseUrlState('/bogus')).toEqual(defaultUrlState);
    expect(parseUrlState('/deck')).toEqual({ mode: 'deck', slide: 0 });
    expect(parseUrlState('/story/s05')).toEqual({ mode: 'story', slide: 0 });
  });

  it('serializes modes and deck slides deterministically', () => {
    expect(serializeUrlState({ mode: 'deck', slide: 3 })).toBe('/deck/s03');
    expect(serializeUrlState({ mode: 'deck', slide: 8 })).toBe('/deck/s08');
    expect(serializeUrlState({ mode: 'kiosk', slide: 4 })).toBe('/kiosk');
    expect(serializeUrlState({ mode: 'edit', slide: 0 })).toBe('/edit');
    expect(serializeUrlState({ mode: 'story', slide: 9 })).toBe('/story');
  });

  it('round-trips every route', () => {
    for (const path of ['/', '/edit', '/deck/s00', '/deck/s04', '/deck/s08', '/story', '/kiosk', '/print', '/how']) {
      expect(serializeUrlState(parseUrlState(path))).toBe(path === '/' ? '/edit' : path);
    }
  });
});