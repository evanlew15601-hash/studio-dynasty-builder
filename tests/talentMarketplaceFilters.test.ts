import { describe, expect, it } from 'vitest';
import type { TalentCommitment, TalentPerson } from '@/types/game';
import { filterTalentMarketplace, getTalentMarketplaceStatus } from '@/utils/talentMarketplaceFilters';

function makeTalent(overrides: Partial<TalentPerson>): TalentPerson {
  return {
    id: 'talent',
    name: 'Talent',
    type: 'actor',
    gender: 'Male',
    contractStatus: 'available',
    specialties: ['drama'],
    ...overrides,
  } as TalentPerson;
}

describe('talent marketplace filtering', () => {
  it('filters actor and director roles by talent type', () => {
    const talent = [
      makeTalent({ id: 'actor', type: 'actor', gender: 'Male' }),
      makeTalent({ id: 'actress', type: 'actor', gender: 'Female' }),
      makeTalent({ id: 'director', type: 'director', gender: 'Male' }),
    ];

    expect(filterTalentMarketplace(talent, 'actor', false, [], 1, 2026).map((person) => person.id))
      .toEqual(['actor', 'actress']);
    expect(filterTalentMarketplace(talent, 'actress', false, [], 1, 2026).map((person) => person.id))
      .toEqual(['actress']);
    expect(filterTalentMarketplace(talent, 'director', false, [], 1, 2026).map((person) => person.id))
      .toEqual(['director']);
  });

  it('finds talent by case-insensitive name, country, or specialty', () => {
    const zendaya = makeTalent({
      id: 'real-zendaya',
      name: 'Zendaya',
      nationality: 'United States',
      specialties: ['drama', 'sci-fi'],
    });
    const other = makeTalent({ id: 'other', name: 'Other Actor' });

    expect(filterTalentMarketplace([other, zendaya], 'all', false, [], 1, 2026, 'zEnDaYa'))
      .toEqual([zendaya]);
    expect(filterTalentMarketplace([other, zendaya], 'all', false, [], 1, 2026, 'united states'))
      .toEqual([zendaya]);
    expect(filterTalentMarketplace([other, zendaya], 'all', false, [], 1, 2026, 'sci-fi'))
      .toEqual([zendaya]);
  });

  it('excludes retired or committed talent from available results and marks retirees unavailable', () => {
    const available = makeTalent({ id: 'available' });
    const retired = makeTalent({ id: 'retired', contractStatus: 'retired' });
    const committed = makeTalent({ id: 'committed' });
    const currentWeek = 1;
    const currentYear = 2026;
    const currentAbsWeek = currentYear * 52 + currentWeek;
    const commitments: TalentCommitment[] = [{
      talentId: committed.id,
      studio: 'Studio',
      startAbsWeek: currentAbsWeek,
      endAbsWeek: currentAbsWeek + 2,
    } as TalentCommitment];

    expect(filterTalentMarketplace(
      [available, retired, committed],
      'all',
      true,
      commitments,
      currentWeek,
      currentYear
    ).map((person) => person.id)).toEqual(['available']);
    expect(getTalentMarketplaceStatus(retired.id, [retired], [], currentWeek, currentYear)).toMatchObject({
      status: 'busy',
      label: 'Retired',
    });
  });
});
