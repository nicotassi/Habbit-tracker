import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore, getData } from '../lib/store';
import { navigate } from '../router';
import { prettyDate, shortDate, todayKey, addDays } from '../lib/date';
import { Empty, Modal, Ring, Seg, askConfirm, toast } from '../components/ui';
import { addTime } from '../components/HabitTimer';
import { entryOf, isDone } from '../lib/stats';
import {
  KIND_COLOR, KIND_LABEL, addSession, circuitSteps, deleteRoutine, deleteSession, fmtClock, fmtMin, lastSession, newRoutineId,
  routineSummary, routinesOf, saveRoutine, sessionsOf, trainHabits, trainingStats, updateSession,
  type Routine, type RoutineKind, type TrainSession,
} from '../lib/training';

/* ===================== sonido y pantalla encendida ===================== */

let actx: AudioContext | null = null;
function beep(freq = 880, dur = 150, type: OscillatorType = 'sine', vol = 0.3) {
  try {
    actx = actx ?? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.connect(g); g.connect(actx.destination);
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur / 1000);
    o.start(); o.stop(actx.currentTime + dur / 1000 + 0.05);
  } catch { /* sin audio */ }
}
const sound = {
  start: () => { beep(660, 180); setTimeout(() => beep(880, 220), 200); },
  change: () => { beep(440, 120, 'square', 0.2); setTimeout(() => beep(660, 200), 160); },
  finish: () => { beep(660, 140); setTimeout(() => beep(880, 140), 170); setTimeout(() => beep(1100, 300), 340); },
  tick: () => beep(600, 70, 'square', 0.12),
  tap: () => beep(660, 90),
};
const vibrate = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } };

/** Mantiene la pantalla encendida mientras entrenás. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let lock: { release: () => Promise<void> } | null = null;
    const get = async () => { try { lock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null; } catch { /* no disponible */ } };
    get();
    const vis = () => document.visibilityState === 'visible' && get();
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); lock?.release().catch(() => {}); };
  }, [on]);
}

/** Re-dibuja cada 250 ms mientras corre. */
function useTick(on: boolean) {
  const [n, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const i = setInterval(() => set((x) => x + 1), 250);
    return () => clearInterval(i);
  }, [on]);
  return n;
}

/** Tiempo entrenando (sin pausas). */
function useClock() {
  const r = useRef({ start: 0, paused: 0, pauseAt: 0 });
  return {
    begin: () => { r.current = { start: Date.now(), paused: 0, pauseAt: 0 }; },
    pause: () => { r.current.pauseAt = Date.now(); },
    resume: () => { if (r.current.pauseAt) r.current.paused += Date.now() - r.current.pauseAt; r.current.pauseAt = 0; },
    secs: () => (r.current.start ? Math.round(((r.current.pauseAt || Date.now()) - r.current.start - r.current.paused) / 1000) : 0),
    startedAt: () => r.current.start,
  };
}

/* ===================== registrar en Ritmo ===================== */

interface Result { secs: number; complete: boolean; summary: string; done: TrainSession['done']; combo?: string }

/** Guarda la sesión y marca el hábito vinculado (hoy). Devuelve la sesión. */
function record(r: Routine, res: Result, at: number, mark: boolean): TrainSession {
  const date = todayKey();
  const s = addSession({ routineId: r.id, name: r.name, emoji: r.emoji, kind: r.kind, habitId: r.habitId, date, at: at || Date.now(), ...res });
  const h = r.habitId ? getData().habits.find((x) => x.id === r.habitId && !x.archived) : undefined;
  if (h) addTime(h, date, res.secs, mark);
  return s;
}

/* ===================== página ===================== */

export function Train({ arg }: { arg?: string }) {
  const data = useStore();
  const routines = routinesOf(data);
  if (arg?.startsWith('r-')) {
    const r = routines.find((x) => x.id === arg);
    if (r) return <Player key={r.id} r={r} />;
  }
  const habit = arg && arg !== 'historial' ? data.habits.find((h) => h.id === arg) : undefined;
  return <Home habitId={habit?.id} initialTab={arg === 'historial' ? 'historial' : 'rutinas'} />;
}

function Home({ habitId, initialTab }: { habitId?: string; initialTab: 'rutinas' | 'historial' }) {
  const data = useStore();
  const [tab, setTab] = useState(initialTab);
  const [edit, setEdit] = useState<Routine | null>(null);
  const routines = routinesOf(data);
  const habit = habitId ? data.habits.find((h) => h.id === habitId) : undefined;
  const list = habit ? routines.filter((r) => r.habitId === habit.id) : routines;
  const habitName = (id?: string) => data.habits.find((h) => h.id === id && !h.archived);

  return (
    <div className="train">
      <div className="page-head">
        <div><div className="eyebrow">Tu entrenador</div><h1 className="title">Entre<em>nar</em></h1></div>
        <Seg value={tab} onChange={setTab} options={[{ v: 'rutinas', l: 'Rutinas' }, { v: 'historial', l: 'Historial' }]} />
      </div>

      {tab === 'rutinas' ? (
        <div className="col" style={{ gap: 12 }}>
          {habit && (
            <div className="train-for">
              <span>Elegí la rutina para <b>{habit.emoji} {habit.name}</b>. Al terminar, queda marcado.</span>
              <span className="row" style={{ gap: 12 }}>
                {!isDone(habit, entryOf(data.logs, todayKey(), habit.id), todayKey()) && <button className="linkbtn tiny" onClick={() => { addTime(habit, todayKey(), 0, true); toast(`${habit.name} hecho`, '✓'); history.length > 1 ? history.back() : navigate('inicio'); }}>Marcar hecho sin entrenador</button>}
                <button className="linkbtn tiny" onClick={() => navigate('entrenar')}>Ver todas</button>
              </span>
            </div>
          )}
          {list.length === 0 && (
            <div className="card"><Empty emoji="🏋️" title={habit ? 'Todavía no hay rutinas para este hábito' : 'Armá tu primera rutina'}><p>Elegí el tipo (circuito por tiempo, series o pirámide), cargá tus ejercicios y vinculala a tu hábito.</p></Empty></div>
          )}
          {list.map((r) => {
            const h = habitName(r.habitId);
            const last = lastSession(data, r.id);
            return (
              <div key={r.id} className="routine-card" style={{ ['--rk' as string]: KIND_COLOR[r.kind] }}>
                <div className="rc-emoji" aria-hidden="true">{r.emoji}</div>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="rc-name">{r.name}</div>
                  <div className="rc-kind">{KIND_LABEL[r.kind]}</div>
                  <div className="tiny muted">{routineSummary(r)}</div>
                  <div className="tiny rc-meta">
                    <span>{h ? <>Marca: {h.emoji} {h.name}</> : 'Sin hábito vinculado'}</span>
                    {last && <span> · Última: {last.date === todayKey() ? 'hoy' : last.date === addDays(todayKey(), -1) ? 'ayer' : shortDate(last.date)}</span>}
                  </div>
                </div>
                <div className="rc-actions">
                  <button className="btn primary sm" onClick={() => navigate(`entrenar/${r.id}`)}>▶ Empezar</button>
                  <button className="btn ghost sm" onClick={() => setEdit(r)} aria-label={`Editar ${r.name}`}>✎ Editar</button>
                </div>
              </div>
            );
          })}
          <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setEdit(blank(habit?.id))}>+ Nueva rutina</button>
          <p className="tiny muted">Cada sesión queda en el historial y marca el hábito vinculado. Vos armás las rutinas: tocá ✎ para cambiar ejercicios, tiempos y series.</p>
        </div>
      ) : <History />}

      {edit && <RoutineEditor r={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

const blank = (habitId?: string): Routine => ({ id: newRoutineId(), name: '', emoji: '🏋️', kind: 'series', habitId, rest: 90, exercises: [{ name: '', sets: 3, reps: '10' }] });

/* ===================== historial ===================== */

function History() {
  const data = useStore();
  const st = useMemo(() => trainingStats(data), [data]);
  const ss = [...sessionsOf(data)].reverse();
  const [open, setOpen] = useState<string | null>(null);
  if (!ss.length) return <div className="card"><Empty emoji="📒" title="Todavía no entrenaste con Ritmo"><p>Cuando termines una rutina, acá vas a ver qué hiciste, cuándo y cuánto.</p></Empty></div>;
  const byDate: [string, TrainSession[]][] = [];
  for (const s of ss) { const g = byDate.find((x) => x[0] === s.date); if (g) g[1].push(s); else byDate.push([s.date, [s]]); }
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="train-stats">
        <div><span className="tiny muted">Esta semana</span><b>{st.week.n} {st.week.n === 1 ? 'sesión' : 'sesiones'}</b><span className="tiny muted">{fmtMin(st.week.secs)} · {st.week.days} {st.week.days === 1 ? 'día' : 'días'}</span></div>
        <div><span className="tiny muted">Últimas 4 semanas</span><b>{st.month.n} {st.month.n === 1 ? 'sesión' : 'sesiones'}</b><span className="tiny muted">{fmtMin(st.month.secs)}</span></div>
      </div>
      {st.byRoutine.length > 0 && (
        <div className="card">
          <div className="card-head"><div><h3 className="h3">Qué entrenaste</h3><span className="sub">Últimas 4 semanas</span></div></div>
          <div className="col" style={{ gap: 6 }}>
            {st.byRoutine.map((x) => <div key={x.name} className="row between small"><span>{x.emoji} {x.name}</span><span className="muted">{x.n}× · {fmtMin(x.secs)}</span></div>)}
          </div>
        </div>
      )}
      {byDate.map(([d, items]) => (
        <div key={d} className="col" style={{ gap: 6 }}>
          <div className="eyebrow">{d === todayKey() ? 'Hoy' : prettyDate(d)}</div>
          {items.map((s) => (
            <div key={s.id} className="session-row" style={{ ['--rk' as string]: KIND_COLOR[s.kind] }}>
              <button className="sr-main" onClick={() => setOpen(open === s.id ? null : s.id)}>
                <span className="sr-emoji" aria-hidden="true">{s.emoji}</span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <b className="small">{s.name}</b>
                  <span className="tiny muted sr-sum">{s.summary}</span>
                </span>
                <span className="sr-right"><b className="small">{fmtMin(s.secs)}</b><span className={`tiny ${s.complete ? 'delta-up' : 'muted'}`}>{s.complete ? 'completa' : 'parcial'}</span></span>
              </button>
              {open === s.id && (
                <div className="sr-detail">
                  {s.combo && <div className="small"><b>Combo:</b> {s.combo}</div>}
                  <ul>{s.done.map((x, i) => <li key={i} className="small">{x.name}{x.detail ? <span className="muted"> · {x.detail}</span> : null}</li>)}</ul>
                  <div className="row between">
                    <span className="tiny muted">{new Date(s.at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })} h</span>
                    <button className="linkbtn tiny" onClick={async () => { if (await askConfirm('¿Borrar esta sesión del historial?', { danger: true, ok: 'Borrar', body: 'El hábito queda como está.' })) deleteSession(s.id); }}>Borrar</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* ===================== entrenador ===================== */

function Player({ r }: { r: Routine }) {
  const data = useStore();
  const h = r.habitId ? data.habits.find((x) => x.id === r.habitId && !x.archived) : undefined;
  const [saved, setSaved] = useState<TrainSession | null>(null);
  const [stopAsk, setStopAsk] = useState<null | { res: Result; at: number; resume: () => void }>(null);
  const back = () => navigate(h ? `entrenar/${h.id}` : 'entrenar');

  const onFinish = (res: Result, at: number, savedId?: string) => {
    if (savedId) {
      // la pirámide ya quedó guardada al completarse: solo se actualiza
      updateSession(savedId, res);
      const s = sessionsOf(getData()).find((x) => x.id === savedId);
      if (s) { setSaved(s); return; }
    }
    sound.finish(); vibrate([200, 100, 200, 100, 400]);
    const s = record(r, res, at, true);
    setSaved(s);
    toast(h ? `${r.name}: guardado y ${h.name} marcado` : `${r.name}: guardado`, '✓');
  };
  const onStop = (res: Result, at: number, resume: () => void) => {
    if (res.secs < 20) { back(); return; }
    setStopAsk({ res, at, resume });
  };

  if (saved) return <Finished r={r} s={saved} habitName={h ? `${h.emoji} ${h.name}` : undefined} />;

  return (
    <div className="trainer" style={{ ['--rk' as string]: KIND_COLOR[r.kind] }}>
      <div className="tr-head">
        <button className="btn ghost sm" onClick={back}>‹ Rutinas</button>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="tr-title">{r.emoji} {r.name}</div>
          <div className="tiny muted">{KIND_LABEL[r.kind]}{h ? ` · marca ${h.name}` : ''}</div>
        </div>
      </div>
      {r.kind === 'circuito' && <CircuitPlayer r={r} onFinish={onFinish} onStop={onStop} />}
      {r.kind === 'series' && <SeriesPlayer r={r} onFinish={onFinish} onStop={onStop} />}
      {r.kind === 'piramide' && <PyramidPlayer r={r} onFinish={onFinish} onStop={onStop} />}

      <Modal open={!!stopAsk} onClose={() => { stopAsk?.resume(); setStopAsk(null); }}>
        {stopAsk && (
          <div className="col" style={{ gap: 12 }}>
            <h3 className="h3" style={{ margin: 0 }}>¿Terminás acá?</h3>
            <p className="small muted" style={{ margin: 0 }}>Llevás {fmtMin(stopAsk.res.secs)} · {stopAsk.res.summary}.</p>
            {h && <button className="btn primary" onClick={() => { const s = record(r, stopAsk.res, stopAsk.at, true); setStopAsk(null); setSaved(s); toast(`Guardado y ${h.name} marcado`, '✓'); }}>Guardar y marcar {h.name}</button>}
            <button className={`btn ${h ? '' : 'primary'}`} onClick={() => { const s = record(r, stopAsk.res, stopAsk.at, false); setStopAsk(null); setSaved(s); toast('Guardado en el historial', '✓'); }}>Guardar{h ? ' sin marcar' : ''}</button>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn ghost grow" onClick={() => { stopAsk.resume(); setStopAsk(null); }}>Seguir entrenando</button>
              <button className="btn ghost grow" onClick={() => { setStopAsk(null); back(); }}>Descartar</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

type PlayerProps = { r: Routine; onFinish: (res: Result, at: number, savedId?: string) => void; onStop: (res: Result, at: number, resume: () => void) => void };

function BigRing({ left, total, label, color }: { left: number; total: number; label: string; color?: string }) {
  return (
    <div className="tr-ring">
      <Ring value={total ? Math.max(0, left / total) : 0} size={220} stroke={12} color={color ?? 'var(--rk)'}>
        <div className="tr-num">{fmtClock(Math.ceil(left))}</div>
        <div className="tr-ringlbl">{label}</div>
      </Ring>
    </div>
  );
}

/* ---------- circuito ---------- */

function CircuitPlayer({ r, onFinish, onStop }: PlayerProps) {
  const steps = useMemo(() => circuitSteps(r), [r]);
  const [phase, setPhase] = useState<'ready' | 'run'>('ready');
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const endAt = useRef(0);
  const leftAtPause = useRef(0);
  const lastTick = useRef(-1);
  const clock = useClock();
  const tick = useTick(phase === 'run' && !paused);
  useWakeLock(phase === 'run');
  const listRef = useRef<HTMLDivElement>(null);

  const result = (complete: boolean, upTo: number): Result => {
    const works = steps.filter((s, i) => s.type === 'work' && (complete || i < upTo));
    const rounds = Math.max(1, r.rounds ?? 1);
    const n = r.items?.length ?? 0;
    return {
      secs: clock.secs(), complete,
      summary: complete ? `${n} ejercicios${rounds > 1 ? ` × ${rounds} rondas` : ''}${r.before ? ` · ${r.before.name} entre cada uno` : ''}` : `${works.length} de ${steps.filter((s) => s.type === 'work').length} bloques`,
      done: works.map((s) => ({ name: s.name, detail: `${fmtClock(s.secs)}${rounds > 1 ? ` · ronda ${s.round + 1}` : ''}` })),
    };
  };

  const start = () => { clock.begin(); setIdx(0); endAt.current = Date.now() + steps[0].secs * 1000; lastTick.current = -1; setPaused(false); setPhase('run'); sound.start(); };

  // avanzar de bloque (aunque la pantalla haya estado bloqueada)
  useEffect(() => {
    if (phase !== 'run' || paused) return;
    const now = Date.now();
    if (now >= endAt.current) {
      let i = idx, end = endAt.current;
      while (now >= end && i < steps.length) { i++; if (i < steps.length) end += steps[i].secs * 1000; }
      if (i >= steps.length) { setPhase('ready'); setIdx(0); onFinish(result(true, steps.length), clock.startedAt()); }
      else { endAt.current = end; setIdx(i); sound.change(); vibrate(250); }
    } else {
      const left = Math.ceil((endAt.current - now) / 1000);
      if (left <= 3 && left !== lastTick.current) { lastTick.current = left; sound.tick(); }
    }
  }, [tick]); // eslint-disable-line
  useEffect(() => { listRef.current?.querySelector('.seq-on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [idx]);

  if (!steps.length) return <div className="card"><p className="small" style={{ margin: 0 }}>Esta rutina no tiene ejercicios. Editala para cargarlos.</p></div>;

  const cur = steps[idx];
  const next = steps.slice(idx + 1).find((s) => s.type !== 'before') ?? steps[idx + 1];
  const left = paused ? leftAtPause.current : Math.max(0, (endAt.current - Date.now()) / 1000);
  const works = steps.filter((s) => s.type === 'work');
  const workN = steps.slice(0, idx + 1).filter((s) => s.type === 'work').length + (cur.type === 'work' ? 0 : 1);

  const togglePause = () => {
    if (paused) { endAt.current = Date.now() + leftAtPause.current * 1000; clock.resume(); setPaused(false); }
    else { leftAtPause.current = Math.max(0, (endAt.current - Date.now()) / 1000); clock.pause(); setPaused(true); }
  };
  const skip = () => {
    const i = idx + 1;
    if (i >= steps.length) { setPhase('ready'); onFinish(result(true, steps.length), clock.startedAt()); return; }
    setIdx(i); endAt.current = Date.now() + steps[i].secs * 1000; leftAtPause.current = steps[i].secs; lastTick.current = -1; sound.change();
  };
  const stop = () => {
    if (!paused) togglePause();
    onStop(result(false, idx), clock.startedAt(), () => {});
  };

  return (
    <div className="tr-body">
      {phase === 'run' ? (
        <>
          <BigRing left={left} total={cur.secs} label={cur.type === 'before' ? cur.name : cur.type === 'rest' ? 'Descanso' : 'Ejercicio'} color={cur.type === 'work' ? 'var(--rk)' : cur.type === 'rest' ? 'var(--good)' : 'var(--warn)'} />
          <div className="tr-now">{cur.type === 'work' ? cur.name : cur.type === 'before' ? `${cur.name}` : 'Descanso'}</div>
          <div className="tr-next">{cur.type === 'before' ? `Después: ${steps[idx + 1]?.name ?? ''}` : next ? `Siguiente: ${next.name}` : 'Último bloque 🔥'}</div>
          <div className="tr-prog">Ejercicio {Math.min(workN, works.length)} de {works.length}{(r.rounds ?? 1) > 1 ? ` · ronda ${cur.round + 1} de ${r.rounds}` : ''}</div>
          <div className="tr-controls">
            <button className="btn" onClick={stop} aria-label="Terminar">✕</button>
            <button className="btn primary grow tr-main" onClick={togglePause}>{paused ? '▶ Seguir' : '❚❚ Pausa'}</button>
            <button className="btn" onClick={skip} aria-label="Saltar bloque">⏭</button>
          </div>
        </>
      ) : (
        <div className="tr-ready">
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="tr-badge">⏱ ~{Math.round(steps.reduce((a, s) => a + s.secs, 0) / 60)} min</span>
            <span className="tr-badge">{works.length} ejercicios</span>
            {r.before && <span className="tr-badge">{r.before.name} {fmtClock(r.before.secs)} antes de cada uno</span>}
          </div>
          <div className="eyebrow" style={{ marginTop: 6 }}>La secuencia</div>
          <div className="seq" ref={listRef}>
            {(r.items ?? []).map((it, i) => (
              <div key={i} className="seq-item">
                <span className="seq-n">{i + 1}</span>
                <span className="grow">{r.before && <span className="tiny seq-before">{r.before.name} {fmtClock(r.before.secs)}</span>}<b className="small">{it.name}</b></span>
                <span className="tiny muted">{fmtClock(it.secs)}</span>
              </div>
            ))}
          </div>
          <button className="btn primary tr-main" onClick={start}>▶ Arrancar</button>
        </div>
      )}
      {phase === 'run' && (
        <div className="seq seq-live" ref={listRef}>
          {works.map((s, i) => {
            const k = steps.indexOf(s);
            return <div key={k} className={`seq-item ${k < idx ? 'seq-done' : k === idx || (cur.type !== 'work' && k === idx + 1) ? 'seq-on' : ''}`}><span className="seq-n">{i + 1}</span><span className="grow small">{s.name}</span><span className="tiny muted">{fmtClock(s.secs)}</span></div>;
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- series ---------- */

function SeriesPlayer({ r, onFinish, onStop }: PlayerProps) {
  const ex = r.exercises ?? [];
  const [phase, setPhase] = useState<'ready' | 'run'>('ready');
  const [cur, setCur] = useState(0);
  const [sets, setSets] = useState<number[]>(() => ex.map(() => 0));
  const [rest, setRest] = useState<null | { endAt: number; total: number; label: string }>(null);
  const lastTick = useRef(-1);
  const clock = useClock();
  const tick = useTick(!!rest);
  useWakeLock(phase === 'run');

  const result = (complete: boolean, s = sets): Result => {
    const done = ex.map((e, i) => ({ e, n: s[i] })).filter((x) => x.n > 0);
    const total = ex.reduce((a, e) => a + e.sets, 0), made = s.reduce((a, b) => a + b, 0);
    return {
      secs: clock.secs(), complete,
      summary: `${done.length} de ${ex.length} ejercicios · ${made} de ${total} series`,
      done: done.map((x) => ({ name: x.e.name, detail: `${x.n}×${x.e.reps}` })),
    };
  };

  useEffect(() => {
    if (!rest) return;
    const left = (rest.endAt - Date.now()) / 1000;
    if (left <= 0) { setRest(null); sound.start(); vibrate(300); }
    else { const l = Math.ceil(left); if (l <= 3 && l !== lastTick.current) { lastTick.current = l; sound.tick(); } }
  }, [tick]); // eslint-disable-line

  if (!ex.length) return <div className="card"><p className="small" style={{ margin: 0 }}>Esta rutina no tiene ejercicios. Editala para cargarlos.</p></div>;

  if (phase === 'ready') {
    return (
      <div className="tr-body"><div className="tr-ready">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="tr-badge">{ex.length} ejercicios</span>
          <span className="tr-badge">descanso {fmtClock(r.rest ?? 60)}</span>
        </div>
        <div className="col" style={{ gap: 8 }}>
          {ex.map((e, i) => (
            <div key={i} className="ex-card">
              <div className="grow"><b className="small">{e.name}</b>{e.detail && <div className="tiny muted">{e.detail}</div>}</div>
              <span className="ex-badge">{e.sets}×{e.reps}</span>
            </div>
          ))}
        </div>
        <button className="btn primary tr-main" onClick={() => { clock.begin(); setPhase('run'); sound.start(); }}>▶ Empezar</button>
      </div></div>
    );
  }

  const e = ex[cur];
  const done = sets[cur];
  const startRest = (label: string) => { const t = r.rest ?? 60; if (t <= 0) return; lastTick.current = -1; setRest({ endAt: Date.now() + t * 1000, total: t, label }); sound.change(); };
  const serieDone = () => {
    sound.tap();
    const s = sets.map((x, i) => (i === cur ? x + 1 : x));
    setSets(s);
    if (s[cur] >= e.sets) {
      const nx = s.findIndex((x, i) => i > cur && x < ex[i].sets);
      if (nx === -1) { onFinish(result(s.every((x, i) => x >= ex[i].sets), s), clock.startedAt()); return; }
      setCur(nx); startRest(`Siguiente: ${ex[nx].name}`);
    } else startRest(`${e.name} · serie ${s[cur] + 1} de ${e.sets}`);
  };
  const skipEx = () => {
    const nx = cur + 1;
    if (nx >= ex.length) { onFinish(result(false), clock.startedAt()); return; }
    setRest(null); setCur(nx);
  };

  return (
    <div className="tr-body">
      {rest ? (
        <div className="tr-rest">
          <div className="tr-resttitle">Descanso</div>
          <BigRing left={Math.max(0, (rest.endAt - Date.now()) / 1000)} total={rest.total} label="descanso" color="var(--good)" />
          <div className="tr-next">{rest.label}</div>
          <div className="tr-controls">
            <button className="btn" onClick={() => setRest({ ...rest, endAt: rest.endAt + 15000, total: rest.total + 15 })}>+15 s</button>
            <button className="btn primary grow tr-main" onClick={() => { setRest(null); sound.start(); }}>Saltar descanso ›</button>
          </div>
        </div>
      ) : (
        <div className="tr-ex">
          <div className="tr-prog">Ejercicio {cur + 1} de {ex.length}</div>
          <div className="tr-now big">{e.name}</div>
          {e.detail && <div className="small muted" style={{ textAlign: 'center' }}>{e.detail}</div>}
          <div className="sets-row">{Array.from({ length: e.sets }, (_, i) => <div key={i} className={`set-box ${i < done ? 'on' : ''}`}>{i < done ? '✓' : i + 1}</div>)}</div>
          <div className="tr-reps"><b>{e.reps}</b><span>repeticiones</span></div>
          <button className="btn primary tr-main" onClick={serieDone}>Serie {Math.min(done + 1, e.sets)} hecha ✓</button>
          <div className="tr-controls">
            <button className="btn ghost grow" disabled={cur === 0} onClick={() => setCur(cur - 1)}>‹ Anterior</button>
            <button className="btn ghost grow" onClick={skipEx}>Saltar ejercicio ›</button>
            <button className="btn ghost" onClick={() => onStop(result(false), clock.startedAt(), () => {})} aria-label="Terminar">✕</button>
          </div>
        </div>
      )}
      <div className="ex-mini">
        {ex.map((x, i) => <button key={i} className={`exm ${i === cur ? 'on' : ''} ${sets[i] >= x.sets ? 'ok' : ''}`} onClick={() => { setRest(null); setCur(i); }}>{sets[i] >= x.sets ? '✓' : `${sets[i]}/${x.sets}`} <span>{x.name}</span></button>)}
      </div>
    </div>
  );
}

/* ---------- pirámide ---------- */

function PyramidPlayer({ r, onFinish, onStop }: PlayerProps) {
  const combos = r.combos ?? [];
  const levels = r.levels?.length ? r.levels : [2, 4, 6, 8, 10, 8, 6, 4, 2];
  const [pick, setPick] = useState(-1);
  const [phase, setPhase] = useState<'pick' | 'run' | 'between'>('pick');
  const [lv, setLv] = useState(0);
  const [doneCombos, setDoneCombos] = useState<string[]>([]);
  const [rest, setRest] = useState<null | { endAt: number; total: number }>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const lastTick = useRef(-1);
  const clock = useClock();
  const tick = useTick(!!rest);
  useWakeLock(phase !== 'pick' || doneCombos.length > 0);
  const total = levels.reduce((a, b) => a + b, 0);

  const result = (list: string[], partial?: { name: string; reps: number }): Result => {
    const all = [...list.map((c) => ({ name: c, detail: `pirámide ${levels.join('·')} · ${total} reps` })), ...(partial && partial.reps ? [{ name: partial.name, detail: `${partial.reps} reps (incompleta)` }] : [])];
    return {
      secs: clock.secs(), complete: list.length > 0 && !partial?.reps,
      summary: `${list.length} ${list.length === 1 ? 'pirámide' : 'pirámides'} · ${list.length * total + (partial?.reps ?? 0)} reps`,
      done: all, combo: list.join(' / ') || partial?.name,
    };
  };

  useEffect(() => {
    if (!rest) return;
    const left = (rest.endAt - Date.now()) / 1000;
    if (left <= 0) { setRest(null); sound.start(); vibrate(300); }
    else { const l = Math.ceil(left); if (l <= 3 && l !== lastTick.current) { lastTick.current = l; sound.tick(); } }
  }, [tick]); // eslint-disable-line

  const begin = () => { if (pick < 0) return; if (!doneCombos.length) clock.begin(); else clock.resume(); setLv(0); setPhase('run'); sound.start(); };
  const next = () => {
    sound.tap();
    const n = lv + 1;
    if (n >= levels.length) {
      const list = [...doneCombos, combos[pick].name];
      setDoneCombos(list); setPhase('between'); clock.pause(); sound.finish(); vibrate([200, 100, 200]);
      const res = result(list);
      if (!sessionId) {
        const s = record(r, res, clock.startedAt(), true);
        setSessionId(s.id);
        const h = r.habitId ? getData().habits.find((x) => x.id === r.habitId) : undefined;
        toast(h ? `Guardado y ${h.name} marcado` : 'Guardado en el historial', '✓');
      } else updateSession(sessionId, { ...res, secs: res.secs });
      return;
    }
    setLv(n);
    if ((r.levelRest ?? 0) > 0) { lastTick.current = -1; setRest({ endAt: Date.now() + r.levelRest! * 1000, total: r.levelRest! }); }
  };
  const repsSoFar = levels.slice(0, lv).reduce((a, b) => a + b, 0);

  if (phase === 'between') {
    return (
      <div className="tr-body"><div className="tr-done">
        <div className="tr-doneicon">🥊</div>
        <div className="tr-now">¡Pirámide completa!</div>
        <div className="small muted">{doneCombos.length} {doneCombos.length === 1 ? 'combo' : 'combos'} · {doneCombos.length * total} repeticiones · {fmtMin(clock.secs())}</div>
        <div className="small">Ya quedó guardado en tu historial.</div>
        <button className="btn primary tr-main" onClick={() => { setPick(-1); setPhase('pick'); }}>Otro combo</button>
        <button className="btn" onClick={() => onFinish(result(doneCombos), clock.startedAt(), sessionId ?? undefined)}>Terminar</button>
      </div></div>
    );
  }

  if (phase === 'pick') {
    return (
      <div className="tr-body"><div className="tr-ready">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span className="tr-badge">{levels.join(' · ')}</span>
          <span className="tr-badge">{total} repeticiones por combo</span>
          {doneCombos.length > 0 && <span className="tr-badge on">✓ {doneCombos.length} hechos</span>}
        </div>
        <div className="eyebrow">Elegí un combo</div>
        <div className="col" style={{ gap: 8 }}>
          {combos.map((c, i) => (
            <button key={i} className={`combo ${pick === i ? 'on' : ''}`} onClick={() => setPick(i)}>
              {c.tag && <span className="tiny combo-tag">{c.tag}</span>}
              <b className="small">{c.name}</b>
              {c.detail && <span className="tiny muted">{c.detail}</span>}
              {doneCombos.includes(c.name) && <span className="tiny delta-up">✓ hecho hoy</span>}
            </button>
          ))}
        </div>
        <button className="btn primary tr-main" disabled={pick < 0} onClick={begin}>▶ Empezar pirámide</button>
        {doneCombos.length > 0 && <button className="btn" onClick={() => onFinish(result(doneCombos), clock.startedAt(), sessionId ?? undefined)}>Terminar el entrenamiento</button>}
      </div></div>
    );
  }

  const max = Math.max(...levels);
  return (
    <div className="tr-body">
      <div className="tr-prog" style={{ textAlign: 'center' }}>{combos[pick].tag ?? 'Combo'}</div>
      <div className="tr-now">{combos[pick].name}</div>
      <div className="pyr">
        {levels.map((n, i) => (
          <div key={i} className="pyr-col">
            <span className={`pyr-n ${i === lv ? 'on' : ''}`}>{n}</span>
            <span className={`pyr-bar ${i < lv ? 'done' : i === lv ? 'on' : ''}`} style={{ height: Math.round((n / max) * 70) + 14 }} />
          </div>
        ))}
      </div>
      {rest ? (
        <>
          <BigRing left={Math.max(0, (rest.endAt - Date.now()) / 1000)} total={rest.total} label="descanso" color="var(--good)" />
          <button className="btn primary tr-main" onClick={() => setRest(null)}>Saltar descanso ›</button>
        </>
      ) : (
        <>
          <div className="tr-reps huge"><b>{levels[lv]}</b><span>repeticiones</span></div>
          <div className="tr-prog" style={{ textAlign: 'center' }}>Nivel {lv + 1} de {levels.length}</div>
          <button className="btn primary tr-main" onClick={next}>{lv + 1 >= levels.length ? 'Terminar pirámide ✓' : 'Siguiente nivel ›'}</button>
        </>
      )}
      <div className="tr-controls">
        <button className="btn ghost grow" disabled={lv === 0} onClick={() => setLv(lv - 1)}>‹ Nivel anterior</button>
        <button className="btn ghost" onClick={() => {
          const res = result(doneCombos, { name: combos[pick].name, reps: repsSoFar });
          if (sessionId) { updateSession(sessionId, res); navigate(r.habitId ? `entrenar/${r.habitId}` : 'entrenar'); return; }
          onStop(res, clock.startedAt(), () => {});
        }} aria-label="Terminar">✕</button>
      </div>
    </div>
  );
}

/* ---------- terminado ---------- */

function Finished({ r, s, habitName }: { r: Routine; s: TrainSession; habitName?: string }) {
  return (
    <div className="trainer" style={{ ['--rk' as string]: KIND_COLOR[r.kind] }}>
      <div className="tr-body"><div className="tr-done">
        <div className="tr-doneicon">{r.emoji}</div>
        <div className="tr-now">{s.complete ? '¡Listo!' : 'Guardado'}</div>
        <div className="small muted">{r.name} · {fmtMin(s.secs)}</div>
        <div className="small">{s.summary}</div>
        {habitName && <div className="tr-marked">✓ {habitName} quedó registrado en Ritmo</div>}
        <p className="small rit-verse">“Todo lo puedo en Cristo que me fortalece.” — Filipenses 4:13</p>
        <button className="btn primary tr-main" onClick={() => navigate('inicio')}>Volver a Hoy</button>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn grow" onClick={() => navigate('entrenar/historial')}>Ver historial</button>
          <button className="btn grow" onClick={() => navigate('entrenar')}>Otra rutina</button>
        </div>
      </div></div>
    </div>
  );
}

/* ===================== editor de rutinas ===================== */

function NumIn({ v, on, min = 0, w = 64, label }: { v: number; on: (n: number) => void; min?: number; w?: number; label?: string }) {
  return <input className="input num-in" style={{ width: w }} inputMode="numeric" aria-label={label} value={Number.isFinite(v) ? v : ''} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, '')); on(Number.isFinite(n) ? Math.max(min, n) : min); }} />;
}

function ListTools({ i, n, move, del }: { i: number; n: number; move: (i: number, d: -1 | 1) => void; del: (i: number) => void }) {
  return (
    <div className="row" style={{ gap: 0 }}>
      <button className="btn ghost icon sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir">↑</button>
      <button className="btn ghost icon sm" disabled={i === n - 1} onClick={() => move(i, 1)} aria-label="Bajar">↓</button>
      <button className="btn ghost icon sm" onClick={() => del(i)} aria-label="Quitar">✕</button>
    </div>
  );
}

function moved<T>(xs: T[], i: number, d: -1 | 1): T[] {
  const j = i + d; if (j < 0 || j >= xs.length) return xs;
  const n = [...xs]; [n[i], n[j]] = [n[j], n[i]]; return n;
}

function RoutineEditor({ r: initial, onClose }: { r: Routine; onClose: () => void }) {
  const data = useStore();
  const [r, setR] = useState<Routine>(initial);
  const isNew = !routinesOf(data).some((x) => x.id === initial.id);
  const habits = trainHabits(data);
  const up = (p: Partial<Routine>) => setR((x) => ({ ...x, ...p }));
  const setKind = (k: RoutineKind) => up({
    kind: k,
    ...(k === 'circuito' && !r.items?.length ? { items: [{ name: '', secs: 60 }], rounds: 1, roundRest: 0 } : {}),
    ...(k === 'series' && !r.exercises?.length ? { exercises: [{ name: '', sets: 3, reps: '10' }], rest: 90 } : {}),
    ...(k === 'piramide' && !r.combos?.length ? { combos: [{ name: '' }], levels: [2, 4, 6, 8, 10, 8, 6, 4, 2], levelRest: 0 } : {}),
  });
  const [levelsText, setLevelsText] = useState((initial.levels ?? [2, 4, 6, 8, 10, 8, 6, 4, 2]).join(', '));

  const save = () => {
    const name = r.name.trim();
    if (!name) return toast('Ponele un nombre a la rutina', '☝️');
    const clean: Routine = { ...r, name };
    if (r.kind === 'circuito') {
      clean.items = (r.items ?? []).filter((x) => x.name.trim() && x.secs > 0).map((x) => ({ name: x.name.trim(), secs: x.secs }));
      if (!clean.items.length) return toast('Cargá al menos un ejercicio con su tiempo', '☝️');
      if (clean.before && (!clean.before.name.trim() || clean.before.secs <= 0)) clean.before = undefined;
    } else if (r.kind === 'series') {
      clean.exercises = (r.exercises ?? []).filter((x) => x.name.trim()).map((x) => ({ ...x, name: x.name.trim(), sets: Math.max(1, x.sets || 1), reps: x.reps.trim() || '10', detail: x.detail?.trim() || undefined }));
      if (!clean.exercises.length) return toast('Cargá al menos un ejercicio', '☝️');
    } else {
      clean.combos = (r.combos ?? []).filter((x) => x.name.trim()).map((x) => ({ name: x.name.trim(), tag: x.tag?.trim() || undefined, detail: x.detail?.trim() || undefined }));
      if (!clean.combos.length) return toast('Cargá al menos un combo', '☝️');
      const lv = levelsText.split(/[^\d]+/).map(Number).filter((n) => n > 0);
      if (!lv.length) return toast('Escribí los niveles, por ejemplo 2, 4, 6, 8, 10, 8, 6, 4, 2', '☝️');
      clean.levels = lv;
    }
    saveRoutine(clean);
    toast(isNew ? 'Rutina creada' : 'Rutina guardada', '✓');
    onClose();
  };

  return (
    <Modal open onClose={onClose} wide>
      <div className="col routine-editor" style={{ gap: 14 }}>
        <h3 className="h3" style={{ margin: 0 }}>{isNew ? 'Nueva rutina' : 'Editar rutina'}</h3>
        <div className="row" style={{ gap: 8 }}>
          <input className="input" style={{ width: 56, textAlign: 'center' }} value={r.emoji} maxLength={4} onChange={(e) => up({ emoji: e.target.value })} aria-label="Emoji" />
          <input className="input grow" value={r.name} maxLength={60} placeholder="Nombre (ej.: Calistenia · Día A)" onChange={(e) => up({ name: e.target.value })} />
        </div>
        <label className="field"><span className="label">Tipo</span>
          <Seg value={r.kind} onChange={setKind} options={[{ v: 'circuito', l: 'Circuito' }, { v: 'series', l: 'Series' }, { v: 'piramide', l: 'Pirámide' }]} />
          <span className="tiny muted">{r.kind === 'circuito' ? 'Ejercicios por tiempo, con reloj que avanza solo (HIIT, soga, rounds).' : r.kind === 'series' ? 'Series × repeticiones, con descanso automático entre series.' : 'Un combo subiendo y bajando repeticiones. Vos pasás de nivel.'}</span>
        </label>
        <label className="field"><span className="label">Al terminar, marca el hábito</span>
          <select className="input" value={r.habitId ?? ''} onChange={(e) => up({ habitId: e.target.value || undefined })}>
            <option value="">— Ninguno (solo historial) —</option>
            {habits.map((h) => <option key={h.id} value={h.id}>{h.emoji} {h.name}</option>)}
          </select>
        </label>
        <label className="field"><span className="label">Descripción (opcional)</span><input className="input" value={r.desc ?? ''} maxLength={80} onChange={(e) => up({ desc: e.target.value })} /></label>

        {r.kind === 'circuito' && (
          <>
            <div className="field">
              <span className="label">Antes de cada ejercicio (opcional)</span>
              <div className="row" style={{ gap: 8 }}>
                <input className="input grow" placeholder="Ej.: Soga" value={r.before?.name ?? ''} onChange={(e) => up({ before: { name: e.target.value, secs: r.before?.secs ?? 60 } })} />
                <NumIn v={r.before?.secs ?? 0} on={(n) => up({ before: { name: r.before?.name ?? '', secs: n } })} label="Segundos antes" /><span className="tiny muted">seg</span>
              </div>
            </div>
            <div className="field">
              <span className="label">Ejercicios</span>
              {(r.items ?? []).map((it, i, xs) => (
                <div key={i} className="ed-row">
                  <input className="input grow" placeholder={`Ejercicio ${i + 1}`} value={it.name} onChange={(e) => up({ items: xs.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                  <NumIn v={it.secs} on={(n) => up({ items: xs.map((x, k) => (k === i ? { ...x, secs: n } : x)) })} label="Segundos" /><span className="tiny muted">seg</span>
                  <ListTools i={i} n={xs.length} move={(a, d) => up({ items: moved(xs, a, d) })} del={(a) => up({ items: xs.filter((_, k) => k !== a) })} />
                </div>
              ))}
              <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => up({ items: [...(r.items ?? []), { name: '', secs: r.items?.[r.items.length - 1]?.secs ?? 60 }] })}>+ Ejercicio</button>
            </div>
            <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
              <label className="field"><span className="label">Rondas</span><NumIn v={r.rounds ?? 1} min={1} on={(n) => up({ rounds: n })} label="Rondas" /></label>
              <label className="field"><span className="label">Descanso entre rondas (seg)</span><NumIn v={r.roundRest ?? 0} on={(n) => up({ roundRest: n })} label="Descanso entre rondas" /></label>
            </div>
          </>
        )}

        {r.kind === 'series' && (
          <>
            <label className="field"><span className="label">Descanso entre series (seg)</span><NumIn v={r.rest ?? 90} on={(n) => up({ rest: n })} label="Descanso" /></label>
            <div className="field">
              <span className="label">Ejercicios · series × repeticiones</span>
              {(r.exercises ?? []).map((it, i, xs) => (
                <div key={i} className="ed-block">
                  <div className="ed-row">
                    <input className="input grow" placeholder={`Ejercicio ${i + 1}`} value={it.name} onChange={(e) => up({ exercises: xs.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                    <ListTools i={i} n={xs.length} move={(a, d) => up({ exercises: moved(xs, a, d) })} del={(a) => up({ exercises: xs.filter((_, k) => k !== a) })} />
                  </div>
                  <div className="ed-row">
                    <NumIn v={it.sets} min={1} w={52} on={(n) => up({ exercises: xs.map((x, k) => (k === i ? { ...x, sets: n } : x)) })} label="Series" /><span className="tiny muted">×</span>
                    <input className="input" style={{ width: 120 }} placeholder="10" value={it.reps} onChange={(e) => up({ exercises: xs.map((x, k) => (k === i ? { ...x, reps: e.target.value } : x)) })} aria-label="Repeticiones" />
                    <input className="input grow" placeholder="Nota (opcional)" value={it.detail ?? ''} onChange={(e) => up({ exercises: xs.map((x, k) => (k === i ? { ...x, detail: e.target.value } : x)) })} />
                  </div>
                </div>
              ))}
              <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => up({ exercises: [...(r.exercises ?? []), { name: '', sets: r.exercises?.[0]?.sets ?? 3, reps: '10' }] })}>+ Ejercicio</button>
            </div>
          </>
        )}

        {r.kind === 'piramide' && (
          <>
            <label className="field"><span className="label">Niveles (repeticiones)</span><input className="input" value={levelsText} onChange={(e) => setLevelsText(e.target.value)} placeholder="2, 4, 6, 8, 10, 8, 6, 4, 2" /></label>
            <label className="field"><span className="label">Descanso entre niveles (seg · 0 = pasás vos)</span><NumIn v={r.levelRest ?? 0} on={(n) => up({ levelRest: n })} label="Descanso entre niveles" /></label>
            <div className="field">
              <span className="label">Combos</span>
              {(r.combos ?? []).map((it, i, xs) => (
                <div key={i} className="ed-block">
                  <div className="ed-row">
                    <input className="input grow" placeholder={`Combo ${i + 1} (ej.: Jab → Cross → Hook)`} value={it.name} onChange={(e) => up({ combos: xs.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                    <ListTools i={i} n={xs.length} move={(a, d) => up({ combos: moved(xs, a, d) })} del={(a) => up({ combos: xs.filter((_, k) => k !== a) })} />
                  </div>
                  <div className="ed-row">
                    <input className="input" style={{ width: 100 }} placeholder="Tipo" value={it.tag ?? ''} onChange={(e) => up({ combos: xs.map((x, k) => (k === i ? { ...x, tag: e.target.value } : x)) })} aria-label="Tipo" />
                    <input className="input grow" placeholder="Nota (opcional)" value={it.detail ?? ''} onChange={(e) => up({ combos: xs.map((x, k) => (k === i ? { ...x, detail: e.target.value } : x)) })} />
                  </div>
                </div>
              ))}
              <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => up({ combos: [...(r.combos ?? []), { name: '' }] })}>+ Combo</button>
            </div>
          </>
        )}

        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={save}>Guardar</button>
          <button className="btn" onClick={onClose}>Cancelar</button>
          {!isNew && <button className="btn ghost" style={{ marginLeft: 'auto', color: 'var(--bad)' }} onClick={async () => { if (await askConfirm(`¿Borrar “${initial.name}”?`, { danger: true, ok: 'Borrar', body: 'El historial de esta rutina se conserva.' })) { deleteRoutine(initial.id); onClose(); } }}>Borrar rutina</button>}
        </div>
      </div>
    </Modal>
  );
}

/** Para el detalle del hábito: los últimos entrenamientos de ese hábito. */
export function HabitTrainings({ habitId }: { habitId: string }) {
  const data = useStore();
  const ss = sessionsOf(data).filter((s) => s.habitId === habitId).slice(-8).reverse();
  const has = routinesOf(data).some((r) => r.habitId === habitId);
  if (!ss.length && !has) return null;
  return (
    <div className="card">
      <div className="card-head">
        <div><h3 className="h3">Entrenamientos</h3><span className="sub">Lo que hiciste con el entrenador</span></div>
        <button className="btn sm primary" onClick={() => navigate(`entrenar/${habitId}`)}>▶ Entrenar</button>
      </div>
      {ss.length ? (
        <div className="col" style={{ gap: 6 }}>
          {ss.map((s) => <div key={s.id} className="row between small"><span>{s.emoji} {s.name} <span className="muted">· {s.date === todayKey() ? 'hoy' : shortDate(s.date)}</span></span><span className="muted">{fmtMin(s.secs)}</span></div>)}
        </div>
      ) : <p className="small muted" style={{ margin: 0 }}>Todavía no hay sesiones registradas.</p>}
    </div>
  );
}
