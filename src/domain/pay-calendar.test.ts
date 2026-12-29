import { buildPayCalendar } from './pay-calendar';
import type { Person } from '../types/domain';

function person(overrides: Partial<Person> = {}): Person {
  return {
    id: 'p1',
    name: 'Team',
    currency: 'EUR',
    entries: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    salaryEnabled: true,
    salaryAmount: 3000,
    salaryStartDate: '2026-11-04',
    salaryCycleDate: '2026-11-04',
    salaryPayPeriodWeeks: 2,
    salaryPayDelayMode: 'none',
    salaryRestDays: [0],
    ...overrides,
  } as Person;
}

const noon = (date: string) => new Date(`${date}T12:00:00`);

describe('buildPayCalendar', () => {
  it('marks rest days and unpaid working days up to today, and leaves later ones planned', () => {
    const calendar = buildPayCalendar(person(), noon('2026-11-10'));
    const kind = (date: string) => calendar.days.get(date)?.kind;
    expect(kind('2026-11-04')).toBe('unpaid'); // Wednesday, worked, nothing paid
    expect(kind('2026-11-08')).toBe('rest'); // Sunday
    expect(kind('2026-11-10')).toBe('unpaid'); // today
    expect(kind('2026-11-12')).toBe('planned'); // still ahead
  });

  it('covers the oldest working days first, in proportion to what has been paid', () => {
    const calendar = buildPayCalendar(
      person({
        entries: [
          {
            id: 'e1',
            type: 'Gave',
            amount: 500,
            date: '2026-11-12',
            category: 'salary',
          },
        ],
      }),
      noon('2026-11-20'),
    );
    // 125 a day: 500 pays the first four working days (Wed 4 – Sat 7), then Sunday rests.
    expect(
      ['04', '05', '06', '07'].map((day) => calendar.days.get(`2026-11-${day}`)?.kind),
    ).toEqual(['paid', 'paid', 'paid', 'paid']);
    expect(calendar.days.get('2026-11-08')?.kind).toBe('rest');
    expect(calendar.days.get('2026-11-09')?.kind).toBe('overdue'); // its pay date (18.11) has passed
  });

  it('marks stoppage days and the pay date', () => {
    const calendar = buildPayCalendar(
      person({
        salaryAdjustments: [
          { id: 'a1', type: 'stoppage', startDate: '2026-11-10', endDate: '2026-11-11' },
        ],
      }),
      noon('2026-11-20'),
    );
    expect(calendar.days.get('2026-11-10')?.kind).toBe('stoppage');
    expect(calendar.days.get('2026-11-11')?.kind).toBe('stoppage');
    // Paid on the day each period ends (no delay): 18.11 is the first pay date.
    expect(calendar.days.get('2026-11-18')?.isPayDate).toBe(true);
  });
});
