import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { buildGuide, type Guide, type GuideMsg } from '../lib/guide';
import { ORDERS, type Order } from '../lib/order';
import { todayKey, weekStartOf, shortDate, addDays } from '../lib/date';
import { activeHabits } from '../lib/stats';
import { isRestDay } from '../lib/rest';
import { Empty, Seg, toast } from '../components/ui';
import { LEMA, DOMINIO, type Principle } from '../lib/principles';
import { CODE_DAYS, CODE_MAX, codeDay, codeStatus, suggestCode } from '../lib/code';
import { navigate } from '../router';
import { LifeMap } from './LifeMap';
import { Roles } from './Roles';
import { Coach } from './Coach';
import { Analytics } from './Analytics';

type Tab = 'guia' | 'roles' | 'mapa' | 'analisis' | 'numeros';
const TABS: { v: Tab; l: string }[] = [{ v: 'guia', l: 'Guía' }, { v: 'roles', l: 'Roles' }, { v: 'mapa', l: 'Mapa' }, { v: 'analisis', l: 'Análisis' }, { v: 'numeros', l: 'Números' }];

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
      {tab === 'roles' && <div className="embedded"><Roles /></div>}
      {tab === 'mapa' && <div className="embedded"><LifeMap /></div>}
      {tab === 'analisis' && <div className="embedded"><Coach /></div>}
      {tab === 'numeros' && <div className="embedded"><Analytics /></div>}
    </div>
  );
}

/** Una palabra (versículo), con ☆ para guardarla. */
export function Word({ text, refText, small }: { text: string; refText: string; small?: boolean }) {
  return <blockquote className={`word ${small ? 'small' : ''}`}><span>“{text}”</span><cite>{refText} <SaveStar text={text} refText={refText} /></cite></blockquote>;
}

function SaveStar({ text, refText }: { text: string; refText: string }) {
  const saved = useStore((s) => s.settings.saved);
  const setSettings = useStore((s) => s.setSettings);
  const on = !!saved?.some((x) => x.text === text);
  const toggle = () => {
    const cur = saved ?? [];
    setSettings({ saved: on ? cur.filter((x) => x.text !== text) : [...cur, { text, ref: refText }].slice(-30) });
    if (!on) toast('Guardada en tus frases', '★');
  };
  return <button className={`save-star ${on ? 'on' : ''}`} onClick={toggle} aria-label={on ? 'Quitar de tus frases' : 'Guardar esta frase'} title={on ? 'Quitar de tus frases' : 'Guardar esta frase'}>{on ? '★' : '☆'}</button>;
}

/** Un principio de gobierno personal. */
export function PrincipleLine({ p, small }: { p: Principle; small?: boolean }) {
  return <div className={`principle-line ${small ? 'small-p' : ''}`}><span>{p.text}</span> <SaveStar text={p.text} refText={p.verse.ref} /></div>;
}

function Msg({ m }: { m: GuideMsg }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`guide-msg ${m.tone}`}>
      <div className="gm-ico" aria-hidden="true">{m.icon}</div>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="gm-title">{m.title}</div>
        {m.principle && <div className="gm-principle">{m.principle.text}</div>}
        <div className="small">{m.text}</div>
        {m.evidence && <div className="small gm-evidence">{m.evidence}</div>}
        {m.step && <div className="gm-step">→ {m.step}</div>}
        <button className="linkbtn tiny" onClick={() => setOpen((v) => !v)}>{open ? 'Ocultar la palabra' : 'La Palabra para esto'}</button>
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
          <div className="camino-lema">{LEMA.text}</div>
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

      <section className="card week-step">
        <div className="eyebrow">Tu principio de esta semana</div>
        <PrincipleLine p={g.principle} />
        {g.step?.step && <>
          <div className="eyebrow" style={{ marginTop: 6 }}>Tu paso</div>
          <div className="ws-text">{g.step.step}</div>
          <div className="tiny muted">Porque: {g.step.title.toLowerCase()}.</div>
        </>}
        <Word text={g.principle.verse.text} refText={g.principle.verse.ref} small />
      </section>

      <CodeSection />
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
      <SavedPhrases />
      <p className="tiny muted">
        Cómo se calcula: <b>Dios primero</b> = la oración fue lo primero que tildaste ese día (si lo cargás más tarde, ese día no cuenta). <b>Día fiel</b> = tu código completo (sin código: lo de Dios y tus no negociables).
        <b> Volver</b> = cuántos días tardás en tener un día fiel después de caer. <b>Gobierno personal</b> = de lo que tocaba, lo que hiciste a su hora (dentro de su horario, o a la mañana/tarde si es de la mañana/tarde), sin saltearlo. <b>Noches largas</b> = algo cargado después de las 00:00.
        La guía compara tus últimas 4 semanas con las anteriores.
      </p>
    </div>
  );
}

function SavedPhrases() {
  const saved = useStore((s) => s.settings.saved) ?? [];
  if (!saved.length) return null;
  return (
    <section className="card">
      <div className="card-head"><div><h3 className="h3">Tus frases</h3><span className="sub">Las que guardaste con ☆ · vuelven en Hoy</span></div></div>
      <div className="col" style={{ gap: 10 }}>{[...saved].reverse().map((x) => <Word key={x.text} text={x.text} refText={x.ref} small />)}</div>
    </section>
  );
}

/** Mi código: armarlo (con tus hábitos) y verlo durante los 30 días. */
export function CodeSection() {
  const data = useStore();
  const setSettings = useStore((s) => s.setSettings);
  const addHabit = useStore((s) => s.addHabit);
  const today = todayKey();
  const st = useMemo(() => codeStatus(data, today), [data, today]);
  const sugg = useMemo(() => suggestCode(data), [data]);
  const [pick, setPick] = useState<string[]>(() => sugg.map((x) => x.key));
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (location.hash.endsWith('codigo')) setTimeout(() => ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); }, []);
  const names = (ids: string[]) => ids.map((id) => data.habits.find((h) => h.id === id)?.name).filter(Boolean).join(', ');

  if (st && !editing) {
    const d = codeDay(data, today, st.code);
    const done = st.dayN > st.code.days;
    return (
      <section className="card code-card" ref={ref}>
        <div className="card-head">
          <div><h3 className="h3">Mi código</h3><span className="sub">{done ? `${st.code.days} días cumplidos` : `Día ${st.dayN} de ${st.code.days}`} · completo {st.kept} de {st.counted} días{st.run >= 2 ? ` · ${st.run} seguidos` : ''}</span></div>
        </div>
        <ol className="code-list">
          {d?.items.map((it) => <li key={it.item.key} className={!it.scheduled ? 'off' : it.done ? 'ok' : ''}><span className="cl-mark" aria-hidden="true">{!it.scheduled ? '–' : it.done ? '✓' : '○'}</span><span>{it.item.title}</span></li>)}
        </ol>
        <Word text={DOMINIO.text} refText={DOMINIO.ref} small />
        {st.locked
          ? <p className="tiny muted" style={{ margin: '8px 0 0' }}>No se cambia hasta el {shortDate(st.unlockOn)}: lo decidiste una vez, no se vota de nuevo cada día.</p>
          : <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <button className="btn primary sm" onClick={() => { setSettings({ code: { ...st.code, from: today, days: CODE_DAYS } }); toast('30 días más', '✓'); }}>Renovar 30 días</button>
              <button className="btn sm" onClick={() => setEditing(true)}>Revisar el código</button>
            </div>}
      </section>
    );
  }

  const start = () => {
    const items = sugg.filter((x) => pick.includes(x.key)).slice(0, CODE_MAX).map((x) => ({ key: x.key, title: x.title, short: x.short, habitIds: x.create ? [addHabit(x.create)] : x.habitIds }));
    if (!items.length) return;
    setSettings({ code: { items, from: today, days: CODE_DAYS } });
    setEditing(false);
    toast('Tu código empieza hoy. 30 días', '✓');
  };
  return (
    <section className="card code-card" ref={ref}>
      <div className="card-head"><div><h3 className="h3">Tu código de disciplina</h3><span className="sub">Hasta {CODE_MAX} compromisos, por {CODE_DAYS} días. Definen tu día fiel.</span></div></div>
      <p className="small muted" style={{ marginTop: 0 }}>No son 30 hábitos: es una estructura básica. Lo que ya tenés cuenta; lo que falta, lo creo yo.</p>
      <div className="col" style={{ gap: 8 }}>
        {sugg.map((x) => {
          const on = pick.includes(x.key);
          return (
            <button key={x.key} className={`rit-option ${on ? 'on' : ''}`} onClick={() => setPick((p) => (on ? p.filter((k) => k !== x.key) : [...p, x.key]))}>
              <span className="rit-radio code-check" aria-hidden="true" />
              <span className="grow"><b className="small">{x.title}</b><span className="tiny muted">{x.create ? `Se crea: ${x.create.emoji} ${x.create.name}` : `Con: ${names(x.habitIds)}`}</span></span>
            </button>
          );
        })}
      </div>
      <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn primary" disabled={!pick.length} onClick={start}>Empezar mi código · {CODE_DAYS} días</button>
        {editing && <button className="btn" onClick={() => setEditing(false)}>Cancelar</button>}
      </div>
    </section>
  );
}
