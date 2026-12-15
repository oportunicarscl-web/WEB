-- Oportunicars — datos del sistema en Supabase (esquema app, privado: no lo expone la API).
-- Misma forma que las planillas de Google: libros → hojas → filas (arreglo de celdas).
-- Celda: null = vacía; {"$d": ms} = fecha; número, texto o booleano tal cual.
create schema if not exists app;
revoke all on schema app from anon, authenticated;

create table if not exists app.libros(
  id text primary key,                -- mismo ID de la planilla de Google
  nombre text not null,
  propiedad text                      -- OC_MAESTROS_ID, OC_FINANZAS_ID, ...
);
create table if not exists app.hojas(
  libro_id text not null references app.libros(id) on delete cascade,
  nombre text not null,
  posicion int not null default 0,
  max_filas int not null default 1000,
  max_cols int not null default 26,
  oculta boolean not null default false,
  congeladas int not null default 0,
  rev bigint not null default 1,
  modificada_en timestamptz not null default now(),
  primary key (libro_id, nombre)
);
create table if not exists app.filas(
  libro_id text not null,
  hoja text not null,
  fila int not null,
  valores jsonb not null,
  primary key (libro_id, hoja, fila),
  foreign key (libro_id, hoja) references app.hojas(libro_id, nombre) on update cascade on delete cascade
);
create table if not exists app.propiedades(clave text primary key, valor text not null, modificada_en timestamptz not null default now());
create table if not exists app.config(clave text primary key, valor text not null);
create table if not exists app.correos_salida(id bigserial primary key, mensaje jsonb not null, creado_en timestamptz not null default now(), enviado_en timestamptz, error text);
create table if not exists app.bitacora(id bigserial primary key, accion text, ms int, ok boolean, error text, en timestamptz not null default now());
create index if not exists bitacora_en on app.bitacora(en desc);

alter table app.libros enable row level security;
alter table app.hojas enable row level security;
alter table app.filas enable row level security;
alter table app.propiedades enable row level security;
alter table app.config enable row level security;
alter table app.correos_salida enable row level security;
alter table app.bitacora enable row level security;

-- Secretos internos generados aquí mismo (nadie los escribe a mano): tareas programadas y respaldo.
insert into app.config(clave, valor) values ('cron', encode(gen_random_bytes(24), 'hex')) on conflict (clave) do nothing;
insert into app.config(clave, valor) values ('respaldo', encode(gen_random_bytes(24), 'hex')) on conflict (clave) do nothing;

-- Carga de una hoja completa desde Google (solo con la ventana de importación abierta).
create or replace function public.app_cargar_hoja(
  p_clave uuid, p_libro_id text, p_libro text, p_propiedad text, p_hoja text, p_posicion int,
  p_max_filas int, p_max_cols int, p_oculta boolean, p_congeladas int, p_filas jsonb, p_reiniciar boolean)
returns int
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  if not exists (select 1 from google_sheets.ventana_importacion v where v.clave = p_clave and v.abierta_hasta > now()) then
    raise exception 'Importación cerrada';
  end if;
  insert into app.libros(id, nombre, propiedad) values (p_libro_id, p_libro, p_propiedad)
    on conflict (id) do update set nombre = excluded.nombre, propiedad = excluded.propiedad;
  insert into app.hojas(libro_id, nombre, posicion, max_filas, max_cols, oculta, congeladas)
    values (p_libro_id, p_hoja, p_posicion, p_max_filas, p_max_cols, p_oculta, p_congeladas)
    on conflict (libro_id, nombre) do update set posicion = excluded.posicion, max_filas = excluded.max_filas, max_cols = excluded.max_cols,
      oculta = excluded.oculta, congeladas = excluded.congeladas, rev = app.hojas.rev + 1, modificada_en = now();
  if p_reiniciar then delete from app.filas f where f.libro_id = p_libro_id and f.hoja = p_hoja; end if;
  insert into app.filas(libro_id, hoja, fila, valores)
    select p_libro_id, p_hoja, (e->>0)::int, e->1 from jsonb_array_elements(coalesce(p_filas, '[]'::jsonb)) e
    on conflict (libro_id, hoja, fila) do update set valores = excluded.valores;
  select count(*) into n from app.filas f where f.libro_id = p_libro_id and f.hoja = p_hoja;
  return n;
end $$;
revoke all on function public.app_cargar_hoja(uuid,text,text,text,text,int,int,int,boolean,int,jsonb,boolean) from public;
grant execute on function public.app_cargar_hoja(uuid,text,text,text,text,int,int,int,boolean,int,jsonb,boolean) to anon, authenticated;

-- Propiedades del script (no secretas) también con la ventana abierta.
create or replace function public.app_cargar_propiedades(p_clave uuid, p_props jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not exists (select 1 from google_sheets.ventana_importacion v where v.clave = p_clave and v.abierta_hasta > now()) then
    raise exception 'Importación cerrada';
  end if;
  insert into app.propiedades(clave, valor) select key, value from jsonb_each_text(p_props)
    on conflict (clave) do update set valor = excluded.valor, modificada_en = now();
  select count(*) into n from app.propiedades; return n;
end $$;
revoke all on function public.app_cargar_propiedades(uuid,jsonb) from public;
grant execute on function public.app_cargar_propiedades(uuid,jsonb) to anon, authenticated;

insert into google_sheets.ventana_importacion(id, clave, abierta_hasta)
values (1, gen_random_uuid(), now() + interval '30 minutes')
on conflict (id) do update set clave = excluded.clave, abierta_hasta = excluded.abierta_hasta
returning clave;
