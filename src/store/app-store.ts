import { createStore, type StoreApi } from 'zustand/vanilla';

import type { AppRepository } from '../db/repository';
import {
  applyChangeSalary,
  endSalaryWhenArchiving,
  replaceTimeline,
  resetSalaryWhenUnarchiving,
} from '../domain/salary-workflows';
import { DEFAULT_PALETTES } from '../domain/palettes';
import type { DarkPalette, LightPalette, Palettes } from '../domain/palettes';
import { DEFAULT_LANGUAGE } from '../i18n/translations';
import type {
  AppMode,
  Currency,
  EntryCategory,
  EntryType,
  PayDelayMode,
  Person,
  SalaryAdjustment,
  SalaryTimelineEntry,
  ThemeMode,
} from '../types/domain';
import type {
  BackupMetadata,
  CloudSyncMetadata,
  PersistedEntry,
  PersistedPerson,
  ReactBackupData,
} from '../types/persistence';
import {
  applyInspectedBackup,
  type BackupInspection,
  createBackupExport,
  type ImportMode,
  RestoreVerificationError,
} from '../services/backup';
import { createBackupSnapshot } from '../services/backup-health';
import type { CloudBackupEntry, CloudUser } from '../services/cloud-backup';
import type { RestoreVerificationReport } from '../services/restore-verification';

export type PeopleFilter = 'active' | 'archived';
export type SheetName =
  | 'none'
  | 'person-form'
  | 'entry-form'
  | 'statistics'
  | 'settings'
  | 'backup'
  | 'salary-sync'
  | 'salary-history'
  | 'salary-periods'
  | 'salary-adjustment'
  | 'tag-filter'
  | 'theme';

export interface TransientUiState {
  sheet: SheetName;
  personId: string | null;
  entryId: string | null;
}

export interface PersonDraft {
  name: string;
  currency: Currency;
  tagLabel: string;
  tagColor: string;
  salaryEnabled: boolean;
  salaryAmount: number;
  salaryStartDate: string;
  salaryEndDate: string;
  salaryPayPeriodWeeks: number;
  salaryPayDelayMode: PayDelayMode;
  salaryAmountEffectiveDate?: string;
}

export interface EntryDraft {
  amount: number;
  type: EntryType;
  date: string;
  comment: string;
  category?: EntryCategory;
  adjustmentId?: string;
}

type UndoAction =
  | { kind: 'person'; mode: AppMode; index: number; person: PersistedPerson }
  | {
      kind: 'entry';
      mode: AppMode;
      personId: string;
      index: number;
      entry: PersistedEntry;
      /** The bonus this payment was recorded for: it goes with the payment, and comes back with it. */
      adjustment?: { item: SalaryAdjustment; index: number };
    };

export interface AppStoreState {
  initialized: boolean;
  loading: boolean;
  error: string | null;
  mode: AppMode;
  peopleByMode: Record<AppMode, PersistedPerson[]>;
  search: string;
  filter: PeopleFilter;
  tagFilter: string;
  expandedPersonId: string | null;
  theme: ThemeMode;
  palettes: Palettes;
  language: string;
  privacyMode: boolean;
  ui: TransientUiState;
  undoAction: UndoAction | null;
  lastRestoreReport: RestoreVerificationReport | null;
  backupMetadata: BackupMetadata;
  initialize: () => Promise<void>;
  setMode: (mode: AppMode) => Promise<void>;
  setTagFilter: (tag: string) => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
  setLightPalette: (palette: LightPalette) => Promise<void>;
  setDarkPalette: (palette: DarkPalette) => Promise<void>;
  setLanguage: (language: string) => Promise<void>;
  setPrivacyMode: (enabled: boolean) => Promise<void>;
  setSearch: (search: string) => void;
  setFilter: (filter: PeopleFilter) => void;
  setExpandedPerson: (personId: string | null) => void;
  openSheet: (sheet: SheetName, personId?: string | null, entryId?: string | null) => void;
  closeSheet: () => void;
  addPerson: (draft: PersonDraft) => Promise<PersistedPerson>;
  editPerson: (personId: string, draft: PersonDraft) => Promise<void>;
  deletePerson: (personId: string) => Promise<void>;
  toggleArchive: (personId: string) => Promise<void>;
  addEntry: (personId: string, draft: EntryDraft) => Promise<PersistedEntry>;
  editEntry: (personId: string, entryId: string, draft: EntryDraft) => Promise<void>;
  deleteEntry: (personId: string, entryId: string) => Promise<void>;
  undoLastDeletion: () => Promise<void>;
  dismissUndo: () => void;
  syncSalary: (
    personId: string,
    adjustmentAmount: number,
    effectiveDate: string,
    amount?: number,
    payDelayMode?: PayDelayMode,
    periodWeeks?: number,
  ) => Promise<void>;
  updateSalaryTimeline: (personId: string, timeline: SalaryTimelineEntry[]) => Promise<void>;
  setSalaryAdjustments: (personId: string, adjustments: SalaryAdjustment[]) => Promise<void>;
  /** Removes an adjustment together with the payment that was recorded with it, in one step. */
  deleteSalaryAdjustment: (personId: string, adjustmentId: string) => Promise<void>;
  /** Creates, updates or (with null) removes the payment recorded together with a bonus. */
  setAdjustmentPayment: (
    personId: string,
    adjustmentId: string,
    payment: Omit<EntryDraft, 'adjustmentId'> | null,
  ) => Promise<void>;
  setSalaryRestDays: (personId: string, restDays: number[]) => Promise<void>;
  setSalaryCycleDate: (personId: string, cycleDate: string) => Promise<void>;
  importBackup: (
    inspection: Extract<BackupInspection, { valid: true }>,
    mode: ImportMode,
  ) => Promise<RestoreVerificationReport>;
  exportBackup: () => Promise<ReactBackupData>;
  clearError: () => void;
  cloudUser: CloudUser | null;
  cloudBackups: CloudBackupEntry[];
  cloudBusy: boolean;
  cloudError: string | null;
  cloudSyncMetadata: CloudSyncMetadata | null;
  initCloudAuth: () => void;
  signInCloud: (email: string, password: string) => Promise<void>;
  registerCloud: (email: string, password: string) => Promise<void>;
  signOutCloud: () => Promise<void>;
  saveToCloud: () => Promise<void>;
  refreshCloudBackups: () => Promise<void>;
  fetchCloudBackupPayload: (entryId: string) => Promise<string>;
  autoSyncIfNeeded: () => Promise<void>;
}

export interface CloudService {
  onCloudAuthChange: (callback: (user: CloudUser | null) => void) => () => void;
  signInWithEmail: (email: string, password: string) => Promise<CloudUser>;
  registerWithEmail: (email: string, password: string) => Promise<CloudUser>;
  signOutOfCloud: () => Promise<void>;
  saveBackupToCloud: (uid: string, backup: ReactBackupData, referenceDate: Date) => Promise<void>;
  listCloudBackups: (uid: string, referenceDate: Date) => Promise<CloudBackupEntry[]>;
  fetchCloudBackupPayload: (uid: string, entryId: string) => Promise<string>;
}

export interface StoreDependencies {
  repository: AppRepository;
  now?: () => Date;
  createId?: () => string;
  cloud?: CloudService;
}

const EMPTY_UI: TransientUiState = { sheet: 'none', personId: null, entryId: null };
// How long to wait after data stops changing before auto-syncing to the cloud.
const AUTO_SYNC_DEBOUNCE_MS = 30_000;

function defaultId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ?? `acc-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : 'Unexpected application error';
}

function retainPersistedFields(original: PersistedPerson, updated: Person): PersistedPerson {
  return {
    ...original,
    ...updated,
    entries: updated.entries.map((entry) => ({ ...entry })),
  };
}

function personFromDraft(draft: PersonDraft, id: string, createdAt: string): PersistedPerson {
  return {
    id,
    name: draft.name.trim(),
    currency: draft.currency,
    tagLabel: draft.tagLabel.trim(),
    tagColor: draft.tagColor,
    archived: false,
    expanded: false,
    createdAt,
    entries: [],
    ...(draft.salaryEnabled
      ? {
          salaryAmount: draft.salaryAmount,
          salaryStartDate: draft.salaryStartDate,
          salaryEndDate: draft.salaryEndDate,
          salaryPayPeriodWeeks: draft.salaryPayPeriodWeeks,
          salaryPayDelayMode: draft.salaryPayDelayMode,
          salaryCurrency: draft.currency,
        }
      : {}),
  };
}

function applyDraftToPerson(original: PersistedPerson, draft: PersonDraft): PersistedPerson {
  const next = structuredClone(original);
  next.name = draft.name.trim();
  next.tagLabel = draft.tagLabel.trim();
  next.tagColor = draft.tagColor;
  if (draft.salaryEnabled) {
    // Amount/start date/pay period/payment timing are no longer collected here — Change Salary
    // (or, for a brand-new salary, the 'Set Up Salary' redirect right after this save) is the one
    // place that configures those, so an already-configured salary's timeline is left completely
    // untouched. Only the end date is editable from this form.
    next.salaryEndDate = draft.salaryEndDate;
  } else {
    delete next.salaryAmount;
    delete next.salaryStartDate;
    delete next.salaryEndDate;
    delete next.salaryPayPeriodWeeks;
    delete next.salaryPayDay;
    delete next.salaryPayDelayMode;
    delete next.salaryCurrency;
    delete next.salaryPeriodAnchorDate;
    delete next.salaryAccruedBaseline;
    delete next.salaryHistory;
    delete next.salaryTimeline;
    delete next.salaryAdjustments;
    delete next.salaryRestDays;
    delete next.salaryCycleDate;
  }
  return next;
}

/**
 * When the payment of a bonus is edited, the bonus follows its amount, so the two never disagree
 * about what was given. (Its own date stays: when it was earned and when it was paid differ.)
 */
function syncedAdjustments(
  person: PersistedPerson,
  entryId: string,
  amount: number,
): Pick<PersistedPerson, 'salaryAdjustments'> {
  const adjustmentId = person.entries.find((entry) => entry.id === entryId)?.adjustmentId;
  if (!adjustmentId || !person.salaryAdjustments) return {};
  return {
    salaryAdjustments: person.salaryAdjustments.map((item) =>
      item.id === adjustmentId ? { ...item, amount: Math.round(amount) } : item,
    ),
  };
}

function entryFromDraft(draft: EntryDraft, id: string): PersistedEntry {
  const category = draft.category;
  return {
    id,
    amount: Math.round(draft.amount),
    type: draft.type,
    date: draft.date,
    comment: draft.comment.trim(),
    ...(category ? { category } : {}),
    ...(draft.adjustmentId ? { adjustmentId: draft.adjustmentId } : {}),
  };
}

export function createAppStore(dependencies: StoreDependencies): StoreApi<AppStoreState> {
  const repository = dependencies.repository;
  const now = dependencies.now ?? (() => new Date());
  const createId = dependencies.createId ?? defaultId;
  let cloudServiceCache: CloudService | null = dependencies.cloud ?? null;
  let cloudAuthSubscribed = false;
  const resolveCloud = async (): Promise<CloudService> => {
    if (!cloudServiceCache) {
      cloudServiceCache = await import('../services/cloud-backup');
    }
    return cloudServiceCache;
  };

  const store = createStore<AppStoreState>()((set, get) => {
    const persistModePeople = async (mode: AppMode, people: PersistedPerson[]) => {
      await repository.replacePeople(mode, people);
      set((state) => ({ peopleByMode: { ...state.peopleByMode, [mode]: people } }));
    };

    const withError = async <T>(operation: () => Promise<T>): Promise<T> => {
      try {
        set({ error: null });
        return await operation();
      } catch (error) {
        set({ error: messageFrom(error) });
        throw error;
      }
    };

    return {
      initialized: false,
      loading: false,
      error: null,
      mode: 'personal',
      peopleByMode: { personal: [], work: [] },
      search: '',
      filter: 'active',
      tagFilter: '',
      expandedPersonId: null,
      theme: 'system',
      palettes: DEFAULT_PALETTES,
      language: DEFAULT_LANGUAGE,
      privacyMode: false,
      ui: EMPTY_UI,
      undoAction: null,
      lastRestoreReport: null,
      backupMetadata: { lastBackup: '', count: 0 },
      cloudUser: null,
      cloudBackups: [],
      cloudBusy: false,
      cloudError: null,
      cloudSyncMetadata: null,

      async initialize() {
        if (get().initialized || get().loading) return;
        set({ loading: true, error: null });
        try {
          await repository.initialize();
          const [
            personal,
            work,
            mode,
            tagFilter,
            theme,
            palettes,
            language,
            privacyMode,
            backupMetadata,
            cloudSyncMetadata,
          ] = await Promise.all([
            repository.getPeople('personal'),
            repository.getPeople('work'),
            repository.getMode(),
            repository.getTagFilter(),
            repository.getTheme(),
            repository.getPalettes(),
            repository.getLanguage(),
            repository.getPrivacyMode(),
            repository.getBackupMetadata(),
            repository.getCloudSyncMetadata(),
          ]);
          set({
            initialized: true,
            loading: false,
            peopleByMode: { personal, work },
            mode,
            tagFilter,
            theme,
            palettes,
            language,
            privacyMode,
            backupMetadata,
            cloudSyncMetadata,
          });
        } catch (error) {
          set({ loading: false, error: messageFrom(error) });
        }
      },

      async setMode(mode) {
        await withError(async () => {
          await repository.setMode(mode);
          set({ mode, search: '', filter: 'active', expandedPersonId: null });
        });
      },

      async setTagFilter(tag) {
        await withError(async () => {
          await repository.setTagFilter(tag);
          set({ tagFilter: tag });
        });
      },

      async setTheme(theme) {
        await withError(async () => {
          await repository.setTheme(theme);
          set({ theme });
        });
      },

      async setLightPalette(palette) {
        await withError(async () => {
          await repository.setLightPalette(palette);
          set((state) => ({ palettes: { ...state.palettes, light: palette } }));
        });
      },

      async setDarkPalette(palette) {
        await withError(async () => {
          await repository.setDarkPalette(palette);
          set((state) => ({ palettes: { ...state.palettes, dark: palette } }));
        });
      },

      async setLanguage(language) {
        await withError(async () => {
          await repository.setLanguage(language);
          set({ language });
        });
      },

      async setPrivacyMode(enabled) {
        await withError(async () => {
          await repository.setPrivacyMode(enabled);
          set({ privacyMode: enabled });
        });
      },

      setSearch(search) {
        set({ search });
      },
      setFilter(filter) {
        set({ filter, expandedPersonId: null });
      },
      setExpandedPerson(personId) {
        set({ expandedPersonId: personId });
      },
      openSheet(sheet, personId = null, entryId = null) {
        set({ ui: { sheet, personId, entryId } });
      },
      closeSheet() {
        set({ ui: EMPTY_UI });
      },

      async addPerson(draft) {
        return withError(async () => {
          const state = get();
          const created = personFromDraft(draft, createId(), now().toISOString());
          await persistModePeople(state.mode, [created, ...state.peopleByMode[state.mode]]);
          return created;
        });
      },

      async editPerson(personId, draft) {
        await withError(async () => {
          const state = get();
          const people = state.peopleByMode[state.mode].map((person) =>
            person.id === personId ? applyDraftToPerson(person, draft) : person,
          );
          await persistModePeople(state.mode, people);
        });
      },

      async deletePerson(personId) {
        await withError(async () => {
          const state = get();
          const people = state.peopleByMode[state.mode];
          const index = people.findIndex((person) => person.id === personId);
          if (index < 0) return;
          const removed = people[index];
          if (!removed) return;
          await persistModePeople(
            state.mode,
            people.filter((person) => person.id !== personId),
          );
          set({ undoAction: { kind: 'person', mode: state.mode, index, person: removed } });
        });
      },

      async toggleArchive(personId) {
        await withError(async () => {
          const state = get();
          const people = state.peopleByMode[state.mode].map((person) => {
            if (person.id !== personId) return person;
            const isSalaried =
              state.mode === 'work' && person.salaryAmount && person.salaryStartDate;
            if (person.archived && isSalaried) {
              return retainPersistedFields(person, resetSalaryWhenUnarchiving(person, now()));
            }
            if (!person.archived && isSalaried) {
              return retainPersistedFields(
                person,
                endSalaryWhenArchiving({ ...person, archived: true, expanded: false }, now()),
              );
            }
            return { ...person, archived: !person.archived, expanded: false };
          });
          await persistModePeople(state.mode, people);
          set({ expandedPersonId: null });
        });
      },

      async addEntry(personId, draft) {
        return withError(async () => {
          const state = get();
          const created = entryFromDraft(draft, createId());
          const people = state.peopleByMode[state.mode].map((person) =>
            person.id === personId ? { ...person, entries: [created, ...person.entries] } : person,
          );
          await persistModePeople(state.mode, people);
          return created;
        });
      },

      async editEntry(personId, entryId, draft) {
        await withError(async () => {
          const state = get();
          const people = state.peopleByMode[state.mode].map((person) =>
            person.id === personId
              ? {
                  ...person,
                  entries: person.entries.map((entry) =>
                    entry.id === entryId ? { ...entry, ...entryFromDraft(draft, entryId) } : entry,
                  ),
                  ...syncedAdjustments(person, entryId, draft.amount),
                }
              : person,
          );
          await persistModePeople(state.mode, people);
        });
      },

      async deleteEntry(personId, entryId) {
        await withError(async () => {
          const state = get();
          let removed: PersistedEntry | undefined;
          let removedIndex = -1;
          let removedAdjustment: { item: SalaryAdjustment; index: number } | undefined;
          const people = state.peopleByMode[state.mode].map((person) => {
            if (person.id !== personId) return person;
            removedIndex = person.entries.findIndex((entry) => entry.id === entryId);
            removed = person.entries[removedIndex];
            const next = {
              ...person,
              entries: person.entries.filter((entry) => entry.id !== entryId),
            };
            // A bonus's payment and the bonus are one record: deleting either deletes both.
            if (removed?.adjustmentId) {
              const adjustments = person.salaryAdjustments ?? [];
              const index = adjustments.findIndex((item) => item.id === removed!.adjustmentId);
              if (index >= 0) {
                removedAdjustment = { item: adjustments[index]!, index };
                const remaining = adjustments.filter((_, position) => position !== index);
                if (remaining.length > 0) next.salaryAdjustments = remaining;
                else delete next.salaryAdjustments;
              }
            }
            return next;
          });
          if (!removed || removedIndex < 0) return;
          await persistModePeople(state.mode, people);
          set({
            undoAction: {
              kind: 'entry',
              mode: state.mode,
              personId,
              index: removedIndex,
              entry: removed,
              ...(removedAdjustment ? { adjustment: removedAdjustment } : {}),
            },
          });
        });
      },

      async undoLastDeletion() {
        const undo = get().undoAction;
        if (!undo) return;
        await withError(async () => {
          const people = [...get().peopleByMode[undo.mode]];
          if (undo.kind === 'person') {
            people.splice(Math.min(undo.index, people.length), 0, undo.person);
          } else {
            const personIndex = people.findIndex((person) => person.id === undo.personId);
            const target = people[personIndex];
            if (!target) return;
            const entries = [...target.entries];
            entries.splice(Math.min(undo.index, entries.length), 0, undo.entry);
            const restored = { ...target, entries };
            if (undo.adjustment) {
              const adjustments = [...(target.salaryAdjustments ?? [])];
              adjustments.splice(
                Math.min(undo.adjustment.index, adjustments.length),
                0,
                undo.adjustment.item,
              );
              restored.salaryAdjustments = adjustments;
            }
            people[personIndex] = restored;
          }
          await persistModePeople(undo.mode, people);
          set({ undoAction: null });
        });
      },

      dismissUndo() {
        set({ undoAction: null });
      },

      async syncSalary(
        personId,
        adjustmentAmount,
        effectiveDate,
        amount,
        payDelayMode,
        periodWeeks,
      ) {
        await withError(async () => {
          const state = get();
          const referenceDate = now();
          const people = state.peopleByMode[state.mode].map((person) =>
            person.id === personId
              ? retainPersistedFields(
                  person,
                  applyChangeSalary(person, {
                    effectiveDate,
                    adjustmentAmount,
                    adjustmentEntryId: createId(),
                    referenceDate,
                    ...(amount === undefined ? {} : { amount }),
                    ...(payDelayMode === undefined ? {} : { payDelayMode }),
                    ...(periodWeeks === undefined ? {} : { periodWeeks }),
                  }),
                )
              : person,
          );
          await persistModePeople(state.mode, people);
        });
      },

      async updateSalaryTimeline(personId, timeline) {
        await withError(async () => {
          const state = get();
          const people = state.peopleByMode[state.mode].map((person) =>
            person.id === personId
              ? retainPersistedFields(person, replaceTimeline(person, timeline))
              : person,
          );
          await persistModePeople(state.mode, people);
        });
      },

      async setSalaryAdjustments(personId, adjustments) {
        await withError(async () => {
          const state = get();
          const people = state.peopleByMode[state.mode].map((person) => {
            if (person.id !== personId) return person;
            const next = { ...person };
            if (adjustments.length > 0) next.salaryAdjustments = adjustments;
            else delete next.salaryAdjustments;
            return next;
          });
          await persistModePeople(state.mode, people);
        });
      },

      async deleteSalaryAdjustment(personId, adjustmentId) {
        await withError(async () => {
          const state = get();
          const people = state.peopleByMode[state.mode].map((person) => {
            if (person.id !== personId) return person;
            const remaining = (person.salaryAdjustments ?? []).filter(
              (item) => item.id !== adjustmentId,
            );
            const next = {
              ...person,
              entries: person.entries.filter((entry) => entry.adjustmentId !== adjustmentId),
            };
            if (remaining.length > 0) next.salaryAdjustments = remaining;
            else delete next.salaryAdjustments;
            return next;
          });
          await persistModePeople(state.mode, people);
        });
      },

      async setAdjustmentPayment(personId, adjustmentId, payment) {
        await withError(async () => {
          const state = get();
          const people = state.peopleByMode[state.mode].map((person) => {
            if (person.id !== personId) return person;
            const linked = person.entries.filter((entry) => entry.adjustmentId === adjustmentId);
            if (!payment) {
              return linked.length === 0
                ? person
                : {
                    ...person,
                    entries: person.entries.filter((entry) => entry.adjustmentId !== adjustmentId),
                  };
            }
            if (linked.length === 0) {
              const created = entryFromDraft({ ...payment, adjustmentId }, createId());
              return { ...person, entries: [created, ...person.entries] };
            }
            // Keep the first payment where it is (same id, same place in the list), updated; any
            // stray duplicates go.
            const keepId = linked[0]!.id;
            return {
              ...person,
              entries: person.entries
                .filter((entry) => entry.adjustmentId !== adjustmentId || entry.id === keepId)
                .map((entry) =>
                  entry.id === keepId
                    ? { ...entry, ...entryFromDraft({ ...payment, adjustmentId }, keepId) }
                    : entry,
                ),
            };
          });
          await persistModePeople(state.mode, people);
        });
      },

      async setSalaryRestDays(personId, restDays) {
        await withError(async () => {
          const state = get();
          const chosen = [...new Set(restDays)].sort();
          const people = state.peopleByMode[state.mode].map((person) => {
            if (person.id !== personId) return person;
            const next = { ...person };
            // Sunday only is what an unset value already means, so it isn't stored.
            if (chosen.length === 1 && chosen[0] === 0) delete next.salaryRestDays;
            else next.salaryRestDays = chosen;
            return next;
          });
          await persistModePeople(state.mode, people);
        });
      },

      async setSalaryCycleDate(personId, cycleDate) {
        await withError(async () => {
          const state = get();
          const people = state.peopleByMode[state.mode].map((person) => {
            if (person.id !== personId) return person;
            const next = { ...person };
            // Empty means 'no cycle date': back to the original behaviour.
            if (cycleDate) next.salaryCycleDate = cycleDate;
            else delete next.salaryCycleDate;
            return next;
          });
          await persistModePeople(state.mode, people);
        });
      },

      async importBackup(inspection, importMode) {
        return withError(async () => {
          let report: RestoreVerificationReport;
          try {
            report = await applyInspectedBackup(
              repository,
              inspection,
              importMode,
              now(),
              createId,
            );
          } catch (error) {
            if (error instanceof RestoreVerificationError) {
              set({ lastRestoreReport: error.report });
            }
            throw error;
          }
          const [personal, work] = await Promise.all([
            repository.getPeople('personal'),
            repository.getPeople('work'),
          ]);
          set({ peopleByMode: { personal, work }, lastRestoreReport: report });
          return report;
        });
      },

      async exportBackup() {
        return withError(async () => {
          const backup = await createBackupExport(repository, now());
          const metadata = await repository.getBackupMetadata();
          const snapshot = createBackupSnapshot(backup);
          const nextMetadata: BackupMetadata = {
            lastBackup: backup.exportDate,
            count: metadata.count + 1,
            ...snapshot,
          };
          await repository.setBackupMetadata(nextMetadata);
          set({ backupMetadata: nextMetadata });
          return backup;
        });
      },

      clearError() {
        set({ error: null });
      },

      initCloudAuth() {
        if (cloudAuthSubscribed) return;
        cloudAuthSubscribed = true;
        void resolveCloud().then((cloud) =>
          cloud.onCloudAuthChange((user) => {
            set({ cloudUser: user });
            if (user) void get().autoSyncIfNeeded();
          }),
        );
      },

      async signInCloud(email, password) {
        set({ cloudError: null, cloudBusy: true });
        try {
          const cloud = await resolveCloud();
          const user = await cloud.signInWithEmail(email, password);
          set({ cloudUser: user, cloudBusy: false });
        } catch (error) {
          set({ cloudBusy: false, cloudError: messageFrom(error) });
        }
      },

      async registerCloud(email, password) {
        set({ cloudError: null, cloudBusy: true });
        try {
          const cloud = await resolveCloud();
          const user = await cloud.registerWithEmail(email, password);
          set({ cloudUser: user, cloudBusy: false });
        } catch (error) {
          set({ cloudBusy: false, cloudError: messageFrom(error) });
        }
      },

      async signOutCloud() {
        set({ cloudError: null, cloudBusy: true });
        try {
          const cloud = await resolveCloud();
          await cloud.signOutOfCloud();
          set({ cloudUser: null, cloudBackups: [], cloudBusy: false });
        } catch (error) {
          set({ cloudBusy: false, cloudError: messageFrom(error) });
        }
      },

      async saveToCloud() {
        const user = get().cloudUser;
        if (!user) {
          set({ cloudError: 'Sign in first' });
          return;
        }
        set({ cloudError: null, cloudBusy: true });
        try {
          const cloud = await resolveCloud();
          const backup = await createBackupExport(repository, now());
          await cloud.saveBackupToCloud(user.uid, backup, now());
          const metadata: CloudSyncMetadata = {
            signature: createBackupSnapshot(backup).dataSignature,
            syncedAt: now().toISOString(),
          };
          await repository.setCloudSyncMetadata(metadata);
          set({ cloudBusy: false, cloudSyncMetadata: metadata });
        } catch (error) {
          set({ cloudBusy: false, cloudError: messageFrom(error) });
        }
      },

      async autoSyncIfNeeded() {
        const user = get().cloudUser;
        if (!user) return;
        const currentSignature = createBackupSnapshot(get().peopleByMode).dataSignature;
        if (get().cloudSyncMetadata?.signature === currentSignature) return;
        await get().saveToCloud();
      },

      async refreshCloudBackups() {
        const user = get().cloudUser;
        if (!user) return;
        set({ cloudError: null, cloudBusy: true });
        try {
          const cloud = await resolveCloud();
          const entries = await cloud.listCloudBackups(user.uid, now());
          set({ cloudBackups: entries, cloudBusy: false });
        } catch (error) {
          set({ cloudBusy: false, cloudError: messageFrom(error) });
        }
      },

      async fetchCloudBackupPayload(entryId) {
        const user = get().cloudUser;
        if (!user) throw new Error('Sign in first');
        set({ cloudError: null, cloudBusy: true });
        try {
          const cloud = await resolveCloud();
          const payload = await cloud.fetchCloudBackupPayload(user.uid, entryId);
          set({ cloudBusy: false });
          return payload;
        } catch (error) {
          set({ cloudBusy: false, cloudError: messageFrom(error) });
          throw error;
        }
      },
    };
  });

  let autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
  store.subscribe((state, previous) => {
    if (state.peopleByMode === previous.peopleByMode) return;
    if (!state.cloudUser) return;
    if (autoSyncTimer) clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(() => {
      autoSyncTimer = null;
      void store.getState().autoSyncIfNeeded();
    }, AUTO_SYNC_DEBOUNCE_MS);
  });

  return store;
}
