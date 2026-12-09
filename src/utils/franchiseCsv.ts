import type { Franchise, Genre } from '@/types/game';
import { parseCsv, toCsv } from '@/utils/csv';

export type FranchiseCsvProfile = Pick<
  Franchise,
  | 'id'
  | 'title'
  | 'originDate'
  | 'creatorStudioId'
  | 'genre'
  | 'tone'
  | 'originMedium'
  | 'inspirationLabel'
  | 'entries'
  | 'status'
  | 'franchiseTags'
  | 'culturalWeight'
  | 'description'
  | 'cost'
>;

export type FranchiseCsvUpdate = Partial<FranchiseCsvProfile> & { id: string };

const headers: Array<keyof FranchiseCsvProfile> = [
  'id',
  'title',
  'originDate',
  'creatorStudioId',
  'genre',
  'tone',
  'originMedium',
  'inspirationLabel',
  'entries',
  'status',
  'franchiseTags',
  'culturalWeight',
  'description',
  'cost',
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
const tones = new Set<Franchise['tone']>(['dark', 'light', 'pulpy', 'serious', 'comedic', 'epic']);
const statuses = new Set<Franchise['status']>(['active', 'dormant', 'rebooted', 'retired']);
const originMedia = new Set<NonNullable<Franchise['originMedium']>>([
  'film',
  'tv',
  'novel',
  'comic',
  'game',
  'toyline',
  'animation',
  'other',
]);

function splitList(value: string): string[] {
  return value.split('|').map((item) => item.trim()).filter(Boolean);
}

function parseDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function serializeFranchiseCsv(profiles: FranchiseCsvProfile[]): string {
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

export function parseFranchiseCsv(text: string): { updates: FranchiseCsvUpdate[]; errors: string[] } {
  const parsed = parseCsv(text);
  const headerNames = new Set(parsed.headers.map((header) => header.toLowerCase()));
  if (!headerNames.has('id')) {
    return { updates: [], errors: ['CSV must include an "id" column'] };
  }

  const errors: string[] = [];
  const updates: FranchiseCsvUpdate[] = [];
  const seenIds = new Set<string>();

  for (const [index, rawRow] of parsed.rows.entries()) {
    const row: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawRow)) row[key.toLowerCase()] = value;

    const rowNumber = index + 2;
    const id = (row.id ?? '').trim();
    if (!id) {
      errors.push(`Row ${rowNumber}: missing "id"`);
      continue;
    }
    if (seenIds.has(id)) {
      errors.push(`Row ${rowNumber}: duplicate franchise id "${id}"`);
      continue;
    }
    seenIds.add(id);

    const update: FranchiseCsvUpdate = { id };
    const rowErrorStart = errors.length;
    if (row.title?.trim()) update.title = row.title.trim();
    if (row.origindate?.trim()) {
      if (parseDate(row.origindate.trim())) update.originDate = row.origindate.trim();
      else errors.push(`Row ${rowNumber}: "originDate" must be a valid YYYY-MM-DD date`);
    }
    if (row.creatorstudioid?.trim()) update.creatorStudioId = row.creatorstudioid.trim();

    if (headerNames.has('genre')) {
      const values = splitList(row.genre ?? '');
      const invalid = values.find((value) => !genres.has(value as Genre));
      if (invalid) errors.push(`Row ${rowNumber}: unsupported genre "${invalid}"`);
      else update.genre = values as Genre[];
    }
    if (row.tone?.trim()) {
      const tone = row.tone.trim();
      if (tones.has(tone as Franchise['tone'])) update.tone = tone as Franchise['tone'];
      else errors.push(`Row ${rowNumber}: unsupported tone "${tone}"`);
    }
    if (headerNames.has('originmedium')) {
      const value = row.originmedium?.trim() ?? '';
      if (!value) update.originMedium = undefined;
      else if (originMedia.has(value as NonNullable<Franchise['originMedium']>)) {
        update.originMedium = value as NonNullable<Franchise['originMedium']>;
      } else {
        errors.push(`Row ${rowNumber}: unsupported origin medium "${value}"`);
      }
    }
    if (headerNames.has('inspirationlabel')) update.inspirationLabel = row.inspirationlabel || undefined;
    if (headerNames.has('entries')) update.entries = splitList(row.entries ?? '');
    if (row.status?.trim()) {
      const status = row.status.trim();
      if (statuses.has(status as Franchise['status'])) update.status = status as Franchise['status'];
      else errors.push(`Row ${rowNumber}: unsupported status "${status}"`);
    }
    if (headerNames.has('franchisetags')) update.franchiseTags = splitList(row.franchisetags ?? '');
    if (headerNames.has('description')) update.description = row.description || undefined;

    for (const [field, min, max] of [
      ['culturalweight', 0, 100],
      ['cost', 0, undefined],
    ] as const) {
      if (!headerNames.has(field) || !row[field]) continue;
      const value = Number(row[field]);
      if (!Number.isFinite(value) || value < min || (max !== undefined && value > max)) {
        errors.push(
          `Row ${rowNumber}: "${field}" must be ${max === undefined ? `at least ${min}` : `between ${min} and ${max}`}`
        );
      } else if (field === 'culturalweight') {
        update.culturalWeight = value;
      } else {
        update.cost = value;
      }
    }

    if (errors.length === rowErrorStart) updates.push(update);
  }

  return { updates: errors.length ? [] : updates, errors };
}
