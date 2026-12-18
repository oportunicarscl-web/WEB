// Archivo NUEVO en Apps Script: «RespaldoSupabase.gs».
// Desde el corte a Supabase, el sistema vive en Supabase y estas planillas son su RESPALDO:
//  · respaldarDesdeSupabase(): copia todos los libros y hojas desde Supabase (2 veces al día: 3:00 y 15:00).
//  · enviarCorreosSupabase(): envía por Gmail los correos que el sistema dejó en cola (cada 15 minutos).
// Requiere la propiedad OC_RESPALDO_SECRETO (la pega el administrador; está en Supabase › app.config 'respaldo')
// y OC_MIGRADO_SUPABASE = 'SI'. Para activar: ejecutar activarRespaldoSupabase() una vez.
const OC_SB_SISTEMA = 'https://lxyqosqgvkgjybgffdob.supabase.co/functions/v1/sistema';

function ocSbPedir_(cuerpo) {
  const secreto = PropertiesService.getScriptProperties().getProperty('OC_RESPALDO_SECRETO');
  if (!secreto) throw Error('Falta la propiedad OC_RESPALDO_SECRETO.');
  const r = UrlFetchApp.fetch(OC_SB_SISTEMA, { method: 'post', contentType: 'application/json', payload: JSON.stringify(cuerpo || {}), headers: { 'x-oc-respaldo': secreto }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw Error('Supabase respondió ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  const j = JSON.parse(r.getContentText()); if (!j.ok) throw Error(j.error || 'Respuesta inválida de Supabase.');
  return j;
}
function ocSbValor_(v) { return v === null || v === undefined ? '' : (typeof v === 'object' && v.$d !== undefined) ? new Date(v.$d) : v; }

function respaldarDesdeSupabase() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('OC_MIGRADO_SUPABASE') !== 'SI') return { omitido: 'El sistema todavía vive en Google.' };
  const lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) throw Error('Respaldo en curso.');
  try {
    const datos = ocSbPedir_({}), resumen = [];
    datos.libros.forEach(function (libro) {
      const ss = SpreadsheetApp.openById(libro.id);
      libro.hojas.sort(function (a, b) { return a.posicion - b.posicion; }).forEach(function (hoja) {
        let sh = ss.getSheetByName(hoja.nombre); if (!sh) sh = ss.insertSheet(hoja.nombre);
        let filas = 0, cols = 1; hoja.filas.forEach(function (f) { filas = Math.max(filas, f[0]); cols = Math.max(cols, f[1].length); });
        const tabla = []; for (let i = 0; i < filas; i++) { const fila = []; for (let j = 0; j < cols; j++) fila.push(''); tabla.push(fila); }
        hoja.filas.forEach(function (f) { f[1].forEach(function (v, j) { tabla[f[0] - 1][j] = ocSbValor_(v); }); });
        if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
        if (sh.getMaxRows() < filas) sh.insertRowsAfter(sh.getMaxRows(), filas - sh.getMaxRows());
        const ultFila = sh.getLastRow(), ultCol = sh.getLastColumn();
        if (ultFila > 0 && ultCol > 0) sh.getRange(1, 1, ultFila, ultCol).clearContent();
        if (filas > 0) sh.getRange(1, 1, filas, cols).setValues(tabla);
        resumen.push(libro.nombre + '/' + hoja.nombre + ': ' + hoja.filas.length);
      });
    });
    SpreadsheetApp.flush();
    props.setProperty('OC_ULTIMO_RESPALDO', datos.generado + ' · ' + resumen.length + ' hojas');
    return { generado: datos.generado, hojas: resumen.length };
  } finally { lock.releaseLock(); }
}

function enviarCorreosSupabase() {
  if (PropertiesService.getScriptProperties().getProperty('OC_MIGRADO_SUPABASE') !== 'SI') return { omitido: true };
  let remitente = ''; try { remitente = Session.getEffectiveUser().getEmail(); } catch (e) { }
  const cola = ocSbPedir_({ op: 'correos', remitente: remitente }).correos || [], resultados = [];
  cola.forEach(function (c) {
    try { MailApp.sendEmail(c.mensaje); resultados.push({ id: c.id }); }
    catch (e) { resultados.push({ id: c.id, error: String(e.message || e).slice(0, 300) }); }
  });
  if (resultados.length) ocSbPedir_({ op: 'correosEnviados', resultados: resultados });
  return { enviados: resultados.filter(function (r) { return !r.error; }).length, fallidos: resultados.filter(function (r) { return r.error; }).length };
}

function activarRespaldoSupabase() {
  const actuales = ScriptApp.getProjectTriggers();
  ['respaldarDesdeSupabase', 'enviarCorreosSupabase'].forEach(function (fn) { actuales.filter(function (t) { return t.getHandlerFunction() === fn; }).forEach(function (t) { ScriptApp.deleteTrigger(t); }); });
  ScriptApp.newTrigger('respaldarDesdeSupabase').timeBased().atHour(3).nearMinute(15).everyDays(1).inTimezone('America/Santiago').create();
  ScriptApp.newTrigger('respaldarDesdeSupabase').timeBased().atHour(15).nearMinute(15).everyDays(1).inTimezone('America/Santiago').create();
  ScriptApp.newTrigger('enviarCorreosSupabase').timeBased().everyMinutes(15).create();
  // Envía ya lo que haya en cola: sirve también para que Google pida el permiso de Gmail al activar.
  const prueba = enviarCorreosSupabase();
  return { respaldo: '3:15 y 15:15', correos: 'cada 15 minutos', cola: prueba, cuota: MailApp.getRemainingDailyQuota() };
}
