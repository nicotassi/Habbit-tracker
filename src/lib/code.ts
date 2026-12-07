// Mi código: hasta 6 compromisos que definen el día fiel, fijos por 30 días (para no renegociarlos).
// Cada compromiso puede agrupar varios hábitos (ej.: "Entrenar según lo planificado" = HIIT, Calistenia…).
import type { AppData, CodeItem, DisciplineCode, Habit } from './types';
import { activeHabits, countsForDay, entryOf, isDone } from './stats';
import { addDays, range, todayKey } from './date';
import { domainOf } from './impact';
import { orderOf } from './order';

export const CODE_DAYS = 30;
export const CODE_MAX = 6;

export const codeOf = (data: AppData): DisciplineCode | undefined => {
  const c = data.settings.code;
  return c && c.items.length ? c : undefined;
};

export interface CodeItemDay { item: CodeItem; scheduled: boolean; done: boolean }
export interface CodeDay { items: CodeItemDay[]; scheduled: number; done: number; complete?: boolean }

/** Cómo quedó el código ese día. Un compromiso cuenta si alguno de sus hábitos tocaba; se cumple si se hicieron todos los que tocaban. */
export function codeDay(data: AppData, d: string, code = codeOf(data)): CodeDay | undefined {
  if (!code || d < code.from) return undefined;
  const ws = data.settings.weekStart;
  const byId = new Map(data.habits.map((h) => [h.id, h]));
  const items = code.items.map((item) => {
    const hs = item.habitIds.map((id) => byId.get(id)).filter((h): h is Habit => !!h && !h.archived);
    const due = hs.filter((h) => countsForDay(h, data.logs, d, ws) || (h.kind !== 'avoid' && isDone(h, entryOf(data.logs, d, h.id), d)));
    const done = due.length > 0 && due.every((h) => isDone(h, entryOf(data.logs, d, h.id), d));
    return { item, scheduled: due.length > 0, done };
  });
  const sch = items.filter((i) => i.scheduled);
  return { items, scheduled: sch.length, done: sch.filter((i) => i.done).length, complete: sch.length ? sch.every((i) => i.done) : undefined };
}

export interface CodeStatus {
  code: DisciplineCode;
  /** día del período (1…days); > days = período cumplido */
  dayN: number;
  locked: boolean;
  unlockOn: string;
  /** días con el código completo / días con algo del código (hasta ayer) */
  kept: number;
  counted: number;
  run: number;
  /** compromiso que más se cae */
  weakest?: { item: CodeItem; rate: number; n: number };
}

export function codeStatus(data: AppData, today = todayKey()): CodeStatus | undefined {
  const code = codeOf(data);
  if (!code) return undefined;
  const dayN = Math.round((new Date(today).getTime() - new Date(code.from).getTime()) / 864e5) + 1;
  const unlockOn = addDays(code.from, code.days);
  let kept = 0, counted = 0, run = 0;
  const per = new Map<string, { d: number; n: number }>();
  const to = addDays(today, -1);
  const days = code.from <= to ? range(code.from, to) : [];
  for (const d of days) {
    const c = codeDay(data, d, code);
    if (!c || c.complete === undefined) continue;
    counted++;
    if (c.complete) { kept++; run++; } else run = 0;
    for (const it of c.items) if (it.scheduled) { const x = per.get(it.item.key) ?? { d: 0, n: 0 }; x.n++; if (it.done) x.d++; per.set(it.item.key, x); }
  }
  // hoy suma a la racha si ya está completo
  const t = codeDay(data, today, code);
  if (t?.complete) run++;
  let weakest: CodeStatus['weakest'];
  for (const item of code.items) {
    const x = per.get(item.key);
    if (!x || x.n < 4) continue;
    const rate = x.d / x.n;
    if (rate < 0.85 && (!weakest || rate < weakest.rate)) weakest = { item, rate, n: x.n };
  }
  return { code, dayN, locked: today < unlockOn, unlockOn, kept, counted, run, weakest };
}

export const shortOf = (i: CodeItem) => i.short ?? i.title.split(/[,:]/)[0];

/** Un compromiso sugerido: los hábitos que ya tenés que lo cumplen, o el hábito que habría que crear. */
export interface Suggestion { key: string; title: string; short: string; habitIds: string[]; create?: Omit<Habit, 'id' | 'createdAt' | 'archived' | 'order'> }

const TRAIN = /hiit|entren|gym|gimnas|correr|running|pesas|calistenia|muay|box|nataci|bici|cardio|crossfit|pilates|f[uú]tbol|deporte|ejercicio|yoga|fuerza/i;
const base = { target: 1, frequency: { type: 'daily' as const }, timeOfDay: 'any' as const };

/** Las 6 bases de un código de disciplina, armadas con tus hábitos (lo que falte, se crea). */
export function suggestCode(data: AppData): Suggestion[] {
  const hs = activeHabits(data);
  const find = (f: (h: Habit) => boolean) => hs.filter(f).map((h) => h.id);
  const sleep = find((h) => domainOf(h) === 'sueno' && h.kind !== 'avoid');
  const bed = find((h) => /\bcama\b|ordenar/i.test(h.name));
  const gods = find((h) => orderOf(h) === 'dios');
  const godNN = find((h) => orderOf(h) === 'dios' && !!h.nonNegotiable);
  const god = godNN.length ? godNN : gods.slice(0, 1);
  const train = find((h) => TRAIN.test(h.name) && orderOf(h) === 'cuerpo' && h.kind !== 'avoid');
  const work = find((h) => orderOf(h) === 'trabajo' && domainOf(h) === 'trabajo');
  const pure = find((h) => h.kind === 'avoid' && /pureza|porno|estimul|compuls/i.test(h.name));
  return [
    { key: 'horario', short: 'Horario', title: 'Acostarme a las 00:00 y levantarme a las 07:30', habitIds: sleep,
      create: sleep.length ? undefined : { ...base, name: 'Acostarme 00:00 · levantarme 07:30', emoji: '🛏️', color: '#5b6ee1', kind: 'check', category: 'Sueño', timeOfDay: 'morning', why: 'El día siguiente empieza la noche anterior' } },
    { key: 'cama', short: 'Cama y orden', title: 'Tender la cama y ordenar mi espacio al levantarme', habitIds: bed,
      create: bed.length ? undefined : { ...base, name: 'Tender la cama y ordenar', emoji: '🧺', color: '#8f8a80', kind: 'check', category: 'Hogar', timeOfDay: 'morning', why: 'Cumplir lo pequeño' } },
    { key: 'dios', short: 'Dios primero', title: 'Orar y leer la Biblia antes de cualquier contenido', habitIds: god,
      create: god.length ? undefined : { ...base, name: 'Lectura y oración', emoji: '🙏', color: '#b08a2e', kind: 'check', category: 'Fe', timeOfDay: 'morning', nonNegotiable: true, why: 'Lo primero del día' } },
    { key: 'entrenar', short: 'Entrenar', title: 'Entrenar según lo planificado, sin depender de las ganas', habitIds: train,
      create: train.length ? undefined : { ...base, name: 'Entrenar', emoji: '🏋️', color: '#d4574a', kind: 'check', category: 'Salud', frequency: { type: 'perWeek', times: 4 } } },
    { key: 'trabajo', short: 'Trabajo antes', title: 'Mis prioridades de trabajo antes del entretenimiento', habitIds: work,
      create: work.length ? undefined : { ...base, name: 'Prioridades del trabajo', emoji: '💼', color: '#3f8f7a', kind: 'check', category: 'Trabajo', frequency: { type: 'weekdays', days: [1, 2, 3, 4, 5] } } },
    { key: 'pureza', short: 'Pureza', title: 'Pureza: sin estímulos compulsivos como escape', habitIds: pure,
      create: pure.length ? undefined : { ...base, name: 'Pureza', emoji: '🛡️', color: '#5f6b7a', kind: 'avoid', category: 'Dominio propio', why: 'Dejar de necesitar estímulos todo el tiempo' } },
  ];
}
