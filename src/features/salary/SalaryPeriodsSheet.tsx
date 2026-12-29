import { useMemo } from 'react';

import { BottomSheet } from '../../components/BottomSheet';
import { useAppNavigation } from '../../app/useAppNavigation';
import { buildPayCalendar } from '../../domain/pay-calendar';
import type { AppliedAdjustment } from '../../domain/salary';
import { useTranslation } from '../../i18n/useTranslation';
import { useAppStore } from '../../store/hooks';
import { formatMoney } from '../../utils/format';
import { PayCalendar } from './PayCalendar';

export function SalaryPeriodsSheet() {
  const t = useTranslation();
  const { requestClose } = useAppNavigation();
  const openSheet = useAppStore((state) => state.openSheet);
  const personId = useAppStore((state) => state.ui.personId);
  const person = useAppStore((state) =>
    state.peopleByMode.work.find((candidate) => candidate.id === personId),
  );
  const calendar = useMemo(() => (person ? buildPayCalendar(person, new Date()) : null), [person]);
  if (!person || !calendar) return null;

  const adjustments = new Map<string, AppliedAdjustment>();
  for (const period of calendar.periods)
    for (const item of period.adjustments) adjustments.set(item.id, item);
  const describe = (item: AppliedAdjustment) => {
    const label =
      item.type === 'stoppage'
        ? `${t('Stoppage')} · ${item.days ?? 0} ${t('days')}`
        : item.type === 'bonus'
          ? t('Bonus')
          : t('Deduction');
    const sign = item.amount < 0 ? '−' : '+';
    return `${label} · ${sign}${formatMoney(Math.abs(item.amount), person.currency, false)}${item.note ? ` · ${item.note}` : ''}`;
  };

  return (
    <BottomSheet onClose={requestClose} title={t('Pay periods')}>
      <button
        className="text-button payroll-action period-add-adjustment"
        onClick={() => openSheet('salary-adjustment', person.id, null)}
        type="button"
      >
        + {t('Add stoppage')}
      </button>
      <PayCalendar calendar={calendar} currency={person.currency} />
      {adjustments.size > 0 && (
        <div className="cal-stoppages">
          {[...adjustments.values()].map((item) => (
            <button
              className={`period-adjustment ${item.amount < 0 ? 'is-negative' : 'is-positive'}`}
              key={item.id}
              onClick={() => openSheet('salary-adjustment', person.id, item.id)}
              type="button"
            >
              {describe(item)}
            </button>
          ))}
        </div>
      )}
    </BottomSheet>
  );
}
