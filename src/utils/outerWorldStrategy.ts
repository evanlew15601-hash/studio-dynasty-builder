import type { Genre, Studio } from '@/types/game';

export type StudioStrategy = NonNullable<Studio['strategy']>;

export function getStrategyModifiers(strategy?: StudioStrategy): {
  budgetMultiplier: number;
  qualityOffset: number;
  marketingMultiplier: number;
  productionMultiplier: number;
  releaseChance: number;
  preferredGenres: Genre[];
} {
  switch (strategy) {
    case 'prestige':
      return {
        budgetMultiplier: 1.25,
        qualityOffset: 12,
        marketingMultiplier: 0.75,
        productionMultiplier: 1.15,
        releaseChance: 0.45,
        preferredGenres: ['drama', 'biography', 'historical', 'documentary'],
      };
    case 'blockbuster':
      return {
        budgetMultiplier: 1.55,
        qualityOffset: 2,
        marketingMultiplier: 1.45,
        productionMultiplier: 1.2,
        releaseChance: 0.55,
        preferredGenres: ['action', 'adventure', 'sci-fi', 'superhero'],
      };
    case 'franchise':
      return {
        budgetMultiplier: 1.4,
        qualityOffset: 5,
        marketingMultiplier: 1.35,
        productionMultiplier: 1.1,
        releaseChance: 0.6,
        preferredGenres: ['superhero', 'fantasy', 'action', 'adventure'],
      };
    case 'boutique':
      return {
        budgetMultiplier: 0.65,
        qualityOffset: 10,
        marketingMultiplier: 0.55,
        productionMultiplier: 0.9,
        releaseChance: 0.35,
        preferredGenres: ['drama', 'romance', 'mystery', 'documentary'],
      };
    case 'volume':
    default:
      return {
        budgetMultiplier: 0.85,
        qualityOffset: 0,
        marketingMultiplier: 0.9,
        productionMultiplier: 0.85,
        releaseChance: 0.75,
        preferredGenres: ['comedy', 'horror', 'thriller', 'romance'],
      };
  }
}
