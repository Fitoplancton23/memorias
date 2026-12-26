-- 28_comparaciones.sql — la foto de antes y la de hoy del mismo lugar
--
-- El par lo elige una persona desde el panel. Es una tabla aparte y no una
-- columna en `memorias` para no tener que rearmar `memorias_publicas`
-- (db/27_publico.sql). Se puede correr más de una vez.

begin;

create table if not exists comparaciones (
  antes_id  uuid primary key references memorias (id) on delete cascade,
  hoy_id    uuid not null unique references memorias (id) on delete cascade,
  creada_en timestamptz not null default now(),
  check (antes_id <> hoy_id)
);

alter table comparaciones enable row level security;

revoke all on comparaciones from public, anon, authenticated;
grant select on comparaciones to anon, authenticated;
grant insert, delete on comparaciones to authenticated;

-- Sin sesión sólo se ve un par si las dos memorias están publicadas.
drop policy if exists comparacion_publica on comparaciones;
create policy comparacion_publica on comparaciones for select to anon
  using (es_memoria_publica(antes_id) and es_memoria_publica(hoy_id));

drop policy if exists comparacion_panel on comparaciones;
create policy comparacion_panel on comparaciones for all to authenticated
  using (es_admin()) with check (es_admin());

commit;

notify pgrst, 'reload schema';

select count(*) as comparaciones from comparaciones;
