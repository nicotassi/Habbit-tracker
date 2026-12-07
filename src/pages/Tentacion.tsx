import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { activeHabits } from '../lib/stats';
import { todayKey } from '../lib/date';
import { navigate } from '../router';
import { toast } from '../components/ui';
import { PRINCIPLES, TENTACION } from '../lib/principles';
import { Word } from './Camino';

const SALIDAS = [
  'Levantate y salí de donde estás',
  'Dejá el celular en otra habitación',
  'Orá: “Señor, dame dominio propio”',
  'Escribile o llamá a alguien',
  '20 flexiones o una caminata',
  'Una ducha o agua fría en la cara',
];

/** Estoy en tentación: parar antes de decidir. 10 minutos, respirar, la salida, y registrar. */
export function Tentacion() {
  const data = useStore();
  const setSettings = useStore((s) => s.setSettings);
  const setEntry = useStore((s) => s.setEntry);
  const avoid = useMemo(() => activeHabits(data).filter((h) => h.kind === 'avoid'), [data]);
  const [hid, setHid] = useState<string | undefined>(avoid.find((h) => /pureza|porno|estimul/i.test(h.name))?.id ?? avoid[0]?.id);
  const [left, setLeft] = useState(600);
  const [phase, setPhase] = useState<'pause' | 'fell'>('pause');
  const [tried, setTried] = useState<number[]>([]);
  useEffect(() => {
    if (phase !== 'pause') return;
    const i = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(i);
  }, [phase]);
  const record = (r: 'ok' | 'fell') => setSettings({ urges: [...(data.settings.urges ?? []), { at: Date.now(), h: hid, r }].slice(-300) });
  const resisted = () => { record('ok'); toast('Fiel es Dios: tomaste la salida', '🛡'); navigate('inicio'); };
  const fell = () => {
    record('fell');
    if (hid) setEntry(todayKey(), hid, { value: 1, at: Date.now() });
    setPhase('fell');
  };
  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
  const pr = PRINCIPLES.tropiezo, grace = PRINCIPLES.castigo;

  if (phase === 'fell') {
    return (
      <div className="ritual tentacion">
        <div className="rit-head"><button className="btn ghost sm" onClick={() => navigate('inicio')}>✕ Cerrar</button><span className="tiny muted">🛡 Tentación</span></div>
        <section className="rit-body">
          <h1 className="title rit-title">No te <em>quedes</em> ahí</h1>
          <p className="small">Lo anoté, solo lo ves vos. No es el final del día ni de nada: es un tropiezo.</p>
          <div className="principle-line">{pr.text}</div>
          <Word text={grace.verse.text} refText={grace.verse.ref} />
          <p className="small muted">Confesalo, soltalo y hacé lo próximo que te toca hoy. Lo que sigue, hacelo igual.</p>
          <button className="btn primary rit-go" onClick={() => { toast('Entregado. Seguí con lo que sigue', '♡'); navigate('inicio'); }}>Lo entrego y sigo</button>
        </section>
      </div>
    );
  }

  return (
    <div className="ritual tentacion">
      <div className="rit-head">
        <button className="btn ghost sm" onClick={() => navigate('inicio')}>✕ Cerrar</button>
        <span className="tiny muted">🛡 Tentación</span>
      </div>
      <section className="rit-body">
        <div className="eyebrow">Pará. No decidas ahora</div>
        <h1 className="title rit-title">Esto <em>pasa</em></h1>
        <div className="tempt-timer" aria-live="off">
          <div className="breath" aria-hidden="true" />
          <div className="tt-num">{left > 0 ? `${mm}:${ss}` : 'Pasó'}</div>
          <div className="tiny muted">{left > 0 ? 'Inhalá 4 · sostené 4 · exhalá 6. Las ganas bajan solas.' : 'Diez minutos. Ya podés elegir con la cabeza fría.'}</div>
        </div>
        <Word text={TENTACION.text} refText={TENTACION.ref} small />
        <div className="eyebrow">La salida</div>
        <div className="tempt-ways">
          {SALIDAS.map((s, i) => (
            <button key={i} className={`chip ${tried.includes(i) ? 'on' : ''}`} onClick={() => setTried((t) => (t.includes(i) ? t.filter((x) => x !== i) : [...t, i]))}>{tried.includes(i) ? '✓ ' : ''}{s}</button>
          ))}
        </div>
        {avoid.length > 1 && (
          <div className="field"><span className="label">¿Con qué?</span>
            <div className="tempt-ways">{avoid.map((h) => <button key={h.id} className={`chip ${hid === h.id ? 'on' : ''}`} onClick={() => setHid(h.id)}>{h.emoji} {h.name}</button>)}</div>
          </div>
        )}
        <div className="principle-line small-p">{PRINCIPLES.estimulos.text}</div>
        <button className="btn primary rit-go" onClick={resisted}>🛡 Resistí</button>
        <button className="btn ghost sm" style={{ alignSelf: 'center' }} onClick={fell}>Caí</button>
      </section>
    </div>
  );
}
