// Día de reposo: ese día de la semana, los hábitos de trabajo y de entrenamiento no se piden
// (los no negociables, los de Dios y los de tu casa siguen). Vale desde la fecha en que se activó,
// así no cambia lo que ya pasó. El plan lo arma App (según el orden de cada hábito) y lo leen las estadísticas.
let plan: { day: number; from: string; ids: Set<string> } | null = null;

export function setRestPlan(p: { day: number; from: string; ids: string[] } | null) {
  plan = p ? { day: p.day, from: p.from, ids: new Set(p.ids) } : null;
}

const weekday = (date: string) => new Date(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)).getDay();

// Pausas (viaje, enfermedad…): entre dos fechas, los hábitos que no elegiste mantener no se piden.
// No cuentan para rachas, porcentajes ni días fieles. Los datos viven en settings.pauses (ver pause.ts).
export interface PauseSpan { from: string; to: string; keep: string[] }
let pauses: { from: string; to: string; keep: Set<string> }[] = [];

export function setPausePlan(ps: PauseSpan[] | undefined) {
  pauses = (ps ?? []).map((p) => ({ from: p.from, to: p.to, keep: new Set(p.keep) }));
}

/** ¿Este hábito está en pausa ese día? */
export function pausedOn(habitId: string, date: string): boolean {
  return pauses.some((p) => date >= p.from && date <= p.to && !p.keep.has(habitId));
}

/** ¿Ese día cae dentro de una pausa? */
export const inPause = (date: string) => pauses.some((p) => date >= p.from && date <= p.to);

/** ¿Este hábito descansa ese día? (día de reposo o pausa) */
export function restsOn(habitId: string, date: string): boolean {
  if (pausedOn(habitId, date)) return true;
  return !!plan && date >= plan.from && plan.ids.has(habitId) && weekday(date) === plan.day;
}

/** ¿Ese día es tu día de reposo? */
export function isRestDay(date: string): boolean {
  return !!plan && date >= plan.from && weekday(date) === plan.day;
}

export const restDayNumber = () => plan?.day;
