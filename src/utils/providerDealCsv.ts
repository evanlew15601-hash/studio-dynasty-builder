import { PROVIDER_DEALS, type ProviderDealProfile, type ProviderId } from '@/data/ProviderDealsDatabase';
import type { Genre } from '@/types/game';
import { parseCsv, toCsv } from '@/utils/csv';

export type ProviderDealCsvUpdate = Omit<
  Partial<ProviderDealProfile>,
  'id' | 'requirements' | 'expectations'
> & {
  id: ProviderId;
  requirements?: Partial<ProviderDealProfile['requirements']>;
  expectations?: Partial<ProviderDealProfile['expectations']>;
};

const headers = [
  'id',
  'dealKind',
  'name',
  'color',
  'marketShare',
  'averageRate',
  'bonusMultiplier',
  'requirements.minQuality',
  'requirements.minBudget',
  'requirements.preferredGenres',
  'expectations.viewersPerShare',
  'expectations.completionRate',
  'expectations.subscriberGrowthRate',
];

const providerIds = new Set(PROVIDER_DEALS.map((provider) => provider.id));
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

export function serializeProviderDealCsv(profiles: ProviderDealProfile[]): string {
  const rows = profiles.map((profile) => ({
    id: profile.id,
    dealKind: profile.dealKind,
    name: profile.name,
    color: profile.color,
    marketShare: String(profile.marketShare),
    averageRate: String(profile.averageRate),
    bonusMultiplier: String(profile.bonusMultiplier),
    'requirements.minQuality': String(profile.requirements.minQuality),
    'requirements.minBudget': profile.requirements.minBudget === undefined ? '' : String(profile.requirements.minBudget),
    'requirements.preferredGenres': profile.requirements.preferredGenres?.join('|') ?? '',
    'expectations.viewersPerShare': String(profile.expectations.viewersPerShare),
    'expectations.completionRate': String(profile.expectations.completionRate),
    'expectations.subscriberGrowthRate': String(profile.expectations.subscriberGrowthRate),
  }));
  return toCsv(headers, rows);
}

export function parseProviderDealCsv(text: string): {
  updates: ProviderDealCsvUpdate[];
  errors: string[];
} {
  const parsed = parseCsv(text);
  const headerNames = new Set(parsed.headers.map((header) => header.toLowerCase()));
  if (!headerNames.has('id')) {
    return { updates: [], errors: ['CSV must include an "id" column'] };
  }

  const errors: string[] = [];
  const updates: ProviderDealCsvUpdate[] = [];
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
      errors.push(`Row ${rowNumber}: duplicate provider id "${id}"`);
      continue;
    }
    seenIds.add(id);
    if (!providerIds.has(id as ProviderId)) {
      errors.push(`Row ${rowNumber}: unknown provider id "${id}"`);
      continue;
    }

    const rowErrorStart = errors.length;
    const update: ProviderDealCsvUpdate = { id: id as ProviderId };
    if (row.dealkind?.trim()) {
      const dealKind = row.dealkind.trim();
      if (dealKind === 'streaming' || dealKind === 'cable') update.dealKind = dealKind;
      else errors.push(`Row ${rowNumber}: unsupported deal kind "${dealKind}"`);
    }
    if (row.name?.trim()) update.name = row.name.trim();
    if (row.color?.trim()) update.color = row.color.trim();

    const parseNumber = (field: string, min: number, max?: number): number | undefined => {
      if (!headerNames.has(field)) return undefined;
      const valueText = row[field]?.trim() ?? '';
      if (!valueText) return undefined;
      const value = Number(valueText);
      if (!Number.isFinite(value) || value < min || (max !== undefined && value > max)) {
        const range = max === undefined ? `at least ${min}` : `between ${min} and ${max}`;
        errors.push(`Row ${rowNumber}: "${field}" must be ${range}`);
        return undefined;
      }
      return value;
    };

    const marketShare = parseNumber('marketshare', 0, 100);
    const averageRate = parseNumber('averagerate', 0);
    const bonusMultiplier = parseNumber('bonusmultiplier', 0);
    const minQuality = parseNumber('requirements.minquality', 0, 100);
    const minBudget = parseNumber('requirements.minbudget', 0);
    const viewersPerShare = parseNumber('expectations.viewerspershare', 0);
    const completionRate = parseNumber('expectations.completionrate', 0, 100);
    const subscriberGrowthRate = parseNumber('expectations.subscribergrowthrate', 0);
    if (marketShare !== undefined) update.marketShare = marketShare;
    if (averageRate !== undefined) update.averageRate = averageRate;
    if (bonusMultiplier !== undefined) update.bonusMultiplier = bonusMultiplier;

    const requirements: NonNullable<ProviderDealCsvUpdate['requirements']> = {};
    if (minQuality !== undefined) requirements.minQuality = minQuality;
    if (headerNames.has('requirements.minbudget')) {
      requirements.minBudget = row['requirements.minbudget']?.trim() ? minBudget : undefined;
    }
    if (headerNames.has('requirements.preferredgenres')) {
      const values = (row['requirements.preferredgenres'] ?? '').split('|').map((value) => value.trim()).filter(Boolean);
      const invalid = values.find((value) => !genres.has(value as Genre));
      if (invalid) errors.push(`Row ${rowNumber}: unsupported genre "${invalid}"`);
      else requirements.preferredGenres = values.length ? values as Genre[] : undefined;
    }
    if (Object.keys(requirements).length) update.requirements = requirements;

    const expectations: NonNullable<ProviderDealCsvUpdate['expectations']> = {};
    if (viewersPerShare !== undefined) expectations.viewersPerShare = viewersPerShare;
    if (completionRate !== undefined) expectations.completionRate = completionRate;
    if (subscriberGrowthRate !== undefined) expectations.subscriberGrowthRate = subscriberGrowthRate;
    if (Object.keys(expectations).length) update.expectations = expectations;

    if (errors.length === rowErrorStart) updates.push(update);
  }

  return { updates: errors.length ? [] : updates, errors };
}
