// Avisos de cada hábito: cuándo suenan en un día dado.
import type { Habit, HabitAlerts } from './types';
import { slotFor } from './schedule';

export const toMin = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Configuración efectiva (los hábitos viejos sin "alerts" avisan a la hora de su recordatorio o de su horario). */
export function alertsOf(h: Pick<Habit, 'alerts' | 'reminder' | 'schedule'>): HabitAlerts {
  if (h.alerts) return h.alerts;
  if (h.reminder) return { on: true, mode: 'times', times: [h.reminder], untilDone: true };
  if (h.schedule) return { on: true, mode: 'slot', lead: 0, untilDone: true };
  return { on: false, mode: 'times', times: [], untilDone: true };
}

/** Horarios (HH:MM) en que suena el aviso ese día, ordenados y sin repetir. */
export function alertTimesFor(h: Habit, date: string): string[] {
  const a = alertsOf(h);
  if (!a.on) return [];
  const out = new Set<number>();
  if (a.mode === 'slot') {
    const slot = slotFor(h, date);
    if (slot) out.add(Math.max(0, toMin(slot.start) - (a.lead ?? 0)));
  } else if (a.mode === 'times') {
    for (const t of a.times ?? []) if (/^\d\d:\d\d$/.test(t)) out.add(toMin(t));
  } else if (a.every && a.every.minutes >= 15) {
    const from = toMin(a.every.from || '09:00');
    const to = toMin(a.every.to || '21:00');
    for (let m = from; m <= to && out.size < 48; m += a.every.minutes) out.add(m);
  }
  return [...out].filter((m) => m >= 0 && m < 1440).sort((x, y) => x - y).map(hhmm);
}

const leadTxt = (n: number) => (n === 0 ? 'a la hora' : n % 60 === 0 ? `${n / 60} h antes` : `${n} min antes`);
export const everyTxt = (m: number) => (m % 60 === 0 ? `${m / 60} h` : m > 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m} min`);

/** Resumen corto: "15 min antes", "09:00, 13:00, 17:00", "cada 2 h de 09:00 a 21:00". */
export function describeAlerts(h: Pick<Habit, 'alerts' | 'reminder' | 'schedule'>): string {
  const a = alertsOf(h);
  if (!a.on) return 'Sin avisos';
  if (a.mode === 'slot') return h.schedule ? leadTxt(a.lead ?? 0) + ' del horario' : 'Falta ponerle horario';
  if (a.mode === 'times') return a.times?.length ? [...a.times].sort().join(', ') : 'Sin horarios';
  return a.every ? `cada ${everyTxt(a.every.minutes)} de ${a.every.from} a ${a.every.to}` : 'Sin configurar';
}
