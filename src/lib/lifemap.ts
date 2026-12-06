// El mapa de tu vida: cada hábito es un nodo y las flechas muestran cuál arrastra a cuál
// (y a tu ánimo, energía, estrés y sueño), medido con tus propios datos. Sin configurar nada.
import type { AppData, Habit } from './types';
import { activeHabits, entryOf, isDone, isScheduled, mean } from './stats';
import { addDays, range, todayKey } from './date';
import { METRICS, metricValue, type MetricKey } from './coach';
import { slotFor } from './schedule';

const WINDOW = 90;
const shrink = (n: number) => n / (n + 5);
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
const sd = (xs: number[]) => { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)); };
const pc = (v: number) => `${Math.round(v * 100)}%`;

export type NodeKind = 'habit' | 'outcome';
export interface MapNode {
  id: string;
  kind: NodeKind;
  label: string;
  emoji: string;
  color: string;
  habit?: Habit;
  metric?: MetricKey;
}
export type EdgeKind = 'same' | 'next' | 'together' | 'metric' | 'sleep';
export interface MapEdge {
  from: string;
  to: string;
  kind: EdgeKind;
  /** -1..1 aprox.: positivo = lo ayuda, negativo = lo frena */
  s: number;
  /** true: sólido estadísticamente; false: posible, todavía en duda */
  firm: boolean;
  text: string;
}
export interface LifeMap {
  nodes: MapNode[];
  edges: MapEdge[];
  days: number;
  learning: boolean;
  /** la ficha que conviene empujar */
  key?: { node: MapNode; pulls: MapNode[]; text: string };
  chain?: MapNode[];
  brakes: MapEdge[];
  islands: MapNode[];
  headline: string;
}

const OUTCOMES: { id: string; label: string; emoji: string; color: string; keys: MetricKey[]; lag: 0 | 1 }[] = [
  { id: 'o-mood', label: 'Ánimo', emoji: '😊', color: '#e0a83a', keys: ['mood'], lag: 0 },
  { id: 'o-energy', label: 'Energía', emoji: '⚡', color: '#d08a4a', keys: ['energy', 'bodyBattery'], lag: 0 },
  { id: 'o-stress', label: 'Estrés', emoji: '😮‍💨', color: '#b5838d', keys: ['moodStress', 'watchStress'], lag: 0 },
  { id: 'o-sleep', label: 'Sueño', emoji: '😴', color: '#5b6ee1', keys: ['sleep', 'sleepScore'], lag: 1 },
];

/** Minuto aproximado del día en que lo hacés (para saber qué va antes). */
function minuteOf(h: Habit, today: string): number | undefined {
  const slot = slotFor(h, today);
  if (slot?.start) { const [a, b] = slot.start.split(':').map(Number); return a * 60 + b; }
  return { morning: 8 * 60, afternoon: 15 * 60, evening: 21 * 60, any: undefined }[h.timeOfDay];
}

/** Diferencia de proporciones con su z (test de dos proporciones). */
function lift(a: boolean[], b: boolean[]) {
  if (a.length < 4 || b.length < 4) return undefined;
  const p1 = a.filter(Boolean).length / a.length;
  const p2 = b.filter(Boolean).length / b.length;
  const p = (a.filter(Boolean).length + b.filter(Boolean).length) / (a.length + b.length);
  const se = Math.sqrt(Math.max(p * (1 - p), 0.04) * (1 / a.length + 1 / b.length));
  return { p1, p2, diff: p1 - p2, z: (p1 - p2) / se, n: Math.min(a.length, b.length) };
}
// se comparan muchos pares a la vez: la vara es alta para no mostrar casualidades
const verdict = (diff: number, z: number) => {
  if (Math.abs(diff) < 0.15) return undefined;
  if (Math.abs(z) >= (diff < 0 ? 3.2 : 2.8)) return 'firm' as const;
  if (Math.abs(z) >= (diff < 0 ? 2.4 : 2.1)) return 'maybe' as const;
  return undefined;
};

export function lifeMap(data: AppData, today = todayKey()): LifeMap {
  const habits = activeHabits(data);
  const days = range(addDays(today, -WINDOW), addDays(today, -1));
  const logged = days.filter((d) => Object.keys(data.logs[d] ?? {}).length > 0).length;
  const done = (h: Habit, d: string) => isDone(h, entryOf(data.logs, d, h.id), d);
  const valid = (h: Habit, d: string) => isScheduled(h, d) && !entryOf(data.logs, d, h.id)?.skipped && !!data.logs[d];

  const nodes: MapNode[] = habits.map((h) => ({ id: h.id, kind: 'habit', label: h.name, emoji: h.emoji, color: h.color, habit: h }));
  const edges: MapEdge[] = [];

  // 1) hábito → hábito
  for (const A of habits) {
    const aDays = days.filter((d) => valid(A, d));
    const mA = minuteOf(A, today);
    for (const B of habits) {
      if (A.id === B.id) continue;
      const cands: MapEdge[] = [];
      // mismo día
      const both = aDays.filter((d) => valid(B, d));
      const mB = minuteOf(B, today);
      const ordered = mA !== undefined && mB !== undefined && mB - mA >= 60;
      const together = !(mA !== undefined && mB !== undefined && Math.abs(mB - mA) >= 60);
      if ((ordered || (together && A.id < B.id)) && both.length >= 8) {
        const r = lift(both.filter((d) => done(A, d)).map((d) => done(B, d)), both.filter((d) => !done(A, d)).map((d) => done(B, d)));
        const v = r && verdict(r.diff, r.z);
        if (r && v) {
          const kind: EdgeKind = ordered ? 'same' : 'together';
          const text = r.diff > 0
            ? kind === 'together'
              ? `${A.name} y ${B.name} van juntos: con ${A.name}, ${B.name} sale el ${pc(r.p1)} de las veces; si no, el ${pc(r.p2)}.`
              : `Los días que hacés ${A.name}, ${B.name} sale el ${pc(r.p1)} de las veces; sin ${A.name}, el ${pc(r.p2)}.`
            : `Los días que hacés ${A.name}, ${B.name} sale menos: ${pc(r.p1)} contra ${pc(r.p2)}.`;
          cands.push({ from: A.id, to: B.id, kind, s: clamp1(r.diff) * shrink(r.n), firm: v === 'firm', text });
        }
      }
      // al día siguiente
      const pairs = aDays.filter((d) => addDays(d, 1) < today && valid(B, addDays(d, 1)));
      if (pairs.length >= 8) {
        const r = lift(pairs.filter((d) => done(A, d)).map((d) => done(B, addDays(d, 1))), pairs.filter((d) => !done(A, d)).map((d) => done(B, addDays(d, 1))));
        const v = r && verdict(r.diff, r.z);
        if (r && v) {
          const text = r.diff > 0
            ? `Después de un día con ${A.name}, al otro día ${B.name} sale el ${pc(r.p1)}; si no lo hiciste, el ${pc(r.p2)}.`
            : `Después de un día con ${A.name}, al otro día ${B.name} sale menos: ${pc(r.p1)} contra ${pc(r.p2)}.`;
          cands.push({ from: A.id, to: B.id, kind: 'next', s: clamp1(r.diff) * shrink(r.n) * 0.9, firm: v === 'firm', text });
        }
      }
      const best = cands.sort((x, y) => Number(y.firm) - Number(x.firm) || Math.abs(y.s) - Math.abs(x.s))[0];
      if (best) edges.push(best);
    }
  }

  // 2) hábito → ánimo / energía / estrés / sueño, y sueño → hábitos
  for (const o of OUTCOMES) {
    const key = o.keys.find((k) => days.filter((d) => metricValue(data, k, d) !== undefined).length >= 8);
    if (!key) continue;
    const meta = METRICS[key];
    const node: MapNode = { id: o.id, kind: 'outcome', label: o.label, emoji: o.emoji, color: o.color, metric: key };
    const val = (d: string) => { const t = o.lag ? addDays(d, 1) : d; return t > today ? undefined : metricValue(data, key, t); };
    let any = false;
    for (const A of habits) {
      const ds = days.filter((d) => valid(A, d));
      const a = ds.filter((d) => done(A, d)).map(val).filter((v): v is number => v !== undefined);
      const b = ds.filter((d) => !done(A, d)).map(val).filter((v): v is number => v !== undefined);
      if (a.length < 4 || b.length < 4) continue;
      const diff = mean(a) - mean(b);
      const pooled = Math.sqrt(((a.length - 1) * sd(a) ** 2 + (b.length - 1) * sd(b) ** 2) / Math.max(1, a.length + b.length - 2));
      const se = Math.sqrt(Math.max(sd(a) ** 2, (meta.minDiff / 2) ** 2) / a.length + Math.max(sd(b) ** 2, (meta.minDiff / 2) ** 2) / b.length);
      const t = se ? diff / se : 0;
      const sign = meta.higherIsBetter ? 1 : -1;
      const dz = (diff / Math.max(pooled || meta.minDiff, meta.minDiff / 2)) * sign;
      if (Math.abs(diff) < meta.minDiff * 0.6 || Math.abs(dz) < 0.3) continue;
      const firm = Math.abs(dz) >= 0.4 && Math.abs(t) >= (dz < 0 ? 3 : 2.6);
      if (!firm && Math.abs(t) < (dz < 0 ? 2.2 : 1.9)) continue;
      const good = dz > 0;
      const text = key === 'sleep'
        ? `Las noches después de ${A.name} dormís ${Math.round(Math.abs(diff) * 60)} min ${diff > 0 ? 'más' : 'menos'} (${meta.fmt(mean(a))} contra ${meta.fmt(mean(b))}).`
        : o.lag
          ? `Después de ${A.name}, tu ${meta.label} de la noche ${good ? 'mejora' : 'empeora'}: ${meta.fmt(mean(a))} contra ${meta.fmt(mean(b))}.`
          : `Los días que hacés ${A.name}, tu ${o.label.toLowerCase()} ${o.id === 'o-stress' ? (good ? 'baja' : 'sube') : good ? 'sube' : 'baja'}: ${meta.fmt(mean(a))} contra ${meta.fmt(mean(b))}.`;
      edges.push({ from: A.id, to: o.id, kind: 'metric', s: clamp1(dz / 1.2) * 0.6 * shrink(Math.min(a.length, b.length)), firm, text });
      any = true;
    }
    // dormir bien → qué hábitos salen al día siguiente
    if (o.id === 'o-sleep') {
      const known = days.map((d) => [d, metricValue(data, key, d)] as const).filter((x): x is readonly [string, number] => x[1] !== undefined);
      if (known.length >= 10) {
        const med = [...known.map((x) => x[1])].sort((p, q) => p - q)[Math.floor(known.length / 2)];
        for (const B of habits) {
          const ds = known.filter(([d]) => valid(B, d));
          const r = lift(ds.filter(([, v]) => v >= med).map(([d]) => done(B, d)), ds.filter(([, v]) => v < med).map(([d]) => done(B, d)));
          const v = r && verdict(r.diff, r.z);
          if (!r || !v) continue;
          edges.push({
            from: o.id, to: B.id, kind: 'sleep', s: clamp1(r.diff) * shrink(r.n), firm: v === 'firm',
            text: r.diff > 0
              ? `Cuando dormís bien (${meta.fmt(med)} o más), ${B.name} sale el ${pc(r.p1)}; cuando dormís menos, el ${pc(r.p2)}.`
              : `Curioso: cuando dormís más, ${B.name} sale menos (${pc(r.p1)} contra ${pc(r.p2)}).`,
          });
          any = true;
        }
      }
    }
    if (any) nodes.push(node);
  }

  // menos ruido: todas las sólidas y, de las dudosas, las más fuertes
  const firm = edges.filter((e) => e.firm);
  const maybe = edges.filter((e) => !e.firm).sort((a, b) => Math.abs(b.s) - Math.abs(a.s)).slice(0, Math.max(0, Math.round(nodes.length * 0.8) - firm.length));
  const shown = [...firm, ...maybe];

  // la ficha que conviene empujar: lo que arrastra directo + lo que arrastran esos (2 saltos)
  const out = (id: string, onlyFirm: boolean) => shown.filter((e) => e.from === id && e.s > 0 && (!onlyFirm || e.firm));
  const reach = (id: string, onlyFirm: boolean) => out(id, onlyFirm).reduce((s, e) => s + e.s + 0.6 * out(e.to, onlyFirm).filter((x) => x.to !== id).reduce((t, x) => t + x.s, 0), 0);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let key: LifeMap['key'];
  for (const onlyFirm of [true, false]) {
    const best = nodes.filter((n) => n.kind === 'habit').map((n) => ({ n, r: reach(n.id, onlyFirm) })).sort((a, b) => b.r - a.r)[0];
    if (best && best.r > 0) {
      const pulls = out(best.n.id, onlyFirm).sort((a, b) => b.s - a.s).map((e) => byId.get(e.to)!).filter(Boolean);
      const names = pulls.slice(0, 3).map((p) => (p.kind === 'outcome' ? `tu ${p.label.toLowerCase()}` : p.label));
      const list = names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
      key = { node: best.n, pulls, text: `${onlyFirm ? '' : 'Por ahora parece que '}${best.n.label} es tu primera ficha: cuando la empujás, ${pulls.length === 1 ? 'arrastra' : 'arrastran detrás'} ${list}.` };
      break;
    }
  }

  // cadena más fuerte desde la ficha
  let chain: MapNode[] | undefined;
  if (key) {
    let bestPath: string[] = [key.node.id];
    let bestScore = 0;
    const walk = (path: string[], score: number) => {
      if (path.length > 1 && score > bestScore) { bestScore = score; bestPath = path; }
      if (path.length >= 4) return;
      for (const e of shown.filter((x) => x.from === path.at(-1) && x.s > 0 && !path.includes(x.to))) walk([...path, e.to], score + e.s * (e.firm ? 1 : 0.6) + 0.02);
    };
    walk([key.node.id], 0);
    if (bestPath.length >= 3) chain = bestPath.map((id) => byId.get(id)!);
  }

  const brakes = shown.filter((e) => e.s < 0 && e.firm);
  const connected = new Set(shown.flatMap((e) => [e.from, e.to]));
  const islands = nodes.filter((n) => n.kind === 'habit' && !connected.has(n.id));
  const learning = logged < 21 || !firm.length;
  const headline = !habits.length ? 'Sin hábitos todavía'
    : !shown.length ? 'Todavía no aparecen conexiones'
      : key ? `Tu primera ficha: ${key.node.emoji} ${key.node.label}`
        : 'Así se conectan tus hábitos';
  return { nodes, edges: shown, days: logged, learning, key, chain, brakes, islands, headline };
}

/** Ubica los nodos con un modelo de fuerzas simple (determinístico). */
export function layoutMap(map: LifeMap, W: number, H: number): Record<string, { x: number; y: number }> {
  const n = map.nodes.length;
  const pos = map.nodes.map((nd, i) => {
    const a = (i / Math.max(1, n)) * Math.PI * 2;
    const r = nd.kind === 'outcome' ? 0.42 : 0.3;
    return { x: W / 2 + Math.cos(a) * W * r, y: H / 2 + Math.sin(a) * H * r };
  });
  const idx = new Map(map.nodes.map((nd, i) => [nd.id, i]));
  const deg = map.nodes.map((nd) => map.edges.filter((e) => e.from === nd.id || e.to === nd.id).length);
  const k = Math.sqrt((W * H) / Math.max(1, n)) * 0.9;
  for (let it = 0; it < 500; it++) {
    const temp = 14 * (1 - it / 500) + 0.5;
    const disp = pos.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const f = (k * k) / d;
      disp[i].x += (dx / d) * f; disp[i].y += (dy / d) * f;
      disp[j].x -= (dx / d) * f; disp[j].y -= (dy / d) * f;
    }
    for (const e of map.edges) {
      const i = idx.get(e.from)!, j = idx.get(e.to)!;
      const dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const f = ((d * d) / k) * (0.3 + Math.abs(e.s)) * 0.5;
      disp[i].x -= (dx / d) * f; disp[i].y -= (dy / d) * f;
      disp[j].x += (dx / d) * f; disp[j].y += (dy / d) * f;
    }
    for (let i = 0; i < n; i++) {
      // los sueltos no se van lejos: más gravedad hacia el centro
      const g = deg[i] ? 0.02 : 0.06;
      disp[i].x += (W / 2 - pos[i].x) * g * k / 4;
      disp[i].y += (H / 2 - pos[i].y) * g * k / 4;
      const d = Math.max(1, Math.hypot(disp[i].x, disp[i].y));
      pos[i].x += (disp[i].x / d) * Math.min(d, temp);
      pos[i].y += (disp[i].y / d) * Math.min(d, temp);
    }
  }
  // encajar en el lienzo
  const pad = 34;
  const xs = pos.map((p) => p.x), ys = pos.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const padX = 46;
  const sx = (W - padX * 2) / Math.max(1, x1 - x0), sy = (H - pad * 2 - 14) / Math.max(1, y1 - y0);
  const fit = map.nodes.map((_, i) => ({ x: n === 1 ? W / 2 : padX + (pos[i].x - x0) * sx, y: n === 1 ? H / 2 : pad + (pos[i].y - y0) * sy }));
  // que no se pisen (círculo + etiqueta)
  const minD = Math.min(70, Math.sqrt((W * H) / Math.max(1, n)) * 0.8);
  for (let it = 0; it < 120; it++) {
    let moved = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = fit[j].x - fit[i].x, dy = (fit[j].y - fit[i].y) * 1.3;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d >= minD) continue;
      const push = (minD - d) / 2;
      const ux = dx / d || 1, uy = dy / d;
      fit[i].x -= ux * push; fit[i].y -= uy * push;
      fit[j].x += ux * push; fit[j].y += uy * push;
      moved = true;
    }
    for (const q of fit) { q.x = Math.max(padX, Math.min(W - padX, q.x)); q.y = Math.max(pad - 6, Math.min(H - pad - 10, q.y)); }
    if (!moved) break;
  }
  const out: Record<string, { x: number; y: number }> = {};
  map.nodes.forEach((nd, i) => { out[nd.id] = fit[i]; });
  return out;
}
