import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { addDays, todayKey } from '../lib/date';
import { firstLogDay } from '../lib/faith';
import { buildAnalysisMd, defaultRange, rangeDays } from '../lib/analysis';
import { Modal, toast } from './ui';

/** Exportar para analizar con Claude: elegís el período y sale un .md con el prompt al principio. */
export function AnalysisExport({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useStore();
  const today = todayKey();
  const first = firstLogDay(data) ?? today;
  const def = useMemo(() => defaultRange(data, today), []); // eslint-disable-line
  const [from, setFrom] = useState(def.from);
  const [to, setTo] = useState(def.to);
  const [notes, setNotes] = useState(true);
  const [mood, setMood] = useState(true);
  const valid = from <= to;
  const quick: { l: string; f: () => [string, string] }[] = [
    { l: 'Últimos 7 días', f: () => [addDays(today, -7), addDays(today, -1)] },
    { l: 'Últimos 30 días', f: () => [addDays(today, -30), addDays(today, -1)] },
    { l: 'Mes pasado', f: () => { const s = addDays(`${today.slice(0, 7)}-01`, -1); return [`${s.slice(0, 7)}-01`, s]; } },
    { l: 'Este mes', f: () => [`${today.slice(0, 7)}-01`, today] },
    { l: 'Todo', f: () => [first, today] },
  ];
  const clamp = ([a, b]: [string, string]): [string, string] => [a < first ? first : a, b < first ? first : b];
  const make = () => buildAnalysisMd(data, from, to, { notes, mood });
  const fname = `ritmo-analisis-${from}_a_${to}.md`;

  const download = () => {
    const url = URL.createObjectURL(new Blob([make()], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Archivo descargado. Subilo a Claude', '🤖');
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(make()); toast('Copiado. Pegalo en Claude', '📋'); }
    catch { toast('No se pudo copiar: usá Descargar', '⚠️'); }
  };
  const share = async () => {
    const file = new File([make()], fname, { type: 'text/markdown' });
    try { await navigator.share({ files: [file], title: 'Ritmo · análisis' }); } catch { /* cancelado */ }
  };
  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare && (() => { try { return navigator.canShare({ files: [new File(['x'], 'x.md', { type: 'text/markdown' })] }); } catch { return false; } })();

  return (
    <Modal open={open} onClose={onClose}>
      <div className="col ax" style={{ gap: 14 }}>
        <div>
          <h3 style={{ margin: 0 }}>🤖 Exportar para analizar con Claude</h3>
          <p className="small muted" style={{ margin: '6px 0 0' }}>Un archivo de texto (Markdown) con todos tus números del período. Arriba lleva siempre un prompt que le explica a Claude quién sos, tus prioridades y cómo calcula la app cada cosa, para que analice con tu misma lógica.</p>
        </div>
        <div className="pf-quick" style={{ marginTop: 0 }}>
          {quick.map((q) => { const [a, b] = clamp(q.f()); return <button key={q.l} type="button" className={`chip ${a === from && b === to ? 'on' : ''}`} onClick={() => { setFrom(a); setTo(b); }}>{q.l}</button>; })}
        </div>
        <div className="pf-dates" style={{ marginTop: 0 }}>
          <label>Desde<input className="input" type="date" value={from} min={first} max={today} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>Hasta<input className="input" type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <div className="tiny muted" style={{ marginTop: -6 }}>{valid ? `${rangeDays(from, to)} ${rangeDays(from, to) === 1 ? 'día' : 'días'}${to === today ? ' · hoy todavía no terminó' : ''}` : 'La fecha “hasta” tiene que ser posterior.'}</div>
        <div className="col" style={{ gap: 6 }}>
          <label className="ax-opt"><input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} /> Incluir lo que escribiste en el cuaderno</label>
          <label className="ax-opt"><input type="checkbox" checked={mood} onChange={(e) => setMood(e.target.checked)} /> Incluir ánimo, sueño, reloj y cierre del día</label>
        </div>
        <div className="col" style={{ gap: 8 }}>
          <button className="btn primary" disabled={!valid} onClick={download}>⬇ Descargar .md</button>
          <button className="btn" disabled={!valid} onClick={copy}>📋 Copiar para pegar en Claude</button>
          {canShare && <button className="btn ghost" disabled={!valid} onClick={share}>↗ Compartir…</button>}
        </div>
      </div>
    </Modal>
  );
}

/** Botón que abre la exportación (para Camino y Ajustes). */
export function AnalysisLink({ variant = 'row' }: { variant?: 'row' | 'btn' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {variant === 'row' ? (
        <button className="mes-link" onClick={() => setOpen(true)}>
          <span aria-hidden="true">🤖</span>
          <span className="grow" style={{ minWidth: 0 }}><b>Analizar con Claude</b><span className="small muted"> · exportá tus datos de un período en Markdown</span></span>
          <span aria-hidden="true">›</span>
        </button>
      ) : (
        <button className="btn" onClick={() => setOpen(true)}>🤖 Exportar para analizar con Claude (.md)</button>
      )}
      {open && <AnalysisExport open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
