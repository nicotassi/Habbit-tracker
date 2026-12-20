// Mis roles: quién querés ser (Hombre de fe, Esposo, Padre, Atleta, Profesional…).
// Cada hábito suma a uno o más roles; cada semana se ve cuánto fuiste cada uno
// y la app avisa cuando un rol queda descuidado varias semanas seguidas.
import type { AppData, Habit, Role } from './types';
import { activeHabits, entryOf, isDone, isScheduled, timesOn } from './stats';
import { addDays, diffDays, todayKey, weekStartOf } from './date';
import { activityOf, impactRanking, type Domain } from './impact';
import { orderOf } from './order';
import { detectPeople, peopleOf, type Person, type Relation } from './people';
import { metricValue } from './coach';

export const ROLE_PRESETS: (Role & { hint: string })[] = [
  { id: 'fe', name: 'Espiritual', emoji: '🙏', color: '#8b7fd1', hint: 'Oración, lectura, vida interior' },
  { id: 'esposo', name: 'Esposo', emoji: '💍', color: '#d16ba5', hint: 'Tiempo y cuidado de tu pareja' },
  { id: 'padre', name: 'Padre', emoji: '👨‍👧‍👦', color: '#d08a4a', hint: 'Presencia con tus hijos' },
  { id: 'atleta', name: 'Atleta', emoji: '💪', color: '#d4574a', hint: 'Entrenar, dormir, comer bien' },
  { id: 'profesional', name: 'Profesional', emoji: '💼', color: '#4ea3d9', hint: 'Trabajo y crecimiento' },
  { id: 'creativo', name: 'Creativo', emoji: '🎸', color: '#c9a227', hint: 'Música, fotografía, hobbies' },
  { id: 'amigo', name: 'Amigo', emoji: '🤝', color: '#3f8f7a', hint: 'Tus amistades' },
  { id: 'aprendiz', name: 'Aprendiz', emoji: '📚', color: '#5b6ee1', hint: 'Leer, estudiar, idiomas' },
];

const REL_ROLE: Record<Relation, string[]> = { hijo: ['padre'], pareja: ['esposo'], amigo: ['amigo'], familia: ['padre', 'esposo'] };
const DOMAIN_ROLE: Partial<Record<Domain, string>> = { espiritu: 'fe', cuerpo: 'atleta', sueno: 'atleta', nutricion: 'atleta', trabajo: 'profesional', aprendizaje: 'aprendiz', disfrute: 'creativo' };

/** Cuánto suma cada hábito a cada rol (1 = es de ese rol; 0,5 = también suma).
 *  Lo que hacés con alguien es primero de tu rol con esa persona: “Entrenar Benja” = Padre (y también Atleta). */
export function roleWeightsOf(h: Habit): Record<string, number> {
  const w: Record<string, number> = {};
  const ps = peopleOf(h);
  for (const p of ps) for (const r of REL_ROLE[p.relation]) w[r] = 1;
  const dom = activityOf(h);
  // lo "de la mente" que no es de Dios (leer un libro, estudiar) no es tu rol espiritual
  const act = dom === 'espiritu' && orderOf(h) !== 'dios' && /le[eé]r|libro|lectura|estudi/i.test(h.name) ? 'aprendiz' : DOMAIN_ROLE[dom];
  if (act && !w[act]) w[act] = ps.length ? 0.5 : 1;
  // una categoría de familia sin nombre de persona
  if (!ps.length && /famil|v[ií]ncul|hijos|pareja/i.test(h.category)) { w.padre = 1; w.esposo = 1; }
  if (!ps.length && /amig/i.test(h.category)) w.amigo = 1;
  return w;
}

/** A qué roles suma cada hábito: se deduce solo, por su tipo, su categoría y su nombre. */
export function autoRolesOf(h: Habit): string[] {
  return Object.keys(roleWeightsOf(h));
}

/** Los roles que aparecen en tus hábitos activos. */
export function detectedRoles(data: AppData): Role[] {
  const keys = new Set(activeHabits(data).flatMap(autoRolesOf));
  return ROLE_PRESETS.filter((r) => keys.has(r.id));
}

// ---------------- la semana de cada rol ----------------
// Cómo se calcula (sin IA, explicable):
// 1) Cada hábito tiene su meta de la SEMANA COMPLETA: "2 por semana" = 2; diario = los días que le tocan.
//    Su avance es hecho/meta (1 de 2 = 50%). Nada se infla por estar a principio de semana.
// 2) Aparte, "a esta altura": lo que ya tendría que estar hecho según los días que pasaron (sin contar hoy
//    si todavía no lo hiciste). Con eso se dice si vas al día, atrasado, o si ya no llegás.
// 3) El rol es el promedio de sus hábitos, pesado por la importancia de cada uno (no negociable / de tu
//    código / pilar según tus datos = 3, importante = 2, complemento = 1) y por cuánto es de ese rol
//    (1 = es del rol; ½ = también suma, como "Entrenar Benja" para Atleta). Cada hábito pesa por lo que
//    es, no por cuántas veces se repite: un hábito diario no tapa a uno de 2 por semana.

export type HabitPace = 'hecho' | 'al-dia' | 'hoy' | 'atrasado' | 'no-llega' | 'pendiente' | 'no-toca';
export interface RoleHabitWeek {
  habit: Habit;
  /** cuánto es de este rol: 1 o 0,5 */
  weight: number;
  /** importancia: 3 pilar/no negociable/código, 2 importante, 1 complemento */
  importance: number;
  impLabel: string;
  done: number;
  /** meta de la semana completa */
  target: number;
  /** lo que ya tendría que estar hecho a esta altura */
  due: number;
  /** días que quedan (incluye hoy) en que todavía se puede hacer */
  left: number;
  /** días que tocaban y ya pasaron sin hacerlo (hábitos de días fijos) */
  missed: number;
  /** hecho / meta (0..1) */
  progress: number;
  pace: HabitPace;
  /** compat: = progress */
  rate: number;
}
export interface RoleWeek {
  role: Role;
  /** avance de la semana, pesado por importancia (0..1); = progress */
  rate?: number;
  progress?: number;
  /** a esta altura: 1 = al día (0..1) */
  onTrack?: number;
  /** la semana ya terminó */
  complete: boolean;
  habits: RoleHabitWeek[];
  from: string;
  to: string;
  /** días de la semana en que viviste el rol (algo suyo hecho) */
  days: number;
  span: number;
}

export type Importance = Map<string, { w: number; label: string }>;

/** Importancia de cada hábito: lo que vos marcaste (no negociable, tu código) y lo que miden tus datos (pilar). */
export function importanceOf(data: AppData, today = todayKey()): Importance {
  const m: Importance = new Map();
  const code = new Set((data.settings.code?.items ?? []).flatMap((i) => i.habitIds));
  let ranking: ReturnType<typeof impactRanking> = [];
  try { ranking = impactRanking(data, today); } catch { /* sin datos */ }
  const tier = new Map(ranking.map((r) => [r.habit.id, r.tier]));
  for (const h of activeHabits(data)) {
    const t = tier.get(h.id);
    if (h.nonNegotiable) m.set(h.id, { w: 3, label: 'no negociable' });
    else if (code.has(h.id)) m.set(h.id, { w: 3, label: 'de tu código' });
    else if (t === 'pilar') m.set(h.id, { w: 3, label: 'clave para vos' });
    else if (t === 'importante') m.set(h.id, { w: 2, label: 'importante' });
    // en el orden de Dios, lo de Dios y lo de tu casa nunca es un complemento
    else if (orderOf(h) === 'dios' || orderOf(h) === 'casa') m.set(h.id, { w: 2, label: orderOf(h) === 'dios' ? 'importante · Dios' : 'importante · tu casa' });
    else m.set(h.id, { w: 1, label: 'complemento' });
  }
  return m;
}

/** Un hábito en una semana: meta, hecho, lo que ya debería estar y si va al día. */
export function habitWeek(data: AppData, h: Habit, weekStart: string, today = todayKey()): Omit<RoleHabitWeek, 'weight' | 'importance' | 'impLabel'> | undefined {
  let missed = 0;
  const end = addDays(weekStart, 6);
  const first = h.createdAt > weekStart ? h.createdAt : weekStart;
  if (first > end) return undefined;
  const days: string[] = [];
  for (let d = first; d <= end; d = addDays(d, 1)) days.push(d);
  const past = (d: string) => d < today; // días ya cerrados
  const doneOn = (d: string) => d <= today && isDone(h, entryOf(data.logs, d, h.id), d);
  let target = 0, done = 0, due = 0, left = 0;
  if (h.kind === 'avoid') {
    const upto = days.filter((d) => d <= today);
    target = upto.length; done = upto.filter(doneOn).length; due = target; left = 0;
  } else if (h.frequency.type === 'perWeek') {
    const times = timesOn(h, weekStart);
    target = Math.max(1, Math.round((times * days.length) / 7));
    done = Math.min(target, days.filter(doneOn).length);
    const elapsed = days.filter(past).length;
    due = (target * elapsed) / days.length;
    left = days.filter((d) => d >= today).length;
  } else {
    const sched = days.filter((d) => isScheduled(h, d) && !entryOf(data.logs, d, h.id)?.skipped);
    target = sched.length;
    const extra = days.filter((d) => !sched.includes(d) && doneOn(d)).length; // lo que hiciste de más
    done = Math.min(target, sched.filter(doneOn).length + extra);
    due = sched.filter(past).length;
    left = sched.filter((d) => d >= today && !doneOn(d)).length;
    missed = Math.max(0, sched.filter((d) => past(d) && !doneOn(d)).length - extra);
  }
  if (!target) return undefined;
  const dueNow = Math.min(target, due);
  const progress = Math.min(1, done / target);
  const todayDue = h.kind !== 'avoid' && h.frequency.type !== 'perWeek' && isScheduled(h, today) && today >= first && today <= end && !doneOn(today);
  const weekly = h.frequency.type === 'perWeek';
  const pace: HabitPace = done >= target ? 'hecho'
    : !weekly && h.kind !== 'avoid' ? (missed >= 1 ? 'atrasado' : todayDue ? 'hoy' : done === 0 && dueNow < 0.5 ? 'no-toca' : 'al-dia')
    : target - done > left ? 'no-llega'
    : dueNow - done >= 0.75 ? 'atrasado'
    : todayDue ? 'hoy'
    : done === 0 && dueNow < 0.5 ? (h.frequency.type === 'perWeek' ? 'pendiente' : 'no-toca')
    : 'al-dia';
  return { habit: h, done, target, due: Math.round(dueNow * 10) / 10, left, missed, progress, pace, rate: progress };
}

/** Cuánto fuiste cada rol en una semana. */
export function roleWeek(data: AppData, role: Role, weekStart: string, until?: string, imp: Importance = importanceOf(data, until)): RoleWeek {
  const today = until ?? addDays(weekStart, 7);
  const end = addDays(weekStart, 6);
  const to = today < end ? today : end;
  const complete = today > end;
  const habits = activeHabits(data).filter((h) => (roleWeightsOf(h)[role.id] ?? 0) > 0);
  const rows: RoleHabitWeek[] = [];
  const lived = new Set<string>();
  for (const h of habits) {
    const w = roleWeightsOf(h)[role.id] ?? 0;
    if (w >= 1 && h.kind !== 'avoid') for (let d = weekStart; d <= to; d = addDays(d, 1)) if (isDone(h, entryOf(data.logs, d, h.id), d)) lived.add(d);
    const hw = habitWeek(data, h, weekStart, complete ? addDays(end, 1) : today);
    if (!hw) continue;
    const i = imp.get(h.id) ?? { w: 1, label: 'complemento' };
    rows.push({ ...hw, weight: w, importance: i.w, impLabel: i.label });
  }
  const W = (r: RoleHabitWeek) => r.weight * r.importance;
  const tw = rows.reduce((s, r) => s + W(r), 0);
  const progress = tw ? rows.reduce((s, r) => s + r.progress * W(r), 0) / tw : undefined;
  // al día: solo lo que ya tendría que estar (o ya hiciste)
  const due = rows.filter((r) => r.due >= 0.5 || r.done > 0);
  const td = due.reduce((s, r) => s + W(r), 0);
  const onTrack = complete ? progress : td ? due.reduce((s, r) => s + Math.min(1, r.done / Math.max(r.due, 1)) * W(r), 0) / td : undefined;
  const order: Record<HabitPace, number> = { 'no-llega': 0, atrasado: 1, hoy: 2, pendiente: 3, 'no-toca': 4, 'al-dia': 5, hecho: 6 };
  return {
    role, rate: progress, progress, onTrack, complete,
    habits: rows.sort((a, b) => order[a.pace] - order[b.pace] || b.importance - a.importance),
    from: weekStart, to, days: lived.size, span: diffDays(to, weekStart) + 1,
  };
}

export interface RoleReport {
  role: Role;
  now: RoleWeek;
  /** semanas completas anteriores, de la más vieja a la más nueva */
  history: (number | undefined)[];
  /** semanas completas seguidas por debajo del 50% (contando la última) */
  lowStreak: number;
  trend: 'up' | 'down' | 'flat' | 'new';
}

export function rolesReport(data: AppData, today = todayKey(), weeks = 6): RoleReport[] {
  const roles = detectedRoles(data);
  const ws = data.settings.weekStart;
  const thisWeek = weekStartOf(today, ws);
  const imp = importanceOf(data, today);
  return roles.map((role) => {
    const now = roleWeek(data, role, thisWeek, today, imp);
    const history = Array.from({ length: weeks }, (_, i) => roleWeek(data, role, addDays(thisWeek, -7 * (weeks - i)), undefined, imp).progress);
    let lowStreak = 0;
    for (let i = history.length - 1; i >= 0; i--) { const v = history[i]; if (v !== undefined && v < 0.5) lowStreak++; else break; }
    const last = history.at(-1);
    const prev = history.at(-2);
    const trend = last === undefined || prev === undefined ? 'new' : last - prev >= 0.1 ? 'up' : prev - last >= 0.1 ? 'down' : 'flat';
    return { role, now, history, lowStreak, trend };
  });
}

/** Avisos de roles descuidados, con qué hábito lo levanta. */
export function neglectedRoles(reports: RoleReport[]): { r: RoleReport; text: string; habit?: Habit }[] {
  return reports.filter((r) => r.lowStreak >= 2).map((r) => {
    const weakest = [...r.now.habits].filter((x) => x.pace !== 'hecho').sort((a, b) => b.importance * b.weight - a.importance * a.weight)[0]?.habit;
    const lows = r.history.slice(-r.lowStreak).map((v) => `${Math.round((v ?? 0) * 100)}%`).join(', ');
    return {
      r, habit: weakest,
      text: `Hace ${r.lowStreak} semanas que tu rol de ${r.role.emoji} ${r.role.name} queda bajo (${lows}).${weakest ? ` Esta semana, ${weakest.emoji} ${weakest.name} es lo que más lo levanta.` : ''}`,
    };
  });
}

export const PACE_LABEL: Record<HabitPace, string> = { hecho: 'completo', 'al-dia': 'al día', hoy: 'toca hoy', atrasado: 'atrasado', 'no-llega': 'ya no llega', pendiente: 'por hacer', 'no-toca': 'todavía no toca' };
export const paceOfRole = (v?: number) => (v === undefined ? undefined : v >= 0.85 ? 'al día' : v >= 0.6 ? 'un poco atrasado' : 'atrasado');

/** "Vas al día como Esposo y Padre; atrasado como Espiritual". En la semana en curso compara cómo vas a esta
 *  altura (justo a mitad de semana); las semanas cerradas, lo que hiciste. */
export function rolesCompare(reports: RoleReport[], which: 'now' | 'last' = 'now'): string {
  const xs = reports
    .map((r) => ({ r, v: which === 'now' ? r.now.onTrack : r.history.at(-1) }))
    .filter((x): x is { r: RoleReport; v: number } => x.v !== undefined)
    .sort((a, b) => b.v - a.v);
  if (xs.length < 2) return '';
  const join = (ns: string[]) => (ns.length <= 1 ? ns.join('') : `${ns.slice(0, -1).join(', ')} y ${ns.at(-1)}`);
  if (which === 'now') {
    const ok = xs.filter((x) => x.v >= 0.85).map((x) => x.r.role.name);
    const mid = xs.filter((x) => x.v >= 0.6 && x.v < 0.85).map((x) => x.r.role.name);
    const behind = xs.filter((x) => x.v < 0.6).map((x) => x.r.role.name);
    if (ok.length === xs.length) return 'Vas al día en todos tus roles.';
    const parts = [ok.length ? `al día como ${join(ok)}` : '', mid.length ? `un poco atrás como ${join(mid)}` : '', behind.length ? `atrasado como ${join(behind)}` : ''].filter(Boolean);
    const txt = parts.join('; ');
    return `Vas ${txt}.`;
  }
  const hi = xs[0], lo = xs.at(-1)!;
  if (hi.v - lo.v < 0.15) return 'La semana pasada fuiste parejo en todos tus roles.';
  const top = xs.filter((x) => hi.v - x.v < 0.05).slice(0, 2).map((x) => x.r.role.name);
  const low = xs.filter((x) => x.v - lo.v < 0.05 && !top.includes(x.r.role.name)).slice(-2).map((x) => x.r.role.name);
  return `La semana pasada fuiste más ${join(top)} que ${join(low)}.`;
}

/** Lo concreto que falta en los roles atrasados: "Espiritual: Lectura profunda 0 de 3 (quedan 6 días)". */
export function rolesSentence(reports: RoleReport[], which: 'now' | 'last' = 'now'): string {
  if (which === 'last') {
    const xs = reports.map((r) => ({ r, v: r.history.at(-1) })).filter((x): x is { r: RoleReport; v: number } => x.v !== undefined).sort((a, b) => b.v - a.v);
    const parts = xs.map((x) => `${Math.round(x.v * 100)}% ${x.r.role.name}`);
    return parts.length ? `La semana pasada: ${parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`}.` : '';
  }
  const bits: string[] = [];
  for (const r of [...reports].sort((a, b) => (a.now.onTrack ?? 1) - (b.now.onTrack ?? 1))) {
    const miss = r.now.habits.filter((x) => (x.pace === 'atrasado' || x.pace === 'no-llega') && x.weight >= 1).slice(0, 2);
    if (!miss.length) continue;
    bits.push(`${r.role.name}: ${miss.map((x) => `${x.habit.name} ${x.done} de ${x.target}${x.missed ? ` (faltó ${x.missed} ${x.missed === 1 ? 'día' : 'días'})` : x.pace === 'no-llega' ? ' (ya no llega)' : ''}`).join(', ')}`);
    if (bits.length >= 3) break;
  }
  return bits.length ? `Lo que falta: ${bits.join(' · ')}.` : '';
}

// ---------------- análisis más profundo ----------------
// El orden de Dios aplicado a los roles: Espiritual → Esposo/Padre → Atleta → Profesional → lo demás.
const ROLE_RANK: Record<string, number> = { fe: 0, esposo: 1, padre: 1, atleta: 2, profesional: 3, aprendiz: 4, creativo: 4, amigo: 4 };
const RANK_LABEL = ['Dios', 'tu casa', 'tu cuerpo', 'tu trabajo', 'lo demás'];

export interface RoleInsight { id: string; icon: string; tone: 'good' | 'warn' | 'bad' | 'info'; title: string; text: string; weight: number; habit?: Habit }

/** Los días (de una lista) en que viviste el rol: algo que es de ese rol, hecho. */
function livedDays(data: AppData, roleId: string, days: string[]): Set<string> {
  const hs = activeHabits(data).filter((h) => h.kind !== 'avoid' && (roleWeightsOf(h)[roleId] ?? 0) >= 1);
  const out = new Set<string>();
  for (const d of days) if (hs.some((h) => d >= h.createdAt && isDone(h, entryOf(data.logs, d, h.id), d))) out.add(d);
  return out;
}

export interface PersonStat { person: Person; last7: number; last28: number; perWeek: number; lastDate?: string; since?: number; habits: Habit[] }

/** Con cada persona: cuántos días estuviste (con algo hecho con ella) y hace cuánto. */
export function peopleStats(data: AppData, today = todayKey()): PersonStat[] {
  const days28 = Array.from({ length: 28 }, (_, i) => addDays(today, -i));
  return detectPeople(data).map((person) => {
    const hs = person.habits.filter((h) => h.kind !== 'avoid');
    const withDays = days28.filter((d) => hs.some((h) => d >= h.createdAt && isDone(h, entryOf(data.logs, d, h.id), d)));
    let lastDate = withDays[0];
    if (!lastDate) for (let i = 28; i < 120 && !lastDate; i++) { const d = addDays(today, -i); if (hs.some((h) => isDone(h, entryOf(data.logs, d, h.id), d))) lastDate = d; }
    const created = hs.map((h) => h.createdAt).sort()[0] ?? today;
    const span = Math.max(1, Math.min(28, diffDays(today, created) + 1));
    const last28 = withDays.length;
    return { person, last7: withDays.filter((d) => d > addDays(today, -7)).length, last28, perWeek: (last28 / span) * 7, lastDate, since: lastDate ? diffDays(today, lastDate) : undefined, habits: hs };
  });
}

const pc = (v: number) => `${Math.round(v * 100)}%`;
const f1 = (v: number) => v.toFixed(1).replace('.', ',').replace(',0', '');

/** Lo que se ve en tus roles más allá del %: el orden, las personas, los roles que se pisan y cómo te hacen bien. */
export function rolesInsights(data: AppData, today = todayKey()): RoleInsight[] {
  const out: RoleInsight[] = [];
  const reports = rolesReport(data, today, 3);
  // 1) el orden: un rol de menos prioridad por encima de uno de más (últimas 2 semanas + esta)
  const avg = (r: RoleReport) => { const v = [...r.history.slice(-2)].filter((x): x is number => x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined; };
  let inv: { hi: RoleReport; lo: RoleReport; d: number; vh: number; vl: number } | undefined;
  for (const a of reports) for (const b of reports) {
    const ra = ROLE_RANK[a.role.id], rb = ROLE_RANK[b.role.id];
    if (ra === undefined || rb === undefined || ra <= rb || rb > 3) continue; // a = menos prioridad, b = más
    const va = avg(a), vb = avg(b);
    if (va === undefined || vb === undefined) continue;
    if (va - vb >= 0.25 && (!inv || va - vb > inv.d)) inv = { hi: a, lo: b, d: va - vb, vh: va, vl: vb };
  }
  if (inv) {
    const both = activeHabits(data).find((h) => (roleWeightsOf(h)[inv!.lo.role.id] ?? 0) >= 1 && (roleWeightsOf(h)[inv!.hi.role.id] ?? 0) > 0);
    out.push({ id: 'orden', icon: '⇅', tone: 'warn', weight: 80, habit: both, title: 'Tus roles están fuera de orden',
      text: `Estas semanas fuiste más ${inv.hi.role.name} (${pc(inv.vh)}) que ${inv.lo.role.name} (${pc(inv.vl)}): ${RANK_LABEL[ROLE_RANK[inv.hi.role.id]]} está yendo antes que ${RANK_LABEL[ROLE_RANK[inv.lo.role.id]]}, y el orden es al revés.${both ? ` ${both.emoji} ${both.name} suma a los dos: es la forma de levantar tu rol de ${inv.lo.role.name} sin soltar el otro.` : ''}` });
  }
  // 2) las personas
  const ps = peopleStats(data, today).filter((p) => p.person.relation !== 'amigo' || p.perWeek >= 0.5);
  for (const p of ps) {
    const who = p.person.relation === 'pareja' && p.person.key === 'pareja' ? 'tu esposa' : p.person.name;
    if (p.since !== undefined && p.since >= 7 && p.perWeek >= 0.7) {
      out.push({ id: `persona-${p.person.key}`, icon: p.person.relation === 'hijo' ? '👦' : p.person.relation === 'pareja' ? '💍' : '🫶', tone: p.since >= 10 ? 'bad' : 'warn', weight: 75 + Math.min(10, p.since - 7), habit: p.habits[0], title: `${who[0].toUpperCase()}${who.slice(1)} te necesita`,
        text: `Hace ${p.since} días que no hacés nada con ${who} (lo tuyo es ${f1(p.perWeek)} ${p.perWeek < 1.5 ? 'vez' : 'veces'} por semana).` });
    } else if (p.since === undefined && p.habits.length && diffDays(today, p.habits[0].createdAt) >= 10) {
      out.push({ id: `persona-${p.person.key}`, icon: '🫶', tone: 'warn', weight: 70, habit: p.habits[0], title: `Tiempo con ${who}`, text: `Todavía no marcaste nada con ${who}.` });
    }
  }
  const kids = ps.filter((p) => p.person.relation === 'hijo' && p.person.key !== 'hijos');
  if (kids.length >= 2) {
    const s = [...kids].sort((a, b) => b.last28 - a.last28);
    const top = s[0], low = s.at(-1)!;
    if (top.last28 - low.last28 >= 3 && top.last28 >= low.last28 * 1.8) {
      const only = low.habits.filter((h) => !top.habits.includes(h));
      out.push({ id: 'hijos-parejo', icon: '⚖', tone: 'warn', weight: 72, habit: only[0], title: 'Parejo con tus hijos',
        text: `En el último mes: ${top.last28} días con ${top.person.name} y ${low.last28} con ${low.person.name}.` });
    }
  }
  // 3) roles que se pisan: los días que cumplís todo lo de un rol, ¿se cae otro?
  const days = Array.from({ length: 42 }, (_, i) => addDays(today, -1 - i));
  const ids = reports.map((r) => r.role.id);
  const lived = new Map(ids.map((id) => [id, livedDays(data, id, days)]));
  let clash: { a: string; b: string; on: number; off: number; nOn: number } | undefined;
  for (const a of ['profesional', 'atleta', 'creativo', 'aprendiz']) for (const b of ['padre', 'esposo', 'fe']) {
    const la = lived.get(a), lb = lived.get(b);
    if (!la || !lb) continue;
    const on = days.filter((d) => la.has(d)), off = days.filter((d) => !la.has(d));
    if (on.length < 8 || off.length < 8) continue;
    const pOn = on.filter((d) => lb.has(d)).length / on.length, pOff = off.filter((d) => lb.has(d)).length / off.length;
    if (pOff - pOn >= 0.25 && (!clash || pOff - pOn > clash.off - clash.on)) clash = { a, b, on: pOn, off: pOff, nOn: on.length };
  }
  if (clash) {
    const name = (id: string) => reports.find((r) => r.role.id === id)?.role.name ?? id;
    out.push({ id: 'pisan', icon: '⚔', tone: 'warn', weight: 66, title: 'Un rol se está comiendo a otro',
      text: `Los días que sos ${name(clash.a)}, sos ${name(clash.b)} el ${pc(clash.on)} de las veces; los otros días, el ${pc(clash.off)}. Uno se está comiendo al otro.` });
  }
  // 4) qué rol te hace bien: ánimo los días que lo viviste vs los que no
  let best: { id: string; diff: number } | undefined;
  for (const id of ids) {
    const l = lived.get(id)!;
    const on: number[] = [], off: number[] = [];
    for (const d of days) { const m = metricValue(data, 'mood', d); if (m === undefined) continue; (l.has(d) ? on : off).push(m); }
    if (on.length < 6 || off.length < 6) continue;
    const diff = on.reduce((a, b) => a + b, 0) / on.length - off.reduce((a, b) => a + b, 0) / off.length;
    if (diff >= 0.4 && (!best || diff > best.diff)) best = { id, diff };
  }
  if (best) {
    const r = reports.find((x) => x.role.id === best!.id)!;
    out.push({ id: 'animo', icon: '☀', tone: 'good', weight: 40, title: `Ser ${r.role.name} te hace bien`, text: `Los días que sos ${r.role.name}, tu ánimo es ${f1(best.diff)} puntos más alto. No es solo deber: te hace bien.` });
  }
  // 5) cuántos días viviste cada rol esta semana (presencia, no solo %)
  for (const r of reports) {
    if ((r.role.id === 'padre' || r.role.id === 'esposo') && r.now.span >= 5 && r.now.days <= 1 && (r.now.onTrack ?? 1) < 0.6) {
      out.push({ id: `presencia-${r.role.id}`, icon: r.role.emoji, tone: 'warn', weight: 62, title: `Presencia como ${r.role.name}`, text: `Esta semana fuiste ${r.role.name} ${r.now.days === 0 ? 'ningún día' : 'un solo día'} de ${r.now.span}.` });
    }
  }
  // 6) descuidados varias semanas
  for (const n of neglectedRoles(rolesReport(data, today))) if (!out.some((o) => o.id === `presencia-${n.r.role.id}`)) out.push({ id: `desc-${n.r.role.id}`, icon: n.r.role.emoji, tone: 'warn', weight: 60, title: `Tu rol de ${n.r.role.name}, descuidado`, text: n.text, habit: n.habit });
  return out.sort((a, b) => b.weight - a.weight);
}
