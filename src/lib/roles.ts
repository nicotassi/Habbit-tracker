// Mis roles: quién querés ser (Hombre de fe, Esposo, Padre, Atleta, Profesional…).
// Cada hábito suma a uno o más roles; cada semana se ve cuánto fuiste cada uno
// y la app avisa cuando un rol queda descuidado varias semanas seguidas.
import type { AppData, Habit, Role } from './types';
import { activeHabits, entryOf, isDone, isScheduled, timesOn } from './stats';
import { addDays, diffDays, todayKey, weekStartOf } from './date';
import { domainOf } from './impact';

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

const KIDS = /hij[oa]s?|chic[oa]s|nen[ea]s|benja|caty|juntos|pap[aá]|escuela|cole\b/i;
const PARTNER = /\blu\b|esposa|esposo|pareja|novi[ao]|mujer|marido|cita|matrimonio/i;
const FRIENDS = /amig|asado|grupo/i;

/** A qué roles suma cada hábito: se deduce solo, por su tipo, su categoría y su nombre. */
export function autoRolesOf(h: Habit): string[] {
  const out = new Set<string>();
  const d = domainOf(h);
  const text = `${h.name} ${h.category}`;
  if (d === 'espiritu') out.add('fe');
  if (d === 'cuerpo' || d === 'sueno' || d === 'nutricion') out.add('atleta');
  if (d === 'trabajo') out.add('profesional');
  if (d === 'aprendizaje') out.add('aprendiz');
  if (d === 'disfrute') out.add('creativo');
  if (d === 'vinculos' || /famil/i.test(h.category)) {
    if (KIDS.test(text)) out.add('padre');
    if (PARTNER.test(text)) out.add('esposo');
    if (FRIENDS.test(text)) out.add('amigo');
    if (!out.size) { out.add('padre'); out.add('esposo'); }
  }
  if (KIDS.test(h.name) && /entren|deporte|jugar/i.test(h.name)) out.add('padre');
  return [...out];
}

/** Los roles que aparecen en tus hábitos activos. */
export function detectedRoles(data: AppData): Role[] {
  const keys = new Set(activeHabits(data).flatMap(autoRolesOf));
  return ROLE_PRESETS.filter((r) => keys.has(r.id));
}

export interface RoleHabitWeek { habit: Habit; rate: number; done: number; expected: number }
export interface RoleWeek { role: Role; rate?: number; habits: RoleHabitWeek[]; from: string; to: string }

/** Cuánto fuiste cada rol en una semana (hasta `until` si es la semana en curso). */
export function roleWeek(data: AppData, role: Role, weekStart: string, until?: string): RoleWeek {
  const to = until && until < addDays(weekStart, 6) ? until : addDays(weekStart, 6);
  const habits = activeHabits(data).filter((h) => autoRolesOf(h).includes(role.id));
  const rows: RoleHabitWeek[] = [];
  for (const h of habits) {
    let done = 0;
    let expected = 0;
    if (h.frequency.type === 'perWeek') {
      for (let d = weekStart; d <= to; d = addDays(d, 1)) if (isDone(h, entryOf(data.logs, d, h.id), d)) done++;
      // semana en curso: lo esperable hasta hoy, proporcional a los días que pasaron
      const days = Math.min(7, diffDays(to, weekStart) + 1);
      const fromCreated = h.createdAt > weekStart ? Math.max(0, diffDays(to, h.createdAt) + 1) : days;
      expected = (timesOn(h, weekStart) * fromCreated) / 7;
      if (expected < 0.5) continue;
      rows.push({ habit: h, done, expected: Math.round(expected * 10) / 10, rate: Math.min(1, done / expected) });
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
    rows.push({ habit: h, done, expected, rate: Math.min(1, done / expected) });
  }
  // los no negociables pesan el doble: son lo que más define el rol
  const w = (r: RoleHabitWeek) => (r.habit.nonNegotiable ? 2 : 1);
  const tw = rows.reduce((s, r) => s + w(r), 0);
  return { role, rate: tw ? rows.reduce((s, r) => s + r.rate * w(r), 0) / tw : undefined, habits: rows.sort((a, b) => a.rate - b.rate), from: weekStart, to };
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
