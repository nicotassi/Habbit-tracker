// Vista de grafo al estilo Obsidian: puntos, líneas finas, física en vivo,
// arrastrar nodos, mover el lienzo y hacer zoom (rueda o pellizco).
import { useEffect, useMemo, useRef, useState } from 'react';
import { layoutMap, type LifeMap, type MapEdge, type MapNode } from '../lib/lifemap';

const W = 360;
const H = 400;

interface P { x: number; y: number; vx: number; vy: number; fixed?: boolean }
interface View { x: number; y: number; k: number }

export function GraphView({ map, sel, onSel }: { map: LifeMap; sel?: string; onSel: (id?: string) => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pts = useRef<Record<string, P>>({});
  const alpha = useRef(0);
  const raf = useRef(0);
  const [, setTick] = useState(0);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [hover, setHover] = useState<string | undefined>();

  const deg = useMemo(() => {
    const d: Record<string, number> = {};
    for (const e of map.edges) { d[e.from] = (d[e.from] ?? 0) + 1; d[e.to] = (d[e.to] ?? 0) + 1; }
    return d;
  }, [map]);
  const rad = (n: MapNode) => 4.5 + Math.min(7, Math.sqrt(deg[n.id] ?? 0) * 2.4);

  // un paso de física
  const step = (a: number) => {
    const P = pts.current;
    const ids = map.nodes.map((n) => n.id);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const p = P[ids[i]], q = P[ids[j]];
      const dx = q.x - p.x, dy = q.y - p.y;
      const d2 = Math.max(80, dx * dx + dy * dy);
      const f = (2300 / d2) * a;
      const d = Math.sqrt(d2);
      p.vx -= (dx / d) * f; p.vy -= (dy / d) * f;
      q.vx += (dx / d) * f; q.vy += (dy / d) * f;
      // que las etiquetas (anchas y bajas) no se pisen: si están en la misma franja, separar en vertical
      if (Math.abs(dx) < 80 && Math.abs(dy) < 34) {
        const push = ((34 - Math.abs(dy)) / 34) * 4 * a;
        const sy = dy >= 0 ? 1 : -1;
        p.vy -= sy * push; q.vy += sy * push;
      }
    }
    for (const e of map.edges) {
      const p = P[e.from], q = P[e.to];
      const dx = q.x - p.x, dy = q.y - p.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const f = ((d - 84) / d) * 0.06 * a * (0.5 + Math.abs(e.s));
      p.vx += dx * f; p.vy += dy * f;
      q.vx -= dx * f; q.vy -= dy * f;
    }
    for (const id of ids) {
      const p = P[id];
      p.vx += (W / 2 - p.x) * 0.006 * a * (deg[id] ? 1 : 2.5);
      p.vy += (H / 2 - p.y) * 0.006 * a * (deg[id] ? 1 : 2.5);
      if (p.fixed) { p.vx = 0; p.vy = 0; continue; }
      p.vx *= 0.62; p.vy *= 0.62;
      p.x += p.vx; p.y += p.vy;
    }
  };

  const fit = () => {
    const ps = Object.values(pts.current);
    if (!ps.length) return;
    const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min(1.6, (W - 120) / Math.max(1, x1 - x0), (H - 70) / Math.max(1, y1 - y0));
    setView({ k, x: W / 2 - ((x0 + x1) / 2) * k, y: H / 2 - ((y0 + y1) / 2) * k + 4 });
  };

  // posiciones iniciales ya acomodadas
  useEffect(() => {
    const init = layoutMap(map, W, H);
    const next: Record<string, P> = {};
    for (const n of map.nodes) next[n.id] = pts.current[n.id] ?? { ...init[n.id], vx: 0, vy: 0 };
    pts.current = next;
    for (let i = 0; i < 300; i++) step(1);
    fit();
    setTick((t) => t + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  const run = () => {
    alpha.current = Math.max(alpha.current, 0.6);
    if (raf.current) return;
    const loop = () => {
      step(alpha.current);
      alpha.current *= 0.97;
      setTick((t) => t + 1);
      raf.current = alpha.current > 0.02 ? requestAnimationFrame(loop) : 0;
    };
    raf.current = requestAnimationFrame(loop);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // ---- gestos ----
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ id?: string; moved: boolean; sx: number; sy: number; vx: number; vy: number; pinch?: { d: number; k: number; cx: number; cy: number; vx: number; vy: number } } | null>(null);
  const toSvg = (cx: number, cy: number) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((cx - r.left) / r.width) * W, y: ((cy - r.top) / r.height) * H };
  };
  const toWorld = (sx: number, sy: number) => ({ x: (sx - view.x) / view.k, y: (sy - view.y) / view.k });

  const onDown = (ev: React.PointerEvent, id?: string) => {
    ev.stopPropagation();
    (ev.currentTarget as Element).setPointerCapture?.(ev.pointerId);
    const s = toSvg(ev.clientX, ev.clientY);
    pointers.current.set(ev.pointerId, s);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      drag.current = { moved: true, sx: s.x, sy: s.y, vx: view.x, vy: view.y, pinch: { d: Math.hypot(a.x - b.x, a.y - b.y), k: view.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vx: view.x, vy: view.y } };
      return;
    }
    drag.current = { id, moved: false, sx: s.x, sy: s.y, vx: view.x, vy: view.y };
  };
  const onMove = (ev: React.PointerEvent) => {
    if (!pointers.current.has(ev.pointerId)) {
      return;
    }
    const s = toSvg(ev.clientX, ev.clientY);
    pointers.current.set(ev.pointerId, s);
    const d = drag.current;
    if (!d) return;
    if (d.pinch && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const k = Math.max(0.4, Math.min(4, d.pinch.k * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, d.pinch.d))));
      const wx = (d.pinch.cx - d.pinch.vx) / d.pinch.k, wy = (d.pinch.cy - d.pinch.vy) / d.pinch.k;
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      setView({ k, x: cx - wx * k, y: cy - wy * k });
      return;
    }
    if (!d.moved && Math.hypot(s.x - d.sx, s.y - d.sy) < 4) return;
    d.moved = true;
    if (d.id) {
      const w = toWorld(s.x, s.y);
      const p = pts.current[d.id];
      p.x = w.x; p.y = w.y; p.fixed = true;
      run();
    } else {
      setView((v) => ({ ...v, x: d.vx + (s.x - d.sx), y: d.vy + (s.y - d.sy) }));
    }
  };
  const onUp = (ev: React.PointerEvent) => {
    pointers.current.delete(ev.pointerId);
    const d = drag.current;
    if (!d) return;
    if (d.pinch) { if (!pointers.current.size) drag.current = null; return; }
    if (d.id) { pts.current[d.id].fixed = false; run(); }
    if (!d.moved) onSel(d.id && d.id !== sel ? d.id : undefined);
    drag.current = null;
  };
  const onWheel = (ev: React.WheelEvent) => {
    const s = toSvg(ev.clientX, ev.clientY);
    const k = Math.max(0.4, Math.min(4, view.k * Math.exp(-ev.deltaY * 0.0015)));
    const w = toWorld(s.x, s.y);
    setView({ k, x: s.x - w.x * k, y: s.y - w.y * k });
  };
  // que la rueda no haga scroll de la página encima del grafo
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const stop = (e: WheelEvent) => e.preventDefault();
    el.addEventListener('wheel', stop, { passive: false });
    return () => el.removeEventListener('wheel', stop);
  }, []);

  const focus = hover ?? sel;
  const linked = (id: string) => !focus || id === focus || map.edges.some((e) => (e.from === focus && e.to === id) || (e.to === focus && e.from === id));
  const edgeOn = (e: MapEdge) => !!focus && (e.from === focus || e.to === focus);
  const P = pts.current;
  const keyId = map.key?.node.id;
  const showLabels = view.k >= 0.7;

  // acomodar etiquetas: abajo, arriba, derecha o izquierda, donde no tapen puntos ni otras etiquetas
  const fs = 10 / Math.sqrt(view.k);
  const labelPos: Record<string, { x: number; y: number; anchor: 'middle' | 'start' | 'end' }> = {};
  {
    type Box = { x0: number; y0: number; x1: number; y1: number };
    const boxes: Box[] = [];
    const hit = (b: Box) => boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)
      || map.nodes.some((o) => { const q = P[o.id]; if (!q) return false; const rr = rad(o) + 1; return q.x + rr > b.x0 && q.x - rr < b.x1 && q.y + rr > b.y0 && q.y - rr < b.y1; });
    const order = [...map.nodes].sort((a, b) => (deg[b.id] ?? 0) - (deg[a.id] ?? 0));
    for (const n of order) {
      const p = P[n.id];
      if (!p) continue;
      const r = rad(n);
      const txt = n.label.length > 18 ? 18 : n.label.length;
      const w = txt * fs * 0.56, h = fs * 1.1;
      const opts = [
        { x: 0, y: r + fs * 1.05, anchor: 'middle' as const, box: { x0: p.x - w / 2, y0: p.y + r + 1, x1: p.x + w / 2, y1: p.y + r + 1 + h } },
        { x: 0, y: -(r + fs * 0.45), anchor: 'middle' as const, box: { x0: p.x - w / 2, y0: p.y - r - 1 - h, x1: p.x + w / 2, y1: p.y - r - 1 } },
        { x: r + 4, y: fs * 0.35, anchor: 'start' as const, box: { x0: p.x + r + 3, y0: p.y - h / 2, x1: p.x + r + 3 + w, y1: p.y + h / 2 } },
        { x: -(r + 4), y: fs * 0.35, anchor: 'end' as const, box: { x0: p.x - r - 3 - w, y0: p.y - h / 2, x1: p.x - r - 3, y1: p.y + h / 2 } },
      ];
      const pick = opts.find((o) => !hit(o.box)) ?? opts[0];
      boxes.push(pick.box);
      labelPos[n.id] = { x: pick.x, y: pick.y, anchor: pick.anchor };
    }
  }

  return (
    <div className="gv-wrap">
      <svg ref={svgRef} className="gv" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grafo de cómo se conectan tus hábitos"
        onPointerDown={(e) => onDown(e)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel}>
        <defs>
          {['good', 'bad'].map((c) => (
            <marker key={c} id={`gv-arrow-${c}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto">
              <path d="M0,0 L10,5 L0,10 z" className={`gv-arrow ${c}`} />
            </marker>
          ))}
        </defs>
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          {map.edges.map((e, i) => {
            const a = P[e.from], b = P[e.to];
            if (!a || !b) return null;
            const on = edgeOn(e);
            const tone = e.s >= 0 ? 'good' : 'bad';
            const dx = b.x - a.x, dy = b.y - a.y, d = Math.max(1, Math.hypot(dx, dy));
            const rb = rad(map.nodes.find((n) => n.id === e.to)!) + 2;
            const ex = b.x - (dx / d) * rb, ey = b.y - (dy / d) * rb;
            return (
              <line key={i} x1={a.x} y1={a.y} x2={on && e.kind !== 'together' ? ex : b.x} y2={on && e.kind !== 'together' ? ey : b.y}
                className={`gv-edge ${tone} ${e.firm ? '' : 'maybe'} ${on ? 'on' : focus ? 'off' : ''}`}
                strokeWidth={(on ? 1.4 + Math.abs(e.s) * 3 : 0.8 + Math.abs(e.s) * 1.6) / Math.sqrt(view.k)}
                markerEnd={on && e.kind !== 'together' ? `url(#gv-arrow-${tone})` : undefined} />
            );
          })}
          {map.nodes.map((n) => {
            const p = P[n.id];
            if (!p) return null;
            const r = rad(n);
            const lp = labelPos[n.id] ?? { x: 0, y: r + 11, anchor: 'middle' as const };
            const active = focus === n.id;
            const near = linked(n.id);
            return (
              <g key={n.id} className={`gv-node ${n.kind} ${active ? 'active' : ''} ${near ? '' : 'off'} ${n.id === keyId ? 'key' : ''}`}
                transform={`translate(${p.x},${p.y})`}
                onPointerDown={(e) => onDown(e, n.id)} onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(n.id)} onPointerLeave={() => setHover(undefined)}>
                <circle r={r + 10} className="gv-hit" />
                {n.id === keyId && <circle r={r + 4} className="gv-halo" />}
                <circle r={r} className="gv-dot" />
                {(showLabels || active) && <text className="gv-label" textAnchor={lp.anchor} x={lp.x} y={lp.y} fontSize={fs}>{n.label.length > 18 && !active ? `${n.label.slice(0, 17)}…` : n.label}</text>}
              </g>
            );
          })}
        </g>
      </svg>
      <button type="button" className="btn sm ghost gv-fit" onClick={fit} aria-label="Centrar el grafo">⤢</button>
    </div>
  );
}
