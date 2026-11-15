import { describe, expect, it } from 'vitest';
import type { ModBundle } from '@/types/modding';
import { getProviderProfile } from '@/data/ProviderDealsDatabase';
import { RoleDatabase } from '@/data/RoleDatabase';
import type { Franchise, GameState, TalentPerson } from '@/types/game';
import { applyPatchesByKey, getPatchesForEntity } from '@/utils/modding';

function makeEmptyMods(): ModBundle {
  return { version: 1, mods: [], patches: [] };
}

describe('mod patch overlay (Option A)', () => {
  it('inserts custom talent and franchise profiles with optional tags left empty', () => {
    const mods: ModBundle = {
      version: 1,
      mods: [{ id: 'profiles', name: 'Profiles', version: '1.0.0', enabled: true, priority: 0 }],
      patches: [
        {
          id: 'talent:custom',
          modId: 'profiles',
          entityType: 'talent',
          op: 'insert',
          target: 'custom:talent:1',
          payload: {
            id: 'custom:talent:1',
            name: 'New Talent',
            type: 'actor',
            age: 30,
            experience: 0,
            reputation: 50,
            marketValue: 2_000_000,
            contractStatus: 'available',
            genres: [],
            availability: { start: new Date('1970-01-01'), end: new Date('9999-12-31') },
          },
        },
        {
          id: 'franchise:custom',
          modId: 'profiles',
          entityType: 'franchise',
          op: 'insert',
          target: 'custom:franchise:1',
          payload: {
            id: 'custom:franchise:1',
            title: 'New Franchise',
            originDate: '2024-01-01',
            creatorStudioId: 'custom',
            genre: [],
            tone: 'serious',
            entries: [],
            status: 'active',
            franchiseTags: [],
            culturalWeight: 50,
            cost: 0,
          },
        },
      ],
    };

    const talent = applyPatchesByKey([], getPatchesForEntity(mods, 'talent'), (person: TalentPerson) => person.id);
    const franchises = applyPatchesByKey([], getPatchesForEntity(mods, 'franchise'), (item: Franchise) => item.id);

    expect(talent[0]?.genres).toEqual([]);
    expect(franchises[0]?.franchiseTags).toEqual([]);
  });

  it('overrides a streaming provider field without replacing the default provider list', () => {
    const mods: ModBundle = {
      version: 1,
      mods: [{ id: 'm1', name: 'Provider Tweaks', version: '1.0.0', enabled: true, priority: 0 }],
      patches: [
        {
          id: 'p1',
          modId: 'm1',
          entityType: 'providerDeal',
          op: 'update',
          target: 'streamflix',
          payload: { averageRate: 1234567 },
        },
      ],
    };

    const streamflix = getProviderProfile('streaming', 'streamflix', mods);
    const primewave = getProviderProfile('streaming', 'primewave', mods);

    expect(streamflix?.averageRate).toBe(1234567);
    expect(primewave?.averageRate).toBeTruthy();
  });

  it('applies higher-priority mod patches later (wins conflicts)', () => {
    const mods: ModBundle = {
      version: 1,
      mods: [
        { id: 'm1', name: 'Low', version: '1.0.0', enabled: true, priority: 0 },
        { id: 'm2', name: 'High', version: '1.0.0', enabled: true, priority: 10 },
      ],
      patches: [
        { id: 'p1', modId: 'm1', entityType: 'providerDeal', op: 'update', target: 'streamflix', payload: { averageRate: 111 } },
        { id: 'p2', modId: 'm2', entityType: 'providerDeal', op: 'update', target: 'streamflix', payload: { averageRate: 222 } },
      ],
    };

    expect(getProviderProfile('streaming', 'streamflix', mods)?.averageRate).toBe(222);
  });

  it('can replace a franchise role set while still getting director + cameo defaults', () => {
    const franchise: Franchise = {
      id: 'f-1',
      title: 'Space Saga',
      originDate: '2024-01-01',
      creatorStudioId: 'studio-1',
      genre: ['sci-fi'],
      tone: 'epic',
      parodySource: 'Star Saga',
      entries: [],
      status: 'active',
      franchiseTags: [],
      culturalWeight: 50,
      cost: 0,
    };

    const gameState: GameState = {
      studio: {
        id: 'studio-1',
        name: 'Test Studio',
        reputation: 50,
        budget: 1,
        founded: 2000,
        specialties: ['drama'],
      },
      currentYear: 2024,
      currentWeek: 1,
      currentQuarter: 1,
      projects: [],
      talent: [],
      scripts: [],
      competitorStudios: [],
      marketConditions: {
        trendingGenres: ['drama'],
        audiencePreferences: [],
        economicClimate: 'stable',
        technologicalAdvances: [],
        regulatoryChanges: [],
        seasonalTrends: [],
        competitorReleases: [],
      },
      eventQueue: [],
      boxOfficeHistory: [],
      awardsCalendar: [],
      industryTrends: [],
      allReleases: [],
      topFilmsHistory: [],
      franchises: [franchise],
      publicDomainIPs: [],
    };

    const mods: ModBundle = {
      version: 1,
      mods: [{ id: 'm1', name: 'Role Set Override', version: '1.0.0', enabled: true, priority: 0 }],
      patches: [
        {
          id: 'p1',
          modId: 'm1',
          entityType: 'franchiseRoleSet',
          op: 'update',
          target: 'Star Saga',
          payload: [{ id: 'lead', name: 'The Chosen One', importance: 'lead', requiredType: 'actor' }],
        },
      ],
    };

    const roles = RoleDatabase.getRolesForSource('franchise', franchise.id, gameState, mods);

    expect(roles.some((r) => r.requiredType === 'director')).toBe(true);
    expect(roles.some((r) => r.importance === 'minor')).toBe(true);
  });

  it('is a no-op with an empty mod bundle', () => {
    const mods = makeEmptyMods();
    const streamflix = getProviderProfile('streaming', 'streamflix', mods);
    expect(streamflix?.id).toBe('streamflix');
  });
});
