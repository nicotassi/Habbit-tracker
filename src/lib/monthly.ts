import type { AppData, Habit } from './types';
import { addDays, fromKey, MONTHS, range, todayKey, WEEKDAYS_LONG } from './date';
import { activeHabits, completionRate, dayStats, entryOf, isDone, isScheduled } from './stats';
import { firstLogDay, godDay, godHabitsOf, isFaithful } from './faith';
import { entriesOf, plainPreview } from './journal';
import { sessionsOf } from './training';
import { pausedDaysIn } from './pause';

/*
 * Resumen del mes: cómo te fue, qué creció, qué aflojó, tus mejores rachas y lo que anotaste.
 * Todo sale de tus registros (reglas, sin IA). Se puede guardar como PDF.
 */

export const ymOf = (d: string) => d.slice(0, 7);
export const monthStart = (ym: string) => `${ym}-01`;
export function monthEnd(ym: string): string {
  const d = fromKey(monthStart(ym));
  return addDays(monthStart(ym), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - 1);
}
export const prevYm = (ym: string) => ymOf(addDays(monthStart(ym), -1));
export const nextYm = (ym: string) => ymOf(addDays(monthEnd(ym), 1));
export const monthName = (ym: string) => MONTHS[+ym.slice(5, 7) - 1];
export const monthTitle = (ym: string) => `${monthName(ym).charAt(0).toUpperCase()}${monthName(ym).slice(1)} ${ym.slice(0, 4)}`;

/** Meses con registros, del más viejo al actual. */
export function monthsWithData(data: AppData, today = todayKey()): string[] {
  const first = firstLogDay(data);
  if (!first) return [];
  const out: string[] = [];
  for (let m = ymOf(first); m <= ymOf(today); m = nextYm(m)) out.push(m);
  return out;
}

/** El mes que corresponde mostrar: el anterior (si tiene datos), si no el actual. */
export function defaultMonth(data: AppData, today = todayKey()): string {
  const ms = monthsWithData(data, today);
  const prev = prevYm(ymOf(today));
  return ms.includes(prev) ? prev : ymOf(today);
}

/** ¿Hay un resumen nuevo para avisar en Hoy? (los primeros 7 días del mes, hasta que lo abrís) */
export function monthReady(data: AppData, today = todayKey()): string | undefined {
  if (+today.slice(8, 10) > 7) return;
  const prev = prevYm(ymOf(today));
  if (data.settings.monthSeen && data.settings.monthSeen >= prev) return;
  const first = firstLogDay(data);
  if (!first || first > monthEnd(prev)) return;
  return prev;
}

export interface HabitMonth { habit: Habit; rate: number; prev?: number; delta?: number; done: number; best: number }

export interface MonthSummary {
  ym: string; from: string; to: string; current: boolean;
  days: number;
  faithful: number; counted: number; fidelity?: number; prevFidelity?: number;
  god: { scheduled: number; done: number; first: number };
  rate?: number; prevRate?: number;
  perfect: number;
  habits: HabitMonth[];
  grew: HabitMonth[]; slipped: HabitMonth[]; streaks: HabitMonth[];
  bestWeekday?: { day: string; rate: number };
  notes: { count: number; highlights: { date: string; habit?: Habit; text: string }[] };
  training: { count: number; secs: number };
  timeSecs: number;
  paused: number;
  urges: { ok: number; fell: number };
  headline: string; line: string;
  verse: { text: string; ref: string };
}

function fidelityOf(data: AppData, ds: string[]) {
  const gods = godHabitsOf(data);
  let faithful = 0, counted = 0;
  for (const d of ds) { const f = isFaithful(data, d, gods); if (f !== undefined) { counted++; if (f) faithful++; } }
  return { faithful, counted, fidelity: counted ? faithful / counted : undefined };
}

function avgRate(data: AppData, ds: string[]) {
  const rs = ds.map((d) => dayStats(data, d)).filter((s) => s.total).map((s) => s.rate);
  return rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : undefined;
}

/** Racha más larga dentro del período (días que tocaba, seguidos, hechos). */
function bestRun(h: Habit, data: AppData, ds: string[]): number {
  let run = 0, best = 0;
  for (const d of ds) {
    if (!isScheduled(h, d)) continue;
    const e = entryOf(data.logs, d, h.id);
    if (e?.skipped) continue;
    if (isDone(h, e, d)) { run++; best = Math.max(best, run); } else run = 0;
  }
  return best;
}

export function monthSummary(data: AppData, ym: string, today = todayKey()): MonthSummary {
  const from = monthStart(ym);
  const end = monthEnd(ym);
  const current = ym === ymOf(today);
  const first = firstLogDay(data) ?? today;
  // el mes en curso, hasta ayer (hoy todavía no terminó); nunca antes de tu primer registro
  let to = current ? addDays(today, -1) : end;
  if (to > end) to = end;
  const start = first > from ? first : from;
  const ds = start <= to ? range(start, to) : [];
  const ws = data.settings.weekStart;

  const fid = fidelityOf(data, ds);
  const pFrom = monthStart(prevYm(ym)), pTo = monthEnd(prevYm(ym));
  const pStart = first > pFrom ? first : pFrom;
  const pds = pStart <= pTo ? range(pStart, pTo) : [];
  const pf = fidelityOf(data, pds);

  const gods = godHabitsOf(data);
  const god = { scheduled: 0, done: 0, first: 0 };
  for (const d of ds) { const g = godDay(data, d, gods); if (!g.scheduled) continue; god.scheduled++; if (g.done) god.done++; if (g.first) god.first++; }

  const perfect = ds.filter((d) => { const s = dayStats(data, d); return s.total > 0 && s.rate >= 1; }).length;

  const habits: HabitMonth[] = ds.length ? activeHabits(data).filter((h) => h.createdAt <= to).map((h) => {
    const rate = completionRate(h, data.logs, start, to, ws);
    const prev = pds.length && h.createdAt <= addDays(pTo, -6) ? completionRate(h, data.logs, pStart, pTo, ws) : undefined;
    const done = h.kind === 'avoid' ? 0 : ds.filter((d) => isDone(h, entryOf(data.logs, d, h.id), d)).length;
    return { habit: h, rate, prev, delta: prev === undefined ? undefined : rate - prev, done, best: h.frequency.type === 'perWeek' ? 0 : bestRun(h, data, ds) };
  }) : [];
  const grew = habits.filter((x) => (x.delta ?? 0) >= 0.1).sort((a, b) => b.delta! - a.delta!).slice(0, 3);
  const slipped = habits.filter((x) => (x.delta ?? 0) <= -0.1).sort((a, b) => a.delta! - b.delta!).slice(0, 3);
  const streaks = habits.filter((x) => x.best >= 3).sort((a, b) => b.best - a.best).slice(0, 3);

  // el día de la semana que mejor te fue
  const byWd: number[][] = Array.from({ length: 7 }, () => []);
  for (const d of ds) { const s = dayStats(data, d); if (s.total) byWd[fromKey(d).getDay()].push(s.rate); }
  const wd = byWd.map((xs, i) => ({ i, n: xs.length, r: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 })).filter((x) => x.n >= 2).sort((a, b) => b.r - a.r)[0];

  // cuaderno: las notas del mes y las más largas como destacadas
  const notes = entriesOf(data).filter((e) => e.date >= from && e.date <= end && e.text.trim());
  const highlights = [...notes].sort((a, b) => b.text.length - a.text.length).slice(0, 3)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ date: e.date, habit: data.habits.find((h) => h.id === e.habitId), text: plainPreview(e.text, 260) }));

  const ss = sessionsOf(data).filter((s) => s.date >= from && s.date <= end);
  let timeSecs = 0;
  for (const d of range(from, end)) for (const e of Object.values(data.logs[d] ?? {})) timeSecs += e.seconds ?? 0;
  const urges = { ok: 0, fell: 0 };
  for (const u of data.settings.urges ?? []) { const d = new Date(u.at); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; if (k === ym) urges[u.r]++; }

  const f = fid.fidelity;
  const up = f !== undefined && pf.fidelity !== undefined ? f - pf.fidelity : 0;
  const headline = f === undefined ? 'Un mes para empezar'
    : f >= 0.8 ? 'Un mes fiel'
    : up >= 0.1 ? 'Un mes de crecimiento'
    : f >= 0.6 ? 'Un mes de constancia'
    : up <= -0.1 ? 'Un mes para volver a empezar'
    : 'Un mes de lucha';
  const line = f === undefined ? 'Todavía hay pocos días registrados. El próximo resumen va a tener más para mostrarte.'
    : f >= 0.8 ? `Fuiste fiel ${fid.faithful} de ${fid.counted} días. Esto ya es carácter: seguí cuidando lo de cada día.`
    : up >= 0.1 ? `Subiste de ${Math.round(pf.fidelity! * 100)}% a ${Math.round(f * 100)}% de días fieles. Lo que estás sembrando está creciendo.`
    : f >= 0.6 ? `Fuiste fiel ${fid.faithful} de ${fid.counted} días. Buen ritmo: el próximo paso es no aflojar en los días flojos.`
    : `Fuiste fiel ${fid.faithful} de ${fid.counted} días. No es para castigarte: es para ver dónde se cae y volver a lo primero.`;
  const verse = f !== undefined && f >= 0.8
    ? { text: 'Bien, buen siervo y fiel; sobre poco has sido fiel, sobre mucho te pondré.', ref: 'Mateo 25:21' }
    : f !== undefined && f >= 0.5
      ? { text: 'No nos cansemos, pues, de hacer bien; porque a su tiempo segaremos, si no desmayamos.', ref: 'Gálatas 6:9' }
      : { text: 'Por la misericordia de Jehová no hemos sido consumidos, porque nunca decayeron sus misericordias. Nuevas son cada mañana.', ref: 'Lamentaciones 3:22-23' };

  return {
    ym, from: start, to, current, days: ds.length,
    faithful: fid.faithful, counted: fid.counted, fidelity: fid.fidelity, prevFidelity: pf.fidelity,
    god, rate: avgRate(data, ds), prevRate: avgRate(data, pds), perfect,
    habits, grew, slipped, streaks,
    bestWeekday: wd ? { day: WEEKDAYS_LONG[wd.i], rate: wd.r } : undefined,
    notes: { count: notes.length, highlights },
    training: { count: ss.length, secs: ss.reduce((a, s) => a + s.secs, 0) },
    timeSecs, paused: ds.length ? pausedDaysIn(data, start, to) : 0, urges,
    headline, line, verse,
  };
}
