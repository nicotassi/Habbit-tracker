import type { AppData, Habit } from './types';
import { useStore, uid } from './store';
import { todayKey } from './date';

/*
 * Cuaderno: los hábitos con "Anotar al hacerlo" abren una hoja al marcarlos.
 * Cada vez queda una nota (en markdown) con su fecha, y se puede exportar.
 */

export interface JournalEntry {
  id: string;
  habitId: string;
  /** día al que corresponde (YYYY-MM-DD) */
  date: string;
  /** cuándo se escribió y cuándo se tocó por última vez */
  at: number;
  upd: number;
  text: string;
}

export const entriesOf = (data: AppData): JournalEntry[] => data.settings.journal ?? [];

export const journalHabits = (data: AppData): Habit[] => data.habits.filter((h) => h.journal && !h.archived);

export function entriesFor(data: AppData, habitId?: string): JournalEntry[] {
  return entriesOf(data).filter((e) => !habitId || e.habitId === habitId).sort((a, b) => (b.date === a.date ? b.at - a.at : b.date.localeCompare(a.date)));
}

export function entriesOn(data: AppData, date: string, habitId: string): JournalEntry[] {
  return entriesOf(data).filter((e) => e.date === date && e.habitId === habitId);
}

function put(list: JournalEntry[]) {
  useStore.getState().setSettings({ journal: list });
}

/** Crea o actualiza una nota. Devuelve su id. */
export function saveEntry(e: Partial<JournalEntry> & { habitId: string; date: string; text: string }): string {
  const list = entriesOf(useStore.getState());
  const now = Date.now();
  if (e.id && list.some((x) => x.id === e.id)) {
    put(list.map((x) => (x.id === e.id ? { ...x, text: e.text, upd: now } : x)));
    return e.id;
  }
  const id = e.id ?? newEntryId();
  put([...list, { id, habitId: e.habitId, date: e.date, at: e.at ?? now, upd: now, text: e.text }]);
  return id;
}

export function deleteEntry(id: string) {
  put(entriesOf(useStore.getState()).filter((x) => x.id !== id));
}

export const newEntryId = () => 'n-' + uid();

/* el día para el que se abre la hoja (si se marca un día pasado) */
let pendingDate: string | null = null;
export function openJournal(navigate: (p: string) => void, habitId: string, date = todayKey()) {
  pendingDate = date;
  navigate(`notas/nueva-${habitId}`);
}
export function takePendingDate(): string {
  const d = pendingDate ?? todayKey();
  pendingDate = null;
  return d;
}

/** Texto plano para vistas previas cortas. */
export function plainPreview(md: string, max = 140): string {
  const t = md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_~`]+/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}

/** Placeholder según el hábito. */
export function promptFor(h?: Habit): string {
  const n = (h?.name ?? '').toLowerCase();
  if (/or(ar|aci)|medit|devoci|biblia|lectura y or/.test(n)) return '¿Qué te habló Dios hoy? Lo que leíste, lo que oraste, lo que te quedó…';
  if (/gratitud|gracias/.test(n)) return '¿Por qué das gracias hoy?';
  if (/lectur|leer|libro/.test(n)) return 'Lo que leíste y lo que te quedó…';
  if (/diario|escrib/.test(n)) return 'Escribí lo que quieras…';
  return 'Anotá lo que quieras de esta vez…';
}
