import { addDays, compareDateStrings, formatReferenceDate } from './pay-dates';
import { calculatePeriodStatuses, getRestDays, type PeriodSummary } from './salary';
import type { Person } from '../types/domain';

/**
 * What a single day means in the pay calendar:
 *  paid     – worked and covered by payments
 *  partial  – the day the payments run out part-way through
 *  unpaid   – worked (it is today or earlier) and not covered yet
 *  planned  – a working day still ahead, nothing to settle yet
 *  rest     – one of the person's weekly rest days
 *  stoppage – a day the work was stopped (a recorded stoppage)
 *  none     – outside every pay period
 */
export type CalendarDayKind =
  'paid' | 'partial' | 'unpaid' | 'planned' | 'rest' | 'stoppage' | 'none';

export interface CalendarDay {
  date: string;
  kind: CalendarDayKind;
  /** Index into PayCalendar.periods, or null outside every period. */
  periodIndex: number | null;
  isPayDate: boolean;
  isToday: boolean;
}

export interface PayCalendar {
  periods: PeriodSummary[];
  days: Map<string, CalendarDay>;
  /** First and last date worth showing (period starts to the final pay date); null with no periods. */
  firstDate: string | null;
  lastDate: string | null;
  today: string;
}

function weekdayOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)).getUTCDay();
}

/**
 * A day-by-day reading of the pay periods. Money is tracked per period, not per day, so which days
 * count as paid is worked out the same way the app already pays things off: payments cover the
 * oldest periods first, and inside a period they cover its working days from the first one on, in
 * proportion to how much of the period's amount has been paid.
 */
export function buildPayCalendar(person: Person, referenceDate: Date): PayCalendar {
  const periods = calculatePeriodStatuses(person, referenceDate);
  const today = formatReferenceDate(referenceDate);
  const days = new Map<string, CalendarDay>();
  const restDays = getRestDays(person);
  const stoppageDays = new Set<string>();
  for (const adjustment of person.salaryAdjustments ?? []) {
    if (adjustment.type !== 'stoppage') continue;
    const last = adjustment.endDate || adjustment.startDate;
    for (let day = adjustment.startDate; day && compareDateStrings(day, last) <= 0;) {
      stoppageDays.add(day);
      day = addDays(day, 1);
    }
  }

  const put = (date: string, kind: CalendarDayKind, periodIndex: number | null) => {
    days.set(date, {
      date,
      kind,
      periodIndex,
      isPayDate: days.get(date)?.isPayDate ?? false,
      isToday: date === today,
    });
  };

  periods.forEach((period, index) => {
    const working: string[] = [];
    // A period runs from its start up to, but not including, the day the next one starts.
    for (
      let day = period.periodStartDate;
      compareDateStrings(day, period.periodEndDate) < 0;
      day = addDays(day, 1)
    ) {
      if (stoppageDays.has(day)) put(day, 'stoppage', index);
      else if (restDays.includes(weekdayOf(day))) put(day, 'rest', index);
      else working.push(day);
    }
    const share = period.amount > 0 ? Math.min(1, period.paidAmount / period.amount) : 0;
    const coveredDays = share * working.length;
    working.forEach((day, position) => {
      if (position + 1 <= coveredDays + 1e-6) put(day, 'paid', index);
      else if (position < coveredDays - 1e-6) put(day, 'partial', index);
      else put(day, compareDateStrings(day, today) <= 0 ? 'unpaid' : 'planned', index);
    });
  });

  for (const period of periods) {
    const existing = days.get(period.payDate);
    if (existing) existing.isPayDate = true;
    else
      days.set(period.payDate, {
        date: period.payDate,
        kind: 'none',
        periodIndex: null,
        isPayDate: true,
        isToday: period.payDate === today,
      });
  }

  const first = periods[0]?.periodStartDate ?? null;
  const lastPeriod = periods[periods.length - 1];
  const last = lastPeriod
    ? compareDateStrings(lastPeriod.payDate, lastPeriod.periodEndDate) > 0
      ? lastPeriod.payDate
      : lastPeriod.periodEndDate
    : null;
  return { periods, days, firstDate: first, lastDate: last, today };
}
