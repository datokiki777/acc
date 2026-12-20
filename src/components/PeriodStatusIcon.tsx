import type { PeriodStatus } from '../domain/salary';

// Small stroke icons, one per pay-period state, so the state never depends on color alone.
const PATHS: Record<PeriodStatus, React.ReactNode> = {
  paid: <path d="m5 13 4 4L19 7" />,
  // The round badge around the icon is the only circle: half-filled disc for a part payment.
  partial: <path d="M9 5.5a6.5 6.5 0 0 1 0 13Z" fill="currentcolor" />,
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
