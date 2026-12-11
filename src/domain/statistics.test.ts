import {
  balanceTotalsByCurrency,
  calculatePayrollOverview,
  calculateStatistics,
  recentEntries,
} from './statistics';
import { date, entry, person, weeklySalaryPerson } from '../test/fixtures/golden';

describe('statistics parity', () => {
  const people = [
    person({
      id: 'eur',
      name: 'Euro person',
      currency: 'EUR',
      entries: [entry({ id: 'eur-1', amount: 100, date: '2026-02-10' })],
    }),
    person({
      id: 'usd',
      name: 'Dollar person',
      currency: 'USD',
      entries: [
        entry({ id: 'usd-1', amount: 70, date: '2026-03-01' }),
        entry({ id: 'usd-2', amount: 20, type: 'Received', date: '2026-03-02' }),
      ],
    }),
    person({
      id: 'archived',
      name: 'Archived person',
      currency: 'EUR',
      archived: true,
      entries: [entry({ id: 'archived-1', amount: 25, date: '2026-03-02' })],
    }),
  ];

  it('groups balances by currency without conversion', () => {
    expect(balanceTotalsByCurrency(people, 'personal')).toEqual({ EUR: 125, USD: 50 });
  });

  it('applies active scope and reproduces monthly and insight totals', () => {
    const result = calculateStatistics(people, 'personal', 'active', date(2026, 3, 15));
    expect(result.peopleCount).toBe(2);
    expect(result.balancesByCurrency).toEqual({ EUR: 100, USD: 50 });
    expect(result.entryCount).toBe(3);
    expect(result.averageEntry).toBe(63);
    expect(result.mostActiveName).toBe('Dollar person');
    expect(result.mostActiveCount).toBe(2);
    expect(result.monthly.at(-2)).toMatchObject({ key: '2026-02', gave: 100, received: 0 });
    expect(result.monthly.at(-1)).toMatchObject({ key: '2026-03', gave: 70, received: 20 });
  });

  it('uses Work balance filtering in statistics', () => {
    const result = calculateStatistics(
      [
        person({
          entries: [
            entry({ amount: 100, category: 'salary' }),
            entry({ id: 'ignored', amount: 999 }),
          ],
        }),
      ],
      'work',
      'all',
      date(2026, 3, 15),
    );
    expect(result.balancesByCurrency).toEqual({ EUR: 100 });
    expect(result.topBalances[0]?.balance).toBe(100);
  });

  it('Dima: an ended-but-unpaid salary still gets listed by name under its pay date', () => {
    const dima = weeklySalaryPerson({
      id: 'dima',
      name: 'დიმა',
      salaryAmount: 3000,
      salaryStartDate: '2026-08-01',
      salaryPayPeriodWeeks: 2,
      salaryPayDelayMode: '2weeks',
      salaryEndDate: '2026-09-23',
      entries: [],
    });
    const overview = calculatePayrollOverview([dima], date(2026, 9, 27));
    expect(overview).not.toBeNull();
    const group = overview?.payDates.find((candidate) => candidate.date === '2026-10-07');
    expect(group).toBeDefined();
    expect(group?.rows.map((row) => row.name)).toContain('დიმა');
    // The money was already visible in the currency total before this fix — only the name was
    // missing from the date group.
    expect(overview?.totalsByCurrency.EUR?.upcoming).toBe(group?.rows[0]?.upcoming);
  });

  it("lists a team under each of its own pay dates with that date's amount, not lumped under the first", () => {
    const team = weeklySalaryPerson({
      id: 'team',
      name: 'Team A',
      salaryAmount: 4000,
      salaryStartDate: '2026-09-30',
      salaryPayPeriodWeeks: 1,
      salaryPayDelayMode: '2weeks',
      salaryEndDate: '2026-10-12',
      entries: [],
    });
    const overview = calculatePayrollOverview([team], date(2026, 10, 13));
    expect(overview?.payDates.map((group) => group.date)).toEqual(['2026-10-21', '2026-10-26']);
    expect(overview?.payDates.map((group) => group.rows.map((row) => row.upcoming))).toEqual([
      [1000],
      [1000],
    ]);
    // The currency total is still the whole amount owed, counted once.
    expect(overview?.totalsByCurrency.EUR?.upcoming).toBe(2000);
  });

  it('lists who is overdue under each pay date that has passed, oldest first, biggest amount first', () => {
    const salaried = (id: string, name: string, salaryAmount: number) =>
      weeklySalaryPerson({
        id,
        name,
        salaryAmount,
        salaryStartDate: '2026-09-09',
        salaryPayPeriodWeeks: 2,
        salaryPayDelayMode: 'none',
        entries: [],
      });
    const overview = calculatePayrollOverview(
      [salaried('a', 'Team A', 3000), salaried('b', 'Team B', 1500)],
      date(2026, 10, 10),
    );
    // 3000/month is 1500 a period, 1500/month is 750 — both unpaid, both past 23.09 and 07.10.
    expect(
      overview?.overdueDates.map((group) => [
        group.date,
        group.rows.map((row) => [row.name, row.due]),
      ]),
    ).toEqual([
      [
        '2026-09-23',
        [
          ['Team A', 1500],
          ['Team B', 750],
        ],
      ],
      [
        '2026-10-07',
        [
          ['Team A', 1500],
          ['Team B', 750],
        ],
      ],
    ]);
    // The per-person overdue total is unchanged alongside it.
    expect(overview?.overdueRows.map((row) => [row.name, row.due])).toEqual([
      ['Team A', 3000],
      ['Team B', 1500],
    ]);
  });
});

describe('recent entries', () => {
  const people = [
    person({
      id: 'a',
      name: 'Anna',
      entries: [
        entry({ id: 'a1', amount: 10, date: '2026-03-01' }),
        entry({ id: 'a2', amount: 20, type: 'Received', date: '2026-03-05' }),
        entry({ id: 'a3', amount: 30, date: '2026-03-05', category: 'gift' }),
      ],
    }),
    person({
      id: 'b',
      name: 'Boris',
      entries: [
        entry({ id: 'b1', amount: 40, date: '2026-03-03', category: 'salary' }),
        { ...entry({ id: 'b2', amount: 50, date: '2026-03-04' }), adjustmentId: 'bonus-1' },
        entry({ id: 'b3', amount: 60, date: '2026-02-01' }),
        entry({ id: 'b4', amount: 70, date: '2026-01-01' }),
      ],
    }),
  ];

  it('lists the newest five across everyone, the later-added first on the same date', () => {
    expect(recentEntries(people, 'personal').map((row) => row.id)).toEqual([
      'a3',
      'a2',
      'b2',
      'b1',
      'a1',
    ]);
  });

  it('tells bonus, salary and other apart in Work mode only, and signs the amount', () => {
    const work = recentEntries(people, 'work');
    expect(work.map((row) => row.kind)).toEqual(['Other', 'Received', 'Bonus', 'Salary', 'Gave']);
    expect(work.map((row) => row.effect)).toEqual([30, -20, 50, 40, 10]);
    expect(recentEntries(people, 'personal').map((row) => row.kind)).toEqual([
      'Gave',
      'Received',
      'Gave',
      'Gave',
      'Gave',
    ]);
  });

  it('gives fewer when there are fewer, and nothing for nobody', () => {
    expect(recentEntries([people[0]!], 'personal', 5)).toHaveLength(3);
    expect(recentEntries([], 'work')).toEqual([]);
  });
});
