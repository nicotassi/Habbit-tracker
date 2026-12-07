// Las personas de tus hábitos: con quién hacés cada cosa. Un hábito con alguien ("Entrenar Benja",
// "Momento con Lu", "Leer juntos hijos") es primero de esa persona y de tu rol con ella (padre, esposo),
// y después de la actividad (entrenar, leer). Se deduce solo por el nombre, sin configurar nada.
import type { AppData, Habit } from './types';

export type Relation = 'hijo' | 'pareja' | 'amigo' | 'familia';
export interface PersonRef { key: string; name: string; relation: Relation }

const KIDS_GROUP = /\bhij[oa]s\b|\bchic[oa]s\b|\bnen[ea]s\b|\bniñ[oa]s\b|\bpeques?\b/i;
const KID_ONE = /\bhij[oa]\b/i;
const PARTNER = /\besposa\b|\besposo\b|\bpareja\b|\bnovi[ao]\b|\bmujer\b|\bmarido\b|\bmatrimonio\b|\bcita\b/i;
const FRIENDS = /\bamig[oa]s?\b|\basado\b/i;
const FAMILY = /\bfamilia\b|\bfamiliar\b|\bpap[aá]s\b|\bmam[aá]\b|\bpap[aá]\b|\babuel[oa]s?\b|\bherman[oa]s?\b/i;
// nombres que ya aparecen en tus hábitos
const KNOWN: Record<string, Relation> = { lu: 'pareja', benja: 'hijo', caty: 'hijo' };

// una palabra con mayúscula después de un verbo de "hacer con alguien" o de "con/a/para", que no sea una actividad conocida
const VERBS = /^(entrenar|jugar|llevar|buscar|acompañar|ayudar|visitar|llamar|leer|salir|cocinar|pasear|bañar|acostar|estudiar|rezar|orar)$/i;
const LINK = /^(con|a|para|de)$/i;
const STOP = new Set(['thai', 'hiit', 'biblia', 'dios', 'señor', 'jesús', 'jesus', 'cristo', 'instagram', 'tiktok', 'youtube', 'netflix', 'inglés', 'ingles', 'español', 'gym', 'crossfit', 'yoga', 'pilates', 'excel', 'linkedin', 'demo', 'duolingo', 'spotify', 'kindle', 'notion']);

const KID_ACTIVITY = /entren|jugar|llevar|buscar|cole|escuela|tarea|cuento|bañ|acost|plaza|deberes|leer/i;
const COUPLE_ACTIVITY = /momento|cita|salir|cena|charla|caminar juntos|matrimonio/i;

/** Las personas con las que hacés ese hábito. */
export function peopleOf(h: Habit): PersonRef[] {
  const out = new Map<string, PersonRef>();
  const name = h.name;
  const add = (key: string, display: string, relation: Relation) => { if (!out.has(key)) out.set(key, { key, name: display, relation }); };
  if (KIDS_GROUP.test(name)) add('hijos', 'tus hijos', 'hijo');
  else if (KID_ONE.test(name)) add('hijos', 'tus hijos', 'hijo');
  if (PARTNER.test(name)) add('pareja', 'tu esposa', 'pareja');
  if (FRIENDS.test(name)) add('amigos', 'tus amigos', 'amigo');
  if (FAMILY.test(name)) add('familia', 'tu familia', 'familia');
  const toks = name.split(/[\s,·/+&-]+/).filter(Boolean);
  toks.forEach((t, i) => {
    const w = t.replace(/[^\p{L}]/gu, '');
    const low = w.toLowerCase();
    if (!w) return;
    if (KNOWN[low]) { add(low, w, KNOWN[low]); return; }
    if (i === 0 || STOP.has(low) || w.length < 2 || w.length > 14) return;
    const isCap = w[0] === w[0].toUpperCase() && w[0] !== w[0].toLowerCase() && w.slice(1) === w.slice(1).toLowerCase();
    if (!isCap) return;
    const prev = toks[i - 1];
    if (!(LINK.test(prev) || (i === 1 && VERBS.test(toks[0])))) return;
    add(low, w, KID_ACTIVITY.test(name) ? 'hijo' : COUPLE_ACTIVITY.test(name) ? 'pareja' : 'familia');
  });
  // "Tiempo con la familia" + un nombre: el nombre manda
  if (out.size > 1 && out.has('familia')) out.delete('familia');
  return [...out.values()];
}

export interface Person extends PersonRef { habits: Habit[] }

/** Todas las personas de tus hábitos activos. Lo que hacés "con tus hijos" cuenta para cada hijo. */
export function detectPeople(data: AppData): Person[] {
  const hs = data.habits.filter((h) => !h.archived);
  const map = new Map<string, Person>();
  for (const h of hs) for (const p of peopleOf(h)) {
    const x = map.get(p.key) ?? { ...p, habits: [] };
    x.habits.push(h);
    map.set(p.key, x);
  }
  const kids = [...map.values()].filter((p) => p.relation === 'hijo' && p.key !== 'hijos');
  const group = map.get('hijos');
  if (group && kids.length) {
    for (const k of kids) for (const h of group.habits) if (!k.habits.includes(h)) k.habits.push(h);
    map.delete('hijos');
  }
  return [...map.values()];
}
