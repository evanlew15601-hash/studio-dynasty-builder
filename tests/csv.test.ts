import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '@/utils/csv';
import { parseFranchiseCsv, serializeFranchiseCsv } from '@/utils/franchiseCsv';
import {
  isCompleteStudioProfileCsvUpdate,
  parseStudioProfileCsv,
  serializeStudioProfileCsv,
} from '@/utils/studioProfileCsv';
import { parseTalentCsv, serializeTalentCsv } from '@/utils/talentCsv';
import { parseAwardShowCsv, serializeAwardShowCsv } from '@/utils/awardShowCsv';
import { parseProviderDealCsv, serializeProviderDealCsv } from '@/utils/providerDealCsv';
import { parseMediaTemplateCsv, serializeMediaTemplateCsv } from '@/utils/mediaTemplateCsv';
import {
  parseFranchiseCharacterCsv,
  serializeFranchiseCharacterCsv,
} from '@/utils/franchiseCharacterCsv';
import { parseParodyNameCsv, serializeParodyNameCsv } from '@/utils/parodyNameCsv';
import { parseFranchiseRoleCsv, serializeFranchiseRoleCsv } from '@/utils/franchiseRoleCsv';

describe('csv utils', () => {
  it('roundtrips with quotes and commas', () => {
    const headers = ['id', 'name', 'notes'];
    const csv = toCsv(headers, [
      { id: '1', name: 'Hello, world', notes: 'He said "hi"' },
      { id: '2', name: 'Plain', notes: 'line1\nline2' },
    ]);

    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(headers);
    expect(parsed.rows).toEqual([
      { id: '1', name: 'Hello, world', notes: 'He said "hi"' },
      { id: '2', name: 'Plain', notes: 'line1\nline2' },
    ]);
  });

  it('roundtrips editable talent fields and validates imported values atomically', () => {
    const csv = serializeTalentCsv([{
      id: 'talent-1',
      name: 'Taylor, Morgan',
      type: 'actor',
      age: 35,
      gender: 'Female',
      race: 'Mixed',
      nationality: 'Canadian',
      sourceUrl: 'https://en.wikipedia.org/wiki/Taylor_Morgan',
      experience: 12,
      reputation: 75,
      marketValue: 4_000_000,
      actingSkills: {
        dramaticRange: 80,
        emotionalDepth: 81,
        subtlety: 82,
        comedicTiming: 83,
        physicality: 84,
        improvisation: 85,
        voiceAndDiction: 86,
        chemistry: 87,
        screenPresence: 88,
        consistency: 89,
        professionalism: 90,
        genreVersatility: 91,
      },
      contractStatus: 'available',
      genres: ['drama', 'comedy'],
      specialties: ['drama'],
      traits: ['versatile', 'reliable'],
      fame: 80,
      careerStage: 'established',
      careerStartYear: 2011,
      archetype: 'character actor',
      biography: 'A "strong" performer.',
    }]);

    const parsed = parseTalentCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.updates).toEqual([{
      id: 'talent-1',
      name: 'Taylor, Morgan',
      type: 'actor',
      age: 35,
      gender: 'Female',
      race: 'Mixed',
      nationality: 'Canadian',
      sourceUrl: 'https://en.wikipedia.org/wiki/Taylor_Morgan',
      experience: 12,
      reputation: 75,
      marketValue: 4_000_000,
      actingSkills: {
        dramaticRange: 80,
        emotionalDepth: 81,
        subtlety: 82,
        comedicTiming: 83,
        physicality: 84,
        improvisation: 85,
        voiceAndDiction: 86,
        chemistry: 87,
        screenPresence: 88,
        consistency: 89,
        professionalism: 90,
        genreVersatility: 91,
      },
      contractStatus: 'available',
      genres: ['drama', 'comedy'],
      specialties: ['drama'],
      traits: ['versatile', 'reliable'],
      fame: 80,
      careerStage: 'established',
      careerStartYear: 2011,
      archetype: 'character actor',
      biography: 'A "strong" performer.',
    }]);

    const invalid = parseTalentCsv(
      'id,age,genres,actingSkills.dramaticRange\ntalent-2,200,unknown-genre,101'
    );
    expect(invalid.updates).toEqual([]);
    expect(invalid.errors).toContain('Row 2: "age" must be between 0 and 120');
    expect(invalid.errors).toContain('Row 2: unsupported genre "unknown-genre"');
    expect(invalid.errors).toContain('Row 2: "actingskills.dramaticrange" must be between 0 and 100');
  });

  it('roundtrips franchise catalogs and rejects invalid rows atomically', () => {
    const csv = serializeFranchiseCsv([{
      id: 'franchise-1',
      title: 'The Great Saga',
      originDate: '2001-02-03',
      creatorStudioId: 'studio-1',
      genre: ['adventure', 'fantasy'],
      tone: 'epic',
      originMedium: 'novel',
      inspirationLabel: 'Classic novels',
      entries: ['film-1', 'film-2'],
      status: 'active',
      franchiseTags: ['legacy', 'flagship'],
      culturalWeight: 82,
      description: 'A "large", connected world.',
      cost: 12_000_000,
    }]);

    const parsed = parseFranchiseCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.updates).toEqual([{
      id: 'franchise-1',
      title: 'The Great Saga',
      originDate: '2001-02-03',
      creatorStudioId: 'studio-1',
      genre: ['adventure', 'fantasy'],
      tone: 'epic',
      originMedium: 'novel',
      inspirationLabel: 'Classic novels',
      entries: ['film-1', 'film-2'],
      status: 'active',
      franchiseTags: ['legacy', 'flagship'],
      culturalWeight: 82,
      description: 'A "large", connected world.',
      cost: 12_000_000,
    }]);

    const invalid = parseFranchiseCsv(
      'id,originDate,genre,culturalWeight\nfranchise-2,2025-02-30,not-a-genre,101'
    );
    expect(invalid.updates).toEqual([]);
    expect(invalid.errors).toContain('Row 2: "originDate" must be a valid YYYY-MM-DD date');
    expect(invalid.errors).toContain('Row 2: unsupported genre "not-a-genre"');
    expect(invalid.errors).toContain('Row 2: "culturalweight" must be between 0 and 100');
  });

  it('roundtrips studio profiles and rejects invalid rows atomically', () => {
    const csv = serializeStudioProfileCsv([{
      name: 'Northstar, Pictures',
      personality: 'Patient storytellers',
      budget: 75_000_000,
      reputation: 82,
      specialties: ['drama', 'historical'],
      businessTendency: 'Prestige projects',
      riskTolerance: 'conservative',
      releaseFrequency: 5,
      brandIdentity: 'Warm, character-first films',
      biography: 'Founded in 1984.',
      foundedYear: 1984,
    }]);

    const parsed = parseStudioProfileCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(isCompleteStudioProfileCsvUpdate(parsed.updates[0])).toBe(true);
    expect(isCompleteStudioProfileCsvUpdate({ name: 'Incomplete Studio' })).toBe(false);
    expect(parsed.updates).toEqual([{
      name: 'Northstar, Pictures',
      personality: 'Patient storytellers',
      budget: 75_000_000,
      reputation: 82,
      specialties: ['drama', 'historical'],
      businessTendency: 'Prestige projects',
      riskTolerance: 'conservative',
      releaseFrequency: 5,
      brandIdentity: 'Warm, character-first films',
      biography: 'Founded in 1984.',
      foundedYear: 1984,
    }]);

    const invalid = parseStudioProfileCsv(
      'name,reputation,specialties,releaseFrequency\nStudio,101,unknown-genre,53'
    );
    expect(invalid.updates).toEqual([]);
    expect(invalid.errors).toContain('Row 2: unsupported genre "unknown-genre"');
    expect(invalid.errors).toContain('Row 2: "reputation" must be between 0 and 100');
    expect(invalid.errors).toContain('Row 2: "releasefrequency" must be between 0 and 52');
  });

  it('roundtrips award shows and category eligibility with atomic validation', () => {
    const csv = serializeAwardShowCsv([{
      id: 'cinema-awards',
      name: 'Cinema Awards',
      medium: 'film',
      nominationWeek: 3,
      ceremonyWeek: 8,
      cooldownWeeks: 1,
      eligibilityCutoffWeek: 7,
      prestige: 6,
      momentumBonus: 8,
      categories: [
        {
          id: 'best-picture',
          name: 'Best Picture',
          awardKind: 'studio',
          eligibility: {
            projectTypes: ['feature'],
            genres: ['drama', 'comedy'],
            requireAnimation: false,
          },
          bias: 2,
        },
        {
          id: 'best-director',
          name: 'Best Director',
          awardKind: 'talent',
          talent: { type: 'director', gender: 'Female', supporting: false },
        },
      ],
    }]);

    const parsed = parseAwardShowCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.shows).toEqual([{
      id: 'cinema-awards',
      name: 'Cinema Awards',
      medium: 'film',
      nominationWeek: 3,
      ceremonyWeek: 8,
      cooldownWeeks: 1,
      eligibilityCutoffWeek: 7,
      prestige: 6,
      momentumBonus: 8,
      categories: [
        {
          id: 'best-picture',
          name: 'Best Picture',
          awardKind: 'studio',
          eligibility: {
            projectTypes: ['feature'],
            genres: ['drama', 'comedy'],
            requireAnimation: false,
          },
          bias: 2,
        },
        {
          id: 'best-director',
          name: 'Best Director',
          awardKind: 'talent',
          talent: { type: 'director', gender: 'Female', supporting: false },
        },
      ],
    }]);

    const invalid = parseAwardShowCsv(
      'id,name,medium,nominationWeek,ceremonyWeek,cooldownWeeks,eligibilityCutoffWeek,prestige,momentumBonus,category.id,category.name,category.awardKind,category.eligibility.genres\n' +
      'cinema-awards,Cinema Awards,film,3,8,1,7,6,8,best-picture,Best Picture,studio,unknown-genre'
    );
    expect(invalid.shows).toEqual([]);
    expect(invalid.errors).toContain('Row 2: unsupported genre "unknown-genre"');
  });

  it('roundtrips provider deal profiles and validates all deal fields atomically', () => {
    const csv = serializeProviderDealCsv([{
      id: 'streamflix',
      dealKind: 'streaming',
      name: 'StreamFlix Plus',
      color: 'bg-red-700',
      marketShare: 24,
      averageRate: 3_000_000,
      bonusMultiplier: 1.25,
      requirements: {
        minQuality: 60,
        minBudget: 10_000_000,
        preferredGenres: ['drama', 'thriller'],
      },
      expectations: {
        viewersPerShare: 1_100_000,
        completionRate: 70,
        subscriberGrowthRate: 0.06,
      },
    }]);

    const parsed = parseProviderDealCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.updates).toEqual([{
      id: 'streamflix',
      dealKind: 'streaming',
      name: 'StreamFlix Plus',
      color: 'bg-red-700',
      marketShare: 24,
      averageRate: 3_000_000,
      bonusMultiplier: 1.25,
      requirements: {
        minQuality: 60,
        minBudget: 10_000_000,
        preferredGenres: ['drama', 'thriller'],
      },
      expectations: {
        viewersPerShare: 1_100_000,
        completionRate: 70,
        subscriberGrowthRate: 0.06,
      },
    }]);

    const invalid = parseProviderDealCsv(
      'id,marketShare,requirements.minQuality,requirements.preferredGenres\nstreamflix,101,101,unknown-genre'
    );
    expect(invalid.updates).toEqual([]);
    expect(invalid.errors).toContain('Row 2: "marketshare" must be between 0 and 100');
    expect(invalid.errors).toContain('Row 2: "requirements.minquality" must be between 0 and 100');
    expect(invalid.errors).toContain('Row 2: unsupported genre "unknown-genre"');

    const clearedOptions = parseProviderDealCsv(
      'id,requirements.minBudget,requirements.preferredGenres\nstreamflix,,'
    );
    expect(clearedOptions.updates).toEqual([{
      id: 'streamflix',
      requirements: { minBudget: undefined, preferredGenres: undefined },
    }]);
  });

  it('roundtrips ordered media templates and validates duplicate order rows atomically', () => {
    const csv = serializeMediaTemplateCsv([
      {
        type: 'headline',
        key: 'casting_announcement',
        templates: ['Cast, crew, and {FilmTitle}', 'A "quoted" {ActorName}\njoins {FilmTitle}'],
      },
      { type: 'content', key: 'casting_announcement', templates: ['{StudioName} announces {ActorName}.'] },
      { type: 'headline', key: 'empty_event', templates: [] },
    ]);

    const parsed = parseMediaTemplateCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.groups).toEqual([
      {
        type: 'headline',
        key: 'casting_announcement',
        templates: ['Cast, crew, and {FilmTitle}', 'A "quoted" {ActorName}\njoins {FilmTitle}'],
      },
      { type: 'headline', key: 'empty_event', templates: [] },
      { type: 'content', key: 'casting_announcement', templates: ['{StudioName} announces {ActorName}.'] },
    ]);

    const invalid = parseMediaTemplateCsv(
      'type,key,order,text\nheadline,release,1,First\nheadline,release,1,Duplicate'
    );
    expect(invalid.groups).toEqual([]);
    expect(invalid.errors).toContain('Row 3: duplicate order 1 for "release"');
  });

  it('roundtrips franchise character rows and rejects invalid entries atomically', () => {
    const csv = serializeFranchiseCharacterCsv([{
      character_id: 'char-hero',
      name: 'Hero Pilot',
      role_template_id: 'lead-hero',
      traits: ['brave', 'skilled'],
      is_mandatory: false,
      description: 'A reluctant pilot.',
      importance: 'lead',
      requiredType: 'actor',
      ageRange: [20, 45],
    }]);

    const parsed = parseFranchiseCharacterCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.characters).toEqual([{
      character_id: 'char-hero',
      name: 'Hero Pilot',
      role_template_id: 'lead-hero',
      traits: ['brave', 'skilled'],
      is_mandatory: false,
      description: 'A reluctant pilot.',
      importance: 'lead',
      requiredType: 'actor',
      ageRange: [20, 45],
    }]);

    const invalid = parseFranchiseCharacterCsv(
      'character_id,name,role_template_id,importance,requiredType,is_mandatory,ageMin,ageMax\n' +
      'char-hero,Hero,lead-hero,lead,unknown,true,50,20'
    );
    expect(invalid.characters).toEqual([]);
    expect(invalid.errors).toContain('Row 2: unsupported required type "unknown"');
    expect(invalid.errors).toContain('Row 2: age range must have integer bounds from 0 to 120, with minimum no greater than maximum');
  });

  it('roundtrips parody name maps and validates duplicate keys atomically', () => {
    const csv = serializeParodyNameCsv({
      byCharacterId: {
        'character,one': 'A "quoted" name',
        char_two: 'Second Character',
      },
      byTemplateId: {},
    });

    const parsed = parseParodyNameCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.entry).toEqual({
      byCharacterId: {
        'character,one': 'A "quoted" name',
        char_two: 'Second Character',
      },
      byTemplateId: {},
    });

    const invalid = parseParodyNameCsv(
      'mapType,key,value\nbyCharacterId,hero,First Name\nbyCharacterId,hero,Duplicate Name'
    );
    expect(invalid.entry).toEqual({});
    expect(invalid.errors).toContain('Row 3: duplicate key "hero" in "byCharacterId"');
  });

  it('roundtrips ordered franchise roles and validates relationship data atomically', () => {
    const csv = serializeFranchiseRoleCsv([{
      id: 'hero',
      name: 'Hero Pilot',
      importance: 'lead',
      requiredType: 'actor',
      ageRange: [20, 45],
      requiredGender: 'Female',
      requiredRace: 'Mixed',
      requiredNationality: 'Canadian',
      traits: ['brave', 'skilled'],
      description: 'A reluctant pilot.',
      relationships: [{ characterId: 'mentor', relationship: 'teacher' }],
    }]);

    const parsed = parseFranchiseRoleCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.roles).toEqual([{
      id: 'hero',
      name: 'Hero Pilot',
      importance: 'lead',
      requiredType: 'actor',
      ageRange: [20, 45],
      requiredGender: 'Female',
      requiredRace: 'Mixed',
      requiredNationality: 'Canadian',
      traits: ['brave', 'skilled'],
      description: 'A reluctant pilot.',
      portraitFile: undefined,
      relationships: [{ characterId: 'mentor', relationship: 'teacher' }],
    }]);
    expect(
      parseFranchiseRoleCsv('order,id,name,importance\n2,second,Second,supporting\n1,first,First,lead')
        .roles.map((role) => role.id)
    ).toEqual(['first', 'second']);

    const invalid = parseFranchiseRoleCsv(
      'order,id,name,importance,relationships\n1,hero,Hero,lead,not-json'
    );
    expect(invalid.roles).toEqual([]);
    expect(invalid.errors).toContain('Row 2: "relationships" must contain valid JSON');
  });
});
