/* El especial por los 65 años: fotos de antes y de hoy.
   Los pares los elige una persona, nunca el sistema: que dos fotos muestren el
   mismo lugar desde el mismo punto es algo que se mira, no que se deduce. */
export const especial = {
  titulo: 'Especial 65 años',
  bajada: 'Mirá cómo cambió el pueblo',
  desde: '2026-12-01',
  hasta: '2027-10-03',
  /* { antes: 'slug-de-la-memoria-vieja', hoy: 'slug-de-la-foto-actual' } */
  pares: [],
};

/* `dia` es AAAA-MM-DD: así se compara como texto, sin husos horarios. */
export const vigente = (dia, { desde, hasta } = especial) => dia >= desde && dia <= hasta;

/* Un par se muestra sólo si las dos memorias están publicadas y tienen foto.
   Media comparación no es una comparación. */
export const paresVisibles = (pares, memorias) => pares
  .map(p => ({ antes: memorias[p.antes], hoy: memorias[p.hoy] }))
  .filter(p => p.antes?.archivo && p.hoy?.archivo);

/* Los lugares que ya tienen alguna foto en el archivo y todavía no su
   comparación: son los que se le piden a la gente, con nombre. */
export const lugaresQueFaltan = (memorias, visibles) => {
  const hechos = new Set(visibles.flatMap(p => [...(p.antes.lugares || []), ...(p.hoy.lugares || [])]));
  return [...new Set(memorias.filter(m => m.archivo).flatMap(m => m.lugares || []))]
    .filter(l => !hechos.has(l));
};
