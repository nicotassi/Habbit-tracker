import type { AppData, Habit } from './types';
import { addDays, diffDays, fromKey, range, todayKey, weekStartOf, WEEKDAYS_LONG, WEEKDAYS_SHORT } from './date';
import { activeHabits, completionRate, dayStats, entryOf, isDone, isScheduled, matchesDay, targetOn, timesOn } from './stats';
import { faithSummary, firstLogDay, godDay, godHabitsOf, isFaithful, orderRates } from './faith';
import { governance } from './governance';
import { buildGuide } from './guide';
import { ORDERS, orderOf } from './order';
import { detectedRoles, importanceOf, roleWeek, roleWeightsOf } from './roles';
import { peopleOf } from './people';
import { pausedOn, restsOn, isRestDay } from './rest';
import { pausesOf, kindInfo } from './pause';
import { entriesOf } from './journal';
import { sessionsOf } from './training';
import { codeOf } from './code';
import { LEMA, PRINCIPLES } from './principles';

/*
 * Exportación para analizar con IA: datos fríos en Markdown, entre dos fechas.
 * SIEMPRE empieza con un prompt que explica quién sos, qué priorizás y cómo calcula la app cada cosa,
 * para que el análisis siga la misma lógica que la app (y no una genérica de "productividad").
 */

export interface ExportOpts { notes: boolean; mood: boolean }

const pc = (x?: number) => (x === undefined || Number.isNaN(x) ? '—' : `${Math.round(x * 100)}%`);
const hm = (at?: number) => { if (!at) return ''; const d = new Date(at); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const cell = (s: string) => s.replace(/\|/g, '/').replace(/\s*\n+\s*/g, ' ⏎ ').trim();
const fmtD = (d: string) => `${d} (${WEEKDAYS_SHORT[fromKey(d).getDay()]})`;
const KIND: Record<Habit['kind'], string> = { check: 'sí/no', count: 'cantidad', quantity: 'cantidad con unidad', avoid: 'evitar (se registra la recaída)', time: 'tiempo (sin meta)' };
const MOMENT: Record<Habit['timeOfDay'], string> = { any: 'cualquier momento', morning: 'mañana (vale hasta las 13 h)', afternoon: 'tarde (vale hasta las 20 h)', evening: 'noche' };

function freqText(h: Habit): string {
  const f = h.frequency;
  if (f.type === 'daily') return 'todos los días';
  if (f.type === 'perWeek') return `${f.times} por semana (cualquier día)`;
  return f.days.slice().sort().map((d) => WEEKDAYS_SHORT[d]).join(', ');
}
function goalText(h: Habit): string {
  if (h.kind === 'check') return 'hacerlo';
  if (h.kind === 'avoid') return 'no recaer';
  if (h.kind === 'time') return 'registrar tiempo';
  return `${targetOn(h)}${h.unit ? ' ' + h.unit : ''}`;
}
function scheduleText(h: Habit): string {
  const s = h.schedule;
  if (s?.mode === 'same' && s.slot) return `${s.slot.start}${s.slot.end ? '–' + s.slot.end : ''} (vale hasta 1 h después del fin, o 3 h después del inicio)`;
  if (s?.mode === 'perDay' && s.perDay) return Object.entries(s.perDay).map(([d, t]) => `${WEEKDAYS_SHORT[+d]} ${t.start}${t.end ? '–' + t.end : ''}`).join(' · ');
  return MOMENT[h.timeOfDay];
}

/** El prompt: siempre al principio. */
function promptOf(data: AppData, from: string, to: string): string {
  const name = data.settings.name?.trim();
  const people = new Map<string, string>();
  for (const h of activeHabits(data)) for (const p of peopleOf(h)) if (!/^tus? /i.test(p.name)) people.set(p.name, p.relation === 'pareja' ? 'esposa' : p.relation === 'hijo' ? 'hijo/a' : p.relation);
  const peopleTxt = [...people].map(([n, r]) => `${n} (${r})`).join(', ');
  const roles = detectedRoles(data).map((r) => `${r.emoji} ${r.name}`).join(', ');
  const rest = data.settings.restDay;
  const code = codeOf(data);
  const principles = Object.values(PRINCIPLES).map((p) => `- **${p.text}** (${p.verse.ref})`).join('\n');

  return `# Prompt para el análisis (leelo completo antes de mirar los datos)

Sos mi analista y acompañante para leer estos datos de **Ritmo**, mi app de hábitos. Te paso datos fríos del **${from} al ${to}**. Quiero un análisis que siga **exactamente la lógica, las prioridades y el lenguaje de la app**, no un análisis genérico de productividad.

## Quién soy y qué busco
- ${name ? `Me llamo ${name}. ` : ''}Soy un hombre cristiano. Mi meta: **ser un hombre disciplinado, con el orden de Dios en mi vida**.
- Mi lema: **“${LEMA.text}”** (${LEMA.verse.ref}). No busco hacer más ni hacerlo más intenso: busco **cumplir lo que decido, cuando lo decido**, todos los días.
${peopleTxt ? `- Personas que aparecen en mis hábitos: ${peopleTxt}.\n` : ''}- Hablame en **español rioplatense (vos)**, simple, directo y cálido. Nada de jerga técnica ni de coaching. Frases cortas.
- Cuando cites la Biblia, usá **Reina-Valera 1960**, un versículo como mucho por sección y solo si suma.

## Mis prioridades: el orden de Dios
Cada hábito se ubica solo en uno de estos cinco órdenes (por su categoría y su nombre). **Este orden es la jerarquía del análisis**: lo de arriba pesa más que lo de abajo y nunca se sacrifica por lo de abajo.
${ORDERS.map((o, i) => `${i + 1}. **${o.label}** — ${o.hint}.`).join('\n')}

Si un orden de abajo rinde mejor que uno de arriba (por ejemplo, más cuerpo que casa), eso es un **orden dado vuelta** y es un hallazgo importante aunque los números sean buenos.

## Cómo calcula la app cada cosa (usá estas mismas definiciones)
- **Qué cuenta cada día.** Un hábito “toca” un día según su frecuencia (todos los días, días fijos o N por semana). **No cuentan**: los días antes de crearlo, los **días salteados con justificación** (marca “salteado”), el **día de reposo**${rest !== null && rest !== undefined ? ` (para mí, el **${WEEKDAYS_LONG[rest]}**: ese día descansan los hábitos de cuerpo y de trabajo que no son no negociables)` : ''} y los **días en pausa** (viaje, enfermedad, vacaciones: solo se piden los hábitos que elegí mantener). Esos días son neutros: no suman ni restan, no cortan rachas.
- **N por semana**: cuenta la cuota semanal, no los días. Lo hecho “de más” en un día que no tocaba es un **extra**: suma, pero no baja el porcentaje del día. Hacer un día que no tocaba puede **recuperar** un día fijo que se falló en la semana.
- **Hábitos para evitar**: cada día sin recaída cuenta como hecho; la recaída se registra con su hora.
- **Dios primero**: un día es “Dios primero” cuando el hábito de Dios se marcó **antes que cualquier otro hábito** ese día (según la hora de registro). Si se cargó después, se sabe que se hizo pero no el orden. Meta: **6 de cada 7 días**.
- **Día fiel**: ${code ? 'tengo un **código** de compromisos fijos: día fiel = código completo y lo de Dios hecho.' : 'día fiel = **lo de Dios hecho y todos mis no negociables hechos**. Si un día no tiene ninguno de los dos, se usa el 70% del día como corte.'} Meta: **85% de los días**.
- **Volver**: cuando caigo (un día no fiel), cuántos días tardo en volver a un día fiel. Meta: **volver al día siguiente**. Caer dos días seguidos es la señal de alarma, no caer uno.
- **A su hora**: de todo lo que me tocaba, qué parte hice **a su hora**, sin correrlo, sin saltearlo y sin dejarlo sin hacer. A su hora = antes del límite de su horario (fin del horario + 1 h, o inicio + 3 h; la mañana vale hasta las 13 h; la tarde hasta las 20 h). Se cuenta por separado: a su hora, tarde, salteado y no hecho. Meta: **80%**. Mide la **negociación conmigo mismo**: “no someter cada compromiso a una nueva votación”.
- **Cómo vas (la etapa)**: es el promedio de cuatro pilares (Dios primero, Días fieles, Volver y A su hora), cada uno medido contra su meta, en las últimas 4 semanas. Con menos de 7 días: “Empezando el camino”. Si no: menos de 40% → **Empezando el camino**; 40% o más → **Formándote**; 65% o más → **Afirmándote**; 85% o más → **Fiel en lo poco**.
- **Importancia de cada hábito**: 3 = no negociable${code ? ', de mi código' : ''} o “clave para vos” (lo que más mueve el resto según los datos); 2 = importante (y todo lo de Dios y lo de mi casa es al menos importante); 1 = complemento.
- **Roles** (${roles || 'según mis hábitos'}): cada hábito suma a uno o más roles (1 = es de ese rol; 0,5 = también suma; lo que hago **con** alguien es primero de mi rol con esa persona: “Entrenar con mi hijo” = Padre, y también Atleta). El avance semanal de un rol es el promedio de sus hábitos (hecho / meta de la semana completa), **pesado por importancia × peso en el rol**. Un hábito diario no tapa a uno de 2 por semana. Un rol con 2 semanas seguidas por debajo del 50% está **descuidado**.
- **Ánimo, energía y estrés**: escala de 1 a 5 (en estrés, 5 = mucho estrés). Sueño en horas.

## Los principios con los que leo mis datos
${principles}

## Qué quiero que hagas, en este orden
1. **En tres líneas**: cómo me fue en el período y la etapa en la que estoy.
2. **Cómo vas**: los cuatro pilares contra sus metas, comparando el principio con el final del período si hay datos.
3. **El orden**: cómo rindió cada orden (Dios, casa, cuerpo, trabajo, lo demás) y si en algún momento el orden se dio vuelta.
4. **Los roles**: cuáles crecieron, cuáles quedaron descuidados y qué hábito concreto levanta cada uno.
5. **Patrones**: días de la semana flojos, horarios en los que se corre todo, el efecto de las noches largas y del sueño, los días después de una caída, tentaciones (cuándo y después de qué) y qué hábitos se arrastran entre sí (cuando hago uno, ¿hago más del resto?).
6. **Lo que creció y lo que aflojó**: hábitos puntuales, con números.
7. **Un solo paso** para la semana que viene: concreto, chico y medible, con el principio que corresponde. **Uno**, no una lista.

## Reglas para el análisis
- **No inventes datos.** Todo lo que digas, respaldalo con números de abajo (fechas, porcentajes, cantidades). Si algo no se puede saber con estos datos, decilo.
- **Correlación no es causa**: decí “cuando pasa X, suele pasar Y”, no “X causa Y”, salvo que sea evidente.
- Con **pocos días** (menos de 14), avisá que las conclusiones son tentativas.
- Los días **neutros** (reposo, pausa, salteados) no son fallas: no los cuentes como tales.
- **Priorizá según el orden de Dios** y según la importancia de cada hábito. No me sugieras agregar hábitos ni rediseñar el sistema salvo que los datos muestren que algo es insostenible: “menos rediseñar, más ejecutar”.
- **Sin castigo ni culpa**: “disciplina no es vivir castigándote” y “un tropiezo no es permiso para volver atrás”. Nombrá lo que falló con claridad, sin dramatizar, y mostrame el camino de vuelta.
- Reconocé lo bueno cuando los datos lo muestran, sin exagerar.
- Formato: títulos cortos, viñetas y alguna tabla chica si ayuda. Nada de párrafos largos.

---
`;
}

export function buildAnalysisMd(data: AppData, from: string, to: string, opts: ExportOpts = { notes: true, mood: true }): string {
  const first = firstLogDay(data);
  if (first && from < first) from = first;
  if (to < from) to = from;
  const days = range(from, to);
  const n = days.length;
  const end1 = addDays(to, 1);
  const ws = data.settings.weekStart;
  const habits = activeHabits(data).filter((h) => h.createdAt <= to);
  const gods = godHabitsOf(data);
  const imp = importanceOf(data, end1);
  const out: string[] = [];
  const P = (s = '') => out.push(s);

  P(promptOf(data, from, to));
  P(`# Datos · Ritmo · del ${from} al ${to}`);
  P();
  P(`- Días del período: **${n}** · exportado el ${todayKey()}`);
  P(`- La semana empieza el ${ws === 1 ? 'lunes' : 'domingo'}.${data.settings.restDay !== null && data.settings.restDay !== undefined ? ` Día de reposo: ${WEEKDAYS_LONG[data.settings.restDay]} (desde ${data.settings.restFrom ?? '—'}).` : ' Sin día de reposo.'}`);
  const ps = pausesOf(data).filter((p) => p.from <= to && p.to >= from);
  if (ps.length) {
    P(`- Pausas en el período:`);
    for (const p of ps) {
      const kept = habits.filter((h) => p.keep.includes(h.id)).map((h) => h.name).join(', ');
      P(`  - ${kindInfo(p.kind).label}: ${p.from} → ${p.to}${p.note ? ` (“${p.note}”)` : ''}. Se mantuvo: ${kept || 'nada'}.`);
    }
  }
  const code = codeOf(data);
  if (code) P(`- Código vigente desde ${code.from} (${code.days} días): ${code.items.map((i) => i.title).join(' · ')}`);
  P();

  // ---------- hábitos ----------
  P('## Hábitos');
  P();
  P('| # | Hábito | Orden | Roles (peso) | Tipo | Meta | Frecuencia | Horario | Importancia | Creado |');
  P('|---|---|---|---|---|---|---|---|---|---|');
  const code2 = new Map(habits.map((h, i) => [h.id, `H${i + 1}`]));
  const roleList = detectedRoles(data);
  habits.forEach((h) => {
    const o = ORDERS.find((x) => x.key === orderOf(h))!;
    const rw = Object.entries(roleWeightsOf(h)).map(([id, w]) => `${roleList.find((r) => r.id === id)?.name ?? id}${w < 1 ? ' ½' : ''}`).join(', ');
    const im = imp.get(h.id);
    P(`| ${code2.get(h.id)} | ${cell(`${h.emoji} ${h.name}`)}${h.nonNegotiable ? ' 🔒' : ''} | ${o.short} | ${rw || '—'} | ${KIND[h.kind]} | ${cell(goalText(h))} | ${freqText(h)} | ${cell(scheduleText(h))} | ${im ? `${im.w} · ${im.label}` : '—'} | ${h.createdAt} |`);
  });
  P();
  P('🔒 = no negociable.');
  const whys = habits.filter((h) => h.why?.trim());
  if (whys.length) { P(); P('Por qué hago cada uno (lo que escribí):'); for (const h of whys) P(`- ${code2.get(h.id)} ${h.name}: “${cell(h.why!)}”`); }
  P();

  // ---------- indicadores ----------
  const fs = faithSummary(data, end1, n);
  const gov = governance(data, end1, n);
  P('## Indicadores del período');
  P();
  P('| Indicador | Valor | Meta |');
  P('|---|---|---|');
  P(`| Dios primero | ${fs.god.first} de ${fs.god.known} días con orden conocido (${pc(fs.god.firstRate)}) · hecho ${fs.god.done} de ${fs.god.scheduled} días (${pc(fs.god.doneRate)}) | 6 de cada 7 días |`);
  P(`| Días fieles | ${fs.faithful} de ${fs.days} días (${pc(fs.fidelity)}) | 85% |`);
  P(`| Volver | ${fs.falls} caídas en los últimos 60 días hasta el ${to}, ${fs.doubleFalls} de 2 días o más · vuelta promedio: ${fs.returnAvg !== undefined ? `${fs.returnAvg.toFixed(1)} días` : '—'} · volví al día siguiente ${fs.returnsNextDay} veces | volver al día siguiente |`);
  P(`| A su hora | ${gov.kept} de ${gov.total} (${pc(gov.rate)}) · tarde ${gov.late} · salteado ${gov.skipped} · no hecho ${gov.missed} | 80% |`);
  if (fs.firstRipple) P(`| Efecto de Dios primero | resto de los hábitos: ${pc(fs.firstRipple.on)} los días con Dios primero (${fs.firstRipple.nOn}) vs ${pc(fs.firstRipple.off)} los otros (${fs.firstRipple.nOff}) | — |`);
  const rates = days.map((d) => dayStats(data, d)).filter((s) => s.total);
  P(`| Cumplimiento promedio del día | ${pc(rates.length ? rates.reduce((a, s) => a + s.rate, 0) / rates.length : undefined)} · días completos: ${rates.filter((s) => s.rate >= 1).length} | — |`);
  P();

  // cómo vas al final del período (la guía de la app)
  const g = buildGuide(data, end1);
  P(`### Cómo vas (lo que dice la app al ${to}, con las últimas 4 semanas)`);
  P();
  P(`- Etapa: **${g.stage.name}** (avance ${pc(g.progress)}). ${g.stage.text}`);
  for (const p of g.pillars) P(`- ${p.label}: ${p.display} · ${p.target}${p.value !== undefined ? ` · contra la meta: ${pc(p.value)}` : ''}`);
  if (g.step) P(`- Paso que propone la app: ${g.step.step ?? g.step.title}`);
  P(`- Principio de la semana: “${g.principle.text}”`);
  if (g.messages.length) {
    P('- Lo que ve la app (de más a menos importante):');
    for (const m of g.messages.slice(0, 8)) P(`  - [${m.tone}] **${m.title}.** ${cell(m.text)}${m.evidence ? ` ${cell(m.evidence)}` : ''}`);
  }
  P();

  // ---------- orden ----------
  const or = orderRates(data, from, to);
  P('## El orden de Dios en el período');
  P();
  P('| Orden | Cumplimiento | Registros | Hábitos |');
  P('|---|---|---|---|');
  for (const o of ORDERS) { const r = or[o.key]; P(`| ${o.label} | ${pc(r.rate)} | ${r.n} | ${r.habits} |`); }
  P();

  // ---------- roles por semana ----------
  if (roleList.length) {
    const weeks: string[] = [];
    for (let w = weekStartOf(from, ws); w <= to; w = addDays(w, 7)) weeks.push(w);
    P('## Roles por semana (avance pesado por importancia)');
    P();
    P(`| Rol | ${weeks.map((w) => `sem. ${w.slice(5)}`).join(' | ')} |`);
    P(`|---|${weeks.map(() => '---').join('|')}|`);
    for (const r of roleList) {
      P(`| ${r.emoji} ${r.name} | ${weeks.map((w) => { const x = roleWeek(data, r, w, addDays(w, 6) < to ? undefined : end1, imp); return `${pc(x.progress)}${x.complete ? '' : '*'}`; }).join(' | ')} |`);
    }
    P();
    P('\\* semana sin terminar dentro del período.');
    P();
  }

  // ---------- por hábito ----------
  P('## Cada hábito en el período');
  P();
  P('| # | Hábito | Cumplimiento | Hechos / tocaban | Racha más larga | A su hora | Tarde | Salteado | No hecho |');
  P('|---|---|---|---|---|---|---|---|---|');
  for (const h of habits) {
    const st = h.createdAt > from ? h.createdAt : from;
    const ds = st <= to ? range(st, to) : [];
    let sched = 0, done = 0, run = 0, best = 0;
    for (const d of ds) {
      const e = entryOf(data.logs, d, h.id);
      const dn = isDone(h, e, d);
      if (h.frequency.type !== 'perWeek') {
        if (!isScheduled(h, d) || e?.skipped) continue;
        sched++; if (dn) { done++; run++; best = Math.max(best, run); } else run = 0;
      } else if (dn) done++;
    }
    if (h.frequency.type === 'perWeek') for (let w = weekStartOf(st, ws); w <= to; w = addDays(w, 7)) sched += timesOn(h, w);
    const gv = gov.per.find((x) => x.habit.id === h.id);
    P(`| ${code2.get(h.id)} | ${cell(h.name)} | ${pc(ds.length ? completionRate(h, data.logs, st, to, ws) : undefined)} | ${done} / ${sched} | ${h.frequency.type === 'perWeek' ? '—' : best} | ${gv?.kept ?? '—'} | ${gv?.late ?? '—'} | ${gv?.skipped ?? '—'} | ${gv?.missed ?? '—'} |`);
  }
  P();

  // ---------- día por día ----------
  P('## Día por día');
  P();
  P('Celdas: `✓ HH:MM` hecho (hora en que se marcó) · `✗` tocaba y no se hizo · `·` no tocaba · `S` salteado con justificación · `P` en pausa · `R` día de reposo · `+` extra (hecho sin que tocara) · en cantidades, `valor/meta` · en evitar, `✓` limpio y `✗ HH:MM` recaída.');
  P('Fiel: sí / no / — (no cuenta). Dios 1º: sí / no / ? (hecho, orden desconocido) / —.');
  P();
  P(`| Fecha | % día | Fiel | Dios 1º | ${habits.map((h) => code2.get(h.id)).join(' | ')} |`);
  P(`|---|---|---|---|${habits.map(() => '---').join('|')}|`);
  for (const d of days) {
    const s = dayStats(data, d);
    const f = isFaithful(data, d, gods);
    const gd = godDay(data, d, gods);
    const cells = habits.map((h) => {
      if (d < h.createdAt) return ' ';
      const e = entryOf(data.logs, d, h.id);
      const dn = isDone(h, e, d);
      if (h.kind === 'avoid') return pausedOn(h.id, d) ? 'P' : e && e.value > 0 ? `✗ ${hm(e.at)}` : '✓';
      const qty = (h.kind === 'count' || h.kind === 'quantity') && e ? `${e.value}/${targetOn(h, d)} ` : h.kind === 'time' && e?.seconds ? `${Math.round(e.seconds / 60)}min ` : '';
      if (e?.skipped) return 'S';
      if (pausedOn(h.id, d)) return dn ? `+ ${hm(e?.at)}` : 'P';
      if (!matchesDay(h, d) || (restsOn(h.id, d))) return dn ? `+ ${qty}${hm(e?.at)}`.trim() : restsOn(h.id, d) && isRestDay(d) ? 'R' : '·';
      if (h.frequency.type === 'perWeek') return dn ? `✓ ${qty}${hm(e?.at)}`.trim() : e && e.value > 0 ? qty.trim() : '·';
      return dn ? `✓ ${qty}${hm(e?.at)}`.trim() : qty ? `✗ ${qty.trim()}` : '✗';
    });
    P(`| ${fmtD(d)} | ${s.total ? pc(s.rate) : '—'} | ${f === undefined ? '—' : f ? 'sí' : 'no'} | ${!gd.scheduled ? '—' : gd.first === undefined ? (gd.done ? '?' : 'no') : gd.first ? 'sí' : 'no'} | ${cells.join(' | ')} |`);
  }
  P();

  // ---------- ánimo y reloj ----------
  if (opts.mood) {
    const moods = days.map((d) => data.moods[d]).filter(Boolean);
    if (moods.length) {
      P('## Ánimo, energía, estrés y sueño');
      P();
      P('| Fecha | Ánimo | Energía | Estrés | Sueño (h) | Emociones | Etiquetas | Nota |');
      P('|---|---|---|---|---|---|---|---|');
      for (const m of moods) P(`| ${fmtD(m.date)} | ${m.mood} | ${m.energy} | ${m.stress} | ${m.sleep ?? '—'} | ${cell(m.emotions.join(', '))} | ${cell(m.tags.join(', '))} | ${cell(m.note ?? '').slice(0, 240)} |`);
      P();
    }
    const watch = days.filter((d) => data.watch?.[d]);
    if (watch.length) {
      const keys = ['sleepHours', 'sleepScore', 'steps', 'restingHr', 'hrv', 'stress', 'bodyBattery', 'trainingLoad'] as const;
      P('## Reloj (salud)');
      P();
      P(`| Fecha | ${keys.join(' | ')} |`);
      P(`|---|${keys.map(() => '---').join('|')}|`);
      for (const d of watch) P(`| ${fmtD(d)} | ${keys.map((k) => data.watch[d][k] ?? '—').join(' | ')} |`);
      P();
    }
    const rit = days.filter((d) => data.rituals?.[d]);
    if (rit.length) {
      P('## Arranque y cierre del día');
      P();
      for (const d of rit) {
        const r = data.rituals[d];
        const parts: string[] = [];
        if (r.morning) parts.push(`mañana ${hm(r.morning.at)}${r.morning.intention ? ` · intención: “${cell(r.morning.intention)}”` : ''}`);
        if (r.evening) {
          const e = r.evening;
          parts.push(`cierre ${hm(e.at)}${e.win ? ` · lo mejor: “${cell(e.win)}”` : ''}${e.thanks?.length ? ` · gracias: ${cell(e.thanks.join('; '))}` : ''}${e.sawGod ? ` · vi a Dios: “${cell(e.sawGod)}”` : ''}${e.fell ? ` · fallé: “${cell(e.fell)}”` : ''}${e.surrendered !== undefined ? ` · lo entregué: ${e.surrendered ? 'sí' : 'no'}` : ''}${e.tomorrow ? ` · mañana: “${cell(e.tomorrow)}”` : ''}`);
        }
        P(`- ${fmtD(d)}: ${parts.join(' | ')}`);
      }
      P();
    }
  }

  // ---------- tentaciones ----------
  const urges = (data.settings.urges ?? []).filter((u) => { const k = new Date(u.at); const d = `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}-${String(k.getDate()).padStart(2, '0')}`; return d >= from && d <= to; });
  if (urges.length) {
    P('## Momentos de tentación (botón 🛡)');
    P();
    for (const u of urges) { const k = new Date(u.at); P(`- ${k.toISOString().slice(0, 10)} ${hm(u.at)} · ${u.h ? data.habits.find((h) => h.id === u.h)?.name ?? '' : ''} · ${u.r === 'ok' ? 'resistí' : 'caí'}`); }
    P();
  }

  // ---------- entrenamientos ----------
  const ss = sessionsOf(data).filter((s) => s.date >= from && s.date <= to);
  if (ss.length) {
    P('## Entrenamientos');
    P();
    for (const s of ss) P(`- ${fmtD(s.date)} ${hm(s.at)} · ${s.emoji} ${s.name} · ${Math.round(s.secs / 60)} min · ${s.complete ? 'completa' : 'parcial'} · ${cell(s.summary)}`);
    P();
  }

  // ---------- cuaderno ----------
  if (opts.notes) {
    const notes = entriesOf(data).filter((e) => e.date >= from && e.date <= to && e.text.trim()).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
    if (notes.length) {
      P('## Cuaderno (lo que escribí al hacer mis hábitos)');
      P();
      for (const e of notes) {
        const h = data.habits.find((x) => x.id === e.habitId);
        P(`### ${fmtD(e.date)} · ${h ? `${h.emoji} ${h.name}` : 'Nota'} · ${hm(e.at)}`);
        P();
        // los títulos de la nota bajan de nivel para no romper la estructura del archivo
        P(e.text.trim().replace(/^(#{1,6}) /gm, (_m, h: string) => '#'.repeat(Math.min(6, h.length + 3)) + ' '));
        P();
      }
    }
    const notesOnLogs = days.flatMap((d) => Object.entries(data.logs[d] ?? {}).filter(([, e]) => e.note?.trim()).map(([id, e]) => ({ d, id, note: e.note! })));
    if (notesOnLogs.length) {
      P('## Notas cortas en los registros');
      P();
      for (const x of notesOnLogs) P(`- ${fmtD(x.d)} · ${data.habits.find((h) => h.id === x.id)?.name ?? ''}: “${cell(x.note)}”`);
      P();
    }
  }

  P('---');
  P(`Fin de los datos (${n} días, ${habits.length} hábitos). Seguí el prompt del principio.`);
  return out.join('\n');
}

/** Rango por defecto: últimos 30 días hasta ayer (si hay menos, desde el primer registro). */
export function defaultRange(data: AppData, today = todayKey()): { from: string; to: string } {
  const to = addDays(today, -1);
  let from = addDays(to, -29);
  const first = firstLogDay(data);
  if (first && first > from) from = first;
  return { from: from > to ? to : from, to };
}

export const rangeDays = (from: string, to: string) => diffDays(to, from) + 1;
