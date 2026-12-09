import type { Gender, Race, ScriptCharacter } from '@/types/game';
import { parseCsv, toCsv } from '@/utils/csv';

export type FranchiseRoleCsvUpdate = Pick<ScriptCharacter, 'id' | 'name' | 'importance'> &
  Partial<Omit<ScriptCharacter, 'id' | 'name' | 'importance'>>;

const headers = [
  'order',
  'id',
  'name',
  'importance',
  'requiredType',
  'ageMin',
  'ageMax',
  'requiredGender',
  'requiredRace',
  'requiredNationality',
  'traits',
  'description',
  'portraitFile',
  'relationships',
];

const importances = new Set<ScriptCharacter['importance']>(['lead', 'supporting', 'minor', 'crew']);
const requiredTypes = new Set<NonNullable<ScriptCharacter['requiredType']>>(['actor', 'director']);
const genders = new Set<Gender>(['Male', 'Female']);
const races = new Set<Race>([
  'White',
  'Black',
  'Asian',
  'Latino',
  'Middle Eastern',
  'Indigenous',
  'Mixed',
  'Other',
]);

export function serializeFranchiseRoleCsv(roles: ScriptCharacter[]): string {
  const rows = roles.map((role, index) => ({
    order: String(index + 1),
    id: role.id,
    name: role.name,
    importance: role.importance,
    requiredType: role.requiredType ?? '',
    ageMin: role.ageRange ? String(role.ageRange[0]) : '',
    ageMax: role.ageRange ? String(role.ageRange[1]) : '',
    requiredGender: role.requiredGender ?? '',
    requiredRace: role.requiredRace ?? '',
    requiredNationality: role.requiredNationality ?? '',
    traits: role.traits?.join('|') ?? '',
    description: role.description ?? '',
    portraitFile: role.portraitFile ?? '',
    relationships: role.relationships?.length ? JSON.stringify(role.relationships) : '',
  }));
  return toCsv(headers, rows);
}

export function parseFranchiseRoleCsv(text: string): {
  roles: FranchiseRoleCsvUpdate[];
  errors: string[];
} {
  const parsed = parseCsv(text);
  const headerNames = new Set(parsed.headers.map((header) => header.toLowerCase()));
  const missingHeaders = ['order', 'id', 'name', 'importance']
    .filter((header) => !headerNames.has(header));
  if (missingHeaders.length) {
    return { roles: [], errors: [`CSV is missing required columns: ${missingHeaders.join(', ')}`] };
  }

  const errors: string[] = [];
  const roles: Array<{ order: number; role: FranchiseRoleCsvUpdate }> = [];
  const seenIds = new Set<string>();
  const seenOrders = new Set<number>();

  for (const [index, rawRow] of parsed.rows.entries()) {
    const row: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawRow)) row[key.toLowerCase()] = value;
    const rowNumber = index + 2;
    const rowErrorStart = errors.length;
    const id = (row.id ?? '').trim();
    const name = (row.name ?? '').trim();
    if (!id) errors.push(`Row ${rowNumber}: missing "id"`);
    if (!name) errors.push(`Row ${rowNumber}: missing "name"`);
    if (id && seenIds.has(id)) errors.push(`Row ${rowNumber}: duplicate role id "${id}"`);
    if (id) seenIds.add(id);

    const order = Number(row.order?.trim());
    if (!row.order?.trim() || !Number.isInteger(order) || order < 1) {
      errors.push(`Row ${rowNumber}: "order" must be a positive integer`);
    } else if (seenOrders.has(order)) {
      errors.push(`Row ${rowNumber}: duplicate order ${order}`);
    } else {
      seenOrders.add(order);
    }

    const importance = row.importance?.trim() ?? '';
    if (!importances.has(importance as ScriptCharacter['importance'])) {
      errors.push(`Row ${rowNumber}: unsupported importance "${importance}"`);
    }

    const role: FranchiseRoleCsvUpdate = {
      id,
      name,
      importance: importance as ScriptCharacter['importance'],
    };
    if (headerNames.has('requiredtype')) {
      const value = row.requiredtype?.trim() ?? '';
      if (!value) role.requiredType = undefined;
      else if (requiredTypes.has(value as NonNullable<ScriptCharacter['requiredType']>)) {
        role.requiredType = value as NonNullable<ScriptCharacter['requiredType']>;
      } else {
        errors.push(`Row ${rowNumber}: unsupported required type "${value}"`);
      }
    }

    if (headerNames.has('requiredgender')) {
      const value = row.requiredgender?.trim() ?? '';
      if (!value) role.requiredGender = undefined;
      else if (genders.has(value as Gender)) role.requiredGender = value as Gender;
      else errors.push(`Row ${rowNumber}: unsupported gender "${value}"`);
    }
    if (headerNames.has('requiredrace')) {
      const value = row.requiredrace?.trim() ?? '';
      if (!value) role.requiredRace = undefined;
      else if (races.has(value as Race)) role.requiredRace = value as Race;
      else errors.push(`Row ${rowNumber}: unsupported race "${value}"`);
    }
    if (headerNames.has('requirednationality')) {
      role.requiredNationality = row.requirednationality?.trim() || undefined;
    }
    if (headerNames.has('traits')) {
      const values = (row.traits ?? '').split('|').map((value) => value.trim()).filter(Boolean);
      role.traits = values.length ? values : undefined;
    }
    if (headerNames.has('description')) role.description = row.description?.trim() || undefined;
    if (headerNames.has('portraitfile')) role.portraitFile = row.portraitfile?.trim() || undefined;

    if (headerNames.has('agemin') || headerNames.has('agemax')) {
      if (!headerNames.has('agemin') || !headerNames.has('agemax')) {
        errors.push(`Row ${rowNumber}: both "ageMin" and "ageMax" columns are required for an age range`);
      } else {
        const minText = row.agemin?.trim() ?? '';
        const maxText = row.agemax?.trim() ?? '';
        if (!minText && !maxText) {
          role.ageRange = undefined;
        } else {
          const min = Number(minText);
          const max = Number(maxText);
          if (
            !minText
            || !maxText
            || !Number.isInteger(min)
            || !Number.isInteger(max)
            || min < 0
            || min > 120
            || max < 0
            || max > 120
            || min > max
          ) {
            errors.push(`Row ${rowNumber}: age range must have integer bounds from 0 to 120, with minimum no greater than maximum`);
          } else {
            role.ageRange = [min, max];
          }
        }
      }
    }

    if (headerNames.has('relationships')) {
      const relationshipsText = row.relationships?.trim() ?? '';
      if (!relationshipsText) {
        role.relationships = undefined;
      } else {
        try {
          const parsedRelationships: unknown = JSON.parse(relationshipsText);
          if (
            !Array.isArray(parsedRelationships)
            || !parsedRelationships.every((item) =>
              item
              && typeof item === 'object'
              && !Array.isArray(item)
              && typeof item.characterId === 'string'
              && item.characterId.trim()
              && typeof item.relationship === 'string'
              && item.relationship.trim()
            )
          ) {
            errors.push(`Row ${rowNumber}: "relationships" must be a JSON array of {characterId, relationship} objects`);
          } else {
            role.relationships = parsedRelationships;
          }
        } catch {
          errors.push(`Row ${rowNumber}: "relationships" must contain valid JSON`);
        }
      }
    }

    if (errors.length === rowErrorStart) roles.push({ order, role });
  }

  return {
    roles: errors.length ? [] : roles.sort((left, right) => left.order - right.order).map(({ role }) => role),
    errors,
  };
}
