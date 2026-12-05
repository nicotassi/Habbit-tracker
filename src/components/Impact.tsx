import { useState } from 'react';
import { DOMAINS, TIER_LABEL, type Group, type HabitImpact, type TypeAnalysis } from '../lib/impact';
import type { Reading } from '../lib/ideas';
import { navigate } from '../router';

const TIER_COLOR = { pilar: 'var(--accent)', importante: 'var(--good)', complemento: 'var(--line-2)' } as const;

/** "Mi lectura": el resumen narrado. */
export function ReadingCard({ r }: { r: Reading }) {
  return (
    <div className="card reading-card">
      <div className="card-head"><div><h3 className="h3">🧠 Mi lectura</h3><span className="sub">{r.learning ? 'Primeras impresiones · se afina con cada día que cargás' : 'Lo que veo en tus datos, en limpio · se actualiza cada día'}</span></div></div>
      <div className="col" style={{ gap: 10 }}>
        {r.paragraphs.map((p, i) => <p key={i} className="reading-p">{p}</p>)}
      </div>
      {r.focus && <div className="reading-focus">🎯 {r.focus}</div>}
    </div>
  );
}

function ScoreBar({ v, tier }: { v: number; tier: keyof typeof TIER_COLOR }) {
  return <div className="imp-bar"><span style={{ width: `${v}%`, background: TIER_COLOR[tier] }} /></div>;
}

/** Ranking: qué hábitos pesan más en tu vida. */
export function ImpactList({ ranking }: { ranking: HabitImpact[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? ranking : ranking.slice(0, 6);
  return (
    <div className="card">
      <div className="card-head"><div><h3 className="h3">⚖️ Qué pesa más en tu vida</h3><span className="sub">Cuánto mueve cada hábito tu día: el resto de tus hábitos, tu ánimo, tu sueño</span></div></div>
      <div className="col" style={{ gap: 4 }}>
        {shown.map((r, i) => (
          <button key={r.habit.id} className="imp-row" onClick={() => navigate(`habit-${r.habit.id}`)}>
            <span className="imp-rank">{i + 1}</span>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="row between" style={{ gap: 8 }}>
                <span className="imp-name">{r.habit.emoji} {r.habit.name}</span>
                <span className={`imp-tier ${r.tier}`}>{TIER_LABEL[r.tier]} · {r.score}</span>
              </div>
              <ScoreBar v={r.score} tier={r.tier} />
              <div className="tiny ink2 imp-sum">{r.summary}</div>
              <div className="tiny muted">{r.confidence >= 0.55 ? '📊' : r.confidence > 0.2 ? '📊✨' : '✨'} {r.basis} · lo cumplís el {Math.round(r.rate * 100)}%</div>
            </div>
          </button>
        ))}
      </div>
      {ranking.length > 6 && <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setAll((v) => !v)}>{all ? 'Ver menos' : `Ver los ${ranking.length}`}</button>}
      <p className="tiny muted" style={{ margin: '10px 0 0' }}>📊 medido con tus datos · ✨ estimado por el tipo de hábito. Cuantos más días cargás, más pesa lo medido.</p>
    </div>
  );
}

function Bars({ groups, weight }: { groups: Group[]; weight?: boolean }) {
  return (
    <div className="col" style={{ gap: 8 }}>
      {groups.map((g) => (
        <div key={g.key}>
          <div className="row between small"><span>{g.icon} {g.label}{weight && g.weight !== undefined ? <span className="tiny muted"> · peso {g.weight}</span> : null}</span><b>{Math.round(g.rate * 100)}%</b></div>
          <div className="imp-bar"><span style={{ width: `${Math.round(g.rate * 100)}%`, background: g.rate >= 0.75 ? 'var(--good)' : g.rate >= 0.5 ? 'var(--warn)' : 'var(--bad)' }} /></div>
        </div>
      ))}
    </div>
  );
}

/** Cómo te va por tipo: categoría, momento del día, frecuencia. */
export function TypeCard({ t }: { t: TypeAnalysis }) {
  const [tab, setTab] = useState<'cat' | 'mom' | 'frq'>('cat');
  const groups = tab === 'cat' ? t.categories : tab === 'mom' ? t.moments : t.frequency;
  if (!t.categories.length) return null;
  return (
    <div className="card">
      <div className="card-head"><div><h3 className="h3">🧩 Por tipo de hábito</h3><span className="sub">Cumplimiento de las últimas 4 semanas</span></div></div>
      {t.notes.length > 0 && <div className="col" style={{ gap: 6, marginBottom: 12 }}>{t.notes.map((n, i) => <div key={i} className="small type-note">{n}</div>)}</div>}
      <div className="seg" style={{ marginBottom: 12 }}>
        <button className={tab === 'cat' ? 'on' : ''} onClick={() => setTab('cat')}>Categoría</button>
        <button className={tab === 'mom' ? 'on' : ''} onClick={() => setTab('mom')}>Momento</button>
        <button className={tab === 'frq' ? 'on' : ''} onClick={() => setTab('frq')}>Frecuencia</button>
      </div>
      <Bars groups={groups} weight={tab === 'cat'} />
    </div>
  );
}

/** En el detalle de un hábito: su peso y por qué. */
export function HabitImpactCard({ r }: { r: HabitImpact }) {
  const dom = DOMAINS[r.domain];
  return (
    <div className="card">
      <div className="card-head"><div><h3 className="h3">⚖️ Peso en tu vida</h3><span className="sub">{dom.icon} Hábito de {dom.label}</span></div><span className={`imp-tier ${r.tier}`}>{TIER_LABEL[r.tier]} · {r.score}</span></div>
      <ScoreBar v={r.score} tier={r.tier} />
      <p className="small" style={{ margin: '10px 0 6px' }}>{r.effects.length > 0 ? `Es un hábito de ${dom.label}: ${dom.role}. Y en tus datos, cuando lo hacés:` : r.summary}</p>
      {r.effects.length > 0 && (
        <ul className="imp-effects">{r.effects.slice(0, 5).map((e) => <li key={e.key}>✅ {e.text}</li>)}</ul>
      )}
      {r.warnings.length > 0 && r.effects.length > 0 && (
        <ul className="imp-effects">{r.warnings.slice(0, 3).map((e) => <li key={e.key}>⚠️ {e.text}</li>)}</ul>
      )}
      <div className="tiny muted" style={{ marginTop: 6 }}>{r.basis}. Son relaciones en tus datos, no causas seguras.</div>
    </div>
  );
}
