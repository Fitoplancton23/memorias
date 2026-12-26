/* Dos reglas del panel: a quién encuentra el buscador, y qué se escribe al
   guardar una memoria editada. La primera evita duplicar gente; la segunda,
   borrar lo que nadie pidió borrar. */
import { calza, filtrar, diferencia, estadoDeMemoria, comparacionDe } from '../src/lib/panel/piezas.js';

let casos = 0, fallan = 0;
function igual(nombre, a, b) {
  casos++;
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  fallan++;
  console.error(`✗ ${nombre}\n  salió    ${JSON.stringify(a)}\n  esperaba ${JSON.stringify(b)}`);
}

const maria = ['María', 'Signer', 'la Tana'];
igual('nombre y apellido juntos', calza('maria signer', maria), true);
igual('al revés y con espacios de más', calza('  Signer   María ', maria), true);
igual('apodo y apellido', calza('tana signer', maria), true);
igual('todas las palabras tienen que estar', calza('juan signer', maria), false);
igual('nada escrito no encuentra a nadie', calza('   ', maria), false);
igual('sin nombre no se rompe', calza('signer', [null, 'Signer', undefined]), true);
igual('filtrar usa la misma regla',
  filtrar([{ n: 'Ana', a: 'Ruiz' }, { n: 'Ana', a: 'Paz' }], 'ana paz', p => [p.n, p.a]),
  [{ n: 'Ana', a: 'Paz' }]);

const antes = [{ p: 1, c: 'confirmada' }, { p: 2, c: 'confirmada' }, { p: 3, c: 'probable' }];
igual('sin cambios no se escribe nada', diferencia(antes, antes, 'p', ['c']),
  { sumar: [], cambiar: [], sacar: [] });
igual('suma, cambia y saca sólo lo que cambió',
  diferencia(antes, [{ p: 1, c: 'confirmada' }, { p: 2, c: 'probable' }, { p: 4, c: 'confirmada' }], 'p', ['c']),
  { sumar: [{ p: 4, c: 'confirmada' }], cambiar: [{ p: 2, c: 'probable' }], sacar: [{ p: 3, c: 'probable' }] });
igual('lo que el formulario no muestra no cuenta como cambio',
  diferencia([{ url: 'a', orden: 1, ancho: 800, pie: 'x' }], [{ url: 'a', orden: 1 }], 'url', ['orden']),
  { sumar: [], cambiar: [], sacar: [] });

const textos = (m, p) => estadoDeMemoria(m, p).map(e => e.texto);
const entera = { estado: 'pendiente', permiso_publicacion: true, anio: 1962, lugar_id: 'l' };
igual('entera y con permiso', textos(entera), ['Se puede publicar']);
igual('sin año ni lugar se puede publicar igual, y lo dice',
  textos({ ...entera, anio: null, lugar_id: null }),
  ['Año: dato pendiente', 'Lugar: dato pendiente', 'Se puede publicar']);
igual('sin preguntar no se puede publicar',
  textos({ ...entera, permiso_publicacion: null }), ['Falta permiso']);
igual('pidieron bajarla', textos({ ...entera, permiso_publicacion: false }), ['Pidieron que no se publique']);
igual('un punto sin lugar es una ubicación',
  textos({ ...entera, lugar_id: null, lat: -27.1 }), ['Se puede publicar']);
igual('publicada no ofrece publicar', textos({ ...entera, estado: 'aprobada' }), []);
igual('sin la columna del permiso no se opina de él',
  textos({ ...entera, permiso_publicacion: undefined }, false), []);

const unPar = [{ antes_id: 'a', hoy_id: 'b' }];
igual('sin la tabla no se ofrece comparar', comparacionDe({ id: 'a', foto_url: 'x' }, null), null);
igual('la que ya tiene foto de hoy', comparacionDe({ id: 'a', foto_url: 'x' }, unPar), 'tiene');
igual('la que es foto de hoy no pide otra', comparacionDe({ id: 'b', foto_url: 'x' }, unPar), 'es-hoy');
igual('con foto se ofrece agregar', comparacionDe({ id: 'c', foto_url: 'x' }, unPar), 'agregar');
igual('sin foto no hay antes que comparar', comparacionDe({ id: 'c' }, unPar), null);

if (fallan) { console.error(`${fallan} caso(s) del panel fallan`); process.exit(1); }
console.log(`${casos} casos del panel: todos pasan`);
