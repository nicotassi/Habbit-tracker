// Lo que mide la app en clave de fe y disciplina:
// · ¿Dios fue primero? (la oración fue lo primero que hiciste ese día)
// · Días fieles (Dios + tus no negociables) y cuánto tardás en volver cuando caés
// · Cómo está tu orden: Dios, casa, cuerpo, trabajo
import type { AppData, Habit } from './types';
import { activeHabits, countsForDay, dayStats, entryOf, isDone, mean, nonNegotiableDay } from './stats';
import { addDays, fromKey, range, toKey, todayKey } from './date';
import { ORDERS, orderOf, type Order } from './order';
import { codeDay, codeOf } from './code';

export const godHabitsOf = (data: AppData) => activeHabits(data).filter((h) => orderOf(h) === 'dios');

const sameDay = (at: number | undefined, d: string) => at !== undefined && toKey(new Date(at)) === d;

/** Primer día con algo cargado. */
export function firstLogDay(data: AppData): string | undefined {
  let min: string | undefined;
  for (const [d, day] of Object.entries(data.logs)) if (Object.keys(day).length && (!min || d < min)) min = d;
  return min;
}

export interface GodDay { scheduled: boolean; done: boolean; first?: boolean; habits: Habit[] }

/** Lo de Dios ese día: si tocaba, si se hizo y si fue lo primero. */
export function godDay(data: AppData, d: string, gods = godHabitsOf(data)): GodDay {
  const ws = data.settings.weekStart;
  const hs = gods.filter((h) => countsForDay(h, data.logs, d, ws) || isDone(h, entryOf(data.logs, d, h.id), d));
  if (!hs.length) return { scheduled: false, done: false, habits: [] };
  const doneG = hs.filter((h) => isDone(h, entryOf(data.logs, d, h.id), d));
  if (!doneG.length) return { scheduled: true, done: false, first: false, habits: hs };
  const gAt = doneG.map((h) => entryOf(data.logs, d, h.id)?.at).filter((a): a is number => sameDay(a, d));
  if (!gAt.length) return { scheduled: true, done: true, habits: hs }; // cargado después: no se sabe el orden
  const firstGod = Math.min(...gAt);
  const ids = new Set(gods.map((h) => h.id));
  const others = Object.entries(data.logs[d] ?? {})
    .filter(([id, e]) => !ids.has(id) && !e.skipped && sameDay(e.at, d))
    .filter(([id, e]) => { const h = data.habits.find((x) => x.id === id); return !!h && h.kind !== 'avoid' && isDone(h, e, d); })
    .map(([, e]) => e.at!);
  return { scheduled: true, done: true, first: !others.length || firstGod <= Math.min(...others), habits: hs };
}

/** Día fiel: con tu código, el código completo (y lo de Dios). Sin código: Dios y tus no negociables
 *  hechos (si no tenés ninguno de los dos, el 70% del día). */
export function isFaithful(data: AppData, d: string, gods = godHabitsOf(data)): boolean | undefined {
  const g = godDay(data, d, gods);
  const c = codeDay(data, d, codeOf(data));
  if (c && c.complete !== undefined) return c.complete && (!g.scheduled || g.done);
  const nn = nonNegotiableDay(data, d);
  if (!g.scheduled && !nn.total) {
    const s = dayStats(data, d);
    return s.total ? s.rate >= 0.7 : undefined;
  }
  return (!g.scheduled || g.done) && (!nn.total || nn.complete);
}

export interface FaithSummary {
  from: string;
  to: string;
  days: number;
  faithful: number;
  fidelity?: number;
  god: { scheduled: number; done: number; first: number; known: number; firstRate?: number; doneRate?: number };
  /** cumplimiento del resto de tus hábitos los días que Dios fue primero vs los otros */
  firstRipple?: { on: number; off: number; nOn: number; nOff: number };
  falls: number;
  doubleFalls: number;
  /** días promedio hasta volver a un día fiel */
  returnAvg?: number;
  returnsNextDay: number;
}

export function faithSummary(data: AppData, today = todayKey(), days = 28): FaithSummary {
  const start = firstLogDay(data);
  const to = addDays(today, -1);
  let from = addDays(today, -days);
  if (start && start > from) from = start;
  const gods = godHabitsOf(data);
  const ds = from <= to ? range(from, to) : [];
  let faithful = 0, counted = 0;
  const god = { scheduled: 0, done: 0, first: 0, known: 0 } as FaithSummary['god'];
  const others = activeHabits(data).filter((h) => orderOf(h) !== 'dios');
  const on: number[] = [], off: number[] = [];
  for (const d of ds) {
    const f = isFaithful(data, d, gods);
    if (f !== undefined) { counted++; if (f) faithful++; }
    const g = godDay(data, d, gods);
    if (!g.scheduled) continue;
    god.scheduled++;
    if (g.done) god.done++;
    if (g.first !== undefined) { god.known++; if (g.first) god.first++; }
    const s = dayStats(data, d, others);
    if (s.total && g.first !== undefined) (g.first ? on : off).push(s.rate);
  }
  god.firstRate = god.known ? god.first / god.known : undefined;
  god.doneRate = god.scheduled ? god.done / god.scheduled : undefined;
  // caídas y vueltas (en una ventana más larga para tener ejemplos)
  const long = range(start && start > addDays(today, -60) ? start : addDays(today, -60), to);
  const seq = long.map((d) => isFaithful(data, d, gods)).filter((v): v is boolean => v !== undefined);
  let falls = 0, doubleFalls = 0, returnsNextDay = 0;
  const gaps: number[] = [];
  for (let i = 0; i < seq.length; i++) {
    if (seq[i] || (i > 0 && !seq[i - 1])) continue;
    falls++;
    let j = i;
    while (j < seq.length && !seq[j]) j++;
    const len = j - i;
    if (len >= 2) doubleFalls++;
    if (j < seq.length) { gaps.push(len); if (len === 1) returnsNextDay++; }
  }
  return {
    from, to, days: counted, faithful, fidelity: counted ? faithful / counted : undefined, god,
    firstRipple: on.length >= 4 && off.length >= 4 ? { on: mean(on), off: mean(off), nOn: on.length, nOff: off.length } : undefined,
    falls, doubleFalls, returnAvg: gaps.length ? mean(gaps) : undefined, returnsNextDay,
  };
}

export interface OrderRate { order: Order; rate?: number; n: number; habits: number }

/** Cumplimiento de cada parte del orden en un período. */
export function orderRates(data: AppData, from: string, to: string): Record<Order, OrderRate> {
  const out = {} as Record<Order, OrderRate>;
  const hs = activeHabits(data);
  for (const o of ORDERS) {
    const sub = hs.filter((h) => orderOf(h) === o.key);
    let done = 0, total = 0;
    if (sub.length && from <= to) for (const d of range(from, to)) { const s = dayStats(data, d, sub); done += s.done; total += s.total; }
    out[o.key] = { order: o.key, rate: total ? done / total : undefined, n: total, habits: sub.length };
  }
  return out;
}

/** Día de la semana más flojo en fidelidad (últimas 8 semanas). */
export function weakestWeekday(data: AppData, today = todayKey()): { day: number; rate: number; n: number } | undefined {
  const gods = godHabitsOf(data);
  const by: { f: number; n: number }[] = Array.from({ length: 7 }, () => ({ f: 0, n: 0 }));
  const start = firstLogDay(data);
  if (!start) return undefined;
  for (const d of range(start > addDays(today, -56) ? start : addDays(today, -56), addDays(today, -1))) {
    const f = isFaithful(data, d, gods);
    if (f === undefined) continue;
    const w = fromKey(d).getDay();
    by[w].n++; if (f) by[w].f++;
  }
  const rated = by.map((x, day) => ({ day, rate: x.n ? x.f / x.n : 1, n: x.n })).filter((x) => x.n >= 3);
  if (rated.length < 4) return undefined;
  const overall = mean(rated.map((x) => x.rate));
  const worst = rated.sort((a, b) => a.rate - b.rate)[0];
  return worst.rate <= overall - 0.2 ? worst : undefined;
}

/** Totales de siempre (para los hitos). */
export function faithTotals(data: AppData, today = todayKey()) {
  const start = firstLogDay(data);
  const gods = godHabitsOf(data);
  let faithful = 0, godFirst = 0, best = 0, run = 0, returnsNextDay = 0;
  let prev: boolean | undefined;
  let prev2: boolean | undefined;
  if (start) for (const d of range(start, addDays(today, -1))) {
    const f = isFaithful(data, d, gods);
    if (f === undefined) continue;
    if (f) { faithful++; run++; best = Math.max(best, run); } else run = 0;
    if (f && prev === false && prev2 !== false) returnsNextDay++;
    const g = godDay(data, d, gods);
    if (g.first) godFirst++;
    prev2 = prev; prev = f;
  }
  const examen = Object.values(data.rituals ?? {}).filter((r) => r.evening).length;
  const resisted = (data.settings.urges ?? []).filter((u) => u.r === 'ok').length;
  return { faithful, godFirst, bestRun: best, returnsNextDay, examen, resisted };
}
