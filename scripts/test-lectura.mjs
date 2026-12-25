/* El build lee la vista pública si existe, y la tabla si todavía no. Cualquier
   otro error tiene que cortar: caer a la tabla ahí escondería una falla. */
import { traerPublico } from './leer-supabase.mjs';

let casos = 0, fallan = 0;
function igual(nombre, a, b) {
  casos++;
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  fallan++;
  console.error(`✗ ${nombre}\n  salió    ${JSON.stringify(a)}\n  esperaba ${JSON.stringify(b)}`);
}

async function leer(estado) {
  const pedidas = [];
  globalThis.fetch = async url => {
    const tabla = new URL(url).pathname.split('/').pop();
    pedidas.push(tabla);
    const s = tabla.endsWith('_publicas') ? estado : 200;
    return { ok: s === 200, status: s, json: async () => [{ de: tabla }], text: async () => '' };
  };
  try { return { pedidas, filas: await traerPublico('http://base/', 'k', 'personas') }; }
  catch { return { pedidas, error: true }; }
}

igual('con la vista, no toca la tabla', await leer(200),
  { pedidas: ['personas_publicas'], filas: [{ de: 'personas_publicas' }] });
igual('sin la vista, lee la tabla', await leer(404),
  { pedidas: ['personas_publicas', 'personas'], filas: [{ de: 'personas' }] });
igual('sin permiso sobre la vista, corta', await leer(401),
  { pedidas: ['personas_publicas'], error: true });
igual('con el servidor caído, corta', await leer(500),
  { pedidas: ['personas_publicas'], error: true });

if (fallan) { console.error(`${fallan} caso(s) de la lectura fallan`); process.exit(1); }
console.log(`${casos} casos de la lectura de la base: todos pasan`);
