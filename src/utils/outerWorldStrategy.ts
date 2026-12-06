import type { Genre, Studio } from '@/types/game';

export type StudioStrategy = NonNullable<Studio['strategy']>;

export function getStrategyModifiers(
  strategy?: StudioStrategy,
  marketPosition: NonNullable<Studio['marketPosition']> = 'stable',
): {
  budgetMultiplier: number;
  qualityOffset: number;
  marketingMultiplier: number;
  productionMultiplier: number;
  releaseChance: number;
  preferredGenres: Genre[];
} {
  let modifiers;
  switch (strategy) {
    case 'prestige':
      modifiers = {
        budgetMultiplier: 1.25,
        qualityOffset: 12,
        marketingMultiplier: 0.75,
        productionMultiplier: 1.15,
        releaseChance: 0.45,
        preferredGenres: ['drama', 'biography', 'historical', 'documentary'],
      };
      break;
    case 'blockbuster':
      modifiers = {
        budgetMultiplier: 1.55,
        qualityOffset: 2,
        marketingMultiplier: 1.45,
        productionMultiplier: 1.2,
        releaseChance: 0.55,
        preferredGenres: ['action', 'adventure', 'sci-fi', 'superhero'],
      };
      break;
    case 'franchise':
      modifiers = {
        budgetMultiplier: 1.4,
        qualityOffset: 5,
        marketingMultiplier: 1.35,
        productionMultiplier: 1.1,
        releaseChance: 0.6,
        preferredGenres: ['superhero', 'fantasy', 'action', 'adventure'],
      };
      break;
    case 'boutique':
      modifiers = {
        budgetMultiplier: 0.65,
        qualityOffset: 10,
        marketingMultiplier: 0.55,
        productionMultiplier: 0.9,
        releaseChance: 0.35,
        preferredGenres: ['drama', 'romance', 'mystery', 'documentary'],
      };
      break;
    case 'volume':
    default:
      modifiers = {
        budgetMultiplier: 0.85,
        qualityOffset: 0,
        marketingMultiplier: 0.9,
        productionMultiplier: 0.85,
        releaseChance: 0.75,
        preferredGenres: ['comedy', 'horror', 'thriller', 'romance'],
      };
      break;
  }

  const positionBudget =
    marketPosition === 'rising' ? 1.08 : marketPosition === 'declining' ? 0.88 : 1;
  const positionQuality =
    marketPosition === 'rising' ? 3 : marketPosition === 'declining' ? -4 : 0;

  return {
    ...modifiers,
    budgetMultiplier: modifiers.budgetMultiplier * positionBudget,
    qualityOffset: modifiers.qualityOffset + positionQuality,
  };
}
