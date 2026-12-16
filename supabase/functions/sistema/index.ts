// Oportunicars — función «sistema» en Supabase.
// Reemplaza la aplicación web de Apps Script: recibe las mismas acciones ({action, token, ...})
// y corre el mismo backend sobre los datos guardados en Postgres (esquema app).
import postgres from 'https://deno.land/x/postgresjs@v3.4.4/mod.js';
import { crearBase, crearEntorno, cambios, aplicarABase, NecesitaFetch, codificar, hojaDesdeDb, ponerFilas } from './runtime.js';
import { crearBackend } from './backend.js';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 4, idle_timeout: 20, connect_timeout: 10 });
const ORIGENES = ['https://admin.oportunicars.cl', 'http://localhost:8000', 'http://127.0.0.1:8000'];
const LECTURAS = new Set(['bootstrap', 'system', 'load', 'inventory', 'schema', 'liqLoad', 'mailLoad', 'socios', 'quickData', 'settings']);
const CANDADO = 4242;
const MAX_REPETICIONES = 120;

type Estado = { base: any; revs: Map<string, number> };
// Hojas que usó cada acción la última vez: se cargan juntas antes de correrla (menos repeticiones).
const APRENDIDO = new Map<string, string[]>();
const MEDIDA = { cpu: 0, vueltas: 0, deco: 0, json: 0 };
let guardarAprendido = false;
let CACHE: Estado | null = null;

function cors(origen: string | null) {
  const o = origen && ORIGENES.includes(origen) ? origen : ORIGENES[0];
  return { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type, x-oc-cron, x-oc-respaldo, x-oc-robot', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}

// Carga el estado. Las hojas se leen a pedido (solo las que usa cada acción) y quedan en memoria;
// en caliente solo se releen las hojas en memoria cuya revisión cambió.
async function cargar(db: any): Promise<Estado> {
  const hojas = await db`select libro_id, nombre, posicion, max_filas, max_cols, oculta, congeladas, rev, cols_texto from app.hojas`;
  const revs = new Map<string, number>(hojas.map((h: any) => [h.libro_id + '\u0000' + h.nombre, Number(h.rev)]));
  const releer: string[] = [];
  if (!CACHE) {
    const libros = await db`select id, nombre from app.libros`;
    CACHE = { base: crearBase([], hojas, libros, new Set()), revs };
    if (!APRENDIDO.size) { try { const a = await db`select valor from app.config where clave = 'aprendido'`; if (a.length) for (const [k, v] of Object.entries(JSON.parse(a[0].valor))) APRENDIDO.set(k, v as string[]); } catch (_) { /* */ } }
    return CACHE;
  }
  for (const h of hojas) {
    const k = h.libro_id + '\u0000' + h.nombre, libro = CACHE.base.libros.get(h.libro_id);
    if (!libro) { CACHE = null; return cargar(db); }
    const actual = libro.hojas.get(h.nombre);
    if (!actual) { libro.hojas.set(h.nombre, hojaDesdeDb(h)); continue; }
    if (CACHE.revs.get(k) !== Number(h.rev)) { const cargada = !!actual.filas; libro.hojas.set(h.nombre, hojaDesdeDb(h)); if (cargada) releer.push(k); }
  }
  for (const libro of CACHE.base.libros.values()) for (const n of [...libro.hojas.keys()]) if (!revs.has(libro.id + '\u0000' + n)) libro.hojas.delete(n);
  CACHE.revs = revs;
  // Las hojas que ya estaban en memoria y cambiaron se releen de inmediato (así la acción corre una sola vez).
  if (releer.length) await cargarHojas(db, CACHE, releer);
  return CACHE;
}
async function cargarHojas(db: any, estado: Estado, claves: string[]) {
  const pares = claves.map(k => k.split('\u0000'));
  const filas = await db`select f.libro_id, f.hoja, f.fila, f.valores from app.filas f
    join jsonb_to_recordset(${db.json(pares.map(([l, h]) => ({ l, h })))}) as x(l text, h text) on f.libro_id = x.l and f.hoja = x.h`;
  const t0 = performance.now();
  for (const [l, h] of pares) { const hoja = estado.base.libros.get(l)?.hojas.get(h); if (hoja && !hoja.filas) hoja.filas = new Map(); }
  ponerFilas(estado.base.libros, filas);
  MEDIDA.deco += performance.now() - t0;
}
async function propiedades(db: any) {
  const p = await db`select clave, valor from app.propiedades`;
  return new Map<string, string>(p.map((r: any) => [r.clave, r.valor]));
}

async function traer(pedidos: any[], respuestas: Map<string, any>) {
  await Promise.all(pedidos.map(async (q: any) => {
    if (respuestas.has(q.llave)) return;
    try {
      const r = await fetch(q.url, { method: q.method, headers: q.headers, body: q.method === 'GET' || q.method === 'HEAD' ? undefined : q.body, redirect: q.follow ? 'follow' : 'manual', signal: AbortSignal.timeout(60000) });
      const headers: Record<string, string> = {}; r.headers.forEach((v, k) => (headers[k] = v));
      respuestas.set(q.llave, { status: r.status, text: await r.text(), headers });
    } catch (e) { respuestas.set(q.llave, { error: 'No se pudo conectar: ' + String((e as Error).message || e).slice(0, 200) }); }
  }));
}

// Corre fn(backend) repitiendo mientras falten respuestas externas.
async function ejecutar(db: any, estado: Estado, props: Map<string, string>, fn: (b: any) => any, respuestas: Map<string, any>, uuids: string[], accion = '') {
  const ahora = Date.now();
  const previas = (APRENDIDO.get(accion) || []).filter(k => { const [l, h] = k.split('\u0000'); const hj = estado.base.libros.get(l)?.hojas.get(h); return hj && !hj.filas; });
  if (previas.length) await cargarHojas(db, estado, previas);
  for (let i = 0; i < MAX_REPETICIONES; i++) {
    MEDIDA.vueltas++; const t0 = performance.now();
    const { G, capa } = crearEntorno({ base: estado.base, propiedades: props, respuestas, uuids, ahora, url: Deno.env.get('SUPABASE_URL') + '/functions/v1/sistema' });
    try {
      const resultado = fn(crearBackend(G));
      MEDIDA.cpu += performance.now() - t0;
      // Si usó hojas que no estaban en memoria, se leen y se repite (sin hacer llamadas externas con datos incompletos).
      if (capa.faltanHojas.size) { await cargarHojas(db, estado, [...capa.faltanHojas]); continue; }
      // El backend atrapa errores con try/catch: si faltó alguna respuesta externa, se trae y se repite.
      if (capa.faltan.length) { await traer(capa.faltan, respuestas); continue; }
      if (accion) { const usadas = [...capa.hojas.keys()].sort(), antes = (APRENDIDO.get(accion) || []).slice().sort(); APRENDIDO.set(accion, usadas); if (usadas.join('|') !== antes.join('|')) guardarAprendido = true; }
      return { resultado, capa };
    } catch (e) {
      if (capa.faltanHojas.size) { await cargarHojas(db, estado, [...capa.faltanHojas]); continue; }
      if (e instanceof NecesitaFetch || capa.faltan.length) { await traer(capa.faltan.length ? capa.faltan : (e as any).pedidos, respuestas); continue; }
      throw e;
    }
  }
  throw new Error('La operación necesitó demasiadas consultas externas.');
}

async function guardar(tx: any, capa: any) {
  const c = cambios(capa);
  for (const h of c.hojas) {
    if (h.borrada) { await tx`delete from app.filas where libro_id = ${h.libro_id} and hoja = ${h.antes || h.nombre}`; await tx`delete from app.hojas where libro_id = ${h.libro_id} and nombre = ${h.antes || h.nombre}`; continue; }
    if (h.antes) { await tx`update app.hojas set nombre = ${h.nombre} where libro_id = ${h.libro_id} and nombre = ${h.antes}`; await tx`update app.filas set hoja = ${h.nombre} where libro_id = ${h.libro_id} and hoja = ${h.antes}`; }
    const m = h.meta;
    await tx`insert into app.hojas (libro_id, nombre, posicion, max_filas, max_cols, oculta, congeladas, rev)
             values (${h.libro_id}, ${h.nombre}, ${m.posicion}, ${m.max_filas}, ${m.max_cols}, ${m.oculta}, ${m.congeladas}, 1)
             on conflict (libro_id, nombre) do update set posicion = excluded.posicion, max_filas = excluded.max_filas, max_cols = excluded.max_cols,
               oculta = excluded.oculta, congeladas = excluded.congeladas, rev = app.hojas.rev + 1, modificada_en = now()`;
    const borrar = h.filas.filter((f: any) => f.valores === null).map((f: any) => f.fila);
    const poner = h.filas.filter((f: any) => f.valores !== null);
    if (borrar.length) await tx`delete from app.filas where libro_id = ${h.libro_id} and hoja = ${h.nombre} and fila = any(${borrar})`;
    for (let i = 0; i < poner.length; i += 500) {
      const lote = poner.slice(i, i + 500).map((f: any) => ({ libro_id: h.libro_id, hoja: h.nombre, fila: f.fila, valores: JSON.stringify(f.valores) }));
      await tx`insert into app.filas (libro_id, hoja, fila, valores)
               select libro_id, hoja, fila, valores::jsonb from jsonb_to_recordset(${tx.json(lote)}) as x(libro_id text, hoja text, fila int, valores text)
               on conflict (libro_id, hoja, fila) do update set valores = excluded.valores`;
    }
  }
  for (const p of c.props) await tx`insert into app.propiedades (clave, valor) values (${p.clave}, ${p.valor}) on conflict (clave) do update set valor = excluded.valor, modificada_en = now()`;
  if (c.borrar.length) await tx`delete from app.propiedades where clave = any(${c.borrar})`;
  for (const m of c.correos) await tx`insert into app.correos_salida (mensaje) values (${tx.json(m)})`;
  return c;
}
const hayCambios = (capa: any) => { const c = cambios(capa); return c.hojas.length || c.props.length || c.borrar.length || c.correos.length; };

// Lecturas sin candado; si dejaron cambios (p. ej. registro de sesión) o es escritura, se repite dentro del candado.
async function correr(fn: (b: any) => any, lectura: boolean, accion = '', iniciales?: Map<string, any>) {
  const respuestas = iniciales || new Map<string, any>(), uuids: string[] = [];
  if (lectura) {
    const estado = await cargar(sql), props = await propiedades(sql);
    const r = await ejecutar(sql, estado, props, fn, respuestas, uuids, accion);
    if (!hayCambios(r.capa)) return r.resultado;
  }
  try {
    return await escribir(fn, respuestas, uuids, accion);
  } catch (e) { CACHE = null; throw e; }
}
async function escribir(fn: (b: any) => any, respuestas: Map<string, any>, uuids: string[], accion = '') {
  return await sql.begin(async (tx: any) => {
    await tx`select pg_advisory_xact_lock(${CANDADO})`;
    const estado = await cargar(tx), props = await propiedades(tx);
    const r = await ejecutar(tx, estado, props, fn, respuestas, uuids, accion);
    await guardar(tx, r.capa);
    // Las revisiones nuevas se leen en la próxima carga; la base en memoria se actualiza ahora.
    aplicarABase(estado.base, r.capa);
    const hojas = await tx`select libro_id, nombre, rev from app.hojas`;
    estado.revs = new Map(hojas.map((h: any) => [h.libro_id + '\u0000' + h.nombre, Number(h.rev)]));
    return r.resultado;
  });
}

// La verificación de sesión del backend (ocActor_) es siempre la misma consulta: se hace antes de correr la acción.
const SESIONES = new Map<string, { r: any; en: number }>();
async function precargarSesion(texto: string, respuestas: Map<string, any>) {
  let token = ''; try { token = String(JSON.parse(texto).token || ''); } catch (_) { return; }
  if (token.length < 30 || token.length > 10000) return;
  const props = await propiedades(sql), base = props.get('OC_SUPABASE_URL') || '', key = props.get('OC_SUPABASE_KEY') || '';
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(base)) return;
  const url = base + '/auth/v1/user', headers = { apikey: key, Authorization: 'Bearer ' + token };
  const llave = JSON.stringify(['GET', url, headers, null]), guardada = SESIONES.get(llave);
  if (guardada && Date.now() - guardada.en < 60000) { respuestas.set(llave, guardada.r); return; }
  await traer([{ llave, url, method: 'GET', headers, body: undefined, mute: true, follow: true }], respuestas);
  const r = respuestas.get(llave); if (r && r.status === 200) SESIONES.set(llave, { r, en: Date.now() });
  if (SESIONES.size > 200) SESIONES.clear();
}

async function bitacora(accion: string, ms: number, ok: boolean, error: string | null) {
  // en filas correctas, «error» guarda el detalle de tiempos (deco/json)
  const cpu = Math.round(MEDIDA.cpu), vueltas = MEDIDA.vueltas, det = 'deco ' + Math.round(MEDIDA.deco) + ' json ' + Math.round(MEDIDA.json); MEDIDA.cpu = 0; MEDIDA.vueltas = 0; MEDIDA.deco = 0; MEDIDA.json = 0;
  if (ok) error = det;
  if (guardarAprendido) { guardarAprendido = false; try { await sql`insert into app.config (clave, valor) values ('aprendido', ${JSON.stringify(Object.fromEntries(APRENDIDO))}) on conflict (clave) do update set valor = excluded.valor`; } catch (_) { /* */ } }
  try { await sql`insert into app.bitacora (accion, ms, ok, error, cpu_ms, vueltas) values (${accion}, ${ms}, ${ok}, ${error}, ${cpu}, ${vueltas})`; } catch (_) { /* sin bloqueo */ }
}
async function secreto(nombre: string) {
  const r = await sql`select valor from app.config where clave = ${nombre}`;
  return r.length ? r[0].valor : null;
}

Deno.serve(async (req) => {
  const origen = req.headers.get('origin'), h = cors(origen), t0 = Date.now();
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  const url = new URL(req.url);
  try {
    // Tareas programadas (pg_cron) y respaldo a Google: con secreto guardado en app.config.
    const cron = req.headers.get('x-oc-cron'), resp = req.headers.get('x-oc-respaldo');
    if (cron) {
      if (cron !== (await secreto('cron'))) return new Response('no autorizado', { status: 401 });
      const { funcion } = await req.json();
      if (!/^[A-Za-z_]\w*$/.test(funcion)) throw new Error('Función inválida.');
      const r = await correr(b => { const f = b.funciones[funcion]; if (!f) throw new Error('No existe ' + funcion); return f(); }, false, 'cron:' + funcion);
      await bitacora('cron:' + funcion, Date.now() - t0, true, null);
      return Response.json({ ok: true, data: r ?? null });
    }
    // Robot de cartolas (AVIA Bank Sync en el servidor): solo importa cartolas en cuentas bancarias,
    // con las mismas validaciones y huellas que pegar la cartola a mano (lo ya importado se omite).
    const robot = req.headers.get('x-oc-robot');
    if (robot) {
      const clave = await secreto('robot');
      if (!clave || robot !== clave) return new Response('no autorizado', { status: 401, headers: h });
      const p = await req.json();
      if (p.op === 'biceSonda') {
        // Sonda temporal: ¿BICE responde al servidor? Sin credenciales.
        const jar = new Map<string, string>(), out: any[] = [];
        const guardar = (r: Response) => { for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i).trim(), kv.slice(i + 1)); } };
        const ck = () => [...jar].map(([k, v]) => k + '=' + v).join('; ');
        const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
        let r = await fetch('https://gw.bice.cl/oauth-agent-banking/login/start', { method: 'POST', headers: { Origin: 'https://banking.bice.cl', Referer: 'https://banking.bice.cl/', 'User-Agent': UA, Accept: 'application/json', 'Content-Type': 'application/json' }, body: '{}', redirect: 'manual' });
        guardar(r); let t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch (_) { /* */ }
        out.push({ paso: 'start', st: r.status, cf: r.headers.get('cf-mitigated') || r.headers.get('server'), json: !!j, claves: j ? Object.keys(j) : t.slice(0, 120), cookies: [...jar.keys()] });
        if (j?.authorizationRequestUrl) {
          const u = new URL(j.authorizationRequestUrl);
          let dest = j.authorizationRequestUrl; const saltos: string[] = [];
          for (let i = 0; i < 6; i++) {
            const ckH = [...jar].map(([k, v]) => k + '=' + v).join('; ');
            r = await fetch(dest, { headers: { 'User-Agent': UA, Accept: 'text/html', Referer: 'https://banking.bice.cl/', Cookie: ckH }, redirect: 'manual' });
            guardar(r); const loc = r.headers.get('location'); saltos.push(r.status + ' ' + dest.replace(/[?#].*$/, '').slice(0, 80) + ' → ' + String(loc || '').replace(/[?#].*$/, '').slice(0, 80));
            if (r.status >= 300 && r.status < 400 && loc) { try { dest = new URL(loc, dest).href; } catch (e) { saltos.push('URL mala: ' + String(loc).slice(0, 60)); break; } await r.text(); continue; }
            break;
          }
          t = await r.text();
          out.push({ saltos, scripts: [...t.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m => { try { const x = new URL(m[1], dest); return x.host + x.pathname; } catch (_) { return m[1].slice(0, 60); } }), transmit: /transmit|riskid|drs|tsplatform/i.test(t), largo: t.length, hidden: [...t.matchAll(/<input[^>]*type="hidden"[^>]*>/g)].map(m => (m[0].match(/name="([^"]+)"/) || [])[1] + '=' + ((m[0].match(/value="([^"]*)"/) || [])[1] || '').length) });
          const accion = (t.match(/<form[^>]*id="kc-form-login"[^>]*action="([^"]+)"/) || t.match(/<form[^>]*action="([^"]+)"/) || [])[1] || '';
          out.push({ paso: 'keycloak', host: u.host, ruta: u.pathname, st: r.status, cf: r.headers.get('cf-mitigated') || r.headers.get('server'), form: !!accion, accionHost: accion ? new URL(accion.replace(/&amp;/g, '&')).host : '', campos: [...t.matchAll(/name="([^"]+)"/g)].map(m => m[1]).slice(0, 15), challenge: /challenge-platform|cf-chl|Just a moment/i.test(t), cookies: [...jar.keys()] });
        }
        return Response.json({ ok: true, data: out }, { headers: h });
      }
      if (p.op !== 'cartola') throw new Error('Operación inválida.');
      const pedido = { accountId: String(p.accountId || ''), requestId: String(p.requestId || ''), format: String(p.format || ''), opening: p.opening, offset: Number(p.offset || 0), rows: p.rows };
      const actor = { id: 'ROBOT-CARTOLAS', name: 'Alex', email: 'robot@oportunicars.cl', manage: true, roles: ['ROBOT'] };
      const r = await correr(b => b.funciones.ocCartolaImport_(pedido, actor), false, 'robot:cartola');
      await bitacora('robot:cartola', Date.now() - t0, true, null);
      return Response.json({ ok: true, data: { batch: r.batch, nuevos: (r.saved || []).length, repetidos: r.skipped || 0 } }, { headers: h });
    }
    if (resp) {
      if (resp !== (await secreto('respaldo'))) return new Response('no autorizado', { status: 401 });
      const pedido = await req.json().catch(() => ({}));
      // Correos en cola: los envía Apps Script con MailApp (cuenta de Google de Oportunicars).
      if (pedido.op === 'correos') {
        const pendientes = await sql`select id, mensaje from app.correos_salida where enviado_en is null and creado_en > now() - interval '3 days' order by id limit 50`;
        return Response.json({ ok: true, correos: pendientes });
      }
      if (pedido.op === 'correosEnviados') {
        for (const x of pedido.resultados || []) await sql`update app.correos_salida set enviado_en = case when ${!x.error} then now() else enviado_en end, error = ${x.error || null} where id = ${x.id}`;
        return Response.json({ ok: true });
      }
      const estado = await cargar(sql), libros: any[] = [];
      const sinCargar: string[] = [];
      for (const l of estado.base.libros.values()) for (const hj of l.hojas.values()) if (!hj.filas) sinCargar.push(l.id + '\u0000' + hj.nombre);
      if (sinCargar.length) await cargarHojas(sql, estado, sinCargar);
      for (const l of estado.base.libros.values()) {
        const hojas: any[] = [];
        for (const hj of l.hojas.values()) {
          const filas: any[] = []; for (const [n, vals] of hj.filas) filas.push([n, vals.map(codificar)]);
          hojas.push({ nombre: hj.nombre, posicion: hj.posicion, filas });
        }
        libros.push({ id: l.id, nombre: l.nombre, hojas });
      }
      return Response.json({ ok: true, generado: new Date().toISOString(), libros, propiedades: Object.fromEntries(await propiedades(sql)) });
    }
    if (req.method === 'GET') {
      const parametros = Object.fromEntries(url.searchParams);
      const r = await correr(b => b.doGet({ parameter: parametros, parameters: Object.fromEntries(Object.entries(parametros).map(([k, v]) => [k, [v]])) }), false);
      const html = r && r.tipo === 'html';
      return new Response(r ? r.contenido : '', { headers: { ...h, 'Content-Type': html ? 'text/html; charset=utf-8' : 'application/json' } });
    }
    const texto = await req.text();
    let accion = '';
    try { accion = String(JSON.parse(texto).action || ''); } catch (_) { /* doPost responde el error */ }
    const iniciales = new Map<string, any>(); await precargarSesion(texto, iniciales);
    const r = await correr(b => b.doPost({ postData: { contents: texto, type: 'text/plain', length: texto.length }, parameter: {}, contentLength: texto.length }), LECTURAS.has(accion), accion, iniciales);
    const cuerpo = r ? r.contenido : JSON.stringify({ ok: false, error: 'Sin respuesta.' });
    let ok = true, error = null; if (cuerpo.length < 2000) { try { const j = JSON.parse(cuerpo); ok = !!j.ok; error = j.error || null; } catch (_) { /* */ } }
    await bitacora(accion, Date.now() - t0, ok, error);
    return new Response(cuerpo, { headers: { ...h, 'Content-Type': 'application/json' } });
  } catch (e) {
    const msg = String((e as Error).message || e);
    await bitacora('error', Date.now() - t0, false, msg.slice(0, 500));
    return new Response(JSON.stringify({ ok: false, error: 'Error del servidor: ' + msg.slice(0, 300) }), { status: 200, headers: { ...h, 'Content-Type': 'application/json' } });
  }
});
