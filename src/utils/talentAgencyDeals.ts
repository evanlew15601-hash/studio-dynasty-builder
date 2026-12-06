import type { TalentAgent, TalentHold, TalentPerson } from '@/types/game';

export type AgencyDealTerms = {
  type: 'standard' | 'priority' | 'exclusive';
  commission: number;
  successChance: number;
};

export function normalizeAgentCommission(agent: TalentAgent): number {
  const raw = Number(agent.commission) || 0;
  return raw > 1 ? raw / 100 : raw;
}

export function calculatePriorityHoldCost(talent: TalentPerson): number {
  return Math.max(25_000, Math.round((talent.marketValue || 0) * 0.05));
}

export function calculateAgencyDealCost(talent: TalentPerson, agent: TalentAgent, dealType: AgencyDealTerms['type']): number {
  const premium = dealType === 'exclusive' ? 0.25 : dealType === 'priority' ? 0.12 : 0.05;
  const commission = normalizeAgentCommission(agent);
  return Math.max(50_000, Math.round((talent.marketValue || 0) * (premium + commission)));
}

export function createPriorityHold(params: {
  talent: TalentPerson;
  studioId: string;
  currentWeek: number;
  currentYear: number;
  holdId: string;
}): TalentHold {
  const { talent, studioId, currentWeek, currentYear, holdId } = params;
  return {
    id: holdId,
    talentId: talent.id,
    studioId,
    startWeek: currentWeek + 4,
    endWeek: currentWeek + 12,
    year: currentYear,
    type: 'hold',
    status: 'pending',
    terms: {
      salary: talent.marketValue * 1.1,
      bonuses: talent.marketValue * 0.1,
    },
  };
}

export function resolveAgencyNegotiation(params: {
  talent: TalentPerson;
  studioId: string;
  terms: AgencyDealTerms;
  roll: number;
}): {
  success: boolean;
  loyalty: number;
  contractStatus: TalentPerson['contractStatus'];
  futureHold?: TalentHold;
} {
  const { talent, studioId, terms, roll } = params;
  const success = roll <= Math.max(1, Math.min(95, terms.successChance));
  const existingLoyalty = talent.studioLoyalty?.[studioId] ?? 50;

  if (!success) {
    return {
      success,
      loyalty: Math.max(0, existingLoyalty - 3),
      contractStatus: talent.contractStatus,
    };
  }

  const loyaltyGain = terms.type === 'exclusive' ? 12 : terms.type === 'priority' ? 8 : 5;
  return {
    success,
    loyalty: Math.min(100, existingLoyalty + loyaltyGain),
    contractStatus: terms.type === 'exclusive' ? 'exclusive' : terms.type === 'priority' ? 'contracted' : talent.contractStatus,
  };
}
