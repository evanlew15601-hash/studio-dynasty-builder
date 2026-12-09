import type { ActingSkills, DirectingSkills, Genre, TalentPerson } from '@/types/game';
import { parseCsv, toCsv } from '@/utils/csv';
import { ACTING_SKILL_LABELS, DIRECTING_SKILL_LABELS } from '@/utils/talentSkills';

export type TalentCsvProfile = Pick<
  TalentPerson,
  | 'id'
  | 'name'
  | 'type'
  | 'age'
  | 'gender'
  | 'race'
  | 'nationality'
  | 'sourceUrl'
  | 'experience'
  | 'reputation'
  | 'marketValue'
  | 'actingSkills'
  | 'directingSkills'
  | 'contractStatus'
  | 'genres'
  | 'specialties'
  | 'traits'
  | 'fame'
  | 'careerStage'
  | 'careerStartYear'
  | 'archetype'
  | 'biography'
>;

export type TalentCsvUpdate = Omit<Partial<TalentCsvProfile>, 'actingSkills' | 'directingSkills'> & {
  id: string;
  actingSkills?: Partial<ActingSkills>;
  directingSkills?: Partial<DirectingSkills>;
};

const headers = [
  'id',
  'name',
  'type',
  'age',
  'gender',
  'race',
  'nationality',
  'sourceUrl',
  'experience',
  'reputation',
  'marketValue',
  ...ACTING_SKILL_LABELS.map(({ key }) => `actingSkills.${key}`),
  ...DIRECTING_SKILL_LABELS.map(({ key }) => `directingSkills.${key}`),
  'contractStatus',
  'genres',
  'specialties',
  'traits',
  'fame',
  'careerStage',
  'careerStartYear',
  'archetype',
  'biography',
];

const genderValues = new Set<NonNullable<TalentPerson['gender']>>(['Male', 'Female']);
const raceValues = new Set<NonNullable<TalentPerson['race']>>([
  'White',
  'Black',
  'Asian',
  'Latino',
  'Middle Eastern',
  'Indigenous',
  'Mixed',
  'Other',
]);
const talentTypes = new Set<TalentPerson['type']>([
  'actor',
  'director',
  'writer',
  'producer',
  'cinematographer',
  'editor',
  'composer',
]);
const contractStatuses = new Set<TalentPerson['contractStatus']>([
  'available',
  'contracted',
  'exclusive',
  'retired',
  'busy',
]);
const careerStages = new Set<NonNullable<TalentPerson['careerStage']>>([
  'unknown',
  'rising',
  'established',
  'veteran',
  'legend',
]);
const genres = new Set<Genre>([
  'action',
  'adventure',
  'comedy',
  'drama',
  'horror',
  'thriller',
  'romance',
  'sci-fi',
  'fantasy',
  'documentary',
  'animation',
  'musical',
  'western',
  'war',
  'biography',
  'crime',
  'mystery',
  'superhero',
  'family',
  'sports',
  'historical',
  'romcom',
  'coming-of-age',
]);

export function serializeTalentCsv(profiles: TalentCsvProfile[]): string {
  const rows = profiles.map((profile) => {
    const row: Record<string, string> = {};
    for (const header of headers) {
      const [skillGroup, skillKey] = header.split('.');
      const value = skillGroup === 'actingSkills'
        ? profile.actingSkills?.[skillKey as keyof ActingSkills]
        : skillGroup === 'directingSkills'
          ? profile.directingSkills?.[skillKey as keyof DirectingSkills]
          : profile[header as keyof TalentCsvProfile];
      row[header] = Array.isArray(value) ? value.join('|') : String(value ?? '');
    }
    return row;
  });
  return toCsv(headers, rows);
}

export function parseTalentCsv(text: string): { updates: TalentCsvUpdate[]; errors: string[] } {
  const parsed = parseCsv(text);
  const headerNames = new Set(parsed.headers.map((header) => header.toLowerCase()));
  if (!headerNames.has('id')) {
    return { updates: [], errors: ['CSV must include an "id" column'] };
  }

  const errors: string[] = [];
  const updates: TalentCsvUpdate[] = [];
  const seenIds = new Set<string>();

  for (const [index, rawRow] of parsed.rows.entries()) {
    const row: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawRow)) row[key.toLowerCase()] = value;

    const id = (row.id ?? '').trim();
    if (!id) {
      errors.push(`Row ${index + 2}: missing "id"`);
      continue;
    }
    if (seenIds.has(id)) {
      errors.push(`Row ${index + 2}: duplicate talent id "${id}"`);
      continue;
    }
    seenIds.add(id);

    const update: TalentCsvUpdate = { id };
    const rowErrorStart = errors.length;
    const parseNumber = (field: string, min: number, max?: number): number | undefined => {
      if (!headerNames.has(field) || !row[field]) return undefined;
      const value = Number(row[field]);
      if (!Number.isFinite(value) || value < min || (max !== undefined && value > max)) {
        const range = max === undefined ? `at least ${min}` : `between ${min} and ${max}`;
        errors.push(`Row ${index + 2}: "${field}" must be ${range}`);
        return undefined;
      }
      return value;
    };

    if (row.name?.trim()) update.name = row.name.trim();

    if (headerNames.has('gender')) {
      const gender = row.gender?.trim();
      if (!gender) update.gender = undefined;
      else if (genderValues.has(gender as NonNullable<TalentPerson['gender']>)) {
        update.gender = gender as NonNullable<TalentPerson['gender']>;
      } else {
        errors.push(`Row ${index + 2}: unsupported gender "${gender}"`);
      }
    }
    if (headerNames.has('race')) {
      const race = row.race?.trim();
      if (!race) update.race = undefined;
      else if (raceValues.has(race as NonNullable<TalentPerson['race']>)) {
        update.race = race as NonNullable<TalentPerson['race']>;
      } else {
        errors.push(`Row ${index + 2}: unsupported race "${race}"`);
      }
    }
    if (headerNames.has('nationality')) update.nationality = row.nationality || undefined;
    if (headerNames.has('sourceurl')) update.sourceUrl = row.sourceurl || undefined;

    if (row.type?.trim()) {
      if (talentTypes.has(row.type.trim() as TalentPerson['type'])) {
        update.type = row.type.trim() as TalentPerson['type'];
      } else {
        errors.push(`Row ${index + 2}: unsupported talent type "${row.type}"`);
      }
    }

    if (row.contractstatus?.trim()) {
      if (contractStatuses.has(row.contractstatus.trim() as TalentPerson['contractStatus'])) {
        update.contractStatus = row.contractstatus.trim() as TalentPerson['contractStatus'];
      } else {
        errors.push(`Row ${index + 2}: unsupported contract status "${row.contractstatus}"`);
      }
    }

    const age = parseNumber('age', 0, 120);
    const experience = parseNumber('experience', 0, 100);
    const reputation = parseNumber('reputation', 0, 100);
    const marketValue = parseNumber('marketvalue', 0);
    const fame = parseNumber('fame', 0, 100);
    const careerStartYear = parseNumber('careerstartyear', 0);
    if (age !== undefined) update.age = age;
    if (experience !== undefined) update.experience = experience;
    if (reputation !== undefined) update.reputation = reputation;
    if (marketValue !== undefined) update.marketValue = marketValue;
    if (fame !== undefined) update.fame = fame;
    if (careerStartYear !== undefined) update.careerStartYear = careerStartYear;
    const actingSkills: Partial<ActingSkills> = {};
    for (const { key } of ACTING_SKILL_LABELS) {
      const field = `actingskills.${key}`.toLowerCase();
      if (!headerNames.has(field)) continue;
      const value = parseNumber(field, 0, 100);
      if (value !== undefined) actingSkills[key] = value;
    }
    if (Object.keys(actingSkills).length) update.actingSkills = actingSkills;

    const directingSkills: Partial<DirectingSkills> = {};
    for (const { key } of DIRECTING_SKILL_LABELS) {
      const field = `directingskills.${key}`.toLowerCase();
      if (!headerNames.has(field)) continue;
      const value = parseNumber(field, 0, 100);
      if (value !== undefined) directingSkills[key] = value;
    }
    if (Object.keys(directingSkills).length) update.directingSkills = directingSkills;

    if (headerNames.has('fame') && !row.fame) update.fame = undefined;
    if (headerNames.has('careerstartyear') && !row.careerstartyear) update.careerStartYear = undefined;

    if (headerNames.has('genres')) {
      const values = (row.genres ?? '').split('|').map((value) => value.trim()).filter(Boolean);
      const invalid = values.filter((value) => !genres.has(value as Genre));
      if (invalid.length) errors.push(`Row ${index + 2}: unsupported genre "${invalid[0]}"`);
      else update.genres = values as Genre[];
    }
    if (headerNames.has('specialties')) {
      const values = (row.specialties ?? '').split('|').map((value) => value.trim()).filter(Boolean);
      const invalid = values.filter((value) => !genres.has(value as Genre));
      if (invalid.length) errors.push(`Row ${index + 2}: unsupported specialty "${invalid[0]}"`);
      else update.specialties = values as Genre[];
    }
    if (headerNames.has('traits')) {
      const values = (row.traits ?? '').split('|').map((value) => value.trim()).filter(Boolean);
      update.traits = values.length ? values : undefined;
    }

    if (row.careerstage?.trim()) {
      if (careerStages.has(row.careerstage.trim() as NonNullable<TalentPerson['careerStage']>)) {
        update.careerStage = row.careerstage.trim() as NonNullable<TalentPerson['careerStage']>;
      } else {
        errors.push(`Row ${index + 2}: unsupported career stage "${row.careerstage}"`);
      }
    } else if (headerNames.has('careerstage')) {
      update.careerStage = undefined;
    }
    if (headerNames.has('archetype')) update.archetype = row.archetype || undefined;
    if (headerNames.has('biography')) update.biography = row.biography || undefined;

    if (errors.length === rowErrorStart) updates.push(update);
  }

  return { updates: errors.length ? [] : updates, errors };
}
