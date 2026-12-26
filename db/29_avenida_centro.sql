-- 29_avenida_centro.sql — el centro de la Avenida de las Américas como lugar
--
-- El boulevard en el centro es un recorrido, no un punto: va de la rotonda de
-- la RN 14 hasta cerca de la rotonda de la Ruta 7. Las puntas las pasó
-- Facundo; la forma del medio sale de OpenStreetMap (© colaboradores, ODbL).
--
-- Junta acá las memorias que estaban en direcciones sueltas de la avenida.
-- Los lugares con nombre propio (YPF de la rotonda, Parque Lineal,
-- Municipalidad, comercio de jueguitos) quedan como están: una memoria tiene
-- un solo lugar, y moverlas les quitaría ése.
--
-- Se puede correr más de una vez.

begin;

-- La coordenada se vacía a propósito: estaba en una punta, y sin ella el
-- marcador sale del medio del recorrido.
update lugares
   set nombre = 'Avenida de las Américas (centro)',
       tipo   = 'Avenida',
       lat = null, lng = null,
       traza  = '[[-27.102326, -54.890024], [-27.101953, -54.890775],
                  [-27.100998, -54.891782], [-27.100235, -54.892590],
                  [-27.099413, -54.893449], [-27.098711, -54.894212],
                  [-27.098203, -54.894711], [-27.097942, -54.894841],
                  [-27.097307, -54.894542], [-27.096701, -54.894081],
                  [-27.096124, -54.893573], [-27.095982, -54.893687]]'::jsonb
 where slug = 'avenida-de-las-americas';

-- Primero el punto: la que no tenía uno propio se lleva el de la dirección
-- vieja, para no perder dónde fue.
update memorias m
   set lat = v.lat, lng = v.lng, precision_punto = 'aproximada'
  from lugares v
 where m.lugar_id = v.id
   and v.slug in ('av-de-las-americas-al-900', 'av-de-las-americas-680', 'avenida-centro')
   and m.lat is null and v.lat is not null;

update memorias
   set lugar_id = (select id from lugares where slug = 'avenida-de-las-americas')
 where lugar_id in (select id from lugares
                     where slug in ('av-de-las-americas-al-900', 'av-de-las-americas-680', 'avenida-centro'));

commit;

-- Verificación: las memorias que quedaron en la avenida.
select m.titulo, m.lat, m.lng
  from memorias m join lugares l on l.id = m.lugar_id
 where l.slug = 'avenida-de-las-americas';
