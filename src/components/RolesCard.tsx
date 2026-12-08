import { useMemo } from 'react';
import { useStore } from '../lib/store';
import type { CSSProperties } from 'react';
import { paceOfRole, rolesCompare, rolesInsights, rolesReport, type RoleReport } from '../lib/roles';
import { todayKey } from '../lib/date';
import { navigate } from '../router';

const pct = (v?: number) => (v === undefined ? '–' : `${Math.round(v * 100)}%`);
export const roleTone = (v?: number) => (v === undefined ? 'var(--line-2)' : v >= 0.75 ? 'var(--good)' : v >= 0.5 ? 'var(--warn)' : 'var(--bad)');

/** Mini barras de las últimas semanas + la actual. */
export function RoleSpark({ r }: { r: RoleReport }) {
  const vals = [...r.history, r.now.rate];
  return (
    <div className="role-spark" aria-hidden="true">
      {vals.map((v, i) => (
        <span key={i} className={i === vals.length - 1 ? 'now' : ''} style={{ height: `${v === undefined ? 4 : Math.max(8, v * 100)}%`, background: v === undefined ? 'var(--line)' : r.role.color, opacity: i === vals.length - 1 ? 1 : 0.55 }} />
      ))}
    </div>
  );
}

/** Resumen compacto de roles (Inicio / Cómo vas). */
export function RolesSummary({ which = 'now', style }: { which?: 'now' | 'last'; style?: CSSProperties }) {
  const data = useStore();
  const today = todayKey();
  const reports = useMemo(() => rolesReport(data, today), [data, today]);
  if (reports.length < 2) return null;
  const alerts = rolesInsights(data, today).filter((x) => x.tone !== 'good');
  const sentence = rolesCompare(reports, which);
  return (
    <button className="card roles-summary" style={style} onClick={() => navigate('camino/roles')}>
      <div className="card-head" style={{ marginBottom: 8 }}><div><h3 className="h3">🎭 Tus roles</h3>{sentence && <span className="sub">{sentence}</span>}</div><span className="muted" aria-hidden="true">›</span></div>
      <div className="col" style={{ gap: 6 }}>
        {reports.map((r) => {
          const v = which === 'now' ? r.now.progress : r.history.at(-1);
          const pace = which === 'now' ? paceOfRole(r.now.onTrack) : undefined;
          return (
            <div key={r.role.id} className="role-mini">
              <span className="small role-mini-name">{r.role.emoji} {r.role.name}</span>
              <div className="imp-bar grow"><span style={{ width: `${Math.round((v ?? 0) * 100)}%`, background: r.role.color }} /></div>
              <b className="small role-mini-pct">{pct(v)}</b>
              {pace && <span className="tiny" style={{ color: pace === 'al día' ? 'var(--good)' : pace === 'atrasado' ? 'var(--bad)' : 'var(--warn)', minWidth: 14 }} title={pace}>{pace === 'al día' ? '✓' : '!'}</span>}
            </div>
          );
        })}
      </div>
      {alerts[0] && <div className={`coach-note ${alerts[0].tone}`} style={{ marginTop: 10 }}><span className="cn-ico">{alerts[0].icon}</span><div className="small"><b>{alerts[0].title}.</b> {alerts[0].text}</div></div>}
    </button>
  );
}
