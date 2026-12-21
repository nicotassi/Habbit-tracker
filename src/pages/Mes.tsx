import { useEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useStore } from '../lib/store';
import type { AppData } from '../lib/types';
import { todayKey, fromKey, MONTHS_SHORT } from '../lib/date';
import { defaultMonth, monthSummary, monthTitle, monthsWithData, nextYm, prevYm, ymOf, monthName, type HabitMonth, type MonthSummary } from '../lib/monthly';
import { fmtMin } from '../lib/training';
import { navigate } from '../router';

const pc = (x?: number) => (x === undefined ? '—' : `${Math.round(x * 100)}%`);
const dShort = (d: string) => { const x = fromKey(d); return `${x.getDate()} ${MONTHS_SHORT[x.getMonth()]}`; };

/* Resumen del mes: una página para mirar cómo te fue y guardarla como PDF. */
export function Mes({ arg }: { arg?: string }) {
  const data = useStore();
  const today = todayKey();
  const months = monthsWithData(data, today);
  const ym = arg && /^\d{4}-\d{2}$/.test(arg) ? arg : defaultMonth(data, today);
  const s = useMemo(() => monthSummary(data, ym, today), [data, ym, today]);
  const canPrev = months.length > 0 && ym > months[0];
  const canNext = ym < ymOf(today);
  const year = ym.slice(0, 4);
  const yearMonths = months.filter((m) => m.startsWith(year) && m < ymOf(today));

  // abrir el resumen lo marca como visto (deja de aparecer en Hoy)
  useEffect(() => {
    const seen = data.settings.monthSeen;
    if (ym < ymOf(today) && (!seen || seen < ym)) data.setSettings({ monthSeen: ym });
  }, [ym]); // eslint-disable-line

  return (
    <div className="mes">
      <div className="page-head">
        <div><div className="eyebrow">Resumen del mes</div><h1 className="title">{monthTitle(ym).split(' ')[0]} <em>{year}</em></h1></div>
      </div>
      <div className="mes-nav">
        <button className="btn ghost sm" disabled={!canPrev} onClick={() => navigate(`mes/${prevYm(ym)}`)}>‹ {canPrev ? monthName(prevYm(ym)) : ''}</button>
        <span className="grow" />
        <button className="btn ghost sm" disabled={!canNext} onClick={() => navigate(`mes/${nextYm(ym)}`)}>{canNext ? monthName(nextYm(ym)) : ''} ›</button>
      </div>

      <MonthReport s={s} />

      <div className="card col mes-export" style={{ gap: 8 }}>
        <button className="btn primary" disabled={!s.days} onClick={() => printMonths(data, [ym], `Ritmo · ${monthTitle(ym)}`)}>📄 Guardar este mes en PDF</button>
        {yearMonths.length > 1 && <button className="btn" onClick={() => printMonths(data, yearMonths, `Ritmo · Mi año ${year}`)}>📚 PDF de {year} · {yearMonths.length} meses, uno por página</button>}
        <span className="tiny muted">Se abre la ventana de imprimir: elegí “Guardar como PDF”.</span>
      </div>
    </div>
  );
}

function Delta({ now, prev }: { now?: number; prev?: number }) {
  if (now === undefined || prev === undefined) return null;
  const d = Math.round((now - prev) * 100);
  if (Math.abs(d) < 2) return <span className="mr-delta">= que el mes anterior</span>;
  return <span className={`mr-delta ${d > 0 ? 'up' : 'down'}`}>{d > 0 ? '▲' : '▼'} {Math.abs(d)} pts vs el mes anterior</span>;
}

function HabitLine({ x, kind }: { x: HabitMonth; kind: 'up' | 'down' | 'streak' }) {
  return (
    <div className="mr-hl">
      <span aria-hidden="true">{x.habit.emoji}</span>
      <span className="grow" style={{ minWidth: 0 }}>{x.habit.name}</span>
      {kind === 'streak'
        ? <b>{x.best} días seguidos</b>
        : <b className={kind}>{pc(x.prev)} → {pc(x.rate)}</b>}
    </div>
  );
}

/** El resumen en sí (se usa en pantalla y en el PDF). */
export function MonthReport({ s, print }: { s: MonthSummary; print?: boolean }) {
  if (!s.days) {
    return (
      <div className="card mr-empty">
        <p style={{ margin: 0 }}>{s.current ? 'El mes recién empieza. A medida que pasen los días vas a ver acá cómo te va.' : 'No hay registros en este mes.'}</p>
      </div>
    );
  }
  const extras: string[] = [];
  if (s.training.count) extras.push(`🏋 ${s.training.count} ${s.training.count === 1 ? 'entrenamiento' : 'entrenamientos'} · ${fmtMin(s.training.secs)}`);
  if (s.timeSecs >= 600) extras.push(`⏱ ${fmtMin(s.timeSecs)} dedicadas a tus hábitos`);
  if (s.notes.count) extras.push(`📓 ${s.notes.count} ${s.notes.count === 1 ? 'nota' : 'notas'} en tu cuaderno`);
  if (s.urges.ok + s.urges.fell) extras.push(`🛡 Resististe ${s.urges.ok} de ${s.urges.ok + s.urges.fell} tentaciones`);
  if (s.paused) extras.push(`⏸ ${s.paused} ${s.paused === 1 ? 'día' : 'días'} en pausa (no cuentan)`);
  if (s.bestWeekday) extras.push(`📅 Tu mejor día: los ${s.bestWeekday.day} (${pc(s.bestWeekday.rate)})`);

  return (
    <div className={`month-report ${print ? 'print' : ''}`}>
      {print && <div className="mr-brand">Ritmo · {monthTitle(s.ym)}</div>}
      <section className="mr-hero">
        <div className="mr-kicker">{s.current ? `${monthTitle(s.ym)} · en curso` : monthTitle(s.ym)}</div>
        <h2 className="mr-headline">{s.headline}</h2>
        <p className="mr-line">{s.line}</p>
        <div className="mr-big">
          <span className="mr-num">{pc(s.fidelity)}</span>
          <span className="mr-cap">días fieles<br /><Delta now={s.fidelity} prev={s.prevFidelity} /></span>
        </div>
      </section>

      <section className="mr-grid">
        <div className="mr-stat"><span className="sum-k">Dios primero</span><b>{s.god.done} de {s.god.scheduled}</b><span className="tiny muted">{s.god.first ? `${s.god.first} veces antes que todo` : 'días con tu tiempo con Dios'}</span></div>
        <div className="mr-stat"><span className="sum-k">Días fieles</span><b>{s.faithful} de {s.counted}</b><span className="tiny muted">días del mes</span></div>
        <div className="mr-stat"><span className="sum-k">Cumplimiento</span><b>{pc(s.rate)}</b><span className="tiny muted">{s.prevRate !== undefined ? `antes ${pc(s.prevRate)}` : 'de tus hábitos'}</span></div>
        <div className="mr-stat"><span className="sum-k">Días completos</span><b>{s.perfect}</b><span className="tiny muted">todo hecho</span></div>
      </section>

      {(s.grew.length > 0 || s.slipped.length > 0) && (
        <section className="mr-two">
          {s.grew.length > 0 && (
            <div className="card mr-card">
              <div className="mr-title">🌱 Lo que creció</div>
              {s.grew.map((x) => <HabitLine key={x.habit.id} x={x} kind="up" />)}
            </div>
          )}
          {s.slipped.length > 0 && (
            <div className="card mr-card">
              <div className="mr-title">🍂 Lo que aflojó</div>
              {s.slipped.map((x) => <HabitLine key={x.habit.id} x={x} kind="down" />)}
            </div>
          )}
        </section>
      )}

      {s.streaks.length > 0 && (
        <div className="card mr-card">
          <div className="mr-title">🔥 Tus mejores rachas del mes</div>
          {s.streaks.map((x) => <HabitLine key={x.habit.id} x={x} kind="streak" />)}
        </div>
      )}

      <div className="card mr-card">
        <div className="mr-title">📊 Hábito por hábito</div>
        <div className="mr-bars">
          {[...s.habits].sort((a, b) => b.rate - a.rate).map((x) => (
            <div key={x.habit.id} className="mr-bar">
              <span className="mr-bn">{x.habit.emoji} {x.habit.name}</span>
              <span className="mr-track"><span style={{ width: `${Math.round(x.rate * 100)}%`, background: x.habit.color }} /></span>
              <span className="mr-bv">{pc(x.rate)}</span>
            </div>
          ))}
        </div>
      </div>

      {extras.length > 0 && (
        <div className="card mr-card">
          <div className="mr-title">✨ Además</div>
          <ul className="mr-extras">{extras.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      {s.notes.highlights.length > 0 && (
        <div className="card mr-card">
          <div className="mr-title">📓 De tu cuaderno</div>
          {s.notes.highlights.map((n, i) => (
            <blockquote key={i} className="mr-quote">
              <p>{n.text}</p>
              <cite>{dShort(n.date)}{n.habit ? ` · ${n.habit.emoji} ${n.habit.name}` : ''}</cite>
            </blockquote>
          ))}
        </div>
      )}

      <div className="mr-verse">
        <p>“{s.verse.text}”</p>
        <span>{s.verse.ref}</span>
      </div>
    </div>
  );
}

/** Arma una página por mes y abre imprimir → Guardar como PDF. */
function printMonths(data: AppData, months: string[], title: string) {
  document.getElementById('print-root')?.remove();
  const root = document.createElement('div');
  root.id = 'print-root';
  root.className = 'pm';
  document.body.appendChild(root);
  const today = todayKey();
  const r = createRoot(root);
  flushSync(() => r.render(<>{months.map((m) => <section key={m} className="pj-page pm-page"><MonthReport s={monthSummary(data, m, today)} print /></section>)}</>));
  const prevTitle = document.title;
  document.title = title;
  const done = () => { r.unmount(); root.remove(); document.title = prevTitle; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => { window.print(); setTimeout(() => { if (document.getElementById('print-root')) done(); }, 60000); }, 150);
}

/** Aviso en Hoy los primeros días del mes: "Tu resumen de noviembre está listo". */
export function MonthReadyCard({ ym }: { ym: string }) {
  const data = useStore();
  return (
    <div className="month-ready">
      <button className="mr-open" onClick={() => navigate(`mes/${ym}`)}>
        <span className="mr-ico" aria-hidden="true">📅</span>
        <span className="grow" style={{ minWidth: 0 }}><b>Tu resumen de {monthName(ym)} está listo</b><span className="small muted"> · cómo te fue, qué creció y qué aflojó</span></span>
        <span aria-hidden="true">›</span>
      </button>
      <button className="btn ghost icon sm" aria-label="Ocultar" title="Ocultar" onClick={() => data.setSettings({ monthSeen: ym })}>✕</button>
    </div>
  );
}
