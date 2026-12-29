import assert from 'node:assert/strict';
import { vigente, paresVisibles, lugaresQueFaltan, gesto, separarDeHoy } from '../src/lib/especial.js';

const cfg = { desde: '2026-12-01', hasta: '2027-10-03' };
assert.equal(vigente('2026-11-30', cfg), false);
assert.equal(vigente('2026-12-01', cfg), true);
assert.equal(vigente('2027-10-03', cfg), true);
assert.equal(vigente('2027-10-04', cfg), false);

const m = {
  vieja: { archivo: 'a.jpg', lugares: ['plaza'] },
  nueva: { archivo: 'b.jpg', lugares: ['plaza'] },
  relato: { lugares: ['escuela'] },
  sola: { archivo: 'c.jpg', lugares: ['terminal'] },
};
const v = paresVisibles([
  { antes: 'vieja', hoy: 'nueva' },
  { antes: 'vieja', hoy: 'no-publicada' },
  { antes: 'relato', hoy: 'nueva' },
], m);
assert.equal(v.length, 1);
assert.deepEqual(lugaresQueFaltan(Object.values(m), v), ['terminal']);
/* Sobre la foto: un temblor es un toque, de costado mueve la línea, y de
   arriba abajo es desplazar la página: ni abre ni mueve. */
assert.equal(gesto(0, 0), 'toque');
assert.equal(gesto(5, -5), 'toque');
assert.equal(gesto(-30, 4), 'arrastre');
assert.equal(gesto(3, 40), 'nada');
/* Las de hoy salen del archivo; la del medio de una serie se queda. */
const s = separarDeHoy(['vieja', 'media', 'nueva', 'suelta'].map(slug => ({ slug })),
  [{ antes: 'vieja', hoy: 'media' }, { antes: 'media', hoy: 'nueva' }]);
assert.deepEqual(s.archivo.map(x => x.slug), ['vieja', 'media', 'suelta']);
assert.deepEqual(s.deHoy.map(x => x.slug), ['nueva']);
console.log('especial: ok');
