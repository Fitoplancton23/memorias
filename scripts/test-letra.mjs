/* Buena parte del público tiene setenta años: en el sitio público ningún texto
   baja de 13px y el texto común es de 17px. El panel y los linajes retirados
   quedan afuera. */
import fs from 'node:fs';
import path from 'node:path';

const rec = d => fs.readdirSync(d, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? rec(path.join(d, e.name)) : [path.join(d, e.name)]);
const fallan = [];
for (const f of rec('src').filter(f => /\.(astro|css)$/.test(f) && !/pages[\\/](panel|linajes)/.test(f))) {
  for (const [, , valor] of fs.readFileSync(f, 'utf8').matchAll(/(font-size:|font:\s*\d00 )([^;}"]+)/g)) {
    // En un clamp() manda el primer número, que es el piso.
    const m = valor.match(/(\d*\.?\d+)(rem|px)/);
    if (!m) continue;
    const px = m[2] === 'rem' ? m[1] * 16 : +m[1];
    if (px > 0 && px < 13) fallan.push(`${f}: ${valor.trim()}`);
  }
}
if (!/body \{[^}]*font-size: 17px;/.test(fs.readFileSync('src/styles/tokens.css', 'utf8')))
  fallan.push('src/styles/tokens.css: el texto común no es de 17px');
if (fallan.length) { console.error('Letra demasiado chica:\n  ' + fallan.join('\n  ')); process.exit(1); }
console.log('Tamaños de letra del sitio público: todos pasan');
