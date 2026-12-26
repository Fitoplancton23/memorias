/* La lógica del panel de carga.
   -------------------------------------------------------------------------
   Tres pantallas: ingreso, bandeja y el asistente. El asistente es un paso por
   vez sobre un único objeto `borrador`, y recién al final se escribe en la
   base. Esto importa: hasta el último botón no hay ninguna fila a medio hacer
   dando vueltas, así que cerrar la pestaña en el paso cuatro no ensucia nada.

   La excepción son los lugares, las personas y los acontecimientos nuevos: se
   crean en el momento, porque son entidades propias que valen por sí mismas y
   que la próxima memoria va a reutilizar. Un lugar creado y una memoria
   abandonada no es basura, es un lugar.                                      */

import * as api from './api.js';
import { parseFecha } from '../../../scripts/fechas.mjs';
import { montarSelector, leerCoordenadas } from './selector-mapa.js';
import { cablearFichero, abrirFichero } from './fichero.js';
import { buscador, filtrar, sinTildes, unico, altaPersona, visorFotos, diferencia, estadoDeMemoria, comparacionDe } from './piezas.js';
import { comoSeLlama, baseSlug, fila as filaPersona } from '../persona-nueva.js';
import { encabezado, rotuloBoton } from '../notas.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const ver = (el, si) => el && (el.hidden = !si);

/* Los pasos, en orden. `omitible` marca los que tienen botón de saltear:
   todos menos el título y la revisión final. */
const PASOS = [
  { id: 'foto',     titulo: 'La foto' },
  { id: 'que',      titulo: 'Qué pasó' },
  { id: 'cuando',   titulo: 'Cuándo' },
  { id: 'donde',    titulo: 'Dónde' },
  { id: 'punto',    titulo: 'Dónde exactamente' },
  { id: 'quienes',  titulo: 'Quiénes' },
  { id: 'vinculos', titulo: 'Vínculos' },
  { id: 'origen',   titulo: 'Quién la aportó' },
  { id: 'revisar',  titulo: 'Revisar' },
];

let paso = 0;
let borrador = vacio();
/* Cómo estaba el formulario cuando se abrió. Ver `firmaDelBorrador`. */
let firmaAlAbrir = '';
let cacheLugares = [], cachePersonas = [], cacheAconts = [], cacheAlias = {};
let selLugar = null, selPunto = null;
/* Quién entró. Hace falta para no ofrecerle acciones que la base le va a
   rechazar: cargar y aprobar son dos permisos distintos. */
let quienSoy = null;
/* Si db/18_consentimiento.sql todavía no se corrió, la columna del permiso no
   existe y escribirla hace fallar el guardado entero. Se pregunta una vez al
   entrar en vez de reintentar en cada error: el panel sigue andando y avisa
   que el permiso no se está guardando, que es lo único que no se puede
   dejar pasar en silencio. */
let hayPermiso = true;
/* La bajada de lugares y personas, para que la bandeja pueda nombrar el lugar. */
let precarga = null;

function vacio() {
  return {
    /* Cuando tiene id, el asistente está editando una memoria que ya existe.
       Es el único interruptor: todo lo demás —los nueve pasos, el resumen, las
       validaciones— es igual, porque editar y cargar son la misma pregunta
       hecha dos veces. */
    id: null,
    slug: null,             /* no se cambia nunca: es la dirección pública */
    estado: 'pendiente',
    fotos: [],              /* nuevas: { blob, ancho, alto, previa, pesoOriginal }
                               ya subidas: { url, previa, ya: true, fotoId } */
    sinFoto: false,
    titulo: '', descripcion: '',
    fechaTexto: '',
    lugar: null,
    punto: null,            /* { lat, lng } dentro del lugar, más preciso que él */
    precisionPunto: 'exacta',
    personas: [],          /* { id, nombre, apellido, confianza, nueva } */
    pareja: false,
    acontecimiento: null,
    aportante: '', fuente: '',
    /* Tres estados, como `vive`: true autorizó, null todavía no se le
       preguntó, false pidió que no se publique. */
    permiso: null, quienAutorizo: '',
  };
}

/* ------------------------------------------------------------------ */
/* Arranque                                                            */
/* ------------------------------------------------------------------ */

export async function arrancar() {
  if (!api.configurado) {
    const d = $('#faltanVars');
    if (d) d.textContent = api.faltan.join(' y ');
    ver($('#sinconfig'), true);
    return;
  }

  $('#formIngreso').addEventListener('submit', alEntrar);
  $('#salir').addEventListener('click', () => { api.salir(); location.reload(); });
  $('#nueva').addEventListener('click', abrirAsistente);
  $('#atras').addEventListener('click', () => { leerPaso(); irA(paso - 1); });
  $('#titulo').addEventListener('input', () => faltaTitulo(false));
  cablearVolver();
  $$('[data-todas]').forEach(b =>
    b.addEventListener('click', () => marcarTodas(b.dataset.todas)));
  $('#siguiente').addEventListener('click', alSiguiente);
  $$('[data-saltear]').forEach(b => b.addEventListener('click', saltear));
  $$('.filtro').forEach(b => b.addEventListener('click', () => {
    $$('.filtro').forEach(x => {
      x.classList.toggle('activo', x === b);
      x.setAttribute('aria-pressed', x === b);
    });
    $('#tituloLista').textContent = b.querySelector('span').firstChild.textContent;
    cargarBandeja(b.dataset.estado);
    $('#tituloLista').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }));
  $('#publicar').addEventListener('click', alPublicar);
  cablearLateral();

  cablearFoto();
  cablearFecha();
  cablearLugar();
  cablearPersonas();
  cablearAcontecimientos();
  cablearPermiso();

  /* El taller recibe los caches por función y no por valor: `precargar()` los
     reemplaza enteros, así que pasarlos de una dejaría al taller mirando los
     de hace diez minutos. */
  cablearFichero({
    datos: {
      personas: () => cachePersonas,
      lugares: () => cacheLugares,
      alias: () => cacheAlias,
      /* Una persona creada desde el taller tiene que entrar a la caché en el
         acto. Sin esto la fila ya existe en la base pero la pantalla no la
         conoce, y el chip recién agregado aparece como «(sin nombre)»: el
         nombre está guardado y aun así nadie lo ve. */
      altaPersona: fila => { cachePersonas.push(fila); return fila; },
    },
    refrescar: precargar,
  });
  $('#irFichero').addEventListener('click', abrirFichero);
  $('#volverMemorias').addEventListener('click', () => {
    ver($('#fichero'), false);
    ver($('#bandeja'), true);
  });

  if (api.haySesion()) await entrarAlPanel();
  else mostrarIngreso();
}

/* La puerta ocupa la pantalla entera: sin barra arriba, que ahí no tiene nada
   que ofrecer todavía. */
function mostrarIngreso() {
  ver($('#barra'), false);
  ver($('#ingreso'), true);
  prepararEntrada();
}

/* La entrada del isotipo: de dónde sale y cuánto se agranda.
   Se mide en vez de estimarse porque el punto de llegada depende del ancho de
   la pantalla y del largo del nombre, y un número puesto a ojo deja el isotipo
   corrido apenas cambia cualquiera de los dos. */
function prepararEntrada() {
  const puerta = document.getElementById('ingreso');
  const iso = puerta?.querySelector('.ingreso-marca .isotipo');
  if (!iso || puerta.dataset.entrada) return;
  puerta.dataset.entrada = '1';

  const r = iso.getBoundingClientRect();
  /* El tamaño de partida sale del alto de la pantalla, como en la pantalla de
     carga del sitio, y se acota para que no desborde en una ventana angosta. */
  const grande = Math.min(innerHeight * .26, innerWidth * .4, 190);
  const k = grande / r.width;
  const dx = (innerWidth / 2) - (r.left + r.width / 2);
  const dy = (innerHeight / 2) - (r.top + r.height / 2);

  iso.style.setProperty('--dx', dx.toFixed(1) + 'px');
  iso.style.setProperty('--dy', dy.toFixed(1) + 'px');
  iso.style.setProperty('--k', k.toFixed(3));
  puerta.classList.add('entra');
}

async function alEntrar(e) {
  e.preventDefault();
  const b = e.target.querySelector('button');
  const err = $('#errIngreso');
  ver(err, false);
  b.disabled = true; b.textContent = 'Entrando…';
  try {
    await api.entrar($('#email').value.trim(), $('#clave').value);
    ver($('#ingreso'), false);
    ver($('#barra'), true);
    await entrarAlPanel();
  } catch (x) {
    err.textContent = x.message; ver(err, true);
  } finally {
    b.disabled = false; b.textContent = 'Entrar';
  }
}

async function entrarAlPanel() {
  const admin = await api.soyAdmin();
  quienSoy = admin;
  $('#quien').textContent = admin?.nombre || api.correo();
  ver($('#salir'), true);

  if (!admin) {
    mostrarIngreso();
    const err = $('#errIngreso');
    err.textContent = 'Esta cuenta existe pero todavía no está habilitada para cargar. '
                    + 'Hay que darla de alta como administradora.';
    ver(err, true);
    return;
  }
  ver($('#zonaPublicar'), !!admin.puede_publicar);
  ver($('#bandeja'), true);
  saludar(admin);
  medirCabecera();

  /* Antes de la bandeja, porque la bandeja la usa para decidir qué ofrece. */
  hayPermiso = await api.traer('memorias', 'select=permiso_publicacion&limit=1')
    .then(() => true).catch(() => false);
  ver($('#sinPermiso'), !hayPermiso);

  precarga = precargar();
  await Promise.all([precarga, cargarBandeja('pendiente')]);
}

/* La navegación de costado, en pantalla ancha. No abre nada por su cuenta:
   aprieta los mismos botones que ya existían, para que haya un solo camino. */
function cablearLateral() {
  const items = $$('.lateral button[data-ir]');
  items.forEach(b => b.addEventListener('click', () => {
    items.forEach(x => x.classList.toggle('activo', x === b));
    if (b.dataset.ir === 'memorias') return $('#volverMemorias').click();
    $('#irFichero').click();
    $(`.ficha-tab[data-que="${b.dataset.ir}"]`).click();
  }));
}

/* Cuántas hay de cada clase. Si falla, las opciones quedan sin número. */
async function contar() {
  const filas = await api.traer('memorias', 'select=estado&limit=1000').catch(() => null);
  if (!filas) return;
  $$('.filtro').forEach(b => {
    const n = filas.filter(f => f.estado === b.dataset.estado).length;
    b.querySelector('i').textContent = `: ${n}`;
  });
}

/* Cómo se llama quien entró. `administradores.nombre` puede estar vacío —se
   da de alta a mano y nadie lo completa siempre—, así que cae al correo, y de
   ahí a lo que haya antes de la arroba: "matias" es mejor saludo que
   "matias.gonzalez@gmail.com" y mucho mejor que nada. */
export function comoSeLlamaElAdmin(admin, correo) {
  const n = (admin?.nombre || '').trim();
  if (n) return n;
  const c = (correo || '').trim();
  if (!c) return '';
  return c.split('@')[0] || c;
}

function saludar(admin) {
  const caja = $('#hola');
  if (!caja) return;
  const nombre = comoSeLlamaElAdmin(admin, api.correo());
  if (!nombre) return;
  caja.textContent = `Hola, ${nombre}`;
}

/* Las tablas de referencia se bajan una vez y se buscan en memoria. Son pocos
   cientos de filas: traerlas de una es más rápido y mucho más tolerante con
   una conexión mala que una consulta por cada tecla. */
async function precargar() {
  const [lug, per, ali, aco] = await Promise.all([
    /* lat y lng vienen desde acá porque el taller los edita. Son dos números
       por lugar y los lugares son pocos: no cambia nada traerlos. */
    api.traer('lugares', 'select=id,slug,nombre,tipo,lat,lng&order=nombre'),
    api.traer('personas', 'select=id,slug,nombre,apellido,apodo&order=apellido'),
    api.traer('persona_alias', 'select=persona_id,alias').catch(() => []),
    api.traer('acontecimientos', 'select=id,slug,nombre,anio&order=nombre').catch(() => []),
  ]);
  cacheLugares = lug; cachePersonas = per; cacheAconts = aco;
  cacheAlias = {};
  for (const a of ali) (cacheAlias[a.persona_id] ||= []).push(a.alias);
}

/* ------------------------------------------------------------------ */
/* Bandeja                                                             */
/* ------------------------------------------------------------------ */

/* Los pares de antes y hoy. `null` hasta que corra db/28_comparaciones.sql. */
let pares = null;

async function cargarBandeja(estado) {
  const lista = $('#lista'), err = $('#errBandeja');
  ver(err, false);
  lista.innerHTML = '';
  try {
    /* Lo último cargado primero. El orden se pide aparte y con red: si la base
       todavía no tiene la columna de fecha de carga —db/15_fecha_de_carga.sql—
       la lista sale desordenada en vez de salir rota. Una bandeja sin orden es
       un inconveniente; una bandeja que no carga es una pared. */
    const columnas = 'id,slug,titulo,fecha_texto,anio,foto_url,estado,lugar_id,lat'
                   + (hayPermiso ? ',permiso_publicacion,quien_autorizo,aportado_por' : '');
    const base = `select=${columnas}&estado=eq.${estado}&limit=200`;
    const filas = await api.traer('memorias', base + '&order=creada_en.desc')
      .catch(() => api.traer('memorias', base));
    contar();
    await precarga?.catch(() => {});
    pares = await api.traer('comparaciones', 'select=antes_id,hoy_id').catch(() => null);

    /* Las notas de todas las memorias de la lista, en UNA consulta. Una por
       fila serían doscientas desde la conexión del pueblo. Y si la tabla
       todavía no existe —db/23_notas.sql sin correr— la bandeja sale igual,
       sin notas: una bandeja sin notas es un inconveniente, una bandeja que no
       carga es una pared. */
    let notas = {};
    if (estado === 'pendiente' && filas.length) {
      const ids = filas.map(f => f.id).join(',');
      const traidas = await api.traer('memoria_notas',
        `select=id,memoria_id,texto,autor,creada_por,creada_en&memoria_id=in.(${ids})` +
        '&order=creada_en.asc').catch(() => null);
      if (traidas) { notas = {}; for (const n of traidas) (notas[n.memoria_id] ||= []).push(n); }
      else notas = null;   /* null = la tabla no está; distinto de "no hay notas" */
    } else notas = null;
    ver($('#vacio'), filas.length === 0);
    $('#vacio').textContent = estado === 'pendiente'
      ? 'No hay memorias esperando revisión.'
      : 'Todavía no hay memorias publicadas.';

    /* Sin esto, quien no aprueba ve una lista que nunca se vacía y ninguna
       explicación de por qué. */
    const nota = $('#notaBandeja');
    const soloCarga = estado === 'pendiente' && filas.length && !quienSoy?.puede_publicar;
    if (nota) {
      nota.textContent = soloCarga
        ? 'Estas memorias quedan esperando revisión. Las publica quien tiene esa tarea a cargo.'
        : '';
      ver(nota, !!soloCarga);
    }

    for (const m of filas) {
      const li = document.createElement('li');
      /* La fotito abre la previsualización. Era un botón aparte en la fila de
         acciones y ahí competía con Editar, Aprobar y Eliminar —cuatro
         enlaces parecidos, uno de los cuales no toca nada—. La miniatura ya
         está ahí, ya es de esa memoria, y tocar una foto chica para verla
         grande es lo que hace todo el mundo sin que se lo expliquen.

         Y va también en las memorias SIN foto: el recuadro vacío se toca
         igual. Si no, las que más hay que revisar —las que todavía no tienen
         imagen— serían justo las que no se pueden mirar. */
      const mini = document.createElement('button');
      mini.type = 'button';
      mini.className = 'mini';
      mini.setAttribute('aria-label', `Ver cómo queda «${m.titulo || 'sin título'}»`);
      /* Sin rótulo al lado, lo único que anuncia que la fotito se toca es el
         cursor. El `title` no agrega ruido y lo dice al pasar por encima. */
      mini.title = 'Ver cómo queda';
      mini.append(m.foto_url
        ? Object.assign(document.createElement('img'), { src: m.foto_url, alt: '', loading: 'lazy' })
        : Object.assign(document.createElement('div'), { className: 'sinfoto' }));
      mini.addEventListener('click', () => verComoQueda(m, err));
      const img = mini;
      const txt = document.createElement('div');
      txt.className = 'crece';
      txt.innerHTML = '<b></b><small></small>';
      txt.querySelector('b').textContent = m.titulo || '(sin título)';
      txt.querySelector('small').textContent = [
        m.anio != null ? (m.fecha_texto || m.anio) : null,
        cacheLugares.find(l => l.id === m.lugar_id)?.nombre,
      ].filter(Boolean).join(' · ');
      if (m.anio != null) txt.querySelector('small').className = 'con-fecha';
      const estados = document.createElement('div');
      estados.className = 'estados';
      for (const e of estadoDeMemoria(m, hayPermiso)) {
        estados.append(Object.assign(document.createElement('span'),
          { className: `estado ${e.tono}`, textContent: e.texto }));
      }
      const par = comparacionDe(m, pares);
      if (par === 'tiene' || par === 'es-hoy') {
        estados.append(Object.assign(document.createElement('span'), { className: 'estado',
          textContent: par === 'tiene' ? 'Tiene foto de hoy' : 'Es una foto de hoy' }));
      }
      txt.append(estados);
      li.append(img, txt);

      /* Aprobar se ofrece sólo a quien puede. Mostrar el botón y que la base
         lo rechace después es peor que no mostrarlo: quien carga se queda
         creyendo que hizo algo mal, cuando lo que pasa es que ese trabajo no
         es suyo. */
      acciones(li, m, err);
      if (notas) li.append(zonaNotas(m, notas[m.id] || [], li));

      lista.append(li);
    }
  } catch (x) {
    err.textContent = x.message; ver(err, true);
  }
}

/* ------------------------------------------------------------------ */
/* Cómo va a quedar                                                    */
/* ------------------------------------------------------------------ */
/* Desde la bandeja, antes de entrar a editar, poder ver la memoria armada.
   Entrar al asistente para enterarse de que falta el lugar son nueve pasos de
   ida y nueve de vuelta, y la bandeja sola muestra título y fecha: no alcanza
   para decidir si una memoria está lista.

   Muestra los MISMOS campos que el sitio y con las mismas palabras —«dato
   pendiente» incluido—, porque una previsualización que no coincide con lo
   publicado es peor que ninguna: hace tomar decisiones sobre una pantalla que
   no existe. No es pixel a pixel, y no pretende serlo: es qué se va a ver y
   qué va a faltar. */
const falta = () => {
  const i = document.createElement('i');
  i.className = 'previa-falta';
  i.textContent = 'dato pendiente';
  return i;
};

function dato(caja, etiqueta, valor) {
  const p = document.createElement('p');
  p.className = 'previa-dato';
  const b = document.createElement('b');
  b.textContent = etiqueta + ': ';
  p.append(b);
  if (valor) p.append(valor); else p.append(falta());
  caja.append(p);
}

async function verComoQueda(m, err) {
  let datos;
  try {
    const [fila] = await api.traer('memorias',
      `select=*&id=eq.${encodeURIComponent(m.id)}`);
    if (!fila) throw new Error('Esa memoria ya no está.');
    const [vinculos, fotos, aconts] = await Promise.all([
      api.traer('memoria_personas',
        `select=persona_id,confianza&memoria_id=eq.${encodeURIComponent(m.id)}`),
      api.traer('memoria_fotos',
        `select=id,url,orden&memoria_id=eq.${encodeURIComponent(m.id)}&order=orden`),
      api.traer('memoria_acontecimientos',
        `select=acontecimiento_id&memoria_id=eq.${encodeURIComponent(m.id)}`),
    ]);
    datos = { fila, vinculos, fotos, aconts };
  } catch (x) {
    if (err) { err.textContent = x.message; ver(err, true); }
    return;
  }

  const { fila, vinculos, fotos, aconts } = datos;
  const antes = document.activeElement;
  const capa = document.createElement('div');
  capa.className = 'previa';
  capa.setAttribute('role', 'dialog');
  capa.setAttribute('aria-modal', 'true');
  capa.setAttribute('aria-label', 'Así se va a ver esta memoria');

  const caja = document.createElement('article');
  caja.className = 'previa-caja';

  const cab = document.createElement('div');
  cab.className = 'previa-cab';
  const rotulo = document.createElement('span');
  rotulo.className = 'previa-rotulo';
  rotulo.textContent = fila.estado === 'aprobada' ? 'Así se ve en el sitio' : 'Así se va a ver';
  const cerrar = document.createElement('button');
  cerrar.type = 'button'; cerrar.className = 'previa-cerrar';
  cerrar.setAttribute('aria-label', 'Cerrar'); cerrar.textContent = '×';
  cab.append(rotulo, cerrar);
  caja.append(cab);

  /* Las fotos: la portada vive en `memorias.foto_url` y el resto en
     `memoria_fotos`, igual que en el formulario. */
  const urls = [];
  if (fila.foto_url) urls.push(fila.foto_url);
  for (const f of fotos) if (f.url !== fila.foto_url) urls.push(f.url);

  if (urls.length) {
    const tira = document.createElement('div');
    tira.className = 'previa-fotos';
    urls.forEach((u, n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `Ver la foto ${n + 1} en grande`);
      const img = document.createElement('img');
      img.src = u; img.alt = ''; img.loading = 'lazy';
      b.append(img);
      b.addEventListener('click', () => visorFotos(urls, n));
      tira.append(b);
    });
    caja.append(tira);
  } else {
    const sin = document.createElement('p');
    sin.className = 'previa-sinfoto';
    sin.textContent = 'Sin fotografía. En el sitio la memoria se ve igual, con su texto.';
    caja.append(sin);
  }

  const h = document.createElement('h2');
  h.className = 'previa-titulo';
  h.textContent = fila.titulo || '';
  if (!fila.titulo) h.append(falta());
  caja.append(h);

  if (fila.descripcion) {
    const d = document.createElement('p');
    d.className = 'previa-desc';
    d.textContent = fila.descripcion;
    caja.append(d);
  }

  const lugar = cacheLugares.find(l => l.id === fila.lugar_id);
  const gente = vinculos.map(v => cachePersonas.find(x => x.id === v.persona_id))
    .filter(Boolean).map(p => comoSeLlama(p));
  const acont = aconts.length
    ? cacheAconts.find(a => a.id === aconts[0].acontecimiento_id) : null;

  dato(caja, 'Cuándo', fila.fecha_texto || (fila.anio != null ? String(fila.anio) : ''));
  dato(caja, 'Lugar', lugar ? lugar.nombre : '');
  dato(caja, 'Aparecen', gente.length ? gente.join(', ') : '');
  if (acont) dato(caja, 'Acontecimiento', acont.titulo || acont.nombre || '');
  dato(caja, 'Aportado por', fila.aportado_por || '');

  /* El punto propio no se muestra como número: en el sitio no se ve, y acá lo
     único que importa es si está o no está. */
  const conPunto = fila.lat != null && fila.lng != null;
  dato(caja, 'Punto en el mapa', conPunto ? 'marcado' : '');

  const pie = document.createElement('p');
  pie.className = 'previa-pie';
  pie.textContent = 'Lo que dice «dato pendiente» sale así publicado, y el sitio '
                  + 'invita a completarlo. No es un error: es un hueco con nombre.';
  caja.append(pie);

  let ido = false;
  const salir = () => {
    if (ido) return;
    ido = true;
    removeEventListener('keydown', alTeclado, true);
    capa.remove();
    document.body.classList.remove('con-visor');
    if (antes && antes.focus) antes.focus();
  };
  const alTeclado = ev => { if (ev.key === 'Escape') { ev.preventDefault(); salir(); } };
  cerrar.addEventListener('click', salir);
  capa.addEventListener('click', ev => { if (ev.target === capa) salir(); });
  addEventListener('keydown', alTeclado, true);

  capa.append(caja);
  document.body.append(capa);
  document.body.classList.add('con-visor');
  cerrar.focus();
}

/* ------------------------------------------------------------------ */
/* Las notas de una memoria                                            */
/* ------------------------------------------------------------------ */
/* En pantalla ancha van AL LADO de cada memoria y se leen sin tocar nada: el
   panel tiene espacio de sobra y lo que importa de una nota es que el otro la
   vea sin buscarla. En el teléfono no hay ancho que repartir, así que se
   pliegan detrás de un botón — y el botón dice cuántas hay, porque si dijera
   sólo "Notas" habría que abrir memoria por memoria para saber si alguien
   dejó algo.

   Es la misma zona en los dos casos, no dos interfaces: lo que cambia es el
   CSS. Dos pantallas distintas para lo mismo se separan con el tiempo. */
function zonaNotas(m, lista, li) {
  const zona = document.createElement('div');
  zona.className = 'notas';

  const ul = document.createElement('ul');
  ul.className = 'notas-lista';
  zona.append(ul);

  const vacio = document.createElement('p');
  vacio.className = 'notas-vacio';
  vacio.textContent = 'Sin notas.';
  zona.append(vacio);

  /* El botón del teléfono vive en las acciones, no acá: tiene que verse con
     la memoria plegada, que es justo cuando hace falta. */
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'enlace notas-boton';
  boton.addEventListener('click', () => {
    const abierta = zona.classList.toggle('abierta');
    boton.setAttribute('aria-expanded', String(abierta));
    /* Si no hay ninguna nota, el botón decía "Dejar una nota": abrir la zona
       para mostrar "Sin notas." y otro enlace que repite lo mismo sería
       hacer dos toques para una sola intención. */
    if (abierta && !lista.length) abrirForm();
    else if (abierta) campo.focus();
  });
  li.querySelector('.botones')?.append(boton) ?? li.querySelector('.acciones')?.append(boton);

  const pintar = () => {
    ul.innerHTML = '';
    for (const n of lista) {
      const el = document.createElement('li');
      const quien = document.createElement('i');
      quien.textContent = encabezado(n);
      const txt = document.createElement('span');
      txt.textContent = n.texto;
      el.append(quien, txt);
      /* Cada uno borra las suyas. Borrar la nota de otro es borrarle un recado
         que todavía no leyó, y la base tampoco lo deja. */
      if (n.creada_por && n.creada_por === api.quien()) {
        const x = document.createElement('button');
        x.type = 'button'; x.className = 'enlace'; x.textContent = 'borrar';
        x.addEventListener('click', async () => {
          x.disabled = true;
          try {
            await api.borrar('memoria_notas', `id=eq.${encodeURIComponent(n.id)}`);
            lista.splice(lista.indexOf(n), 1);
            pintar();
          } catch (e) { x.disabled = false; aviso.textContent = e.message; }
        });
        el.append(x);
      }
      ul.append(el);
    }
    ver(vacio, lista.length === 0);
    boton.textContent = rotuloBoton(lista.length);
    boton.classList.toggle('con-notas', lista.length > 0);
  };

  /* El campo aparece recién cuando alguien decide escribir.
     -------------------------------------------------------------------
     Antes estaba siempre abierto, y con la bandeja llena eso son veinte
     campos vacíos pidiendo que los llenes: ruido que tapa lo único que
     hay que leer ahí, que son las notas que ya dejaron.

     Y va SIN ejemplo adentro. Decía «Faltan las fotos, buscar en el
     grupo…» en gris, que es exactamente lo que diría una nota de verdad
     —y encima lo mismo que decía la nota de arriba—: de un vistazo se lee
     como una nota escrita, no como un campo vacío. Un ejemplo que se
     confunde con un dato es peor que ningún ejemplo, y acá el que se
     confunde es el profe mirando memorias ajenas. */
  const dejarEnlace = document.createElement('button');
  dejarEnlace.type = 'button';
  dejarEnlace.className = 'enlace notas-dejar';
  dejarEnlace.textContent = 'Dejar una nota';

  const form = document.createElement('div');
  form.className = 'notas-nueva';
  form.hidden = true;
  const campo = document.createElement('input');
  campo.type = 'text';
  campo.autocomplete = 'off';
  campo.setAttribute('aria-label', 'Escribir una nota para esta memoria');
  const dejar = document.createElement('button');
  dejar.type = 'button';
  dejar.textContent = 'Guardar';
  const cancelar = document.createElement('button');
  cancelar.type = 'button';
  cancelar.className = 'enlace';
  cancelar.textContent = 'cancelar';
  form.append(campo, dejar, cancelar);

  const aviso = document.createElement('p');
  aviso.className = 'notas-aviso';
  zona.append(dejarEnlace, form, aviso);

  function abrirForm() {
    form.hidden = false;
    dejarEnlace.hidden = true;
    campo.focus();
  }
  function cerrarForm() {
    form.hidden = true;
    dejarEnlace.hidden = false;
    campo.value = '';
    aviso.textContent = '';
  }
  dejarEnlace.addEventListener('click', abrirForm);
  cancelar.addEventListener('click', cerrarForm);

  const guardar = async () => {
    const texto = campo.value.trim();
    if (!texto) return;
    dejar.disabled = true; aviso.textContent = '';
    try {
      const fila = await api.insertar('memoria_notas', {
        memoria_id: m.id, texto,
        /* El nombre viaja copiado: cada administrador sólo puede ver su propia
           fila de `administradores`, así que el otro no podría resolverlo y la
           nota diría "alguien". */
        autor: comoSeLlamaElAdmin(quienSoy, api.correo()) || null,
        creada_por: api.quien(),
      });
      lista.push(fila);
      /* Guardada, el campo se cierra solo: dejar una nota es un gesto que
         termina, y un campo abierto después de guardar invita a escribir otra
         que nadie estaba por escribir. */
      cerrarForm();
      pintar();
    } catch (e) {
      aviso.textContent = e.message;
    } finally {
      dejar.disabled = false;
    }
  };
  dejar.addEventListener('click', guardar);
  campo.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') { ev.preventDefault(); guardar(); }
    if (ev.key === 'Escape') { ev.preventDefault(); cerrarForm(); }
  });

  pintar();
  return zona;
}

/* Las acciones de una fila de la bandeja. Está aparte y se vuelve a pintar
   sola porque el permiso cambia lo que se puede hacer: anotarlo tiene que
   dejar el botón de publicar a la vista en el mismo lugar, sin recargar la
   lista entera ni perder de vista la memoria que se estaba mirando. */
function acciones(li, m, err) {
  const zona = document.createElement('div');
  zona.className = 'acciones';
  li.append(zona);

  const publicada = m.estado === 'aprobada';
  const puede = !!quienSoy?.puede_publicar;

  const pintar = () => {
    zona.innerHTML = '';
    const faltaPermiso = hayPermiso && m.permiso_publicacion !== true;
    /* Los botones viven en su propio renglón y no sueltos en la zona. Sueltos,
       la zona era un flex que envolvía: al aparecer el aviso del permiso los
       botones se repartían por los huecos que quedaban —"Despublicar" contra
       el borde izquierdo y "Eliminar" contra el derecho, con medio renglón de
       aire en el medio— y la fila cambiaba de forma según el estado de la
       memoria, que es lo que obliga a buscar cada botón de nuevo en cada
       fila. Con un renglón propio no hay nada que repartir. */
    const fila = document.createElement('div');
    fila.className = 'botones';

    /* El permiso se puede anotar desde las dos listas, no sólo desde las sin
       revisar. Las que quedaron publicadas antes de que la columna existiera
       no se pueden ni siquiera editar hasta que esté anotado —el trigger frena
       cualquier cambio que las deje publicadas—, así que sin esto la única
       salida sería despublicarlas. */
    if (faltaPermiso && puede) {
      /* El aviso y su botón van juntos en una caja propia que ocupa el ancho
         entero de la zona de acciones. Sueltos entre los demás botones, el
         renglón se partía por donde caía y las acciones quedaban desparramadas
         —"Despublicar" contra el borde izquierdo y "Eliminar" contra el
         derecho, con medio renglón de aire en el medio—. Una fila de acciones
         que cambia de forma según el estado de la memoria obliga a buscar cada
         botón de nuevo en cada fila. */
      const caja = document.createElement('span');
      caja.className = 'falta-permiso';
      const anotar = document.createElement('button');
      anotar.className = 'enlace';
      anotar.textContent = m.permiso_publicacion === false
        ? 'Cambió de opinión' : 'Anotar el permiso';
      /* El permiso se consigue por teléfono o en la vereda, días después de
         cargar la memoria: obligar a abrir el formulario entero para anotar
         una sola respuesta es la clase de fricción que hace que no se anote. */
      anotar.addEventListener('click', () => formularioPermiso(zona, m, pintar, err));
      caja.append(anotar);
      zona.append(caja);
    }
    zona.append(fila);

    /* Editar está siempre, salvo donde la base lo va a rechazar: un error en el
       año o un nombre mal escrito tiene que poder arreglarse ahora, no en la
       próxima sesión de SQL de otra persona.

       En una memoria publicada se ofrece sólo a quien publica, porque la
       política de la base pide ese permiso para guardar algo que siga
       publicado. A quien no lo tiene no se le muestra un botón que la base le
       va a rechazar. */
    /* Y en una publicada sin permiso no se ofrece editar: el trigger de la
       base rechaza cualquier cambio que la deje publicada, así que el
       formulario entero terminaría en un error al guardar. Primero el
       permiso, que está acá al lado. */
    if ((!publicada || puede) && !(publicada && faltaPermiso)) {
      const ed = document.createElement('button');
      ed.className = 'enlace editar';
      ed.textContent = 'Editar';
      ed.addEventListener('click', () => abrirEdicion(m.id, err));
      fila.append(ed);
    }

    const par = comparacionDe(m, pares);
    if (par === 'agregar') {
      const b = document.createElement('button');
      b.className = 'enlace';
      b.textContent = 'Agregar la foto de hoy';
      b.addEventListener('click', () => abrirFotoDeHoy(m.id, err));
      fila.append(b);
    } else if (par === 'tiene') {
      /* Deshace el par y nada más: las dos memorias quedan como están. */
      const b = document.createElement('button');
      b.className = 'enlace';
      b.textContent = 'Quitar la comparación';
      b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          await api.borrar('comparaciones', `antes_id=eq.${encodeURIComponent(m.id)}`);
        } catch (x) {
          b.disabled = false; err.textContent = x.message; ver(err, true);
          return;
        }
        cargarBandeja(m.estado);
        if (publicada) pedirReconstruccion('Comparación quitada.', err);
      });
      fila.append(b);
    }

    if (publicada) {
      if (!puede) return;
      /* Bajar del sitio sin borrar nada. Es lo que se hace cuando algo salió
         mal y hay que mirarlo con calma: la memoria vuelve a la bandeja de sin
         revisar, que es donde se trabaja. */
      const baja = document.createElement('button');
      baja.className = 'enlace despublicar';
      baja.textContent = 'Despublicar';
      baja.addEventListener('click', async () => {
        baja.disabled = true; baja.textContent = 'Bajando…';
        try {
          await api.actualizar('memorias', m.id, { estado: 'pendiente' });
          li.remove(); contar();
        } catch (x) {
          baja.disabled = false; baja.textContent = 'Despublicar';
          err.textContent = x.message; ver(err, true);
          return;
        }
        /* Y el sitio tiene que dejar de mostrarla ahora, no cuando alguien se
           acuerde: ésta es la puerta de salida de quien pidió no aparecer. */
        pedirReconstruccion(`«${m.titulo || 'Sin título'}» bajada del sitio.`, err);
      });
      fila.append(baja);
      accionEliminar(li, m, err, fila);
      return;
    }

    /* En la bandeja de sin revisar, eliminar está también para quien sólo
       carga: una memoria subida dos veces es su propio error y tiene que poder
       sacarla. La base igual pregunta —la política pide ser del panel—, y en
       las publicadas sigue siendo cosa de quien publica. */
    /* Publicar no se ofrece sin permiso: el aviso y el botón para anotarlo ya
       están arriba. Mostrar igual el botón y que la base lo rechace es peor
       que no mostrarlo — quien carga se queda creyendo que hizo algo mal.
       Eliminar se agrega al final: en el medio queda al lado de «Publicar». */
    if (!puede || faltaPermiso) { accionEliminar(li, m, err, fila); return; }

    const ok = document.createElement('button');
    ok.className = 'principal al-sitio';
    ok.textContent = 'Publicar';
    ok.addEventListener('click', async () => {
      ok.disabled = true; ok.textContent = 'Publicando…';
      try {
        await aprobarMemoria(m.id);
        li.remove(); contar();
      } catch (x) {
        ok.disabled = false; ok.textContent = 'Publicar';
        err.textContent = x.message; ver(err, true);
        return;
      }
      /* Después de sacar la fila, porque la fila ya no está para avisar nada:
         lo que sigue pasando se cuenta arriba, donde se ve. */
      pedirReconstruccion(`«${m.titulo || 'Sin título'}» publicada.`, err);
    });
    fila.append(ok);
    accionEliminar(li, m, err, fila);
  };

  pintar();
}

/* Eliminar. Va en las dos listas y se pinta aparte del resto de las acciones
   porque es la única que no se puede deshacer: separada, y la última.

   La regla vieja del proyecto era que un archivo de memoria no borra,
   despublica. Sigue valiendo para lo que esa regla protegía —si alguien pidió
   salir, la memoria queda con el permiso negado y no se borra, y eso lo frena
   un trigger de la base— pero no para una memoria cargada dos veces o una
   prueba: ahí no hay nada que registrar, y lo único que deja despublicar es
   basura que alguien tiene que volver a mirar en cada revisión.

   Confirmación en el lugar, no un `confirm()` del navegador: el diálogo del
   sistema no dice CUÁL memoria se está por borrar, y en una lista de ciento
   cincuenta filas iguales eso es exactamente lo que hay que decir. */
function accionEliminar(li, m, err, zona) {
  /* La que pidieron bajar no se ofrece eliminar. La base lo frena con un
     trigger —ese pedido es el registro de que alguien quiso salir del archivo,
     y borrarlo dejaría a la misma foto volver a entrar el mes que viene—, y
     mostrar un botón que la base va a rechazar es peor que no mostrarlo: quien
     lo aprieta se queda creyendo que hizo algo mal. La fila ya dice, al lado,
     que pidieron que no se publique. */
  if (m.permiso_publicacion === false) return;

  const borrar = document.createElement('button');
  borrar.className = 'enlace peligro eliminar';
  borrar.textContent = 'Eliminar';
  zona.append(borrar);

  borrar.addEventListener('click', () => {
    const caja = document.createElement('span');
    caja.className = 'confirmar';
    const q = document.createElement('small');
    q.textContent = `¿Eliminar «${m.titulo || 'sin título'}»? No se puede deshacer.`;
    const si = document.createElement('button');
    si.className = 'enlace peligro'; si.textContent = 'Sí, eliminar';
    const no = document.createElement('button');
    no.className = 'enlace'; no.textContent = 'No';
    caja.append(q, si, no);
    borrar.replaceWith(caja);
    no.focus();

    no.addEventListener('click', () => { caja.replaceWith(borrar); borrar.focus(); });
    si.addEventListener('click', async () => {
      si.disabled = true; no.disabled = true; si.textContent = 'Eliminando…';
      try {
        /* Primero los archivos del bucket y después la fila. Al revés, si la
           fila se va y la limpieza falla, nadie vuelve a saber qué archivos
           eran: la URL estaba en la fila. Y si falla el bucket, se sigue: una
           imagen huérfana cuesta centavos, una fila que no se deja borrar
           cuesta que la bandeja no sirva. */
        const urls = [m.foto_url, ...(await api.traer('memoria_fotos',
          `select=url&memoria_id=eq.${encodeURIComponent(m.id)}`)
          .then(f => f.map(x => x.url)).catch(() => []))].filter(Boolean);
        await Promise.all([...new Set(urls)].map(u => api.borrarFoto(u)));
        await api.borrar('memorias', `id=eq.${encodeURIComponent(m.id)}`);
        li.remove(); contar();
      } catch (x) {
        caja.replaceWith(borrar);
        err.textContent = x.message; ver(err, true);
        return;
      }
      /* Si estaba publicada, el sitio la sigue mostrando hasta que se
         reconstruya. Si estaba sin revisar, no hay nada que sacar del sitio y
         no se pide nada: un build por una memoria que nunca salió es ruido. */
      if (m.estado === 'aprobada')
        pedirReconstruccion(`«${m.titulo || 'Sin título'}» eliminada.`, err);
    });
  });
}

/* Anotar el permiso es una sola pregunta —quién lo dio— y se contesta en la
   misma fila. La fecha no se pide: la pone la base. */
function formularioPermiso(zona, m, pintar, err) {
  zona.innerHTML = '';
  const caja = document.createElement('div');
  caja.className = 'anotar-permiso';
  const campo = Object.assign(document.createElement('input'), {
    type: 'text', placeholder: 'Quién autorizó, y en qué carácter',
    value: m.quien_autorizo || m.aportado_por || '',
  });
  const guardar = Object.assign(document.createElement('button'), { textContent: 'Guardar' });
  const cancelar = Object.assign(document.createElement('button'),
    { className: 'enlace', textContent: 'cancelar' });
  caja.append(campo, guardar, cancelar);
  zona.append(caja);
  campo.focus();

  cancelar.addEventListener('click', pintar);
  const enviar = async () => {
    guardar.disabled = true; guardar.textContent = 'Guardando…';
    try {
      const fila = await api.actualizar('memorias', m.id, {
        permiso_publicacion: true,
        quien_autorizo: campo.value.trim() || null,
      });
      m.permiso_publicacion = true;
      m.quien_autorizo = fila?.quien_autorizo ?? campo.value.trim();
      pintar();
    } catch (x) {
      guardar.disabled = false; guardar.textContent = 'Guardar';
      err.textContent = x.message; ver(err, true);
    }
  };
  guardar.addEventListener('click', enviar);
  campo.addEventListener('keydown', e => { if (e.key === 'Enter') enviar(); });
}

/* El pedido a Cloudflare sale recién cuando la transacción de la base
   termina, así que publicar_sitio() no puede saber si lo aceptaron. Por eso
   después se pregunta cómo salió: sin eso, una dirección de publicación mal
   escrita falla en silencio y el profe queda esperando algo que nunca
   arrancó, que es la peor forma de fallar. */
/* Aprobar una memoria aprueba también a las personas que nombra. Los dos
   movimientos van juntos y no por prolijidad: si se filtran las personas sin
   esto, una memoria aprobada mostraría menos gente de la que tiene, y el
   archivo estaría escondiendo parte de lo que dice saber.

   Las personas se aprueban primero. Si algo falla en el medio, queda una
   persona visible sin su memoria —que no dice nada de nadie— en vez de una
   memoria publicada con gente que el sitio no va a mostrar. */
async function aprobarMemoria(id) {
  /* Sin red de por medio: si algo de esto falla, tiene que fallar la aprobación
     entera. Tragarse el error —que fue mi primera versión— deja a una persona
     escondida con su memoria publicada, que es exactamente lo contrario de lo
     que el orden pretende garantizar. Al propagarse, la memoria queda
     pendiente, el panel lo dice, y el botón vuelve a estar disponible.

     Reaprobar a alguien ya aprobado no es un error: la base acepta el update
     igual, así que no hace falta distinguir el caso. */
  /* El permiso se pregunta antes de tocar a nadie. El trigger de la base lo
     frena igual, pero lo frena al final: las personas ya habrían quedado
     aprobadas para una memoria que no se publica, que es justamente la fila
     que la consulta de revisión de db/17_higiene.sql sale a buscar. Que la
     compuerta exista no alcanza; tiene que cerrar antes de que algo se mueva. */
  if (hayPermiso) {
    const [m] = await api.traer('memorias',
      `select=titulo,permiso_publicacion,es_demo&id=eq.${encodeURIComponent(id)}`);
    if (m && !m.es_demo && m.permiso_publicacion !== true)
      throw new Error(m.permiso_publicacion === false
        ? `"${m.titulo}": pidieron que no se publique. El archivo la guarda, el sitio no la muestra.`
        : `Falta el permiso de quien aportó "${m.titulo}". Anotalo en la fila y volvé a intentar.`);
  }

  const vinculos = await api.traer('memoria_personas',
    `select=persona_id&memoria_id=eq.${encodeURIComponent(id)}`);
  for (const v of vinculos) {
    await api.actualizar('personas', v.persona_id, { estado: 'aprobada' });
  }
  await api.actualizar('memorias', id, { estado: 'aprobada' });
}

/* Pedir que el sitio se reconstruya, desde donde se hizo el cambio.
   -------------------------------------------------------------------------
   El botón de cada fila decía "Publicar" y NO publicaba: cambiaba el estado
   en la base y listo. Para que la memoria llegara al sitio había que bajar
   hasta el final de la bandeja y apretar otro botón. Un botón que dice
   Publicar y no publica no es un matiz de redacción: es la pantalla mintiendo,
   y le costó a Facundo preguntar dos veces por qué no aparecía nada.

   Lo mismo valía —y era peor— para Despublicar: sacaba la memoria de la lista
   y el sitio la seguía mostrando hasta que alguien se acordara del otro botón.
   Esa es la puerta de salida de quien pidió no aparecer. No puede depender de
   que alguien se acuerde.

   Así que ahora cada acción que cambia lo que ve el público pide la
   reconstrucción ella misma. El botón de abajo queda como lo que de verdad
   es: la forma de volver a empujar el sitio cuando se editó algo o cuando un
   pedido no salió.

   Si aprueba cuatro memorias seguidas salen cuatro pedidos. Cloudflare los
   encola y gana el último; no se junta en uno solo a propósito, porque
   esperar unos segundos "por si viene otra" significa que cerrar la pestaña
   deja el pedido sin salir — y el que no sale es justamente el que importa. */
/* El aviso del sitio se pega debajo de la barra de arriba, que también es
   pegajosa. La altura de la barra depende de la tipografía y del ancho, así
   que no se adivina en el CSS: se mide. */
function medirCabecera() {
  const barra = document.querySelector('.barra');
  if (!barra) return;
  document.documentElement.style.setProperty(
    '--alto-cabecera', `${Math.round(barra.getBoundingClientRect().height)}px`);
}
addEventListener('resize', medirCabecera);

async function pedirReconstruccion(hecho, err) {
  const aviso = $('#avisoSitio');
  const decir = (texto, malo) => {
    if (!aviso) return;
    aviso.textContent = texto;
    aviso.classList.toggle('mal', !!malo);
    ver(aviso, true);
  };
  decir(`${hecho} Pidiendo que el sitio se reconstruya…`);
  try {
    await api.publicar();
  } catch (x) {
    /* El cambio en la base YA pasó y está bien; lo que falló es el pedido de
       reconstrucción. Decirlo con esas palabras: si acá dijéramos sólo
       "error", quien lo lee no sabe si tiene que volver a aprobar la memoria
       —y volver a aprobarla no arreglaría nada—. */
    decir(`${hecho} Pero el pedido al sitio no salió: ${x.message} `
        + 'El cambio está guardado; se puede reintentar con «Publicar al sitio», abajo.', true);
    return;
  }
  decir(`${hecho} El sitio se reconstruye en un minuto o dos.`);
  /* Seis segundos: lo que se comprueba es si Cloudflare aceptó el pedido, no
     si el build terminó. */
  setTimeout(async () => {
    try {
      const e = await api.estadoPublicacion();
      if (e.estado === 'error')
        decir(`${hecho} Pero la reconstrucción no arrancó: `
            + (e.mensaje || 'Cloudflare no aceptó el pedido.'), true);
    } catch { /* preguntar cómo salió no puede romper nada */ }
  }, 6000);
}

async function alPublicar() {
  const b = $('#publicar'), err = $('#errBandeja'), aviso = $('#avisoPublicar');
  ver(err, false);
  b.disabled = true; b.textContent = 'Publicando…';
  try {
    await api.publicar();
    aviso.textContent = 'Pedido enviado. El sitio tarda un minuto o dos en reconstruirse.';
    ver(aviso, true);

    /* Seis segundos alcanzan: lo que se está comprobando es si Cloudflare
       aceptó el pedido, no si el build terminó. */
    setTimeout(async () => {
      try {
        const e = await api.estadoPublicacion();
        if (e.estado === 'ok') {
          aviso.textContent = 'Cloudflare aceptó el pedido. El sitio se está reconstruyendo.';
        } else if (e.estado === 'error') {
          ver(aviso, false);
          err.textContent = e.mensaje || 'La publicación no arrancó.'; ver(err, true);
        }
        /* en_curso: se deja el aviso como está; no hay nada malo que informar */
      } catch { /* preguntar cómo salió no puede romper nada */ }
      b.disabled = false; b.textContent = 'Publicar';
    }, 6000);
  } catch (x) {
    b.disabled = false; b.textContent = 'Publicar';
    ver(aviso, false);
    err.textContent = x.message; ver(err, true);
  }
}

/* ------------------------------------------------------------------ */
/* El asistente                                                        */
/* ------------------------------------------------------------------ */

function abrirAsistente() {
  /* Las vistas previas son URLs de objeto: si no se liberan, cada memoria
     cargada deja sus fotos en memoria hasta que se recargue la página. */
  for (const x of borrador.fotos || []) URL.revokeObjectURL(x.previa);
  borrador = vacio();
  paso = 0;
  limpiarFormulario();
  ver($('#bandeja'), false);
  ver($('#asistente'), true);
  ver($('#editando'), false);
  pintarPasos();
  firmaAlAbrir = firmaDelBorrador();
  irA(0);
}

/* ------------------------------------------------------------------ */
/* Editar una memoria que ya existe                                    */
/* ------------------------------------------------------------------ */
/* El asistente es el mismo. Esto es sólo el camino de vuelta: de la base al
   borrador, y del borrador a los campos. Que sea el mismo formulario no es
   ahorro de código, es la única forma de que lo que se ve al editar sea lo
   mismo que se vio al cargar — dos formularios distintos para la misma memoria
   terminan permitiendo cosas distintas, y la diferencia se descubre tarde.

   Lo único que no se toca es el slug. Es la dirección pública de la memoria:
   si cambia, los enlaces que alguien compartió dejan de funcionar, y en un
   archivo que se difunde por WhatsApp eso es perder la memoria. */

async function abrirEdicion(id, err) {
  try {
    const [m] = await api.traer('memorias',
      `select=*&id=eq.${encodeURIComponent(id)}`);
    if (!m) throw new Error('Esa memoria ya no está.');

    /* Sin `.catch`, y es importante: guardar reemplaza estas tres listas
       enteras por lo que haya en el formulario. Si una lectura falla y se la
       tapa con un arreglo vacío, el formulario abre sin esos vínculos y el
       guardado los borra — una lectura fallida convertida en pérdida de datos,
       en silencio. Que falle la apertura es molesto; que borre, no se arregla. */
    const [vinculos, fotos, aconts] = await Promise.all([
      api.traer('memoria_personas',
        `select=persona_id,confianza&memoria_id=eq.${encodeURIComponent(id)}`),
      api.traer('memoria_fotos',
        `select=id,url,orden&memoria_id=eq.${encodeURIComponent(id)}&order=orden`),
      api.traer('memoria_acontecimientos',
        `select=acontecimiento_id&memoria_id=eq.${encodeURIComponent(id)}`),
    ]);

    for (const x of borrador.fotos || []) URL.revokeObjectURL(x.previa);
    borrador = vacio();
    borrador.id = m.id;
    borrador.slug = m.slug;
    borrador.estado = m.estado;
    borrador.titulo = m.titulo || '';
    borrador.descripcion = m.descripcion || '';
    borrador.fechaTexto = m.fecha_texto || (m.anio != null ? String(m.anio) : '');
    borrador.lugar = cacheLugares.find(l => l.id === m.lugar_id) || null;
    borrador.punto = (m.lat != null && m.lng != null) ? { lat: +m.lat, lng: +m.lng } : null;
    borrador.precisionPunto = m.precision_punto || (borrador.punto ? 'exacta' : null);
    borrador.aportante = m.aportado_por || '';
    borrador.fuente = m.fuente || '';
    borrador.permiso = hayPermiso ? (m.permiso_publicacion ?? null) : null;
    borrador.quienAutorizo = m.quien_autorizo || '';

    /* La portada está en memorias.foto_url y el resto en memoria_fotos: en el
       formulario son una sola lista, igual que al cargar. `previa` apunta a la
       imagen ya subida, y `ya` es lo que después evita volver a subirla. */
    if (m.foto_url)
      borrador.fotos.push({ url: m.foto_url, previa: m.foto_url, ya: true, fotoId: null });
    for (const f of fotos)
      if (f.url !== m.foto_url)
        borrador.fotos.push({ url: f.url, previa: f.url, ya: true, fotoId: f.id });
    borrador.sinFoto = !borrador.fotos.length;

    borrador.personas = vinculos.map(v => {
      const p = cachePersonas.find(x => x.id === v.persona_id);
      return p ? { ...p, confianza: v.confianza || 'confirmada' } : null;
    }).filter(Boolean);
    /* Las que estaban y ya no están en la base de personas —borradas a mano,
       por ejemplo— no se inventan: se avisa, y el resto se edita igual. */
    borrador.faltaron = vinculos.length - borrador.personas.length;

    borrador.acontecimiento = aconts.length
      ? (cacheAconts.find(a => a.id === aconts[0].acontecimiento_id) || null) : null;
    borrador.acontMostrado = borrador.acontecimiento?.id || null;

    paso = 0;
    limpiarFormulario();
    pintarFormulario();
    pintarCintaEdicion();
    ver($('#bandeja'), false);
    ver($('#asistente'), true);
    pintarPasos();
    firmaAlAbrir = firmaDelBorrador();
    irA(0);
  } catch (x) {
    if (err) { err.textContent = x.message; ver(err, true); }
  }
}

/* El asistente de siempre, con el lugar y el punto de la foto vieja ya
   puestos. La fecha queda vacía: la sabe quien sacó la foto. */
async function abrirFotoDeHoy(id, err) {
  try {
    const [m] = await api.traer('memorias', `select=*&id=eq.${encodeURIComponent(id)}`);
    if (!m) throw new Error('Esa memoria ya no está.');
    abrirAsistente();
    borrador.hoyDe = { id: m.id, titulo: m.titulo || 'sin título' };
    borrador.titulo = `${m.titulo || 'Sin título'} (hoy)`;
    borrador.lugar = cacheLugares.find(l => l.id === m.lugar_id) || null;
    borrador.punto = (m.lat != null && m.lng != null) ? { lat: +m.lat, lng: +m.lng } : null;
    borrador.precisionPunto = m.precision_punto || (borrador.punto ? 'exacta' : null);
    pintarFormulario();
    pintarCintaEdicion();
    firmaAlAbrir = firmaDelBorrador();
  } catch (x) {
    if (err) { err.textContent = x.message; ver(err, true); }
  }
}

function pintarCintaEdicion() {
  const c = $('#editando');
  if (borrador.hoyDe) {
    c.innerHTML = '';
    c.append(
      Object.assign(document.createElement('b'),
        { textContent: `Foto de hoy de «${borrador.hoyDe.titulo}»` }),
      Object.assign(document.createElement('small'),
        { textContent: 'Elegí la foto actual, sacada desde el mismo punto. La comparación '
          + 'sale al sitio cuando las dos memorias estén publicadas.' }));
    ver(c, true);
    return;
  }
  if (!borrador.id) { ver(c, false); return; }
  c.innerHTML = '';
  const t = document.createElement('b');
  t.textContent = `Editando «${borrador.titulo}»`;
  const nota = document.createElement('small');
  nota.textContent = borrador.estado === 'aprobada'
    ? 'Está publicada. Lo que guardes sale al sitio en la próxima publicación. '
      + 'La dirección de la memoria no cambia aunque cambie el título.'
    : 'Está esperando revisión. La dirección de la memoria no cambia aunque cambie el título.';
  c.append(t, nota);

  /* Si alguna persona vinculada ya no está en la base, se dice. Guardar
     reemplaza la lista entera, así que esos vínculos se van a perder: que se
     pierdan en silencio sería borrar un dato sin que nadie se entere. */
  if (borrador.faltaron) {
    const ojo = document.createElement('small');
    ojo.textContent = `Ojo: ${borrador.faltaron} persona(s) que esta memoria nombraba `
      + 'ya no están en el archivo. Si guardás, esos vínculos se pierden.';
    c.append(ojo);
  }
  ver(c, true);
}

/* El camino inverso de limpiarFormulario: del borrador a los campos. */
function pintarFormulario() {
  $('#titulo').value = borrador.titulo;
  $('#descripcion').value = borrador.descripcion;
  $('#fecha').value = borrador.fechaTexto;
  $('#fecha').dispatchEvent(new Event('input'));   /* para que se lea la fecha */
  $('#aportante').value = borrador.aportante;
  $('#fuente').value = borrador.fuente;

  const valor = borrador.permiso === true ? 'si' : borrador.permiso === false ? 'no' : '';
  const r = $$('input[name=permiso]').find(x => x.value === valor);
  if (r) r.checked = true;
  $('#quienAutorizo').value = borrador.quienAutorizo;
  ver($('#cajaAutorizo'), borrador.permiso === true);

  if (borrador.lugar) elegirLugar(borrador.lugar);
  if (borrador.acontecimiento) elegirAcont(borrador.acontecimiento);
  pintarFotos();
  pintarPersonas();

  if (borrador.fotos.length)
    $('#pesoFoto').textContent = `${borrador.fotos.length} ${borrador.fotos.length === 1 ? 'foto' : 'fotos'}`
      + (borrador.fotos.length > 1 ? '. La primera es la portada.' : '.');
  ver($('#pesoFoto'), !!borrador.fotos.length);
}

function limpiarFormulario() {
  for (const id of ['titulo', 'descripcion', 'fecha', 'buscarLugar', 'nuevoLugar',
                    'nuevoLugarTipo', 'coords', 'coordsPunto', 'buscarPersona',
                    'buscarAcont', 'nuevoAcont', 'aportante', 'fuente'])
    if ($('#' + id)) $('#' + id).value = '';
  const noPregunte = $$('input[name=permiso]').find(r => r.value === '');
  if (noPregunte) noPregunte.checked = true;
  $('#quienAutorizo').value = '';
  ver($('#cajaAutorizo'), false);
  $('#esPareja').checked = false;
  $('#archivo').value = '';
  ver($('#pesoFoto'), false);
  $('#fotos').innerHTML = '';
  $('#soltarTexto').textContent = 'Elegir imágenes, o arrastrarlas acá';
  ver($('#lugarElegido'), false);
  ver($('#acontElegido'), false);
  $('#fichasPersonas').innerHTML = '';
  $('#lecturaFecha').textContent = '';
  faltaTitulo(false);
  $('#siguiente').disabled = false;
  ver($('#errGuardar'), false);
  ver($('#listo'), false);
}

function pintarPasos() {
  $('#pasos').innerHTML = PASOS.map(() => '<span></span>').join('');
}

function irA(n) {
  if (n < 0) { volverABandeja(); return; }
  if (n >= PASOS.length) return;
  paso = n;
  $$('.paso').forEach(s => ver(s, s.dataset.paso === PASOS[n].id));
  $$('#pasos span').forEach((s, i) => {
    s.classList.toggle('hecho', i < n);
    s.classList.toggle('actual', i === n);
  });
  $('#cuenta').textContent = `${n + 1} de ${PASOS.length} · ${PASOS[n].titulo}`;
  /* En el primer paso no hay atrás, y ya no dice "Cancelar": salir vive
     arriba a la izquierda, en el mismo lugar en todas las pantallas del panel.
     Dos puertas para lo mismo, en dos lugares y con dos nombres, es
     justamente lo que hacía que no se encontrara ninguna. */
  ver($('#atras'), n > 0);
  $('#atras').textContent = 'Atrás';
  $('#siguiente').textContent = n < PASOS.length - 1 ? 'Siguiente'
    : borrador.id ? 'Guardar los cambios' : 'Guardar la memoria';
  if (PASOS[n].id === 'punto') prepararPunto();
  if (PASOS[n].id === 'vinculos') prepararVinculos();
  if (PASOS[n].id === 'revisar') pintarResumen();
  scrollTo({ top: 0, behavior: 'smooth' });
}

function volverABandeja() {
  ver($('#asistente'), false);
  ver($('#bandeja'), true);
  cargarBandeja($('.filtro.activo').dataset.estado);
}

/* La firma del formulario, para saber si salir pierde algo. Se toma al abrir y
   se compara al salir: así no hay que adivinar «¿habrá tocado algo?» ni
   preguntar siempre. Preguntar de más es tan malo como no preguntar — si el
   aviso aparece aunque no hayas tocado nada, a la tercera vez se aprende a
   apretar «salir» sin leer, y entonces el aviso ya no protege nada.
   Las fotos entran por nombre y tamaño: el File en sí no se puede serializar
   y no hace falta, dos archivos distintos difieren en eso. */
function firmaDelBorrador() {
  return JSON.stringify({
    titulo: borrador.titulo, descripcion: borrador.descripcion,
    fecha: borrador.fechaTexto, lugar: borrador.lugar?.id || null,
    punto: borrador.punto, precision: borrador.precisionPunto,
    sinFoto: borrador.sinFoto,
    fotos: (borrador.fotos || []).map((f, i) =>
      f.url || `nueva${i}:${f.blob?.size ?? f.pesoOriginal ?? '?'}`),
    personas: (borrador.personas || []).map(p => `${p.id}:${p.confianza}`),
    acont: borrador.acontecimiento?.id || null,
    aportante: borrador.aportante, fuente: borrador.fuente,
    permiso: borrador.permiso, quien: borrador.quienAutorizo,
  });
}

/* El botón de salir del formulario. Si no hay nada que perder, sale derecho:
   una confirmación que siempre dice lo mismo deja de leerse. */
function cablearVolver() {
  const b = $('.volver-panel[data-volver="asistente"]');
  if (!b) return;
  b.addEventListener('click', () => {
    leerPaso();   /* lo escrito en este paso también cuenta, aunque no se haya avanzado */
    if (firmaDelBorrador() === firmaAlAbrir) { volverABandeja(); return; }

    const caja = document.createElement('div');
    caja.className = 'volver-panel confirmar-salir';
    const q = document.createElement('small');
    q.textContent = borrador.id
      ? 'Los cambios de esta memoria no se guardaron todavía.'
      : 'Esta memoria todavía no se guardó.';
    const si = document.createElement('button');
    si.className = 'enlace peligro'; si.textContent = 'Salir igual';
    const no = document.createElement('button');
    no.className = 'enlace'; no.textContent = 'Seguir acá';
    caja.append(q, si, no);
    b.replaceWith(caja);
    no.focus();
    const deshacer = () => { caja.replaceWith(b); b.focus(); };
    no.addEventListener('click', deshacer);
    si.addEventListener('click', () => { deshacer(); volverABandeja(); });
  });
}

function saltear() {
  const id = PASOS[paso].id;
  if (id === 'foto') {
    for (const f of borrador.fotos) URL.revokeObjectURL(f.previa);
    borrador.sinFoto = true; borrador.fotos = [];
    $("#fotos").innerHTML = ""; ver($("#pesoFoto"), false);
  }
  if (id === 'cuando') { borrador.fechaTexto = ''; $('#fecha').value = ''; }
  if (id === 'donde') { borrador.lugar = null; ver($('#lugarElegido'), false); }
  if (id === 'punto') {
    borrador.punto = null; borrador.precisionPunto = null;
    selPunto?.marcar(null); $('#coordsPunto').value = '';
    ver($('#precisionPunto'), false);
  }
  if (id === 'quienes') { borrador.personas = []; $('#fichasPersonas').innerHTML = ''; }
  irA(paso + 1);
}

/* De los campos del paso a la vista al borrador. Lo usan «Siguiente», «Atrás»
   y la salida: cuando sólo lo hacía «Siguiente», salir desde un paso a medio
   escribir no encontraba cambios y lo tiraba sin preguntar. */
function leerPaso() {
  const id = PASOS[paso].id;
  if (id === 'que') {
    borrador.titulo = $('#titulo').value.trim();
    borrador.descripcion = $('#descripcion').value.trim();
  }
  if (id === 'cuando') borrador.fechaTexto = $('#fecha').value.trim();
  if (id === 'vinculos') borrador.pareja = $('#esPareja').checked;
  if (id === 'origen') {
    borrador.aportante = $('#aportante').value.trim();
    borrador.fuente = $('#fuente').value.trim();
    const marcado = $$('input[name=permiso]').find(r => r.checked)?.value;
    borrador.permiso = marcado === 'si' ? true : marcado === 'no' ? false : null;
    borrador.quienAutorizo = borrador.permiso === true
      ? ($('#quienAutorizo').value.trim() || borrador.aportante) : '';
  }
}

function faltaTitulo(si) {
  ver($('#errTitulo'), si);
  if (si) $('#titulo').setAttribute('aria-invalid', 'true');
  else $('#titulo').removeAttribute('aria-invalid');
}

async function alSiguiente() {
  const id = PASOS[paso].id;
  if (id === 'revisar') { await guardar(); return; }
  leerPaso();
  if (id === 'que' && !borrador.titulo) {
    faltaTitulo(true);
    $('#titulo').focus();
    return;                       /* lo único que no se puede saltear */
  }
  irA(paso + 1);
}

/* ------------------------------------------------------------------ */
/* Paso 1 · la foto                                                    */
/* ------------------------------------------------------------------ */

function cablearFoto() {
  const zona = $('#soltar'), input = $('#archivo');
  zona.addEventListener('click', e => { if (e.target !== input) input.click(); });
  input.addEventListener('change', () => {
    tomarFotos([...input.files]);
    /* Se limpia para que elegir el mismo archivo otra vez vuelva a disparar
       el evento: sin esto, agregar y sacar la misma foto deja de funcionar. */
    input.value = '';
  });
  ['dragenter', 'dragover'].forEach(t => zona.addEventListener(t, e => {
    e.preventDefault(); zona.classList.add('encima');
  }));
  ['dragleave', 'drop'].forEach(t => zona.addEventListener(t, e => {
    e.preventDefault(); zona.classList.remove('encima');
  }));
  zona.addEventListener('drop', e => tomarFotos([...(e.dataTransfer?.files || [])]));
}

/* Se achican de a una y no todas juntas: cinco fotos de celular en paralelo
   son cinco lienzos grandes vivos a la vez, y en una máquina modesta eso es
   justo donde el navegador se cae. De a una tarda lo mismo y no arriesga. */
async function tomarFotos(archivos) {
  const imagenes = archivos.filter(f => f.type.startsWith('image/'));
  if (!imagenes.length) return;

  const peso = $('#pesoFoto');
  ver(peso, true);
  borrador.sinFoto = false;

  let ahorrado = 0, original = 0;
  for (const [n, archivo] of imagenes.entries()) {
    peso.textContent = imagenes.length > 1
      ? `Preparando ${n + 1} de ${imagenes.length}…` : 'Preparando la imagen…';
    try {
      const r = await api.achicar(archivo);
      borrador.fotos.push({ ...r, previa: URL.createObjectURL(r.blob), pesoOriginal: archivo.size });
      original += archivo.size; ahorrado += r.blob.size;
      pintarFotos();
    } catch {
      /* Una imagen rota no puede frenar a las otras cuatro. */
      peso.textContent = `No se pudo leer «${archivo.name}». ¿Es un archivo de foto?`;
    }
  }

  if (borrador.fotos.length) {
    peso.textContent = `${borrador.fotos.length} ${borrador.fotos.length === 1 ? 'foto' : 'fotos'}`
      + ` · de ${mb(original)} a ${mb(ahorrado)}`
      + (borrador.fotos.length > 1 ? '. La primera es la portada.' : '.');
  }
}

function pintarFotos() {
  const ul = $('#fotos');
  ul.innerHTML = '';
  borrador.fotos.forEach((f, n) => {
    const li = document.createElement('li');

    /* La miniatura abre la foto en grande. Decidir si un escaneo entra al
       archivo —si está derecho, si se lee, si salió movido, si es la misma
       que ya estaba— no se puede hacer en tres centímetros, y la única salida
       era publicar y mirar el sitio: revisar después de publicar. */
    const img = document.createElement('img');
    img.src = f.previa; img.alt = '';
    const lupa = document.createElement('button');
    lupa.type = 'button';
    lupa.className = 'foto-ver';
    lupa.setAttribute('aria-label', `Ver la foto ${n + 1} en grande`);
    lupa.append(img);
    lupa.addEventListener('click', () => visorFotos(borrador.fotos.map(x => x.previa), n));
    li.append(lupa);

    if (n === 0 && borrador.fotos.length > 1) {
      const cinta = document.createElement('span');
      cinta.className = 'cinta'; cinta.textContent = 'portada';
      li.append(cinta);
    }

    const mandos = document.createElement('div');
    mandos.className = 'mandos';

    const portada = document.createElement('button');
    portada.type = 'button';
    portada.textContent = n === 0 ? 'es la portada' : 'hacer portada';
    portada.disabled = n === 0;
    portada.addEventListener('click', () => {
      /* Mover al frente en vez de intercambiar: el resto conserva su orden,
         que es el que eligió quien las subió. */
      borrador.fotos.unshift(borrador.fotos.splice(n, 1)[0]);
      pintarFotos();
    });

    const sacar = document.createElement('button');
    sacar.type = 'button'; sacar.textContent = 'sacar';
    sacar.addEventListener('click', () => {
      URL.revokeObjectURL(borrador.fotos[n].previa);
      borrador.fotos.splice(n, 1);
      pintarFotos();
      if (!borrador.fotos.length) { $('#pesoFoto').textContent = ''; ver($('#pesoFoto'), false); }
    });

    mandos.append(portada, sacar);
    li.append(mandos);
    ul.append(li);
  });

  /* El recuadro de soltar sigue existiendo para sumar más, pero cambia de
     texto: ya no es "elegir", es "agregar". */
  $('#soltarTexto').textContent = borrador.fotos.length
    ? 'Agregar más imágenes, o arrastrarlas acá'
    : 'Elegir imágenes, o arrastrarlas acá';
}

const mb = b => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';

/* ------------------------------------------------------------------ */
/* Paso 3 · la fecha                                                   */
/* ------------------------------------------------------------------ */

function cablearFecha() {
  const campo = $('#fecha'), salida = $('#lecturaFecha');
  campo.addEventListener('input', () => {
    const t = campo.value.trim();
    salida.className = 'lectura';
    if (!t) { salida.textContent = ''; return; }
    const f = parseFecha(t);
    if (f.precision === 'desconocida') {
      salida.classList.add('duda');
      salida.textContent = SIN_FECHA.test(t.toLowerCase())
        ? 'Queda sin fecha, y está bien: el sitio lo muestra como un dato que falta.'
        : 'No se entendió. Mirá abajo cómo se puede escribir — o dejalo sin fecha.';
      return;
    }
    salida.classList.add(f.aviso ? 'duda' : 'si');
    salida.textContent = 'Se entendió: ' + legible(f) + (f.aviso ? ' — ' + f.aviso : '');
  });
}

/* «dato pendiente» entra acá porque es lo que ahora dice la pantalla: si el
   sitio lo escribe así, alguien lo va a tipear así. */
const SIN_FECHA = /^(pendiente|dato pendiente|sin fecha|sin dato|no se sabe|desconocid)/;

function legible(f) {
  if (f.precision === 'dia' || f.precision === 'mes') return f.texto;
  if (f.precision === 'circa') return `alrededor de ${f.ref}`;
  if (f.precision === 'decada') return `la década de ${f.ref}`;
  if (f.desde !== f.hasta) return `entre ${f.desde} y ${f.hasta}`;
  return `el año ${f.ref}`;
}

/* ------------------------------------------------------------------ */
/* Paso 4 · el lugar                                                   */
/* ------------------------------------------------------------------ */

function cablearLugar() {
  buscador($('#buscarLugar'), $('#sugLugar'),
    t => filtrar(cacheLugares, t, l => [l.nombre, l.tipo]),
    l => ({ principal: l.nombre, secundario: l.tipo || '' }),
    l => elegirLugar(l));

  $('#quitarLugar').addEventListener('click', () => {
    borrador.lugar = null;
    ver($('#lugarElegido'), false);
    $('#buscarLugar').focus();
  });

  $('#altaLugar').addEventListener('toggle', e => {
    if (e.target.open) prepararMapa();
  });
  $('#crearLugar').addEventListener('click', crearLugar);
}

function elegirLugar(l) {
  borrador.lugar = l;
  $('#lugarNombre').textContent = l.nombre;
  ver($('#lugarElegido'), true);
  $('#buscarLugar').value = '';
  $('#sugLugar').innerHTML = '';
  $('#altaLugar').open = false;
}

async function prepararMapa() {
  const caja = $('#mapaLienzo');
  if (caja.dataset.listo) return;
  caja.dataset.listo = '1';
  try {
    selLugar = await montarSelector(caja, {
      onElegir: (lat, lng) => {
        $('#coords').value = lat.toFixed(6) + ', ' + lng.toFixed(6);
        $('#escalaLugar').textContent = escala(caja, selLugar.mapa);
      },
    });
    $('#escalaLugar').textContent = escala(caja, selLugar.mapa);
    caja.addEventListener('wheel', () =>
      requestAnimationFrame(() => { $('#escalaLugar').textContent = escala(caja, selLugar.mapa); }),
      { passive: true });
    $('#verTodoLugar').addEventListener('click', () => {
      selLugar.verTodo();
      $('#escalaLugar').textContent = escala(caja, selLugar.mapa);
    });
  } catch (x) {
    /* Con el motivo a la vista. "No se pudo cargar" sin la razón no deja
       arreglar nada: el día que pase de verdad hay que poder leer si fue la
       red, un 404 o un error del dibujo. */
    caja.innerHTML = '<p class="ayuda" style="padding:1rem">El mapa no cargó, '
      + 'pero podés pegar las coordenadas en el campo de arriba.<br />'
      + '<small>' + ((x && x.message) || x || 'sin detalle') + '</small></p>';
  }
}

/* Cuánto mide un píxel en metros, al acercamiento actual. Es el dato que le
   dice al admin si lo que está marcando puede distinguir un patio de un salón
   o si todavía está marcando "la manzana". Sin eso, acercarse es a ciegas. */
function escala(caja, mapa) {
  const k = +(caja.dataset.aumentos || 1);
  const [minlat, minlon, , maxlon] = mapa.bounds;
  const anchoM = (maxlon - minlon) * 111320 * Math.cos(minlat * Math.PI / 180);
  const px = caja.getBoundingClientRect().width * k;
  if (!px) return '';
  const m = anchoM / px;
  return m < 1 ? `${Math.round(m * 100)} cm por píxel` : `${m.toFixed(1)} m por píxel`;
}

/* ------------------------------------------------------------------ */
/* Paso 4b · el punto exacto                                           */
/* ------------------------------------------------------------------ */

async function prepararPunto() {
  const caja = $('#mapaPunto');

  /* El texto cambia según haya lugar o no, porque son dos preguntas
     distintas: "dónde dentro de la escuela" y "dónde fue esto". */
  $('#puntoAyuda').textContent = borrador.lugar
    ? 'El patio y el salón de actos son dos puntos dentro de la misma escuela, '
      + 'y no son dos lugares. Acercá el mapa y marcá dónde se tomó la foto.'
    : 'No elegiste un lugar, pero si sabés dónde fue, marcalo igual. '
      + 'Reconocer la esquina sin saber de quién era la casa también es un dato.';

  $$('#precisionPunto input').forEach(r => r.addEventListener('change', () => {
    borrador.precisionPunto = $('#precisionPunto input:checked').value;
  }));

  /* El campo manda. Pegar la coordenada de Google Maps es el camino más corto
     para una memoria que ya se buscó allá; marcar en el mapa, el que sirve
     para una casa que no tiene dirección. Los dos escriben el mismo punto. */
  const campo = $('#coordsPunto');
  /* Editando una memoria que ya tiene punto, las opciones de precisión tienen
     que estar a la vista desde que se entra al paso: si no, para cambiarlas hay
     que mover el punto, que es justo lo que no se quiere hacer. */
  ver($('#precisionPunto'), !!borrador.punto);

  /* El campo y el pin se escriben CADA VEZ que se entra al paso, y el oyente
     se cuelga una sola vez. Estaban las dos cosas adentro de la misma guarda, y
     entonces la segunda memoria que se editaba abría este paso con la
     coordenada de la primera escrita en el campo y el pin clavado allá. Un
     punto heredado es peor que ninguno: no se ve que esté mal, se guarda, y la
     memoria queda ubicada donde estaba otra. */
  campo.value = borrador.punto ? `${borrador.punto.lat}, ${borrador.punto.lng}` : '';
  selPunto?.marcar?.(borrador.punto?.lat ?? null, borrador.punto?.lng ?? null);
  /* Y la cámara va a donde corresponda: al punto propio si lo hay, y si no al
     lugar de ESTA memoria, que también puede haber cambiado. */
  if (borrador.punto) selPunto?.irA?.(borrador.punto.lat, borrador.punto.lng);
  else if (borrador.lugar?.lat != null) selPunto?.irA?.(borrador.lugar.lat, borrador.lugar.lng);

  if (!campo.dataset.cableado) {
    campo.dataset.cableado = '1';
    campo.addEventListener('input', () => {
      const t = campo.value.trim();
      /* Vaciar el campo saca el punto: la memoria queda en el lugar, sin punto
         propio, que es un estado válido y no un error. */
      if (!t) { ponerPunto(null); return; }
      const q = leerCoordenadas(t);
      if (!q) return;
      ponerPunto(q.lat, q.lng);
      selPunto?.irA?.(q.lat, q.lng);
    });
  }

  if (caja.dataset.listo) return;
  caja.dataset.listo = '1';

  const refiere = borrador.lugar?.lat != null
    ? { lat: borrador.lugar.lat, lng: borrador.lugar.lng, nombre: borrador.lugar.nombre }
    : null;

  try {
    selPunto = await montarSelector(caja, {
      referencia: refiere,
      /* Arrancar acercado sobre el lugar: si el mapa abre entero, el admin
         tiene que encontrar la escuela de nuevo cada vez. */
      acercar: refiere ? 16 : 1,
      onElegir: (lat, lng) => {
        /* El mapa ahora escribe en el campo, no en un párrafo muerto: así lo
           que se marcó se puede leer, copiar y corregir a mano. */
        ponerPunto(lat, lng);
        $('#coordsPunto').value = `${lat.toFixed(7)}, ${lng.toFixed(7)}`;
        $('#escalaPunto').textContent = escala(caja, selPunto.mapa);
      },
    });
    const refrescar = () => { $('#escalaPunto').textContent = escala(caja, selPunto.mapa); };
    refrescar();
    caja.addEventListener('wheel', () => requestAnimationFrame(refrescar), { passive: true });
    $('#verTodoPunto').addEventListener('click', () => { selPunto.verTodo(); refrescar(); });
  } catch (x) {
    /* El mapa es una ayuda, no el paso. Si no carga, el campo de coordenadas
       sigue funcionando y la memoria se puede ubicar igual — por eso el texto
       lo dice en vez de dejar a alguien mirando un recuadro vacío. Y el motivo
       va crudo: "no se pudo cargar" sin la razón no deja arreglar nada. */
    caja.innerHTML = '<p class="ayuda" style="padding:1rem">El mapa no cargó, '
      + 'pero podés pegar la coordenada en el campo de arriba.<br />'
      + '<small>' + ((x && x.message) || x || 'sin detalle') + '</small></p>';
  }
}

/* Guardar el punto, venga del mapa o del campo. Un solo lugar donde se escribe
   el borrador: con dos, uno de los dos se olvida de mostrar la precisión. */
function ponerPunto(lat, lng) {
  borrador.punto = (lat == null) ? null : { lat, lng };
  ver($('#precisionPunto'), lat != null);
  selPunto?.marcar?.(lat, lng);
}

async function crearLugar() {
  const b = $('#crearLugar');
  const nombre = $('#nuevoLugar').value.trim();
  if (!nombre) { $('#nuevoLugar').focus(); return; }

  let lat = null, lng = null;
  const texto = $('#coords').value.trim();
  if (texto) {
    const p = leerCoordenadas(texto);
    if (!p) { avisar(b, 'Las coordenadas no se entienden'); return; }
    ({ lat, lng } = p);
  }

  b.disabled = true; b.textContent = 'Creando…';
  try {
    const fila = await api.insertar('lugares', {
      slug: unico(api.codigo(nombre), cacheLugares),
      nombre, tipo: $('#nuevoLugarTipo').value.trim() || null,
      lat, lng, es_demo: false,
    });
    cacheLugares.push(fila);
    elegirLugar(fila);
    $('#nuevoLugar').value = ''; $('#nuevoLugarTipo').value = ''; $('#coords').value = '';
    $('#mapaLienzo').querySelector('.pin')?.remove();
  } catch (x) {
    avisar(b, x.message);
  } finally {
    b.disabled = false; b.textContent = 'Crear el lugar';
  }
}

/* ------------------------------------------------------------------ */
/* Paso 5 · las personas                                               */
/* ------------------------------------------------------------------ */

function cablearPersonas() {
  const campo = $('#buscarPersona');
  buscador(campo, $('#sugPersona'),
    t => {
      const hallados = filtrar(cachePersonas, t,
        p => [p.nombre, p.apellido, p.apodo, ...(cacheAlias[p.id] || [])])
        .filter(p => !borrador.personas.some(x => x.id === p.id));
      /* La alta rápida va como una opción más de la lista, no como un
         formulario aparte: es el gesto que decide si una foto con ocho
         personas nuevas se carga o se abandona. */
      return [...hallados.slice(0, 8), { nueva: true, texto: t }];
    },
    p => p.nueva
      ? { principal: `Crear a «${p.texto}»`, secundario: 'nueva persona' }
      : { principal: comoSeLlama(p),
          secundario: p.apodo || (cacheAlias[p.id] || []).join(', ') },
    p => p.nueva ? pedirDatos(p.texto) : sumarPersona(p));
}

/* Abrir el formulario de alta debajo del buscador. Antes se guardaba de una
   con el texto partido por la última palabra; ahora se muestra lo que se va a
   guardar, porque la partición es una suposición y porque hay gente que en el
   pueblo es sólo un apodo. */
function pedirDatos(texto) {
  const campo = $('#buscarPersona');
  cerrarAlta();
  const caja = altaPersona(texto,
    datos => { cerrarAlta(); campo.value = ''; crearPersona(datos); },
    () => { cerrarAlta(); campo.focus(); });
  caja.id = 'altaPersona';
  $('#sugPersona').after(caja);
}
const cerrarAlta = () => document.getElementById('altaPersona')?.remove();

async function crearPersona(datos) {
  const f = filaPersona(datos);
  if (!f) return;            /* la base lo rechaza igual: la regla vive en las dos */
  try {
    const fila = await api.insertar('personas', {
      slug: unico(api.codigo(baseSlug(datos)), cachePersonas),
      ...f, es_demo: false,
      /* Pendiente, igual que la memoria. La compuerta de moderación cubría las
         memorias pero no a la gente que esas memorias nombran: una persona
         creada mientras se carga una memoria sin aprobar aparecía en el sitio
         público con su página propia antes de que nadie mirara nada. En un
         archivo de un pueblo, con gente viva, eso no puede pasar. */
      estado: 'pendiente',
      creado_por: api.quien(),
      /* vive se deja sin dato a propósito: el sitio presume viva a quien no
         tiene fecha y le oculta fechas y notas. Mentir acá es lo único que
         podría publicar el dato de alguien vivo. */
    });
    cachePersonas.push(fila);
    sumarPersona({ ...fila, recienCreada: true });
  } catch (x) {
    avisar($('#buscarPersona'), x.message);
  }
}

function sumarPersona(p) {
  if (borrador.personas.some(x => x.id === p.id)) return;
  borrador.personas.push({
    id: p.id, nombre: p.nombre, apellido: p.apellido,
    confianza: 'confirmada', nueva: !!p.recienCreada,
  });
  $('#buscarPersona').value = '';
  $('#sugPersona').innerHTML = '';
  pintarPersonas();
}

function pintarPersonas() {
  const ul = $('#fichasPersonas');
  ul.innerHTML = '';
  for (const p of borrador.personas) {
    const li = document.createElement('li');
    const nom = document.createElement('span');
    nom.className = 'crece';
    nom.textContent = comoSeLlama(p);
    li.append(nom);

    if (p.nueva) {
      const n = document.createElement('span');
      n.className = 'nueva'; n.textContent = 'nueva';
      li.append(n);
    }

    const sel = document.createElement('select');
    sel.innerHTML = '<option value="confirmada">segura</option>'
                  + '<option value="probable">probable</option>';
    sel.value = p.confianza;
    sel.setAttribute('aria-label', 'Qué tan segura es esta identificación');
    sel.addEventListener('change', () => { p.confianza = sel.value; });
    li.append(sel);

    const x = document.createElement('button');
    x.className = 'enlace'; x.textContent = 'sacar';
    x.addEventListener('click', () => {
      borrador.personas = borrador.personas.filter(q => q.id !== p.id);
      pintarPersonas();
    });
    li.append(x);
    ul.append(li);
  }
  ver($('#ayudaConfianza'), borrador.personas.length > 0);
  /* Marcar de a una sigue estando: es lo correcto cuando en una foto de ocho
     hay seis que alguien nombró y dos que reconociste vos. Lo de arriba es
     para el caso contrario, que es el más común: la lista entera viene de la
     misma boca. Con una sola persona no se ofrece — un botón que hace lo
     mismo que el desplegable que está al lado es ruido. */
  ver($('#todasConfianza'), borrador.personas.length > 1);
}

function marcarTodas(valor) {
  for (const p of borrador.personas) p.confianza = valor;
  pintarPersonas();
}

/* ------------------------------------------------------------------ */
/* Paso 6 · vínculos                                                   */
/* ------------------------------------------------------------------ */

function prepararVinculos() {
  /* La pareja sólo se ofrece con exactamente dos personas. Con tres o más no
     hay una pareja que marcar, y ofrecerla sería invitar a inventar una. */
  /* Editando no se ofrece: marcar la pareja crea una fila en
     nucleos_familiares, y volver a pasar por este paso la crearía de nuevo.
     Además el parentesco no es de la memoria —la memoria dice que estuvieron
     juntos, el núcleo dice que fueron pareja—, así que editar una foto no es
     el lugar donde se corrige una familia. */
  const dos = borrador.personas.length === 2 && !borrador.id;
  ver($('#bloquePareja'), dos);
  ver($('#parejaEditando'), !!borrador.id && borrador.personas.length === 2);
  if (dos) {
    const [a, b] = borrador.personas.map(p => comoSeLlama(p));
    $('#textoPareja').textContent = `${a} y ${b} fueron pareja`;
  } else {
    $('#esPareja').checked = false;
  }
}

function cablearAcontecimientos() {
  buscador($('#buscarAcont'), $('#sugAcont'),
    t => filtrar(cacheAconts, t, a => [a.nombre]),
    a => ({ principal: a.nombre, secundario: a.anio ? String(a.anio) : '' }),
    a => elegirAcont(a));

  $('#quitarAcont').addEventListener('click', () => {
    borrador.acontecimiento = null;
    ver($('#acontElegido'), false);
  });

  $('#crearAcont').addEventListener('click', async () => {
    const b = $('#crearAcont');
    const nombre = $('#nuevoAcont').value.trim();
    if (!nombre) { $('#nuevoAcont').focus(); return; }
    b.disabled = true; b.textContent = 'Creando…';
    try {
      const f = parseFecha(borrador.fechaTexto || '');
      const fila = await api.insertar('acontecimientos', {
        slug: unico(api.codigo(nombre), cacheAconts),
        nombre, anio: f.ref, anio_hasta: f.hasta, es_demo: false,
      });
      cacheAconts.push(fila);
      elegirAcont(fila);
      $('#nuevoAcont').value = '';
    } catch (x) {
      avisar(b, x.message);
    } finally {
      b.disabled = false; b.textContent = 'Crear el acontecimiento';
    }
  });
}

function elegirAcont(a) {
  borrador.acontecimiento = a;
  $('#acontNombre').textContent = a.nombre;
  ver($('#acontElegido'), true);
  $('#buscarAcont').value = '';
  $('#sugAcont').innerHTML = '';
}

/* ------------------------------------------------------------------ */
/* Paso 8 · el permiso                                                  */
/* ------------------------------------------------------------------ */
/* Preguntar y no guardar la respuesta —que es lo que hacía este paso— es
   peor que no preguntar: deja la sensación de que el permiso está cubierto.
   Ahora la respuesta viaja a la base, y sin un sí anotado la base no publica. */

function cablearPermiso() {
  const caja = $('#cajaAutorizo'), campo = $('#quienAutorizo');
  for (const r of $$('input[name=permiso]')) {
    r.addEventListener('change', () => {
      const si = r.checked && r.value === 'si';
      ver(caja, si);
      /* Quien autoriza suele ser quien mandó la memoria, así que ese nombre
         viene puesto. Suele, no siempre: queda editable y se puede borrar. */
      if (si && !campo.value) campo.value = $('#aportante').value.trim();
      if (si) campo.focus();
    });
  }
}

/* ------------------------------------------------------------------ */
/* Paso 9 · revisar y guardar                                          */
/* ------------------------------------------------------------------ */

function pintarResumen() {
  const dl = $('#resumen');
  dl.innerHTML = '';
  const f = parseFecha(borrador.fechaTexto || '');
  const filas = [
    ['Título', borrador.titulo],
    ['Fotos', borrador.fotos.length
      ? `${borrador.fotos.length} ${borrador.fotos.length === 1 ? 'foto' : 'fotos'}` : ''],
    ['Fecha', f.precision === 'desconocida' ? '' : legible(f)],
    ['Lugar', borrador.lugar?.nombre || ''],
    ['Punto exacto', borrador.punto
      ? `${borrador.punto.lat.toFixed(6)}, ${borrador.punto.lng.toFixed(6)}`
        + (borrador.precisionPunto === 'aproximada' ? ' (aproximado)' : '')
      : ''],
    ['Personas', borrador.personas.map(p =>
      comoSeLlama(p) +
      (p.confianza === 'probable' ? ' (probable)' : '')).join(', ')],
    ['Pareja', borrador.pareja ? $('#textoPareja').textContent : ''],
    ['Acontecimiento', borrador.acontecimiento?.nombre || ''],
    ['Aportó', borrador.aportante],
    ['Permiso', borrador.permiso === true
      ? 'Sí' + (borrador.quienAutorizo ? ` — autorizó ${borrador.quienAutorizo}` : '')
      : borrador.permiso === false ? 'Pidió que no se publique' : ''],
  ];
  const huecos = [];
  for (const [k, v] of filas) {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd');
    if (v) dd.textContent = v;
    else { dd.textContent = 'dato pendiente'; dd.className = 'falta'; huecos.push(k.toLowerCase()); }
    dl.append(dt, dd);
  }
  $('#faltan').textContent = huecos.length
    ? 'Lo que falta queda marcado como que falta, no inventado. La memoria se guarda igual '
      + 'y se puede completar cuando aparezca el dato.'
    : '';

  /* El permiso es el único hueco que tiene una consecuencia, y se dice entera:
     se guarda, no se publica, y se puede publicar después sin recargar nada. */
  const av = $('#avisoPermiso');
  av.textContent = borrador.permiso === true ? ''
    : borrador.permiso === false
      ? 'Pidió que no se publique. El archivo la guarda —queda el registro de '
        + 'que lo pidió— y el sitio no la va a mostrar.'
      : 'Sin el permiso anotado la memoria se guarda, pero no se puede publicar. '
        + 'Cuando puedas preguntar, se anota y ahí sí.';
  /* Y si la columna todavía no existe, eso tapa a cualquier otro aviso: la
     respuesta no se va a guardar, diga lo que diga el formulario. */
  if (!hayPermiso)
    av.textContent = 'OJO: falta correr db/18_consentimiento.sql en la base. '
      + 'Esta memoria se va a guardar sin el permiso, y hay que volver a anotarlo.';
  ver(av, !!av.textContent);
}

async function guardar() {
  const b = $('#siguiente'), err = $('#errGuardar'), listo = $('#listo');
  if (b.disabled) return;
  ver(err, false); ver(listo, false);
  b.disabled = true; b.textContent = 'Guardando…';
  let guardada = false;

  try {
    /* 1 · las fotos primero: si falla la subida, no queda una memoria sin ellas.

       Y se sube de a una guardando lo que entró: desde una conexión del pueblo,
       que falle la cuarta de cinco es lo normal, y descartar las tres buenas
       obligaría a repetir el formulario entero. Lo que entró, entró; de lo que
       no, se avisa cuál.

       Editando, las que ya estaban no se vuelven a subir: su URL ya existe. */
    const urls = [];
    const fallaron = [];
    const nombre = api.codigo(borrador.titulo) || 'memoria';
    const nuevas = borrador.fotos.filter(f => !f.ya).length;
    let subidas = 0;
    for (const [n, f] of borrador.fotos.entries()) {
      if (f.ya) { urls.push(f.url); continue; }
      subidas++;
      b.textContent = nuevas > 1 ? `Subiendo ${subidas} de ${nuevas}…` : 'Subiendo la foto…';
      try {
        const url = await api.subirFoto(f.blob, nombre);
        urls.push(url);
        /* Si después falla la fila, el reintento no la vuelve a subir. */
        f.ya = true; f.url = url;
      } catch (x) {
        if (!api.haySesion()) throw x;
        fallaron.push(n + 1);
      }
    }
    if (borrador.fotos.length && !urls.length)
      throw new Error('No se pudo subir ninguna foto. Revisá la conexión y probá de nuevo.');

    b.textContent = 'Guardando…';
    const f = parseFecha(borrador.fechaTexto || '');

    /* Los campos que describen la memoria son los mismos al crear y al editar.
       El estado, el slug y quién la cargó no están acá a propósito: son de la
       fila, no de lo que la memoria dice. */
    const campos = {
      titulo: borrador.titulo,
      descripcion: borrador.descripcion || null,
      fecha_texto: borrador.fechaTexto || null,
      anio: f.ref,
      anio_aprox: f.precision === 'circa' || f.precision === 'decada',
      anio_hasta: f.hasta !== f.ref ? f.hasta : null,
      precision_fecha: f.precision,
      lugar_id: borrador.lugar?.id || null,
      /* El punto va con toda la precisión que tenga. Y si no hay punto, van
         los tres campos en null: una precisión declarada sobre un punto que no
         existe sería inventar precisión. */
      lat: borrador.punto?.lat ?? null,
      lng: borrador.punto?.lng ?? null,
      precision_punto: borrador.punto ? (borrador.precisionPunto || 'exacta') : null,
      foto_url: urls[0] || null,
      aportado_por: borrador.aportante || null,
      fuente: borrador.fuente || null,
      /* La fecha del permiso no va: la pone la base con un trigger. Un permiso
         fechado por el formulario no prueba nada. */
      ...(hayPermiso ? {
        permiso_publicacion: borrador.permiso,
        quien_autorizo: borrador.quienAutorizo || null,
      } : {}),
    };

    /* Si la fila se creó y falló lo que sigue, el reintento completa esa fila
       en vez de crear otra. */
    let id = borrador.id || borrador.creada;
    if (id) await api.actualizar('memorias', id, campos);
    else id = borrador.creada = await crearMemoria(campos);

    /* 2 · los vínculos. Editando se reemplazan en vez de agregarse: el
       formulario muestra la lista entera, así que lo que quedó en pantalla es
       lo que la memoria dice. Sacar a alguien tiene que poder sacarlo. */
    await guardarVinculos(id, urls);

    if (borrador.hoyDe && urls.length && !borrador.parGuardado) {
      await api.insertar('comparaciones', { antes_id: borrador.hoyDe.id, hoy_id: id });
      borrador.parGuardado = true;
    }

    listo.textContent = (borrador.id
        ? (borrador.estado === 'aprobada'
            ? 'Guardada. El cambio sale al sitio en la próxima publicación.'
            : 'Guardada. Sigue esperando revisión.')
        : 'Guardada. Queda esperando revisión; todavía no está en el sitio.')
      + (fallaron.length
          ? ` Ojo: no se ${fallaron.length === 1 ? 'pudo subir la foto' : 'pudieron subir las fotos'} `
            + `${fallaron.join(', ')}. El resto quedó guardado.`
          : '');
    ver(listo, true);
    guardada = true;
    const esta = borrador;
    /* El botón queda apagado hasta salir: en ese segundo y medio, un segundo
       toque cargaba la memoria otra vez. */
    setTimeout(() => { if (borrador === esta && !$('#asistente').hidden) volverABandeja(); }, 1600);
  } catch (x) {
    err.textContent = x.message; ver(err, true);
  } finally {
    b.disabled = guardada;
    b.textContent = guardada ? 'Guardada'
      : borrador.id ? 'Guardar los cambios' : 'Guardar la memoria';
  }
}

/* Una memoria nueva. Siempre pendiente: quien carga no publica. */
async function crearMemoria(campos) {
  /* El código corto de la memoria se chequea contra la base, no contra una
     lista en memoria: las memorias no se precargan —son muchas y crecen— así
     que la única forma de no pisar una es preguntar. Dos fotos tituladas
     igual son más comunes de lo que parece. */
  const base = api.codigo(campos.titulo) || 'memoria';
  const parecidos = await api.traer('memorias',
    `select=slug&slug=like.${encodeURIComponent(base)}*`).catch(() => []);

  const memoria = await api.insertar('memorias', {
    ...campos,
    slug: unico(base, parecidos),
    estado: 'pendiente',
    es_demo: false,
    creado_por: api.quien(),
  });
  return memoria.id;
}

/* Al editar, el slug no se toca aunque haya cambiado el título: es la
   dirección pública. El estado tampoco: publicar y despublicar se hacen desde
   la bandeja.

   Personas, fotos y acontecimiento tienen que quedar como se ven en pantalla,
   pero se escribe sólo la diferencia con lo guardado, y primero lo que se
   suma: si la conexión se corta en el medio, sobra algo en vez de faltar. */
async function guardarVinculos(id, urls) {
  const filtro = `memoria_id=eq.${encodeURIComponent(id)}`;
  const par = (columna, valor) => `${filtro}&${columna}=eq.${encodeURIComponent(valor)}`;

  /* En una memoria publicada no hay un «Publicar» posterior que apruebe a
     quien se agregó: quedaría escondido para siempre. */
  if (borrador.estado === 'aprobada')
    for (const p of borrador.personas)
      await api.actualizar('personas', p.id, { estado: 'aprobada' });

  const gente = diferencia(
    await api.traer('memoria_personas', `select=persona_id,confianza&${filtro}`),
    borrador.personas.map(p => ({ persona_id: p.id, confianza: p.confianza })),
    'persona_id', ['confianza']);
  if (gente.sumar.length)
    await api.insertar('memoria_personas', gente.sumar.map(f => ({ memoria_id: id, ...f })));
  for (const f of gente.cambiar)
    await api.actualizarDonde('memoria_personas', par('persona_id', f.persona_id),
      { confianza: f.confianza });
  for (const f of gente.sacar)
    await api.borrar('memoria_personas', par('persona_id', f.persona_id));

  /* La portada va en memorias.foto_url y el resto en memoria_fotos, que es
     como ya lo lee el build: fusiona las dos y saca repetidas. El orden es
     el que se ve en el formulario. */
  const fotos = diferencia(
    await api.traer('memoria_fotos', `select=id,url,orden&${filtro}`),
    urls.slice(1).map((url, n) => ({ url, orden: n + 1 })),
    'url', ['orden']);
  if (fotos.sumar.length)
    await api.insertar('memoria_fotos', fotos.sumar.map(f => {
      /* El tamaño lo sabe el achicado. De la que antes era portada no se sabe
         sin bajarla, y va en null. */
      const local = borrador.fotos.find(x => x.url === f.url);
      return { memoria_id: id, ...f, ancho: local?.ancho ?? null, alto: local?.alto ?? null };
    }));
  if (fotos.cambiar.length) {
    const guardadas = await api.traer('memoria_fotos', `select=url&${filtro}`);
    for (const f of fotos.cambiar)
      if (guardadas.some(g => g.url === f.url))
        await api.actualizarDonde('memoria_fotos', par('url', f.url), { orden: f.orden });
  }
  for (const f of fotos.sacar)
    await api.borrar('memoria_fotos', par('url', f.url));

  /* El formulario muestra un solo acontecimiento. Se toca ése; si la memoria
     cuelga de otros, no se los lleva puestos. */
  const elegido = borrador.acontecimiento?.id || null;
  const mostrado = borrador.acontMostrado || null;
  if (elegido !== mostrado) {
    const hay = await api.traer('memoria_acontecimientos', `select=acontecimiento_id&${filtro}`);
    if (elegido && !hay.some(h => h.acontecimiento_id === elegido))
      await api.insertar('memoria_acontecimientos', { memoria_id: id, acontecimiento_id: elegido });
    if (mostrado) await api.borrar('memoria_acontecimientos', par('acontecimiento_id', mostrado));
    borrador.acontMostrado = elegido;
  }

  /* El parentesco es aparte del hecho histórico, y por eso va a su propia
     tabla: la memoria dice que estuvieron juntos, el núcleo dice que fueron
     pareja. Son dos afirmaciones distintas y el sistema no las mezcla. Por lo
     mismo, editar una memoria no toca los núcleos. */
  if (!borrador.id && borrador.pareja && !borrador.parejaGuardada
      && borrador.personas.length === 2) {
    await api.insertar('nucleos_familiares', {
      persona_a_id: borrador.personas[0].id,
      persona_b_id: borrador.personas[1].id,
      es_demo: false,
    });
    borrador.parejaGuardada = true;
  }
}

/* ------------------------------------------------------------------ */
/* Piezas compartidas                                                  */
/* ------------------------------------------------------------------ */


function avisar(boton, texto) {
  const p = document.createElement('p');
  p.className = 'error';
  p.textContent = texto;
  boton.after(p);
  setTimeout(() => p.remove(), 6000);
}
