import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getAwardShowsForYear } from '@/data/AwardsSchedule';
import { getEffectiveFranchiseCharacterDB } from '@/data/FranchiseCharacterDB';
import { getWorldFranchiseCatalog } from '@/data/FranchiseCatalog';
import { getEffectiveParodyCharacterNameMap } from '@/data/ParodyCharacterNames';
import { getEffectiveProviderDeals, getStreamingProviders } from '@/data/ProviderDealsDatabase';
import { getEffectiveStudioProfiles } from '@/data/StudioGenerator';
import { getFestivalOptions } from '@/data/Festivals';
import { MediaSourceGenerator } from '@/data/MediaSourceGenerator';
import { generateInitialTalentPool } from '@/data/WorldGenerator';
import { validateModBundle } from '@/game/modding/validation';
import type { ModBundle } from '@/types/modding';
import { applyPatchesByKey, getPatchesForEntity } from '@/utils/modding';

describe('Real-world film industry mod bundle', () => {
  it('generates a valid, substantial bundle', () => {
    const path = resolve(process.cwd(), 'examples', 'real-world-film-industry.mod.json');
    const bundle = JSON.parse(readFileSync(path, 'utf8')) as ModBundle;
    const validation = validateModBundle(bundle);

    expect(validation.valid).toBe(true);
    expect(bundle.mods).toHaveLength(1);
    expect(bundle.mods[0]?.id).toBe('real-world-film-industry');
    expect(bundle.patches.length).toBeGreaterThanOrEqual(380);

    const counts = bundle.patches.reduce<Record<string, number>>((result, patch) => {
      result[patch.entityType] = (result[patch.entityType] ?? 0) + 1;
      return result;
    }, {});

    expect(counts.talent).toBe(895);
    expect(counts.franchise).toBe(51);
    expect(counts.studioProfile).toBe(38);
    expect(counts.providerDeal).toBe(28);
    expect(counts.awardShow).toBe(18);
  });

  it('uses unique patch ids and real-world entity ids', () => {
    const path = resolve(process.cwd(), 'examples', 'real-world-film-industry.mod.json');
    const bundle = JSON.parse(readFileSync(path, 'utf8')) as ModBundle;
    const ids = bundle.patches.map((patch) => patch.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(bundle.patches.every((patch) => patch.payload !== undefined)).toBe(true);

    const talents = bundle.patches
      .filter((patch) => patch.entityType === 'talent')
      .map((patch) => patch.payload as Record<string, unknown>);
    const timotheeChalamet = talents.find((person) => person.name === 'Timothée Chalamet');
    const merylStreep = talents.find((person) => person.name === 'Meryl Streep');

    expect(timotheeChalamet?.age).toBe(31);
    expect(timotheeChalamet?.contractStatus).toBe('available');
    expect(merylStreep?.age).toBe(77);
    expect(merylStreep?.contractStatus).toBe('available');
    expect(merylStreep?.actingSkills).toBeDefined();

    const subMillionTalent = talents.filter((person) =>
      typeof person.marketValue === 'number' && person.marketValue <= 1000000
    );
    const subMillionActors = subMillionTalent.filter((person) => person.type === 'actor');

    expect(talents.filter((person) => person.type === 'actor')).toHaveLength(576);
    expect(talents.filter((person) => person.type === 'director')).toHaveLength(319);
    expect(talents.filter((person) => person.type === 'actor' && Number(person.age) < 40).length).toBeGreaterThan(240);
    const expandedRosterNames = [
      'Jenna Ortega', 'Zendaya', 'Alia Bhatt', 'Kim Tae-ri', 'Ana de Armas',
      'Nomzamo Mbatha', 'Tara Abboud', 'Davika Hoorne', 'Daniel Kwan',
      'Rose Glass', 'Bi Gan', 'C.J. Obasi', 'Maryam Touzani', 'S. S. Rajamouli',
      'Pedro Pascal', 'Margot Robbie', 'John Boyega', 'Gong Yoo', 'Zhang Ziyi',
      'Priyanka Chopra', 'Shah Rukh Khan', 'Vijay', 'Wagner Moura', 'Mads Mikkelsen',
      'Genevieve Nnaji', 'Hunter Schafer', 'Sreeleela', 'Anaswara Rajan',
      'Ahn Hyo-seop', 'Makoto Shinkai', 'Mani Ratnam', 'Sharmeen Obaid-Chinoy',
      'Tom Holland', 'Hailee Steinfeld', 'Angela Bassett', 'Gong Li', 'Mammootty',
      'Ken Watanabe', 'Funke Akindele', 'Hande Erçel', 'Lily Gladstone',
      'Dafne Keen', 'Mckenna Grace', 'Kit Connor', 'Xochitl Gomez',
      'Paul Thomas Anderson', 'Sofia Coppola', 'Takashi Miike', 'Rajkumar Hirani',
      'Mira Nair', 'Sarah Polley', 'Deepa Mehta',
      'Julia Roberts', 'Jennifer Lawrence', 'Olivia Colman', 'Salma Hayek',
      'Vijay Sethupathi', 'Jun Ji-hyun', 'Jackie Chan', 'Anamaria Vartolomei',
      'Millie Bobby Brown', 'Jacob Tremblay', 'Lee Min-ho', 'Rukmini Vasanth',
      'Martin McDonagh', 'Ann Hui', 'M. Night Shyamalan', 'Kiran Rao',
      'Jafar Panahi', 'Kiyoshi Kurosawa',
      'Matt Bomer', 'Oscar Isaac', 'Julia Garner', 'Emma Mackey', 'Fan Bingbing',
      'Manoj Bajpayee', 'Jackie Appiah', 'Storm Reid', 'Auliʻi Cravalho',
      'Kathryn Bernardo', 'Sajal Aly', 'Steven Soderbergh', 'Pete Docter',
      'Naoko Yamada', 'Walter Salles', 'Mohammad Rasoulof', 'Aparna Sen',
      'Shinichiro Watanabe',
      'Benicio del Toro', 'Kate Winslet', 'Zoe Saldaña', 'Bryan Cranston',
      'Jeremy Strong', 'Vicky Kaushal', 'Madhuri Dixit', 'IU', 'Yang Zi',
      'Nadine Lustre', 'Sola Sobowale', 'Nurgül Yeşilçay', 'Sam Raimi',
      'James Wan', 'Phil Lord', 'Na Hong-jin', 'Tsui Hark', 'Lana Wachowski',
    ];
    const rosterNames = new Set(talents.map((person) => String(person.name)));
    expect(expandedRosterNames.every((name) => rosterNames.has(name))).toBe(true);
    expect(talents.find((person) => person.name === 'Anaswara Rajan')?.age).toBe(24);
    expect(talents.find((person) => person.name === 'Hunter Schafer')?.age).toBe(28);
    expect(talents.find((person) => person.name === 'Mckenna Grace')?.age).toBe(20);
    expect(talents.find((person) => person.name === 'Xochitl Gomez')?.age).toBe(20);
    expect(talents.find((person) => person.name === 'Jacob Tremblay')?.age).toBe(20);
    expect(talents.find((person) => person.name === 'Millie Bobby Brown')?.age).toBe(22);
    expect(talents.find((person) => person.name === 'Chloe Coleman')?.age).toBe(18);
    expect(talents.find((person) => person.name === 'Ariana Greenblatt')?.age).toBe(19);
    expect(talents.every((person) => person.contractStatus === 'available')).toBe(true);
    const replacedDeceasedNames = [
      'Marlon Brando', 'Humphrey Bogart', 'James Stewart', 'Katharine Hepburn',
      'Audrey Hepburn', 'Sidney Poitier', 'Carrie Fisher', 'Alfred Hitchcock',
      'Stanley Kubrick', 'Akira Kurosawa', 'Ingmar Bergman', 'Federico Fellini',
      'Satyajit Ray', 'Jean-Luc Godard', 'Yasujiro Ozu',
    ];
    expect(talents.some((person) => replacedDeceasedNames.includes(String(person.name)))).toBe(false);
    expect(talents.every((person) =>
      typeof person.sourceUrl === 'string' && person.sourceUrl.startsWith('https://en.wikipedia.org/wiki/')
    )).toBe(true);
    expect(talents.every((person) =>
      typeof person.biography === 'string'
      && person.biography.trim().length > 30
      && !/intentionally contains no copied biographical prose/i.test(person.biography)
    )).toBe(true);
    expect(new Set(talents.map((person) => person.biography)).size).toBeGreaterThan(700);
    expect(talents.some((person) =>
      typeof person.name === 'string' && /anonymous|placeholder/i.test(person.name)
    )).toBe(false);
    expect(subMillionTalent.length).toBeGreaterThan(10);
    expect(subMillionTalent.every((person) =>
      typeof person.name === 'string' && !/anonymous|placeholder/i.test(person.name)
    )).toBe(true);
    expect(subMillionActors.length).toBeGreaterThan(10);
    expect(subMillionTalent.every((person) =>
      person.isNotable === true
    )).toBe(true);
    expect(subMillionTalent.some((person) =>
      typeof person.reputation === 'number' && person.reputation <= 50
    )).toBe(true);
    expect(subMillionActors.some((person) =>
      typeof person.marketValue === 'number' && person.marketValue < 500000
    )).toBe(true);
    const gretaLee = talents.find((person) => person.name === 'Greta Lee');
    expect(gretaLee?.reputation).toBeLessThan(80);
    const gretaLeeMarketValue = gretaLee?.marketValue;
    expect(typeof gretaLeeMarketValue).toBe('number');
    if (typeof gretaLeeMarketValue === 'number') {
      expect(gretaLeeMarketValue).toBeGreaterThan(1000000);
    }
  });

  it('balances talent ratings and seeds sourced pre-game film history', () => {
    const path = resolve(process.cwd(), 'examples', 'real-world-film-industry.mod.json');
    const bundle = JSON.parse(readFileSync(path, 'utf8')) as ModBundle;
    const talents = bundle.patches
      .filter((patch) => patch.entityType === 'talent')
      .map((patch) => patch.payload as Record<string, unknown>);
    const median = (values: number[]) => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
    const actors = talents.filter((person) => person.type === 'actor');
    const directors = talents.filter((person) => person.type === 'director');
    const actorReputations = actors.map((person) => Number(person.reputation));
    const directorReputations = directors.map((person) => Number(person.reputation));
    const actorMarketValues = actors.map((person) => Number(person.marketValue));
    const directorMarketValues = directors.map((person) => Number(person.marketValue));
    const filmography = talents.flatMap((person) =>
      Array.isArray(person.filmography) ? person.filmography as Array<Record<string, unknown>> : []
    );
    const awards = talents.flatMap((person) =>
      Array.isArray(person.awards) ? person.awards as Array<Record<string, unknown>> : []
    );
    const tomHolland = talents.find((person) => person.name === 'Tom Holland');
    const tomHollandFilmography = (tomHolland?.filmography ?? []) as Array<Record<string, unknown>>;
    const timothee = talents.find((person) => person.name === 'Timothée Chalamet');
    const actingSkills = Object.values((timothee?.actingSkills ?? {}) as Record<string, number>);

    expect(median(actorReputations)).toBeGreaterThanOrEqual(75);
    expect(median(actorReputations)).toBeLessThanOrEqual(82);
    expect(median(directorReputations)).toBeGreaterThanOrEqual(75);
    expect(median(directorReputations)).toBeLessThanOrEqual(84);
    expect(median(actorMarketValues)).toBeGreaterThan(2000000);
    expect(median(actorMarketValues)).toBeLessThan(4000000);
    expect(median(directorMarketValues)).toBeGreaterThan(4000000);
    expect(median(directorMarketValues)).toBeLessThan(5500000);
    expect(Math.max(...actorMarketValues)).toBeLessThanOrEqual(5000000);
    expect(Math.max(...directorMarketValues)).toBeLessThanOrEqual(8000000);
    expect(new Set(actingSkills).size).toBeGreaterThan(6);

    expect(talents.filter((person) => typeof person.wikidataId === 'string').length).toBeGreaterThan(500);
    expect(filmography.length).toBeGreaterThan(1000);
    expect(awards.length).toBeGreaterThan(80);
    expect(filmography.every((credit) =>
      Number(credit.year) < 2026 && String(credit.sourceUrl).startsWith('https://www.wikidata.org/wiki/Q')
    )).toBe(true);
    expect(awards.every((award) =>
      Number(award.year) < 2026 && String(award.sourceUrl).startsWith('https://www.wikidata.org/wiki/Q')
    )).toBe(true);
    expect(tomHollandFilmography.some((credit) => credit.title === 'Uncharted' && credit.year === 2022)).toBe(true);
  });

  it('loads the mod data into the game-facing catalog selectors', () => {
    const path = resolve(process.cwd(), 'examples', 'real-world-film-industry.mod.json');
    const bundle = JSON.parse(readFileSync(path, 'utf8')) as ModBundle;
    const talentPool = applyPatchesByKey(
      generateInitialTalentPool({ currentYear: 2024 }),
      getPatchesForEntity(bundle, 'talent'),
      (talent) => talent.id
    );
    const franchises = applyPatchesByKey(
      getWorldFranchiseCatalog(999),
      getPatchesForEntity(bundle, 'franchise'),
      (franchise) => franchise.id
    );

    expect(talentPool).toHaveLength(895);
    expect(talentPool.some((talent) => talent.name === 'Timothée Chalamet')).toBe(true);
    expect(talentPool.some((talent) => talent.name === 'Marlon Brando')).toBe(false);
    expect(talentPool.some((talent) => talent.name === 'Meryl Streep')).toBe(true);
    expect(talentPool.some((talent) => talent.id.startsWith('core:'))).toBe(false);
    expect(talentPool.filter((talent) => talent.type === 'actor').slice(0, 20).every((talent) => talent.age < 40)).toBe(true);
    expect(getEffectiveStudioProfiles(bundle)).toHaveLength(38);
    expect(getEffectiveStudioProfiles(bundle).some((studio) => studio.name === 'Studio Ghibli')).toBe(true);
    expect(getEffectiveStudioProfiles(bundle).some((studio) => studio.name === 'Crimson Peak Entertainment')).toBe(false);
    expect(getEffectiveProviderDeals(bundle)).toHaveLength(28);
    expect(getEffectiveProviderDeals(bundle).some((provider) => provider.id === 'iqiyi')).toBe(true);
    expect(getStreamingProviders(bundle).some((provider) => provider.name === 'Netflix')).toBe(true);
    expect(getStreamingProviders(bundle).some((provider) => provider.name === 'StreamFlix')).toBe(false);
    const streamingShares = getStreamingProviders(bundle).reduce((total, provider) => total + provider.marketShare, 0);
    expect(streamingShares).toBe(100);
    const mediaSources = MediaSourceGenerator.generateMediaSources(bundle);
    expect(mediaSources).toHaveLength(12);
    expect(mediaSources.some((source) => source.name === 'Variety')).toBe(true);
    expect(mediaSources.some((source) => source.name === 'Showbiz Ledger')).toBe(false);
    expect(getAwardShowsForYear(2024, bundle)).toHaveLength(18);
    expect(getAwardShowsForYear(2024, bundle).some((show) => show.name === 'César Awards')).toBe(true);
    expect(franchises).toHaveLength(51);
    expect(franchises.some((franchise) => franchise.title === 'Godzilla')).toBe(true);
    expect(franchises.some((franchise) => franchise.title === 'Starlight Rebellion')).toBe(false);
    const festivals = getFestivalOptions(bundle);
    expect(festivals.map((festival) => festival.label)).toEqual([
      'Cannes Film Festival',
      'Sundance Film Festival',
      'Venice International Film Festival',
      'Toronto International Film Festival',
    ]);
    expect(getEffectiveFranchiseCharacterDB(bundle)['One Piece']).toHaveLength(5);
    expect(getEffectiveParodyCharacterNameMap(bundle)['Pokémon']).toBeDefined();
  });

  it('provides franchise-specific named characters and matching role/name mappings', () => {
    const path = resolve(process.cwd(), 'examples', 'real-world-film-industry.mod.json');
    const bundle = JSON.parse(readFileSync(path, 'utf8')) as ModBundle;
    const characterPatches = getPatchesForEntity(bundle, 'franchiseCharacterDb');
    const rolePatches = getPatchesForEntity(bundle, 'franchiseRoleSet');
    const namePatches = getPatchesForEntity(bundle, 'parodyCharacterNames');

    expect(characterPatches).toHaveLength(51);
    for (const patch of characterPatches) {
      const characters = patch.payload as Array<{
        character_id: string;
        name: string;
        role_template_id: string;
        requiredType: string;
      }>;
      const actorCharacters = characters.filter((character) => character.requiredType === 'actor');
      const director = characters.find((character) => character.requiredType === 'director');
      const roles = rolePatches.find((rolePatch) => rolePatch.target === patch.target)?.payload as
        Array<{ id: string; name: string }>;
      const nameMap = namePatches.find((namePatch) => namePatch.target === patch.target)?.payload as {
        byCharacterId: Record<string, string>;
        byTemplateId: Record<string, string>;
      };

      expect(actorCharacters).toHaveLength(4);
      expect(actorCharacters.every((character) =>
        !/^(lead|supporting character|principal antagonist|mentor)$/i.test(character.name)
      )).toBe(true);
      expect(director?.name).toBe('Director');
      expect(roles.map((role) => role.name)).toEqual(characters.map((character) => character.name));
      expect(nameMap.byCharacterId).toEqual(Object.fromEntries(
        characters.map((character) => [character.character_id, character.name])
      ));
      expect(nameMap.byTemplateId).toEqual(Object.fromEntries(
        characters.map((character) => [character.role_template_id, character.name])
      ));
    }

    const starWars = characterPatches.find((patch) => patch.target === 'Star Wars')?.payload as
      Array<{ name: string }>;
    expect(starWars.map((character) => character.name)).toContain('Luke Skywalker');
    expect(starWars.map((character) => character.name)).toContain('Leia Organa');
    expect(starWars.map((character) => character.name)).toContain('Darth Vader');
  });
});
