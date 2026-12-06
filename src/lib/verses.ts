// Una palabra para el momento: versículos (Reina-Valera 1960) agrupados por situación.
// La guía elige el tema según lo que está pasando y el versículo cambia día a día dentro del tema.
export interface Verse { text: string; ref: string }
export type Theme =
  | 'primero' | 'gracia' | 'fidelidad' | 'disciplina' | 'casa' | 'cuerpo' | 'trabajo'
  | 'descanso' | 'examen' | 'gratitud' | 'perseverancia' | 'orden' | 'fuerza';

export const VERSES: Record<Theme, Verse[]> = {
  primero: [
    { text: 'Mas buscad primeramente el reino de Dios y su justicia, y todas estas cosas os serán añadidas.', ref: 'Mateo 6:33' },
    { text: 'Oh Jehová, de mañana oirás mi voz; de mañana me presentaré delante de ti, y esperaré.', ref: 'Salmos 5:3' },
    { text: 'Levantándose muy de mañana, siendo aún muy oscuro, salió y se fue a un lugar desierto, y allí oraba.', ref: 'Marcos 1:35' },
    { text: 'Hazme oír por la mañana tu misericordia, porque en ti he confiado.', ref: 'Salmos 143:8' },
    { text: 'Fíate de Jehová de todo tu corazón, y no te apoyes en tu propia prudencia. Reconócelo en todos tus caminos, y él enderezará tus veredas.', ref: 'Proverbios 3:5-6' },
  ],
  gracia: [
    { text: 'Por la misericordia de Jehová no hemos sido consumidos, porque nunca decayeron sus misericordias. Nuevas son cada mañana; grande es tu fidelidad.', ref: 'Lamentaciones 3:22-23' },
    { text: 'Ahora, pues, ninguna condenación hay para los que están en Cristo Jesús.', ref: 'Romanos 8:1' },
    { text: 'Bástate mi gracia; porque mi poder se perfecciona en la debilidad.', ref: '2 Corintios 12:9' },
    { text: 'Si confesamos nuestros pecados, él es fiel y justo para perdonar nuestros pecados, y limpiarnos de toda maldad.', ref: '1 Juan 1:9' },
  ],
  fidelidad: [
    { text: 'El que es fiel en lo muy poco, también en lo más es fiel.', ref: 'Lucas 16:10' },
    { text: 'Bien, buen siervo y fiel; sobre poco has sido fiel, sobre mucho te pondré.', ref: 'Mateo 25:21' },
    { text: 'No nos cansemos, pues, de hacer bien; porque a su tiempo segaremos, si no desmayamos.', ref: 'Gálatas 6:9' },
  ],
  disciplina: [
    { text: 'Es verdad que ninguna disciplina al presente parece ser causa de gozo, sino de tristeza; pero después da fruto apacible de justicia a los que en ella han sido ejercitados.', ref: 'Hebreos 12:11' },
    { text: 'Ejercítate para la piedad; porque el ejercicio corporal para poco es provechoso, pero la piedad para todo aprovecha.', ref: '1 Timoteo 4:7-8' },
    { text: 'Porque no nos ha dado Dios espíritu de cobardía, sino de poder, de amor y de dominio propio.', ref: '2 Timoteo 1:7' },
    { text: 'El alma del perezoso desea, y nada alcanza; mas el alma de los diligentes será prosperada.', ref: 'Proverbios 13:4' },
  ],
  casa: [
    { text: 'Pero yo y mi casa serviremos a Jehová.', ref: 'Josué 24:15' },
    { text: 'Maridos, amad a vuestras mujeres, así como Cristo amó a la iglesia, y se entregó a sí mismo por ella.', ref: 'Efesios 5:25' },
    { text: 'Instruye al niño en su camino, y aun cuando fuere viejo no se apartará de él.', ref: 'Proverbios 22:6' },
    { text: 'Y estas palabras que yo te mando hoy, estarán sobre tu corazón; y las repetirás a tus hijos.', ref: 'Deuteronomio 6:6-7' },
  ],
  cuerpo: [
    { text: '¿O ignoráis que vuestro cuerpo es templo del Espíritu Santo, el cual está en vosotros, el cual tenéis de Dios, y que no sois vuestros?', ref: '1 Corintios 6:19' },
    { text: 'Que presentéis vuestros cuerpos en sacrificio vivo, santo, agradable a Dios, que es vuestro culto racional.', ref: 'Romanos 12:1' },
    { text: 'Sino que golpeo mi cuerpo, y lo pongo en servidumbre.', ref: '1 Corintios 9:27' },
  ],
  trabajo: [
    { text: 'Y todo lo que hagáis, hacedlo de corazón, como para el Señor y no para los hombres.', ref: 'Colosenses 3:23' },
    { text: 'Encomienda a Jehová tus obras, y tus pensamientos serán afirmados.', ref: 'Proverbios 16:3' },
    { text: 'Ve a la hormiga, oh perezoso, mira sus caminos, y sé sabio.', ref: 'Proverbios 6:6' },
  ],
  descanso: [
    { text: 'Por demás es que os levantéis de madrugada, y vayáis tarde a reposar, y que comáis pan de dolores; pues que a su amado dará Dios el sueño.', ref: 'Salmos 127:2' },
    { text: 'Venid a mí todos los que estáis trabajados y cargados, y yo os haré descansar.', ref: 'Mateo 11:28' },
    { text: 'Seis días trabajarás, y harás toda tu obra; mas el séptimo día es reposo para Jehová tu Dios.', ref: 'Éxodo 20:9-10' },
    { text: 'El día de reposo fue hecho por causa del hombre, y no el hombre por causa del día de reposo.', ref: 'Marcos 2:27' },
    { text: 'Estad quietos, y conoced que yo soy Dios.', ref: 'Salmos 46:10' },
  ],
  examen: [
    { text: 'Examíname, oh Dios, y conoce mi corazón; pruébame y conoce mis pensamientos; y ve si hay en mí camino de perversidad, y guíame en el camino eterno.', ref: 'Salmos 139:23-24' },
    { text: 'Escudriñemos nuestros caminos, y busquemos, y volvámonos a Jehová.', ref: 'Lamentaciones 3:40' },
    { text: 'Enséñanos de tal modo a contar nuestros días, que traigamos al corazón sabiduría.', ref: 'Salmos 90:12' },
  ],
  gratitud: [
    { text: 'Dad gracias en todo, porque esta es la voluntad de Dios para con vosotros en Cristo Jesús.', ref: '1 Tesalonicenses 5:18' },
  ],
  perseverancia: [
    { text: 'Porque siete veces cae el justo, y vuelve a levantarse.', ref: 'Proverbios 24:16' },
    { text: 'Olvidando ciertamente lo que queda atrás, y extendiéndome a lo que está delante, prosigo a la meta.', ref: 'Filipenses 3:13-14' },
    { text: 'Estando persuadido de esto, que el que comenzó en vosotros la buena obra, la perfeccionará hasta el día de Jesucristo.', ref: 'Filipenses 1:6' },
  ],
  orden: [
    { text: 'Pero hágase todo decentemente y con orden.', ref: '1 Corintios 14:40' },
    { text: 'Todo tiene su tiempo, y todo lo que se quiere debajo del cielo tiene su hora.', ref: 'Eclesiastés 3:1' },
    { text: 'Mirad, pues, con diligencia cómo andéis, no como necios sino como sabios, aprovechando bien el tiempo.', ref: 'Efesios 5:15-16' },
  ],
  fuerza: [
    { text: 'Pero los que esperan a Jehová tendrán nuevas fuerzas; levantarán alas como las águilas; correrán, y no se cansarán; caminarán, y no se fatigarán.', ref: 'Isaías 40:31' },
    { text: 'Mira que te mando que te esfuerces y seas valiente; no temas ni desmayes, porque Jehová tu Dios estará contigo en dondequiera que vayas.', ref: 'Josué 1:9' },
    { text: 'Tú guardarás en completa paz a aquel cuyo pensamiento en ti persevera; porque en ti ha confiado.', ref: 'Isaías 26:3' },
  ],
};

const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

/** Un versículo del tema, estable durante el día (cambia al día siguiente). */
export function verseFor(theme: Theme, seed: string): Verse {
  const list = VERSES[theme];
  return list[hash(`${theme}|${seed}`) % list.length];
}
