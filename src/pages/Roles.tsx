import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { activeHabits } from '../lib/stats';
import { shortDate, todayKey } from '../lib/date';
import { PACE_LABEL, paceOfRole, peopleStats, rolesCompare, rolesInsights, rolesReport, rolesSentence, type HabitPace, type RoleReport } from '../lib/roles';
import { peopleOf } from '../lib/people';
import { RoleSpark } from '../components/RolesCard';
import { Empty, Ring } from '../components/ui';
import { navigate } from '../router';

const pct = (v?: number) => (v === undefined ? '–' : `${Math.round(v * 100)}%`);
const TREND = { up: '▲ subiendo', down: '▼ bajando', flat: '= estable', new: '' } as const;

const PACE_TONE: Record<HabitPace, string> = { hecho: 'var(--good)', 'al-dia': 'var(--good)', hoy: 'var(--ink-2)', pendiente: 'var(--ink-3)', 'no-toca': 'var(--ink-3)', atrasado: 'var(--warn)', 'no-llega': 'var(--bad)' };
const paceTone = (v?: number) => (v === undefined ? 'var(--ink-3)' : v >= 0.85 ? 'var(--good)' : v >= 0.6 ? 'var(--warn)' : 'var(--bad)');

function RoleCard({ r, warn }: { r: RoleReport; warn?: string }) {
  const [open, setOpen] = useState(false);
  const last = r.history.at(-1);
  const pace = paceOfRole(r.now.onTrack);
  return (
    <div className="card role-card" style={{ ['--rc' as string]: r.role.color }}>
      <div className="row" style={{ gap: 14 }}>
        <Ring value={r.now.progress ?? 0} size={64} stroke={6} color={r.role.color}>
          <span style={{ fontSize: 24 }}>{r.role.emoji}</span>
        </Ring>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row between" style={{ gap: 8 }}>
            <h3 className="h3" style={{ margin: 0 }}>{r.role.name}</h3>
            <b className="role-pct">{pct(r.now.progress)}<span className="tiny muted"> de la semana</span></b>
          </div>
          <div className="tiny">
            {pace ? <b style={{ color: paceTone(r.now.onTrack) }}>{pace === 'al día' ? '✓ Vas al día' : pace === 'atrasado' ? 'Vas atrasado' : 'Un poco atrasado'}</b> : <span className="muted">Todavía no toca nada</span>}
            <span className="muted"> · {r.now.days} de {r.now.span} {r.now.span === 1 ? 'día' : 'días'} viviéndolo</span>
          </div>
          <div className="tiny muted">
            {last !== undefined && `La semana pasada ${pct(last)}`}
            {TREND[r.trend] && <span className={r.trend === 'up' ? 'delta-up' : r.trend === 'down' ? 'delta-down' : ''}> · {TREND[r.trend]}</span>}
          </div>
        </div>
      </div>
      <div className="row" style={{ gap: 10, marginTop: 12, alignItems: 'flex-end' }}>
        <RoleSpark r={r} />
        <span className="tiny muted">últimas {r.history.length} semanas + esta</span>
      </div>
      {warn && <div className="coach-note warn" style={{ marginTop: 10 }}><span className="cn-ico">⚠️</span><div className="small">{warn}</div></div>}
      {r.now.habits.length > 0 ? (
        <>
          <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setOpen((v) => !v)}>{open ? 'Ocultar el detalle' : `Ver el detalle (${r.now.habits.length})`}</button>
          {open && (
            <div className="col" style={{ gap: 6, marginTop: 6 }}>
              {r.now.habits.map((x) => (
                <button key={x.habit.id} className="role-habit" onClick={() => navigate(`habit-${x.habit.id}`)}>
                  <span className="grow" style={{ minWidth: 0, textAlign: 'left' }}>
                    <span className="small">{x.habit.emoji} {x.habit.name}</span>
                    <span className="tiny muted" style={{ display: 'block' }}>
                      {x.impLabel}{x.weight < 1 ? ` · suma la mitad${peopleOf(x.habit)[0] ? ` (es sobre todo con ${peopleOf(x.habit)[0].name})` : ''}` : ''}
                      {x.pace !== 'hecho' && x.left > 0 && x.habit.kind !== 'avoid' ? ` · quedan ${x.left} ${x.left === 1 ? 'día' : 'días'}` : ''}
                    </span>
                  </span>
                  <span className="rh-right">
                    <b className="small">{x.habit.kind === 'avoid' ? `${x.done} de ${x.target} días` : `${x.done} de ${x.target}`}</b>
                    <span className="tiny" style={{ color: PACE_TONE[x.pace] }}>{x.missed && x.pace !== 'hecho' ? `faltó ${x.missed} ${x.missed === 1 ? 'día' : 'días'}` : PACE_LABEL[x.pace]}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      ) : <p className="tiny muted" style={{ marginTop: 8 }}>Ningún hábito suma a este rol esta semana.</p>}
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
  const RANK: Record<string, number> = { fe: 0, esposo: 1, padre: 2, atleta: 3, profesional: 4, aprendiz: 5, creativo: 6, amigo: 7 };
  const sorted = [...reports].sort((a, b) => (RANK[a.role.id] ?? 9) - (RANK[b.role.id] ?? 9));
  const weakest = [...reports].filter((r) => r.now.onTrack !== undefined).sort((a, b) => a.now.onTrack! - b.now.onTrack!)[0];
  const lift = weakest?.now.habits.find((x) => x.pace === 'atrasado' || x.pace === 'no-llega');

  return (
    <div>
      {head}
      <div className="hero role-hero" style={{ marginBottom: 16 }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="muted small">Semana del {shortDate(reports[0].now.from)} al {shortDate(reports[0].now.to)}</div>
          <div className="serif coach-headline">{compare || sentence || 'Todavía no hay datos de esta semana'}</div>
          {compare && sentence && <div className="small" style={{ opacity: .85, marginTop: 6 }}>{sentence}</div>}
          {lastSentence && <div className="small" style={{ opacity: .75, marginTop: 6 }}>{lastSentence}</div>}
          {weakest && lift && weakest.now.onTrack! < 0.85 && (
            <div className="small" style={{ marginTop: 10 }}>🎯 Para ponerte al día como {weakest.role.name}: {lift.habit.emoji} {lift.habit.name} ({lift.done} de {lift.target} esta semana, quedan {lift.left} {lift.left === 1 ? 'día' : 'días'}).</div>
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
        El % es cuánto de la semana completa ya hiciste: “Tiempo con Lu, 2 por semana” con 1 hecho = 50%. “Vas al día” compara con lo que ya tendría que estar hecho según los días que pasaron (hoy no cuenta en contra hasta que termine).
        El rol es el promedio de sus hábitos pesado por importancia: no negociable, de tu código o pilar según tus datos = 3; importante = 2; complemento = 1. Cada hábito pesa por lo que es, no por cuántas veces se repite.
      </p>
    </div>
  );
}
