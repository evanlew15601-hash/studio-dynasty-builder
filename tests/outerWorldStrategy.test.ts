import { describe, expect, it } from 'vitest';
import { getStrategyModifiers } from '@/utils/outerWorldStrategy';

describe('outer world studio strategies', () => {
  it('gives prestige and boutique studios higher quality and lower volume', () => {
    const prestige = getStrategyModifiers('prestige');
    const boutique = getStrategyModifiers('boutique');

    expect(prestige.qualityOffset).toBeGreaterThan(0);
    expect(prestige.budgetMultiplier).toBeGreaterThan(1);
    expect(prestige.releaseChance).toBeLessThan(getStrategyModifiers('volume').releaseChance);
    expect(boutique.qualityOffset).toBeGreaterThan(0);
    expect(boutique.budgetMultiplier).toBeLessThan(1);
  });

  it('gives blockbusters larger budgets and franchise-oriented genre pools', () => {
    const blockbuster = getStrategyModifiers('blockbuster');
    const franchise = getStrategyModifiers('franchise');

    expect(blockbuster.budgetMultiplier).toBeGreaterThan(1.5);
    expect(blockbuster.marketingMultiplier).toBeGreaterThan(1);
    expect(franchise.preferredGenres).toContain('superhero');
  });

  it('lets rising and declining market positions alter budget and quality', () => {
    const rising = getStrategyModifiers('boutique', 'rising');
    const declining = getStrategyModifiers('boutique', 'declining');

    expect(rising.budgetMultiplier).toBeGreaterThan(declining.budgetMultiplier);
    expect(rising.qualityOffset).toBeGreaterThan(declining.qualityOffset);
  });
});
