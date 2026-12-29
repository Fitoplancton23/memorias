# Memorias de mi pueblo — reglas del proyecto

Archivo histórico de **Aristóbulo del Valle y Salto Encantado**
(Misiones). Astro estático, datos en Supabase, build que baja a `snapshot.json`.

---

## La regla maestra

> **LA MEMORIA ES LA ENTIDAD CENTRAL DEL PROYECTO.**

Esto **no** es una aplicación de genealogía. Es un archivo de memoria histórica,
y la memoria es lo que conecta a las personas, las familias, los lugares y los
acontecimientos.

Una memoria puede ser una foto familiar, una foto de un acontecimiento, una
casa, una institución, una obra pública, una celebración, una escena cotidiana
o un relato. Todas valen lo mismo.

### Lo que se sigue de ahí

**La foto de hoy es la excepción: es del especial por los 65 años, no del
archivo.** Se guarda como memoria, pero no sale en el mapa, la línea de tiempo,
las fichas ni las cuentas: se ve en el especial y dentro de la memoria del
antes, como «Ver la foto de hoy de este lugar». La que además es el antes de
otra comparación sí queda en el archivo. Cubierto por tests.

**Una memoria incompleta sigue siendo una memoria.** Que falte la fecha, la
ubicación o el nombre de quienes aparecen **nunca** es motivo para descartarla,
esconderla ni "resolverla" inventando. La incertidumbre es un dato: se muestra,
no se tapa.

**Todo vínculo que no sea de parentesco tiene que estar respaldado por una
memoria real.** Vale entre personas, entre linajes, y también entre una
persona y un lugar o un acontecimiento: si el frontend dibuja una conexión,
tiene que poder nombrar la memoria que la justifica. Una curva que no se puede
explicar no se dibuja.

Y la leyenda tiene que nombrarlas a todas. Dos líneas que significan cosas
distintas tienen que verse distintas de verdad, y una línea que la leyenda no
menciona se lee como la que sí menciona: ahí el dibujo miente sin que nadie lo
haya decidido.

**Una memoria con dos personas de familias distintas NO dice que sean
parientes.** Dice que existe una memoria que las relaciona. Son cosas
diferentes y el sistema no las mezcla: el parentesco vive en
`nucleos_familiares` y `nucleo_hijos`; lo histórico, en `memoria_personas`.

**Y una memoria se relaciona con otra sólo por algo que se pueda nombrar.**
La persona que vuelve a aparecer, el lugar, el acontecimiento, el año exacto.
"Relacionadas" a secas es una afirmación del archivo que nadie puede
verificar, y además nadie hace clic. No relacionan la década —con ciento
cuarenta memorias en ochenta años casi todas la comparten, y una relación que
alcanza a todos no relaciona a nadie— ni el parecido del título: dos "Acto
escolar" de escuelas distintas no tienen nada que ver, y suponerlo sería
inventar un dato. Cubierto por tests.

**Una persona se carga con nombre, apellido y apodo, los tres opcionales, y
alcanza con uno.** En el pueblo hay gente a la que nadie nombró nunca de otra
manera que por el apodo, y hay gente de la que sólo sobrevivió el apellido.
Inventarle un nombre a alguien para que la fila entre es inventar un dato.
Los tres vacíos sí se rechazan, y no por prolijidad: una fila así no se puede
nombrar, ni buscar, ni mostrar. La regla vive en el panel y en la base —la
clave secreta escribe sin pasar por el panel—. Cubierto por tests.

**Un lugar es una entidad, no una coordenada.** Es un sitio con nombre —la
Escuela Normal, la casa de Juan Potkova, la vieja terminal— y tiene una
coordenada representativa que se fija una vez y sólo cambia si alguien la
edita. Nunca se recalcula sola: un mapa cuyos marcadores se corren cada vez
que entra una foto es un mapa en el que no se puede confiar.

**Y un lugar puede no ser un punto.** «La picada Propaganda» es un camino de
dos kilómetros con memorias repartidas a lo largo: marcarla con un pin afirma
que las cosas pasaron en ese metro cuadrado y esconde lo único que la hace
reconocible, que es el recorrido. Por eso un lugar puede tener **traza**, una
línea quebrada que acompaña a la coordenada sin reemplazarla. Si el lugar
tiene coordenada propia, ésa manda; si no, el marcador sale del medio del
**recorrido** —no del punto del medio de la lista, que en una picada en ele es
un codo arbitrario—. Se dibuja como una franja y no como una línea: una línea
se lee como una calle con su borde exacto, y una picada no lo tiene. Cubierto
por tests.

Una **avenida** es la excepción: el mapa base ya la dibuja, con sus dos manos,
y una línea encima la corre de la calle y marca un solo lado del boulevard. Su
traza fija el tramo —dónde va el marcador y dónde se puede tocar— y no se
pinta. Cubierto por tests.

**Una memoria puede tener su propia ubicación, más precisa que la del lugar y
distinta de ella.** El patio y el salón de actos son dos puntos dentro de la
misma escuela, y no son dos lugares. Esa coordenada se guarda con toda la
precisión disponible aunque hoy la pantalla todavía no haga nada espectacular
con ella: mañana puede sostener recorridos, reconstrucciones o comparar una
fotografía vieja con el espacio actual.

**Nunca perder precisión disponible. Nunca inventar precisión que no
tenemos.** Si sólo se sabe el lugar, la memoria no lleva punto, y eso no es un
hueco: es el dato. Y una memoria puede tener punto sin tener lugar —alguien
reconoce la esquina pero no sabe de quién era la casa—, que también es un
estado válido y que antes se tiraba.

**El mapa general muestra lugares.** Los puntos de las memorias existen dentro
del lugar, al entrar y al acercarse, y nunca con el mismo lenguaje visual que
un lugar. Un pin por foto en el mapa general convierte el archivo en una nube
de puntos, que es exactamente lo que este proyecto no es.

**Ningún marcador queda detrás de otro.** Dos lugares a quince metros caen en
el mismo píxel cuando el mapa está alejado, y el tapado deja de existir en
pantalla sin que nada lo diga. Se separan lo mínimo necesario al dibujar —la
coordenada guardada no se toca— y, donde el corrimiento se nota, una línea fina
va hasta el punto verdadero: el mapa no finge que el lugar está ahí, dice que
lo corrió. Cubierto por tests.

**La misma memoria se alcanza desde las dos vistas y desde el directorio:** el
mapa, la línea de tiempo, una persona. Todo lleva a todo, siempre a través de
entidades reales.

---

## Las dos vistas, y el directorio

| | Pregunta |
|---|---|
| **Mapa** | ¿Dónde ocurrió? |
| **Línea de tiempo** | ¿Cuándo? ¿Qué ocurrió? ¿Qué sabemos? |
| Personas y familias | ¿Quiénes están relacionados? |

El tiempo no es una vista aparte del archivo de memorias: **es** el archivo de
memorias, leído en su orden natural. Por eso la línea de tiempo vive en
`/memorias/` y no en una dirección propia — y por eso la dirección no cambió
cuando cambió el rótulo del menú: los enlaces que alguien ya mandó por WhatsApp
tienen que seguir funcionando.

Personas y familias es un directorio, no una lectura del archivo: se entra a
buscar a alguien, no a recorrer nada.

El lienzo de linajes está **retirado del sitio público** mientras el parentesco
siga casi vacío. Dibuja familias de una sola persona, y una pantalla que promete
el árbol genealógico y muestra a alguien solo dice algo falso sobre esa familia.
El código sigue en `/linajes/` y vuelve cuando haya parentescos cargados.

No son sistemas independientes: es **un solo archivo de memorias visto desde
dos perspectivas**. Personas, familias, lugares, fechas y coordenadas se
desprenden de las memorias, no compiten con ellas. Por eso el recorrido es de
ida y vuelta —del árbol a la persona a sus memorias, del mapa al lugar a sus
memorias— y por eso una sola memoria alimenta las tres vistas a la vez.

El recorrido que el sistema tiene que permitir sin fricción:

```
Lugar → Memoria → Persona → Familia → Memoria → Lugar
```

Cuando una ficha de persona dice **"aparece en 5 memorias"**, ese número no es
un dato: es una puerta. Es donde ocurre el descubrimiento que justifica todo el
proyecto — *vine a buscar a mi bisabuelo, encontré su familia, descubrí cinco
memorias, descubrí que aparece con otra familia, descubrí un lugar*.

---

## La interfaz habla como una persona

Nunca se le pide a quien visita que entienda el modelo de datos. En pantalla no
existen "nodos", "aristas", "entidades" ni "documentos": existen **personas**,
**familias**, **memorias**, **lugares** y **acontecimientos**.

Buena parte del público va a tener setenta años.

---

## Prohibiciones

- **No** crear relaciones artificiales para que algo se vea mejor.
- **No** generar nodos decorativos, puntos aleatorios ni partículas.
- **No** usar fuerzas para decidir la estructura genealógica: la familia es
  grilla calculada, las fuerzas sólo acomodan el contexto.
- **No** separar una pareja: se dibuja alineada horizontalmente.
- **No** sacrificar legibilidad genealógica para reducir cruces.
- **No** mostrar cientos de conexiones con la misma intensidad.
- **No** inventar datos que el archivo no tiene. Si falta, se dice que falta.

---

## Se busca por apodo

En el pueblo nadie se busca por el nombre del documento: se busca por el
apodo —"el Negro", "la Tana"— y se escribe sin acentos, de apuro, desde el
celular. El buscador pliega tildes —la ñ también, porque se está buscando y
no escribiendo— y mira el nombre, el apellido y todos los apodos y alias por
igual. Cuando encuentra por un apodo, lo dice: un resultado que no se puede
explicar es un resultado en el que no se puede confiar. Cubierto por tests.

Una memoria se busca igual, y por cualquier hilo del que alguien se acuerde
—el baile, la escuela, mi abuelo, 1948—: las palabras se reparten entre
todos los campos, porque nadie recuerda el título que le puso quien la
cargó. El mismo campo en las dos vistas, en el mismo lugar de la pantalla:
dos buscadores distintos con la misma función obligan a aprender dos veces
lo mismo. Lo que cambia es qué hace cada vista con lo que encuentra.

Y siempre dice por dónde la encontró. Gana el hilo que explica **más** de lo
que se escribió, no el primero que calza una palabra: en un pueblo el
apellido se repite, así que quien escribe "María Ejemplo" no puede leer "por
Juan Ejemplo".

Un buscador que no encuentra falla en silencio: devuelve vacío, y vacío se
lee como "esa persona no está en el archivo".

---

## Lo que el archivo no sabe, lo sabe la gente

Cada memoria lleva una puerta para aportar un dato —quién es el de la
izquierda, en qué año fue, de quién era esa casa— por WhatsApp o por correo,
con el mensaje ya escrito y el enlace de la memoria adentro. El sitio es
estático y no tiene servidor: los canales son los que la gente ya usa, y eso
también es una decisión, no una limitación.

---

## Cómo se nombra un hueco

Un dato que falta se dice **«dato pendiente»**, siempre con esas dos palabras,
en cursiva y en la columna del valor. Nunca «no se sabe» ni «no sabemos»: eso
pone al archivo a dar explicaciones y suena a que nadie se va a ocupar. «Dato
pendiente» dice lo mismo y además dice que alguien lo va a completar, que es
exactamente lo que pasa acá.

Y la puerta para completarlo es una sola frase, igual en todo el sitio:
**«¿Podés aportarnos algún dato? No dudes en escribirnos.»** Enumerar lo que
podría faltar —quién es, de qué año, de quién era la casa— ya está dicho
arriba, en la ficha, donde cada hueco se nombra solo. Repetirlo suena a
instructivo.

---

## El archivo muestra; interpretar es de quien mira

No hace falta que el sistema registre el rol de cada persona en cada memoria
—quién fue la reina, quién el alumno, quién el concejal—. Eso lo reconoce
quien mira, con la foto, el título y a veces la descripción. Un pueblo sabe
leer sus propias fotos.

La regla general: antes de agregar un campo para que el sitio pueda afirmar
algo, preguntarse si el lector ya lo ve. La web no tiene que hacer
absolutamente todo, y cada campo de más es trabajo de carga que recae sobre
una persona sola.

---

## El administrador no es el público

Matías cura: recibe, verifica, identifica personas, busca coordenadas, carga y
publica. Ese proceso **no se ve desde el sitio**. Para quien visita sólo existe
la memoria publicada.

El criterio de que el panel de carga esté terminado no es que funcione: es que
Matías cargue una memoria solo.

---

## Privacidad

- `vive` tiene tres estados y el tercero importa: no saber si alguien vive no es
  lo mismo que saber que no vive. Ante la duda, se presume viva por la regla de
  los 100 años y se le ocultan fechas y notas. Cubierto por tests.
- `estado = 'pendiente'` no sale al sitio. La compuerta está en la RLS.
- **Lo que no se publica no sale de la base.** Ocultarlo al compilar no alcanza:
  la clave pública viaja en el código y con ella se pregunta directo. Sin sesión
  se leen `personas_publicas` y `memorias_publicas` (`db/27_publico.sql`), que
  ya vienen sin las fechas y notas de quien se presume vivo; las tablas no. La
  regla de los 100 años está en los dos lados y se cambia en los dos.
- **El permiso de quien aportó la memoria se registra, y sin un sí anotado la
  memoria no se publica.** Tres estados, como `vive`: autorizó, todavía no se
  le preguntó, pidió que no. El tercero es el canal de baja — esa memoria no se
  borra, queda con el permiso negado, porque borrarla perdería el registro de
  que alguien pidió salir. Las demás sí se borran desde el panel: una carga
  repetida o una prueba no tienen nada que registrar, y despublicarlas sólo deja
  basura que alguien tiene que volver a mirar en cada revisión. Las dos
  compuertas —no publicar sin permiso, no borrar la que pidió salir— son
  triggers de la base y no políticas de RLS: la clave secreta saltea la RLS, no
  un trigger. Cubierto por tests.
- Mientras haya datos de demostración mezclados, la cinta de aviso no se puede
  perder: una genealogía inventada de un pueblo real, sin avisar, es
  desinformación sobre familias que existen.

---

## Lo visual se mira, no se deduce

Un cambio de pantalla no está hecho cuando compila ni cuando pasan los tests:
está hecho cuando alguien **abrió la página y la miró**. Varios de los peores
errores de este proyecto no aparecían leyendo el diff — un recuadro negro que
el navegador dibuja solo, ciento cincuenta nodos moviéndose en cada clic, un
encuadre corrido justo por debajo del panel. Aparecieron sacando una captura.

Y lo que se puede medir, se mide: cuántos elementos se movieron y cuánto,
cuántos rótulos se encimaron, cuánto del contenido quedó fuera del cuadro. Un
"se ve mejor" no es una verificación.

Cuando arreglás lo que alguien señaló, medí **toda la pantalla**, no sólo la
parte señalada. El error de medir únicamente lo que se pidió ya pasó: la
familia quedó quieta, se dio por cerrado el problema, y las ciento cincuenta y
seis memorias que seguían viajando en cada clic las tuvo que volver a señalar
Facundo.

Un invariante —que nada quede tapado, que nada se corra sin motivo, que una
posición salga del dato y no del orden— vive en una función pura con tests, y
el test se verifica **rompiendo la función a propósito** y viendo que falle.

---

## Documentación

- `claude/usuarios.md` — para quién es esto y qué necesita. La base de público:
  cuando una decisión de interfaz dude, se resuelve contra ahí.
- `claude/arquitectura-tecnica.md` — el pipeline, el modelo, las decisiones.
- `claude/sistema-visual.md` — paleta validada, lenguaje de formas, movimiento.
- `claude/roadmap.md` — sprints y bloqueos.
- `claude/investigacion-familysearch.md` — cómo lo resuelve FamilySearch.
- `claude/ric-records-in-contexts.md` — la norma del ICA: por qué no se
  implementa todavía y qué quedó preparado para que después se pueda.
- `claude/anatomia-linajes.md` — cómo está construida la red, y qué le falta.
- `db/esquema.md` — el volcado de la base y lo que cambió después.

Antes de cambiar algo que esté escrito ahí, leerlo. Si la decisión cambia, se
actualiza el documento en el mismo movimiento — dos documentos que se
contradicen cuestan más que ninguno.
