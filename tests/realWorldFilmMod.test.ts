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

    expect(counts.talent).toBe(250);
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
    const marlonBrando = talents.find((person) => person.name === 'Marlon Brando');
    const merylStreep = talents.find((person) => person.name === 'Meryl Streep');

    expect(marlonBrando?.age).toBe(100);
    expect(marlonBrando?.contractStatus).toBe('retired');
    expect(merylStreep?.age).toBe(75);
    expect(merylStreep?.contractStatus).toBe('available');
    expect(merylStreep?.actingSkills).toBeDefined();

    const subMillionTalent = talents.filter((person) =>
      typeof person.marketValue === 'number' && person.marketValue <= 1000000
    );
    const subMillionActors = subMillionTalent.filter((person) => person.type === 'actor');
    const subMillionDirectors = subMillionTalent.filter((person) => person.type === 'director');

    expect(talents.filter((person) => person.type === 'actor')).toHaveLength(150);
    expect(talents.filter((person) => person.type === 'director')).toHaveLength(100);
    expect(talents.every((person) =>
      typeof person.sourceUrl === 'string' && person.sourceUrl.startsWith('https://en.wikipedia.org/wiki/')
    )).toBe(true);
    expect(talents.some((person) =>
      typeof person.name === 'string' && /anonymous|placeholder/i.test(person.name)
    )).toBe(false);
    expect(subMillionTalent).toHaveLength(69);
    expect(subMillionTalent.every((person) =>
      typeof person.name === 'string' && !/anonymous|placeholder/i.test(person.name)
    )).toBe(true);
    expect(subMillionActors).toHaveLength(49);
    expect(subMillionDirectors).toHaveLength(20);
    expect(subMillionTalent.every((person) =>
      person.isNotable === true
    )).toBe(true);
    expect(subMillionTalent.every((person) =>
      typeof person.reputation === 'number' && person.reputation >= 35 && person.reputation <= 60
    )).toBe(true);
    expect(subMillionTalent.some((person) =>
      typeof person.marketValue === 'number' && person.marketValue < 300000
    )).toBe(true);
    const gretaLee = talents.find((person) => person.name === 'Greta Lee');
    expect(gretaLee?.reputation).toBeLessThan(80);
    const gretaLeeMarketValue = gretaLee?.marketValue;
    expect(typeof gretaLeeMarketValue).toBe('number');
    if (typeof gretaLeeMarketValue === 'number') {
      expect(gretaLeeMarketValue).toBeGreaterThan(1000000);
    }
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

    expect(talentPool).toHaveLength(250);
    expect(talentPool.some((talent) => talent.name === 'Marlon Brando')).toBe(true);
    expect(talentPool.some((talent) => talent.name === 'Meryl Streep')).toBe(true);
    expect(talentPool.some((talent) => talent.id.startsWith('core:'))).toBe(false);
    expect(getEffectiveStudioProfiles(bundle)).toHaveLength(38);
    expect(getEffectiveStudioProfiles(bundle).some((studio) => studio.name === 'Studio Ghibli')).toBe(true);
    expect(getEffectiveStudioProfiles(bundle).some((studio) => studio.name === 'Crimson Peak Entertainment')).toBe(false);
    expect(getEffectiveProviderDeals(bundle)).toHaveLength(28);
    expect(getEffectiveProviderDeals(bundle).some((provider) => provider.id === 'iqiyi')).toBe(true);
    expect(getStreamingProviders(bundle).some((provider) => provider.name === 'Netflix')).toBe(true);
    expect(getStreamingProviders(bundle).some((provider) => provider.name === 'StreamFlix')).toBe(false);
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
