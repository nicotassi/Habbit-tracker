/** time = registro de tiempo sin meta: se cronometra y se guarda cuánto le dedicaste (value = cantidad de veces) */
export type HabitKind = 'check' | 'count' | 'quantity' | 'avoid' | 'time';

export type Frequency =
  | { type: 'daily' }
  | { type: 'weekdays'; days: number[] } // 0 = domingo … 6 = sábado
  | { type: 'perWeek'; times: number };

export type TimeOfDay = 'any' | 'morning' | 'afternoon' | 'evening';

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  color: string;
  kind: HabitKind;
  /** Meta diaria para count/quantity (para check/avoid es 1). */
  target: number;
  unit?: string;
  frequency: Frequency;
  category: string;
  timeOfDay: TimeOfDay;
  reminder?: string; // "HH:MM" (anterior: hoy se usa alerts)
  /** Avisos del hábito: antes de su horario, en horarios fijos o cada X tiempo */
  alerts?: HabitAlerts;
  /** Horario fijo: el mismo todos los días o uno distinto por día de la semana */
  schedule?: HabitSchedule;
  why?: string; // motivación personal
  /** "Cuenta tiempo": se puede iniciar con cronómetro o pomodoro y se registra cuánto le dedicaste */
  trackTime?: boolean;
  /** No negociable: lo que hay que hacer sí o sí (va primero y se destaca) */
  nonNegotiable?: boolean;
  /** Anotar al hacerlo: al marcarlo se abre el cuaderno y cada vez queda una nota */
  journal?: boolean;
  /** Metas anteriores (cuando se ajustó la meta): hasta esa fecha inclusive valía esa meta */
  goalLog?: { until: string; target?: number; times?: number }[];
  createdAt: string; // ISO date YYYY-MM-DD
  archived: boolean;
  order: number;
}

export interface Role { id: string; name: string; emoji: string; color: string }

export interface HabitAlerts {
  on: boolean;
  /** slot: X minutos antes del horario · times: horarios fijos · every: cada X minutos dentro de una franja */
  mode: 'slot' | 'times' | 'every';
  lead?: number;
  times?: string[];
  every?: { minutes: number; from: string; to: string };
  /** dejar de avisar cuando ya está cumplido (default: sí) */
  untilDone?: boolean;
  /** mensaje propio para el aviso */
  text?: string;
}

export interface TimeSlot {
  start: string; // "HH:MM"
  end?: string; // "HH:MM", opcional
}

export interface HabitSchedule {
  mode: 'same' | 'perDay';
  slot?: TimeSlot;
  /** día de la semana (0 = domingo … 6 = sábado) → horario */
  perDay?: Record<number, TimeSlot>;
}

export interface Entry {
  value: number; // check: 1/0, count/quantity: número, avoid: 1 = recaída
  note?: string;
  skipped?: boolean; // día justificado (no rompe racha)
  /** este día programado se recuperó haciéndolo otro día (fecha en que se hizo) */
  recovered?: string;
  /** este extra recupera un día programado que se había fallado (fecha recuperada) */
  recovers?: string;
  at?: number; // timestamp
  seconds?: number; // tiempo dedicado ese día
}

/** logs[date][habitId] */
export type Logs = Record<string, Record<string, Entry>>;

export interface MoodEntry {
  date: string;
  mood: number; // 1..5
  energy: number; // 1..5
  stress: number; // 1..5
  sleep?: number; // horas
  emotions: string[];
  tags: string[];
  gratitude: string[];
  note: string;
  updatedAt: number;
}

/** Datos de salud del reloj para un día (cargados desde una captura o a mano). */
export interface WatchMetrics {
  sleepHours?: number;
  deepSleepHours?: number;
  sleepScore?: number;
  steps?: number;
  restingHr?: number;
  hrv?: number;
  stress?: number;
  bodyBattery?: number;
  calories?: number;
  spo2?: number;
  vo2max?: number;
  weightKg?: number;
  km?: number;
  /** calorías de actividad (sin las de reposo) */
  activeCalories?: number;
  /** carga de esfuerzo / de entrenamiento del día */
  trainingLoad?: number;
  /** nivel de entrenamiento / estado de forma */
  trainingLevel?: number;
  /** nivel de cansancio / fatiga */
  fatigue?: number;
}

export interface FocusSession {
  id: string;
  habitId?: string;
  minutes: number;
  label: string;
  at: number;
  date: string;
}

export interface Goal {
  id: string;
  title: string;
  habitId?: string;
  /** cantidad objetivo de completados del hábito en el período */
  target: number;
  deadline: string;
  createdAt: string;
  done?: boolean;
}

export interface WeeklyReview {
  week: string; // fecha del lunes
  wins: string;
  lessons: string;
  focus: string;
  rating: number;
}

export interface Settings {
  name: string;
  theme: 'light' | 'dark' | 'graphite' | 'system';
  weekStart: 0 | 1;
  accent: string;
  notifications: boolean;
  confetti: boolean;
  sound: boolean;
  pomoWork: number; // minutos
  pomoShort: number;
  pomoLong: number;
  pomoEvery: number; // pomodoros antes del descanso largo
  pomoGoal: number; // pomodoros por día
  pomoAuto: boolean; // arrancar la siguiente fase sola
  /** tamaño del texto: 0.88 … 1.16 (1 = normal) */
  fontScale: number;
  /** horarios de los rituales (HH:MM) */
  ritualMorning: string;
  ritualEvening: string;
  /** qué avisos push mandar */
  pushMorning: boolean;
  pushHabits: boolean;
  pushEvening: boolean;
  /** minutos de anticipación de los avisos de arranque y cierre */
  morningLead?: number;
  eveningLead?: number;
  /** hay al menos un dispositivo con avisos push: todos los dispositivos mantienen la agenda al día */
  pushActive: boolean;
  /** pestañas de la barra de abajo, en orden (el resto va en "Más") */
  navTabs?: string[];
  /** versión de la organización de la app (2 = Hoy · Examen · Camino · Hábitos) */
  navV?: number;
  /** día de reposo (0 = domingo … 6 = sábado; null = sin día de reposo) y desde cuándo vale */
  restDay?: number | null;
  restFrom?: string;
  /** mi código: hasta 6 compromisos que definen el día fiel, fijos por un período (30 días) */
  code?: DisciplineCode;
  /** frases y versículos que guardaste */
  saved?: { text: string; ref: string }[];
  /** momentos de tentación: resistí (ok) o caí */
  urges?: { at: number; h?: string; r: 'ok' | 'fell' }[];
  /** días en que cambiaste tus hábitos (crear, editar, borrar) */
  editLog?: string[];
  /** Entrenar: tus rutinas y las sesiones registradas */
  training?: import('./training').TrainingData;
  /** Cuaderno: lo que anotaste al hacer tus hábitos (markdown) */
  journal?: import('./journal').JournalEntry[];
  /** Pausas (viaje, enfermedad…): entre dos fechas solo se piden los hábitos que elegiste mantener */
  pauses?: import('./pause').Pause[];
  /** último resumen del mes que viste (YYYY-MM) */
  monthSeen?: string;
}

export interface CodeItem { key: string; title: string; short?: string; habitIds: string[] }
export interface DisciplineCode { items: CodeItem[]; from: string; days: number }

/** Arranque y cierre del día (rituales de 30 segundos). */
export interface RitualDay {
  morning?: { at: number; intention?: string; focusId?: string };
  evening?: {
    at: number;
    win?: string;
    tomorrow?: string;
    /** examen: por qué doy gracias, dónde vi a Dios, dónde fallé y si lo entregué */
    thanks?: string[];
    sawGod?: string;
    fell?: string;
    surrendered?: boolean;
  };
}

/** Sugerencias de ajuste de metas que ya se respondieron (para no insistir). */
export interface AdaptRecord { at: number; action: 'applied' | 'dismissed'; dir: 'down' | 'up' | 'shrink' | 'idea' }

export interface AppData {
  version: number;
  habits: Habit[];
  logs: Logs;
  moods: Record<string, MoodEntry>;
  watch: Record<string, WatchMetrics>;
  focus: FocusSession[];
  goals: Goal[];
  reviews: Record<string, WeeklyReview>;
  settings: Settings;
  unlocked: Record<string, number>; // id logro -> timestamp
  rituals: Record<string, RitualDay>;
  adapt: Record<string, AdaptRecord>; // id hábito -> última respuesta
}
