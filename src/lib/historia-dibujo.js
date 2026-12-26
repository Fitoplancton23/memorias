/* Pintar la composición. Acá no se decide nada: todas las posiciones vienen
   de `componer()` (src/lib/historia.js, con tests). Esto sólo pasa la tinta.
   ========================================================================= */
import { componer, componerPar, ANCHO, ALTO, CAJA, comoSeLeeLaFecha } from './historia.js';

/* Los colores del sitio nuevo: el papel cálido de la portada, el verde de la
   marca y el rojo del sol para la fecha. */
const PAPEL = '#f6f0e4';
const TINTA = '#181e1b';
const TINTA_2 = '#55625a';
const MARCA = '#374c3b';
const SOL = '#a9401c';
const PLACA = '#ffffff';
const TRAZO = 'rgba(78,76,64,.6)';
const CAPAS = ['lejos', 'medio', 'frente'];
const TIPOGRAFIA = "'Google Sans','Figtree',system-ui,sans-serif";

/* El isotipo, el mismo trazado que el del sitio (src/components/Isotipo.astro). */
const ISO = 'M48.05,294.17c0,87.86,38.52,166.73,99.59,220.63,51.86,45.77,119.97-139.73,194.58-139.73,74.6,0,142.72,185.5,194.58,139.73,61.07-53.9,99.59-132.77,99.59-220.63C636.38,131.7,504.68,0,342.21,0S48.05,131.7,48.05,294.17ZM504.01,294.17c0,48.32-21.19,91.7-54.78,121.35-28.52,25.17-65.98,40.45-107.02,40.45-41.03,0-78.5-15.27-107.02-40.45-33.59-29.65-54.78-73.02-54.78-121.35,0-89.36,72.44-161.79,161.79-161.79s161.79,72.44,161.79,161.79Z';
const ISO_ANCHO = 636.38, ISO_ALTO = 522.06;

const fuente = (tam, peso = 400) => `${peso} ${tam}px ${TIPOGRAFIA}`;

/* Las tipografías del sitio bajan de la red. Si el canvas dibuja antes de que
   estén, usa la de respaldo y la imagen sale con otra letra —y nadie lo nota
   hasta que la historia ya está publicada—. */
export async function esperarTipografias() {
  if (!document.fonts) return;
  await Promise.all([
    document.fonts.load(`500 68px 'Figtree'`),
    document.fonts.load(`400 32px 'Figtree'`),
  ]).catch(() => {});
  await document.fonts.ready;
}

/* Cargar la fotografía de modo que el canvas no quede "contaminado": sin
   `crossOrigin` el navegador deja dibujarla pero no deja exportar la imagen,
   y el error aparece recién al final, cuando ya se ve todo bien en pantalla. */
export function cargarFoto(url) {
  return new Promise((listo, falla) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => listo(img);
    img.onerror = () => falla(new Error('no se pudo leer la fotografía'));
    img.src = url;
  });
}

function redondeado(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* El grano del papel: un mosaico de motas claras y oscuras, casi invisible de a
   una. Se arma una vez y se repite. */
let mota = null;
function grano(ctx) {
  if (!mota) {
    mota = document.createElement('canvas');
    mota.width = mota.height = 256;
    const c = mota.getContext('2d');
    const d = c.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = Math.random() < .5 ? 60 : 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = Math.random() * 30;
    }
    c.putImageData(d, 0, 0);
  }
  return ctx.createPattern(mota, 'repeat');
}

function fondo(ctx) {
  ctx.fillStyle = PAPEL;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  ctx.fillStyle = grano(ctx);
  ctx.fillRect(0, 0, ANCHO, ALTO);
}

/* El sol de la portada: medio disco de borde neto, del durazno al rojo, con dos
   hilos finos que pasan por delante. Va antes que la foto, que le hace de
   horizonte. */
function sol(ctx, s) {
  const g = ctx.createLinearGradient(s.x + s.r * .6, s.y - s.r, s.x - s.r * .7, s.y);
  g.addColorStop(0, '#e2502d');
  g.addColorStop(.4, '#ee7c3c');
  g.addColorStop(.7, '#f5a55c');
  g.addColorStop(1, '#f9d9ae');
  ctx.beginPath();
  ctx.arc(s.x, s.y, s.r, Math.PI, 2 * Math.PI);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = grano(ctx);
  ctx.fill();

  ctx.strokeStyle = TRAZO;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(s.x - 330, s.y);
  ctx.bezierCurveTo(s.x - 120, s.y - 6, s.x + 40, s.y - 100, s.x + 250, s.y - 118);
  ctx.stroke();
  punto(ctx, s.x + 172, s.y - 105, 8);
}

function punto(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = '#8a8a62';
  ctx.fill();
}

/* El paisaje a lápiz de la portada, en sus tres planos, y el hilo de adelante.
   Si un plano no baja, la historia sale sin él: es un adorno, no la memoria. */
function paisaje(ctx, b, capas) {
  for (const img of capas) if (img) ctx.drawImage(img, b.x, b.y, b.ancho, b.alto);
  ctx.strokeStyle = TRAZO;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-20, b.y + 170);
  ctx.bezierCurveTo(220, b.y + 130, 380, b.y + 262, 640, b.y + 244);
  ctx.bezierCurveTo(850, b.y + 228, 940, b.y + 150, 1100, b.y + 138);
  ctx.stroke();
  punto(ctx, 176, b.y + 168, 8);
}

function marca(ctx, b) {
  const alto = 52;
  const k = alto / ISO_ALTO;
  ctx.save();
  ctx.translate(b.x, b.y + 2);
  ctx.scale(k, k);
  ctx.fillStyle = MARCA;
  ctx.fill(new Path2D(ISO));
  ctx.restore();

  const x = b.x + ISO_ANCHO * k + 20;
  ctx.fillStyle = TINTA;
  ctx.font = fuente(38, 500);
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(b.texto, x, b.y + 34);
  if (b.bajada) {
    ctx.fillStyle = TINTA_2;
    ctx.font = fuente(21, 400);
    ctx.fillText(b.bajada.toUpperCase(), x, b.y + 62);
  }
}

function foto(ctx, b, img) {
  ctx.save();
  ctx.shadowColor = 'rgba(24,30,27,.22)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = PLACA;
  /* La placa: el blanco del papel fotográfico, con un borde parejo. Es la
     única superficie sin tramar del sistema visual, igual que en el sitio. */
  redondeado(ctx, b.x - 14, b.y - 14, b.ancho + 28, b.alto + 28, 6);
  ctx.fill();
  ctx.restore();
  /* La fotografía entera, con su proporción: `componer()` ya calculó la caja
     respetándola, así que acá va un dibujo directo y ningún recorte. */
  ctx.drawImage(img, b.x, b.y, b.ancho, b.alto);
}

/* El velo de las verticales: transparente arriba, oscuro donde está el texto. */
function velo(ctx, b) {
  const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.alto);
  g.addColorStop(0, 'rgba(20,24,20,0)');
  g.addColorStop(.4, 'rgba(20,24,20,.66)');
  g.addColorStop(1, 'rgba(20,24,20,.88)');
  ctx.fillStyle = g;
  ctx.fillRect(b.x, b.y, b.ancho, b.alto);
}

function sobretitulo(ctx, b) {
  ctx.fillStyle = b.encima ? '#ffc48a' : SOL;
  ctx.font = fuente(b.tam, 700);
  ctx.textBaseline = 'top';
  const letras = b.texto.toUpperCase().split('');
  let x = b.x;
  for (const l of letras) { ctx.fillText(l, x, b.y); x += ctx.measureText(l).width + 6; }
}

function titulo(ctx, b) {
  ctx.fillStyle = b.encima ? '#ffffff' : MARCA;
  ctx.font = fuente(b.tam, 500);
  ctx.textBaseline = 'top';
  b.lineas.forEach((l, i) => ctx.fillText(l, b.x, b.y + i * b.interlinea));
}

function lugar(ctx, b) {
  ctx.fillStyle = TINTA_2;
  ctx.font = fuente(b.tam, 400);
  ctx.textBaseline = 'top';
  ctx.fillText(b.texto, b.x, b.y);
}

function pie(ctx, b) {
  /* Sobre la foto el pie es la firma: el isotipo y el enlace. */
  if (b.encima || b.firma) {
    const k = 30 / ISO_ALTO;
    ctx.save();
    ctx.translate(b.x, b.y + 2);
    ctx.scale(k, k);
    ctx.fillStyle = b.firma ? MARCA : '#ffffff';
    ctx.fill(new Path2D(ISO));
    ctx.restore();
    ctx.textBaseline = 'top';
    ctx.fillStyle = b.firma ? MARCA : 'rgba(255,255,255,.88)';
    ctx.font = fuente(b.tamEnlace, 500);
    ctx.fillText(b.enlace, b.x + ISO_ANCHO * k + 16, b.y + 2);
    return;
  }
  ctx.strokeStyle = TRAZO;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(b.x, b.y - 16);
  ctx.lineTo(b.x + b.ancho, b.y - 16);
  ctx.stroke();
  punto(ctx, b.x + b.ancho, b.y - 16, 6);

  ctx.textBaseline = 'top';
  ctx.fillStyle = TINTA_2;
  ctx.font = fuente(b.tam, 400);
  ctx.fillText(b.llamada, b.x, b.y);
  ctx.fillStyle = MARCA;
  ctx.font = fuente(b.tamEnlace, 500);
  ctx.fillText(b.enlace, b.x, b.y + b.tam * 1.25);
}

/** Dibuja la historia y devuelve el canvas. */
export async function dibujar(memoria, opciones = {}) {
  const lienzo = opciones.canvas || document.createElement('canvas');
  lienzo.width = ANCHO; lienzo.height = ALTO;
  const ctx = lienzo.getContext('2d');

  await esperarTipografias();

  let img = null, fallo = false;
  if (memoria.foto) {
    try { img = await cargarFoto(memoria.foto); }
    /* Que la memoria no tenga foto y que la foto no se haya podido leer son
       dos cosas distintas, y mezclarlas hacía que una memoria sin fotografía
       avisara "no se pudo incluir la fotografía" — un error inventado sobre
       algo que nunca existió. */
    catch (e) { img = null; fallo = true; }
  }

  const comp = componer({
    titulo: memoria.titulo,
    fecha: memoria.fecha,
    lugar: memoria.lugar,
    foto: img ? { ancho: img.naturalWidth, alto: img.naturalHeight } : null,
  }, (t, tam) => { ctx.font = fuente(tam, 500); return ctx.measureText(t).width; }, opciones);

  const capas = await Promise.all(CAPAS.map(c => cargarFoto(`/paisaje/${c}.webp`).catch(() => null)));

  fondo(ctx);
  sol(ctx, comp.adorno.sol);
  paisaje(ctx, comp.adorno.paisaje, capas);
  for (const b of comp.bloques) {
    if (b.tipo === 'marca') marca(ctx, b);
    else if (b.tipo === 'foto') foto(ctx, b, img);
    else if (b.tipo === 'velo') velo(ctx, b);
    else if (b.tipo === 'sobretitulo') sobretitulo(ctx, b);
    else if (b.tipo === 'titulo') titulo(ctx, b);
    else if (b.tipo === 'lugar') lugar(ctx, b);
    else if (b.tipo === 'pie') pie(ctx, b);
  }
  return { canvas: lienzo, composicion: comp, conFoto: !!img, fallo };
}

/* «Antes» y «Hoy», en una pastilla sobre la esquina de cada foto. */
function rotulo(ctx, b) {
  ctx.font = fuente(b.tam, 700);
  const ancho = ctx.measureText(b.texto).width + 48;
  ctx.fillStyle = 'rgba(17,22,19,.8)';
  redondeado(ctx, b.x, b.y, ancho, b.alto, b.alto / 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.texto, b.x + 24, b.y + b.alto / 2 + 2);
}

/** La historia de un antes y después. Sin las dos fotos no hay placa. */
export async function dibujarPar(par, opciones = {}) {
  const lienzo = document.createElement('canvas');
  lienzo.width = ANCHO; lienzo.height = ALTO;
  const ctx = lienzo.getContext('2d');
  await esperarTipografias();
  const fotos = await Promise.all([cargarFoto(par.antes.foto), cargarFoto(par.hoy.foto)]);
  const capas = await Promise.all(CAPAS.map(c => cargarFoto(`/paisaje/${c}.webp`).catch(() => null)));
  const con = (i, p) => ({ ...p, ancho: fotos[i].naturalWidth, alto: fotos[i].naturalHeight });
  const comp = componerPar({ lugar: par.lugar, antes: con(0, par.antes), hoy: con(1, par.hoy) },
    (t, tam) => { ctx.font = fuente(tam, 700); return ctx.measureText(t).width; }, opciones);

  fondo(ctx);
  sol(ctx, comp.adorno.sol);
  paisaje(ctx, comp.adorno.paisaje, capas);
  for (const b of comp.bloques) {
    if (b.tipo === 'foto') foto(ctx, b, fotos[b.cual]);
    else if (b.tipo === 'rotulo') rotulo(ctx, b);
    else if (b.tipo === 'sobretitulo') sobretitulo(ctx, b);
    else if (b.tipo === 'titulo') titulo(ctx, b);
    else if (b.tipo === 'pie') pie(ctx, b);
  }
  return lienzo;
}

export { ANCHO, ALTO, CAJA, comoSeLeeLaFecha };
