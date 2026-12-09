import type { FranchiseCharacterDef } from '@/data/FranchiseCharacterDB';
import { parseCsv, toCsv } from '@/utils/csv';

const headers = [
  'character_id',
  'name',
  'role_template_id',
  'traits',
  'is_mandatory',
  'description',
  'importance',
  'requiredType',
  'ageMin',
  'ageMax',
];

const importances = new Set<FranchiseCharacterDef['importance']>(['lead', 'supporting', 'minor', 'crew']);
const requiredTypes = new Set<NonNullable<FranchiseCharacterDef['requiredType']>>(['actor', 'director']);

export function serializeFranchiseCharacterCsv(characters: FranchiseCharacterDef[]): string {
  const rows = characters.map((character) => ({
    character_id: character.character_id,
    name: character.name,
    role_template_id: character.role_template_id,
    traits: character.traits?.join('|') ?? '',
    is_mandatory: character.is_mandatory === undefined ? '' : String(character.is_mandatory),
    description: character.description ?? '',
    importance: character.importance,
    requiredType: character.requiredType ?? '',
    ageMin: character.ageRange ? String(character.ageRange[0]) : '',
    ageMax: character.ageRange ? String(character.ageRange[1]) : '',
  }));
  return toCsv(headers, rows);
}

export function parseFranchiseCharacterCsv(text: string): {
  characters: FranchiseCharacterDef[];
  errors: string[];
} {
  const parsed = parseCsv(text);
  const headerNames = new Set(parsed.headers.map((header) => header.toLowerCase()));
  const requiredHeaders = ['character_id', 'name', 'role_template_id', 'importance'];
  const missingHeaders = requiredHeaders.filter((header) => !headerNames.has(header));
  if (missingHeaders.length) {
    return { characters: [], errors: [`CSV is missing required columns: ${missingHeaders.join(', ')}`] };
  }

  const errors: string[] = [];
  const characters: FranchiseCharacterDef[] = [];
  const seenIds = new Set<string>();

  for (const [index, rawRow] of parsed.rows.entries()) {
    const row: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawRow)) row[key.toLowerCase()] = value;
    const rowNumber = index + 2;
    const rowErrorStart = errors.length;
    const characterId = (row.character_id ?? '').trim();
    const name = (row.name ?? '').trim();
    const roleTemplateId = (row.role_template_id ?? '').trim();
    if (!characterId) errors.push(`Row ${rowNumber}: missing "character_id"`);
    if (!name) errors.push(`Row ${rowNumber}: missing "name"`);
    if (!roleTemplateId) errors.push(`Row ${rowNumber}: missing "role_template_id"`);
    if (characterId && seenIds.has(characterId)) {
      errors.push(`Row ${rowNumber}: duplicate character id "${characterId}"`);
    }
    if (characterId) seenIds.add(characterId);

    const importance = row.importance?.trim() ?? '';
    if (!importances.has(importance as FranchiseCharacterDef['importance'])) {
      errors.push(`Row ${rowNumber}: unsupported importance "${importance}"`);
    }

    let requiredType: FranchiseCharacterDef['requiredType'];
    const typeText = row.requiredtype?.trim() ?? '';
    if (typeText) {
      if (requiredTypes.has(typeText as NonNullable<FranchiseCharacterDef['requiredType']>)) {
        requiredType = typeText as NonNullable<FranchiseCharacterDef['requiredType']>;
      } else {
        errors.push(`Row ${rowNumber}: unsupported required type "${typeText}"`);
      }
    }

    let isMandatory: boolean | undefined;
    const mandatoryText = row.is_mandatory?.trim().toLowerCase() ?? '';
    if (mandatoryText) {
      if (mandatoryText === 'true') isMandatory = true;
      else if (mandatoryText === 'false') isMandatory = false;
      else errors.push(`Row ${rowNumber}: "is_mandatory" must be true or false`);
    }

    const ageMinText = row.agemin?.trim() ?? '';
    const ageMaxText = row.agemax?.trim() ?? '';
    let ageRange: [number, number] | undefined;
    if (ageMinText || ageMaxText) {
      const ageMin = Number(ageMinText);
      const ageMax = Number(ageMaxText);
      if (
        !ageMinText
        || !ageMaxText
        || !Number.isInteger(ageMin)
        || !Number.isInteger(ageMax)
        || ageMin < 0
        || ageMin > 120
        || ageMax < 0
        || ageMax > 120
        || ageMin > ageMax
      ) {
        errors.push(`Row ${rowNumber}: age range must have integer bounds from 0 to 120, with minimum no greater than maximum`);
      } else {
        ageRange = [ageMin, ageMax];
      }
    }

    if (errors.length !== rowErrorStart) continue;
    const traits = (row.traits ?? '').split('|').map((trait) => trait.trim()).filter(Boolean);
    characters.push({
      character_id: characterId,
      name,
      role_template_id: roleTemplateId,
      traits: traits.length ? traits : undefined,
      is_mandatory: isMandatory,
      description: row.description?.trim() || undefined,
      importance: importance as FranchiseCharacterDef['importance'],
      requiredType,
      ageRange,
    });
  }

  return { characters: errors.length ? [] : characters, errors };
}
