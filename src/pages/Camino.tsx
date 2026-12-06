import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { buildGuide, type Guide, type GuideMsg } from '../lib/guide';
import { ORDERS, type Order } from '../lib/order';
import { todayKey, weekStartOf, shortDate, addDays } from '../lib/date';
import { activeHabits } from '../lib/stats';
import { isRestDay } from '../lib/rest';
import { Empty, Seg, toast } from '../components/ui';
import { navigate } from '../router';
import { LifeMap } from './LifeMap';
import { Coach } from './Coach';
import { Analytics } from './Analytics';

type Tab = 'guia' | 'mapa' | 'analisis' | 'numeros';
const TABS: { v: Tab; l: string }[] = [{ v: 'guia', l: 'Guía' }, { v: 'mapa', l: 'Mapa' }, { v: 'analisis', l: 'Análisis' }, { v: 'numeros', l: 'Números' }];

const pct = (v?: number) => (v === undefined ? '–' : `${Math.round(v * 100)}%`);
const tone = (v?: number) => (v === undefined ? 'var(--line-2)' : v >= 0.75 ? 'var(--good)' : v >= 0.5 ? 'var(--warn)' : 'var(--bad)');

/** Camino: hacia dónde vas. La guía, el mapa y los análisis en un solo lugar. */
export function Camino({ tab: initial }: { tab?: string }) {
  const [tab, setTabState] = useState<Tab>(TABS.some((t) => t.v === initial) ? (initial as Tab) : 'guia');
  const setTab = (t: Tab) => { setTabState(t); history.replaceState(null, '', `#camino-${t}`); };
  return (
    <div className="camino">
      <div className="page-head">
        <div><div className="eyebrow">Hacia dónde vas</div><h1 className="title">Tu <em>camino</em></h1></div>
        <Seg value={tab} onChange={setTab} options={TABS} />
      </div>
      {tab === 'guia' && <GuideView />}
      {tab === 'mapa' && <div className="embedded"><LifeMap /></div>}
      {tab === 'analisis' && <div className="embedded"><Coach /></div>}
      {tab === 'numeros' && <div className="embedded"><Analytics /></div>}
    </div>
  );
}

export function Word({ text, refText, small }: { text: string; refText: string; small?: boolean }) {
  return <blockquote className={`word ${small ? 'small' : ''}`}><span>“{text}”</span><cite>{refText}</cite></blockquote>;
}

function Msg({ m }: { m: GuideMsg }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`guide-msg ${m.tone}`}>
      <div className="gm-ico" aria-hidden="true">{m.icon}</div>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="gm-title">{m.title}</div>
        <div className="small">{m.text}</div>
        {m.evidence && <div className="small gm-evidence">{m.evidence}</div>}
        {m.step && <div className="gm-step">→ {m.step}</div>}
        <button className="linkbtn tiny" onClick={() => setOpen((v) => !v)}>{open ? 'Ocultar la palabra' : 'Una palabra para esto'}</button>
        {open && <Word text={m.verse.text} refText={m.verse.ref} small />}
      </div>
    </div>
  );
}

function OrderBars({ g, week }: { g: Guide; week?: boolean }) {
  const r = week ? g.ordersWeek : g.orders;
  return (
    <div className="col" style={{ gap: 10 }}>
      {ORDERS.map((o) => {
        const x = r[o.key as Order];
        if (!x.habits) return null;
        return (
          <div key={o.key} className={`order-bar ${o.key}`}>
            <div className="row between small"><span><span className="ob-ico">{o.icon}</span> {o.short}</span><b style={{ color: tone(x.rate) }}>{pct(x.rate)}</b></div>
            <div className="imp-bar"><span style={{ width: `${Math.round((x.rate ?? 0) * 100)}%`, background: o.key === 'dios' ? 'var(--gold)' : tone(x.rate) }} /></div>
          </div>
        );
      })}
    </div>
  );
}

function WeeklyExam() {
  const data = useStore();
  const setReview = useStore((s) => s.setReview);
  const today = todayKey();
  const week = weekStartOf(today, data.settings.weekStart);
  const prev = data.reviews[week];
  const [wins, setWins] = useState(prev?.wins ?? '');
  const [lessons, setLessons] = useState(prev?.lessons ?? '');
  const [focus, setFocus] = useState(prev?.focus ?? '');
  const save = () => { setReview({ week, wins, lessons, focus, rating: prev?.rating ?? 0 }); toast('Examen de la semana guardado', '✓'); };
  return (
    <div className="card weekly-exam">
      <div className="card-head"><div><h3 className="h3">Examen de la semana</h3><span className="sub">Semana del {shortDate(week)} · tres preguntas, una decisión</span></div></div>
      <div className="col" style={{ gap: 10 }}>
        <label className="field"><span className="label">¿Qué ordenó tu vida esta semana?</span><input className="input" value={wins} maxLength={200} onChange={(e) => setWins(e.target.value)} placeholder="Ej.: orar antes del celular" /></label>
        <label className="field"><span className="label">¿Qué la desordenó?</span><input className="input" value={lessons} maxLength={200} onChange={(e) => setLessons(e.target.value)} placeholder="Ej.: acostarme tarde el jueves" /></label>
        <label className="field"><span className="label">Una sola decisión para la semana que viene</span><input className="input" value={focus} maxLength={160} onChange={(e) => setFocus(e.target.value)} placeholder="Ej.: celular fuera del cuarto" /></label>
        <button className="btn primary" style={{ alignSelf: 'flex-start' }} onClick={save}>Guardar</button>
      </div>
    </div>
  );
}

function GuideView() {
  const data = useStore();
  const today = todayKey();
  const g = useMemo(() => buildGuide(data, today), [data, today]);
  if (!activeHabits(data).length) {
    return <div className="card"><Empty emoji="🧭" title="El camino empieza con tus hábitos"><p>Creá tus hábitos (empezando por tu tiempo con Dios) y la guía te va a ir mostrando cómo vas y hacia dónde ir.</p><button className="btn primary" onClick={() => navigate('habits')}>Ir a hábitos</button></Empty></div>;
  }
  const lastWeek = data.reviews[weekStartOf(addDays(today, -7), data.settings.weekStart)];
  const showWeekly = isRestDay(today) || new Date().getDay() === 0 || !!data.reviews[weekStartOf(today, data.settings.weekStart)];
  return (
    <div className="col" style={{ gap: 16 }}>
      <section className="hero camino-hero">
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="small" style={{ opacity: .75 }}>Hacia dónde vas</div>
          <div className="serif camino-goal">Un hombre disciplinado, con el orden de Dios en su vida.</div>
          <div className="stations" role="img" aria-label={`Etapa ${g.stage.n} de 4: ${g.stage.name}`}>
            {['Empezando', 'Formándote', 'Afirmándote', 'Fiel en lo poco'].map((n, i) => (
              <div key={n} className={`station ${i + 1 < g.stage.n ? 'past' : i + 1 === g.stage.n ? 'now' : ''}`}><span className="dot" /><span className="tiny">{n}</span></div>
            ))}
          </div>
          <div className="small" style={{ marginTop: 10 }}><b>{g.stage.name}.</b> {g.stage.text}</div>
          {g.learning && <div className="tiny" style={{ opacity: .7, marginTop: 6 }}>Llevás {g.days} {g.days === 1 ? 'día' : 'días'} con datos: con una semana la guía ya te conoce, y con un mes, bien.</div>}
        </div>
      </section>

      <div className="pillars">
        {g.pillars.map((p) => (
          <div key={p.key} className="pillar card">
            <div className="tiny muted">{p.label}</div>
            <div className="pillar-v">{p.display}</div>
            <div className="imp-bar"><span style={{ width: `${Math.round((p.value ?? 0) * 100)}%`, background: p.key === 'primero' ? 'var(--gold)' : tone(p.value) }} /></div>
            <div className="tiny muted">{p.target}</div>
          </div>
        ))}
      </div>

      {g.step?.step && (
        <section className="card week-step">
          <div className="eyebrow">Tu paso de esta semana</div>
          <div className="ws-text">{g.step.step}</div>
          <div className="tiny muted">Porque: {g.step.title.toLowerCase()}.</div>
          <Word text={g.step.verse.text} refText={g.step.verse.ref} small />
        </section>
      )}
      {lastWeek?.focus && <div className="card soft small">Tu decisión de la semana pasada: <b>{lastWeek.focus}</b></div>}

      <div className="grid g2">
        <section className="card">
          <div className="card-head"><div><h3 className="h3">Lo que veo</h3><span className="sub">En tus últimas semanas, con tus datos</span></div></div>
          <div className="col" style={{ gap: 10 }}>
            {g.messages.length ? g.messages.slice(0, 6).map((m) => <Msg key={m.id} m={m} />) : <p className="small muted" style={{ margin: 0 }}>Todavía no hay suficiente para leer. Seguí cargando tus días.</p>}
          </div>
        </section>
        <div className="col" style={{ gap: 16, minWidth: 0 }}>
          <section className="card">
            <div className="card-head"><div><h3 className="h3">Tu orden</h3><span className="sub">Últimas dos semanas</span></div></div>
            <OrderBars g={g} />
          </section>
          <section className="card">
            <div className="card-head"><div><h3 className="h3">Esta semana</h3><span className="sub">Hasta hoy</span></div></div>
            <OrderBars g={g} week />
          </section>
          {showWeekly && <WeeklyExam />}
        </div>
      </div>
      <p className="tiny muted">
        Cómo se calcula: <b>Dios primero</b> = la oración fue lo primero que tildaste ese día (si lo cargás más tarde, ese día no cuenta). <b>Día fiel</b> = hiciste lo de Dios y tus no negociables.
        <b> Volver</b> = cuántos días tardás en tener un día fiel después de caer. <b>Orden</b> = cumplimiento de tu casa, tu cuerpo y tu trabajo. La guía compara tus últimas 4 semanas con las anteriores.
      </p>
    </div>
  );
}
