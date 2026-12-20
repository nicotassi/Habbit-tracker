import type { AppData, Habit } from './types';
import { useStore, uid } from './store';
import { activeHabits } from './stats';
import { addDays, todayKey, weekStartOf } from './date';

/*
 * Entrenar: rutinas que arma cada uno y un entrenador que las guía.
 * Tres formas de rutina:
 *  - circuito: ejercicios por tiempo (con un bloque opcional antes de cada uno, ej. 1:00 de soga), por rondas
 *  - series: ejercicios con series × repeticiones y descanso entre series (calistenia, pesas)
 *  - piramide: elegís un combo y lo hacés subiendo y bajando repeticiones (2·4·6·8·10·8·6·4·2)
 * Cada sesión queda registrada y marca el hábito vinculado.
 */

export type RoutineKind = 'circuito' | 'series' | 'piramide';

export interface CircuitItem { name: string; secs: number }
export interface SeriesItem { name: string; detail?: string; sets: number; reps: string }
export interface ComboItem { name: string; detail?: string; tag?: string }

export interface Routine {
  id: string;
  name: string;
  emoji: string;
  kind: RoutineKind;
  /** hábito que se marca al terminar */
  habitId?: string;
  desc?: string;
  // circuito
  items?: CircuitItem[];
  /** bloque antes de cada ejercicio (ej. "Soga", 60 s) */
  before?: CircuitItem;
  rounds?: number;
  /** descanso entre rondas (s) */
  roundRest?: number;
  // series
  exercises?: SeriesItem[];
  /** descanso entre series (s) */
  rest?: number;
  // pirámide
  combos?: ComboItem[];
  levels?: number[];
  /** descanso entre niveles (s); 0 = pasás vos */
  levelRest?: number;
}

export interface TrainSession {
  id: string;
  routineId: string;
  name: string;
  emoji: string;
  kind: RoutineKind;
  habitId?: string;
  date: string;
  at: number;
  /** segundos entrenando (sin pausas) */
  secs: number;
  /** terminó la rutina completa */
  complete: boolean;
  /** resumen en una línea */
  summary: string;
  /** qué hiciste: ejercicio y detalle */
  done: { name: string; detail?: string }[];
  /** el combo elegido (pirámide) */
  combo?: string;
}

export interface TrainingData { routines?: Routine[]; sessions?: TrainSession[] }

export const KIND_LABEL: Record<RoutineKind, string> = { circuito: 'Circuito por tiempo', series: 'Series y repeticiones', piramide: 'Pirámide' };
export const KIND_COLOR: Record<RoutineKind, string> = { circuito: '#d2463c', series: '#e07a2f', piramide: '#2f7fd6' };
export const MAX_SESSIONS = 400;

const HIIT_EX = ['Rodillas', 'Middles', 'Sentadillas con salto', 'Burpees', 'Check y middle', 'Plancha', 'Abs escalando', '1 y 2 con pesas', 'Ganchos con pesas', 'Upper con pesas'];

/** Tus rutinas de Kombat, listas para usar (se pueden editar). */
export const DEFAULT_ROUTINES: (Routine & { link?: RegExp })[] = [
  {
    id: 'r-hiit', name: 'HIIT · Soga + Thai', emoji: '🔥', kind: 'circuito', desc: 'Soga y un ejercicio, 10 rondas · ~25 min',
    before: { name: 'Soga', secs: 60 }, items: HIIT_EX.map((name) => ({ name, secs: 90 })), rounds: 1, roundRest: 0, link: /hiit/i,
  },
  {
    id: 'r-cal-a', name: 'Calistenia · Día A', emoji: '💪', kind: 'series', desc: 'Frente + piernas', rest: 90, link: /calistenia/i,
    exercises: [
      { name: 'Archer push-ups', detail: 'Pecho · brazos bien abiertos, bajá hacia un lado, alternando.', sets: 3, reps: '10' },
      { name: 'Pseudo planche push-ups', detail: 'Pecho y hombros · manos hacia atrás, bajada lenta, empuje explosivo.', sets: 3, reps: '10' },
      { name: 'Pike push-ups', detail: 'Hombros · cadera alta en V invertida.', sets: 3, reps: '10' },
      { name: 'Dips en silla', detail: 'Tríceps · bajá hasta 90° de codo.', sets: 3, reps: '10' },
      { name: 'L-sit', detail: 'Core · piernas extendidas al frente.', sets: 3, reps: '10 × 10 s' },
      { name: 'Bulgarian split squat', detail: 'Piernas · pie trasero elevado, control en la bajada.', sets: 3, reps: '10 por pierna' },
      { name: 'Pistol squat', detail: 'Piernas · a una pierna, progresivo.', sets: 3, reps: '10 por pierna' },
    ],
  },
  {
    id: 'r-cal-b', name: 'Calistenia · Día B', emoji: '💪', kind: 'series', desc: 'Dorso + piernas', rest: 90, link: /calistenia/i,
    exercises: [
      { name: 'Dominadas', detail: 'Espalda · agarre prono, sin balanceo.', sets: 3, reps: '10' },
      { name: 'Remo australiano', detail: 'Espalda · cuerpo recto, el pecho a la barra.', sets: 3, reps: '10' },
      { name: 'Superman hold', detail: 'Lumbar · 2 s arriba por repetición.', sets: 3, reps: '10' },
      { name: 'Chin-ups cerrados', detail: 'Bíceps · palmas hacia vos, bajada lenta.', sets: 3, reps: '10' },
      { name: 'Dragon flag', detail: 'Core · bajá lento sin tocar el piso.', sets: 3, reps: '10' },
      { name: 'Zancadas pliométricas', detail: 'Piernas · salto alternando en el aire.', sets: 3, reps: '10' },
      { name: 'Step-ups explosivos', detail: 'Piernas · rodilla al pecho arriba.', sets: 3, reps: '10 por pierna' },
    ],
  },
  {
    id: 'r-pir', name: 'Piramidales · Bolsa', emoji: '🥊', kind: 'piramide', desc: 'Combos de Thai · técnica + resistencia', levels: [2, 4, 6, 8, 10, 8, 6, 4, 2], levelRest: 0, link: /muay|thai|box|bolsa/i,
    combos: [
      { name: 'Jab → Cross → Hook', tag: 'Brazos', detail: 'El combo base. Jab largo, cross a la cara, hook corto al hígado o sien.' },
      { name: 'Jab → Cross → Uppercut', tag: 'Brazos', detail: 'Vertical: el cross abre la guardia, el uppercut sube al mentón.' },
      { name: 'Doble jab → Cross → Hook', tag: 'Brazos', detail: 'El primer jab distrae, el segundo abre.' },
      { name: 'Jab → Cross → Hook → Uppercut', tag: 'Brazos', detail: 'El 1-2-3-4 completo, ritmo continuo.' },
      { name: 'Jab → Cross → Rodilla', tag: 'Mixto', detail: 'Las manos traen a distancia media, la rodilla entra en el clinch.' },
      { name: 'Jab → Cross → Patada media', tag: 'Mixto', detail: 'Manos arriba para distraer, patada redonda al muslo o costado.' },
      { name: 'Jab → Cross → Hook → Rodilla', tag: 'Mixto', detail: 'Tres manos para entrar al clinch, rodilla de remate.' },
      { name: 'Teep → Cross → Hook → Rodilla', tag: 'Mixto', detail: 'El teep maneja la distancia, después se entra con las manos.' },
    ],
  },
];

const TRAIN_NAME = /hiit|entren|gym|gimnas|correr|running|pesas|calistenia|muay|thai|box|bolsa|cardio|crossfit|fuerza|ejercicio/i;

function linkHabit(r: { link?: RegExp }, habits: Habit[]): string | undefined {
  if (!r.link) return undefined;
  return habits.find((h) => h.kind !== 'avoid' && r.link!.test(h.name))?.id;
}

/** Tus rutinas (si todavía no tocaste nada, las de Kombat vinculadas a tus hábitos por el nombre). */
export function routinesOf(data: AppData): Routine[] {
  const saved = data.settings.training?.routines;
  if (saved) return saved;
  const hs = activeHabits(data);
  return DEFAULT_ROUTINES.map(({ link, ...r }) => ({ ...r, habitId: linkHabit({ link }, hs) }));
}

export const sessionsOf = (data: AppData): TrainSession[] => data.settings.training?.sessions ?? [];

/** Hábitos que se pueden entrenar acá: los vinculados a alguna rutina. */
export function routinesFor(data: AppData, habitId: string): Routine[] {
  return routinesOf(data).filter((r) => r.habitId === habitId);
}

/** Hábitos candidatos para vincular (los de entrenar primero). */
export function trainHabits(data: AppData): Habit[] {
  const hs = activeHabits(data).filter((h) => h.kind !== 'avoid');
  return [...hs.filter((h) => TRAIN_NAME.test(h.name)), ...hs.filter((h) => !TRAIN_NAME.test(h.name))];
}

function save(patch: TrainingData) {
  const { settings, setSettings } = useStore.getState();
  const cur = settings.training ?? {};
  const routines = patch.routines ?? cur.routines ?? routinesOf(useStore.getState());
  setSettings({ training: { ...cur, ...patch, routines } });
}

export function saveRoutine(r: Routine) {
  const list = routinesOf(useStore.getState());
  const i = list.findIndex((x) => x.id === r.id);
  save({ routines: i === -1 ? [...list, r] : list.map((x) => (x.id === r.id ? r : x)) });
}
export function deleteRoutine(id: string) {
  save({ routines: routinesOf(useStore.getState()).filter((x) => x.id !== id) });
}
export const newRoutineId = () => 'r-' + uid();

export function addSession(s: Omit<TrainSession, 'id'>): TrainSession {
  const full = { ...s, id: uid() };
  const cur = sessionsOf(useStore.getState());
  save({ sessions: [...cur, full].slice(-MAX_SESSIONS) });
  return full;
}
export function updateSession(id: string, patch: Partial<TrainSession>) {
  save({ sessions: sessionsOf(useStore.getState()).map((x) => (x.id === id ? { ...x, ...patch } : x)) });
}
export function deleteSession(id: string) {
  save({ sessions: sessionsOf(useStore.getState()).filter((x) => x.id !== id) });
}

/* ---------- planes de cada rutina ---------- */

export interface Step { name: string; secs: number; type: 'before' | 'work' | 'rest'; round: number; index: number }

/** Circuito: la secuencia completa de bloques por tiempo. */
export function circuitSteps(r: Routine): Step[] {
  const out: Step[] = [];
  const rounds = Math.max(1, r.rounds ?? 1);
  const items = r.items ?? [];
  for (let k = 0; k < rounds; k++) {
    items.forEach((it, i) => {
      if (r.before && r.before.secs > 0) out.push({ name: r.before.name, secs: r.before.secs, type: 'before', round: k, index: i });
      out.push({ name: it.name, secs: it.secs, type: 'work', round: k, index: i });
    });
    if (k < rounds - 1 && (r.roundRest ?? 0) > 0) out.push({ name: 'Descanso', secs: r.roundRest!, type: 'rest', round: k, index: items.length });
  }
  return out;
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Duración estimada en minutos. */
export function estimateMin(r: Routine): number {
  if (r.kind === 'circuito') return Math.round(sum(circuitSteps(r).map((s) => s.secs)) / 60);
  if (r.kind === 'series') {
    const ex = r.exercises ?? [];
    const sets = sum(ex.map((e) => e.sets));
    return Math.round((sets * 45 + Math.max(0, sets - 1) * (r.rest ?? 60)) / 60);
  }
  const lv = r.levels ?? [];
  return Math.round((sum(lv) * 2.5 + Math.max(0, lv.length - 1) * (r.levelRest ?? 0)) / 60) || 1;
}

export function routineSummary(r: Routine): string {
  if (r.kind === 'circuito') {
    const n = r.items?.length ?? 0;
    return `${n} ejercicios${r.before ? ` · ${r.before.name} antes de cada uno` : ''}${(r.rounds ?? 1) > 1 ? ` · ${r.rounds} rondas` : ''} · ~${estimateMin(r)} min`;
  }
  if (r.kind === 'series') {
    const ex = r.exercises ?? [];
    return `${ex.length} ejercicios · ${ex[0]?.sets ?? 0} series · descanso ${fmtClock(r.rest ?? 60)}`;
  }
  return `${r.combos?.length ?? 0} combos · ${(r.levels ?? []).join('·')}`;
}

export function fmtClock(s: number): string {
  const v = Math.max(0, Math.round(s));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
}
export function fmtMin(s: number): string {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
}

/* ---------- seguimiento ---------- */

export function lastSession(data: AppData, routineId: string): TrainSession | undefined {
  const s = sessionsOf(data).filter((x) => x.routineId === routineId);
  return s[s.length - 1];
}

export function sessionsOn(data: AppData, date: string, habitId?: string): TrainSession[] {
  return sessionsOf(data).filter((s) => s.date === date && (!habitId || s.habitId === habitId));
}

/** Resumen: esta semana y las últimas 4 semanas, por rutina. */
export function trainingStats(data: AppData, today = todayKey()) {
  const ss = sessionsOf(data);
  const ws = weekStartOf(today, data.settings.weekStart);
  const week = ss.filter((s) => s.date >= ws && s.date <= today);
  const from28 = addDays(today, -27);
  const last28 = ss.filter((s) => s.date >= from28 && s.date <= today);
  const byRoutine = new Map<string, { name: string; emoji: string; n: number; secs: number; last: string }>();
  for (const s of last28) {
    const x = byRoutine.get(s.routineId) ?? { name: s.name, emoji: s.emoji, n: 0, secs: 0, last: s.date };
    x.n++; x.secs += s.secs; x.last = s.date > x.last ? s.date : x.last;
    byRoutine.set(s.routineId, x);
  }
  return {
    week: { n: week.length, secs: sum(week.map((s) => s.secs)), days: new Set(week.map((s) => s.date)).size },
    month: { n: last28.length, secs: sum(last28.map((s) => s.secs)) },
    byRoutine: [...byRoutine.values()].sort((a, b) => b.n - a.n),
  };
}
