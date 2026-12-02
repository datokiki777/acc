import {
  CLOUD_HISTORY_MAX_RECORDS,
  planHistoryRetention,
  type HistoryDoc,
} from './cloud-retention';

/** n consecutive daily copies, the newest on `last` (a Date), oldest first. */
function daily(count: number, last: Date): HistoryDoc[] {
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(last.getFullYear(), last.getMonth(), last.getDate() - (count - 1 - index));
    const key = [
      day.getFullYear(),
      String(day.getMonth() + 1).padStart(2, '0'),
      String(day.getDate()).padStart(2, '0'),
    ].join('-');
    return { id: key };
  });
}

describe('cloud history retention', () => {
  it('drops exactly the oldest copy when a 31st day is added', () => {
    const docs = daily(31, new Date(2026, 9, 30));
    expect(CLOUD_HISTORY_MAX_RECORDS).toBe(30);
    expect(planHistoryRetention(docs).remove).toEqual([docs[0]!.id]);
  });

  it('removes nothing while there are 30 or fewer', () => {
    expect(planHistoryRetention(daily(30, new Date(2026, 9, 30))).remove).toEqual([]);
    expect(planHistoryRetention(daily(5, new Date(2026, 9, 30))).remove).toEqual([]);
  });

  it('has no age limit: after a ten-month pause the last 30 stay and only one old copy goes', () => {
    const docs = [...daily(30, new Date(2026, 0, 1)), ...daily(1, new Date(2026, 10, 1))];
    const plan = planHistoryRetention(docs);
    expect(plan.remove).toEqual([docs[0]!.id]);
  });

  it('ignores documents whose id is not a date', () => {
    const docs = [...daily(30, new Date(2026, 9, 30)), { id: 'notes' }];
    expect(planHistoryRetention(docs).remove).toEqual([]);
  });
});
