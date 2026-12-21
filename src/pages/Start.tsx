import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { buildDayPlan, greetingFor, type PlanItem } from '../lib/engine';
import { prettyDate, todayKey } from '../lib/date';
import { HabitRow } from '../components/HabitRow';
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
import { PauseBanner } from './Pausa';
import { MonthReadyCard } from './Mes';
import { monthReady } from '../lib/monthly';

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
  const hasAvoid = activeHabits(data).some((h) => h.kind === 'avoid');
  const saved = data.settings.saved ?? [];
  const readyYm = useMemo(() => monthReady(data, today), [data.settings.monthSeen, data.logs, today]); // eslint-disable-line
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
        {hasAvoid && <button className="btn ghost icon tempt-ico" onClick={() => navigate('tentacion')} title="¿En tentación? Pará antes de decidir" aria-label="¿En tentación? Pará antes de decidir">🛡</button>}
        <button className="btn ghost sm" onClick={() => navigate('today')} title="Cargar otro día">Otro día ›</button>
      </div>

      <PauseBanner />
      {readyYm && <MonthReadyCard ym={readyYm} />}

      {/* la guía: lo que corresponde ahora + una palabra; a la mañana y a la noche, el ritual */}
      <section className={`hoy-hero ${guide.today.tone}`}>
        <div className="hh-kicker">{guide.today.title}</div>
        <div className="hh-text">{guide.today.text}</div>
        {guide.today.principle && <PrincipleLine p={guide.today.principle} small />}
        <Word text={word.text} refText={word.ref} />
        {lastNight && !ritual?.morning && <div className="small hh-note">Anoche te anotaste: <b>{lastNight}</b></div>}
        {due && (
          <button className={`hh-ritual ${due}`} onClick={() => navigate(due === 'evening' ? 'examen' : 'ritual/morning')}>
            <span aria-hidden="true">{due === 'morning' ? '☀' : '☾'}</span>
            <span className="grow" style={{ minWidth: 0 }}><b>{due === 'morning' ? 'Empezá el día con Dios' : 'Cerrá el día'}</b> <span className="hh-rsub">{due === 'morning' ? '· 1 min' : '· 2 min'}</span></span>
            <span aria-hidden="true">›</span>
          </button>
        )}
        <div className="hh-foot">
          <span>{plan.progress.done} de {plan.progress.total} hechos</span>
          <span className="hh-bar"><span style={{ width: `${Math.round(pct * 100)}%` }} /></span>
        </div>
      </section>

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

      <section className="col hoy-list" style={{ gap: 14, minWidth: 0 }}>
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
          {adapt && <AdaptCard s={adapt} />}
      </section>
    </div>
  );
}
