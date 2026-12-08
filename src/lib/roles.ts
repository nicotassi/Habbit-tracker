// Mis roles: quién querés ser (Hombre de fe, Esposo, Padre, Atleta, Profesional…).
// Cada hábito suma a uno o más roles; cada semana se ve cuánto fuiste cada uno
// y la app avisa cuando un rol queda descuidado varias semanas seguidas.
import type { AppData, Habit, Role } from './types';
import { activeHabits, entryOf, isDone, isScheduled, timesOn } from './stats';
import { addDays, diffDays, todayKey, weekStartOf } from './date';
import { activityOf, type Domain } from './impact';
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
  const act = DOMAIN_ROLE[activityOf(h)];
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

export interface RoleHabitWeek { habit: Habit; rate: number; done: number; expected: number; weight: number; /** todavía no toca esta semana (y no lo hiciste): no cuenta para el % */ early?: boolean }
export interface RoleWeek { role: Role; rate?: number; habits: RoleHabitWeek[]; from: string; to: string; /** días de la semana en que viviste el rol (algo suyo hecho) */ days: number; span: number }

/** Cuánto fuiste cada rol en una semana (hasta `until` si es la semana en curso). */
export function roleWeek(data: AppData, role: Role, weekStart: string, until?: string): RoleWeek {
  const to = until && until < addDays(weekStart, 6) ? until : addDays(weekStart, 6);
  const habits = activeHabits(data).filter((h) => (roleWeightsOf(h)[role.id] ?? 0) > 0);
  const rows: RoleHabitWeek[] = [];
  const wOf = (h: Habit) => roleWeightsOf(h)[role.id] ?? 0;
  const lived = new Set<string>();
  for (const h of habits) if (wOf(h) >= 1 && h.kind !== 'avoid') for (let d = weekStart; d <= to; d = addDays(d, 1)) if (isDone(h, entryOf(data.logs, d, h.id), d)) lived.add(d);
  for (const h of habits) {
    let done = 0;
    let expected = 0;
    if (h.frequency.type === 'perWeek') {
      for (let d = weekStart; d <= to; d = addDays(d, 1)) if (isDone(h, entryOf(data.logs, d, h.id), d)) done++;
      // semana en curso: lo esperable hasta hoy, proporcional a los días que pasaron
      const days = Math.min(7, diffDays(to, weekStart) + 1);
      const fromCreated = h.createdAt > weekStart ? Math.max(0, diffDays(to, h.createdAt) + 1) : days;
      expected = (timesOn(h, weekStart) * fromCreated) / 7;
      // a principio de semana todavía no toca: si ya lo hiciste cuenta entero, si no, no cuenta en contra
      if (expected < 0.5 && !done) { rows.push({ habit: h, done, expected: Math.round(expected * 10) / 10, rate: 0, weight: wOf(h), early: true }); continue; }
      rows.push({ habit: h, done, expected: Math.round(expected * 10) / 10, rate: Math.min(1, done / Math.max(expected, 0.5)), weight: wOf(h) });
      continue;
    }
    for (let d = weekStart; d <= to; d = addDays(d, 1)) {
      const e = entryOf(data.logs, d, h.id);
      if (!isScheduled(h, d) || e?.skipped) {
        // un extra en un día que no le tocaba también suma (sin pasar del 100%)
        if (d >= h.createdAt && isDone(h, e, d) && h.kind !== 'avoid') done++;
        continue;
      }
      expected++;
      if (isDone(h, e, d)) done++;
    }
    if (!expected) continue;
    rows.push({ habit: h, done, expected, rate: Math.min(1, done / expected), weight: wOf(h) });
  }
  // los no negociables pesan el doble; lo que solo "también suma" al rol, la mitad
  const w = (r: RoleHabitWeek) => (r.habit.nonNegotiable ? 2 : 1) * r.weight;
  const counted = rows.filter((r) => !r.early);
  const tw = counted.reduce((s, r) => s + w(r), 0);
  return { role, rate: tw ? counted.reduce((s, r) => s + r.rate * w(r), 0) / tw : undefined, habits: rows.sort((a, b) => a.rate - b.rate), from: weekStart, to, days: lived.size, span: diffDays(to, weekStart) + 1 };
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
  return roles.map((role) => {
    const now = roleWeek(data, role, thisWeek, today);
    const history = Array.from({ length: weeks }, (_, i) => roleWeek(data, role, addDays(thisWeek, -7 * (weeks - i))).rate);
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
    const weakest = r.now.habits[0]?.habit;
    const lows = r.history.slice(-r.lowStreak).map((v) => `${Math.round((v ?? 0) * 100)}%`).join(', ');
    return {
      r, habit: weakest,
      text: `Hace ${r.lowStreak} semanas que tu rol de ${r.role.emoji} ${r.role.name} queda bajo (${lows}).${weakest ? ` Esta semana, ${weakest.emoji} ${weakest.name} es lo que más lo levanta.` : ''}`,
    };
  });
}

/** "Esta semana estás siendo más Atleta que Espiritual". */
export function rolesCompare(reports: RoleReport[], which: 'now' | 'last' = 'now'): string {
  const xs = reports
    .map((r) => ({ r, v: which === 'now' ? r.now.rate : r.history.at(-1) }))
    .filter((x): x is { r: RoleReport; v: number } => x.v !== undefined)
    .sort((a, b) => b.v - a.v);
  if (xs.length < 2) return '';
  const hi = xs[0], lo = xs.at(-1)!;
  const when = which === 'now' ? 'Esta semana estás siendo' : 'La semana pasada fuiste';
  if (hi.v - lo.v < 0.15) return `${when} parejo en todos tus roles.`;
  const join = (ns: string[]) => (ns.length <= 1 ? ns.join('') : `${ns.slice(0, -1).join(', ')} y ${ns.at(-1)}`);
  const top = xs.filter((x) => hi.v - x.v < 0.05).slice(0, 2).map((x) => x.r.role.name);
  const low = xs.filter((x) => x.v - lo.v < 0.05 && !top.includes(x.r.role.name)).slice(-2).map((x) => x.r.role.name);
  return `${when} más ${join(top)} que ${join(low)}.`;
}

/** "Esta semana fuiste 90% Atleta, 45% Esposo". */
export function rolesSentence(reports: RoleReport[], which: 'now' | 'last' = 'now'): string {
  const xs = reports
    .map((r) => ({ r, v: which === 'now' ? r.now.rate : r.history.at(-1) }))
    .filter((x): x is { r: RoleReport; v: number } => x.v !== undefined)
    .sort((a, b) => b.v - a.v);
  if (!xs.length) return '';
  const parts = xs.map((x) => `${Math.round(x.v * 100)}% ${x.r.role.name}`);
  const list = parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`;
  return `${which === 'now' ? 'Esta semana venís siendo' : 'La semana pasada fuiste'} ${list}.`;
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
  const avg = (r: RoleReport) => { const v = [...r.history.slice(-2), r.now.rate].filter((x): x is number => x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined; };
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
    if ((r.role.id === 'padre' || r.role.id === 'esposo') && r.now.span >= 5 && r.now.days <= 1) {
      out.push({ id: `presencia-${r.role.id}`, icon: r.role.emoji, tone: 'warn', weight: 62, title: `Presencia como ${r.role.name}`, text: `Esta semana fuiste ${r.role.name} ${r.now.days === 0 ? 'ningún día' : 'un solo día'} de ${r.now.span}.` });
    }
  }
  // 6) descuidados varias semanas
  for (const n of neglectedRoles(rolesReport(data, today))) if (!out.some((o) => o.id === `presencia-${n.r.role.id}`)) out.push({ id: `desc-${n.r.role.id}`, icon: n.r.role.emoji, tone: 'warn', weight: 60, title: `Tu rol de ${n.r.role.name}, descuidado`, text: n.text, habit: n.habit });
  return out.sort((a, b) => b.weight - a.weight);
}
