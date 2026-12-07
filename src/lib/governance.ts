// Gobierno personal: ¿hacés lo que decidiste, cuando lo decidiste? Mide la negociación con uno mismo
// (correr el horario, saltear, no hacer), las noches largas y las caídas en lo que querés evitar.
import type { AppData, Habit } from './types';
import { activeHabits, countsForDay, entryOf, isDone, isScheduled, timesOn } from './stats';
import { addDays, fromKey, range, toKey, todayKey, weekStartOf } from './date';
import { slotFor } from './schedule';
import { firstLogDay, godDay, godHabitsOf } from './faith';

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };

/** Hasta qué minuto del día "vale" haberlo hecho como lo decidiste (undefined = cualquier hora). */
function deadline(h: Habit, d: string): number | undefined {
  const s = slotFor(h, d);
  if (s) return (s.end ? toMin(s.end) : toMin(s.start) + 120) + 60;
  if (h.timeOfDay === 'morning') return 13 * 60;
  if (h.timeOfDay === 'afternoon') return 20 * 60;
  return undefined;
}

export interface HabitGov { habit: Habit; n: number; kept: number; late: number; skipped: number; missed: number }
export interface Governance { from: string; to: string; total: number; kept: number; late: number; skipped: number; missed: number; rate?: number; worst?: HabitGov; per: HabitGov[] }

/** Lo que decidiste (lo que tocaba) vs lo que hiciste a su hora. */
export function governance(data: AppData, today = todayKey(), days = 28): Governance {
  const start = firstLogDay(data);
  const to = addDays(today, -1);
  let from = addDays(today, -days);
  if (start && start > from) from = start;
  const ws = data.settings.weekStart;
  const per: HabitGov[] = [];
  if (start && from <= to) {
    for (const h of activeHabits(data).filter((x) => x.kind !== 'avoid')) {
      const g: HabitGov = { habit: h, n: 0, kept: 0, late: 0, skipped: 0, missed: 0 };
      const weekly = h.frequency.type === 'perWeek';
      const weeks = new Map<string, number>();
      for (const d of range(from, to)) {
        const e = entryOf(data.logs, d, h.id);
        if (e?.skipped && isScheduled(h, d)) { g.n++; g.skipped++; continue; }
        if (weekly) {
          // X veces por semana: cuenta cada vez que lo hiciste; lo que faltó se suma al cerrar la semana
          if (!isScheduled(h, d) || !isDone(h, e, d)) continue;
          const wk = weekStartOf(d, ws);
          weeks.set(wk, (weeks.get(wk) ?? 0) + 1);
        } else if (!countsForDay(h, data.logs, d, ws)) continue;
        g.n++;
        if (!isDone(h, e, d)) { g.missed++; continue; }
        const lim = deadline(h, d);
        if (lim !== undefined && e?.at && toKey(new Date(e.at)) === d) {
          const dt = new Date(e.at);
          if (dt.getHours() * 60 + dt.getMinutes() > lim) { g.late++; continue; }
        }
        g.kept++;
      }
      if (weekly) {
        for (let wk = weekStartOf(from, ws); addDays(wk, 6) <= to; wk = addDays(wk, 7)) {
          if (wk < from || wk < h.createdAt) continue;
          const short = Math.max(0, timesOn(h, wk) - (weeks.get(wk) ?? 0));
          g.n += short; g.missed += short;
        }
      }
      if (g.n) per.push(g);
    }
  }
  const sum = (k: 'n' | 'kept' | 'late' | 'skipped' | 'missed') => per.reduce((a, g) => a + g[k], 0);
  const total = sum('n');
  const worst = per.filter((g) => g.n >= 6 && (g.n - g.kept) / g.n >= 0.5 && g.late + g.skipped >= 2)
    .sort((a, b) => (b.n - b.kept) / b.n - (a.n - a.kept) / a.n)[0];
  return { from, to, total, kept: sum('kept'), late: sum('late'), skipped: sum('skipped'), missed: sum('missed'), rate: total ? sum('kept') / total : undefined, worst, per };
}

/** Noches largas: algo cargado (examen o un hábito) entre las 00:00 y las 05:00. Devuelve las fechas de esas noches (el día que terminaba). */
export function lateNights(data: AppData, today = todayKey(), days = 14): string[] {
  const from = addDays(today, -days);
  const nights = new Set<string>();
  const mark = (at?: number) => {
    if (!at) return;
    const dt = new Date(at);
    if (dt.getHours() >= 5) return;
    const night = addDays(toKey(dt), -1);
    if (night >= from && night < today) nights.add(night);
  };
  for (const r of Object.values(data.rituals ?? {})) mark(r.evening?.at);
  for (const d of range(addDays(from, 0), today)) for (const e of Object.values(data.logs[d] ?? {})) mark(e.at);
  return [...nights].sort();
}

/** Las mañanas después de una noche larga, ¿Dios fue primero? (vs las otras mañanas) */
export function nightEffect(data: AppData, today = todayKey(), days = 28) {
  const late = new Set(lateNights(data, today, days));
  const gods = godHabitsOf(data);
  const after = { first: 0, n: 0 }, other = { first: 0, n: 0 };
  for (const d of range(addDays(today, -days + 1), addDays(today, -1))) {
    const g = godDay(data, d, gods);
    if (g.first === undefined && !(g.scheduled && !g.done)) continue;
    const x = late.has(addDays(d, -1)) ? after : other;
    x.n++; if (g.first) x.first++;
  }
  return { after, other };
}

export interface Falls { habit: Habit; dates: string[]; night: number; afterLate: number; weekday?: number; resisted: number }

/** Caídas en lo que querés evitar y qué las rodea. */
export function avoidFalls(data: AppData, today = todayKey(), days = 60): Falls[] {
  const from = addDays(today, -days);
  const late = new Set(lateNights(data, today, days));
  const urges = data.settings.urges ?? [];
  return activeHabits(data).filter((h) => h.kind === 'avoid').map((h) => {
    const dates: string[] = [];
    let night = 0, afterLate = 0;
    const wd = Array(7).fill(0);
    for (const d of range(from > h.createdAt ? from : h.createdAt, today)) {
      const e = entryOf(data.logs, d, h.id);
      if (!e || e.value <= 0) continue;
      dates.push(d);
      const hr = e.at && toKey(new Date(e.at)) === d ? new Date(e.at).getHours() : undefined;
      if (hr !== undefined && (hr >= 22 || hr < 5)) night++;
      if (late.has(addDays(d, -1))) afterLate++;
      wd[fromKey(d).getDay()]++;
    }
    const top = wd.indexOf(Math.max(...wd));
    const resisted = urges.filter((u) => u.r === 'ok' && (!u.h || u.h === h.id) && toKey(new Date(u.at)) >= from).length;
    return { habit: h, dates, night, afterLate, weekday: dates.length >= 3 && wd[top] >= Math.max(2, dates.length * 0.4) ? top : undefined, resisted };
  });
}

/** Cuántos días de la última semana cambiaste tus hábitos. */
export function recentEdits(data: AppData, today = todayKey(), days = 7): number {
  const from = addDays(today, -days + 1);
  return (data.settings.editLog ?? []).filter((d) => d >= from && d <= today).length;
}
