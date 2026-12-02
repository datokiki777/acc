// How many cloud history copies are kept. Pure (no Firebase) so the rule can be tested.

/** One copy per day; at most this many are kept, today's included. */
export const CLOUD_HISTORY_MAX_RECORDS = 30;

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export interface HistoryDoc {
  id: string;
}

export interface RetentionPlan {
  /** Copies to delete. */
  remove: string[];
}

/**
 * What to do with the history copies after a save.
 *
 * Counted, never aged: the newest 30 daily copies are kept and anything beyond that goes, one per
 * new day. There is no expiry of any kind, so a pause of ten months leaves the last 30 untouched.
 * Documents whose id is not a date are neither counted nor touched.
 */
export function planHistoryRetention(docs: HistoryDoc[]): RetentionPlan {
  const dated = docs
    .filter((doc) => DATE_KEY.test(doc.id))
    .sort((first, second) => (first.id < second.id ? 1 : -1));
  return { remove: dated.slice(CLOUD_HISTORY_MAX_RECORDS).map((doc) => doc.id) };
}
