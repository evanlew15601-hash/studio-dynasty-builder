import type { TalentCommitment, TalentPerson } from '@/types/game';

export interface TalentMarketplaceStatus {
  status: 'available' | 'busy';
  label: string;
  message: string;
  color: 'green' | 'red';
  commitment?: TalentCommitment;
}

export function filterTalentMarketplace(
  talentList: TalentPerson[],
  roleFilter: string,
  availableOnly: boolean,
  commitments: TalentCommitment[],
  currentWeek: number,
  currentYear: number,
  searchQuery = ''
): TalentPerson[] {
  let filtered = [...talentList];

  if (roleFilter === 'actor' || roleFilter === 'actress') {
    filtered = filtered.filter((person) =>
      person.type === 'actor' && (roleFilter !== 'actress' || person.gender === 'Female')
    );
  } else if (roleFilter !== 'all') {
    filtered = filtered.filter((person) => person.type === roleFilter);
  }

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  if (normalizedQuery) {
    filtered = filtered.filter((person) =>
      [person.name, person.nationality, ...(person.specialties ?? [])]
        .some((value) => value?.toLocaleLowerCase().includes(normalizedQuery))
    );
  }

  if (availableOnly) {
    const currentAbsWeek = (currentYear * 52) + currentWeek;
    filtered = filtered.filter((person) => {
      if (person.contractStatus !== 'available') return false;
      return !commitments.some((commitment) =>
        commitment.talentId === person.id
        && currentAbsWeek >= commitment.startAbsWeek
        && currentAbsWeek <= commitment.endAbsWeek
      );
    });
  }

  return filtered;
}

export function getTalentMarketplaceStatus(
  talentId: string,
  talent: TalentPerson[],
  commitments: TalentCommitment[],
  currentWeek: number,
  currentYear: number
): TalentMarketplaceStatus {
  const person = talent.find((candidate) => candidate.id === talentId);
  if (person && person.contractStatus !== 'available') {
    const label = person.contractStatus === 'retired' ? 'Retired' : 'Unavailable';
    return {
      status: 'busy',
      label,
      message: `${person.name} is ${label.toLowerCase()} and cannot be cast.`,
      color: 'red',
    };
  }

  const currentAbsWeek = (currentYear * 52) + currentWeek;
  const commitment = commitments.find((candidate) =>
    candidate.talentId === talentId
    && currentAbsWeek >= candidate.startAbsWeek
    && currentAbsWeek <= candidate.endAbsWeek
  );

  if (!commitment) {
    return {
      status: 'available',
      label: 'Available',
      message: 'Available for casting',
      color: 'green',
    };
  }

  const weeksRemaining = Math.max(0, commitment.endAbsWeek - currentAbsWeek);
  return {
    status: 'busy',
    label: 'Busy',
    message: `Filming "${commitment.studio}" (${weeksRemaining} weeks remaining)`,
    color: 'red',
    commitment,
  };
}
