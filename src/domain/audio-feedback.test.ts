import { describe, expect, it } from 'vitest';
import { TONES, playFeedback } from './audio-feedback';

describe('audio feedback', () => {
  it('defines four tone specs with sane frequencies', () => {
    expect(TONES.click.freq).toBe(660);
    expect(TONES.confirm.freq).toBeGreaterThan(TONES.click.freq);
    expect(TONES.error.freq).toBeLessThan(TONES.warn.freq);
    expect(TONES.warn.type).toBe('triangle');
  });

  it('is a safe no-op without an AudioContext', () => {
    expect(() => playFeedback('click')).not.toThrow();
    expect(() => playFeedback('error')).not.toThrow();
  });
});