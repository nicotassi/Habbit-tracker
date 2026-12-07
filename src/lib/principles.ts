// Principios de gobierno personal: frases cortas que la guía te dice justo cuando tus datos
// muestran que te hacen falta, cada una con la Palabra que la sostiene.
import type { Verse } from './verses';

export type PrincipleId = 'gobierno' | 'votacion' | 'distancia' | 'noche' | 'rediseno' | 'estimulos' | 'deliberada' | 'tropiezo' | 'castigo' | 'ordinario' | 'confiable';
export interface Principle { id: PrincipleId; text: string; verse: Verse }

const P = (id: PrincipleId, text: string, v: string, ref: string): Principle => ({ id, text, verse: { text: v, ref } });

export const PRINCIPLES: Record<PrincipleId, Principle> = {
  gobierno: P('gobierno', 'Menos intensidad, más gobierno personal.', 'Como ciudad derribada y sin muro es el hombre cuyo espíritu no tiene rienda.', 'Proverbios 25:28'),
  votacion: P('votacion', 'No sometas cada compromiso a una nueva votación.', 'Pero sea vuestro hablar: Sí, sí; no, no; porque lo que es más de esto, de mal procede.', 'Mateo 5:37'),
  distancia: P('distancia', 'Que lo que decidís y lo que hacés estén cada vez más cerca.', 'Pero sed hacedores de la palabra, y no tan solamente oidores, engañándoos a vosotros mismos.', 'Santiago 1:22'),
  noche: P('noche', 'El día siguiente empieza la noche anterior.', 'Por demás es que os levantéis de madrugada, y vayáis tarde a reposar… pues que a su amado dará Dios el sueño.', 'Salmos 127:2'),
  rediseno: P('rediseno', 'Menos rediseñar el sistema, más ejecutarlo.', 'El que al viento observa, no sembrará; y el que mira a las nubes, no segará.', 'Eclesiastés 11:4'),
  estimulos: P('estimulos', 'Dejá de necesitar estímulos todo el tiempo.', 'Todas las cosas me son lícitas, mas no todas convienen; todas las cosas me son lícitas, mas yo no me dejaré dominar de ninguna.', '1 Corintios 6:12'),
  deliberada: P('deliberada', 'De una vida reactiva a una vida deliberada.', 'Mirad, pues, con diligencia cómo andéis, no como necios sino como sabios, aprovechando bien el tiempo.', 'Efesios 5:15-16'),
  tropiezo: P('tropiezo', 'Un tropiezo no es permiso para volver atrás.', 'Porque siete veces cae el justo, y vuelve a levantarse.', 'Proverbios 24:16'),
  castigo: P('castigo', 'Disciplina no es vivir castigándote.', 'Ahora, pues, ninguna condenación hay para los que están en Cristo Jesús.', 'Romanos 8:1'),
  ordinario: P('ordinario', 'No hace falta ser extraordinario: hace falta cumplir lo ordinario.', 'Porque los que menospreciaron el día de las pequeñeces se alegrarán.', 'Zacarías 4:10'),
  confiable: P('confiable', 'Que cuando decidas algo, puedas contar con vos.', 'El que es fiel en lo muy poco, también en lo más es fiel.', 'Lucas 16:10'),
};

export const LEMA = PRINCIPLES.gobierno;
export const DOMINIO = { text: 'Porque no nos ha dado Dios espíritu de cobardía, sino de poder, de amor y de dominio propio.', ref: '2 Timoteo 1:7' };
export const TENTACION = { text: 'No os ha sobrevenido ninguna tentación que no sea humana; pero fiel es Dios, que no os dejará ser tentados más de lo que podéis resistir, sino que dará también juntamente con la tentación la salida.', ref: '1 Corintios 10:13' };
