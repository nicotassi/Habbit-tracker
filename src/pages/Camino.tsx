import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { buildGuide, type Guide, type GuideMsg } from '../lib/guide';
import { ORDERS, type Order } from '../lib/order';
import { todayKey, shortDate, addDays } from '../lib/date';
import { activeHabits, completionRate } from '../lib/stats';
import { Bar, Empty, Seg, toast } from '../components/ui';
import { LEMA, DOMINIO, type Principle } from '../lib/principles';
import { ideasReport } from '../lib/ideas';
import { FindingList } from '../components/IdeaCard';
import { Calendar } from './Calendar';
import { CODE_DAYS, CODE_MAX, codeDay, codeStatus, suggestCode } from '../lib/code';
import { navigate } from '../router';
import { AnalysisLink } from '../components/AnalysisExport';
import { LifeMap } from './LifeMap';
import { Roles } from './Roles';

type Tab = 'guia' | 'roles' | 'mapa';
const TABS: { v: Tab; l: string }[] = [{ v: 'guia', l: 'Cómo vas' }, { v: 'roles', l: 'Roles' }, { v: 'mapa', l: 'Mapa' }];

const pct = (v?: number) => (v === undefined ? '–' : `${Math.round(v * 100)}%`);
const tone = (v?: number) => (v === undefined ? 'var(--line-2)' : v >= 0.75 ? 'var(--good)' : v >= 0.5 ? 'var(--warn)' : 'var(--bad)');

/** Camino: hacia dónde vas. Cómo vas (guía, análisis, números y calendario), tus roles y el mapa. */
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

/** Sección plegable: se abre si querés ver más (recuerda si la dejaste abierta). */
function Fold({ id, title, sub, right, children }: { id: string; title: string; sub?: string; right?: React.ReactNode; children: React.ReactNode }) {
  const key = `ritmo-fold-${id}`;
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(key) === '1'; } catch { return false; } });
  const toggle = () => setOpen((o) => { try { localStorage.setItem(key, o ? '0' : '1'); } catch { /* sin almacenamiento */ } return !o; });
  return (
    <section className={`card fold ${open ? 'open' : ''}`}>
      <button className="fold-head" onClick={toggle} aria-expanded={open}>
        <span className="grow" style={{ minWidth: 0 }}><b className="fold-title">{title}</b>{sub && <span className="sub">{sub}</span>}</span>
        <span className="fold-chev" aria-hidden="true">›</span>
      </button>
      {open && <div className="fold-body">{right && <div className="fold-right">{right}</div>}{children}</div>}
    </section>
  );
}

/** Tu orden: esta semana o las últimas dos. */
function OrderView({ g }: { g: Guide }) {
  const [span, setSpan] = useState<'semana' | 'dos'>('semana');
  return (
    <div className="col" style={{ gap: 12 }}>
      <Seg value={span} onChange={setSpan} options={[{ v: 'semana', l: 'Esta semana' }, { v: 'dos', l: 'Últimas 2 semanas' }]} />
      <OrderBars g={g} week={span === 'semana'} />
    </div>
  );
}

/** Tus hábitos: cumplimiento de los últimos 30 días y si sube o baja. */
function HabitNumbers() {
  const data = useStore();
  const today = todayKey();
  const ws = data.settings.weekStart;
  const rows = useMemo(() => {
    const from = addDays(today, -29), pFrom = addDays(today, -59), pTo = addDays(today, -30);
    return activeHabits(data).map((h) => {
      const rate = completionRate(h, data.logs, from, today, ws);
      const trend = h.createdAt <= pFrom ? rate - completionRate(h, data.logs, pFrom, pTo, ws) : null;
      return { h, rate, trend };
    }).sort((a, b) => b.rate - a.rate);
  }, [data, today, ws]);
  return (
    <div className="col habit-nums">
      {rows.map(({ h, rate, trend }) => (
        <button key={h.id} className="hn-row" onClick={() => navigate(`habit/${h.id}`)}>
          <span className="hn-name"><span aria-hidden="true">{h.emoji}</span> {h.name}</span>
          <span className="hn-bar"><Bar value={rate} color={h.color} /></span>
          <b className="hn-pct">{Math.round(rate * 100)}%</b>
          <span className={`hn-trend ${trend === null || Math.abs(trend) < 0.05 ? 'muted' : trend > 0 ? 'delta-up' : 'delta-down'}`}>{trend === null || Math.abs(trend) < 0.05 ? '=' : `${trend > 0 ? '▲' : '▼'} ${Math.abs(Math.round(trend * 100))}`}</span>
        </button>
      ))}
    </div>
  );
}

function GuideView() {
  const data = useStore();
  const today = todayKey();
  const g = useMemo(() => buildGuide(data, today), [data, today]);
  const findings = useMemo(() => ideasReport(data).findings, [data]);
  const saved = data.settings.saved ?? [];
  if (!activeHabits(data).length) {
    return <div className="card"><Empty emoji="🧭" title="El camino empieza con tus hábitos"><p>Creá tus hábitos (empezando por tu tiempo con Dios) y la guía te va a ir mostrando cómo vas y hacia dónde ir.</p><button className="btn primary" onClick={() => navigate('habits')}>Ir a hábitos</button></Empty></div>;
  }
  const pillars = g.pillars.filter((p) => p.key !== 'volver');
  const top = g.messages[0];
  return (
    <div className="col" style={{ gap: 14 }}>
      <section className="hero camino-hero">
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="serif camino-goal">Un hombre disciplinado, con el orden de Dios en su vida.</div>
          <div className="camino-lema">{LEMA.text}</div>
          <div className="stations" role="img" aria-label={`Etapa ${g.stage.n} de 4: ${g.stage.name}`}>
            {['Empezando', 'Formándote', 'Afirmándote', 'Fiel en lo poco'].map((n, i) => (
              <div key={n} className={`station ${i + 1 < g.stage.n ? 'past' : i + 1 === g.stage.n ? 'now' : ''}`}><span className="dot" /><span className="tiny">{n}</span></div>
            ))}
          </div>
        </div>
      </section>

      {/* el resumen: cómo vas, tu paso y lo más importante */}
      <section className="card summary">
        <div className="sum-row">
          <span className="sum-k">Cómo vas</span>
          <div><b>{g.stage.name}.</b> {g.stage.text}</div>
          <div className="sum-stats">
            {pillars.map((p) => (
              <div key={p.key} className="sum-stat" title={p.detail}>
                <span className="tiny muted">{p.label}</span>
                <b className="small">{p.display}</b>
                <span className="imp-bar"><span style={{ width: `${Math.round((p.value ?? 0) * 100)}%`, background: p.key === 'primero' ? 'var(--gold)' : tone(p.value) }} /></span>
              </div>
            ))}
          </div>
          {g.learning && <div className="tiny muted">Llevás {g.days} {g.days === 1 ? 'día' : 'días'} con datos: con una semana la guía ya te conoce, y con un mes, bien.</div>}
        </div>
        <div className="sum-row">
          <span className="sum-k">Tu paso esta semana</span>
          <div className="ws-text">{g.step?.step ?? g.principle.text}</div>
          <PrincipleLine p={g.principle} small />
        </div>
        {top && (
          <div className="sum-row">
            <span className="sum-k">Lo más importante que veo</span>
            <div><b>{top.title}.</b> <span className="ink2">{top.text}</span></div>
          </div>
        )}
      </section>

      <button className="mes-link" onClick={() => navigate('mes')}>
        <span aria-hidden="true">📅</span>
        <span className="grow" style={{ minWidth: 0 }}><b>Resumen del mes</b><span className="small muted"> · cómo te fue mes a mes, para guardar en PDF</span></span>
        <span aria-hidden="true">›</span>
      </button>
      <AnalysisLink />

      {g.messages.length > 1 && (
        <Fold id="veo" title="Todo lo que veo" sub={`${g.messages.length} cosas, con tus datos de las últimas semanas`}>
          <div className="col" style={{ gap: 10 }}>{g.messages.slice(0, 6).map((m) => <Msg key={m.id} m={m} />)}</div>
        </Fold>
      )}
      <Fold id="orden" title="Tu orden" sub="Dios, tu casa, tu cuerpo, tu trabajo"><OrderView g={g} /></Fold>
      <Fold id="calendario" title="Calendario" sub="Cada día del mes; tocá uno para verlo"><div className="cal-embed"><Calendar embedded /></div></Fold>
      <Fold id="habitos" title="Tus hábitos" sub="Últimos 30 días · ▲▼ contra los 30 anteriores"><HabitNumbers /></Fold>
      {findings.length > 0 && (
        <Fold id="descubri" title="Lo que descubrí" sub="Tu sueño, tu ánimo y tus hábitos">
          <FindingList items={findings.slice(0, 4)} />
          <p className="tiny muted" style={{ margin: '10px 0 0' }}>Son relaciones en tus datos, no causas seguras.</p>
        </Fold>
      )}
      {saved.length > 0 && (
        <Fold id="frases" title="Tus frases" sub={`${saved.length} guardadas con ☆ · vuelven en Hoy`}>
          <div className="col" style={{ gap: 10 }}>{[...saved].reverse().map((x) => <Word key={x.text} text={x.text} refText={x.ref} small />)}</div>
          <Word text={g.principle.verse.text} refText={g.principle.verse.ref} small />
        </Fold>
      )}
      <Fold id="calculo" title="Cómo se calcula">
        <p className="small" style={{ margin: 0 }}>
          <b>Dios primero</b>: la oración fue lo primero que marcaste ese día. <b>Día fiel</b>: hiciste lo de Dios y tus no negociables.
          <b> A su hora</b>: de lo que tocaba, lo que hiciste dentro de su horario (o a la mañana/tarde si es de la mañana/tarde), sin correrlo ni saltearlo.
          La etapa sale de esos tres y de cuánto tardás en volver después de caer.
        </p>
      </Fold>
    </div>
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
