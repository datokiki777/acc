import type {
  AppMode,
  Currency,
  MonthlyStatistics,
  PayrollOverview,
  PayrollPayDateGroup,
  Person,
  StatisticsResult,
  TopBalanceResult,
} from '../types/domain';
import { personOpenBalance } from './balances';
import { entryEffect, normalizeAmount } from './entries';
import {
  calculateOverduePayments,
  calculateSalary,
  calculateUpcomingPayments,
  getSalarySettings,
} from './salary';

export type StatisticsScope = 'active' | 'archived' | 'all';

export function peopleForStatisticsScope(
  people: readonly Person[],
  scope: StatisticsScope,
): Person[] {
  if (scope === 'archived') return people.filter((person) => person.archived);
  if (scope === 'all') return [...people];
  return people.filter((person) => !person.archived);
}

export function balanceTotalsByCurrency(
  people: readonly Person[],
  mode: AppMode,
): Partial<Record<Currency, number>> {
  return people.reduce<Partial<Record<Currency, number>>>((totals, person) => {
    totals[person.currency] = (totals[person.currency] ?? 0) + personOpenBalance(person, mode);
    return totals;
  }, {});
}

export function monthlyBreakdown(
  people: readonly Person[],
  referenceDate: Date,
  monthsBack = 6,
): MonthlyStatistics[] {
  const buckets: MonthlyStatistics[] = [];
  const bucketIndex = new Map<string, number>();

  for (let index = monthsBack - 1; index >= 0; index -= 1) {
    const date = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    bucketIndex.set(key, buckets.length);
    buckets.push({
      key,
      label: date.toLocaleDateString('en-US', { month: 'short' }),
      gave: 0,
      received: 0,
    });
  }

  people.forEach((person) => {
    person.entries.forEach((entry) => {
      const key = entry.date.slice(0, 7);
      const index = bucketIndex.get(key);
      if (index === undefined) return;
      const bucket = buckets[index];
      if (!bucket) return;
      const amount = normalizeAmount(entry.amount);
      if (entry.type === 'Gave') bucket.gave += amount;
      else if (entry.type === 'Received') bucket.received += amount;
    });
  });

  return buckets;
}

export function topBalances(
  people: readonly Person[],
  mode: AppMode,
  limit = 5,
): TopBalanceResult[] {
  return people
    .map((person) => ({
      id: person.id,
      name: person.name,
      balance: personOpenBalance(person, mode),
      currency: person.currency,
    }))
    .filter((person) => Math.abs(person.balance) > 0.000001)
    .sort((first, second) => Math.abs(second.balance) - Math.abs(first.balance))
    .slice(0, limit);
}

export function calculateStatistics(
  allPeople: readonly Person[],
  mode: AppMode,
  scope: StatisticsScope,
  referenceDate: Date,
): StatisticsResult {
  const people = peopleForStatisticsScope(allPeople, scope);
  let entryCount = 0;
  let entryAmountSum = 0;
  let mostActiveName: string | null = null;
  let mostActiveCount = 0;

  people.forEach((person) => {
    const count = person.entries.length;
    entryCount += count;
    entryAmountSum += person.entries.reduce((sum, entry) => sum + normalizeAmount(entry.amount), 0);
    if (count > mostActiveCount) {
      mostActiveCount = count;
      mostActiveName = person.name;
    }
  });

  return {
    peopleCount: people.length,
    balancesByCurrency: balanceTotalsByCurrency(people, mode),
    monthly: monthlyBreakdown(people, referenceDate),
    entryCount,
    averageEntry: entryCount ? Math.round(entryAmountSum / entryCount) : 0,
    mostActiveName,
    mostActiveCount,
    topBalances: topBalances(people, mode),
  };
}

export function calculatePayrollOverview(
  people: readonly Person[],
  referenceDate: Date,
): PayrollOverview | null {
  const rowsByPersonIndex = new Map<number, PayrollPayDateGroup['rows'][number]>();
  people.forEach((person, index) => {
    if (!getSalarySettings(person)) return;
    const summary = calculateSalary(person, referenceDate);
    rowsByPersonIndex.set(index, {
      name: person.name,
      due: summary.due,
      upcoming: summary.upcoming,
      nextPayDate: summary.nextPayDate,
      daysUntilNextPay: summary.daysUntilNextPay,
      paySoon: summary.paySoon,
      ended: summary.ended,
      currency: summary.currency,
    });
  });
  const rows = [...rowsByPersonIndex.values()];
  if (!rows.length) return null;

  const totalsByCurrency: PayrollOverview['totalsByCurrency'] = {};
  rows.forEach((row) => {
    const totals = totalsByCurrency[row.currency] ?? { due: 0, upcoming: 0 };
    totals.due += row.due;
    totals.upcoming += row.upcoming;
    totalsByCurrency[row.currency] = totals;
  });

  const groups = new Map<string, PayrollPayDateGroup['rows']>();
  people.forEach((person, index) => {
    // 'ended' only means the salary schedule itself has finished — it says nothing about whether
    // the final installment has been paid. As long as something is still upcoming, the person
    // belongs in the date groups just like anyone still actively salaried.
    const row = rowsByPersonIndex.get(index);
    if (!row) return;
    // One entry per actual pay date, each with only that date's amount — so a team owed 1000 on
    // the 21st and 750 on the 28th shows up under both dates with those amounts, instead of the
    // whole 1750 lumped under the 21st and the 28th not appearing at all.
    calculateUpcomingPayments(person, referenceDate).forEach((payment) => {
      const group = groups.get(payment.date) ?? [];
      group.push({ ...row, upcoming: payment.amount, nextPayDate: payment.date });
      groups.set(payment.date, group);
    });
  });

  const payDates = [...groups.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([date, groupedRows]) => ({
      date,
      rows: groupedRows.sort((first, second) => second.upcoming - first.upcoming),
    }));
  const overdueRows = rows
    .filter((row) => row.due > 0)
    .sort((first, second) => second.due - first.due);

  // The same breakdown for what is already overdue: under each pay date that has passed, who is
  // still owed how much of it — oldest first, since the oldest is the one that has waited longest.
  const overdueGroups = new Map<string, PayrollPayDateGroup['rows']>();
  people.forEach((person, index) => {
    const row = rowsByPersonIndex.get(index);
    if (!row) return;
    calculateOverduePayments(person, referenceDate).forEach((payment) => {
      const group = overdueGroups.get(payment.date) ?? [];
      group.push({ ...row, due: payment.amount, nextPayDate: payment.date });
      overdueGroups.set(payment.date, group);
    });
  });
  const overdueDates = [...overdueGroups.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([date, groupedRows]) => ({
      date,
      rows: groupedRows.sort((first, second) => second.due - first.due),
    }));

  return { totalsByCurrency, payDates, overdueDates, overdueRows };
}

export function payDateGroupDisplay(group: PayrollPayDateGroup): {
  total: number;
  currency: Currency | null;
} {
  return {
    total: group.rows.reduce((sum, row) => sum + row.upcoming, 0),
    currency: group.rows[0]?.currency ?? null,
  };
}

export type RecentEntryKind = 'Bonus' | 'Salary' | 'Other' | 'Gave' | 'Received';

export interface RecentEntry {
  id: string;
  personName: string;
  currency: Currency;
  date: string;
  amount: number;
  /** Signed like the entry lists: positive when you gave, negative when you received. */
  effect: number;
  kind: RecentEntryKind;
  comment?: string;
}

/**
 * The newest entries across the given people, newest first. On the same date, the one added later
 * comes first. In Work mode an entry is told apart as a Bonus, Salary or Other; elsewhere it is
 * just Gave or Received, like in the entry lists.
 */
export function recentEntries(people: readonly Person[], mode: AppMode, limit = 5): RecentEntry[] {
  const all = people.flatMap((person, personIndex) =>
    person.entries.map((entry, entryIndex) => {
      const kind: RecentEntryKind =
        mode === 'work' && entry.adjustmentId
          ? 'Bonus'
          : mode === 'work' && entry.category === 'salary'
            ? 'Salary'
            : mode === 'work' && entry.category === 'gift'
              ? 'Other'
              : entry.type;
      return {
        order: personIndex * 1_000_000 + entryIndex,
        item: {
          id: entry.id,
          personName: person.name,
          currency: person.currency,
          date: entry.date,
          amount: normalizeAmount(entry.amount),
          effect: entryEffect(entry.type, entry.amount),
          kind,
          ...(entry.comment ? { comment: entry.comment } : {}),
        } satisfies RecentEntry,
      };
    }),
  );
  all.sort((first, second) =>
    first.item.date === second.item.date
      ? second.order - first.order
      : first.item.date < second.item.date
        ? 1
        : -1,
  );
  return all.slice(0, limit).map((row) => row.item);
}
