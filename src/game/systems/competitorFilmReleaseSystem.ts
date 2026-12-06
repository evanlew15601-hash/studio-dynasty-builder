import type { GameState, Project } from '@/types/game';
import type { TickSystem } from '../core/types';
import { StudioGenerator } from '@/data/StudioGenerator';
import { attachBasicCastForAI } from '@/utils/attachBasicCastForAI';
import { getStrategyModifiers } from '@/utils/outerWorldStrategy';

function isProjectLike(value: any): value is Project {
  return !!value && typeof value === 'object' && typeof value.id === 'string' && 'script' in value;
}

export const CompetitorFilmReleaseSystem: TickSystem = {
  id: 'competitorReleases',
  label: 'Competitor theatrical releases',
  dependsOn: ['scheduledReleases'],
  onTick: (state, ctx) => {
    if (state.mode === 'online') return state;

    const studios = state.competitorStudios || [];
    if (studios.length === 0) return state;

    const sg = new StudioGenerator();
    const universeSeed = state.universeSeed ?? 0;

    const fallback = sg.getStudioProfile(studios[0].name);
    if (!fallback) return state;

    const existing = new Set<string>();
    for (const r of state.allReleases || []) {
      if (isProjectLike(r)) existing.add(r.id);
    }

    const newReleases: Project[] = [];

    for (const s of studios) {
      const strategy = getStrategyModifiers(s.strategy, s.marketPosition);
      if (!ctx.rng.chance(strategy.releaseChance)) continue;

      const profile = sg.getStudioProfile(s.name) || fallback;
      const p0 = sg.generateDeterministicStudioFilmReleaseOnly(profile, ctx.week, ctx.year, universeSeed);
      if (!p0) continue;

      if (existing.has(p0.id)) continue;
      existing.add(p0.id);

      // Attach credited cast so awards/filmography have real people.
      const base = attachBasicCastForAI(p0, state.talent || []);
      const totalBudget = Math.max(1_000_000, Math.round((base.budget?.total || 15_000_000) * strategy.budgetMultiplier));
      const quality = typeof base.script?.quality === 'number' ? base.script.quality : 50;
      const p = {
        ...base,
        title: base.title,
        script: {
          ...base.script,
          quality: Math.max(20, Math.min(100, quality + strategy.qualityOffset)),
          budget: totalBudget,
        },
        budget: {
          ...base.budget,
          total: totalBudget,
          allocated: base.budget?.allocated
            ? {
                ...base.budget.allocated,
                marketing: Math.round((base.budget.allocated.marketing || totalBudget * 0.1) * strategy.marketingMultiplier),
              }
            : base.budget?.allocated,
        },
      } as Project;
      newReleases.push(p);
    }

    if (newReleases.length === 0) return state;

    return {
      ...state,
      allReleases: [...(state.allReleases || []), ...newReleases],
      aiStudioProjects: [...(state.aiStudioProjects || []), ...newReleases],
    } as GameState;
  },
};
