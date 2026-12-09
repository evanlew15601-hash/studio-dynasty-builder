import type { GameState, Studio } from '@/types/game';
import { StudioGenerator } from '@/data/StudioGenerator';
import { getModBundle } from '@/utils/moddingStore';
import { hasRealWorldFilmMod } from '@/utils/modding';

export function ensureCompetitorStudiosLore(gameState: GameState): GameState {
  const sg = new StudioGenerator();
  const mods = getModBundle();

  const patchStudio = (s: Studio): Studio => {
    const profile = sg.getStudioProfile(s.name, mods);
    if (!profile) return s;

    return {
      ...s,
      budget: profile.budget,
      reputation: profile.reputation,
      specialties: profile.specialties,
      founded: profile.foundedYear ?? s.founded,
      personality: profile.personality,
      businessTendency: profile.businessTendency,
      brandIdentity: profile.brandIdentity,
      biography: profile.biography,
      riskTolerance: profile.riskTolerance,
      releaseFrequency: profile.releaseFrequency,
    };
  };

  const savedStudios = gameState.competitorStudios || [];
  const competitorStudios = hasRealWorldFilmMod(mods)
    ? sg.generateCompetitorStudios(mods).map((studio) => {
        const saved = savedStudios.find((entry) => entry.name === studio.name);
        return saved ? patchStudio(saved) : studio;
      })
    : savedStudios.map(patchStudio);

  return {
    ...gameState,
    competitorStudios,
  };
}
