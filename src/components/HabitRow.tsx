import { useState, type ReactNode } from 'react';
import type { Habit } from '../lib/types';
import { useStore, getData } from '../lib/store';
import { dayStats, entryOf, isDone, missedToRecover, progressOf, targetOn, timesOn, weekCount } from '../lib/stats';
import { addDays, fromKey, todayKey, WEEKDAYS_LONG } from '../lib/date';
import { askText, chime, toast } from './ui';
import { navigate } from '../router';
import { rescueOf } from '../lib/forecast';
import { fmtSlot, slotFor, slotStatus } from '../lib/schedule';
import { fmtDuration, TimeButton, openTimeChooser, useStopwatch } from './HabitTimer';
import { useTimer } from '../lib/timer';
import { routinesFor, fmtMin } from '../lib/training';
import { openJournal } from '../lib/journal';


function floatAt(_el: HTMLElement | null) { /* sin XP: el progreso es la fidelidad */ }

export function celebrate(_el: HTMLElement | null, date: string) {
  const { settings } = getData();
  // esperar a que el store se actualice
  setTimeout(() => {
    const s = dayStats(getData(), date);
    const perfect = s.total > 0 && s.done === s.total;
    if (settings.sound) chime(perfect);
    if (perfect) toast('Hiciste todo lo de hoy. Bien hecho, siervo fiel', '✓');
  }, 0);
}

const dayName = (d: string) => (d === todayKey() ? 'hoy' : d === addDays(todayKey(), -1) ? 'ayer' : `el ${WEEKDAYS_LONG[fromKey(d).getDay()]}`);

/** extra: el hábito no le toca ese día (se puede hacer igual, suma como extra y puede recuperar un día fallado) */
export function HabitRow({ habit: h, date, extra }: { habit: Habit; date: string; extra?: boolean }) {
  const logs = useStore((s) => s.logs);
  const weekStart = useStore((s) => s.settings.weekStart);
  const setEntry = useStore((s) => s.setEntry);
  const updateHabit = useStore((s) => s.updateHabit);
  const [menu, setMenu] = useState(false);
  const trainable = useStore((s) => h.kind !== 'avoid' && routinesFor(s, h.id).length > 0);
  const training = useStore((s) => s.settings.training);
  const trained = (training?.sessions ?? []).filter((t) => t.date === date && t.habitId === h.id);
  const journal = useStore((s) => s.settings.journal);
  const isToday = date === todayKey();
  const swMine = useStopwatch((s) => s.habitId === h.id);
  const pomoMine = useTimer((s) => s.running && s.habitId === h.id);
  const running = swMine || pomoMine;
  // una sola acción por hábito: el tilde abre la herramienta que corresponde (entrenador, hoja o cronómetro)
  const tool: 'train' | 'journal' | 'timer' | null = h.kind === 'avoid' || h.kind === 'time' ? null
    : trainable && isToday ? 'train' : h.journal ? 'journal' : h.trackTime && isToday ? 'timer' : null;
  const runTool = () => (tool === 'train' ? navigate(`entrenar/${h.id}`) : tool === 'journal' ? openJournal(navigate, h.id, date) : openTimeChooser(h.id));
  const notes = h.journal || journal?.length ? (journal ?? []).filter((n) => n.date === date && n.habitId === h.id) : [];
  const e = entryOf(logs, date, h.id);
  const done = isDone(h, e, date);
  const prog = progressOf(h, e, date);
  const target = targetOn(h, date);
  const value = e?.value ?? 0;
  const beforeStart = date < h.createdAt;
  const rescue = rescueOf(h, logs, date);
  const slot = slotFor(h, date);
  const status = slot && date === todayKey() && !done ? slotStatus(slot) : null;
  // al cargar un día pasado, la hora queda dentro de ese día (para el gráfico de horarios)
  const stamp = () => {
    if (date === todayKey()) return undefined;
    const now = new Date();
    return fromKey(date).getTime() + (now.getHours() * 60 + now.getMinutes()) * 60000;
  };

  const commit = (v: number, el: HTMLElement | null) => {
    const wasDone = done;
    setEntry(date, h.id, v <= 0 && !e?.note ? null : { ...e, value: Math.max(0, v), skipped: false, at: e?.at ?? stamp() });
    const nowDone = h.kind === 'check' ? v >= 1 : v >= target;
    if (!wasDone && nowDone) {
      celebrate(el, date);
      if (rescue?.state === 'rescue') setTimeout(() => toast('¡Rescatado! Nunca dos veces seguidas', '🛟'), 400);
    }
  };

  // hacer un extra el día después de fallar uno programado lo recupera (no corta la racha)
  const recoverDay = extra && !done ? missedToRecover(h, logs, date) : null;
  const commitExtra = (v: number, el: HTMLElement | null) => {
    const nowDone = h.kind === 'check' ? v >= 1 : v >= target;
    if (nowDone && !done && recoverDay) {
      setEntry(recoverDay, h.id, { ...entryOf(logs, recoverDay, h.id), value: 0, skipped: true, recovered: date });
      setEntry(date, h.id, { ...e, value: Math.max(0, v), skipped: false, at: e?.at ?? stamp(), recovers: recoverDay });
      celebrate(el, date);
      setTimeout(() => toast(`Recuperaste ${dayName(recoverDay)}: tu racha sigue`, '🔁'), 400);
      return;
    }
    if (!nowDone && done && e?.recovers) {
      // se deshizo: el día recuperado vuelve a quedar como estaba
      const r = entryOf(logs, e.recovers, h.id);
      if (r?.recovered === date) setEntry(e.recovers, h.id, r.note ? { value: 0, note: r.note } : null);
      setEntry(date, h.id, v <= 0 && !e?.note ? null : { ...e, value: Math.max(0, v), recovers: undefined });
      return;
    }
    commit(v, el);
  };
  const doCommit = extra ? commitExtra : commit;

  const step = h.kind === 'quantity' ? (target >= 1000 ? Math.round(target / 10) : target >= 100 ? 10 : target >= 20 ? 5 : 1) : 1;

  const weekly = h.frequency.type === 'perWeek' ? weekCount(h, logs, date, weekStart) : null;

  // un solo renglón de detalle, con lo más útil del momento (el resto está en el detalle del hábito)
  const meta: { text: ReactNode; cls?: string }[] = [];
  if (rescue?.state === 'rescue') meta.push({ text: `🛟 ${rescue.missed === 1 ? 'Ayer no salió' : `${rescue.missed} días sin hacerlo`}`, cls: 'm-warn' });
  if (rescue?.state === 'rescued') meta.push({ text: '🛟 Rescatado', cls: 'm-good' });
  if (h.kind === 'avoid') meta.push({ text: beforeStart && !e ? 'Sin registrar' : done ? 'Día limpio' : 'Recaída' });
  if (slot) meta.push({ text: <>🕐 {fmtSlot(slot)}{status && <b className={`slot-badge ${status.kind}`}> {status.label}</b>}</> });
  if (weekly !== null && h.frequency.type === 'perWeek') meta.push({ text: `${weekly}/${timesOn(h, date)} esta semana` });
  if (e?.skipped) meta.push({ text: e.recovered ? `🔁 Recuperado: lo hiciste ${dayName(e.recovered)}` : '⏸ Salteado', cls: e.recovered ? 'm-good' : undefined });
  if (extra) {
    if (done) meta.unshift({ text: e?.recovers ? `⭐ Extra · recupera ${dayName(e.recovers)}` : '⭐ Extra', cls: 'm-good' });
    else if (recoverDay) meta.unshift({ text: `🛟 Te faltó ${dayName(recoverDay)}: hacelo hoy y lo recuperás`, cls: 'm-warn' });
    else meta.unshift({ text: 'No te tocaba: suma como extra' });
  }
  if (h.kind === 'check' && value > 1) meta.unshift({ text: `✓×${value} ${date === todayKey() ? 'hoy' : 'ese día'}`, cls: 'm-good' });
  if (h.kind === 'time') meta.push({ text: e?.seconds ? `⏱ ${fmtDuration(e.seconds)}${(e.value ?? 0) > 1 ? ` · ${e.value} veces` : ''}` : 'Sin tiempo registrado' });
  else if (e?.seconds) meta.push({ text: `⏱ ${fmtDuration(e.seconds)}` });
  if (trained.length) meta.unshift({ text: `🏋 ${trained.map((t) => t.name.split(' · ')[0]).join(', ')} · ${fmtMin(trained.reduce((a, t) => a + t.secs, 0))}`, cls: 'm-good' });
  if (notes.length) meta.push({ text: `📓 ${notes.length === 1 ? 'Nota' : `${notes.length} notas`}`, cls: 'm-good' });
  if (e?.note) meta.push({ text: '📝' });

  return (
    <div className={`habit-row ${done ? 'done' : ''} ${h.nonNegotiable ? 'nn' : ''}`}>
      <div className="fill" style={{ width: `${prog * 100}%`, background: h.color }} />
      <button className="habit-emoji" style={{ background: `color-mix(in srgb, ${h.color} 16%, transparent)`, border: 0 }} onClick={() => navigate(`habit/${h.id}`)}>
        {h.emoji}
      </button>
      <div className="grow" style={{ cursor: 'pointer' }} onClick={() => navigate(`habit/${h.id}`)}>
        <div className="habit-name">{h.nonNegotiable && <span className="nn-lock" title="No negociable">🔒 </span>}{h.name}</div>
        {meta.length > 0 && <div className="habit-meta">{meta.map((m, i) => <span key={i} className={m.cls}>{m.text}</span>)}</div>}
      </div>

      {(h.kind === 'count' || h.kind === 'quantity') && (
        <div className="stepper">
          <button onClick={(ev) => doCommit(value - step, ev.currentTarget)} aria-label="restar">−</button>
          <div className="val" onClick={async () => {
            const r = await askText(`${h.name}: ¿cuánto${h.unit ? ` (${h.unit})` : ''}?`, String(value), { ok: 'Guardar' });
            if (r !== null && r.trim() !== '' && !isNaN(Number(r.replace(',', '.')))) doCommit(Number(r.replace(',', '.')), null);
          }} style={{ cursor: 'text' }}>
            {value}<small>/{target}{h.unit ? ` ${h.unit}` : ''}</small>
          </div>
          <button onClick={(ev) => doCommit(value + step, ev.currentTarget)} aria-label="sumar">+</button>
        </div>
      )}

      {h.kind === 'time' && isToday && <TimeButton habit={h} />}
      {h.kind !== 'time' && running && <TimeButton habit={h} />}
      {h.kind !== 'check' && tool && !running && (
        <button className="btn ghost icon tool-btn" onClick={runTool} aria-label={tool === 'train' ? 'Entrenar' : tool === 'journal' ? 'Escribir' : 'Iniciar'}>{tool === 'train' ? '▶' : tool === 'journal' ? '✎' : '⏱'}</button>
      )}

      {h.kind === 'check' && (() => {
        const opens = !done && !extra && !running && !!tool;
        return (
          <button className={`checkbtn ${done ? 'on' : ''} ${opens ? 'opens' : ''}`} style={done ? { background: h.color } : undefined}
            onClick={(ev) => (opens ? runTool() : doCommit(done ? 0 : 1, ev.currentTarget))}
            aria-label={opens ? (tool === 'train' ? 'Entrenar' : tool === 'journal' ? 'Escribir y completar' : 'Iniciar') : 'completar'}>
            {done ? '✓' : opens ? <span className="cb-tool" aria-hidden="true">{tool === 'train' ? '▶' : tool === 'journal' ? '✎' : '⏱'}</span> : ''}
          </button>
        );
      })()}

      {h.kind === 'avoid' && beforeStart && !e && (
        <div className="row" style={{ gap: 4 }}>
          <button className="btn sm" onClick={() => { updateHabit(h.id, { createdAt: date }); toast('Día limpio registrado', '✨'); }}>Limpio</button>
          <button className="btn sm" onClick={() => setEntry(date, h.id, { value: 1 })}>Recaí</button>
        </div>
      )}

      {h.kind === 'avoid' && !(beforeStart && !e) && (
        <button className="btn sm" style={!done ? { background: 'var(--bad)', color: '#fff', borderColor: 'var(--bad)' } : undefined}
          onClick={() => setEntry(date, h.id, done ? { value: 1 } : null)}>
          {done ? 'Recaí' : 'Deshacer'}
        </button>
      )}

      <div style={{ position: 'relative' }}>
        <button className="btn ghost icon" onClick={() => setMenu((m) => !m)} aria-label="más">⋯</button>
        {menu && (
          <div className="card" style={{ position: 'absolute', right: 0, top: 40, zIndex: 20, padding: 6, width: 210 }} onMouseLeave={() => setMenu(false)}>
            {h.kind === 'check' && done && (
              <button className="menu-item" onClick={(ev) => { setMenu(false); setEntry(date, h.id, { ...e, value: value + 1 }); toast(`${h.emoji} ${h.name}: ${value + 1} veces ${date === todayKey() ? 'hoy' : 'ese día'}. ¡Bien ahí!`, '💪'); floatAt(ev.currentTarget); }}>
                ➕ Lo hice otra vez
              </button>
            )}
            {h.kind === 'check' && value > 1 && (
              <button className="menu-item" onClick={() => { setMenu(false); setEntry(date, h.id, { ...e!, value: value - 1 }); }}>
                ➖ Una vez menos
              </button>
            )}
            <button className="menu-item"
              onClick={async () => { setMenu(false); const n = await askText('Nota para este día', e?.note ?? '', { multiline: true, ok: 'Guardar nota' }); if (n !== null) setEntry(date, h.id, { ...e, value: e?.value ?? 0, note: n }); }}>
              📝 Agregar nota
            </button>
            {h.kind !== 'avoid' && (
              <button className="menu-item"
                onClick={async () => {
                  setMenu(false);
                  const r = await askText('Tiempo dedicado este día (minutos)', e?.seconds ? String(Math.round(e.seconds / 60)) : '', { ok: 'Guardar', body: 'Reemplaza el tiempo registrado. Dejalo vacío para borrarlo.' });
                  if (r === null) return;
                  const m = Number(r.replace(',', '.'));
                  if (r.trim() !== '' && (!isFinite(m) || m < 0)) return toast('Escribí los minutos con números', '⚠️');
                  setEntry(date, h.id, { ...e, value: e?.value ?? 0, seconds: r.trim() === '' ? undefined : Math.round(m * 60) });
                }}>
                ⏱ {e?.seconds ? 'Ajustar' : 'Cargar'} tiempo
              </button>
            )}
            <button className="menu-item"
              onClick={() => { setEntry(date, h.id, e?.skipped ? null : { value: 0, skipped: true, note: e?.note }); setMenu(false); toast(e?.skipped ? 'Salteo quitado' : 'Día salteado: no rompe tu racha', '⏸'); }}>
              ⏸ {e?.skipped ? 'Quitar salteo' : 'Saltear hoy (justificado)'}
            </button>
            {h.kind === 'check' && !done && tool && (
              <button className="menu-item" onClick={(ev) => { setMenu(false); doCommit(1, ev.currentTarget); }}>
                ✓ Marcar hecho
              </button>
            )}
            {trainable && isToday && (tool !== 'train' || done) && (
              <button className="menu-item" onClick={() => { setMenu(false); navigate(`entrenar/${h.id}`); }}>
                🏋 Entrenar con una rutina
              </button>
            )}
            {h.kind !== 'avoid' && (tool !== 'journal' || done) && (
              <button className="menu-item" onClick={() => { setMenu(false); openJournal(navigate, h.id, date); }}>
                📓 Escribir en el cuaderno
              </button>
            )}
            {h.kind !== 'avoid' && h.kind !== 'time' && isToday && tool !== 'timer' && !running && (
              <button className="menu-item" onClick={() => { setMenu(false); openTimeChooser(h.id); }}>
                ⏱ Cronómetro o pomodoro
              </button>
            )}
            <button className="menu-item"
              onClick={() => navigate(`habit/${h.id}`)}>
              📊 Ver estadísticas
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
