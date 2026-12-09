import type { Genre } from '@/types/game';
import type { StudioProfile } from '@/data/StudioGenerator';
import { parseCsv, toCsv } from '@/utils/csv';

export type StudioProfileCsvUpdate = Partial<StudioProfile> & { name: string };
export type CompleteStudioProfileCsvUpdate = StudioProfileCsvUpdate & Required<Pick<
  StudioProfile,
  | 'personality'
  | 'budget'
  | 'reputation'
  | 'specialties'
  | 'businessTendency'
  | 'riskTolerance'
  | 'releaseFrequency'
  | 'brandIdentity'
>>;

export function isCompleteStudioProfileCsvUpdate(
  update: StudioProfileCsvUpdate
): update is CompleteStudioProfileCsvUpdate {
  return update.personality !== undefined
    && update.budget !== undefined
    && update.reputation !== undefined
    && update.specialties !== undefined
    && update.businessTendency !== undefined
    && update.riskTolerance !== undefined
    && update.releaseFrequency !== undefined
    && update.brandIdentity !== undefined;
}

const headers: Array<keyof StudioProfile> = [
  'name',
  'personality',
  'budget',
  'reputation',
  'specialties',
  'businessTendency',
  'riskTolerance',
  'releaseFrequency',
  'brandIdentity',
  'biography',
  'foundedYear',
];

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

const riskTolerances = new Set<StudioProfile['riskTolerance']>([
  'conservative',
  'moderate',
  'aggressive',
]);

export function serializeStudioProfileCsv(profiles: StudioProfile[]): string {
  const rows = profiles.map((profile) => {
    const row: Record<string, string> = {};
    for (const header of headers) {
      const value = profile[header];
      row[header] = Array.isArray(value) ? value.join('|') : String(value ?? '');
    }
    return row;
  });
  return toCsv(headers, rows);
}

export function parseStudioProfileCsv(text: string): {
  updates: StudioProfileCsvUpdate[];
  errors: string[];
} {
  const parsed = parseCsv(text);
  const headerNames = new Set(parsed.headers.map((header) => header.toLowerCase()));
  if (!headerNames.has('name')) {
    return { updates: [], errors: ['CSV must include a "name" column'] };
  }

  const errors: string[] = [];
  const updates: StudioProfileCsvUpdate[] = [];
  const seenNames = new Set<string>();

  for (const [index, rawRow] of parsed.rows.entries()) {
    const row: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawRow)) row[key.toLowerCase()] = value;

    const rowNumber = index + 2;
    const name = (row.name ?? '').trim();
    if (!name) {
      errors.push(`Row ${rowNumber}: missing "name"`);
      continue;
    }
    if (seenNames.has(name)) {
      errors.push(`Row ${rowNumber}: duplicate studio name "${name}"`);
      continue;
    }
    seenNames.add(name);

    const update: StudioProfileCsvUpdate = { name };
    const rowErrorStart = errors.length;
    if (row.personality?.trim()) update.personality = row.personality.trim();
    if (row.businesstendency?.trim()) update.businessTendency = row.businesstendency.trim();
    if (row.brandidentity?.trim()) update.brandIdentity = row.brandidentity.trim();
    if (headerNames.has('biography')) update.biography = row.biography || undefined;
    if (headerNames.has('specialties')) {
      const values = (row.specialties ?? '').split('|').map((value) => value.trim()).filter(Boolean);
      const invalid = values.find((value) => !genres.has(value as Genre));
      if (invalid) errors.push(`Row ${rowNumber}: unsupported genre "${invalid}"`);
      else update.specialties = values as Genre[];
    }
    if (row.risktolerance?.trim()) {
      const value = row.risktolerance.trim();
      if (riskTolerances.has(value as StudioProfile['riskTolerance'])) {
        update.riskTolerance = value as StudioProfile['riskTolerance'];
      } else {
        errors.push(`Row ${rowNumber}: unsupported risk tolerance "${value}"`);
      }
    }

    for (const [field, min, max] of [
      ['budget', 0, undefined],
      ['reputation', 0, 100],
      ['releasefrequency', 0, 52],
      ['foundedyear', 0, undefined],
    ] as const) {
      if (!headerNames.has(field)) continue;
      const valueText = row[field]?.trim() ?? '';
      if (!valueText) {
        if (field === 'foundedyear') update.foundedYear = undefined;
        continue;
      }
      const value = Number(valueText);
      if (
        !Number.isFinite(value)
        || value < min
        || (max !== undefined && value > max)
        || (field === 'foundedyear' && !Number.isInteger(value))
      ) {
        const range = max === undefined ? `at least ${min}` : `between ${min} and ${max}`;
        errors.push(`Row ${rowNumber}: "${field}" must be ${range}${field === 'foundedyear' ? ' and an integer' : ''}`);
      } else if (field === 'budget') {
        update.budget = value;
      } else if (field === 'reputation') {
        update.reputation = value;
      } else if (field === 'releasefrequency') {
        update.releaseFrequency = value;
      } else {
        update.foundedYear = value;
      }
    }

    if (errors.length === rowErrorStart) updates.push(update);
  }

  return { updates: errors.length ? [] : updates, errors };
}
