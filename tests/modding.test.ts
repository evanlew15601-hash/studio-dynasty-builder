import { describe, expect, it } from 'vitest';
import type { ModBundle } from '@/types/modding';
import { getProviderProfile } from '@/data/ProviderDealsDatabase';
import { RoleDatabase } from '@/data/RoleDatabase';
import type { Franchise, GameState, TalentPerson } from '@/types/game';
import { validateModBundle } from '@/game/modding/validation';
import {
  applyPatchesByKey,
  applyPatchesToRecord,
  createModPackage,
  getEnabledModsSorted,
  getModLoadDiagnostics,
  getPatchesForEntity,
  mergeModPackage,
} from '@/utils/modding';
import { parseProviderDealCsv } from '@/utils/providerDealCsv';

function makeEmptyMods(): ModBundle {
  return { version: 1, mods: [], patches: [] };
}

describe('mod patch overlay (Option A)', () => {
  it('accepts custom provider IDs in provider deal CSV imports', () => {
    const result = parseProviderDealCsv([
      'id,dealKind,name,marketShare,averageRate,bonusMultiplier',
      'custom-network,cable,Custom Network,12,1750000,1.1',
    ].join('\n'));

    expect(result.errors).toEqual([]);
    expect(result.updates).toHaveLength(1);
    expect(result.updates[0]).toMatchObject({
      id: 'custom-network',
      dealKind: 'cable',
      name: 'Custom Network',
      marketShare: 12,
      averageRate: 1750000,
      bonusMultiplier: 1.1,
    });
  });

  it('exports one mod and installs it without replacing unrelated mods', () => {
    const current: ModBundle = {
      version: 1,
      mods: [
        { id: 'existing', name: 'Old package', version: '1.0', enabled: true },
        { id: 'unrelated', name: 'Keep me', version: '1.0', enabled: true },
      ],
      patches: [
        { id: 'old', modId: 'existing', entityType: 'providerDeal', op: 'update', target: 'streamflix', payload: { averageRate: 1 } },
        { id: 'unrelated-patch', modId: 'unrelated', entityType: 'providerDeal', op: 'update', target: 'primewave', payload: { averageRate: 2 } },
      ],
    };
    const modPackage: ModBundle = {
      version: 1,
      mods: [{ id: 'existing', name: 'Updated package', version: '2.0', enabled: true }],
      patches: [
        { id: 'new', modId: 'existing', entityType: 'providerDeal', op: 'update', target: 'streamflix', payload: { averageRate: 3 } },
      ],
    };

    expect(createModPackage(current, 'missing')).toBeNull();
    expect(createModPackage(current, 'existing')).toEqual({
      version: 1,
      mods: [current.mods[0]],
      patches: [current.patches[0]],
    });

    const installed = mergeModPackage(current, modPackage);
    expect(installed.mods.map((mod) => mod.id)).toEqual(['unrelated', 'existing']);
    expect(installed.mods.find((mod) => mod.id === 'existing')?.version).toBe('2.0');
    expect(installed.patches.map((patch) => patch.id)).toEqual(['unrelated-patch', 'new']);
  });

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

  it('loads dependencies before dependents and excludes missing dependencies and cycles', () => {
    const mods: ModBundle = {
      version: 1,
      mods: [
        { id: 'dependent', name: 'Dependent', version: '1', enabled: true, priority: -10, dependencies: ['base'] },
        { id: 'base', name: 'Base', version: '1', enabled: true, priority: 10 },
        { id: 'missing-dep', name: 'Missing', version: '1', enabled: true, dependencies: ['not-installed'] },
        { id: 'cycle-a', name: 'Cycle A', version: '1', enabled: true, dependencies: ['cycle-b'] },
        { id: 'cycle-b', name: 'Cycle B', version: '1', enabled: true, dependencies: ['cycle-a'] },
      ],
      patches: [],
    };

    expect(getEnabledModsSorted(mods).map((mod) => mod.id)).toEqual(['base', 'dependent']);
    expect(getModLoadDiagnostics(mods).find(({ mod }) => mod.id === 'missing-dep')).toMatchObject({
      loaded: false,
      reason: 'depends on missing mod "not-installed"',
    });
    expect(getModLoadDiagnostics(mods).find(({ mod }) => mod.id === 'cycle-a')?.reason).toBe('dependency cycle');
  });

  it('keeps the higher-priority mod when an explicit conflict is declared', () => {
    const mods: ModBundle = {
      version: 1,
      mods: [
        { id: 'base', name: 'Base', version: '1', enabled: true, priority: 0 },
        { id: 'alternate', name: 'Alternate', version: '1', enabled: true, priority: 5, conflicts: ['base'] },
      ],
      patches: [],
    };

    expect(getEnabledModsSorted(mods).map((mod) => mod.id)).toEqual(['alternate']);
    expect(getModLoadDiagnostics(mods).find(({ mod }) => mod.id === 'base')?.reason).toBe('conflicts with "alternate"');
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

  it('validates and applies custom franchise source keys', () => {
    const mods: ModBundle = {
      version: 1,
      mods: [{ id: 'custom-sources', name: 'Custom Sources', version: '1.0.0', enabled: true }],
      patches: [
        {
          id: 'roles',
          modId: 'custom-sources',
          entityType: 'franchiseRoleSet',
          op: 'insert',
          target: 'Custom Saga',
          payload: [{ id: 'lead', name: 'The Lead', importance: 'lead', requiredType: 'actor' }],
        },
        {
          id: 'characters',
          modId: 'custom-sources',
          entityType: 'franchiseCharacterDb',
          op: 'insert',
          target: 'Custom Saga',
          payload: [{ character_id: 'lead', name: 'The Lead', role_template_id: 'lead', importance: 'lead' }],
        },
        {
          id: 'names',
          modId: 'custom-sources',
          entityType: 'parodyCharacterNames',
          op: 'insert',
          target: 'Custom Saga',
          payload: { byCharacterId: { lead: 'The Lead' } },
        },
      ],
    };

    expect(validateModBundle(mods).valid).toBe(true);
    expect(applyPatchesToRecord({}, getPatchesForEntity(mods, 'franchiseRoleSet'))['Custom Saga']).toEqual([
      { id: 'lead', name: 'The Lead', importance: 'lead', requiredType: 'actor' },
    ]);
    expect(applyPatchesToRecord({}, getPatchesForEntity(mods, 'franchiseCharacterDb'))['Custom Saga']).toEqual([
      { character_id: 'lead', name: 'The Lead', role_template_id: 'lead', importance: 'lead' },
    ]);
    expect(applyPatchesToRecord({}, getPatchesForEntity(mods, 'parodyCharacterNames'))['Custom Saga']).toEqual({
      byCharacterId: { lead: 'The Lead' },
    });
  });
});
