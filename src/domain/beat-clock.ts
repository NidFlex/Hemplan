/**
 * Beat clock (§4, Ф7): чистая хронометража для STORY/KIOSK-режимов.
 * Слайды сменяются по расписанию без таймеров внутри домена — UI только
 * рендерит индекс, полученный из beatIndexAt/loopElapsed.
 */
export interface BeatClock {
  beats: number[];
  totalMs: number;
}

export function buildBeatClock(slideCount: number, dwellMs: number): BeatClock {
  const count = Math.max(1, Math.round(slideCount));
  const dwell = Math.max(0, Math.round(dwellMs));
  const beats = Array.from({ length: count }, (_, i) => i * dwell);
  return { beats, totalMs: count * dwell };
}

/** Индекс слайда для момента времени; первый слайд держится до первого beat'а. */
export function beatIndexAt(clock: BeatClock, elapsedMs: number): number {
  const e = Math.max(0, elapsedMs);
  let idx = 0;
  for (let i = 0; i < clock.beats.length; i += 1) {
    if (clock.beats[i] <= e) idx = i;
  }
  return Math.min(idx, clock.beats.length - 1);
}

/** Зацикленный прогресс для KIOSK: любой момент → [0, totalMs). */
export function loopElapsed(elapsedMs: number, totalMs: number): number {
  if (totalMs <= 0) return 0;
  const m = ((elapsedMs % totalMs) + totalMs) % totalMs;
  return m;
}