// Peso de cada hábito en tu vida. Sin IA: combina dos fuentes.
// 1) Lo que se sabe del TIPO de hábito (dormir, moverse, la fe, la familia… pesan distinto), a partir de
//    tu categoría o, si no hay, del nombre. Es el punto de partida cuando todavía hay pocos datos.
// 2) Lo que MIDEN tus datos: qué pasa los días que lo hacés vs los que no, con el resto de tus hábitos,
//    tu ánimo, energía y estrés (ese día) y tu sueño y energía (al día siguiente).
// Cuantos más días comparables hay, más pesa lo medido y menos lo estimado.
import type { AppData, Habit } from './types';
import { activeHabits, countsForDay, dayStats, entryOf, isDone, isScheduled, mean, weekCount } from './stats';
import { addDays, range, todayKey, weekStartOf } from './date';
import { METRICS, metricValue, type MetricKey } from './coach';
import { effectiveTimeOfDay } from './schedule';
import { peopleOf } from './people';

export type Domain = 'sueno' | 'cuerpo' | 'espiritu' | 'vinculos' | 'nutricion' | 'digital' | 'vicios' | 'trabajo' | 'aprendizaje' | 'disfrute' | 'finanzas' | 'orden' | 'otro';

export const DOMAINS: Record<Domain, { label: string; icon: string; prior: number; role: string }> = {
  sueno: { label: 'descanso', icon: '😴', prior: 85, role: 'es la base de tu energía, tu ánimo y tu fuerza de voluntad' },
  cuerpo: { label: 'cuerpo', icon: '💪', prior: 80, role: 'mueve tu energía, tu ánimo y tu sueño' },
  espiritu: { label: 'vida interior', icon: '🙏', prior: 78, role: 'ordena la mente, baja el estrés y le da sentido al día' },
  vinculos: { label: 'vínculos', icon: '🫶', prior: 68, role: 'sostiene el ánimo y es lo que más pesa a largo plazo' },
  vicios: { label: 'cosas a evitar', icon: '🚫', prior: 70, role: 'cuando se cuela, arrastra el sueño, el ánimo y el resto del día' },
  nutricion: { label: 'alimentación', icon: '🥗', prior: 62, role: 'impacta en tu energía de todos los días' },
  digital: { label: 'pantallas', icon: '📵', prior: 60, role: 'protege tu sueño y tu atención' },
  trabajo: { label: 'trabajo', icon: '💼', prior: 55, role: 'empuja tus resultados' },
  aprendizaje: { label: 'aprendizaje', icon: '📚', prior: 52, role: 'es crecimiento a largo plazo' },
  disfrute: { label: 'disfrute', icon: '🎸', prior: 50, role: 'te recarga y levanta el ánimo' },
  finanzas: { label: 'finanzas', icon: '💰', prior: 45, role: 'te da tranquilidad a largo plazo' },
  orden: { label: 'orden', icon: '🧹', prior: 42, role: 'te saca ruido de la cabeza' },
  otro: { label: 'otros', icon: '🌱', prior: 48, role: 'suma a tu rutina' },
};

const BY_CATEGORY: [RegExp, Domain][] = [
  [/sue[ñn]o|descans|dormir/i, 'sueno'],
  [/f[ií]sic|salud|deport|cuerpo|entren|fitness/i, 'cuerpo'],
  [/espirit|fe\b|relig|oraci|mente|medit|alma/i, 'espiritu'],
  [/famil|v[ií]ncul|pareja|amig|hijos|social/i, 'vinculos'],
  [/aliment|nutric|comida|dieta/i, 'nutricion'],
  [/trabaj|carrera|negocio|laboral|empresa|ventas/i, 'trabajo'],
  [/aprend|estudi|educa|idioma|formaci/i, 'aprendizaje'],
  [/ocio|hobby|hobbie|creativ|arte|m[uú]sica|disfrut|diversi/i, 'disfrute'],
  [/finan|dinero|plata|ahorr/i, 'finanzas'],
  [/hogar|casa|orden|limpi/i, 'orden'],
];
const BY_NAME: [RegExp, Domain][] = [
  [/dorm|sue[ñn]o|acost|siesta/i, 'sueno'],
  [/fumar|alcohol|porno|apuesta|vape|cigarr|droga/i, 'vicios'],
  [/pantalla|celular|redes|tele\b|series|instagram|tiktok/i, 'digital'],
  [/medit|orar|oraci|rez|biblia|respir|mindful|gratitud|diario|journal|misa|devocional/i, 'espiritu'],
  [/hiit|entren|gym|gimnas|correr|running|camin|pasos|yoga|pesas|calistenia|muay|box|nad|bici|cardio|crossfit|pilates|estir|f[uú]tbol|deporte|ejercicio/i, 'cuerpo'],
  [/famil|amig|pareja|hijo|esposa|novi|mam[aá]|pap[aá]|querid|juntos/i, 'vinculos'],
  [/agua|comer|comida|az[uú]car|verdura|fruta|ayuno|dieta|cocinar|prote[ií]na/i, 'nutricion'],
  [/leer|libro|lectura|estudi|ingl[eé]s|idioma|curso|aprend/i, 'aprendizaje'],
  [/trabaj|llamad|reuni|planific|foco|proyecto|mail|cliente|venta|demo\b/i, 'trabajo'],
  [/guitarra|piano|m[uú]sica|foto|dibuj|pint|escrib|cantar|jugar/i, 'disfrute'],
  [/ahorr|gast|finanz|invert|presupuesto/i, 'finanzas'],
  [/orden|limpi|lavar|cama|casa/i, 'orden'],
];

/** El tipo de hábito. Si lo hacés con alguien (tu esposa, tus hijos, un amigo), es primero un vínculo;
 *  si no, según tu categoría (la elegiste vos) y, si no hay, por el nombre. */
export function domainOf(h: Habit): Domain {
  if (h.kind !== 'avoid' && peopleOf(h).length) return 'vinculos';
  return activityOf(h);
}

/** La actividad en sí, sin mirar con quién (entrenar con Benja → cuerpo). */
export function activityOf(h: Habit): Domain {
  if (h.category && !/^general$/i.test(h.category)) for (const [re, d] of BY_CATEGORY) if (re.test(h.category)) return d;
  for (const [re, d] of BY_NAME) if (re.test(h.name)) return d;
  return h.kind === 'avoid' ? 'vicios' : 'otro';
}

export interface Effect { key: string; text: string; /** -1..1, positivo = bueno para vos */ v: number }

export type Tier = 'pilar' | 'importante' | 'complemento';
export const TIER_LABEL: Record<Tier, string> = { pilar: 'Pilar', importante: 'Importante', complemento: 'Complemento' };

export interface HabitImpact {
  habit: Habit;
  domain: Domain;
  score: number;
  tier: Tier;
  prior: number;
  measured?: number;
  /** 0..1: cuánto del puntaje sale de tus datos */
  confidence: number;
  daysWith: number;
  daysWithout: number;
  /** cumplimiento de las últimas 4 semanas (0..1) */
  rate: number;
  effects: Effect[];
  warnings: Effect[];
  /** diferencia en el % del resto de los hábitos (para estimar ganancias) */
  ripple?: number;
  summary: string;
  basis: string;
}

const WINDOW = 60;
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
const f1 = (v: number) => v.toFixed(1).replace('.', ',');
const sd = (xs: number[]) => { if (xs.length < 2) return 0; const m = mean(xs); return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)); };

/** t de Welch: qué tan lejos del azar está la diferencia (|t| ≥ 2 ≈ difícil que sea casualidad). */
function tStat(a: number[], b: number[], floor: number) {
  const se = Math.sqrt(Math.max(sd(a) ** 2, (floor / 2) ** 2) / a.length + Math.max(sd(b) ** 2, (floor / 2) ** 2) / b.length);
  return se ? (mean(a) - mean(b)) / se : 0;
}
/** Peso de una diferencia según su solidez estadística. */
const trust = (t: number) => (Math.abs(t) >= 2 ? 1 : Math.abs(t) >= 1.5 ? 0.5 : 0.15);

function cohen(a: number[], b: number[], floor: number) {
  const pooled = Math.sqrt(((a.length - 1) * sd(a) ** 2 + (b.length - 1) * sd(b) ** 2) / Math.max(1, a.length + b.length - 2)) || floor;
  return (mean(a) - mean(b)) / Math.max(pooled, floor / 2);
}

/** Cumplimiento reciente: por día agendado, o por semana para "N por semana". */
export function recentRate(data: AppData, h: Habit, today = todayKey()): number {
  const ws = data.settings.weekStart;
  if (h.frequency.type === 'perWeek') {
    const times = h.frequency.times;
    const weeks = [1, 2, 3, 4].map((i) => addDays(weekStartOf(today, ws), -7 * i)).filter((w) => w >= h.createdAt);
    if (!weeks.length) {
      // todavía no hay semanas completas: lo hecho contra lo esperable en los días que lleva
      const ds = range(h.createdAt > addDays(today, -13) ? h.createdAt : addDays(today, -13), today);
      const n = ds.filter((d) => isDone(h, entryOf(data.logs, d, h.id), d)).length;
      return Math.min(1, n / Math.max(1, (times * ds.length) / 7));
    }
    return mean(weeks.map((w) => Math.min(1, weekCount(h, data.logs, w, ws) / times)));
  }
  const days = range(addDays(today, -28), addDays(today, -1)).filter((d) => isScheduled(h, d) && !entryOf(data.logs, d, h.id)?.skipped);
  if (!days.length) return isDone(h, entryOf(data.logs, today, h.id), today) ? 1 : 0;
  return days.filter((d) => isDone(h, entryOf(data.logs, d, h.id), d)).length / days.length;
}

function priorOf(h: Habit, domain: Domain, today: string): number {
  let p = DOMAINS[domain].prior;
  if (h.nonNegotiable) p += 12; // lo marcaste vos como lo más importante
  if (h.frequency.type === 'daily') p += 4;
  if (effectiveTimeOfDay(h, today) === 'morning') p += 4; // lo de la mañana marca el tono del día
  if (h.why?.trim()) p += 3;
  return Math.min(95, p);
}

const SAME: { k: MetricKey; label: string }[] = [
  { k: 'mood', label: 'ánimo' }, { k: 'energy', label: 'energía' }, { k: 'moodStress', label: 'estrés' },
  { k: 'watchStress', label: 'estrés del reloj' }, { k: 'bodyBattery', label: 'energía del reloj' },
];
const NEXT: { k: MetricKey; label: string }[] = [
  { k: 'sleep', label: 'sueño' }, { k: 'sleepScore', label: 'puntaje de sueño' }, { k: 'mood', label: 'ánimo' }, { k: 'energy', label: 'energía' },
];

export function habitImpact(data: AppData, h: Habit, today = todayKey()): HabitImpact {
  const domain = domainOf(h);
  const prior = priorOf(h, domain, today);
  const all = activeHabits(data);
  const others = all.filter((x) => x.id !== h.id);
  const days = range(addDays(today, -WINDOW), addDays(today, -1)).filter((d) => isScheduled(h, d) && !entryOf(data.logs, d, h.id)?.skipped);
  const isOn = (d: string) => isDone(h, entryOf(data.logs, d, h.id), d);
  const on = days.filter(isOn);
  const off = days.filter((d) => !isOn(d));
  const m = Math.min(on.length, off.length);
  const shrink = (n: number) => n / (n + 5);

  const effects: Effect[] = [];
  const comp = { ripple: [] as number[], same: [] as number[], next: [] as number[] };

  // efecto dominó sobre el resto de tus hábitos (mismo día)
  let ripple: number | undefined;
  if (others.length) {
    const rate = (d: string) => { const s = dayStats(data, d, others); return s.total ? s.rate : undefined; };
    const a = on.map(rate).filter((v): v is number => v !== undefined);
    const b = off.map(rate).filter((v): v is number => v !== undefined);
    if (a.length >= 3 && b.length >= 3) {
      ripple = mean(a) - mean(b);
      const t = tStat(a, b, 0.1);
      const v = clamp1(ripple / 0.25) * shrink(Math.min(a.length, b.length)) * trust(t);
      comp.ripple.push(v);
      const pts = Math.round(Math.abs(ripple) * 100);
      if (pts >= 8 && Math.abs(t) >= (ripple < 0 ? 2.8 : 2.2)) effects.push({ key: 'ripple', v, text: `cumplís ${pts}% ${ripple > 0 ? 'más' : 'menos'} del resto de tus hábitos` });
    }
    // y al día siguiente
    const nextA = on.map((d) => rate(addDays(d, 1))).filter((v, i): v is number => v !== undefined && addDays(on[i], 1) < today);
    const nextB = off.map((d) => rate(addDays(d, 1))).filter((v, i): v is number => v !== undefined && addDays(off[i], 1) < today);
    if (nextA.length >= 3 && nextB.length >= 3) {
      const diff = mean(nextA) - mean(nextB);
      const t = tStat(nextA, nextB, 0.1);
      const v = clamp1(diff / 0.25) * shrink(Math.min(nextA.length, nextB.length)) * trust(t);
      comp.next.push(v);
      if (Math.abs(diff) >= 0.12 && Math.abs(t) >= (diff < 0 ? 2.8 : 2.2)) effects.push({ key: 'next-ripple', v, text: `al día siguiente cumplís ${Math.round(Math.abs(diff) * 100)}% ${diff > 0 ? 'más' : 'menos'}` });
    }
  }

  const measure = (list: { k: MetricKey; label: string }[], lag: 0 | 1, bucket: number[]) => {
    for (const { k, label } of list) {
      const val = (d: string) => { const t = lag ? addDays(d, 1) : d; return t > today ? undefined : metricValue(data, k, t); };
      const a = on.map(val).filter((v): v is number => v !== undefined);
      const b = off.map(val).filter((v): v is number => v !== undefined);
      if (a.length < 3 || b.length < 3) continue;
      const meta = METRICS[k];
      const sign = meta.higherIsBetter ? 1 : -1;
      const d = cohen(a, b, meta.minDiff) * sign;
      const t = tStat(a, b, meta.minDiff);
      const v = clamp1(d / 1.2) * shrink(Math.min(a.length, b.length)) * trust(t);
      bucket.push(v);
      const diff = mean(a) - mean(b);
      if (Math.abs(d) < 0.4 || Math.abs(diff) < meta.minDiff * 0.6 || Math.abs(t) < (d < 0 ? 2.8 : 2.2)) continue;
      const more = diff > 0;
      const text = k === 'sleep'
        ? `esa noche dormís ${Math.round(Math.abs(diff) * 60)} min ${more ? 'más' : 'menos'}`
        : `${lag ? 'al día siguiente ' : ''}${label} ${meta.fmt(mean(a))} vs ${meta.fmt(mean(b))}`;
      effects.push({ key: `${lag}-${k}`, v, text: k === 'moodStress' || k === 'watchStress' ? `${lag ? 'al día siguiente ' : ''}${more ? 'más' : 'menos'} estrés (${meta.fmt(mean(a))} vs ${meta.fmt(mean(b))})` : text });
    }
  };
  measure(SAME, 0, comp.same);
  measure(NEXT, 1, comp.next);

  const parts: [number[], number][] = [[comp.ripple, 0.4], [comp.same, 0.35], [comp.next, 0.25]];
  const used = parts.filter(([xs]) => xs.length);
  let measured: number | undefined;
  if (used.length) {
    const w = used.reduce((s, [, wt]) => s + wt, 0);
    // en cada grupo cuentan sus dos efectos más fuertes (si no, un efecto real se diluye entre métricas que no cambian)
    const strongest = (xs: number[]) => mean([...xs].sort((x, y) => Math.abs(y) - Math.abs(x)).slice(0, 2));
    const avg = used.reduce((s, [xs, wt]) => s + strongest(xs) * wt, 0) / w;
    measured = 50 + 50 * avg * 1.6; // los efectos reales suelen ser chicos: se estira la escala
    measured = Math.max(5, Math.min(98, measured));
  }
  const confidence = measured === undefined ? 0 : m / (m + 8);
  const score = Math.round(measured === undefined ? prior : confidence * measured + (1 - confidence) * prior);
  const tier: Tier = score >= 70 ? 'pilar' : score >= 55 ? 'importante' : 'complemento';
  const rate = recentRate(data, h, today);

  const good = effects.filter((e) => e.v > 0).sort((a, b) => b.v - a.v);
  const warnings = effects.filter((e) => e.v < 0).sort((a, b) => a.v - b.v);
  const dom = DOMAINS[domain];
  let summary: string;
  if (good.length && confidence >= 0.25) summary = `Cuando lo hacés, ${good.slice(0, 3).map((e) => e.text).join(', ')}.`;
  else if (off.length === 0 && on.length >= 8) summary = `Lo cumplís siempre, así que no puedo medir qué pasa sin él (¡buena señal!). Por ser de ${dom.label}, ${dom.role}.`;
  else if (confidence >= 0.45) summary = `En tus datos no se nota que cambie mucho tu día. Igual, por ser de ${dom.label}, ${dom.role}.`;
  else summary = `Por ser de ${dom.label}, ${dom.role}.`;
  if (warnings.length) summary += ` Ojo: ${warnings[0].text}.`;
  const basis = confidence >= 0.55 ? `Medido con tus datos · ${on.length} días con y ${off.length} sin`
    : confidence > 0.2 ? `Mitad medido, mitad estimado por el tipo de hábito · ${on.length} días con y ${off.length} sin`
    : 'Estimado por el tipo de hábito: todavía hay pocos días para medirlo';

  return { habit: h, domain, score, tier, prior, measured, confidence, daysWith: on.length, daysWithout: off.length, rate, effects: good, warnings, ripple, summary, basis };
}

/** Todos tus hábitos, del que más pesa al que menos. Pilar = puntaje alto y entre los primeros (no todo puede ser pilar). */
export function impactRanking(data: AppData, today = todayKey()): HabitImpact[] {
  const list = activeHabits(data).map((h) => habitImpact(data, h, today)).sort((a, b) => b.score - a.score);
  const maxPillars = Math.max(2, Math.ceil(list.length * 0.3));
  const maxImportant = Math.max(3, Math.ceil(list.length * 0.65));
  list.forEach((r, i) => { r.tier = r.score >= 70 && i < maxPillars ? 'pilar' : r.score >= 52 && i < maxImportant ? 'importante' : 'complemento'; });
  return list;
}

/** Tu mayor palanca: pesa mucho y hoy se cumple poco. Con una estimación de lo que ganarías. */
export function leverageOf(data: AppData, ranking: HabitImpact[], today = todayKey()): { imp: HabitImpact; gain?: string } | null {
  const cands = ranking.filter((x) => x.score >= 55 && x.rate < 0.75 && x.habit.createdAt <= addDays(today, -7) && x.habit.kind !== 'time');
  if (!cands.length) return null;
  const best = cands.sort((a, b) => b.score * (1 - b.rate) - a.score * (1 - a.rate))[0];
  let gain: string | undefined;
  if (best.ripple !== undefined && best.ripple > 0.05 && best.confidence >= 0.3) {
    const perWeekDays = best.habit.frequency.type === 'perWeek' ? best.habit.frequency.times : best.habit.frequency.type === 'weekdays' ? best.habit.frequency.days.length : 7;
    const extraDays = Math.max(1, Math.round((0.8 - best.rate) * perWeekDays));
    const othersPerDay = mean(range(addDays(today, -14), addDays(today, -1)).map((d) => activeHabits(data).filter((x) => x.id !== best.habit.id && countsForDay(x, data.logs, d, data.settings.weekStart)).length)) || 0;
    const more = Math.round(extraDays * best.ripple * othersPerDay);
    if (more >= 1) gain = `Si lo hacés ${extraDays} ${extraDays === 1 ? 'día' : 'días'} más por semana, calculo unos ${more} hábitos más cumplidos por semana${best.effects.some((e) => /ánimo|energía/.test(e.text)) ? ' y mejor ánimo esos días' : ''}.`;
  }
  return { imp: best, gain };
}

/* ---------- Por tipo de hábito ---------- */

export interface Group { key: string; label: string; icon: string; rate: number; n: number; habits: number; weight?: number }
export interface TypeAnalysis { categories: Group[]; moments: Group[]; frequency: Group[]; notes: string[] }

const MOMENT: Record<string, { label: string; icon: string }> = {
  morning: { label: 'Mañana', icon: '🌅' }, afternoon: { label: 'Tarde', icon: '☀️' }, evening: { label: 'Noche', icon: '🌙' }, any: { label: 'Sin horario', icon: '🕒' },
};

export function typeAnalysis(_data: AppData, ranking: HabitImpact[], today = todayKey()): TypeAnalysis {
  // cada hábito aporta su propio cumplimiento (los de "N por semana" se miden por semana, no por día)
  const acc = new Map<string, { label: string; icon: string; rates: number[]; w: number[] }>();
  const add = (group: string, key: string, label: string, icon: string, rate: number, w: number) => {
    const id = `${group}:${key}`;
    if (!acc.has(id)) acc.set(id, { label, icon, rates: [], w: [] });
    acc.get(id)!.rates.push(rate); acc.get(id)!.w.push(w);
  };
  for (const r of ranking) {
    const h = r.habit;
    if (h.createdAt > addDays(today, -3)) continue;
    const cat = h.category?.trim() || 'General';
    add('cat', cat.toLowerCase(), cat, DOMAINS[r.domain].icon, r.rate, r.score);
    const mo = effectiveTimeOfDay(h, today);
    add('mom', mo, MOMENT[mo].label, MOMENT[mo].icon, r.rate, r.score);
    const fq = h.frequency.type === 'perWeek' ? 'perWeek' : h.kind === 'avoid' ? 'avoid' : 'daily';
    add('frq', fq, fq === 'perWeek' ? 'Veces por semana' : fq === 'avoid' ? 'Para evitar' : 'Diarios o días fijos', fq === 'perWeek' ? '🔁' : fq === 'avoid' ? '🚫' : '📅', r.rate, r.score);
  }
  const list = (group: string): Group[] => [...acc.entries()].filter(([k]) => k.startsWith(group + ':')).map(([k, g]) => ({
    key: k, label: g.label, icon: g.icon, rate: mean(g.rates), n: g.rates.length, habits: g.rates.length, weight: Math.round(mean(g.w)),
  })).sort((a, b) => b.rate - a.rate);
  const categories = list('cat');
  const moments = list('mom');
  const frequency = list('frq');

  const notes: string[] = [];
  // con pocos días, las diferencias entre grupos son casualidad: mejor no sacar conclusiones
  if (Math.max(0, ...ranking.map((r) => r.daysWith + r.daysWithout)) < 12) return { categories, moments, frequency, notes };
  const pc = (r: number) => `${Math.round(r * 100)}%`;
  if (categories.length >= 2) {
    const best = categories[0];
    const worst = categories[categories.length - 1];
    if (best.rate - worst.rate >= 0.15) notes.push(`${best.icon} ${best.label} es lo que mejor sostenés (${pc(best.rate)}); ${worst.icon} ${worst.label} lo que más se te cae (${pc(worst.rate)}).`);
    const heavy = [...categories].filter((c) => c.habits >= 1).sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))[0];
    if (heavy && heavy.rate < 0.6) notes.push(`Ojo: ${heavy.icon} ${heavy.label} es lo que más pesa en tu vida y lo venís cumpliendo el ${pc(heavy.rate)}. Ahí está tu mayor oportunidad.`);
    else if (heavy) notes.push(`Lo que más pesa en tu vida es ${heavy.icon} ${heavy.label}, y lo venís cuidando (${pc(heavy.rate)}).`);
  }
  const named = moments.filter((m) => m.key !== 'mom:any');
  if (named.length >= 2) {
    const b = named[0], w = named[named.length - 1];
    if (b.rate - w.rate >= 0.15) notes.push(`Lo de la ${b.label.toLowerCase()} te sale mucho mejor (${pc(b.rate)}) que lo de la ${w.label.toLowerCase()} (${pc(w.rate)}). Cuando puedas, mové lo importante a la ${b.label.toLowerCase()}.`);
  }
  const fd = frequency.find((f) => f.key === 'frq:daily');
  const fw = frequency.find((f) => f.key === 'frq:perWeek');
  if (fd && fw && Math.abs(fd.rate - fw.rate) >= 0.15) notes.push(fw.rate > fd.rate
    ? `Los hábitos de "N por semana" te funcionan mejor (${pc(fw.rate)}) que los diarios (${pc(fd.rate)}). Si alguno diario te cuesta, probá pasarlo a 4 o 5 por semana.`
    : `Los diarios te salen mejor (${pc(fd.rate)}) que los de "N por semana" (${pc(fw.rate)}): sin día fijo se postergan. Probá asignarles días concretos.`);
  return { categories, moments, frequency, notes };
}

export const fmtScore = (v: number) => String(Math.round(v));
export { f1 };
