/* «Siguiente» tiene que ser la que sigue en la línea de tiempo, y lo que no
   tiene año no se intercala en ningún lado. */
import { vecinas, compararEnLinea } from '../src/lib/linea.js';

let fallan = 0, casos = 0;
const igual = (que, a, b) => {
  casos++;
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    fallan++; console.error(`  ✗ ${que}: ${JSON.stringify(a)} en vez de ${JSON.stringify(b)}`);
  }
};
const m = (slug, ref, titulo = slug) => ({ slug, titulo, fecha: { ref } });

const todas = [m('c', 1980), m('sin', null), m('a', 1950), m('b2', 1966, 'Zanja'), m('b1', 1966, 'Acto')];
const v = s => vecinas(todas.find(x => x.slug === s), todas);

igual('la primera no tiene anterior', v('a'), { anterior: null, siguiente: 'b1' });
igual('el mismo año se ordena por título', v('b1'), { anterior: 'a', siguiente: 'b2' });
igual('en el medio', v('b2'), { anterior: 'b1', siguiente: 'c' });
igual('la última con año no sigue a la que no tiene', v('c'), { anterior: 'b2', siguiente: null });
igual('sin año no hay vecinas', v('sin'), { anterior: null, siguiente: null });
igual('una que no está', vecinas(m('x', 1970), todas), { anterior: null, siguiente: null });
igual('el orden de entrada no cambia nada', vecinas(todas[3], [...todas].reverse()), v('b2'));
igual('sin año va al final', [{ anio: null, titulo: 'a' }, { anio: 2000, titulo: 'b' }]
  .sort(compararEnLinea).map(x => x.titulo), ['b', 'a']);

if (fallan) { console.error(`${fallan} caso(s) del orden de la línea de tiempo fallan`); process.exit(1); }
console.log(`${casos} casos del orden de la línea de tiempo: todos pasan`);
