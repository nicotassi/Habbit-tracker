# Ritmo — disciplina con el orden de Dios

App web (PWA, instalable y offline) para formarte en disciplina con el orden de Dios en tu vida: primero Dios, después tu casa, tu cuerpo, tu trabajo y lo demás. Trackea hábitos sin límite, tu ánimo y tu avance, y una guía te va mostrando hacia dónde ir. Estética cálida y minimalista: fondo crema, tipografía serif, tarjetas suaves y modo oscuro.

## Abrirla

**https://nicotassi.github.io/Habbit-tracker/** — en el celular, abrila en el navegador y elegí “Agregar a pantalla de inicio” para instalarla como app. Cada push a la rama principal la republica automáticamente (`.github/workflows/deploy.yml`).

## Desarrollo local

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/ (se puede subir a cualquier hosting estático)
```

Para ver todos los análisis funcionando enseguida: **Ajustes → Cargar demo** (carga 4 meses de datos simulados).

## Funciones

**La estructura**: abajo, 4 lugares — **Hoy**, **Examen**, **Camino** y **Hábitos** — y el resto en “Más” (Calendario, Metas, Hitos, Ánimo, Enfoque, Ajustes).

**Hoy** (la pantalla con la que abre la app)
- Arriba, la guía te dice lo que corresponde ahora (según la hora, lo que hiciste y lo de ayer) con una **palabra para el momento** (versículo RVR1960).
- **Primero, Dios**: un bloque propio, antes que todo. Si la oración fue lo primero que marcaste en el día, lo reconoce (“Fue lo primero hoy”).
- Después, el día ordenado: **Tu casa**, **Tu cuerpo**, **Tu trabajo**, **Lo demás**. Cada hábito cae solo en su lugar según su nombre y su área (no hay nada que configurar).

**Examen de la noche** (reemplaza al cierre del día): lo que quedó; ¿por qué das gracias? (va a tu diario); ¿dónde viste a Dios hoy?; ¿dónde fallaste? con “Lo entrego” y una palabra de gracia; cómo estuviste y el reloj; lo primero de mañana y una cosa para preparar. La mañana (“Empezá el día con Dios”) muestra primero tu tiempo con Dios.

**Camino**: la guía cristiana inteligente (sin IA: reglas y estadística con tus datos).
- Hacia dónde vas y en qué etapa estás: Empezando el camino → Formándote → Afirmándote → Fiel en lo poco.
- Cuatro pilares: **Dios primero** (días en que la oración fue lo primero), **Fidelidad** (días fieles = Dios y tus no negociables hechos), **Volver** (cuánto tardás en volver después de caer) y **Orden** (casa, cuerpo y trabajo).
- “Lo que veo”: lo que hacés y lo que no, con la evidencia, un paso concreto y una palabra (p. ej. Dios va después de otras cosas, el trabajo va antes que tu casa, caés dos días seguidos, estás creciendo o alejándote, te falta dormir, el día de la semana que más te cuesta).
- **Tu paso de esta semana**, tu orden de las últimas dos semanas y de esta semana, y el **examen de la semana** en el día de reposo.
- **Roles**: se arman solos con tus hábitos. Lo que hacés con alguien cuenta primero para tu rol con esa persona (“Entrenar Benja” es de Padre y también suma la mitad a Atleta; lo que hacés “con tus hijos” cuenta para cada hijo). El % de cada rol es cuánto de la semana completa ya hiciste (Tiempo con Lu 2 por semana, 1 hecho = 50%), pesado por la importancia de cada hábito (no negociable, de tu código o pilar = 3; importante o de Dios/tu casa = 2; complemento = 1); aparte dice si vas al día, un poco atrás o atrasado según los días que pasaron, y en el detalle de cada hábito: hecho de la meta, si toca hoy, cuántos días faltaste o si ya no llega. Además muestra cuántos días lo viviste, **con quién** (días con cada persona y hace cuánto), y lo que ve: roles fuera del orden de Dios (más Atleta que Padre), alguien de tu casa con quien no hacés nada hace días, si estás parejo con tus hijos, si un rol se come a otro (los días que cumplís todo el trabajo, ¿sos menos padre?) y qué rol te levanta el ánimo.
- También adentro: el **Mapa** de tu vida, el **Análisis** (Cómo vas) y los **Números**.

**Mi código** (Camino y Hoy): hasta 6 compromisos básicos por 30 días que definen tu día fiel. Se arma con un toque usando tus hábitos (lo que falta se crea): horario de dormir y levantarte, cama y orden, Dios primero, entrenar según lo planificado, trabajo antes del entretenimiento y pureza. Durante los 30 días no se cambia (“no se vota de nuevo cada día”).

**Gobierno personal**: el cuarto pilar mide si hacés lo que decidiste cuando lo decidiste (a su horario, sin saltearlo). La guía detecta el hábito que más “votás” cada día, las noches largas (algo cargado después de las 00:00) y cómo afectan la mañana, las caídas en lo que querés evitar (de noche, después de acostarte tarde, el día de la semana), cuando cambiás tus hábitos más de lo que los hacés, y cuando te castigás en el examen sin soltarlo.

**Principios**: frases de gobierno personal (“Menos intensidad, más gobierno personal”, “No sometas cada compromiso a una nueva votación”, “El día siguiente empieza la noche anterior”, “Un tropiezo no es permiso para volver atrás”…), cada una con su versículo. Aparecen en Hoy y en la guía cuando tus datos muestran que te hacen falta, y hay un principio de la semana. Con ☆ guardás frases y versículos: vuelven en Hoy los días tranquilos.

**Tentación** (en Hoy, si tenés hábitos de evitar): 10 minutos con respiración, 1 Corintios 10:13 y salidas concretas. “Resistí” lo suma a los hitos de dominio propio; “Caí” lo anota sin condena y te devuelve al día.

**Día de reposo** (domingo por defecto, se cambia en Ajustes): los hábitos de trabajo y entrenamiento descansan y no cuentan como fallados; Dios, tu casa y los no negociables siguen.

**Hitos de fidelidad** (en lugar de XP, niveles y confeti): 7/21/40/100/365 días fieles, días seguidos, “Primero, Dios”, volver al día siguiente y exámenes.

### El resto de las funciones

**Inicio: el motor del día** (la pantalla con la que abre la app)
- Decide qué tipo de día es (recuperación, recuperar el ritmo, constancia, ir por más, cierre del día o día completo) cruzando sueño, estrés, energía, ánimo, puntaje de Cómo vas y hábitos caídos, con su enfoque y una frase.
- “Tu próximo paso”: una sola cosa para hacer ya, con el botón para empezarla (marcar, sumar o ▶ cronómetro/pomodoro).
- “Tu plan de hoy”: los hábitos del día ordenados por prioridad (no negociables → rescates → días que te cuestan → horario) y cada uno con su motivo: 🔒 No negociable, 🛟 Ayer no salió, ⚠️ Los lunes te cuesta, 🔥 Racha que crece hoy, 🧬 a días de volverse automático, ✨ lo que te mejora según tus datos, 🪶 versión mínima en días difíciles.
- “Lo que está en juego hoy” (rachas, día perfecto, nivel, no negociables), “Por qué te conviene” (patrones de tus datos) y los consejos de Cómo vas. Si no registraste el ánimo, te lo pide para ajustar el plan.

**Rituales de 30 segundos**
- **Arranque (☀️ a la mañana):** cómo amaneciste (ánimo, energía, horas de sueño; muestra lo que dice tu reloj), el tipo de día que te armó el motor con eso, tu **foco del día** (el hábito que hace que el día valga) y una intención opcional. Al terminar, Inicio muestra tu foco y si es un hábito que cuenta tiempo arranca el cronómetro o el pomodoro.
- **Cierre (🌙 a la noche):** lo que quedó pendiente para marcarlo o saltearlo, si cumpliste tu foco, cómo estuvo el día y lo mejor del día (se suma a tu diario), la captura del reloj, un resumen (día perfecto, nivel) y cómo viene mañana (primer horario y no negociables). “Una cosa para mañana” te la recuerda el arranque del día siguiente.
- Inicio los ofrece en su momento (con la racha de días seguidos) y los avisos llevan directo a cada uno.

**Avisos con el celular bloqueado (push)**
- Se activan por dispositivo en Ajustes → Avisos y rituales. Llegan aunque la app esté cerrada: el **arranque** a la hora que elijas con el tipo de día, tus no negociables y el primer paso; **a la hora de cada hábito** con horario o recordatorio; y el **cierre** a la noche con lo que te falta. Si ya hiciste el hábito o el ritual, el aviso no llega. Hay botón “Probar”.
- En iPhone funcionan con Ritmo agregado a la pantalla de inicio (iOS 16.4 o más).
- Cómo funciona: la app calcula con su propio motor la agenda de avisos de los próximos 7 días y la sube a Supabase cada vez que cambian tus datos (desde cualquier dispositivo). Cada minuto `pg_cron` llama a la función `ritmo-push` (Edge Function con `web-push` y claves VAPID), que manda lo que venció a todos tus dispositivos suscriptos. Ver `supabase/ritmo_push.sql` y `supabase/functions/ritmo-push`.

**Metas que se adaptan**
- Si un hábito viene costando (lo cumplís menos del 40% en las últimas 2 semanas), Ritmo propone una meta más alcanzable basada en lo que realmente hacés (por ejemplo, de 20 a 8 páginas, o de 4 a 2 veces por semana). Si es un hábito de Sí/No, sugiere achicarlo (versión de 2 minutos, menos días u otro horario).
- Si está consolidado (90% o más y racha larga, o todas las semanas cumplidas), propone subir la vara.
- Nunca cambia nada sin que aceptes; “Mantener como está” la deja tranquila por 2 semanas. Aparece en Inicio, en el arranque, en Cómo vas y en el detalle del hábito.
- Al cambiar una meta (desde la sugerencia o editando el hábito), los días anteriores conservan la meta que tenían: tu historial y tus rachas no cambian.

**Hábitos (sin límite)**
- 5 tipos: Sí/No, Contador (vasos de agua), Cantidad con unidad (min, páginas, km, $), **Tiempo** y **Evitar** (malos hábitos: cada día limpio cuenta).
- **Tiempo** (sin meta): tocás ▶, corre el cronómetro y al terminar se guarda cuánto le dedicaste. Varias veces en el día se suman (“⏱ 1 h 05 · 3 veces”). Si arrancás otro hábito de tiempo con uno corriendo, el anterior se guarda solo y cambia. Ideal para llamados, reuniones o estudio.
- Frecuencias: todos los días, días específicos o X veces por semana.
- **No negociables:** marcá los hábitos que tenés que hacer sí o sí. Van primero en Hoy con su contador, se destacan en la lista, en Mi día y en Hábitos; Cómo vas te avisa si quedan pendientes a la tarde, el resumen semanal y Análisis muestran su cumplimiento y la racha de días completos, y el aviso de cierre te recuerda los que faltan.
- **Horario** opcional: el mismo cada día o distinto por día de la semana (desde y, si querés, hasta). En Hoy los hábitos se ordenan por hora, se ubican solos en mañana/tarde/noche y muestran “Ahora”, “En 15 min” o “Atrasado”; el recordatorio avisa a la hora de inicio.
- Emoji, color, categoría, momento del día, recordatorio y “por qué lo hacés”.
- **Cómo se cumple:** “Solo marcar” o “Cuenta tiempo”. Los que cuentan tiempo tienen un botón ▶ para iniciarlos con cronómetro (con pausa, sigue aunque cierres la app) o pomodoro; al terminar se guarda el tiempo dedicado y, si querés, se marca como hecho. Los hábitos en minutos suman lo cronometrado. El tiempo también se puede cargar o ajustar a mano, y se ve en el detalle de cada hábito y en Análisis.
- Notas por día, “saltear día justificado” (no rompe la racha), archivar, reordenar, plantillas rápidas.

**Ánimo y diario**
- Ánimo 1–5, energía, estrés, horas de sueño, emociones, etiquetas de contexto, gratitud y diario libre.
- Tendencias, “tu año en píxeles”, sueño vs ánimo (correlación), emociones frecuentes, ánimo por contexto, buscador del diario.

**Análisis**
- Cumplimiento diario + media móvil de 7 días + ánimo superpuesto, comparado contra el período anterior.
- Mapa de constancia anual estilo GitHub, tendencia semanal, rendimiento por día de la semana, hora pico.
- Ranking de hábitos con tendencia, **fuerza del hábito** (media móvil exponencial) y rachas.
- Radar de balance por área.
- **Qué hábitos mueven tu bienestar**: diferencia de ánimo/energía/estrés en días que cumplís vs que no.
- Insights automáticos en lenguaje natural.
- Página de detalle por hábito: evolución de la fuerza, heatmap, día de la semana, valores vs meta, mes a mes, impacto en el ánimo, notas.

**Mi día**
- Vista del día en bloques de Mañana, Tarde y Noche (en Hoy con el selector “Lista | Mi día”, o como pantalla propia). Cada bloque muestra primero los hábitos de ese momento sin hora fija y debajo una línea de tiempo por horas con los que tienen horario, del alto de su duración; los que se superponen se ven en cascada. Línea de “ahora”, resumen por bloque con lo hecho, y al final los hábitos “en cualquier momento”. Se puede mirar cualquier día, incluso futuros para planificar.

**Rescate y pronóstico**
- **Nunca dos veces seguidas:** si fallaste un hábito el último día que tocaba, hoy aparece primero en “Rescate”, con aviso al recuperarlo (y logro “Rescatista”).
- **Pronóstico:** avisa los hábitos que solés fallar en el día de la semana de hoy y proyecta cuándo llegás a 66 días seguidos (hábito automático) o a fuerza 80% (consolidado).

**Cómo vas (análisis sin IA)**
- Informe diario con puntaje de 0 a 100 y cuatro áreas con semáforo: Constancia, Descanso, Movimiento y Mente.
- Compara tus datos recientes con tu propia normal (últimas 4 semanas), detecta tendencias de 2 semanas y encuentra patrones entre hábitos y salud, el mismo día y al día siguiente (por ejemplo, cómo dormís después de entrenar).
- Recomendaciones por reglas (día de recuperación, estrés alto, hábitos en rescate o en riesgo) y resumen semanal con logros, cosas para mejorar y una sugerencia concreta.
- Todo se calcula en el dispositivo (`src/lib/coach.ts`), es gratis y siempre muestra el dato que respalda cada conclusión.

**Datos del reloj**
- Subís una captura de la app de tu reloj y se lee en el propio celular (OCR con Tesseract.js, gratis y sin enviar la imagen a ningún servidor): sueño, puntaje de sueño, pasos, FC en reposo, VFC, estrés, Body Battery, calorías, oxígeno y distancia. Revisás los números antes de guardar; también se pueden cargar a mano.
- En Ánimo, “Tu reloj” muestra la evolución de cada dato y qué hábitos lo mueven.

**Extras**
- Cargar o corregir cualquier día anterior (hábitos, cantidades, notas y ánimo) con el selector de fecha de Hoy, Ánimo o el Calendario.
- Calendario mensual con edición de cualquier día.
- Pomodoro configurable (duración, descansos corto/largo, ciclos, meta diaria, inicio automático) que sigue corriendo al cambiar de pestaña, más foco libre y respiración guiada 4-4-4-4.
- Objetivos con ritmo necesario (“necesitás ~3 por semana”) y revisión semanal.
- XP, niveles y 26 logros desbloqueables. Confeti y sonido al completar.
- Paleta de comandos (⌘K / Ctrl+K), atajos de teclado (N, 1–8).
- **Pestañas de abajo a tu gusto:** en Más → Editar pestañas (o en Ajustes) elegís hasta 5 secciones para la barra de abajo y su orden; el resto queda en “Más”. Se guarda en tu cuenta.
- **Extras y recuperar:** en Hoy (y en el calendario) podés marcar un hábito que no te tocaba ese día: queda como ⭐ Extra, no baja tu porcentaje del día y cuenta para tu semana. Si es de días fijos y lo fallaste el último día que te tocaba, aparece en “🛟 Para recuperar”: al hacerlo, ese día queda recuperado y la racha sigue. Un hábito ya hecho se puede sumar otra vez (⋯ → “Lo hice otra vez”, ✓×2).
- **Avisos por hábito** (Editar → 🔔 Avisos): X minutos antes de su horario, en varios horarios fijos o cada X tiempo dentro de una franja (por ejemplo, agua cada 2 h de 9 a 21), con mensaje propio y la opción de dejar de avisar cuando ya lo cumpliste (en los de cantidad, al llegar a la meta; el aviso muestra cuánto llevás). El arranque y el cierre del día también se pueden avisar con anticipación.
- **Cómo vas → Ideas** (sin IA, en el dispositivo):
  - *Mi lectura*: un resumen narrado de tu momento, tus pilares, tu mayor palanca, el patrón más fuerte y un foco para la semana.
  - *Qué pesa más en tu vida*: puntaje de 0 a 100 por hábito que combina el tipo de hábito (según tu categoría o el nombre: descanso, cuerpo, vida interior, vínculos…) con lo que miden tus datos (efecto en el resto de tus hábitos, ánimo, energía, estrés, sueño y el día siguiente, con un filtro estadístico para no tomar casualidades). Con pocos datos pesa más lo estimado; con más días, lo medido. Pilar / Importante / Complemento, también en el detalle de cada hábito.
  - *Por tipo de hábito*: cumplimiento por categoría, momento del día y frecuencia, con conclusiones.
  - *Cambios sugeridos* con botón para aplicarlos (sacar un día que nunca sale, mover el horario, encadenar, hacer no negociable un pilar, revisar un no negociable que no mueve nada, hábitos con un costo como menos sueño, pausar cuando hay demasiados) y *hábitos nuevos* solo cuando tus datos muestran una necesidad.
  - *Lo que descubrí*: sueño → cumplimiento y energía, sueño irregular, hábito ancla, inercia entre días, efecto del ritual, fin de semana, horarios, día de ánimo más bajo.
- **Mis roles** (Más → 🎭 Mis roles), sin configurar nada: la app detecta sola, por la categoría y el nombre de tus hábitos, qué roles vivís (Espiritual, Atleta, Esposo, Padre, Profesional, Creativo, Amigo, Aprendiz) y cada semana te dice “Esta semana estás siendo más Atleta que Espiritual”, con el % de cada rol, la evolución de las últimas 6 semanas y qué hábito levanta cada uno. Si un rol queda por debajo del 50% dos semanas seguidas o más, avisa (en Mis roles, Inicio, Cómo vas → Semana y Mi lectura). Los no negociables pesan el doble.
- **El mapa de tu vida** (Más → 🕸️ Mapa de tu vida, y en Cómo vas → Ideas): un mapa que se arma solo donde cada hábito es un nodo y las flechas muestran cuál arrastra a cuál (el mismo día si va después, o al día siguiente) y cómo mueven tu ánimo, energía, estrés y sueño; también si dormir bien hace que salgan otros hábitos. Verde = lo empuja, rojo = lo frena, punteado = posible. Marca tu “primera ficha” (el hábito que más arrastra, directo y en cadena), la cadena más fuerte (por ejemplo Oración → HIIT → más energía), lo que compite entre sí y los hábitos que van por su cuenta. Se ve como el grafo de Obsidian: puntos y líneas finas, y al tocar un punto se iluminan sus conexiones (verde lo empuja, rojo lo frena) con los números; se pueden arrastrar los puntos, mover el mapa y hacer zoom. Como compara muchos pares, la vara estadística es alta para no mostrar casualidades.
- Tema claro/oscuro/grafito/sistema, color de acento y tamaño de letra (5 niveles).
- Exportar backup JSON / CSV e importar.

## Cuentas y datos en la nube

Cada persona crea su cuenta con **usuario + PIN** desde la pantalla de inicio y entra desde cualquier celular o compu. Los datos se guardan en **Supabase** (proyecto compartido, tablas y funciones con prefijo `ritmo_`; ver `supabase/ritmo.sql`):

- El PIN se guarda encriptado (bcrypt) y nunca queda en el navegador; el dispositivo guarda solo un token de sesión.
- Las tablas están cerradas (RLS sin políticas): la app solo puede llamar a las funciones `ritmo_*`, que validan la sesión.
- 8 intentos fallidos bloquean el usuario 15 minutos.
- Cada cambio se sube solo; al volver a la app se traen los cambios hechos en otro dispositivo. El navegador guarda una copia para abrir rápido y funcionar sin conexión, y se borra al cerrar sesión.

## Instalar en el celular

Al abrir el link en el navegador del celular aparece un cartel para instalar Ritmo (botón directo en Android/Chrome, instrucciones de “Agregar a inicio” en iPhone). También está en Ajustes.

## Versión de un solo archivo

`npm run build:single` (versión sin cuentas, anterior a la nube) genera `dist/ritmo-single.html`: un HTML autocontenido (JS y CSS embebidos) que se puede publicar en cualquier lado, por ejemplo como Artifact de claude.ai para abrirlo desde el celular. Dentro de ese visor las descargas están bloqueadas, así que el backup se hace con **Copiar backup / Pegar backup**.

## Stack
React 18 + TypeScript + Vite, Zustand (estado persistente), Recharts (gráficos).
