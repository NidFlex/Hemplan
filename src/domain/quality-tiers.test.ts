import { describe, expect, it } from 'vitest';
import { TIERS, resolveTier } from './quality-tiers';

describe('quality tiers', () => {
  it('maps legacy quality strings onto tiers', () => {
    expect(resolveTier('fast')).toBe('T0');
    expect(resolveTier('balanced')).toBe('T1');
    expect(resolveTier('high')).toBe('T2');
    expect(resolveTier('T0')).toBe('T1');
    expect(resolveTier('')).toBe('T1');
  });

  it('keeps tier parameters monotone (T0 cheapest, T2 richest)', () => {
    expect(TIERS.T0.dprCap).toBeLessThan(TIERS.T1.dprCap);
    expect(TIERS.T1.dprCap).toBeLessThan(TIERS.T2.dprCap);
    expect(TIERS.T0.shadows).toBe(false);
    expect(TIERS.T1.shadows).toBe(true);
    expect(TIERS.T2.shadows).toBe(true);
    expect(TIERS.T0.glowScale).toBeLessThan(TIERS.T1.glowScale);
    expect(TIERS.T1.glowScale).toBeLessThan(TIERS.T2.glowScale);
  });
});