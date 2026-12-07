import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { buildDayPlan, greetingFor, type PlanItem } from '../lib/engine';
import { prettyDate, todayKey } from '../lib/date';
import { HabitRow } from '../components/HabitRow';
import { MoodLogger } from '../components/MoodLogger';
import { Empty } from '../components/ui';
import { navigate } from '../router';
import { adaptSuggestions } from '../lib/adapt';
import { AdaptCard } from '../components/AdaptCard';
import { ExtrasSection } from '../components/Extras';
import { noteForToday, ritualDue } from '../lib/rituals';
import { ORDERS, orderOf, type Order } from '../lib/order';
import { godDay, godHabitsOf } from '../lib/faith';
import { buildGuide } from '../lib/guide';
import { isRestDay } from '../lib/rest';
import { activeHabits } from '../lib/stats';
import { PrincipleLine, Word } from './Camino';
import { codeDay, codeStatus, shortOf } from '../lib/code';

function Reasons({ item }: { item: PlanItem }) {
  const rs = item.reasons.filter((r) => r.icon !== '🔒');
  if (!rs.length && !item.minimal) return null;
  return (
    <div className="plan-reasons">
      {rs.slice(0, 2).map((r, i) => <span key={i} className={`reason ${r.tone}`}>{r.icon} {r.text}</span>)}
      {item.minimal && <span className="reason info">🪶 Versión mínima vale</span>}
    </div>
  );
}

/* Hoy: el día ordenado. Primero Dios, después tu casa, tu cuerpo, tu trabajo y lo demás.
   Arriba, la guía te dice lo que corresponde ahora y una palabra para el momento. */
export function Start() {
  const data = useStore();
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    const i = setInterval(() => setMinute((x) => x + 1), 60000);
    return () => clearInterval(i);
  }, []);
  const today = todayKey();
  const plan = useMemo(() => buildDayPlan(data, today), [data, today, minute]); // eslint-disable-line
  const guide = useMemo(() => buildGuide(data, today), [data, today, minute]); // eslint-disable-line
  const name = data.settings.name;
  const adapt = useMemo(() => adaptSuggestions(data, today)[0], [data, today]);
  const due = ritualDue(data);
  const ritual = data.rituals?.[today];
  const lastNight = noteForToday(data, today);
  const rest = isRestDay(today);
  const gods = godHabitsOf(data);
  const g = godDay(data, today, gods);
  const code = codeStatus(data, today);
  const cday = code ? codeDay(data, today, code.code) : undefined;
  const hasAvoid = activeHabits(data).some((h) => h.kind === 'avoid');
  const saved = data.settings.saved ?? [];
  // en un día tranquilo, vuelve una de tus frases guardadas
  const quiet = !guide.today.principle && guide.today.tone !== 'warn' && guide.today.tone !== 'bad' && saved.length > 0;
  const word = quiet ? saved[[...today].reduce((a, c) => a + c.charCodeAt(0), 0) % saved.length] : { text: guide.today.verse.text, ref: guide.today.verse.ref };

  if (!activeHabits(data).length) {
    return (
      <div>
        <div className="page-head"><div><div className="eyebrow">{prettyDate(today)}</div><h1 className="title">{greetingFor()}{name ? <>, <em>{name}</em></> : ''}.</h1></div></div>
        <div className="card"><Empty emoji="✝" title="Empezá por lo primero"><p>Creá tu primer hábito: tu tiempo con Dios. Después, lo de tu casa, tu cuerpo y tu trabajo. La app ordena tu día en ese orden.</p><button className="btn primary" onClick={() => navigate('habits')}>Crear hábitos</button></Empty></div>
      </div>
    );
  }

  const byOrder = (o: Order) => plan.items.filter((i) => orderOf(i.habit) === o).sort((a, b) => Number(a.done) - Number(b.done));
  const godItems = byOrder('dios');
  const godDone = godItems.length > 0 && godItems.every((i) => i.done);
  const pct = plan.progress.total ? plan.progress.done / plan.progress.total : 0;

  return (
    <div className="start hoy">
      <div className="today-head">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="eyebrow">{prettyDate(today)}{rest ? ' · día de reposo' : ''}</div>
          <h1 className="title today-title">{greetingFor()}{name ? <>, <em>{name}</em></> : ''}.</h1>
        </div>
        <button className="btn ghost sm" onClick={() => navigate('today')} title="Cargar otro día">Otro día ›</button>
      </div>

      {/* la guía: lo que corresponde ahora + una palabra */}
      <section className={`hoy-hero ${guide.today.tone}`}>
        <div className="hh-kicker">{guide.today.title}</div>
        <div className="hh-text">{guide.today.text}</div>
        {guide.today.principle && <PrincipleLine p={guide.today.principle} small />}
        <Word text={word.text} refText={word.ref} />
        <div className="hh-foot">
          <span>{plan.progress.done} de {plan.progress.total} hechos</span>
          <span className="hh-bar"><span style={{ width: `${Math.round(pct * 100)}%` }} /></span>
          <button className="linkbtn" onClick={() => navigate('camino')}>Tu camino ›</button>
        </div>
      </section>

      {due && (
        <button className={`ritual-cta ${due}`} onClick={() => navigate(due === 'evening' ? 'examen' : 'ritual/morning')}>
          <span className="rc-ico" aria-hidden="true">{due === 'morning' ? '☀' : '☾'}</span>
          <span className="grow" style={{ minWidth: 0 }}>
            <b>{due === 'morning' ? 'Empezá el día con Dios' : 'Tu examen de la noche'}</b>
            <span className="small">{due === 'morning' ? 'Cómo amaneciste, lo primero y tu foco · 1 min' : 'Gracias, dónde estuvo Dios, lo que falló y mañana · 2 min'}</span>
          </span>
          <span className="rc-go">Empezar ›</span>
        </button>
      )}

      {lastNight && !ritual?.morning && <div className="card soft small">📝 Anoche te anotaste: <b>{lastNight}</b></div>}

      {/* primero, Dios */}
      <section className={`dios-block ${godDone ? 'done' : ''}`}>
        <div className="db-head">
          <div>
            <div className="db-kicker">Primero</div>
            <h2 className="db-title">Dios</h2>
          </div>
          <div className="db-state">
            {!gods.length ? null : g.first ? '✓ Fue lo primero hoy' : godDone ? '✓ Hecho' : g.scheduled ? 'Antes que todo lo demás' : ''}
          </div>
        </div>
        {godItems.length ? (
          <div className="habit-list">{godItems.map((it) => <div key={it.habit.id}><HabitRow habit={it.habit} date={today} /></div>)}</div>
        ) : gods.length ? (
          <p className="small" style={{ margin: 0 }}>Hoy no tenés nada de Dios programado. Igual podés empezar el día con Él.</p>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            <p className="small" style={{ margin: 0 }}>Todavía no tenés un hábito de tiempo con Dios. Es el que ordena todo lo demás.</p>
            <button className="btn sm primary" style={{ alignSelf: 'flex-start' }} onClick={() => navigate('habits')}>Crear “Lectura y oración”</button>
          </div>
        )}
        {godDone && !g.first && gods.length > 0 && <p className="tiny db-note">Mañana, que sea lo primero: antes del celular y de todo lo demás.</p>}
      </section>

      {code && cday ? (
        <button className="code-mini" onClick={() => navigate('camino/codigo')}>
          <div className="row between" style={{ gap: 8 }}>
            <span className="cmn-title">Mi código</span>
            <span className="tiny muted">{code.dayN > code.code.days ? `${code.code.days} días cumplidos` : `día ${code.dayN} de ${code.code.days}`} · hoy {cday.done}/{cday.scheduled}</span>
          </div>
          <div className="cmn-items">
            {cday.items.map((it) => <span key={it.item.key} className={`cmn-i ${!it.scheduled ? 'off' : it.done ? 'ok' : ''}`} title={it.item.title}>{!it.scheduled ? '–' : it.done ? '✓' : '○'} {shortOf(it.item)}</span>)}
          </div>
        </button>
      ) : (
        <button className="code-mini empty" onClick={() => navigate('camino/codigo')}>
          <span className="cmn-title">Armá tu código de 30 días</span>
          <span className="small muted">6 compromisos básicos, con tus hábitos. Un toque. ›</span>
        </button>
      )}

      {hasAvoid && (
        <button className="tempt-btn" onClick={() => navigate('tentacion')}>
          <span aria-hidden="true">🛡</span><span className="grow"><b>¿En tentación?</b> <span className="muted">Pará antes de decidir</span></span><span aria-hidden="true">›</span>
        </button>
      )}

      {rest && (
        <div className="rest-banner">
          <b>Día de reposo.</b> Lo de trabajo y entrenamiento descansa hoy. Dios, tu casa y descansar de verdad.
          <button className="linkbtn" onClick={() => navigate('camino')}>Examen de la semana ›</button>
        </div>
      )}

      <div className="start-grid">
        <section className="col" style={{ gap: 14, minWidth: 0 }}>
          {ORDERS.filter((o) => o.key !== 'dios').map((o) => {
            const items = byOrder(o.key);
            if (!items.length) return null;
            const done = items.filter((i) => i.done).length;
            return (
              <div key={o.key} className={`order-sec ${o.key}`}>
                <div className="order-head">
                  <span className="oh-ico" aria-hidden="true">{o.icon}</span>
                  <span className="oh-title">{o.label}</span>
                  <span className="oh-hint">{o.hint}</span>
                  <span className="oh-count">{done}/{items.length}</span>
                </div>
                <div className="habit-list">
                  {items.map((it) => (
                    <div key={it.habit.id}>
                      <HabitRow habit={it.habit} date={today} />
                      {!it.done && <Reasons item={it} />}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          <ExtrasSection date={today} habits={activeHabits(data)} />
        </section>

        <div className="col" style={{ gap: 12, minWidth: 0 }}>
          <button className="card camino-mini" onClick={() => navigate('camino')}>
            <div className="eyebrow">Tu camino</div>
            <div className="cm-stage">{guide.stage.name}</div>
            <div className="cm-pillars">
              {guide.pillars.map((p) => (
                <div key={p.key}><span className="tiny muted">{p.label}</span><b className="small">{p.display}</b></div>
              ))}
            </div>
            {guide.step?.step && <div className="small cm-step">→ {guide.step.step}</div>}
          </button>
          {plan.needsCheckIn && due !== 'morning' && (
            <section className="card checkin">
              <div className="card-head" style={{ marginBottom: 8 }}><h3 className="h3">¿Cómo arrancás hoy?</h3><span className="sub">Así ajusto tu día</span></div>
              <MoodLogger date={today} compact />
            </section>
          )}
          {adapt && <AdaptCard s={adapt} />}
          {ritual?.evening && <div className="card soft small">☾ Examen hecho{ritual.evening.sawGod ? ` · Viste a Dios en: ${ritual.evening.sawGod}` : ritual.evening.win ? ` · ${ritual.evening.win}` : ''}</div>}
        </div>
      </div>
    </div>
  );
}
