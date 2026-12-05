import { useRef, useState } from 'react';
import { useStore } from '../lib/store';
import type { Finding, Idea } from '../lib/ideas';
import { HabitForm } from './HabitForm';
import { toast } from './ui';

/** Una idea concreta: un cambio a un hábito tuyo o un hábito nuevo, con su botón para aplicarla. */
export function IdeaCard({ idea }: { idea: Idea }) {
  const updateHabit = useStore((s) => s.updateHabit);
  const setAdapt = useStore((s) => s.setAdapt);
  const [form, setForm] = useState<'add' | 'edit' | null>(null);
  const before = useRef(0);
  const mark = (action: 'applied' | 'dismissed') => setAdapt(`idea:${idea.id}`, { at: Date.now(), action, dir: 'idea' });
  const a = idea.action;

  const apply = () => {
    if (!a) return;
    switch (a.kind) {
      case 'add':
        before.current = useStore.getState().habits.length;
        setForm('add');
        return;
      case 'edit':
        setForm('edit');
        return;
      case 'days':
        updateHabit(a.habit.id, { frequency: { type: 'weekdays', days: a.days } });
        toast(`${a.habit.emoji} ${a.habit.name}: días actualizados`, '🗓️');
        break;
      case 'time': {
        const s = a.habit.schedule?.slot;
        const end = s?.end ? shift(s.end, toMin(a.start) - toMin(s.start)) : undefined;
        updateHabit(a.habit.id, { schedule: { mode: 'same', slot: { start: a.start, ...(end ? { end } : {}) } } });
        toast(`${a.habit.emoji} ${a.habit.name} ahora a las ${a.start}`, '⏰');
        break;
      }
      case 'nn':
        updateHabit(a.habit.id, { nonNegotiable: true });
        toast(`${a.habit.emoji} ${a.habit.name} es no negociable`, '🔒');
        break;
      case 'pause':
        updateHabit(a.habit.id, { archived: true });
        toast('Pausado: su historial queda guardado en Hábitos → Archivados', '⏸️');
        break;
    }
    mark('applied');
  };

  return (
    <div className={`idea-card ${a?.kind === 'add' ? 'new' : ''}`}>
      <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
        <span className="idea-ico">{idea.icon}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="idea-title">{idea.title}</div>
          <p className="small idea-text">{idea.text}</p>
          {idea.evidence && <div className="tiny muted">{idea.evidence}</div>}
          <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
            {a && <button className="btn sm primary" onClick={apply}>{a.label}</button>}
            <button className="btn sm ghost" onClick={() => { mark('dismissed'); toast('Listo, no te la vuelvo a sugerir por un tiempo', '👍'); }}>{a ? 'Ahora no' : 'Entendido'}</button>
          </div>
        </div>
      </div>
      {a?.kind === 'add' && (
        <HabitForm open={form === 'add'} preset={a.draft} onClose={() => { setForm(null); if (useStore.getState().habits.length > before.current) mark('applied'); }} />
      )}
      {a?.kind === 'edit' && <HabitForm open={form === 'edit'} habit={a.habit} onClose={() => { setForm(null); mark('applied'); }} />}
    </div>
  );
}

const toMin = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const shift = (s: string, d: number) => {
  const m = (((toMin(s) + d) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** Descubrimientos del análisis profundo. */
export function FindingList({ items, empty }: { items: Finding[]; empty?: string }) {
  if (!items.length) return empty ? <p className="small muted" style={{ margin: 0 }}>{empty}</p> : null;
  return (
    <div className="col" style={{ gap: 10 }}>
      {items.map((f) => (
        <div key={f.id} className={`coach-note ${f.tone}`}>
          <span className="cn-ico">{f.icon}</span>
          <div>
            <div className="small" style={{ fontWeight: 600 }}>{f.title}</div>
            <div className="small" style={{ marginTop: 2 }}>{f.text}</div>
            <div className="tiny muted" style={{ marginTop: 3 }}>{f.evidence}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
