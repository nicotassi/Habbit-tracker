import { useStore } from './store';

// Secciones de la app. Las de la barra de abajo (celular) las elige cada persona en "Editar pestañas".
export const NAV = [
  { id: 'inicio', ico: '☀️', label: 'Hoy' },
  { id: 'examen', ico: '🌙', label: 'Examen' },
  { id: 'camino', ico: '🧭', label: 'Camino' },
  { id: 'habits', ico: '🌱', label: 'Hábitos' },
  { id: 'calendar', ico: '🗓️', label: 'Calendario' },
  { id: 'goals', ico: '🚩', label: 'Objetivos' },
  { id: 'achievements', ico: '🏅', label: 'Hitos' },
  { id: 'mood', ico: '🫶', label: 'Ánimo' },
  { id: 'focus', ico: '🍅', label: 'Pomodoro' },
  { id: 'ajustes', ico: '⚙️', label: 'Ajustes' },
];

/** Las 4 de siempre: Hoy, Examen, Camino, Hábitos (el resto en "Más"). */
export const DEFAULT_TABS = ['inicio', 'examen', 'camino', 'habits'];
export const MAX_TABS = 5;

/** Pestañas válidas de la barra de abajo, en el orden elegido. */
export function cleanTabs(t: unknown): string[] {
  if (!Array.isArray(t)) return DEFAULT_TABS;
  const ids = t.filter((x, i): x is string => typeof x === 'string' && NAV.some((n) => n.id === x) && t.indexOf(x) === i).slice(0, MAX_TABS);
  return ids.length ? ids : DEFAULT_TABS;
}

export const useTabs = () => cleanTabs(useStore((s) => s.settings.navTabs));
