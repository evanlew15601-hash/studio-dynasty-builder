import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '@/utils/csv';
import { parseTalentCsv, serializeTalentCsv } from '@/utils/talentCsv';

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
      experience: 12,
      reputation: 75,
      marketValue: 4_000_000,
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
      experience: 12,
      reputation: 75,
      marketValue: 4_000_000,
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

    const invalid = parseTalentCsv('id,age,genres\ntalent-2,200,unknown-genre');
    expect(invalid.updates).toEqual([]);
    expect(invalid.errors).toContain('Row 2: "age" must be between 0 and 120');
    expect(invalid.errors).toContain('Row 2: unsupported genre "unknown-genre"');
  });
});
