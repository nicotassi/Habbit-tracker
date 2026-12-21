import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { addDays, diffDays, todayKey } from '../lib/date';
import { activeHabits } from '../lib/stats';
import { ORDERS, orderOf } from '../lib/order';
import {
  PAUSE_KINDS, deletePause, endPause, fmtRange, keptHabits, kindInfo, nextPause, pauseDays, pauseOn, pausesOf, presetKeep, savePause,
  type Pause, type PauseKind,
} from '../lib/pause';
import { askConfirm, toast } from '../components/ui';
import { navigate } from '../router';

type Preset = 'dios' | 'nn' | 'nada' | 'custom';

/* Modo viaje o enfermedad: pausás tus hábitos unos días y elegís cuáles mantener. */
export function Pausa() {
  const data = useStore();
  const today = todayKey();
  const active = pauseOn(data, today);
  const next = nextPause(data, today);
  const past = pausesOf(data).filter((p) => p.to < today).reverse();
  const [editing, setEditing] = useState<Pause | 'new' | null>(null);

  return (
    <div className="pausa">
      <div className="page-head">
        <div><div className="eyebrow">Viaje, enfermedad o vacaciones</div><h1 className="title">Modo <em>pausa</em></h1></div>
      </div>

      {editing ? (
        <PauseForm initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />
      ) : (
        <div className="col" style={{ gap: 14 }}>
          {active && <PauseCard p={active} now onEdit={() => setEditing(active)} />}
          {next && <PauseCard p={next} onEdit={() => setEditing(next)} />}
          {!active && (
            <div className="card pause-intro">
              <p style={{ margin: 0 }}>Cuando viajás o te enfermás, la vida cambia por unos días. Pausá lo que no podés sostener y quedate con lo esencial.</p>
              <ul className="pause-points">
                <li>Lo pausado no corta tus rachas ni baja tus números.</li>
                <li>Elegís qué mantener: por ejemplo, solo Dios primero.</li>
                <li>Si hacés algo pausado igual, suma como extra.</li>
              </ul>
              <button className="btn primary" onClick={() => setEditing('new')}>⏸ Pausar mis hábitos</button>
            </div>
          )}
          {active && !next && <button className="btn" onClick={() => setEditing('new')}>Programar otra pausa</button>}
          {past.length > 0 && (
            <div className="card">
              <div className="sum-k" style={{ marginBottom: 8 }}>Pausas anteriores</div>
              <div className="pause-past">
                {past.slice(0, 12).map((p) => {
                  const k = kindInfo(p.kind);
                  return (
                    <div key={p.id} className="pp-row">
                      <span aria-hidden="true">{k.ico}</span>
                      <span className="grow" style={{ minWidth: 0 }}><b>{k.label}</b> <span className="muted small">· {fmtRange(p.from, p.to)} · {pauseDays(p)} {pauseDays(p) === 1 ? 'día' : 'días'}</span>{p.note && <div className="tiny muted">{p.note}</div>}</span>
                      <button className="btn ghost sm" onClick={async () => { if (await askConfirm('¿Borrar esta pausa?', { body: 'Esos días vuelven a contar en tus rachas y números.', danger: true, ok: 'Borrar' })) { deletePause(p.id); toast('Pausa borrada', '🗑'); } }}>Borrar</button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PauseCard({ p, now, onEdit }: { p: Pause; now?: boolean; onEdit: () => void }) {
  const data = useStore();
  const k = kindInfo(p.kind);
  const kept = keptHabits(data, p);
  const today = todayKey();
  const left = diffDays(p.to, today);
  return (
    <div className={`card pause-card ${now ? 'now' : ''}`}>
      <div className="pc-head">
        <span className="pc-ico" aria-hidden="true">{k.ico}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="sum-k">{now ? 'En pausa ahora' : 'Programada'}</div>
          <div className="pc-title">{k.verb} · {fmtRange(p.from, p.to)}</div>
          {now && <div className="small muted">{left <= 0 ? 'Mañana volvés a tu ritmo' : `Volvés a tu ritmo en ${left + 1} días`}</div>}
        </div>
      </div>
      <div className="small">
        {kept.length ? <>Mantenés: <b>{kept.map((h) => `${h.emoji} ${h.name}`).join(', ')}</b></> : 'Todo en pausa. Descansá.'}
      </div>
      {p.note && <div className="small muted">“{p.note}”</div>}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {now
          ? <button className="btn primary sm" onClick={async () => { if (await askConfirm('¿Volviste?', { body: 'La pausa termina ayer: desde hoy tus hábitos vuelven a contar.', ok: 'Sí, volví' })) { endPause(p.id); toast('Bienvenido de vuelta. Un día a la vez', '🌱'); navigate('inicio'); } }}>Volví antes</button>
          : <button className="btn sm" onClick={async () => { if (await askConfirm('¿Cancelar esta pausa?', { ok: 'Cancelar pausa', danger: true })) { deletePause(p.id); toast('Pausa cancelada', '🗑'); } }}>Cancelar</button>}
        <button className="btn ghost sm" onClick={onEdit}>Editar</button>
      </div>
    </div>
  );
}

function PauseForm({ initial, onDone }: { initial?: Pause; onDone: () => void }) {
  const data = useStore();
  const today = todayKey();
  const habits = activeHabits(data);
  const [kind, setKind] = useState<PauseKind>(initial?.kind ?? 'viaje');
  const [from, setFrom] = useState(initial?.from ?? today);
  const [to, setTo] = useState(initial?.to ?? addDays(today, 6));
  const [note, setNote] = useState(initial?.note ?? '');
  const guess = (): Preset => {
    if (!initial) return 'dios';
    const same = (a: string[]) => a.length === initial.keep.length && a.every((x) => initial.keep.includes(x));
    return same(presetKeep(data, 'dios')) ? 'dios' : same(presetKeep(data, 'nn')) ? 'nn' : same([]) ? 'nada' : 'custom';
  };
  const [preset, setPreset] = useState<Preset>(guess);
  const [keep, setKeep] = useState<string[]>(initial?.keep ?? presetKeep(data, 'dios'));
  const pick = (p: Preset) => { setPreset(p); if (p !== 'custom') setKeep(presetKeep(data, p)); };
  const toggle = (id: string) => { setPreset('custom'); setKeep((k) => (k.includes(id) ? k.filter((x) => x !== id) : [...k, id])); };
  const groups = useMemo(() => ORDERS.map((o) => ({ o, hs: habits.filter((h) => orderOf(h) === o.key) })).filter((g) => g.hs.length), [habits]);
  const days = Math.max(1, diffDays(to, from) + 1);
  const overlap = pausesOf(data).some((p) => p.id !== initial?.id && p.from <= to && p.to >= from);
  const valid = from && to && to >= from && !overlap;

  const save = () => {
    if (!valid) return;
    savePause({ id: initial?.id, kind, from, to, keep: keep.filter((id) => habits.some((h) => h.id === id)), note: note.trim() || undefined });
    toast(from <= today ? 'Pausa activada. Cuidate' : 'Pausa programada', kindInfo(kind).ico);
    onDone();
  };

  return (
    <div className="card col pause-form" style={{ gap: 16 }}>
      <div>
        <div className="sum-k">Motivo</div>
        <div className="pf-kinds">
          {PAUSE_KINDS.map((k) => (
            <button key={k.k} type="button" className={`chip ${kind === k.k ? 'on' : ''}`} onClick={() => setKind(k.k)}>{k.ico} {k.label}</button>
          ))}
        </div>
      </div>

      <div>
        <div className="sum-k">Cuándo</div>
        <div className="pf-dates">
          <label>Desde<input className="input" type="date" value={from} onChange={(e) => { const v = e.target.value; setFrom(v); if (to < v) setTo(v); }} /></label>
          <label>Hasta<input className="input" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <div className="pf-quick">
          {[3, 7, 14].map((n) => <button key={n} type="button" className={`chip ${days === n ? 'on' : ''}`} onClick={() => setTo(addDays(from, n - 1))}>{n === 7 ? '1 semana' : n === 14 ? '2 semanas' : `${n} días`}</button>)}
        </div>
        <div className="tiny muted" style={{ marginTop: 6 }}>{days} {days === 1 ? 'día' : 'días'}{from < today ? ' · empieza en el pasado: esos días también dejan de contar' : ''}</div>
        {overlap && <div className="tiny" style={{ color: 'var(--bad)', marginTop: 4 }}>Ya tenés otra pausa en esas fechas.</div>}
      </div>

      <div>
        <div className="sum-k">Qué mantenés</div>
        <div className="pf-presets">
          <button type="button" className={`chip ${preset === 'dios' ? 'on' : ''}`} onClick={() => pick('dios')}>✝ Solo Dios primero</button>
          <button type="button" className={`chip ${preset === 'nn' ? 'on' : ''}`} onClick={() => pick('nn')}>🔒 Dios y no negociables</button>
          <button type="button" className={`chip ${preset === 'nada' ? 'on' : ''}`} onClick={() => pick('nada')}>Pausar todo</button>
        </div>
        <div className="pf-habits">
          {groups.map(({ o, hs }) => (
            <div key={o.key}>
              <div className="tiny muted pf-group">{o.icon} {o.label}</div>
              {hs.map((h) => {
                const on = keep.includes(h.id);
                return (
                  <button key={h.id} type="button" className={`pf-habit ${on ? 'on' : ''}`} onClick={() => toggle(h.id)} aria-pressed={on}>
                    <span aria-hidden="true">{h.emoji}</span>
                    <span className="grow" style={{ minWidth: 0 }}>{h.name}</span>
                    <span className="pf-state">{on ? 'Sigue' : 'En pausa'}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="sum-k">Nota (opcional)</div>
        <input className="input" placeholder="Ej: Viaje a Córdoba con la familia" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
      </div>

      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
        <button className="btn ghost" onClick={onDone}>Cancelar</button>
        <button className="btn primary" disabled={!valid} onClick={save}>{initial ? 'Guardar' : from <= today ? 'Activar pausa' : 'Programar pausa'}</button>
      </div>
    </div>
  );
}

/** Aviso en Hoy mientras estás en pausa. */
export function PauseBanner() {
  const data = useStore();
  const p = pauseOn(data, todayKey());
  if (!p) return null;
  const k = kindInfo(p.kind);
  const kept = keptHabits(data, p).length;
  return (
    <button className="pause-banner" onClick={() => navigate('pausa')}>
      <span className="pb-ico" aria-hidden="true">{k.ico}</span>
      <span className="grow" style={{ minWidth: 0 }}>
        <b>{k.verb} hasta el {fmtRange(p.to, p.to)}</b>
        <span className="small muted"> · {kept ? `mantenés ${kept} ${kept === 1 ? 'hábito' : 'hábitos'}` : 'todo en pausa'}. Lo demás no cuenta.</span>
      </span>
      <span aria-hidden="true">›</span>
    </button>
  );
}
