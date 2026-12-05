import type { Habit, HabitAlerts } from '../lib/types';
import { alertsOf, alertTimesFor, everyTxt, hhmm, toMin } from '../lib/alerts';
import { todayKey } from '../lib/date';
import { useStore } from '../lib/store';
import { navigate } from '../router';
import { Seg } from './ui';

type AlertDraft = Pick<Habit, 'alerts' | 'reminder' | 'schedule' | 'kind' | 'target' | 'unit' | 'name'>;

const LEADS = [0, 5, 10, 15, 30, 60];
const EVERY = [30, 60, 90, 120, 180, 240];

/** Sección "Avisos" del formulario de hábito. */
export function AlertsField({ draft: d, set }: { draft: AlertDraft; set: (p: { alerts: HabitAlerts; reminder: string }) => void }) {
  const pushActive = useStore((s) => s.settings.pushActive);
  const pushHabits = useStore((s) => s.settings.pushHabits);
  const a = alertsOf(d);
  const upd = (p: Partial<HabitAlerts>) => set({ alerts: { ...a, ...p }, reminder: '' });
  const hasSlot = !!d.schedule;
  const numeric = d.kind === 'count' || d.kind === 'quantity';

  const changeMode = (mode: HabitAlerts['mode']) => {
    if (mode === 'times' && !a.times?.length) {
      const start = d.schedule?.slot?.start;
      return upd({ mode, times: [start || '09:00'] });
    }
    if (mode === 'every' && !a.every) return upd({ mode, every: { minutes: 120, from: '09:00', to: '21:00' } });
    upd({ mode });
  };
  const times = a.times ?? [];
  const setTime = (i: number, v: string) => upd({ times: times.map((t, k) => (k === i ? v : t)) });
  const addTime = () => {
    const last = times.length ? toMin([...times].sort().at(-1)!) : 9 * 60 - 180;
    upd({ times: [...times, hhmm(Math.min(23 * 60, last + 180))] });
  };

  // vista previa de cuándo suena hoy
  const preview = a.on ? alertTimesFor({ ...(d as Habit), alerts: a, schedule: d.schedule } as Habit, todayKey()) : [];

  return (
    <div className="field alerts-field">
      <div className="row between" style={{ gap: 10 }}>
        <span className="label" style={{ margin: 0 }}>🔔 Avisos</span>
        <button type="button" className={`mini-switch ${a.on ? 'on' : ''}`} role="switch" aria-checked={a.on} aria-label="Avisos del hábito"
          onClick={() => upd({ on: !a.on, ...(a.on ? {} : !hasSlot && a.mode === 'slot' ? { mode: 'times', times: times.length ? times : ['09:00'] } : {}) })}>
          <span />
        </button>
      </div>
      {a.on && (
        <div className="col" style={{ gap: 10, marginTop: 10 }}>
          <Seg value={a.mode} onChange={changeMode}
            options={[{ v: 'slot', l: 'Antes del horario' }, { v: 'times', l: 'Horarios' }, { v: 'every', l: 'Cada X tiempo' }]} />

          {a.mode === 'slot' && (hasSlot ? (
            <div className="row wrap" style={{ gap: 6 }}>
              {LEADS.map((n) => (
                <button key={n} type="button" className={`chip ${(a.lead ?? 0) === n ? 'on' : ''}`} onClick={() => upd({ lead: n })}>
                  {n === 0 ? 'A la hora' : n === 60 ? '1 h antes' : `${n} min antes`}
                </button>
              ))}
              <label className="row tiny muted" style={{ gap: 6 }}>
                otro:
                <input className="input lead-input" type="number" min={0} max={240} inputMode="numeric" aria-label="Minutos antes"
                  value={LEADS.includes(a.lead ?? 0) ? '' : a.lead} placeholder="min"
                  onChange={(e) => upd({ lead: Math.max(0, Math.min(240, Number(e.target.value) || 0)) })} />
              </label>
            </div>
          ) : <p className="tiny muted" style={{ margin: 0 }}>Este hábito no tiene horario. Poné uno arriba, o elegí “Horarios” para avisos a una hora fija.</p>)}

          {a.mode === 'times' && (
            <div className="col" style={{ gap: 6 }}>
              {times.map((t, i) => (
                <div key={i} className="row" style={{ gap: 8 }}>
                  <input className="input time-input" type="time" value={t} aria-label={`Aviso ${i + 1}`} onChange={(e) => e.target.value && setTime(i, e.target.value)} />
                  <button type="button" className="btn sm ghost icon" aria-label={`Quitar aviso ${i + 1}`} onClick={() => upd({ times: times.filter((_, k) => k !== i) })}>✕</button>
                </div>
              ))}
              {times.length < 12 && <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={addTime}>+ Agregar horario</button>}
            </div>
          )}

          {a.mode === 'every' && a.every && (
            <div className="col" style={{ gap: 8 }}>
              <div className="row wrap" style={{ gap: 6 }}>
                {EVERY.map((m) => (
                  <button key={m} type="button" className={`chip ${a.every!.minutes === m ? 'on' : ''}`} onClick={() => upd({ every: { ...a.every!, minutes: m } })}>
                    cada {everyTxt(m)}
                  </button>
                ))}
              </div>
              <div className="every-row">
                <span className="small">de</span>
                <input className="input time-input" type="time" aria-label="Desde" value={a.every.from} onChange={(e) => e.target.value && upd({ every: { ...a.every!, from: e.target.value } })} />
                <span className="small">a</span>
                <input className="input time-input" type="time" aria-label="Hasta" value={a.every.to} onChange={(e) => e.target.value && upd({ every: { ...a.every!, to: e.target.value } })} />
              </div>
            </div>
          )}

          {preview.length > 0 && (
            <div className="tiny alerts-preview">
              Te aviso {preview.length === 1 ? 'a las' : `${preview.length} veces:`} {preview.length > 8 ? `${preview.slice(0, 7).join(', ')}… hasta las ${preview.at(-1)}` : preview.join(', ')}
            </div>
          )}

          <label className="row small" style={{ gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={a.untilDone !== false} onChange={(e) => upd({ untilDone: e.target.checked })} />
            <span>{numeric ? `Dejar de avisar cuando llego a la meta (${d.target}${d.unit ? ` ${d.unit}` : ''})` : 'Dejar de avisar cuando ya lo hice'}</span>
          </label>
          <input className="input" value={a.text ?? ''} maxLength={120} placeholder={`Mensaje del aviso (opcional): ${d.kind === 'count' ? '“Un vaso ahora 💧”' : '“Arrancá con 2 minutos”'}`} onChange={(e) => upd({ text: e.target.value })} />

          {(!pushActive || !pushHabits) && (
            <p className="tiny muted" style={{ margin: 0 }}>
              {!pushActive ? 'Para que te lleguen con el celular bloqueado, activá los avisos en ' : 'Los avisos de hábitos están apagados en '}
              <button type="button" className="linkbtn" onClick={() => navigate('ajustes')}>Ajustes</button>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
