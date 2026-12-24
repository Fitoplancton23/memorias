/* El orden de la línea de tiempo, en un solo lugar.
   -------------------------------------------------------------------------
   Lo usan la línea de tiempo y el «anterior / siguiente» de cada memoria. Si
   cada pantalla ordenara por su cuenta, «siguiente» llevaría a una que en la
   línea de tiempo está en otro lado.

   Por año y, dentro del mismo año, por título. Una memoria sin año no tiene
   anterior ni siguiente, ni es el de ninguna: ponerla entre dos sería afirmar
   una fecha que el archivo no sabe.                                        */

export function compararEnLinea(a, b) {
  return (a.anio ?? Infinity) - (b.anio ?? Infinity) || a.titulo.localeCompare(b.titulo);
}

/* `todas` son documentos del snapshot tal cual. */
export function vecinas(d, todas) {
  const enLinea = todas
    .filter(o => o.fecha?.ref)
    .map(o => ({ slug: o.slug, titulo: o.titulo, anio: o.fecha.ref }))
    .sort(compararEnLinea);
  const i = enLinea.findIndex(o => o.slug === d?.slug);
  if (i < 0) return { anterior: null, siguiente: null };
  return { anterior: enLinea[i - 1]?.slug ?? null, siguiente: enLinea[i + 1]?.slug ?? null };
}
