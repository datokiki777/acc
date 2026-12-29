import { useMemo, useState } from 'react';

import { PeriodStatusIcon } from '../../components/PeriodStatusIcon';
import { addDays } from '../../domain/pay-dates';
import type {
  CalendarDay,
  CalendarDayKind,
  PayCalendar as PayCalendarData,
} from '../../domain/pay-calendar';
import { useTranslation } from '../../i18n/useTranslation';
import type { Currency } from '../../types/domain';
import { formatDate, formatMoney } from '../../utils/format';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const STATUS_LABELS = {
  paid: 'Paid',
  partial: 'Partly paid',
  overdue: 'Overdue',
  upcoming: 'Upcoming',
} as const;

const KIND_LABELS: Record<CalendarDayKind, string> = {
  paid: 'Paid',
  partial: 'Partly paid',
  overdue: 'Overdue',
  unpaid: 'Worked, not paid yet',
  planned: 'Working day ahead',
  rest: 'Rest day',
  stoppage: 'Stoppage',
  none: '',
};

/** Small stroke glyphs, so a day's state never depends on colour alone. */
function Glyph({ kind }: { kind: CalendarDayKind }) {
  const path =
    kind === 'paid'
      ? 'm6 13 4 4L18 8'
      : kind === 'overdue'
        ? 'M12 6v8M12 18v.01'
        : kind === 'unpaid'
          ? 'M12 6 19 18H5Z'
          : kind === 'rest'
            ? 'M18 14.5A7 7 0 0 1 9.5 6 6.5 6.5 0 1 0 18 14.5Z'
            : kind === 'stoppage'
              ? 'M9 7v10M15 7v10'
              : '';
  if (!path) return null;
  return (
    <svg aria-hidden="true" className="cal-glyph" viewBox="0 0 24 24">
      <path d={path} />
    </svg>
  );
}

function monthOf(date: string): string {
  return date.slice(0, 7);
}

function shiftMonth(month: string, step: number): string {
  const [year, number] = month.split('-').map(Number);
  const index = (year ?? 1970) * 12 + ((number ?? 1) - 1) + step;
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}

interface PayCalendarProps {
  calendar: PayCalendarData;
  currency: Currency;
}

/** The pay periods as a month calendar: every day coloured by whether it is paid, worked or resting. */
export function PayCalendar({ calendar, currency }: PayCalendarProps) {
  const t = useTranslation();
  const { periods, days, firstDate, lastDate, today } = calendar;
  const firstMonth = firstDate ? monthOf(firstDate) : monthOf(today);
  const lastMonth = lastDate ? monthOf(lastDate) : monthOf(today);
  const clamp = (month: string) =>
    month < firstMonth ? firstMonth : month > lastMonth ? lastMonth : month;
  const [month, setMonth] = useState(() => clamp(monthOf(today)));
  const [selected, setSelected] = useState<string | null>(null);

  const cells = useMemo(() => {
    const monthStart = `${month}-01`;
    const offset = (new Date(`${monthStart}T00:00:00Z`).getUTCDay() + 6) % 7;
    const [year, number] = month.split('-').map(Number);
    const length = new Date(Date.UTC(year ?? 1970, number ?? 1, 0)).getUTCDate();
    const list: (string | null)[] = Array.from({ length: offset }, () => null);
    for (let day = 0; day < length; day += 1) list.push(addDays(monthStart, day));
    return list;
  }, [month]);

  // The period shown under the calendar: the tapped day's, else the one running today, else the last.
  const selectedDay = selected ? days.get(selected) : undefined;
  const activeIndex =
    selectedDay?.periodIndex ??
    periods.findIndex((period) => period.periodStartDate <= today && today < period.periodEndDate);
  const period = periods[activeIndex >= 0 ? activeIndex : periods.length - 1];
  const [yearText, monthText] = month.split('-');
  const monthName = t(MONTHS[Number(monthText) - 1] ?? '');

  const dayLabel = (day: CalendarDay | undefined, date: string) =>
    [
      formatDate(date),
      day && KIND_LABELS[day.kind] ? t(KIND_LABELS[day.kind]) : '',
      day?.isPayDate ? t('Pay date') : '',
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <div className="pay-calendar">
      <div className="cal-head">
        <button
          aria-label={t('Previous month')}
          className="cal-nav"
          disabled={month <= firstMonth}
          onClick={() => setMonth(shiftMonth(month, -1))}
          type="button"
        >
          ‹
        </button>
        <strong aria-live="polite">
          {monthName} {yearText}
        </strong>
        <button
          aria-label={t('Next month')}
          className="cal-nav"
          disabled={month >= lastMonth}
          onClick={() => setMonth(shiftMonth(month, 1))}
          type="button"
        >
          ›
        </button>
      </div>
      <div aria-label={`${monthName} ${yearText}`} className="cal-grid" role="grid">
        {WEEKDAYS.map((name) => (
          <span className="cal-weekday" key={name}>
            {t(name)}
          </span>
        ))}
        {cells.map((date, index) => {
          if (!date) return <span key={`blank-${index}`} />;
          const day = days.get(date);
          const kind = day?.kind ?? 'none';
          return (
            <button
              aria-label={dayLabel(day, date)}
              aria-pressed={selected === date}
              className={[
                'cal-day',
                `is-${kind}`,
                day?.isPayDate ? 'is-pay-date' : '',
                day?.isToday ? 'is-today' : '',
                day?.due ? 'is-due' : '',
                selected === date ? 'is-selected' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              key={date}
              onClick={() => setSelected(date === selected ? null : date)}
              type="button"
            >
              <span>{Number(date.slice(8))}</span>
              <Glyph kind={kind} />
            </button>
          );
        })}
      </div>
      <ul className="cal-legend">
        <li className="is-paid">
          <Glyph kind="paid" />
          {t('Paid')}
        </li>
        <li className="is-overdue">
          <Glyph kind="overdue" />
          {t('Overdue')}
        </li>
        <li className="is-unpaid">
          <Glyph kind="unpaid" />
          {t('Worked, not paid yet')}
        </li>
        <li className="is-rest">
          <Glyph kind="rest" />
          {t('Rest day')}
        </li>
        <li className="is-stoppage">
          <Glyph kind="stoppage" />
          {t('Stoppage')}
        </li>
        <li className="is-pay-date">{t('Pay date')}</li>
      </ul>
      {period && (
        <div className={`cal-period is-${period.status}`}>
          <span className="period-list-icon">
            <PeriodStatusIcon status={period.status} />
          </span>
          <span className="period-list-text">
            <strong>
              {t('Worked')} {formatDate(period.periodStartDate).slice(0, 5)} –{' '}
              {formatDate(period.periodEndDate).slice(0, 5)}
            </strong>
            <small>
              {t(STATUS_LABELS[period.status])}
              {period.status === 'partial' &&
                ` · ${formatMoney(period.paidAmount, currency, false)} / ${formatMoney(period.amount, currency, false)}`}
            </small>
            <small className="period-list-range">
              {t('Pay date')} {formatDate(period.payDate)}
            </small>
          </span>
          <span className="period-list-amounts">
            <strong className="period-list-amount">
              {formatMoney(period.amount, currency, false)}
            </strong>
            {period.baseAmount !== period.amount && (
              <small className="period-list-base">
                {formatMoney(period.baseAmount, currency, false)}
              </small>
            )}
          </span>
        </div>
      )}
    </div>
  );
}
