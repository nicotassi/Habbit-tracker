// "Ideas": la parte más profunda de "Cómo vas". Sin IA, con estadística simple sobre tus propios datos:
// - Descubrimientos: cómo se relacionan tu sueño, tus rituales, tus días y tus hábitos entre sí.
// - Cambios: ajustes concretos a hábitos que ya tenés (días, horario, encadenarlos, pausar).
// - Hábitos nuevos: solo cuando tus datos muestran una necesidad y no tenés algo parecido.
import type { AppData, Habit } from './types';
import { activeHabits, dayStats, entryOf, isDone, isScheduled, mean } from './stats';
import { addDays, fromKey, range, toKey, todayKey } from './date';
import { areasOver, isMovementHabit, metricValue } from './coach';
import { slotFor } from './schedule';
import { neglectedRoles, rolesReport, rolesSentence } from './roles';
import { DOMAINS, impactRanking, leverageOf, typeAnalysis, type HabitImpact, type TypeAnalysis } from './impact';

export type IdeaTone = 'good' | 'warn' | 'info';

export interface Finding { id: string; icon: string; title: string; text: string; evidence: string; tone: IdeaTone; weight: number }

export type IdeaAction =
  | { kind: 'add'; draft: Partial<Habit>; label: string }
  | { kind: 'days'; habit: Habit; days: number[]; label: string }
  | { kind: 'time'; habit: Habit; start: string; label: string }
  | { kind: 'nn'; habit: Habit; label: string }
  | { kind: 'pause'; habit: Habit; label: string }
  | { kind: 'edit'; habit: Habit; label: string };

export interface Idea { id: string; icon: string; title: string; text: string; evidence?: string; action?: IdeaAction; weight: number }

const DAYS = 56; // 8 semanas
const IDEA_COOLDOWN = 21 * 86400000;
const pct = (r: number) => `${Math.round(r * 100)}%`;
const pp = (a: number, b: number) => Math.round(Math.abs(a - b) * 100);
const PLURAL_DAY = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const toMin = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const f1 = (v: number) => v.toFixed(1).replace('.', ',');
const name = (h: Habit) => `${h.emoji} ${h.name}`;

function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}
function sd(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

/** Días pasados (sin hoy) dentro de la ventana y desde que empezaste a usar la app. */
function windowDays(data: AppData, today: string, days = DAYS) {
  const first = activeHabits(data).reduce((m, h) => (h.createdAt < m ? h.createdAt : m), today);
  return range(addDays(today, -days), addDays(today, -1)).filter((d) => d >= first);
}

/** % de hábitos cumplidos ese día, opcionalmente sin contar uno. */
function dayRate(data: AppData, d: string, without?: Habit): number | undefined {
  const hs = without ? activeHabits(data).filter((h) => h.id !== without.id) : activeHabits(data);
  const s = dayStats(data, d, hs);
  return s.total ? s.rate : undefined;
}

/** Para hábitos diarios o de días fijos (los "N por semana" no tienen un día que fallar). */
const isDayHabit = (h: Habit) => h.frequency.type !== 'perWeek' && h.kind !== 'time';
const counted = (data: AppData, h: Habit, d: string) => isScheduled(h, d) && !entryOf(data.logs, d, h.id)?.skipped;
const done = (data: AppData, h: Habit, d: string) => isDone(h, entryOf(data.logs, d, h.id), d);

function split(days: string[], pick: (d: string) => boolean | undefined, value: (d: string) => number | undefined) {
  const a: number[] = [];
  const b: number[] = [];
  for (const d of days) {
    const g = pick(d);
    if (g === undefined) continue;
    const v = value(d);
    if (v === undefined) continue;
    (g ? a : b).push(v);
  }
  return { a, b, ma: a.length ? mean(a) : 0, mb: b.length ? mean(b) : 0 };
}

/* ---------- Descubrimientos ---------- */

export function deepFindings(data: AppData, today = todayKey()): Finding[] {
  const out: Finding[] = [];
  const days = windowDays(data, today);
  const habits = activeHabits(data);
  if (days.length < 10 || !habits.length) return out;

  // 1) Cómo dormiste → cómo te va ese día (el sueño de un día es el de la noche anterior)
  const sleepOf = (d: string) => metricValue(data, 'sleep', d);
  const bySleep = split(days, (d) => { const s = sleepOf(d); return s === undefined ? undefined : s >= 7; }, (d) => dayRate(data, d));
  if (bySleep.a.length >= 4 && bySleep.b.length >= 4 && Math.abs(bySleep.ma - bySleep.mb) >= 0.12) {
    const better = bySleep.ma > bySleep.mb;
    out.push({
      id: 'sleep-habits', icon: '😴', tone: better ? 'good' : 'info', weight: pp(bySleep.ma, bySleep.mb),
      title: better ? 'Dormir 7 horas te hace cumplir más' : 'Dormir menos no te frena (por ahora)',
      text: better
        ? `Los días después de dormir 7 h o más cumplís el ${pct(bySleep.ma)} de tus hábitos; después de noches más cortas, el ${pct(bySleep.mb)}. Tu sueño es la base de todo lo demás.`
        : `Curiosamente, después de noches cortas cumplís más (${pct(bySleep.mb)} vs ${pct(bySleep.ma)}). Puede ser que esos días madrugues para entrenar u orar: ojo con que no se vuelva deuda de sueño.`,
      evidence: `${bySleep.a.length} días con 7 h o más · ${bySleep.b.length} días con menos`,
    });
  }
  const moodSleep = split(days, (d) => { const s = sleepOf(d); return s === undefined ? undefined : s >= 7; }, (d) => data.moods[d]?.energy);
  if (moodSleep.a.length >= 4 && moodSleep.b.length >= 4 && Math.abs(moodSleep.ma - moodSleep.mb) >= 0.4) {
    out.push({
      id: 'sleep-energy', icon: '⚡', tone: moodSleep.ma > moodSleep.mb ? 'good' : 'info', weight: Math.round(Math.abs(moodSleep.ma - moodSleep.mb) * 25),
      title: 'Tu energía depende de la noche anterior',
      text: `Después de dormir 7 h o más tu energía promedio es ${f1(moodSleep.ma)}/5; con menos sueño, ${f1(moodSleep.mb)}/5.`,
      evidence: `${moodSleep.a.length + moodSleep.b.length} días con sueño y energía registrados`,
    });
  }

  // 2) Sueño irregular
  const sleeps = days.slice(-21).map(sleepOf).filter((v): v is number => v !== undefined);
  if (sleeps.length >= 8) {
    const s = sd(sleeps);
    const avg = mean(sleeps);
    if (s >= 1.1) out.push({
      id: 'sleep-irregular', icon: '🌗', tone: 'warn', weight: Math.round(s * 20),
      title: 'Tu sueño es muy irregular',
      text: `Dormís ${f1(avg)} h en promedio, pero varía ±${f1(s)} h de una noche a otra (de ${f1(Math.min(...sleeps))} a ${f1(Math.max(...sleeps))} h). La regularidad importa casi tanto como las horas.`,
      evidence: `${sleeps.length} noches de las últimas 3 semanas`,
    });
  }

  // 3) Hábito ancla: el que, cuando lo hacés, arrastra al resto
  let anchor: { h: Habit; a: number; b: number; n: number } | null = null;
  for (const h of habits.filter(isDayHabit)) {
    const r = split(days, (d) => (counted(data, h, d) ? done(data, h, d) : undefined), (d) => dayRate(data, d, h));
    if (r.a.length < 5 || r.b.length < 4) continue;
    if (r.ma - r.mb >= 0.2 && (!anchor || r.ma - r.mb > anchor.a - anchor.b)) anchor = { h, a: r.ma, b: r.mb, n: r.a.length + r.b.length };
  }
  if (anchor) out.push({
    id: `anchor-${anchor.h.id}`, icon: '⚓', tone: 'good', weight: pp(anchor.a, anchor.b) + 10,
    title: `${name(anchor.h)} es tu hábito ancla`,
    text: `Los días que lo hacés cumplís el ${pct(anchor.a)} del resto de tus hábitos; los días que no, solo el ${pct(anchor.b)}. Es la ficha de dominó que tira las demás: protegelo primero.`,
    evidence: `${anchor.n} días analizados`,
  });

  // 4) Inercia: cómo te va el día después de un día bueno o malo
  const mom = split(days.slice(1), (d) => { const r = dayRate(data, addDays(d, -1)); return r === undefined ? undefined : r >= 0.8 ? true : r < 0.5 ? false : undefined; }, (d) => dayRate(data, d));
  if (mom.a.length >= 4 && mom.b.length >= 4 && mom.ma - mom.mb >= 0.15) out.push({
    id: 'momentum', icon: '🎢', tone: 'info', weight: pp(mom.ma, mom.mb),
    title: 'Los días se contagian',
    text: `Después de un buen día (80% o más) cumplís el ${pct(mom.ma)} al día siguiente; después de un día flojo, el ${pct(mom.mb)}. Por eso lo clave es no encadenar dos días malos: tras un día flojo, hacé aunque sea la versión mínima.`,
    evidence: `${mom.a.length} días después de uno bueno · ${mom.b.length} después de uno flojo`,
  });

  // 5) Ritual de arranque
  const firstRitual = Object.keys(data.rituals ?? {}).filter((d) => data.rituals[d]?.morning).sort()[0];
  if (firstRitual) {
    const rd = days.filter((d) => d >= firstRitual);
    const r = split(rd, (d) => !!data.rituals[d]?.morning, (d) => dayRate(data, d));
    if (r.a.length >= 4 && r.b.length >= 3 && Math.abs(r.ma - r.mb) >= 0.1) out.push({
      id: 'ritual', icon: '☀️', tone: r.ma > r.mb ? 'good' : 'info', weight: pp(r.ma, r.mb),
      title: r.ma > r.mb ? 'El ritual de arranque te ordena el día' : 'El ritual de arranque todavía no marca diferencia',
      text: r.ma > r.mb
        ? `Los días que hacés el arranque cumplís el ${pct(r.ma)} de tus hábitos; los días que lo salteás, el ${pct(r.mb)}. Son 30 segundos que rinden.`
        : `Con o sin arranque cumplís parecido (${pct(r.ma)} vs ${pct(r.mb)}). Probá usarlo para elegir un foco concreto y ver si cambia.`,
      evidence: `${r.a.length} días con ritual · ${r.b.length} sin`,
    });
  }

  // 6) Fin de semana vs semana
  const we = split(days, (d) => { const w = fromKey(d).getDay(); return w === 0 || w === 6; }, (d) => dayRate(data, d));
  if (we.a.length >= 3 && we.b.length >= 6 && Math.abs(we.ma - we.mb) >= 0.18) {
    const worseWe = we.ma < we.mb;
    out.push({
      id: 'weekend', icon: worseWe ? '🏖️' : '💼', tone: 'warn', weight: pp(we.ma, we.mb),
      title: worseWe ? 'El fin de semana se te desarma la rutina' : 'Entre semana te cuesta más',
      text: worseWe
        ? `De lunes a viernes cumplís el ${pct(we.mb)}; sábados y domingos, el ${pct(we.ma)}. Sin la estructura del trabajo, tus hábitos necesitan un horario propio: elegí una hora fija para lo importante el finde.`
        : `El finde cumplís el ${pct(we.ma)} y entre semana el ${pct(we.mb)}. El trabajo te come el día: mové lo clave antes de empezar a trabajar.`,
      evidence: `${we.a.length} días de fin de semana · ${we.b.length} de semana`,
    });
  }

  // 7) Cuándo cumplís de verdad: mañana vs resto
  const hours: number[] = [];
  for (const d of days) for (const h of habits) {
    const e = entryOf(data.logs, d, h.id);
    if (!e?.at || h.kind === 'avoid' || !done(data, h, d) || toKey(new Date(e.at)) !== d) continue;
    const slot = slotFor(h, d);
    if (slot && toMin(slot.start) < 18 * 60) continue; // agendado temprano: si lo marcás de noche, seguramente lo hiciste antes
    hours.push(new Date(e.at).getHours());
  }
  if (hours.length >= 20) {
    const am = hours.filter((x) => x < 12).length / hours.length;
    const late = hours.filter((x) => x >= 21).length / hours.length;
    if (late >= 0.35) out.push({
      id: 'late', icon: '🌙', tone: 'warn', weight: Math.round(late * 40),
      title: 'Muchos hábitos quedan para la noche',
      text: `De los hábitos que no tenés agendados de día, el ${pct(late)} los marcás después de las 21. Si de verdad los hacés a esa hora (y no es que los marcás todos juntos en el cierre), ojo: de noche la fuerza de voluntad está en su punto más bajo. Lo que puedas, pasalo a la mañana.`,
      evidence: `${hours.length} hábitos cumplidos con hora registrada`,
    });
    else if (am >= 0.6) out.push({
      id: 'morning-person', icon: '🌅', tone: 'good', weight: 15,
      title: 'Lo tuyo es la mañana',
      text: `El ${pct(am)} de tus hábitos los cumplís antes del mediodía. Si sumás algo nuevo, ponelo a la mañana, encadenado a lo que ya hacés.`,
      evidence: `${hours.length} hábitos cumplidos con hora registrada`,
    });
  }

  // 8) Ánimo semanal: tu peor día de ánimo
  const moodByWd: number[][] = Array.from({ length: 7 }, () => []);
  for (const d of days) { const m = data.moods[d]; if (m) moodByWd[fromKey(d).getDay()].push(m.mood); }
  const wdAvg = moodByWd.map((xs) => (xs.length >= 3 ? mean(xs) : undefined));
  const known = wdAvg.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v !== undefined);
  if (known.length >= 5) {
    const lo = known.reduce((a, b) => (b.v < a.v ? b : a));
    const hi = known.reduce((a, b) => (b.v > a.v ? b : a));
    if (hi.v - lo.v >= 0.7) out.push({
      id: 'mood-weekday', icon: '📅', tone: 'info', weight: Math.round((hi.v - lo.v) * 15),
      title: `Los ${PLURAL_DAY[lo.i]} son tu día más pesado`,
      text: `Tu ánimo promedio los ${PLURAL_DAY[lo.i]} es ${f1(lo.v)}/5, y los ${PLURAL_DAY[hi.i]} ${f1(hi.v)}/5. Planificá algo que te guste para los ${PLURAL_DAY[lo.i]} y no les cargues lo más difícil.`,
      evidence: `${known.reduce((s, k) => s + moodByWd[k.i].length, 0)} registros de ánimo`,
    });
  }

  return out.sort((a, b) => b.weight - a.weight);
}

/* ---------- Cambios a hábitos que ya tenés ---------- */

export function changeIdeas(data: AppData, today = todayKey()): Idea[] {
  const out: Idea[] = [];
  const days = windowDays(data, today);
  const habits = activeHabits(data);
  if (days.length < 14) return out;

  for (const h of habits) {
    if (h.createdAt > addDays(today, -21)) continue;

    // a) un día de la semana que casi nunca sale
    if (isDayHabit(h) && h.kind !== 'avoid') {
      const byWd = Array.from({ length: 7 }, () => ({ n: 0, ok: 0 }));
      for (const d of days) if (counted(data, h, d)) { const w = byWd[fromKey(d).getDay()]; w.n++; if (done(data, h, d)) w.ok++; }
      const sched = byWd.map((w, i) => ({ ...w, i })).filter((w) => w.n >= 3);
      const bad = sched.filter((w) => w.n >= 5 && w.ok / w.n <= 0.2).sort((x, y) => ((x.i + 6) % 7) - ((y.i + 6) % 7));
      const restN = sched.filter((w) => !bad.includes(w)).reduce((s, w) => s + w.n, 0);
      const restOk = sched.filter((w) => !bad.includes(w)).reduce((s, w) => s + w.ok, 0);
      if (bad.length && bad.length <= 2 && restN >= 8 && restOk / restN >= 0.65) {
        const current = h.frequency.type === 'weekdays' ? h.frequency.days : [0, 1, 2, 3, 4, 5, 6];
        const next = current.filter((x) => !bad.some((b) => b.i === x));
        const lbl = bad.map((b) => PLURAL_DAY[b.i]).join(' y ');
        if (next.length) out.push({
          id: `days-${h.id}-${bad.map((b) => b.i).join('')}`, icon: '🗓️', weight: 30,
          title: `${name(h)}: ¿sacar los ${lbl}?`,
          text: `Los ${lbl} casi nunca sale (${bad.map((b) => `${b.ok} de ${b.n}`).join(', ')}), pero el resto de la semana lo cumplís el ${pct(restOk / restN)}. Mejor un plan realista que un día que siempre queda en rojo.`,
          evidence: 'Últimas 8 semanas',
          action: { kind: 'days', habit: h, days: next, label: `Sacar los ${lbl}` },
        });
      }
    }

    // b) lo marcás bastante más tarde de lo agendado → mover el horario
    if (h.kind !== 'avoid') {
      const late: number[] = [];
      let slotStart: string | null = null;
      for (const d of days) {
        const slot = slotFor(h, d);
        const e = entryOf(data.logs, d, h.id);
        if (!slot || !e?.at || !done(data, h, d) || toKey(new Date(e.at)) !== d) continue;
        slotStart = h.schedule?.mode === 'same' ? slot.start : null;
        const at = new Date(e.at);
        late.push(at.getHours() * 60 + at.getMinutes() - toMin(slot.start));
      }
      if (slotStart && late.length >= 6) {
        const m = median(late);
        const end = h.schedule?.slot?.end ? toMin(h.schedule.slot.end) - toMin(slotStart) : 0;
        if (m >= Math.max(90, end + 60)) {
          const proposed = hhmm(Math.round((toMin(slotStart) + m) / 15) * 15);
          out.push({
            id: `time-${h.id}-${proposed}`, icon: '⏰', weight: 20,
            title: `${name(h)} pasa más tarde de lo que planeás`,
            text: `Lo tenés a las ${slotStart}, pero lo solés marcar cerca de las ${proposed}. Si es porque lo hacés más tarde (y no porque lo marcás después), agendalo a esa hora: los avisos te van a llegar cuando de verdad podés hacerlo.`,
            evidence: `${late.length} veces con hora registrada`,
            action: { kind: 'time', habit: h, start: proposed, label: `Pasarlo a las ${proposed}` },
          });
        }
      }
    }
  }

  // c) encadenar: cuando hacés A, B sale mucho más
  const day = habits.filter((h) => isDayHabit(h) && h.kind !== 'avoid');
  let best: { a: Habit; b: Habit; pa: number; pb: number } | null = null;
  for (const a of day) for (const b of day) {
    if (a.id === b.id || (a.schedule && b.schedule)) continue; // si los dos tienen horario, ya están encadenados en tu agenda
    const r = split(days, (d) => (counted(data, a, d) && counted(data, b, d) ? done(data, a, d) : undefined), (d) => (done(data, b, d) ? 1 : 0));
    if (r.a.length < 6 || r.b.length < 4 || r.mb > 0.6) continue;
    if (r.ma - r.mb >= 0.35 && (!best || r.ma - r.mb > best.pa - best.pb)) best = { a, b, pa: r.ma, pb: r.mb };
  }
  if (best) out.push({
    id: `chain-${best.a.id}-${best.b.id}`, icon: '🔗', weight: 25,
    title: `Encadená ${name(best.b)} a ${name(best.a)}`,
    text: `Cuando hacés ${best.a.name} cumplís ${best.b.name} el ${pct(best.pa)} de las veces; cuando no, el ${pct(best.pb)}. Usá uno como disparador del otro: "después de ${best.a.name.toLowerCase()}, ${best.b.name.toLowerCase()}".`,
    evidence: 'Últimas 8 semanas',
  });

  // d) pesos: lo que más mueve tu vida y todavía no es no negociable (o al revés)
  const ranking = impactRanking(data, today);
  const anchor = deepFindings(data, today).find((f) => f.id.startsWith('anchor-'));
  const pillar = ranking.find((r) => r.tier === 'pilar' && r.confidence >= 0.45 && !r.habit.nonNegotiable)
    ?? (anchor ? ranking.find((r) => `anchor-${r.habit.id}` === anchor.id && !r.habit.nonNegotiable) : undefined);
  if (pillar) out.push({
    id: `nn-${pillar.habit.id}`, icon: '🔒', weight: 22,
    title: `Hacé no negociable a ${name(pillar.habit)}`,
    text: `Es de lo que más pesa en tu día (${pillar.score}/100). ${pillar.summary} Marcarlo como no negociable lo pone primero en tu día y en tus avisos.`,
    evidence: pillar.basis,
    action: { kind: 'nn', habit: pillar.habit, label: 'Marcar no negociable' },
  });
  const weakNN = ranking.filter((r) => r.habit.nonNegotiable && r.confidence >= 0.6 && r.score < 50).pop();
  if (weakNN) out.push({
    id: `nn-weak-${weakNN.habit.id}`, icon: '🤔', weight: 12,
    title: `${name(weakNN.habit)}: ¿sigue siendo no negociable?`,
    text: `En tus datos, los días que lo hacés no cambian mucho el resto (${weakNN.score}/100). Puede que igual sea importante por otras razones, y está perfecto; si no, liberá ese lugar para algo que pese más.`,
    evidence: weakNN.basis,
    action: { kind: 'edit', habit: weakNN.habit, label: 'Revisar el hábito' },
  });
  // un hábito que te está costando algo (sueño, energía, estrés)
  const costly = ranking.find((r) => r.daysWith >= 6 && r.warnings.length > 0);
  if (costly) {
    const w = costly.warnings[0];
    out.push({
      id: `cost-${costly.habit.id}-${w.key}`, icon: '⚖️', weight: 24,
      title: `${name(costly.habit)} tiene un costo`,
      text: `Los días que lo hacés, ${w.text}. No es para dejarlo, pero quizás conviene cambiarle el horario o la intensidad${/sueño|dormís/.test(w.text) ? ' (por ejemplo, más temprano)' : ''}.`,
      evidence: costly.basis,
      action: { kind: 'edit', habit: costly.habit, label: 'Ajustar el hábito' },
    });
  }

  // e) demasiados hábitos para lo que se viene cumpliendo
  const last14 = days.slice(-14);
  const rates = last14.map((d) => dayRate(data, d)).filter((v): v is number => v !== undefined);
  const avg14 = rates.length ? mean(rates) : 1;
  const heavy = new Set(ranking.filter((r) => r.score >= 70).map((r) => r.habit.id));
  const dayHabits = habits.filter((h) => isDayHabit(h) && h.kind !== 'avoid' && !h.nonNegotiable && !heavy.has(h.id) && h.createdAt <= addDays(today, -14));
  if (habits.length >= 6 && avg14 < 0.55 && dayHabits.length) {
    const rateOf = (h: Habit) => { const c = last14.filter((d) => counted(data, h, d)); return c.length ? c.filter((d) => done(data, h, d)).length / c.length : 1; };
    const weakest = dayHabits.map((h) => ({ h, r: rateOf(h) })).sort((a, b) => a.r - b.r)[0];
    if (weakest.r < 0.3) out.push({
      id: `pause-${weakest.h.id}`, icon: '⏸️', weight: 35,
      title: 'Tenés más hábitos de los que hoy podés sostener',
      text: `Cumplís el ${pct(avg14)} del total. Pausar ${name(weakest.h)} (${pct(weakest.r)} en 2 semanas, y no es de lo que más pesa en tu vida) libera energía para lo importante. Se archiva con todo su historial y lo podés retomar cuando quieras.`,
      evidence: `${habits.length} hábitos activos`,
      action: { kind: 'pause', habit: weakest.h, label: `Pausar ${weakest.h.name}` },
    });
  }

  return out.sort((a, b) => b.weight - a.weight);
}

/* ---------- Hábitos nuevos ---------- */

interface Ctx {
  sleep?: number; sleepSd?: number; deepRatio?: number; sleepScore?: number;
  steps?: number; mood?: number; energy?: number; stress?: number; watchStress?: number;
  constancia?: number; movimiento?: number; overall?: number;
}

interface Template {
  id: string;
  has: RegExp;
  draft: Partial<Habit>;
  /** devuelve un motivo (con tus datos) si conviene sugerirlo, y su prioridad */
  why: (c: Ctx, data: AppData) => { text: string; weight: number } | null;
}


const CATALOG: Template[] = [
  {
    id: 'bedtime', has: /acost|dormir|hora de (ir a )?dormir|sueñ/i,
    draft: { name: 'Acostarme a horario', emoji: '🛏️', kind: 'check', category: 'Salud', color: '#5b6ee1', timeOfDay: 'evening', schedule: { mode: 'same', slot: { start: '23:00' } } },
    why: (c) => c.sleepSd !== undefined && c.sleepSd >= 1 ? { text: `Tu sueño varía ±${f1(c.sleepSd)} h de una noche a otra. Una hora fija para acostarte es lo que más rápido lo ordena.`, weight: 40 }
      : c.sleep !== undefined && c.sleep < 6.8 ? { text: `Dormís ${f1(c.sleep)} h en promedio. Fijar la hora de acostarte (y avisarte antes) es la forma más simple de sumar sueño.`, weight: 38 } : null,
  },
  {
    id: 'screens', has: /pantalla|celular|redes|tele|screen/i,
    draft: { name: 'Sin pantallas en la cama', emoji: '📵', kind: 'avoid', category: 'Mente', color: '#5f6b7a', timeOfDay: 'evening' },
    why: (c) => (c.deepRatio !== undefined && c.deepRatio < 0.15) || (c.sleepScore !== undefined && c.sleepScore < 70)
      ? { text: `${c.sleepScore !== undefined && c.sleepScore < 70 ? `Tu puntaje de sueño promedio es ${Math.round(c.sleepScore)}` : 'Tenés poco sueño profundo'}. La luz y los estímulos del celular a la noche son de lo que más lo afecta.`, weight: 30 }
      : c.sleep !== undefined && c.sleep < 6.5 ? { text: `Dormís ${f1(c.sleep)} h: dejar el celular fuera de la cama suele sumar 20 o 30 minutos por noche.`, weight: 22 } : null,
  },
  {
    id: 'caffeine', has: /caf[eé]|mate|cafe[ií]na/i,
    draft: { name: 'Sin café después de las 14', emoji: '☕', kind: 'avoid', category: 'Salud', color: '#b5838d', timeOfDay: 'afternoon' },
    why: (c) => c.deepRatio !== undefined && c.deepRatio < 0.13 ? { text: `Tu sueño profundo es el ${Math.round(c.deepRatio * 100)}% de la noche (lo ideal ronda el 15-20%). La cafeína de la tarde es una causa muy común.`, weight: 26 } : null,
  },
  {
    id: 'walk', has: /camin|pasos|paseo/i,
    draft: { name: 'Caminar 20 minutos', emoji: '🚶', kind: 'check', category: 'Salud', color: '#5aa469', timeOfDay: 'afternoon', trackTime: true },
    why: (c, data) => c.steps !== undefined && c.steps < 7000 ? { text: `Tu promedio es de ${Math.round(c.steps).toLocaleString('es')} pasos. Una caminata de 20 minutos (ideal después de comer) suma unos 2.500 y mejora el sueño.`, weight: 32 }
      : c.steps === undefined && !activeHabits(data).some(isMovementHabit) ? { text: 'No veo ningún hábito de movimiento. Caminar 20 minutos por día es la puerta de entrada más fácil.', weight: 20 } : null,
  },
  {
    id: 'breath', has: /medit|respir|yoga|orar|oraci|mindful|rezar/i,
    draft: { name: 'Respirar 5 minutos', emoji: '🌬️', kind: 'quantity', target: 5, unit: 'min', category: 'Mente', color: '#8b7fd1', timeOfDay: 'afternoon', trackTime: true },
    why: (c) => (c.stress !== undefined && c.stress >= 3.3) || (c.watchStress !== undefined && c.watchStress >= 45)
      ? { text: `Tu estrés viene alto (${c.stress !== undefined ? `${f1(c.stress)}/5 en tus registros` : `${Math.round(c.watchStress!)} en el reloj`}). Cinco minutos de respiración lenta a media tarde bajan el estrés del resto del día.`, weight: 34 } : null,
  },
  {
    id: 'midday-pause', has: /pausa|respir|descanso activo/i,
    draft: { name: 'Pausa de respiración al mediodía', emoji: '🌬️', kind: 'check', category: 'Mente', color: '#8b7fd1', timeOfDay: 'afternoon', schedule: { mode: 'same', slot: { start: '13:30' } } },
    why: (c, data) => activeHabits(data).some((h) => /medit|orar|oraci|yoga/i.test(h.name)) && ((c.stress !== undefined && c.stress >= 3.5) || (c.watchStress !== undefined && c.watchStress >= 50))
      ? { text: `Ya meditás u orás a la mañana, pero el estrés sigue alto (${c.stress !== undefined ? `${f1(c.stress)}/5` : Math.round(c.watchStress!)}). Una segunda pausa corta al mediodía corta la acumulación de la tarde.`, weight: 28 } : null,
  },
  {
    id: 'gratitude', has: /gratitud|agradec|diario|journal/i,
    draft: { name: 'Anotar 3 cosas buenas del día', emoji: '🙏', kind: 'check', category: 'Mente', color: '#d16ba5', timeOfDay: 'evening' },
    why: (c) => c.mood !== undefined && c.mood < 3.4 ? { text: `Tu ánimo promedio está en ${f1(c.mood)}/5. Anotar 3 cosas buenas cada noche es de lo más estudiado para levantarlo, y lo podés hacer en el cierre del día.`, weight: 30 } : null,
  },
  {
    id: 'sunlight', has: /\bsol\b|aire libre|luz natural/i,
    draft: { name: 'Luz de sol a la mañana', emoji: '🌞', kind: 'check', category: 'Salud', color: '#c9a227', timeOfDay: 'morning' },
    why: (c) => c.energy !== undefined && c.energy < 3.2 ? { text: `Tu energía promedio es ${f1(c.energy)}/5. 10 minutos de luz natural apenas te levantás ordenan el reloj interno: más energía de día y mejor sueño de noche.`, weight: 26 } : null,
  },
  {
    id: 'water', has: /agua|hidrat/i,
    draft: { name: 'Tomar agua', emoji: '💧', kind: 'count', target: 8, unit: 'vasos', category: 'Salud', color: '#4ea3d9' },
    why: (c) => c.energy !== undefined && c.energy < 3.4 ? { text: `Con energía en ${f1(c.energy)}/5, vale la pena descartar lo básico: la deshidratación leve se siente como cansancio.`, weight: 16 } : null,
  },
  {
    id: 'plan', has: /planific|plan del d[ií]a|agenda/i,
    draft: { name: 'Planificar mañana (5 min)', emoji: '📝', kind: 'check', category: 'Trabajo', color: '#c8643b', timeOfDay: 'evening' },
    why: (c, data) => c.constancia !== undefined && c.constancia < 60 && !Object.values(data.rituals ?? {}).some((r) => r.evening?.tomorrow)
      ? { text: `Tu constancia está en ${Math.round(c.constancia)}. Dejar decidido a la noche qué vas a hacer y cuándo evita que el día te lleve puesto.`, weight: 24 } : null,
  },
  {
    id: 'read', has: /leer|lectura|libro/i,
    draft: { name: 'Leer 10 páginas', emoji: '📚', kind: 'quantity', target: 10, unit: 'páginas', category: 'Mente', color: '#d08a4a', timeOfDay: 'evening' },
    why: (c) => c.constancia !== undefined && c.constancia >= 75 && (c.overall ?? 0) >= 65 ? { text: `Venís con una constancia de ${Math.round(c.constancia)}: estás para sumar algo nuevo. Leer de noche, además, reemplaza pantallas y ayuda a dormir.`, weight: 14 } : null,
  },
  {
    id: 'connect', has: /querid|amig|famil|vincul|v[ií]nculo/i,
    draft: { name: 'Llamar a alguien querido', emoji: '🫶', kind: 'check', frequency: { type: 'perWeek', times: 2 }, category: 'Vínculos', color: '#d16ba5' },
    why: (c) => c.mood !== undefined && c.mood < 3.2 ? { text: 'Cuando el ánimo está bajo, el contacto con gente querida es de lo que más rápido ayuda. Dos veces por semana, sin presión.', weight: 18 } : null,
  },
];

function context(data: AppData, today: string): Ctx {
  const days = range(addDays(today, -21), addDays(today, -1));
  const vals = (f: (d: string) => number | undefined) => days.map(f).filter((v): v is number => v !== undefined && isFinite(v));
  const avgOf = (f: (d: string) => number | undefined, min = 5) => { const v = vals(f); return v.length >= min ? mean(v) : undefined; };
  const sleeps = vals((d) => metricValue(data, 'sleep', d));
  const deep = vals((d) => { const w = data.watch?.[d]; return w?.deepSleepHours !== undefined && w.sleepHours ? w.deepSleepHours / w.sleepHours : undefined; });
  const areas = areasOver(data, range(addDays(today, -14), addDays(today, -1)));
  const ov = [areas.constancia, areas.descanso, areas.movimiento, areas.mente].filter((v): v is number => v !== undefined);
  return {
    sleep: sleeps.length >= 5 ? mean(sleeps) : undefined,
    sleepSd: sleeps.length >= 8 ? sd(sleeps) : undefined,
    deepRatio: deep.length >= 5 ? mean(deep) : undefined,
    sleepScore: avgOf((d) => data.watch?.[d]?.sleepScore),
    steps: avgOf((d) => data.watch?.[d]?.steps),
    mood: avgOf((d) => data.moods[d]?.mood),
    energy: avgOf((d) => data.moods[d]?.energy),
    stress: avgOf((d) => data.moods[d]?.stress),
    watchStress: avgOf((d) => data.watch?.[d]?.stress),
    constancia: areas.constancia,
    movimiento: areas.movimiento,
    overall: ov.length ? mean(ov) : undefined,
  };
}

export interface HabitIdeas { ideas: Idea[]; blocked?: string }

export function habitIdeas(data: AppData, today = todayKey()): HabitIdeas {
  const habits = activeHabits(data);
  const c = context(data, today);
  // con la constancia baja, sumar hábitos empeora todo: primero consolidar
  if (habits.length >= 5 && c.constancia !== undefined && c.constancia < 50) {
    return { ideas: [], blocked: `Tu constancia está en ${Math.round(c.constancia)}. Antes de sumar algo nuevo conviene consolidar lo que ya tenés: mirá los cambios sugeridos arriba.` };
  }
  const names = habits.map((h) => h.name).join(' | ');
  const ideas: Idea[] = [];
  for (const t of CATALOG) {
    if (t.has.test(names)) continue;
    const w = t.why(c, data);
    if (!w) continue;
    ideas.push({
      id: `new-${t.id}`, icon: t.draft.emoji!, weight: w.weight,
      title: t.draft.name!, text: w.text,
      action: { kind: 'add', draft: t.draft, label: 'Agregar' },
    });
  }
  const max = habits.length >= 8 ? 1 : habits.length >= 6 ? 2 : 3;
  return { ideas: ideas.sort((a, b) => b.weight - a.weight).slice(0, max) };
}

/* ---------- Todo junto, sin lo que ya respondiste ---------- */

export interface IdeasReport { findings: Finding[]; changes: Idea[]; habits: HabitIdeas; days: number; ranking: HabitImpact[]; types: TypeAnalysis; reading: Reading }

export function ideasReport(data: AppData, today = todayKey(), now = Date.now()): IdeasReport {
  const fresh = (id: string) => { const r = data.adapt?.[`idea:${id}`]; return !r || now - r.at >= IDEA_COOLDOWN; };
  const h = habitIdeas(data, today);
  const findings = deepFindings(data, today);
  const ranking = impactRanking(data, today);
  const types = typeAnalysis(data, ranking, today);
  return {
    ranking, types, reading: myReading(data, today, ranking, types, findings),
    findings,
    changes: changeIdeas(data, today).filter((i) => fresh(i.id)).slice(0, 4),
    habits: { ...h, ideas: h.ideas.filter((i) => fresh(i.id)) },
    days: windowDays(data, today).length,
  };
}

/* ---------- Mi lectura: todo lo anterior contado como lo haría alguien que mira tus datos ---------- */

export interface Reading { paragraphs: string[]; focus?: string; learning: boolean }

function pickBy<T>(opts: T[], seed: string): T {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0;
  return opts[Math.abs(h) % opts.length];
}
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

export function myReading(data: AppData, today: string, ranking: HabitImpact[], types: TypeAnalysis, findings: Finding[]): Reading {
  const seed = `${today.slice(0, 8)}${Math.floor(+today.slice(8) / 7)}`; // cambia de semana en semana
  const days = windowDays(data, today);
  const out: string[] = [];
  if (!ranking.length) return { paragraphs: ['Todavía no tenés hábitos activos. Sumá uno o dos y empiezo a leer tus datos.'], learning: true };
  const learning = days.length < 14;

  // 1) el momento
  const rateOver = (ds: string[]) => { const r = ds.map((d) => dayRate(data, d)).filter((v): v is number => v !== undefined); return r.length >= 4 ? mean(r) : undefined; };
  const now = rateOver(range(addDays(today, -14), addDays(today, -1)));
  const before = rateOver(range(addDays(today, -28), addDays(today, -15)));
  if (learning) out.push(`Todavía te estoy conociendo: llevo ${days.length} ${days.length === 1 ? 'día' : 'días'} de datos. Por ahora mi lectura se apoya sobre todo en el tipo de cada hábito; a medida que cargues días, se va a basar en lo que de verdad te pasa a vos.`);
  else if (now !== undefined && before !== undefined && Math.abs(now - before) >= 0.07) out.push(now > before
    ? pickBy([`Venís en subida: en las últimas dos semanas cumpliste el ${pct(now)} de tus hábitos, contra ${pct(before)} de las dos anteriores.`, `Buen momento: pasaste del ${pct(before)} al ${pct(now)} de cumplimiento en las últimas dos semanas. Algo estás haciendo bien.`], seed)
    : pickBy([`Vengo viendo una baja: del ${pct(before)} al ${pct(now)} en las últimas dos semanas. No es grave, pero conviene volver a lo básico.`, `Las últimas dos semanas aflojaste un poco (${pct(now)} contra ${pct(before)}). Pasa: lo importante es no dejar que se vuelva tendencia.`], seed));
  else if (now !== undefined) out.push(pickBy([`Estás estable, cumpliendo alrededor del ${pct(now)} de tus hábitos.`, `Venís parejo: un ${pct(now)} de cumplimiento en las últimas dos semanas.`], seed));

  // 2) los pilares
  const pillars = ranking.filter((r) => r.tier === 'pilar').slice(0, 3);
  const top = pillars.length ? pillars : ranking.slice(0, 2);
  const measuredTop = top.find((r) => r.confidence >= 0.4 && r.effects.length);
  const names = top.map((r) => `${r.habit.emoji} ${r.habit.name}`);
  let p2 = `${pickBy(['Tu vida hoy gira alrededor de', 'Lo que más pesa en tu día es', 'Tus pilares son'], seed + 'p')} ${list(names)}.`;
  if (measuredTop) p2 += ` Se nota en tus datos: cuando hacés ${measuredTop.habit.name}, ${measuredTop.effects.slice(0, 2).map((e) => e.text).join(' y ')}.`;
  else p2 += ` ${top.length > 1 ? 'Son hábitos' : 'Es un hábito'} de ${list([...new Set(top.map((r) => DOMAINS[r.domain].label))])}, de los que más influyen en todo lo demás.`;
  const weakPillar = top.filter((r) => r.rate < 0.6).sort((a, b) => a.rate - b.rate)[0];
  if (weakPillar) p2 += ` Ojo que ${weakPillar.habit.name} lo venís cumpliendo el ${pct(weakPillar.rate)}.`;
  else if (top.every((r) => r.rate >= 0.8)) p2 += ' Y los venís sosteniendo muy bien.';
  out.push(p2);

  // 3) la palanca
  const lev = leverageOf(data, ranking, today);
  if (lev && lev.imp.habit.id !== weakPillar?.habit.id) out.push(`Tu mayor palanca ahora es ${lev.imp.habit.emoji} ${lev.imp.habit.name}: pesa mucho (${lev.imp.score}/100) y lo estás cumpliendo el ${pct(lev.imp.rate)}. ${lev.gain ?? 'Es donde un poco más de constancia rinde más.'}`);
  else if (lev?.gain) out.push(lev.gain);

  // 4) el patrón más fuerte y lo que dicen los tipos
  const f = findings.find((x) => !x.id.startsWith('anchor-'));
  const typeNote = types.notes[0];
  const extra = [f && `${f.title}: ${f.text.split('. ')[0].replace(/\.$/, '')}.`, typeNote].filter(Boolean) as string[];
  if (extra.length) out.push(extra.slice(0, 2).join(' '));

  // 5) lo que no cuadra
  const unNN = ranking.find((r) => r.tier === 'pilar' && r.confidence >= 0.45 && !r.habit.nonNegotiable);
  if (unNN) out.push(`Algo que no cuadra: ${unNN.habit.name} pesa como un no negociable pero no lo tenés marcado así.`);
  const cost = ranking.find((r) => r.daysWith >= 6 && r.warnings.length > 0);
  if (cost) out.push(`Y un dato a mirar: los días que hacés ${cost.habit.name}, ${cost.warnings[0].text}.`);

  // 6) roles: quién estás siendo
  if (data.settings.roles?.length) {
    const rr = rolesReport(data, today);
    const neg = neglectedRoles(rr)[0];
    const last = rolesSentence(rr, 'last');
    if (neg) out.push(`${last ? `${last} ` : ''}${neg.text}`);
    else if (last) out.push(`${last} Ningún rol viene descuidado: buen equilibrio.`);
  }

  // foco de la semana
  const focusH = weakPillar ?? lev?.imp ?? top[0];
  const focus = focusH.rate >= 0.85
    ? `Esta semana: mantené ${focusH.habit.emoji} ${focusH.habit.name} como está y elegí una sola cosa más para mejorar.`
    : `Esta semana, una sola cosa: ${focusH.habit.emoji} ${focusH.habit.name} ${focusH.habit.frequency.type === 'perWeek' ? `${focusH.habit.frequency.times} veces` : 'todos los días que toque'}, aunque sea en su versión mínima.${focusH.ripple !== undefined && focusH.ripple > 0.1 && focusH.confidence >= 0.3 ? ' Si sale eso, sale casi todo lo demás.' : ''}`;
  return { paragraphs: out, focus, learning };
}
