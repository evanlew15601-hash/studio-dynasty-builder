import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Franchise, GameState, Script } from '@/types/game';
import type { ModBundle } from '@/types/modding';
import { importRolesForScript } from '@/utils/roleImport';

let mockedBundle: ModBundle | null = null;

vi.mock('@/utils/moddingStore', async (importOriginal) => {
  const actual: any = await importOriginal();

  return {
    ...actual,
    getModBundle: () => mockedBundle ?? actual.getModBundle(),
  };
});

function makeBaseGameState(overrides: Partial<GameState> = {}): GameState {
  return {
    studio: {
      id: 'studio-1',
      name: 'Test Studio',
      reputation: 50,
      budget: 100_000_000,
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
    franchises: [],
    publicDomainIPs: [],
    ...overrides,
  };
}

function makeBaseScript(overrides: Partial<Script> = {}): Script {
  return {
    id: 'script-1',
    title: 'Space Saga',
    genre: 'sci-fi',
    logline: 'A farm kid discovers the stars.',
    writer: 'Test Writer',
    pages: 110,
    quality: 70,
    budget: 10_000_000,
    developmentStage: 'polish',
    themes: [],
    targetAudience: 'general',
    estimatedRuntime: 120,
    characteristics: {
      tone: 'balanced',
      pacing: 'steady',
      dialogue: 'naturalistic',
      visualStyle: 'realistic',
      commercialAppeal: 7,
      criticalPotential: 6,
      cgiIntensity: 'moderate',
    },
    ...overrides,
  };
}

describe('importRolesForScript', () => {
  afterEach(() => {
    mockedBundle = null;
    vi.restoreAllMocks();
  });

  it('imports franchise roles via parodySource DB and applies recognizable names', () => {
    vi.spyOn(Date, 'now').mockReturnValue(123);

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

    const gameState = makeBaseGameState({ franchises: [franchise] });

    const script = makeBaseScript({
      sourceType: 'franchise',
      franchiseId: franchise.id,
      characters: [],
    });

    const imported = importRolesForScript(script, gameState);

    expect(imported.some((c) => c.franchiseCharacterId === 'char_hero_pilot' && c.name === 'Luke Starwalker')).toBe(true);
    expect(imported.some((c) => c.requiredType === 'director')).toBe(true);
    expect(imported.some((c) => c.importance === 'minor')).toBe(true);

    const importedAgain = importRolesForScript({ ...script, characters: imported }, gameState);
    expect(importedAgain).toHaveLength(imported.length);
  });

  it('imports the real-world mod franchise cast using its canonical character names', () => {
    const bundlePath = resolve(process.cwd(), 'examples', 'real-world-film-industry.mod.json');
    mockedBundle = JSON.parse(readFileSync(bundlePath, 'utf8')) as ModBundle;

    const franchise: Franchise = {
      id: 'rw-star-wars',
      title: 'Star Wars',
      originDate: '1977-05-25',
      creatorStudioId: 'lucasfilm-disney',
      genre: ['sci-fi'],
      tone: 'epic',
      parodySource: 'Star Wars',
      entries: [],
      status: 'active',
      franchiseTags: [],
      culturalWeight: 88,
      cost: 50_000_000,
    };
    const gameState = makeBaseGameState({ franchises: [franchise] });
    const script = makeBaseScript({
      sourceType: 'franchise',
      franchiseId: franchise.id,
      characters: [],
    });

    const imported = importRolesForScript(script, gameState);
    const importedNames = imported.map((character) => character.name);

    expect(importedNames).toContain('Luke Skywalker');
    expect(importedNames).toContain('Leia Organa');
    expect(importedNames).toContain('Darth Vader');
    expect(importedNames).not.toContain('Lead');
  });

  it('applies modded parody name mappings when importing franchise roles', () => {
    vi.spyOn(Date, 'now').mockReturnValue(234);

    mockedBundle = {
      version: 1,
      mods: [{ id: 'names-mod', name: 'names-mod', version: '1.0.0', enabled: true, priority: 0 }],
      patches: [
        {
          id: 'p-1',
          modId: 'names-mod',
          entityType: 'parodyCharacterNames',
          op: 'update',
          target: 'Star Saga',
          payload: {
            byCharacterId: {
              char_hero_pilot: 'Luke Patchwalker',
            },
          },
        },
      ],
    };

    const franchise: Franchise = {
      id: 'f-2',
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

    const gameState = makeBaseGameState({ franchises: [franchise] });

    const script = makeBaseScript({
      sourceType: 'franchise',
      franchiseId: franchise.id,
      characters: [],
    });

    const imported = importRolesForScript(script, gameState);
    expect(imported.some((c) => c.franchiseCharacterId === 'char_hero_pilot' && c.name === 'Luke Patchwalker')).toBe(true);
  });

  it('merges imported roles with existing localOverrides and assignedTalentId', () => {
    vi.spyOn(Date, 'now').mockReturnValue(456);

    const franchise: Franchise = {
      id: 'f-3',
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

    const gameState = makeBaseGameState({ franchises: [franchise] });

    const script = makeBaseScript({
      sourceType: 'franchise',
      franchiseId: franchise.id,
      characters: [
        {
          id: 'hero-custom-id',
          name: 'Luke Starwalker',
          importance: 'lead',
          requiredType: 'actor',
          franchiseId: franchise.id,
          franchiseCharacterId: 'char_hero_pilot',
          locked: true,
          assignedTalentId: 'talent-1',
          localOverrides: {
            name: 'My Luke',
            description: 'A custom description',
          },
        },
      ],
    });

    const imported = importRolesForScript(script, gameState);
    const hero = imported.find((c) => c.franchiseCharacterId === 'char_hero_pilot');

    expect(hero).toBeTruthy();
    expect(hero?.id).toBe('hero-custom-id');
    expect(hero?.name).toBe('My Luke');
    expect(hero?.description).toBe('A custom description');
    expect(hero?.assignedTalentId).toBe('talent-1');
    expect(hero?.locked).toBe(true);
  });

  it('imports public-domain suggested roles idempotently (no duplicates on re-import)', () => {
    vi.spyOn(Date, 'now').mockReturnValue(789);

    const gameState = makeBaseGameState({
      publicDomainIPs: [
        {
          id: 'pd-1',
          name: 'Sherlock Holmes',
          domainType: 'literature',
          dateEnteredDomain: '1920-01-01',
          coreElements: ['Detective', 'London'],
          genreFlexibility: ['mystery'],
          notableAdaptations: [],
          reputationScore: 90,
          cost: 0,
          suggestedCharacters: [
            {
              id: 'detective',
              name: 'Detective',
              importance: 'lead',
              description: 'Brilliant detective protagonist',
              requiredType: 'actor',
              ageRange: [25, 55],
            },
          ],
        },
      ],
    });

    const script = makeBaseScript({
      sourceType: 'public-domain',
      franchiseId: 'public-domain-franchise-pd-1',
      publicDomainId: 'pd-1',
      characters: [],
    });

    const imported = importRolesForScript(script, gameState);

    const detective = imported.find((c) => c.franchiseCharacterId === 'detective');
    expect(detective?.importance).toBe('lead');
    expect(detective?.franchiseId).toBe('public-domain-franchise-pd-1');
    expect(imported.some((c) => c.requiredType === 'director')).toBe(true);
    expect(imported.some((c) => c.importance === 'minor')).toBe(true);

    const importedAgain = importRolesForScript({ ...script, characters: imported }, gameState);
    expect(importedAgain).toHaveLength(imported.length);
  });

  it('imports active franchise character library entries and excludes retired or deceased canon entries', () => {
    const franchise: Franchise = {
      id: 'f-library',
      title: 'Library Saga',
      originDate: '2024-01-01',
      creatorStudioId: 'studio-1',
      genre: ['drama'],
      tone: 'serious',
      entries: [],
      status: 'active',
      franchiseTags: [],
      culturalWeight: 50,
      cost: 0,
      characterLibrary: [
        {
          characterId: 'active-hero',
          name: 'Mara Vale',
          ageRange: [30, 40],
          gender: 'Female',
          description: 'Continuing protagonist',
          narrativeImportance: 'lead',
          recurrencePotential: 95,
          status: 'active',
          appearances: ['p-1'],
        },
        {
          characterId: 'dead-mentor',
          name: 'Elias Reed',
          ageRange: [60, 75],
          gender: 'Male',
          description: 'Canonically dead mentor',
          narrativeImportance: 'supporting',
          recurrencePotential: 50,
          status: 'deceased',
          appearances: ['p-1'],
        },
      ],
    };

    const gameState = makeBaseGameState({ franchises: [franchise] });
    const script = makeBaseScript({
      sourceType: 'franchise',
      franchiseId: franchise.id,
      characters: [],
    });

    const imported = importRolesForScript(script, gameState);

    expect(imported.some((c) => c.franchiseCharacterId === 'active-hero' && c.name === 'Mara Vale')).toBe(true);
    expect(imported.some((c) => c.franchiseCharacterId === 'dead-mentor')).toBe(false);
  });

  it('keeps curated franchise roles in sync with the character library and imports added canon characters', () => {
    const franchise: Franchise = {
      id: 'f-library-db',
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
      characterLibrary: [
        {
          characterId: 'char_hero_pilot',
          name: 'Captain Mara Vale',
          ageRange: [35, 45],
          gender: 'Female',
          description: 'Library-updated franchise lead.',
          narrativeImportance: 'lead',
          recurrencePotential: 99,
          status: 'active',
          appearances: ['p-1'],
        },
        {
          characterId: 'char_wise_mentor',
          name: 'Retired Mentor',
          ageRange: [65, 80],
          gender: 'Male',
          description: 'Retired from the franchise.',
          narrativeImportance: 'supporting',
          recurrencePotential: 30,
          status: 'retired',
          appearances: ['p-1'],
        },
        {
          characterId: 'char_new_ally',
          name: 'Nora Cross',
          ageRange: [28, 38],
          gender: 'Female',
          description: 'Original ally introduced in the previous installment.',
          narrativeImportance: 'supporting',
          recurrencePotential: 85,
          status: 'active',
          appearances: ['p-1'],
        },
      ],
    };

    const gameState = makeBaseGameState({ franchises: [franchise] });
    const script = makeBaseScript({
      sourceType: 'franchise',
      franchiseId: franchise.id,
      characters: [],
    });

    const imported = importRolesForScript(script, gameState);

    const hero = imported.find((c) => c.franchiseCharacterId === 'char_hero_pilot');
    expect(hero?.name).toBe('Captain Mara Vale');
    expect(hero?.description).toBe('Library-updated franchise lead.');
    expect(hero?.requiredGender).toBe('Female');
    expect(imported.some((c) => c.franchiseCharacterId === 'char_wise_mentor')).toBe(false);
    expect(imported.some((c) => c.franchiseCharacterId === 'char_new_ally' && c.name === 'Nora Cross')).toBe(true);
    expect(imported.some((c) => c.requiredType === 'director')).toBe(true);
  });
});
