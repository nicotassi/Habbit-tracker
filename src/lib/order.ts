// El orden de Dios para tu vida: primero Dios, después tu casa, tu cuerpo, tu trabajo y lo demás.
// Cada hábito se ubica solo (por su categoría y su nombre), sin configurar nada.
import type { AppData, Habit } from './types';
import { domainOf } from './impact';
import { peopleOf } from './people';
import { activeHabits } from './stats';

export type Order = 'dios' | 'casa' | 'cuerpo' | 'trabajo' | 'resto';

export const ORDERS: { key: Order; label: string; short: string; icon: string; hint: string }[] = [
  { key: 'dios', label: 'Primero, Dios', short: 'Dios', icon: '✝', hint: 'Antes que todo lo demás' },
  { key: 'casa', label: 'Tu casa', short: 'Tu casa', icon: '⌂', hint: 'Tu esposa, tus hijos, los tuyos' },
  { key: 'cuerpo', label: 'Tu cuerpo', short: 'Tu cuerpo', icon: '◯', hint: 'Templo: entrenar, dormir, dominio propio' },
  { key: 'trabajo', label: 'Tu trabajo', short: 'Tu trabajo', icon: '▭', hint: 'Hacelo como para el Señor' },
  { key: 'resto', label: 'Lo demás', short: 'Lo demás', icon: '·', hint: 'Lo que te recrea' },
];
export const ORDER_INDEX: Record<Order, number> = { dios: 0, casa: 1, cuerpo: 2, trabajo: 3, resto: 4 };

const HOME = /\blu\b|esposa|esposo|pareja|marido|mujer|matrimonio|hij[oa]s?|chic[oa]s|nen[ea]s|benja|caty|juntos|famil|pap[aá]|mam[aá]|cita\b|\bcama\b|ordenar/i;

const FAITH = /espirit|\bfe\b|relig|oraci|\borar|biblia|dios|misa|devocional|iglesia|alabanza|culto|\brez|salmo|evangelio|ayuno/i;

export function orderOf(h: Habit): Order {
  const d = domainOf(h);
  if (FAITH.test(`${h.category} ${h.name}`)) return 'dios';
  if (d === 'espiritu') return 'cuerpo'; // meditar, respirar, diario: dominio propio
  const ps = peopleOf(h);
  if (ps.length && ps.every((p) => p.relation === 'amigo')) return 'resto';
  if (d === 'vinculos' || /famil/i.test(h.category) || HOME.test(h.name)) return 'casa';
  if (d === 'cuerpo' || d === 'sueno' || d === 'nutricion' || d === 'vicios' || d === 'digital') return 'cuerpo';
  if (d === 'trabajo' || d === 'aprendizaje' || d === 'finanzas' || d === 'orden') return 'trabajo';
  return 'resto';
}

export const habitsOfOrder = (data: AppData, o: Order) => activeHabits(data).filter((h) => orderOf(h) === o);

/** Hábitos que descansan el día de reposo: entrenamiento y trabajo (salvo los no negociables). */
export function restingHabits(data: AppData): string[] {
  return activeHabits(data)
    .filter((h) => !h.nonNegotiable && (domainOf(h) === 'cuerpo' || domainOf(h) === 'trabajo'))
    .map((h) => h.id);
}

/** Agrupa por orden (Dios, tu casa, tu cuerpo, tu trabajo, lo demás), como en Hoy. Solo los grupos con algo. */
export function groupByOrder<T>(items: T[], habitOf: (x: T) => Habit): { o: (typeof ORDERS)[number]; items: T[] }[] {
  return ORDERS.map((o) => ({ o, items: items.filter((x) => orderOf(habitOf(x)) === o.key) })).filter((g) => g.items.length);
}
