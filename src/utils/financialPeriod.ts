export interface LedgerTransactionLike {
  type: 'revenue' | 'expense';
  amount: number;
  week: number;
  year: number;
}

export function calculateRollingNet(
  transactions: LedgerTransactionLike[],
  currentWeek: number,
  currentYear: number,
  windowWeeks = 13,
): number {
  if (!Array.isArray(transactions) || windowWeeks <= 0) return 0;

  const currentAbs = currentYear * 52 + currentWeek;
  const firstAbs = currentAbs - (windowWeeks - 1);

  return transactions.reduce((net, transaction) => {
    const absWeek = transaction.year * 52 + transaction.week;
    if (absWeek < firstAbs || absWeek > currentAbs) return net;

    const amount = Number.isFinite(transaction.amount) ? transaction.amount : 0;
    return net + (transaction.type === 'revenue' ? amount : -amount);
  }, 0);
}
