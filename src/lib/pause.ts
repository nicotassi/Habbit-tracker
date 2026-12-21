import type { AppData, Habit } from './types';
import { useStore, uid } from './store';
import { addDays, diffDays, fromKey, MONTHS, todayKey } from './date';
import { activeHabits } from './stats';
import { orderOf } from './order';

/*
 * Modo viaje o enfermedad: pausás tus hábitos entre dos fechas y elegís cuáles mantener.
 * Los pausados no se piden esos días: no cortan rachas ni bajan porcentajes ni días fieles.
 * Lo que hagas igual queda como extra. El cálculo lo hace rest.ts (setPausePlan).
 */

export type PauseKind = 'viaje' | 'enfermedad' | 'descanso' | 'otro';

export interface Pause {
  id: string;
  kind: PauseKind;
  from: string;
  to: string;
  /** hábitos que siguen igual durante la pausa */
  keep: string[];
  note?: string;
}

export const PAUSE_KINDS: { k: PauseKind; ico: string; label: string; verb: string }[] = [
  { k: 'viaje', ico: '✈️', label: 'Viaje', verb: 'De viaje' },
  { k: 'enfermedad', ico: '🤒', label: 'Enfermedad', verb: 'Recuperándote' },
  { k: 'descanso', ico: '🏖️', label: 'Vacaciones', verb: 'De vacaciones' },
  { k: 'otro', ico: '⏸', label: 'Otro', verb: 'En pausa' },
];
export const kindInfo = (k: PauseKind) => PAUSE_KINDS.find((x) => x.k === k) ?? PAUSE_KINDS[3];

export const pausesOf = (data: AppData): Pause[] => data.settings.pauses ?? [];

/** La pausa que cubre ese día (si hay). */
export const pauseOn = (data: AppData, date = todayKey()) => pausesOf(data).find((p) => date >= p.from && date <= p.to);

/** La próxima pausa programada (empieza después de hoy). */
export const nextPause = (data: AppData, today = todayKey()) =>
  pausesOf(data).filter((p) => p.from > today).sort((a, b) => a.from.localeCompare(b.from))[0];

/** Hábitos que se mantienen con cada opción rápida. */
export function presetKeep(data: AppData, preset: 'dios' | 'nn' | 'nada'): string[] {
  const hs = activeHabits(data);
  if (preset === 'nada') return [];
  if (preset === 'dios') return hs.filter((h) => orderOf(h) === 'dios').map((h) => h.id);
  return hs.filter((h) => orderOf(h) === 'dios' || h.nonNegotiable).map((h) => h.id);
}

const write = (ps: Pause[]) => useStore.getState().setSettings({ pauses: ps.sort((a, b) => a.from.localeCompare(b.from)) });

export function savePause(p: Omit<Pause, 'id'> & { id?: string }): string {
  const all = pausesOf(useStore.getState());
  const id = p.id ?? 'p-' + uid();
  const next: Pause = { ...p, id, to: p.to < p.from ? p.from : p.to };
  write([...all.filter((x) => x.id !== id), next]);
  return id;
}

export function deletePause(id: string) {
  write(pausesOf(useStore.getState()).filter((x) => x.id !== id));
}

/** Volver antes: la pausa termina ayer (hoy ya cuenta). Si empezaba hoy o después, se borra. */
export function endPause(id: string, today = todayKey()) {
  const p = pausesOf(useStore.getState()).find((x) => x.id === id);
  if (!p) return;
  if (p.from >= today) deletePause(id);
  else savePause({ ...p, to: addDays(today, -1) });
}

export const pauseDays = (p: Pause) => diffDays(p.to, p.from) + 1;

export function fmtRange(from: string, to: string): string {
  const a = fromKey(from), b = fromKey(to);
  if (from === to) return `${a.getDate()} de ${MONTHS[a.getMonth()]}`;
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()} al ${b.getDate()} de ${MONTHS[b.getMonth()]}`;
  return `${a.getDate()} de ${MONTHS[a.getMonth()]} al ${b.getDate()} de ${MONTHS[b.getMonth()]}`;
}

export const keptHabits = (data: AppData, p: Pause): Habit[] => activeHabits(data).filter((h) => p.keep.includes(h.id));

/** Días de pausa dentro de un período. */
export function pausedDaysIn(data: AppData, from: string, to: string): number {
  let n = 0;
  for (const p of pausesOf(data)) {
    const a = p.from > from ? p.from : from, b = p.to < to ? p.to : to;
    if (a <= b) n += diffDays(b, a) + 1;
  }
  return n;
}
