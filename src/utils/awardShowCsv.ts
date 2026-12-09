import type { AwardCategoryDefinition, AwardShowDefinition } from '@/data/AwardsSchedule';
import type { Genre, Project } from '@/types/game';
import { parseCsv, toCsv } from '@/utils/csv';

const headers = [
  'id',
  'name',
  'medium',
  'nominationWeek',
  'ceremonyWeek',
  'cooldownWeeks',
  'eligibilityCutoffWeek',
  'prestige',
  'momentumBonus',
  'category.id',
  'category.name',
  'category.awardKind',
  'category.bias',
  'category.eligibility.projectTypes',
  'category.eligibility.genres',
  'category.eligibility.requireAnimation',
  'category.talent.type',
  'category.talent.gender',
  'category.talent.supporting',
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
const projectTypes = new Set<Project['type']>(['feature', 'series', 'limited-series', 'documentary']);

function splitList(value: string): string[] {
  return value.split('|').map((item) => item.trim()).filter(Boolean);
}

function parseBoolean(value: string): boolean | undefined {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return undefined;
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  return undefined;
}

export function serializeAwardShowCsv(shows: AwardShowDefinition[]): string {
  const rows = shows.flatMap((show) =>
    (show.categories.length ? show.categories : [undefined]).map((category) => ({
      id: show.id,
      name: show.name,
      medium: show.medium,
      nominationWeek: String(show.nominationWeek),
      ceremonyWeek: String(show.ceremonyWeek),
      cooldownWeeks: String(show.cooldownWeeks),
      eligibilityCutoffWeek: String(show.eligibilityCutoffWeek),
      prestige: String(show.prestige),
      momentumBonus: String(show.momentumBonus),
      'category.id': category?.id ?? '',
      'category.name': category?.name ?? '',
      'category.awardKind': category?.awardKind ?? '',
      'category.bias': category?.bias === undefined ? '' : String(category.bias),
      'category.eligibility.projectTypes': category?.eligibility?.projectTypes?.join('|') ?? '',
      'category.eligibility.genres': category?.eligibility?.genres?.join('|') ?? '',
      'category.eligibility.requireAnimation': category?.eligibility?.requireAnimation === undefined
        ? ''
        : String(category.eligibility.requireAnimation),
      'category.talent.type': category?.talent?.type ?? '',
      'category.talent.gender': category?.talent?.gender ?? '',
      'category.talent.supporting': category?.talent?.supporting === undefined
        ? ''
        : String(category.talent.supporting),
    }))
  );
  return toCsv(headers, rows);
}

export function parseAwardShowCsv(text: string): { shows: AwardShowDefinition[]; errors: string[] } {
  const parsed = parseCsv(text);
  const headerNames = new Set(parsed.headers.map((header) => header.toLowerCase()));
  const requiredHeaders = [
    'id',
    'name',
    'medium',
    'nominationweek',
    'ceremonyweek',
    'cooldownweeks',
    'eligibilitycutoffweek',
    'prestige',
    'momentumbonus',
    'category.id',
    'category.name',
    'category.awardkind',
  ];
  const missingHeaders = requiredHeaders.filter((header) => !headerNames.has(header));
  if (missingHeaders.length) {
    return { shows: [], errors: [`CSV is missing required columns: ${missingHeaders.join(', ')}`] };
  }

  const errors: string[] = [];
  const groups = new Map<string, { show: AwardShowDefinition; signature: string }>();

  for (const [index, rawRow] of parsed.rows.entries()) {
    const row: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawRow)) row[key.toLowerCase()] = value;
    const rowNumber = index + 2;
    const rowErrorStart = errors.length;
    const id = (row.id ?? '').trim();
    const name = (row.name ?? '').trim();
    if (!id) errors.push(`Row ${rowNumber}: missing "id"`);
    if (!name) errors.push(`Row ${rowNumber}: missing "name"`);

    const mediumValue = row.medium?.trim();
    const medium: AwardShowDefinition['medium'] | undefined =
      mediumValue === 'film' || mediumValue === 'tv' ? mediumValue : undefined;
    if (medium === undefined) {
      errors.push(`Row ${rowNumber}: "medium" must be "film" or "tv"`);
    }

    const parseNumber = (
      field: string,
      min: number,
      max?: number,
      integer = false
    ): number | undefined => {
      const valueText = row[field]?.trim() ?? '';
      const value = Number(valueText);
      if (!valueText || !Number.isFinite(value) || value < min || (max !== undefined && value > max) || (integer && !Number.isInteger(value))) {
        const range = max === undefined ? `at least ${min}` : `between ${min} and ${max}`;
        errors.push(`Row ${rowNumber}: "${field}" must be ${range}${integer ? ' and an integer' : ''}`);
        return undefined;
      }
      return value;
    };

    const nominationWeek = parseNumber('nominationweek', 1, 52, true);
    const ceremonyWeek = parseNumber('ceremonyweek', 1, 52, true);
    const cooldownWeeks = parseNumber('cooldownweeks', 0, 52, true);
    const eligibilityCutoffWeek = parseNumber('eligibilitycutoffweek', 1, 52, true);
    const prestige = parseNumber('prestige', 0);
    const momentumBonus = parseNumber('momentumbonus', 0);
    if (errors.length !== rowErrorStart || !id || !name || medium === undefined || nominationWeek === undefined
      || ceremonyWeek === undefined || cooldownWeeks === undefined || eligibilityCutoffWeek === undefined
      || prestige === undefined || momentumBonus === undefined) {
      continue;
    }

    const show: AwardShowDefinition = {
      id,
      name,
      medium,
      nominationWeek,
      ceremonyWeek,
      cooldownWeeks,
      eligibilityCutoffWeek,
      prestige,
      momentumBonus,
      categories: [],
    };
    const signature = JSON.stringify(show);
    const existing = groups.get(id);
    if (existing && existing.signature !== signature) {
      errors.push(`Row ${rowNumber}: award show "${id}" has conflicting details across rows`);
      continue;
    }
    if (!existing) groups.set(id, { show, signature });

    const categoryId = (row['category.id'] ?? '').trim();
    const categoryName = (row['category.name'] ?? '').trim();
    const awardKind = (row['category.awardkind'] ?? '').trim();
    const categoryFields = [
      categoryId,
      categoryName,
      awardKind,
      row['category.bias']?.trim() ?? '',
      row['category.eligibility.projecttypes']?.trim() ?? '',
      row['category.eligibility.genres']?.trim() ?? '',
      row['category.eligibility.requireanimation']?.trim() ?? '',
      row['category.talent.type']?.trim() ?? '',
      row['category.talent.gender']?.trim() ?? '',
      row['category.talent.supporting']?.trim() ?? '',
    ];
    if (categoryFields.every((value) => !value)) continue;
    if (!categoryId || !categoryName || (awardKind !== 'studio' && awardKind !== 'talent')) {
      errors.push(`Row ${rowNumber}: category requires an id, name, and award kind ("studio" or "talent")`);
      continue;
    }

    const category: AwardCategoryDefinition = { id: categoryId, name: categoryName, awardKind };
    const categoryErrorStart = errors.length;
    const biasText = row['category.bias']?.trim() ?? '';
    if (biasText) {
      const bias = Number(biasText);
      if (!Number.isFinite(bias)) errors.push(`Row ${rowNumber}: "category.bias" must be a finite number`);
      else category.bias = bias;
    }

    const eligibility: NonNullable<AwardCategoryDefinition['eligibility']> = {};
    const types = splitList(row['category.eligibility.projecttypes'] ?? '');
    const invalidType = types.find((value) => !projectTypes.has(value as Project['type']));
    if (invalidType) errors.push(`Row ${rowNumber}: unsupported project type "${invalidType}"`);
    else if (types.length) eligibility.projectTypes = types as Project['type'][];

    const categoryGenres = splitList(row['category.eligibility.genres'] ?? '');
    const invalidGenre = categoryGenres.find((value) => !genres.has(value as Genre));
    if (invalidGenre) errors.push(`Row ${rowNumber}: unsupported genre "${invalidGenre}"`);
    else if (categoryGenres.length) eligibility.genres = categoryGenres as Genre[];

    const requireAnimationText = row['category.eligibility.requireanimation']?.trim() ?? '';
    if (requireAnimationText) {
      const requireAnimation = parseBoolean(requireAnimationText);
      if (requireAnimation === undefined) {
        errors.push(`Row ${rowNumber}: "category.eligibility.requireAnimation" must be true or false`);
      } else {
        eligibility.requireAnimation = requireAnimation;
      }
    }
    if (Object.keys(eligibility).length) category.eligibility = eligibility;

    const talentType = row['category.talent.type']?.trim() ?? '';
    const gender = row['category.talent.gender']?.trim() ?? '';
    const supportingText = row['category.talent.supporting']?.trim() ?? '';
    if (awardKind === 'talent' && talentType !== 'actor' && talentType !== 'director') {
      errors.push(`Row ${rowNumber}: talent categories require a talent type ("actor" or "director")`);
    } else if (talentType) {
      if (talentType === 'actor' || talentType === 'director') {
        category.talent = { type: talentType };
      } else {
        errors.push(`Row ${rowNumber}: unsupported talent type "${talentType}"`);
      }
    }
    if (gender) {
      if (gender === 'Male' || gender === 'Female') {
        category.talent = { ...(category.talent ?? { type: 'actor' as const }), gender };
      } else {
        errors.push(`Row ${rowNumber}: unsupported talent gender "${gender}"`);
      }
    }
    if (supportingText) {
      const supporting = parseBoolean(supportingText);
      if (supporting === undefined) {
        errors.push(`Row ${rowNumber}: "category.talent.supporting" must be true or false`);
      } else {
        category.talent = { ...(category.talent ?? { type: 'actor' as const }), supporting };
      }
    }

    const group = groups.get(id);
    if (errors.length === categoryErrorStart && group) {
      if (group.show.categories.some((item) => item.id === category.id)) {
        errors.push(`Row ${rowNumber}: duplicate category id "${category.id}" in award show "${id}"`);
      } else {
        group.show.categories.push(category);
      }
    }
  }

  return { shows: errors.length ? [] : Array.from(groups.values(), ({ show }) => show), errors };
}
