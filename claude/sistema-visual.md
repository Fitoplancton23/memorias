# Sistema visual

Base: el moodboard «Dirección de motion graphics» (diciembre de 2026).

## Paleta

| Rol | Token | Valor |
|---|---|---|
| Papel | `--fondo` | `#f6f0e4` |
| Tinta | `--tinta` | `#222a1d` |
| Verde del nombre | `--marca` | `#33402b` |
| Sol | `--sol-1/2/3` | `#f5871f` `#e22d1c` `#74172d` |
| Salvia | `--salvia` | `#57654a` |
| Interacción | `--cursor` | `#b42318` |

El sol es atmósfera: nunca codifica un dato. Los colores por tipo de entidad
(`--tipo-*`) y las rampas de señal y calor no cambiaron.

Sobre el rojo del sol la tinta verde da 2,4:1: detrás de texto va sólo el lado
claro, y nunca detrás de un nombre de persona.

## Formas

- **El sol** con su aro y su órbita: cabecera de la línea de tiempo.
- **El paisaje** de la portada: mesetas, selva y salto dibujados a lápiz, con
  el sol de borde neto detrás y líneas finas con dos puntos. Es una evocación
  ilustrada, no una vista documentada de ningún lugar. Las tres capas del
  dibujo están en `public/paisaje/`; el sol y los trazos son vectores. Cada
  capa sigue al puntero entre 8 y 46 px: más cuanto más adelante está.
- **El hero del especial 65 años** (`Hero65.astro`): el número del afiche, el
  paisaje en capas, sol, hilos y cuñas verdes y naranjas. Sin el monumento.
  Capas en `public/paisaje65/`.
- **La placa para historias** (`historia.js` y `historia-dibujo.js`): el papel
  con grano, el paisaje a lápiz de la portada abajo y un solo sol, que asoma
  detrás de la foto o sobre el título. El paisaje nunca se mete debajo del
  texto. Un enlace que no entra se reduce al sitio. Una foto
  vertical usa todo el alto útil y lleva el texto sobre su borde de abajo.
- **La placa del antes y después** (especial 65 años): el antes arriba y el
  hoy abajo, las dos enteras y con su rótulo encima, en el mismo lenguaje que
  la placa de una memoria.
- **La entrada de la portada**: el sol del paisaje sale en el medio de la
  pantalla, sobre el isotipo, y viaja hasta su lugar mientras el papel se
  desvanece. La intro termina en la portada, no la tapa y se va. Una vez por
  visita; sin movimiento si se pidió reducirlo.
- **El destello** entre dos líneas (`Destello.astro`): separador. También marca
  en el espinazo el hito que se está mirando.
- **La copia en papel**: las fotos con borde claro, enteras y sin recortar.

El moodboard trae partículas. No se usan: `CLAUDE.md` las prohíbe.

## Movimiento

- Easing in-out cúbico (`--ease`); rebote de 3–5 % sólo al llegar (`--ease-llega`).
- El nombre «Memorias» se enfoca (20 px → 0) y cierra el tracking. Sólo él: el
  desenfoque nunca toca un nombre de persona ni una fotografía.
- En la línea de tiempo el sol se abre y revela cada foto, una sola vez.
- Con `prefers-reduced-motion` no hay movimiento y nada queda oculto.

## El mapa

Dentro del lienzo `--tipo-lugar` es el vino del sol: la lente es un aro de papel
con filo vino. Los puntos de una memoria van en verde, planos y sin foto, para
que no se confundan con un lugar. Rutas en naranja tostado, agua en verde agua.
El velo de entrada es el sol que se abre. Los marcadores no cambiaron de tamaño
ni de posición: la separación sigue igual.

La entrada al sitio es la pantalla de carga: el isotipo se dibuja, el sol sube
detrás y al salir se abre. No hay video de intro.

## Pendiente del moodboard

Sonido y el pasaje entre páginas («match cut»).

## Tamaños de letra y de toque

Buena parte del público tiene setenta años. En el sitio público el texto común es de 17 px, ningún texto baja de 13 px (`scripts/test-letra.mjs`) y lo que se toca con el dedo mide 44 px. El panel y los linajes quedan afuera.
