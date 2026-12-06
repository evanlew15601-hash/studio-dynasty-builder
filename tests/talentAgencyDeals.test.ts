import { describe, expect, it } from 'vitest';
import type { TalentAgent, TalentPerson } from '@/types/game';
import {
  calculateAgencyDealCost,
  calculatePriorityHoldCost,
  createPriorityHold,
  resolveAgencyNegotiation,
} from '@/utils/talentAgencyDeals';

function talent(overrides: Partial<TalentPerson> = {}): TalentPerson {
  return {
    id: 'talent-1',
    name: 'Test Talent',
    type: 'actor',
    age: 30,
    experience: 10,
    reputation: 70,
    marketValue: 1_000_000,
    genres: [],
    contractStatus: 'available',
    availability: { start: new Date(), end: new Date() },
    ...overrides,
  } as TalentPerson;
}

function agent(): TalentAgent {
  return {
    id: 'agent-1',
    name: 'Agent',
    agency: 'Agency',
    powerLevel: 5,
    commission: 10,
    specialties: [],
    clientList: ['talent-1'],
    reputation: 60,
    connectionStrength: 60,
  };
}

describe('talent agency deals', () => {
  it('calculates hold and negotiation costs', () => {
    expect(calculatePriorityHoldCost(talent())).toBe(50_000);
    expect(calculateAgencyDealCost(talent(), agent(), 'standard')).toBe(150_000);
  });

  it('creates a persistent priority hold window', () => {
    const hold = createPriorityHold({
      talent: talent(),
      studioId: 'studio-1',
      currentWeek: 10,
      currentYear: 2026,
      holdId: 'hold-1',
    });

    expect(hold).toMatchObject({
      id: 'hold-1',
      talentId: 'talent-1',
      studioId: 'studio-1',
      startWeek: 14,
      endWeek: 22,
      year: 2026,
      status: 'pending',
    });
  });

  it('resolves successful and failed negotiations deterministically', () => {
    const person = talent({ studioLoyalty: { 'studio-1': 50 } });
    const success = resolveAgencyNegotiation({
      talent: person,
      studioId: 'studio-1',
      terms: { type: 'exclusive', commission: 0.1, successChance: 80 },
      roll: 80,
    });
    expect(success.success).toBe(true);
    expect(success.loyalty).toBe(62);
    expect(success.contractStatus).toBe('exclusive');

    const failure = resolveAgencyNegotiation({
      talent: person,
      studioId: 'studio-1',
      terms: { type: 'standard', commission: 0.1, successChance: 80 },
      roll: 81,
    });
    expect(failure.success).toBe(false);
    expect(failure.loyalty).toBe(47);
  });
});
