-- Oportunicars — tareas programadas en Supabase (reemplazan los activadores de Apps Script).
-- Un reloj cada hora (minuto 5) decide qué toca según la hora de Chile:
--   reportes: cada hora · inventario oportunicars.cl: cada 6 h · Mercado Pago: 9, 13 y 18 h · correos programados: cada hora.
-- Queda apagado hasta el corte (app.config 'tareas_activas' = 'si').
create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function app.llamar(p_funcion text) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  return net.http_post(
    url := 'https://lxyqosqgvkgjybgffdob.supabase.co/functions/v1/sistema',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-oc-cron', (select valor from app.config where clave = 'cron')),
    body := jsonb_build_object('funcion', p_funcion),
    timeout_milliseconds := 150000);
end $$;

create or replace function app.reloj() returns text
language plpgsql security definer set search_path = '' as $$
declare h int := extract(hour from (now() at time zone 'America/Santiago'))::int; hecho text := '';
begin
  if coalesce((select valor from app.config where clave = 'tareas_activas'), 'no') <> 'si' then return 'apagado'; end if;
  perform app.llamar('actualizarReportesSistema'); hecho := 'reportes';
  if h % 6 = 0 then perform app.llamar('sincronizarStockClaxo'); hecho := hecho || ',inventario'; end if;
  if h in (9, 13, 18) and exists (select 1 from app.propiedades where clave = 'MP_ACCESS_TOKEN') then
    perform app.llamar('sincronizarMercadoPagoAuto'); hecho := hecho || ',mercadopago';
  end if;
  perform app.llamar('enviarCorreosProgramados'); hecho := hecho || ',correos';
  return hecho;
end $$;

revoke all on function app.llamar(text) from public, anon, authenticated;
revoke all on function app.reloj() from public, anon, authenticated;
insert into app.config(clave, valor) values ('tareas_activas', 'no') on conflict (clave) do nothing;

select cron.schedule('oportunicars-reloj', '5 * * * *', 'select app.reloj()');
