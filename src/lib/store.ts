import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AdaptRecord, AppData, Entry, RitualDay, FocusSession, Goal, Habit, MoodEntry, Settings, WatchMetrics, WeeklyReview } from './types';
import { addDays, todayKey, weekStartOf } from './date';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  theme: 'system',
  weekStart: 1,
  accent: '#c8643b',
  notifications: false,
  confetti: false,
  sound: true,
  pomoWork: 25,
  pomoShort: 5,
  pomoLong: 15,
  pomoEvery: 4,
  pomoGoal: 8,
  pomoAuto: false,
  fontScale: 1,
  ritualMorning: '08:00',
  ritualEvening: '21:30',
  pushMorning: true,
  pushHabits: true,
  pushEvening: true,
  pushActive: false,
};

export const emptyData = (): AppData => ({
  version: 1,
  habits: [],
  logs: {},
  moods: {},
  watch: {},
  focus: [],
  goals: [],
  reviews: {},
  settings: { ...DEFAULT_SETTINGS },
  unlocked: {},
  rituals: {},
  adapt: {},
});

const EDIT_KEYS = new Set(['name', 'kind', 'target', 'frequency', 'archived', 'schedule', 'category', 'nonNegotiable']);
/** Registra que cambiaste tus hábitos ese día (para notar cuando rediseñás más de lo que ejecutás). */
function logEdit(st: Settings): Settings {
  return { ...st, editLog: [...(st.editLog ?? []), todayKey()].slice(-60) };
}

interface Actions {
  addHabit: (h: Omit<Habit, 'id' | 'createdAt' | 'archived' | 'order'> & Partial<Pick<Habit, 'createdAt'>>) => string;
  updateHabit: (id: string, patch: Partial<Habit>) => void;
  deleteHabit: (id: string) => void;
  reorderHabits: (ids: string[]) => void;
  setEntry: (date: string, habitId: string, entry: (Entry & { at?: number }) | null) => void;
  setMood: (date: string, mood: Partial<MoodEntry>) => void;
  deleteMood: (date: string) => void;
  setWatch: (date: string, m: WatchMetrics | null) => void;
  addFocus: (s: Omit<FocusSession, 'id' | 'at' | 'date'>) => void;
  deleteFocus: (id: string) => void;
  upsertGoal: (g: Partial<Goal> & { title: string }) => void;
  deleteGoal: (id: string) => void;
  setReview: (r: WeeklyReview) => void;
  setSettings: (s: Partial<Settings>) => void;
  unlock: (ids: string[]) => void;
  setRitual: (date: string, part: 'morning' | 'evening', v: RitualDay['morning'] | RitualDay['evening'] | null) => void;
  setAdapt: (habitId: string, r: AdaptRecord) => void;
  /** cambia la meta desde una fecha, guardando la anterior para no alterar los días pasados */
  changeGoal: (habitId: string, from: string, change: { target?: number; times?: number }) => void;
  replaceAll: (d: AppData) => void;
  reset: () => void;
}

export type Store = AppData & Actions;

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...emptyData(),
      addHabit: (h) => {
        const id = uid();
        const order = get().habits.length;
        set((s) => ({
          habits: [...s.habits, { ...h, id, createdAt: h.createdAt ?? todayKey(), archived: false, order }],
          settings: logEdit(s.settings),
        }));
        return id;
      },
      updateHabit: (id, patch) =>
        set((s) => ({
          habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)),
          settings: Object.keys(patch).some((k) => EDIT_KEYS.has(k)) ? logEdit(s.settings) : s.settings,
        })),
      deleteHabit: (id) =>
        set((s) => {
          const logs = { ...s.logs };
          for (const d of Object.keys(logs)) {
            if (logs[d][id]) {
              const { [id]: _, ...rest } = logs[d];
              logs[d] = rest;
            }
          }
          return { habits: s.habits.filter((h) => h.id !== id), logs, settings: logEdit(s.settings) };
        }),
      reorderHabits: (ids) =>
        set((s) => ({
          habits: s.habits.map((h) => ({ ...h, order: ids.indexOf(h.id) === -1 ? h.order : ids.indexOf(h.id) })),
        })),
      setEntry: (date, habitId, entry) =>
        set((s) => {
          const day = { ...(s.logs[date] ?? {}) };
          if (entry === null) delete day[habitId];
          else day[habitId] = { ...entry, at: entry.at ?? Date.now() };
          const habits = entry && s.habits.some((h) => h.id === habitId && date < h.createdAt)
            ? s.habits.map((h) => (h.id === habitId ? { ...h, createdAt: date } : h))
            : s.habits;
          return { logs: { ...s.logs, [date]: day }, habits };
        }),
      setMood: (date, mood) =>
        set((s) => {
          const prev: MoodEntry = s.moods[date] ?? {
            date,
            mood: 3,
            energy: 3,
            stress: 3,
            emotions: [],
            tags: [],
            gratitude: [],
            note: '',
            updatedAt: Date.now(),
          };
          return { moods: { ...s.moods, [date]: { ...prev, ...mood, date, updatedAt: Date.now() } } };
        }),
      deleteMood: (date) =>
        set((s) => {
          const { [date]: _, ...rest } = s.moods;
          return { moods: rest };
        }),
      setWatch: (date, m) =>
        set((s) => {
          const watch = { ...s.watch };
          if (!m || !Object.keys(m).length) delete watch[date];
          else watch[date] = m;
          return { watch };
        }),
      addFocus: (f) =>
        set((s) => ({ focus: [...s.focus, { ...f, id: uid(), at: Date.now(), date: todayKey() }] })),
      deleteFocus: (id) => set((s) => ({ focus: s.focus.filter((f) => f.id !== id) })),
      upsertGoal: (g) =>
        set((s) => {
          if (g.id && s.goals.some((x) => x.id === g.id)) {
            return { goals: s.goals.map((x) => (x.id === g.id ? { ...x, ...g } : x)) };
          }
          const goal: Goal = {
            id: uid(),
            target: 30,
            deadline: todayKey(),
            createdAt: todayKey(),
            ...g,
          };
          return { goals: [...s.goals, goal] };
        }),
      deleteGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id) })),
      setReview: (r) => set((s) => ({ reviews: { ...s.reviews, [r.week]: r } })),
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      unlock: (ids) =>
        set((s) => {
          const u = { ...s.unlocked };
          ids.forEach((i) => (u[i] = Date.now()));
          return { unlocked: u };
        }),
      setRitual: (date, part, v) =>
        set((s) => {
          const day = { ...(s.rituals[date] ?? {}) };
          if (v) (day as Record<string, unknown>)[part] = v;
          else delete day[part];
          return { rituals: { ...s.rituals, [date]: day } };
        }),
      setAdapt: (id, r) => set((s) => ({ adapt: { ...s.adapt, [id]: r } })),
      changeGoal: (id, from, change) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h;
            const until = addDays(from, -1);
            const prev: { until: string; target?: number; times?: number } = { until };
            const next = { ...h };
            if (change.target !== undefined) { prev.target = h.target; next.target = change.target; }
            if (change.times !== undefined && h.frequency.type === 'perWeek') {
              // la semana en curso ya cuenta con la meta nueva
              prev.until = addDays(weekStartOf(from, s.settings.weekStart), -1);
              prev.times = h.frequency.times;
              next.frequency = { type: 'perWeek', times: change.times };
            }
            if (prev.until >= h.createdAt) {
              const log = (h.goalLog ?? []).filter((g) => g.until < prev.until);
              next.goalLog = [...log, prev].sort((a, b) => a.until.localeCompare(b.until));
            }
            return next;
          }),
        })),
      replaceAll: (d) => set({ ...emptyData(), ...d, settings: { ...DEFAULT_SETTINGS, ...d.settings } }),
      reset: () => set(emptyData()),
    }),
    {
      name: 'ritmo-data',
      version: 1,
      // fusiona ajustes nuevos con los guardados por versiones anteriores
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppData>;
        return { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...p.settings } };
      },
      partialize: (s) => ({
        version: s.version,
        habits: s.habits,
        logs: s.logs,
        moods: s.moods,
        watch: s.watch,
        focus: s.focus,
        goals: s.goals,
        reviews: s.reviews,
        settings: s.settings,
        unlocked: s.unlocked,
        rituals: s.rituals,
        adapt: s.adapt,
      }),
    }
  )
);

export function getData(): AppData {
  const s = useStore.getState();
  return {
    version: s.version,
    habits: s.habits,
    logs: s.logs,
    moods: s.moods,
    watch: s.watch,
    focus: s.focus,
    goals: s.goals,
    reviews: s.reviews,
    settings: s.settings,
    unlocked: s.unlocked,
    rituals: s.rituals,
    adapt: s.adapt,
  };
}
