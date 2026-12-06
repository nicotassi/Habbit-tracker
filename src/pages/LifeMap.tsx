import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { todayKey } from '../lib/date';
import { activeHabits } from '../lib/stats';
import { lifeMap, type LifeMap as Map, type MapEdge, type MapNode } from '../lib/lifemap';
import { GraphView } from '../components/GraphView';
import { Empty } from '../components/ui';
import { navigate } from '../router';

function NodeDetail({ map, id, onSel }: { map: Map; id: string; onSel: (id?: string) => void }) {
  const nd = map.nodes.find((n) => n.id === id);
  if (!nd) return null;
  const name = (x: string) => { const n = map.nodes.find((m) => m.id === x)!; return `${n.emoji} ${n.label}`; };
  const outs = map.edges.filter((e) => e.from === id).sort((a, b) => b.s - a.s);
  const ins = map.edges.filter((e) => e.to === id).sort((a, b) => b.s - a.s);
  const row = (e: MapEdge, other: string) => (
    <li key={`${e.from}-${e.to}`} className={`lm-li ${e.s >= 0 ? 'good' : 'bad'}`}>
      <button className="linkbtn" onClick={() => onSel(other)}>{name(other)}</button>
      <div className="small">{e.text}</div>
      {!e.firm && <div className="tiny muted">Posible · todavía lo estoy confirmando</div>}
    </li>
  );
  return (
    <div className="card lm-detail">
      <div className="card-head"><div><h3 className="h3">{nd.emoji} {nd.label}</h3><span className="sub">{nd.kind === 'outcome' ? 'Cómo te afectan tus hábitos' : outs.length || ins.length ? 'Con qué está conectado' : 'Va por su cuenta'}</span></div>
        {nd.habit && <button className="btn sm ghost" onClick={() => navigate(`habit-${nd.id}`)}>Ver hábito</button>}</div>
      {outs.length > 0 && <><div className="eyebrow" style={{ marginBottom: 6 }}>{nd.kind === 'outcome' ? 'Lo que mueve' : 'Lo que arrastra'}</div><ul className="lm-list">{outs.map((e) => row(e, e.to))}</ul></>}
      {ins.length > 0 && <><div className="eyebrow" style={{ margin: '10px 0 6px' }}>{nd.kind === 'outcome' ? 'Lo que lo mueve' : 'Lo que lo trae'}</div><ul className="lm-list">{ins.map((e) => row(e, e.from))}</ul></>}
      {!outs.length && !ins.length && <p className="small muted" style={{ margin: 0 }}>Por ahora no veo que se mueva junto con otros hábitos: lo hacés (o no) independientemente del resto.</p>}
    </div>
  );
}

export function LifeMap() {
  const data = useStore();
  const today = todayKey();
  const map = useMemo(() => lifeMap(data, today), [data, today]);
  const [sel, setSel] = useState<string | undefined>();

  const head = (
    <div className="page-head">
      <div><div className="eyebrow">Cómo se conecta todo · medido con tus datos</div><h1 className="title">El mapa de <em>tu vida</em></h1></div>
    </div>
  );
  if (!activeHabits(data).length) {
    return <div>{head}<div className="card"><Empty emoji="🕸️" title="Todavía no hay mapa"><p>Creá tus hábitos y andá tildándolos: con unas semanas aparece cómo se arrastran unos a otros.</p></Empty></div></div>;
  }
  const nameOf = (n: MapNode) => (n.kind === 'outcome' ? `mejor ${n.label.toLowerCase()}` : n.label);
  return (
    <div>
      {head}
      <div className="hero lm-hero" style={{ marginBottom: 16 }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="muted small">{map.days} {map.days === 1 ? 'día' : 'días'} con datos (últimos 90)</div>
          <div className="serif coach-headline">{map.headline}</div>
          {map.key && <div className="small" style={{ marginTop: 6, opacity: .9 }}>{map.key.text}</div>}
          {map.chain && <div className="lm-chain">{map.chain.map((n, i) => <span key={n.id}>{i > 0 && <b> → </b>}{n.emoji} {nameOf(n)}</span>)}</div>}
        </div>
      </div>
      {map.learning && (
        <div className="past-banner" style={{ marginBottom: 16 }}>
          <span>🔬 {map.days < 21 ? `Llevás ${map.days} días de datos. Con 3 semanas aparecen las primeras conexiones firmes y con 2 meses el mapa queda muy fino.` : 'Todavía no hay conexiones firmes: las líneas punteadas son posibles y se confirman con más días.'}</span>
        </div>
      )}
      <div className="grid g2">
        <div className="card lm-card">
          <GraphView map={map} sel={sel} onSel={setSel} />
          <div className="lm-legend tiny muted">
            <span><i className="gv-lg habit" /> hábito</span>
            <span><i className="gv-lg outcome" /> ánimo, energía, estrés, sueño</span>
            <span><i className="gv-lg key" /> tu primera ficha</span>
          </div>
          <p className="tiny muted" style={{ margin: '6px 0 0' }}>Tocá un punto para ver sus conexiones (verde lo empuja, rojo lo frena). Arrastrá los puntos, mové el mapa y hacé zoom con dos dedos.</p>
        </div>
        <div className="col" style={{ gap: 12, minWidth: 0 }}>
          {sel ? <NodeDetail map={map} id={sel} onSel={setSel} /> : (
            <>
              {map.brakes.length > 0 && (
                <div className="card">
                  <div className="card-head"><div><h3 className="h3">🧱 Lo que se frena</h3><span className="sub">Hábitos que, en tus datos, compiten entre sí</span></div></div>
                  <div className="col" style={{ gap: 8 }}>{map.brakes.slice(0, 4).map((e, i) => <div key={i} className="coach-note warn"><span className="cn-ico">↘︎</span><div className="small">{e.text}</div></div>)}</div>
                </div>
              )}
              {map.edges.filter((e) => e.s > 0).length > 0 && (
                <div className="card">
                  <div className="card-head"><div><h3 className="h3">🔗 Conexiones más fuertes</h3><span className="sub">Lo que más se mueve junto</span></div></div>
                  <div className="col" style={{ gap: 8 }}>
                    {[...map.edges].filter((e) => e.s > 0).sort((a, b) => Number(b.firm) - Number(a.firm) || b.s - a.s).slice(0, 5).map((e, i) => (
                      <button key={i} className="coach-note good lm-btn" onClick={() => setSel(e.from)}><span className="cn-ico">↗︎</span><div className="small">{e.text}{!e.firm && <span className="tiny muted"> (posible)</span>}</div></button>
                    ))}
                  </div>
                </div>
              )}
              {map.islands.length > 0 && (
                <div className="card soft small">🏝️ Van por su cuenta: {map.islands.map((n) => `${n.emoji} ${n.label}`).join(', ')}. No arrastran ni dependen de otros (todavía).</div>
              )}
            </>
          )}
        </div>
      </div>
      <p className="tiny muted" style={{ marginTop: 16 }}>
        Cómo se arma: para cada par de hábitos comparo los días que hiciste uno contra los que no, y miro qué pasa con el otro ese mismo día (si va después) o al día siguiente.
        Lo mismo con tu ánimo, energía, estrés y sueño. Solo dibujo una flecha si la diferencia es grande y difícil que sea casualidad. Son relaciones en tus datos, no causas seguras.
      </p>
    </div>
  );
}

/** Tarjeta corta para Cómo vas → Ideas. */
export function LifeMapTeaser() {
  const data = useStore();
  const today = todayKey();
  const map = useMemo(() => lifeMap(data, today), [data, today]);
  if (!activeHabits(data).length) return null;
  return (
    <button className="card lm-teaser" onClick={() => navigate('mapa')}>
      <div className="row between" style={{ gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">🕸️ El mapa de tu vida</div>
          <div style={{ fontWeight: 600 }}>{map.headline}</div>
          <div className="small ink2">{map.key ? map.key.text : map.learning ? 'Se arma solo con tus días: mirá cómo va tomando forma.' : 'Mirá qué hábitos se arrastran entre sí.'}</div>
        </div>
        <span className="muted" aria-hidden="true">›</span>
      </div>
    </button>
  );
}
