import { describe, expect, it } from 'vitest';
import { beatIndexAt, buildBeatClock, loopElapsed } from './beat-clock';

describe('beat clock', () => {
  it('builds cumulative beats per slide', () => {
    const clock = buildBeatClock(3, 6000);
    expect(clock.beats).toEqual([0, 6000, 12000]);
    expect(clock.totalMs).toBe(18000);
  });

  it('holds the first slide until the first beat and clamps the tail', () => {
    const clock = buildBeatClock(3, 6000);
    expect(beatIndexAt(clock, 0)).toBe(0);
    expect(beatIndexAt(clock, 5999)).toBe(0);
    expect(beatIndexAt(clock, 6000)).toBe(1);
    expect(beatIndexAt(clock, 11999)).toBe(1);
    expect(beatIndexAt(clock, 999999)).toBe(2);
  });

  it('loops elapsed time inside the total for kiosk', () => {
    expect(loopElapsed(13000, 12000)).toBe(1000);
    expect(loopElapsed(-1, 12000)).toBe(11999);
    expect(loopElapsed(0, 0)).toBe(0);
    expect(loopElapsed(24000, 12000)).toBe(0);
  });

  it('survives degenerate inputs', () => {
    const clock = buildBeatClock(0, -5);
    expect(clock.beats.length).toBe(1);
    expect(beatIndexAt(clock, -100)).toBe(0);
  });
});