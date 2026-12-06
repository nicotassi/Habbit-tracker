// La guía: lee lo que hacés y lo que no (con tus datos reales) y te va llevando hacia
// un hombre disciplinado, con el orden de Dios en su vida. Sin IA: reglas + estadística propia.
import type { AppData } from './types';
import { activeHabits, dayStats, entryOf, isDone, mean } from './stats';
import { addDays, todayKey, weekStartOf, WEEKDAYS_LONG } from './date';
import { metricValue } from './coach';
import { lifeMap } from './lifemap';
import { faithSummary, firstLogDay, godDay, godHabitsOf, isFaithful, orderRates, weakestWeekday, type FaithSummary, type OrderRate } from './faith';
import { orderOf, type Order } from './order';
import { isRestDay } from './rest';
import { verseFor, type Theme, type Verse } from './verses';

export type Tone = 'good' | 'warn' | 'bad' | 'info';
export interface GuideMsg {
  id: string;
  icon: string;
  title: string;
  text: string;
  /** lo concreto para hacer */
  step?: string;
  evidence?: string;
  theme: Theme;
  verse: Verse;
  tone: Tone;
  /** más alto = más importante */
  weight: number;
}

export interface Pillar { key: 'primero' | 'fiel' | 'volver' | 'orden'; label: string; value?: number; display: string; target: string; detail: string }
export interface Stage { n: 1 | 2 | 3 | 4; name: string; text: string }

export interface Guide {
  learning: boolean;
  days: number;
  stage: Stage;
  progress: number;
  pillars: Pillar[];
  messages: GuideMsg[];
  /** el paso de la semana */
  step?: GuideMsg;
  /** lo que va en Hoy */
  today: { title: string; text: string; verse: Verse; theme: Theme; tone: Tone };
  summary: FaithSummary;
  orders: Record<Order, OrderRate>;
  ordersWeek: Record<Order, OrderRate>;
}

const pc = (v: number) => `${Math.round(v * 100)}%`;
const f1 = (v: number) => v.toFixed(1).replace('.', ',').replace(',0', '');
const STAGES: Stage[] = [
  { n: 1, name: 'Empezando el camino', text: 'Estás poniendo los cimientos. Lo importante ahora no es hacer mucho, sino volver todos los días.' },
  { n: 2, name: 'Formándote', text: 'Ya hay constancia. Ahora se trata de que Dios sea lo primero y de no caer dos días seguidos.' },
  { n: 3, name: 'Afirmándote', text: 'La disciplina ya es parte tuya. Cuidá el orden: que nada de lo importante quede atrás.' },
  { n: 4, name: 'Fiel en lo poco', text: 'Esto ya es carácter. Seguí cuidando lo de cada día: ahí se sostiene todo.' },
];

export function buildGuide(data: AppData, today = todayKey()): Guide {
  const s = faithSummary(data, today, 28);
  const prev = faithSummary(data, addDays(today, -28), 28);
  const from14 = addDays(today, -14);
  const orders = orderRates(data, from14 > (firstLogDay(data) ?? from14) ? from14 : firstLogDay(data) ?? from14, addDays(today, -1));
  const ws = weekStartOf(today, data.settings.weekStart);
  const ordersWeek = orderRates(data, ws, today);
  const gods = godHabitsOf(data);
  const godName = gods[0] ? `${gods[0].emoji} ${gods[0].name}` : 'tu tiempo con Dios';
  const learning = s.days < 7;
  const seed = today;
  const msgs: GuideMsg[] = [];
  const add = (m: Omit<GuideMsg, 'verse'>) => msgs.push({ ...m, verse: verseFor(m.theme, `${seed}|${m.id}`) });

  // ---------- pilares ----------
  const fr = s.god.firstRate;
  const homeBodyWork = (['casa', 'cuerpo', 'trabajo'] as Order[]).map((o) => orders[o]).filter((r) => r.rate !== undefined && r.n >= 4);
  const minOrder = homeBodyWork.length ? Math.min(...homeBodyWork.map((r) => r.rate!)) : undefined;
  const pillars: Pillar[] = [
    {
      key: 'primero', label: 'Dios primero', value: gods.length ? (fr !== undefined ? Math.min(1, fr / 0.85) : 0) : undefined,
      display: !gods.length ? '—' : s.god.known ? `${s.god.first} de ${s.god.known} días` : 'sin datos',
      target: 'Meta: 6 de cada 7 días',
      detail: !gods.length ? 'Creá un hábito de oración o lectura de la Biblia.' : 'Que la oración sea lo primero que hacés en el día.',
    },
    {
      key: 'fiel', label: 'Fidelidad', value: s.fidelity !== undefined ? Math.min(1, s.fidelity / 0.85) : undefined,
      display: s.days ? `${s.faithful} de ${s.days} días` : 'sin datos', target: 'Meta: 85% de los días',
      detail: 'Día fiel = Dios y tus no negociables hechos.',
    },
    {
      key: 'volver', label: 'Volver', value: s.returnAvg !== undefined ? Math.min(1, 1 / s.returnAvg) : s.falls === 0 && s.days >= 7 ? 1 : undefined,
      display: s.returnAvg !== undefined ? `${f1(s.returnAvg)} ${s.returnAvg === 1 ? 'día' : 'días'}` : s.falls === 0 && s.days >= 7 ? 'sin caídas' : '—',
      target: 'Meta: volver al día siguiente', detail: 'Cuánto tardás en volver a un día fiel cuando caés.',
    },
    {
      key: 'orden', label: 'Orden', value: minOrder !== undefined ? Math.min(1, minOrder / 0.75) : undefined,
      display: minOrder !== undefined ? `lo más flojo: ${pc(minOrder)}` : '—', target: 'Meta: 75% en cada parte',
      detail: 'Que tu casa, tu cuerpo y tu trabajo estén en pie, sin que uno se coma al otro.',
    },
  ];
  const vals = pillars.map((p) => p.value).filter((v): v is number => v !== undefined);
  const progress = vals.length ? mean(vals) : 0;
  const stage = learning ? STAGES[0] : STAGES[progress >= 0.85 ? 3 : progress >= 0.65 ? 2 : progress >= 0.4 ? 1 : 0];

  // ---------- lo que veo ----------
  if (!gods.length) {
    add({ id: 'no-god', icon: '✝', theme: 'primero', tone: 'warn', weight: 100, title: 'Falta lo primero',
      text: 'No tenés ningún hábito de tiempo con Dios. Sin eso, el resto queda sin centro.',
      step: 'Creá “Lectura y oración” y marcalo como no negociable, a primera hora.' });
  } else if (s.god.known >= 5 && fr !== undefined) {
    const ripple = s.firstRipple && s.firstRipple.on - s.firstRipple.off >= 0.08
      ? `Los días que Dios fue lo primero cumpliste el ${pc(s.firstRipple.on)} del resto de tus hábitos; los otros días, el ${pc(s.firstRipple.off)}.` : undefined;
    if (fr < 0.6) {
      const doneNotFirst = s.god.done - s.god.first;
      add({ id: 'first-low', icon: '🌅', theme: 'primero', tone: 'bad', weight: 95, title: 'Dios no está siendo lo primero',
        text: `${s.days >= 14 ? 'En las últimas semanas' : 'En estos días'}, ${godName.replace(/^\S+ /, '')} fue lo primero del día ${s.god.first} de ${s.god.known} días.${doneNotFirst >= 3 ? ` En ${doneNotFirst} días lo hiciste, pero después de otras cosas.` : ''}`,
        evidence: ripple, step: `Mañana, antes de agarrar el celular: ${godName}. Aunque sean 5 minutos.` });
    } else if (fr < 0.85) {
      add({ id: 'first-mid', icon: '🌅', theme: 'primero', tone: 'warn', weight: 70, title: 'Casi siempre Dios va primero',
        text: `Fue lo primero ${s.god.first} de ${s.god.known} días. Falta poco para que sea tu forma de empezar el día.`,
        evidence: ripple, step: `Dejá preparado lo de ${godName.replace(/^\S+ /, '')} la noche anterior (Biblia, lugar, hora).` });
    } else {
      add({ id: 'first-ok', icon: '🌅', theme: 'primero', tone: 'good', weight: 35, title: 'Dios es lo primero',
        text: `${s.god.first} de ${s.god.known} días empezaste con Dios. Eso ordena todo lo demás.`, evidence: ripple });
    }
  }

  // caer y volver
  if (s.falls >= 2 && s.doubleFalls >= 2 && (s.doubleFalls / s.falls >= 0.35 || (s.returnAvg ?? 0) >= 1.8)) {
    add({ id: 'double', icon: '🪨', theme: 'perseverancia', tone: 'bad', weight: 88, title: 'Caés y te cuesta volver',
      text: `En los últimos dos meses caíste ${s.falls} veces y ${s.doubleFalls} de ellas fueron dos días o más seguidos${s.returnAvg ? ` (tardás ${f1(s.returnAvg)} días en promedio en volver)` : ''}.`,
      step: 'Una sola regla: nunca dos días seguidos. Si hoy no salió, mañana lo mínimo de Dios y tus no negociables, sí o sí.' });
  } else if (s.falls >= 2 && s.returnAvg !== undefined && s.returnAvg <= 1.5) {
    add({ id: 'returns', icon: '↩', theme: 'perseverancia', tone: 'good', weight: 40, title: 'Caés, pero volvés',
      text: `Caíste ${s.falls} veces en dos meses y casi siempre volviste al día siguiente${s.doubleFalls ? ` (solo ${s.doubleFalls} ${s.doubleFalls === 1 ? 'vez' : 'veces'} fueron dos días seguidos)` : ''}. Eso es disciplina de verdad.` });
  }

  // tendencia
  if (s.fidelity !== undefined && prev.fidelity !== undefined && prev.days >= 10) {
    const d = s.fidelity - prev.fidelity;
    if (d >= 0.12) add({ id: 'up', icon: '↗', theme: 'perseverancia', tone: 'good', weight: 45, title: 'Estás creciendo',
      text: `Tu fidelidad pasó de ${pc(prev.fidelity)} a ${pc(s.fidelity)} en el último mes. Lo que Dios empezó, lo va a terminar.` });
    if (d <= -0.15) add({ id: 'down', icon: '↘', theme: 'gracia', tone: 'warn', weight: 80, title: 'Te estás alejando del ritmo',
      text: `Tu fidelidad bajó de ${pc(prev.fidelity)} a ${pc(s.fidelity)} en el último mes. No es para culparte: es para volver hoy.`,
      step: `Volvé a lo esencial esta semana: ${godName} y tus no negociables. Nada más.` });
  }

  // orden: casa, cuerpo, trabajo
  const span = s.days >= 14 ? 'en las últimas dos semanas' : 'en estos días';
  const rate = (o: Order) => (orders[o].n >= 4 ? orders[o].rate : undefined);
  const casa = rate('casa'), cuerpo = rate('cuerpo'), trabajo = rate('trabajo'), resto = rate('resto');
  if (casa !== undefined && trabajo !== undefined && trabajo - casa >= 0.25) {
    add({ id: 'inverted', icon: '⌂', theme: 'casa', tone: 'bad', weight: 85, title: 'El orden está dado vuelta',
      text: `Tu trabajo va al ${pc(trabajo)} y tu casa al ${pc(casa)} ${span}. Lo que más importa está quedando atrás.`,
      step: weakestOf(data, 'casa', today) });
  } else if (casa !== undefined && casa < 0.5) {
    add({ id: 'home-low', icon: '⌂', theme: 'casa', tone: 'warn', weight: 75, title: 'Tu casa necesita más de vos',
      text: `Lo de tu casa sale el ${pc(casa)} de las veces ${span}.`, step: weakestOf(data, 'casa', today) });
  }
  if (cuerpo !== undefined && cuerpo < 0.5) {
    add({ id: 'body-low', icon: '◯', theme: 'cuerpo', tone: 'warn', weight: 60, title: 'Tu cuerpo está quedando de lado',
      text: `Lo de tu cuerpo sale el ${pc(cuerpo)} de las veces. Tu cuerpo es templo: cuidarlo también es obediencia.`,
      step: weakestOf(data, 'cuerpo', today) });
  }
  if (trabajo !== undefined && trabajo < 0.5) {
    add({ id: 'work-low', icon: '▭', theme: 'trabajo', tone: 'warn', weight: 55, title: 'Tu trabajo pide diligencia',
      text: `Lo de tu trabajo sale el ${pc(trabajo)} de las veces ${span}.`, step: weakestOf(data, 'trabajo', today) });
  }
  if (resto !== undefined && casa !== undefined && resto - casa >= 0.3) {
    add({ id: 'leisure', icon: '·', theme: 'orden', tone: 'warn', weight: 50, title: 'Lo demás va antes que lo importante',
      text: `Lo que te recrea sale el ${pc(resto)} y lo de tu casa el ${pc(casa)}. Disfrutar está bien, pero en su lugar.` });
  }

  // fiel en lo poco: demasiado para sostener
  const n = activeHabits(data).length;
  if (n >= 12 && s.fidelity !== undefined && s.fidelity < 0.55) {
    add({ id: 'overload', icon: '⚖', theme: 'fidelidad', tone: 'warn', weight: 65, title: 'Fiel en lo poco',
      text: `Tenés ${n} hábitos y venís fiel el ${pc(s.fidelity)} de los días. Hacer menos, pero todos los días, forma más que querer todo.`,
      step: 'Pausá 2 o 3 hábitos de “Lo demás” por un mes y sostené lo esencial.' });
  }

  // descanso: dormís poco
  const sleeps = Array.from({ length: 7 }, (_, i) => metricValue(data, 'sleep', addDays(today, -i))).filter((v): v is number => v !== undefined);
  if (sleeps.length >= 4 && mean(sleeps) < 6.3) {
    add({ id: 'sleep', icon: '☾', theme: 'descanso', tone: 'warn', weight: 62, title: 'Estás durmiendo poco',
      text: `Esta semana dormiste ${f1(mean(sleeps))} h en promedio. Sin descanso, la disciplina se vuelve pelea.`,
      step: 'Esta semana, una hora fija para acostarte. El descanso también es confiar.' });
  }

  // el día más flojo
  const weak = weakestWeekday(data, today);
  if (weak) {
    add({ id: 'weekday', icon: '◐', theme: 'orden', tone: 'info', weight: 48, title: `Los ${WEEKDAYS_LONG[weak.day]} te cuestan`,
      text: `Los ${WEEKDAYS_LONG[weak.day]} fuiste fiel el ${pc(weak.rate)} de las veces, bastante menos que el resto de la semana.`,
      step: `El ${WEEKDAYS_LONG[(weak.day + 6) % 7]} a la noche, dejá preparado lo del ${WEEKDAYS_LONG[weak.day]}.` });
  }

  // examen de la noche
  const exam = Array.from({ length: 7 }, (_, i) => data.rituals?.[addDays(today, -1 - i)]?.evening).filter(Boolean).length;
  if (!learning && exam <= 2) {
    add({ id: 'examen', icon: '☾', theme: 'examen', tone: 'info', weight: 46, title: 'Sin examen no hay orden',
      text: `Hiciste el examen de la noche ${exam} ${exam === 1 ? 'vez' : 'veces'} esta semana. Dos minutos a la noche son los que ordenan el día siguiente.`,
      step: 'Esta semana, el examen todas las noches antes de dormir.' });
  }

  // la primera ficha (del mapa)
  if (!learning) {
    const map = lifeMap(data, today);
    if (map.key && !map.learning && map.key.node.kind === 'habit') {
      add({ id: 'key', icon: '◎', theme: 'orden', tone: 'info', weight: 42, title: 'Tu primera ficha',
        text: map.key.text, step: `Cuidá ${map.key.node.label} como si fuera no negociable: arrastra a lo demás.` });
    }
  }

  // fidelidad alta: confirmar
  if (s.fidelity !== undefined && s.fidelity >= 0.85 && s.days >= 14) {
    add({ id: 'faithful', icon: '✓', theme: 'fidelidad', tone: 'good', weight: 38, title: 'Fiel en lo poco',
      text: `Fuiste fiel ${s.faithful} de ${s.days} días. Esto ya no es fuerza de voluntad: es carácter.` });
  }

  msgs.sort((a, b) => b.weight - a.weight);
  const step = msgs.find((m) => m.step && m.tone !== 'good');

  return { learning, days: s.days, stage, progress, pillars, messages: msgs, step, today: todayLine(data, today, msgs), summary: s, orders, ordersWeek };
}

/** El hábito más flojo de esa parte del orden, como paso concreto. */
function weakestOf(data: AppData, o: Order, today: string): string | undefined {
  let worst: { name: string; rate: number } | undefined;
  for (const h of activeHabits(data).filter((x) => orderOf(x) === o)) {
    let done = 0, total = 0;
    for (let i = 1; i <= 14; i++) { const d = addDays(today, -i); const st = dayStats(data, d, [h]); done += st.done; total += st.total; }
    if (total && (!worst || done / total < worst.rate)) worst = { name: `${h.emoji} ${h.name}`, rate: done / total };
  }
  return worst ? `Esta semana, ${worst.name}: ponele día y hora, y cuidalo como un no negociable.` : undefined;
}

/** La línea de Hoy: lo que corresponde según el momento. */
function todayLine(data: AppData, today: string, msgs: GuideMsg[]): Guide['today'] {
  const gods = godHabitsOf(data);
  const g = godDay(data, today, gods);
  const hour = new Date().getHours();
  const y = isFaithful(data, addDays(today, -1), gods);
  const pick = (theme: Theme, title: string, text: string, tone: Tone = 'info') => ({ theme, title, text, tone, verse: verseFor(theme, today) });
  if (isRestDay(today)) return pick('descanso', 'Hoy es día de reposo', 'Lo de trabajo y entrenamiento descansa. Hoy: Dios, tu casa y descansar de verdad.');
  if (g.scheduled && !g.done && hour < 13) return pick('primero', 'Lo primero', `Antes que todo lo demás: ${gods.filter((h) => !isDone(h, entryOf(data.logs, today, h.id), today)).map((h) => h.name).join(' y ')}.`, 'warn');
  if (y === false && !g.done) return pick('gracia', 'Hoy es un día nuevo', 'Ayer no salió. No hace falta recuperar todo: que no sean dos días seguidos.', 'warn');
  if (g.first) return pick('fidelidad', 'Dios fue lo primero hoy', msgs[0]?.step && msgs[0].tone !== 'good' ? `Ahora, tu paso de la semana: ${msgs[0].step}` : 'Ahora, lo que sigue con el mismo corazón.', 'good');
  if (hour >= 19) return pick('examen', 'Se termina el día', 'Antes de dormir, el examen: dar gracias, ver dónde estuvo Dios y entregar lo que falló.');
  const top = msgs.find((m) => m.tone !== 'good');
  if (top) return { theme: top.theme, title: top.title, text: top.step ?? top.text, tone: top.tone, verse: top.verse };
  return pick('fidelidad', 'Fiel en lo poco', 'Lo de hoy, hecho con el corazón. Eso alcanza.');
}
