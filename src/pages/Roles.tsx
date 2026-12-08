import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { activeHabits } from '../lib/stats';
import { shortDate, todayKey } from '../lib/date';
import { peopleStats, rolesCompare, rolesInsights, rolesReport, rolesSentence, type RoleReport } from '../lib/roles';
import { peopleOf } from '../lib/people';
import { RoleSpark, roleTone } from '../components/RolesCard';
import { Empty, Ring } from '../components/ui';
import { navigate } from '../router';

const pct = (v?: number) => (v === undefined ? '–' : `${Math.round(v * 100)}%`);
const TREND = { up: '▲ subiendo', down: '▼ bajando', flat: '= estable', new: '' } as const;

function RoleCard({ r, warn }: { r: RoleReport; warn?: string }) {
  const [open, setOpen] = useState(false);
  const last = r.history.at(-1);
  return (
    <div className="card role-card" style={{ ['--rc' as string]: r.role.color }}>
      <div className="row" style={{ gap: 14 }}>
        <Ring value={r.now.rate ?? 0} size={64} stroke={6} color={r.role.color}>
          <span style={{ fontSize: 24 }}>{r.role.emoji}</span>
        </Ring>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row between" style={{ gap: 8 }}>
            <h3 className="h3" style={{ margin: 0 }}>{r.role.name}</h3>
            <b className="role-pct" style={{ color: roleTone(r.now.rate) }}>{pct(r.now.rate)}</b>
          </div>
          <div className="tiny muted">
            {r.now.habits.length ? `Esta semana · ${r.now.days} de ${r.now.span} ${r.now.span === 1 ? 'día' : 'días'} viviéndolo` : 'Ningún hábito suma a este rol todavía'}
            {last !== undefined && ` · la anterior ${pct(last)}`}
            {TREND[r.trend] && <span className={r.trend === 'up' ? 'delta-up' : r.trend === 'down' ? 'delta-down' : ''}> · {TREND[r.trend]}</span>}
          </div>
        </div>
      </div>
      <div className="row" style={{ gap: 10, marginTop: 12, alignItems: 'flex-end' }}>
        <RoleSpark r={r} />
        <span className="tiny muted">últimas {r.history.length} semanas + esta</span>
      </div>
      {warn && <div className="coach-note warn" style={{ marginTop: 10 }}><span className="cn-ico">⚠️</span><div className="small">{warn}</div></div>}
      {r.now.habits.length > 0 && (
        <>
          <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setOpen((v) => !v)}>{open ? 'Ocultar hábitos' : 'Ver qué suma'}</button>
          {open && (
            <div className="col" style={{ gap: 6, marginTop: 6 }}>
              {[...r.now.habits].sort((a, b) => Number(!!a.early) - Number(!!b.early) || b.rate - a.rate).map((x) => (
                <button key={x.habit.id} className="role-habit" onClick={() => navigate(`habit-${x.habit.id}`)}>
                  <span className="small grow" style={{ minWidth: 0, textAlign: 'left' }}>{x.habit.emoji} {x.habit.name}{x.habit.nonNegotiable && <span className="tiny muted"> ×2</span>}{x.weight < 1 && <span className="tiny muted"> · también suma (½){peopleOf(x.habit)[0] ? `, es sobre todo con ${peopleOf(x.habit)[0].name}` : ''}</span>}</span>
                  <span className="tiny muted">{x.early ? 'todavía no toca' : `${x.done}/${x.expected}`}</span>
                  <b className="small" style={{ color: x.early ? 'var(--ink-3)' : roleTone(x.rate), minWidth: 38, textAlign: 'right' }}>{x.early ? '–' : pct(x.rate)}</b>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function Roles() {
  const data = useStore();
  const today = todayKey();
  const reports = useMemo(() => rolesReport(data, today), [data, today]);
  const insights = useMemo(() => rolesInsights(data, today), [data, today]);
  const people = useMemo(() => peopleStats(data, today), [data, today]);

  const head = (
    <div className="page-head">
      <div><div className="eyebrow">Quién estás siendo · se arma solo con tus hábitos</div><h1 className="title">Mis <em>roles</em></h1></div>
    </div>
  );

  if (!activeHabits(data).length || !reports.length) {
    return <div>{head}<div className="card"><Empty emoji="🎭" title="Todavía no hay roles"><p>Con tus hábitos detecto solo qué roles vivís (espiritual, atleta, padre, profesional…) y cada semana te digo cuánto fuiste cada uno.</p><button className="btn primary" onClick={() => navigate('habits')}>Ir a hábitos</button></Empty></div></div>;
  }

  const compare = rolesCompare(reports, 'now');
  const sentence = rolesSentence(reports, 'now');
  const lastSentence = rolesCompare(reports, 'last');
  const warnOf = (id: string) => insights.find((a) => a.id === `desc-${id}` || a.id === `presencia-${id}`)?.text;
  const sorted = [...reports].sort((a, b) => (b.now.rate ?? -1) - (a.now.rate ?? -1));
  const weakest = [...reports].filter((r) => r.now.rate !== undefined).sort((a, b) => a.now.rate! - b.now.rate!)[0];
  const lift = weakest?.now.habits.find((x) => x.rate < 1 && !x.early);

  return (
    <div>
      {head}
      <div className="hero role-hero" style={{ marginBottom: 16 }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="muted small">Semana del {shortDate(reports[0].now.from)} al {shortDate(reports[0].now.to)}</div>
          <div className="serif coach-headline">{compare || sentence || 'Todavía no hay datos de esta semana'}</div>
          {compare && sentence && <div className="small" style={{ opacity: .85, marginTop: 6 }}>{sentence}</div>}
          {lastSentence && <div className="small" style={{ opacity: .75, marginTop: 6 }}>{lastSentence}</div>}
          {weakest && lift && weakest.now.rate! < 0.75 && (
            <div className="small" style={{ marginTop: 10 }}>🎯 Para levantar tu rol de {weakest.role.name}: {lift.habit.emoji} {lift.habit.name} ({lift.done}/{lift.expected} esta semana).</div>
          )}
        </div>
      </div>
      {insights.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-head"><div><h3 className="h3">Lo que veo en tus roles</h3><span className="sub">El orden, las personas, y lo que se pisa</span></div></div>
          <div className="col" style={{ gap: 8 }}>{insights.map((a) => (
            <div key={a.id} className={`coach-note ${a.tone}`}><span className="cn-ico">{a.icon}</span><div className="small"><b>{a.title}.</b> {a.text}
              {a.habit && a.tone !== 'good' && <> <button className="linkbtn" onClick={() => navigate(`habit-${a.habit!.id}`)}>{a.habit.emoji} {a.habit.name} ›</button></>}</div></div>
          ))}</div>
        </div>
      )}
      {people.length > 0 && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-head"><div><h3 className="h3">Con quién</h3><span className="sub">Días con algo hecho con cada uno</span></div></div>
          <div className="col" style={{ gap: 8 }}>
            {people.map((p) => (
              <div key={p.person.key} className="person-row">
                <span className="small grow" style={{ minWidth: 0 }}><b>{p.person.name}</b> <span className="tiny muted">{p.habits.map((h) => h.name).join(', ')}</span></span>
                <span className="tiny muted pr-n">{p.last7} en 7 días · {p.last28} en 28</span>
                <span className={`tiny pr-since ${p.since !== undefined && p.since >= 7 ? 'late' : ''}`}>{p.since === undefined ? 'todavía no' : p.since === 0 ? 'hoy' : p.since === 1 ? 'ayer' : `hace ${p.since} d`}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="grid g2">
        {sorted.map((r) => <RoleCard key={r.role.id} r={r} warn={warnOf(r.role.id)} />)}
      </div>
      <p className="tiny muted" style={{ marginTop: 16 }}>
        Los roles salen solos de tus hábitos, por su nombre y su categoría (no tenés que configurar nada). Lo que hacés con alguien cuenta primero para tu rol con esa persona:
        “Entrenar Benja” es de Padre y también suma (la mitad) a Atleta. Lo que hacés “con tus hijos” cuenta para cada uno.
        El % de un rol es cuánto cumpliste los hábitos que le suman esta semana (hasta hoy). Los no negociables pesan el doble.
        Los de “X veces por semana” se miden contra lo esperable a esta altura de la semana, y lo que hacés de más en días que no te tocaban también suma.
      </p>
    </div>
  );
}
