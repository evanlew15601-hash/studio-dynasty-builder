import type { ParodyCharacterNameMapEntry } from '@/data/ParodyCharacterNames';
import { parseCsv, toCsv } from '@/utils/csv';

type ParodyNameMapType = 'byCharacterId' | 'byTemplateId';

const headers = ['mapType', 'key', 'value'];

export function serializeParodyNameCsv(entry: ParodyCharacterNameMapEntry): string {
  const rows = ([
    ['byCharacterId', entry.byCharacterId],
    ['byTemplateId', entry.byTemplateId],
  ] as const).flatMap(([mapType, mappings]) => {
    const pairs = Object.entries(mappings ?? {});
    return pairs.length
      ? pairs.map(([key, value]) => ({ mapType, key, value }))
      : [{ mapType, key: '', value: '' }];
  });
  return toCsv(headers, rows);
}

export function parseParodyNameCsv(text: string): {
  entry: ParodyCharacterNameMapEntry;
  errors: string[];
} {
  const parsed = parseCsv(text);
  const headerNames = new Set(parsed.headers.map((header) => header.toLowerCase()));
  const missingHeaders = headers.filter((header) => !headerNames.has(header.toLowerCase()));
  if (missingHeaders.length) {
    return { entry: {}, errors: [`CSV is missing required columns: ${missingHeaders.join(', ')}`] };
  }

  const errors: string[] = [];
  const mappings: Record<ParodyNameMapType, Map<string, string>> = {
    byCharacterId: new Map(),
    byTemplateId: new Map(),
  };
  const seenMapTypes = new Set<ParodyNameMapType>();
  const emptyMarkers = new Set<ParodyNameMapType>();

  for (const [index, rawRow] of parsed.rows.entries()) {
    const row: Record<string, string> = {};
    for (const [column, value] of Object.entries(rawRow)) row[column.toLowerCase()] = value;
    const rowNumber = index + 2;
    const mapType = row.maptype?.trim();
    if (mapType !== 'byCharacterId' && mapType !== 'byTemplateId') {
      errors.push(`Row ${rowNumber}: "mapType" must be "byCharacterId" or "byTemplateId"`);
      continue;
    }

    seenMapTypes.add(mapType);
    const key = row.key?.trim() ?? '';
    const value = row.value?.trim() ?? '';
    if (!key && !value) {
      if (emptyMarkers.has(mapType) || mappings[mapType].size) {
        errors.push(`Row ${rowNumber}: duplicate or conflicting empty mapping set for "${mapType}"`);
      } else {
        emptyMarkers.add(mapType);
      }
      continue;
    }
    if (!key || !value) {
      errors.push(`Row ${rowNumber}: both "key" and "value" are required for a mapping`);
      continue;
    }
    if (emptyMarkers.has(mapType)) {
      errors.push(`Row ${rowNumber}: cannot combine mappings with an empty set for "${mapType}"`);
      continue;
    }
    if (mappings[mapType].has(key)) {
      errors.push(`Row ${rowNumber}: duplicate key "${key}" in "${mapType}"`);
      continue;
    }
    mappings[mapType].set(key, value);
  }

  if (errors.length) return { entry: {}, errors };

  return {
    entry: {
      ...(seenMapTypes.has('byCharacterId') ? { byCharacterId: Object.fromEntries(mappings.byCharacterId) } : {}),
      ...(seenMapTypes.has('byTemplateId') ? { byTemplateId: Object.fromEntries(mappings.byTemplateId) } : {}),
    },
    errors: [],
  };
}
