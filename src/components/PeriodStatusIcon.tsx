import type { PeriodStatus } from '../domain/salary';

// Small stroke icons, one per pay-period state, so the state never depends on color alone.
const PATHS: Record<PeriodStatus, React.ReactNode> = {
  paid: <path d="m5 13 4 4L19 7" />,
  // A part payment is drawn by the badge itself (its right half is filled), not by a glyph.
  partial: null,
  overdue: <path d="M12 6v8M12 18v.01" />,
  upcoming: <path d="M12 6v6l4 2.5" />,
};

export function PeriodStatusIcon({ status }: { status: PeriodStatus }) {
  return (
    <svg aria-hidden="true" className="period-status-icon" viewBox="0 0 24 24">
      {PATHS[status]}
    </svg>
  );
}
