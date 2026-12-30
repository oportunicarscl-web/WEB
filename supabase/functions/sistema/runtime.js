// Oportunicars — capa de compatibilidad Apps Script sobre Postgres.
// Corre el MISMO código del backend (backend/desplegado/*.gs) sin cambios de lógica:
// imita SpreadsheetApp, PropertiesService, LockService, UrlFetchApp, Utilities, etc.
// Es independiente de la plataforma: Deno (función de Supabase) y Node (pruebas).
//
// Modelo:
//   base   = estado confirmado (libros → hojas → filas), cargado desde Postgres.
//   capa   = cambios de una ejecución (overlay). Se descarta si la ejecución se repite
//            y se guarda en una sola transacción al terminar bien.
// UrlFetchApp es síncrono en Apps Script; aquí, si falta una respuesta, la ejecución
// se detiene con NecesitaFetch, el runner la trae y vuelve a correr la acción desde cero
// con las respuestas ya en caché (el código es determinista: mismos UUID en cada repetición).

export class NecesitaFetch extends Error {
  constructor(pedidos) { super('NECESITA_FETCH'); this.pedidos = pedidos; }
}

// ---------- Fechas ----------
const ESTE_TZ = 'America/Santiago';
function partes(fecha, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', timeZoneName: 'longOffset' });
  const o = {};
  for (const p of f.formatToParts(fecha)) o[p.type] = p.value;
  let off = (o.timeZoneName || 'GMT').replace('GMT', '') || '+00:00';
  if (!/:/.test(off)) off = off.replace(/^([+-])(\d)$/, '$10$2:00').replace(/^([+-]\d\d)$/, '$1:00');
  return { y: +o.year, M: +o.month, d: +o.day, H: +o.hour % 24, m: +o.minute, s: +o.second, E: o.weekday, off };
}
const MESES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DIAS = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
const pad = (n, w) => String(n).padStart(w, '0');
// Subconjunto de SimpleDateFormat de Java que usa Utilities.formatDate.
export function formatDate(fecha, tz, patron) {
  if (!(fecha instanceof Date) || isNaN(fecha)) throw new Error('Fecha inválida en formatDate.');
  const p = partes(fecha, tz || ESTE_TZ), ms = fecha.getTime() % 1000;
  let out = '', i = 0;
  while (i < patron.length) {
    const c = patron[i];
    if (c === "'") {
      if (patron[i + 1] === "'") { out += "'"; i += 2; continue; }
      const j = patron.indexOf("'", i + 1); out += patron.slice(i + 1, j < 0 ? undefined : j); i = j < 0 ? patron.length : j + 1; continue;
    }
    if (!/[A-Za-z]/.test(c)) { out += c; i++; continue; }
    let n = 1; while (patron[i + n] === c) n++;
    switch (c) {
      case 'y': out += n === 2 ? pad(p.y % 100, 2) : pad(p.y, n); break;
      case 'M': out += n >= 4 ? MESES[p.M - 1] : n === 3 ? MESES[p.M - 1].slice(0, 3) : pad(p.M, n); break;
      case 'd': out += pad(p.d, n); break;
      case 'H': out += pad(p.H, n); break;
      case 'h': out += pad(((p.H + 11) % 12) + 1, n); break;
      case 'm': out += pad(p.m, n); break;
      case 's': out += pad(p.s, n); break;
      case 'S': out += pad(ms, 3).slice(0, n); break;
      case 'a': out += p.H < 12 ? 'AM' : 'PM'; break;
      case 'E': out += n >= 4 ? DIAS[p.E] : p.E; break;
      case 'u': out += String(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.E) + 1); break;
      case 'Z': out += p.off.replace(':', ''); break;
      case 'X': out += p.off === '+00:00' ? 'Z' : n >= 3 ? p.off : p.off.replace(':', ''); break;
      case 'z': out += 'GMT' + p.off; break;
      default: out += c.repeat(n);
    }
    i += n;
  }
  return out;
}

// ---------- Valores de celda ----------
// En Postgres: null = celda vacía; {"$d": ms} = fecha; lo demás tal cual.
export function decodificar(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object' && v !== null && '$d' in v) return new Date(v.$d);
  return v;
}
export function codificar(v) {
  if (v === '' || v === null || v === undefined) return null;
  if (v instanceof Date) return isNaN(v) ? null : { $d: v.getTime() };
  if (typeof v === 'number') return Number.isFinite(v) ? v : null; // Sheets no guarda NaN/Infinity
  if (typeof v === 'boolean' || typeof v === 'string') return v;
  return String(v);
}
const vacia = v => v === '' || v === null || v === undefined;

// Lo que hace Google Sheets con un texto al escribirlo con setValues (configuración regional México,
// zona horaria de la planilla America/Los_Angeles): el apóstrofo inicial fuerza texto y no se guarda;
// en columnas que no tienen formato «texto sin formato» convierte números, fechas y VERDADERO/FALSO.
const TZ_PLANILLA = 'America/Los_Angeles';
function medianocheEn(tz, y, m, d, H = 0, M = 0, S = 0) {
  const pared = Date.UTC(y, m - 1, d, H, M, S);
  const off = ms => { const p = partes(new Date(ms), tz); return Date.UTC(p.y, p.M - 1, p.d, p.H, p.m, p.s) - Math.floor(ms / 1000) * 1000; };
  let ms = pared - off(pared); ms = pared - off(ms); return new Date(ms);
}
function fechaValida(y, m, d) { const f = new Date(Date.UTC(y, m - 1, d)); return f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d; }
export function interpretarComoSheets(v, columnaTexto) {
  if (typeof v !== 'string') return v;
  if (v.startsWith("'")) return v.slice(1);
  if (columnaTexto) return v;
  const s = v.trim();
  if (!s) return v;
  if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return Number(s);
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  if (/^[+-]?\d+(\.\d+)?%$/.test(s)) return Number(s.slice(0, -1)) / 100;
  if (/^(true|false|verdadero|falso)$/i.test(s)) return /^(true|verdadero)$/i.test(s);
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (m && !/T/.test(s) && fechaValida(+m[1], +m[2], +m[3])) return medianocheEn(TZ_PLANILLA, +m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m && fechaValida(+m[3], +m[2], +m[1])) return medianocheEn(TZ_PLANILLA, +m[3], +m[2], +m[1]);
  return v;
}
const copiarValor = v => v instanceof Date ? new Date(v.getTime()) : v;

// ---------- SHA-256 síncrono (Utilities.computeDigest) ----------
function sha256(bytes) {
  const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const l = bytes.length, total = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(total);
  m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(total - 4, (l * 8) >>> 0); dv.setUint32(total - 8, Math.floor(l / 0x20000000));
  const W = new Uint32Array(64);
  for (let o = 0; o < total; o += 64) {
    for (let t = 0; t < 16; t++) W[t] = dv.getUint32(o + t * 4);
    for (let t = 16; t < 64; t++) {
      const a = W[t - 15], b = W[t - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[t] + W[t]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32); const ov = new DataView(out.buffer); H.forEach((x, i) => ov.setUint32(i * 4, x)); return out;
}
const utf8 = s => new TextEncoder().encode(String(s));
const firmados = bytes => Array.from(bytes, b => (b > 127 ? b - 256 : b));
function b64(bytes, web) {
  let s = ''; const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' + (web ? '-_' : '+/');
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += A[(n >> 18) & 63] + A[(n >> 12) & 63] + (i + 1 < bytes.length ? A[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? A[n & 63] : '=');
  }
  return s;
}
function desb64(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', out = [];
  for (let i = 0; i < s.length; i += 4) {
    const c = [0, 1, 2, 3].map(k => (i + k < s.length ? A.indexOf(s[i + k]) : -1));
    const n = (c[0] << 18) | (c[1] << 12) | ((c[2] < 0 ? 0 : c[2]) << 6) | (c[3] < 0 ? 0 : c[3]);
    out.push((n >> 16) & 255); if (c[2] >= 0) out.push((n >> 8) & 255); if (c[3] >= 0) out.push(n & 255);
  }
  return firmados(Uint8Array.from(out));
}
const aBytes = x => Array.isArray(x) ? Uint8Array.from(x.map(b => (b + 256) % 256)) : x instanceof Uint8Array ? x : utf8(x);

// ---------- Hojas ----------
function colLetra(n) { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; }
function a1(ref) {
  const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(String(ref).toUpperCase());
  if (!m) throw new Error('Rango no soportado: ' + ref);
  const col = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  const r1 = +m[2], c1 = col(m[1]), r2 = m[4] ? +m[4] : r1, c2 = m[3] ? col(m[3]) : c1;
  return [r1, c1, r2 - r1 + 1, c2 - c1 + 1];
}

// Estado base: { libros: Map<id, {id, nombre, hojas: Map<nombre, Hoja>}> }
// Hoja: { nombre, posicion, filas: Map<n, any[]>, maxFilas, maxCols, oculta, congeladas, rev }
// Las hojas se cargan a pedido: filas === null significa «todavía no leída desde Postgres».
export function hojaDesdeDb(h) {
  return { nombre: h.nombre, posicion: h.posicion, filas: null, maxFilas: h.max_filas, maxCols: h.max_cols, oculta: !!h.oculta, congeladas: h.congeladas || 0, rev: Number(h.rev || 0), colsTexto: (h.cols_texto || []).map(Number) };
}
export function crearBase(filasDb, hojasDb, librosDb, cargadas) {
  const libros = new Map();
  for (const l of librosDb) libros.set(l.id, { id: l.id, nombre: l.nombre, hojas: new Map() });
  for (const h of hojasDb) {
    const libro = libros.get(h.libro_id); if (!libro) continue;
    const hoja = hojaDesdeDb(h);
    if (!cargadas || cargadas.has(h.libro_id + '\u0000' + h.nombre)) hoja.filas = new Map();
    libro.hojas.set(h.nombre, hoja);
  }
  ponerFilas(libros, filasDb);
  return { libros };
}
export function ponerFilas(libros, filasDb) {
  for (const f of filasDb) {
    const hoja = libros.get(f.libro_id)?.hojas.get(f.hoja); if (!hoja) continue;
    if (!hoja.filas) hoja.filas = new Map();
    const vals = typeof f.valores === 'string' ? JSON.parse(f.valores) : f.valores;
    hoja.filas.set(f.fila, vals.map(decodificar));
  }
}

export function crearEntorno(opciones) {
  const { base, propiedades, respuestas, uuids, ahora, zona = ESTE_TZ, correo = 'oportunicars.cl@gmail.com', url = '' } = opciones;
  // Capa de cambios de esta ejecución.
  const capa = { hojas: new Map(), props: new Map(), propsBorradas: new Set(), correos: [], log: [], faltan: [], faltanHojas: new Set() };
  let uuidPos = 0;
  const clave = (libroId, nombre) => libroId + '\u0000' + nombre;

  function estadoHoja(libroId, nombre) {
    const k = clave(libroId, nombre);
    let c = capa.hojas.get(k);
    if (!c) {
      let b = base.libros.get(libroId)?.hojas.get(nombre);
      if (!b) return null;
      if (!b.filas) { capa.faltanHojas.add(k); b = { ...b, filas: new Map() }; }
      c = { libroId, nombre, base: b, filas: new Map(), meta: null, nueva: false, borrada: false, ultima: null };
      capa.hojas.set(k, c);
    }
    return c.borrada ? null : c;
  }
  const meta = c => c.meta || c.base;
  function fila(c, n) { return c.filas.has(n) ? c.filas.get(n) : c.base ? c.base.filas.get(n) : undefined; }
  function ultimaFila(c) {
    if (c.ultima !== null) return c.ultima;
    let max = 0;
    const ver = (n, vals) => { if (n > max && vals && vals.some(v => !vacia(v))) max = n; };
    if (c.base) for (const [n, vals] of c.base.filas) if (!c.filas.has(n)) ver(n, vals);
    for (const [n, vals] of c.filas) ver(n, vals);
    return (c.ultima = max);
  }
  function ultimaColumna(c) {
    let max = 0;
    const ver = vals => { if (!vals) return; for (let i = vals.length - 1; i >= 0; i--) if (!vacia(vals[i])) { if (i + 1 > max) max = i + 1; break; } };
    if (c.base) for (const [n, vals] of c.base.filas) if (!c.filas.has(n)) ver(vals);
    for (const vals of c.filas.values()) ver(vals);
    return max;
  }
  function escribir(c, r, col, valores) {
    const texto = meta(c).colsTexto || [];
    for (let i = 0; i < valores.length; i++) {
      const n = r + i, actual = fila(c, n), nueva = actual ? actual.slice() : [];
      const vals = valores[i];
      for (let j = 0; j < vals.length; j++) {
        while (nueva.length < col - 1 + j) nueva.push('');
        const v = vals[j];
        nueva[col - 1 + j] = v === null || v === undefined ? '' : v instanceof Date ? new Date(v.getTime()) : interpretarComoSheets(v, texto.includes(col + j));
      }
      c.filas.set(n, nueva);
    }
    c.ultima = null;
    const m = meta(c), filasNec = r + valores.length - 1, colsNec = col - 1 + Math.max(0, ...valores.map(v => v.length));
    if (filasNec > m.maxFilas || colsNec > m.maxCols) c.meta = { ...m, maxFilas: Math.max(m.maxFilas, filasNec), maxCols: Math.max(m.maxCols, colsNec) };
  }

  function Rango(c, r, col, nr, nc) {
    if (r < 1 || col < 1 || nr < 1 || nc < 1) throw new Error('Las coordenadas del rango están fuera de los límites de la hoja.');
    const self = {
      getRow: () => r, getColumn: () => col, getNumRows: () => nr, getNumColumns: () => nc, getLastRow: () => r + nr - 1, getLastColumn: () => col + nc - 1,
      getA1Notation: () => colLetra(col) + r + (nr > 1 || nc > 1 ? ':' + colLetra(col + nc - 1) + (r + nr - 1) : ''),
      getSheet: () => c.hoja,
      getValues() {
        const out = [];
        for (let i = 0; i < nr; i++) { const f = fila(c, r + i); const row = []; for (let j = 0; j < nc; j++) row.push(f && f[col - 1 + j] !== undefined ? copiarValor(f[col - 1 + j]) : ''); out.push(row); }
        return out;
      },
      getDisplayValues() { return self.getValues().map(row => row.map(v => v instanceof Date ? formatDate(v, zona, 'yyyy-MM-dd') : String(v))); },
      getValue: () => self.getValues()[0][0],
      getDisplayValue: () => self.getDisplayValues()[0][0],
      setValues(vals) {
        if (!Array.isArray(vals) || vals.length !== nr || vals.some(v => !Array.isArray(v) || v.length !== nc)) throw new Error('El número de filas o columnas de los datos no coincide con el rango.');
        escribir(c, r, col, vals); return self;
      },
      setValue(v) { escribir(c, r, col, Array.from({ length: nr }, () => Array.from({ length: nc }, () => v))); return self; },
      clearContent() { escribir(c, r, col, Array.from({ length: nr }, () => Array(nc).fill(''))); return self; },
      clear() { return self.clearContent(); },
      getDataValidations: () => Array.from({ length: nr }, () => Array(nc).fill(null)),
      getFormulas: () => Array.from({ length: nr }, () => Array(nc).fill('')),
      getNotes: () => Array.from({ length: nr }, () => Array(nc).fill('')),
      createFilter: () => ({ remove() {} }),
      getFilter: () => null,
      protect: () => ({ setWarningOnly() { return this; }, setDescription() { return this; }, removeEditors() { return this; }, addEditor() { return this; } })
    };
    // Formato y presentación: no cambian datos.
    for (const n of ['setNumberFormat', 'setNumberFormats', 'setBackground', 'setBackgrounds', 'setFontWeight', 'setFontWeights', 'setFontColor', 'setFontColors', 'setWrap', 'setWraps', 'setNote', 'setNotes', 'setDataValidation', 'setDataValidations', 'setHorizontalAlignment', 'setVerticalAlignment', 'setFontSize', 'setFontFamily', 'setBorder', 'clearDataValidations', 'clearFormat', 'setFormula', 'setFormulas', 'activate', 'merge', 'breakApart'])
      self[n] = () => self;
    return self;
  }

  function Hoja(libroId, nombre) {
    const c = estadoHoja(libroId, nombre); if (!c) return null;
    if (c.hoja) return c.hoja;
    const self = {
      getName: () => c.nombre,
      getSheetName: () => c.nombre,
      getSheetId: () => Math.abs([...c.nombre].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)),
      getIndex: () => meta(c).posicion,
      getLastRow: () => ultimaFila(c),
      getLastColumn: () => ultimaColumna(c),
      getMaxRows: () => Math.max(meta(c).maxFilas, ultimaFila(c)),
      getMaxColumns: () => Math.max(meta(c).maxCols, ultimaColumna(c)),
      getFrozenRows: () => meta(c).congeladas,
      setFrozenRows(n) { c.meta = { ...meta(c), congeladas: n }; return self; },
      isSheetHidden: () => meta(c).oculta,
      hideSheet() { c.meta = { ...meta(c), oculta: true }; return self; },
      showSheet() { c.meta = { ...meta(c), oculta: false }; return self; },
      setName(n) { renombrar(c, n); return self; },
      getDataRange() { return Rango(c, 1, 1, Math.max(1, ultimaFila(c)), Math.max(1, ultimaColumna(c))); },
      getRange(a, b, nr, nc) {
        if (typeof a === 'string') { const [r1, c1, n1, n2] = a1(a); return Rango(c, r1, c1, n1, n2); }
        return Rango(c, a, b, nr === undefined ? 1 : nr, nc === undefined ? 1 : nc);
      },
      appendRow(vals) { escribir(c, ultimaFila(c) + 1, 1, [vals]); return self; },
      insertColumnsAfter(despues, n) { c.meta = { ...meta(c), maxCols: Math.max(meta(c).maxCols, ultimaColumna(c)) + n }; return self; },
      insertColumns(antes, n) { return self.insertColumnsAfter(antes - 1, n || 1); },
      insertRowsAfter(despues, n) { c.meta = { ...meta(c), maxFilas: Math.max(meta(c).maxFilas, ultimaFila(c)) + n }; return self; },
      deleteRows(desde, n) {
        const ult = ultimaFila(c), todas = [];
        for (let r = 1; r <= ult; r++) todas.push(fila(c, r) || []);
        todas.splice(desde - 1, n);
        for (let r = 1; r <= ult; r++) c.filas.set(r, r <= todas.length ? todas[r - 1].slice() : []);
        c.ultima = null; return self;
      },
      deleteRow(r) { return self.deleteRows(r, 1); },
      clearContents() { const ult = ultimaFila(c); for (let r = 1; r <= ult; r++) c.filas.set(r, []); c.ultima = null; return self; },
      clear() { return self.clearContents(); },
      getParent: () => Libro(libroId),
      protect: () => ({ setWarningOnly() { return this; }, setDescription() { return this; } }),
      autoResizeColumns() { return self; }, setColumnWidth() { return self; }, setColumnWidths() { return self; }, setTabColor() { return self; }, activate() { return self; }, getFilter: () => null
    };
    c.hoja = self;
    return self;
  }
  function renombrar(c, nuevo) {
    const libro = base.libros.get(c.libroId);
    capa.hojas.delete(clave(c.libroId, c.nombre));
    c.renombradaDe = c.renombradaDe || c.nombre;
    c.nombre = nuevo;
    capa.hojas.set(clave(c.libroId, nuevo), c);
    if (libro && libro.hojas.has(nuevo) && libro.hojas.get(nuevo) !== c.base) throw new Error('Ya existe una hoja con el nombre ' + nuevo + '.');
  }
  function hojasDe(libroId) {
    const libro = base.libros.get(libroId); const nombres = new Set();
    if (libro) for (const n of libro.hojas.keys()) nombres.add(n);
    for (const c of capa.hojas.values()) if (c.libroId === libroId) { if (c.renombradaDe) nombres.delete(c.renombradaDe); if (c.borrada) nombres.delete(c.nombre); else nombres.add(c.nombre); }
    return [...nombres].map(n => estadoHoja(libroId, n)).filter(Boolean).sort((a, b) => meta(a).posicion - meta(b).posicion);
  }
  function Libro(id) {
    if (!base.libros.has(id)) throw new Error('No se encontró la hoja de cálculo con el ID ' + id + '.');
    const libro = base.libros.get(id);
    return {
      getId: () => id, getName: () => libro.nombre, getUrl: () => 'https://docs.google.com/spreadsheets/d/' + id + '/edit',
      getSheetByName: n => Hoja(id, n),
      getSheets: () => hojasDe(id).map(c => Hoja(id, c.nombre)),
      insertSheet(nombre, pos) {
        if (estadoHoja(id, nombre)) throw new Error('Ya existe una hoja con el nombre "' + nombre + '".');
        const posicion = pos !== undefined ? pos : hojasDe(id).length;
        const k = clave(id, nombre);
        capa.hojas.set(k, { libroId: id, nombre, base: null, filas: new Map(), meta: { nombre, posicion, maxFilas: 1000, maxCols: 26, oculta: false, congeladas: 0, rev: 0, colsTexto: [] }, nueva: true, borrada: false, ultima: null });
        return Hoja(id, nombre);
      },
      deleteSheet(h) { const c = estadoHoja(id, h.getName()); if (c) c.borrada = true; },
      getSpreadsheetTimeZone: () => 'America/Los_Angeles',
      toast() {}, setActiveSheet: h => h
    };
  }

  // ---------- Servicios ----------
  const props = {
    getProperty: k => capa.propsBorradas.has(k) ? null : capa.props.has(k) ? capa.props.get(k) : (propiedades.has(k) ? propiedades.get(k) : null),
    setProperty(k, v) { capa.props.set(k, String(v)); capa.propsBorradas.delete(k); return props; },
    setProperties(o, borrarOtras) { if (borrarOtras) for (const k of propiedades.keys()) if (!(k in o)) capa.propsBorradas.add(k); for (const [k, v] of Object.entries(o)) props.setProperty(k, v); return props; },
    deleteProperty(k) { capa.props.delete(k); capa.propsBorradas.add(k); return props; },
    getProperties() { const o = {}; for (const [k, v] of propiedades) if (!capa.propsBorradas.has(k)) o[k] = v; for (const [k, v] of capa.props) o[k] = v; return o; },
    getKeys() { return Object.keys(props.getProperties()); },
    deleteAllProperties() { for (const k of Object.keys(props.getProperties())) props.deleteProperty(k); return props; }
  };

  function Respuesta(r) {
    return {
      getResponseCode: () => r.status, getContentText: () => r.text, getHeaders: () => r.headers || {}, getAllHeaders: () => r.headers || {},
      getBlob: () => ({ getDataAsString: () => r.text, getBytes: () => firmados(utf8(r.text)) }), getContent: () => firmados(utf8(r.text))
    };
  }
  function pedido(url, p = {}) {
    const headers = { ...(p.headers || {}) };
    if (p.contentType) headers['Content-Type'] = p.contentType;
    let body = p.payload;
    if (body && typeof body === 'object' && !(body instanceof Uint8Array)) {
      if (!p.contentType) { body = new URLSearchParams(Object.entries(body).map(([k, v]) => [k, String(v)])).toString(); headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
      else body = JSON.stringify(body);
    }
    const metodo = String(p.method || (body !== undefined ? 'post' : 'get')).toUpperCase();
    const llave = JSON.stringify([metodo, url, headers, body === undefined ? null : String(body)]);
    return { llave, url, method: metodo, headers, body: body === undefined ? undefined : String(body), mute: !!p.muteHttpExceptions, follow: p.followRedirects !== false };
  }
  function resolver(q) {
    const r = respuestas.get(q.llave);
    if (!r.error && !q.mute && r.status >= 400) throw new Error('Request failed for ' + q.url + ' returned code ' + r.status + '. Truncated server response: ' + r.text.slice(0, 200));
    if (r.error) throw new Error(r.error);
    return Respuesta(r);
  }
  const UrlFetchApp = {
    fetch(url, p) { const q = pedido(url, p); if (!respuestas.has(q.llave)) { capa.faltan.push(q); throw new NecesitaFetch([q]); } return resolver(q); },
    fetchAll(lista) {
      const qs = lista.map(x => typeof x === 'string' ? pedido(x, {}) : pedido(x.url, x));
      const faltan = qs.filter(q => !respuestas.has(q.llave));
      if (faltan.length) { capa.faltan.push(...faltan); throw new NecesitaFetch(faltan); }
      return qs.map(resolver);
    }
  };

  const Utilities = {
    // Memoria por solicitud: sobrevive a las repeticiones de ejecutar() (cada consulta externa repite la acción completa).
    // Solo guarda si la vuelta no tiene hojas ni respuestas pendientes, para no recordar un resultado armado con datos incompletos.
    ocMemo: { get: k => { const v = respuestas.get('\u0000memo:' + k); return v === undefined ? null : v; }, put: (k, v) => { if (!capa.faltanHojas.size && !capa.faltan.length) respuestas.set('\u0000memo:' + k, v); } },
    formatDate: (d, tz, p) => formatDate(d, tz, p),
    getUuid() { if (uuidPos >= uuids.length) uuids.push(crypto.randomUUID()); return uuids[uuidPos++]; },
    sleep() {},
    DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' },
    computeDigest(alg, valor) { if (alg !== 'SHA_256') throw new Error('Algoritmo no soportado: ' + alg); return firmados(sha256(aBytes(valor))); },
    base64Encode: v => b64(aBytes(v), false), base64EncodeWebSafe: v => b64(aBytes(v), true),
    base64Decode: s => desb64(s), base64DecodeWebSafe: s => desb64(s),
    newBlob(datos, tipo, nombre) {
      const bytes = aBytes(datos);
      return { getDataAsString: () => new TextDecoder().decode(bytes), getBytes: () => firmados(bytes), getContentType: () => tipo || 'application/octet-stream', getName: () => nombre || null, setName() { return this; } };
    },
    jsonStringify: JSON.stringify, jsonParse: JSON.parse,
    parseCsv(texto, sep = ',') {
      const filas = []; let f = [], v = '', q = false;
      for (let i = 0; i < texto.length; i++) { const ch = texto[i]; if (q) { if (ch === '"' && texto[i + 1] === '"') { v += '"'; i++; } else if (ch === '"') q = false; else v += ch; } else if (ch === '"') q = true; else if (ch === sep) { f.push(v); v = ''; } else if (ch === '\n') { f.push(v); filas.push(f); f = []; v = ''; } else if (ch !== '\r') v += ch; }
      if (v || f.length) { f.push(v); filas.push(f); } return filas;
    }
  };

  const salida = (contenido, tipo) => { const o = { contenido, tipo, getContent: () => contenido, setMimeType(t) { o.tipo = t; return o; }, setTitle() { return o; }, setXFrameOptionsMode() { return o; }, addMetaTag() { return o; } }; return o; };
  const LockService = {
    // El bloqueo real es una transacción con pg_advisory_xact_lock que toma el runner.
    getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {}, hasLock: () => true }),
    getDocumentLock: () => LockService.getScriptLock(), getUserLock: () => LockService.getScriptLock()
  };
  const disparadores = [];
  const ScriptApp = {
    // Los horarios los maneja pg_cron en Supabase; aquí no se crean disparadores.
    getProjectTriggers: () => disparadores.slice(),
    deleteTrigger() {},
    newTrigger(fn) { const t = { getHandlerFunction: () => fn, getUniqueId: () => fn }; const b = { timeBased: () => b, everyHours: () => b, everyMinutes: () => b, everyDays: () => b, everyWeeks: () => b, atHour: () => b, nearMinute: () => b, onWeekDay: () => b, after: () => b, at: () => b, inTimezone: () => b, create: () => { disparadores.push(t); return t; } }; return b; },
    getService: () => ({ getUrl: () => url }),
    AuthMode: { FULL: 'FULL' }, AuthorizationStatus: { REQUIRED: 'REQUIRED', NOT_REQUIRED: 'NOT_REQUIRED' },
    getAuthorizationInfo: () => ({ getAuthorizationStatus: () => 'NOT_REQUIRED', getAuthorizationUrl: () => null }),
    WeekDay: { MONDAY: 'MONDAY', TUESDAY: 'TUESDAY', WEDNESDAY: 'WEDNESDAY', THURSDAY: 'THURSDAY', FRIDAY: 'FRIDAY', SATURDAY: 'SATURDAY', SUNDAY: 'SUNDAY' }
  };
  const MailApp = {
    // Los correos quedan en cola (app.correos_salida) y los envía Apps Script con la cuenta de Oportunicars.
    sendEmail(a, b, c, d) { const m = typeof a === 'object' ? a : { to: a, subject: b, body: c, ...(d || {}) }; capa.correos.push(m); },
    getRemainingDailyQuota: () => 100
  };
  const G = {
    SpreadsheetApp: { openById: Libro, flush() {}, getActiveSpreadsheet: () => null, newDataValidation: () => { const b = new Proxy({}, { get: (t, k) => k === 'build' ? () => ({}) : () => b }); return b; } },
    PropertiesService: { getScriptProperties: () => props, getUserProperties: () => props, getDocumentProperties: () => props },
    LockService, UrlFetchApp, Utilities, ScriptApp, MailApp, GmailApp: MailApp,
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() {}, getAll: () => ({}), putAll() {} }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => correo }), getActiveUser: () => ({ getEmail: () => correo }), getScriptTimeZone: () => zona },
    ContentService: { createTextOutput: t => salida(t, 'text'), MimeType: { JSON: 'application/json', TEXT: 'text/plain' } },
    HtmlService: { createHtmlOutput: h => salida(h, 'html'), XFrameOptionsMode: { ALLOWALL: 'ALLOWALL', DEFAULT: 'DEFAULT' } },
    DriveApp: { getFileById() { throw new Error('Drive no está disponible en Supabase.'); } },
    Logger: { log: (...a) => { capa.log.push(a.map(String).join(' ')); } },
    console: { log: (...a) => capa.log.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')), warn: (...a) => capa.log.push(a.join(' ')), error: (...a) => capa.log.push(a.join(' ')), info: (...a) => capa.log.push(a.join(' ')) },
    Date: ahora ? relojFijo(ahora) : Date
  };
  return { G, capa };
}

// new Date() / Date.now() fijos dentro de una ejecución (las repeticiones dan los mismos sellos).
function relojFijo(ms) {
  const D = Date;
  function F(...a) { if (!new.target) return new D(ms).toString(); return a.length ? new D(...a) : new D(ms); }
  F.prototype = D.prototype; F.now = () => ms; F.UTC = D.UTC; F.parse = D.parse;
  return F;
}

// Cambios listos para guardar en Postgres.
export function cambios(capa) {
  const hojas = [];
  for (const c of capa.hojas.values()) {
    const m = c.meta || c.base;
    const filas = [];
    for (const [n, vals] of c.filas) {
      let fin = vals.length; while (fin > 0 && vacia(vals[fin - 1])) fin--;
      filas.push({ fila: n, valores: fin ? vals.slice(0, fin).map(codificar) : null });
    }
    if (!filas.length && !c.meta && !c.nueva && !c.borrada && !c.renombradaDe) continue;
    hojas.push({ libro_id: c.libroId, nombre: c.nombre, antes: c.renombradaDe || null, nueva: c.nueva, borrada: c.borrada, meta: { posicion: m.posicion, max_filas: m.maxFilas, max_cols: m.maxCols, oculta: m.oculta, congeladas: m.congeladas }, filas });
  }
  const props = [...capa.props].map(([clave, valor]) => ({ clave, valor }));
  return { hojas, props, borrar: [...capa.propsBorradas].filter(k => !capa.props.has(k)), correos: capa.correos };
}

// Aplica los cambios confirmados al estado base en memoria (para la siguiente petición en caliente).
export function aplicarABase(base, capa) {
  for (const c of capa.hojas.values()) {
    const libro = base.libros.get(c.libroId); if (!libro) continue;
    if (c.borrada) { libro.hojas.delete(c.renombradaDe || c.nombre); continue; }
    let h = libro.hojas.get(c.renombradaDe || c.nombre) || null;
    if (h && !h.filas) continue; // no está en memoria: se leerá desde Postgres cuando se use
    if (!h) { h = { nombre: c.nombre, filas: new Map(), ...c.meta }; }
    if (c.renombradaDe) { libro.hojas.delete(c.renombradaDe); h.nombre = c.nombre; }
    if (c.meta) Object.assign(h, { posicion: c.meta.posicion, maxFilas: c.meta.maxFilas, maxCols: c.meta.maxCols, oculta: c.meta.oculta, congeladas: c.meta.congeladas });
    for (const [n, vals] of c.filas) { if (vals.some(v => !vacia(v))) h.filas.set(n, vals); else h.filas.delete(n); }
    libro.hojas.set(c.nombre, h);
  }
}
