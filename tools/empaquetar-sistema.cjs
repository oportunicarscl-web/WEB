// Genera supabase/functions/sistema/backend.js a partir del código desplegado en Apps Script
// (backend/desplegado: Código.gs, movi.gs, Carga.gs, en el mismo orden que el proyecto).
// El código queda idéntico; solo se envuelve en una función que recibe los servicios simulados.
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
// rentabilidad.js e informes-core.js (raíz del repo) dan el informe semanal 2.0 del correo; se cargan al final.
const orden = ['Codigo.gs', 'movi.gs', '../CorreoSistema.gs', 'Carga.gs', '../../rentabilidad.js', '../../informes-core.js'];
const servicios = ['SpreadsheetApp', 'PropertiesService', 'LockService', 'UrlFetchApp', 'Utilities', 'ScriptApp', 'MailApp', 'GmailApp', 'CacheService', 'Session', 'ContentService', 'HtmlService', 'DriveApp', 'Logger', 'console', 'Date'];
let codigo = '', nombres = new Set();
for (const f of orden) {
  const t = fs.readFileSync(path.join(raiz, 'backend/desplegado', f), 'utf8');
  codigo += `\n// ===== ${f} =====\n` + t + '\n';
  // En Apps Script los var son globales; aquí quedan dentro de la función, así que el motor del correo se publica a mano.
  if (f.endsWith('CorreoSistema.gs')) codigo += 'globalThis.OCMailSystemCore = OCMailSystemCore;\n';
  for (const m of t.matchAll(/^function\s+([A-Za-z_$][\w$]*)\s*\(/gm)) nombres.add(m[1]);
}
const salida = `// GENERADO por tools/empaquetar-sistema.cjs — no editar a mano.
// Código desplegado en Apps Script (${orden.join(', ')}), sin cambios.
/* eslint-disable */
export function crearBackend(G) {
  const { ${servicios.join(', ')} } = G;
${codigo}
  return { doPost: typeof doPost === 'function' ? doPost : null, doGet: typeof doGet === 'function' ? doGet : null, funciones: { ${[...nombres].map(n => `${n}: typeof ${n} === 'function' ? ${n} : undefined`).join(', ')} } };
}
export const FUNCIONES = ${JSON.stringify([...nombres])};
`;
fs.mkdirSync(path.join(raiz, 'supabase/functions/sistema'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'supabase/functions/sistema/backend.js'), salida);
console.log('backend.js:', salida.length, 'caracteres,', nombres.size, 'funciones');
