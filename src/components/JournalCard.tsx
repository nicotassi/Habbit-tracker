import { useStore } from '../lib/store';
import { navigate } from '../router';
import { shortDate, todayKey } from '../lib/date';
import { entriesFor, openJournal, plainPreview } from '../lib/journal';
import type { Habit } from '../lib/types';

/** En el detalle del hábito: las últimas notas del cuaderno. */
export function JournalCard({ habit: h }: { habit: Habit }) {
  const data = useStore();
  const es = entriesFor(data, h.id);
  if (!es.length && !h.journal) return null;
  return (
    <div className="card">
      <div className="card-head">
        <div><h3 className="h3">Cuaderno</h3><span className="sub">{es.length} {es.length === 1 ? 'nota' : 'notas'}</span></div>
        <button className="btn sm primary" onClick={() => openJournal(navigate, h.id)}>✎ Escribir</button>
      </div>
      {es.length ? (
        <div className="col" style={{ gap: 8 }}>
          {es.slice(0, 5).map((e) => (
            <button key={e.id} className="jc-row" onClick={() => navigate(`notas/${e.id}`)}>
              <span className="tiny muted jc-date">{e.date === todayKey() ? 'Hoy' : shortDate(e.date)}</span>
              <span className="small jc-text">{plainPreview(e.text, 120) || '—'}</span>
            </button>
          ))}
          {es.length > 5 && <button className="linkbtn tiny" style={{ alignSelf: 'flex-start' }} onClick={() => navigate(`notas/${h.id}`)}>Ver las {es.length} notas ›</button>}
        </div>
      ) : <p className="small muted" style={{ margin: 0 }}>Cuando lo hagas, se abre una hoja para escribir. Acá vas a ver tus notas.</p>}
    </div>
  );
}
