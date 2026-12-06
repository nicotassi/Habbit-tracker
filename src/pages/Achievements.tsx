import { useMemo } from 'react';
import { useStore } from '../lib/store';
import { HITOS, evaluateHitos } from '../lib/hitos';

/** Hitos de fidelidad (reemplazan a los logros con XP). */
export function Achievements() {
  const data = useStore();
  const { totals } = useMemo(() => evaluateHitos(data), [data]);
  const groups = [...new Set(HITOS.map((h) => h.group))];
  const got = HITOS.filter((h) => h.value(totals) >= h.need).length;
  return (
    <div>
      <div className="page-head">
        <div><div className="eyebrow">Hitos de fidelidad · {got} de {HITOS.length}</div><h1 className="title">Fiel en lo <em>poco</em></h1></div>
      </div>
      <div className="hero hitos-hero" style={{ marginBottom: 16 }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="hitos-totals">
            <div><b>{totals.faithful}</b><span>días fieles</span></div>
            <div><b>{totals.godFirst}</b><span>mañanas con Dios primero</span></div>
            <div><b>{totals.returnsNextDay}</b><span>veces que volviste al día siguiente</span></div>
            <div><b>{totals.examen}</b><span>exámenes</span></div>
          </div>
          <p className="small" style={{ opacity: .8, margin: '14px 0 0' }}>“El que es fiel en lo muy poco, también en lo más es fiel.” — Lucas 16:10</p>
        </div>
      </div>
      {groups.map((g) => (
        <section key={g} style={{ marginBottom: 18 }}>
          <h2 className="h3" style={{ margin: '0 0 8px' }}>{g}</h2>
          <div className="grid g3">
            {HITOS.filter((h) => h.group === g).map((h) => {
              const v = Math.min(h.need, h.value(totals));
              const ok = v >= h.need;
              return (
                <div key={h.id} className={`hito ${ok ? 'ok' : ''}`}>
                  <div className="hito-seal" aria-hidden="true">{ok ? '✓' : `${v}`}</div>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{h.title}</div>
                    <div className="small muted">{h.desc}</div>
                    {!ok && <div className="hito-bar"><span style={{ width: `${(v / h.need) * 100}%` }} /></div>}
                    {ok && h.verse && <div className="tiny hito-verse">“{h.verse.text}” — {h.verse.ref}</div>}
                    {!ok && <div className="tiny muted">{v} de {h.need}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <p className="tiny muted">Día fiel = hiciste lo de Dios y tus no negociables. “Dios primero” = la oración fue lo primero que tildaste ese día.</p>
    </div>
  );
}
