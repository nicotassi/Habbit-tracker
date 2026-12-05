import type { Habit } from '../lib/types';
import { useStore } from '../lib/store';
import { activeHabits, entryOf, isDone, matchesDay, missedToRecover } from '../lib/stats';
import { todayKey } from '../lib/date';
import { HabitRow } from './HabitRow';

/**
 * Hábitos que no te tocan ese día: los que ya hiciste quedan a la vista como "extra";
 * el resto se puede abrir para hacer algo de más (y si te faltó hace poco, lo recuperás).
 */
export function ExtrasSection({ date, habits }: { date: string; habits?: Habit[] }) {
  const data = useStore();
  const all = (habits ?? activeHabits(data)).filter((h) => !matchesDay(h, date) && h.kind !== 'avoid' && date >= h.createdAt);
  if (!all.length) return null;
  const done = all.filter((h) => isDone(h, entryOf(data.logs, date, h.id), date) || (entryOf(data.logs, date, h.id)?.value ?? 0) > 0);
  const rest = all.filter((h) => !done.includes(h));
  const recover = rest.filter((h) => missedToRecover(h, data.logs, date));
  const others = rest.filter((h) => !recover.includes(h));
  const isToday = date === todayKey();
  return (
    <div className="extras">
      {done.length > 0 && (
        <div className="habit-group">
          <div className="group-label">⭐ Extras {isToday ? 'de hoy' : 'de ese día'} <span>{done.length}</span></div>
          <div className="habit-list">{done.map((h) => <HabitRow key={h.id} habit={h} date={date} extra />)}</div>
        </div>
      )}
      {recover.length > 0 && (
        <div className="habit-group">
          <div className="group-label">🛟 Para recuperar <span>{recover.length}</span></div>
          <div className="habit-list">{recover.map((h) => <HabitRow key={h.id} habit={h} date={date} extra />)}</div>
        </div>
      )}
      {others.length > 0 && (
        <details className="not-today extra-more">
          <summary className="small">➕ Hacer algo que no te tocaba {isToday ? 'hoy' : 'ese día'} <span className="muted">({others.length})</span></summary>
          <p className="tiny muted" style={{ margin: '6px 2px 8px' }}>Suma como extra: no baja tu porcentaje del día y cuenta para tu semana.</p>
          <div className="habit-list">{others.map((h) => <HabitRow key={h.id} habit={h} date={date} extra />)}</div>
        </details>
      )}
    </div>
  );
}
