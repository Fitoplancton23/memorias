import { lugaresDeMemoria } from '../src/lib/lugares.js';

/* Lector de Supabase para el build.
   -------------------------------------------------------------------------
   Devuelve exactamente las mismas filas que devolvería tabla() leyendo los
   CSV: mismos nombres de columna, mismos formatos. Así el resto del pipeline
   —fechas.mjs, linajes.mjs, la red, la grilla, las vistas— no se entera de
   dónde vinieron los datos, y el lector de CSV sigue sirviendo de respaldo.

   No se usan las vistas v_* acá a propósito: el build necesita las filas
   crudas para rearmar el grafo, y las vistas ya están resolviendo otra cosa
   (el panel de detalle, el mapa, la línea de tiempo del lado del servidor).

   Variables de entorno:
     SUPABASE_URL   https://xxxx.supabase.co/rest/v1/
     SUPABASE_KEY   la key publicable (sb_publishable_…). NUNCA la secreta:
                    el build sólo lee, y lee lo que la RLS deja ver.          */

const PAGINA = 1000;
const ANIO = new Date().getFullYear();

/* Presunción de los 100 años. `vive` tiene tres estados y el tercero importa:
   no saber si alguien vive no es lo mismo que saber que no vive. Ante la duda
   se oculta, porque el costo de los dos errores no es simétrico — esconder la
   fecha de un muerto no le hace nada a nadie; publicar la de alguien vivo sí. */
/* El permiso de quien aportó la memoria. La base ya frena la aprobación sin
   permiso (db/18_consentimiento.sql), pero esto cubre lo que quedó aprobado
   antes de que el trigger existiera, y no depende de que nadie se acuerde de
   revisarlo. A diferencia del estado, no se levanta ni en modo pendientes:
   previsualizar el sitio con la foto de una familia que no autorizó nada es
   exactamente lo que la compuerta evita.

   Tres estados, como `vive`, y por la misma razón: no saber si autorizaron no
   es lo mismo que saber que no. Los dos frenan la publicación, pero uno se
   resuelve preguntando y el otro ya está contestado.

   Si la columna todavía no existe —el sql no corrió— `undefined` no frena
   nada: la compuerta aparece cuando aparece la columna, y hasta entonces el
   panel avisa que el permiso no se está guardando. Frenar todo el sitio por
   una migración que falta sería apagar el archivo para proteger una foto. */
export const conPermiso = m => !!m.es_demo
  || m.permiso_publicacion === undefined
  || m.permiso_publicacion === true;

export function pareceViva(p) {
  if (p.vive === true) return true;
  if (p.vive === false) return false;            /* alguien lo verificó */
  if (p.fallecimiento_anio != null) return false;
  if (p.nacimiento_anio == null) return true;    /* sin fecha no se puede presumir */
  return p.nacimiento_anio > ANIO - 100;
}

async function traer(base, key, tabla, { opcional = false, siFalta } = {}) {
  const filas = [];
  for (let desde = 0; ; desde += PAGINA) {
    const url = `${base}${tabla}?select=*&limit=${PAGINA}&offset=${desde}`;
    const r = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) {
      if (siFalta !== undefined && r.status === 404) return siFalta;
      if (opcional && (r.status === 404 || r.status === 400)) return [];
      throw new Error(`Supabase ${tabla}: HTTP ${r.status} ${await r.text()}`);
    }
    const lote = await r.json();
    filas.push(...lote);
    if (lote.length < PAGINA) return filas;
  }
}

/* La clave pública no lee `personas` ni `memorias`: lee las vistas de
   db/27_publico.sql, donde la base ya ocultó lo que no se publica. El filtro
   de acá abajo se queda igual: son dos cerrojos. Si la vista todavía no existe
   —el sql no corrió— se lee la tabla, así este código puede publicarse antes.
   Sólo el 404 cae a la tabla: cualquier otro error corta el build. */
export async function traerPublico(base, key, tabla) {
  const vista = await traer(base, key, `${tabla}_publicas`, { siFalta: null });
  return vista ?? traer(base, key, tabla);
}

/* La fecha que el admin escribió es la verdad. Si todavía no está cargada,
   se reconstruye un texto equivalente desde las columnas numéricas para que
   lo parsee el mismo fechas.mjs y no haya dos caminos de interpretación. */
function textoFecha(m) {
  if (m.fecha_texto) return m.fecha_texto;
  if (m.anio == null) return 'pendiente';
  if (m.anio_hasta && m.anio_hasta !== m.anio) return `${m.anio}-${m.anio_hasta}`;
  if (m.anio_aprox) return `${m.anio} aprox`;
  return String(m.anio);
}

export async function traerTablas({ incluirDemo = false, incluirPendientes = false } = {}) {
  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!base || !key) throw new Error('Faltan SUPABASE_URL y SUPABASE_KEY en el entorno.');
  const raiz = base.endsWith('/') ? base : base + '/';

  const [lugares, personas, alias, nucleos, hijos, memorias, apariciones,
         acontecimientos, memAconts, fotos, memLugares, comparaciones] = await Promise.all([
    traer(raiz, key, 'lugares'),
    traerPublico(raiz, key, 'personas'),
    traer(raiz, key, 'persona_alias', { opcional: true }),
    traer(raiz, key, 'nucleos_familiares'),
    traer(raiz, key, 'nucleo_hijos'),
    traerPublico(raiz, key, 'memorias'),
    traer(raiz, key, 'memoria_personas'),
    traer(raiz, key, 'acontecimientos', { opcional: true }),
    traer(raiz, key, 'memoria_acontecimientos', { opcional: true }),
    traer(raiz, key, 'memoria_fotos', { opcional: true }),
    /* Opcional porque `db/25_ric.sql` puede no estar corrido todavía. Una
       memoria con un solo lugar —que hoy son todas— se lee igual por
       `lugar_id`, así que el sitio no cambia hasta que alguien cargue el
       segundo lugar de algo. */
    traer(raiz, key, 'memoria_lugares', { opcional: true }),
    /* Opcional hasta que corra `db/28_comparaciones.sql`. */
    traer(raiz, key, 'comparaciones', { opcional: true }),
  ]);

  const vivo = f => incluirDemo || !f.es_demo;
  /* La compuerta de moderación también cubre a las personas. Las que ya
     estaban cargadas tienen estado 'aprobada' por defecto, así que esto no
     esconde nada de lo relevado: lo que frena son las que crea el panel
     mientras se carga una memoria que todavía nadie miró. */
  const personaVisible = p => vivo(p)
    && (incluirPendientes || (p.estado || 'aprobada').toLowerCase() === 'aprobada');

  const memoriaVisible = m => vivo(m) && conPermiso(m)
    && (incluirPendientes || (m.estado || '').toLowerCase() === 'aprobada');
  /* Sin slug todavía (si no se corrió 06_ajustes.sql) el id sirve de
     identificador, pero las URLs quedan feas: el build avisa. */
  const sl = o => o?.slug || o?.id || '';
  /* La regla de qué lugares tiene una memoria vive aparte y con tests
     (src/lib/lugares.js): el entorno de desarrollo no alcanza Supabase, así
     que lo que se decide acá adentro no se puede verificar en ningún lado
     hasta que falla en producción. */
  const lugaresDe = m => lugaresDeMemoria(m, memLugares, id => sl(L[id])).join(';');
  const porId = (xs, f = vivo) => Object.fromEntries(xs.filter(f).map(o => [o.id, o]));

  const L = porId(lugares), P = porId(personas, personaVisible), A = porId(acontecimientos);


  const avisos = [];
  if (personas.length && !personas[0].slug)
    avisos.push('Las personas no tienen slug: las URLs van a salir con uuid. Falta correr db/06_ajustes.sql.');
  /* El aviso de coordenadas x/y se quitó: quedó obsoleto cuando el mapa pasó a
     ser la base de OpenStreetMap. Los marcadores se ubican solos desde lat/lng,
     así que no falta nada — avisar de un hueco que ya no existe es ruido que
     tapa los avisos que sí importan. */
  /* Se cuentan las que se publican, no todas: avisar sobre una persona que el
     sitio no muestra es ruido que tapa los avisos que sí importan. */
  const presuntas = personas.filter(p => personaVisible(p) && p.vive == null && pareceViva(p)).length;
  /* Regla 3: el sistema sabe qué le falta, y también qué está conteniendo. */
  const frenadas = personas.filter(p => vivo(p) && !personaVisible(p)).length;
  if (frenadas)
    avisos.push(`${frenadas} persona(s) esperando revisión: no salen al sitio hasta que se
      apruebe la memoria que las nombra.`.replace(/\s+/g, " "));
  /* Se cuenta lo que la compuerta del permiso dejó afuera de ESTE build, no
     sólo lo aprobado: en modo pendientes también frena, y una memoria que
     desaparece de la previsualización sin que nada lo diga es la clase de
     silencio que la Regla 3 no permite. */
  const sinPermiso = memorias.filter(m => vivo(m) && !conPermiso(m)
    && (incluirPendientes || (m.estado || '').toLowerCase() === 'aprobada')).length;
  if (sinPermiso)
    avisos.push(`PRIVACIDAD: ${sinPermiso} memoria(s) sin permiso registrado de quien las
      aportó. No salen al sitio ni a la previsualización. Ver la consulta de revisión al
      final de db/18_consentimiento.sql.`.replace(/\s+/g, ' '));
  if (presuntas)
    avisos.push(`PRIVACIDAD: ${presuntas} persona(s) sin dato de si viven. Se presumen vivas por la regla de los 100 años y se les ocultan fechas y notas.`);

  /* ---- personas ---- */
  const aliasDe = {};
  for (const a of alias) (aliasDe[a.persona_id] ||= []).push(a.alias);
  const filasPersonas = personas.filter(personaVisible).map(p => ({
    slug: sl(p),
    nombre: p.nombre || '',
    apellido: p.apellido || '',
    apodo: [p.apodo, ...(aliasDe[p.id] || [])].filter(Boolean).join('; '),
    sexo: '',                       /* el esquema no lo guarda, y no hace falta */
    nacimiento: p.nacimiento_anio == null ? ''
      : (p.nacimiento_aprox ? `${p.nacimiento_anio} aprox` : String(p.nacimiento_anio)),
    defuncion: p.fallecimiento_anio == null ? '' : String(p.fallecimiento_anio),
    lugar_origen: sl(L[p.lugar_nacimiento_id]),
    vive: p.vive === true ? 'si' : (pareceViva(p) ? 'presunta' : ''),
    notas: p.notas || '',
  }));

  /* ---- familia ----
     El esquema no distingue padre de madre y no hace falta: aguas abajo la
     pareja se ordena por slug para formar la unión. persona_a y persona_b
     caen en las dos columnas por posición, no por género.
     Los cónyuges se emiten SIEMPRE, incluso sin hijos: una pareja sin hijos
     que no se emite deja a las dos personas sueltas en el grafo. */
  const conyugesDe = {}, padresDe = {};
  for (const n of nucleos.filter(vivo)) {
    const a = P[n.persona_a_id], b = P[n.persona_b_id];
    if (a && b) {
      (conyugesDe[a.id] ||= new Set()).add(sl(b));
      (conyugesDe[b.id] ||= new Set()).add(sl(a));
    }
    for (const h of hijos.filter(x => x.nucleo_id === n.id)) {
      if (!P[h.persona_id]) continue;
      padresDe[h.persona_id] = [a ? sl(a) : '', b ? sl(b) : ''];
    }
  }
  const filasFamilia = personas.filter(personaVisible)
    .filter(p => padresDe[p.id] || conyugesDe[p.id])
    .map(p => ({
      persona: sl(p),
      padre: padresDe[p.id]?.[0] || '',
      madre: padresDe[p.id]?.[1] || '',
      conyuges: [...(conyugesDe[p.id] || [])].join('; '),
      notas: '',
    }));

  /* ---- documentos ----
     Sólo lo aprobado sale del build. La moderación no necesita código extra:
     es este filtro. */
  const personasDe = {}, acontsDe = {}, fotosDe = {};
  for (const f of fotos) (fotosDe[f.memoria_id] ||= []).push(f);
  for (const k in fotosDe) fotosDe[k].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  for (const a of apariciones) {
    if (P[a.persona_id]) (personasDe[a.memoria_id] ||= []).push(sl(P[a.persona_id]));
  }
  for (const x of memAconts) {
    if (A[x.acontecimiento_id]) (acontsDe[x.memoria_id] ||= []).push(sl(A[x.acontecimiento_id]));
  }
  const filasDocumentos = memorias.filter(memoriaVisible)
    .map(m => ({
      slug: sl(m),
      /* Qué ES la memoria, dicho y no adivinado. Mirar si tiene archivo
         confunde la memoria con su escaneo: el relato manuscrito de una
         vecina, fotografiado para poder leerlo, figuraba como fotografía, y
         una fotografía que todavía no se escaneó figuraba como relato.
         Mientras `db/25_ric.sql` no esté corrido la columna no existe, y se
         sigue adivinando igual que siempre. */
      tipo: m.tipo || (m.foto_url ? 'foto' : 'relato'),
      titulo: m.titulo || '',
      fecha: textoFecha(m),
      descripcion: m.descripcion || '',
      transcripcion: '',
      personas: (personasDe[m.id] || []).join('; '),
      /* Los lugares de la memoria. `lugar_id` primero porque es el principal
         —el que decide dónde cae el marcador— y después los demás, sin
         repetirlo. Una procesión que pasó por tres lugares deja de perder
         dos; mientras `memoria_lugares` no exista o esté vacía, esto da
         exactamente lo mismo que antes. */
      lugares: lugaresDe(m),
      acontecimientos: (acontsDe[m.id] || []).join('; '),
      aportante: m.aportado_por || '',
      fuente_url: m.fuente || '',
      archivo: m.foto_url || '',
      archivos: [m.foto_url, ...(fotosDe[m.id] || []).map(f => f.url)]
        .filter((v, i, a) => v && a.indexOf(v) === i).join('; '),
      licencia: '',
      estado: '',
      /* Regla 4: el punto de la memoria, más preciso que el del lugar y
         distinto de él. Viaja aparte de lugares porque son dos datos: el lugar
         dice a qué pertenece, el punto dice dónde se tomó. */
      lat: m.lat ?? '',
      lng: m.lng ?? '',
      precision_punto: m.precision_punto || '',
    }));

  /* Un par sale sólo si las dos memorias salen: por acá pasa la misma
     compuerta de moderación y de permiso que por los documentos. */
  const visibles = porId(memorias, memoriaVisible);
  const filasComparaciones = comparaciones
    .filter(c => visibles[c.antes_id] && visibles[c.hoy_id])
    .map(c => ({ antes: sl(visibles[c.antes_id]), hoy: sl(visibles[c.hoy_id]) }));

  /* ---- lugares y acontecimientos ---- */
  const filasLugares = lugares.filter(vivo).map(l => ({
    slug: sl(l), nombre: l.nombre || '', tipo: l.tipo || '',
    x: l.x == null ? '' : String(l.x),
    y: l.y == null ? '' : String(l.y),
    lat: l.lat == null ? '' : String(l.lat),
    lng: l.lng == null ? '' : String(l.lng),
    vigencia: '', alias: l.localidad || '', notas: l.notas || '',
    /* La traza de un lugar que no es un punto —una picada, un camino viejo—.
       `leerTraza` aguanta las dos formas en que puede venir: el jsonb de la
       base ya parseado, o el texto "lat,lng; lat,lng" si se cargó a mano.
       Mientras `db/26_picadas.sql` no esté corrido la columna no existe,
       llega `undefined` y queda vacía, que es lo que tienen todos los
       lugares que sí son un punto. */
    traza: l.traza == null ? ''
      : (typeof l.traza === 'string' ? l.traza : JSON.stringify(l.traza)),
  }));

  const filasAcontecimientos = acontecimientos.filter(vivo).map(a => ({
    slug: sl(a), titulo: a.nombre || '', tipo: '',
    fecha: a.anio == null ? 'pendiente'
      : (a.anio_hasta && a.anio_hasta !== a.anio ? `${a.anio}-${a.anio_hasta}` : String(a.anio)),
    lugares: '', descripcion: a.descripcion || '',
  }));

  return {
    tablas: {
      personas: filasPersonas,
      familia: filasFamilia,
      documentos: filasDocumentos,
      lugares: filasLugares,
      acontecimientos: filasAcontecimientos,
      comparaciones: filasComparaciones,
    },
    avisos,
    conteo: {
      personas: filasPersonas.length, familias: nucleos.filter(vivo).length,
      documentos: filasDocumentos.length, lugares: filasLugares.length,
      acontecimientos: filasAcontecimientos.length,
      memoriasOcultas: memorias.filter(vivo).length - filasDocumentos.length,
      demo: personas.filter(p => p.es_demo).length + memorias.filter(m => m.es_demo).length,
      pendientes: memorias.filter(m => vivo(m) && (m.estado || '').toLowerCase() !== 'aprobada').length,
    },
  };
}
