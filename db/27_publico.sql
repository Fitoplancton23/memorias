-- 27_publico.sql — la clave pública lee sólo lo que se publica
--
-- El sitio ocultaba las fechas y las notas de quien se presume vivo, pero lo
-- hacía al compilar: la base las entregaba igual a cualquiera con la clave
-- pública, que viaja en el código del panel. Lo mismo quién autorizó cada
-- memoria, los vínculos de las que no están publicadas y la lista de archivos
-- del depósito de fotos.
--
-- ANTES DE CORRERLO: tiene que estar publicada la versión de
-- scripts/leer-supabase.mjs que lee `personas_publicas` y `memorias_publicas`.
-- Con la anterior, el sitio deja de poder compilarse.
--
-- Todo va en una sola transacción y al final se verifica solo: si algo no
-- queda como tiene que quedar, no se aplica nada.
--
-- Se puede correr de nuevo, y HAY QUE hacerlo si se agregan columnas a
-- `personas` o `memorias` (db/25_ric.sql): las vistas se arman con las que
-- hay en el momento.

begin;

-- ---------------------------------------------------------------------------
-- 1. Las dos vistas públicas
-- ---------------------------------------------------------------------------
-- La regla de los 100 años es la de `pareceViva()` en scripts/leer-supabase.mjs.
-- Si cambia allá, cambia acá.
do $$
declare
  cols  text;
  viva  text := '(p.vive is true or (p.vive is null and p.fallecimiento_anio is null '
             || 'and (p.nacimiento_anio is null '
             || 'or p.nacimiento_anio > extract(year from now())::int - 100)))';
begin
  select string_agg(
           case when column_name in ('nacimiento_anio', 'fallecimiento_anio', 'notas')
                then format('case when %s then null else p.%I end as %I', viva, column_name, column_name)
                else format('p.%I', column_name) end,
           ', ' order by ordinal_position)
    into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'personas'
     and column_name <> 'creado_por';

  drop view if exists personas_publicas;
  execute format(
    'create view personas_publicas as select %s from personas p '
    'where coalesce(p.estado::text, ''aprobada'') = ''aprobada''', cols);

  select string_agg(format('m.%I', column_name), ', ' order by ordinal_position)
    into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'memorias'
     and column_name not in ('creado_por', 'quien_autorizo', 'permiso_en');

  drop view if exists memorias_publicas;
  execute format(
    'create view memorias_publicas as select %s from memorias m '
    'where m.estado::text = ''aprobada'' '
    'and (m.es_demo is true or m.permiso_publicacion is true)', cols);
end $$;

-- Las vistas corren con los permisos de su dueño, y una vista simple también
-- deja escribir: sin este `revoke`, cualquiera podría modificar las tablas a
-- través de ellas.
revoke all on personas_publicas, memorias_publicas from public, anon, authenticated;
grant select on personas_publicas, memorias_publicas to anon, authenticated;

-- Las tablas dejan de ser legibles sin sesión.
revoke select on personas, memorias from anon;

-- Cualquier otra vista de `public` saltea la RLS de la misma manera, y ni el
-- sitio ni el panel usan ninguna.
do $$
declare v record;
begin
  for v in select viewname from pg_views
            where schemaname = 'public'
              and viewname not in ('personas_publicas', 'memorias_publicas')
  loop
    execute format('revoke all on %I from public, anon, authenticated', v.viewname);
    raise notice 'vista cerrada: %', v.viewname;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Los vínculos siguen a lo que se publica
-- ---------------------------------------------------------------------------
create or replace function es_memoria_publica(quien uuid) returns boolean
  language sql stable security definer set search_path = public as $$
    select exists (select 1 from memorias_publicas where id = quien);
  $$;

create or replace function es_persona_publica(quien uuid) returns boolean
  language sql stable security definer set search_path = public as $$
    select exists (select 1 from personas_publicas where id = quien);
  $$;

grant execute on function es_memoria_publica(uuid), es_persona_publica(uuid) to anon, authenticated;

-- `restrictive`: se suma a la política que ya haya, sin reemplazarla.
drop policy if exists solo_publico on memoria_personas;
create policy solo_publico on memoria_personas as restrictive for select to anon
  using (es_memoria_publica(memoria_id) and es_persona_publica(persona_id));

drop policy if exists solo_publico on memoria_fotos;
create policy solo_publico on memoria_fotos as restrictive for select to anon
  using (es_memoria_publica(memoria_id));

drop policy if exists solo_publico on memoria_acontecimientos;
create policy solo_publico on memoria_acontecimientos as restrictive for select to anon
  using (es_memoria_publica(memoria_id));

drop policy if exists solo_publico on persona_alias;
create policy solo_publico on persona_alias as restrictive for select to anon
  using (es_persona_publica(persona_id));

-- Tener cuenta no es ser del panel: con sesión, estas tablas las lee sólo un
-- administrador.
do $$
declare t text;
begin
  foreach t in array array['personas', 'memorias', 'persona_alias',
    'memoria_personas', 'memoria_fotos', 'memoria_acontecimientos']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists solo_panel on %I', t);
    execute format('create policy solo_panel on %I as restrictive for select '
                   'to authenticated using (es_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. El depósito de fotos no se puede listar
-- ---------------------------------------------------------------------------
-- Las imágenes publicadas se siguen viendo: un bucket público sirve cada
-- archivo por su dirección sin mirar esta política. Lo que se cierra es pedir
-- la lista. El panel la necesita para poder borrar.
drop policy if exists fotos_lectura_publica on storage.objects;
drop policy if exists fotos_ve_admin on storage.objects;
create policy fotos_ve_admin on storage.objects
  for select to authenticated using (bucket_id = 'memorias' and es_admin());

-- ---------------------------------------------------------------------------
-- 4. Verificación: si algo falla, no se aplica nada
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  n bigint;
  publicas bigint;
  admin uuid;
begin
  select count(*) into publicas from memorias_publicas;
  select id into admin from administradores limit 1;

  set local role anon;

  foreach t in array array['personas', 'memorias'] loop
    begin
      execute format('select count(*) from %I', t) into n;
      raise exception 'la clave pública todavía lee %', t;
    exception when insufficient_privilege then null;
    end;
  end loop;

  -- Todo lo que el sitio lee tiene que seguir leyéndose.
  foreach t in array array['personas_publicas', 'memorias_publicas', 'lugares',
    'persona_alias', 'nucleos_familiares', 'nucleo_hijos', 'memoria_personas',
    'memoria_fotos', 'acontecimientos', 'memoria_acontecimientos']
  loop
    execute format('select count(*) from %I', t) into n;
  end loop;

  select count(*) into n from memorias_publicas;
  if n <> publicas then raise exception 'se ven % memorias y hay % publicadas', n, publicas; end if;

  foreach t in array array['personas_publicas', 'memorias_publicas'] loop
    if has_table_privilege('anon', t, 'INSERT, UPDATE, DELETE') then
      raise exception 'la clave pública puede escribir en %', t;
    end if;
  end loop;

  select count(*) into n from storage.objects where bucket_id = 'memorias';
  if n <> 0 then raise exception 'la clave pública todavía lista % fotos', n; end if;

  reset role;

  -- Y quien está en el panel sigue viendo todo.
  if admin is not null then
    perform set_config('request.jwt.claims',
      json_build_object('sub', admin, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', admin::text, true);
    set local role authenticated;
    select count(*) into n from memorias;
    if n < publicas then raise exception 'el panel ve % memorias de % o más', n, publicas; end if;
    reset role;
  end if;
end $$;

commit;

-- Que la API se entere de las vistas nuevas sin esperar.
notify pgrst, 'reload schema';

select (select count(*) from personas_publicas) as "personas que se publican",
       (select count(*) from personas_publicas where nacimiento_anio is not null) as "con año de nacimiento",
       (select count(*) from memorias_publicas) as "memorias que se publican";

-- ---------------------------------------------------------------------------
-- Aparte, a mano: cerrar el registro de cuentas
-- ---------------------------------------------------------------------------
-- Supabase → Authentication → Sign In / Providers → desactivar
-- «Allow new users to sign up». Las cuentas que ya existen no cambian.
--
-- ---------------------------------------------------------------------------
-- Para volver atrás, si el sitio dejara de compilar
-- ---------------------------------------------------------------------------
-- grant select on personas, memorias to anon;
