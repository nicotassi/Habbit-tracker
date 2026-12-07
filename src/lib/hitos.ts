// Hitos de fidelidad: sin XP ni confeti. Marcan la constancia, que Dios sea primero y el volver.
import type { AppData } from './types';
import { faithTotals } from './faith';
import type { Verse } from './verses';

type Totals = ReturnType<typeof faithTotals>;
export interface Hito { id: string; group: string; title: string; desc: string; need: number; value: (t: Totals) => number; verse?: Verse }

const V = (text: string, ref: string): Verse => ({ text, ref });
const lucas = V('El que es fiel en lo muy poco, también en lo más es fiel.', 'Lucas 16:10');

export const HITOS: Hito[] = [
  { id: 'h-fiel-7', group: 'Días fieles', title: '7 días fieles', desc: 'Una semana entera de días fieles, sumados.', need: 7, value: (t) => t.faithful, verse: lucas },
  { id: 'h-fiel-21', group: 'Días fieles', title: '21 días fieles', desc: 'Tres semanas: el hábito empieza a ser tuyo.', need: 21, value: (t) => t.faithful },
  { id: 'h-fiel-40', group: 'Días fieles', title: '40 días fieles', desc: 'El tiempo de la formación en la Biblia: Moisés en el monte, Jesús en el desierto.', need: 40, value: (t) => t.faithful, verse: V('Es verdad que ninguna disciplina al presente parece ser causa de gozo… pero después da fruto apacible de justicia.', 'Hebreos 12:11') },
  { id: 'h-fiel-100', group: 'Días fieles', title: '100 días fieles', desc: 'Ya no es un intento: es tu forma de vivir.', need: 100, value: (t) => t.faithful },
  { id: 'h-fiel-365', group: 'Días fieles', title: 'Un año de fidelidad', desc: '365 días fieles.', need: 365, value: (t) => t.faithful, verse: V('Bien, buen siervo y fiel; sobre poco has sido fiel, sobre mucho te pondré.', 'Mateo 25:21') },
  { id: 'h-seg-7', group: 'Sin interrupción', title: 'Una semana sin caer', desc: '7 días fieles seguidos.', need: 7, value: (t) => t.bestRun },
  { id: 'h-seg-21', group: 'Sin interrupción', title: '21 días seguidos', desc: '21 días fieles sin interrupción.', need: 21, value: (t) => t.bestRun },
  { id: 'h-seg-40', group: 'Sin interrupción', title: '40 días seguidos', desc: '40 días fieles sin interrupción.', need: 40, value: (t) => t.bestRun },
  { id: 'h-dios-7', group: 'Dios primero', title: 'Primero, Dios · 7', desc: '7 días en que lo primero del día fue Dios.', need: 7, value: (t) => t.godFirst, verse: V('Oh Jehová, de mañana oirás mi voz.', 'Salmos 5:3') },
  { id: 'h-dios-40', group: 'Dios primero', title: 'Primero, Dios · 40', desc: '40 mañanas empezando con Dios.', need: 40, value: (t) => t.godFirst, verse: V('Mas buscad primeramente el reino de Dios y su justicia.', 'Mateo 6:33') },
  { id: 'h-dios-100', group: 'Dios primero', title: 'Primero, Dios · 100', desc: '100 mañanas empezando con Dios.', need: 100, value: (t) => t.godFirst },
  { id: 'h-volver-5', group: 'Volver', title: 'Volviste 5 veces', desc: 'Cinco veces caíste y volviste al día siguiente.', need: 5, value: (t) => t.returnsNextDay, verse: V('Porque siete veces cae el justo, y vuelve a levantarse.', 'Proverbios 24:16') },
  { id: 'h-volver-20', group: 'Volver', title: 'Volviste 20 veces', desc: 'Veinte veces te levantaste al día siguiente.', need: 20, value: (t) => t.returnsNextDay },
  { id: 'h-examen-7', group: 'Examen', title: '7 exámenes', desc: 'Siete noches revisando tu día delante de Dios.', need: 7, value: (t) => t.examen, verse: V('Examíname, oh Dios, y conoce mi corazón.', 'Salmos 139:23') },
  { id: 'h-examen-40', group: 'Examen', title: '40 exámenes', desc: 'Cuarenta noches de examen.', need: 40, value: (t) => t.examen },
  { id: 'h-dom-3', group: 'Dominio propio', title: 'Resististe 3 veces', desc: 'Tres tentaciones en las que paraste antes de decidir y no caíste.', need: 3, value: (t) => t.resisted, verse: V('Fiel es Dios, que no os dejará ser tentados más de lo que podéis resistir.', '1 Corintios 10:13') },
  { id: 'h-dom-10', group: 'Dominio propio', title: 'Resististe 10 veces', desc: 'Diez tentaciones resistidas.', need: 10, value: (t) => t.resisted, verse: V('Porque no nos ha dado Dios espíritu de cobardía, sino de poder, de amor y de dominio propio.', '2 Timoteo 1:7') },
  { id: 'h-dom-40', group: 'Dominio propio', title: 'Resististe 40 veces', desc: 'Cuarenta veces elegiste no dejarte dominar.', need: 40, value: (t) => t.resisted },
];

export function evaluateHitos(data: AppData) {
  const t = faithTotals(data);
  return { totals: t, reached: HITOS.filter((h) => h.value(t) >= h.need).map((h) => h.id) };
}
