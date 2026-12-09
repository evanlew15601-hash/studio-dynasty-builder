import { parseCsv, toCsv } from '@/utils/csv';

export type MediaTemplateKind = 'headline' | 'content';

export interface MediaTemplateCsvGroup {
  key: string;
  type: MediaTemplateKind;
  templates: string[];
}

const headers = ['type', 'key', 'order', 'text'];

export function serializeMediaTemplateCsv(groups: MediaTemplateCsvGroup[]): string {
  const rows = groups.flatMap(({ type, key, templates }) =>
    (templates.length ? templates : [undefined]).map((text, index) => ({
      type,
      key,
      order: text === undefined ? '' : String(index + 1),
      text: text ?? '',
    }))
  );
  return toCsv(headers, rows);
}

export function parseMediaTemplateCsv(text: string): {
  groups: MediaTemplateCsvGroup[];
  errors: string[];
} {
  const parsed = parseCsv(text);
  const headerNames = new Set(parsed.headers.map((header) => header.toLowerCase()));
  const requiredHeaders = ['type', 'key', 'order', 'text'];
  const missingHeaders = requiredHeaders.filter((header) => !headerNames.has(header));
  if (missingHeaders.length) {
    return { groups: [], errors: [`CSV is missing required columns: ${missingHeaders.join(', ')}`] };
  }

  const errors: string[] = [];
  const grouped = new Map<MediaTemplateKind, Map<string, {
    emptyMarker: boolean;
    rows: Map<number, string>;
  }>>();

  for (const [index, rawRow] of parsed.rows.entries()) {
    const row: Record<string, string> = {};
    for (const [column, value] of Object.entries(rawRow)) row[column.toLowerCase()] = value;
    const rowNumber = index + 2;
    const typeValue = row.type?.trim();
    const key = row.key?.trim() ?? '';
    if (typeValue !== 'headline' && typeValue !== 'content') {
      errors.push(`Row ${rowNumber}: "type" must be "headline" or "content"`);
      continue;
    }
    if (!key) {
      errors.push(`Row ${rowNumber}: missing "key"`);
      continue;
    }

    const orderText = row.order?.trim() ?? '';
    const value = row.text ?? '';
    const isEmptyMarker = !orderText && !value;
    let order: number | undefined;
    if (!isEmptyMarker) {
      order = Number(orderText);
      if (!orderText || !Number.isInteger(order) || order < 1) {
        errors.push(`Row ${rowNumber}: "order" must be a positive integer (or blank for an empty template list)`);
        continue;
      }
    }

    let byKey = grouped.get(typeValue);
    if (!byKey) {
      byKey = new Map();
      grouped.set(typeValue, byKey);
    }
    let group = byKey.get(key);
    if (!group) {
      group = { emptyMarker: false, rows: new Map() };
      byKey.set(key, group);
    }
    if (isEmptyMarker) {
      if (group.emptyMarker || group.rows.size) {
        errors.push(`Row ${rowNumber}: duplicate or conflicting empty template list for "${key}"`);
      } else {
        group.emptyMarker = true;
      }
    } else if (group.emptyMarker) {
      errors.push(`Row ${rowNumber}: cannot combine template rows with an empty list for "${key}"`);
    } else if (order !== undefined && group.rows.has(order)) {
      errors.push(`Row ${rowNumber}: duplicate order ${order} for "${key}"`);
    } else if (order !== undefined) {
      group.rows.set(order, value);
    }
  }

  if (errors.length) return { groups: [], errors };

  const groups: MediaTemplateCsvGroup[] = [];
  for (const [type, byKey] of grouped) {
    for (const [key, group] of byKey) {
      const templates = Array.from(group.rows.entries())
        .sort(([left], [right]) => left - right)
        .map(([, value]) => value);
      groups.push({ type, key, templates });
    }
  }
  return { groups, errors: [] };
}
