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
import { PRINCIPLES, type Principle, type PrincipleId } from './principles';
import { avoidFalls, governance, lateNights, nightEffect, recentEdits, type Governance } from './governance';
import { codeStatus, type CodeStatus } from './code';
import { rolesInsights } from './roles';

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
  /** el principio de gobierno personal que corresponde */
  principle?: Principle;
}

export interface Pillar { key: 'primero' | 'fiel' | 'volver' | 'gobierno'; label: string; value?: number; display: string; target: string; detail: string }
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
  today: { title: string; text: string; verse: Verse; theme: Theme; tone: Tone; principle?: Principle };
  /** el principio para tener en la cabeza esta semana */
  principle: Principle;
  gov: Governance;
  code?: CodeStatus;
  summary: FaithSummary;
  orders: Record<Order, OrderRate>;
  ordersWeek: Record<Order, OrderRate>;
}

const pc = (v: number) => `${Math.round(v * 100)}%`;
const span2 = (days: number) => (days >= 14 ? 'en las últimas semanas' : 'en estos días');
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
  type In = Omit<GuideMsg, 'verse' | 'principle'> & { p?: PrincipleId };
  const add = ({ p, ...m }: In) => { const pr = p ? PRINCIPLES[p] : undefined; msgs.push({ ...m, principle: pr, verse: pr ? pr.verse : verseFor(m.theme, `${seed}|${m.id}`) }); };
  const gov = governance(data, today, 28);
  const code = codeStatus(data, today);

  // ---------- pilares ----------
  const fr = s.god.firstRate;
  const pillars: Pillar[] = [
    {
      key: 'primero', label: 'Dios primero', value: gods.length ? (fr !== undefined ? Math.min(1, fr / 0.85) : 0) : undefined,
      display: !gods.length ? '—' : s.god.known ? `${s.god.first} de ${s.god.known} días` : 'sin datos',
      target: 'Meta: 6 de cada 7 días',
      detail: !gods.length ? 'Creá un hábito de oración o lectura de la Biblia.' : 'Que la oración sea lo primero que hacés en el día.',
    },
    {
      key: 'fiel', label: 'Días fieles', value: s.fidelity !== undefined ? Math.min(1, s.fidelity / 0.85) : undefined,
      display: s.days ? `${s.faithful} de ${s.days} días` : 'sin datos', target: 'Meta: 85% de los días',
      detail: 'Día fiel = Dios y tus no negociables hechos.',
    },
    {
      key: 'volver', label: 'Volver', value: s.returnAvg !== undefined ? Math.min(1, 1 / s.returnAvg) : s.falls === 0 && s.days >= 7 ? 1 : undefined,
      display: s.returnAvg !== undefined ? `${f1(s.returnAvg)} ${s.returnAvg === 1 ? 'día' : 'días'}` : s.falls === 0 && s.days >= 7 ? 'sin caídas' : '—',
      target: 'Meta: volver al día siguiente', detail: 'Cuánto tardás en volver a un día fiel cuando caés.',
    },
    {
      key: 'gobierno', label: 'A su hora', value: gov.rate !== undefined && gov.total >= 10 ? Math.min(1, gov.rate / 0.8) : undefined,
      display: gov.rate !== undefined && gov.total >= 10 ? `${pc(gov.rate)} de las veces` : '—', target: 'Meta: 80% de lo que decidís, cuando lo decidís',
      detail: 'Lo que decidiste vs lo que hiciste a su hora, sin correrlo ni saltearlo.',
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
      add({ id: 'first-low', icon: '🌅', theme: 'primero', tone: 'bad', weight: 95, p: 'deliberada', title: 'Dios no está siendo lo primero',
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
    add({ id: 'double', icon: '🪨', theme: 'perseverancia', tone: 'bad', weight: 88, p: 'tropiezo', title: 'Caés y te cuesta volver',
      text: `En los últimos dos meses caíste ${s.falls} veces y ${s.doubleFalls} de ellas fueron dos días o más seguidos${s.returnAvg ? ` (tardás ${f1(s.returnAvg)} días en promedio en volver)` : ''}.`,
      step: `Una sola regla: nunca dos días seguidos. Si hoy no salió, mañana lo mínimo de ${code ? 'tu código' : 'Dios y tus no negociables'}, sí o sí.` });
  } else if (s.falls >= 2 && s.returnAvg !== undefined && s.returnAvg <= 1.5) {
    add({ id: 'returns', icon: '↩', theme: 'perseverancia', tone: 'good', weight: 40, p: 'tropiezo', title: 'Caés, pero volvés',
      text: `Caíste ${s.falls} veces en dos meses y casi siempre volviste al día siguiente${s.doubleFalls ? ` (solo ${s.doubleFalls} ${s.doubleFalls === 1 ? 'vez' : 'veces'} fueron dos días seguidos)` : ''}. Eso es disciplina de verdad.` });
  }

  // tendencia
  if (s.fidelity !== undefined && prev.fidelity !== undefined && prev.days >= 10) {
    const d = s.fidelity - prev.fidelity;
    if (d >= 0.12) add({ id: 'up', icon: '↗', theme: 'perseverancia', tone: 'good', weight: 45, title: 'Estás creciendo',
      text: `Tus días fieles pasaron del ${pc(prev.fidelity)} al ${pc(s.fidelity)} en el último mes. Lo que Dios empezó, lo va a terminar.` });
    if (d <= -0.15) add({ id: 'down', icon: '↘', theme: 'gracia', tone: 'warn', weight: 80, p: 'ordinario', title: 'Te estás alejando del ritmo',
      text: `Tus días fieles bajaron del ${pc(prev.fidelity)} al ${pc(s.fidelity)} en el último mes. No es para culparte: es para volver hoy.`,
      step: code ? 'Volvé a lo esencial esta semana: tu código, en su versión mínima. Nada más.' : `Volvé a lo esencial esta semana: ${godName} y tus no negociables. Nada más.` });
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
  if (n >= 12 && s.fidelity !== undefined && s.fidelity < 0.55 && !code && recentEdits(data, today, 7) < 8) {
    add({ id: 'overload', icon: '⚖', theme: 'fidelidad', tone: 'warn', weight: 65, p: 'gobierno', title: 'Fiel en lo poco',
      text: `Tenés ${n} hábitos y venís fiel el ${pc(s.fidelity)} de los días. Hacer menos, pero todos los días, forma más que querer todo.`,
      step: 'Pausá 2 o 3 hábitos de “Lo demás” por un mes y sostené lo esencial.' });
  }

  // descanso: dormís poco
  const sleeps = Array.from({ length: 7 }, (_, i) => metricValue(data, 'sleep', addDays(today, -i))).filter((v): v is number => v !== undefined);
  if (sleeps.length >= 4 && mean(sleeps) < 6.3) {
    add({ id: 'sleep', icon: '☾', theme: 'descanso', tone: 'warn', weight: 62, p: 'noche', title: 'Estás durmiendo poco',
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
    add({ id: 'examen', icon: '☾', theme: 'examen', tone: 'info', weight: 46, title: 'Sin cierre no hay orden',
      text: `Cerraste el día ${exam} ${exam === 1 ? 'vez' : 'veces'} esta semana. Dos minutos a la noche son los que ordenan el día siguiente.`,
      step: 'Esta semana, cerrá el día todas las noches antes de dormir.' });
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
    add({ id: 'faithful', icon: '✓', theme: 'fidelidad', tone: 'good', weight: 38, p: 'confiable', title: 'Fiel en lo poco',
      text: `Fuiste fiel ${s.faithful} de ${s.days} días. Esto ya no es fuerza de voluntad: es carácter.` });
  }

  // ---------- gobierno personal ----------
  if (gov.worst) {
    const w = gov.worst, h = `${w.habit.emoji} ${w.habit.name}`;
    const bits = [w.late ? `lo hiciste tarde ${w.late}` : '', w.skipped ? `lo salteaste ${w.skipped}` : '', w.missed ? `no lo hiciste ${w.missed}` : ''].filter(Boolean);
    add({ id: 'votacion', icon: '⚖', theme: 'disciplina', tone: 'warn', weight: 78, p: 'votacion', title: `${w.habit.name}: lo estás votando cada día`,
      text: `De ${w.n} veces que tocaba, ${bits.join(', ')}. Cada día lo volvés a decidir según cómo te sentís.`,
      step: `Decidilo una sola vez: ${h}${w.habit.schedule ? ' a su hora' : ', ponele hora'}. Cuando llegue, no se discute.` });
  } else if (gov.rate !== undefined && gov.total >= 20 && gov.rate < 0.8) {
    add({ id: 'distancia', icon: '↔', theme: 'disciplina', tone: gov.rate < 0.6 ? 'warn' : 'info', weight: gov.rate < 0.6 ? 66 : 44, p: 'distancia', title: 'Lo que decidís y lo que hacés',
      text: `De lo que tocaba ${span2(s.days)}, hiciste a su hora el ${pc(gov.rate)}.${gov.late ? ` ${gov.late} veces lo corriste de horario` : ''}${gov.skipped ? `${gov.late ? ' y' : ''} ${gov.skipped} lo salteaste` : ''}${gov.late || gov.skipped ? '.' : ''}` });
  }

  // la noche anterior
  const nights = lateNights(data, today, 14);
  if (!learning && nights.length >= 3) {
    const ne = nightEffect(data, today, 28);
    const ev = ne.after.n >= 2 && ne.other.n >= 3 && ne.other.first / ne.other.n - ne.after.first / ne.after.n >= 0.2
      ? `Las mañanas después de esas noches, Dios fue primero ${ne.after.first} de ${ne.after.n}; las otras, ${ne.other.first} de ${ne.other.n}.` : undefined;
    add({ id: 'noche', icon: '☾', theme: 'descanso', tone: 'warn', weight: 74, p: 'noche', title: 'Las noches largas te desordenan',
      text: `En las últimas dos semanas, ${nights.length} noches pasaste la medianoche.`, evidence: ev,
      step: 'A las 23:30, celular a cargar fuera del cuarto y cierre del día. A las 00:00, a dormir.' });
  }

  // rediseñar en vez de ejecutar
  const edits = recentEdits(data, today, 7);
  if (s.days >= 10 && edits >= 8) {
    add({ id: 'rediseno', icon: '✎', theme: 'disciplina', tone: 'warn', weight: 72, p: 'rediseno', title: 'Estás cambiando más de lo que hacés',
      text: `Esta semana hiciste ${edits} cambios a tus hábitos. Ordenar el sistema se siente como avanzar, pero no lo es.`,
      step: 'Esta semana, ningún cambio: ejecutá lo que ya tenés.' });
  }

  // lo que querés evitar
  for (const f of avoidFalls(data, today, 60)) {
    const recent = f.dates.filter((d) => d >= addDays(today, -14)).length;
    const name = f.habit.name;
    if (recent >= 1) {
      const ev = [
        f.dates.length >= 3 && f.night >= f.dates.length * 0.5 ? `${f.night} de ${f.dates.length} caídas fueron de noche.` : '',
        f.dates.length >= 3 && f.afterLate >= 2 ? `${f.afterLate} vinieron después de acostarte tarde.` : '',
        f.weekday !== undefined ? `Se repite los ${WEEKDAYS_LONG[f.weekday]}.` : '',
        f.resisted ? `Y resististe ${f.resisted} ${f.resisted === 1 ? 'vez' : 'veces'} con el botón de tentación.` : '',
      ].filter(Boolean).join(' ');
      add({ id: `caida-${f.habit.id}`, icon: '🛡', theme: 'fuerza', tone: recent >= 3 ? 'bad' : 'warn', weight: recent >= 3 ? 86 : 70, p: 'estimulos', title: `${name}: caíste ${recent} ${recent === 1 ? 'vez' : 'veces'}`,
        text: `En las últimas dos semanas. No es para condenarte: es para ver qué hay alrededor y cortarlo antes.`, evidence: ev || undefined,
        step: f.night >= 2 || f.afterLate >= 2 ? 'De noche, el celular fuera del cuarto. Y cuando aparezca, tocá el escudo 🛡 de Hoy antes de decidir.' : 'Cuando aparezca, tocá el escudo 🛡 en Hoy antes de decidir: 10 minutos y la salida.' });
    } else if (f.resisted >= 3) {
      add({ id: `resiste-${f.habit.id}`, icon: '🛡', theme: 'fuerza', tone: 'good', weight: 36, p: 'confiable', title: `${name}: estás resistiendo`,
        text: `Resististe ${f.resisted} veces y no caíste en dos semanas. Fiel es Dios: dio la salida y la tomaste.` });
    }
  }

  // vida reactiva: sin arranque a la mañana
  if (!learning) {
    const last = Array.from({ length: 14 }, (_, i) => addDays(today, -1 - i));
    const withM = last.filter((d) => data.rituals?.[d]?.morning);
    if (withM.length <= 4) {
      const fOn = withM.map((d) => isFaithful(data, d, gods)).filter((v) => v !== undefined);
      const fOff = last.filter((d) => !data.rituals?.[d]?.morning).map((d) => isFaithful(data, d, gods)).filter((v) => v !== undefined);
      const on = fOn.length ? fOn.filter(Boolean).length / fOn.length : undefined, off = fOff.length ? fOff.filter(Boolean).length / fOff.length : undefined;
      add({ id: 'reactiva', icon: '☀', theme: 'orden', tone: 'info', weight: 47, p: 'deliberada', title: 'El día te lleva a vos',
        text: `En dos semanas empezaste el día con intención ${withM.length} ${withM.length === 1 ? 'vez' : 'veces'}. Sin eso, el celular y lo urgente deciden por vos.`,
        evidence: on !== undefined && off !== undefined && fOn.length >= 2 && on - off >= 0.15 ? `Los días que lo hiciste fuiste fiel el ${pc(on)}; los otros, el ${pc(off)}.` : undefined,
        step: 'Cada mañana, un minuto: “Empezá el día con Dios”, antes de abrir el celular.' });
    }
  }

  // castigarse: varias noches anotando lo que falló sin soltarlo
  const exams = Array.from({ length: 5 }, (_, i) => data.rituals?.[addDays(today, -i)]?.evening).filter(Boolean);
  const heavy = exams.filter((e) => e!.fell && !e!.surrendered).length;
  if (heavy >= 3) {
    add({ id: 'castigo', icon: '♡', theme: 'gracia', tone: 'info', weight: 68, p: 'castigo', title: 'Mirá lo que falló, pero soltalo',
      text: `${heavy} de tus últimos exámenes anotaste dónde fallaste y no lo entregaste. Reconocerlo está bien; cargarlo, no.`,
      step: 'Esta noche, después de escribirlo, tocá “Lo entrego”. Y mañana, de nuevo.' });
  }

  // mi código
  if (code && code.counted >= 5) {
    const r = code.kept / code.counted;
    if (code.run >= 5) add({ id: 'code-run', icon: '✓', theme: 'fidelidad', tone: 'good', weight: 39, p: 'confiable', title: `${code.run} días seguidos con tu código`,
      text: 'Cuando decidís algo, podés contar con vos. Eso es lo que se está formando.' });
    else if (r < 0.5) add({ id: 'code-low', icon: '⚖', theme: 'disciplina', tone: 'warn', weight: 76, p: 'gobierno', title: 'Tu código se está cayendo',
      text: `Lo cumpliste completo ${code.kept} de ${code.counted} días.${code.weakest ? ` El que más se cae: “${code.weakest.item.title}” (${pc(code.weakest.rate)}).` : ''}`,
      step: code.weakest ? `Esta semana, con todo en uno solo: ${code.weakest.item.title.toLowerCase()}.` : 'Esta semana, menos intensidad: lo mínimo de cada compromiso, todos los días.' });
  }

  // tus roles y las personas de tu casa
  if (!learning) {
    for (const ri of rolesInsights(data, today).filter((x) => x.tone !== 'info').slice(0, 3)) {
      if (ri.id === 'orden' && msgs.some((m) => m.id === 'inverted')) continue;
      add({ id: `rol-${ri.id}`, icon: ri.icon, theme: ri.id === 'animo' ? 'gratitud' : 'casa', tone: ri.tone, weight: ri.weight - 4, title: ri.title, text: ri.text,
        step: ri.habit && ri.tone !== 'good' ? `Esta semana, ${ri.habit.emoji} ${ri.habit.name}: ponele día y hora.` : undefined });
    }
  }

  msgs.sort((a, b) => b.weight - a.weight);
  const step = msgs.find((m) => m.step && m.tone !== 'good');
  const principle = step?.principle ?? msgs.find((m) => m.principle && m.tone !== 'good')?.principle ?? (stage.n === 1 ? PRINCIPLES.ordinario : PRINCIPLES.gobierno);

  return { learning, days: s.days, stage, progress, pillars, messages: msgs, step, principle, gov, code, today: todayLine(data, today, msgs, stage), summary: s, orders, ordersWeek };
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
function todayLine(data: AppData, today: string, msgs: GuideMsg[], stage: Stage): Guide['today'] {
  const gods = godHabitsOf(data);
  const g = godDay(data, today, gods);
  const hour = new Date().getHours();
  const y = isFaithful(data, addDays(today, -1), gods);
  const pick = (theme: Theme, title: string, text: string, tone: Tone = 'info', p?: PrincipleId) =>
    ({ theme, title, text, tone, principle: p ? PRINCIPLES[p] : undefined, verse: p ? PRINCIPLES[p].verse : verseFor(theme, today) });
  const top = msgs.find((m) => m.tone !== 'good');
  if (isRestDay(today)) return pick('descanso', 'Hoy es día de reposo', 'Lo de trabajo y entrenamiento descansa. Hoy: Dios, tu casa y descansar de verdad.');
  if (g.scheduled && !g.done && hour < 13) return pick('primero', 'Lo primero', `Antes que todo lo demás: ${gods.filter((h) => !isDone(h, entryOf(data.logs, today, h.id), today)).map((h) => h.name).join(' y ')}.`, 'warn', hour < 9 ? 'deliberada' : undefined);
  if (y === false && !g.done) return pick('gracia', 'Hoy es un día nuevo', 'Ayer no salió. No hace falta recuperar todo: que no sean dos días seguidos.', 'warn', 'tropiezo');
  if (hour >= 23 || hour < 4) return pick('descanso', 'Es hora de dormir', 'Cerrá el día, celular fuera del cuarto y a dormir. Mañana se gana esta noche.', 'warn', 'noche');
  if (g.first) return { ...pick('fidelidad', 'Dios fue lo primero hoy', top?.step ? `Ahora, tu paso de la semana: ${top.step}` : 'Ahora, lo que sigue con el mismo corazón.', 'good'), principle: top?.principle };
  if (hour >= 19) return pick('examen', 'Se termina el día', 'Antes de dormir, cerrá el día: dar gracias, ver dónde estuvo Dios y entregar lo que falló.', 'info', 'noche');
  if (top) return { theme: top.theme, title: top.title, text: top.step ?? top.text, tone: top.tone, verse: top.verse, principle: top.principle };
  return pick('fidelidad', 'Fiel en lo poco', 'Lo de hoy, hecho con el corazón. Eso alcanza.', 'info', stage.n === 1 ? 'ordinario' : 'gobierno');
}
