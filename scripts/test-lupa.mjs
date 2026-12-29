/* Acercar una fotografía: el tope lo pone el escaneo pero nunca baja del piso
   garantizado, y dentro del cuadro nunca queda hueco. Los dos invariantes se
   verifican rompiendo la función a propósito, al final. */
import { encuadre, nativo, tope, eje, encajar, acercar, recorrer,
         geometria, inicial, hayHueco, LUPA, fueraDe } from '../src/lib/lupa.js';

let fallan = 0;
const caso = (nombre, dio, esperado) => {
  const a = JSON.stringify(dio), b = JSON.stringify(esperado);
  if (a !== b) { fallan++; console.error(`  ✗ ${nombre}: dio ${a}, esperaba ${b}`); }
};
const cerca = (nombre, dio, esperado, tol = 1e-6) => {
  if (Math.abs(dio - esperado) > tol) { fallan++; console.error(`  ✗ ${nombre}: dio ${dio}, esperaba ${esperado}`); }
};
const ok = (nombre, cond) => { if (!cond) { fallan++; console.error(`  ✗ ${nombre}`); } };

/* ---- encuadre: lo que hace object-fit: contain, en números ---- */
caso('foto más ancha que el cuadro', encuadre([3000, 2000], [600, 600]), [600, 400]);
caso('foto más alta que el cuadro', encuadre([2000, 3000], [600, 600]), [400, 600]);
caso('misma proporción', encuadre([1200, 800], [600, 400]), [600, 400]);
caso('foto chica: contain también la agranda', encuadre([300, 200], [600, 400]), [600, 400]);
caso('cuadro degenerado', encuadre([3000, 2000], [0, 600]), [0, 0]);
caso('foto sin medidas', encuadre([0, 0], [600, 400]), [0, 0]);

/* ---- nativo: un píxel de pantalla, un píxel de escaneo ---- */
cerca('escaneo grande: nativo 5x', nativo([3000, 2000], [600, 400]), 5);
cerca('escaneo justo: nativo 1x', nativo([600, 400], [600, 400]), 1);
cerca('escaneo chico: nunca por debajo de 1', nativo([300, 200], [600, 400]), 1);
cerca('escaneo apenas mayor', nativo([700, 467], [600, 400]), 700 / 600);
cerca('cuadro degenerado', nativo([3000, 2000], [0, 0]), 1);

/* ---- tope: el escaneo manda, pero con piso y con techo ----
   El piso existe porque sin él un escaneo de 900 px en una pantalla de
   escritorio daba 1,22 y la lupa no hacía nada. */
cerca('escaneo grande: manda la resolución', tope([3000, 2000], [600, 400]), 5);
cerca('escaneo justo: igual se garantiza el piso', tope([600, 400], [600, 400]), LUPA.GARANTIZADO);
cerca('escaneo chico: el piso', tope([300, 200], [600, 400]), LUPA.GARANTIZADO);
cerca('escaneo modesto: el piso, no 1,22', tope([900, 600], [734, 489]), LUPA.GARANTIZADO);
cerca('escaneo enorme: el techo', tope([30000, 20000], [600, 400]), LUPA.TECHO);
ok('el tope nunca baja del piso', [[300,200],[600,400],[900,600],[1500,1000]]
   .every(n => tope(n, [600, 400]) >= LUPA.GARANTIZADO - 1e-9));
ok('el tope nunca pasa el techo', [[600,400],[9e4,6e4]]
   .every(n => tope(n, [600, 400]) <= LUPA.TECHO + 1e-9));
ok('el doble toque siempre llega', [[300,200],[900,600],[3000,2000]]
   .every(n => Math.min(LUPA.TOPE_DOBLE, tope(n, [600, 400])) === LUPA.TOPE_DOBLE));

/* ---- eje: tapa y se pega, no tapa y se centra ---- */
cerca('no tapa: centrado', eje(-999, 400, 600), 100);
cerca('tapa justo: pegado', eje(-999, 600, 600), 0);
cerca('tapa: no se pasa por la izquierda', eje(50, 1200, 600), 0);
cerca('tapa: no se pasa por la derecha', eje(-999, 1200, 600), -600);
cerca('tapa: en el medio queda donde está', eje(-300, 1200, 600), -300);

/* ---- encajar y acercar ---- */
const geo = geometria([3000, 2000], [600, 600]);   /* encuadrada 600x400, tope 5 */
caso('geometría', [geo.encuadrada, geo.tope, geo.nativo], [[600, 400], 5, 5]);
caso('inicial: centrada vertical', inicial(geo), { k: 1, x: 0, y: 100 });
caso('no se puede alejar más que el tamaño', encajar({ k: .3, x: 0, y: 0 }, geo), { k: 1, x: 0, y: 100 });
caso('no se puede acercar más que el tope', encajar({ k: 99, x: -1e9, y: -1e9 }, geo).k, 5);

const a = acercar(inicial(geo), geo, [300, 300], 2);
cerca('acercar en el centro deja el centro quieto (x)', (300 - a.x) / a.k, 300);
cerca('acercar en el centro deja el centro quieto (y)', (300 - a.y) / a.k, 200);
ok('acercado al doble no deja hueco', !hayHueco(a, geo));

const esq = acercar(inicial(geo), geo, [0, 0], 3);
caso('acercar en la esquina se pega a la esquina', [esq.x, esq.y], [0, 0]);
ok('la esquina no deja hueco', !hayHueco(esq, geo));

const vuelta = acercar(esq, geo, [0, 0], 1);
caso('volver a 1 vuelve a centrar', vuelta, { k: 1, x: 0, y: 100 });

/* ---- recorrer ---- */
const r = recorrer(acercar(inicial(geo), geo, [300, 300], 2), geo, 1e6, 1e6);
caso('recorrer a lo bestia se pega al borde', [r.x, r.y], [0, 0]);
const r2 = recorrer(inicial(geo), geo, 500, 500);
caso('en su tamaño no se recorre', r2, { k: 1, x: 0, y: 100 });

/* ---- una foto más angosta que el cuadro: se centra en x siempre ---- */
const alta = geometria([1000, 3000], [600, 600]);   /* encuadrada 200x600 */
caso('vertical: encuadrada', alta.encuadrada, [200, 600]);
caso('vertical en su tamaño: centrada en x', inicial(alta), { k: 1, x: 200, y: 0 });
const alta2 = acercar(inicial(alta), alta, [300, 300], 2);
cerca('vertical al doble: ya tapa, se puede pegar', alta2.x, 100);
ok('vertical al doble no deja hueco', !hayHueco(alta2, alta));

/* ---- 2000 al azar: ninguna secuencia de gestos deja hueco ---- */
let semilla = 20261009;
const az = () => (semilla = (semilla * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let conHueco = 0, fueraDeTope = 0;
for (let i = 0; i < 2000; i++) {
  const g = geometria([200 + Math.round(az() * 4000), 200 + Math.round(az() * 4000)],
                      [200 + Math.round(az() * 800), 200 + Math.round(az() * 800)]);
  let e = inicial(g);
  for (let j = 0; j < 12; j++) {
    if (az() < .5) e = acercar(e, g, [az() * g.cuadro[0], az() * g.cuadro[1]], az() * 8);
    else e = recorrer(e, g, (az() - .5) * 2000, (az() - .5) * 2000);
    if (hayHueco(e, g)) conHueco++;
    if (e.k < 1 - 1e-9 || e.k > g.tope + 1e-9) fueraDeTope++;
  }
}
ok(`${conHueco} estados con hueco`, conHueco === 0);
ok(`${fueraDeTope} escalas fuera del tope`, fueraDeTope === 0);

/* ---- el invariante se verifica rompiéndolo ---- */
const roto = { k: 2, x: -1200, y: -900 };   /* corrido mucho más allá del borde */
ok('hayHueco detecta un corrimiento pasado de largo', hayHueco(roto, geo));
ok('hayHueco detecta una foto chica descentrada', hayHueco({ k: 1, x: 0, y: 0 }, alta));
ok('hayHueco acepta el estado que devuelve encajar', !hayHueco(encajar(roto, geo), geo));

const foto = { left: 0, right: 375, top: 200, bottom: 500 };
ok('un toque en lo oscuro, arriba o abajo, es afuera', fueraDe(180, 100, foto) && fueraDe(180, 600, foto));
ok('un toque sobre la foto no es afuera', !fueraDe(180, 350, foto) && !fueraDe(0, 200, foto));
ok('a los costados de una foto angosta también es afuera',
   fueraDe(10, 300, { left: 80, right: 295, top: 0, bottom: 700 }));

if (fallan) { console.error(`${fallan} caso(s) de lupa fallan`); process.exit(1); }
console.log('48 casos de lupa + 2000 al azar: todos pasan');
