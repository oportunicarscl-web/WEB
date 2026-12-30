// GENERADO por tools/empaquetar-sistema.cjs — no editar a mano.
// Código desplegado en Apps Script (Codigo.gs, movi.gs, ../CorreoSistema.gs, Carga.gs, ../../rentabilidad.js, ../../informes-core.js), sin cambios.
/* eslint-disable */
export function crearBackend(G) {
  const { SpreadsheetApp, PropertiesService, LockService, UrlFetchApp, Utilities, ScriptApp, MailApp, GmailApp, CacheService, Session, ContentService, HtmlService, DriveApp, Logger, console, Date } = G;

// ===== Codigo.gs =====
/** Oportunicars v1.0.0. Copiar junto a Esquema.gs a un proyecto NUEVO de Apps Script.
 * Solo crea archivos nuevos. No acepta IDs externos ni altera archivos preexistentes.
 * Ejecutar inicializarDemo() hasta COMPLETO. Producción se crea vacía y separada.
 */
function inicializarDemo() { return inicializarOC_('DEMO'); }
function inicializarProduccionVacia() { return inicializarOC_('PRODUCCION'); }
function estadoInicializacion() {
  const p=PropertiesService.getScriptProperties().getProperties();
  console.log(JSON.stringify(Object.fromEntries(Object.entries(p).filter(([k])=>k.startsWith('OC_'))),null,2));
}
function inicializarOC_(ambiente) {
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try {
    const props=PropertiesService.getScriptProperties(), prefix='OC_V1_'+ambiente+'_', start=Date.now();
    let run=props.getProperty(prefix+'RUN');if(!run){run=Utilities.getUuid();props.setProperty(prefix+'RUN',run);}
    for(const book of OC_SCHEMA.books){
      let id=props.getProperty(prefix+book);
      if(!id){const ss=SpreadsheetApp.create(book+'_'+ambiente+'_'+run.slice(0,8));id=ss.getId();props.setProperty(prefix+book,id);ss.addDeveloperMetadata('OC_RUN',run);ss.addDeveloperMetadata('OC_AMBIENTE',ambiente);ss.setSpreadsheetLocale('es_CL');ss.setSpreadsheetTimeZone('America/Santiago');ss.getSheets()[0].setName('LEEME');
        ss.getSheetByName('LEEME').getRange(1,1,8,2).setValues([
          ['OPORTUNICARS',ambiente],['Versión','1.0.0'],['Ejecución',run],['Estado','INICIALIZANDO'],['Datos','DEMO: borradores ficticios. PRODUCCION: tablas vacías.'],['Uso','Solo propietario / backend. No compartir con edición operativa.'],['Analítica','Estructuras de vistas, sin motor de cálculo instalado.'],['Validación','Ejecutar validarDemo() o validarProduccion().']]);
      }
      const ss=abrirPropio_(id,run,ambiente);
      for(const t of OC_SCHEMA.tables.filter(t=>t.book===book)){
        if(Date.now()-start>220000){console.log('PAUSA SEGURA: volver a ejecutar inicializar'+(ambiente==='DEMO'?'Demo':'ProduccionVacia')+'()');return;}
        const key=prefix+t.name+'_LISTO';if(props.getProperty(key)==='SI')continue;
        if(ss.getSheetByName(t.name))throw new Error('Hoja inesperada sin checkpoint: '+t.name+'. No se sobrescribe. Inspeccionar el archivo.');
        const pending='PEND_'+t.name;
        if(ss.getSheetByName(pending))throw new Error('Creación interrumpida en '+pending+'. Inspeccionar y eliminar SOLO esa hoja temporal si no contiene información que conservar. Reejecutar.');
        const sh=ss.insertSheet(pending);const n=t.fields.length;
        if(sh.getMaxColumns()<n)sh.insertColumnsAfter(sh.getMaxColumns(),n-sh.getMaxColumns());
        if(sh.getMaxRows()<1001)sh.insertRowsAfter(sh.getMaxRows(),1001-sh.getMaxRows());
        sh.getRange(1,1,1,n).setValues([t.fields.map(f=>f.name)]);
        if(ambiente==='DEMO')sh.getRange(2,1,1,n).setValues([t.fields.map(f=>valorCelda_(OC_SCHEMA.demos[t.name][f.name],f))]);
        sh.getRange(1,1,1,n).setNotes([t.fields.map(f=>descripcionCampo_(t,f))]);
        sh.setFrozenRows(1);sh.setFrozenColumns(1);sh.setHiddenGridlines(true);sh.setColumnWidths(1,n,190);sh.setRowHeight(1,54);sh.setRowHeight(2,46);
        sh.getRange(1,1,2,n).setWrap(true).setFontFamily('Arial').setFontSize(10);
        sh.getRange(1,1,1,n).setBackground('#173E50').setFontColor('#FFFFFF').setFontWeight('bold');
        if(ambiente==='DEMO')sh.getRange(2,1,1,n).setBackground('#FFF3D6');
        sh.getRange(1,1,1001,n).createFilter();
        t.fields.forEach((f,i)=>aplicarTipo_(sh.getRange(2,i+1,1000,1),f));
        proteger_(sh,'OC: datos operativos y columnas técnicas. Edición solo propietario/backend.');
        sh.setName(t.name);props.setProperty(key,'SI');
      }
      if(!props.getProperty(prefix+book+'_DOCS')){
        documentar_(ss,book);props.setProperty(prefix+book+'_DOCS','SI');
      }
    }
    // Los catálogos y referencias se completan en una fase aparte con checkpoint por libro.
    for(const book of OC_SCHEMA.books){
      if(Date.now()-start>220000){console.log('PAUSA SEGURA: reejecutar el inicializador para finalizar referencias.');return;}
      if(props.getProperty(prefix+book+'_REGLAS')==='SI')continue;
      const ss=abrirPropio_(props.getProperty(prefix+book),run,ambiente);
      actualizarReferenciasLibro_(ss,ambiente);
      reglasLibro_(ss,book,ambiente);
      ss.getSheetByName('LEEME').getRange('B4').setValue('ESTRUCTURA COMPLETA — validar antes de operar');
      proteger_(ss.getSheetByName('LEEME'),'OC: documentación');
      props.setProperty(prefix+book+'_REGLAS','SI');
    }
    props.setProperty(prefix+'COMPLETO','SI');
    console.log('COMPLETO. Archivos creados por esta ejecución:');
    OC_SCHEMA.books.forEach(b=>console.log(b+': https://docs.google.com/spreadsheets/d/'+props.getProperty(prefix+b)+'/edit'));
  } finally {lock.releaseLock();}
}
function abrirPropio_(id,run,ambiente){
  if(!id)throw new Error('Inicialización incompleta');const ss=SpreadsheetApp.openById(id);
  const md=ss.getDeveloperMetadata();
  if(!md.some(m=>m.getKey()==='OC_RUN'&&m.getValue()===run)||!md.some(m=>m.getKey()==='OC_AMBIENTE'&&m.getValue()===ambiente))throw new Error('Archivo ajeno a esta ejecución: acceso de escritura rechazado');return ss;
}
function valorCelda_(v,f){if(v===null||v===undefined)return '';return ['date','datetime'].includes(f.type)?new Date(v.length===10?v+'T12:00:00-03:00':v):v;}
function letraOC_(n){let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function descripcionCampo_(t,f){return [t.grain,'Tipo: '+f.type,'Obligatorio: '+(f.required?'SI':'NO'),f.pk?'Clave primaria única e inmutable':'',f.ref?'Referencia: '+f.ref:'',f.catalog?'Catálogo: '+f.catalog:''].filter(Boolean).join('\n');}
function aplicarTipo_(r,f){
  const formats={date:'dd/mm/yyyy',datetime:'dd/mm/yyyy hh:mm',money:'#,##0',signed:'#,##0',integer:'0',year:'0',percent:'0.0%',number:'0.00'};
  r.setNumberFormat(formats[f.type]||'@');
}
function proteger_(sh,description){
  let p=sh.getProtections(SpreadsheetApp.ProtectionType.SHEET)[0]||sh.protect();p.setDescription(description).setWarningOnly(false);
  p.addEditor(Session.getEffectiveUser());const own=Session.getEffectiveUser().getEmail();
  const others=p.getEditors().filter(u=>u.getEmail()!==own);if(others.length)p.removeEditors(others);if(p.canDomainEdit())p.setDomainEdit(false);
}
function documentar_(ss,book){
  const rows=[['tabla','campo','tipo','obligatorio','clave','referencia','catalogo','granularidad']];
  OC_SCHEMA.tables.filter(t=>t.book===book).forEach(t=>t.fields.forEach(f=>rows.push([t.name,f.name,f.type,f.required?'SI':'NO',f.pk?'PK':f.ref?'FK':'',f.ref||'',f.catalog||'',t.grain])));
  const ds=ss.getSheetByName('DICCIONARIO')||ss.insertSheet('DICCIONARIO');ds.getRange(1,1,rows.length,8).setValues(rows);ds.setFrozenRows(1);ds.setColumnWidths(1,8,200);ds.getRange(1,1,rows.length,8).setWrap(true);proteger_(ds,'OC: diccionario');
  const entries=Object.entries(OC_SCHEMA.catalogs),cs=ss.getSheetByName('CATALOGOS')||ss.insertSheet('CATALOGOS');
  if(cs.getMaxColumns()<entries.length)cs.insertColumnsAfter(cs.getMaxColumns(),entries.length-cs.getMaxColumns());
  entries.forEach(([k,values],i)=>cs.getRange(1,i+1,values.length+1,1).setValues([[k],...values.map(v=>[v])]));cs.setFrozenRows(1);cs.setColumnWidths(1,entries.length,190);proteger_(cs,'OC: catálogos de valores permitidos');
}
function leerOC_(ambiente){
  const p=PropertiesService.getScriptProperties(),prefix='OC_V1_'+ambiente+'_',run=p.getProperty(prefix+'RUN'),data={};
  for(const book of OC_SCHEMA.books){const ss=abrirPropio_(p.getProperty(prefix+book),run,ambiente);
    for(const t of OC_SCHEMA.tables.filter(t=>t.book===book)){const sh=ss.getSheetByName(t.name);if(!sh)throw new Error('Falta '+t.name);const matrix=sh.getDataRange().getValues();
      if(JSON.stringify(matrix[0])!==JSON.stringify(t.fields.map(f=>f.name)))throw new Error('Encabezados incompatibles: '+t.name);
      data[t.name]=matrix.slice(1).filter(r=>r.some(v=>v!==''&&v!==null)).map(r=>Object.fromEntries(t.fields.map((f,i)=>[f.name,r[i]])));
    }
  }return data;
}
function actualizarReferenciasLibro_(ss,ambiente){
  const data=leerOC_(ambiente),s=ss.getSheetByName('_REFERENCIAS')||ss.insertSheet('_REFERENCIAS');
  if(s.getMaxColumns()<OC_SCHEMA.tables.length)s.insertColumnsAfter(s.getMaxColumns(),OC_SCHEMA.tables.length-s.getMaxColumns());
  const max=Math.max(1001,...Object.values(data).map(r=>r.length+1));if(s.getMaxRows()<max)s.insertRowsAfter(s.getMaxRows(),max-s.getMaxRows());s.clearContents();
  OC_SCHEMA.tables.forEach((t,i)=>s.getRange(1,i+1,data[t.name].length+1,1).setValues([[t.name],...data[t.name].map(r=>[r[t.pk]])]));proteger_(s,'OC: copia de claves; no editar');s.hideSheet();
}
function reglasLibro_(ss,book,ambiente){
  const cat=ss.getSheetByName('CATALOGOS'),ref=ss.getSheetByName('_REFERENCIAS'),entries=Object.keys(OC_SCHEMA.catalogs);
  for(const t of OC_SCHEMA.tables.filter(t=>t.book===book)){const sh=ss.getSheetByName(t.name);t.fields.forEach((f,i)=>{
    const r=sh.getRange(2,i+1,1000,1),c=letraOC_(i)+'2',b=SpreadsheetApp.newDataValidation().setAllowInvalid(false).setHelpText(descripcionCampo_(t,f));
    if(f.calculated)r.setFormulas(Array.from({length:1000},(_,n)=>[formulaOC_(t,f,n+2)]));
    if(f.name==='ambiente')b.requireValueInList([ambiente],true);
    else if(f.catalog)b.requireValueInRange(cat.getRange(2,entries.indexOf(f.catalog)+1,OC_SCHEMA.catalogs[f.catalog].length,1),true);
    else if(f.ref)b.requireValueInRange(ref.getRange(2,OC_SCHEMA.tables.findIndex(t=>t.name===f.ref)+1,ref.getMaxRows()-1,1),true);
    else {
      let rule='ISTEXT('+c+')';
      if(f.pk)rule='AND(ISTEXT('+c+'),LEN('+c+')>0,COUNTIF($A$2:$A$1001,'+c+')=1)';
      else if(['money','integer','year','percent','number','signed','date','datetime'].includes(f.type)){
        const parts=['ISNUMBER('+c+')'];if(['money','integer'].includes(f.type))parts.push(c+'>=0');if(['integer','year'].includes(f.type))parts.push('MOD('+c+',1)=0');if(f.type==='year')parts.push(c+'>=1900',c+'<=2100');if(f.type==='percent')parts.push(c+'>=0',c+'<=1');if(['date','datetime'].includes(f.type))parts.push(c+'>=DATE(1900,1,1)',c+'<DATE(2200,1,1)');rule='AND('+parts.join(',')+')';
      }else if(f.type==='email')rule='ISEMAIL('+c+')';else if(f.type==='url')rule='REGEXMATCH('+c+',"^https://")';
      b.requireFormulaSatisfied('=OR(AND(COUNTA($A2:$'+letraOC_(t.fields.length-1)+'2)=0,'+c+'=""),'+(!f.required?c+'="",':'')+rule+')');
    }r.setDataValidation(b.build());
  });}
}
function refrescarReferenciasDemo(){refrescarOC_('DEMO');}
function refrescarReferenciasProduccion(){refrescarOC_('PRODUCCION');}
function refrescarOC_(ambiente){const lock=LockService.getScriptLock();lock.waitLock(30000);try{const p=PropertiesService.getScriptProperties(),prefix='OC_V1_'+ambiente+'_';for(const book of OC_SCHEMA.books){const ss=abrirPropio_(p.getProperty(prefix+book),p.getProperty(prefix+'RUN'),ambiente);actualizarReferenciasLibro_(ss,ambiente);reglasLibro_(ss,book,ambiente)}}finally{lock.releaseLock()}}
function validarDemo(){const errors=validarDatosOC_(leerOC_('DEMO'),'DEMO',true);console.log(JSON.stringify(errors,null,2));return errors;}
function validarProduccion(){const errors=validarDatosOC_(leerOC_('PRODUCCION'),'PRODUCCION',false);console.log(JSON.stringify(errors,null,2));return errors;}

/** Validación pura: utilizada también por las pruebas locales. No modifica datos. */
function validarDatosOC_(data,ambiente,exactamenteUnDemo){
  const errors=[],empty=v=>v===null||v===undefined||v==='',report=(t,r,c,m)=>errors.push({tabla:t,registro:r,campo:c,error:m});
  const indexes=Object.fromEntries(OC_SCHEMA.tables.map(t=>[t.name,new Set((data[t.name]||[]).map(r=>r[t.pk]))]));
  for(const t of OC_SCHEMA.tables){const rows=data[t.name]||[],seen=new Set();
    if(exactamenteUnDemo&&rows.length!==1)report(t.name,'','', 'Se esperaba exactamente un registro DEMO');
    if(rows.length>1000)report(t.name,'','','Capacidad configurada excedida: ampliar rangos antes de operar');
    for(const r of rows){const id=r[t.pk];if(seen.has(id))report(t.name,id,t.pk,'ID duplicado');seen.add(id);
      if(r.ambiente!==ambiente)report(t.name,id,'ambiente','Mezcla de ambientes');
      if(ambiente==='PRODUCCION'&&(String(id).startsWith('DEMO-')||r.origen==='DEMO'))report(t.name,id,t.pk,'DEMO prohibido en producción');
      for(const f of t.fields){const v=r[f.name];if(empty(v)){if(f.required)report(t.name,id,f.name,'Obligatorio');continue;}
        if(f.ref&&!indexes[f.ref].has(v))report(t.name,id,f.name,'Referencia inexistente');
        if(f.catalog&&!OC_SCHEMA.catalogs[f.catalog].includes(v))report(t.name,id,f.name,'Categoría inválida');
        if(['money','integer','year','percent','number','signed'].includes(f.type)&&!(typeof v==='number'&&Number.isFinite(v)))report(t.name,id,f.name,'Se requiere número finito');
        if(['money','integer'].includes(f.type)&&v<0)report(t.name,id,f.name,'Negativo no permitido');
        if(['integer','year'].includes(f.type)&&!Number.isInteger(v))report(t.name,id,f.name,'Se requiere entero');
        if(f.type==='year'&&(v<1900||v>2100))report(t.name,id,f.name,'Año fuera de rango');
        if(f.type==='percent'&&(v<0||v>1))report(t.name,id,f.name,'Porcentaje fuera de 0..1');
        if(['date','datetime'].includes(f.type)&&!((v instanceof Date&&!isNaN(v))||(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(v)&&!isNaN(Date.parse(v)))))report(t.name,id,f.name,'Fecha inválida');
        if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))report(t.name,id,f.name,'Email inválido');
        if(f.type==='url'&&!/^https:\/\//.test(v))report(t.name,id,f.name,'URL HTTPS requerida');
        if(['text','id'].includes(f.type)&&typeof v!=='string')report(t.name,id,f.name,'Se requiere texto');
        if(f.type==='json'){try{JSON.parse(v)}catch(e){report(t.name,id,f.name,'JSON inválido')}}
      }
      // Reglas de negocio se exigen para registros activos. Los borradores DEMO no son operaciones cerradas.
      if(r.estado_registro!=='ACTIVO')continue;
      if(['COMPRAS','CONSIGNACIONES'].includes(t.name)){const ing=(data.INGRESOS_VEHICULOS||[]).find(x=>x.ingreso_id===r.ingreso_id);if(ing&&ing.modalidad!==(t.name==='COMPRAS'?'PROPIO':'CONSIGNADO'))report(t.name,id,'ingreso_id','Modalidad incompatible');}
      if(t.name==='TRANSFERENCIAS_INTERNAS'&&r.cuenta_origen_id===r.cuenta_destino_id)report(t.name,id,'cuenta_destino_id','Origen y destino deben diferir');
      if(t.name==='CONCILIACIONES'&&['cobro_id','pago_id','transferencia_id','socio_movimiento_id'].filter(k=>!empty(r[k])).length!==1)report(t.name,id,'referencia','Elegir exactamente una operación');
      if(t.name==='CUENTAS_VENCIDAS'&&['cobrar_id','pagar_id'].filter(k=>!empty(r[k])).length!==1)report(t.name,id,'referencia','Elegir cobrar o pagar');
      if(t.name==='CUENTAS_PAGAR'&&['persona_id','empresa_id'].filter(k=>!empty(r[k])).length!==1)report(t.name,id,'contraparte','Elegir persona o empresa');
      if(t.name==='ASIENTO_LINEAS'&&!((r.debe>0&&r.haber===0)||(r.haber>0&&r.debe===0)))report(t.name,id,'debe/haber','Una línea activa requiere un único importe positivo');
      if(t.name==='ASIENTOS'&&r.estado==='CONFIRMADO'){const ls=(data.ASIENTO_LINEAS||[]).filter(x=>x.asiento_id===id&&x.estado_registro==='ACTIVO');if(ls.length<2||Math.abs(ls.reduce((a,l)=>a+l.debe-l.haber,0))>0.000001)report(t.name,id,'lineas','Asiento no balanceado');}
      if(t.name==='VENTA_DETALLES'&&r.total_linea!==r.precio-r.descuento)report(t.name,id,'total_linea','Precio menos descuento no coincide');
      if(t.name==='DOCUMENTOS_FINANCIEROS'&&Math.abs(r.neto+r.impuesto-r.monto)>0.000001)report(t.name,id,'monto','Neto más impuesto no coincide');
    }
  }
  for(const [tab,pk,child,fk] of [['CUENTAS_COBRAR','cobrar_id','COBROS','cobrar_id'],['CUENTAS_PAGAR','pagar_id','PAGOS','pagar_id']])for(const r of (data[tab]||[]).filter(r=>r.estado_registro==='ACTIVO')){const applied=(data[child]||[]).filter(x=>x.estado_registro==='ACTIVO'&&x[fk]===r[pk]);if(applied.some(x=>x.moneda!==r.moneda))report(child,r[pk],'moneda','Moneda distinta de la obligación');if(applied.reduce((a,x)=>a+x.monto,0)>r.monto)report(tab,r[pk],'monto','Aplicaciones exceden obligación');}
  return errors;
}

function columnaOC_(n){let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function formulaOC_(t,f,row){
  const c=name=>columnaOC_(t.fields.findIndex(f=>f.name===name))+row;
  if(t.name==='VENTA_DETALLES')return '=IF(A'+row+'="","",'+c('precio')+'-'+c('descuento')+')';
  const cobrar=t.name==='CUENTAS_COBRAR',child=OC_SCHEMA.tables.find(t=>t.name===(cobrar?'COBROS':'PAGOS'));
  if(f.name==='saldo_calculado')return '=IF(A'+row+'="","",'+c('monto')+'-'+c(cobrar?'cobrado_calculado':'pagado_calculado')+')';
  const range=name=>"'"+child.name+"'!$"+columnaOC_(child.fields.findIndex(f=>f.name===name))+'$2:$'+columnaOC_(child.fields.findIndex(f=>f.name===name))+'$1001';
  return '=IF(A'+row+'="","",SUMIFS('+range('monto')+','+range(cobrar?'cobrar_id':'pagar_id')+',A'+row+','+range('estado_registro')+',"ACTIVO",'+range('ambiente')+','+c('ambiente')+'))';
}

const OC_SCHEMA = (() => {
const catalogs={
 ambiente:['DEMO','PRODUCCION'],estado_registro:['BORRADOR','ACTIVO','ANULADO'],origen:['DEMO','MANUAL','IMPORTACION','API','CALCULO'],calidad:['CONFIRMADO','ESTIMADO','PENDIENTE_VERIFICACION','DIFERENCIA'],moneda:['CLP','USD','UF'],modalidad:['PROPIO','CONSIGNADO'],estado_inventario:['PREPARACION','DISPONIBLE','RESERVADO','VENDIDO','RETIRADO'],rol:['ADMINISTRADOR','SOCIO','VENDEDOR','FINANZAS','OPERACIONES'],estado:['BORRADOR','PENDIENTE','CONFIRMADO','COMPLETADO','ANULADO'],si_no:['SI','NO'],tipo_cuenta:['BANCO','EFECTIVO','MERCADO_PAGO'],tipo_categoria:['INGRESO','COSTO','GASTO','FINANCIAMIENTO','TRANSFERENCIA'],categoria_gasto:['REPARACION','TRASLADO','LAVADO','REPUESTOS','INSPECCION','COMISION','ARRIENDO','REMUNERACIONES','PUBLICIDAD','SERVICIOS','SOFTWARE','SEGUROS','INTERESES','CONTABILIDAD','OTROS'],canal:['WEB','WHATSAPP','REFERIDO','LOCAL','REDES_SOCIALES','OTRO'],etapa:['NUEVO','CONTACTADO','VISITA','PRUEBA_MANEJO','NEGOCIACION','GANADO','PERDIDO'],tipo_documento:['FACTURA','BOLETA','CONTRATO','RECIBO','NOTA_CREDITO','OTRO'],direccion:['ENTRADA','SALIDA'],naturaleza:['EXIGIBLE','ANTICIPO','RESERVA'],tipo_socio:['APORTE_CAPITAL','PRESTAMO','REEMBOLSO','RETIRO','DISTRIBUCION','INTERES','REMUNERACION'],tipo_contable:['ACTIVO','PASIVO','PATRIMONIO','INGRESO','COSTO','GASTO'],periodo_estado:['ABIERTO','EN_REVISION','CERRADO'],resultado:['PENDIENTE','OK','ERROR','PARCIAL'],severidad:['INFO','ADVERTENCIA','ERROR'],accion:['LEER','CREAR','ACTUALIZAR','ANULAR','APROBAR','CERRAR'],frecuencia:['MANUAL','HORARIA','DIARIA','SEMANAL','MENSUAL'],estado_vista:['EJEMPLO_NO_CALCULADO','ACTUALIZADO','OBSOLETO','ERROR'],semáforo:['VERDE','AMARILLO','ROJO','SIN_EVALUAR'],tipo_respaldo:['CONTRATO','FACTURA','CARTOLA','FOTO','OTRO'],unidad:['CLP','UNIDADES','DIAS','PORCENTAJE'],escenario:['BASE','OPTIMISTA','PESIMISTA'],comision_tipo:['PORCENTAJE','FIJA'],prioridad:['BAJA','MEDIA','ALTA','CRITICA']
};
const books=['OC_01_MAESTROS','OC_02_OPERACIONES','OC_03_FINANZAS','OC_04_CONTABILIDAD','OC_05_CONTROL','OC_06_ANALITICA'];
const schema=[];
// DSL: name:type, ! required, ? optional (default optional). @TABLE = foreign key, #name = catalog.
function add(book,name,pk,grain,spec){let fields=[{name:pk,type:'id',required:true,pk:true}];for(const token of spec.split(/\s+/).filter(Boolean)){let [n,t='text']=token.split(':');const required=n.endsWith('!');n=n.replace(/[!?]$/,'');let f={name:n,type:t,required};if(t.startsWith('@')){f.type='id';f.ref=t.slice(1)}if(t.startsWith('#')){f.type='enum';f.catalog=t.slice(1)}fields.push(f)}
 const tech='ambiente!:#ambiente created_at!:datetime created_by!:@USUARIOS updated_at!:datetime updated_by!:@USUARIOS version!:integer estado_registro!:#estado_registro origen!:#origen calidad!:#calidad respaldo_url:url lote_importacion_id:@IMPORTACIONES';
 for(const token of tech.split(' ')){let[n,t]=token.split(':');let f={name:n.replace('!',''),type:t,required:n.endsWith('!')};if(t.startsWith('@')){f.type='id';f.ref=t.slice(1)}if(t.startsWith('#')){f.type='enum';f.catalog=t.slice(1)}fields.push(f)}
 schema.push({book:books[book-1],name,pk,grain,fields,derived:book===6});}
add(1,'VEHICULOS','vehiculo_id','Un vehículo físico; los reingresos se registran por separado','patente:text vin:text marca!:text modelo!:text version_vehiculo:text anio!:year kilometraje!:integer color:text');
add(1,'PERSONAS','persona_id','Una persona natural','rut:text nombres!:text apellidos!:text email:email telefono:text direccion:text es_cliente:#si_no es_propietario:#si_no es_socio:#si_no');
add(1,'EMPRESAS','empresa_id','Una entidad jurídica','rut:text razon_social!:text giro:text email:email telefono:text direccion:text contacto_id:@PERSONAS');
add(1,'CUENTAS_FINANCIERAS','cuenta_id','Una cuenta o caja','nombre!:text tipo!:#tipo_cuenta entidad:text numero_enmascarado:text moneda!:#moneda saldo_inicial!:money fecha_saldo_inicial!:date titular_persona_id:@PERSONAS titular_empresa_id:@EMPRESAS');
add(1,'CATEGORIAS','categoria_id','Una categoría de gestión','nombre!:#categoria_gasto tipo!:#tipo_categoria capitalizable!:#si_no cuenta_contable_id:@PLAN_CUENTAS descripcion:text');
add(1,'CENTROS_COSTO','centro_id','Un centro de costo','nombre!:text responsable_id:@USUARIOS descripcion:text');
add(1,'USUARIOS','auth_user_id','Una referencia de usuario externo, sin contraseñas','nombre!:text email!:email rol!:#rol habilitado!:#si_no');
add(1,'PARAMETROS','parametro_id','Un parámetro versionado','clave!:text valor!:text tipo_valor!:text descripcion!:text vigente_desde!:date');
add(2,'INGRESOS_VEHICULOS','ingreso_id','Un ciclo de ingreso al inventario','vehiculo_id!:@VEHICULOS propietario_id!:@PERSONAS modalidad!:#modalidad fecha_ingreso!:date kilometraje_ingreso!:integer estado_inventario!:#estado_inventario ubicacion:text fecha_salida:date motivo_salida:text');
add(2,'COMPRAS','compra_id','Una adquisición propia','ingreso_id!:@INGRESOS_VEHICULOS vendedor_id!:@PERSONAS fecha_operacion!:date fecha_devengo!:date moneda!:#moneda monto!:money documento_id:@DOCUMENTOS_FINANCIEROS estado!:#estado');
add(2,'CONSIGNACIONES','consignacion_id','Un contrato de consignación','ingreso_id!:@INGRESOS_VEHICULOS propietario_id!:@PERSONAS fecha_inicio!:date fecha_fin:date comision_tipo!:#comision_tipo comision_porcentaje:percent comision_fija:money precio_minimo!:money moneda!:#moneda gastos_a_cargo_propietario!:#si_no estado!:#estado');
add(2,'COSTOS_VEHICULOS','costo_id','Un costo devengado por ciclo','ingreso_id!:@INGRESOS_VEHICULOS empresa_id!:@EMPRESAS categoria_id!:@CATEGORIAS centro_id!:@CENTROS_COSTO fecha_operacion!:date fecha_devengo!:date moneda!:#moneda monto!:money capitalizable!:#si_no documento_id:@DOCUMENTOS_FINANCIEROS descripcion!:text');
add(2,'PRECIOS_HISTORICOS','precio_id','Un cambio de precio','ingreso_id!:@INGRESOS_VEHICULOS fecha_vigencia!:datetime moneda!:#moneda precio_anterior:money precio_nuevo!:money motivo!:text');
add(2,'PROSPECTOS','prospecto_id','Una oportunidad comercial','persona_id!:@PERSONAS ingreso_id:@INGRESOS_VEHICULOS canal!:#canal etapa!:#etapa fecha_contacto!:datetime fecha_visita:datetime fecha_prueba:datetime responsable_id!:@USUARIOS proxima_accion:text');
add(2,'RESERVAS','reserva_id','Una reserva; no equivale a un cobro','ingreso_id!:@INGRESOS_VEHICULOS persona_id!:@PERSONAS prospecto_id:@PROSPECTOS fecha_reserva!:date fecha_vencimiento!:date moneda!:#moneda monto!:money estado!:#estado');
add(2,'VENTAS','venta_id','Un encabezado de venta','comprador_id!:@PERSONAS fecha_operacion!:date fecha_devengo!:date moneda!:#moneda monto!:money descuento!:money reserva_id:@RESERVAS vendedor_id!:@USUARIOS documento_id:@DOCUMENTOS_FINANCIEROS estado!:#estado');
add(2,'VENTA_DETALLES','venta_detalle_id','Un vehículo dentro de una venta','venta_id!:@VENTAS ingreso_id!:@INGRESOS_VEHICULOS precio!:money descuento!:money total_linea!:money');
add(2,'ENTREGAS','entrega_id','Una entrega de vehículo vendido','venta_detalle_id!:@VENTA_DETALLES fecha_entrega:datetime receptor_id!:@PERSONAS kilometraje!:integer documentos_completos!:#si_no responsable_id!:@USUARIOS estado!:#estado');
add(2,'GARANTIAS','garantia_id','Un caso de postventa','venta_detalle_id!:@VENTA_DETALLES ingreso_id!:@INGRESOS_VEHICULOS fecha_reclamo!:date descripcion!:text compromiso:text fecha_compromiso:date costo_id:@COSTOS_VEHICULOS responsable_id!:@USUARIOS estado!:#estado');
add(2,'TAREAS','tarea_id','Una tarea operativa o de cumplimiento','titulo!:text area!:text ingreso_id:@INGRESOS_VEHICULOS responsable_id!:@USUARIOS fecha_vencimiento!:date prioridad!:#prioridad estado!:#estado evidencia_url:url');
add(3,'DOCUMENTOS_FINANCIEROS','documento_id','Un documento de devengo o respaldo financiero','tipo!:#tipo_documento folio!:text persona_id:@PERSONAS empresa_id:@EMPRESAS ingreso_id:@INGRESOS_VEHICULOS categoria_id:@CATEGORIAS centro_id:@CENTROS_COSTO fecha_operacion!:date fecha_devengo!:date fecha_vencimiento:date moneda!:#moneda neto!:money impuesto!:money monto!:money direccion!:#direccion descripcion!:text');
add(3,'CUENTAS_COBRAR','cobrar_id','Un derecho de cobro o anticipo distinguido por naturaleza','documento_id!:@DOCUMENTOS_FINANCIEROS persona_id!:@PERSONAS venta_id:@VENTAS reserva_id:@RESERVAS naturaleza!:#naturaleza fecha_operacion!:date fecha_devengo!:date fecha_vencimiento!:date moneda!:#moneda monto!:money probabilidad_cobro:percent fecha_cobro_estimada:date');
add(3,'CUENTAS_PAGAR','pagar_id','Una obligación con proveedor o consignante','documento_id!:@DOCUMENTOS_FINANCIEROS empresa_id:@EMPRESAS persona_id:@PERSONAS consignacion_id:@CONSIGNACIONES ingreso_id:@INGRESOS_VEHICULOS fecha_operacion!:date fecha_devengo!:date fecha_vencimiento!:date moneda!:#moneda monto!:money concepto!:text');
add(3,'COBROS','cobro_id','Un abono a un derecho de cobro','cobrar_id!:@CUENTAS_COBRAR cuenta_id!:@CUENTAS_FINANCIERAS fecha_operacion!:date moneda!:#moneda monto!:money referencia!:text');
add(3,'PAGOS','pago_id','Un abono a una obligación','pagar_id!:@CUENTAS_PAGAR cuenta_id!:@CUENTAS_FINANCIERAS fecha_operacion!:date moneda!:#moneda monto!:money referencia!:text');
add(3,'MOVIMIENTOS_BANCARIOS','movimiento_id','Una línea de cartola con clave de deduplicación','cuenta_id!:@CUENTAS_FINANCIERAS fecha_operacion!:date fecha_valor:date moneda!:#moneda direccion!:#direccion monto!:money referencia!:text contraparte:text hash_origen!:text saldo_cartola:signed');
add(3,'CONCILIACIONES','conciliacion_id','Una asignación parcial de cartola a cobro, pago u otro movimiento','movimiento_id!:@MOVIMIENTOS_BANCARIOS cobro_id:@COBROS pago_id:@PAGOS transferencia_id:@TRANSFERENCIAS_INTERNAS socio_movimiento_id:@MOVIMIENTOS_SOCIOS monto_asignado!:money diferencia!:signed causa_diferencia:text responsable_id!:@USUARIOS fecha_resolucion:date fecha_conciliacion:date estado!:#estado');
add(3,'TRANSFERENCIAS_INTERNAS','transferencia_id','Un traspaso entre dos cuentas propias','cuenta_origen_id!:@CUENTAS_FINANCIERAS cuenta_destino_id!:@CUENTAS_FINANCIERAS fecha_operacion!:date moneda!:#moneda monto!:money comision!:money estado!:#estado');
add(3,'MOVIMIENTOS_SOCIOS','socio_movimiento_id','Una operación patrimonial o financiera con un socio','persona_id!:@PERSONAS cuenta_id!:@CUENTAS_FINANCIERAS tipo!:#tipo_socio direccion!:#direccion fecha_operacion!:date fecha_devengo!:date fecha_vencimiento:date moneda!:#moneda monto!:money documento_id:@DOCUMENTOS_FINANCIEROS descripcion!:text');
add(3,'PRESUPUESTOS','presupuesto_id','Una partida por período, categoría y centro','periodo_id!:@PERIODOS categoria_id!:@CATEGORIAS centro_id!:@CENTROS_COSTO escenario!:#escenario moneda!:#moneda monto!:money supuesto!:text');
add(3,'PROYECCIONES_CAJA','proyeccion_id','Un cobro o pago esperado; evitar duplicar la obligación origen','fecha_esperada!:date direccion!:#direccion moneda!:#moneda monto!:money probabilidad!:percent cobrar_id:@CUENTAS_COBRAR pagar_id:@CUENTAS_PAGAR escenario!:#escenario supuesto!:text');
add(4,'PLAN_CUENTAS','cuenta_contable_id','Una cuenta de gestión; catálogo formal por validar con contador','codigo!:text nombre!:text tipo!:#tipo_contable cuenta_padre_id:@PLAN_CUENTAS imputable!:#si_no');
add(4,'ASIENTOS','asiento_id','Un encabezado contable','periodo_id!:@PERIODOS fecha_devengo!:date glosa!:text evento_id:@EVENTOS documento_id:@DOCUMENTOS_FINANCIEROS estado!:#estado moneda!:#moneda');
add(4,'ASIENTO_LINEAS','asiento_linea_id','Una imputación al debe o al haber','asiento_id!:@ASIENTOS cuenta_contable_id!:@PLAN_CUENTAS centro_id:@CENTROS_COSTO ingreso_id:@INGRESOS_VEHICULOS debe!:money haber!:money glosa!:text');
add(4,'PERIODOS','periodo_id','Un mes contable','periodo!:text fecha_inicio!:date fecha_fin!:date estado_periodo!:#periodo_estado');
add(4,'AJUSTES','ajuste_id','Una corrección trazable, sin borrar el original','asiento_id!:@ASIENTOS asiento_original_id:@ASIENTOS motivo!:text responsable_id!:@USUARIOS fecha_operacion!:date estado!:#estado');
add(4,'CIERRES','cierre_id','Una versión de cierre de período','periodo_id!:@PERIODOS fecha_cierre:datetime responsable_id!:@USUARIOS conciliacion_completa!:#si_no inventario_validado!:#si_no contador_validado!:#si_no estado!:#estado');
add(4,'SALDOS_INICIALES','saldo_id','Un saldo inicial validado por cuenta y fecha de corte','cuenta_contable_id!:@PLAN_CUENTAS cuenta_id:@CUENTAS_FINANCIERAS fecha_corte!:date moneda!:#moneda debe!:money haber!:money validado_por:@USUARIOS');
add(4,'REGLAS_CONTABLES','regla_id','Una regla propuesta, inactiva hasta revisión','evento_tipo!:text cuenta_debe_id!:@PLAN_CUENTAS cuenta_haber_id!:@PLAN_CUENTAS criterio_monto!:text habilitada!:#si_no vigente_desde!:date');
add(5,'AUDITORIA','auditoria_id','Un cambio; esta hoja por sí sola no es un registro inmutable','fecha_evento!:datetime usuario_id!:@USUARIOS tabla!:text registro_id!:text accion!:#accion antes_json:json despues_json:json correlacion_id!:text');
add(5,'EVENTOS','evento_id','Un evento de negocio idempotente','tipo!:text tabla!:text registro_id!:text idempotency_key!:text payload_json!:json estado!:#estado intentos!:integer');
add(5,'AUTOMATIZACIONES','automatizacion_id','Una configuración; no instala disparadores por sí sola','nombre!:text funcion!:text frecuencia!:#frecuencia habilitada!:#si_no responsable_id!:@USUARIOS');
add(5,'EJECUCIONES','ejecucion_id','Una ejecución de proceso','automatizacion_id!:@AUTOMATIZACIONES inicio!:datetime fin:datetime resultado!:#resultado registros_procesados!:integer mensaje:text');
add(5,'ERRORES','error_id','Un incidente técnico u operativo','ejecucion_id:@EJECUCIONES evento_id:@EVENTOS fecha_evento!:datetime severidad!:#severidad codigo!:text mensaje!:text resuelto!:#si_no responsable_id!:@USUARIOS');
add(5,'IMPORTACIONES','importacion_id','Un lote histórico identificado y trazable','nombre_archivo!:text fuente!:text hash_archivo!:text periodo_desde!:date periodo_hasta!:date fecha_corte!:date filas!:integer estado!:#estado responsable_id!:@USUARIOS');
add(5,'VALIDACIONES','validacion_id','Un hallazgo de integridad','tabla!:text registro_id!:text campo!:text regla!:text severidad!:#severidad mensaje!:text monto_diferencia:signed causa:text responsable_id!:@USUARIOS fecha_resolucion:date resuelto!:#si_no');
add(5,'PERMISOS','permiso_id','Una autorización declarativa; exige backend para aplicarse','rol!:#rol recurso!:text accion!:#accion permitido!:#si_no');
add(5,'NOTIFICACIONES','notificacion_id','Una notificación en cola, sin envío automático inicial','usuario_id!:@USUARIOS asunto!:text mensaje!:text fecha_programada!:datetime fecha_envio:datetime estado!:#estado intentos!:integer');
add(5,'REPORTES_GENERADOS','reporte_id','Una versión histórica de un informe','tipo!:text periodo_id!:@PERIODOS fecha_generacion!:datetime archivo_url:url version_reporte!:integer estado!:#estado');
add(6,'KPI_DIARIOS','kpi_diario_id','Un indicador por fecha y unidad','fecha!:date indicador!:text valor:number unidad!:#unidad estado_vista!:#estado_vista calculado_at:datetime');
add(6,'KPI_MENSUALES','kpi_mensual_id','Un indicador por período y unidad','periodo_id!:@PERIODOS indicador!:text valor:number unidad!:#unidad presupuesto:number variacion:number estado_vista!:#estado_vista calculado_at:datetime');
add(6,'RENTABILIDAD_VEHICULOS','rentabilidad_id','Un resultado por ciclo; propios y consignados separados','ingreso_id!:@INGRESOS_VEHICULOS modalidad!:#modalidad moneda!:#moneda venta:money costo_compra:money costos_capitalizables:money gastos_periodo:money fondos_propietario:money comision:money utilidad:signed margen:percent estado_vista!:#estado_vista calculado_at:datetime');
add(6,'INVENTARIO_ACTUAL','inventario_id','Un ciclo abierto a fecha de corte','ingreso_id!:@INGRESOS_VEHICULOS fecha_corte!:date modalidad!:#modalidad estado_inventario!:#estado_inventario costo_acumulado:money precio_publicado:money inventario_fisico_validado!:#si_no estado_vista!:#estado_vista calculado_at:datetime');
add(6,'ANTIGUEDAD_STOCK','antiguedad_id','Antigüedad por ciclo abierto','ingreso_id!:@INGRESOS_VEHICULOS fecha_corte!:date dias_stock:integer umbral_amarillo!:integer umbral_rojo!:integer semaforo!:#semáforo estado_vista!:#estado_vista calculado_at:datetime');
add(6,'FLUJO_CAJA','flujo_id','Un período por cuenta y moneda; traspasos separados','cuenta_id!:@CUENTAS_FINANCIERAS fecha_desde!:date fecha_hasta!:date moneda!:#moneda saldo_inicial:signed entradas:money salidas:money transferencias_netas:signed saldo_final:signed estado_vista!:#estado_vista calculado_at:datetime');
add(6,'FLUJO_13_SEMANAS','flujo_semana_id','Una semana por escenario; motor generará 13 filas por escenario','semana!:integer fecha_inicio!:date fecha_fin!:date escenario!:#escenario moneda!:#moneda saldo_inicial:signed cobros:money pagos:money compras_previstas:money saldo_final:signed supuesto!:text estado_vista!:#estado_vista calculado_at:datetime');
add(6,'GASTOS_CATEGORIA','gasto_categoria_id','Un período por categoría y centro','periodo_id!:@PERIODOS categoria_id!:@CATEGORIAS centro_id!:@CENTROS_COSTO moneda!:#moneda devengado:money pagado:money pendiente:money estado_vista!:#estado_vista calculado_at:datetime');
add(6,'CUENTAS_VENCIDAS','vencida_id','Una obligación vencida a la fecha de corte','cobrar_id:@CUENTAS_COBRAR pagar_id:@CUENTAS_PAGAR fecha_corte!:date moneda!:#moneda monto_original:money aplicado:money saldo:money dias_vencidos:integer estado_vista!:#estado_vista calculado_at:datetime');
add(6,'CALIDAD_DATOS','calidad_id','Un resultado por tabla y regla','tabla!:text regla!:text fecha_corte!:date evaluados:integer errores:integer porcentaje_error:percent estado_vista!:#estado_vista calculado_at:datetime');
function demoId(t){return 'DEMO-'+t+'-001'}
const names={marca:'Toyota',modelo:'Corolla',version_vehiculo:'DEMO',patente:'DEMO00',vin:'DEMO-NO-VALIDO',nombres:'Persona DEMO',apellidos:'Ficticia',razon_social:'Proveedor DEMO',nombre:'Ejemplo DEMO',descripcion:'Ejemplo ficticio; no contabilizar',clave:'DIAS_STOCK_ALERTA',valor:'60',tipo_valor:'integer',periodo:'2026-10',codigo:'DEMO-1101',glosa:'Borrador DEMO sin contabilizar',tabla:'VEHICULOS',registro_id:demoId('VEHICULOS'),funcion:'NO_INSTALADA',indicador:'ventas_unidades',regla:'campos_obligatorios',criterio_monto:'Pendiente de validación contable',supuesto:'Ejemplo sin proyección calculada',campo:'patente'};
function makeDemo(t){const row={};for(const f of t.fields){let v=null;if(f.pk)v=demoId(t.name);else if(f.ref)v=f.required?demoId(f.ref):null;else if(f.catalog)v=catalogs[f.catalog][0];else if(f.type==='date')v='2026-10-15';else if(f.type==='datetime')v='2026-10-15T12:00:00-03:00';else if(['money','signed','integer','number','percent'].includes(f.type))v=0;else if(f.type==='year')v=2020;else if(f.type==='email')v='demo@example.invalid';else if(f.type==='json')v='{}';else if(f.type==='url')v=null;else v=names[f.name]??(f.required?'Ejemplo DEMO':null);if(t.derived&&!f.required)v=null;row[f.name]=v;}
 Object.assign(row,{ambiente:'DEMO',origen:'DEMO',estado_registro:'BORRADOR',calidad:'PENDIENTE_VERIFICACION',version:1});
 for(const f of t.fields){if(f.catalog==='si_no')row[f.name]='NO';if(!f.required&&['date','datetime'].includes(f.type))row[f.name]=null;}
 if(t.name==='CATEGORIAS'){row.tipo='COSTO';row.capitalizable='SI';}
 if(['KPI_DIARIOS','KPI_MENSUALES'].includes(t.name))row.unidad='UNIDADES';
 if(t.name==='REPORTES_GENERADOS')row.version_reporte=1;
 if(t.name==='USUARIOS')row.habilitado='NO';if(t.name==='AUTOMATIZACIONES')row.habilitada='NO';if(t.name==='REGLAS_CONTABLES')row.habilitada='NO';if(t.name==='PERMISOS')row.permitido='NO';
 if(t.name==='INGRESOS_VEHICULOS')row.modalidad='PROPIO';if(t.name==='CONSIGNACIONES')row.ingreso_id=demoId('INGRESOS_VEHICULOS');
 if(t.name==='PERIODOS'){row.fecha_inicio='2026-10-01';row.fecha_fin='2026-10-31';}
 if(t.name==='FLUJO_13_SEMANAS'){row.semana=1;row.fecha_inicio='2026-10-12';row.fecha_fin='2026-10-18'}
 if(t.name==='ANTIGUEDAD_STOCK'){row.umbral_amarillo=60;row.umbral_rojo=90;row.semaforo='SIN_EVALUAR'}
 return row;}
for(const [name,fields] of [['CUENTAS_COBRAR',['cobrado_calculado','saldo_calculado']],['CUENTAS_PAGAR',['pagado_calculado','saldo_calculado']]]){
 const t=schema.find(t=>t.name===name);t.fields.splice(t.fields.findIndex(f=>f.name==='ambiente'),0,...fields.map(name=>({name,type:'money',required:false,calculated:true})));
}
schema.find(t=>t.name==='VENTA_DETALLES').fields.find(f=>f.name==='total_linea').calculated=true;
const demos=Object.fromEntries(schema.map(t=>[t.name,makeDemo(t)]));

return {version:"1.0.0",books,catalogs,tables:schema,demos};
})();


// ===== movi.gs =====
(function(root){
'use strict';
const num=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;
const mean=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const dayBefore=d=>new Date(Date.parse(d+'T12:00:00Z')-86400000).toISOString().slice(0,10);
function reconcile(account,moves,date,observed,core){
 const cut=core.date(account.fecha_saldo_inicial),opening=num(account.saldo_inicial);
 if(!cut||opening===null)return {expected:null,observed,difference:null,pending:0,status:'SIN_BASE'};
 if(!core.date(date)||date<cut)return {expected:null,observed,difference:null,pending:0,status:'FECHA_ANTERIOR'};
 const rows=moves.filter(m=>m.cuenta_id===account.cuenta_id&&m.estado_registro!=='ANULADO'&&(!m.ambiente||m.ambiente==='PRODUCCION')&&(!core.date(m.fecha_operacion)||m.fecha_operacion>cut&&m.fecha_operacion<=date));
 const pending=rows.filter(m=>!core.paid(m)||!core.date(m.fecha_operacion)).length;
 const expected=opening+sum(rows.filter(m=>core.paid(m)&&core.date(m.fecha_operacion)).map(m=>(m.direccion==='ENTRADA'?1:-1)*Number(m.monto)));
 const difference=observed===null?null:observed-expected;
 return {expected,observed,difference,pending,status:difference===null?'SIN_CONTROL':difference!==0?'DIFERENCIA':pending?'POR_CONFIRMAR':'CUADRADO'};
}
function position(d,at,core){
 const moves=d.movements.filter(m=>m.estado_registro!=='ANULADO'&&(!m.ambiente||m.ambiente==='PRODUCCION'));
 const paid=moves.filter(m=>core.paid(m)&&core.date(m.fecha_operacion)&&m.fecha_operacion<=at);
 if(moves.some(m=>!core.date(m.fecha_operacion)||m.fecha_operacion<=at&&!core.paid(m)))return null;
 if((d.activities||[]).some(a=>a.estado_registro!=='ANULADO'&&Number(a.costo)>0))return null;
 const balances=d.accounts.map(a=>reconcile(a,moves,at,null,core));
 if(!balances.length||balances.some(a=>a.expected===null||a.pending))return null;
 let stock=0;
 for(const v of d.inventory){if(v.estado_registro==='ANULADO')continue;const o=d.operations.find(o=>o.vehiculo_id===v.vehiculo_id&&o.estado_registro!=='ANULADO');if(!o||!core.date(o.fecha_ingreso))return null;if(o.fecha_ingreso>at)continue;if(o.estado_auto==='VENDIDO'&&!core.date(o.fecha_venta)||o.estado_auto==='RETIRADO')return null;if(o.fecha_venta&&o.fecha_venta<=at)continue;if(o.modalidad==='CONSIGNADO')continue;if(o.modalidad!=='PROPIO'||num(o.costo_compra)===null)return null;stock+=Number(o.costo_compra)+sum(paid.filter(m=>m.vehiculo_id===v.vehiculo_id&&['COSTO','GASTO'].includes(m.naturaleza)&&m.operacion_auto!=='COMPRA'&&m.direccion==='SALIDA').map(m=>Number(m.monto)));}
 let receivable=0,debt=0,loanAsset=0;
 for(const f of d.forecasts){if(f.estado_registro==='ANULADO')continue;const created=String(f.created_at||'').slice(0,10);if(!core.date(created))return null;if(created>at)continue;const pending=Math.max(0,Number(f.monto)-sum(paid.filter(m=>m.proyeccion_id===f.proyeccion_id&&m.direccion===f.direccion).map(m=>Number(m.monto))));if(f.direccion==='ENTRADA'&&f.tipo!=='INGRESO_ESPERADO')receivable+=pending;if(f.direccion==='SALIDA'&&['DEUDA','CONSIGNACION','SERVICIO_30_DIAS','PAGO'].includes(f.tipo))debt+=pending;}
 for(const l of d.loans){if(l.estado_registro==='ANULADO')continue;if(!core.date(l.fecha_saldo)||l.fecha_saldo>at||num(l.saldo_inicial)===null)return null;const balance=Number(l.saldo_inicial)+sum(paid.filter(m=>m.prestamo_id===l.prestamo_id&&m.fecha_operacion>l.fecha_saldo).map(m=>m.componente_prestamo==='DESEMBOLSO'?Number(m.monto):m.componente_prestamo==='AMORTIZACION'?-Number(m.monto):0));if(balance<0)return null;if(l.sentido==='RECIBIDO')debt+=balance;else loanAsset+=balance;}
 const assets=sum(balances.map(a=>a.expected))+stock+receivable+loanAsset;return {assets,equity:assets-debt};
}
function scenario(model,stock){
 if(!model.ready||!Number.isFinite(stock)||stock<0)return null;
 const sales=Math.min(stock*30/model.days,model.demand),profit=sales*model.contribution-model.overhead;
 return {stock,sales,profit,capital:stock*model.purchase};
}
function analyze(d,today,r,core){
 const active=x=>x.estado_registro!=='ANULADO'&&(!x.ambiente||x.ambiente==='PRODUCCION');
 const moves=d.movements.filter(active),paid=moves.filter(m=>core.paid(m)&&core.date(m.fecha_operacion)&&m.fecha_operacion<=today),start=today.slice(0,7)+'-01',before=dayBefore(start);
 const period=paid.filter(m=>m.fecha_operacion>=start),sold=r.cars.filter(c=>c.sold&&c.saleDate>=start&&c.saleDate<=today);
 const unready=moves.filter(m=>!core.date(m.fecha_operacion)||m.fecha_operacion<=today&&(!core.paid(m)||!m.concepto_id||m.estado_clasificacion==='POR_ASIGNAR_AUTO')).length;
 const companyExpense=m=>m.direccion==='SALIDA'&&((['GASTO','COSTO'].includes(m.naturaleza)&&!m.vehiculo_id&&!m.operacion_auto)||(m.naturaleza==='PRESTAMO'&&m.componente_prestamo==='INTERES'));
 const otherIncome=m=>m.naturaleza==='INGRESO'&&m.direccion==='ENTRADA'&&!m.vehiculo_id&&!m.operacion_auto;
 const result=unready||sold.some(c=>c.result===null)?null:sum(sold.map(c=>c.result))+sum(period.filter(otherIncome).map(m=>Number(m.monto)))-sum(period.filter(companyExpense).map(m=>Number(m.monto)));
 const contributions=paid.filter(m=>m.naturaleza==='APORTE_CAPITAL'&&m.direccion==='ENTRADA');
 const capital=contributions.length?sum(contributions.map(m=>Number(m.monto))):null;
 const closing=position(d,today,core),opening=position(d,before,core),avgAssets=opening&&closing?(opening.assets+closing.assets)/2:null,avgEquity=opening&&closing?(opening.equity+closing.equity)/2:null;
 const days=(Date.parse(today)-Date.parse(start))/86400000+1;
 const avgCapital=contributions.length?sum(contributions.map(m=>Number(m.monto)*(m.fecha_operacion<start?1:((Date.parse(today)-Date.parse(m.fecha_operacion))/86400000+1)/days))):null;
 const checks=(d.balanceChecks||[]).filter(active).map(c=>{const a=d.accounts.find(a=>a.cuenta_id===c.cuenta_id);return a?{id:c.control_id,account:a.nombre,date:c.fecha,...reconcile(a,moves,c.fecha,num(c.saldo_observado),core)}:null;}).filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date));
 const first=[...moves.map(m=>m.fecha_operacion),...d.accounts.map(a=>a.fecha_saldo_inicial)].filter(core.date).sort()[0];
 const history=(r.dashboard.history||[]).filter(h=>h.month<today.slice(0,7)&&first&&h.month>first.slice(0,7)).slice(-6);
 const months=history.map(h=>h.month),sample=paid.filter(m=>months.includes(m.fecha_operacion.slice(0,7)));
 const samplePending=moves.filter(m=>!core.date(m.fecha_operacion)||months.includes(m.fecha_operacion.slice(0,7))&&(!core.paid(m)||!m.concepto_id||m.estado_clasificacion==='POR_ASIGNAR_AUTO')).length;
 const themes={};sample.filter(m=>['INGRESO','GASTO','COSTO'].includes(m.naturaleza)||m.naturaleza==='PRESTAMO'&&m.componente_prestamo==='INTERES').forEach(m=>{const name=m.categoria||m.concepto_nombre||'Sin categoría',key=m.direccion+'|'+name;const g=themes[key]||(themes[key]={name,direction:m.direccion,values:Object.fromEntries(months.map(k=>[k,0]))});g.values[m.fecha_operacion.slice(0,7)]+=Number(m.monto);});
 const forecastReady=months.length>=3&&!samplePending;
 const projections=Object.values(themes).map(g=>{const xs=Object.values(g.values);return {...g,mean:forecastReady?mean(xs):null,min:xs.length?Math.min(...xs):null,max:xs.length?Math.max(...xs):null};});
 const fixedMonthly=months.length?mean(months.map(month=>sum(sample.filter(m=>m.fecha_operacion.startsWith(month)&&companyExpense(m)&&m.tipo_costo==='FIJO').map(m=>Number(m.monto))))):null;
 const overhead=months.length?mean(months.map(month=>sum(sample.filter(m=>m.fecha_operacion.startsWith(month)&&companyExpense(m)).map(m=>Number(m.monto))))):null;
 const ownSold=r.cars.filter(c=>c.sold&&c.modality==='PROPIO'&&months.includes(c.saleDate.slice(0,7)));
 const complete=ownSold.filter(c=>Number.isFinite(c.result)&&Number.isFinite(c.purchase)&&c.purchase>0&&Number.isFinite(c.days)&&c.days>0);
 const model={ready:forecastReady&&complete.length>=3&&complete.length===ownSold.length,sample:complete.length,excluded:ownSold.length-complete.length,months:months.length,contribution:mean(complete.map(c=>c.result)),purchase:mean(complete.map(c=>c.purchase)),days:mean(complete.map(c=>c.days)),demand:months.length?ownSold.length/months.length:null,overhead,fixedMonthly};
 model.breakEven=model.ready&&model.contribution>0?Math.ceil(overhead/model.contribution):null;
 model.suggested=model.ready?Math.ceil(model.demand*model.days/30):null;
 model.breakEvenStock=model.breakEven!==null?Math.ceil(model.breakEven*model.days/30):null;
 const ratio=base=>result!==null&&base>0?result/base*100:null;
 return {start,end:today,result,capital,avgCapital,avgAssets,avgEquity,assets:closing?.assets??null,equity:closing?.equity??null,roa:ratio(avgAssets),roe:ratio(avgEquity),capitalReturn:ratio(avgCapital),unready,checks,months,projections,forecastReady,samplePending,fixedMonthly,model};
}
const api={reconcile,analyze,scenario,position};if(typeof module!=='undefined')module.exports=api;root.OCFinanceCore=api;
})(typeof globalThis==='undefined'?this:globalThis);


(function(root){
'use strict';
const n=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v?v:null;
const paid=m=>m.monto_confirmado==='SI'&&m.incluir_en_saldo==='SI'&&['ENTRADA','SALIDA'].includes(m.direccion)&&n(m.monto)!==null&&Number(m.monto)>=0;
const active=r=>r.estado_registro!=='ANULADO'&&(!r.ambiente||r.ambiente==='PRODUCCION');
function reports(d,today){
 const moves=d.movements.filter(active),confirmed=moves.filter(paid).filter(m=>date(m.fecha_operacion)&&m.fecha_operacion<=today),activities=d.activities.filter(active),ops=d.operations.filter(active);
 const accountRows=d.accounts.filter(active).map(a=>{
  const opening=n(a.saldo_inicial),cut=date(a.fecha_saldo_inicial),rows=confirmed.filter(m=>m.cuenta_id===a.cuenta_id&&date(m.fecha_operacion)&&cut&&m.fecha_operacion>cut&&m.fecha_operacion<=today);
  return {id:a.cuenta_id,name:a.nombre,balance:opening===null||!cut?null:opening+rows.reduce((s,m)=>s+(m.direccion==='ENTRADA'?1:-1)*Number(m.monto),0)};
 });
 const cars=d.inventory.filter(active).map(v=>{
  const o=ops.find(x=>x.vehiculo_id===v.vehiculo_id)||{},ms=confirmed.filter(m=>m.vehiculo_id===v.vehiculo_id),as=activities.filter(a=>a.vehiculo_id===v.vehiculo_id);
  const purchases=ms.filter(m=>m.operacion_auto==='COMPRA'),purchase=purchases.length?Math.max(n(o.costo_compra)||0,purchases.reduce((s,m)=>s+Number(m.monto),0)):n(o.costo_compra);
  const preparation=ms.filter(m=>['COSTO','GASTO'].includes(m.naturaleza)&&m.direccion==='SALIDA'&&m.operacion_auto!=='COMPRA').reduce((s,m)=>s+Number(m.monto),0)+as.reduce((s,a)=>s+Math.max(0,(n(a.costo)||0)-ms.filter(m=>m.actividad_id===a.actividad_id&&m.naturaleza==='COSTO'&&m.operacion_auto!=='COMPRA').reduce((sum,m)=>sum+Number(m.monto),0)),0);
  const sold=o.estado_auto==='VENDIDO',sale=n(o.precio_venta),commission=n(o.comision_consignacion),own=o.modalidad==='PROPIO';
  const cost=own&&purchase!==null?purchase+preparation:null;
  const end=sold&&date(o.fecha_venta)?o.fecha_venta:today;
  const days=date(o.fecha_ingreso)?Math.max(0,Math.floor((Date.parse(end)-Date.parse(o.fecha_ingreso))/86400000)):null;
  const income=ms.filter(m=>m.operacion_auto==='VENTA'&&m.direccion==='ENTRADA').reduce((s,m)=>s+Number(m.monto),0);
  return {id:v.vehiculo_id,label:[v.patente,v.marca,v.modelo].filter(Boolean).join(' · '),status:o.estado_auto||'POR_REVISAR',modality:o.modalidad||'POR_DEFINIR',days,parkingDays:days,entryDate:o.fecha_ingreso||'',saleDate:o.fecha_venta||'',activities:as.length,repairs:as.filter(a=>a.tipo==='ARREGLO').length,purchase,preparation,cost,sale,income,sold,result:sold?(own?(sale!==null&&cost!==null?sale-cost:null):(o.modalidad==='CONSIGNADO'&&commission!==null?commission-preparation:null)):null};
 });
 const pending=d.forecasts.filter(active).map(f=>{
  const settled=confirmed.filter(m=>m.proyeccion_id===f.proyeccion_id&&m.direccion===f.direccion).reduce((s,m)=>s+Number(m.monto),0);
  return {...f,pending:Math.max(0,(n(f.monto)||0)-settled)};
 });
 const receivable=pending.filter(f=>f.direccion==='ENTRADA'&&f.tipo!=='INGRESO_ESPERADO').reduce((s,f)=>s+f.pending,0);
 const obligations=pending.filter(f=>f.direccion==='SALIDA'&&['DEUDA','CONSIGNACION','SERVICIO_30_DIAS','PAGO'].includes(f.tipo)).reduce((s,f)=>s+f.pending,0);
 const loans=d.loans.filter(active).map(l=>{
  const base=n(l.saldo_inicial),cut=date(l.fecha_saldo),rows=confirmed.filter(m=>m.prestamo_id===l.prestamo_id&&cut&&date(m.fecha_operacion)&&m.fecha_operacion>cut&&m.fecha_operacion<=today);
  return {...l,balance:base===null||!cut?null:base+rows.reduce((s,m)=>s+(m.componente_prestamo==='DESEMBOLSO'?Number(m.monto):m.componente_prestamo==='AMORTIZACION'?-Number(m.monto):0),0)};
 });
 const issues=[];
 if(!accountRows.length||accountRows.some(a=>a.balance===null))issues.push('Faltan saldos iniciales y fechas de corte de cuentas.');
 if(moves.some(m=>!paid(m)))issues.push('Hay movimientos bancarios sin importe o dirección confirmados.');
 if(moves.filter(paid).some(m=>!date(m.fecha_operacion)))issues.push('Hay movimientos confirmados sin fecha válida.');
 if(cars.some(c=>!c.sold&&(c.modality==='POR_DEFINIR'||c.modality==='PROPIO'&&c.cost===null)))issues.push('Falta modalidad o costo de compra de autos en stock.');
 if(loans.some(l=>l.balance===null||l.balance<0))issues.push('Revisar saldos iniciales o amortizaciones de préstamos.');
 const cash=accountRows.some(a=>a.balance===null)||!accountRows.length?null:accountRows.reduce((s,a)=>s+a.balance,0);
 const stock=cars.some(c=>!c.sold&&c.status!=='RETIRADO'&&(c.modality==='POR_DEFINIR'||c.modality==='PROPIO'&&c.cost===null))?null:cars.filter(c=>!c.sold&&c.status!=='RETIRADO'&&c.modality==='PROPIO').reduce((s,c)=>s+(c.cost||0),0);
 const loanDebt=loans.filter(l=>l.sentido==='RECIBIDO').reduce((s,l)=>s+(l.balance||0),0),loanAsset=loans.filter(l=>l.sentido==='OTORGADO').reduce((s,l)=>s+(l.balance||0),0);
 const fixed=confirmed.filter(m=>m.fecha_operacion.slice(0,7)===today.slice(0,7)&&m.direccion==='SALIDA'&&['GASTO','COSTO'].includes(m.naturaleza)&&m.tipo_costo==='FIJO').reduce((s,m)=>s+Number(m.monto),0);
 const month=today.slice(0,7),monthMoves=confirmed.filter(m=>String(m.fecha_operacion).slice(0,7)===month);
 const dashboard=analytics(d,today,cars,confirmed,accountRows);
 const report={dashboard,today,accounts:accountRows,cars,forecasts:pending,loans,cash,stock,receivable,debt:obligations+loanDebt,loanAsset,patrimony:issues.length?null:cash+stock+receivable+loanAsset-obligations-loanDebt,issues,fixedMonthly:fixed,projectedIncome:pending.filter(f=>f.direccion==='ENTRADA'&&String(f.fecha).slice(0,7)===month).reduce((s,f)=>s+f.pending,0),salesMonth:ops.filter(o=>o.estado_auto==='VENDIDO'&&String(o.fecha_venta).slice(0,7)===month).length,entries:monthMoves.filter(m=>m.direccion==='ENTRADA'&&m.naturaleza!=='TRANSFERENCIA').reduce((s,m)=>s+Number(m.monto),0),exits:monthMoves.filter(m=>m.direccion==='SALIDA'&&m.naturaleza!=='TRANSFERENCIA').reduce((s,m)=>s+Number(m.monto),0),unclassified:moves.filter(m=>!m.concepto_id).length};
 const finance=root.OCFinanceCore||(typeof require==='function'?require('./finance-core.js'):null);
 if(finance)report.financial=finance.analyze(d,today,report,{paid,date});
 return report;
}
function analytics(d,today,cars,confirmed,accounts){
 const dates=[...(d.movements||[]).map(m=>m.fecha_operacion),...cars.map(c=>c.entryDate)].filter(date).filter(x=>x<=today).sort();
 const start=date(d.companyStart)||dates[0]||today;
 const months=[];for(let y=Number(start.slice(0,4)),m=Number(start.slice(5,7));y*12+m<=Number(today.slice(0,4))*12+Number(today.slice(5,7));m++){if(m>12){m=1;y++;}if(months.length>1200)break;months.push(y+'-'+String(m).padStart(2,'0'));}
 const history=months.map(month=>{const end=month===today.slice(0,7)?today:new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);const ms=confirmed.filter(m=>m.fecha_operacion.slice(0,7)===month&&m.naturaleza!=='TRANSFERENCIA');const sold=cars.filter(c=>c.sold&&c.saleDate.slice(0,7)===month);const balances=d.accounts.map(a=>{const cut=date(a.fecha_saldo_inicial),base=n(a.saldo_inicial);return !cut||base===null||end<cut?null:base+confirmed.filter(m=>m.cuenta_id===a.cuenta_id&&m.fecha_operacion>cut&&m.fecha_operacion<=end).reduce((s,m)=>s+(m.direccion==='ENTRADA'?1:-1)*Number(m.monto),0);});return {month,sales:sold.length,revenue:sold.some(c=>c.sale===null)?null:sold.reduce((s,c)=>s+c.sale,0),entries:ms.filter(m=>m.direccion==='ENTRADA').reduce((s,m)=>s+Number(m.monto),0),exits:ms.filter(m=>m.direccion==='SALIDA').reduce((s,m)=>s+Number(m.monto),0),balance:!balances.length||balances.some(x=>x===null)?null:balances.reduce((s,v)=>s+v,0)};});
 const sold=cars.filter(c=>c.sold).sort((a,b)=>b.saleDate.localeCompare(a.saleDate)),current=sold.filter(c=>c.saleDate.slice(0,7)===today.slice(0,7));
 const margins=current.map(c=>c.result!==null&&c.sale>0?c.result/c.sale*100:null);
 const expenses={};confirmed.filter(m=>m.direccion==='SALIDA'&&m.naturaleza==='GASTO').forEach(m=>{const k=m.categoria||'Sin categoría';expenses[k]=(expenses[k]||0)+Number(m.monto);});
 const states={};cars.filter(c=>!c.sold&&c.status!=='RETIRADO').forEach(c=>{const k=c.modality==='CONSIGNADO'?'CONSIGNADO':c.status;states[k]=(states[k]||0)+1;});
 return {start,companyStartKnown:!!date(d.companyStart),history,stockCount:cars.filter(c=>!c.sold&&c.status!=='RETIRADO').length,revenue:current.some(c=>c.sale===null)?null:current.reduce((s,c)=>s+c.sale,0),margin:!margins.length||margins.some(x=>x===null)?null:margins.reduce((s,x)=>s+x,0)/margins.length,lastSold:sold.slice(0,4),expenses,states,pendingAccounts:d.accounts.map(a=>({name:a.nombre,count:d.movements.filter(m=>active(m)&&m.cuenta_id===a.cuenta_id&&(!m.concepto_id||m.estado_clasificacion==='POR_ASIGNAR_AUTO'||!paid(m))).length}))};
}
const api={reports,paid,date,number:n};if(typeof module!=='undefined')module.exports=api;root.OCSystemCore=api;
})(typeof globalThis==='undefined'?this:globalThis);


// Script properties: OC_MAESTROS_ID, OC_FINANZAS_ID, OC_SUPABASE_URL, OC_SUPABASE_KEY.
// Deploy as owner. Every data request is authenticated against Supabase AND USUARIOS.
// GET: estado del servicio, o retorno de la autorización de Lark (Correos) con ?code=&state=.
function doGet(e) { if(typeof ocMailCallback_==='function'){const r=ocMailCallback_(e);if(r)return r;} return ocJson_({ok:true,service:'Oportunicars Sistema de Gestión',version:4}); }
function doPost(e) {
  try {
    ocAccountCache_=null;
    if (!e || !e.postData || e.postData.contents.length>50000) throw Error('Solicitud inválida.');
    const p=JSON.parse(e.postData.contents),actor=ocActor_(p.token);
    if(p.action==='bootstrap')return ocJson_({ok:true,data:ocBootstrap_(actor)});
    if(p.action==='system')return ocJson_({ok:true,data:osData_(actor)});
    if(p.action==='load')return ocJson_({ok:true,data:osLoad_(actor)});
    if(p.action==='inventory')return ocJson_({ok:true,data:osInventory_()});
    if(p.action==='schema'){if(!actor.manage)throw Error('Acceso restringido.');return ocJson_({ok:true,data:revisarEstructuraCaja()});}
    const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Hay otro guardado en curso. Intenta nuevamente.');
    try {
      // Revalidate permissions after acquiring the lock.
      const current=ocActor_(p.token);
      if(p.action==='saveSystem')return ocJson_({ok:true,data:osSave_(p,current)});
      if(p.action==='saveCompanyStart'){if(!current.manage||!osDate_(p.date))throw Error('Fecha o permiso inválido.');PropertiesService.getScriptProperties().setProperty('OC_FECHA_CREACION',p.date);return ocJson_({ok:true});}
      if(p.action==='saveBalance')return ocJson_({ok:true,data:osAccountSave_(p,current)});
      if(p.action==='import')return ocJson_({ok:true,data:osImport_(p,current)});
      if(p.action==='syncClaxo'){if(!current.manage&&!(typeof ocIsJT_==='function'&&ocIsJT_(current)))throw Error('Acceso restringido.');return ocJson_({ok:true,data:typeof osOficial_==='function'?osOficial_():osClaxo_()});}
      if(p.action==='setDirection')return ocJson_({ok:true,data:osDirection_(p,current)});
      if(p.action==='classify')return ocJson_({ok:true,data:ocClassify_(p,current)});
      if(p.action==='concept')return ocJson_({ok:true,data:ocSaveConcept_(p,current)});
      if(typeof ocExtra_==='function'){const x=ocExtra_(p,current);if(x!==undefined)return ocJson_({ok:true,data:x});}
      throw Error('Acción desconocida.');
    } finally {lock.releaseLock();}
  } catch(err) {return ocJson_({ok:false,error:String(err.message||'No se pudo completar la operación.')});}
}
function ocJson_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function ocProperty_(key){const v=PropertiesService.getScriptProperties().getProperty(key);if(!v)throw Error('Falta configurar la conexión Google.');return v;}
function ocTable_(book,name){
  const sheet=SpreadsheetApp.openById(ocProperty_(book)).getSheetByName(name);if(!sheet)throw Error('Falta la hoja '+name+'.');
  if(sheet.getLastRow()>20000)throw Error('La hoja requiere paginación antes de continuar.');
  const values=sheet.getDataRange().getValues(),headers=values.shift().map(String);
  const nonempty=headers.filter(Boolean);if(new Set(nonempty).size!==nonempty.length)throw Error('Encabezados duplicados en '+name+'.');
  return {sheet,headers,rows:values.map((v,i)=>{const r={_row:i+2};headers.forEach((h,j)=>{if(h)r[h]=v[j];});return r;}).filter(r=>r[headers[0]]!=='')};
}
function ocProd_(r){return r.ambiente==='PRODUCCION'&&r.estado_registro!=='ANULADO';}
function ocActor_(token){
  if(typeof token!=='string'||token.length<30||token.length>10000)throw Error('Inicia sesión nuevamente.');
  const base=ocProperty_('OC_SUPABASE_URL');if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(base))throw Error('Configuración de identidad inválida.');
  const result=UrlFetchApp.fetch(base+'/auth/v1/user',{headers:{apikey:ocProperty_('OC_SUPABASE_KEY'),Authorization:'Bearer '+token},muteHttpExceptions:true});
  if(result.getResponseCode()!==200)throw Error('Sesión inválida o vencida.');
  const u=JSON.parse(result.getContentText());if(typeof ocSessionGuard_==='function')ocSessionGuard_(u,token);const matches=ocTable_('OC_MAESTROS_ID','USUARIOS').rows.filter(r=>r.auth_user_id===u.id);
  if(matches.length!==1)throw Error('Tu usuario no está configurado correctamente en Google.');
  const row=matches[0],roles={OPERACIONES:'operativo',SOCIO:'gerencial',ADMINISTRADOR:'administrador',FINANZAS:'finanzas'};
  if(!ocProd_(row)||row.estado_registro!=='ACTIVO'||row.habilitado!=='SI'||!Object.prototype.hasOwnProperty.call(roles,row.rol)||String(row.email).trim().toLowerCase()!==String(u.email||'').toLowerCase())throw Error('Tu usuario no está habilitado en Google.');
  // José Tomás (JT): edita y ve todo, como Administración (pedido de gerencia, dic-2026).
  const jt=/^(jt|jos[eé]\s*tom[aá]s)\b/i.test(String(row.nombre||'').trim())||/^(jt|jtomas|josetomas|jose\.tomas|jt\.)/i.test(String(row.email||''));
  if(jt)return {id:u.id,name:row.nombre,role:'administrador',manage:true};
  return {id:u.id,name:row.nombre,role:roles[row.rol],manage:row.rol==='SOCIO'||row.rol==='ADMINISTRADOR'};
}
function ocConcept_(r){return {id:String(r.concepto_id),name:String(r.nombre),category:String(r.categoria),nature:String(r.naturaleza),cost:String(r.tipo_costo),recurring:r.recurrente==='SI',vehicleOperation:String(r.operacion_auto||''),version:Number(r.version)};}
function ocInventory_(){return ocTable_('OC_MAESTROS_ID','VEHICULOS').rows.filter(ocProd_).map(r=>({id:String(r.vehiculo_id),patente:String(r.patente||''),modelo:[r.marca,r.modelo,r.version_vehiculo].filter(Boolean).join(' ')}));}
function ocMovement_(r,accounts){
  const c=r.concepto_id?{id:String(r.concepto_id),name:String(r.concepto_nombre),version:Number(r.concepto_version),category:String(r.categoria||''),nature:String(r.naturaleza),cost:String(r.tipo_costo),recurring:r.recurrente==='SI',vehicleOperation:String(r.operacion_auto||''),vehicleId:r.vehiculo_id?String(r.vehiculo_id):null}:null;
  return {id:String(r.movimiento_id),version:Number(r.version||1),account:accounts[String(r.cuenta_id)]||String(r.cuenta_id),description:String(r.descripcion||r.referencia||'Movimiento'),amount:typeof r.monto==='number'?r.monto:null,direction:String(r.direccion||''),confirmed:r.monto_confirmado==='SI'&&r.incluir_en_saldo==='SI',status:c?(r.estado_clasificacion|| (c.vehicleOperation&&!c.vehicleId?'POR_ASIGNAR_AUTO':'CLASIFICADO')):'PENDIENTE',classification:c,activityId:String(r.actividad_id||''),forecastId:String(r.proyeccion_id||''),prestamoId:String(r.prestamo_id||''),loanComponent:String(r.componente_prestamo||''),socio:String(r.socio||'')};
}
function ocAccounts_(){const out={};ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS').rows.filter(ocProd_).forEach(r=>out[String(r.cuenta_id)]=String(r.nombre));return out;}
function ocBootstrap_(actor){const check=revisarEstructuraCaja();if(!check.compatible)throw Error('La estructura de Google debe actualizarse antes de usar Caja: '+check.hojas.filter(r=>!r.compatible).map(r=>r.hoja+': '+(r.faltan||[r.error]).join(', ')).join('; '));return {profile:actor,inventory:ocInventory_(),concepts:ocTable_('OC_MAESTROS_ID','CONCEPTOS_CAJA').rows.filter(r=>r.habilitado==='SI').map(ocConcept_),movements:ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').rows.filter(ocProd_).map(r=>ocMovement_(r,ocAccountsCached_()))};}
// Request-local cache only; never caches tokens or permissions.
var ocAccountCache_;
function ocAccountsCached_(){return ocAccountCache_||(ocAccountCache_=ocAccounts_());}
function ocValidateConcept_(c){
  if(!c||typeof c.id!=='string'||!/^[\w&.-]{1,80}$/.test(c.id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>100||typeof c.category!=='string'||!c.category.trim()||c.category.length>80)throw Error('Nombre o categoría inválidos.');
  if(['GASTO','COSTO','INGRESO','TRANSFERENCIA','APORTE_CAPITAL','PRESTAMO'].indexOf(c.nature)<0||['FIJO','VARIABLE','NO_APLICA'].indexOf(c.cost)<0||['','COMPRA','ARREGLO','VENTA','COSTO_AUTO'].indexOf(c.vehicleOperation)<0||typeof c.recurring!=='boolean')throw Error('Clasificación inválida.');
  if(c.vehicleOperation&&c.nature!==(c.vehicleOperation==='VENTA'?'INGRESO':'COSTO'))throw Error('Compra y arreglo son costos; venta es ingreso.');
}
function ocLiteral_(v){return typeof v==='string'&&/^[=+@-]/.test(v)?"'"+v:v;}
function ocCellValue_(field,value){
  if(typeof value==='string'&&(/^fecha(?:_|$)/.test(field)||/_at$/.test(field))&&/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)){const d=new Date(value.length===10?value+'T12:00:00Z':value);if(!isNaN(d.getTime()))return d;}
  return value;
}
// Escribe SOLO las columnas del patch (no reescribe la fila entera). Reescribir la fila hacía que Sheets
// convirtiera en número textos como el docto «000000000» y la validación de la hoja rechazaba el guardado.
function ocPatchRow_(t,row,patch){
  Object.keys(patch).forEach(k=>{if(t.headers.indexOf(k)<0)throw Error('Falta la columna '+k+'.');});
  const cols=Object.keys(patch).map(k=>t.headers.indexOf(k)).sort((a,b)=>a-b);
  for(let i=0;i<cols.length;){let j=i;while(j+1<cols.length&&cols[j+1]===cols[j]+1)j++;
    const vals=cols.slice(i,j+1).map(c=>ocCellOut_(t.headers[c],patch[t.headers[c]]));
    t.sheet.getRange(row,cols[i]+1,1,vals.length).setValues([vals]);i=j+1;}
  SpreadsheetApp.flush();
}
// Los textos que parecen número (doctos, referencias) se guardan como texto.
function ocCellOut_(h,v){v=ocCellValue_(h,v);if(typeof v==='string'&&/^[0-9][0-9.,]*$/.test(v))return "'"+v;return ocLiteral_(v);}
function ocClassify_(p,actor){
  const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),matches=t.rows.filter(r=>r.movimiento_id===p.id&&ocProd_(r));
  if(matches.length!==1)throw Error('Movimiento no encontrado o duplicado.');const r=matches[0];
  if(Number(r.version||1)!==p.expectedVersion)throw Error('El movimiento cambió. Recarga antes de guardar.');
  const concepts=ocTable_('OC_MAESTROS_ID','CONCEPTOS_CAJA').rows.filter(c=>c.concepto_id===p.conceptId&&c.habilitado==='SI');
  if(concepts.length!==1)throw Error('Concepto no disponible.');const c=ocConcept_(concepts[0]);ocValidateConcept_(c);
  if(p.conceptVersion!==c.version)throw Error('El concepto cambió. Recarga antes de guardar.');
  if(r.direccion==='ENTRADA'&&['GASTO','COSTO'].indexOf(c.nature)>=0||r.direccion==='SALIDA'&&c.nature==='INGRESO')throw Error('El concepto no corresponde a la dirección del movimiento.');
  const vehicle=c.vehicleOperation?(p.vehicleId||''):'';
  if(vehicle&&ocInventory_().filter(v=>v.id===vehicle).length!==1)throw Error('Auto no encontrado en inventario.');
  const patch={concepto_id:c.id,concepto_nombre:c.name,concepto_version:c.version,categoria:c.category,naturaleza:c.nature,tipo_costo:c.cost,recurrente:c.recurring?'SI':'NO',operacion_auto:c.vehicleOperation,vehiculo_id:vehicle,estado_clasificacion:c.vehicleOperation&&!vehicle?'POR_ASIGNAR_AUTO':'CLASIFICADO',updated_at:new Date().toISOString(),updated_by:actor.id,version:Number(r.version||1)+1};
  if(typeof osClassifyLinks_==='function')Object.assign(patch,osClassifyLinks_(p,c,r,vehicle,actor));
  ocPatchRow_(t,r._row,patch);return ocMovement_(Object.assign({},r,patch),ocAccounts_());
}
function ocSaveConcept_(p,actor){
  if(!actor.manage)throw Error('Solo Gerencia o Administración puede editar conceptos.');const c=p.concept;ocValidateConcept_(c);
  const t=ocTable_('OC_MAESTROS_ID','CONCEPTOS_CAJA'),matches=t.rows.filter(r=>r.concepto_id===c.id);
  if(matches.length>1)throw Error('Concepto duplicado.');
  if(t.rows.some(r=>r.concepto_id!==c.id&&String(r.nombre).trim().toLowerCase()===c.name.trim().toLowerCase()))throw Error('Ya existe ese concepto.');
  if(c.version!==(matches.length?Number(matches[0].version)+1:1))throw Error('El concepto cambió. Recarga antes de guardar.');
  const patch={concepto_id:c.id,nombre:c.name.trim(),categoria:c.category.trim(),naturaleza:c.nature,tipo_costo:c.cost,recurrente:c.recurring?'SI':'NO',operacion_auto:c.vehicleOperation,habilitado:'SI',version:c.version};
  ocPatchRow_(t,matches.length?matches[0]._row:t.sheet.getLastRow()+1,patch);return ocConcept_(patch);
}
function comprobarConexionCaja(){
  const names=[['OC_MAESTROS_ID','USUARIOS'],['OC_MAESTROS_ID','VEHICULOS'],['OC_MAESTROS_ID','CONCEPTOS_CAJA'],['OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS']];
  return names.map(x=>({hoja:x[1],filas:ocTable_(x[0],x[1]).rows.length}));
}

// Read-only compatibility check. Run before publishing a new version.
// Does not initialize sample rows, rename books or delete business data.
function revisarEstructuraCaja(){
  const required={
    USUARIOS:['auth_user_id','email','nombre','rol','habilitado','ambiente','estado_registro'],
    VEHICULOS:['vehiculo_id','patente','marca','modelo','ambiente','estado_registro'],
    CUENTAS_FINANCIERAS:['cuenta_id','nombre','ambiente','estado_registro'],
    CONCEPTOS_CAJA:['concepto_id','nombre','categoria','naturaleza','tipo_costo','recurrente','operacion_auto','habilitado','version'],
    MOVIMIENTOS_BANCARIOS:['movimiento_id','cuenta_id','monto','direccion','ambiente','estado_registro','version','monto_confirmado','incluir_en_saldo','concepto_id','concepto_nombre','concepto_version','categoria','naturaleza','tipo_costo','recurrente','operacion_auto','vehiculo_id','estado_clasificacion','updated_at','updated_by']
  };
  const results=Object.keys(required).map(name=>{
    try {const t=ocTable_(name==='MOVIMIENTOS_BANCARIOS'?'OC_FINANZAS_ID':'OC_MAESTROS_ID',name);
      const missing=required[name].filter(h=>t.headers.indexOf(h)<0);
      return {hoja:name,compatible:missing.length===0,faltan:missing};
    }catch(e){return {hoja:name,compatible:false,error:String(e.message)};}
  });
  return {compatible:results.every(r=>r.compatible),hojas:results,importacionPorPerfiles:typeof osImport_==='function',capitalYPrestamos:typeof osClassifyLinks_==='function',scrapersBancariosInstalados:false};
}

// Additive, repeatable preparation of the definitive design. Never relabels
// sample records, changes original bank values, or deletes historical columns.
function prepararEstructuraCaja(){
  const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Hay otro proceso en curso.');
  try {
    const defs={
      CONCEPTOS_CAJA:['concepto_id','nombre','categoria','naturaleza','tipo_costo','recurrente','operacion_auto','habilitado','version'],
      APORTES_CAPITAL_SOCIOS:['aporte_id','persona_id','movimiento_id','fecha','moneda','monto','estado'],
      PRESTAMOS:['prestamo_id','persona_id','empresa_id','sentido','fecha_inicio','fecha_vencimiento','moneda','principal_pactado','tasa','estado'],
      MOVIMIENTOS_BANCARIOS:['concepto_id','concepto_nombre','concepto_version','categoria','naturaleza','tipo_costo','recurrente','operacion_auto','vehiculo_id','estado_clasificacion','perfil_id','perfil_version','fuente_fila','origen_json','prestamo_id','componente_prestamo','aporte_id']
    };
    Object.keys(defs).forEach(name=>{
      const book=SpreadsheetApp.openById(ocProperty_(name==='CONCEPTOS_CAJA'?'OC_MAESTROS_ID':'OC_FINANZAS_ID'));
      let sheet=book.getSheetByName(name);
      if(!sheet){if(name==='MOVIMIENTOS_BANCARIOS')throw Error('No se encontró la tabla de movimientos.');sheet=book.insertSheet(name);}
      const width=sheet.getLastColumn(),headers=width?sheet.getRange(1,1,1,width).getValues()[0].map(String):[];
      const nonempty=headers.filter(Boolean);if(new Set(nonempty).size!==nonempty.length)throw Error('Encabezados duplicados en '+name);
      const missing=defs[name].filter(h=>headers.indexOf(h)<0);
      if(missing.length){const total=width+missing.length;if(total>sheet.getMaxColumns())sheet.insertColumnsAfter(sheet.getMaxColumns(),total-sheet.getMaxColumns());sheet.getRange(1,width+1,1,missing.length).setValues([missing]);}
    });
    SpreadsheetApp.flush();return revisarEstructuraCaja();
  } finally {lock.releaseLock();}
}


// Oportunicars — Sistema de Gestión. Business data stays in Google.
const OC_SYSTEM_TABLES={
 CONTROLES_SALDO:{book:'OC_FINANZAS_ID',key:'control_id',fields:['control_id','cuenta_id','fecha','saldo_observado','saldo_esperado_al_guardar','diferencia_al_guardar','pendientes_al_guardar']},
 VEHICULOS:{book:'OC_MAESTROS_ID',key:'vehiculo_id',fields:['vehiculo_id','patente','marca','modelo','anio']},
 AUTOS_OPERACION:{book:'OC_OPERACIONES_ID',key:'vehiculo_id',fields:['vehiculo_id','modalidad','fecha_ingreso','estado_auto','costo_compra','fecha_venta','precio_venta','comision_consignacion','notas']},
 ACTIVIDADES_AUTOS:{book:'OC_OPERACIONES_ID',key:'actividad_id',fields:['actividad_id','vehiculo_id','fecha','tipo','descripcion','dias','costo','estado']},
 COSTOS_FIJOS:{book:'OC_FINANZAS_ID',key:'costo_fijo_id',fields:['costo_fijo_id','nombre','concepto_id','monto_mensual','dia_pago','habilitado']},
 PROYECCIONES:{book:'OC_FINANZAS_ID',key:'proyeccion_id',fields:['proyeccion_id','fecha','direccion','tipo','descripcion','vehiculo_id','monto']},
 PRESTAMOS:{book:'OC_FINANZAS_ID',key:'prestamo_id',fields:['prestamo_id','nombre','sentido','saldo_inicial','fecha_saldo','fecha_vencimiento']},
 APORTES_CAPITAL_SOCIOS:{book:'OC_FINANZAS_ID',key:'aporte_id',fields:['aporte_id','socio','movimiento_id','fecha','moneda','monto','estado']},
 PERFILES_IMPORTACION:{book:'OC_CONTROL_ID',key:'perfil_id',fields:['perfil_id','nombre','cuenta_id','version','mapeo_json','modo_importe','formato_fecha','estado_efectivo','habilitado']},
 AUDITORIA_SISTEMA:{book:'OC_CONTROL_ID',key:'evento_id',fields:['evento_id','fecha','actor_id','accion','tabla','registro_id','detalle']}
};
const OC_META=['ambiente','estado_registro','version','created_at','created_by','updated_at','updated_by'];
function osHeaders_(name){return Array.from(new Set(OC_SYSTEM_TABLES[name].fields.concat(OC_META)));}
function osTable_(name){if(!OC_SYSTEM_TABLES[name])throw Error('Tabla no permitida.');return ocTable_(OC_SYSTEM_TABLES[name].book,name);}
function osDate_(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;}
function osClean_(r){const x={};Object.keys(r).forEach(k=>{if(k!=='_row')x[k]=r[k] instanceof Date?Utilities.formatDate(r[k],'America/Santiago','yyyy-MM-dd'):r[k];});return x;}
function osRows_(name){return osTable_(name).rows.filter(ocProd_).map(osClean_);}
function osFinance_(actor){return actor.manage||actor.role==='finanzas';}
function osData_(actor){
 const financial=true;
 const d={inventory:ocTable_('OC_MAESTROS_ID','VEHICULOS').rows.filter(ocProd_).map(osClean_),operations:osRows_('AUTOS_OPERACION'),activities:osRows_('ACTIVIDADES_AUTOS'),movements:ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').rows.filter(ocProd_).map(osClean_),accounts:ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS').rows.filter(ocProd_).map(osClean_),fixed:financial?osRows_('COSTOS_FIJOS'):[],forecasts:financial?osRows_('PROYECCIONES'):[],loans:financial?osRows_('PRESTAMOS'):[]};
 const checks=SpreadsheetApp.openById(ocProperty_('OC_FINANZAS_ID')).getSheetByName('CONTROLES_SALDO');
 d.balanceChecks=checks?osRows_('CONTROLES_SALDO'):[];
 d.companyStart=PropertiesService.getScriptProperties().getProperty('OC_FECHA_CREACION')||'';
 const today=Utilities.formatDate(new Date(),'America/Santiago','yyyy-MM-dd');
 const result=OCSystemCore.reports(d,today);
 return {inventory:d.inventory,operations:d.operations,activities:d.activities,fixed:d.fixed,forecasts:d.forecasts,loans:d.loans,accounts:financial?d.accounts:[],canFinance:financial,report:financial?result:{today,cars:result.cars,unclassified:result.unclassified},links:{forecasts:osRows_('PROYECCIONES').map(f=>({proyeccion_id:f.proyeccion_id,fecha:f.fecha,direccion:f.direccion,descripcion:f.descripcion,vehiculo_id:f.vehiculo_id})),loans:osRows_('PRESTAMOS').map(l=>({prestamo_id:l.prestamo_id,nombre:l.nombre}))},sync:PropertiesService.getScriptProperties().getProperty('OC_CLAXO_LAST_SYNC')||null};
}
function osEnsure_(book,name,headers){
 let sheet=book.getSheetByName(name);if(!sheet)sheet=book.insertSheet(name);
 const width=sheet.getLastColumn(),old=width?sheet.getRange(1,1,1,width).getValues()[0].map(String):[];
 if(new Set(old.filter(Boolean)).size!==old.filter(Boolean).length)throw Error('Encabezados duplicados: '+name);
 const extra=headers.filter(h=>old.indexOf(h)<0);
 if(extra.length){const end=width+extra.length;if(sheet.getMaxColumns()<end)sheet.insertColumnsAfter(sheet.getMaxColumns(),end-sheet.getMaxColumns());sheet.getRange(1,width+1,1,extra.length).setValues([extra]);}
 sheet.setFrozenRows(1);return sheet;
}
function prepararSistemaOportunicars(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Sistema ocupado.');
 try {
  Object.keys(OC_SYSTEM_TABLES).forEach(n=>osEnsure_(SpreadsheetApp.openById(ocProperty_(OC_SYSTEM_TABLES[n].book)),n,osHeaders_(n)));
  const masters=SpreadsheetApp.openById(ocProperty_('OC_MAESTROS_ID')),finance=SpreadsheetApp.openById(ocProperty_('OC_FINANZAS_ID'));
  osEnsure_(masters,'VEHICULOS',['claxo_estado','claxo_presente','claxo_actualizado_at','precio_publicado','imagen_url']);
  osEnsure_(masters,'CONCEPTOS_CAJA',['concepto_id','nombre','categoria','naturaleza','tipo_costo','recurrente','operacion_auto','habilitado','version']);
  osEnsure_(finance,'MOVIMIENTOS_BANCARIOS',['concepto_id','concepto_nombre','concepto_version','categoria','naturaleza','tipo_costo','recurrente','operacion_auto','vehiculo_id','estado_clasificacion','perfil_id','perfil_version','fuente_fila','origen_json','prestamo_id','componente_prestamo','aporte_id','actividad_id','proyeccion_id','socio','estado_importacion']);
  const concepts=ocTable_('OC_MAESTROS_ID','CONCEPTOS_CAJA');
  [['TRANSFERENCIA','Transferencia entre cuentas','TRANSFERENCIA'],['APORTE_CAPITAL','Aporte de capital de socio','APORTE_CAPITAL'],['PRESTAMO','Préstamo: principal o interés','PRESTAMO']].forEach(x=>{if(!concepts.rows.some(c=>c.concepto_id===x[0]))ocPatchRow_(concepts,concepts.sheet.getLastRow()+1,{concepto_id:x[0],nombre:x[1],categoria:x[2],naturaleza:x[2],tipo_costo:'NO_APLICA',recurrente:'NO',operacion_auto:'',habilitado:'SI',version:1});});
  SpreadsheetApp.flush();return {ok:true,estructura:revisarEstructuraCaja(),tablas:Object.keys(OC_SYSTEM_TABLES)};
 }finally{lock.releaseLock();}
}
function osAudit_(actor,action,table,id,detail){
 const t=osTable_('AUDITORIA_SISTEMA');
 ocPatchRow_(t,t.sheet.getLastRow()+1,{evento_id:Utilities.getUuid(),fecha:new Date().toISOString(),actor_id:actor.id,accion:action,tabla:table,registro_id:id,detalle:JSON.stringify(detail).slice(0,15000),ambiente:'PRODUCCION',estado_registro:'ACTIVO'});
}
function osSave_(p,actor){
 const table=p.table,allowed=['VEHICULOS','AUTOS_OPERACION','ACTIVIDADES_AUTOS','COSTOS_FIJOS','PROYECCIONES','PRESTAMOS','APORTES_CAPITAL_SOCIOS'];
 if(allowed.indexOf(table)<0)throw Error('Registro no permitido.');
 if(['VEHICULOS','AUTOS_OPERACION','ACTIVIDADES_AUTOS','PROYECCIONES','PRESTAMOS'].indexOf(table)<0&&!osFinance_(actor))throw Error('Se requiere acceso financiero.');
 const def=OC_SYSTEM_TABLES[table],input=p.record||{},patch={};
 def.fields.forEach(k=>{const v=input[k]===undefined?'':input[k];if(!['string','number'].includes(typeof v)||String(v).length>2000)throw Error('Valor inválido: '+k);patch[k]=typeof v==='string'?v.trim():v;});
 const id=patch[def.key]||p.requestId;if(typeof id!=='string'||!/^[\w-]{1,100}$/.test(id))throw Error('Identificador inválido.');patch[def.key]=id;
 ['fecha','fecha_ingreso','fecha_venta','fecha_saldo','fecha_vencimiento'].forEach(k=>{if(patch[k]&&!osDate_(patch[k]))throw Error('Fecha inválida: '+k);});
 ['costo_compra','precio_venta','comision_consignacion','costo','dias','monto_mensual','monto','saldo_inicial','dia_pago'].forEach(k=>{if(patch[k]!==undefined&&patch[k]!==''){const v=Number(patch[k]);if(!Number.isSafeInteger(v)||v<0)throw Error('Importe o cantidad inválida: '+k);patch[k]=v;}});
 const enums={modalidad:['PROPIO','CONSIGNADO'],estado_auto:['PREPARACION','DISPONIBLE','RESERVADO','VENDIDO','RETIRADO'],tipo:table==='ACTIVIDADES_AUTOS'?['ESTACIONAMIENTO','ARREGLO','LIMPIEZA','FOTOS','OTRO']:['COBRO','PAGO','CUOTA_VENTA','INGRESO_ESPERADO','DEUDA','CONSIGNACION','GASTO_PREVISTO','SERVICIO_30_DIAS'],direccion:['ENTRADA','SALIDA'],sentido:['RECIBIDO','OTORGADO'],habilitado:['SI','NO'],estado:table==='APORTES_CAPITAL_SOCIOS'?['REGISTRADO','ANULADO']:['PENDIENTE','EN_CURSO','HECHO'],moneda:['CLP']};
 Object.keys(enums).forEach(k=>{if(patch[k]!==undefined&&patch[k]!==''&&enums[k].indexOf(patch[k])<0)throw Error('Opción inválida: '+k);});
 const required={VEHICULOS:['patente','marca','modelo'],AUTOS_OPERACION:['modalidad','fecha_ingreso','estado_auto'],ACTIVIDADES_AUTOS:['vehiculo_id','fecha','tipo','estado'],COSTOS_FIJOS:['nombre','monto_mensual','dia_pago','habilitado'],PROYECCIONES:['fecha','direccion','tipo','descripcion','monto'],PRESTAMOS:['nombre','sentido','saldo_inicial','fecha_saldo'],APORTES_CAPITAL_SOCIOS:['socio','fecha','monto']}[table];
 if(table==='APORTES_CAPITAL_SOCIOS'){patch.moneda=patch.moneda||'CLP';patch.estado=patch.estado||'REGISTRADO';}
 required.forEach(k=>{if(patch[k]==='')throw Error('Completa '+k);});
 if(patch.dia_pago!==undefined&&(patch.dia_pago<1||patch.dia_pago>28))throw Error('Día de pago entre 1 y 28.');
 if(table!=='VEHICULOS'&&patch.vehiculo_id&&ocInventory_().filter(v=>v.id===String(patch.vehiculo_id)).length!==1)throw Error('Auto no encontrado.');
 if(table==='AUTOS_OPERACION'&&patch.estado_auto==='VENDIDO'&&(!patch.fecha_venta||patch.precio_venta===''))throw Error('Completa fecha y precio de venta.');
 if(table==='VEHICULOS'&&ocInventory_().some(v=>v.id!==id&&v.patente.replace(/[^A-Z0-9]/gi,'').toUpperCase()===patch.patente.replace(/[^A-Z0-9]/gi,'').toUpperCase()))throw Error('La patente ya existe. Edita su ficha.');
 if(patch.fecha_venta&&patch.fecha_ingreso&&patch.fecha_venta<patch.fecha_ingreso)throw Error('La venta no puede preceder al ingreso.');
 if(table==='PROYECCIONES'&&patch.tipo==='CUOTA_VENTA'&&(patch.direccion!=='ENTRADA'||!patch.vehiculo_id))throw Error('Una cuota de venta requiere auto y entrada.');
 if(table==='PROYECCIONES'&&((patch.tipo==='COBRO'&&patch.direccion!=='ENTRADA')||(['PAGO','SERVICIO_30_DIAS','DEUDA','CONSIGNACION'].includes(patch.tipo)&&patch.direccion!=='SALIDA')))throw Error('El tipo debe coincidir con cobro o pago.');
 // Sheets devuelve IDs numéricos (p. ej. 103) como número: se comparan como texto para no crear filas duplicadas.
 const t=osTable_(table),matches=t.rows.filter(r=>ocProd_(r)&&String(r[def.key]).trim()===id);
 if(matches.length>1)throw Error('Identificador duplicado.');
 const prior=matches[0];if(Number(prior?prior.version:0)!==p.expectedVersion)throw Error('El registro cambió. Recarga antes de guardar.');
 const now=new Date().toISOString();Object.assign(patch,{ambiente:'PRODUCCION',estado_registro:'ACTIVO',version:(prior?Number(prior.version):0)+1,created_at:prior?prior.created_at:now,created_by:prior?prior.created_by:actor.id,updated_at:now,updated_by:actor.id});
 // Audit intent precedes mutation; records the requested action even on failure.
 osAudit_(actor,'SOLICITUD_GUARDAR',table,id,{antes:prior?osClean_(prior):null,despues:patch});
 ocPatchRow_(t,prior?prior._row:t.sheet.getLastRow()+1,patch);return patch;
}
function osAccountSave_(p,actor){
 if(!osFinance_(actor))throw Error('Acceso financiero requerido.');
 if(!Number.isSafeInteger(p.balance)||!osDate_(p.date))throw Error('Saldo o fecha inválidos.');
 const t=ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS'),rs=t.rows.filter(r=>r.cuenta_id===p.id&&ocProd_(r));if(rs.length!==1)throw Error('Cuenta no encontrada.');const r=rs[0],a=osClean_(r);
 if(Number(r.version)!==p.expectedVersion)throw Error('La cuenta cambió.');
 if(a.saldo_inicial!==''&&a.saldo_inicial!==null&&a.saldo_inicial!==undefined&&osDate_(a.fecha_saldo_inicial)){
  if(p.date<a.fecha_saldo_inicial)throw Error('La comprobación debe ser igual o posterior a la apertura.');
  if(typeof p.requestId!=='string'||!/^[\w-]{1,100}$/.test(p.requestId))throw Error('Identificador de comprobación inválido.');
  osEnsure_(SpreadsheetApp.openById(ocProperty_('OC_FINANZAS_ID')),'CONTROLES_SALDO',osHeaders_('CONTROLES_SALDO'));
  const checks=osTable_('CONTROLES_SALDO'),prior=checks.rows.find(c=>c.control_id===p.requestId);
  if(prior){if(prior.cuenta_id!==p.id||Number(prior.saldo_observado)!==p.balance||osClean_(prior).fecha!==p.date)throw Error('La comprobación ya existe con otros valores.');}
  const moves=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').rows.filter(ocProd_).map(osClean_);
  const reconciliation=OCFinanceCore.reconcile(a,moves,p.date,p.balance,OCSystemCore);
  if(!prior){const now=new Date().toISOString(),patch={control_id:p.requestId,cuenta_id:p.id,fecha:p.date,saldo_observado:p.balance,saldo_esperado_al_guardar:reconciliation.expected,diferencia_al_guardar:reconciliation.difference,pendientes_al_guardar:reconciliation.pending,ambiente:'PRODUCCION',estado_registro:'ACTIVO',version:1,created_at:now,created_by:actor.id,updated_at:now,updated_by:actor.id};osAudit_(actor,'COMPROBAR_SALDO','CONTROLES_SALDO',p.requestId,patch);ocPatchRow_(checks,checks.sheet.getLastRow()+1,patch);}
  return {reconciliation};
 }
 const patch={saldo_inicial:p.balance,fecha_saldo_inicial:p.date,version:Number(r.version)+1,updated_at:new Date().toISOString(),updated_by:actor.id};
 osAudit_(actor,'SOLICITUD_SALDO','CUENTAS_FINANCIERAS',p.id,{antes:osClean_(r),despues:patch});ocPatchRow_(t,r._row,patch);return patch;
}
function osDirection_(p,actor){
 if(['ENTRADA','SALIDA'].indexOf(p.direction)<0)throw Error('Selecciona ingreso o egreso.');
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),rows=t.rows.filter(r=>r.movimiento_id===p.id&&ocProd_(r));if(rows.length!==1)throw Error('Movimiento no encontrado.');const r=rows[0];
 if(Number(r.version||1)!==p.expectedVersion)throw Error('El movimiento cambió. Recarga antes de guardar.');
 if(['ENTRADA','SALIDA'].includes(r.direccion)&&r.direccion!==p.direction)throw Error('La dirección ya está registrada. Revisa la fuente bancaria antes de corregirla.');
 if(p.direction==='ENTRADA'&&['COSTO','GASTO'].includes(r.naturaleza)||p.direction==='SALIDA'&&r.naturaleza==='INGRESO')throw Error('La dirección contradice el concepto asignado.');
 const patch={direccion:p.direction,version:Number(r.version||1)+1,updated_at:new Date().toISOString(),updated_by:actor.id};
 osAudit_(actor,'DEFINIR_DIRECCION','MOVIMIENTOS_BANCARIOS',p.id,{antes:r.direccion,despues:p.direction});ocPatchRow_(t,r._row,patch);return ocMovement_(Object.assign({},r,patch),ocAccounts_());
}
function prepararAjustesFinancieros(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Sistema ocupado.');
 try{const sheet=osEnsure_(SpreadsheetApp.openById(ocProperty_('OC_FINANZAS_ID')),'CONTROLES_SALDO',osHeaders_('CONTROLES_SALDO'));sheet.getRange(1,1,1,osHeaders_('CONTROLES_SALDO').length).setFontWeight('bold').setBackground('#173E50').setFontColor('#FFFFFF');return {ok:true,hoja:'CONTROLES_SALDO',registros:sheet.getLastRow()-1};}finally{lock.releaseLock();}
}
function osClaxo_(){
 const response=UrlFetchApp.fetch('https://oportunicars.claxo.cl/api/vehicle/vehicles/search?companyId=6978be99650dbd3aa13a02c9',{method:'post',contentType:'application/json',payload:JSON.stringify({brand:null,model:null,year:null,maxKm:0,gasType:null,minPrice:null,maxPrice:null,city:null,sellerType:null,transmission:null,exteriorColor:null,interiorColor:null}),muteHttpExceptions:true,followRedirects:true});
 if(response.getResponseCode()!==200)throw Error('Claxo no respondió correctamente.');
 const rows=JSON.parse(response.getContentText());if(!Array.isArray(rows)||!rows.length||rows.length>5000)throw Error('Respuesta de stock vacía o inválida; inventario conservado.');
 const ids=new Set();rows.forEach(v=>{if(!v._id||ids.has(v._id)||v.companyId!=='6978be99650dbd3aa13a02c9'||typeof v.brand!=='string'||typeof v.model!=='string')throw Error('Claxo devolvió registros incompatibles.');ids.add(v._id);});
 const t=ocTable_('OC_MAESTROS_ID','VEHICULOS'),now=new Date().toISOString();let added=0,updated=0;
 rows.forEach(v=>{
  const matches=t.rows.filter(r=>r.vehiculo_id===v._id);if(matches.length>1)throw Error('Auto duplicado: '+v._id);const old=matches[0];
  const patch={vehiculo_id:v._id,patente:String(v.licensePlate||''),marca:v.brand,modelo:v.model,version_vehiculo:String(v.trim||''),anio:Number(v.year)||'',kilometraje:Number(v.kilometers)||0,color:String(v.exteriorColor||''),claxo_estado:String(v.status||''),claxo_presente:'SI',claxo_actualizado_at:now,precio_publicado:Number(v.price)||'',imagen_url:typeof v.image==='string'&&/^https:\/\//.test(v.image)?v.image:'',updated_at:now,updated_by:'SISTEMA_CLAXO',version:Number(old?old.version:0)+1};
  if(!old)Object.assign(patch,{ambiente:'PRODUCCION',estado_registro:'ACTIVO',origen:'API',calidad:'PENDIENTE_VERIFICACION',created_at:now,created_by:'SISTEMA_CLAXO'});
  ocPatchRow_(t,old?old._row:t.sheet.getLastRow()+1,patch);old?updated++:added++;
 });
 // Missing from public stock is not evidence of a sale. Keep history and costs.
 t.rows.filter(r=>ocProd_(r)&&!ids.has(r.vehiculo_id)).forEach(r=>ocPatchRow_(t,r._row,{claxo_presente:'NO',claxo_actualizado_at:now}));
 PropertiesService.getScriptProperties().setProperty('OC_CLAXO_LAST_SYNC',now);return {added,updated,total:rows.length,at:now};
}
function sincronizarStockClaxo(){const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Sincronización en curso.');try{return typeof osOficial_==='function'?osOficial_():osClaxo_();}finally{lock.releaseLock();}}
function activarSincronizacionClaxo(){const current=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='sincronizarStockClaxo');if(!current.length)ScriptApp.newTrigger('sincronizarStockClaxo').timeBased().everyHours(6).create();return {programada:true};}
function osClassifyLinks_(p,c,r,vehicle,actor){
 const patch={actividad_id:'',proyeccion_id:'',prestamo_id:'',componente_prestamo:'',socio:'',aporte_id:''};
 if(c.nature==='APORTE_CAPITAL'){
  if(r.direccion!=='ENTRADA'||!String(p.socio||'').trim())throw Error('El aporte requiere una entrada y nombre del socio.');
  patch.socio=String(p.socio).trim().slice(0,100);patch.aporte_id='APORTE-'+r.movimiento_id;
 }
 if(c.nature==='PRESTAMO'){
  const loans=osRows_('PRESTAMOS').filter(l=>l.prestamo_id===p.prestamoId);if(loans.length!==1)throw Error('Selecciona un préstamo registrado.');
  if(['DESEMBOLSO','AMORTIZACION','INTERES'].indexOf(p.loanComponent)<0)throw Error('Selecciona principal o interés.');
  const incoming=loans[0].sentido==='RECIBIDO'?p.loanComponent==='DESEMBOLSO':p.loanComponent!=='DESEMBOLSO';
  if(r.direccion!==(incoming?'ENTRADA':'SALIDA'))throw Error('Dirección incompatible con el préstamo.');
  patch.prestamo_id=p.prestamoId;patch.componente_prestamo=p.loanComponent;
 }
 if(p.activityId){const as=osRows_('ACTIVIDADES_AUTOS').filter(a=>a.actividad_id===p.activityId);if(as.length!==1||!vehicle||as[0].vehiculo_id!==vehicle||c.nature!=='COSTO')throw Error('La actividad debe corresponder al auto y costo.');patch.actividad_id=p.activityId;}
 if(p.forecastId){const fs=osRows_('PROYECCIONES').filter(f=>f.proyeccion_id===p.forecastId);if(fs.length!==1||fs[0].direccion!==r.direccion||fs[0].vehiculo_id&&fs[0].vehiculo_id!==vehicle)throw Error('Proyección incompatible.');patch.proyeccion_id=p.forecastId;}
 osAudit_(actor,'SOLICITUD_CLASIFICAR','MOVIMIENTOS_BANCARIOS',r.movimiento_id,{concepto:c.id,vinculos:patch,version_anterior:r.version});
 return patch;
}


function osMoney_(v){
 if(typeof v==='number')return Number.isSafeInteger(v)?v:null;
 let s=String(v===undefined||v===null?'':v).trim().replace(/CLP|\$|\s/g,'');if(!s)return null;
 if(/^\(.*\)$/.test(s))s='-'+s.slice(1,-1);
 if(/^-?\d{1,3}([.,]\d{3})+$/.test(s))s=s.replace(/[.,]/g,'');
 return /^[+-]?\d+$/.test(s)&&Number.isSafeInteger(Number(s))?Number(s):null;
}
function osBankDate_(v,format){
 let s=String(v||'').trim();if(format==='DD/MM/YYYY'){const m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!m)return '';s=m[3]+'-'+m[2]+'-'+m[1];}
 return osDate_(s)?s:'';
}
function osNormalizeBank_(row,profile){
 const map=JSON.parse(profile.mapeo_json);const get=k=>map[k]===undefined?'':row[map[k]];
 const errors=[];let amount=null,direction='',v=osMoney_(get('amount'));
 if(profile.modo_importe==='SIGNED'){if(v!==null&&v!==0){amount=Math.abs(v);direction=v>0?'ENTRADA':'SALIDA';}}
 else if(profile.modo_importe==='CREDIT_DEBIT'){
  const credit=osMoney_(get('credit')),debit=osMoney_(get('debit'));
  if((credit!==null&&credit<0)||(debit!==null&&debit<0)||(credit>0&&debit>0)||get('credit')!==''&&get('credit')!==undefined&&credit===null||get('debit')!==''&&get('debit')!==undefined&&debit===null)errors.push('Cargos/abonos incompatibles');
  else if(credit>0){amount=credit;direction='ENTRADA';}else if(debit>0){amount=debit;direction='SALIDA';}
 }else if(profile.modo_importe==='ABS_DIRECTION'){
  if(v!==null&&v>0)amount=v;const type=String(get('direction')||'').trim();const dirs=map.directionValues||{};direction=dirs[type]||'';
 }else throw Error('Modo de importe no configurado.');
 const day=osBankDate_(get('date'),profile.formato_fecha);if(!day)errors.push('Fecha por revisar');
 if(amount===null||!['ENTRADA','SALIDA'].includes(direction))errors.push('Importe o dirección por revisar');
 const state=String(get('state')||'');
 // No generic "approved" shortcut: a profile must explicitly identify the
 // effective ledger events. Payment-status exports must remain provisional.
 const effective=profile.estado_efectivo==='CARTOLA_EFECTIVA'||profile.estado_efectivo&&state===profile.estado_efectivo;
 if(!effective)errors.push('Efecto bancario por confirmar');
 return {fecha_operacion:day,fecha_original:String(get('date')||''),direccion:direction,monto:amount===null?'':amount,descripcion:String(get('description')||''),referencia:String(get('reference')||''),contraparte:String(get('counterparty')||''),operacion_origen_id:String(get('id')||''),estado_fuente:state,monto_bruto:osMoney_(get('gross'))===null?'':osMoney_(get('gross')),neto_informado:osMoney_(get('net'))===null?'':osMoney_(get('net')),comisiones:osMoney_(get('fee'))===null?'':osMoney_(get('fee')),saldo_cartola:osMoney_(get('balance'))===null?'':osMoney_(get('balance')),errors};
}
function osHash_(value){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');}
function osImport_(p,actor){
 if(!actor.manage)throw Error('Solo administración o gerencia puede importar fuentes.');
 if(!Array.isArray(p.rows)||!p.rows.length||p.rows.length>50||!/^[-\w]{1,100}$/.test(p.batch||''))throw Error('Lote inválido (máximo 50 filas).');
 if(p.offset!==undefined&&(!Number.isSafeInteger(p.offset)||p.offset<0||p.offset>10000000))throw Error('Posición de lote inválida.');
 const profiles=osTable_('PERFILES_IMPORTACION').rows.filter(r=>r.perfil_id===p.profileId&&r.habilitado==='SI'&&ocProd_(r));if(profiles.length!==1)throw Error('Perfil no habilitado.');const profile=profiles[0];
 if(Number(profile.version)!==p.profileVersion)throw Error('Cambió el perfil de importación.');
 const accounts=ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS').rows.filter(r=>r.cuenta_id===profile.cuenta_id&&ocProd_(r));if(accounts.length!==1||accounts[0].moneda!=='CLP')throw Error('Cuenta CLP no configurada.');
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS');let added=0,repeated=0,review=0;
 const normalized=p.rows.map((item,i)=>{
  if(!item||typeof item!=='object'||Array.isArray(item)||JSON.stringify(item).length>15000)throw Error('Fila inválida.');
  const x=osNormalizeBank_(item,profile),source=x.operacion_origen_id;
  const existingId=String(item._movimiento_id||'');
  const id=existingId&&t.rows.some(r=>r.movimiento_id===existingId&&r.cuenta_id===profile.cuenta_id)?existingId:'MOV-'+osHash_(profile.cuenta_id+'|'+(source?'ID|'+source:'LOTE|'+p.batch+'|'+(Number(p.offset||0)+i))).slice(0,40);
  const fingerprint=osHash_(JSON.stringify([profile.cuenta_id,x.fecha_operacion,x.monto,x.direccion,x.referencia,x.descripcion]));
  return {id,x,source,fingerprint,item,i};
 });
 normalized.forEach(({id,x,source,fingerprint,item,i})=>{
  if(t.rows.some(r=>r.movimiento_id===id)){repeated++;return;}
  const possible=!source&&t.rows.some(r=>r.hash_origen===fingerprint);if(possible)x.errors.push('Posible duplicado; revisar sin borrar');
  const now=new Date().toISOString(),patch=Object.assign({},x,{movimiento_id:id,cuenta_id:profile.cuenta_id,moneda:'CLP',hash_origen:fingerprint,ambiente:'PRODUCCION',estado_registro:'ACTIVO',origen:'IMPORTACION',version:1,created_at:now,created_by:actor.id,updated_at:now,updated_by:actor.id,lote_importacion_id:p.batch,perfil_id:profile.perfil_id,perfil_version:profile.version,fuente_fila:Number(p.offset||0)+i,origen_json:JSON.stringify(item),estado_importacion:x.errors.length?'POR_REVISAR':'CONFIRMADO',observacion:x.errors.join('; '),monto_confirmado:x.errors.length?'NO':'SI',incluir_en_saldo:x.errors.length?'NO':'SI',estado_clasificacion:'PENDIENTE',estado_conciliacion:'PENDIENTE',calidad:x.errors.length?'PENDIENTE_VERIFICACION':'CONFIRMADO'});
  delete patch.errors;ocPatchRow_(t,t.sheet.getLastRow()+1,patch);t.rows.push(patch);added++;if(x.errors.length)review++;
 });
 return {added,repeated,review};
}


const OS_BOOKS={
 OC_MAESTROS_ID:{id:'1c_SfT_ESWReisnyXKyXKFBSGw-y5Mom1ukn_M7KA23A',name:'OC_01_CONFIGURACION',keep:['VEHICULOS','USUARIOS','CUENTAS_FINANCIERAS','CONCEPTOS_CAJA']},
 OC_OPERACIONES_ID:{id:'1jBs8bVZOzw8srehFZevEVTsKjUuobRrHEEnU3RK8dUM',name:'OC_02_AUTOS_OPERACION',keep:['AUTOS_OPERACION','ACTIVIDADES_AUTOS']},
 OC_FINANZAS_ID:{id:'1uqHLceRUphLl1P_EH1ht089h6oSH_0mlvlSvPJ1QBAE',name:'OC_03_FINANZAS',keep:['MOVIMIENTOS_BANCARIOS','COSTOS_FIJOS','PROYECCIONES','PRESTAMOS','APORTES_CAPITAL_SOCIOS']},
 OC_ARCHIVO_ID:{id:'1fYDTZCg0C9Y1zBoD8VPuzKSwQkQxq346puxJ3vflqOQ',name:'OC_04_ARCHIVO',keep:[]},
 OC_CONTROL_ID:{id:'1nETErwPp3WdaxhnICpeWiFxk4_jnI2xgzRKx-WmcL74',name:'OC_05_CONTROL',keep:['PERFILES_IMPORTACION','AUDITORIA_SISTEMA']},
 OC_REPORTES_ID:{id:'1DqsoDGP60gpnPov6WBPWSmZiNMnnqtpww2Dqicj8UDg',name:'OC_06_REPORTES',keep:['RESUMEN','RESULTADO_AUTOS']}
};
function configurarSistema(){
 const props=PropertiesService.getScriptProperties();Object.keys(OS_BOOKS).forEach(k=>props.setProperty(k,OS_BOOKS[k].id));
 props.setProperties({OC_SUPABASE_URL:'https://lxyqosqgvkgjybgffdob.supabase.co',OC_SUPABASE_KEY:'sb_publishable_1J_TfuzcCqaqtDVDIaiLAw_uCufZXHC'});
 return {configurado:true};
}
function migrarSistemaDefinitivo(){
 configurarSistema();
 // Durable per-book backups BEFORE any structural or naming changes.
 const props=PropertiesService.getScriptProperties();
 Object.keys(OS_BOOKS).forEach(k=>{const key='OS_BACKUP_V3_'+k;if(!props.getProperty(key)){const f=DriveApp.getFileById(OS_BOOKS[k].id);const backup=f.makeCopy('RESPALDO_ANTES_SISTEMA_'+OS_BOOKS[k].name+'_'+new Date().toISOString());props.setProperty(key,backup.getId());}});
 prepararSistemaOportunicars();
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Otro proceso está en curso.');
 try {
  const remove=['CENTROS_COSTO','PRECIOS_HISTORICOS','PROSPECTOS','DOCUMENTOS_FINANCIEROS','PLAN_CUENTAS','ASIENTOS','ASIENTO_LINEAS','PERIODOS','MOVIMIENTOS_SOCIOS'];
  Object.keys(OS_BOOKS).forEach(k=>{
   const b=SpreadsheetApp.openById(OS_BOOKS[k].id),readme=osEnsure_(b,'SISTEMA',['OPORTUNICARS — SISTEMA DE GESTIÓN']);
   readme.getRange(2,1,5,1).setValues([['Fuente única de dinero: MOVIMIENTOS_BANCARIOS.'],['Clasificación en una fila; los reportes no se suman como movimientos.'],['Los datos históricos no se convierten en producción al renombrar.'],['Las pestañas anteriores se conservan ocultas salvo las eliminaciones aprobadas, respaldadas antes.'],['La autorización y el despliegue de la web son pasos distintos de esta migración.']]);
   readme.showSheet();remove.forEach(n=>{const s=b.getSheetByName(n);if(s)b.deleteSheet(s);});
   b.getSheets().forEach(s=>{if(s.getName()==='SISTEMA'||OS_BOOKS[k].keep.indexOf(s.getName())>=0)s.showSheet();else s.hideSheet();});
   b.rename(OS_BOOKS[k].name);
  });
  props.setProperty('OS_MIGRATION_VERSION','3');
  return {migrado:true,estructura:revisarEstructuraCaja(),respaldos:Object.keys(OS_BOOKS).map(k=>props.getProperty('OS_BACKUP_V3_'+k))};
 }finally{lock.releaseLock();}
}
function actualizarReportesSistema(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Otro proceso está en curso.');
 try {
  try{if(typeof ocAutoTransfers_==='function')ocAutoTransfers_();}catch(e){}
  const d=osData_({manage:true,role:'administrador'}),r=d.report,b=SpreadsheetApp.openById(ocProperty_('OC_REPORTES_ID'));
  const summary=osEnsure_(b,'RESUMEN',['fecha','indicador','valor','observacion']);
  const rows=[['Caja',r.cash],['Stock propio al costo',r.stock],['Cuotas por cobrar',r.receivable],['Deudas',r.debt],['Patrimonio estimado',r.patrimony],['Costos fijos mensuales',r.fixedMonthly]].map(x=>[r.today,x[0],x[1]===null?'':x[1],r.issues.join(' ')]);
  summary.getRange(2,1,rows.length,4).setValues(rows);
  const cars=osEnsure_(b,'RESULTADO_AUTOS',['vehiculo_id','auto','estado','modalidad','dias_stock','dias_estacionamiento','costo_compra','preparacion','costo_total','precio_venta','cobrado','resultado']);
  const data=r.cars.map(c=>[c.id,c.label,c.status,c.modality,c.days,c.parkingDays,c.purchase,c.preparation,c.cost,c.sale,c.income,c.result].map(v=>v===null?'':ocLiteral_(v)));
  if(cars.getLastRow()>1)cars.getRange(2,1,cars.getLastRow()-1,12).clearContent();if(data.length)cars.getRange(2,1,data.length,12).setValues(data);
  const moves=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').rows.filter(ocProd_).filter(m=>m.naturaleza==='APORTE_CAPITAL');
  const a=osTable_('APORTES_CAPITAL_SOCIOS');
  // Derived snapshot; financial totals always read the original movement.
  if(a.sheet.getLastRow()>1)a.sheet.getRange(2,1,a.sheet.getLastRow()-1,a.headers.length).clearContent();
  moves.forEach(m=>ocPatchRow_(a,a.sheet.getLastRow()+1,{aporte_id:m.aporte_id,socio:m.socio,movimiento_id:m.movimiento_id,fecha:m.fecha_operacion,moneda:m.moneda,monto:m.monto,estado:OCSystemCore.paid(m)?'CONFIRMADO':'POR_REVISAR',ambiente:'PRODUCCION',estado_registro:'ACTIVO'}));
  return {actualizado:true,fecha:r.today,autos:data.length,advertencias:r.issues};
 }finally{lock.releaseLock();}
}
function activarActualizacionesSistema(){activarSincronizacionClaxo();if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='actualizarReportesSistema'))ScriptApp.newTrigger('actualizarReportesSistema').timeBased().everyHours(1).create();return {claxo:'cada 6 horas',reportes:'cada hora'};}

function finalizarYVerificarSistema(){
 actualizarValidacionesSistema();
 console.log(JSON.stringify({estructura:revisarEstructuraCaja(),conteos:comprobarConexionCaja(),migracion:PropertiesService.getScriptProperties().getProperty('OS_MIGRATION_VERSION')}));
 console.log(JSON.stringify({stock:sincronizarStockClaxo()}));
 console.log(JSON.stringify({reportes:actualizarReportesSistema()}));
 console.log(JSON.stringify({actualizaciones:activarActualizacionesSistema()}));
}
function diagnosticarValidacionesStock(){
 const t=ocTable_('OC_MAESTROS_ID','VEHICULOS');
 console.log(JSON.stringify(t.sheet.getRange(2,1,1,t.headers.length).getDataValidations()[0].map((v,i)=>({campo:t.headers[i],criterio:v?String(v.getCriteriaType()):'',valores:v?v.getCriteriaValues().map(x=>String(x)):[]}))));
}

function actualizarValidacionesSistema(){
 // Imported Excel validations still point at the removed DEMO identifiers.
 // Relationships are checked by the authenticated API; audit actor IDs are text.
 Object.keys(OS_BOOKS).forEach(k=>{const b=SpreadsheetApp.openById(OS_BOOKS[k].id);OS_BOOKS[k].keep.forEach(name=>{const s=b.getSheetByName(name);if(!s||s.getLastColumn()===0)return;const headers=s.getRange(1,1,1,s.getLastColumn()).getValues()[0],rules=s.getRange(2,1,1,headers.length).getDataValidations()[0];rules.forEach((rule,i)=>{if(rule&&String(rule.getCriteriaType())==='VALUE_IN_LIST'&&JSON.stringify(rule.getCriteriaValues()).includes('DEMO-')){const col=s.getRange(2,i+1).getA1Notation();s.getRange(2,i+1,s.getMaxRows()-1,1).setDataValidation(SpreadsheetApp.newDataValidation().requireFormulaSatisfied('=OR('+col+'="",ISTEXT('+col+'))').setAllowInvalid(false).setHelpText('Identificador de producción; referencia verificada por el sistema.').build());}});});});
}


// Each bank owns an input sheet. Original columns stay intact. Only the shared
// ledger is used for balances. Profile mappings match the bank's actual export.
const OS_BANK_INPUTS={MERCADO_PAGO:'MERCADO PAGO',SCOTIABANK_PERSONAL:'SCOTIABANK PERSONAL',CAJA:'CAJA',BANCO_CHILE:'BANCO CHILE'};
function prepararEntradasBancos(){
 const b=SpreadsheetApp.openById(ocProperty_('OC_FINANZAS_ID'));
 Object.keys(OS_BANK_INPUTS).forEach(name=>{let s=b.getSheetByName(name);if(!s){s=b.insertSheet(name);s.getRange(1,1,1,6).setValues([['fecha','descripcion','abono','cargo','referencia','saldo']]);s.getRange('A1').setNote('Pega aquí los encabezados y filas de la cartola original. Puedes reemplazar estas columnas. Configura su correspondencia en PERFILES_IMPORTACION antes de importar.');s.setFrozenRows(1);}s.showSheet();});
 osEnsure_(SpreadsheetApp.openById(ocProperty_('OC_CONTROL_ID')),'PERFILES_IMPORTACION',osHeaders_('PERFILES_IMPORTACION').concat(['hoja_entrada','lote_entrada']));
 return {hojas:Object.keys(OS_BANK_INPUTS)};
}
function importarHojasBancos(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Importación en curso.');
 try{
 const profiles=osTable_('PERFILES_IMPORTACION').rows.filter(p=>ocProd_(p)&&p.habilitado==='SI'&&p.hoja_entrada),b=SpreadsheetApp.openById(ocProperty_('OC_FINANZAS_ID')),out=[];
 profiles.forEach(p=>{if(!Object.hasOwn(OS_BANK_INPUTS,p.hoja_entrada))throw Error('Hoja no permitida.');if(!/^[-\w]{1,100}$/.test(p.lote_entrada||''))throw Error('Define lote_entrada para '+p.hoja_entrada);const s=b.getSheetByName(p.hoja_entrada),data=s.getDataRange().getValues(),heads=data.shift().map(String);if(new Set(heads).size!==heads.length)throw Error('Encabezados repetidos en '+p.hoja_entrada);const rows=data.map(row=>Object.fromEntries(heads.map((h,i)=>[h,row[i] instanceof Date?Utilities.formatDate(row[i],'America/Santiago',p.formato_fecha==='DD/MM/YYYY'?'dd/MM/yyyy':'yyyy-MM-dd'):row[i]]))).filter(row=>Object.values(row).some(v=>v!==''));for(let i=0;i<rows.length;i+=50)out.push({hoja:p.hoja_entrada,...osImport_({profileId:p.perfil_id,profileVersion:Number(p.version),rows:rows.slice(i,i+50),offset:i,batch:p.lote_entrada},{manage:true,id:'IMPORTACION_HOJAS'})});});return out;
 }finally{lock.releaseLock();}
}
function actualizarSistemaV4(){
 prepararSistemaOportunicars();console.log(JSON.stringify(prepararEntradasBancos()));console.log(JSON.stringify(poblarFuentesBancariasExistentes()));
 const props=PropertiesService.getScriptProperties();props.setProperty('OS_MIGRATION_VERSION','4');if(!props.getProperty('OC_FECHA_CREACION'))props.setProperty('OC_FECHA_CREACION','2025-10-01');
 console.log(JSON.stringify(actualizarReportesSistema()));
}
function poblarFuentesBancariasExistentes(){
 const b=SpreadsheetApp.openById(ocProperty_('OC_FINANZAS_ID')),accounts=ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS').rows.filter(ocProd_),moves=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').rows.filter(ocProd_);
 const result=[];
 Object.keys(OS_BANK_INPUTS).forEach(name=>{const s=b.getSheetByName(name);if(s.getLastRow()>1){result.push({hoja:name,conservada:true});return;}const account=accounts.find(a=>String(a.nombre).trim().toUpperCase()===OS_BANK_INPUTS[name]);if(!account)return;const rows=moves.filter(m=>m.cuenta_id===account.cuenta_id).map(m=>{let raw={};try{raw=JSON.parse(m.origen_json||'{}');}catch(e){}if(!raw||Array.isArray(raw)||typeof raw!=='object')raw={};if(!Object.keys(raw).length)raw={fecha_original:m.fecha_original||m.fecha_operacion,descripcion:m.descripcion,monto_informado:m.monto,direccion:m.direccion,referencia:m.referencia};return {...raw,_movimiento_id:m.movimiento_id};});if(!rows.length)return;const headers=Array.from(new Set(rows.flatMap(Object.keys)));s.clearContents();if(s.getMaxColumns()<headers.length)s.insertColumnsAfter(s.getMaxColumns(),headers.length-s.getMaxColumns());s.getRange(1,1,1,headers.length).setValues([headers]);s.getRange(2,1,rows.length,headers.length).setValues(rows.map(r=>headers.map(h=>ocLiteral_(typeof r[h]==='object'?JSON.stringify(r[h]):r[h]===undefined?'':r[h]))));s.setFrozenRows(1);result.push({hoja:name,filas:rows.length});});return result;
}

function diagnosticarValidacionesStock(){
 const t=ocTable_('OC_MAESTROS_ID','VEHICULOS');
 console.log(JSON.stringify(t.sheet.getRange(2,1,1,t.headers.length).getDataValidations()[0].map((v,i)=>({campo:t.headers[i],criterio:v?String(v.getCriteriaType()):'',valores:v?v.getCriteriaValues().map(x=>String(x)):[]}))));
}

function actualizarValidacionesSistema(){
 // Imported Excel validations still point at the removed DEMO identifiers.
 // Relationships are checked by the authenticated API; audit actor IDs are text.
 Object.keys(OS_BOOKS).forEach(k=>{const b=SpreadsheetApp.openById(OS_BOOKS[k].id);OS_BOOKS[k].keep.forEach(name=>{const s=b.getSheetByName(name);if(!s||s.getLastColumn()===0)return;const headers=s.getRange(1,1,1,s.getLastColumn()).getValues()[0],rules=s.getRange(2,1,1,headers.length).getDataValidations()[0];rules.forEach((rule,i)=>{if(rule&&String(rule.getCriteriaType())==='VALUE_IN_LIST'&&JSON.stringify(rule.getCriteriaValues()).includes('DEMO-')){const col=s.getRange(2,i+1).getA1Notation();s.getRange(2,i+1,s.getMaxRows()-1,1).setDataValidation(SpreadsheetApp.newDataValidation().requireFormulaSatisfied('=OR('+col+'="",ISTEXT('+col+'))').setAllowInvalid(false).setHelpText('Identificador de producción; referencia verificada por el sistema.').build());}});});});
}



// ===== ../CorreoSistema.gs =====
// GENERADO por tools/build-correo-sistema.cjs desde system-core.js. No editar a mano.
// Copia privada del motor de reportes para el correo gerencial (OCMailSystemCore).
var OC_MAIL_SYS_ROOT={};
(function(root){
'use strict';
const n=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v?v:null;
const paid=m=>m.monto_confirmado==='SI'&&m.incluir_en_saldo==='SI'&&['ENTRADA','SALIDA'].includes(m.direccion)&&n(m.monto)!==null&&Number(m.monto)>=0;
// Dirección efectiva: la registrada o, si falta, la que implica el concepto asignado (costo/gasto = salida, ingreso = entrada).
const dirOf=m=>['ENTRADA','SALIDA'].includes(m.direccion)?m.direccion:(['COSTO','GASTO'].includes(m.naturaleza)?'SALIDA':m.naturaleza==='INGRESO'?'ENTRADA':'');
// Movimiento utilizable para costos y márgenes por auto aunque su importe siga «por confirmar» (los saldos de cuenta sí exigen confirmación).
const usable=m=>n(m.monto)!==null&&Number(m.monto)>=0&&dirOf(m)!=='';
// Desde la fecha de arranque de la caja cuadrada un movimiento solo mueve el saldo si está completo: concepto y, si es de auto, el auto.
const complete=(m,from)=>!from||!(m.fecha_operacion>from)||(!!m.concepto_id&&(!m.operacion_auto||!!m.vehiculo_id));
const active=r=>r.estado_registro!=='ANULADO'&&(!r.ambiente||r.ambiente==='PRODUCCION');
// Movimiento real del banco (Mercado Pago marca rechazados o anulados que nunca movieron plata).
const live=m=>!/^(rejected|cancelled|refunded|charged_back)$/i.test(String(m.estado_fuente||''));
// Sin clasificar: sin concepto. Se suman aparte para que salten a la vista en los resúmenes (no cuentan en saldos ni resultados).
// Flujo bruto: todo lo que entró y salió del banco por mes, sin importar clasificación (solo excluye anulados y rechazados).
function gross(movements,today){const by={};(movements||[]).filter(active).filter(live).forEach(m=>{if(n(m.monto)===null||Number(m.monto)<0||!date(m.fecha_operacion)||m.fecha_operacion>today)return;const e=by[m.fecha_operacion.slice(0,7)]=by[m.fecha_operacion.slice(0,7)]||{in:0,out:0};if(m.direccion==='ENTRADA')e.in+=Number(m.monto);else if(m.direccion==='SALIDA')e.out+=Number(m.monto);});return by;}
function unclassified(movements,today){
 const rows=(movements||[]).filter(active).filter(live).filter(m=>!m.concepto_id&&n(m.monto)!==null&&Number(m.monto)>=0&&(!date(m.fecha_operacion)||m.fecha_operacion<=today));
 const pick=dir=>{const x=rows.filter(m=>dir?m.direccion===dir:!['ENTRADA','SALIDA'].includes(m.direccion));return {count:x.length,sum:x.reduce((t,m)=>t+Number(m.monto),0)};};
 const byMonth={};rows.forEach(m=>{const k=date(m.fecha_operacion)?m.fecha_operacion.slice(0,7):'';if(!k)return;const e=byMonth[k]=byMonth[k]||{in:0,out:0};if(m.direccion==='ENTRADA')e.in+=Number(m.monto);else if(m.direccion==='SALIDA')e.out+=Number(m.monto);});
 return {in:pick('ENTRADA'),out:pick('SALIDA'),none:pick(''),byMonth};
}
function reports(d,today){
 const sid=r=>r.vehiculo_id===undefined||r.vehiculo_id===null||r.vehiculo_id===''?r:{...r,vehiculo_id:String(r.vehiculo_id).trim()};
 const moves=d.movements.filter(active).map(sid),confirmed=moves.filter(paid).filter(m=>date(m.fecha_operacion)&&m.fecha_operacion<=today),counted=moves.filter(usable).filter(m=>!date(m.fecha_operacion)||m.fecha_operacion<=today).map(m=>({...m,direccion:dirOf(m)})),activities=d.activities.filter(active).map(sid),ops=d.operations.filter(active).map(sid);
 const accountRows=d.accounts.filter(active).map(a=>{
  const opening=n(a.saldo_inicial),cut=date(a.fecha_saldo_inicial),rows=confirmed.filter(m=>m.cuenta_id===a.cuenta_id&&date(m.fecha_operacion)&&cut&&m.fecha_operacion>cut&&m.fecha_operacion<=today&&complete(m,d.strictFrom));
  return {id:a.cuenta_id,name:a.nombre,balance:opening===null||!cut?null:opening+rows.reduce((s,m)=>s+(m.direccion==='ENTRADA'?1:-1)*Number(m.monto),0)};
 });
 // Estacionamiento: sobre N días de inventario se suma (días − N) × valor por día (Configuración).
 const pset=d.settings||{},pDays=Number.isFinite(Number(pset.parkingDays))&&pset.parkingDays!==''&&pset.parkingDays!==null?Number(pset.parkingDays):30,pRate=Number.isFinite(Number(pset.parkingRate))&&pset.parkingRate!==''&&pset.parkingRate!==null?Number(pset.parkingRate):1;
 const cars=d.inventory.filter(active).map(sid).map(v=>{
  const o=ops.find(x=>x.vehiculo_id===v.vehiculo_id)||{},ms=counted.filter(m=>m.vehiculo_id===v.vehiculo_id),as=activities.filter(a=>a.vehiculo_id===v.vehiculo_id);
  // Todo sale de la caja asignada al auto: compra (o pago al dueño en consignados), costos y cobros de venta.
  const purchases=ms.filter(m=>m.operacion_auto==='COMPRA'&&m.direccion==='SALIDA'),purchase=purchases.length?purchases.reduce((s,m)=>s+Number(m.monto),0):n(o.costo_compra);
  const preparation=ms.filter(m=>m.naturaleza==='COSTO'&&m.operacion_auto!=='COMPRA'&&m.operacion_auto!=='VENTA').reduce((s,m)=>s+Number(m.monto),0)+as.reduce((s,a)=>s+Math.max(0,(n(a.costo)||0)-ms.filter(m=>m.actividad_id===a.actividad_id&&m.naturaleza==='COSTO'&&m.operacion_auto!=='COMPRA').reduce((sum,m)=>sum+Number(m.monto),0)),0);
  const saleMoves=ms.filter(m=>m.operacion_auto==='VENTA'&&m.direccion==='ENTRADA'),income=saleMoves.reduce((s,m)=>s+Number(m.monto),0);
  const saleDateCaja=saleMoves.map(m=>m.fecha_operacion).sort().pop()||'';
  const soldFicha=o.estado_auto==='VENDIDO',sold=soldFicha||(income>0&&o.estado_auto!=='RETIRADO'),sale=income>0?income:n(o.precio_venta),own=o.modalidad==='PROPIO';
  // Día de venta = último día que entró dinero por la venta (caja). Ingreso = ficha o, si falta, la primera compra asignada.
  const saleDate=saleDateCaja||(date(o.fecha_venta)?o.fecha_venta:'');
  const firstPurchase=purchases.map(m=>m.fecha_operacion).filter(date).sort()[0]||'';
  const entryDate=date(o.fecha_ingreso)?o.fecha_ingreso:firstPurchase,entryInferred=!date(o.fecha_ingreso)&&!!firstPurchase;
  const end=sold&&date(saleDate)?saleDate:today;
  const days=date(entryDate)?Math.max(0,Math.floor((Date.parse(end)-Date.parse(entryDate))/86400000)):null;
  const parking=o.estado_auto!=='RETIRADO'&&days!==null&&days>pDays?(days-pDays)*pRate:0;
  const cost=own&&purchase!==null?purchase+preparation+parking:null;
  // Margen = venta cobrada − compra (o pago al dueño) − costos. En consignados ese margen es la comisión, aunque no se cobre explícita.
  const result=sold&&sale!==null&&purchase!==null?sale-purchase-preparation-parking:null;
  const margin=result!==null&&sale>0?result/sale*100:null;
  const salePending=sold&&!soldFicha;
  const unconfirmed=ms.filter(m=>!paid(m)).length,lines=ms.map(m=>({id:m.movimiento_id,date:date(m.fecha_operacion)||'',text:String(m.descripcion||m.referencia||'Movimiento'),amount:Number(m.monto),dir:m.direccion,op:m.operacion_auto||'',concept:m.concepto_nombre||'',confirmed:paid(m)})).sort((a,b)=>a.date.localeCompare(b.date));
  return {id:v.vehiculo_id,listPrice:n(v.precio_publicado),lines,unconfirmed,hasFicha:!!o.vehiculo_id,label:[v.patente,v.marca,v.modelo].filter(Boolean).join(' · '),status:sold?'VENDIDO':(o.estado_auto||'POR_REVISAR'),modality:o.modalidad||'POR_DEFINIR',days,parkingDays:days,entryDate,entryInferred,saleDate,activities:as.length,repairs:as.filter(a=>a.tipo==='ARREGLO').length,purchase,preparation,parking,parkingFree:pDays,parkingRate:pRate,cost,sale,income,sold,result,margin,commission:o.modalidad==='CONSIGNADO'?result:null,salePending,saleDateCaja};
 });
 const pending=d.forecasts.filter(active).map(f=>{
  const settled=confirmed.filter(m=>m.proyeccion_id===f.proyeccion_id&&m.direccion===f.direccion).reduce((s,m)=>s+Number(m.monto),0);
  return {...f,pending:Math.max(0,(n(f.monto)||0)-settled)};
 });
 const receivable=pending.filter(f=>f.direccion==='ENTRADA'&&f.tipo!=='INGRESO_ESPERADO').reduce((s,f)=>s+f.pending,0);
 const obligations=pending.filter(f=>f.direccion==='SALIDA'&&['DEUDA','CONSIGNACION','SERVICIO_30_DIAS'].includes(f.tipo)).reduce((s,f)=>s+f.pending,0);
 const loans=d.loans.filter(active).map(l=>{
  const base=n(l.saldo_inicial),cut=date(l.fecha_saldo),rows=confirmed.filter(m=>m.prestamo_id===l.prestamo_id&&cut&&date(m.fecha_operacion)&&m.fecha_operacion>cut&&m.fecha_operacion<=today);
  return {...l,balance:base===null||!cut?null:base+rows.reduce((s,m)=>s+(m.componente_prestamo==='DESEMBOLSO'?Number(m.monto):m.componente_prestamo==='AMORTIZACION'?-Number(m.monto):0),0)};
 });
 const issues=[];
 if(!accountRows.length||accountRows.some(a=>a.balance===null))issues.push('Faltan saldos iniciales y fechas de corte de cuentas.');
 if(moves.some(m=>!paid(m)))issues.push('Hay movimientos bancarios sin importe o dirección confirmados.');
 if(moves.filter(paid).some(m=>!date(m.fecha_operacion)))issues.push('Hay movimientos confirmados sin fecha válida.');
 if(cars.some(c=>!c.sold&&(c.modality==='POR_DEFINIR'||c.modality==='PROPIO'&&c.cost===null)))issues.push('Falta modalidad o costo de compra de autos en stock.');
 if(loans.some(l=>l.balance===null||l.balance<0))issues.push('Revisar saldos iniciales o amortizaciones de préstamos.');
 const cash=accountRows.some(a=>a.balance===null)||!accountRows.length?null:accountRows.reduce((s,a)=>s+a.balance,0);
 const stock=cars.some(c=>!c.sold&&c.status!=='RETIRADO'&&(c.modality==='POR_DEFINIR'||c.modality==='PROPIO'&&c.cost===null))?null:cars.filter(c=>!c.sold&&c.status!=='RETIRADO'&&c.modality==='PROPIO').reduce((s,c)=>s+(c.cost||0),0);
 const loanDebt=loans.filter(l=>l.sentido==='RECIBIDO').reduce((s,l)=>s+(l.balance||0),0),loanAsset=loans.filter(l=>l.sentido==='OTORGADO').reduce((s,l)=>s+(l.balance||0),0);
 const fixed=fixedFromCaja(confirmed,today);
 // Capital de los socios = lo registrado en la caja con concepto de aporte de capital (aunque el importe siga por confirmar).
 const inCash=counted.filter(m=>m.naturaleza==='APORTE_CAPITAL'&&m.direccion==='ENTRADA');
 const socioOf=m=>{const t=String(m.socio||'').trim()||String(m.descripcion||'').trim();return t?t.toLowerCase().replace(/(^|\s)\S/g,x=>x.toUpperCase()):'Sin socio';};
 const bySocio={};inCash.forEach(m=>{const k=socioOf(m);bySocio[k]=(bySocio[k]||0)+Number(m.monto);});
 const capital={total:inCash.reduce((s,m)=>s+Number(m.monto),0),bySocio};
 const month=today.slice(0,7),monthMoves=confirmed.filter(m=>String(m.fecha_operacion).slice(0,7)===month);
 const dashboard=analytics(d,today,cars,confirmed,accountRows,counted);
 const reconciliation=reconcile(d,today),warnings=reconciliation.filter(x=>x.status==='DESCUADRE').map(x=>x.name+': falta un flujo por '+Math.abs(x.diff)+' ('+(x.diff>0?'entrada':'salida')+').');
 return {dashboard,today,reconciliation,warnings,accounts:accountRows,cars,forecasts:pending,loans,cash,stock,receivable,debt:obligations+loanDebt,loanAsset,capital,patrimony:issues.length?null:cash+stock+receivable+loanAsset-obligations-loanDebt,issues,fixedMonthly:fixed,projectedIncome:pending.filter(f=>f.direccion==='ENTRADA'&&String(f.fecha).slice(0,7)===month).reduce((s,f)=>s+f.pending,0),salesMonth:ops.filter(o=>o.estado_auto==='VENDIDO'&&String(o.fecha_venta).slice(0,7)===month).length,entries:monthMoves.filter(m=>m.direccion==='ENTRADA'&&m.naturaleza!=='TRANSFERENCIA').reduce((s,m)=>s+Number(m.monto),0),exits:monthMoves.filter(m=>m.direccion==='SALIDA'&&m.naturaleza!=='TRANSFERENCIA').reduce((s,m)=>s+Number(m.monto),0),unclassified:moves.filter(m=>!m.concepto_id).length};
}
function analytics(d,today,cars,confirmed,accounts,counted){
 const dates=[...(d.movements||[]).map(m=>m.fecha_operacion),...cars.map(c=>c.entryDate)].filter(date).filter(x=>x<=today).sort();
 const start=date(d.companyStart)||dates[0]||today;
 const months=[];for(let y=Number(start.slice(0,4)),m=Number(start.slice(5,7));y*12+m<=Number(today.slice(0,4))*12+Number(today.slice(5,7));m++){if(m>12){m=1;y++;}if(months.length>1200)break;months.push(y+'-'+String(m).padStart(2,'0'));}
 const un=unclassified(d.movements,today),gr=gross(d.movements,today);
 const history=months.map(month=>{const end=month===today.slice(0,7)?today:new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);const ms=confirmed.filter(m=>m.fecha_operacion.slice(0,7)===month&&m.naturaleza!=='TRANSFERENCIA'),cap=(counted||[]).filter(m=>date(m.fecha_operacion)&&m.fecha_operacion.slice(0,7)===month&&m.naturaleza==='APORTE_CAPITAL'&&m.direccion==='ENTRADA'),out=ms.filter(m=>m.direccion==='SALIDA');const sold=cars.filter(c=>c.sold&&c.saleDate.slice(0,7)===month);const balances=d.accounts.map(a=>{const cut=date(a.fecha_saldo_inicial),base=n(a.saldo_inicial);return !cut||base===null||end<cut?null:base+confirmed.filter(m=>m.cuenta_id===a.cuenta_id&&m.fecha_operacion>cut&&m.fecha_operacion<=end).reduce((s,m)=>s+(m.direccion==='ENTRADA'?1:-1)*Number(m.monto),0);});return {month,sales:sold.length,revenue:sold.some(c=>c.sale===null)?null:sold.reduce((s,c)=>s+c.sale,0),entries:ms.filter(m=>m.direccion==='ENTRADA').reduce((s,m)=>s+Number(m.monto),0),exits:out.reduce((s,m)=>s+Number(m.monto),0),business:ms.filter(m=>m.direccion==='ENTRADA'&&m.naturaleza!=='APORTE_CAPITAL').reduce((s,m)=>s+Number(m.monto),0),contributions:cap.reduce((s,m)=>s+Number(m.monto),0),fixedExits:out.filter(m=>m.tipo_costo==='FIJO').reduce((s,m)=>s+Number(m.monto),0),variableExits:out.filter(m=>m.tipo_costo!=='FIJO').reduce((s,m)=>s+Number(m.monto),0),balance:!balances.length||balances.some(x=>x===null)?null:balances.reduce((s,v)=>s+v,0),unIn:(un.byMonth[month]||{}).in||0,unOut:(un.byMonth[month]||{}).out||0,grossIn:(gr[month]||{}).in||0,grossOut:(gr[month]||{}).out||0,grossNet:((gr[month]||{}).in||0)-((gr[month]||{}).out||0)};});
 const sold=cars.filter(c=>c.sold).sort((a,b)=>b.saleDate.localeCompare(a.saleDate)),current=sold.filter(c=>c.saleDate.slice(0,7)===today.slice(0,7));
 const margins=current.map(c=>c.result!==null&&c.sale>0?c.result/c.sale*100:null);
 const expenses={};confirmed.filter(m=>m.direccion==='SALIDA'&&m.naturaleza==='GASTO').forEach(m=>{const k=m.categoria||'Sin categoría';expenses[k]=(expenses[k]||0)+Number(m.monto);});
 const states={};cars.filter(c=>!c.sold&&c.status!=='RETIRADO').forEach(c=>{const k=c.modality==='CONSIGNADO'?'CONSIGNADO':c.status;states[k]=(states[k]||0)+1;});
 return {start,companyStartKnown:!!date(d.companyStart),history,unclassified:{in:un.in,out:un.out,none:un.none},stockCount:cars.filter(c=>!c.sold&&c.status!=='RETIRADO').length,revenue:current.some(c=>c.sale===null)?null:current.reduce((s,c)=>s+c.sale,0),profit:current.filter(c=>c.result!==null).reduce((s,c)=>s+c.result,0),profitMissing:current.filter(c=>c.result===null).length,profitSales:current.filter(c=>c.result!==null).reduce((s,c)=>s+(c.sale||0),0),margin:!margins.length||margins.some(x=>x===null)?null:margins.reduce((s,x)=>s+x,0)/margins.length,lastSold:sold.slice(0,4),expenses,states,carExpenses:carExpenses(counted,today),pendingAccounts:d.accounts.map(a=>{const own=d.movements.filter(m=>active(m)&&m.cuenta_id===a.cuenta_id),noConcept=own.filter(m=>!m.concepto_id).length,carPending=own.filter(m=>m.concepto_id&&m.estado_clasificacion==='POR_ASIGNAR_AUTO').length;return {name:a.nombre,count:noConcept+carPending,noConcept,carPending};})};
}
const signed=m=>(m.direccion==='ENTRADA'?1:-1)*Number(m.monto);
const monthOf=v=>String(v).slice(0,7);
// Costos fijos = lo que la caja ya clasificó como costo FIJO. Promedio de hasta 3 meses cerrados; si no hay, el mes en curso.
function fixedFromCaja(confirmed,today){
 const month=monthOf(today),by={};
 confirmed.filter(m=>m.direccion==='SALIDA'&&m.tipo_costo==='FIJO'&&m.naturaleza!=='TRANSFERENCIA').forEach(m=>{const k=monthOf(m.fecha_operacion);by[k]=(by[k]||0)+Number(m.monto);});
 const closed=Object.keys(by).filter(k=>k<month).sort().slice(-3);
 return closed.length?Math.round(closed.reduce((s,k)=>s+by[k],0)/closed.length):(by[month]||0);
}
// Costos asignados a un auto (lavado, combustible, fotos, publicación, arreglos…) sumados por concepto. Compra y venta no entran.
function carExpenses(confirmed,today){
 const month=monthOf(today),by={};
 confirmed.filter(m=>m.direccion==='SALIDA'&&m.vehiculo_id&&m.operacion_auto&&!['COMPRA','VENTA'].includes(m.operacion_auto)).forEach(m=>{
  const k=m.concepto_nombre||'Sin concepto',e=by[k]||(by[k]={name:k,total:0,month:0,count:0,cars:new Set()});
  e.total+=Number(m.monto);e.count++;e.cars.add(m.vehiculo_id);if(monthOf(m.fecha_operacion)===month)e.month+=Number(m.monto);
 });
 return Object.values(by).map(e=>({name:e.name,total:e.total,month:e.month,count:e.count,cars:e.cars.size})).sort((a,b)=>b.total-a.total);
}
// Cuadre: compara el saldo calculado con una referencia independiente (saldo real ingresado o saldo_cartola).
// diff > 0: el banco tiene más que el sistema (falta una ENTRADA). diff < 0: falta una SALIDA.
function reconcileAccount(a,movements,today,real,strictFrom){
 const out={id:a.cuenta_id,name:a.nombre,opening:n(a.saldo_inicial),cut:date(a.fecha_saldo_inicial),computed:null,diff:null,status:'SIN_SALDO',unconfirmed:{count:0,sum:0},candidates:[],firstBreak:null,reference:null};
 if(out.opening===null||!out.cut)return out;
 const own=movements.filter(m=>m.cuenta_id===a.cuenta_id&&active(m)),ok=own.filter(paid).filter(m=>date(m.fecha_operacion)&&m.fecha_operacion>out.cut&&m.fecha_operacion<=today&&complete(m,strictFrom));
 const open=own.filter(m=>(!paid(m)||!date(m.fecha_operacion)||!complete(m,strictFrom))&&(!date(m.fecha_operacion)||m.fecha_operacion>out.cut));
 out.unconfirmed={count:open.length,sum:open.reduce((s,m)=>s+(['ENTRADA','SALIDA'].includes(m.direccion)&&n(m.monto)!==null?signed(m):0),0)};
 out.computed=out.opening+ok.reduce((s,m)=>s+signed(m),0);
 out.status='SIN_REFERENCIA';
 const finish=()=>{out.status=out.diff===0?'OK':out.reference==='CARTOLA'&&out.unconfirmed.count&&out.diff===out.unconfirmed.sum?'POR_COMPLETAR':'DESCUADRE';if(out.diff)out.candidates=open.filter(m=>n(m.monto)!==null&&Number(m.monto)===Math.abs(out.diff)).map(m=>({id:m.movimiento_id,description:m.descripcion||'',amount:Number(m.monto),date:m.fecha_operacion||''}));};
 if(n(real)!==null){out.reference='REAL';out.diff=Number(real)-out.computed;finish();return out;}
 const stmt=ok.filter(m=>n(m.saldo_cartola)!==null);
 if(stmt.length){
  const days=[...new Set(stmt.map(m=>m.fecha_operacion))].sort();let prev=0,found=null,last=0;
  days.forEach(day=>{const expected=out.opening+ok.filter(m=>m.fecha_operacion<=day).reduce((s,m)=>s+signed(m),0);
   const gaps=stmt.filter(m=>m.fecha_operacion===day).map(m=>Number(m.saldo_cartola)-expected),gap=gaps.reduce((b,x)=>Math.abs(x)<Math.abs(b)?x:b,gaps[0]);
   if(!found&&gap!==prev)found={from:days[days.indexOf(day)-1]||out.cut,to:day,amount:gap-prev};prev=gap;last=gap;});
  out.reference='CARTOLA';out.diff=last;out.firstBreak=found;finish();
 }
 return out;
}
function reconcile(d,today,real){real=real||{};return d.accounts.filter(active).map(a=>reconcileAccount(a,d.movements,today,real[a.cuenta_id],d.strictFrom));}
const api={reports,paid,date,number:n,active,signed,reconcile,reconcileAccount,fixedFromCaja,carExpenses,unclassified};if(typeof module!=='undefined')module.exports=api;root.OCSystemCore=api;
})(OC_MAIL_SYS_ROOT);
var OCMailSystemCore=OC_MAIL_SYS_ROOT.OCSystemCore;

globalThis.OCMailSystemCore = OCMailSystemCore;

// ===== Carga.gs =====
// Oportunicars · Carga única + Mercado Pago.
// ---- Carga única para la web (v5) ----
// Lee cada hoja UNA vez y devuelve filas livianas. La web calcula los reportes localmente.
const OC_MOV_FIELDS=['movimiento_id','cuenta_id','fecha_operacion','monto','direccion','descripcion','referencia','monto_confirmado','incluir_en_saldo','version','concepto_id','concepto_nombre','concepto_version','categoria','naturaleza','tipo_costo','recurrente','operacion_auto','vehiculo_id','estado_clasificacion','actividad_id','proyeccion_id','prestamo_id','componente_prestamo','socio','saldo_cartola','lote_importacion_id','operacion_origen_id','comisiones','neto_informado','estado_fuente','tipo_fuente','fecha_original','estado_importacion','origen','observacion','created_at','ambiente','estado_registro'];
function osSlim_(r,fields){const x=osClean_(r),o={};fields.forEach(k=>{if(x[k]!==undefined)o[k]=x[k];});return o;}
function osLoad_(actor){
 const maestros='OC_MAESTROS_ID',prod=(book,name)=>ocTable_(book,name).rows.filter(ocProd_);
 return {
  profile:actor,
  inventory:prod(maestros,'VEHICULOS').map(osClean_),operations:osRows_('AUTOS_OPERACION'),contributions:osContributions_(),activities:osRows_('ACTIVIDADES_AUTOS'),forecasts:osRows_('PROYECCIONES'),loans:osRows_('PRESTAMOS'),accounts:prod(maestros,'CUENTAS_FINANCIERAS').map(osClean_),
  concepts:ocTable_(maestros,'CONCEPTOS_CAJA').rows.filter(r=>r.habilitado==='SI').map(ocConcept_),
  movements:prod('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').map(r=>osSlim_(r,OC_MOV_FIELDS)),
  companyStart:PropertiesService.getScriptProperties().getProperty('OC_FECHA_CREACION')||'',
  sync:PropertiesService.getScriptProperties().getProperty('OC_CLAXO_LAST_SYNC')||null,
  settings:typeof ocSettings_==='function'?ocSettings_():{},
  today:Utilities.formatDate(new Date(),'America/Santiago','yyyy-MM-dd')
 };
}
// Tras sincronizar Claxo solo cambia el inventario: se pide únicamente esa hoja.
function osInventory_(){return {inventory:ocTable_('OC_MAESTROS_ID','VEHICULOS').rows.filter(ocProd_).map(osClean_),sync:PropertiesService.getScriptProperties().getProperty('OC_CLAXO_LAST_SYNC')||null};}
// Prueba sin publicar: ejecutar y revisar el registro.
function probarCarga(){const t=Date.now(),d=osLoad_({id:'prueba',manage:true});console.log(JSON.stringify({ms:Date.now()-t,movimientos:d.movements.length,conFecha:d.movements.filter(m=>m.fecha_operacion||m.fecha_original).length,sinDireccion:d.movements.filter(m=>!m.direccion).length,autos:d.inventory.length,cuentas:d.accounts.length,conceptos:d.concepts.length}));}
// Mercado Pago: la fecha de cada pago ya viene en la hoja (fecha_original). Estas funciones completan lo que falta.
const OS_MP_API='https://api.mercadopago.com';
const OS_MP_ACCOUNT='CTA-MERCADO-PAGO';
function osMpHeaders_(){return {Authorization:'Bearer '+ocProperty_('MP_ACCESS_TOKEN'),accept:'application/json'};}
function osMpDay_(iso){if(!iso)return '';const d=new Date(iso);return isNaN(d.getTime())?'':Utilities.formatDate(d,'America/Santiago','yyyy-MM-dd');}
function osMpMe_(){const r=UrlFetchApp.fetch(OS_MP_API+'/users/me',{headers:osMpHeaders_(),muteHttpExceptions:true});if(r.getResponseCode()!==200)throw Error('Mercado Pago respondió '+r.getResponseCode()+' en /users/me');return String(JSON.parse(r.getContentText()).id);}
// La dirección se completa solo con evidencia: si mi cuenta es el cobrador es ENTRADA; si es el pagador, SALIDA. Si no, no se adivina.
function osMpDirection_(p,me){return String(p.collector_id)===me?'ENTRADA':(p.payer&&String(p.payer.id)===me?'SALIDA':'');}
// Completa fecha_operacion (desde fecha_original o, si falta, desde la API) en los movimientos de Mercado Pago sin fecha.
function completarFechasMercadoPago(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Otro proceso está en curso.');
 try{
  const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),now=new Date().toISOString();let updated=0;
  t.rows.filter(r=>ocProd_(r)&&r.cuenta_id===OS_MP_ACCOUNT&&!osDate_(osClean_(r).fecha_operacion)&&osMpDay_(r.fecha_original)).forEach(r=>{
   const patch={fecha_operacion:osMpDay_(r.fecha_original),version:Number(r.version||1)+1};if(t.headers.indexOf('updated_at')>=0)patch.updated_at=now;if(t.headers.indexOf('updated_by')>=0)patch.updated_by='SISTEMA_MP';
   ocPatchRow_(t,r._row,patch);updated++;
  });
  return {actualizados:updated};
 }finally{lock.releaseLock();}
}
// Completa la dirección de los movimientos de Mercado Pago que no la traen, solo donde el tipo de operación la prueba:
// account_fund (depósito a la cuenta) y pos_payment (venta presencial) son ENTRADA. El resto se define al clasificar en la web.
function completarDireccionesMercadoPago(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Otro proceso está en curso.');
 try{
  const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),now=new Date().toISOString();let done=0;
  t.rows.filter(r=>ocProd_(r)&&r.cuenta_id===OS_MP_ACCOUNT&&!r.direccion&&['account_fund','pos_payment'].indexOf(String(r.tipo_fuente))>=0&&String(r.estado_fuente||'approved')==='approved').forEach(r=>{
   const patch={direccion:'ENTRADA',version:Number(r.version||1)+1};if(t.headers.indexOf('updated_at')>=0)patch.updated_at=now;if(t.headers.indexOf('updated_by')>=0)patch.updated_by='SISTEMA_MP';
   ocPatchRow_(t,r._row,patch);done++;
  });
  return {direccionesCompletadas:done};
 }finally{lock.releaseLock();}
}

// Diagnóstico de solo lectura: cuántos movimientos están clasificados y asignados a autos.
function diagnosticoAutos(){
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').rows.filter(ocProd_),by=(f)=>{const o={};t.forEach(r=>{const k=String(f(r)||'(vacío)');o[k]=(o[k]||0)+1;});return o;};
 const ops=ocTable_('OC_OPERACIONES_ID','AUTOS_OPERACION').rows.filter(ocProd_);
 console.log(JSON.stringify({total:t.length,conConcepto:t.filter(r=>r.concepto_id).length,conAuto:t.filter(r=>r.vehiculo_id).length,porOperacionAuto:by(r=>r.operacion_auto),porEstadoClasif:by(r=>r.estado_clasificacion),porNaturaleza:by(r=>r.naturaleza),porDireccion:by(r=>r.direccion),confirmados:t.filter(r=>r.monto_confirmado==='SI'&&r.incluir_en_saldo==='SI').length,fichas:ops.length,fichasPorEstado:(function(){const o={};ops.forEach(r=>{o[r.estado_auto||'(vacío)']=(o[r.estado_auto||'(vacío)']||0)+1;});return o;})()}));
}

// Diagnóstico de solo lectura: vínculos movimiento-auto (tipos y valores).
function diagnosticoVinculos(){
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').rows.filter(ocProd_),inv=ocTable_('OC_MAESTROS_ID','VEHICULOS').rows.filter(ocProd_);
 const ids={};inv.forEach(r=>{ids[typeof r.vehiculo_id+':'+r.vehiculo_id]=1;});
 const asignados=t.filter(r=>r.vehiculo_id!==''||r.operacion_auto).map(r=>({d:String(r.descripcion).slice(0,25),vid:r.vehiculo_id,tipo:typeof r.vehiculo_id,op:r.operacion_auto,nat:r.naturaleza,dir:r.direccion,monto:r.monto,tm:typeof r.monto,conf:r.monto_confirmado,estado:r.estado_clasificacion,existeEnInventario:!!ids[typeof r.vehiculo_id+':'+r.vehiculo_id],estReg:r.estado_registro,amb:r.ambiente}));
 const venta=t.filter(r=>/argo/i.test(String(r.descripcion))).map(r=>({d:r.descripcion,vid:r.vehiculo_id,op:r.operacion_auto,conc:r.concepto_nombre,estado:r.estado_clasificacion,dir:r.direccion,monto:r.monto}));
 console.log(JSON.stringify({muestraInventario:Object.keys(ids).slice(0,3).concat(Object.keys(ids).slice(-3)),asignados,venta}));
}

// Oportunicars · Atajo de registro rápido, confirmación de importe y macheo (la dirección ya está en osDirection_).
// Archivo NUEVO: crear 'Atajo.gs' y pegar todo. Luego, en doPost, antes de throw Error('Acción desconocida.'), agregar:
//   if(typeof ocExtra_==='function'){const x=ocExtra_(p,current);if(x!==undefined)return ocJson_({ok:true,data:x});}
// Y en OC_MOV_FIELDS (Carga.gs) agregar: 'estado_importacion','origen','observacion','created_at'.
const OC_ATAJO_FIELDS=['movimiento_id','cuenta_id','fecha_operacion','monto','direccion','descripcion','referencia','monto_confirmado','incluir_en_saldo','version','concepto_id','concepto_nombre','concepto_version','categoria','naturaleza','tipo_costo','recurrente','operacion_auto','vehiculo_id','estado_clasificacion','estado_fuente','tipo_fuente','estado_importacion','origen','observacion','created_at','ambiente','estado_registro'];

function ocExtra_(p,actor){
 if(p.action==='quickData')return ocQuickData_();
 if(p.action==='confirmAmount')return ocConfirmAmount_(p,actor);
 if(p.action==='quick')return ocQuick_(p,actor);
 if(p.action==='quickMatch')return ocQuickMatch_(p,actor);
 if(p.action==='unassign')return ocUnassign_(p,actor);
 if(p.action==='flipDirection')return ocFlipDirection_(p,actor);
 if(p.action==='manualAdd')return ocManualAdd_(p,actor);
 if(p.action==='manualVoid')return ocManualVoid_(p,actor);
 if(p.action==='quickEdit')return ocQuickEdit_(p,actor);
 if(p.action==='quickVoid')return ocQuickVoid_(p,actor);
 if(p.action==='syncMercadoPago')return osMpSync_(p,actor);
 if(p.action==='saveMpToken')return osMpSaveToken_(p,actor);
 if(typeof ocCartolaExtra_==='function'){const x=ocCartolaExtra_(p,actor);if(x!==undefined)return x;}
 if(typeof ocLiqExtra_==='function'){const x=ocLiqExtra_(p,actor);if(x!==undefined)return x;}
 if(typeof ocSociosExtra_==='function'){const x=ocSociosExtra_(p,actor);if(x!==undefined)return x;}
 if(typeof ocExtrasExtra_==='function'){const x=ocExtrasExtra_(p,actor);if(x!==undefined)return x;}
 if(typeof ocMailExtra_==='function'){const x=ocMailExtra_(p,actor);if(x!==undefined)return x;}
 return undefined;
}
function ocToday_(){return Utilities.formatDate(new Date(),'America/Santiago','yyyy-MM-dd');}
function ocIsCash_(a){return String(a.tipo||'').toUpperCase()==='EFECTIVO'||/caja|efectivo/i.test(String(a.nombre||''));}
function ocMovRow_(t,id){const m=t.rows.filter(r=>r.movimiento_id===id&&ocProd_(r));if(m.length!==1)throw Error('Movimiento no encontrado o duplicado.');return m[0];}
function ocBump_(r,actor,patch){return Object.assign(patch,{updated_at:new Date().toISOString(),updated_by:actor.id,version:Number(r.version||1)+1});}
function ocSlimMov_(r){const o={};OC_ATAJO_FIELDS.forEach(k=>{if(r[k]!==undefined&&r[k]!==null)o[k]=(r[k] instanceof Date)?Utilities.formatDate(r[k],'America/Santiago','yyyy-MM-dd'):r[k];});return o;}

// Datos livianos para la página del atajo (conceptos, autos y cuentas).
function ocQuickData_(){
 const m='OC_MAESTROS_ID';
 return {
  concepts:ocTable_(m,'CONCEPTOS_CAJA').rows.filter(r=>r.habilitado==='SI').map(ocConcept_),
  inventory:ocTable_(m,'VEHICULOS').rows.filter(ocProd_).map(r=>({id:String(r.vehiculo_id),patente:String(r.patente||''),marca:String(r.marca||''),modelo:String(r.modelo||''),version:String(r.version_vehiculo||'')})),
  accounts:ocTable_(m,'CUENTAS_FINANCIERAS').rows.filter(ocProd_).map(r=>({id:String(r.cuenta_id),nombre:String(r.nombre),tipo:String(r.tipo||''),efectivo:ocIsCash_(r)})),
  today:ocToday_()
 };
}
function ocConfirmAmount_(p,actor){
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),r=ocMovRow_(t,p.id);
 if(Number(r.version||1)!==p.expectedVersion)throw Error('El movimiento cambió. Recarga antes de guardar.');
 if(typeof r.monto!=='number'||r.monto<0)throw Error('El movimiento no tiene un importe válido.');
 if(['ENTRADA','SALIDA'].indexOf(r.direccion)<0)throw Error('Define primero si fue ingreso o egreso.');
 const patch=ocBump_(r,actor,{monto_confirmado:'SI',incluir_en_saldo:'SI'});ocPatchRow_(t,r._row,patch);return {version:patch.version};
}
// Validación pura (probada en tests): devuelve el registro normalizado o lanza error.
function ocQuickValidate_(p,concept,account,vehicle,today){
 if(!/^[-\w]{8,60}$/.test(String(p.requestId||'')))throw Error('Solicitud inválida.');
 const amount=Number(p.amount);if(!Number.isSafeInteger(amount)||amount<=0||amount>1000000000)throw Error('Ingresa un monto válido.');
 if(['ENTRADA','SALIDA'].indexOf(p.direction)<0)throw Error('Indica si entró o salió dinero.');
 if(!account)throw Error('Cuenta no encontrada.');
 if(p.conceptId&&!concept)throw Error('Concepto no disponible.');
 if(concept&&(p.direction==='ENTRADA'&&['GASTO','COSTO'].indexOf(concept.nature)>=0||p.direction==='SALIDA'&&concept.nature==='INGRESO'))throw Error('El concepto no corresponde a si entró o salió dinero.');
 if(concept&&concept.vehicleOperation&&p.vehicleId&&!vehicle)throw Error('Auto no encontrado.');
 let date=String(p.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today||date<new Date(Date.parse(today)-60*86400000).toISOString().slice(0,10))date=today;
 return {amount:amount,direction:p.direction,date:date,vehicleId:concept&&concept.vehicleOperation?(vehicle?vehicle.id:''):'',note:String(p.note||'').slice(0,120)};
}
function ocQuick_(p,actor){
 const fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),maestros='OC_MAESTROS_ID';
 const concepts=ocTable_(maestros,'CONCEPTOS_CAJA').rows.filter(c=>c.concepto_id===p.conceptId&&c.habilitado==='SI');
 const concept=concepts.length===1?ocConcept_(concepts[0]):null;if(concept)ocValidateConcept_(concept);
 const C=concept||{id:'',name:'',version:'',category:'',nature:'',cost:'',recurring:false,vehicleOperation:''};
 const accounts=ocTable_(maestros,'CUENTAS_FINANCIERAS').rows.filter(a=>a.cuenta_id===p.accountId&&ocProd_(a)),account=accounts.length===1?accounts[0]:null;
 const cars=p.vehicleId?ocTable_(maestros,'VEHICULOS').rows.filter(v=>String(v.vehiculo_id)===String(p.vehicleId)&&ocProd_(v)):[],car=cars.length===1?{id:String(cars[0].vehiculo_id),patente:String(cars[0].patente||'')}:null;
 const q=ocQuickValidate_(p,concept,account,car,ocToday_());
 const id='ATJ-'+osHash_('atajo|'+p.requestId).slice(0,24),existing=fin.rows.filter(r=>r.movimiento_id===id);
 if(existing.length)return ocSlimMov_(existing[0]);
 const cash=ocIsCash_(account),now=new Date().toISOString();
 const row={movimiento_id:id,cuenta_id:String(account.cuenta_id),fecha_operacion:q.date,moneda:'CLP',direccion:q.direction,monto:q.amount,descripcion:[concept?concept.name:'Por asignar',car&&car.patente,q.note].filter(Boolean).join(' · '),hash_origen:'ATAJO|'+p.requestId,ambiente:'PRODUCCION',estado_registro:'ACTIVO',origen:'MANUAL',calidad:'CONFIRMADO',version:1,created_at:now,created_by:actor.id,updated_at:now,updated_by:actor.id,
  monto_confirmado:cash?'SI':'NO',incluir_en_saldo:cash?'SI':'NO',tipo_fuente:'atajo',estado_importacion:'ATAJO',concepto_id:C.id,concepto_nombre:C.name,concepto_version:C.version,categoria:C.category,naturaleza:C.nature,tipo_costo:C.cost,recurrente:concept?(C.recurring?'SI':'NO'):'',operacion_auto:C.vehicleOperation,vehiculo_id:q.vehicleId,estado_clasificacion:!concept?'PENDIENTE':C.vehicleOperation&&!q.vehicleId?'POR_ASIGNAR_AUTO':'CLASIFICADO'};
 ocPatchRow_(fin,fin.sheet.getLastRow()+1,row);return ocSlimMov_(row);
}
// Une un gasto registrado por atajo con el movimiento que llegó del banco o Mercado Pago (misma cuenta, importe y dirección).
function ocQuickMatch_(p,actor){
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),q=ocMovRow_(t,p.quickId),x=ocMovRow_(t,p.targetId);
 if(q.estado_importacion!=='ATAJO')throw Error('El registro rápido ya no está pendiente.');
 if(x.estado_importacion==='ATAJO'||x.concepto_id)throw Error('El movimiento ya está clasificado.');
 if(Number(x.version||1)!==p.expectedVersion)throw Error('El movimiento cambió. Recarga antes de guardar.');
 if(String(q.cuenta_id)!==String(x.cuenta_id)||Number(q.monto)!==Number(x.monto)||(x.direccion&&x.direccion!==q.direccion))throw Error('Cuenta, importe o dirección no coinciden.');
 const copy={direccion:q.direccion,concepto_id:q.concepto_id,concepto_nombre:q.concepto_nombre,concepto_version:q.concepto_version,categoria:q.categoria,naturaleza:q.naturaleza,tipo_costo:q.tipo_costo,recurrente:q.recurrente,operacion_auto:q.operacion_auto,vehiculo_id:q.vehiculo_id,estado_clasificacion:q.estado_clasificacion,monto_confirmado:'SI',incluir_en_saldo:'SI',observacion:'Macheado con registro rápido '+q.movimiento_id};
 const tp=ocBump_(x,actor,copy),qp=ocBump_(q,actor,{estado_registro:'ANULADO',estado_importacion:'MACHEADO',observacion:'Macheado con '+x.movimiento_id});
 ocPatchRow_(t,x._row,tp);ocPatchRow_(t,q._row,qp);
 return {quickId:q.movimiento_id,target:ocSlimMov_(Object.assign({},x,tp))};
}

// Deshace la asignación de un movimiento: vuelve a «Por completar» (sin concepto, auto ni confirmación) y queda auditado.
function ocUnassign_(p,actor){
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),r=ocMovRow_(t,p.id);
 if(Number(r.version||1)!==p.expectedVersion)throw Error('El movimiento cambió. Recarga antes de guardar.');
 if(r.estado_importacion==='ATAJO')throw Error('Un registro rápido no se deshace aquí.');
 const clear={concepto_id:'',concepto_nombre:'',concepto_version:'',categoria:'',naturaleza:'',tipo_costo:'',recurrente:'',operacion_auto:'',vehiculo_id:'',estado_clasificacion:'PENDIENTE',actividad_id:'',proyeccion_id:'',prestamo_id:'',componente_prestamo:'',socio:'',aporte_id:'',monto_confirmado:'NO',incluir_en_saldo:'NO'};
 const before={concepto:r.concepto_id,vehiculo:r.vehiculo_id,socio:r.socio,confirmado:r.monto_confirmado,version:r.version};
 const patch=ocBump_(r,actor,clear);
 if(typeof osAudit_==='function')osAudit_(actor,'DESHACER_ASIGNACION','MOVIMIENTOS_BANCARIOS',p.id,before);
 ocPatchRow_(t,r._row,patch);return {version:patch.version};
}
// Cambio manual de ingreso/egreso (rueda de cada movimiento). Si el concepto asignado ya no corresponde, se deshace la asignación.
function ocFlipDirection_(p,actor){
 if(['ENTRADA','SALIDA'].indexOf(p.direction)<0)throw Error('Selecciona ingreso o egreso.');
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),r=ocMovRow_(t,p.id);
 if(Number(r.version||1)!==p.expectedVersion)throw Error('El movimiento cambió. Recarga antes de guardar.');
 if(r.estado_importacion==='ATAJO')throw Error('Un registro rápido no se cambia aquí.');
 if(r.direccion===p.direction)return {version:Number(r.version||1),direction:p.direction};
 const nat=String(r.naturaleza||''),choca=!!r.concepto_id&&(p.direction==='ENTRADA'&&['COSTO','GASTO'].indexOf(nat)>=0||p.direction==='SALIDA'&&nat==='INGRESO');
 const clear=choca?{concepto_id:'',concepto_nombre:'',concepto_version:'',categoria:'',naturaleza:'',tipo_costo:'',recurrente:'',operacion_auto:'',vehiculo_id:'',estado_clasificacion:'PENDIENTE',actividad_id:'',proyeccion_id:'',prestamo_id:'',componente_prestamo:'',socio:'',aporte_id:'',monto_confirmado:'NO',incluir_en_saldo:'NO'}:{};
 const patch=ocBump_(r,actor,Object.assign({direccion:p.direction},clear));
 if(typeof osAudit_==='function')osAudit_(actor,'CAMBIAR_DIRECCION','MOVIMIENTOS_BANCARIOS',p.id,{antes:r.direccion,despues:p.direction,concepto_deshecho:choca?r.concepto_id:''});
 ocPatchRow_(t,r._row,patch);return {version:patch.version,direction:p.direction,desclasificado:choca};
}
// Saldos iniciales de la caja cuadrada: se fijan UNA vez y no se vuelven a modificar (solo se escriben si la cuenta no tiene saldo).
function fijarSaldosIniciales(){
 const t=ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS'),fecha='2026-10-15',out=[];
 t.rows.filter(ocProd_).forEach(r=>{
  const nombre=String(r.nombre||''),vacio=r.saldo_inicial===''||r.saldo_inicial===null||r.saldo_inicial===undefined;
  if(!vacio){out.push(nombre+': ya tenía saldo inicial, no se toca');return;}
  const monto=/mercado/i.test(nombre)?3402265:/^\s*caja\s*$/i.test(nombre)?5040000:0;
  ocPatchRow_(t,r._row,{saldo_inicial:monto,fecha_saldo_inicial:fecha,version:Number(r.version||1)+1,updated_at:new Date().toISOString(),updated_by:'saldos-iniciales-2026-10-15'});
  out.push(nombre+': '+monto);
 });
 console.log(JSON.stringify(out));
}

// ---- Administrar: movimientos a mano (respaldo de las importaciones automáticas). Solo el usuario Alex. ----
function ocIsAdminUser_(actor){return String(actor&&actor.name||'').trim().toLowerCase()==='alex';}
// Validación pura de una línea manual (probada en tests).
function ocManualValidate_(r,today){
 const amount=Number(r.amount);if(!Number.isSafeInteger(amount)||amount<=0||amount>10000000000)throw Error('Monto inválido.');
 if(['ENTRADA','SALIDA'].indexOf(r.direction)<0)throw Error('Indica si entró o salió dinero.');
 const date=String(r.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))||date>today||date<'2024-01-01')throw Error('Fecha inválida: '+date);
 const description=String(r.description||'').trim().slice(0,200);if(!description)throw Error('Falta la descripción.');
 return {amount:amount,direction:r.direction,date:date,description:description};
}
function ocManualAdd_(p,actor){
 if(!ocIsAdminUser_(actor))throw Error('Solo el administrador de la caja puede registrar movimientos a mano.');
 if(!/^[-\w]{8,60}$/.test(String(p.requestId||'')))throw Error('Solicitud inválida.');
 if(!Array.isArray(p.rows)||!p.rows.length||p.rows.length>60)throw Error('Envía entre 1 y 60 movimientos.');
 const maestros='OC_MAESTROS_ID',fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),today=ocToday_();
 const accounts=ocTable_(maestros,'CUENTAS_FINANCIERAS').rows.filter(a=>a.cuenta_id===p.accountId&&ocProd_(a));if(accounts.length!==1)throw Error('Cuenta no encontrada.');
 const concepts=ocTable_(maestros,'CONCEPTOS_CAJA').rows.filter(c=>c.habilitado==='SI'),cars=ocTable_(maestros,'VEHICULOS').rows.filter(ocProd_);
 const out=[],now=new Date().toISOString();
 const prepared=p.rows.map((r,i)=>{
  const q=ocManualValidate_(r,today);let C=null,car='';
  if(r.conceptId){const m=concepts.filter(c=>c.concepto_id===r.conceptId);if(m.length!==1)throw Error('Concepto no disponible en la línea '+(i+1)+'.');C=ocConcept_(m[0]);
   if(q.direction==='ENTRADA'&&['GASTO','COSTO'].indexOf(C.nature)>=0||q.direction==='SALIDA'&&C.nature==='INGRESO')throw Error('El concepto no corresponde a la dirección en la línea '+(i+1)+'.');
   if(C.vehicleOperation&&r.vehicleId){if(cars.filter(v=>String(v.vehiculo_id)===String(r.vehicleId)).length!==1)throw Error('Auto no encontrado en la línea '+(i+1)+'.');car=String(r.vehicleId);}}
  return {q:q,C:C,car:car,id:'MAN-'+osHash_('manual|'+p.requestId+'|'+i).slice(0,24)};
 });
 prepared.forEach(x=>{
  const ex=fin.rows.filter(r=>r.movimiento_id===x.id);if(ex.length){out.push(ocSlimMov_(ex[0]));return;}
  const C=x.C||{id:'',name:'',version:'',category:'',nature:'',cost:'',recurring:false,vehicleOperation:''};
  const row={movimiento_id:x.id,cuenta_id:String(p.accountId),fecha_operacion:x.q.date,moneda:'CLP',direccion:x.q.direction,monto:x.q.amount,descripcion:x.q.description,hash_origen:'MANUAL|'+x.id,ambiente:'PRODUCCION',estado_registro:'ACTIVO',origen:'MANUAL',calidad:'CONFIRMADO',version:1,created_at:now,created_by:actor.id,updated_at:now,updated_by:actor.id,
   monto_confirmado:'SI',incluir_en_saldo:'SI',tipo_fuente:'manual',estado_importacion:'MANUAL',concepto_id:C.id,concepto_nombre:C.name,concepto_version:C.version,categoria:C.category,naturaleza:C.nature,tipo_costo:C.cost,recurrente:x.C?(C.recurring?'SI':'NO'):'',operacion_auto:C.vehicleOperation,vehiculo_id:x.car,estado_clasificacion:!x.C?'PENDIENTE':C.vehicleOperation&&!x.car?'POR_ASIGNAR_AUTO':'CLASIFICADO'};
  ocPatchRow_(fin,fin.sheet.getLastRow()+1,row);fin.rows.push(row);out.push(ocSlimMov_(row));
 });
 if(typeof osAudit_==='function')osAudit_(actor,'MOVIMIENTOS_MANUALES','MOVIMIENTOS_BANCARIOS',String(p.requestId),{cuenta:p.accountId,cantidad:out.length});
 return out;
}
function ocManualVoid_(p,actor){
 if(!ocIsAdminUser_(actor))throw Error('Solo el administrador de la caja puede anular movimientos manuales.');
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),r=ocMovRow_(t,p.id);
 if(r.estado_importacion!=='MANUAL')throw Error('Solo se anulan movimientos ingresados a mano.');
 if(typeof osAudit_==='function')osAudit_(actor,'ANULAR_MANUAL','MOVIMIENTOS_BANCARIOS',p.id,{monto:r.monto,descripcion:r.descripcion});
 ocPatchRow_(t,r._row,ocBump_(r,actor,{estado_registro:'ANULADO'}));return {id:p.id};
}

// Mercado Pago: trae los pagos recibidos CON FECHA y completa la fecha de los movimientos ya cargados.
// Requiere la propiedad de script MP_ACCESS_TOKEN (Proyecto > Configuración > Propiedades del script).
// La API entrega date_approved (fecha del pago) y money_release_date (fecha en que el dinero queda disponible).
function osMpProfile_(){
 const rows=osTable_('PERFILES_IMPORTACION').rows.filter(p=>ocProd_(p)&&p.habilitado==='SI'&&p.hoja_entrada==='MERCADO_PAGO');
 if(rows.length!==1)throw Error('Falta exactamente un perfil habilitado con hoja_entrada MERCADO_PAGO en PERFILES_IMPORTACION.');return rows[0];
}
// Fila canónica. Perfil sugerido (PERFILES_IMPORTACION):
//   modo_importe ABS_DIRECTION · formato_fecha YYYY-MM-DD · estado_efectivo LIQUIDADO
//   mapeo_json {"id":"id_evento","date":"fecha","amount":"monto","direction":"direccion","state":"estado","description":"descripcion","counterparty":"pagador","gross":"bruto","net":"neto","fee":"comision","directionValues":{"ENTRADA":"ENTRADA"}}
function osMpRow_(p,today){
 const day=osMpDay_(p.date_approved||p.date_created),release=osMpDay_(p.money_release_date);
 const fees=(p.fee_details||[]).reduce((s,f)=>s+Number(f.amount||0),0),net=p.transaction_details&&p.transaction_details.net_received_amount;
 // Un pago aprobado NO es dinero liquidado: solo se marca LIQUIDADO si ya pasó la fecha de liberación.
 const settled=p.status==='approved'&&release&&release<=today;
 return {id_evento:String(p.id),fecha:day,fecha_liberacion:release,monto:Math.round(Number(p.transaction_amount||0)),direccion:'ENTRADA',estado:settled?'LIQUIDADO':String(p.status||''),descripcion:String(p.description||p.payment_method_id||'Pago Mercado Pago'),pagador:p.payer&&p.payer.email?String(p.payer.email):'',bruto:Math.round(Number(p.transaction_amount||0)),neto:net===undefined?'':Math.round(Number(net)),comision:Math.round(fees)};
}
// La dirección se completa solo con evidencia: si mi cuenta es el cobrador es ENTRADA; si es el pagador, SALIDA. Si no, no se adivina.
function osMpSearch_(days){
 const out=[];let offset=0,total=1;
 while(offset<total&&offset<2000){
  const url=OS_MP_API+'/v1/payments/search?sort=date_created&criteria=desc&range=date_last_updated&begin_date=NOW-'+days+'DAYS&end_date=NOW&limit=50&offset='+offset;
  const r=UrlFetchApp.fetch(url,{headers:osMpHeaders_(),muteHttpExceptions:true});
  if(r.getResponseCode()!==200)throw Error('Mercado Pago respondió '+r.getResponseCode());
  const body=JSON.parse(r.getContentText());total=body.paging?body.paging.total:0;out.push.apply(out,body.results||[]);offset+=50;if(!(body.results||[]).length)break;
 }
 return out;
}
// Pagos nuevos de los últimos N días (por defecto 7; el disparador por hora llama sin argumento).
function osMpPull_(days){
 const profile=osMpProfile_(),today=Utilities.formatDate(new Date(),'America/Santiago','yyyy-MM-dd');
 const known={};ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').rows.forEach(m=>{if(m.cuenta_id===profile.cuenta_id&&m.operacion_origen_id!=='')known[String(m.operacion_origen_id)]=true;});
 const fresh=osMpSearch_(typeof days==='number'&&days>0?days:7).filter(p=>!known[String(p.id)]).map(p=>osMpRow_(p,today)).filter(r=>r.fecha);
 const out={recibidos:fresh.length,agregados:0,repetidos:0,porRevisar:0};
 for(let i=0;i<fresh.length;i+=50){
  const r=osImport_({profileId:profile.perfil_id,profileVersion:Number(profile.version),rows:fresh.slice(i,i+50),offset:i,batch:'MP-API-'+today.replace(/-/g,'')},{manage:true,id:'MERCADO_PAGO_API'});
  out.agregados+=r.added;out.repetidos+=r.repeated;out.porRevisar+=r.review;
 }
 return out;
}
function traerPagosMercadoPago(days){
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Otro proceso está en curso.');
 try{return osMpPull_(days);}finally{lock.releaseLock();}
}
// Completa fecha_operacion en los movimientos de Mercado Pago que no la tienen (los 426 provisionales) y, si la dirección está vacía,
// la completa con evidencia del propio pago. Hasta 100 por ejecución: repetir hasta que 'pendientes' sea 0. No cambia importe ni clasificación.
// Completa la dirección de los movimientos de Mercado Pago que no la traen, solo donde el tipo de operación la prueba:
// account_fund (depósito a la cuenta) y pos_payment (venta presencial) son ENTRADA. El resto se define al clasificar en la web.
function osMpDirections_(){
 const profile=osMpProfile_(),t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),now=new Date().toISOString();let done=0;
 t.rows.filter(r=>ocProd_(r)&&r.cuenta_id===profile.cuenta_id&&!r.direccion&&['account_fund','pos_payment'].indexOf(String(r.tipo_fuente))>=0&&String(r.estado_fuente||'approved')==='approved').forEach(r=>{
  const patch={direccion:'ENTRADA',version:Number(r.version||1)+1};if(t.headers.indexOf('updated_at')>=0)patch.updated_at=now;if(t.headers.indexOf('updated_by')>=0)patch.updated_by='SISTEMA_MP';
  ocPatchRow_(t,r._row,patch);done++;
 });
 return {direccionesCompletadas:done};
}
function activarPagosMercadoPago(){if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='traerPagosMercadoPago'))ScriptApp.newTrigger('traerPagosMercadoPago').timeBased().everyHours(1).create();return {programada:true};}

// Oportunicars · Sincronización de Mercado Pago (botón ⟳ junto al saldo total y disparador por hora).
// Sin perfiles de importación: escribe directo en MOVIMIENTOS_BANCARIOS (importe confirmado, dirección explícita).
//  fase 'iniciar': pagos APROBADOS (/v1/payments/search, cobros y pagos) desde el último movimiento de MP −3 días + pide el reporte de liberaciones.
//  fase 'revisar': descarga el reporte listo y agrega lo que no está: retiros (payout), y rellena fecha/dirección de filas antiguas. Entrega el saldo real.
// Errores de token salen con prefijo «TOKEN:» (la web abre el cuadro de claves, solo Alex).
function osMpProp_(k){return PropertiesService.getScriptProperties().getProperty(k)||'';}
function osMpSet_(k,v){PropertiesService.getScriptProperties().setProperty(k,v);}
function osMpRefresh_(){
 const id=osMpProp_('MP_CLIENT_ID'),sec=osMpProp_('MP_CLIENT_SECRET');if(!id||!sec)return false;
 const r=UrlFetchApp.fetch(OS_MP_API+'/oauth/token',{method:'post',contentType:'application/json',payload:JSON.stringify({client_id:id,client_secret:sec,grant_type:'client_credentials'}),muteHttpExceptions:true});
 if(r.getResponseCode()!==200)return false;const t=JSON.parse(r.getContentText()).access_token;if(!t)return false;osMpSet_('MP_ACCESS_TOKEN',t);return true;
}
function osMpFetch_(path,opt,retry){
 const token=osMpProp_('MP_ACCESS_TOKEN');if(!token)throw Error('TOKEN: falta el token de Mercado Pago.');
 const o=Object.assign({muteHttpExceptions:true},opt||{});o.headers=Object.assign({Authorization:'Bearer '+token,accept:'application/json'},o.headers||{});
 const r=UrlFetchApp.fetch(path.indexOf('http')===0?path:OS_MP_API+path,o);const c=r.getResponseCode();
 if(c===401&&!retry&&osMpRefresh_())return osMpFetch_(path,opt,true);
 if(c===401)throw Error('TOKEN: Mercado Pago rechazó el token (venció o es inválido).');
 return r;
}
function osMpJson_(path,opt){const r=osMpFetch_(path,opt);if(r.getResponseCode()>=300)throw Error('Mercado Pago respondió '+r.getResponseCode()+' en '+path.split('?')[0]);return JSON.parse(r.getContentText());}
function osMpMeId_(){return String(osMpJson_('/users/me').id);}
function osMpSaveToken_(p,actor){
 if(!actor||!actor.manage||!ocIsAdminUser_(actor))throw Error('Solo Alex puede guardar las claves de Mercado Pago.');
 const at=String(p.accessToken||'').trim();if(!/^[A-Za-z0-9_-]{20,}$/.test(at))throw Error('El Access Token no parece válido.');
 const r=UrlFetchApp.fetch(OS_MP_API+'/users/me',{headers:{Authorization:'Bearer '+at,accept:'application/json'},muteHttpExceptions:true});
 if(r.getResponseCode()!==200)throw Error('Mercado Pago rechazó ese Access Token ('+r.getResponseCode()+').');
 osMpSet_('MP_ACCESS_TOKEN',at);
 [['publicKey','MP_PUBLIC_KEY'],['clientId','MP_CLIENT_ID'],['clientSecret','MP_CLIENT_SECRET']].forEach(x=>{const v=String(p[x[0]]||'').trim();if(v&&/^[A-Za-z0-9_-]{6,}$/.test(v))osMpSet_(x[1],v);});
 const u=JSON.parse(r.getContentText());return {guardado:true,cuenta:String(u.nickname||u.email||u.id||''),renovable:!!(osMpProp_('MP_CLIENT_ID')&&osMpProp_('MP_CLIENT_SECRET'))};
}
// ---- piezas puras (se prueban sin Google) ----
function osMpShift_(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10);}
function osMpNum_(v){const n=Number(String(v==null?'':v).replace(/[^\d.\-]/g,''));return isFinite(n)?n:0;}
function osCsv_(text,sep){
 const rows=[];let row=[],cur='',q=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=c;}
  else if(c==='"')q=true;else if(c===sep){row.push(cur);cur='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cur);cur='';if(row.length>1||row[0]!=='')rows.push(row);row=[];}else cur+=c;}
 if(cur!==''||row.length){row.push(cur);rows.push(row);}
 return rows;
}
// Pago de la API -> evento de caja (o null si no es efectivo). Solo APROBADOS. Entrada = soy cobrador; salida = soy el pagador.
function osMpPaymentEvent_(p,me){
 if(!p||(p.status!=='approved'&&p.status!=='authorized'))return null;
 const hold=p.status==='authorized';
 const col=String((p.collector&&p.collector.id)||p.collector_id||''),payer=String(p.payer_id||(p.payer&&p.payer.id)||'');
 const iso0=String(p.date_approved||p.date_created||''),day=typeof osMpDay_==='function'?osMpDay_(iso0):iso0.slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
 const dir=col===me?'ENTRADA':payer===me?'SALIDA':'';if(!dir)return null;
 const net=Math.round(Number(p.transaction_details&&p.transaction_details.net_received_amount)||0),gross=Math.round(Number(p.transaction_amount)||0);
 const amount=dir==='ENTRADA'&&!hold?(net>0?net:gross):gross;if(!(amount>0))return null;
 const commerce=p.point_of_interaction&&p.point_of_interaction.transaction_data&&p.point_of_interaction.transaction_data.commerce&&p.point_of_interaction.transaction_data.commerce.name;
 const type=String(p.payment_type_id||''),desc=String(p.description||commerce||'').trim();
 const label=dir==='ENTRADA'?(type==='bank_transfer'?'Transferencia recibida':type==='credit_card'?'Cobro con tarjeta':'Dinero recibido en Mercado Pago'):(commerce?'Compra '+commerce:'Pago o transferencia enviada');
 return {id:String(p.id),fecha:day,direccion:dir,monto:amount,descripcion:(hold?'Por liberar · ':'')+(desc&&desc!==commerce?label+' · '+desc:label),tipo_fuente:String(p.operation_type||'payment'),iso:String(p.date_approved||p.date_created||''),porLiberar:hold};
}
// CSV del reporte de liberaciones (separador ; o ,) -> eventos reales (payment y payout) + saldo corrido. Ignora reserve_* y la fila de totales.
function osMpReportRows_(csv){
 const first=String(csv).split(/\r?\n/,1)[0],sep=first.split(';').length>first.split(',').length?';':',';
 const t=osCsv_(String(csv).replace(/^﻿/,''),sep);if(t.length<2)return {rows:[],balance:null,balanceAt:''};
 const h=t[0].map(x=>String(x).trim().toUpperCase()),ix=k=>h.indexOf(k),rows=[];let balance=null,balanceAt='',summary=null;
 t.slice(1).forEach(c=>{
  const get=k=>ix(k)>=0?String(c[ix(k)]||'').trim():'',id=get('SOURCE_ID'),desc=get('DESCRIPTION').toLowerCase(),day=get('DATE').slice(0,10);
  if(!id&&!day&&get('NET_CREDIT_AMOUNT')!==''&&get('BALANCE_AMOUNT')!==''&&osMpNum_(get('NET_CREDIT_AMOUNT'))>0)summary=Math.round(osMpNum_(get('NET_CREDIT_AMOUNT')));
  if(!id||!/^\d{4}-\d{2}-\d{2}$/.test(day))return;
  if(get('BALANCE_AMOUNT')!==''){balance=Math.round(osMpNum_(get('BALANCE_AMOUNT')));balanceAt=get('DATE');}
  if(desc!=='payment'&&desc!=='payout')return;
  const cr=Math.round(osMpNum_(get('NET_CREDIT_AMOUNT'))),db=Math.round(osMpNum_(get('NET_DEBIT_AMOUNT')));
  const dir=cr>0&&db<=0?'ENTRADA':db>0&&cr<=0?'SALIDA':'';const amount=cr>0?cr:db;if(!dir||!(amount>0))return;
  rows.push({id:desc==='payout'?'PAYOUT-'+id:id,fecha:day,direccion:dir,monto:amount,descripcion:desc==='payout'?'Retiro desde Mercado Pago':(dir==='ENTRADA'?'Dinero recibido en Mercado Pago':'Pago o transferencia enviada'),tipo_fuente:desc,iso:get('DATE'),esRetiro:desc==='payout'});
 });
 return {rows:rows,balance:summary!==null?summary:balance,balanceAt:balanceAt,summary:summary};
}
function osMpRepTime_(r){const v=String(r&&r.date_created||''),m=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d+)?-04:00$/.exec(v);return m?Date.parse(m[1]+'Z'):Date.parse(v);}
// ---- hoja ----
function osMpAccount_(){
 const a=ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS').rows.filter(x=>ocProd_(x)&&x.estado_registro!=='ANULADO'&&/mercado/i.test(String(x.nombre||'')));
 if(a.length!==1)throw Error('No encuentro una única cuenta «Mercado Pago» en Cuentas.');return String(a[0].cuenta_id);
}
function osMpFin_(){return ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS');}
function osMpIndex_(fin,cuenta){const k={};fin.rows.forEach(r=>{if(r.cuenta_id!==cuenta)return;if(String(r.operacion_origen_id||'')!=='')k[String(r.operacion_origen_id)]=r;const m=/^MP-(\d+)$/.exec(String(r.movimiento_id||''));if(m&&!k[m[1]])k[m[1]]=r;});return k;}
function osMpLastDay_(fin,cuenta){
 const today=Utilities.formatDate(new Date(),'America/Santiago','yyyy-MM-dd');let last='';
 fin.rows.forEach(m=>{if(m.cuenta_id===cuenta&&ocProd_(m)){const d=osDate_(osClean_(m).fecha_operacion)||'';if(d&&d>last&&d<=today)last=d;}});return last;
}
// Escribe una fila nueva; si la hoja rechaza algún valor por su catálogo (validación de datos), reintenta sin los campos opcionales.
function osMpWrite_(fin,row){
 const drops=[[],['tipo_fuente'],['tipo_fuente','referencia'],['tipo_fuente','estado_fuente','calidad','lote_importacion_id','estado_conciliacion']];let last;
 for(let i=0;i<drops.length;i++){
  const r=Object.assign({},row);drops[i].forEach(k=>{if(fin.headers.indexOf(k)>=0)r[k]='';else delete r[k];});
  Object.keys(r).forEach(k=>{if(fin.headers.indexOf(k)<0)delete r[k];});
  try{ocPatchRow_(fin,fin.sheet.getLastRow()+1,r);Object.assign(row,r);return;}catch(e){last=e;if(!/inv[aá]lido|cat[aá]logo|validaci/i.test(String(e.message)))throw e;}
 }
 throw Error(String(last.message)+' (Mercado Pago '+row.operacion_origen_id+')');
}
// Agrega los eventos que no existen y completa fecha/dirección en filas antiguas de MP que las tenían vacías. Devuelve conteos.
function osMpPasted_(fin,cuenta,e){
 const dd=(a,b)=>Math.abs(Date.parse(a)-Date.parse(b))/864e5,c=fin.rows.filter(r=>r.cuenta_id===cuenta&&ocProd_(r)&&r.estado_registro!=='ANULADO'&&/^MPACT\|/.test(String(r.hash_origen||''))&&!String(r.operacion_origen_id||'')&&r.direccion===e.direccion&&Number(r.monto)===Number(e.monto));
 const day=r=>osDate_(osClean_(r).fecha_operacion)||'';return c.find(r=>day(r)===e.fecha)||c.find(r=>day(r)&&dd(day(r),e.fecha)<=1)||null;
}
function osMpApply_(fin,cuenta,events,cancelIds){
 const idx=osMpIndex_(fin,cuenta),now=new Date().toISOString(),t0=Date.now(),out={agregados:0,completados:0,fallidos:0,error:''};
 events.forEach(e=>{
  const ex=idx[e.id];
  const row={movimiento_id:'MP-'+e.id,cuenta_id:cuenta,fecha_operacion:e.fecha,moneda:'CLP',direccion:e.direccion,monto:e.monto,descripcion:e.descripcion,referencia:'MP-'+e.id,hash_origen:'MP|'+e.id,ambiente:'PRODUCCION',estado_registro:'ACTIVO',origen:'IMPORTACION',calidad:'CONFIRMADO',version:1,created_at:now,created_by:'MERCADO_PAGO_API',updated_at:now,updated_by:'MERCADO_PAGO_API',monto_confirmado:'SI',incluir_en_saldo:'SI',tipo_fuente:e.tipo_fuente,estado_fuente:e.porLiberar?'authorized':'approved',operacion_origen_id:e.id,fecha_original:e.iso,estado_importacion:'CONFIRMADO',estado_clasificacion:'PENDIENTE',estado_conciliacion:'PENDIENTE',lote_importacion_id:'MP-API'};
  if(ex){
   const patch={};
   if(String(ex.estado_fuente)==='authorized'&&!e.porLiberar){patch.estado_fuente='approved';patch.descripcion=e.descripcion;patch.monto=e.monto;patch.fecha_operacion=e.fecha;patch.fecha_original=e.iso;}
   if(!osDate_(osClean_(ex).fecha_operacion))patch.fecha_operacion=e.fecha;if(!ex.direccion)patch.direccion=e.direccion;
   // Completa campos vacíos de filas a medio escribir (sin tocar clasificación ni lo ya cargado)
   ['monto','descripcion','referencia','hash_origen','tipo_fuente','estado_fuente','operacion_origen_id','fecha_original','estado_importacion','estado_clasificacion','estado_conciliacion','lote_importacion_id','monto_confirmado','incluir_en_saldo','moneda','ambiente','estado_registro','origen','calidad','created_at','created_by'].forEach(k=>{if((ex[k]===undefined||ex[k]===''||ex[k]===null)&&fin.headers.indexOf(k)>=0)patch[k]=row[k];});
   if(Object.keys(patch).length&&out.completados<60&&Date.now()-t0<80000){patch.version=Number(ex.version||1)+1;patch.updated_at=now;patch.updated_by='MERCADO_PAGO_API';try{ocPatchRow_(fin,ex._row,patch);Object.assign(ex,patch);out.completados++;}catch(err){out.fallidos=(out.fallidos||0)+1;out.error=String(err.message);}}
   return;
  }
  // ¿Ya se pegó desde «Actividad»? Se adopta esa fila (conserva su clasificación) en vez de duplicarla.
  const pasted=osMpPasted_(fin,cuenta,e);
  if(pasted){const patch={operacion_origen_id:e.id,referencia:'MP-'+e.id,hash_origen:'MP|'+e.id,descripcion:e.descripcion+' · '+String(pasted.descripcion||''),version:Number(pasted.version||1)+1,updated_at:now,updated_by:'MERCADO_PAGO_API'};
   try{ocPatchRow_(fin,pasted._row,patch);Object.assign(pasted,patch);idx[e.id]=pasted;out.adoptados=(out.adoptados||0)+1;}catch(err){out.fallidos=(out.fallidos||0)+1;out.error=String(err.message);}return;}
  osMpWrite_(fin,row);fin.rows.push(row);idx[e.id]=row;out.agregados++;
 });
 (cancelIds||[]).forEach(id=>{const ex=idx[id];if(ex&&String(ex.estado_fuente)==='authorized'&&ex.estado_registro!=='ANULADO'&&!String(ex.concepto_id||'')){try{ocPatchRow_(fin,ex._row,{estado_registro:'ANULADO',version:Number(ex.version||1)+1,updated_at:now,updated_by:'MERCADO_PAGO_API'});ex.estado_registro='ANULADO';out.anulados=(out.anulados||0)+1;}catch(err){out.error=String(err.message);}}});
 return out;
}
function osMpSearchRange_(beginIso){
 const out={};let offset=0,total=1;
 while(offset<total&&offset<3000){
  const b=osMpJson_('/v1/payments/search?sort=date_created&criteria=desc&range=date_last_updated&begin_date='+encodeURIComponent(beginIso)+'&end_date=NOW&limit=50&offset='+offset);
  total=b.paging?b.paging.total:0;(b.results||[]).forEach(x=>{out[String(x.id)]=x;});offset+=50;if(!(b.results||[]).length)break;
 }
 return Object.keys(out).map(k=>out[k]);
}
function osMpBegin_(fin,cuenta){
 const today=Utilities.formatDate(new Date(),'America/Santiago','yyyy-MM-dd'),last=osMpLastDay_(fin,cuenta);
 return last?osMpShift_(last,3):osMpShift_(today,30);
}
function osMpStart_(){
 const cuenta=osMpAccount_(),fin=osMpFin_(),begin=osMpBegin_(fin,cuenta),me=osMpMeId_();
 // 1) Pide el reporte primero: Mercado Pago lo genera mientras se importan los pagos.
 let reportId='',reportWarn='',before=[];
 // Ventana del reporte >= 30 días: Mercado Pago no generó reportes de ventanas cortas (4 días) pero sí los de 30 y 60 días.
 const today30=osMpShift_(Utilities.formatDate(new Date(),'America/Santiago','yyyy-MM-dd'),30),repBegin=begin<today30?begin:today30;
 try{const l0=osMpJson_('/v1/account/release_report/list');before=(Array.isArray(l0)?l0:[]).map(r=>String(r.id));}catch(e){if(/^TOKEN/.test(e.message))throw e;}
 const lastPost=Number(osMpProp_('OC_MP_LAST_POST')||0);
 if(Date.now()-lastPost<15*60000){reportId='reuso';let all=[];try{all=before;}catch(e){}osMpSet_('OC_MP_REPORT_REQ',JSON.stringify({id:'',at:Date.now()-151000,begin:begin,before:all}));}
 else try{const b=osMpFetch_('/v1/account/release_report',{method:'post',contentType:'application/json',payload:JSON.stringify({begin_date:repBegin+'T03:00:00Z',end_date:Utilities.formatDate(new Date(),'UTC',"yyyy-MM-dd'T'HH:mm:ss'Z'")})});
  if(b.getResponseCode()===202){const j=JSON.parse(b.getContentText());reportId=String(j.id||'');osMpSet_('OC_MP_LAST_POST',String(Date.now()));osMpSet_('OC_MP_REPORT_REQ',JSON.stringify({id:reportId,at:Date.now(),begin:begin,before:before}));}
  else reportWarn='Mercado Pago no aceptó pedir el reporte de saldo (HTTP '+b.getResponseCode()+'): '+String(b.getContentText()).slice(0,160);}catch(e){if(/^TOKEN/.test(e.message))throw e;reportWarn='No pude pedir el reporte de saldo: '+String(e.message).slice(0,160);}
 // 2) Pagos aprobados y autorizados ("Por liberar") desde el último movimiento − 3 días
 const payments=osMpSearchRange_(begin+'T00:00:00.000-03:00'),events=payments.map(p=>osMpPaymentEvent_(p,me)).filter(Boolean);
 const cancelIds=payments.filter(p=>['cancelled','rejected','refunded','charged_back'].indexOf(p.status)>=0).map(p=>String(p.id));
 const r=osMpApply_(fin,cuenta,events,cancelIds);
 const hold=events.filter(e=>e.porLiberar).length;
 return {fase:reportId?'reporte_pendiente':'listo',desde:begin,agregados:r.agregados,completados:r.completados,anulados:r.anulados||0,porLiberar:hold,pagosRevisados:events.length,avisos:(r.fallidos?['No pude completar '+r.fallidos+' filas antiguas: '+r.error]:[]).concat(reportWarn?[reportWarn]:[])};
}
function osMpCheck_(){
 const cuenta=osMpAccount_(),fin=osMpFin_();let req;try{req=JSON.parse(osMpProp_('OC_MP_REPORT_REQ')||'null');}catch(e){req=null;}
 if(!req)return {fase:'listo',agregados:0,completados:0};
 const list=osMpJson_('/v1/account/release_report/list'),since=req.at-120000;
 const ready=(Array.isArray(list)?list:[]).filter(r=>r.file_name&&(Array.isArray(req.before)?req.before.indexOf(String(r.id))<0:(String(r.id)===String(req.id)||osMpRepTime_(r)>=since))).sort((a,b)=>osMpRepTime_(b)-osMpRepTime_(a));
 let stale='';
 if(!ready.length){
  if(Date.now()-req.at<150000)return {fase:'reporte_pendiente',agregados:0,completados:0};
  // El reporte nuevo no salió: usa el más reciente que ya existe (retiros y saldo con su hora de corte).
  const old=(Array.isArray(list)?list:[]).filter(r=>r.file_name).sort((a,b)=>osMpRepTime_(b)-osMpRepTime_(a));
  if(!old.length){osMpSet_('OC_MP_REPORT_REQ','');return {fase:'listo',agregados:0,completados:0,avisos:['Mercado Pago no tiene reportes de saldo disponibles; vuelve a intentar más tarde.']};}
  ready.push(old[0]);stale=Utilities.formatDate(new Date(osMpRepTime_(old[0])),'America/Santiago','dd-MM HH:mm');
 }
 const f=osMpFetch_('/v1/account/release_report/'+encodeURIComponent(ready[0].file_name));
 if(f.getResponseCode()!==200)return {fase:'reporte_pendiente',agregados:0,completados:0};
 const parsed=osMpReportRows_(f.getContentText()),r=osMpApply_(fin,cuenta,parsed.rows);
 osMpSet_('OC_MP_REPORT_REQ','');
 const repAt=Utilities.formatDate(new Date(osMpRepTime_(ready[0])),'America/Santiago',"yyyy-MM-dd'T'HH:mm"),bal=parsed.balance===null?null:{saldo:parsed.balance,at:repAt};
 if(bal)osMpSet_('OC_MP_BALANCE',JSON.stringify(bal));
 return {fase:'listo',agregados:r.agregados,completados:r.completados,avisos:(r.fallidos?['No pude completar '+r.fallidos+' filas antiguas: '+r.error]:[]).concat(stale?['Mercado Pago no generó un reporte nuevo; usé el último disponible ('+stale+'). Retiros y saldo llegan hasta esa hora.']:[]),retiros:parsed.rows.filter(x=>x.esRetiro).length,saldoMercadoPago:bal};
}
function osMpSync_(p,actor){
 if(!actor||!actor.manage)throw Error('Acceso restringido.');
 const out=p&&p.fase==='revisar'?osMpCheck_():osMpStart_();
 if(!out.saldoMercadoPago){try{const b=JSON.parse(osMpProp_('OC_MP_BALANCE')||'null');if(b&&b.saldo!==undefined)out.saldoMercadoPago=b;}catch(e){}}
 if(out.fase==='listo'){osMpSet_('OC_MP_LAST_SYNC',new Date().toISOString());try{if(typeof ocAutoTransfers_==='function')out.transferencias=ocAutoTransfers_(actor).marcados;}catch(e){}}
 out.at=new Date().toISOString();return out;
}
// Disparador por hora: hace las dos fases en una sola ejecución (espera el reporte hasta ~4 minutos).
function sincronizarMercadoPagoAuto(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(20000))return;
 try{let r=osMpStart_();for(let i=0;i<12&&r.fase==='reporte_pendiente';i++){Utilities.sleep(20000);r=osMpCheck_();}try{if(typeof ocAutoTransfers_==='function')ocAutoTransfers_();}catch(e){}return r;}finally{lock.releaseLock();}
}
function activarSyncMercadoPago(){
 ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='sincronizarMercadoPagoAuto').forEach(t=>ScriptApp.deleteTrigger(t));
 [9,13,18].forEach(h=>ScriptApp.newTrigger('sincronizarMercadoPagoAuto').timeBased().atHour(h).nearMinute(5).everyDays(1).create());
 return {programada:true,horas:[9,13,18],zona:Session.getScriptTimeZone()};
}

// Aportes de capital y trabajo de los socios (hoja APORTES_CAPITAL_SOCIOS). Si la hoja aún no existe, se devuelve vacío.
function osContributions_(){try{return osRows_('APORTES_CAPITAL_SOCIOS');}catch(e){return [];}}
// Ejecutar una vez: deja una sola ficha activa por auto en AUTOS_OPERACION (la más reciente) y anula el resto.
function limpiarFichasDuplicadas(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(15000))throw Error('Sistema ocupado.');
 try{
  const t=osTable_('AUTOS_OPERACION'),groups={},now=new Date().toISOString(),out=[];
  t.rows.filter(ocProd_).forEach(r=>{const k=String(r.vehiculo_id).trim();(groups[k]=groups[k]||[]).push(r);});
  Object.keys(groups).filter(k=>groups[k].length>1).forEach(k=>{
   const rows=groups[k].sort((a,b)=>String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at))||b._row-a._row);
   rows.slice(1).forEach(r=>{osAudit_({id:'LIMPIEZA'},'ANULAR_FICHA_DUPLICADA','AUTOS_OPERACION',k,{fila:r._row,anulada:osClean_(r),conservada:rows[0]._row});ocPatchRow_(t,r._row,{estado_registro:'ANULADO',updated_at:now,updated_by:'LIMPIEZA'});out.push({auto:k,fila:r._row});});
  });
  SpreadsheetApp.flush();Logger.log(JSON.stringify(out));return {anuladas:out};
 }finally{lock.releaseLock();}
}

// ---- Corregir o anular un atajo mal ingresado. Solo el administrador (Alex). ----
function ocQuickRow_(t,p){const r=ocMovRow_(t,p.id);if(r.estado_importacion!=='ATAJO')throw Error('Solo se corrigen movimientos registrados por atajo.');if(Number(r.version||1)!==Number(p.expectedVersion))throw Error('El atajo cambió. Recarga antes de guardar.');return r;}
function ocQuickEdit_(p,actor){
 if(!ocIsAdminUser_(actor))throw Error('Solo el administrador puede corregir atajos.');
 const m='OC_MAESTROS_ID',fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),r=ocQuickRow_(fin,p);
 const q=ocManualValidate_({amount:p.amount,direction:p.direction,date:p.date,description:'atajo'},ocToday_());
 const accounts=ocTable_(m,'CUENTAS_FINANCIERAS').rows.filter(a=>a.cuenta_id===p.accountId&&ocProd_(a));if(accounts.length!==1)throw Error('Cuenta no encontrada.');const account=accounts[0];
 let C=null;if(p.conceptId){const cs=ocTable_(m,'CONCEPTOS_CAJA').rows.filter(c=>c.concepto_id===p.conceptId&&c.habilitado==='SI');if(cs.length!==1)throw Error('Concepto no disponible.');C=ocConcept_(cs[0]);ocValidateConcept_(C);
  if(q.direction==='ENTRADA'&&['GASTO','COSTO'].indexOf(C.nature)>=0||q.direction==='SALIDA'&&C.nature==='INGRESO')throw Error('El concepto no corresponde a si entró o salió dinero.');}
 let car=null;if(C&&C.vehicleOperation&&p.vehicleId){const vs=ocTable_(m,'VEHICULOS').rows.filter(v=>String(v.vehiculo_id)===String(p.vehicleId)&&ocProd_(v));if(vs.length!==1)throw Error('Auto no encontrado.');car={id:String(vs[0].vehiculo_id),patente:String(vs[0].patente||'')};}
 const note=String(p.note||'').trim().slice(0,120),cash=ocIsCash_(account),E={id:'',name:'',version:'',category:'',nature:'',cost:'',recurring:false,vehicleOperation:''},K=C||E;
 const patch=ocBump_(r,actor,{cuenta_id:String(account.cuenta_id),fecha_operacion:q.date,direccion:q.direction,monto:q.amount,descripcion:[C?C.name:'Por asignar',car&&car.patente,note].filter(Boolean).join(' · '),
  monto_confirmado:cash?'SI':'NO',incluir_en_saldo:cash?'SI':'NO',concepto_id:K.id,concepto_nombre:K.name,concepto_version:K.version,categoria:K.category,naturaleza:K.nature,tipo_costo:K.cost,recurrente:C?(K.recurring?'SI':'NO'):'',operacion_auto:K.vehicleOperation,vehiculo_id:car?car.id:'',estado_clasificacion:!C?'PENDIENTE':K.vehicleOperation&&!car?'POR_ASIGNAR_AUTO':'CLASIFICADO'});
 if(typeof osAudit_==='function')osAudit_(actor,'CORREGIR_ATAJO','MOVIMIENTOS_BANCARIOS',p.id,{antes:ocSlimMov_(r),despues:patch});
 ocPatchRow_(fin,r._row,patch);return ocSlimMov_(Object.assign({},r,patch));
}
function ocQuickVoid_(p,actor){
 if(!ocIsAdminUser_(actor))throw Error('Solo el administrador puede anular atajos.');
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),r=ocQuickRow_(t,p);
 if(typeof osAudit_==='function')osAudit_(actor,'ANULAR_ATAJO','MOVIMIENTOS_BANCARIOS',p.id,{monto:r.monto,descripcion:r.descripcion});
 ocPatchRow_(t,r._row,ocBump_(r,actor,{estado_registro:'ANULADO'}));return {id:p.id};
}

// Oportunicars · Liquidaciones y pagos fijos (solo Alex): sueldo JT, arriendo + estacionamientos, Cars and Coffee.
// En el proyecto Apps Script vive al final de Carga.gs. ocExtra_ (Atajo.gs) ya lo llama.
// Modelo: lo que se DEBE (LIQUIDACIONES: persona + período + componente BASE/VARIABLE) está separado de lo que se PAGÓ
// (MOVIMIENTOS_BANCARIOS). IMPUTACIONES_SUELDO une ambos: un pago puede cubrir base y variable, o varios meses,
// y un mes puede pagarse con varios movimientos. Las reglas de variable y tope quedan abiertas: los montos se ingresan a mano.
const OC_LIQ_TABLES={
 LIQUIDACIONES:['liquidacion_id','persona','periodo','componente','monto','nota'],
 IMPUTACIONES_SUELDO:['imputacion_id','movimiento_id','liquidacion_id','persona','monto'],
 // RRHH (solo Alex): ficha del trabajador y eventos (vacaciones, licencias, permisos, ausencias).
 TRABAJADORES:['trabajador_id','persona_liq','nombre','rut','cargo','fecha_ingreso','fecha_termino','tipo_contrato','jornada','afp','salud','sueldo_base','dias_vacaciones_anuales','vacaciones_saldo_inicial','anios_previos','dias_administrativos_anuales','admin_renovacion','email','telefono','banco','cuenta','notas','documentos'],
 RRHH_EVENTOS:['evento_id','trabajador_id','tipo','desde','hasta','dias','nota']
};
const OC_LIQ_META=['ambiente','estado_registro','version','created_at','created_by','updated_at','updated_by'];
const OC_LIQ_CONCEPT={concepto_id:'SUELDO_JT',nombre:'Sueldo JT',categoria:'Remuneraciones',naturaleza:'GASTO',tipo_costo:'FIJO',recurrente:'SI',operacion_auto:'',habilitado:'SI',version:1};
const OC_LIQ_CONCEPTS=[OC_LIQ_CONCEPT,{concepto_id:'ARRIENDO',nombre:'Arriendo y estacionamientos',categoria:'Arriendo',naturaleza:'GASTO',tipo_costo:'FIJO',recurrente:'SI',operacion_auto:'',habilitado:'SI',version:1},{concepto_id:'IMPOSICIONES',nombre:'Imposiciones',categoria:'Remuneraciones',naturaleza:'GASTO',tipo_costo:'FIJO',recurrente:'SI',operacion_auto:'',habilitado:'SI',version:1}];
// Cada obligación (campo persona) tiene sus componentes y el concepto con que se clasifica el pago en la caja.
// compConcept: componentes que se pagan a terceros y se clasifican con otro concepto (imposiciones → «Imposiciones»).
const OC_LIQ_OBLIG={JT:{concept:'SUELDO_JT',comps:['BASE','VARIABLE','IMPOSICIONES'],compConcept:{IMPOSICIONES:'IMPOSICIONES'}},ARRIENDO:{concept:'ARRIENDO',comps:['ARRIENDO','ESTACIONAMIENTO']},CYC:{concept:'C&C',comps:['CUOTA']}};

function ocLiqExtra_(p,actor){
 const actions=['liqLoad','liqSave','liqSeed','liqVoid','liqAllocate','rrhhSave','rrhhEvent','rrhhVoid'];
 if(actions.indexOf(p.action)<0)return undefined;
 if(!ocIsAdminUser_(actor))throw Error('Liquidaciones: acceso solo para Alex.');
 ocLiqEnsure_();
 if(p.action==='liqLoad')return ocLiqData_();
 if(p.action==='liqSave')return ocLiqSave_(p,actor);
 if(p.action==='liqSeed')return ocLiqSeed_(p,actor);
 if(p.action==='liqVoid')return ocLiqVoid_(p,actor);
 if(p.action==='liqAllocate')return ocLiqAllocate_(p,actor);
 if(p.action==='rrhhSave')return ocRrhhSave_(p,actor);
 if(p.action==='rrhhEvent')return ocRrhhEvent_(p,actor);
 if(p.action==='rrhhVoid')return ocRrhhVoid_(p,actor);
}
// Crea las hojas y el concepto «Sueldo JT» la primera vez (sin pasos manuales).
function ocLiqEnsure_(){
 const props=PropertiesService.getScriptProperties();if(props.getProperty('OC_LIQ_READY')==='6')return;
 const book=SpreadsheetApp.openById(ocProperty_('OC_FINANZAS_ID'));
 Object.keys(OC_LIQ_TABLES).forEach(n=>osEnsure_(book,n,OC_LIQ_TABLES[n].concat(OC_LIQ_META)));
 const c=ocTable_('OC_MAESTROS_ID','CONCEPTOS_CAJA');
 OC_LIQ_CONCEPTS.forEach(k=>{if(!c.rows.some(r=>r.concepto_id===k.concepto_id)){ocPatchRow_(c,c.sheet.getLastRow()+1,k);c.rows.push(k);}});
 props.setProperty('OC_LIQ_READY','6');
}
function ocLiqTable_(name){return ocTable_('OC_FINANZAS_ID',name);}
function ocLiqPeriod_(v){
 if(v instanceof Date)return Utilities.formatDate(v,'America/Santiago','yyyy-MM');
 const s=String(v||'').replace(/^'/,'').trim();return /^\d{4}-(0[1-9]|1[0-2])$/.test(s)?s:'';
}
function ocLiqPersona_(v){const s=String(v||'').trim().toUpperCase();if(!Object.prototype.hasOwnProperty.call(OC_LIQ_OBLIG,s))throw Error('Obligación inválida.');return s;}
function ocLiqComp_(persona,c){c=String(c||'');if(OC_LIQ_OBLIG[persona].comps.indexOf(c)<0)throw Error('Componente inválido.');return c;}
function ocLiqRow_(r){const x=osClean_(r);x.periodo=ocLiqPeriod_(r.periodo);x.monto=Number(r.monto)||0;x.version=Number(r.version||1);return x;}
function ocLiqData_(){
 return {
  liquidaciones:ocLiqTable_('LIQUIDACIONES').rows.filter(ocProd_).map(ocLiqRow_),
  imputaciones:ocLiqTable_('IMPUTACIONES_SUELDO').rows.filter(ocProd_).map(r=>{const x=osClean_(r);x.monto=Number(r.monto)||0;return x;}),
  conceptId:OC_LIQ_CONCEPT.concepto_id,
  trabajadores:ocLiqTable_('TRABAJADORES').rows.filter(ocProd_).map(r=>{const x=osClean_(r);['fecha_ingreso','fecha_termino'].forEach(k=>{x[k]=osDate_(String(x[k]||''))?String(x[k]):'';});['sueldo_base','dias_vacaciones_anuales','vacaciones_saldo_inicial','anios_previos','dias_administrativos_anuales'].forEach(k=>{x[k]=r[k]===''||r[k]===undefined?'':Number(r[k]);});x.version=Number(r.version||1);return x;}),
  eventos:ocLiqTable_('RRHH_EVENTOS').rows.filter(ocProd_).map(r=>{const x=osClean_(r);x.desde=osDate_(String(x.desde||''))?String(x.desde):'';x.hasta=osDate_(String(x.hasta||''))?String(x.hasta):'';x.dias=Number(r.dias)||0;x.version=Number(r.version||1);return x;}),
  obligaciones:Object.keys(OC_LIQ_OBLIG).reduce((o,k)=>{o[k]={concept:OC_LIQ_OBLIG[k].concept,comps:OC_LIQ_OBLIG[k].comps,compConcept:OC_LIQ_OBLIG[k].compConcept||{}};return o;},{})
 };
}
function ocLiqStamp_(prior,actor){const now=new Date().toISOString();return {ambiente:'PRODUCCION',estado_registro:'ACTIVO',version:(prior?Number(prior.version||1):0)+1,created_at:prior?prior.created_at:now,created_by:prior?prior.created_by:actor.id,updated_at:now,updated_by:actor.id};}
function ocLiqId_(persona,periodo,componente){return 'LIQ-'+persona.replace(/[^A-Z0-9]/g,'')+'-'+periodo+'-'+componente;}
// Crea o edita una línea (BASE o VARIABLE) de un período. Una sola línea activa por persona+período+componente.
function ocLiqSave_(p,actor){
 const r=p.record||{},persona=ocLiqPersona_(r.persona),periodo=ocLiqPeriod_(r.periodo),componente=ocLiqComp_(persona,r.componente);
 if(!periodo)throw Error('Período inválido (AAAA-MM).');
 const monto=Number(r.monto);if(!Number.isSafeInteger(monto)||monto<0||monto>1000000000)throw Error('Monto inválido.');
 const nota=String(r.nota||'').trim().slice(0,300);
 const t=ocLiqTable_('LIQUIDACIONES'),same=t.rows.filter(x=>ocProd_(x)&&String(x.persona).toUpperCase()===persona&&ocLiqPeriod_(x.periodo)===periodo&&x.componente===componente);
 const id=String(r.liquidacion_id||'')||ocLiqId_(persona,periodo,componente);
 if(same.some(x=>x.liquidacion_id!==id))throw Error('Ya existe '+componente+' de '+periodo+' para '+persona+'. Edítala.');
 const prior=t.rows.filter(x=>ocProd_(x)&&x.liquidacion_id===id)[0];
 if(Number(prior?prior.version||1:0)!==Number(p.expectedVersion||0))throw Error('La liquidación cambió. Recarga antes de guardar.');
 const patch=Object.assign({liquidacion_id:id,persona:persona,periodo:"'"+periodo,componente:componente,monto:monto,nota:nota},ocLiqStamp_(prior,actor));
 osAudit_(actor,'LIQ_GUARDAR','LIQUIDACIONES',id,{antes:prior?osClean_(prior):null,despues:patch});
 ocPatchRow_(t,prior?prior._row:t.sheet.getLastRow()+1,patch);
 return ocLiqData_();
}
// Genera un componente fijo (p. ej. BASE o ARRIENDO) en cada mes faltante entre dos períodos (no toca meses que ya lo tienen).
function ocLiqSeed_(p,actor){
 const persona=ocLiqPersona_(p.persona),comp=ocLiqComp_(persona,p.componente||OC_LIQ_OBLIG[persona].comps[0]),from=ocLiqPeriod_(p.desde),to=ocLiqPeriod_(p.hasta),base=Number(p.base);
 if(!from||!to||from>to)throw Error('Rango de meses inválido.');
 if(!Number.isSafeInteger(base)||base<0||base>1000000000)throw Error('Monto inválido.');
 const t=ocLiqTable_('LIQUIDACIONES'),have=new Set(t.rows.filter(x=>ocProd_(x)&&String(x.persona).toUpperCase()===persona&&x.componente===comp).map(x=>ocLiqPeriod_(x.periodo)));
 let y=Number(from.slice(0,4)),m=Number(from.slice(5,7)),n=0;
 for(let guard=0;guard<60;guard++){
  const per=y+'-'+String(m).padStart(2,'0');if(per>to)break;
  if(!have.has(per)){const id=ocLiqId_(persona,per,comp);ocPatchRow_(t,t.sheet.getLastRow()+1,Object.assign({liquidacion_id:id,persona:persona,periodo:"'"+per,componente:comp,monto:base,nota:''},ocLiqStamp_(null,actor)));t.rows.push({liquidacion_id:id});n++;}
  m++;if(m>12){m=1;y++;}
 }
 osAudit_(actor,'LIQ_GENERAR','LIQUIDACIONES',persona,{componente:comp,desde:from,hasta:to,monto:base,creadas:n});
 return ocLiqData_();
}
function ocLiqVoid_(p,actor){
 const t=ocLiqTable_('LIQUIDACIONES'),r=t.rows.filter(x=>ocProd_(x)&&x.liquidacion_id===p.id)[0];if(!r)throw Error('Liquidación no encontrada.');
 if(Number(r.version||1)!==Number(p.expectedVersion))throw Error('La liquidación cambió. Recarga.');
 if(ocLiqTable_('IMPUTACIONES_SUELDO').rows.some(x=>ocProd_(x)&&x.liquidacion_id===p.id))throw Error('Tiene pagos imputados: quítalos antes de anularla.');
 const patch={estado_registro:'ANULADO',updated_at:new Date().toISOString(),updated_by:actor.id,version:Number(r.version||1)+1};
 osAudit_(actor,'LIQ_ANULAR','LIQUIDACIONES',p.id,{antes:osClean_(r)});ocPatchRow_(t,r._row,patch);
 return ocLiqData_();
}
// Reemplaza la imputación completa de un movimiento: items=[{liquidacionId,monto}] (vacío = quitar).
// Si el movimiento no tiene concepto, queda clasificado con el concepto de la obligación (Sueldo JT, Arriendo, C&C).
function ocLiqAllocate_(p,actor){
 const mt=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),mv=mt.rows.filter(r=>ocProd_(r)&&String(r.movimiento_id)===String(p.movementId));
 if(mv.length!==1)throw Error('Movimiento no encontrado o duplicado.');const m=mv[0];
 if(m.direccion!=='SALIDA')throw Error('Solo se imputan egresos (salidas de dinero).');
 const total=Number(m.monto);if(!Number.isSafeInteger(total)||total<=0)throw Error('El movimiento no tiene importe.');
 const items=Array.isArray(p.items)?p.items:[];if(items.length>40)throw Error('Demasiadas líneas.');
 const lt=ocLiqTable_('LIQUIDACIONES'),liqs={};lt.rows.filter(ocProd_).forEach(r=>{liqs[r.liquidacion_id]=r;});
 const seen={};let sum=0;
 const clean=items.map(it=>{
  const id=String(it.liquidacionId||''),monto=Number(it.monto);
  if(!liqs[id])throw Error('Liquidación no encontrada: '+id);if(seen[id])throw Error('Liquidación repetida.');seen[id]=1;
  if(!Number.isSafeInteger(monto)||monto<=0)throw Error('Monto inválido en la imputación.');sum+=monto;
  return {id:id,monto:monto,persona:String(liqs[id].persona),comp:String(liqs[id].componente)};
 });
 if(sum>total)throw Error('Lo imputado ('+sum+') supera el monto del movimiento ('+total+').');
 const owners=Array.from(new Set(clean.map(x=>x.persona)));if(owners.length>1)throw Error('Un pago se imputa a una sola obligación.');
 const classify=clean.length&&!m.concepto_id;
 if(classify&&Number(m.version||1)!==Number(p.expectedVersion))throw Error('El movimiento cambió. Recarga antes de guardar.');
 const it=ocLiqTable_('IMPUTACIONES_SUELDO'),now=new Date().toISOString(),prev=it.rows.filter(r=>ocProd_(r)&&String(r.movimiento_id)===String(m.movimiento_id));
 osAudit_(actor,'LIQ_IMPUTAR','IMPUTACIONES_SUELDO',String(m.movimiento_id),{antes:prev.map(osClean_),despues:clean});
 prev.forEach(r=>ocPatchRow_(it,r._row,{estado_registro:'ANULADO',updated_at:now,updated_by:actor.id,version:Number(r.version||1)+1}));
 clean.forEach(x=>{ocPatchRow_(it,it.sheet.getLastRow()+1,Object.assign({imputacion_id:'IMP-'+Utilities.getUuid(),movimiento_id:String(m.movimiento_id),liquidacion_id:x.id,persona:x.persona,monto:x.monto},ocLiqStamp_(null,actor)));});
 let movement=null;
 if(classify){
  // Si todo el pago es de un componente que se paga a terceros (imposiciones), se clasifica con ese concepto.
  const ob=OC_LIQ_OBLIG[owners[0]]||OC_LIQ_OBLIG.JT,cc=ob.compConcept||{},comps=Array.from(new Set(clean.map(x=>x.comp)));
  if(comps.some(c=>cc[c])&&comps.length>1)throw Error('Un pago de imposiciones no se mezcla con sueldo: impútalo por separado.');
  const cid=(comps.length===1&&cc[comps[0]])||ob.concept,row=ocTable_('OC_MAESTROS_ID','CONCEPTOS_CAJA').rows.filter(r=>r.concepto_id===cid&&r.habilitado==='SI')[0];
  if(!row)throw Error('Falta el concepto '+cid+' en la caja.');const c=ocConcept_(row);
  const patch={concepto_id:c.id,concepto_nombre:c.name,concepto_version:c.version,categoria:c.category,naturaleza:c.nature,tipo_costo:c.cost,recurrente:c.recurring?'SI':'NO',operacion_auto:'',vehiculo_id:'',estado_clasificacion:'CLASIFICADO',updated_at:now,updated_by:actor.id,version:Number(m.version||1)+1};
  ocPatchRow_(mt,m._row,patch);movement=ocSlimMov_(Object.assign({},m,patch));
 }
 return Object.assign(ocLiqData_(),{movement:movement});
}

// ---------- RRHH (solo Alex): ficha del trabajador y eventos ----------
// osDate_ solo valida (devuelve true/false): la fecha se guarda como texto AAAA-MM-DD.
function ocRrhhDate_(v,label,req){const s=String(v||'').trim();if(!s){if(req)throw Error('Fecha inválida: '+label);return '';}if(!osDate_(s))throw Error('Fecha inválida: '+label);return s;}
function ocRrhhNum_(v,label,max){if(v===''||v===null||v===undefined)return '';const n=Number(v);if(!isFinite(n)||n<0||n>max)throw Error('Valor inválido: '+label);return Math.round(n*100)/100;}
function ocRrhhSave_(p,actor){
 const r=p.record||{},t=ocLiqTable_('TRABAJADORES'),txt=(k,n)=>String(r[k]||'').trim().slice(0,n||120);
 const nombre=txt('nombre');if(!nombre)throw Error('Falta el nombre.');
 const id=String(r.trabajador_id||'')||'TRB-'+Utilities.getUuid().slice(0,8);if(!/^[\w-]{3,60}$/.test(id))throw Error('Identificador inválido.');
 const prior=t.rows.filter(x=>ocProd_(x)&&x.trabajador_id===id)[0];
 if(Number(prior?prior.version||1:0)!==Number(p.expectedVersion||0))throw Error('La ficha cambió. Recarga antes de guardar.');
 const persona=String(r.persona_liq||'').toUpperCase();if(persona&&!OC_LIQ_OBLIG[persona])throw Error('Obligación de sueldo inválida.');
 const patch=Object.assign({trabajador_id:id,persona_liq:persona,nombre:nombre,rut:txt('rut',15),cargo:txt('cargo'),fecha_ingreso:ocRrhhDate_(r.fecha_ingreso,'ingreso',true),fecha_termino:ocRrhhDate_(r.fecha_termino,'término',false),
  tipo_contrato:txt('tipo_contrato',40),jornada:txt('jornada',40),afp:txt('afp',40),salud:txt('salud',40),sueldo_base:ocRrhhNum_(r.sueldo_base,'sueldo base',1e9),
  dias_vacaciones_anuales:ocRrhhNum_(r.dias_vacaciones_anuales===''||r.dias_vacaciones_anuales===undefined?15:r.dias_vacaciones_anuales,'días de vacaciones',60),vacaciones_saldo_inicial:ocRrhhNum_(r.vacaciones_saldo_inicial,'saldo inicial',200),
  anios_previos:ocRrhhNum_(r.anios_previos,'años cotizados previos',40),dias_administrativos_anuales:ocRrhhNum_(r.dias_administrativos_anuales,'días administrativos',30),admin_renovacion:String(r.admin_renovacion||'')==='CALENDARIO'?'CALENDARIO':'ANIVERSARIO',email:txt('email'),telefono:txt('telefono',40),banco:txt('banco',60),cuenta:txt('cuenta',40),notas:txt('notas',1000),documentos:txt('documentos',3000)},ocLiqStamp_(prior,actor));
 ['rut','cuenta','telefono'].forEach(k=>{if(patch[k])patch[k]="'"+patch[k];});
 osAudit_(actor,'RRHH_FICHA','TRABAJADORES',id,{antes:prior?osClean_(prior):null,despues:patch});
 ocPatchRow_(t,prior?prior._row:t.sheet.getLastRow()+1,patch);
 return ocLiqData_();
}
// Tipos de registro: vacaciones, licencias, permisos legales (art. 66, 66 bis, 195, 207 bis CT) y beneficios de la empresa.
const OC_RRHH_TIPOS=['VACACIONES','LICENCIA','ADMINISTRATIVO','MATRIMONIO','NACIMIENTO','DUELO_HIJO','DUELO_CONYUGE','DUELO_GESTACION','DUELO_FAMILIA','EXAMEN','PERMISO','SIN_GOCE','AUSENCIA','OTRO'];
function ocRrhhEvent_(p,actor){
 const r=p.record||{},t=ocLiqTable_('RRHH_EVENTOS');
 if(!ocLiqTable_('TRABAJADORES').rows.some(x=>ocProd_(x)&&x.trabajador_id===String(r.trabajador_id)))throw Error('Trabajador no encontrado.');
 const tipo=String(r.tipo||'');if(OC_RRHH_TIPOS.indexOf(tipo)<0)throw Error('Tipo inválido.');
 const desde=ocRrhhDate_(r.desde,'desde',true),hasta=ocRrhhDate_(r.hasta||r.desde,'hasta',true);if(hasta<desde)throw Error('«Hasta» es anterior a «desde».');
 const dias=ocRrhhNum_(r.dias,'días',366);if(dias==='')throw Error('Indica los días.');
 const id=String(r.evento_id||'')||'EVT-'+Utilities.getUuid().slice(0,12);
 const prior=t.rows.filter(x=>ocProd_(x)&&x.evento_id===id)[0];
 if(Number(prior?prior.version||1:0)!==Number(p.expectedVersion||0))throw Error('El registro cambió. Recarga antes de guardar.');
 const patch=Object.assign({evento_id:id,trabajador_id:String(r.trabajador_id),tipo:tipo,desde:desde,hasta:hasta,dias:dias,nota:String(r.nota||'').trim().slice(0,300)},ocLiqStamp_(prior,actor));
 osAudit_(actor,'RRHH_EVENTO','RRHH_EVENTOS',id,{antes:prior?osClean_(prior):null,despues:patch});
 ocPatchRow_(t,prior?prior._row:t.sheet.getLastRow()+1,patch);
 return ocLiqData_();
}
function ocRrhhVoid_(p,actor){
 const t=ocLiqTable_('RRHH_EVENTOS'),r=t.rows.filter(x=>ocProd_(x)&&x.evento_id===p.id)[0];if(!r)throw Error('Registro no encontrado.');
 if(Number(r.version||1)!==Number(p.expectedVersion))throw Error('El registro cambió. Recarga.');
 osAudit_(actor,'RRHH_ANULAR','RRHH_EVENTOS',p.id,{antes:osClean_(r)});
 ocPatchRow_(t,r._row,{estado_registro:'ANULADO',updated_at:new Date().toISOString(),updated_by:actor.id,version:Number(r.version||1)+1});
 return ocLiqData_();
}

// Oportunicars · Socios (Configuración). Lista cerrada para asignar los aportes de capital.
// En el proyecto Apps Script vive al final de Carga.gs. ocExtra_ (Atajo.gs) ya lo llama.
const OC_SOCIOS_FIELDS=['socio_id','nombre','habilitado','ambiente','estado_registro','version','created_at','created_by','updated_at','updated_by'];
function ocSociosExtra_(p,actor){
 if(['socios','socioSave'].indexOf(p.action)<0)return undefined;
 ocSociosEnsure_();
 if(p.action==='socios')return ocSociosList_();
 if(!actor.manage)throw Error('Solo Gerencia o Administración edita socios.');
 const r=p.record||{},nombre=String(r.nombre||'').trim().replace(/\s+/g,' ');
 if(!/^[\wÁÉÍÓÚÑáéíóúñ .'-]{2,60}$/.test(nombre))throw Error('Nombre de socio inválido.');
 const habilitado=r.habilitado==='NO'?'NO':'SI',t=ocTable_('OC_MAESTROS_ID','SOCIOS');
 const id=String(r.socio_id||'')||'SOCIO-'+nombre.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,30);
 if(t.rows.some(x=>ocProd_(x)&&x.socio_id!==id&&String(x.nombre).trim().toLowerCase()===nombre.toLowerCase()))throw Error('Ese socio ya existe.');
 const prior=t.rows.filter(x=>ocProd_(x)&&x.socio_id===id)[0];
 if(Number(prior?prior.version||1:0)!==Number(p.expectedVersion||0))throw Error('El socio cambió. Recarga.');
 const now=new Date().toISOString(),patch={socio_id:id,nombre:nombre,habilitado:habilitado,ambiente:'PRODUCCION',estado_registro:'ACTIVO',version:(prior?Number(prior.version||1):0)+1,created_at:prior?prior.created_at:now,created_by:prior?prior.created_by:actor.id,updated_at:now,updated_by:actor.id};
 osAudit_(actor,'SOCIO_GUARDAR','SOCIOS',id,{antes:prior?osClean_(prior):null,despues:patch});
 ocPatchRow_(t,prior?prior._row:t.sheet.getLastRow()+1,patch);return ocSociosList_();
}
function ocSociosEnsure_(){
 const props=PropertiesService.getScriptProperties();if(props.getProperty('OC_SOCIOS_READY')==='1')return;
 osEnsure_(SpreadsheetApp.openById(ocProperty_('OC_MAESTROS_ID')),'SOCIOS',OC_SOCIOS_FIELDS);
 props.setProperty('OC_SOCIOS_READY','1');
}
function ocSociosList_(){return ocTable_('OC_MAESTROS_ID','SOCIOS').rows.filter(ocProd_).map(r=>({socio_id:String(r.socio_id),nombre:String(r.nombre),habilitado:String(r.habilitado||'SI'),version:Number(r.version||1)}));}

// Oportunicars · Extras: parámetros (costo de estacionamiento), edición completa de movimientos y control de sesiones.
// En el proyecto Apps Script vive al final de Carga.gs. ocExtra_ (Atajo.gs) ya lo llama.

// ---------- Parámetros ----------
// Autos con más de N días de inventario suman costo de estacionamiento: (días − N) × valor por día.
// Negocio y rentabilidad: reglas, comisiones, canales, cierres, dueños, precios y supuestos (JSON por clave, ≤8.500 caracteres).
const OC_NEG_KEYS=['rules','commissions','channels','closed','owners','prices','plan','taxes'];
function ocNegocio_(){const p=PropertiesService.getScriptProperties(),o={};OC_NEG_KEYS.forEach(k=>{const v=p.getProperty('OC_NEG_'+k.toUpperCase());try{o[k]=v?JSON.parse(v):null;}catch(e){o[k]=null;}});return o;}
function ocSettings_(){
 const p=PropertiesService.getScriptProperties(),n=(k,d)=>{const v=Number(p.getProperty(k));return Number.isFinite(v)&&p.getProperty(k)!==null?v:d;};
 return {parkingDays:n('OC_PARKING_DAYS',30),parkingRate:n('OC_PARKING_RATE',1),negocio:ocNegocio_()};
}
function ocSaveSettings_(p,actor){
 if(!actor.manage)throw Error('Solo Gerencia o Administración cambia parámetros.');
 if(p.negocioKey!==undefined){
  const k=String(p.negocioKey);if(OC_NEG_KEYS.indexOf(k)<0)throw Error('Parámetro de negocio desconocido.');
  const txt=JSON.stringify(p.negocioValue===undefined?null:p.negocioValue);if(txt.length>8500)throw Error('Demasiados datos para guardar en «'+k+'».');
  PropertiesService.getScriptProperties().setProperty('OC_NEG_'+k.toUpperCase(),txt);osAudit_(actor,'PARAMETROS','PROPIEDADES','NEGOCIO_'+k.toUpperCase(),{largo:txt.length});
  return ocSettings_();
 }
 const days=Number(p.parkingDays),rate=Number(p.parkingRate);
 if(!Number.isSafeInteger(days)||days<0||days>3650)throw Error('Días libres inválidos.');
 if(!Number.isSafeInteger(rate)||rate<0||rate>10000000)throw Error('Valor por día inválido.');
 const b0=ocSettings_(),before={parkingDays:b0.parkingDays,parkingRate:b0.parkingRate};PropertiesService.getScriptProperties().setProperties({OC_PARKING_DAYS:String(days),OC_PARKING_RATE:String(rate)});
 osAudit_(actor,'PARAMETROS','PROPIEDADES','ESTACIONAMIENTO',{antes:before,despues:{parkingDays:days,parkingRate:rate}});
 return ocSettings_();
}

// ---------- Edición completa de un movimiento (rueda → Editar) ----------
// Lo ingresado por personas (a mano o por atajo) se corrige entero: cuenta, fecha, monto, ingreso/egreso, descripción, concepto y auto,
// y se puede eliminar. Lo importado del banco o de Mercado Pago conserva cuenta, fecha, monto y descripción: solo se corrige
// ingreso/egreso, concepto y auto; nunca se elimina.
function ocMovOwn_(r){return ['MANUAL','ATAJO'].indexOf(String(r.estado_importacion||''))>=0||String(r.origen||'')==='MANUAL';}
function ocMovCanEdit_(r,actor){return actor.manage||ocIsAdminUser_(actor)||String(r.created_by||'')===String(actor.id);}
function ocMovEdit_(p,actor){
 const m='OC_MAESTROS_ID',fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),r=ocMovRow_(fin,p.id);
 if(Number(r.version||1)!==Number(p.expectedVersion))throw Error('El movimiento cambió. Recarga antes de guardar.');
 if(!ocMovCanEdit_(r,actor))throw Error('Solo quien lo registró o Gerencia puede corregirlo.');
 const own=ocMovOwn_(r),f=p.fields||{},patch={};
 const day=v=>v instanceof Date?Utilities.formatDate(v,'America/Santiago','yyyy-MM-dd'):String(v||'');
 if(own){
  const q=ocManualValidate_({amount:f.amount,direction:f.direction,date:f.date,description:f.description},ocToday_());
  const accounts=ocTable_(m,'CUENTAS_FINANCIERAS').rows.filter(a=>a.cuenta_id===f.accountId&&ocProd_(a));if(accounts.length!==1)throw Error('Cuenta no encontrada.');
  Object.assign(patch,{cuenta_id:String(f.accountId),fecha_operacion:q.date,monto:q.amount,direccion:q.direction,descripcion:q.description});
  if(ocIsCash_(accounts[0]))Object.assign(patch,{monto_confirmado:'SI',incluir_en_saldo:'SI'});
 }else{
  if(f.accountId&&f.accountId!==String(r.cuenta_id)||f.date&&f.date!==day(r.fecha_operacion)||f.amount!==undefined&&f.amount!==''&&Number(f.amount)!==Number(r.monto))throw Error('Movimiento importado: cuenta, fecha y monto vienen del banco y no se cambian.');
  if(['ENTRADA','SALIDA'].indexOf(f.direction)<0)throw Error('Indica si fue ingreso o egreso.');
  patch.direccion=f.direction;
 }
 const dir=patch.direccion;
 // Concepto y auto: vacío = por asignar. Aportes, préstamos y transferencias se asignan desde la caja (piden detalle).
 const keepLinks=String(f.conceptId||'')===String(r.concepto_id||'');
 let C=null;
 if(f.conceptId){
  const cs=ocTable_(m,'CONCEPTOS_CAJA').rows.filter(c=>c.concepto_id===f.conceptId&&c.habilitado==='SI');if(cs.length!==1)throw Error('Concepto no disponible.');C=ocConcept_(cs[0]);ocValidateConcept_(C);
  if(dir==='ENTRADA'&&['GASTO','COSTO'].indexOf(C.nature)>=0||dir==='SALIDA'&&C.nature==='INGRESO')throw Error('El concepto no corresponde a si entró o salió dinero.');
  if(!keepLinks&&['APORTE_CAPITAL','PRESTAMO'].indexOf(C.nature)>=0)throw Error('Aportes y préstamos se asignan desde la caja (piden socio o préstamo).');
  if(keepLinks&&C.nature==='APORTE_CAPITAL'&&dir!=='ENTRADA')throw Error('Un aporte siempre es ingreso.');
 }
 let car='';
 if(C&&C.vehicleOperation&&f.vehicleId){const vs=ocTable_(m,'VEHICULOS').rows.filter(v=>String(v.vehiculo_id)===String(f.vehicleId)&&ocProd_(v));if(vs.length!==1)throw Error('Auto no encontrado.');car=String(vs[0].vehiculo_id);}
 const E={id:'',name:'',version:'',category:'',nature:'',cost:'',recurring:false,vehicleOperation:''},K=C||E;
 Object.assign(patch,{concepto_id:K.id,concepto_nombre:K.name,concepto_version:K.version,categoria:K.category,naturaleza:K.nature,tipo_costo:K.cost,recurrente:C?(K.recurring?'SI':'NO'):'',operacion_auto:K.vehicleOperation,vehiculo_id:car,estado_clasificacion:!C?'PENDIENTE':K.vehicleOperation&&!car?'POR_ASIGNAR_AUTO':'CLASIFICADO'});
 if(!keepLinks)Object.assign(patch,{actividad_id:'',proyeccion_id:'',prestamo_id:'',componente_prestamo:'',socio:'',aporte_id:''});
 const full=ocBump_(r,actor,patch);
 osAudit_(actor,'EDITAR_MOVIMIENTO','MOVIMIENTOS_BANCARIOS',p.id,{propio:own,antes:ocSlimMov_(r),despues:full});
 ocPatchRow_(fin,r._row,full);return ocSlimMov_(Object.assign({},r,full));
}
function ocMovVoid_(p,actor){
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),r=ocMovRow_(t,p.id);
 if(Number(r.version||1)!==Number(p.expectedVersion))throw Error('El movimiento cambió. Recarga antes de eliminar.');
 if(!ocMovOwn_(r))throw Error('Los movimientos del banco o de Mercado Pago no se eliminan.');
 if(!ocMovCanEdit_(r,actor))throw Error('Solo quien lo registró o Gerencia puede eliminarlo.');
 osAudit_(actor,'ELIMINAR_MOVIMIENTO','MOVIMIENTOS_BANCARIOS',p.id,{antes:ocSlimMov_(r)});
 ocPatchRow_(t,r._row,ocBump_(r,actor,{estado_registro:'ANULADO'}));return {id:p.id};
}

// ---------- Usuarios ----------
function ocIsJT_(actor){return /^(jt|jos[eé]\s*tom[aá]s)\b/i.test(String(actor&&actor.name||'').trim());}

// ---------- Sesiones ----------
// Solo correos @oportunicars.cl. Cada correo puede tener hasta 3 sesiones abiertas (p. ej. computador, web del teléfono y atajo);
// al abrir una cuarta se cierra la que lleva más tiempo sin usarse.
const OC_SESSION_MAX=3;
function ocSessionGuard_(u,token){
 if(!/@oportunicars\.cl$/i.test(String(u&&u.email||'').trim()))throw Error('Solo se permiten cuentas @oportunicars.cl.');
 let sid='';try{sid=String(JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(token.split('.')[1].replace(/=+$/,'')+'==='.slice((token.split('.')[1].length+3)%4))).getDataAsString()).session_id||'');}catch(e){sid='';}
 if(!sid)return;
 const props=PropertiesService.getScriptProperties(),key='OC_SES_'+u.id,now=Date.now();
 let list=[];try{list=JSON.parse(props.getProperty(key)||'[]');}catch(e){list=[];}
 const mine=list.filter(x=>x.s===sid)[0];
 if(mine){if(mine.x)throw Error('SESION_CERRADA: se abrieron más de '+OC_SESSION_MAX+' sesiones con tu correo. Ingresa nuevamente.');if(now-mine.t<3600000)return;mine.t=now;}
 else list.push({s:sid,t:now});
 const live=list.filter(x=>!x.x).sort((a,b)=>b.t-a.t);
 live.slice(OC_SESSION_MAX).forEach(x=>{x.x=1;});
 list=list.filter(x=>!x.x||now-x.t<90*86400000).slice(-20);
 props.setProperty(key,JSON.stringify(list));
}

// ---------- Dividir un pago ----------
// Un movimiento (p. ej. 90.000 de lavados de 3 autos) se reemplaza por N partes que suman exactamente su monto.
// Las partes heredan cuenta, fecha, signo, confirmación y concepto (sin auto) y se trabajan como cualquier movimiento;
// el original queda anulado (no suma) y marcado como dividido. «Unir» deshace la división.
function ocMovSplit_(p,actor){
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),r=ocMovRow_(t,p.id);
 if(Number(r.version||1)!==Number(p.expectedVersion))throw Error('El movimiento cambió. Recarga antes de dividir.');
 const total=Number(r.monto);if(!Number.isSafeInteger(total)||total<=1)throw Error('El movimiento no tiene un monto que dividir.');
 // Cada parte es un monto con signo respecto del movimiento: positivo = mismo sentido; negativo = sentido contrario
 // (p. ej. la comisión de un link de pago dentro de un ingreso). La suma con signo debe dar exactamente el monto original.
 const parts=Array.isArray(p.parts)?p.parts.map(Number):[];
 if(parts.length<2||parts.length>20)throw Error('Divide en 2 a 20 partes.');
 if(parts.some(x=>!Number.isSafeInteger(x)||x===0))throw Error('Cada parte debe ser un monto distinto de cero.');
 if(parts.some(x=>x<0)&&['ENTRADA','SALIDA'].indexOf(String(r.direccion))<0)throw Error('Define si el movimiento es ingreso o egreso antes de dividirlo con partes de signo contrario.');
 if(!parts.some(x=>x>0))throw Error('Al menos una parte debe ir en el mismo sentido del movimiento.');
 // «comision»: el movimiento trae el BRUTO y a la cuenta llegó el LÍQUIDO. Partes = [+bruto, −comisión]:
 // entra la venta completa y sale la comisión; el total pasa a ser el líquido (lo que de verdad llegó).
 const comision=p.mode==='comision';
 if(comision){
  if(String(r.direccion)!=='ENTRADA')throw Error('Separar comisión es solo para ingresos.');
  if(parts.length!==2||parts[0]!==total||!(parts[1]<0)||-parts[1]>=total)throw Error('La comisión debe ser mayor que cero y menor que '+total+'.');
 }else if(parts.reduce((a,b)=>a+b,0)!==total)throw Error('Las partes deben sumar exactamente '+total+' (las de sentido contrario restan).');
 const opuesto=String(r.direccion)==='ENTRADA'?'SALIDA':'ENTRADA';
 if(r.prestamo_id||r.socio||r.aporte_id)throw Error('Deshaz la asignación de aporte o préstamo antes de dividir.');
 try{if(ocTable_('OC_FINANZAS_ID','IMPUTACIONES_SUELDO').rows.some(x=>ocProd_(x)&&String(x.movimiento_id)===String(r.movimiento_id)))throw Error('IMP');}catch(e){if(e.message==='IMP')throw Error('Quita la imputación en Liquidaciones antes de dividir.');}
 const now=new Date().toISOString(),tag=Utilities.getUuid().slice(0,4),n=parts.length,base=String(r.movimiento_id),desc=String(r.descripcion||r.referencia||'Movimiento').replace(/^✂ \d+\/\d+ · /,'');
 const keepBase=!!r.concepto_id&&['APORTE_CAPITAL','PRESTAMO'].indexOf(String(r.naturaleza))<0;
 const out=parts.map((monto,i)=>{
  const id=base+'-D'+(i+1)+tag,contra=monto<0,keepConcept=keepBase&&!contra;monto=Math.abs(monto);
  const row={movimiento_id:id,cuenta_id:r.cuenta_id,fecha_operacion:r.fecha_operacion,fecha_original:r.fecha_original||'',moneda:r.moneda||'CLP',direccion:contra?opuesto:(r.direccion||''),monto:monto,
   descripcion:'✂ '+(i+1)+'/'+n+' · '+(comision?(contra?'Comisión · ':'Venta (bruto) · '):'')+desc,referencia:base,hash_origen:'DIV|'+id,ambiente:'PRODUCCION',estado_registro:'ACTIVO',origen:'CALCULO',calidad:r.calidad||'',
   monto_confirmado:r.monto_confirmado||'NO',incluir_en_saldo:r.incluir_en_saldo||'NO',tipo_fuente:r.tipo_fuente||'',estado_fuente:r.estado_fuente||'',estado_importacion:'DIVISION',
   concepto_id:keepConcept?r.concepto_id:'',concepto_nombre:keepConcept?r.concepto_nombre:'',concepto_version:keepConcept?r.concepto_version:'',categoria:keepConcept?r.categoria:'',naturaleza:keepConcept?r.naturaleza:'',tipo_costo:keepConcept?r.tipo_costo:'',recurrente:keepConcept?r.recurrente:'',operacion_auto:keepConcept?r.operacion_auto:'',vehiculo_id:'',
   estado_clasificacion:!keepConcept?'PENDIENTE':r.operacion_auto?'POR_ASIGNAR_AUTO':'CLASIFICADO',observacion:(comision?(contra?'Comisión':'Monto bruto')+' separado de ':'División '+(i+1)+' de '+n+' de ')+base,version:1,created_at:now,created_by:actor.id,updated_at:now,updated_by:actor.id};
  Object.keys(row).forEach(k=>{if(t.headers.indexOf(k)<0)delete row[k];});
  return row;
 });
 osAudit_(actor,comision?'SEPARAR_COMISION':'DIVIDIR_MOVIMIENTO','MOVIMIENTOS_BANCARIOS',base,{monto:total,partes:parts,modo:comision?'comision':'partes',ids:out.map(x=>x.movimiento_id)});
 out.forEach(row=>{ocPatchRow_(t,t.sheet.getLastRow()+1,row);});
 const pp=ocBump_(r,actor,{estado_registro:'ANULADO'});if(t.headers.indexOf('observacion')>=0)pp.observacion='DIVIDIDO en '+n+' partes';
 ocPatchRow_(t,r._row,pp);
 return {parentId:base,children:out.map(ocSlimMov_)};
}
function ocMovUnsplit_(p,actor){
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),base=String(p.parentId||'');
 const kids=t.rows.filter(r=>ocProd_(r)&&String(r.estado_importacion)==='DIVISION'&&String(r.referencia)===base);
 if(!kids.length)throw Error('No hay partes activas de esa división.');
 try{const imp=ocTable_('OC_FINANZAS_ID','IMPUTACIONES_SUELDO').rows;if(kids.some(k=>imp.some(x=>ocProd_(x)&&String(x.movimiento_id)===String(k.movimiento_id))))throw Error('IMP');}catch(e){if(e.message==='IMP')throw Error('Quita las imputaciones de las partes en Liquidaciones antes de unir.');}
 const parents=t.rows.filter(r=>String(r.movimiento_id)===base&&r.ambiente==='PRODUCCION');if(parents.length!==1)throw Error('No se encontró el movimiento original.');
 const parent=parents[0];
 osAudit_(actor,'UNIR_DIVISION','MOVIMIENTOS_BANCARIOS',base,{partes:kids.map(k=>k.movimiento_id)});
 kids.forEach(k=>ocPatchRow_(t,k._row,ocBump_(k,actor,{estado_registro:'ANULADO'})));
 const pp=ocBump_(parent,actor,{estado_registro:'ACTIVO'});if(t.headers.indexOf('observacion')>=0)pp.observacion='';
 ocPatchRow_(t,parent._row,pp);
 return {parent:ocSlimMov_(Object.assign({},parent,pp)),removed:kids.map(k=>String(k.movimiento_id))};
}

function ocExtrasExtra_(p,actor){
 if(p.action==='settings')return ocSettings_();
 if(p.action==='saveSettings')return ocSaveSettings_(p,actor);
 if(p.action==='movEdit')return ocMovEdit_(p,actor);
 if(p.action==='movVoid')return ocMovVoid_(p,actor);
 if(p.action==='movSplit')return ocMovSplit_(p,actor);
 if(p.action==='movUnsplit')return ocMovUnsplit_(p,actor);
 return undefined;
}

// Oportunicars · Importación de cartolas bancarias pegadas desde Administrar (solo Alex).
// Archivo NUEVO: crear 'Cartolas.gs' y pegar todo. ocExtra_ (Atajo.gs) ya lo llama con ocCartolaExtra_.
// La web interpreta el formato de cada banco (cartolas.js); aquí se vuelve a comprobar la cadena de saldos,
// se descartan los movimientos ya importados (misma huella) y se escriben todos de una vez.
// La hoja valida valores: origen ∈ {DEMO,MANUAL,IMPORTACION,API,CALCULO}; referencia debe ser texto (el docto se guarda con ' para no perder los ceros).

function ocCartolaExtra_(p,actor){
 if(p.action==='cartolaImport')return ocCartolaImport_(p,actor);
 if(p.action==='cartolaVoid')return ocCartolaVoid_(p,actor);
 if(p.action==='mpActivityImport')return ocMpActivityImport_(p,actor);
 if(p.action==='autoTransfers'){if(!actor.manage&&!ocIsAdminUser_(actor))throw Error('Acceso restringido.');return ocAutoTransfers_(actor);}
 if(p.action==='mergeVehicle')return ocMergeVehicle_(p,actor);
 return undefined;
}
function ocCartolaFingerprint_(accountId,r){return ['CARTOLA',accountId,r.date,r.direction,r.amount,r.balance,r.doc||''].join('|');}
// Validación pura (probada en tests): fechas, montos y que cada saldo = saldo anterior ± monto.
function ocCartolaValidate_(p,today){
 if(!Array.isArray(p.rows)||!p.rows.length||p.rows.length>200)throw Error('Envía entre 1 y 200 movimientos por vez.');
 // Los bancos fechan lo hecho después del cierre del día con el próximo día hábil (BICE: «Hasta el» mañana): se aceptan hasta 4 días adelante.
 const tope=new Date(Date.parse(today+'T12:00:00Z')+4*864e5).toISOString().slice(0,10);
 const opening=Number(p.opening);if(!Number.isSafeInteger(opening))throw Error('Falta el saldo inicial de la cartola.');
 let prev=opening;
 return p.rows.map((r,i)=>{
  const n=i+1,amount=Number(r.amount),balance=Number(r.balance),date=String(r.date||'');
  if(!Number.isSafeInteger(amount)||amount<=0||amount>10000000000)throw Error('Monto inválido en la línea '+n+'.');
  if(!Number.isSafeInteger(balance))throw Error('Saldo inválido en la línea '+n+'.');
  if(['ENTRADA','SALIDA'].indexOf(r.direction)<0)throw Error('Falta cargo o abono en la línea '+n+'.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))||date>tope||date<'2024-01-01')throw Error('Fecha inválida en la línea '+n+': '+date);
  if(balance-prev!==(r.direction==='ENTRADA'?amount:-amount))throw Error('Descuadre en la línea '+n+': el saldo no calza con el monto.');
  prev=balance;
  const description=String(r.description||'').replace(/\s+/g,' ').trim().slice(0,200);if(!description)throw Error('Falta la descripción en la línea '+n+'.');
  const doc=String(r.doc||'').replace(/[^\w-]/g,'').slice(0,30);
  return {date:date,direction:r.direction,amount:amount,balance:balance,description:description,doc:doc};
 });
}
function ocCartolaImport_(p,actor){
 if(!ocIsAdminUser_(actor))throw Error('Solo el administrador de la caja importa cartolas.');
 if(!/^[-\w]{8,60}$/.test(String(p.requestId||'')))throw Error('Solicitud inválida.');
 const format=String(p.format||'').replace(/[^\w-]/g,'').slice(0,30);if(!format)throw Error('Falta el formato de la cartola.');
 const accounts=ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS').rows.filter(a=>a.cuenta_id===p.accountId&&ocProd_(a));if(accounts.length!==1)throw Error('Cuenta no encontrada.');
 if(ocIsCash_(accounts[0])||/mercado/i.test(String(accounts[0].nombre||'')))throw Error('Las cartolas se importan en cuentas bancarias, no en Caja ni Mercado Pago.');
 const rows=ocCartolaValidate_(p,ocToday_()),fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS');
 const batch='CART-'+osHash_('cartola|'+p.accountId+'|'+p.requestId).slice(0,16),now=new Date().toISOString(),acc=String(p.accountId);
 const seen={};fin.rows.forEach(r=>{if(ocProd_(r)&&r.hash_origen)seen[String(r.hash_origen)]=true;});
 const fresh=[];let skipped=0;
 rows.forEach((q,i)=>{
  const key=ocCartolaFingerprint_(acc,q);if(seen[key]){skipped++;return;}seen[key]=true;
  fresh.push({movimiento_id:'CAR-'+osHash_(key+'|'+batch).slice(0,24),cuenta_id:acc,fecha_operacion:q.date,fecha_original:q.date,moneda:'CLP',direccion:q.direction,monto:q.amount,saldo_cartola:q.balance,
   descripcion:q.description,referencia:q.doc?"'"+q.doc:'',hash_origen:key,lote_importacion_id:batch,fuente_fila:Number(p.offset||0)+i+1,tipo_fuente:'cartola_'+format,estado_importacion:'CARTOLA',origen:'IMPORTACION',calidad:'CONFIRMADO',
   monto_confirmado:'SI',incluir_en_saldo:'SI',estado_clasificacion:'PENDIENTE',estado_conciliacion:'PENDIENTE',ambiente:'PRODUCCION',estado_registro:'ACTIVO',version:1,created_at:now,created_by:actor.id,updated_at:now,updated_by:actor.id});
 });
 if(fresh.length){
  Object.keys(fresh[0]).forEach(k=>{if(fin.headers.indexOf(k)<0)throw Error('Falta la columna '+k+' en MOVIMIENTOS_BANCARIOS.');});
  const values=fresh.map(r=>fin.headers.map(h=>Object.prototype.hasOwnProperty.call(r,h)?ocLiteral_(ocCellValue_(h,r[h])):''));
  fin.sheet.getRange(fin.sheet.getLastRow()+1,1,values.length,fin.headers.length).setValues(values);SpreadsheetApp.flush();
 }
 if(typeof osAudit_==='function')osAudit_(actor,'IMPORTAR_CARTOLA','MOVIMIENTOS_BANCARIOS',batch,{cuenta:acc,formato:format,nuevos:fresh.length,ya_estaban:skipped,saldo_final:rows[rows.length-1].balance});
 let transfers=0;if(fresh.length){try{transfers=ocAutoTransfers_(actor).marcados;}catch(e){}}
 return {batch:batch,saved:fresh.map(ocCartolaSlim_),skipped:skipped,transfers:transfers};
}
// ---- Mercado Pago · «Actividad» pegada desde la web ----
// No trae saldo ni número de operación: se cruza contra lo que ya está en la cuenta (API o pegado antes) por sentido + monto,
// primero el mismo día y luego ±1 día, usando cada fila existente una sola vez. Lo que no calza se agrega como nuevo.
// Queda como lote CART- (estado_importacion CARTOLA), así «Anular importación» funciona igual que con las cartolas.
// Cuando la API de Mercado Pago traiga después esa misma operación, osMpApply_ la adopta (no la duplica).
function ocMpActivityValidate_(p,today){
 if(!Array.isArray(p.rows)||!p.rows.length||p.rows.length>200)throw Error('Envía entre 1 y 200 movimientos por vez.');
 return p.rows.map((r,i)=>{
  const n=i+1,amount=Number(r.amount),date=String(r.date||'');
  if(!Number.isSafeInteger(amount)||amount<=0||amount>10000000000)throw Error('Monto inválido en la línea '+n+'.');
  if(['ENTRADA','SALIDA'].indexOf(r.direction)<0)throw Error('Falta ingreso o egreso en la línea '+n+'.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))||date>today||date<'2024-01-01')throw Error('Fecha inválida en la línea '+n+': '+date);
  const description=String(r.description||'').replace(/\s+/g,' ').trim().slice(0,200);if(!description)throw Error('Falta la descripción en la línea '+n+'.');
  return {date:date,direction:r.direction,amount:amount,description:description,time:String(r.time||'').replace(/[^\d:]/g,'').slice(0,5),method:String(r.method||'').replace(/\s+/g,' ').slice(0,60),op:String(r.op||'').replace(/\D/g,'').slice(0,20)};
 });
}
function ocMpActivityMatch_(rows,existing){
 const used={},dd=(a,b)=>Math.abs(Date.parse(a)-Date.parse(b))/864e5,hit=rows.map(()=>null);
 const pass=ok=>rows.forEach((r,i)=>{if(hit[i])return;const m=existing.find(e=>!used[e.id]&&ok(r,e));if(m){used[m.id]=true;hit[i]=m;}});
 const same=(r,e)=>!(r.op&&e.op&&e.op!==r.op)&&e.amount===r.amount,dir=(r,e)=>!e.direction||e.direction===r.direction;
 pass((r,e)=>r.op&&e.op===r.op);
 pass((r,e)=>same(r,e)&&dir(r,e)&&dd(e.date,r.date)===0);
 pass((r,e)=>same(r,e)&&dir(r,e)&&dd(e.date,r.date)<=1);
 pass((r,e)=>same(r,e)&&dir(r,e)&&dd(e.date,r.date)<=3);
 pass((r,e)=>same(r,e)&&e.direction&&e.direction!==r.direction&&dd(e.date,r.date)<=1);
 return hit;
}
function ocMpActivityImport_(p,actor){
 if(!ocIsAdminUser_(actor))throw Error('Solo el administrador de la caja importa movimientos.');
 if(!/^[-\w]{8,60}$/.test(String(p.requestId||'')))throw Error('Solicitud inválida.');
 const accounts=ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS').rows.filter(a=>a.cuenta_id===p.accountId&&ocProd_(a));if(accounts.length!==1)throw Error('Cuenta no encontrada.');
 if(!/mercado/i.test(String(accounts[0].nombre||'')))throw Error('Este formato es solo para la cuenta Mercado Pago.');
 const rows=ocMpActivityValidate_(p,ocToday_()),fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),acc=String(p.accountId);
 const dead=/^(rejected|cancelled|refunded|charged_back)$/i;
 const existing=fin.rows.filter(r=>ocProd_(r)&&r.cuenta_id===acc&&r.estado_registro!=='ANULADO'&&!dead.test(String(r.estado_fuente||''))).map(r=>({id:String(r.movimiento_id),op:String(r.operacion_origen_id||(/^MP-(\d+)$/.exec(String(r.movimiento_id))||[])[1]||''),direction:String(r.direccion||''),amount:Number(r.monto),date:osDate_(osClean_(r).fecha_operacion)||''})).filter(e=>e.date);
 const hit=ocMpActivityMatch_(rows,existing);
 const batch='CART-'+osHash_('mpact|'+acc+'|'+p.requestId).slice(0,16),now=new Date().toISOString(),fresh=[];let skipped=0;
 rows.forEach((q,i)=>{
  if(hit[i]){skipped++;return;}
  const key=['MPACT',acc,q.date,q.time,q.direction,q.amount,Number(p.offset||0)+i].join('|');
  fresh.push({movimiento_id:'CAR-'+osHash_(key+'|'+batch).slice(0,24),cuenta_id:acc,fecha_operacion:q.date,fecha_original:q.date,moneda:'CLP',direccion:q.direction,monto:q.amount,
   descripcion:q.description,referencia:"'"+[q.time,q.method,q.op?'Op '+q.op:''].filter(String).join(' · '),operacion_origen_id:q.op||'',hash_origen:key,lote_importacion_id:batch,fuente_fila:Number(p.offset||0)+i+1,tipo_fuente:'cartola_mercadopago',estado_importacion:'CARTOLA',origen:'IMPORTACION',calidad:'CONFIRMADO',
   monto_confirmado:'SI',incluir_en_saldo:'SI',estado_fuente:'approved',estado_clasificacion:'PENDIENTE',estado_conciliacion:'PENDIENTE',ambiente:'PRODUCCION',estado_registro:'ACTIVO',version:1,created_at:now,created_by:actor.id,updated_at:now,updated_by:actor.id});
 });
 if(fresh.length){
  const write=list=>{const values=list.map(r=>fin.headers.map(h=>Object.prototype.hasOwnProperty.call(r,h)?ocLiteral_(ocCellValue_(h,r[h])):''));fin.sheet.getRange(fin.sheet.getLastRow()+1,1,values.length,fin.headers.length).setValues(values);};
  // Si la hoja no acepta tipo_fuente/estado_fuente por su lista desplegable, se reintenta sin ellos (la huella MPACT| identifica la fila).
  try{write(fresh);}catch(e){if(!/inv[aá]lid|validaci|cat[aá]logo/i.test(String(e.message)))throw e;fresh.forEach(r=>{r.tipo_fuente='';r.estado_fuente='';});write(fresh);}
  SpreadsheetApp.flush();
 }
 if(typeof osAudit_==='function')osAudit_(actor,'IMPORTAR_MP_ACTIVIDAD','MOVIMIENTOS_BANCARIOS',batch,{cuenta:acc,nuevos:fresh.length,ya_estaban:skipped});
 let transfers=0;if(fresh.length){try{transfers=ocAutoTransfers_(actor).marcados;}catch(e){}}
 return {batch:batch,saved:fresh.map(ocCartolaSlim_),skipped:skipped,transfers:transfers};
}
function ocCartolaSlim_(r){const o=ocSlimMov_(r);if(typeof o.referencia==='string')o.referencia=o.referencia.replace(/^'/,'');['saldo_cartola','lote_importacion_id','hash_origen'].forEach(k=>{if(r[k]!==undefined)o[k]=r[k];});return o;}
// Deshace una importación completa (lote). Si alguna línea se dividió, primero hay que unir la división.
function ocCartolaVoid_(p,actor){
 if(!ocIsAdminUser_(actor))throw Error('Solo el administrador de la caja anula importaciones.');
 const batch=String(p.batch||'');if(!/^CART-[0-9a-f]{16}$/.test(batch))throw Error('Importación inválida.');
 const fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),mine=fin.rows.filter(r=>r.lote_importacion_id===batch&&r.estado_importacion==='CARTOLA'&&r.ambiente==='PRODUCCION');
 if(!mine.length)throw Error('Importación no encontrada.');
 const ids={};mine.forEach(r=>ids[String(r.movimiento_id)]=true);
 if(fin.rows.some(r=>ocProd_(r)&&r.estado_importacion==='DIVISION'&&ids[String(r.referencia)]))throw Error('Hay pagos divididos en esta importación: únelos primero (Caja → Unir división).');
 const live=mine.filter(r=>r.estado_registro!=='ANULADO');if(!live.length)return {batch:batch,ids:[]};
 const now=new Date(),last=fin.sheet.getLastRow(),col=h=>{const i=fin.headers.indexOf(h);if(i<0)throw Error('Falta la columna '+h+'.');return fin.sheet.getRange(2,i+1,last-1,1);};
 const patch={estado_registro:r=>'ANULADO',updated_at:r=>now,updated_by:r=>actor.id,version:r=>Number(r.version||1)+1};
 Object.keys(patch).forEach(h=>{const rg=col(h),v=rg.getValues();live.forEach(r=>{v[r._row-2][0]=patch[h](r);});rg.setValues(v);});
 SpreadsheetApp.flush();
 if(typeof osAudit_==='function')osAudit_(actor,'ANULAR_CARTOLA','MOVIMIENTOS_BANCARIOS',batch,{movimientos:live.length,clasificados:live.filter(r=>r.concepto_id).length});
 return {batch:batch,ids:live.map(r=>String(r.movimiento_id))};
}

// ---- Ajuste de cuentas (ejecutar una vez desde el editor) ----
// Security Personal pasa a llamarse Scotiabank Personal (mismo cuenta_id: movimientos y saldo inicial no cambian).
// Las cuentas que ya no se usan se anulan solo si no tienen ningún movimiento activo.
function ajustarCuentasScotiabank(){
 const actor={id:'AJUSTE_CUENTAS'},t=ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS'),now=new Date().toISOString(),out={renombradas:[],anuladas:[],conservadas:[]};
 const moves=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS').rows.filter(ocProd_);
 const bump=(r,patch)=>Object.assign(patch,{updated_at:now,updated_by:actor.id,version:Number(r.version||1)+1});
 t.rows.filter(ocProd_).forEach(r=>{
  const name=String(r.nombre||'').trim();
  if(/^security personal$/i.test(name)){
   const patch=bump(r,{nombre:'SCOTIABANK PERSONAL'});if(t.headers.indexOf('entidad')>=0)patch.entidad='SCOTIABANK';
   osAudit_(actor,'RENOMBRAR_CUENTA','CUENTAS_FINANCIERAS',String(r.cuenta_id),{antes:name,despues:patch.nombre});ocPatchRow_(t,r._row,patch);out.renombradas.push(name+' → '+patch.nombre);
  }else if(OC_CUENTAS_SIN_USO.some(re=>re.test(name))){
   const n=moves.filter(m=>m.cuenta_id===r.cuenta_id).length;
   if(n){out.conservadas.push(name+' (tiene '+n+' movimientos: revisar antes de quitarla)');return;}
   osAudit_(actor,'ANULAR_CUENTA','CUENTAS_FINANCIERAS',String(r.cuenta_id),{nombre:name});ocPatchRow_(t,r._row,bump(r,{estado_registro:'ANULADO'}));out.anuladas.push(name);
  }
 });
 const b=SpreadsheetApp.openById(ocProperty_('OC_FINANZAS_ID')),old=b.getSheetByName('SECURITY_PERSONAL');
 if(old&&!b.getSheetByName('SCOTIABANK_PERSONAL'))old.setName('SCOTIABANK_PERSONAL');
 console.log(JSON.stringify(out));return out;
}
const OC_CUENTAS_SIN_USO=[/^security empresa$/i];

// Diagnóstico de solo lectura para la importación de cartolas: columnas, cuentas y tiempo de lectura.
function diagnosticarCartolas(){
 const t0=Date.now(),fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),t1=Date.now();
 const need=['movimiento_id','cuenta_id','fecha_operacion','fecha_original','moneda','direccion','monto','saldo_cartola','descripcion','referencia','hash_origen','lote_importacion_id','fuente_fila','tipo_fuente','estado_importacion','origen','calidad','monto_confirmado','incluir_en_saldo','estado_clasificacion','estado_conciliacion','ambiente','estado_registro','version','created_at','created_by','updated_at','updated_by'];
 const cuentas=ocTable_('OC_MAESTROS_ID','CUENTAS_FINANCIERAS').rows.filter(ocProd_).map(a=>a.cuenta_id+'='+a.nombre+(ocIsCash_(a)?' (efectivo)':''));
 const out={faltan:need.filter(h=>fin.headers.indexOf(h)<0),filas:fin.rows.length,columnas:fin.headers.length,lecturaMs:t1-t0,cuentas:cuentas};
 console.log(JSON.stringify(out));return out;
}

// Diagnóstico de solo lectura: listas desplegables (validaciones) de MOVIMIENTOS_BANCARIOS.
function diagnosticarValidacionesMovimientos(){
 const t=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),row=Math.max(2,t.sheet.getLastRow());
 const v=t.sheet.getRange(row,1,1,t.headers.length).getDataValidations()[0];
 const out=t.headers.map((h,i)=>v[i]?h+': '+String(v[i].getCriteriaType())+' '+JSON.stringify(v[i].getCriteriaValues().map(x=>Array.isArray(x)?x:String(x))):'').filter(Boolean);
 console.log(JSON.stringify(out));return out;
}

// ===== Correo gerencial semanal (correo-core.js) =====
// ===== CorreoSistema.gs (motor de reportes actual, privado) =====
// GENERADO por tools/build-correo-sistema.cjs desde system-core.js. No editar a mano.
// Copia privada del motor de reportes para el correo gerencial (OCMailSystemCore).
var OC_MAIL_SYS_ROOT={};
(function(root){
'use strict';
const n=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v?v:null;
const paid=m=>m.monto_confirmado==='SI'&&m.incluir_en_saldo==='SI'&&['ENTRADA','SALIDA'].includes(m.direccion)&&n(m.monto)!==null&&Number(m.monto)>=0;
// Dirección efectiva: la registrada o, si falta, la que implica el concepto asignado (costo/gasto = salida, ingreso = entrada).
const dirOf=m=>['ENTRADA','SALIDA'].includes(m.direccion)?m.direccion:(['COSTO','GASTO'].includes(m.naturaleza)?'SALIDA':m.naturaleza==='INGRESO'?'ENTRADA':'');
// Movimiento utilizable para costos y márgenes por auto aunque su importe siga «por confirmar» (los saldos de cuenta sí exigen confirmación).
const usable=m=>n(m.monto)!==null&&Number(m.monto)>=0&&dirOf(m)!=='';
// Desde la fecha de arranque de la caja cuadrada un movimiento solo mueve el saldo si está completo: concepto y, si es de auto, el auto.
const complete=(m,from)=>!from||!(m.fecha_operacion>from)||(!!m.concepto_id&&(!m.operacion_auto||!!m.vehiculo_id));
const active=r=>r.estado_registro!=='ANULADO'&&(!r.ambiente||r.ambiente==='PRODUCCION');
function reports(d,today){
 const sid=r=>r.vehiculo_id===undefined||r.vehiculo_id===null||r.vehiculo_id===''?r:{...r,vehiculo_id:String(r.vehiculo_id).trim()};
 const moves=d.movements.filter(active).map(sid),confirmed=moves.filter(paid).filter(m=>date(m.fecha_operacion)&&m.fecha_operacion<=today),counted=moves.filter(usable).filter(m=>!date(m.fecha_operacion)||m.fecha_operacion<=today).map(m=>({...m,direccion:dirOf(m)})),activities=d.activities.filter(active).map(sid),ops=d.operations.filter(active).map(sid);
 const accountRows=d.accounts.filter(active).map(a=>{
  const opening=n(a.saldo_inicial),cut=date(a.fecha_saldo_inicial),rows=confirmed.filter(m=>m.cuenta_id===a.cuenta_id&&date(m.fecha_operacion)&&cut&&m.fecha_operacion>cut&&m.fecha_operacion<=today&&complete(m,d.strictFrom));
  return {id:a.cuenta_id,name:a.nombre,balance:opening===null||!cut?null:opening+rows.reduce((s,m)=>s+(m.direccion==='ENTRADA'?1:-1)*Number(m.monto),0)};
 });
 // Estacionamiento: sobre N días de inventario se suma (días − N) × valor por día (Configuración).
 const pset=d.settings||{},pDays=Number.isFinite(Number(pset.parkingDays))&&pset.parkingDays!==''&&pset.parkingDays!==null?Number(pset.parkingDays):30,pRate=Number.isFinite(Number(pset.parkingRate))&&pset.parkingRate!==''&&pset.parkingRate!==null?Number(pset.parkingRate):1;
 const cars=d.inventory.filter(active).map(sid).map(v=>{
  const o=ops.find(x=>x.vehiculo_id===v.vehiculo_id)||{},ms=counted.filter(m=>m.vehiculo_id===v.vehiculo_id),as=activities.filter(a=>a.vehiculo_id===v.vehiculo_id);
  // Todo sale de la caja asignada al auto: compra (o pago al dueño en consignados), costos y cobros de venta.
  const purchases=ms.filter(m=>m.operacion_auto==='COMPRA'&&m.direccion==='SALIDA'),purchase=purchases.length?purchases.reduce((s,m)=>s+Number(m.monto),0):n(o.costo_compra);
  const preparation=ms.filter(m=>m.naturaleza==='COSTO'&&m.operacion_auto!=='COMPRA'&&m.operacion_auto!=='VENTA').reduce((s,m)=>s+Number(m.monto),0)+as.reduce((s,a)=>s+Math.max(0,(n(a.costo)||0)-ms.filter(m=>m.actividad_id===a.actividad_id&&m.naturaleza==='COSTO'&&m.operacion_auto!=='COMPRA').reduce((sum,m)=>sum+Number(m.monto),0)),0);
  const saleMoves=ms.filter(m=>m.operacion_auto==='VENTA'&&m.direccion==='ENTRADA'),income=saleMoves.reduce((s,m)=>s+Number(m.monto),0);
  const saleDateCaja=saleMoves.map(m=>m.fecha_operacion).sort().pop()||'';
  const soldFicha=o.estado_auto==='VENDIDO',sold=soldFicha||(income>0&&o.estado_auto!=='RETIRADO'),sale=income>0?income:n(o.precio_venta),own=o.modalidad==='PROPIO';
  // Día de venta = último día que entró dinero por la venta (caja). Ingreso = ficha o, si falta, la primera compra asignada.
  const saleDate=saleDateCaja||(date(o.fecha_venta)?o.fecha_venta:'');
  const firstPurchase=purchases.map(m=>m.fecha_operacion).filter(date).sort()[0]||'';
  const entryDate=date(o.fecha_ingreso)?o.fecha_ingreso:firstPurchase,entryInferred=!date(o.fecha_ingreso)&&!!firstPurchase;
  const end=sold&&date(saleDate)?saleDate:today;
  const days=date(entryDate)?Math.max(0,Math.floor((Date.parse(end)-Date.parse(entryDate))/86400000)):null;
  const parking=o.estado_auto!=='RETIRADO'&&days!==null&&days>pDays?(days-pDays)*pRate:0;
  const cost=own&&purchase!==null?purchase+preparation+parking:null;
  // Margen = venta cobrada − compra (o pago al dueño) − costos. En consignados ese margen es la comisión, aunque no se cobre explícita.
  const result=sold&&sale!==null&&purchase!==null?sale-purchase-preparation-parking:null;
  const margin=result!==null&&sale>0?result/sale*100:null;
  const salePending=sold&&!soldFicha;
  const unconfirmed=ms.filter(m=>!paid(m)).length,lines=ms.map(m=>({id:m.movimiento_id,date:date(m.fecha_operacion)||'',text:String(m.descripcion||m.referencia||'Movimiento'),amount:Number(m.monto),dir:m.direccion,op:m.operacion_auto||'',concept:m.concepto_nombre||'',confirmed:paid(m)})).sort((a,b)=>a.date.localeCompare(b.date));
  return {id:v.vehiculo_id,listPrice:n(v.precio_publicado),lines,unconfirmed,hasFicha:!!o.vehiculo_id,label:[v.patente,v.marca,v.modelo].filter(Boolean).join(' · '),status:sold?'VENDIDO':(o.estado_auto||'POR_REVISAR'),modality:o.modalidad||'POR_DEFINIR',days,parkingDays:days,entryDate,entryInferred,saleDate,activities:as.length,repairs:as.filter(a=>a.tipo==='ARREGLO').length,purchase,preparation,parking,parkingFree:pDays,parkingRate:pRate,cost,sale,income,sold,result,margin,commission:o.modalidad==='CONSIGNADO'?result:null,salePending,saleDateCaja};
 });
 const pending=d.forecasts.filter(active).map(f=>{
  const settled=confirmed.filter(m=>m.proyeccion_id===f.proyeccion_id&&m.direccion===f.direccion).reduce((s,m)=>s+Number(m.monto),0);
  return {...f,pending:Math.max(0,(n(f.monto)||0)-settled)};
 });
 const receivable=pending.filter(f=>f.direccion==='ENTRADA'&&f.tipo!=='INGRESO_ESPERADO').reduce((s,f)=>s+f.pending,0);
 const obligations=pending.filter(f=>f.direccion==='SALIDA'&&['DEUDA','CONSIGNACION','SERVICIO_30_DIAS'].includes(f.tipo)).reduce((s,f)=>s+f.pending,0);
 const loans=d.loans.filter(active).map(l=>{
  const base=n(l.saldo_inicial),cut=date(l.fecha_saldo),rows=confirmed.filter(m=>m.prestamo_id===l.prestamo_id&&cut&&date(m.fecha_operacion)&&m.fecha_operacion>cut&&m.fecha_operacion<=today);
  return {...l,balance:base===null||!cut?null:base+rows.reduce((s,m)=>s+(m.componente_prestamo==='DESEMBOLSO'?Number(m.monto):m.componente_prestamo==='AMORTIZACION'?-Number(m.monto):0),0)};
 });
 const issues=[];
 if(!accountRows.length||accountRows.some(a=>a.balance===null))issues.push('Faltan saldos iniciales y fechas de corte de cuentas.');
 if(moves.some(m=>!paid(m)))issues.push('Hay movimientos bancarios sin importe o dirección confirmados.');
 if(moves.filter(paid).some(m=>!date(m.fecha_operacion)))issues.push('Hay movimientos confirmados sin fecha válida.');
 if(cars.some(c=>!c.sold&&(c.modality==='POR_DEFINIR'||c.modality==='PROPIO'&&c.cost===null)))issues.push('Falta modalidad o costo de compra de autos en stock.');
 if(loans.some(l=>l.balance===null||l.balance<0))issues.push('Revisar saldos iniciales o amortizaciones de préstamos.');
 const cash=accountRows.some(a=>a.balance===null)||!accountRows.length?null:accountRows.reduce((s,a)=>s+a.balance,0);
 const stock=cars.some(c=>!c.sold&&c.status!=='RETIRADO'&&(c.modality==='POR_DEFINIR'||c.modality==='PROPIO'&&c.cost===null))?null:cars.filter(c=>!c.sold&&c.status!=='RETIRADO'&&c.modality==='PROPIO').reduce((s,c)=>s+(c.cost||0),0);
 const loanDebt=loans.filter(l=>l.sentido==='RECIBIDO').reduce((s,l)=>s+(l.balance||0),0),loanAsset=loans.filter(l=>l.sentido==='OTORGADO').reduce((s,l)=>s+(l.balance||0),0);
 const fixed=fixedFromCaja(confirmed,today);
 // Capital de los socios = lo registrado en la caja con concepto de aporte de capital (aunque el importe siga por confirmar).
 const inCash=counted.filter(m=>m.naturaleza==='APORTE_CAPITAL'&&m.direccion==='ENTRADA');
 const socioOf=m=>{const t=String(m.socio||'').trim()||String(m.descripcion||'').trim();return t?t.toLowerCase().replace(/(^|\s)\S/g,x=>x.toUpperCase()):'Sin socio';};
 const bySocio={};inCash.forEach(m=>{const k=socioOf(m);bySocio[k]=(bySocio[k]||0)+Number(m.monto);});
 const capital={total:inCash.reduce((s,m)=>s+Number(m.monto),0),bySocio};
 const month=today.slice(0,7),monthMoves=confirmed.filter(m=>String(m.fecha_operacion).slice(0,7)===month);
 const dashboard=analytics(d,today,cars,confirmed,accountRows,counted);
 const reconciliation=reconcile(d,today),warnings=reconciliation.filter(x=>x.status==='DESCUADRE').map(x=>x.name+': falta un flujo por '+Math.abs(x.diff)+' ('+(x.diff>0?'entrada':'salida')+').');
 return {dashboard,today,reconciliation,warnings,accounts:accountRows,cars,forecasts:pending,loans,cash,stock,receivable,debt:obligations+loanDebt,loanAsset,capital,patrimony:issues.length?null:cash+stock+receivable+loanAsset-obligations-loanDebt,issues,fixedMonthly:fixed,projectedIncome:pending.filter(f=>f.direccion==='ENTRADA'&&String(f.fecha).slice(0,7)===month).reduce((s,f)=>s+f.pending,0),salesMonth:ops.filter(o=>o.estado_auto==='VENDIDO'&&String(o.fecha_venta).slice(0,7)===month).length,entries:monthMoves.filter(m=>m.direccion==='ENTRADA'&&m.naturaleza!=='TRANSFERENCIA').reduce((s,m)=>s+Number(m.monto),0),exits:monthMoves.filter(m=>m.direccion==='SALIDA'&&m.naturaleza!=='TRANSFERENCIA').reduce((s,m)=>s+Number(m.monto),0),unclassified:moves.filter(m=>!m.concepto_id).length};
}
function analytics(d,today,cars,confirmed,accounts,counted){
 const dates=[...(d.movements||[]).map(m=>m.fecha_operacion),...cars.map(c=>c.entryDate)].filter(date).filter(x=>x<=today).sort();
 const start=date(d.companyStart)||dates[0]||today;
 const months=[];for(let y=Number(start.slice(0,4)),m=Number(start.slice(5,7));y*12+m<=Number(today.slice(0,4))*12+Number(today.slice(5,7));m++){if(m>12){m=1;y++;}if(months.length>1200)break;months.push(y+'-'+String(m).padStart(2,'0'));}
 const history=months.map(month=>{const end=month===today.slice(0,7)?today:new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);const ms=confirmed.filter(m=>m.fecha_operacion.slice(0,7)===month&&m.naturaleza!=='TRANSFERENCIA'),cap=(counted||[]).filter(m=>date(m.fecha_operacion)&&m.fecha_operacion.slice(0,7)===month&&m.naturaleza==='APORTE_CAPITAL'&&m.direccion==='ENTRADA'),out=ms.filter(m=>m.direccion==='SALIDA');const sold=cars.filter(c=>c.sold&&c.saleDate.slice(0,7)===month);const balances=d.accounts.map(a=>{const cut=date(a.fecha_saldo_inicial),base=n(a.saldo_inicial);return !cut||base===null||end<cut?null:base+confirmed.filter(m=>m.cuenta_id===a.cuenta_id&&m.fecha_operacion>cut&&m.fecha_operacion<=end).reduce((s,m)=>s+(m.direccion==='ENTRADA'?1:-1)*Number(m.monto),0);});return {month,sales:sold.length,revenue:sold.some(c=>c.sale===null)?null:sold.reduce((s,c)=>s+c.sale,0),entries:ms.filter(m=>m.direccion==='ENTRADA').reduce((s,m)=>s+Number(m.monto),0),exits:out.reduce((s,m)=>s+Number(m.monto),0),business:ms.filter(m=>m.direccion==='ENTRADA'&&m.naturaleza!=='APORTE_CAPITAL').reduce((s,m)=>s+Number(m.monto),0),contributions:cap.reduce((s,m)=>s+Number(m.monto),0),fixedExits:out.filter(m=>m.tipo_costo==='FIJO').reduce((s,m)=>s+Number(m.monto),0),variableExits:out.filter(m=>m.tipo_costo!=='FIJO').reduce((s,m)=>s+Number(m.monto),0),balance:!balances.length||balances.some(x=>x===null)?null:balances.reduce((s,v)=>s+v,0)};});
 const sold=cars.filter(c=>c.sold).sort((a,b)=>b.saleDate.localeCompare(a.saleDate)),current=sold.filter(c=>c.saleDate.slice(0,7)===today.slice(0,7));
 const margins=current.map(c=>c.result!==null&&c.sale>0?c.result/c.sale*100:null);
 const expenses={};confirmed.filter(m=>m.direccion==='SALIDA'&&m.naturaleza==='GASTO').forEach(m=>{const k=m.categoria||'Sin categoría';expenses[k]=(expenses[k]||0)+Number(m.monto);});
 const states={};cars.filter(c=>!c.sold&&c.status!=='RETIRADO').forEach(c=>{const k=c.modality==='CONSIGNADO'?'CONSIGNADO':c.status;states[k]=(states[k]||0)+1;});
 return {start,companyStartKnown:!!date(d.companyStart),history,stockCount:cars.filter(c=>!c.sold&&c.status!=='RETIRADO').length,revenue:current.some(c=>c.sale===null)?null:current.reduce((s,c)=>s+c.sale,0),profit:current.filter(c=>c.result!==null).reduce((s,c)=>s+c.result,0),profitMissing:current.filter(c=>c.result===null).length,profitSales:current.filter(c=>c.result!==null).reduce((s,c)=>s+(c.sale||0),0),margin:!margins.length||margins.some(x=>x===null)?null:margins.reduce((s,x)=>s+x,0)/margins.length,lastSold:sold.slice(0,4),expenses,states,carExpenses:carExpenses(counted,today),pendingAccounts:d.accounts.map(a=>{const own=d.movements.filter(m=>active(m)&&m.cuenta_id===a.cuenta_id),noConcept=own.filter(m=>!m.concepto_id).length,carPending=own.filter(m=>m.concepto_id&&m.estado_clasificacion==='POR_ASIGNAR_AUTO').length;return {name:a.nombre,count:noConcept+carPending,noConcept,carPending};})};
}
const signed=m=>(m.direccion==='ENTRADA'?1:-1)*Number(m.monto);
const monthOf=v=>String(v).slice(0,7);
// Costos fijos = lo que la caja ya clasificó como costo FIJO. Promedio de hasta 3 meses cerrados; si no hay, el mes en curso.
function fixedFromCaja(confirmed,today){
 const month=monthOf(today),by={};
 confirmed.filter(m=>m.direccion==='SALIDA'&&m.tipo_costo==='FIJO'&&m.naturaleza!=='TRANSFERENCIA').forEach(m=>{const k=monthOf(m.fecha_operacion);by[k]=(by[k]||0)+Number(m.monto);});
 const closed=Object.keys(by).filter(k=>k<month).sort().slice(-3);
 return closed.length?Math.round(closed.reduce((s,k)=>s+by[k],0)/closed.length):(by[month]||0);
}
// Costos asignados a un auto (lavado, combustible, fotos, publicación, arreglos…) sumados por concepto. Compra y venta no entran.
function carExpenses(confirmed,today){
 const month=monthOf(today),by={};
 confirmed.filter(m=>m.direccion==='SALIDA'&&m.vehiculo_id&&m.operacion_auto&&!['COMPRA','VENTA'].includes(m.operacion_auto)).forEach(m=>{
  const k=m.concepto_nombre||'Sin concepto',e=by[k]||(by[k]={name:k,total:0,month:0,count:0,cars:new Set()});
  e.total+=Number(m.monto);e.count++;e.cars.add(m.vehiculo_id);if(monthOf(m.fecha_operacion)===month)e.month+=Number(m.monto);
 });
 return Object.values(by).map(e=>({name:e.name,total:e.total,month:e.month,count:e.count,cars:e.cars.size})).sort((a,b)=>b.total-a.total);
}
// Cuadre: compara el saldo calculado con una referencia independiente (saldo real ingresado o saldo_cartola).
// diff > 0: el banco tiene más que el sistema (falta una ENTRADA). diff < 0: falta una SALIDA.
function reconcileAccount(a,movements,today,real,strictFrom){
 const out={id:a.cuenta_id,name:a.nombre,opening:n(a.saldo_inicial),cut:date(a.fecha_saldo_inicial),computed:null,diff:null,status:'SIN_SALDO',unconfirmed:{count:0,sum:0},candidates:[],firstBreak:null,reference:null};
 if(out.opening===null||!out.cut)return out;
 const own=movements.filter(m=>m.cuenta_id===a.cuenta_id&&active(m)),ok=own.filter(paid).filter(m=>date(m.fecha_operacion)&&m.fecha_operacion>out.cut&&m.fecha_operacion<=today&&complete(m,strictFrom));
 const open=own.filter(m=>(!paid(m)||!date(m.fecha_operacion)||!complete(m,strictFrom))&&(!date(m.fecha_operacion)||m.fecha_operacion>out.cut));
 out.unconfirmed={count:open.length,sum:open.reduce((s,m)=>s+(['ENTRADA','SALIDA'].includes(m.direccion)&&n(m.monto)!==null?signed(m):0),0)};
 out.computed=out.opening+ok.reduce((s,m)=>s+signed(m),0);
 out.status='SIN_REFERENCIA';
 const finish=()=>{out.status=out.diff===0?'OK':'DESCUADRE';if(out.diff)out.candidates=open.filter(m=>n(m.monto)!==null&&Number(m.monto)===Math.abs(out.diff)).map(m=>({id:m.movimiento_id,description:m.descripcion||'',amount:Number(m.monto),date:m.fecha_operacion||''}));};
 if(n(real)!==null){out.reference='REAL';out.diff=Number(real)-out.computed;finish();return out;}
 const stmt=ok.filter(m=>n(m.saldo_cartola)!==null);
 if(stmt.length){
  const days=[...new Set(stmt.map(m=>m.fecha_operacion))].sort();let prev=0,found=null,last=0;
  days.forEach(day=>{const expected=out.opening+ok.filter(m=>m.fecha_operacion<=day).reduce((s,m)=>s+signed(m),0);
   const gaps=stmt.filter(m=>m.fecha_operacion===day).map(m=>Number(m.saldo_cartola)-expected),gap=gaps.reduce((b,x)=>Math.abs(x)<Math.abs(b)?x:b,gaps[0]);
   if(!found&&gap!==prev)found={from:days[days.indexOf(day)-1]||out.cut,to:day,amount:gap-prev};prev=gap;last=gap;});
  out.reference='CARTOLA';out.diff=last;out.firstBreak=found;finish();
 }
 return out;
}
function reconcile(d,today,real){real=real||{};return d.accounts.filter(active).map(a=>reconcileAccount(a,d.movements,today,real[a.cuenta_id],d.strictFrom));}
const api={reports,paid,date,number:n,active,signed,reconcile,reconcileAccount,fixedFromCaja,carExpenses};if(typeof module!=='undefined')module.exports=api;root.OCSystemCore=api;
})(OC_MAIL_SYS_ROOT);
var OCMailSystemCore=OC_MAIL_SYS_ROOT.OCSystemCore;

// Oportunicars · Correo gerencial semanal.
// Mismo archivo en la web (vista previa en «Correos») y en Apps Script (envío programado): así lo que Alex ve es lo que llega.
// Solo lectura gerencial: resultados, caja, inventario y capital. Nada operativo (pendientes, tareas, clasificación).
// Los números salen de OCSystemCore.reports(), igual que el Resumen gerencial.
(function(root){
'use strict';
const CASH_START='2026-10-15';
const DAY=86400000;
// Marca: marfil, tinta café, camel. Paleta de series validada (CVD): ingresos teal, salidas naranjo, aportes azul.
const C={bg:'#f6efe3',card:'#fffdf8',line:'#e3d6bf',ink:'#3b2f21',muted:'#786a58',camel:'#8c6d3f',camelSoft:'#eee1ca',
 inc:'#00897b',out:'#c9671a',cap:'#3d5fb0',ok:'#1c7a47',okBg:'#ccebd8',warn:'#8a5d00',warnBg:'#f7e6bf',bad:'#a23e38',badBg:'#f6d2cf',track:'#f3eee5'};
const HAND="'Caveat','Segoe Print','Bradley Hand',cursive";
const MONO="'IBM Plex Mono',ui-monospace,'SF Mono',Menlo,Consolas,monospace";
const SANS="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const MESES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const DIAS=['','lunes','martes','miércoles','jueves','viernes','sábado','domingo'];
const SECTIONS=[['semaforo','Semáforo de la semana'],['flujo','Flujo de caja por semana'],['ventas','Ventas y rentabilidad'],['caja','Caja y bancos'],['inventario','Inventario'],['precios','Autos para revisar precio'],['capital','Capital de los socios'],['gastos','Composición de gastos']];
const FREQUENCIES={SEMANAL:{weeks:1,label:'Semanal'},QUINCENAL:{weeks:2,label:'Cada 2 semanas'},MENSUAL:{weeks:4,label:'Cada 4 semanas'}};

const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;
const isDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const addDays=(d,k)=>new Date(Date.parse(d+'T12:00:00Z')+k*DAY).toISOString().slice(0,10);
const between=(d,a,b)=>isDay(d)&&d>=a&&d<=b;
// Formato chileno sin depender de Intl (Apps Script no siempre trae es-CL).
function money(v){if(!Number.isFinite(v))return '—';const s=String(Math.round(Math.abs(v))).replace(/\B(?=(\d{3})+(?!\d))/g,'.');return (v<0?'−':'')+'$'+s;}
function short(v){if(!Number.isFinite(v))return '—';const a=Math.abs(v),sg=v<0?'−':'';if(a>=1e6)return sg+'$'+(Math.round(a/1e5)/10).toString().replace('.',',')+'M';if(a>=1e3)return sg+'$'+Math.round(a/1e3)+'k';return sg+'$'+Math.round(a);}
const dm=d=>Number(d.slice(8,10))+' '+MESES[Number(d.slice(5,7))-1];
const pct=v=>Number.isFinite(v)?(Math.round(v*10)/10).toString().replace('.',',')+' %':'—';
const plural=(n,a,b)=>n===1?a:b;

// ---------- Configuración ----------
function defaults(){return {enabled:false,frequency:'SEMANAL',weekday:1,hour:8,recipients:[],subject:'Oportunicars · Resumen semanal',note:'',capitalRate:12,channel:'GMAIL',formato:'2',mensual:{enabled:false,subject:'Oportunicars · Cierre mensual'},sections:SECTIONS.reduce((o,s)=>{o[s[0]]=true;return o;},{}),version:0};}
const EMAIL=/^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i;
// Valida y normaliza (la usan el backend al guardar y la web antes de enviar).
function normalize(input){
 const c=Object.assign(defaults(),input||{}),out=defaults();
 out.enabled=c.enabled===true;
 if(!FREQUENCIES[c.frequency])throw Error('Frecuencia inválida.');out.frequency=c.frequency;
 const wd=Number(c.weekday);if(!Number.isInteger(wd)||wd<1||wd>7)throw Error('Día de envío inválido.');out.weekday=wd;
 const h=Number(c.hour);if(!Number.isInteger(h)||h<0||h>23)throw Error('Hora de envío inválida.');out.hour=h;
 const seen={};out.recipients=(Array.isArray(c.recipients)?c.recipients:[]).map(r=>({email:String(r&&r.email||'').trim().toLowerCase(),name:String(r&&r.name||'').trim().slice(0,60),active:!(r&&r.active===false)})).filter(r=>r.email).map(r=>{
  if(!EMAIL.test(r.email)||r.email.length>120)throw Error('Correo inválido: '+r.email);
  if(seen[r.email])throw Error('Correo repetido: '+r.email);seen[r.email]=1;return r;});
 if(out.recipients.length>25)throw Error('Máximo 25 destinatarios.');
 if(out.enabled&&!out.recipients.some(r=>r.active))throw Error('Para activar el envío agrega al menos un destinatario activo.');
 out.subject=String(c.subject||'').trim().slice(0,120)||defaults().subject;
 out.note=String(c.note||'').trim().slice(0,600);
 // Costo de capital: tasa anual (%) sobre lo invertido en cada auto propio mientras está en stock.
 if(['GMAIL','LARK'].indexOf(c.channel)<0)throw Error('Canal de envío inválido.');out.channel=c.channel;
 // Formato del correo: '2' = informe semanal 2.0 (informes-core.js); '1' = resumen anterior.
 out.formato=c.formato==='1'?'1':'2';
 const rate=Number(String(c.capitalRate).replace(',','.'));if(!Number.isFinite(rate)||rate<0||rate>100)throw Error('Tasa de costo de capital inválida (0 a 100 %).');out.capitalRate=Math.round(rate*100)/100;
 const s=c.sections||{};SECTIONS.forEach(([k])=>{out.sections[k]=s[k]!==false;});
 // Informe mensual (cierre del mes anterior): sale el primer lunes de cada mes a la misma hora, a los mismos destinatarios.
 const mm=c.mensual||{};out.mensual={enabled:mm.enabled===true,subject:String(mm.subject||'').trim().slice(0,120)||defaults().mensual.subject};
 if(out.mensual.enabled&&!out.recipients.some(r=>r.active))throw Error('Para activar el informe mensual agrega al menos un destinatario activo.');
 out.version=Number(c.version)||0;
 return out;
}
// Día de la semana ISO (1 = lunes … 7 = domingo) de una fecha AAAA-MM-DD.
const isoDow=d=>{const x=new Date(d+'T12:00:00Z').getUTCDay();return x===0?7:x;};
// ¿Corresponde enviar ahora? Día y hora configurados, no enviado hoy y, si es cada N semanas, ya pasaron N semanas del último.
function due(cfg,now,last){
 if(!cfg||!cfg.enabled||!cfg.recipients.some(r=>r.active))return false;
 if(isoDow(now.day)!==cfg.weekday||now.hour<cfg.hour)return false;
 if(last&&last.day===now.day)return false;
 const weeks=FREQUENCIES[cfg.frequency].weeks;
 if(last&&isDay(last.day)&&weeks>1&&(Date.parse(now.day)-Date.parse(last.day))/DAY<weeks*7-1)return false;
 return true;
}
// Informe mensual: primer lunes del mes, desde la hora configurada, una vez por día.
function dueMensual(cfg,now,last){
 if(!cfg||!cfg.mensual||!cfg.mensual.enabled||!cfg.recipients.some(r=>r.active))return false;
 if(isoDow(now.day)!==1||Number(now.day.slice(8,10))>7||now.hour<cfg.hour)return false;
 return !(last&&last.day===now.day);
}
// Mes que cubre el informe mensual enviado el día d (el mes anterior, 'AAAA-MM').
const mesCerrado=d=>{const y=Number(d.slice(0,4)),m=Number(d.slice(5,7))-1;return m===0?(y-1)+'-12':y+'-'+String(m).padStart(2,'0');};
function nextRunMensual(cfg,now,last){
 if(!cfg||!cfg.mensual||!cfg.mensual.enabled)return null;
 for(let k=0;k<40;k++){
  const day=addDays(now.day,k),probe=k===0&&now.hour>cfg.hour?now:{day,hour:cfg.hour};
  if(dueMensual(cfg,probe,last)){const mc=mesCerrado(day);return {day,hour:probe.hour,month:mc,label:'lunes '+dm(day)+' a las '+String(cfg.hour).padStart(2,'0')+':00 · cierre de '+MESES[Number(mc.slice(5,7))-1]+(probe===now?' · sale en la próxima hora':'')};}
 }
 return null;
}
// Próximo envío programado (para mostrarlo en la configuración).
function nextRun(cfg,now,last){
 if(!cfg||!cfg.enabled)return null;
 for(let k=0;k<70;k++){
  const day=addDays(now.day,k),probe=k===0&&now.hour>cfg.hour?now:{day,hour:cfg.hour};
  if(due(cfg,probe,last))return {day,hour:probe.hour,label:DIAS[cfg.weekday]+' '+dm(day)+' a las '+String(cfg.hour).padStart(2,'0')+':00'+(probe===now?' · sale en la próxima hora':'')};
 }
 return null;
}

// ---------- Datos ----------
// Mismo tratamiento que la web al cargar (google-caja.js): solo lo efectivo, la ficha más reciente por auto y la caja cuadrada desde el 15-oct.
function prepare(loaded,cashStart){
 const effective=r=>{const s=String(r.estado_fuente||'').toLowerCase();return !s||s==='approved'||s==='accredited';};
 const latest=rows=>{const by={};(rows||[]).forEach(r=>{const k=String(r.vehiculo_id).trim(),o=by[k],t=x=>String(x.updated_at||x.created_at||'');if(!o||t(r)>=t(o))by[k]=Object.assign({},r,{vehiculo_id:k});});return Object.keys(by).map(k=>by[k]);};
 return {strictFrom:cashStart||CASH_START,inventory:loaded.inventory||[],operations:latest(loaded.operations),activities:loaded.activities||[],movements:(loaded.movements||[]).filter(effective),accounts:loaded.accounts||[],forecasts:loaded.forecasts||[],loans:loaded.loans||[],contributions:loaded.contributions||[],settings:loaded.settings||{},companyStart:loaded.companyStart||'',fixed:[]};
}
// En Apps Script el correo usa su propia copia actual del motor (OCMailSystemCore, ver backend/CorreoSistema.gs):
// la copia global antigua del proyecto no tiene las mismas funciones. En la web se usa el OCSystemCore cargado.
function core(){
 const c=root.OCMailSystemCore||root.OCSystemCore;
 if(!c||['reports','paid','active'].some(k=>typeof c[k]!=='function'))throw Error('El motor de reportes está desactualizado: falta CorreoSistema.gs en Apps Script.');
 return c;
}
// Período: los 7·N días que terminan ayer (días completos). Si sale el lunes, es la semana lunes–domingo anterior.
function periodOf(today,weeks){const to=addDays(today,-1),from=addDays(to,-(7*weeks)+1);return {from,to,weeks,label:weeks===1?'Semana del '+dm(from)+' al '+dm(to):'Del '+dm(from)+' al '+dm(to)};}
function cashOf(report){const known=(report.accounts||[]).filter(a=>Number.isFinite(a.balance));return known.length?known.reduce((s,a)=>s+a.balance,0):null;}
const stockCars=cars=>cars.filter(c=>!c.sold&&c.status!=='RETIRADO');
const carCost=c=>(c.purchase||0)+(c.preparation||0)+(c.parking||0);
// Costo de capital de un auto propio: compra × tasa anual × días en stock / 365 (consignados no inmovilizan capital propio).
const capitalOf=(c,rate)=>c.modality==='PROPIO'&&Number.isFinite(c.purchase)&&Number.isFinite(c.days)?Math.round(c.purchase*rate/100*c.days/365):0;

function flows(D,from,to){
 const C0=core(),act=D.movements.filter(C0.active);
 const confirmed=act.filter(C0.paid).filter(m=>between(m.fecha_operacion,from,to)&&m.naturaleza!=='TRANSFERENCIA');
 const sum=list=>list.reduce((s,m)=>s+Number(m.monto),0);
 const ins=confirmed.filter(m=>m.direccion==='ENTRADA'),outs=confirmed.filter(m=>m.direccion==='SALIDA');
 // Aportes: lo clasificado como aporte de capital aunque el importe siga por confirmar (como el Resumen).
 const dirOf=m=>['ENTRADA','SALIDA'].indexOf(m.direccion)>=0?m.direccion:(m.naturaleza==='INGRESO'||m.naturaleza==='APORTE_CAPITAL'?'ENTRADA':'');
 const aportes=act.filter(m=>m.naturaleza==='APORTE_CAPITAL'&&dirOf(m)==='ENTRADA'&&num(m.monto)!==null&&between(m.fecha_operacion,from,to));
 const business=sum(ins.filter(m=>m.naturaleza!=='APORTE_CAPITAL')),purchases=sum(outs.filter(m=>m.operacion_auto==='COMPRA')),fixed=sum(outs.filter(m=>m.operacion_auto!=='COMPRA'&&m.tipo_costo==='FIJO')),other=sum(outs.filter(m=>m.operacion_auto!=='COMPRA'&&m.tipo_costo!=='FIJO'));
 const cats={};outs.filter(m=>m.naturaleza==='GASTO').forEach(m=>{const k=m.categoria||'Sin categoría';cats[k]=(cats[k]||0)+Number(m.monto);});
 return {business,contributions:sum(aportes),purchases,fixed,other,exits:purchases+fixed+other,net:business-(purchases+fixed+other),categories:cats};
}
function salesOf(cars,from,to,rate){
 const sold=cars.filter(c=>c.sold&&between(c.saleDate,from,to)).sort((a,b)=>a.saleDate.localeCompare(b.saleDate));
 const known=sold.filter(c=>c.result!==null);
 const profit=known.reduce((s,c)=>s+c.result,0),saleSum=known.reduce((s,c)=>s+(c.sale||0),0);
 const capital=known.reduce((s,c)=>s+capitalOf(c,rate||0),0);
 return {count:sold.length,list:sold.map(c=>Object.assign({},c,{capital:capitalOf(c,rate||0)})),profit,capital,afterCapital:profit-capital,missing:sold.length-known.length,margin:saleSum>0?profit/saleSum*100:null,revenue:sold.reduce((s,c)=>s+(c.sale||0),0)};
}
// Arma todos los números del correo para la fecha de envío «today».
function compute(D,today,cfg){
 cfg=cfg||defaults();const C0=core(),weeks=FREQUENCIES[cfg.frequency]?FREQUENCIES[cfg.frequency].weeks:1;
 const P=periodOf(today,weeks),prevTo=addDays(P.from,-1),prev={from:addDays(prevTo,-(7*weeks)+1),to:prevTo};
 const now=C0.reports(D,P.to),before=C0.reports(D,prev.to),cut=D.strictFrom||CASH_START;
 // Antes del arranque de la caja cuadrada no hay saldo comparable.
 const cash=P.to<cut?null:cashOf(now),cashPrev=prev.to<cut?null:cashOf(before);
 // Últimas 8 semanas (siempre semanales) para los gráficos.
 const series=[];for(let i=7;i>=0;i--){const to=addDays(P.to,-7*i),from=addDays(to,-6),f=flows(D,from,to),r=i===0?now:C0.reports(D,to),s=salesOf(r.cars,from,to,cfg.capitalRate);series.push({from,to,label:dm(from),business:f.business,exits:f.exits,contributions:f.contributions,cash:to<cut?null:cashOf(r),sales:s.count,profit:s.profit});}
 const stock=stockCars(now.cars),own=stock.filter(c=>c.modality==='PROPIO'),cons=stock.filter(c=>c.modality==='CONSIGNADO');
 const ages=[['0–30 días',0,30,C.ok],['31–60 días',31,60,C.camel],['61–90 días',61,90,C.out],['Más de 90 días',91,1e9,C.bad]].map(([label,a,b,color])=>{const cs=stock.filter(c=>Number.isFinite(c.days)&&c.days>=a&&c.days<=b);return {label,color,count:cs.length,cost:cs.filter(c=>c.modality==='PROPIO').reduce((s,c)=>s+carCost(c),0)};});
 const noDays=stock.filter(c=>!Number.isFinite(c.days)).length;
 const stockCost=own.reduce((s,c)=>s+carCost(c),0),listed=own.reduce((s,c)=>s+(Number.isFinite(c.listPrice)&&c.listPrice>0?c.listPrice:carCost(c)),0);
 const daysKnown=stock.filter(c=>Number.isFinite(c.days)),avgDays=daysKnown.length?Math.round(daysKnown.reduce((s,c)=>s+c.days,0)/daysKnown.length):null;
 const entered=now.cars.filter(c=>between(c.entryDate,P.from,P.to)).length;
 const rate=cfg.capitalRate||0,capitalStock=own.reduce((s,c)=>s+capitalOf(c,rate),0);
 // Lo que cuesta mantener el capital invertido en el stock propio durante el período (compra × tasa × días del período / 365).
 const capitalPeriod=Math.round(own.reduce((s,c)=>s+(Number.isFinite(c.purchase)?c.purchase:0),0)*rate/100*7*weeks/365);
 // Alerta de precio: más de 60 días en stock, o margen esperado negativo al precio publicado (compra + gastos + estacionamiento + capital).
 // No hay precio de mercado conectado: la alerta usa antigüedad y margen esperado, no comparables.
 const priceAlerts=stock.map(c=>{const own=c.modality==='PROPIO',cap=capitalOf(c,rate),cost=own&&Number.isFinite(c.purchase)?carCost(c)+cap:null,list=Number.isFinite(c.listPrice)&&c.listPrice>0?c.listPrice:null,expected=cost!==null&&list!==null?list-cost:null;
   const reason=expected!==null&&expected<0?'NEGATIVO':Number.isFinite(c.days)&&c.days>90?'MAS_90':Number.isFinite(c.days)&&c.days>60?'MAS_60':'';
   return {label:c.label||c.id,days:c.days,modality:c.modality,list,cost,capital:cap,expected,margin:expected!==null&&list?expected/list*100:null,reason};})
  .filter(a=>a.reason).sort((a,b)=>(a.reason==='NEGATIVO'?-1e6:0)-(b.reason==='NEGATIVO'?-1e6:0)||(b.days||0)-(a.days||0));
 const rest=(now.receivable||0)+(now.loanAsset||0)-(now.debt||0);
 const capital={total:(now.capital&&now.capital.total)||0,bySocio:(now.capital&&now.capital.bySocio)||{},atCost:(cash||0)+stockCost+rest,atList:(cash||0)+listed+rest};
 const fourFrom=addDays(P.to,-27),cats=flows(D,fourFrom,P.to).categories;
 return {cfg,today,period:P,prev,cur:{flows:flows(D,P.from,P.to),sales:salesOf(now.cars,P.from,P.to,cfg.capitalRate)},old:{flows:flows(D,prev.from,prev.to),sales:salesOf(before.cars,prev.from,prev.to,cfg.capitalRate)},
  cash,cashPrev,accounts:(now.accounts||[]).map(a=>{const b=(before.accounts||[]).find(x=>x.id===a.id);return {name:a.name,balance:P.to<cut?null:a.balance,prev:b&&prev.to>=cut?b.balance:null};}),
  prices:priceAlerts,capitalRate:rate,stock:{capitalStock,capitalPeriod,count:stock.length,own:own.length,consigned:cons.length,cost:stockCost,listed,avgDays,ages,noDays,entered,old60:stock.filter(c=>Number.isFinite(c.days)&&c.days>60).length},
  receivable:now.receivable||0,debt:now.debt||0,capital,series,expenses:{from:fourFrom,to:P.to,cats}};
}

// ---------- HTML (tablas en línea: se ve igual en Gmail, Apple Mail y Outlook) ----------
const T='role="presentation" cellpadding="0" cellspacing="0" border="0"';
const card=(inner,title,kicker)=>'<tr><td style="padding:0 0 16px"><table '+T+' width="100%" style="background:'+C.card+';border:1px solid '+C.line+';border-radius:14px"><tr><td class="oc-in" style="padding:22px 24px">'+(kicker?'<div style="font:600 10px/1 '+SANS+';letter-spacing:1.7px;color:'+C.camel+';text-transform:uppercase;margin:0 0 8px">'+esc(kicker)+'</div>':'')+(title?'<div style="font:700 19px/1.25 '+SANS+';letter-spacing:-.3px;color:'+C.ink+';margin:0 0 14px">'+title+'</div>':'')+inner+'</td></tr></table></td></tr>';
const small=(t,color)=>'<div style="font:400 12px/1.45 '+SANS+';color:'+(color||C.muted)+';margin-top:4px">'+t+'</div>';
const dot=color=>'<span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:'+color+';vertical-align:0;margin-right:6px"></span>';
function delta(cur,prev,opts){
 opts=opts||{};if(!Number.isFinite(cur)||!Number.isFinite(prev))return '';
 const d=cur-prev;if(d===0)return '<span style="color:'+C.muted+'">'+(opts.compact?'= sin cambio':'= igual que la anterior')+'</span>';
 const good=opts.lowerIsBetter?d<0:d>0,color=good?C.ok:C.bad,arrow=d>0?'▲':'▼';
 return '<span style="color:'+color+';font-weight:600">'+arrow+' '+(opts.count?Math.abs(d)+' '+plural(Math.abs(d),opts.unit||'',opts.units||''):short(Math.abs(d)))+'</span>'+(opts.compact?'':' <span style="color:'+C.muted+'">vs '+(opts.prevLabel||'anterior')+'</span>');
}
function kpi(label,value,sub){return '<td width="50%" valign="top" style="padding:6px"><table '+T+' width="100%" style="background:#fffaf1;border:1px solid '+C.line+';border-radius:12px"><tr><td style="padding:14px 16px"><div style="font:600 10px/1.3 '+SANS+';letter-spacing:1.2px;color:'+C.muted+';text-transform:uppercase">'+label+'</div><div style="font:500 24px/1.25 '+MONO+';color:'+C.ink+';margin-top:6px;letter-spacing:-.5px">'+value+'</div>'+(sub?'<div style="font:400 12px/1.4 '+SANS+';margin-top:4px">'+sub+'</div>':'')+'</td></tr></table></td>';}
function legend(items){return '<div style="margin-top:12px;font:400 12px/1.9 '+SANS+';color:'+C.ink+'">'+items.map(([color,label])=>'<span style="white-space:nowrap;margin-right:16px;display:inline-block">'+dot(color)+esc(label)+'</span>').join(' ')+'</div>';}
// Barras verticales por semana. series: [[key,color,label]]. Cada barra lleva su valor encima (identidad no depende solo del color).
function columns(rows,series,fmt,maxH){
 maxH=maxH||110;const vals=rows.flatMap(r=>series.map(s=>r[s[0]])).filter(Number.isFinite),max=Math.max(1,...vals.map(Math.abs));
 // Varias series: barras delgadas sin rótulos (la leyenda da la identidad y la tabla de abajo los montos exactos).
 const w=series.length>2?10:series.length>1?12:22,labelAll=series.length===1;
 // Para que quepa en el teléfono: valor en la semana destacada y, si es una serie, también en la semana más alta.
 let peak=-1;if(labelAll){let best=-Infinity;rows.forEach((r,i)=>{const v=r[series[0][0]];if(Number.isFinite(v)&&Math.abs(v)>best){best=Math.abs(v);peak=i;}});}
 const cols=rows.map((r,i)=>{
  const showLabel=labelAll&&(i===rows.length-1||i===peak);
  const bars=series.map(([k,color])=>{const v=r[k],h=Number.isFinite(v)&&v!==0?Math.max(3,Math.round(Math.abs(v)/max*maxH)):0;
   return '<td valign="bottom" align="center" style="padding:0 1px"><div style="font:500 9px/1.2 '+MONO+';color:'+C.muted+';margin-bottom:3px;white-space:nowrap">'+(showLabel&&Number.isFinite(v)&&v!==0?esc(fmt(v)):'&nbsp;')+'</div><div style="width:'+w+'px;height:'+h+'px;line-height:'+h+'px;font-size:1px;background:'+(v<0?C.bad:color)+';border-radius:4px 4px 0 0">&nbsp;</div></td>';}).join('');
  const last=i===rows.length-1;
  return '<td valign="bottom" align="center" style="padding:0 2px;'+(last?'background:'+C.camelSoft+';border-radius:8px 8px 0 0;':'')+'"><table '+T+' style="margin:0 auto"><tr>'+bars+'</tr></table></td>';}).join('');
 const labels=rows.map((r,i)=>'<td align="center" style="padding:6px 0 0;font:'+(i===rows.length-1?'700':'400')+' 10px/1.2 '+SANS+';color:'+(i===rows.length-1?C.ink:C.muted)+';white-space:nowrap;border-top:1px solid #c9bdac">'+esc(r.label)+'</td>').join('');
 return '<table '+T+' width="100%" style="table-layout:fixed;height:'+(maxH+24)+'px"><tr style="height:'+(maxH+20)+'px">'+cols+'</tr><tr>'+labels+'</tr></table>';
}
// Barra horizontal con pista (track). value/max en %, texto a la derecha.
function hbar(label,value,max,color,right,note){
 const p=Math.max(0,Math.min(100,max>0?value/max*100:0)),pw=Math.round(p);
 return '<tr><td style="padding:7px 10px 7px 0;font:400 13px/1.3 '+SANS+';color:'+C.ink+';width:38%">'+label+(note?small(note):'')+'</td><td style="padding:7px 0"><table '+T+' width="100%" style="background:'+C.track+';border-radius:6px"><tr>'+(pw>0?'<td width="'+pw+'%" style="background:'+color+';height:14px;border-radius:6px;font-size:1px;line-height:14px">&nbsp;</td>':'')+(pw<100?'<td style="height:14px;font-size:1px;line-height:14px">&nbsp;</td>':'')+'</tr></table></td><td align="right" style="padding:7px 0 7px 12px;font:500 13px/1.3 '+MONO+';color:'+C.ink+';white-space:nowrap;width:1%">'+right+'</td></tr>';
}
function chip(status){const s={ok:['Bien',C.ok,C.okBg],warn:['En revisión',C.warn,C.warnBg],bad:['Atención',C.bad,C.badBg]}[status];return '<span style="display:inline-block;padding:3px 10px;border-radius:12px;background:'+s[2]+';color:'+s[1]+';font:700 12px/1.4 '+SANS+';white-space:nowrap">'+dot(s[1])+s[0]+'</span>';}

function semaforo(R){
 const cs=R.cur.sales,os=R.old.sales,f=R.cur.flows,st=R.stock;
 const share=st.count?st.old60/st.count:0;
 const rows=[
  ['Ventas',cs.count>os.count?'ok':cs.count===os.count&&cs.count>0?'ok':cs.count===os.count?'warn':'bad',cs.count+' '+plural(cs.count,'auto','autos')+' (anterior: '+os.count+')'],
  ['Rentabilidad',cs.count===0?'warn':cs.profit>0&&(cs.margin===null||cs.margin>=5)?'ok':cs.profit>0?'warn':'bad',cs.count?short(cs.profit)+(cs.margin!==null?' · margen '+pct(cs.margin):''):'Sin ventas en el período'],
  ['Flujo del negocio',f.net>=0?'ok':f.business>0?'warn':'bad','Entró '+short(f.business)+' · salió '+short(f.exits)],
  ['Caja',R.cash===null?'warn':R.cashPrev===null||R.cash>=R.cashPrev?'ok':R.cash>=R.cashPrev*0.85?'warn':'bad',R.cash===null?'Sin saldos iniciales':short(R.cash)+(R.cashPrev!==null?' (anterior: '+short(R.cashPrev)+')':'')],
  ['Inventario',share<=0.25?'ok':share<=0.5?'warn':'bad',st.old60+' de '+st.count+' '+plural(st.count,'auto','autos')+' con más de 60 días']
 ];
 const good=rows.filter(r=>r[1]==='ok').length,mood=good>=4?'¡Vamos bien!':good>=2?'Semana mixta':'Semana para revisar';
 return card('<table '+T+' width="100%">'+rows.map(([k,s,t])=>'<tr><td style="padding:8px 0;border-bottom:1px solid #f0e7d8;font:600 14px/1.3 '+SANS+';color:'+C.ink+'">'+k+small(esc(t))+'</td><td align="right" style="padding:8px 0;border-bottom:1px solid #f0e7d8">'+chip(s)+'</td></tr>').join('')+'</table>',
  'Semáforo de la semana <span style="font:600 26px/1 '+HAND+';color:'+C.camel+';margin-left:8px;letter-spacing:0">'+mood+'</span>','RESUMEN EN UNA MIRADA');
}
function flujo(R){
 const s=R.series,anyCap=s.some(r=>r.contributions>0);
 const series=[['business',C.inc,'Ingresos del negocio'],['exits',C.out,'Salidas (compras + gastos)']].concat(anyCap?[['contributions',C.cap,'Aportes de socios']]:[]);
 const f=R.cur.flows;
 return card(columns(s,series,short)+legend(series.map(x=>[x[1],x[2]]))+
  '<table '+T+' width="100%" style="margin-top:16px;border-top:1px solid #f0e7d8"><tr><td style="padding:10px 0 2px;font:600 13px/1.3 '+SANS+';color:'+C.ink+'" colspan="2">Este período</td></tr>'+
  [['Ingresos del negocio',f.business,C.inc],['Compras de autos y pagos a dueños',-f.purchases,C.out],['Gastos fijos',-f.fixed,C.out],['Otros gastos y costos',-f.other,C.out]].concat(f.contributions?[['Aportes de socios',f.contributions,C.cap]]:[]).map(([k,v,c])=>'<tr><td style="padding:4px 0;font:400 13px/1.3 '+SANS+';color:'+C.ink+'">'+dot(c)+k+'</td><td align="right" style="font:500 13px/1.3 '+MONO+';color:'+C.ink+'">'+money(v)+'</td></tr>').join('')+
  '<tr><td style="padding:8px 0 0;border-top:1px solid '+C.line+';font:700 14px/1.3 '+SANS+';color:'+C.ink+'">Flujo neto del negocio</td><td align="right" style="padding:8px 0 0;border-top:1px solid '+C.line+';font:600 15px/1.3 '+MONO+';color:'+(f.net<0?C.bad:C.ok)+'">'+money(f.net)+'</td></tr></table>'+
  small('Solo movimientos confirmados. Las transferencias entre cuentas propias no cuentan; los aportes de socios se muestran aparte del negocio.'),
  'Flujo de caja · últimas 8 semanas','DINERO QUE ENTRA Y SALE');
}
function ventas(R){
 const s=R.cur.sales,rows=s.list,maxP=Math.max(1,...rows.map(c=>Math.abs(c.result||0)));
 const top=columns(R.series,[['profit',C.camel,'Utilidad']],short,80);
 const body=!rows.length?'<p style="font:400 14px/1.5 '+SANS+';color:'+C.muted+';margin:0 0 6px">No hubo ventas en este período.</p>':
  '<table '+T+' width="100%">'+rows.map(c=>hbar(esc(c.label||c.id),Math.abs(c.result||0),maxP,c.result===null?C.track:c.result<0?C.bad:C.ok,c.result===null?'<span style="color:'+C.muted+'">Sin compra</span>':money(c.result)+'<div style="font:400 11px/1.3 '+SANS+';color:'+C.muted+'">'+(c.sale>0?pct(c.result/c.sale*100)+' de '+short(c.sale):'')+'</div>',(c.modality==='CONSIGNADO'?'Consignado':'Propio')+' · vendido el '+dm(c.saleDate)+(Number.isFinite(c.days)?' · '+c.days+' días en stock':''))).join('')+'</table>'+
  (s.capital?'<table '+T+' width="100%" style="margin-top:10px;border-top:1px solid #f0e7d8"><tr><td style="padding:8px 0 0;font:400 13px/1.3 '+SANS+';color:'+C.ink+'">Costo de capital de lo vendido ('+pct(R.capitalRate)+' anual)</td><td align="right" style="padding:8px 0 0;font:500 13px/1.3 '+MONO+';color:'+C.ink+'">'+money(-s.capital)+'</td></tr><tr><td style="padding:4px 0 0;font:700 14px/1.3 '+SANS+';color:'+C.ink+'">Utilidad después de capital</td><td align="right" style="padding:4px 0 0;font:600 15px/1.3 '+MONO+';color:'+(s.afterCapital<0?C.bad:C.ok)+'">'+money(s.afterCapital)+'</td></tr></table>':'')+
  (s.missing?small(s.missing+' '+plural(s.missing,'venta','ventas')+' sin compra asignada en la caja: su utilidad no se suma todavía.'):'');
 return card(body+'<div style="font:600 13px/1.3 '+SANS+';color:'+C.ink+';margin:18px 0 8px">Utilidad por semana</div>'+top+small('Utilidad = venta cobrada − compra (o pago al dueño) − costos asignados al auto.'),
  'Ventas del período: '+s.count+' '+plural(s.count,'auto','autos'),'VENTAS Y RENTABILIDAD');
}
function caja(R){
 const acc=R.accounts.filter(a=>Number.isFinite(a.balance)),max=Math.max(1,...acc.map(a=>Math.abs(a.balance)));
 return card('<table '+T+' width="100%">'+acc.map(a=>hbar(esc(a.name),Math.abs(a.balance),max,a.balance<0?C.bad:C.camel,money(a.balance)+'<div style="font:400 11px/1.3 '+SANS+'">'+delta(a.balance,a.prev,{compact:true})+'</div>')).join('')+'</table>'+
  '<div style="font:600 13px/1.3 '+SANS+';color:'+C.ink+';margin:18px 0 8px">Caja total al cierre de cada semana</div>'+columns(R.series,[['cash',C.camel,'Caja']],short,80)+
  small('Debajo de cada saldo, el cambio respecto del cierre anterior. Saldos calculados desde el 15 de octubre de 2026 con movimientos completos, igual que Caja y bancos.'),
  'Caja al cierre: '+money(R.cash),'CAJA Y BANCOS');
}
function inventario(R){
 const st=R.stock,max=Math.max(1,...st.ages.map(a=>a.count));
 return card('<table '+T+' width="100%"><tr>'+kpi('Propios',String(st.own),'al costo '+short(st.cost))+kpi('Consignados',String(st.consigned),st.entered?st.entered+' '+plural(st.entered,'ingreso','ingresos')+' en el período':'sin ingresos en el período')+'</tr></table>'+
  '<div style="font:600 13px/1.3 '+SANS+';color:'+C.ink+';margin:16px 0 4px">Antigüedad del stock</div><table '+T+' width="100%">'+st.ages.map(a=>hbar(esc(a.label),a.count,max,a.color,a.count+' '+plural(a.count,'auto','autos'),a.cost?'propios al costo '+short(a.cost):'')).join('')+'</table>'+
  (st.noDays?small(st.noDays+' '+plural(st.noDays,'auto sin','autos sin')+' fecha de ingreso.'):'')+(R.capitalRate?'<table '+T+' width="100%" style="margin-top:12px;background:#fffaf1;border:1px solid '+C.line+';border-radius:12px"><tr><td style="padding:12px 16px;font:400 13px/1.45 '+SANS+';color:'+C.ink+'"><b>Costo de capital del stock propio</b> ('+pct(R.capitalRate)+' anual)'+small('Lo que cuesta tener la plata invertida en estos autos.')+'</td><td align="right" style="padding:12px 16px;font:500 14px/1.4 '+MONO+';color:'+C.ink+';white-space:nowrap">'+short(st.capitalStock)+'<div style="font:400 11px/1.3 '+SANS+';color:'+C.muted+'">acumulado</div>'+short(st.capitalPeriod)+'<div style="font:400 11px/1.3 '+SANS+';color:'+C.muted+'">'+(R.period.weeks===1?'esta semana':'este período')+'</div></td></tr></table>':'')+
  small('Promedio: '+(st.avgDays===null?'—':st.avgDays+' días')+' en stock. Sobre 30 días cada auto suma costo de estacionamiento.'),
  st.count+' '+plural(st.count,'auto','autos')+' en stock','INVENTARIO');
}
function precios(R){
 const list=R.prices.slice(0,8);
 if(!list.length)return card('<p style="font:400 14px/1.5 '+SANS+';color:'+C.ink+';margin:0">Ningún auto supera los 60 días ni tiene margen esperado negativo. '+chip('ok')+'</p>','Autos para revisar precio','ALERTA DE PRECIO');
 const tag={NEGATIVO:['Margen negativo','bad'],MAS_90:['Ajustar precio','bad'],MAS_60:['Ajustar precio','warn']};
 const rows=list.map(a=>{const t=tag[a.reason];
  return '<tr><td style="padding:10px 0;border-bottom:1px solid #f0e7d8;font:600 13px/1.35 '+SANS+';color:'+C.ink+'">'+esc(a.label)+small((a.modality==='CONSIGNADO'?'Consignado':'Propio')+' · '+(Number.isFinite(a.days)?a.days+' días en stock':'sin fecha de ingreso')+(a.list?' · publicado '+short(a.list):''))+
   (a.expected!==null?small('Costo '+short(a.cost)+(a.capital?' (incl. capital '+short(a.capital)+')':'')+' → margen esperado <b style="color:'+(a.expected<0?C.bad:C.ok)+'">'+short(a.expected)+(a.margin!==null?' · '+pct(a.margin):'')+'</b>'+(a.expected>0?' · espacio para rebajar sin perder: '+short(a.expected):''),C.muted):'')+
   '</td><td align="right" valign="top" style="padding:10px 0 10px 10px;border-bottom:1px solid #f0e7d8">'+chip(t[1]).replace(/Atención|En revisión/,t[0])+'</td></tr>';}).join('');
 return card('<table '+T+' width="100%">'+rows+'</table>'+(R.prices.length>list.length?small('Y '+(R.prices.length-list.length)+' más.'):'')+
  small('Alerta cuando un auto supera los 60 días en stock o su margen esperado al precio publicado es negativo. Aún no hay precio de mercado conectado: la alerta no compara con avisos similares.'),
  R.prices.length+' '+plural(R.prices.length,'auto','autos')+' para revisar precio','ALERTA DE PRECIO');
}
function capital(R){
 const k=R.capital;if(!k.total)return '';
 const max=Math.max(k.total,k.atCost,k.atList,1),pc=Math.round(Math.max(0,k.atCost)/k.total*100),gap=Math.max(0,k.total-k.atCost);
 return card('<p style="font:400 14px/1.5 '+SANS+';color:'+C.ink+';margin:0 0 6px">Si hoy se cierra y se vende todo, se recupera <b>'+money(Math.max(0,k.atCost))+'</b> de <b>'+money(k.total)+'</b> aportados ('+pc+' %).</p>'+
  (gap?'<p style="font:700 14px/1.5 '+SANS+';color:'+C.bad+';margin:0 0 8px">Faltan '+money(gap)+' para devolver lo aportado.</p>':'<p style="font:700 14px/1.5 '+SANS+';color:'+C.ok+';margin:0 0 8px">Alcanza para devolver todo lo aportado.</p>')+
  '<table '+T+' width="100%">'+hbar('Aportado por los socios',k.total,max,C.cap,money(k.total))+hbar('Cerrando hoy · stock al costo',Math.max(0,k.atCost),max,k.atCost>=k.total?C.ok:C.out,money(k.atCost))+hbar('Cerrando hoy · a precio publicado',Math.max(0,k.atList),max,k.atList>=k.total?C.ok:C.out,money(k.atList))+'</table>'+
  small('Recuperable = caja + stock propio + por cobrar + préstamos otorgados − deudas. Aportes: '+(Object.keys(k.bySocio).map(n=>esc(n)+' '+short(k.bySocio[n])).join(' · ')||'—')+'.'),
  'Capital de los socios','¿RECUPERAMOS LO APORTADO?');
}
function gastos(R){
 const e=R.expenses,list=Object.keys(e.cats).map(k=>[k,e.cats[k]]).sort((a,b)=>b[1]-a[1]),total=list.reduce((s,x)=>s+x[1],0);
 if(!total)return '';
 // Una sola magnitud por categoría: barras de un tono (camel), ordenadas de mayor a menor, con % y monto.
 const top=list.slice(0,6),rest=list.slice(6).reduce((s,x)=>s+x[1],0);if(rest)top.push(['Otras',rest]);
 return card('<table '+T+' width="100%">'+top.map(([k,v])=>hbar(esc(k),v,top[0][1],C.camel,money(v)+'<div style="font:400 11px/1.3 '+SANS+';color:'+C.muted+'">'+Math.round(v/total*100)+' %</div>')).join('')+'</table>'+small('Total gastos: '+money(total)+'. Del '+dm(e.from)+' al '+dm(e.to)+'. No incluye compras de autos.'),
  'Composición de gastos · últimas 4 semanas','EN QUÉ SE VA EL DINERO');
}
function headline(R){
 const s=R.cur.sales,f=R.cur.flows,parts=[];
 parts.push(s.count?'Se '+plural(s.count,'vendió ','vendieron ')+'<b>'+s.count+' '+plural(s.count,'auto','autos')+'</b>'+(s.profit?' con una utilidad de <b>'+short(s.profit)+'</b>':''):'No hubo ventas');
 parts.push('el negocio generó <b>'+short(f.business)+'</b> y salieron <b>'+short(f.exits)+'</b>');
 if(R.cash!==null)parts.push('la caja cerró en <b>'+short(R.cash)+'</b>');
 return parts.join(', ')+'.';
}
function render(R,opts){
 opts=opts||{};const cfg=R.cfg,sec=cfg.sections||{},P=R.period,cs=R.cur.sales,os=R.old.sales,f=R.cur.flows,of=R.old.flows;
 const prevLabel=P.weeks===1?'semana anterior':'período anterior';
 const kpis='<table '+T+' width="100%"><tr>'+kpi('Autos vendidos',String(cs.count),delta(cs.count,os.count,{count:true,unit:'auto',units:'autos',prevLabel}))+kpi('Utilidad de ventas',short(cs.profit),cs.margin!==null?'margen '+pct(cs.margin):'<span style="color:'+C.muted+'">venta − compra − costos</span>')+'</tr><tr>'+
  kpi('Ingresos del negocio',short(f.business),delta(f.business,of.business,{prevLabel}))+kpi('Flujo neto',short(f.net),delta(f.net,of.net,{prevLabel}))+'</tr><tr>'+
  kpi('Caja hoy',short(R.cash),delta(R.cash,R.cashPrev,{prevLabel}))+kpi('Autos en stock',String(R.stock.count),R.stock.avgDays!==null?R.stock.avgDays+' días promedio':'')+'</tr><tr>'+
  kpi('Por cobrar',short(R.receivable),'')+kpi('Por pagar',short(R.debt),'')+'</tr></table>';
 const body=[
  card(kpis,'','LOS NÚMEROS DEL PERÍODO'),
  sec.semaforo!==false?semaforo(R):'',sec.flujo!==false?flujo(R):'',sec.ventas!==false?ventas(R):'',sec.caja!==false?caja(R):'',
  sec.inventario!==false?inventario(R):'',sec.precios!==false?precios(R):'',sec.capital!==false?capital(R):'',sec.gastos!==false?gastos(R):''].join('');
 const url=opts.url||'https://admin.oportunicars.cl';
 const pre=esc(P.label+' · '+(cs.count?cs.count+' '+plural(cs.count,'venta','ventas')+' · ':'')+'caja '+short(R.cash));
 return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>'+esc(cfg.subject)+'</title>'+
  '<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">'+
  '<style>@media (max-width:620px){.oc-w{width:100%!important}.oc-p{padding-left:8px!important;padding-right:8px!important}.oc-in{padding:18px 14px!important}}</style></head>'+
  '<body style="margin:0;padding:0;background:'+C.bg+';color:'+C.ink+'"><div style="display:none;max-height:0;overflow:hidden;opacity:0">'+pre+'</div>'+
  '<table '+T+' width="100%" style="background:'+C.bg+'"><tr><td align="center" class="oc-p" style="padding:28px 16px">'+
  '<table '+T+' width="640" class="oc-w" style="width:640px;max-width:640px">'+
  '<tr><td style="padding:0 4px 18px"><table '+T+' width="100%"><tr><td valign="bottom"><div style="font:700 30px/1 '+SANS+';letter-spacing:-1.5px;color:'+C.ink+'">oportuni<span style="color:'+C.camel+'">cars</span></div><div style="font:600 9px/1 '+SANS+';letter-spacing:2px;color:'+C.muted+';margin-top:7px">GESTIÓN DEL NEGOCIO · RESUMEN GERENCIAL</div></td>'+
  '<td align="right" valign="bottom"><div style="display:inline-block;border:1.5px solid '+C.ink+';border-radius:6px;padding:6px 12px;font:600 20px/1.1 '+HAND+';color:'+C.ink+';text-align:left">'+esc(P.weeks===1?'Semana':'Período')+'<br>'+esc(dm(P.from)+' – '+dm(P.to))+'</div></td></tr></table></td></tr>'+
  '<tr><td style="padding:0 0 16px"><table '+T+' width="100%" style="background:#53432f;border-radius:14px"><tr><td style="padding:22px 24px"><div style="font:600 10px/1 '+SANS+';letter-spacing:1.7px;color:#e1cfae;margin-bottom:10px">'+esc(P.label.toUpperCase())+'</div><div style="font:400 17px/1.5 '+SANS+';color:#fff9ed">'+headline(R)+'</div>'+
  (cfg.note?'<div style="margin-top:14px;padding-top:12px;border-top:1px solid #7a664c;font:600 21px/1.3 '+HAND+';color:#f3dfb8">'+esc(cfg.note).replace(/\n/g,'<br>')+'</div>':'')+'</td></tr></table></td></tr>'+
  body+
  '<tr><td align="center" style="padding:8px 0 6px"><a href="'+esc(url)+'" style="display:inline-block;background:'+C.ink+';color:#fff9ed;text-decoration:none;font:600 14px/1 '+SANS+';padding:14px 22px;border-radius:10px">Ver el resumen completo →</a></td></tr>'+
  '<tr><td align="center" style="padding:18px 10px 0;font:400 11px/1.6 '+SANS+';color:'+C.muted+'">Oportunicars · <span style="font:600 15px/1 '+HAND+';color:'+C.camel+'">Autos que mueven tus sueños</span><br>Correo automático '+esc((FREQUENCIES[cfg.frequency]||FREQUENCIES.SEMANAL).label.toLowerCase())+' con datos al '+esc(dm(P.to))+'. Los importes sin confirmar no se suman como saldos.</td></tr>'+
  '</table></td></tr></table></body></html>';
}
function text(R){
 const s=R.cur.sales,f=R.cur.flows;
 return ['Oportunicars · '+R.period.label,'','Autos vendidos: '+s.count+' · utilidad '+money(s.profit),'Ingresos del negocio: '+money(f.business)+' · salidas '+money(f.exits)+' · flujo neto '+money(f.net),'Caja al cierre: '+money(R.cash),'Autos en stock: '+R.stock.count+' (propios al costo '+money(R.stock.cost)+')','','Ver el resumen completo: https://admin.oportunicars.cl'].join('\n');
}
// Correo listo: asunto, HTML y texto plano.
function build(D,today,cfg,opts){
 const c=normalize(cfg||defaults()),R=compute(D,today,c);
 return {subject:c.subject+' · '+(R.period.weeks===1?'semana':'período')+' del '+dm(R.period.from)+' al '+dm(R.period.to),html:render(R,opts),text:text(R),period:R.period,data:R};
}
const CHANNELS={GMAIL:'Gmail (cuenta Google del sistema)',LARK:'Lark Mail'};
const api={CHANNELS,CASH_START,SECTIONS,FREQUENCIES,DIAS,defaults,normalize,due,nextRun,dueMensual,nextRunMensual,mesCerrado,isoDow,prepare,periodOf,compute,build,render,money,short};
if(typeof module!=='undefined')module.exports=api;root.OCCorreoCore=api;
})(typeof globalThis==='undefined'?this:globalThis);

// ===== Correos.gs =====
// Oportunicars · Correos gerenciales (solo Alex configura): destinatarios, frecuencia, día, hora y secciones.
// Archivo NUEVO en el proyecto Apps Script: 'Correos.gs'. Requiere también 'CorreoCore.gs' (= correo-core.js de la web)
// y que ocExtra_ (Atajo.gs) llame a ocMailExtra_. El correo se arma con OCCorreoCore.build(): el mismo código de la vista previa.
// Envío: un disparador cada hora (enviarCorreosProgramados) revisa si es el día y la hora configurados y si ya salió.
// Canales: GMAIL (MailApp, cuenta Google dueña del script) o LARK (API de Lark Mail con la cuenta Lark que Alex conecte).
// Onboarding desde la web: «Autorizar Gmail» usa el enlace de autorización del script; Lark usa OAuth y vuelve a doGet.
// En Supabase (desde dic-2026) MailApp deja el correo en cola (app.correos_salida) y lo envía Apps Script con Gmail
// (RespaldoSupabase.gs › enviarCorreosSupabase). El historial muestra «En cola» hasta que Apps Script informa el resultado.
const OC_MAIL_CONFIG='OC_MAIL_CONFIG',OC_MAIL_LAST='OC_MAIL_LAST',OC_MAIL_LAST_M='OC_MAIL_LAST_MENSUAL',OC_MAIL_LOG='OC_MAIL_LOG',OC_MAIL_HANDLER='enviarCorreosProgramados';
const OC_MAIL_TZ='America/Santiago',OC_LARK='OC_LARK_MAIL',OC_LARK_SCOPE='mail:user_mailbox.message:send offline_access';

function ocMailExtra_(p,actor){
 const actions=['mailLoad','mailSave','mailSend','mailPreview','mailLarkSave','mailLarkStart','mailLarkDisconnect','integraciones'];
 if(actions.indexOf(p.action)<0)return undefined;
 if(!ocIsAdminUser_(actor))throw Error('Correos: acceso solo para Alex.');
 if(p.action==='mailLoad')return ocMailState_(actor);
 if(p.action==='integraciones')return ocIntegraciones_();
 if(p.action==='mailSave')return ocMailSave_(p,actor);
 if(p.action==='mailSend')return ocMailSendNow_(p,actor);
 if(p.action==='mailPreview'){const m=ocMailBuild_(OCCorreoCore.normalize(Object.assign({},p.config||ocMailConfig_(),{enabled:false})),p.tipo);return {subject:m.subject,html:p.html?m.html:undefined,bytes:m.html.length,text:m.text,period:m.period,alerts:m.alerts||null,cuentas:m.cuentas||null};}
 if(p.action==='mailLarkSave')return ocLarkSave_(p,actor);
 if(p.action==='mailLarkStart')return ocLarkStart_(actor,p);
 if(p.action==='mailLarkDisconnect'){const l=ocLarkGet_();osAudit_(actor,'CORREOS_LARK_DESCONECTAR','PROPIEDADES',OC_LARK,{cuenta:l.account||''});['access','accessExp','refresh','refreshExp','account','connectedAt','refreshedAt'].forEach(k=>delete l[k]);ocLarkPut_(l);return ocMailState_(actor);}
}
// ¿Corre en Supabase? (la URL del servicio es la función «sistema» de Supabase).
// Arma el correo: formato '2' = informe semanal 2.0 (con saldo real de Mercado Pago desde su API y cartola de BICE).
// tipo 'MENSUAL' = cierre del mes anterior (informes-core.js › computeMensual).
function ocMailBuild_(cfg,tipo){
 // En Supabase cada envío externo (Lark) repite la acción: el informe ya armado se reutiliza para no pasarse del límite de CPU.
 const memo=Utilities.ocMemo,mk='mail:'+(tipo||'')+':'+JSON.stringify(cfg);
 if(memo){const m=memo.get(mk);if(m)return m;const r=ocMailBuildNow_(cfg,tipo);memo.put(mk,r);return r;}
 return ocMailBuildNow_(cfg,tipo);
}
function ocMailBuildNow_(cfg,tipo){
 const loaded=osLoad_({id:'correos',name:'sistema'}),D=OCCorreoCore.prepare(loaded),today=ocToday_();
 if(tipo==='MENSUAL'||cfg.formato!=='1'&&typeof OCInformes!=='undefined'){
  const refs={},mp=(loaded.accounts||[]).filter(a=>/mercado/i.test(String(a.nombre||'')))[0];
  try{const b=JSON.parse(ocMailProps_().getProperty('OC_MP_BALANCE')||'null');if(mp&&b&&b.saldo!==undefined&&b.saldo!==null)refs[mp.cuenta_id]={saldo:Number(b.saldo),at:String(b.at||''),source:'API Mercado Pago'};}catch(e){}
  if(tipo==='MENSUAL'){
   const sub=(cfg.mensual&&cfg.mensual.subject)||'Oportunicars · Cierre mensual',R=OCInformes.computeMensual(D,OCCorreoCore.mesCerrado(today),today,{umbrales:{tasaCapital:cfg.capitalRate}},refs);
   return {subject:sub+' · '+R.label,html:OCInformes.renderMensual(R,{subject:sub,note:cfg.note}),text:'Cierre de '+R.label+'. Abre el correo en HTML o el panel: https://admin.oportunicars.cl',period:{from:R.from,to:R.to},alerts:[]};
  }
  const R=OCInformes.computeSemanal(D,today,{umbrales:{tasaCapital:cfg.capitalRate}},refs);
  const html=OCInformes.renderSemanal(R,{subject:cfg.subject,note:cfg.note});
  return {subject:cfg.subject+' · '+R.label.replace(/^Semana/,'semana'),html:html,text:R.label+': '+R.alerts.length+' temas por resolver. Caja '+OCInformes.money(R.cash)+'. Abre el correo en HTML o el panel: https://admin.oportunicars.cl',period:{from:R.from,to:R.to},alerts:R.alerts,cuentas:R.cuentas};
 }
 return OCCorreoCore.build(D,today,cfg);
}
function ocMailEnSupabase_(){try{return /\.supabase\.co\//.test(String(ScriptApp.getService().getUrl()||''));}catch(e){return false;}}
function ocMailProps_(){return PropertiesService.getScriptProperties();}
function ocMailJson_(key,fallback){try{const v=ocMailProps_().getProperty(key);return v?JSON.parse(v):fallback;}catch(e){return fallback;}}
// Configuración guardada (si algo quedó inválido, vuelve a los valores por defecto sin activar envíos).
function ocMailConfig_(){
 const raw=ocMailJson_(OC_MAIL_CONFIG,null);if(!raw)return OCCorreoCore.defaults();
 try{return OCCorreoCore.normalize(raw);}catch(e){const d=OCCorreoCore.defaults();d.version=Number(raw.version)||0;return d;}
}
function ocMailNow_(){const d=new Date();return {day:Utilities.formatDate(d,OC_MAIL_TZ,'yyyy-MM-dd'),hour:Number(Utilities.formatDate(d,OC_MAIL_TZ,'H'))};}
function ocMailTrigger_(){return ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()===OC_MAIL_HANDLER);}
// Crea el disparador horario si falta. Devuelve null o el motivo por el que no se pudo (p. ej. permisos aún no autorizados).
function ocMailEnsureTrigger_(){
 try{if(!ocMailTrigger_())ScriptApp.newTrigger(OC_MAIL_HANDLER).timeBased().everyHours(1).create();return null;}
 catch(e){return 'No se pudo programar el envío automático: ejecuta activarCorreosSemanales() una vez desde el editor de Apps Script. ('+e.message+')';}
}
function ocMailState_(actor){
 const cfg=ocMailConfig_(),last=ocMailJson_(OC_MAIL_LAST,null),now=ocMailNow_();
 let trigger=false,quota=null,sender='';
 try{trigger=ocMailTrigger_();}catch(e){}
 try{quota=MailApp.getRemainingDailyQuota();}catch(e){}
 try{sender=Session.getEffectiveUser().getEmail();}catch(e){}
 const lastM=ocMailJson_(OC_MAIL_LAST_M,null);
 return {config:cfg,last:last,lastMensual:lastM,nextMensual:OCCorreoCore.nextRunMensual?OCCorreoCore.nextRunMensual(cfg,now,lastM):null,log:ocMailJson_(OC_MAIL_LOG,[]),next:OCCorreoCore.nextRun(cfg,now,last),trigger:trigger,quota:quota,sender:sender,me:ocMailActorEmail_(actor),now:now,channels:ocMailChannels_()};
}
function ocMailSave_(p,actor){
 const prior=ocMailConfig_();
 if(Number(prior.version||0)!==Number(p.expectedVersion||0))throw Error('La configuración de correos cambió. Recarga antes de guardar.');
 const cfg=OCCorreoCore.normalize(Object.assign({},p.config||{}));cfg.version=Number(prior.version||0)+1;
 if(cfg.enabled&&cfg.channel==='LARK'&&!ocLarkGet_().refresh)throw Error('Conecta la cuenta Lark antes de activar el envío por Lark.');
 osAudit_(actor,'CORREOS_CONFIG','PROPIEDADES',OC_MAIL_CONFIG,{antes:prior,despues:cfg});
 ocMailProps_().setProperty(OC_MAIL_CONFIG,JSON.stringify(cfg));
 const state=ocMailState_(actor);
 if(cfg.enabled){const err=ocMailEnsureTrigger_();if(err)state.warning=err;else state.trigger=true;}
 return state;
}
function ocMailActorEmail_(actor){
 const rows=ocTable_('OC_MAESTROS_ID','USUARIOS').rows.filter(r=>ocProd_(r)&&r.auth_user_id===actor.id);
 return rows.length===1?String(rows[0].email||'').trim().toLowerCase():'';
}
// Enviar ahora: a mí (prueba, puede usar la configuración que se está editando) o a los destinatarios guardados.
function ocMailSendNow_(p,actor){
 let cfg,to;
 if(p.to==='me'){
  cfg=OCCorreoCore.normalize(Object.assign({},p.config||ocMailConfig_(),{enabled:false}));
  const me=ocMailActorEmail_(actor);if(!me)throw Error('No encontré tu correo en USUARIOS.');to=[me];
 }else if(p.to==='all'){
  cfg=ocMailConfig_();to=cfg.recipients.filter(r=>r.active).map(r=>r.email);
  if(!to.length)throw Error('No hay destinatarios activos guardados.');
 }else throw Error('Destino inválido.');
 ocMailDeliver_(cfg,to,p.to==='me'?'PRUEBA':'MANUAL',actor.name||actor.id,p.tipo);
 return ocMailState_(actor);
}
// Arma el correo con los datos actuales y lo envía. Registra el resultado (también si falla) y lo relanza.
function ocMailDeliver_(cfg,to,kind,by,tipo){
 const entry={at:new Date().toISOString(),day:ocMailNow_().day,kind:kind,tipo:tipo==='MENSUAL'?'MENSUAL':'SEMANAL',by:String(by||''),to:to,subject:'',ok:false,error:''};
 try{
  const mail=ocMailBuild_(cfg,tipo);entry.subject=mail.subject;
  const subject=(kind==='PRUEBA'?'[Prueba] ':'')+mail.subject;
  // Respaldo entre canales: si Gmail no está revisando la cola y Lark está conectado, sale por Lark; si Lark falla, va a la cola de Gmail.
  const sb=ocMailEnSupabase_(),lk=ocMailLarkInfo_(),larkOk=!!(lk.connected&&lk.hasSecret&&lk.appId),gmailOk=!sb||ocMailGmailCola_().polling;
  const gmail=()=>{if(sb){MailApp.sendEmail({to:to.join(','),subject:subject,htmlBody:mail.html,body:mail.text,name:'Oportunicars',ocLog:entry.at});entry.state='EN_COLA';}else MailApp.sendEmail({to:to.join(','),subject:subject,htmlBody:mail.html,body:mail.text,name:'Oportunicars'});};
  let ch=cfg.channel==='LARK'?'LARK':'GMAIL';
  if(ch==='GMAIL'&&!gmailOk&&larkOk){ch='LARK';entry.fallback='Gmail no está activado: salió por Lark.';}
  entry.channel=ch;
  if(ch==='LARK'){
   try{ocLarkSend_(to,subject,mail.html,mail.text);}
   catch(e){if(!gmailOk)throw e;entry.channel='GMAIL';entry.fallback='Lark falló ('+String(e&&e.message||e).slice(0,120)+'): salió por Gmail.';gmail();}
  }else gmail();
  entry.ok=true;
 }catch(e){entry.error=String(e&&e.message||e);if(/script\.send_mail|permiso para llamar a MailApp|permission to call MailApp/i.test(entry.error))entry.error='Falta autorizar Gmail: en Correos › Canal de envío pulsa «Autorizar Gmail» con la cuenta dueña del sistema.';}
 const log=ocMailJson_(OC_MAIL_LOG,[]);log.unshift(entry);ocMailProps_().setProperty(OC_MAIL_LOG,JSON.stringify(log.slice(0,30)));
 if(!entry.ok)throw Error('No se pudo enviar el correo: '+entry.error);
 return entry;
}
// Disparador horario: envía solo cuando corresponde (día, hora y frecuencia configurados; una vez por día).
function enviarCorreosProgramados(){
 const lock=LockService.getScriptLock();if(!lock.tryLock(30000))return;
 try{
  const cfg=ocMailConfig_(),now=ocMailNow_(),last=ocMailJson_(OC_MAIL_LAST,null);
  // Lark: mantiene viva la conexión renovando el token cada 2 días aunque no toque enviar (el refresh token vence si no se usa).
  {try{const l=ocLarkGet_();if(l.refresh&&Date.now()-Number(l.refreshedAt||0)>2*86400000)ocLarkAccess_(true);}catch(e){}}
  const to=cfg.recipients.filter(r=>r.active).map(r=>r.email),out={enviado:false};
  // Se marca antes de enviar: si falla, queda en el historial y no se reintenta cada hora.
  if(OCCorreoCore.due(cfg,now,last)){
   ocMailProps_().setProperty(OC_MAIL_LAST,JSON.stringify({day:now.day,at:new Date().toISOString()}));
   try{ocMailDeliver_(cfg,to,'AUTO','programado','SEMANAL');out.enviado=true;}catch(e){out.error=e.message;}
  }
  // Informe mensual: primer lunes de cada mes (cierre del mes anterior). Si ya salió el semanal en esta vuelta, el mensual sale en la siguiente hora (límite de CPU por ejecución).
  if(!out.enviado&&OCCorreoCore.dueMensual&&OCCorreoCore.dueMensual(cfg,now,ocMailJson_(OC_MAIL_LAST_M,null))){
   ocMailProps_().setProperty(OC_MAIL_LAST_M,JSON.stringify({day:now.day,at:new Date().toISOString()}));
   try{ocMailDeliver_(cfg,to,'AUTO','programado','MENSUAL');out.mensual=true;}catch(e){out.errorMensual=e.message;}
  }
  return out;
 }finally{lock.releaseLock();}
}
// Ejecutar UNA vez desde el editor: autoriza el envío de correos y deja el disparador horario.
function activarCorreosSemanales(){
 ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()===OC_MAIL_HANDLER).forEach(t=>ScriptApp.deleteTrigger(t));
 ScriptApp.newTrigger(OC_MAIL_HANDLER).timeBased().everyHours(1).create();
 return {programado:true,cuota_diaria:MailApp.getRemainingDailyQuota(),remitente:Session.getEffectiveUser().getEmail(),config:ocMailConfig_()};
}
// Vista del correo sin enviarlo (desde el editor): devuelve asunto y tamaño, útil para diagnosticar.
function probarCorreoSemanal(){
 const D=OCCorreoCore.prepare(osLoad_({id:'correos',name:'sistema'})),m=OCCorreoCore.build(D,ocToday_(),ocMailConfig_());
 return {asunto:m.subject,periodo:m.period,bytes:m.html.length,texto:m.text};
}

// ---------- Canales de envío ----------
function ocMailRedirect_(){try{return String(ScriptApp.getService().getUrl()||'').replace(/\/dev$/,'/exec');}catch(e){return '';}}
// Estado de cada canal para la pantalla de Correos. Nunca devuelve el App Secret ni los tokens.
// Configuración › Claves e integraciones: estado de cada conexión, sin devolver nunca un secreto (solo los 4 últimos caracteres).
function ocIntegraciones_(){
 const P=k=>{try{return typeof osMpProp_==='function'?osMpProp_(k):(ocMailProps_().getProperty(k)||'');}catch(e){return '';}},end=v=>v?String(v).slice(-4):'';
 const tok=P('MP_ACCESS_TOKEN'),cid=P('MP_CLIENT_ID'),csec=P('MP_CLIENT_SECRET'),pk=P('MP_PUBLIC_KEY');
 const ch=ocMailChannels_();
 return {mp:{token:!!tok,tokenEnd:end(tok),publicKey:!!pk,publicKeyEnd:end(pk),clientId:!!cid,clientIdEnd:end(cid),clientSecret:!!csec,renovable:!!(cid&&csec),lastSync:P('OC_MP_LAST_SYNC')},lark:ch.lark,gmail:ch.gmail,canal:ocMailConfig_().channel||'GMAIL'};
}
function ocMailChannels_(){
 if(ocMailEnSupabase_())return {gmail:ocMailGmailCola_(),lark:ocMailLarkInfo_()};
 const gmail={authorized:null,url:''};
 try{const info=ScriptApp.getAuthorizationInfo(ScriptApp.AuthMode.FULL);gmail.authorized=info.getAuthorizationStatus()===ScriptApp.AuthorizationStatus.NOT_REQUIRED;if(!gmail.authorized)gmail.url=String(info.getAuthorizationUrl()||'');}catch(e){gmail.error=String(e.message||e);}
 try{gmail.sender=Session.getEffectiveUser().getEmail();}catch(e){}
 return {gmail:gmail,lark:ocMailLarkInfo_()};
}
// Gmail en Supabase: Apps Script consulta la cola cada hora (OC_MAIL_GMAIL_POLL) y devuelve el resultado de cada envío.
// Se da por operativo si consultó hace menos de 3 horas y el último envío por Gmail no falló.
function ocMailGmailCola_(){
 const p=ocMailProps_(),poll=p.getProperty('OC_MAIL_GMAIL_POLL')||'',ago=poll?Date.now()-Date.parse(poll):Infinity;
 const last=ocMailJson_(OC_MAIL_LOG,[]).filter(e=>(e.channel||'GMAIL')==='GMAIL'&&e.state!=='EN_COLA')[0]||null;
 const failed=last&&!last.ok?last.error:'';
 return {queue:true,lastPoll:poll,polling:ago<3*3600000,authorized:ago<3*3600000&&!failed,lastError:failed,sender:p.getProperty('OC_MAIL_GMAIL_SENDER')||'oportunicars.cl@gmail.com',editorUrl:'https://script.google.com/home/projects/1N7q4OmrozZ_tjjVJQ6wB_5V1AaUSSHmBdpfIZqA0gp26p35uLPeyk3gG/edit'};
}
function ocMailLarkInfo_(){
 const l=ocLarkGet_();
 return {appId:l.appId||'',hasSecret:!!l.secret,secretEnd:l.secret?String(l.secret).slice(-4):'',domain:l.domain||'larksuite',connected:!!l.refresh,account:l.account||'',connectedAt:l.connectedAt||'',refreshExp:l.refreshExp||null,redirectUri:ocMailRedirect_(),scope:OC_LARK_SCOPE,last:l.last||null};
}
function ocLarkGet_(){return ocMailJson_(OC_LARK,{});}
function ocLarkPut_(x){ocMailProps_().setProperty(OC_LARK,JSON.stringify(x));}
function ocLarkHosts_(d){return d==='feishu'?{auth:'https://accounts.feishu.cn',api:'https://open.feishu.cn'}:{auth:'https://accounts.larksuite.com',api:'https://open.larksuite.com'};}
// Paso 1: credenciales de la app personalizada de Lark (App ID + App Secret). El secret solo se reemplaza si viene uno nuevo.
function ocLarkSave_(p,actor){
 const l=ocLarkGet_(),appId=String(p.appId||'').trim(),secret=String(p.appSecret||'').trim(),domain=p.domain==='feishu'?'feishu':'larksuite';
 if(!/^cli_[A-Za-z0-9]{6,40}$/.test(appId))throw Error('App ID inválido (empieza con cli_).');
 if(secret&&!/^[A-Za-z0-9]{16,80}$/.test(secret))throw Error('App Secret inválido.');
 if(!secret&&!l.secret)throw Error('Falta el App Secret.');
 const changed=appId!==l.appId||domain!==l.domain||!!secret;
 const next=changed?{appId:appId,domain:domain,secret:secret||l.secret}:l;
 osAudit_(actor,'CORREOS_LARK_APP','PROPIEDADES',OC_LARK,{appId:appId,domain:domain,secretCambiado:!!secret,desconecta:changed&&!!l.refresh});
 ocLarkPut_(next);return ocMailState_(actor);
}
// Paso 2: enlace de autorización de Lark. Vuelve a este mismo web app (doGet) con code y state.
// La URL de retorno es la del web app que usa la web (la envía el navegador); debe estar registrada tal cual en la app de Lark.
function ocLarkStart_(actor,p){
 const l=ocLarkGet_();if(!l.appId||!l.secret)throw Error('Primero guarda el App ID y el App Secret de Lark.');
 const sent=String(p&&p.redirect||''),redirect=/^https:\/\/(script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec|[a-z0-9]+\.supabase\.co\/functions\/v1\/sistema)$/.test(sent)?sent:ocMailRedirect_();if(!redirect)throw Error('No pude obtener la URL del web app para el retorno de Lark.');
 l.state=Utilities.getUuid();l.stateExp=Date.now()+15*60000;l.redirect=redirect;l.stateBy=actor.id;ocLarkPut_(l);
 const q={client_id:l.appId,redirect_uri:redirect,scope:OC_LARK_SCOPE,state:l.state};
 return {url:ocLarkHosts_(l.domain).auth+'/open-apis/authen/v1/authorize?'+Object.keys(q).map(k=>k+'='+encodeURIComponent(q[k])).join('&')};
}
function ocLarkToken_(l,body){
 const r=UrlFetchApp.fetch(ocLarkHosts_(l.domain).api+'/open-apis/authen/v2/oauth/token',{method:'post',contentType:'application/json; charset=utf-8',payload:JSON.stringify(Object.assign({client_id:l.appId,client_secret:l.secret},body)),muteHttpExceptions:true});
 let j={};try{j=JSON.parse(r.getContentText());}catch(e){}
 if(j.code!==0||!j.access_token){const err=Error('Lark: '+(j.error_description||j.msg||j.error||('HTTP '+r.getResponseCode()))+(j.code?' ('+j.code+')':''));err.larkCode=j.code;throw err;}
 const now=Date.now();l.access=j.access_token;l.accessExp=now+Number(j.expires_in||7200)*1000;
 if(j.refresh_token){l.refresh=j.refresh_token;l.refreshExp=now+Number(j.refresh_token_expires_in||0)*1000;}
 l.refreshedAt=now;return l;
}
// Retorno de Lark al web app (doGet ?code=&state=). Devuelve una página o null si la petición no es de Lark.
function ocMailCallback_(e){
 const q=e&&e.parameter||{};if(!q.state||!(q.code||q.error))return null;
 const l=ocLarkGet_();
 if(!l.state||q.state!==l.state||Date.now()>Number(l.stateExp||0))return ocMailPage_('No se pudo conectar Lark','El enlace venció o no corresponde. Vuelve a Correos y pulsa «Conectar cuenta Lark» otra vez.',false);
 delete l.state;delete l.stateExp;
 if(q.error){ocLarkPut_(l);return ocMailPage_('Conexión cancelada','Lark no autorizó el acceso ('+String(q.error).slice(0,60)+'). Puedes intentarlo de nuevo desde Correos.',false);}
 try{
  ocLarkToken_(l,{grant_type:'authorization_code',code:String(q.code),redirect_uri:l.redirect});
  if(!l.refresh)throw Error('Lark no entregó refresh token: agrega el permiso offline_access y activa «Refresh user_access_token» en la app, publica una versión y vuelve a conectar.');
  let account='';
  try{const r=JSON.parse(UrlFetchApp.fetch(ocLarkHosts_(l.domain).api+'/open-apis/authen/v1/user_info',{headers:{Authorization:'Bearer '+l.access},muteHttpExceptions:true}).getContentText());const d=r&&r.data||{};account=d.enterprise_email||d.email||d.name||'';}catch(err){}
  l.account=account;l.connectedAt=new Date().toISOString();ocLarkPut_(l);
  try{osAudit_({id:l.stateBy||'lark'},'CORREOS_LARK_CONECTAR','PROPIEDADES',OC_LARK,{cuenta:account});}catch(err){}
  return ocMailPage_('Lark conectado','Los correos saldrán desde '+(account||'la cuenta Lark autorizada')+'. Ya puedes cerrar esta ventana y volver a Correos.',true);
 }catch(err){ocLarkPut_(l);return ocMailPage_('No se pudo conectar Lark',String(err.message||err),false);}
}
function ocMailPage_(title,text,ok){
 // Queda guardado para mostrarlo en Correos (en Supabase el retorno redirige a la web en vez de mostrar esta página).
 try{const l=ocLarkGet_();l.last={ok:!!ok,title:String(title),text:String(text).slice(0,400),at:new Date().toISOString()};ocLarkPut_(l);}catch(e){}
 const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 return HtmlService.createHtmlOutput('<div style="font:15px/1.6 -apple-system,Segoe UI,sans-serif;background:#f6efe3;color:#3b2f21;min-height:100vh;padding:48px 20px;box-sizing:border-box"><div style="max-width:460px;margin:auto;background:#fffdf8;border:1px solid #e3d6bf;border-radius:14px;padding:28px"><div style="font:700 24px/1 sans-serif;letter-spacing:-1px">oportuni<span style="color:#8c6d3f">cars</span></div><h2 style="margin:22px 0 8px;color:'+(ok?'#1c7a47':'#a23e38')+'">'+esc(title)+'</h2><p>'+esc(text)+'</p></div></div>').setTitle('Oportunicars · Correos');
}
// Token de usuario vigente; lo renueva si vence en menos de 5 minutos (o si force). El refresh token rota en cada uso.
function ocLarkAccess_(force){
 const l=ocLarkGet_();if(!l.refresh)throw Error('Lark no está conectado: conéctalo en Correos › Canal de envío.');
 if(!force&&l.access&&Number(l.accessExp||0)-Date.now()>5*60000)return {l:l,token:l.access};
 try{ocLarkToken_(l,{grant_type:'refresh_token',refresh_token:l.refresh});ocLarkPut_(l);return {l:l,token:l.access};}
 catch(e){if([20037,20064,20073,20074].indexOf(e.larkCode)>=0){['access','accessExp','refresh','refreshExp'].forEach(k=>delete l[k]);ocLarkPut_(l);throw Error('La conexión con Lark venció o fue revocada: vuelve a conectar la cuenta en Correos. '+e.message);}throw e;}
}
function ocLarkSend_(to,subject,html,text){
 const a=ocLarkAccess_(false);
 const r=UrlFetchApp.fetch(ocLarkHosts_(a.l.domain).api+'/open-apis/mail/v1/user_mailboxes/me/messages/send',{method:'post',contentType:'application/json; charset=utf-8',headers:{Authorization:'Bearer '+a.token},
  payload:JSON.stringify({subject:subject,to:to.map(x=>({mail_address:x})),body_html:html,body_plain_text:text,head_from:{name:'Oportunicars'}}),muteHttpExceptions:true});
 let j={};try{j=JSON.parse(r.getContentText());}catch(e){}
 if(j.code!==0)throw Error('Lark Mail: '+(j.msg||('HTTP '+r.getResponseCode()))+(j.code?' ('+j.code+')':''));
 return j.data;
}


// Oportunicars · Inventario desde la página oficial (https://oportunicars.cl/stock, CRM NorthSystem). Reemplaza a Claxo desde el 15-12-2026.
// Archivo NUEVO en Apps Script: «Oficial.gs». Integración: donde hoy se llama osClaxo_() (doPost › syncClaxo y sincronizarStockClaxo)
// llamar osOficial_(). El disparador de cada 6 horas (sincronizarStockClaxo) queda leyendo la página oficial.
//
// Reglas:
// - Nunca se borra ni se pisa un dato de Claxo: claxo_* quedan tal cual; precio, km y foto que traía Claxo se copian una vez a
//   claxo_precio, claxo_kilometraje y claxo_imagen_url antes de actualizarlos con lo publicado en la web.
// - Cada auto de la web tiene un código: «claxo-<id>» (venía de Claxo: es el mismo vehiculo_id de la hoja) o «manual-<id>» (cargado
//   directo en el CRM). Los manuales se unen a una ficha existente solo si hay UNA sola coincidencia segura (marca, año y km); si no,
//   se crea una ficha nueva con vehiculo_id «WEB-<id>».
// - Un auto que deja de aparecer en la web queda con web_presente = NO; nunca se borra (no publicado ≠ vendido).
// - Los autos de la vitrina «vendido» quedan con web_estado = VENDIDO; la ficha NO se marca vendida (la venta sale de la caja).
// - Si la página no responde o no trae autos, no se cambia nada.
const OC_WEB_BASE='https://oportunicars.cl';
const OC_WEB_COLS=['web_id','web_url','web_crm_id','web_presente','web_estado','web_actualizado_at','web_titulo','web_transmision','web_combustible','web_carroceria',
 'claxo_precio','claxo_kilometraje','claxo_imagen_url'];
const OC_WEB_BRANDS=['mercedes benz','mercedes-benz','great wall','land rover','alfa romeo','aston martin','rolls royce','kia motors','mini cooper'];

// ---------- Lectura de la página (funciones puras, probadas en tests) ----------
// /stock trae embebida (Next.js, self.__next_f) la lista completa: {"autos":[{slug, marca, modelo, version, anio, km, precio,
// precioAntes, transmision, combustible, tipo, color, interior, motor, traccion, puertas, equipamiento, descripcion, orden, vendido, fotos}]}.
// Incluye los disponibles y los marcados vendido:true (vitrina de vendidos).
function osWebAutos_(html){
 const h=String(html||''),re=/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;let m,txt='';
 while((m=re.exec(h))){try{txt+=JSON.parse('"'+m[1]+'"');}catch(e){}}
 const i=txt.indexOf('{"autos":[');if(i<0)return null;
 let depth=0,j=i+9;for(;j<txt.length;j++){const c=txt[j];if(c==='"'){j++;while(j<txt.length&&txt[j]!=='"'){if(txt[j]==='\\')j++;j++;}continue;}if(c==='[')depth++;else if(c===']'){depth--;if(depth===0)break;}}
 const list=JSON.parse(txt.slice(i+9,j+1));return Array.isArray(list)?list:null;
}
const osWebNum_=v=>{const n=Number(String(v===null||v===undefined?'':v).replace(/[^\d]/g,''));return isFinite(n)&&n>0?n:'';};
const osWebStr_=v=>v===null||v===undefined||String(v).indexOf('$undefined')===0?'':String(v).trim();
// Un auto de la lista → ficha normalizada.
function osWebCar_(a){
 const slug=String(a.slug||'').toLowerCase(),m=/^(claxo|manual)-([a-z0-9]{6,40})$/.exec(slug);if(!m)return null;
 const version=osWebStr_(a.version);let modelo=osWebStr_(a.modelo);
 // En los autos que vienen de Claxo el modelo trae la versión pegada («Polo 1.0 TSI AT»): se separa.
 if(version&&modelo.length>version.length&&modelo.slice(-version.length).toLowerCase()===version.toLowerCase())modelo=modelo.slice(0,-version.length).trim();
 const fotos=(Array.isArray(a.fotos)?a.fotos:[]).map(f=>osWebStr_(f&&(f.g||f.t||f))).filter(u=>/^https:\/\//.test(u));
 const crm=(/\/vehicles\/(\d+)\//.exec(fotos[0]||'')||[])[1]||'';
 return {slug:slug,kind:m[1],key:m[2],url:OC_WEB_BASE+'/autos/'+slug,marca:osWebStr_(a.marca),modelo:modelo,version:version,anio:osWebNum_(a.anio),
  kilometraje:osWebNum_(a.km),precio:osWebNum_(a.precio),color:osWebStr_(a.color),transmision:osWebStr_(a.transmision),combustible:osWebStr_(a.combustible),
  carroceria:osWebStr_(a.tipo),patente:osWebStr_(a.patente||a.ppu).toUpperCase().replace(/[^A-Z0-9]/g,''),imagen:fotos[0]||'',fotos:fotos.length,crm:crm,
  estado:a.vendido===true?'VENDIDO':'DISPONIBLE',titulo:[osWebStr_(a.marca),osWebStr_(a.modelo),osWebNum_(a.anio)].filter(Boolean).join(' ')};
}
const osWebNorm_=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'');
// Ficha existente para un auto «manual-»: misma patente, o una sola coincidencia por marca + año + km (±3 % o 2.000 km).
function osWebMatch_(car,rows){
 const free=rows.filter(r=>!String(r.web_id||'').trim());
 if(car.patente){const byPlate=free.filter(r=>osWebNorm_(r.patente)===osWebNorm_(car.patente));if(byPlate.length===1)return byPlate[0];}
 if(!car.anio||!car.kilometraje||!car.marca)return null;
 const first=x=>osWebNorm_(String(x||'').trim().split(/\s+/)[0]),b=first(car.marca),tol=Math.max(2000,car.kilometraje*0.03);
 const same=x=>{const r=first(x);return r.length>=2&&b.length>=2&&(r===b||(Math.min(r.length,b.length)>=3&&(r.indexOf(b)===0||b.indexOf(r)===0)));};
 const c=free.filter(r=>Number(r.anio)===Number(car.anio)&&same(r.marca)&&Math.abs((Number(r.kilometraje)||0)-car.kilometraje)<=tol);
 return c.length===1?c[0]:null;
}

// ---------- Sincronización ----------
function osWebFetch_(url){return UrlFetchApp.fetch(url,{muteHttpExceptions:true,followRedirects:true,headers:{'User-Agent':'Mozilla/5.0 (OportunicarsAdmin)','Accept':'text/html'}});}
function osWebEnsure_(){osEnsure_(SpreadsheetApp.openById(ocProperty_('OC_MAESTROS_ID')),'VEHICULOS',OC_WEB_COLS.concat(['precio_publicado','imagen_url','kilometraje','color','version_vehiculo','origen','calidad']));}
// Lee la página oficial y devuelve lo que haría, sin escribir (para revisar antes de aplicar).
function revisarInventarioOficial(){const r=osOficial_({dryRun:true});console.log(JSON.stringify(r,null,1));return r;}
function osOficial_(opt){
 opt=opt||{};
 const list=osWebFetch_(OC_WEB_BASE+'/stock');if(list.getResponseCode()!==200)throw Error('oportunicars.cl/stock respondió '+list.getResponseCode()+'; inventario conservado.');
 const raw=osWebAutos_(list.getContentText());if(!raw||!raw.length||raw.length>3000)throw Error('No se encontró la lista de autos en oportunicars.cl/stock; inventario conservado.');
 const cars=raw.map(osWebCar_).filter(Boolean),fallas=raw.length-cars.length?[(raw.length-cars.length)+' sin código']:[];
 if(!cars.length)throw Error('La página oficial no trajo autos válidos; inventario conservado.');
 if(!opt.dryRun)osWebEnsure_();
 const t=ocTable_('OC_MAESTROS_ID','VEHICULOS'),prod=t.rows.filter(ocProd_),now=new Date().toISOString(),plan=[],seenIds={};
 cars.forEach(c=>{
  let row=null,how='';
  row=prod.find(r=>String(r.web_id||'')===c.slug);if(row)how='ya enlazado';
  if(!row&&c.kind==='claxo'){row=prod.find(r=>String(r.vehiculo_id)===c.key);if(row)how='mismo id de Claxo';}
  if(!row){row=osWebMatch_(c,prod);if(row)how=c.patente?'misma patente':'marca + año + km';}
  plan.push({web:c.slug,titulo:c.titulo,estado:c.estado,precio:c.precio,km:c.kilometraje,ficha:row?String(row.vehiculo_id):'NUEVA',como:how||'nueva ficha'});
  if(opt.dryRun)return;
  const base={web_id:c.slug,web_url:c.url,web_crm_id:c.crm,web_presente:'SI',web_estado:c.estado,web_actualizado_at:now,web_titulo:c.titulo,web_transmision:c.transmision,web_combustible:c.combustible,web_carroceria:c.carroceria,updated_at:now,updated_by:'SISTEMA_WEB'};
  if(c.precio)base.precio_publicado=c.precio;if(c.kilometraje)base.kilometraje=c.kilometraje;if(c.imagen)base.imagen_url=c.imagen;
  if(row){
   // Respaldo único de lo que traía Claxo antes de actualizar precio, km y foto.
   if(!String(row.web_id||'').trim()&&(row.claxo_actualizado_at||String(row.created_by)==='SISTEMA_CLAXO')){
    if(row.claxo_precio===''||row.claxo_precio===undefined)base.claxo_precio=row.precio_publicado;
    if(row.claxo_kilometraje===''||row.claxo_kilometraje===undefined)base.claxo_kilometraje=row.kilometraje;
    if(row.claxo_imagen_url===''||row.claxo_imagen_url===undefined)base.claxo_imagen_url=row.imagen_url;
   }
   // Solo se completan datos vacíos de la ficha; marca, modelo, versión, año, color y patente existentes no se tocan.
   [['marca',c.marca],['modelo',c.modelo],['version_vehiculo',c.version],['anio',c.anio],['color',c.color],['patente',c.patente]].forEach(([k,v])=>{if(v&&(row[k]===''||row[k]===undefined))base[k]=v;});
   base.version=Number(row.version||1)+1;ocPatchRow_(t,row._row,base);Object.assign(row,base);seenIds[String(row.vehiculo_id)]=1;
  }else{
   const id=c.kind==='claxo'?c.key:'WEB-'+c.key;
   const fresh=Object.assign({vehiculo_id:id,patente:c.patente,marca:c.marca,modelo:c.modelo,version_vehiculo:c.version,anio:c.anio,color:c.color,
    ambiente:'PRODUCCION',estado_registro:'ACTIVO',origen:'API',calidad:'PENDIENTE_VERIFICACION',version:1,created_at:now,created_by:'SISTEMA_WEB'},base);
   ocPatchRow_(t,t.sheet.getLastRow()+1,fresh);fresh._row=t.sheet.getLastRow();prod.push(fresh);seenIds[id]=1;
  }
 });
 if(opt.dryRun)return {publicados:raw.length,leidos:cars.length,fallas:fallas,plan:plan,ejemplo:cars[0]};
 // Lo que estaba en la web y ya no aparece: no publicado (no se borra ni se marca vendido).
 let retirados=0;prod.filter(r=>String(r.web_presente)==='SI'&&!seenIds[String(r.vehiculo_id)]).forEach(r=>{ocPatchRow_(t,r._row,{web_presente:'NO',web_actualizado_at:now});retirados++;});
 const props=PropertiesService.getScriptProperties();
 if(!props.getProperty('OC_CLAXO_ULTIMA_REAL'))props.setProperty('OC_CLAXO_ULTIMA_REAL',props.getProperty('OC_CLAXO_LAST_SYNC')||'');
 props.setProperty('OC_WEB_LAST_SYNC',now);props.setProperty('OC_CLAXO_LAST_SYNC',now); // la web muestra esta fecha como «última sincronización»
 if(typeof osAudit_==='function')osAudit_({id:'SISTEMA_WEB'},'SYNC_WEB','VEHICULOS','oportunicars.cl',{publicados:raw.length,leidos:cars.length,nuevos:plan.filter(p=>p.ficha==='NUEVA').length,retirados:retirados,fallas:fallas});
 return {fuente:'oportunicars.cl',total:cars.length,added:plan.filter(p=>p.ficha==='NUEVA').length,updated:plan.filter(p=>p.ficha!=='NUEVA').length,retirados:retirados,fallas:fallas,at:now};
}

// ---- Transferencias entre cuentas propias: se detectan solas ----
// Regla: solo entre cuentas del RUT de Oportuni Cars (Mercado Pago y BICE) o la Caja; Scotiabank Personal no es de la empresa.
// La contraparte del movimiento debe ser Oportuni Cars (nombre o RUT 78.331.651-K). No cuentan las menciones de la propia
// cuenta: «desde OPORTUNI CARS SPA, 078331651K» (origen que BICE pone en las salidas) ni «… a Oportuni Cars Spa Rut 78.331.651-K»
// (destino que BICE pone en los abonos de terceros: ahí quien paga es otro). Si se encuentra, también se marca su contraparte en la
// otra cuenta propia (mismo monto, sentido contrario, ±3 días, sin concepto). Solo toca movimientos sin concepto; nunca reclasifica
// lo asignado por una persona. Lo que la detección marcó antes y ya no cumple la regla (y nadie tocó después) vuelve a «Por completar».
const OC_CUENTAS_PROPIAS={'CTA-MERCADO-PAGO':1,'CTA-BANCO-CHILE':1,'CTA-CAJA':1};
function ocOwnTransferText_(d,dir){
 let s=String(d||'').replace(/desde\s+OPORTUNI\s+CARS(\s+SPA)?\.?,?\s*0?78\.?331\.?651-?K/ig,' ');
 if(dir!=='SALIDA')s=s.replace(/\ba\s+OPORTUNI\s+CARS(\s+SPA)?\.?,?\s*(Rut\s*)?0?78\.?331\.?651-?K/ig,' ');
 return /oportuni\s*cars|78\.?331\.?651-?k/i.test(s);
}
function ocAutoTransferMarks_(){ // movimiento → fecha (ms) en que la detección automática lo marcó
 const out={};let t;try{t=osTable_('AUDITORIA_SISTEMA');}catch(e){return out;}
 t.rows.filter(r=>r.accion==='TRANSFERENCIA_AUTOMATICA').forEach(r=>{
  const f=Date.parse(r.fecha)||0;let ids=String(r.registro_id||'').split(',');
  try{const d=JSON.parse(r.detalle||'{}');if(Array.isArray(d.ids))ids=d.ids;}catch(e){}
  ids.forEach(id=>{id=String(id).trim();if(id)out[id]=Math.max(out[id]||0,f);});
 });
 return out;
}
function ocAutoTransfers_(actor){
 actor=actor||{id:'SISTEMA_TRANSFERENCIAS'};
 const cs=ocTable_('OC_MAESTROS_ID','CONCEPTOS_CAJA').rows.filter(c=>c.concepto_id==='TRANSFERENCIA'&&c.habilitado==='SI');if(cs.length!==1)return {marcados:0,ids:[],revertidos:0};
 const c=ocConcept_(cs[0]),fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS');
 const day=r=>Date.parse(osDate_(osClean_(r).fecha_operacion)||'');
 const own=r=>ocProd_(r)&&OC_CUENTAS_PROPIAS[String(r.cuenta_id)]&&['ENTRADA','SALIDA'].indexOf(r.direccion)>=0&&Number(r.monto)>0;
 // 1) Deshacer marcas automáticas anteriores que no cumplen la regla vigente (solo si nadie las tocó después).
 const marks=ocAutoTransferMarks_(),prev=fin.rows.filter(r=>ocProd_(r)&&String(r.concepto_id)==='TRANSFERENCIA'&&marks[r.movimiento_id]&&(Date.parse(r.updated_at)||0)<=marks[r.movimiento_id]+120000);
 const valid={},seedOk=r=>own(r)&&ocOwnTransferText_(r.descripcion,r.direccion);
 prev.filter(seedOk).forEach(a=>{valid[a.movimiento_id]=1;const b=prev.find(x=>x.movimiento_id!==a.movimiento_id&&own(x)&&x.cuenta_id!==a.cuenta_id&&x.direccion!==a.direccion&&Number(x.monto)===Number(a.monto)&&Math.abs(day(x)-day(a))<=3*864e5);if(b)valid[b.movimiento_id]=1;});
 const undo=prev.filter(r=>!valid[r.movimiento_id]);
 undo.forEach(r=>ocPatchRow_(fin,r._row,ocBump_(r,actor,{concepto_id:'',concepto_nombre:'',concepto_version:'',categoria:'',naturaleza:'',tipo_costo:'',recurrente:'',operacion_auto:'',vehiculo_id:'',estado_clasificacion:'PENDIENTE'})));
 if(undo.length&&typeof osAudit_==='function')osAudit_(actor,'TRANSFERENCIA_AUTOMATICA_REVERTIDA','MOVIMIENTOS_BANCARIOS',undo.map(r=>r.movimiento_id).join(',').slice(0,900),{revertidos:undo.length,ids:undo.map(r=>r.movimiento_id)});
 const undone={};undo.forEach(r=>{undone[r.movimiento_id]=1;});
 // 2) Marcar las nuevas.
 const free=fin.rows.filter(r=>own(r)&&(undone[r.movimiento_id]||!String(r.concepto_id||'').trim()));
 const mark={},seeds=free.filter(r=>ocOwnTransferText_(r.descripcion,r.direccion));
 seeds.forEach(r=>{mark[r.movimiento_id]=r;});
 seeds.forEach(a=>{const da=day(a);const b=free.find(x=>!mark[x.movimiento_id]&&x.cuenta_id!==a.cuenta_id&&x.direccion!==a.direccion&&Number(x.monto)===Number(a.monto)&&Math.abs(day(x)-da)<=3*864e5);if(b)mark[b.movimiento_id]=b;});
 const ids=Object.keys(mark);
 ids.forEach(id=>{const r=mark[id];ocPatchRow_(fin,r._row,ocBump_(r,actor,{concepto_id:c.id,concepto_nombre:c.name,concepto_version:c.version,categoria:c.category,naturaleza:c.nature,tipo_costo:c.cost,recurrente:c.recurring?'SI':'NO',operacion_auto:'',vehiculo_id:'',estado_clasificacion:'CLASIFICADO'}));});
 if(ids.length&&typeof osAudit_==='function')osAudit_(actor,'TRANSFERENCIA_AUTOMATICA','MOVIMIENTOS_BANCARIOS',ids.join(',').slice(0,900),{marcados:ids.length,ids:ids});
 return {marcados:ids.length,ids:ids,revertidos:undo.length,revertidosIds:undo.map(r=>r.movimiento_id)};
}
function detectarTransferenciasPropias(){const r=ocAutoTransfers_();console.log(JSON.stringify(r));return r;}

// ---- Fusionar un auto duplicado (misma patente dos veces) ----
// Pasa ficha, movimientos, actividades y proyecciones de «from» a «to», completa en «to» los datos vacíos y anula «from».
function ocMergeVehicle_(p,actor){
 if(!actor||!actor.manage)throw Error('Solo Gerencia o Administración fusiona autos.');
 const from=String(p.from||''),to=String(p.to||'');if(!from||!to||from===to)throw Error('Indica los dos autos distintos.');
 const V=ocTable_('OC_MAESTROS_ID','VEHICULOS'),vf=V.rows.filter(r=>ocProd_(r)&&String(r.vehiculo_id)===from),vt=V.rows.filter(r=>ocProd_(r)&&String(r.vehiculo_id)===to);
 if(vf.length!==1||vt.length!==1)throw Error('Auto no encontrado.');
 const n=x=>String(x||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(n(vf[0].patente)&&n(vt[0].patente)&&n(vf[0].patente)!==n(vt[0].patente))throw Error('Las patentes no coinciden.');
 const out={fichas:0,movimientos:0,actividades:0,proyecciones:0};
 const O=osTable_('AUTOS_OPERACION'),of=O.rows.filter(r=>ocProd_(r)&&String(r.vehiculo_id)===from),ot=O.rows.filter(r=>ocProd_(r)&&String(r.vehiculo_id)===to);
 if(of.length&&ot.length)throw Error('Los dos autos tienen ficha; corrige una a mano antes de fusionar.');
 of.forEach(r=>{ocPatchRow_(O,r._row,ocBump_(r,actor,{vehiculo_id:to}));out.fichas++;});
 const move=(t,key)=>{t.rows.filter(r=>ocProd_(r)&&String(r.vehiculo_id)===from).forEach(r=>{ocPatchRow_(t,r._row,ocBump_(r,actor,{vehiculo_id:to}));out[key]++;});};
 move(ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS'),'movimientos');
 try{move(osTable_('ACTIVIDADES_AUTOS'),'actividades');}catch(e){}
 try{move(osTable_('PROYECCIONES'),'proyecciones');}catch(e){}
 const fill={};['patente','vin','marca','modelo','version_vehiculo','anio','kilometraje','color'].forEach(k=>{if((vt[0][k]===''||vt[0][k]===null||vt[0][k]===undefined)&&vf[0][k]!==''&&vf[0][k]!==null&&vf[0][k]!==undefined)fill[k]=vf[0][k];});
 if(Object.keys(fill).length)ocPatchRow_(V,vt[0]._row,ocBump_(vt[0],actor,fill));
 ocPatchRow_(V,vf[0]._row,ocBump_(vf[0],actor,{estado_registro:'ANULADO'}));
 if(typeof osAudit_==='function')osAudit_(actor,'FUSIONAR_AUTO','VEHICULOS',from+'>'+to,out);
 return Object.assign(out,{from:from,to:to});
}


// ===== ../../rentabilidad.js =====
(function(root){
'use strict';
// Rentabilidad y control (solo Alex): resultado real por auto, resultado mensual y punto de equilibrio, stock y precios,
// liquidación al consignador, reglas de conciliación, comisiones, canales, calendario tributario, flujo 13 semanas y gastos personales.
// Todo se calcula desde la caja asignada (el banco manda). Nada se asigna solo: las reglas proponen y la persona confirma.
const MESES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const POR_ACLARAR='b428e0d5-0ea5-4e87-92ee-9196cf74526c';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number.isFinite(n)?new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(Math.round(n)):'—';
const pct=n=>Number.isFinite(n)?n.toFixed(1).replace('.',',')+'%':'—';
const num=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;
const isDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const fmtDate=v=>isDay(v)?v.slice(8,10)+'-'+v.slice(5,7)+'-'+v.slice(0,4):'—';
const perLabel=p=>/^\d{4}-\d{2}$/.test(p||'')?MESES[Number(p.slice(5,7))-1]+'-'+p.slice(2,4):p;
const todayCL=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Santiago'});
const uid=()=>crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2);
const addMonths=(p,k)=>{let y=Number(p.slice(0,4)),m=Number(p.slice(5,7))+k;while(m>12){m-=12;y++;}while(m<1){m+=12;y--;}return y+'-'+String(m).padStart(2,'0');};
const addDays=(d,k)=>new Date(Date.parse(d+'T12:00:00Z')+k*86400000).toISOString().slice(0,10);
const lastDay=p=>new Date(Date.UTC(Number(p.slice(0,4)),Number(p.slice(5,7)),0)).toISOString().slice(0,10);
const dayDiff=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
const text=m=>[m.descripcion,m.referencia,m.contraparte].filter(Boolean).join(' ');
const okMove=m=>m.estado_registro!=='ANULADO'&&(!m.ambiente||m.ambiente==='PRODUCCION')&&!/^(rejected|cancelled|refunded|charged_back)$/i.test(String(m.estado_fuente||''))&&num(m.monto)!==null&&Number(m.monto)>0&&isDay(m.fecha_operacion)&&['ENTRADA','SALIDA'].includes(m.direccion);
const isPersonal=m=>/retiro de socio|gasto personal/i.test(String(m.categoria||'')+' '+String(m.concepto_nombre||''));
const isInversion=m=>String(m.concepto_id)==='INVERSIONES_OTROS'||/inversi[oó]n no operacional|inversiones otros negocios/i.test(String(m.categoria||'')+' '+String(m.concepto_nombre||''));
const isAclarar=m=>String(m.concepto_id)===POR_ACLARAR||/por aclarar/i.test(String(m.concepto_nombre||''));
const CHANNELS=[['CHILEAUTOS','Chileautos',/CHILEAUTOS|CHILE AUTOS/i,null],['FACEBOOK','Facebook / Instagram',/FACEBK|FACEBOOK|META ?ADS|INSTAGRAM/i,null],['CLAXO','Claxo',/CLAXO/i,/claxo/i],['CYC','Cars and Coffee',/CARS ?(AND|&) ?COFFEE|C&C/i,/cars and coffee|c&c/i],['REFERIDO','Referido',null,null],['OTRO','Local / otro',null,null]];
const DEFAULT_RULES=[
 {pattern:'WHOOSH|LIME',concept:'TRANSPORTE',dir:'SALIDA',max:50000,note:'Scooters (Whoosh, Lime)'},
 {pattern:'AUTOFACT',concept:'TRAMITES',dir:'SALIDA',note:'Transferencias e informes Autofact'},
 {pattern:'CLAXO',concept:'name:claxo',dir:'SALIDA',note:'Publicación Claxo'},
 {pattern:'FACEBK|FACEBOOK',concept:'MARKETING',dir:'SALIDA',note:'Publicidad Meta'},
 {pattern:'CHILEAUTOS',concept:'MARKETING',dir:'SALIDA',note:'Publicación Chileautos'},
 {pattern:'CYFPARKING|MERCADOPAGO ESTAC|SIMPLEPAR|AP LAS CONDES|\\bESTACIONAM',concept:'TRANSPORTE',dir:'SALIDA',max:50000,note:'Estacionamientos (sin Net Parking: es arriendo)'},
 {pattern:'COPEC|ARAMCO|SHELL|PETROBRAS',concept:'TRANSPORTE',dir:'SALIDA',max:150000,note:'Combustible'},
 {pattern:'MUNICIPALIDAD|MUNI DE',concept:'TRAMITES',dir:'SALIDA',note:'Permisos y trámites municipales'},
 {pattern:'PREVIRED',concept:'IMPOSICIONES',dir:'SALIDA',note:'Imposiciones'},
 {pattern:'TESORERIA|\\bTGR\\b',concept:'IMPUESTOS',dir:'SALIDA',note:'Impuestos (F29)'}
];

// ---------- Cálculos puros (probados en tests) ----------
// Líneas de caja de un auto, solo lo asignado (sin la ficha).
function carCash(c){
 const L=c.lines||[],sum=f=>L.filter(f).reduce((s,l)=>s+l.amount,0);
 return {cobrado:sum(l=>l.op==='VENTA'&&l.dir==='ENTRADA'),pagado:sum(l=>l.op==='COMPRA'&&l.dir==='SALIDA'),gastos:sum(l=>l.op!=='COMPRA'&&l.op!=='VENTA'&&l.dir==='SALIDA'),devoluciones:sum(l=>l.op!=='VENTA'&&l.dir==='ENTRADA')};
}
// Resultado real por auto: caja cobrada − pagada − gastos, comparado con la ficha (planilla). Tolerancia $1.000.
// Consignado con pago directo: el comprador le pagó al dueño y a la caja solo entró la comisión (sin pago al dueño).
const directo=(c,k,fv)=>c.modality==='CONSIGNADO'&&k.pagado===0&&k.cobrado>0&&fv!==null&&k.cobrado<fv*.5;
const comisionFicha=(op,sale)=>{const raw=num(op&&op.comision_consignacion);return raw===null?null:raw>0&&raw<=100?Math.round(sale*raw/100):raw;};
function carResult(c,op,closed){
 const k=carCash(c),fv=num(op&&op.precio_venta),fc=num(op&&op.costo_compra),tol=1000,res=k.cobrado-k.pagado-k.gastos+k.devoluciones-(c.parking||0);
 if(directo(c,k,fv)){const cf=comisionFicha(op,fv),d=cf!==null&&Math.abs(cf-k.cobrado)>tol?['Comisión ficha '+money(cf)+' ≠ cobrada '+money(k.cobrado)]:[];
  return {...k,fichaVenta:fv,fichaCompra:fc,resultado:res,margen:fv?res/fv*100:null,diffs:d,directo:true,estado:closed?'CERRADO':d.length?'DIFIERE':c.unconfirmed?'POR_CONFIRMAR':'CUADRADO'};}
 const diffs=[];if(fv!==null&&k.cobrado>0&&Math.abs(fv-k.cobrado)>tol)diffs.push('Venta ficha '+money(fv)+' ≠ cobrado '+money(k.cobrado));
 if(fc!==null&&k.pagado>0&&Math.abs(fc-k.pagado)>tol)diffs.push('Compra ficha '+money(fc)+' ≠ pagado '+money(k.pagado));
 let estado='CUADRADO';if(!k.cobrado)estado='FALTA_COBRO';else if(!k.pagado)estado='FALTA_PAGO';else if(diffs.length)estado='DIFIERE';else if(c.unconfirmed)estado='POR_CONFIRMAR';
 if(closed)estado='CERRADO';
 return {...k,fichaVenta:fv,fichaCompra:fc,resultado:res,margen:k.cobrado>0?res/k.cobrado*100:null,diffs,estado};
}
// Resultado mensual: margen de los autos vendidos en el mes (devengado por auto) + otros ingresos − gastos de operación.
// Fuera del resultado: compras y ventas de autos (ya están en el margen), transferencias, aportes, préstamos, gastos personales y «Por aclarar».
function monthly(movements,cars,today){
 const by={},get=k=>by[k]||(by[k]={month:k,sold:0,margin:0,sales:0,marginMissing:0,otherIn:0,fixed:0,variable:0,personal:0,inversion:0,aclarar:0,unassigned:0,unassignedN:0,expenses:{}});
 (cars||[]).filter(c=>c.sold&&isDay(c.saleDate)&&c.saleDate<=today).forEach(c=>{const e=get(c.saleDate.slice(0,7));e.sold++;if(c.result!==null&&c.result!==undefined){e.margin+=c.result;e.sales+=c.sale||0;}else e.marginMissing++;});
 (movements||[]).filter(okMove).filter(m=>m.fecha_operacion<=today).forEach(m=>{
  const e=get(m.fecha_operacion.slice(0,7)),a=Number(m.monto),nat=String(m.naturaleza||'');
  if(!m.concepto_id){e.unassigned+=a;e.unassignedN++;return;}
  if(isPersonal(m)){if(m.direccion==='SALIDA')e.personal+=a;else e.personal-=a;return;}
  if(isInversion(m)){e.inversion+=(m.direccion==='SALIDA'?1:-1)*a;return;}
  if(isAclarar(m)){e.aclarar+=(m.direccion==='SALIDA'?1:-1)*a;return;}
  if(['TRANSFERENCIA','APORTE_CAPITAL','PRESTAMO'].includes(nat)&&m.componente_prestamo!=='INTERES')return;
  if(m.vehiculo_id||['COMPRA','VENTA'].includes(m.operacion_auto))return;
  if(nat==='INGRESO'){e.otherIn+=a;return;}
  const sign=m.direccion==='SALIDA'?1:-1,k=m.concepto_nombre||'Otro';
  if(String(m.tipo_costo)==='FIJO')e.fixed+=sign*a;else e.variable+=sign*a;
  e.expenses[k]=(e.expenses[k]||0)+sign*a;
 });
 return Object.values(by).sort((a,b)=>a.month.localeCompare(b.month)).map(e=>({...e,opex:e.fixed+e.variable,result:e.margin+e.otherIn-e.fixed-e.variable}));
}
// Punto de equilibrio: gastos de operación promedio (últimos 3 meses cerrados) / margen promedio por auto (últimos 6 meses).
function breakeven(rows,cars,today){
 const cur=today.slice(0,7),closed=rows.filter(r=>r.month<cur).slice(-3),opex=closed.length?closed.reduce((s,r)=>s+r.opex,0)/closed.length:null;
 const from=addMonths(cur,-6),sold=(cars||[]).filter(c=>c.sold&&c.result!==null&&c.result!==undefined&&isDay(c.saleDate)&&c.saleDate.slice(0,7)>=from&&c.saleDate<=today);
 const perCar=sold.length?sold.reduce((s,c)=>s+c.result,0)/sold.length:null,be=opex!==null&&perCar>0?opex/perCar:null;
 const now=rows.find(r=>r.month===cur)||{sold:0,margin:0,result:0,opex:0};
 return {opex,perCar,cars:be,soldNow:now.sold,marginNow:now.margin,missing:be===null?null:Math.max(0,Math.ceil(be)-now.sold),months:closed.map(r=>r.month),sample:sold.length};
}
// Stock: días, capital propio inmovilizado, alerta 45/60/90 y precio sugerido (rebaja escalonada, nunca bajo el costo).
function stock(cars,prices,today){
 return (cars||[]).filter(c=>!c.sold&&c.status!=='RETIRADO').map(c=>{
  const d=c.days,lvl=d===null||d===undefined?'':d>=90?'ROJO':d>=60?'NARANJO':d>=45?'AMARILLO':'',cut=lvl==='ROJO'?.06:lvl==='NARANJO'?.04:lvl==='AMARILLO'?.02:0;
  const own=c.modality==='PROPIO',capital=own?(c.purchase||0)+(c.preparation||0):0,hist=(prices&&prices[c.id])||[];
  let sug=c.listPrice&&cut?Math.round(c.listPrice*(1-cut)/10000)*10000:null;if(sug!==null&&own&&capital&&sug<capital)sug=Math.ceil(capital/10000)*10000;
  const first=hist.length?hist[0][1]:null;
  return {id:c.id,label:c.label,modality:c.modality,status:c.status,days:d,listPrice:c.listPrice,capital,own,level:lvl,suggested:sug,history:hist,drop:first&&c.listPrice?(c.listPrice-first)/first*100:null,parking:c.parking||0};
 }).sort((a,b)=>(b.days||0)-(a.days||0));
}
// Precio de hoy en el historial (solo si cambió). Máx. 12 registros por auto.
function recordPrices(prices,cars,today){
 const out={...(prices||{})};let changed=false;
 (cars||[]).forEach(c=>{if(!c.listPrice||c.sold)return;const h=(out[c.id]||[]).slice(),last=h[h.length-1];if(!last||last[1]!==c.listPrice){h.push([today,c.listPrice]);out[c.id]=h.slice(-12);changed=true;}});
 return changed?out:null;
}
// Liquidación al consignador: venta − comisión − gastos descontables = saldo del dueño; menos lo ya pagado = pendiente.
// Si el comprador pagó directo al dueño, no hay deuda: la caja solo recibió la comisión. Si la venta no entró a la caja, no se calcula deuda.
function consignment(c,op,owner){
 const k=carCash(c),fv=num(op&&op.precio_venta),dir=directo({...c,modality:'CONSIGNADO'},k,fv),sale=dir?fv:(k.cobrado||fv||0),pactada=comisionFicha(op,sale),desc=owner&&owner.desc?k.gastos:0;
 const payments=(c.lines||[]).filter(l=>l.op==='COMPRA'&&l.dir==='SALIDA'),base={sale,cobrado:k.cobrado,pagado:k.pagado,gastos:k.gastos,desc,payments,directo:dir};
 if(dir)return {...base,comision:k.cobrado,comisionImplicita:null,saldo:0,pendiente:0,nota:'El comprador pagó directo al dueño; a la caja entró la comisión.'};
 if(!c.sold)return {...base,comision:pactada,comisionImplicita:null,saldo:null,pendiente:null,nota:'En venta.'};
 if(!k.cobrado)return {...base,comision:pactada,comisionImplicita:null,saldo:null,pendiente:null,nota:'La venta no entró a las cuentas: sin deuda calculable.'};
 if(fv!==null&&Math.abs(k.cobrado-fv)>1000)return {...base,comision:pactada,comisionImplicita:null,saldo:null,pendiente:null,nota:'Cobrado en caja '+money(k.cobrado)+' de '+money(fv)+': faltan cobros por asignar al auto.'};
 const saldo=pactada===null?null:sale-pactada-desc;
 return {...base,comision:pactada,comisionImplicita:pactada===null?sale-k.pagado-desc:null,saldo,pendiente:saldo===null?null:saldo-k.pagado,nota:saldo!==null&&saldo-k.pagado<-1000?'Se pagó más que el saldo: revisar pagos asignados.':''};
}
// Reglas: movimientos sin asignar cuyo texto calza el patrón y la dirección.
function ruleMatches(movements,rule){
 let re;try{re=new RegExp(rule.pattern,'i');}catch(e){return [];}
 const max=Number(rule.max)||0;return (movements||[]).filter(okMove).filter(m=>!m.concepto_id&&(!rule.dir||m.direccion===rule.dir)&&(!max||Number(m.monto)<=max)&&re.test(text(m)));
}
function resolveConcept(concepts,ref){
 if(!ref)return null;if(String(ref).startsWith('name:')){const re=new RegExp(String(ref).slice(5),'i');return concepts.find(c=>re.test(c.name))||null;}
 return concepts.find(c=>String(c.id)===String(ref))||null;
}
// Avance de conciliación por mes: % sin asignar (meta < 5%).
function progress(movements,today){
 const by={};(movements||[]).filter(okMove).filter(m=>m.fecha_operacion<=today).forEach(m=>{const k=m.fecha_operacion.slice(0,7),e=by[k]||(by[k]={month:k,n:0,un:0,amount:0,unAmount:0});e.n++;e.amount+=Number(m.monto);if(!m.concepto_id){e.un++;e.unAmount+=Number(m.monto);}});
 return Object.values(by).sort((a,b)=>b.month.localeCompare(a.month)).map(e=>({...e,pct:e.n?e.un/e.n*100:0}));
}
// Comisiones por regla: por persona y mes sobre los autos vendidos (margen, venta o monto fijo por auto).
function commissions(cars,rules,today){
 const out={};(cars||[]).filter(c=>c.sold&&isDay(c.saleDate)&&c.saleDate<=today).forEach(c=>{const m=c.saleDate.slice(0,7);(rules||[]).forEach(r=>{
  if(r.desde&&m<r.desde||r.hasta&&m>r.hasta)return;if(r.modalidad&&r.modalidad!=='TODOS'&&r.modalidad!==c.modality)return;
  const v=Number(r.valor)||0,base=r.base==='VENTA'?(c.sale||0):r.base==='FIJO'?1:Math.max(0,c.result||0),amt=r.base==='FIJO'?v:Math.round(base*v/100);
  const e=out[m]||(out[m]={});const p=e[r.persona]||(e[r.persona]={total:0,cars:[]});p.total+=amt;p.cars.push({id:c.id,label:c.label,amount:amt});});});
 return out;
}
// Canales: gasto por canal (patrón del texto o concepto) y ventas atribuidas por auto.
function channelSpend(movements,from,to){
 const out={};CHANNELS.forEach(c=>out[c[0]]=0);
 (movements||[]).filter(okMove).filter(m=>m.direccion==='SALIDA'&&m.fecha_operacion>=from&&m.fecha_operacion<=to).forEach(m=>{
  const ch=CHANNELS.find(c=>c[3]&&c[3].test(String(m.concepto_nombre||''))||c[2]&&c[2].test(text(m)));if(ch)out[ch[0]]+=Number(m.monto);});
 return out;
}
// Calendario tributario: F29 (IVA, PPM, retenciones de honorarios) día 20 del mes siguiente; Previred día 13; F22 el 30 de abril.
function taxCalendar(movements,cars,today){
 const cur=today.slice(0,7),list=[],ms=(movements||[]).filter(okMove).filter(m=>m.direccion==='SALIDA');
 const found=(re,conc,from,to)=>ms.filter(m=>m.fecha_operacion>=from&&m.fecha_operacion<=to&&(conc.test(String(m.concepto_nombre||'')+' '+String(m.concepto_id||''))||re.test(text(m))));
 for(let k=-3;k<=3;k++){const per=addMonths(cur,k),nx=addMonths(per,1);
  const iva=(cars||[]).filter(c=>c.sold&&c.modality==='PROPIO'&&isDay(c.saleDate)&&c.saleDate.slice(0,7)===per&&c.result>0).reduce((s,c)=>s+c.result*19/119,0);
  const f29=found(/TESORER|\bTGR\b|\bF29\b/i,/impuesto/i,nx+'-01',lastDay(nx)),pr=found(/PREVIRED/i,/imposicion/i,nx+'-01',lastDay(nx));
  list.push({id:'F29-'+per,name:'F29 · IVA, PPM y retenciones de '+perLabel(per),due:nx+'-20',paid:f29.reduce((s,m)=>s+Number(m.monto),0),moves:f29.length,estimate:iva});
  list.push({id:'PREV-'+per,name:'Previred · imposiciones de '+perLabel(per),due:nx+'-13',paid:pr.reduce((s,m)=>s+Number(m.monto),0),moves:pr.length,estimate:null});
 }
 const y=Number(today.slice(0,4)),f22due=(today.slice(5)>'04-30'?y+1:y)+'-04-30';
 list.push({id:'F22-'+f22due.slice(0,4),name:'F22 · Renta anual (año comercial '+(Number(f22due.slice(0,4))-1)+')',due:f22due,paid:0,moves:0,estimate:null,annual:true});
 return list.map(t=>({...t,status:t.paid>0?'PAGADO':t.due<today?'VENCIDO':dayDiff(today,t.due)<=10?'PROXIMO':'FUTURO'})).sort((a,b)=>a.due.localeCompare(b.due));
}
// Flujo de caja proyectado 13 semanas: saldo de hoy + margen esperado por ventas − gastos semanales ± proyecciones − pagos a consignadores.
function cashPlan(opening,plan,forecasts,consignorDue,today){
 const dow=(new Date(today+'T12:00:00Z').getUTCDay()+6)%7,start=addDays(today,-dow),weeks=[];let bal=opening;
 const weeklyIn=(Number(plan.carsPerWeek)||0)*(Number(plan.marginPerCar)||0),weeklyOut=(Number(plan.opexMonth)||0)*12/52;
 for(let i=0;i<13;i++){const a=addDays(start,i*7),b=addDays(a,6),fc=(forecasts||[]).filter(f=>f.pending>0&&isDay(f.fecha)&&(i===0?f.fecha<=b:f.fecha>=a&&f.fecha<=b));
  const fin=fc.filter(f=>f.direccion==='ENTRADA').reduce((s,f)=>s+f.pending,0),fout=fc.filter(f=>f.direccion==='SALIDA').reduce((s,f)=>s+f.pending,0),cons=i===0?consignorDue:0;
  const open=bal;bal=bal+weeklyIn+fin-weeklyOut-fout-cons;weeks.push({from:a,to:b,open,sales:weeklyIn,forecastIn:fin,opex:weeklyOut,forecastOut:fout,consignors:cons,close:bal});}
 return weeks;
}

// ---------- Estado y datos ----------
let config={},s=null;
function setup(options={}){config=options;s={tab:'autos',filter:'',busy:false,message:'',progress:'',open:{},sel:{},period:'6',pricesSaved:false,plan:null,ruleOpen:''};}
function reset(){s=null;}
function markup(){return '<section id="oc-rent" class="oc-card"></section>';}
function mount(parent){const el=parent.querySelector('#oc-rent');if(!el||!s)return;draw(el);}
const st=()=>config.store?config.store.state():{report:{cars:[]},movements:[],operations:[]};
const neg=()=>(st().settings&&st().settings.negocio)||{};
const concepts=()=>(root.OCCajaNueva&&root.OCCajaNueva.snapshot()&&root.OCCajaNueva.snapshot().concepts)||(config.caja&&config.caja.concepts)||[];
const opOf=id=>(st().operations||[]).find(o=>String(o.vehiculo_id)===String(id))||null;
const T=()=>todayCL();
async function saveNeg(key,value){const r=await config.call('saveSettings',{negocioKey:key,negocioValue:value});config.store.setSettings(r);return r;}
const rules=()=>neg().rules||DEFAULT_RULES.map((r,i)=>({id:'R'+(i+1),...r}));

// Asigna un concepto a una lista de movimientos, uno por uno (la caja es la fuente de verdad: cada guardado valida versión).
async function assign(el,ids,concept,label){
 if(s.busy)return;s.busy=true;let ok=0,fail=[];const inv=(config.store.inventoryForCaja()||[]).map(v=>({...v,id:v.id}));
 for(let i=0;i<ids.length;i++){s.progress=(label||'Asignando')+' '+(i+1)+' de '+ids.length+'…';draw(el);
  try{const m=config.store.mapped(String(ids[i]));if(!m)throw Error('No está en la caja.');if(m.classification)throw Error('Ya tiene concepto.');
   const next=root.OCCaja.classify(m,concept,null,inv);await config.caja.saveMovement(next);ok++;}
  catch(e){fail.push((ids[i])+': '+e.message);}}
 try{root.OCCajaNueva&&root.OCCajaNueva.replaceMovements(config.store.movementsForCaja());}catch(e){}
 s.busy=false;s.progress='';s.message=ok+' movimiento'+(ok===1?'':'s')+' asignado'+(ok===1?'':'s')+' a «'+concept.name+'».'+(fail.length?' '+fail.length+' no se pudieron: '+fail.slice(0,3).join(' · '):'');s.sel={};draw(el);
}

// ---------- Vistas ----------
const TABS=[['autos','Resultado por auto'],['mes','Resultado mensual'],['stock','Stock y precios'],['consigna','Consignadores'],['reglas','Conciliación por reglas'],['comisiones','Comisiones'],['canales','Canales de venta'],['impuestos','Calendario tributario'],['flujo','Flujo 13 semanas'],['personal','Gastos personales']];
function draw(el){
 if(!s)return;const tab=TABS.find(t=>t[0]===s.tab)?s.tab:'autos',taxes=taxCalendar(st().movements,st().report.cars,T()),alert=taxes.filter(t=>t.status==='PROXIMO'||t.status==='VENCIDO'&&dayDiff(t.due,T())<=40);
 el.innerHTML=`<p class="oc-eyebrow">SOLO ADMINISTRACIÓN · DESDE LA CAJA ASIGNADA</p><h2>Rentabilidad y control</h2>
 ${alert.length?`<p class="rt-alert">⏰ ${alert.map(t=>esc(t.name)+' · vence '+fmtDate(t.due)+(t.status==='VENCIDO'?' (vencido sin pago registrado)':'')).join(' · ')}</p>`:''}
 <div class="oc-tabs rt-tabs">${TABS.map(([k,l])=>`<button class="oc-tab${tab===k?' active':''}" data-rt-tab="${k}">${l}</button>`).join('')}</div>
 ${s.progress?`<p role="status" class="rt-progress">${esc(s.progress)}</p>`:''}${s.message?`<p role="status" class="rt-msg">${esc(s.message)} <button class="lq-link" data-rt-clear>Cerrar</button></p>`:''}
 <div class="rt-body">${({autos:viewCars,mes:viewMonth,stock:viewStock,consigna:viewConsign,reglas:viewRules,comisiones:viewComm,canales:viewChannels,impuestos:()=>viewTaxes(taxes),flujo:viewFlow,personal:viewPersonal})[tab]()}</div>`;
 el.onclick=e=>click(el,e);el.onchange=e=>change(el,e);
 if(tab==='stock')autoPrices(el);
}
const badge=(k,l)=>`<span class="rt-badge rt-${k}">${esc(l)}</span>`;
const ESTADOS={CUADRADO:['ok','Cuadrado'],CERRADO:['done','Cerrado'],FALTA_COBRO:['warn','Falta cobro'],FALTA_PAGO:['warn','Falta pago / compra'],DIFIERE:['bad','Difiere de la ficha'],POR_CONFIRMAR:['warn','Montos por confirmar']};
function viewCars(){
 const closed=neg().closed||{},q=s.filter.toLowerCase();
 const rows=(st().report.cars||[]).filter(c=>c.sold).map(c=>({c,r:carResult(c,opOf(c.id),closed[c.id])})).filter(x=>!q||x.c.label.toLowerCase().includes(q)||x.r.estado.toLowerCase().includes(q)).sort((a,b)=>String(b.c.saleDate).localeCompare(String(a.c.saleDate)));
 const cnt=k=>rows.filter(x=>x.r.estado===k).length,tot=rows.filter(x=>['CUADRADO','CERRADO','DIFIERE','POR_CONFIRMAR'].includes(x.r.estado)).reduce((s,x)=>s+x.r.resultado,0);
 return `<p>Por auto vendido: lo <b>cobrado</b> (ventas asignadas), lo <b>pagado</b> (compra o pago al dueño) y los <b>gastos</b> asignados, contra la ficha (planilla). Un auto cuadrado se puede cerrar.</p>
 <section class="oc-metrics oc-six rt-kpi"><article><p>Vendidos</p><strong>${rows.length}</strong></article><article><p>Cuadrados</p><strong>${cnt('CUADRADO')}</strong></article><article><p>Cerrados</p><strong>${cnt('CERRADO')}</strong></article><article><p>Falta cobro / pago</p><strong>${cnt('FALTA_COBRO')+cnt('FALTA_PAGO')}</strong></article><article><p>Difieren de la ficha</p><strong>${cnt('DIFIERE')}</strong></article><article><p>Resultado caja</p><strong>${money(tot)}</strong><small>solo autos con cobro y pago en caja</small></article></section>
 <label class="rt-search">Buscar <input data-rt-filter value="${esc(s.filter)}" placeholder="Patente, modelo o estado"></label>
 <div class="oc-table-scroll"><table class="lq-table rt-table"><thead><tr><th>Auto</th><th>Modalidad</th><th>Venta</th><th>Cobrado</th><th>Pagado</th><th>Gastos</th><th>Resultado</th><th>Margen</th><th>Estado</th><th></th></tr></thead><tbody>
 ${rows.map(({c,r})=>`<tr><td><button class="lq-link" data-rt-open="${esc(c.id)}">${esc(c.label)}</button></td><td>${esc(c.modality)}</td><td>${fmtDate(c.saleDate)}</td><td>${money(r.cobrado)}${r.fichaVenta!==null?`<br><small>ficha ${money(r.fichaVenta)}</small>`:''}</td><td>${money(r.pagado)}${r.fichaCompra!==null?`<br><small>ficha ${money(r.fichaCompra)}</small>`:''}</td><td>${money(r.gastos)}${c.parking?`<br><small>+ estac. ${money(c.parking)}</small>`:''}</td><td><b>${money(r.resultado)}</b></td><td>${pct(r.margen)}</td><td>${badge(...ESTADOS[r.estado])}${r.directo?'<br><small>dueño cobró directo</small>':''}${r.diffs.length?`<br><small>${esc(r.diffs.join(' · '))}</small>`:''}</td>
  <td>${r.estado==='CUADRADO'?`<button data-rt-close="${esc(c.id)}">Cerrar</button>`:r.estado==='CERRADO'?`<button class="lq-link" data-rt-reopen="${esc(c.id)}">Reabrir</button>`:''}</td></tr>
  ${s.open[c.id]?`<tr class="rt-detail"><td colspan="10">${linesTable(c.lines)}</td></tr>`:''}`).join('')}
 </tbody></table></div>`;
}
const linesTable=L=>L&&L.length?`<table class="lq-table"><thead><tr><th>Fecha</th><th>Movimiento</th><th>Concepto</th><th>Tipo</th><th>Monto</th></tr></thead><tbody>${L.map(l=>`<tr><td>${fmtDate(l.date)}</td><td>${esc(l.text)}</td><td>${esc(l.concept)}</td><td>${esc(l.op||'—')}</td><td>${l.dir==='ENTRADA'?'+':'−'}${money(l.amount)}${l.confirmed?'':' <small>por confirmar</small>'}</td></tr>`).join('')}</tbody></table>`:'<p class="lq-empty">Sin movimientos asignados.</p>';
function viewMonth(){
 const R=st().report,rows=monthly(st().movements,R.cars,T()),be=breakeven(rows,R.cars,T()),cur=T().slice(0,7);
 return `<p>Margen de los autos vendidos en el mes (cobrado − pagado − gastos del auto) más otros ingresos, menos los gastos de operación. Quedan fuera: transferencias, aportes, préstamos, gastos personales, inversiones en otros negocios y «Por aclarar».</p>
 <section class="oc-metrics oc-six rt-kpi"><article><p>Gastos de operación / mes</p><strong>${money(be.opex)}</strong><small>promedio ${be.months.map(perLabel).join(', ')||'—'}</small></article><article><p>Margen promedio por auto</p><strong>${money(be.perCar)}</strong><small>${be.sample} autos, últimos 6 meses</small></article><article><p>Punto de equilibrio</p><strong>${be.cars===null?'—':be.cars.toFixed(1).replace('.',',')+' autos/mes'}</strong></article><article><p>Vendidos este mes</p><strong>${be.soldNow}</strong></article><article><p>Faltan este mes</p><strong>${be.missing===null?'—':be.missing}</strong><small>para cubrir los gastos</small></article><article><p>Margen del mes</p><strong>${money(be.marginNow)}</strong></article></section>
 <div class="oc-table-scroll"><table class="lq-table rt-table"><thead><tr><th>Mes</th><th>Autos</th><th>Margen autos</th><th>Otros ingresos</th><th>Gastos fijos</th><th>Gastos variables</th><th>Resultado</th><th>Personales</th><th>Otros negocios</th><th>Por aclarar</th><th>Sin asignar</th></tr></thead><tbody>
 ${rows.slice().reverse().map(r=>`<tr${r.month===cur?' class="rt-current"':''}><td><button class="lq-link" data-rt-open="M${r.month}">${perLabel(r.month)}</button></td><td>${r.sold}${r.marginMissing?` <small>(${r.marginMissing} sin margen)</small>`:''}</td><td>${money(r.margin)}</td><td>${money(r.otherIn)}</td><td>${money(r.fixed)}</td><td>${money(r.variable)}</td><td class="${r.result<0?'rt-neg':'rt-pos'}"><b>${money(r.result)}</b></td><td>${money(r.personal)}</td><td>${money(r.inversion)}</td><td>${money(r.aclarar)}</td><td>${r.unassignedN?money(r.unassigned)+` <small>(${r.unassignedN})</small>`:'—'}</td></tr>
  ${s.open['M'+r.month]?`<tr class="rt-detail"><td colspan="11">${Object.entries(r.expenses).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<span class="oc-chip">${esc(k)} ${money(v)}</span>`).join(' ')||'Sin gastos.'}</td></tr>`:''}`).join('')}
 </tbody></table></div>`;
}
function summaryCard(){
 if(!s||!config.store)return '';try{const R=st().report,rows=monthly(st().movements,R.cars,T()),be=breakeven(rows,R.cars,T()),cur=rows.find(r=>r.month===T().slice(0,7))||{result:0,margin:0,opex:0};
  return `<section class="oc-metrics oc-six rt-kpi rt-summary"><article><p>Resultado del mes</p><strong class="${cur.result<0?'rt-neg':''}">${money(cur.result)}</strong><small>margen autos + otros − gastos</small></article><article><p>Margen autos del mes</p><strong>${money(cur.margin)}</strong></article><article><p>Gastos de operación del mes</p><strong>${money(cur.opex)}</strong></article><article><p>Punto de equilibrio</p><strong>${be.cars===null?'—':be.cars.toFixed(1).replace('.',',')+' autos'}</strong><small>por mes</small></article><article><p>Vendidos este mes</p><strong>${be.soldNow}</strong></article><article><p>Faltan para equilibrio</p><strong>${be.missing===null?'—':be.missing}</strong></article></section>`;}catch(e){return '';}
}
function viewStock(){
 const rows=stock(st().report.cars,neg().prices,T()),own=rows.filter(r=>r.own),cap=own.reduce((s,r)=>s+r.capital,0),lv=k=>rows.filter(r=>r.level===k).length;
 return `<p>Autos en stock (sin vendidos ni retirados). Alertas a los 45, 60 y 90 días; el precio sugerido rebaja 2%, 4% y 6% y nunca baja del costo en autos propios. El historial guarda cada cambio de precio publicado.</p>
 <section class="oc-metrics oc-six rt-kpi"><article><p>Autos en stock</p><strong>${rows.length}</strong><small>${own.length} propios · ${rows.length-own.length} consignados</small></article><article><p>Capital inmovilizado</p><strong>${money(cap)}</strong><small>autos propios al costo</small></article><article><p>Días promedio</p><strong>${rows.length?Math.round(rows.reduce((s,r)=>s+(r.days||0),0)/rows.length):'—'}</strong></article><article><p>45–59 días</p><strong>${lv('AMARILLO')}</strong></article><article><p>60–89 días</p><strong>${lv('NARANJO')}</strong></article><article><p>90+ días</p><strong>${lv('ROJO')}</strong><small>${money(own.filter(r=>r.level==='ROJO').reduce((s,r)=>s+r.capital,0))} propios</small></article></section>
 <div class="oc-table-scroll"><table class="lq-table rt-table"><thead><tr><th>Auto</th><th>Modalidad</th><th>Estado</th><th>Días</th><th>Precio publicado</th><th>Capital</th><th>Estac.</th><th>Alerta</th><th>Sugerido</th><th>Historial</th></tr></thead><tbody>
 ${rows.map(r=>`<tr><td>${esc(r.label)}</td><td>${esc(r.modality)}</td><td>${esc(r.status)}</td><td>${r.days??'—'}</td><td>${money(r.listPrice)}</td><td>${r.own?money(r.capital):'—'}</td><td>${r.parking?money(r.parking):'—'}</td><td>${r.level?badge(r.level==='ROJO'?'bad':r.level==='NARANJO'?'warn':'soft',r.level==='ROJO'?'90+ días':r.level==='NARANJO'?'60+ días':'45+ días'):''}</td><td>${r.suggested?money(r.suggested):'—'}</td><td>${r.history.length>1?r.history.map(h=>`<small>${fmtDate(h[0])} ${money(h[1])}</small>`).join('<br>')+(r.drop!==null?`<br><small>${pct(r.drop)} desde el primero</small>`:''):'<small>sin cambios</small>'}</td></tr>`).join('')}
 </tbody></table></div>`;
}
async function autoPrices(el){
 if(s.pricesSaved||s.busy)return;s.pricesSaved=true;const next=recordPrices(neg().prices,st().report.cars,T());if(!next)return;
 try{await saveNeg('prices',next);if(s.tab==='stock')draw(el);}catch(e){s.message='No se pudo guardar el historial de precios: '+e.message;draw(el);}
}
function viewConsign(){
 const owners=neg().owners||{},rows=(st().report.cars||[]).filter(c=>c.modality==='CONSIGNADO').map(c=>({c,k:consignment(c,opOf(c.id),owners[c.id])})).sort((a,b)=>(b.c.sold?1:0)-(a.c.sold?1:0)||String(b.c.saleDate).localeCompare(String(a.c.saleDate)));
 const sold=rows.filter(x=>x.c.sold),due=sold.filter(x=>x.k.pendiente>0).reduce((s,x)=>s+x.k.pendiente,0);
 return `<p>Por auto consignado: venta − comisión pactada (ficha: % si es ≤ 100, monto si es mayor) − gastos descontables al dueño = saldo del dueño; menos lo pagado (compra asignada al auto) = pendiente. Imprime la liquidación para el dueño.</p>
 <section class="oc-metrics oc-six rt-kpi"><article><p>Consignados</p><strong>${rows.length}</strong><small>${sold.length} vendidos</small></article><article><p>Deuda con dueños</p><strong>${money(due)}</strong><small>${sold.filter(x=>x.k.pendiente>0).length} autos con saldo pendiente</small></article><article><p>Sin comisión en ficha</p><strong>${sold.filter(x=>x.k.comision===null).length}</strong><small>se muestra la implícita</small></article></section>
 <div class="oc-table-scroll"><table class="lq-table rt-table"><thead><tr><th>Auto</th><th>Dueño</th><th>Venta</th><th>Comisión</th><th>Gastos al dueño</th><th>Saldo dueño</th><th>Pagado</th><th>Pendiente</th><th></th></tr></thead><tbody>
 ${rows.map(({c,k})=>{const o=owners[c.id]||{};return `<tr><td>${esc(c.label)}<br><small>${c.sold?'Vendido '+fmtDate(c.saleDate):esc(c.status)}</small></td><td>${esc(o.name||'—')}</td><td>${money(k.sale)}</td><td>${k.comision!==null?money(k.comision):k.comisionImplicita!==null?money(k.comisionImplicita)+' <small>implícita</small>':'—'}</td><td>${o.desc?money(k.gastos):'<small>no se descuentan ('+money(k.gastos)+')</small>'}</td><td>${money(k.saldo)}</td><td>${money(k.pagado)}</td><td class="${k.pendiente>0?'rt-neg':''}">${k.pendiente===null?'—':money(k.pendiente)}${k.nota?`<br><small>${esc(k.nota)}</small>`:''}</td><td><button class="lq-link" data-rt-owner="${esc(c.id)}">Dueño</button> · <button class="lq-link" data-rt-print="${esc(c.id)}">Liquidación</button></td></tr>`;}).join('')}
 </tbody></table></div><p><small>Para registrar un pago al dueño, asígnalo en la caja como «Compra de auto» con este auto: aparece aquí como pagado.</small></p>`;
}
function ownerDialog(el,id){
 const c=(st().report.cars||[]).find(x=>x.id===id),o=(neg().owners||{})[id]||{},d=document.createElement('dialog');d.className='oc-dialog';
 d.innerHTML=`<form method="dialog"><h2>Dueño · ${esc(c?c.label:id)}</h2><div class="oc-caja-form"><label>Nombre<input name="name" maxlength="80" value="${esc(o.name||'')}"></label><label>RUT<input name="rut" maxlength="15" value="${esc(o.rut||'')}"></label><label>Cuenta para el pago<input name="bank" maxlength="120" value="${esc(o.bank||'')}"></label><label><input type="checkbox" name="desc"${o.desc?' checked':''}> Los gastos del auto se descuentan al dueño</label></div><p role="status"></p><button value="ok">Guardar</button> <button value="cancel" formnovalidate>Cancelar</button></form>`;
 document.body.append(d);d.showModal();d.addEventListener('close',async()=>{if(d.returnValue==='ok'){const f=new FormData(d.querySelector('form')),all={...(neg().owners||{})};all[id]={name:String(f.get('name')||'').trim(),rut:String(f.get('rut')||'').trim(),bank:String(f.get('bank')||'').trim(),desc:f.has('desc')};
  try{await saveNeg('owners',all);s.message='Datos del dueño guardados.';}catch(e){s.message=e.message;}draw(el);}d.remove();});
}
function printConsign(id){
 const c=(st().report.cars||[]).find(x=>x.id===id),o=(neg().owners||{})[id]||{},k=consignment(c,opOf(id),o),w=window.open('','_blank');if(!w)return;
 w.document.write(`<!doctype html><meta charset="utf-8"><title>Liquidación ${esc(c.label)}</title><style>body{font:14px Arial,sans-serif;margin:32px;color:#222}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border-bottom:1px solid #ccc;padding:6px;text-align:left}td:last-child{text-align:right}h1{font-size:20px}.t{font-weight:bold}</style>
 <h1>Liquidación de venta en consignación</h1><p>Oportuni Cars SpA · RUT 78.331.651-K · ${fmtDate(T())}</p>
 <table><tr><td>Vehículo</td><td>${esc(c.label)}</td></tr><tr><td>Dueño</td><td>${esc(o.name||'')}${o.rut?' · RUT '+esc(o.rut):''}</td></tr><tr><td>Fecha de venta</td><td>${fmtDate(c.saleDate)}</td></tr></table>
 <table><tr><td>Precio de venta</td><td>${money(k.sale)}</td></tr><tr><td>Comisión Oportuni Cars</td><td>− ${money(k.comision!==null?k.comision:k.comisionImplicita)}</td></tr>${k.desc?`<tr><td>Gastos del auto descontados</td><td>− ${money(k.desc)}</td></tr>`:''}<tr class="t"><td>Saldo para el dueño</td><td>${money(k.saldo!==null?k.saldo:k.sale-(k.comisionImplicita||0)-k.desc)}</td></tr></table>
 <h3>Pagos realizados</h3><table>${k.payments.map(p=>`<tr><td>${fmtDate(p.date)} · ${esc(p.text)}</td><td>${money(p.amount)}</td></tr>`).join('')||'<tr><td>Sin pagos registrados</td><td></td></tr>'}<tr class="t"><td>Total pagado</td><td>${money(k.pagado)}</td></tr><tr class="t"><td>Saldo pendiente</td><td>${money(k.pendiente!==null?k.pendiente:0)}</td></tr></table>
 ${o.bank?`<p>Pago a: ${esc(o.bank)}</p>`:''}<br><br><table><tr><td style="border:0;width:50%">______________________<br>Oportuni Cars SpA</td><td style="border:0;text-align:left">______________________<br>${esc(o.name||'Dueño')}</td></tr></table><script>print()<\/script>`);w.document.close();
}
function viewRules(){
 const C=concepts(),R=rules(),mv=st().movements,prog=progress(mv,T()).slice(0,12),saved=!!neg().rules;
 const accts=(config.store.accountsInfo()||[]).map(a=>{const last=(mv||[]).filter(m=>String(m.cuenta_id)===a.id&&isDay(m.fecha_operacion)).map(m=>m.fecha_operacion).sort().pop()||'';return {...a,last};});
 return `<p>Cada regla busca movimientos <b>sin asignar</b> cuyo texto calza el patrón. Revisa la lista y asigna solo lo que marques. Meta: menos de 5% sin asignar por mes.</p>
 <h3>Carga mensual de cartolas</h3><div class="rt-chips">${accts.map(a=>`<span class="oc-chip${a.last&&dayDiff(a.last,T())>10?' rt-chip-warn':''}">${esc(a.name)} · último movimiento ${fmtDate(a.last)}</span>`).join(' ')} <small>Carga Mercado Pago (pegar «Actividad») y cartolas en Administrar.</small></div>
 <h3>Avance por mes</h3><div class="oc-table-scroll"><table class="lq-table rt-table"><thead><tr><th>Mes</th><th>Movimientos</th><th>Sin asignar</th><th>% sin asignar</th><th>Monto sin asignar</th><th>Meta &lt;5%</th></tr></thead><tbody>${prog.map(p=>`<tr><td>${perLabel(p.month)}</td><td>${p.n}</td><td>${p.un}</td><td>${pct(p.pct)}</td><td>${money(p.unAmount)}</td><td>${p.pct<5?badge('ok','Cumple'):badge('bad','Falta')}</td></tr>`).join('')}</tbody></table></div>
 <h3>Reglas ${saved?'':'<small>(sugeridas, aún no guardadas)</small>'}</h3>
 ${R.map(r=>{const c=resolveConcept(C,r.concept),ms=ruleMatches(mv,r),tot=ms.reduce((s,m)=>s+Number(m.monto),0),open=s.ruleOpen===r.id,sel=s.sel[r.id]||{};
  return `<article class="rt-rule"><div><b>${esc(r.note||r.pattern)}</b> · patrón <code>${esc(r.pattern)}</code> · ${r.dir==='ENTRADA'?'ingresos':r.dir==='SALIDA'?'egresos':'ambos'}${r.max?' hasta '+money(Number(r.max)):''} → ${c?esc(c.name):'<span class="rt-neg">concepto no encontrado ('+esc(r.concept)+')</span>'}</div>
  <div>${ms.length?`<button class="lq-link" data-rt-rule="${esc(r.id)}">${ms.length} sin asignar · ${money(tot)}</button>`:'<small>Nada pendiente</small>'} <button class="lq-link" data-rt-redit="${esc(r.id)}">Editar</button> <button class="lq-link" data-rt-rdel="${esc(r.id)}">Quitar</button></div>
  ${open&&ms.length?`<div class="oc-table-scroll"><table class="lq-table"><thead><tr><th><input type="checkbox" data-rt-all="${esc(r.id)}"${ms.every(m=>sel[m.movimiento_id]!==false)?' checked':''}></th><th>Fecha</th><th>Movimiento</th><th>Monto</th></tr></thead><tbody>${ms.map(m=>`<tr><td><input type="checkbox" data-rt-pick="${esc(r.id)}" value="${esc(m.movimiento_id)}"${sel[m.movimiento_id]!==false?' checked':''}></td><td>${fmtDate(m.fecha_operacion)}</td><td>${esc(text(m))}</td><td>${money(Number(m.monto))}</td></tr>`).join('')}</tbody></table></div>
   ${c?`<button data-rt-apply="${esc(r.id)}"${s.busy?' disabled':''}>Asignar ${ms.filter(m=>sel[m.movimiento_id]!==false).length} a «${esc(c.name)}»</button>`:''}`:''}</article>`;}).join('')}
 <p><button data-rt-radd>Agregar regla</button> ${saved?'':'<button data-rt-rsave>Guardar estas reglas</button>'}</p>`;
}
function ruleDialog(el,id){
 const R=rules(),r=R.find(x=>x.id===id)||{id:'R'+uid().slice(0,8),pattern:'',concept:'',dir:'SALIDA',note:''},C=concepts().filter(c=>!['APORTE_CAPITAL','PRESTAMO'].includes(c.nature)&&!c.vehicleOperation).sort((a,b)=>a.name.localeCompare(b.name)),cur=resolveConcept(concepts(),r.concept),d=document.createElement('dialog');d.className='oc-dialog';
 d.innerHTML=`<form method="dialog"><h2>${R.some(x=>x.id===id)?'Editar':'Nueva'} regla</h2><div class="oc-caja-form"><label>Nombre<input name="note" maxlength="60" value="${esc(r.note)}"></label><label>Patrón (texto o A|B)<input name="pattern" required maxlength="120" value="${esc(r.pattern)}"></label><label>Monto máximo (opcional)<input name="max" type="number" min="0" step="1" value="${esc(r.max||'')}"></label><label>Dirección<select name="dir">${[['SALIDA','Egresos'],['ENTRADA','Ingresos'],['','Ambos']].map(([v,l])=>`<option value="${v}"${r.dir===v?' selected':''}>${l}</option>`).join('')}</select></label><label>Concepto<select name="concept">${C.map(c=>`<option value="${esc(c.id)}"${cur&&cur.id===c.id?' selected':''}>${esc(c.name)}</option>`).join('')}</select></label></div><p><small>Solo conceptos que no van a un auto: ventas, compras y arreglos se asignan en la caja con su patente.</small></p><button value="ok">Guardar</button> <button value="cancel" formnovalidate>Cancelar</button></form>`;
 document.body.append(d);d.showModal();d.addEventListener('close',async()=>{if(d.returnValue==='ok'){const f=new FormData(d.querySelector('form')),next={id:r.id,note:String(f.get('note')||'').trim(),pattern:String(f.get('pattern')||'').trim(),dir:String(f.get('dir')||''),concept:String(f.get('concept')||''),max:Number(f.get('max'))||0};
  try{new RegExp(next.pattern,'i');const all=R.some(x=>x.id===r.id)?R.map(x=>x.id===r.id?next:x):[...R,next];await saveNeg('rules',all);s.message='Regla guardada.';}catch(e){s.message=e.message;}draw(el);}d.remove();});
}
function viewComm(){
 const R=neg().commissions||[],data=commissions(st().report.cars,R,T()),months=Object.keys(data).sort().reverse(),people=[...new Set(R.map(r=>r.persona))];
 const paid={};(st().movements||[]).filter(okMove).filter(m=>m.direccion==='SALIDA'&&/comision/i.test(String(m.concepto_nombre||'')+' '+String(m.concepto_id||''))).forEach(m=>{const k=m.fecha_operacion.slice(0,7);paid[k]=(paid[k]||0)+Number(m.monto);});
 const allMonths=[...new Set([...months,...Object.keys(paid)])].sort().reverse();
 return `<p>Reglas de comisión por persona: % del margen del auto, % de la venta o monto fijo por auto vendido, con modalidad y vigencia. El cálculo se compara con las comisiones pagadas en la caja (concepto Comisiones). La variable de JT se ingresa en Liquidaciones.</p>
 <div class="oc-table-scroll"><table class="lq-table"><thead><tr><th>Persona</th><th>Base</th><th>Valor</th><th>Modalidad</th><th>Vigencia</th><th></th></tr></thead><tbody>${R.map(r=>`<tr><td>${esc(r.persona)}</td><td>${r.base==='VENTA'?'% de la venta':r.base==='FIJO'?'Fijo por auto':'% del margen'}</td><td>${r.base==='FIJO'?money(Number(r.valor)):esc(r.valor)+'%'}</td><td>${esc(r.modalidad||'TODOS')}</td><td>${r.desde?perLabel(r.desde):'siempre'}${r.hasta?' a '+perLabel(r.hasta):''}</td><td><button class="lq-link" data-rt-cedit="${esc(r.id)}">Editar</button> <button class="lq-link" data-rt-cdel="${esc(r.id)}">Quitar</button></td></tr>`).join('')||'<tr><td colspan="6" class="lq-empty">Sin reglas todavía.</td></tr>'}</tbody></table></div>
 <p><button data-rt-cadd>Agregar regla de comisión</button></p>
 <div class="oc-table-scroll"><table class="lq-table rt-table"><thead><tr><th>Mes</th>${people.map(p=>`<th>${esc(p)}</th>`).join('')}<th>Total calculado</th><th>Pagado en caja</th></tr></thead><tbody>${allMonths.map(m=>{const e=data[m]||{},t=Object.values(e).reduce((s,x)=>s+x.total,0);return `<tr><td>${perLabel(m)}</td>${people.map(p=>`<td>${e[p]?money(e[p].total)+` <small>(${e[p].cars.length})</small>`:'—'}</td>`).join('')}<td><b>${money(t)}</b></td><td>${money(paid[m]||0)}</td></tr>`;}).join('')}</tbody></table></div>`;
}
function commDialog(el,id){
 const R=neg().commissions||[],r=R.find(x=>x.id===id)||{id:uid().slice(0,8),persona:'',base:'MARGEN',valor:'',modalidad:'TODOS',desde:'',hasta:''},d=document.createElement('dialog');d.className='oc-dialog';
 const sel=(n,cur,v)=>`<select name="${n}">${v.map(([a,b])=>`<option value="${a}"${cur===a?' selected':''}>${b}</option>`).join('')}</select>`;
 d.innerHTML=`<form method="dialog"><h2>Regla de comisión</h2><div class="oc-caja-form"><label>Persona<input name="persona" required maxlength="40" value="${esc(r.persona)}" placeholder="JT, vendedor externo…"></label><label>Base${sel('base',r.base,[['MARGEN','% del margen del auto'],['VENTA','% de la venta'],['FIJO','Monto fijo por auto']])}</label><label>Valor (% o $)<input name="valor" type="number" min="0" step="any" required value="${esc(r.valor)}"></label><label>Modalidad${sel('modalidad',r.modalidad,[['TODOS','Todos'],['PROPIO','Propios'],['CONSIGNADO','Consignados']])}</label><label>Desde (mes)<input name="desde" type="month" value="${esc(r.desde)}"></label><label>Hasta (mes)<input name="hasta" type="month" value="${esc(r.hasta)}"></label></div><button value="ok">Guardar</button> <button value="cancel" formnovalidate>Cancelar</button></form>`;
 document.body.append(d);d.showModal();d.addEventListener('close',async()=>{if(d.returnValue==='ok'){const f=new FormData(d.querySelector('form')),next={id:r.id,persona:String(f.get('persona')).trim(),base:String(f.get('base')),valor:Number(f.get('valor')),modalidad:String(f.get('modalidad')),desde:String(f.get('desde')||''),hasta:String(f.get('hasta')||'')};
  try{await saveNeg('commissions',R.some(x=>x.id===r.id)?R.map(x=>x.id===r.id?next:x):[...R,next]);s.message='Regla de comisión guardada.';}catch(e){s.message=e.message;}draw(el);}d.remove();});
}
function viewChannels(){
 const months=Number(s.period)||6,to=T(),from=months>=99?'2000-01-01':addMonths(to.slice(0,7),-(months-1))+'-01',spend=channelSpend(st().movements,from,to),ch=neg().channels||{};
 const sold=(st().report.cars||[]).filter(c=>c.sold&&isDay(c.saleDate)&&c.saleDate>=from&&c.saleDate<=to).sort((a,b)=>b.saleDate.localeCompare(a.saleDate));
 const by={};CHANNELS.forEach(c=>by[c[0]]={n:0,margin:0});let none=0;sold.forEach(c=>{const k=ch[c.id];if(by[k]){by[k].n++;by[k].margin+=c.result||0;}else none++;});
 return `<p>Gasto de publicación por canal (texto del movimiento o concepto) y autos vendidos atribuidos a cada canal. Asigna el canal de cada venta abajo.</p>
 <label>Período <select data-rt-period>${[['3','Últimos 3 meses'],['6','Últimos 6 meses'],['12','Últimos 12 meses'],['99','Todo']].map(([v,l])=>`<option value="${v}"${s.period===v?' selected':''}>${l}</option>`).join('')}</select></label>
 <div class="oc-table-scroll"><table class="lq-table rt-table"><thead><tr><th>Canal</th><th>Gasto</th><th>Ventas</th><th>Costo por venta</th><th>Margen generado</th><th>Retorno</th></tr></thead><tbody>${CHANNELS.map(([k,l])=>{const b=by[k],g=spend[k]||0;return `<tr><td>${esc(l)}</td><td>${money(g)}</td><td>${b.n}</td><td>${b.n&&g?money(g/b.n):'—'}</td><td>${money(b.margin)}</td><td>${g?(b.margin/g).toFixed(1).replace('.',',')+'×':'—'}</td></tr>`;}).join('')}<tr><td>Sin canal asignado</td><td>—</td><td>${none}</td><td></td><td></td><td></td></tr></tbody></table></div>
 <h3>Canal de cada venta</h3><div class="oc-table-scroll"><table class="lq-table"><thead><tr><th>Auto</th><th>Venta</th><th>Margen</th><th>Canal</th></tr></thead><tbody>${sold.map(c=>`<tr><td>${esc(c.label)}</td><td>${fmtDate(c.saleDate)}</td><td>${money(c.result)}</td><td><select data-rt-channel="${esc(c.id)}"><option value="">—</option>${CHANNELS.map(([k,l])=>`<option value="${k}"${ch[c.id]===k?' selected':''}>${esc(l)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`;
}
function viewTaxes(list){
 const lab={PAGADO:['ok','Pagado'],VENCIDO:['bad','Vencido sin pago'],PROXIMO:['warn','Próximo'],FUTURO:['soft','Pendiente']};
 return `<p>Obligaciones mensuales y anuales. Un mes queda «pagado» cuando hay un egreso con concepto Impuestos (F29) o Imposiciones (Previred), o con TGR / Previred en el texto, dentro del mes de vencimiento.</p>
 <div class="oc-table-scroll"><table class="lq-table rt-table"><thead><tr><th>Obligación</th><th>Vence</th><th>Estado</th><th>Pagado en caja</th><th>IVA estimado sobre margen</th></tr></thead><tbody>${list.map(t=>`<tr><td>${esc(t.name)}</td><td>${fmtDate(t.due)}</td><td>${badge(...lab[t.status])}</td><td>${t.paid?money(t.paid)+` <small>(${t.moves})</small>`:'—'}</td><td>${t.estimate?money(t.estimate):'—'}</td></tr>`).join('')}</tbody></table></div>
 <ul class="rt-notes"><li><b>F29</b>: IVA, PPM y retenciones de honorarios (15,25% en 2026). Plazo hasta el día 20 del mes siguiente si declaras por internet con factura electrónica; día 12 si no.</li><li><b>IVA sobre margen</b>: estimación del 19% incluido en el margen de autos propios vendidos (margen × 19/119). Es una referencia para provisionar: confirma la base con tu contador.</li><li><b>Previred</b>: cotizaciones del mes anterior, hasta el día 13 por internet.</li><li><b>F22</b>: renta anual en abril. Patentes municipales (enero y julio) dependen de la comuna.</li></ul>`;
}
function planDefaults(){
 const R=st().report,rows=monthly(st().movements,R.cars,T()),be=breakeven(rows,R.cars,T()),from=addDays(T(),-84),sold=(R.cars||[]).filter(c=>c.sold&&isDay(c.saleDate)&&c.saleDate>=from&&c.saleDate<=T()).length;
 return {carsPerWeek:Math.round(sold/12*10)/10,marginPerCar:Math.round(be.perCar||0),opexMonth:Math.round(be.opex||0)};
}
function viewFlow(){
 const R=st().report,saved=neg().plan||{},def=planDefaults(),plan={...def,...saved},opening=(R.accounts||[]).reduce((s,a)=>s+(a.balance||0),0);
 const owners=neg().owners||{},due=(R.cars||[]).filter(c=>c.modality==='CONSIGNADO'&&c.sold).map(c=>consignment(c,opOf(c.id),owners[c.id])).filter(k=>k.pendiente>0).reduce((s,k)=>s+k.pendiente,0);
 const weeks=cashPlan(opening,plan,R.forecasts||[],due,T()),low=weeks.reduce((m,w)=>w.close<m.close?w:m,weeks[0]);
 return `<p>Proyección semanal desde el saldo de hoy en las cuentas. Supuestos editables (por defecto: últimas 12 semanas de ventas, margen promedio y gastos de operación promedio). Suma las proyecciones registradas y paga primero lo pendiente a consignadores.</p>
 <form class="oc-caja-form rt-plan" data-rt-plan><label>Autos vendidos por semana<input name="carsPerWeek" type="number" step="0.1" min="0" value="${esc(plan.carsPerWeek)}"></label><label>Margen por auto<input name="marginPerCar" type="number" step="1000" value="${esc(plan.marginPerCar)}"></label><label>Gastos de operación por mes<input name="opexMonth" type="number" step="1000" min="0" value="${esc(plan.opexMonth)}"></label><button>Guardar supuestos</button> <button type="button" class="lq-link" data-rt-plandef>Volver a los calculados</button></form>
 <section class="oc-metrics oc-six rt-kpi"><article><p>Saldo hoy</p><strong>${money(opening)}</strong></article><article><p>Deuda con consignadores</p><strong>${money(due)}</strong><small>semana 1</small></article><article><p>Saldo mínimo</p><strong class="${low.close<0?'rt-neg':''}">${money(low.close)}</strong><small>semana del ${fmtDate(low.from)}</small></article><article><p>Saldo en 13 semanas</p><strong>${money(weeks[12].close)}</strong></article></section>
 <div class="oc-table-scroll"><table class="lq-table rt-table"><thead><tr><th>Semana</th><th>Saldo inicial</th><th>Margen ventas</th><th>Proyecciones +</th><th>Gastos</th><th>Proyecciones −</th><th>Consignadores</th><th>Saldo final</th></tr></thead><tbody>${weeks.map(w=>`<tr><td>${fmtDate(w.from)}</td><td>${money(w.open)}</td><td>${money(w.sales)}</td><td>${money(w.forecastIn)}</td><td>${money(w.opex)}</td><td>${money(w.forecastOut)}</td><td>${w.consignors?money(w.consignors):'—'}</td><td class="${w.close<0?'rt-neg':''}"><b>${money(w.close)}</b></td></tr>`).join('')}</tbody></table></div>`;
}
const personalConcept=()=>concepts().find(c=>/retiro de socio|gasto personal/i.test(c.name+' '+c.category))||null;
function viewPersonal(){
 const mv=(st().movements||[]).filter(okMove),pc=personalConcept(),acl=mv.filter(isAclarar).sort((a,b)=>b.fecha_operacion.localeCompare(a.fecha_operacion)),per=mv.filter(isPersonal),sel=s.sel.P||{};
 const byM={};per.forEach(m=>{const k=m.fecha_operacion.slice(0,7);byM[k]=(byM[k]||0)+(m.direccion==='SALIDA'?1:-1)*Number(m.monto);});
 return `<p>Gastos personales pagados con la cuenta de la empresa: se registran como <b>retiro de socio</b> y quedan fuera del resultado operacional. Los movimientos en «Por aclarar» se pasan aquí solo los que marques.</p>
 ${pc?`<p>Concepto: <b>${esc(pc.name)}</b></p>`:`<p><button data-rt-pcreate${s.busy?' disabled':''}>Crear concepto «Gasto personal / retiro de socio»</button></p>`}
 <section class="oc-metrics oc-six rt-kpi"><article><p>Retiros registrados</p><strong>${money(per.reduce((s,m)=>s+(m.direccion==='SALIDA'?1:-1)*Number(m.monto),0))}</strong><small>${per.length} movimientos</small></article><article><p>Por aclarar</p><strong>${money(acl.reduce((s,m)=>s+(m.direccion==='SALIDA'?1:-1)*Number(m.monto),0))}</strong><small>${acl.length} movimientos</small></article></section>
 ${Object.keys(byM).length?`<p>${Object.keys(byM).sort().reverse().map(k=>`<span class="oc-chip">${perLabel(k)} ${money(byM[k])}</span>`).join(' ')}</p>`:''}
 <h3>Por aclarar</h3>${acl.length?`<div class="oc-table-scroll"><table class="lq-table"><thead><tr><th></th><th>Fecha</th><th>Movimiento</th><th>Monto</th></tr></thead><tbody>${acl.map(m=>`<tr><td>${m.direccion==='SALIDA'?`<input type="checkbox" data-rt-ppick value="${esc(m.movimiento_id)}"${sel[m.movimiento_id]?' checked':''}>`:''}</td><td>${fmtDate(m.fecha_operacion)}</td><td>${esc(text(m))}</td><td>${m.direccion==='SALIDA'?'−':'+'}${money(Number(m.monto))}</td></tr>`).join('')}</tbody></table></div>
 ${pc?`<button data-rt-papply${s.busy?' disabled':''}>Pasar ${Object.values(sel).filter(Boolean).length} marcados a retiro de socio</button>`:''}`:'<p class="lq-empty">Nada en «Por aclarar».</p>'}`;
}
// Pasar de «Por aclarar» a otro concepto: primero se desasigna y luego se clasifica (la caja exige movimiento libre).
async function moveConcept(el,ids,concept){
 if(s.busy)return;s.busy=true;let ok=0;const fail=[],inv=(config.store.inventoryForCaja()||[]).map(v=>({...v,id:v.id}));
 for(let i=0;i<ids.length;i++){s.progress='Pasando '+(i+1)+' de '+ids.length+'…';draw(el);
  try{let m=config.store.mapped(String(ids[i]));if(m.classification){m=await config.caja.unassign(m);m=config.store.mapped(String(ids[i]));}
   await config.caja.saveMovement(root.OCCaja.classify(m,concept,null,inv));ok++;}catch(e){fail.push(e.message);}}
 try{root.OCCajaNueva&&root.OCCajaNueva.replaceMovements(config.store.movementsForCaja());}catch(e){}
 s.busy=false;s.progress='';s.sel={};s.message=ok+' movimientos pasados a «'+concept.name+'».'+(fail.length?' Fallaron '+fail.length+': '+fail.slice(0,2).join(' · '):'');draw(el);
}

// ---------- Eventos ----------
async function click(el,e){
 const b=e.target.closest('button,[data-rt-pick],[data-rt-all],[data-rt-ppick]');if(!b)return;const d=b.dataset;
 if(d.rtTab){s.tab=d.rtTab;s.message='';s.ruleOpen='';draw(el);return;}
 if(d.rtClear!==undefined){s.message='';draw(el);return;}
 if(d.rtOpen){s.open[d.rtOpen]=!s.open[d.rtOpen];draw(el);return;}
 if(d.rtClose||d.rtReopen){const id=d.rtClose||d.rtReopen,all={...(neg().closed||{})};if(d.rtClose){const c=st().report.cars.find(x=>x.id===id),r=carResult(c,opOf(id),null);all[id]={d:T(),r:Math.round(r.resultado)};}else delete all[id];
  try{await saveNeg('closed',all);s.message=d.rtClose?'Auto cerrado: queda como cuadrado contra la planilla.':'Auto reabierto.';}catch(err){s.message=err.message;}draw(el);return;}
 if(d.rtOwner){ownerDialog(el,d.rtOwner);return;}
 if(d.rtPrint){printConsign(d.rtPrint);return;}
 if(d.rtRule){s.ruleOpen=s.ruleOpen===d.rtRule?'':d.rtRule;draw(el);return;}
 if(d.rtRedit){ruleDialog(el,d.rtRedit);return;}
 if(d.rtRadd!==undefined){ruleDialog(el,'');return;}
 if(d.rtRsave!==undefined){try{await saveNeg('rules',rules());s.message='Reglas guardadas.';}catch(err){s.message=err.message;}draw(el);return;}
 if(d.rtRdel){if(!confirmInline(b))return;try{await saveNeg('rules',rules().filter(r=>r.id!==d.rtRdel));s.message='Regla quitada.';}catch(err){s.message=err.message;}draw(el);return;}
 if(d.rtApply){const r=rules().find(x=>x.id===d.rtApply),c=resolveConcept(concepts(),r.concept),sel=s.sel[r.id]||{},ids=ruleMatches(st().movements,r).filter(m=>sel[m.movimiento_id]!==false).map(m=>m.movimiento_id);if(!c||!ids.length)return;await assign(el,ids,c,'Asignando «'+c.name+'»');return;}
 if(d.rtCadd!==undefined){commDialog(el,'');return;}
 if(d.rtCedit){commDialog(el,d.rtCedit);return;}
 if(d.rtCdel){if(!confirmInline(b))return;try{await saveNeg('commissions',(neg().commissions||[]).filter(r=>r.id!==d.rtCdel));}catch(err){s.message=err.message;}draw(el);return;}
 if(d.rtPlandef!==undefined){try{await saveNeg('plan',null);s.message='Supuestos calculados desde la caja.';}catch(err){s.message=err.message;}draw(el);return;}
 if(d.rtPcreate!==undefined){s.busy=true;draw(el);try{const c={id:uid(),name:'Gasto personal / retiro de socio',category:'Retiro de socio',nature:'GASTO',cost:'NO_APLICA',vehicleOperation:'',recurring:false,version:1};const saved=await config.caja.saveConcept(c);root.OCCajaNueva&&root.OCCajaNueva.upsertConcept(saved&&saved.id?saved:c);s.message='Concepto creado.';}catch(err){s.message=err.message;}s.busy=false;draw(el);return;}
 if(d.rtPapply!==undefined){const ids=Object.entries(s.sel.P||{}).filter(x=>x[1]).map(x=>x[0]),c=personalConcept();if(c&&ids.length)await moveConcept(el,ids,c);return;}
}
function confirmInline(b){if(b.dataset.armed)return true;b.dataset.armed='1';b.textContent='¿Seguro? Toca de nuevo';setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.textContent='Quitar';}},4000);return false;}
async function change(el,e){
 const t=e.target,d=t.dataset;
 if(d.rtFilter!==undefined){s.filter=t.value;draw(el);const i=el.querySelector('[data-rt-filter]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}return;}
 if(d.rtPick){const m=s.sel[d.rtPick]||(s.sel[d.rtPick]={});m[t.value]=t.checked;draw(el);return;}
 if(d.rtAll){const r=rules().find(x=>x.id===d.rtAll),m=s.sel[d.rtAll]={};ruleMatches(st().movements,r).forEach(x=>m[x.movimiento_id]=t.checked);draw(el);return;}
 if(d.rtPpick!==undefined){const m=s.sel.P||(s.sel.P={});m[t.value]=t.checked;draw(el);return;}
 if(d.rtPeriod!==undefined){s.period=t.value;draw(el);return;}
 if(d.rtChannel){const all={...(neg().channels||{})};if(t.value)all[d.rtChannel]=t.value;else delete all[d.rtChannel];try{await saveNeg('channels',all);}catch(err){s.message=err.message;}draw(el);return;}
}
if(typeof document!=='undefined')document.addEventListener('submit',async e=>{const f=e.target.closest&&e.target.closest('[data-rt-plan]');if(!f||!s)return;e.preventDefault();const x=new FormData(f),el=document.getElementById('oc-rent');
 try{await saveNeg('plan',{carsPerWeek:Number(x.get('carsPerWeek')),marginPerCar:Number(x.get('marginPerCar')),opexMonth:Number(x.get('opexMonth'))});s.message='Supuestos guardados.';}catch(err){s.message=err.message;}if(el)draw(el);});

const api={carCash,carResult,monthly,breakeven,stock,recordPrices,consignment,ruleMatches,resolveConcept,progress,commissions,channelSpend,taxCalendar,cashPlan,DEFAULT_RULES,CHANNELS};
if(typeof module!=='undefined')module.exports=api;
root.OCRentabilidad={...api,setup,reset,markup,mount,summaryCard};
})(typeof globalThis==='undefined'?this:globalThis);


// ===== ../../informes-core.js =====
// Oportunicars · Informes gerenciales 2.0: informe SEMANAL (control + rotación) e informe MENSUAL (cierre).
// Un solo archivo para la web (vista previa en Correos) y el servidor (envío): calcula con los mismos motores del
// Resumen gerencial (OCSystemCore.reports + OCRentabilidad) y arma el HTML de correo (tablas en línea, sin scripts).
// compute*() devuelve datos planos (JSON); render*() los convierte en HTML. Así la vista previa y el envío coinciden.
(function(root){
'use strict';
const CASH_START='2026-10-15';
const DAY=86400000;
const MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const MESC=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const isDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const addDays=(d,k)=>new Date(Date.parse(d+'T12:00:00Z')+k*DAY).toISOString().slice(0,10);
const addMonths=(p,k)=>{let y=Number(p.slice(0,4)),m=Number(p.slice(5,7))+k;while(m>12){m-=12;y++;}while(m<1){m+=12;y--;}return y+'-'+String(m).padStart(2,'0');};
const lastDay=p=>new Date(Date.UTC(Number(p.slice(0,4)),Number(p.slice(5,7)),0)).toISOString().slice(0,10);
const dayDiff=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/DAY);
const num=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v))?Number(v):null;
const fin=n=>typeof n==='number'&&Number.isFinite(n);
const between=(d,a,b)=>isDay(d)&&d>=a&&d<=b;
const okMove=m=>m.estado_registro!=='ANULADO'&&(!m.ambiente||m.ambiente==='PRODUCCION')&&!/^(rejected|cancelled|refunded|charged_back)$/i.test(String(m.estado_fuente||''))&&num(m.monto)!==null&&Number(m.monto)>0&&isDay(m.fecha_operacion)&&['ENTRADA','SALIDA'].includes(m.direccion);
const sum=(l,f)=>l.reduce((s,x)=>s+(f?f(x):x),0);

// ---------- Configuración (editable desde Correos) ----------
const SEMANAL_SECCIONES=[['cuentas','Cuadratura de cuentas'],['asignar','Movimientos sin asignar'],['rotacion','Autos que no rotan'],['fichas','Autos sin ficha'],['semana','La semana en números'],['ventas','Ventas de la semana'],['caja','Caja por cuenta']];
const MENSUAL_SECCIONES=[['cierre','Estado del cierre'],['kpis','Indicadores vs mes anterior'],['analisis','Análisis del mes'],['resultado','Resultado operativo'],['tendencia','Resultado operativo 12 meses'],['ventas','Ventas del mes'],['gastos','Gastos por concepto'],['flujo','Flujo de caja del mes'],['stock','Stock al cierre'],['capital','Capital de los socios'],['historia','Últimos 12 meses'],['compromisos','Compromisos tributarios']];
function defaults(){
 const secs=l=>l.reduce((o,s)=>{o[s[0]]=true;return o;},{});
 return {
  semanal:{enabled:false,weekday:1,hour:8,recipients:[],subject:'Oportunicars · Informe semanal',note:'',sections:secs(SEMANAL_SECCIONES),order:SEMANAL_SECCIONES.map(s=>s[0])},
  mensual:{enabled:false,day:1,hour:9,recipients:[],subject:'Oportunicars · Cierre mensual',note:'',sections:secs(MENSUAL_SECCIONES),order:MENSUAL_SECCIONES.map(s=>s[0])},
  umbrales:{diasAmarillo:45,diasNaranjo:60,diasRojo:90,toleranciaDescuadre:1000,sinAsignarIncompleto:5,tasaCapital:12,maxFilas:10},
  channel:'GMAIL',version:0
 };
}

// ---------- Cálculo ----------
function engines(){
 const C=root.OCMailSystemCore||root.OCSystemCore,RT=root.OCRentabilidad;
 if(!C||!RT)throw Error('Faltan los motores de reportes (system-core y rentabilidad).');
 return {C,RT};
}
const capitalCost=(c,rate,days)=>c.modality==='PROPIO'&&fin(c.purchase)&&fin(days)?Math.round(c.purchase*rate/100*days/365):0;
function level(d,u){return !fin(d)?'':d>=u.diasRojo?'ROJO':d>=u.diasNaranjo?'NARANJO':d>=u.diasAmarillo?'AMARILLO':'';}
// Saldo real por cuenta: cartola (último saldo informado por el banco) o referencia externa (API de Mercado Pago, arqueo).
function cuentas(D,R,refs,to,u){
 const {C}=engines(),names={};D.accounts.forEach(a=>names[a.cuenta_id]=a.nombre);
 return (R.reconciliation||[]).map(x=>{
  const own=D.movements.filter(m=>C.active(m)&&m.cuenta_id===x.id);
  const stmt=own.filter(m=>num(m.saldo_cartola)!==null&&isDay(m.fecha_operacion)&&m.fecha_operacion<=to).sort((a,b)=>a.fecha_operacion.localeCompare(b.fecha_operacion));
  const ext=refs&&refs[x.id];
  let ref=null,diff=null;
  if(ext&&fin(Number(ext.saldo))){
   // Saldo real externo (API de Mercado Pago): se compara con el saldo del sistema a esa misma fecha.
   const at=String(ext.at||'').slice(0,10),sys=isDay(at)&&at<=to?(C.reports(D,at).accounts||[]).find(a=>a.id===x.id):null;
   ref={source:ext.source||'Referencia',value:Number(ext.saldo),at,system:sys&&fin(sys.balance)?sys.balance:null};
   diff=ref.system!==null?ref.value-ref.system:null;
  }else if(stmt.length&&fin(x.diff)&&fin(x.computed)){ref={source:'Cartola',value:x.computed+x.diff,at:stmt[stmt.length-1].fecha_operacion};diff=x.diff;}
  const pend=x.unconfirmed||{count:0,sum:0};
  const explained=diff!==null&&Math.abs(diff-pend.sum)<=u.toleranciaDescuadre;
  const stale=ref&&isDay(ref.at)?dayDiff(ref.at,to):null;
  const status=x.computed===null?'SIN_SALDO':!ref?'SIN_VERIFICAR':stale!==null&&stale>3?'DESACTUALIZADA':diff===null?'SIN_VERIFICAR':Math.abs(diff)<=u.toleranciaDescuadre?'CUADRA':explained?'POR_COMPLETAR':'DESCUADRE';
  return {id:x.id,name:names[x.id]||x.name,balance:x.computed,ref,diff,stale,pending:{n:pend.count,sum:pend.sum},status,firstBreak:x.firstBreak||null,candidates:(x.candidates||[]).length};
 });
}
function sinAsignar(D,from,to,u){
 const {C}=engines(),names={};D.accounts.forEach(a=>names[a.cuenta_id]=a.nombre);
 const act=D.movements.filter(okMove).filter(m=>m.fecha_operacion<=to);
 const nueva=act.filter(m=>m.fecha_operacion>CASH_START);
 const un=nueva.filter(m=>!m.concepto_id),car=nueva.filter(m=>m.concepto_id&&m.estado_clasificacion==='POR_ASIGNAR_AUTO');
 const row=m=>({date:m.fecha_operacion,account:names[m.cuenta_id]||m.cuenta_id,text:String(m.descripcion||m.referencia||'Movimiento').slice(0,60),amount:Number(m.monto),dir:m.direccion,age:dayDiff(m.fecha_operacion,to)});
 const hist=act.filter(m=>m.fecha_operacion<=CASH_START),histUn=hist.filter(m=>!m.concepto_id);
 const byAge=l=>l.slice().sort((a,b)=>a.fecha_operacion.localeCompare(b.fecha_operacion));
 return {
  nuevos:{n:un.length,in:sum(un.filter(m=>m.direccion==='ENTRADA'),m=>Number(m.monto)),out:sum(un.filter(m=>m.direccion==='SALIDA'),m=>Number(m.monto)),week:un.filter(m=>between(m.fecha_operacion,from,to)).length,oldest:un.length?byAge(un)[0].fecha_operacion:null,list:byAge(un).slice(0,u.maxFilas).map(row)},
  autos:{n:car.length,sum:sum(car,m=>Number(m.monto)),list:byAge(car).slice(0,u.maxFilas).map(row)},
  historica:{n:hist.length,un:histUn.length,pct:hist.length?Math.round((1-histUn.length/hist.length)*1000)/10:100,amount:sum(histUn,m=>Number(m.monto))}
 };
}
function rotacion(R,to,u){
 const {RT}=engines(),rate=u.tasaCapital||0;
 const st=RT.stock(R.cars,null,to),byId={};R.cars.forEach(c=>byId[c.id]=c);
 const items=st.map(s=>{const c=byId[s.id]||{},cap=capitalCost(c,rate,s.days),cost=s.own&&fin(c.purchase)?(c.purchase||0)+(c.preparation||0)+(c.parking||0)+cap:null;
  const expected=cost!==null&&s.listPrice?s.listPrice-cost:null;
  return {label:s.label,modality:s.modality,status:s.status,days:s.days,level:level(s.days,u),list:s.listPrice||null,own:s.own,invested:s.own?s.capital:0,capitalCost:cap,cost,expected,suggested:s.suggested,entry:c.entryDate||''};});
 const ranked=items.filter(i=>i.level).sort((a,b)=>(b.own-a.own)||(b.days||0)-(a.days||0));
 const sinFicha=items.filter(i=>i.modality==='POR_DEFINIR'||!fin(i.days)).map(i=>({label:i.label,list:i.list,status:i.status,falta:[i.modality==='POR_DEFINIR'?'modalidad':'',!fin(i.days)?'fecha de ingreso':''].filter(Boolean).join(' y ')}));
 const known=items.filter(i=>fin(i.days)),own=items.filter(i=>i.own);
 return {n:items.length,own:own.length,consigned:items.filter(i=>i.modality==='CONSIGNADO').length,porDefinir:items.filter(i=>i.modality==='POR_DEFINIR').length,
  invested:sum(own,i=>i.invested),capitalCost:sum(own,i=>i.capitalCost),avgDays:known.length?Math.round(sum(known,i=>i.days)/known.length):null,
  buckets:[['0–44',0,u.diasAmarillo-1],[u.diasAmarillo+'–'+(u.diasNaranjo-1),u.diasAmarillo,u.diasNaranjo-1],[u.diasNaranjo+'–'+(u.diasRojo-1),u.diasNaranjo,u.diasRojo-1],['+'+u.diasRojo,u.diasRojo,1e9]].map(([l,a,b])=>({label:l+' días',n:known.filter(i=>i.days>=a&&i.days<=b).length,own:known.filter(i=>i.own&&i.days>=a&&i.days<=b).length})),
  bajoCosto:items.filter(i=>i.expected!==null&&i.expected<0).length,
  ranked:ranked.slice(0,u.maxFilas+4),rankedN:ranked.length,sinFicha};
}
function ventas(R,from,to){
 return R.cars.filter(c=>c.sold&&between(c.saleDate,from,to)).sort((a,b)=>a.saleDate.localeCompare(b.saleDate)).map(c=>({label:c.label,modality:c.modality,date:c.saleDate,days:c.days,sale:c.sale,result:c.result,margin:c.result!==null&&c.sale>0?c.result/c.sale*100:null}));
}
function bruto(D,from,to){
 const l=D.movements.filter(okMove).filter(m=>between(m.fecha_operacion,from,to)&&m.naturaleza!=='TRANSFERENCIA');
 const cl=l.filter(m=>m.concepto_id);
 return {in:sum(l.filter(m=>m.direccion==='ENTRADA'),m=>Number(m.monto)),out:sum(l.filter(m=>m.direccion==='SALIDA'),m=>Number(m.monto)),n:l.length,classified:l.length?Math.round(cl.length/l.length*100):100,
  aportes:sum(l.filter(m=>m.naturaleza==='APORTE_CAPITAL'&&m.direccion==='ENTRADA'),m=>Number(m.monto))};
}
// Informe semanal: los 7 días que terminan el día anterior al envío.
function computeSemanal(D,sendDay,cfg,refs){
 const {C,RT}=engines(),u=Object.assign(defaults().umbrales,cfg&&cfg.umbrales||{});
 const to=addDays(sendDay,-1),from=addDays(to,-6),pto=addDays(from,-1),pfrom=addDays(pto,-6);
 const R=C.reports(D,to),P=C.reports(D,pto);
 const acc=cuentas(D,R,refs,to,u),prevBal={};(P.accounts||[]).forEach(a=>prevBal[a.id]=a.balance);acc.forEach(a=>a.prev=fin(prevBal[a.id])?prevBal[a.id]:null);
 const rows=RT.monthly(D.movements,R.cars,to),cur=to.slice(0,7),be=RT.breakeven(rows,R.cars,to),mrow=rows.find(r=>r.month===cur)||{sold:0,margin:0,opex:0,result:0};
 const dim=Number(lastDay(cur).slice(8,10)),dayN=Number(to.slice(8,10));
 const vs=ventas(R,from,to),vp=ventas(P,pfrom,pto);
 const rot=rotacion(R,to,u);
 const entered=R.cars.filter(c=>between(c.entryDate,from,to)).length;
 const alerts=[];
 acc.filter(a=>a.status==='DESACTUALIZADA').forEach(a=>alerts.push({tone:'bad',amount:Math.abs(a.balance||0),text:a.name+' sin actualizar hace '+a.stale+' días',detail:'Último saldo real del '+dm(a.ref.at)+' ('+money(a.ref.value)+'). Lo que pasó después no está en el sistema: el saldo de '+money(a.balance)+' no está verificado.'}));
 acc.filter(a=>a.status==='DESCUADRE'||a.status==='POR_COMPLETAR').forEach(a=>alerts.push({tone:a.status==='DESCUADRE'?'bad':'warn',amount:Math.abs(a.diff),text:a.name+(a.status==='DESCUADRE'?' descuadrada':' con movimientos por completar'),detail:'Diferencia '+money(a.diff)+' vs '+a.ref.source.toLowerCase()+(a.pending.n?' · '+a.pending.n+' por completar':'')}));
 const sa=sinAsignar(D,from,to,u);
 if(sa.nuevos.n)alerts.push({tone:'warn',amount:sa.nuevos.in+sa.nuevos.out,text:sa.nuevos.n+' movimientos sin concepto',detail:'El más antiguo del '+dm(sa.nuevos.oldest)+' · entradas '+short(sa.nuevos.in)+' · salidas '+short(sa.nuevos.out)});
 if(sa.autos.n)alerts.push({tone:'warn',amount:sa.autos.sum,text:sa.autos.n+' costos sin patente',detail:short(sa.autos.sum)+' que todavía no suman al margen de ningún auto'});
 const ownOld=rot.ranked.filter(i=>i.own&&i.level==='ROJO');
 if(ownOld.length)alerts.push({tone:'bad',amount:sum(ownOld,i=>i.invested),text:ownOld.length+(ownOld.length===1?' auto propio':' autos propios')+' con +'+u.diasRojo+' días',detail:short(sum(ownOld,i=>i.invested))+' parados · costo de capital '+short(sum(ownOld,i=>i.capitalCost))});
 if(rot.bajoCosto)alerts.push({tone:'bad',amount:sum(rot.ranked.filter(i=>i.expected<0),i=>-i.expected),text:rot.bajoCosto+(rot.bajoCosto===1?' auto publicado':' autos publicados')+' bajo su costo',detail:'Precio publicado menor que compra + gastos + capital'});
 if(rot.sinFicha.length)alerts.push({tone:'warn',amount:0,text:rot.sinFicha.length+' autos sin ficha completa',detail:'Sin modalidad o fecha de ingreso: su rotación no se puede medir'});
 const nb=vs.filter(v=>v.result===null).length;if(nb)alerts.push({tone:'warn',amount:0,text:nb+(nb===1?' venta':' ventas')+' de la semana sin compra registrada',detail:'Su margen no se conoce hasta asignar la compra o el pago al dueño'});
 alerts.sort((a,b)=>(a.tone==='bad'?0:1)-(b.tone==='bad'?0:1)||b.amount-a.amount);
 return {kind:'SEMANAL',sendDay,from,to,label:'Semana del '+dm(from)+' al '+dm(to),u,alerts,cuentas:acc,asignar:sa,rotacion:rot,ventas:vs,
  semana:{sold:vs.length,soldPrev:vp.length,margin:sum(vs.filter(v=>v.result!==null),v=>v.result),marginPrev:sum(vp.filter(v=>v.result!==null),v=>v.result),noBuy:nb,entered,bruto:bruto(D,from,to),brutoPrev:bruto(D,pfrom,pto)},
  mes:{month:cur,label:MES[Number(cur.slice(5,7))-1],sold:mrow.sold,margin:mrow.margin,opex:mrow.opex,result:mrow.result,be:be.cars,perCar:be.perCar,pace:be.cars?be.cars*dayN/dim:null,missing:be.missing},
  cash:sum(acc.filter(a=>fin(a.balance)),a=>a.balance),cashPrev:sum(acc.filter(a=>fin(a.prev)),a=>a.prev)};
}
// Informe mensual: cierre del mes (p = 'AAAA-MM').
function computeMensual(D,month,sendDay,cfg,refs){
 const {C,RT}=engines(),u=Object.assign(defaults().umbrales,cfg&&cfg.umbrales||{});
 const from=month+'-01',to=lastDay(month),pm=addMonths(month,-1),R=C.reports(D,to),P=C.reports(D,lastDay(pm));
 const rows=RT.monthly(D.movements,R.cars,to),M=p=>rows.find(r=>r.month===p)||{month:p,sold:0,margin:0,sales:0,marginMissing:0,otherIn:0,fixed:0,variable:0,opex:0,result:0,personal:0,inversion:0,aclarar:0,unassigned:0,unassignedN:0,expenses:{}};
 const row=M(month),prev=M(pm),last3=[1,2,3].map(k=>M(addMonths(month,-k)));
 const avg=f=>sum(last3,f)/3;
 const prog=RT.progress(D.movements,to),G=p=>prog.find(x=>x.month===p)||{n:0,un:0,pct:0,unAmount:0};
 const be=RT.breakeven(rows,R.cars,to);
 const acc=cuentas(D,R,refs,to,u),prevBal={};(P.accounts||[]).forEach(a=>prevBal[a.id]=a.balance);acc.forEach(a=>a.prev=fin(prevBal[a.id])?prevBal[a.id]:null);
 const vs=ventas(R,from,to);
 const concepts={};Object.keys(row.expenses||{}).forEach(k=>concepts[k]=true);last3.forEach(r=>Object.keys(r.expenses||{}).forEach(k=>concepts[k]=true));
 const gastos=Object.keys(concepts).map(k=>({name:k,amount:(row.expenses||{})[k]||0,prev:(prev.expenses||{})[k]||0,avg:avg(r=>(r.expenses||{})[k]||0)})).filter(g=>g.amount||g.avg).sort((a,b)=>b.amount-a.amount);
 const rot=rotacion(R,to,u);
 const soldDays=vs.filter(v=>fin(v.days));
 const g=G(month),complete=g.pct<u.sinAsignarIncompleto;
 const cashEnd=sum(acc.filter(a=>fin(a.balance)),a=>a.balance),cashStart=sum(acc.filter(a=>fin(a.prev)),a=>a.prev);
 const aport=(R.capital&&R.capital.total)||0,recov=cashEnd+rot.invested+(R.receivable||0)+(R.loanAsset||0)-(R.debt||0);
 const hist=[];for(let k=11;k>=0;k--){const p=addMonths(month,-k),r=M(p),q=G(p);hist.push({month:p,sold:r.sold,margin:r.margin,opex:r.opex,result:r.result,marginMissing:r.marginMissing,unPct:q.n?Math.round(q.pct):null,complete:q.n?q.pct<u.sinAsignarIncompleto:true});}
 const tax=RT.taxCalendar(D.movements,R.cars,sendDay).filter(t=>t.due>=sendDay&&dayDiff(sendDay,t.due)<=45).slice(0,4);
 // Flujo bruto del banco por mes (12 meses) y ventas del mes anterior, para comparar.
 const flujos=[];for(let k=11;k>=0;k--){const p=addMonths(month,-k),b=bruto(D,p+'-01',lastDay(p));flujos.push({month:p,in:b.in,out:b.out,net:b.in-b.out,aportes:b.aportes,classified:b.classified});}
 const vprev=ventas(R,pm+'-01',lastDay(pm));
 const kSales=l=>{const k=l.filter(v=>v.result!==null);const sales=sum(l,v=>v.sale||0);return {n:l.length,sales,ticket:l.length?sales/l.length:null,margin:sum(k,v=>v.result),marginPct:sum(k,v=>v.sale||0)>0?sum(k,v=>v.result)/sum(k,v=>v.sale||0)*100:null,perCar:k.length?sum(k,v=>v.result)/k.length:null,days:(()=>{const d=l.filter(v=>fin(v.days));return d.length?Math.round(sum(d,v=>v.days)/d.length):null;})()};};
 const PREV_ROW=M(pm);
 return {kind:'MENSUAL',sendDay,month,from,to,label:MES[Number(month.slice(5,7))-1]+' '+month.slice(0,4),u,
  cierre:{movs:g.n,un:g.un,unAmount:g.unAmount,pct:g.n?Math.round((1-g.un/g.n)*1000)/10:100,complete,noBuy:row.marginMissing,cuentas:acc},
  resultado:{sold:row.sold,margin:row.margin,sales:row.sales,otherIn:row.otherIn,fixed:row.fixed,variable:row.variable,opex:row.opex,result:row.result,personal:row.personal,inversion:row.inversion,aclarar:row.aclarar,unassigned:row.unassigned,
   prev:{sold:prev.sold,margin:prev.margin,opex:prev.opex,result:prev.result},avg3:{sold:avg(r=>r.sold),margin:avg(r=>r.margin),opex:avg(r=>r.opex),result:avg(r=>r.result)},be:be.cars,perCar:be.perCar},
  ventas:vs,gastos,flujo:Object.assign(bruto(D,from,to),{cashStart,cashEnd}),
  stock:Object.assign(rot,{entered:R.cars.filter(c=>between(c.entryDate,from,to)).length,exited:vs.length,soldAvgDays:soldDays.length?Math.round(sum(soldDays,v=>v.days)/soldDays.length):null}),
  capital:{aportado:aport,recuperable:recov,pct:aport?Math.round(recov/aport*100):null,bySocio:(R.capital&&R.capital.bySocio)||{}},
  historia:hist,compromisos:tax,flujos,
  prevRow:{sold:PREV_ROW.sold,margin:PREV_ROW.margin,otherIn:PREV_ROW.otherIn,fixed:PREV_ROW.fixed,variable:PREV_ROW.variable,opex:PREV_ROW.opex,result:PREV_ROW.result,expenses:PREV_ROW.expenses||{}},
  kv:{cur:kSales(vs),prev:kSales(vprev)},prevLabel:MES[Number(pm.slice(5,7))-1]};
}

// ---------- HTML ----------
const C={bg:'#f6efe3',card:'#fffdf8',soft:'#fffaf1',line:'#e3d6bf',rule:'#f0e7d8',ink:'#3b2f21',muted:'#786a58',camel:'#8c6d3f',camelSoft:'#eee1ca',dark:'#53432f',
 ok:'#1c7a47',okBg:'#ccebd8',warn:'#8a5d00',warnBg:'#f7e6bf',bad:'#a23e38',badBg:'#f6d2cf',track:'#f3eee5',teal:'#00897b',orange:'#c9671a',grey:'#b9ad9a'};
const SANS="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif",MONO="'IBM Plex Mono',ui-monospace,'SF Mono',Menlo,Consolas,monospace",HAND="'Caveat','Segoe Print','Bradley Hand',cursive";
const T='role="presentation" cellpadding="0" cellspacing="0" border="0"';
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function money(v){if(!fin(v))return '—';return (v<0?'−':'')+'$'+String(Math.round(Math.abs(v))).replace(/\B(?=(\d{3})+(?!\d))/g,'.');}
function short(v){if(!fin(v))return '—';const a=Math.abs(v),s=v<0?'−':'';if(a>=1e6)return s+'$'+(Math.round(a/1e5)/10).toString().replace('.',',')+'M';if(a>=1e3)return s+'$'+Math.round(a/1e3)+'k';return s+'$'+Math.round(a);}
const pct=v=>fin(v)?(Math.round(v*10)/10).toString().replace('.',',')+'%':'—';
const dm=d=>isDay(d)?Number(d.slice(8,10))+' '+MESC[Number(d.slice(5,7))-1]:'—';
const ml=p=>MESC[Number(p.slice(5,7))-1]+' '+p.slice(2,4);
const pl=(n,a,b)=>n===1?a:b;
const lab=l=>esc(String(l||'').replace(/ · POR COMPLETAR/gi,'')||'Sin identificar');
// Gastos recurrentes que no aparecen en el mes (promedio de los 3 anteriores ≥ $100.000 y este mes < 30% de eso).
const faltantes=R=>(R.gastos||[]).filter(g=>g.avg>=100000&&g.amount<g.avg*0.3).map(g=>({name:g.name,avg:g.avg,amount:g.amount,gap:g.avg-g.amount})).sort((a,b)=>b.gap-a.gap);
const small=(t,c)=>'<div style="font:400 12px/1.45 '+SANS+';color:'+(c||C.muted)+';margin-top:3px">'+t+'</div>';
const dot=c=>'<span style="display:inline-block;width:9px;height:9px;border-radius:5px;background:'+c+';margin-right:6px"></span>';
const chip=(text,tone)=>{const s={ok:[C.ok,C.okBg],warn:[C.warn,C.warnBg],bad:[C.bad,C.badBg],mute:[C.muted,C.track]}[tone]||[C.muted,C.track];return '<span style="display:inline-block;padding:2px 9px;border-radius:11px;background:'+s[1]+';color:'+s[0]+';font:700 11px/1.5 '+SANS+';white-space:nowrap">'+text+'</span>';};
function card(inner,title,kicker,opts){
 opts=opts||{};
 return '<tr><td style="padding:0 0 14px"><table '+T+' width="100%" style="background:'+(opts.bg||C.card)+';border:1px solid '+(opts.border||C.line)+';border-radius:14px"><tr><td class="oc-in" style="padding:20px 22px">'+
  (kicker?'<div style="font:600 10px/1 '+SANS+';letter-spacing:1.6px;color:'+(opts.kc||C.camel)+';text-transform:uppercase;margin:0 0 8px">'+esc(kicker)+'</div>':'')+
  (title?'<div style="font:700 18px/1.3 '+SANS+';letter-spacing:-.3px;color:'+(opts.tc||C.ink)+';margin:0 0 12px">'+title+'</div>':'')+inner+'</td></tr></table></td></tr>';
}
function kpi(label,value,sub,tone){return '<td width="50%" valign="top" style="padding:5px"><table '+T+' width="100%" style="background:'+C.soft+';border:1px solid '+C.line+';border-radius:12px"><tr><td style="padding:12px 14px"><div style="font:600 10px/1.3 '+SANS+';letter-spacing:1.1px;color:'+C.muted+';text-transform:uppercase">'+label+'</div><div style="font:500 22px/1.25 '+MONO+';color:'+(tone==='bad'?C.bad:tone==='ok'?C.ok:C.ink)+';margin-top:5px;letter-spacing:-.5px">'+value+'</div>'+(sub?'<div style="font:400 12px/1.4 '+SANS+';color:'+C.muted+';margin-top:3px">'+sub+'</div>':'')+'</td></tr></table></td>';}
function delta(cur,prev,o){o=o||{};if(!fin(cur)||!fin(prev))return '';const d=cur-prev;if(Math.abs(d)<0.5)return '<span style="color:'+C.muted+'">= igual</span>';const good=o.lower?d<0:d>0;return '<span style="color:'+(good?C.ok:C.bad)+';font-weight:600">'+(d>0?'▲ ':'▼ ')+(o.count?Math.abs(Math.round(d)):short(Math.abs(d)))+'</span> <span style="color:'+C.muted+'">'+(o.vs||'vs semana anterior')+'</span>';}
function bar(value,max,color,h){const p=Math.max(0,Math.min(100,max>0?value/max*100:0)),w=Math.round(p);h=h||12;return '<table '+T+' width="100%" style="background:'+C.track+';border-radius:6px"><tr>'+(w>0?'<td width="'+w+'%" style="background:'+color+';height:'+h+'px;border-radius:6px;font-size:1px;line-height:'+h+'px">&nbsp;</td>':'')+(w<100?'<td style="height:'+h+'px;font-size:1px;line-height:'+h+'px">&nbsp;</td>':'')+'</tr></table>';}
const th=(t,al,h)=>'<td'+(h?' class="oc-hide"':'')+' style="padding:0 6px 6px;font:600 10px/1.2 '+SANS+';letter-spacing:.8px;text-transform:uppercase;color:'+C.muted+';border-bottom:1px solid '+C.line+(al?';text-align:'+al:'')+'">'+t+'</td>';
const td=(t,o)=>{o=o||{};return '<td'+(o.hide?' class="oc-hide"':'')+(o.al?' align="'+o.al+'"':'')+' valign="top" style="padding:8px 6px;border-bottom:1px solid '+C.rule+';font:'+(o.mono?'500 12px/1.35 '+MONO:'400 13px/1.35 '+SANS)+';color:'+(o.c||C.ink)+(o.nw?';white-space:nowrap':';word-break:break-word')+'">'+t+'</td>';};
const table=(head,rows)=>'<table '+T+' width="100%"><tr>'+head.join('')+'</tr>'+rows.join('')+'</table>';
const tone=s=>({DESACTUALIZADA:['Sin actualizar','bad'],CUADRA:['Cuadra','ok'],POR_COMPLETAR:['Por completar','warn'],DESCUADRE:['Descuadre','bad'],SIN_VERIFICAR:['Sin verificar','mute'],SIN_SALDO:['Sin saldo inicial','mute']}[s]||[s,'mute']);
const lvl={ROJO:['+90 días','bad'],NARANJO:['60–89','warn'],AMARILLO:['45–59','warn']};

function shell(title,pre,head,body,foot,o){
 o=o||{};
 return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>'+esc(title)+'</title>'+
  '<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">'+
  '<style>@media (max-width:620px){.oc-w{width:100%!important}.oc-p{padding-left:6px!important;padding-right:6px!important}.oc-in{padding:16px 12px!important}.oc-hide{display:none!important}}</style></head>'+
  '<body style="margin:0;padding:0;background:'+C.bg+';color:'+C.ink+'"><div style="display:none;max-height:0;overflow:hidden;opacity:0">'+esc(pre)+'</div>'+
  '<table '+T+' width="100%" style="background:'+C.bg+'"><tr><td align="center" class="oc-p" style="padding:26px 14px">'+
  '<table '+T+' width="660" class="oc-w" style="width:660px;max-width:660px">'+
  '<tr><td style="padding:0 4px 16px"><table '+T+' width="100%"><tr><td valign="bottom"><div style="font:700 29px/1 '+SANS+';letter-spacing:-1.5px;color:'+C.ink+'">oportuni<span style="color:'+C.camel+'">cars</span></div><div style="font:600 9px/1 '+SANS+';letter-spacing:2px;color:'+C.muted+';margin-top:7px">'+esc(o.kicker||'')+'</div></td>'+
  '<td align="right" valign="bottom"><div style="display:inline-block;border:1.5px solid '+C.ink+';border-radius:6px;padding:5px 12px;font:600 19px/1.1 '+HAND+';color:'+C.ink+';text-align:left">'+head+'</div></td></tr></table></td></tr>'+
  body+foot+'</table></td></tr></table></body></html>';
}
function footer(R,kind){
 return '<tr><td align="center" style="padding:6px 0"><a href="https://admin.oportunicars.cl" style="display:inline-block;background:'+C.ink+';color:#fff9ed;text-decoration:none;font:600 14px/1 '+SANS+';padding:13px 22px;border-radius:10px">Abrir el panel →</a></td></tr>'+
  '<tr><td align="center" style="padding:16px 10px 0;font:400 11px/1.6 '+SANS+';color:'+C.muted+'">Oportunicars · <span style="font:600 15px/1 '+HAND+';color:'+C.camel+'">Autos que mueven tus sueños</span><br>Informe '+kind+' automático con datos al '+esc(dm(R.to))+'. Secciones, umbrales y destinatarios se editan en el panel › Correos.</td></tr>';
}
function hero(text,sub,note){return '<tr><td style="padding:0 0 14px"><table '+T+' width="100%" style="background:'+C.dark+';border-radius:14px"><tr><td class="oc-in" style="padding:20px 22px"><div style="font:600 10px/1 '+SANS+';letter-spacing:1.6px;color:#e1cfae;margin-bottom:9px">'+esc(sub)+'</div><div style="font:400 16px/1.55 '+SANS+';color:#fff9ed">'+text+'</div>'+(note?'<div style="margin-top:12px;padding-top:10px;border-top:1px solid #7a664c;font:600 20px/1.3 '+HAND+';color:#f3dfb8">'+esc(note).replace(/\n/g,'<br>')+'</div>':'')+'</td></tr></table></td></tr>';}

// --- Semanal ---
function wAlertas(R){
 if(!R.alerts.length)return card('<p style="font:400 14px/1.5 '+SANS+';margin:0">'+chip('Todo en orden','ok')+' Cuentas cuadradas, sin movimientos por asignar y sin autos estancados.</p>','Esta semana no hay nada pendiente','PARA RESOLVER');
 const max=Math.min(5,R.alerts.length);
 return card('<table '+T+' width="100%">'+R.alerts.slice(0,max).map((a,i)=>'<tr><td valign="top" width="30" style="padding:9px 0;border-bottom:1px solid '+C.rule+'"><div style="width:22px;height:22px;border-radius:11px;background:'+(a.tone==='bad'?C.bad:C.warn)+';color:#fff;font:700 12px/22px '+SANS+';text-align:center">'+(i+1)+'</div></td><td style="padding:9px 0 9px 6px;border-bottom:1px solid '+C.rule+'"><div style="font:700 14px/1.35 '+SANS+';color:'+C.ink+'">'+esc(a.text)+'</div>'+small(esc(a.detail))+'</td><td align="right" valign="top" style="padding:9px 0;border-bottom:1px solid '+C.rule+';font:600 13px/1.35 '+MONO+';color:'+(a.tone==='bad'?C.bad:C.warn)+';white-space:nowrap">'+(a.amount?short(a.amount):'')+'</td></tr>').join('')+'</table>'+(R.alerts.length>max?small('Y '+(R.alerts.length-max)+' más en el panel.'):''),
  'Esta semana hay que resolver','PARA RESOLVER',{border:'#d9b9a0'});
}
const esCaja=a=>/caja|efectivo/i.test(String(a.name||''))&&!/bice|banco|scotia|mercado/i.test(String(a.name||''));
function wCuentas(R){
 const rows=R.cuentas.map(a=>{const t=tone(a.status);return '<tr>'+td('<b>'+esc(a.name)+'</b>'+small(a.ref?esc(a.ref.source)+' al '+dm(a.ref.at)+(a.status==='DESACTUALIZADA'?' · hace '+a.stale+' días':''):'Sin saldo real para comparar',a.status==='DESACTUALIZADA'?C.bad:null))+td(money(a.balance),{al:'right',mono:1,nw:1})+td(a.ref?money(a.ref.value):'—',{al:'right',mono:1,nw:1,c:a.ref?C.ink:C.muted,hide:1})+td((fin(a.diff)?money(a.diff):'—')+(a.ref&&a.ref.system!==undefined&&a.ref.system!==null?small('al '+dm(a.ref.at)):''),{al:'right',mono:1,nw:1,c:fin(a.diff)&&Math.abs(a.diff)>R.u.toleranciaDescuadre?C.bad:C.muted})+td(chip(t[0],t[1])+(a.pending.n?small(a.pending.n+' por completar · '+short(a.pending.sum)):''),{al:'right'})+'</tr>';});
 const sv=R.cuentas.filter(a=>a.status==='SIN_VERIFICAR').length;
 return card(table([th('Cuenta'),th('Sistema','right'),th('Real','right',1),th('Dif.','right'),th('Estado','right')],rows)+
  (function(){const k=R.cuentas.filter(a=>esCaja(a)&&!a.ref&&fin(a.balance));return k.map(a=>'<table '+T+' width="100%" style="margin-top:14px;background:'+C.badBg+';border:2px solid '+C.bad+';border-radius:12px"><tr><td style="padding:16px 18px"><div style="font:800 17px/1.3 '+SANS+';color:'+C.bad+'">⚠ No sabemos si hay '+money(a.balance)+' en la caja</div><div style="font:400 13px/1.5 '+SANS+';color:'+C.ink+';margin-top:6px">Ese es el saldo que calcula el sistema con los movimientos registrados en '+esc(a.name)+', pero nadie ha contado el efectivo. Hasta que se haga un arqueo, ese valor no está verificado y puede no ser lo que realmente hay.</div></td></tr></table>').join('');})()+
  (sv?small(sv+pl(sv,' cuenta no tiene',' cuentas no tienen')+' saldo real con qué comparar: una cuenta sin verificar no se da por cuadrada.'):''),
  'Cuadratura de cuentas','¿CUADRA EL SISTEMA CON EL BANCO?');
}
function wAsignar(R){
 const a=R.asignar,mx=R.u.maxFilas;
 const list=(l,title)=>!l.length?'':'<div style="font:600 13px/1.3 '+SANS+';margin:14px 0 6px">'+title+'</div>'+table([th('Fecha'),th('Detalle'),th('Monto','right')],l.map(m=>'<tr>'+td(dm(m.date)+small(m.age+' días'),{nw:1})+td(esc(m.text)+small(esc(m.account)))+td((m.dir==='ENTRADA'?'+':'−')+money(m.amount),{al:'right',mono:1,nw:1,c:m.dir==='ENTRADA'?C.ok:C.ink})+'</tr>'));
 return card('<table '+T+' width="100%"><tr>'+kpi('Sin concepto',String(a.nuevos.n),a.nuevos.week+' nuevos esta semana',a.nuevos.n?'bad':'ok')+kpi('Costos sin patente',String(a.autos.n),short(a.autos.sum),a.autos.n?'bad':'ok')+'</tr></table>'+
  list(a.nuevos.list,'Sin concepto (desde el 15 de octubre)')+list(a.autos.list,'Costos de auto sin patente')+
  '<div style="font:600 13px/1.3 '+SANS+';margin:16px 0 6px">Caja histórica (antes del 15-oct): '+pct(a.historica.pct)+' asignada</div>'+bar(a.historica.pct,100,C.camel,14)+small(a.historica.un+' de '+a.historica.n+' movimientos por asignar. Mientras no se asignen, los meses anteriores muestran resultados incompletos.'),
  'Movimientos sin asignar','LO QUE AÚN NO ESTÁ EN LOS NÚMEROS');
}
function wRotacion(R){
 const r=R.rotacion,u=R.u,mx=Math.max(1,...r.buckets.map(b=>b.n));
 const rows=r.ranked.map(i=>{const t=lvl[i.level]||['',''];return '<tr>'+td('<b>'+lab(i.label)+'</b>'+small((i.own?'Propio':'Consignado')+' · desde '+dm(i.entry)))+td(String(i.days),{al:'right',mono:1})+td(i.own?short(i.invested)+small('capital '+short(i.capitalCost)):'<span style="color:'+C.muted+'">—</span>',{al:'right',mono:1,nw:1,hide:1})+td(i.list?short(i.list):'—',{al:'right',mono:1,nw:1,hide:1})+td(i.expected!==null?'<span style="color:'+(i.expected<0?C.bad:C.ok)+'">'+short(i.expected)+'</span>'+(i.expected>0?small('se puede rebajar'):small('bajo el costo',C.bad)):i.suggested?short(i.suggested)+small('sugerido'):'—',{al:'right',mono:1,nw:1})+td(chip(t[0],t[1]),{al:'right'})+'</tr>';});
 return card('<table '+T+' width="100%"><tr>'+kpi('En stock',String(r.n),r.own+' propios · '+r.consigned+' consignados'+(r.porDefinir?' · '+r.porDefinir+' sin ficha':''))+kpi('Capital parado',short(r.invested),'costo de capital '+short(r.capitalCost)+' ('+pct(u.tasaCapital)+' anual)')+'</tr></table>'+
  '<table '+T+' width="100%" style="margin:10px 0 4px">'+r.buckets.map((b,k)=>'<tr><td width="96" style="padding:3px 8px 3px 0;font:400 12px/1.3 '+SANS+';color:'+C.ink+'">'+esc(b.label)+'</td><td style="padding:3px 0">'+bar(b.n,mx,[C.ok,'#d9a441',C.orange,C.bad][k],12)+'</td><td width="70" align="right" style="padding:3px 0 3px 8px;font:500 12px/1.3 '+MONO+';color:'+C.ink+';white-space:nowrap">'+b.n+(b.own?' <span style="color:'+C.muted+'">('+b.own+'p)</span>':'')+'</td></tr>').join('')+'</table>'+
  (rows.length?'<div style="font:600 13px/1.3 '+SANS+';margin:14px 0 6px">Ranking: propios primero, luego por días</div>'+table([th('Auto'),th('Días','right'),th('Invertido','right',1),th('Publicado','right',1),th('Margen esp.','right'),th('','right')],rows)+(r.rankedN>r.ranked.length?small('Y '+(r.rankedN-r.ranked.length)+' más.'):''):'')+
  small('Margen esperado = precio publicado − (compra + gastos + estacionamiento + costo de capital). En consignados se muestra el precio sugerido por antigüedad.'),
  r.rankedN+' autos con más de '+u.diasAmarillo+' días','AUTOS QUE NO ROTAN');
}
function wFichas(R){
 const l=R.rotacion.sinFicha;if(!l.length)return '';
 return card(table([th('Auto'),th('Publicado','right'),th('Falta')],l.slice(0,R.u.maxFilas+5).map(i=>'<tr>'+td(lab(i.label))+td(i.list?short(i.list):'—',{al:'right',mono:1,nw:1})+td(esc(i.falta),{c:C.warn})+'</tr>'))+small('Vienen de lo publicado en oportunicars.cl. Sin modalidad y fecha de ingreso no entran a la rotación ni al capital.'),
  l.length+' autos sin ficha completa','DATOS QUE FALTAN');
}
function wSemana(R){
 const s=R.semana,m=R.mes,b=s.bruto,bp=s.brutoPrev,beN=m.be?m.be:null,mx=Math.max(m.sold,beN||0,1);
 return card('<table '+T+' width="100%"><tr>'+kpi('Autos vendidos',String(s.sold),delta(s.sold,s.soldPrev,{count:1}))+kpi('Margen de la semana',short(s.margin),(s.noBuy?s.noBuy+' sin compra registrada · ':'')+delta(s.margin,s.marginPrev),s.margin<0?'bad':'')+'</tr><tr>'+
  kpi('Entró al banco',short(b.in),delta(b.in,bp.in))+kpi('Salió del banco',short(b.out),delta(b.out,bp.out,{lower:1}))+'</tr><tr>'+
  kpi('Caja total',short(R.cash),delta(R.cash,R.cashPrev))+kpi('Autos que entraron',String(s.entered),'a stock esta semana')+'</tr></table>'+
  '<div style="font:600 13px/1.3 '+SANS+';margin:14px 0 6px">'+esc(m.label.replace(/^./,x=>x.toUpperCase()))+' a la fecha: '+m.sold+' de '+(beN?beN.toFixed(1).replace('.',','):'—')+' autos para cubrir gastos</div>'+
  bar(m.sold,mx,m.sold>=(beN||0)?C.ok:C.orange,14)+small('Margen promedio '+short(m.perCar)+' por auto. Ritmo esperado a hoy: '+(m.pace?m.pace.toFixed(1).replace('.',','):'—')+' autos. Margen del mes '+short(m.margin)+' · gastos de operación '+short(m.opex)+'.')+
  small('Banco: '+b.classified+'% de los movimientos de la semana ya tiene concepto. El margen y los gastos solo cuentan lo asignado.'),
  'La semana en números',R.label.toUpperCase());
}
function wVentas(R){
 const v=R.ventas;if(!v.length)return card('<p style="font:400 14px/1.5 '+SANS+';color:'+C.muted+';margin:0">No hubo ventas esta semana.</p>','Ventas de la semana','VENTAS');
 return card(table([th('Auto'),th('Días','right'),th('Venta','right'),th('Margen','right')],v.map(x=>'<tr>'+td('<b>'+lab(x.label)+'</b>'+small((x.modality==='CONSIGNADO'?'Consignado':x.modality==='PROPIO'?'Propio':'Sin modalidad')+' · '+dm(x.date)))+td(fin(x.days)?String(x.days):'—',{al:'right',mono:1})+td(short(x.sale),{al:'right',mono:1,nw:1})+td(x.result===null?chip('Sin compra','warn'):'<span style="color:'+(x.result<0?C.bad:C.ok)+'">'+short(x.result)+'</span>'+small(pct(x.margin)),{al:'right',mono:1,nw:1})+'</tr>')),
  v.length+pl(v.length,' auto vendido',' autos vendidos'),'VENTAS');
}
function wCaja(R){
 const l=R.cuentas.filter(a=>fin(a.balance)),mx=Math.max(1,...l.map(a=>Math.abs(a.balance)));
 return card('<table '+T+' width="100%">'+l.map(a=>'<tr><td width="34%" style="padding:6px 8px 6px 0;font:400 13px/1.3 '+SANS+'">'+esc(a.name)+'</td><td style="padding:6px 0">'+bar(Math.abs(a.balance),mx,a.balance<0?C.bad:C.camel,12)+'</td><td align="right" style="padding:6px 0 6px 10px;font:500 13px/1.3 '+MONO+';white-space:nowrap">'+short(a.balance)+'<div style="font:400 11px/1.3 '+SANS+'">'+delta(a.balance,a.prev,{vs:''})+'</div></td></tr>').join('')+'</table>',
  'Caja: '+money(R.cash),'CAJA POR CUENTA');
}
function renderSemanal(R,cfg){
 cfg=cfg||defaults().semanal;const sec=cfg.sections||{},order=cfg.order||SEMANAL_SECCIONES.map(s=>s[0]);
 const parts={cuentas:wCuentas,asignar:wAsignar,rotacion:wRotacion,fichas:wFichas,semana:wSemana,ventas:wVentas,caja:wCaja};
 const bad=R.alerts.filter(a=>a.tone==='bad').length;
 const head='Informe semanal<br>'+esc(dm(R.from)+' – '+dm(R.to));
 const text=(R.alerts.length?'<b>'+R.alerts.length+pl(R.alerts.length,' tema',' temas')+' por resolver</b>'+(bad?' ('+bad+' urgentes)':'')+'. ':'Nada pendiente. ')+
  'Se '+pl(R.semana.sold,'vendió ','vendieron ')+'<b>'+R.semana.sold+pl(R.semana.sold,' auto',' autos')+'</b>, la caja cerró en <b>'+short(R.cash)+'</b> y hay <b>'+R.rotacion.rankedN+' autos</b> con más de '+R.u.diasAmarillo+' días en stock.'+(R.semana.noBuy?' <span style="color:#f3dfb8">'+R.semana.noBuy+' de las ventas todavía no tienen la compra registrada, así que el margen de la semana es parcial.</span>':'');
 const body=hero(text,R.label.toUpperCase(),cfg.note)+(sec.alertas===false?'':wAlertas(R))+order.filter(k=>sec[k]!==false&&parts[k]).map(k=>parts[k](R)).join('');
 return shell(cfg.subject+' · '+R.label,R.label+' · '+R.alerts.length+' temas por resolver',head,body,footer(R,'semanal'),{kicker:'INFORME SEMANAL · CONTROL Y ROTACIÓN'});
}

// --- Mensual ---
function mCierre(R){
 const c=R.cierre,cs=c.cuentas,okN=cs.filter(a=>a.status==='CUADRA').length,miss=faltantes(R),gap=sum(miss,g=>g.gap);
 const t=c.complete&&!c.noBuy&&!miss.length?['Cierre completo','ok']:c.complete?['Cierre con pendientes','warn']:['Cierre incompleto','bad'];
 return card('<p style="margin:0 0 10px">'+chip(t[0],t[1])+'</p><table '+T+' width="100%">'+
  [['Movimientos del mes con concepto',pct(c.pct),c.movs+' movimientos · '+c.un+' sin asignar ('+short(c.unAmount)+')',c.pct>=100-R.u.sinAsignarIncompleto?'ok':'bad'],
   ['Ventas con compra registrada',(R.resultado.sold-c.noBuy)+' de '+R.resultado.sold,c.noBuy?c.noBuy+pl(c.noBuy,' venta sin',' ventas sin')+' margen conocido':'todas con margen',c.noBuy?'warn':'ok'],
   ['Gastos recurrentes registrados',miss.length?'faltan '+miss.length:'todos',miss.length?'no aparecen: '+miss.slice(0,5).map(g=>esc(g.name)).join(', ')+(miss.length>5?'…':''):'sueldos, arriendo y servicios del mes están en la caja',miss.length?'bad':'ok'],
   ['Cuentas cuadradas al cierre',okN+' de '+cs.length,cs.filter(a=>a.status!=='CUADRA').map(a=>esc(a.name)+': '+tone(a.status)[0].toLowerCase()).join(' · ')||'todas cuadran',okN===cs.length?'ok':'warn']]
  .map(([k,v,s,tn])=>'<tr><td style="padding:8px 0;border-bottom:1px solid '+C.rule+';font:600 13px/1.35 '+SANS+'">'+k+small(s)+'</td><td align="right" style="padding:8px 0;border-bottom:1px solid '+C.rule+';font:600 15px/1.3 '+MONO+';color:'+(tn==='ok'?C.ok:tn==='bad'?C.bad:C.warn)+';white-space:nowrap">'+v+'</td></tr>').join('')+'</table>'+
  (miss.length?'<div style="font:600 13px/1.3 '+SANS+';margin:14px 0 6px">Gastos que suelen estar y este mes no aparecen</div>'+table([th('Concepto'),th('Este mes','right'),th('Promedio 3 meses','right')],miss.map(g=>'<tr>'+td(esc(g.name))+td(short(g.amount),{al:'right',mono:1,nw:1,c:C.bad})+td(short(g.avg),{al:'right',mono:1,nw:1})+'</tr>'))+
   small('Pueden estar pagados en efectivo, desde otra cuenta o pendientes de registrar. Suman '+short(gap)+' que el resultado del mes todavía no descuenta.',C.bad):'')+
  small('El resultado del mes solo es definitivo cuando todo está asignado, los gastos recurrentes aparecen y las cuentas cuadran.'),
  'Estado del cierre de '+esc(R.label),'¿QUÉ TAN CONFIABLES SON ESTOS NÚMEROS?');
}
function mResultado(R){
 const r=R.resultado,line=(k,v,o)=>{o=o||{};return '<tr><td style="padding:'+(o.total?'9px':'5px')+' 0;'+(o.total?'border-top:1px solid '+C.line+';':'')+'font:'+(o.total?'700 14px':'400 13px')+'/1.3 '+SANS+';color:'+C.ink+'">'+(o.c?dot(o.c):'')+k+'</td><td align="right" style="padding:'+(o.total?'9px':'5px')+' 0;'+(o.total?'border-top:1px solid '+C.line+';':'')+'font:'+(o.total?'600 15px':'500 13px')+'/1.3 '+MONO+';color:'+(o.total?(v<0?C.bad:C.ok):C.ink)+'">'+money(v)+'</td><td align="right" class="oc-hide" style="padding:5px 0 5px 12px;font:400 11px/1.3 '+SANS+';color:'+C.muted+';white-space:nowrap">'+(o.prev!==undefined?'ant. '+short(o.prev):'')+'</td><td align="right" class="oc-hide" style="padding:5px 0 5px 12px;font:400 11px/1.3 '+SANS+';color:'+C.muted+';white-space:nowrap">'+(o.avg!==undefined?'prom. '+short(o.avg):'')+'</td></tr>';};
 return card('<table '+T+' width="100%"><tr>'+kpi('Autos vendidos',String(r.sold),'necesarios: '+(r.be?r.be.toFixed(1).replace('.',','):'—')+' · prom. 3 meses '+(Math.round(r.avg3.sold*10)/10).toString().replace('.',','),r.be&&r.sold>=r.be?'ok':'bad')+kpi('Resultado',short(r.result),delta(r.result,r.prev.result,{vs:'vs mes anterior'}),r.result<0?'bad':'ok')+'</tr></table>'+
  '<table '+T+' width="100%" style="margin-top:10px">'+line('Margen de autos vendidos',r.margin,{c:C.teal,prev:r.prev.margin,avg:r.avg3.margin})+line('Otros ingresos',r.otherIn,{c:C.teal})+line('Gastos fijos',-r.fixed,{c:C.orange})+line('Gastos variables',-r.variable,{c:C.orange})+line('Resultado registrado',r.result,{total:1,prev:r.prev.result,avg:r.avg3.result})+(function(){const g=sum(faltantes(R),x=>x.gap);return g?'<tr><td style="padding:5px 0;font:400 13px/1.3 '+SANS+';color:'+C.bad+'">'+dot(C.bad)+'Gastos recurrentes que faltan registrar</td><td align="right" style="font:500 13px/1.3 '+MONO+';color:'+C.bad+'">'+money(-g)+'</td><td class="oc-hide"></td><td class="oc-hide"></td></tr><tr><td style="padding:8px 0;border-top:1px dashed '+C.line+';font:700 14px/1.3 '+SANS+'">Resultado estimado con todo registrado</td><td align="right" style="padding:8px 0;border-top:1px dashed '+C.line+';font:600 15px/1.3 '+MONO+';color:'+(r.result-g<0?C.bad:C.ok)+'">'+money(r.result-g)+'</td><td class="oc-hide"></td><td class="oc-hide"></td></tr>':'';})()+'</table>'+
  '<div style="font:600 12px/1.3 '+SANS+';margin:14px 0 4px;color:'+C.muted+'">FUERA DEL RESULTADO</div><table '+T+' width="100%">'+[['Retiros y gastos personales',r.personal],['Inversiones en otros negocios',r.inversion],['Por aclarar',r.aclarar],['Sin asignar (todavía sin concepto)',r.unassigned]].filter(x=>x[1]).map(([k,v])=>'<tr><td style="padding:4px 0;font:400 12px/1.3 '+SANS+';color:'+C.muted+'">'+k+'</td><td align="right" style="font:500 12px/1.3 '+MONO+';color:'+C.muted+'">'+money(v)+'</td></tr>').join('')+'</table>'+
  '<div style="font:600 13px/1.3 '+SANS+';margin:18px 0 8px">De la venta al resultado</div>'+cascada([{label:'Margen de autos',value:r.margin},{label:'Otros ingresos',value:r.otherIn},{label:'Gastos fijos',value:-r.fixed},{label:'Gastos variables',value:-r.variable},{label:signo(r.result),value:r.result,total:1}].filter(x=>x.total||x.value))+
  (R.prevRow?'<div style="font:600 13px/1.3 '+SANS+';margin:18px 0 8px">'+esc(R.label.split(' ')[0].replace(/^./,c=>c.toUpperCase()))+' vs '+esc(R.prevLabel)+'</div>'+comparativo([{label:'Margen de autos',cur:r.margin,prev:R.prevRow.margin},{label:'Otros ingresos',cur:r.otherIn,prev:R.prevRow.otherIn},{label:'Gastos fijos',cur:r.fixed,prev:R.prevRow.fixed,cost:1},{label:'Gastos variables',cur:r.variable,prev:R.prevRow.variable,cost:1},{label:'Resultado',cur:r.result,prev:R.prevRow.result}],R.label,R.prevLabel):'')+
  small('Resultado operativo = margen de los autos vendidos en el mes + otros ingresos − gastos de operación. Margen por auto: venta cobrada − compra o pago al dueño − costos asignados.'),
  signo(r.result)+': '+short(r.result),'RESULTADO OPERATIVO');
}
function mVentas(R){
 const v=R.ventas;if(!v.length)return card('<p style="margin:0;color:'+C.muted+';font:400 14px/1.5 '+SANS+'">No hubo ventas en el mes.</p>','Ventas del mes','VENTAS');
 const known=v.filter(x=>x.result!==null),mx=Math.max(1,...known.map(x=>Math.abs(x.result)));
 return card(table([th('Auto'),th('Días','right'),th('Venta','right'),th('','',1),th('Margen','right')],v.map(x=>'<tr>'+td('<b>'+lab(x.label)+'</b>'+small((x.modality==='CONSIGNADO'?'Consignado':x.modality==='PROPIO'?'Propio':'Sin modalidad')+' · '+dm(x.date)))+td(fin(x.days)?String(x.days):'—',{al:'right',mono:1})+td(short(x.sale),{al:'right',mono:1,nw:1})+(x.result===null?td('',{hide:1}):'<td class="oc-hide" width="22%" valign="top" style="padding:12px 6px;border-bottom:1px solid '+C.rule+'">'+bar(Math.abs(x.result),mx,x.result<0?C.bad:C.teal,10)+'</td>')+td(x.result===null?chip('Sin compra','warn'):'<span style="color:'+(x.result<0?C.bad:C.ok)+'">'+short(x.result)+'</span>'+small(pct(x.margin)),{al:'right',mono:1,nw:1})+'</tr>'))+
  small('Total vendido '+short(sum(v,x=>x.sale||0))+' · margen conocido '+short(sum(known,x=>x.result))+(v.length-known.length?' · '+(v.length-known.length)+' sin compra registrada':'')),
  v.length+pl(v.length,' auto vendido',' autos vendidos')+' en '+esc(R.label),'VENTAS DEL MES');
}
function mGastos(R){
 const g=R.gastos.slice(0,10);if(!g.length)return '';const mx=Math.max(1,...g.map(x=>Math.max(x.amount,x.avg)));
 return card('<table '+T+' width="100%">'+g.map(x=>{const up=x.avg>0&&x.amount>x.avg*1.25;return '<tr><td width="36%" style="padding:6px 8px 6px 0;font:400 13px/1.3 '+SANS+'">'+esc(x.name)+'</td><td width="40%" style="padding:6px 0">'+bar(x.amount,mx,up?C.orange:C.camel,11)+'<div style="height:3px;font-size:1px">&nbsp;</div>'+bar(x.avg,mx,C.grey,4)+'</td><td align="right" style="padding:6px 0 6px 10px;font:500 13px/1.3 '+MONO+';white-space:nowrap">'+short(x.amount)+'<div style="font:400 11px/1.3 '+SANS+';color:'+(up?C.orange:C.muted)+'">ant. '+short(x.prev||0)+' · prom. '+short(x.avg)+'</div></td></tr>';}).join('')+'</table>'+
  small(dot(C.camel)+'este mes '+dot(C.grey)+'promedio de los 3 meses anteriores (debajo, el valor del mes anterior). En naranjo, conceptos 25% sobre su promedio.'),
  'Gastos de operación: '+short(R.resultado.opex),'GASTOS POR CONCEPTO');
}
function mFlujo(R){
 const f=R.flujo;
 return card('<table '+T+' width="100%"><tr>'+kpi('Entró al banco',short(f.in),f.aportes?'incluye aportes '+short(f.aportes):'sin aportes de socios')+kpi('Salió del banco',short(f.out),'')+'</tr><tr>'+kpi('Caja al inicio',short(f.cashStart),'')+kpi('Caja al cierre',short(f.cashEnd),delta(f.cashEnd,f.cashStart,{vs:'en el mes'}))+'</tr></table>'+
  (function(){const gap=(f.cashEnd-f.cashStart)-(f.in-f.out);return Math.abs(gap)>1000000?small('La caja cambió '+short(f.cashEnd-f.cashStart)+' y el flujo neto fue '+short(f.in-f.out)+': la diferencia de '+short(gap)+' son saldos iniciales cargados en el mes (cuentas que empezaron a usarse) o movimientos sin confirmar.',C.warn):'';})()+
  small('Flujo bruto: todo lo que pasó por las cuentas, asignado o no ('+f.classified+'% con concepto). Las transferencias entre cuentas propias no cuentan.'),
  'Flujo de caja del mes','DINERO QUE ENTRÓ Y SALIÓ');
}
function mStock(R){
 const s=R.stock,mx=Math.max(1,...s.buckets.map(b=>b.n));
 return card('<table '+T+' width="100%"><tr>'+kpi('Stock al cierre',String(s.n),s.own+' propios · '+s.consigned+' consignados')+kpi('Rotación',(s.soldAvgDays??'—')+' días','promedio de los vendidos · stock '+(s.avgDays??'—')+' días')+'</tr><tr>'+kpi('Entraron · salieron',s.entered+' · '+s.exited,'autos en el mes')+kpi('Capital parado',short(s.invested),'costo de capital '+short(s.capitalCost))+'</tr></table>'+
  '<table '+T+' width="100%" style="margin-top:8px">'+s.buckets.map((b,k)=>'<tr><td width="96" style="padding:3px 8px 3px 0;font:400 12px/1.3 '+SANS+'">'+esc(b.label)+'</td><td style="padding:3px 0">'+bar(b.n,mx,[C.ok,'#d9a441',C.orange,C.bad][k],11)+'</td><td width="44" align="right" style="padding:3px 0 3px 8px;font:500 12px/1.3 '+MONO+'">'+b.n+'</td></tr>').join('')+'</table>'+
  (s.sinFicha.length?small(s.sinFicha.length+' autos sin ficha completa no entran en la antigüedad.'):''),
  'Stock al cierre','INVENTARIO');
}
function mCapital(R){
 const k=R.capital;if(!k.aportado)return '';const mx=Math.max(k.aportado,k.recuperable,1);
 return card('<p style="font:400 14px/1.5 '+SANS+';margin:0 0 8px">Si se cerrara hoy y se vendiera todo al costo, se recupera <b>'+short(k.recuperable)+'</b> de <b>'+short(k.aportado)+'</b> aportados (<b>'+k.pct+'%</b>).</p>'+
  '<table '+T+' width="100%"><tr><td width="34%" style="padding:5px 8px 5px 0;font:400 13px/1.3 '+SANS+'">Aportado</td><td>'+bar(k.aportado,mx,'#3d5fb0',13)+'</td></tr><tr><td style="padding:5px 8px 5px 0;font:400 13px/1.3 '+SANS+'">Recuperable</td><td>'+bar(k.recuperable,mx,k.recuperable>=k.aportado?C.ok:C.orange,13)+'</td></tr></table>'+
  small('Recuperable = caja + stock propio al costo + por cobrar + préstamos otorgados − deudas. Aportes: '+(Object.keys(k.bySocio).map(n=>esc(n)+' '+short(k.bySocio[n])).join(' · ')||'—')+'.'),
  'Capital de los socios','¿RECUPERAMOS LO APORTADO?');
}
function mHistoria(R){
 const h=R.historia,mx=Math.max(1,...h.map(x=>Math.abs(x.result)));
 return card(table([th('Mes'),th('Autos','right'),th('Margen','right',1),th('Gastos','right',1),th('Resultado','right'),th('Asignado','right')],h.slice().reverse().map(x=>{const inc=!x.complete;const c=inc?C.grey:null;
  return '<tr>'+td(ml(x.month)+(x.month===R.month?' ●':''),{c:c||C.ink,nw:1})+td(String(x.sold||'·'),{al:'right',mono:1,c})+td(short(x.margin),{al:'right',mono:1,nw:1,c,hide:1})+td(short(x.opex),{al:'right',mono:1,nw:1,c,hide:1})+td(inc?'<span style="color:'+C.grey+'">'+short(x.result)+'</span>':'<span style="color:'+(x.result<0?C.bad:C.ok)+'">'+short(x.result)+'</span>',{al:'right',mono:1,nw:1})+td(x.unPct===null?'·':inc?chip((100-x.unPct)+'%','mute'):chip((100-x.unPct)+'%','ok'),{al:'right'})+'</tr>';}))+
  small('En gris, meses con más de '+R.u.sinAsignarIncompleto+'% de movimientos sin asignar: su resultado todavía no es real (faltan gastos o ingresos por registrar).'),
  'Últimos 12 meses','HISTORIA');
}
function mCompromisos(R){
 const l=R.compromisos;if(!l.length)return '';
 return card(table([th('Vence'),th('Compromiso'),th('Estado','right')],l.map(t=>'<tr>'+td(dm(t.due),{nw:1})+td(esc(t.name)+(t.estimate?small('IVA estimado de ventas '+short(t.estimate)):''))+td(chip(t.status==='PAGADO'?'Pagado':t.status==='VENCIDO'?'Vencido':t.status==='PROXIMO'?'Próximo':'Pendiente',t.status==='PAGADO'?'ok':t.status==='VENCIDO'?'bad':'warn'),{al:'right'})+'</tr>')),
  'Próximos compromisos','TRIBUTARIO Y PREVISIONAL');
}
// ---- Gráficos para correo (tablas, sin imágenes ni scripts) ----
// Barras verticales divergentes (positivo arriba, negativo abajo). rows=[{label,value,hl}]
function divergente(rows,o){
 o=o||{};const H=o.h||70,mx=Math.max(1,...rows.map(r=>Math.abs(r.value||0))),w=o.w||18;
 const cell=(r,top)=>{const v=r.value||0,h=Math.round(Math.abs(v)/mx*H),show=top?v>0:v<0;const c=r.muted?C.grey:v<0?C.bad:C.ok;
  return '<td align="center" valign="'+(top?'bottom':'top')+'" style="padding:0 1px;height:'+H+'px'+(r.hl?';background:'+C.camelSoft:'')+'">'+(show?(top?'<div style="font:500 9px/1.2 '+MONO+';color:'+C.muted+';margin-bottom:2px;white-space:nowrap">'+(r.hl||r.peak?short(v):'&nbsp;')+'</div>':'')+'<div style="width:'+w+'px;height:'+Math.max(2,h)+'px;line-height:1px;font-size:1px;background:'+c+';border-radius:'+(top?'4px 4px 0 0':'0 0 4px 4px')+';margin:0 auto">&nbsp;</div>'+(!top?'<div style="font:500 9px/1.2 '+MONO+';color:'+C.muted+';margin-top:2px;white-space:nowrap">'+(r.hl||r.peak?short(v):'&nbsp;')+'</div>':''):'&nbsp;')+'</td>';};
 return '<table '+T+' width="100%" style="table-layout:fixed"><tr>'+rows.map(r=>cell(r,true)).join('')+'</tr><tr>'+rows.map(()=>'<td style="height:1px;line-height:1px;font-size:1px;background:#c9bdac">&nbsp;</td>').join('')+'</tr><tr>'+rows.map(r=>cell(r,false)).join('')+'</tr><tr>'+rows.map(r=>'<td align="center" style="padding-top:4px;font:'+(r.hl?'700':'400')+' 10px/1.2 '+SANS+';color:'+(r.hl?C.ink:C.muted)+';white-space:nowrap">'+esc(r.label)+'</td>').join('')+'</tr></table>';
}
// Barras agrupadas verticales (p. ej. entradas y salidas por mes). series=[[key,color,label]]
function agrupadas(rows,series,o){
 o=o||{};const H=o.h||90,mx=Math.max(1,...rows.flatMap(r=>series.map(s=>Math.abs(r[s[0]]||0)))),w=o.w||9;
 return '<table '+T+' width="100%" style="table-layout:fixed"><tr>'+rows.map(r=>'<td align="center" valign="bottom" style="padding:0 1px;height:'+H+'px'+(r.hl?';background:'+C.camelSoft:'')+'"><table '+T+' style="margin:0 auto"><tr>'+series.map(([k,c])=>{const h=Math.round(Math.abs(r[k]||0)/mx*H);return '<td valign="bottom" style="padding:0 1px"><div style="width:'+w+'px;height:'+Math.max(h?2:0,h)+'px;line-height:1px;font-size:1px;background:'+c+';border-radius:3px 3px 0 0">&nbsp;</div></td>';}).join('')+'</tr></table></td>').join('')+'</tr><tr>'+rows.map(r=>'<td align="center" style="padding-top:4px;border-top:1px solid #c9bdac;font:'+(r.hl?'700':'400')+' 10px/1.2 '+SANS+';color:'+(r.hl?C.ink:C.muted)+';white-space:nowrap">'+esc(r.label)+'</td>').join('')+'</tr></table>';
}
// Cascada horizontal: de los ingresos al resultado. steps=[{label,value,total?}]
function cascada(steps){
 let acc=0,lo=0,hi=0;const pts=steps.map(st=>{const a=st.total?0:acc,b=st.total?st.value:acc+st.value;if(!st.total)acc=b;lo=Math.min(lo,a,b);hi=Math.max(hi,a,b);return {...st,a,b};});
 const span=Math.max(1,hi-lo),pc=v=>Math.round((v-lo)/span*1000)/10;
 return '<table '+T+' width="100%">'+pts.map(p=>{const l=pc(Math.min(p.a,p.b)),wd=Math.max(0.6,pc(Math.max(p.a,p.b))-l),c=p.total?(p.value<0?C.bad:C.ok):p.value<0?C.orange:C.teal;
  return '<tr><td width="34%" style="padding:5px 8px 5px 0;font:'+(p.total?'700':'400')+' 12px/1.3 '+SANS+';color:'+C.ink+'">'+esc(p.label)+'</td><td style="padding:5px 0"><table '+T+' width="100%" style="background:'+C.track+';border-radius:4px"><tr>'+(l>0?'<td width="'+l+'%" style="font-size:1px;line-height:14px">&nbsp;</td>':'')+'<td width="'+wd+'%" style="background:'+c+';height:14px;font-size:1px;line-height:14px;border-radius:3px">&nbsp;</td><td style="font-size:1px;line-height:14px">&nbsp;</td></tr></table></td><td width="1%" align="right" style="padding:5px 0 5px 10px;font:'+(p.total?'600':'500')+' 12px/1.3 '+MONO+';color:'+(p.total?(p.value<0?C.bad:C.ok):C.ink)+';white-space:nowrap">'+(p.total?'':p.value>=0?'+':'')+short(p.value)+'</td></tr>';}).join('')+'</table>';
}
// Comparativo: barra del mes (color) y del mes anterior (gris) por partida.
function comparativo(items,curLabel,prevLabel){
 const mx=Math.max(1,...items.flatMap(i=>[Math.abs(i.cur||0),Math.abs(i.prev||0)]));
 return '<table '+T+' width="100%">'+items.map(i=>{const d=(i.cur||0)-(i.prev||0),good=i.cost?d<0:d>0;
  return '<tr><td width="30%" valign="top" style="padding:7px 8px 7px 0;font:400 12px/1.3 '+SANS+'">'+esc(i.label)+'</td><td style="padding:7px 0">'+bar(Math.abs(i.cur||0),mx,i.cur<0?C.bad:i.cost?C.orange:C.teal,11)+'<div style="height:3px;font-size:1px">&nbsp;</div>'+bar(Math.abs(i.prev||0),mx,C.grey,6)+'</td><td width="1%" align="right" valign="top" style="padding:7px 0 7px 10px;font:500 12px/1.3 '+MONO+';white-space:nowrap">'+short(i.cur)+'<div style="font:400 10px/1.3 '+SANS+';color:'+(Math.abs(d)<1?C.muted:good?C.ok:C.bad)+'">'+(Math.abs(d)<1?'= igual':(d>0?'▲ ':'▼ ')+short(Math.abs(d)))+'</div></td></tr>';}).join('')+'</table>'+
  small(dot(C.teal)+esc(curLabel)+' &nbsp; '+dot(C.grey)+esc(prevLabel));
}
const signo=v=>v<0?'Pérdida operativa':'Ganancia operativa';
function analisis(R){
 const r=R.resultado,p=R.prevRow,kc=R.kv.cur,kp=R.kv.prev,out=[],cap=x=>x.replace(/^./,c=>c.toUpperCase()),pl2=R.prevLabel;
 const miss=sum(faltantes(R),g=>g.gap);
 out.push([r.result<0?'bad':'ok','<b>'+signo(r.result)+' de '+short(Math.abs(r.result))+'</b>'+(fin(p.result)?', '+(r.result>=p.result?'mejor':'peor')+' en '+short(Math.abs(r.result-p.result))+' que '+pl2+' ('+short(p.result)+').':'.')+(miss?' Ojo: si se registran los gastos recurrentes que faltan ('+short(miss)+'), sería '+signo(r.result-miss).toLowerCase()+' de '+short(Math.abs(r.result-miss))+'.':'')]);
 const drv=[['margen de autos',r.margin-p.margin,1],['otros ingresos',r.otherIn-p.otherIn,1],['gastos fijos',r.fixed-p.fixed,-1],['gastos variables',r.variable-p.variable,-1]].map(([k,d,sg])=>({k,d,eff:d*sg})).filter(x=>Math.abs(x.d)>=100000).sort((a,b)=>Math.abs(b.eff)-Math.abs(a.eff)).slice(0,2);
 if(drv.length)out.push(['info','Lo que más movió el resultado vs '+pl2+': '+drv.map(x=>x.k+' '+(x.d>0?'subió ':'bajó ')+short(Math.abs(x.d))+' ('+(x.eff>0?'a favor':'en contra')+')').join(' y ')+'.']);
 if(r.be)out.push([r.sold>=r.be?'ok':'bad','Se '+(r.sold===1?'vendió ':'vendieron ')+'<b>'+r.sold+(r.sold===1?' auto':' autos')+'</b>; con el margen promedio de '+short(r.perCar)+' por auto y gastos de operación promedio, el punto de equilibrio es <b>'+r.be.toFixed(1).replace('.',',')+' autos al mes</b>'+(r.sold<r.be?': faltaron '+Math.ceil(r.be-r.sold)+'.':'. Se cubrió.')]);
 if(kc.n)out.push(['info','Ticket promedio '+short(kc.ticket)+(kp.ticket?' ('+pl2+' '+short(kp.ticket)+')':'')+' · margen '+pct(kc.marginPct)+' sobre la venta'+(fin(kp.marginPct)?' ('+pl2+' '+pct(kp.marginPct)+')':'')+(fin(kc.days)?' · los vendidos estuvieron '+kc.days+' días en stock en promedio':'')+'.']);
 const up=(R.gastos||[]).filter(g=>g.amount>g.prev&&g.amount-g.prev>=150000).sort((a,b)=>(b.amount-b.prev)-(a.amount-a.prev))[0];
 if(up)out.push(['warn','El gasto que más subió: <b>'+esc(up.name)+'</b>, '+short(up.amount)+' ('+short(up.prev)+' en '+pl2+').']);
 const f=R.flujo,net=f.in-f.out;
 out.push([net<0?'warn':'info','El banco quedó '+(net<0?'con salida neta de ':'con entrada neta de ')+short(Math.abs(net))+' (entró '+short(f.in)+', salió '+short(f.out)+'). La caja pasó de '+short(f.cashStart)+' a '+short(f.cashEnd)+(Math.abs((f.cashEnd-f.cashStart)-net)>1000000?' (la diferencia con el flujo son saldos iniciales cargados en el mes)':'')+'. '+(Math.abs(net-r.result)>1000000?'No coincide con el resultado porque el flujo incluye compras de autos, pagos a dueños de consignados, aportes y movimientos sin asignar.':'')]);
 const st=R.stock;if(st.capitalCost)out.push([st.buckets[3]&&st.buckets[3].own?'bad':'info','Hay '+short(st.invested)+' parados en '+st.own+' autos propios; tenerlos cuesta '+short(st.capitalCost)+' de capital acumulado. '+(st.buckets[3]?st.buckets[3].n+' autos llevan más de '+R.u.diasRojo+' días.':'')]);
 return out;
}
function mKpis(R){
 const r=R.resultado,p=R.prevRow,kc=R.kv.cur,kp=R.kv.prev,vs={vs:'vs '+R.prevLabel};
 return card('<table '+T+' width="100%"><tr>'+
  kpi(signo(r.result),short(r.result),delta(r.result,p.result,vs),r.result<0?'bad':'ok')+kpi('Autos vendidos',String(r.sold),delta(r.sold,p.sold,{count:1,vs:'vs '+R.prevLabel}))+'</tr><tr>'+
  kpi('Margen de autos',short(r.margin),delta(r.margin,p.margin,vs))+kpi('Margen por auto',short(kc.perCar),kp.perCar?delta(kc.perCar,kp.perCar,vs):'')+'</tr><tr>'+
  kpi('Ticket promedio',short(kc.ticket),kp.ticket?delta(kc.ticket,kp.ticket,vs):'')+kpi('Margen sobre venta',pct(kc.marginPct),fin(kp.marginPct)?'<span style="color:'+C.muted+'">'+R.prevLabel+' '+pct(kp.marginPct)+'</span>':'')+'</tr><tr>'+
  kpi('Gastos de operación',short(r.opex),delta(r.opex,p.opex,Object.assign({lower:1},vs)))+kpi('Punto de equilibrio',r.be?r.be.toFixed(1).replace('.',',')+' autos':'—','margen prom. '+short(r.perCar)+'/auto')+'</tr><tr>'+
  kpi('Caja al cierre',short(R.flujo.cashEnd),delta(R.flujo.cashEnd,R.flujo.cashStart,{vs:'en el mes'}))+kpi('Días de venta',fin(kc.days)?kc.days+' días':'—',fin(kp.days)?'<span style="color:'+C.muted+'">'+R.prevLabel+' '+kp.days+' días</span>':'promedio en stock de los vendidos')+'</tr></table>',
  '','INDICADORES · '+R.label.toUpperCase()+' VS '+R.prevLabel.toUpperCase());
}
function mAnalisis(R){
 const ic={ok:['✓',C.ok],bad:['!',C.bad],warn:['!',C.warn],info:['•',C.camel]};
 return card('<table '+T+' width="100%">'+analisis(R).map(([t,txt])=>'<tr><td valign="top" width="26" style="padding:8px 0"><div style="width:20px;height:20px;border-radius:10px;background:'+ic[t][1]+';color:#fff;text-align:center;font:700 12px/20px '+SANS+'">'+ic[t][0]+'</div></td><td style="padding:8px 0 8px 6px;border-bottom:1px solid '+C.rule+';font:400 14px/1.5 '+SANS+';color:'+C.ink+'">'+txt+'</td></tr>').join('')+'</table>',
  'Análisis del mes','QUÉ PASÓ Y POR QUÉ');
}
function mTendencia(R){
 const h=R.historia,mx=h.reduce((b,x,i)=>Math.abs(x.result)>Math.abs(h[b].result)?i:b,0);
 const rows=h.map((x,i)=>({label:MESC[Number(x.month.slice(5,7))-1],value:x.result,hl:x.month===R.month,peak:i===mx,muted:!x.complete&&x.month!==R.month}));
 const f=R.flujos.map(x=>({label:MESC[Number(x.month.slice(5,7))-1],in:x.in,out:x.out,hl:x.month===R.month}));
 const nets=R.flujos.map(x=>({label:MESC[Number(x.month.slice(5,7))-1],value:x.net,hl:x.month===R.month}));
 return card('<div style="font:600 13px/1.3 '+SANS+';margin:0 0 8px">Ganancia o pérdida operativa por mes</div>'+divergente(rows,{h:60})+small('En gris, meses con movimientos sin asignar: su resultado todavía no es real.')+
  '<div style="font:600 13px/1.3 '+SANS+';margin:20px 0 8px">Flujo del banco: entradas y salidas por mes</div>'+agrupadas(f,[['in',C.teal],['out',C.orange]],{h:90})+'<div style="margin-top:8px;font:400 12px/1.4 '+SANS+';color:'+C.ink+'">'+dot(C.teal)+'Entradas &nbsp; '+dot(C.orange)+'Salidas</div>'+
  '<div style="font:600 13px/1.3 '+SANS+';margin:20px 0 8px">Flujo neto del banco por mes</div>'+divergente(nets,{h:45})+small('Flujo bruto: todo lo que entró y salió de las cuentas (compras de autos y aportes incluidos), sin transferencias entre cuentas propias.'),
  'Últimos 12 meses','TENDENCIA');
}
function renderMensual(R,cfg){
 cfg=cfg||defaults().mensual;const sec=cfg.sections||{},order=cfg.order||MENSUAL_SECCIONES.map(s=>s[0]);
 const parts={cierre:mCierre,kpis:mKpis,analisis:mAnalisis,tendencia:mTendencia,resultado:mResultado,ventas:mVentas,gastos:mGastos,flujo:mFlujo,stock:mStock,capital:mCapital,historia:mHistoria,compromisos:mCompromisos};
 const r=R.resultado,cap=R.label.replace(/^./,x=>x.toUpperCase());
 const text='<b>'+cap+'</b>: '+r.sold+pl(r.sold,' auto vendido',' autos vendidos')+' (se necesitaban '+(r.be?r.be.toFixed(1).replace('.',','):'—')+'), margen <b>'+short(r.margin)+'</b>, gastos de operación <b>'+short(r.opex)+'</b> y resultado <b style="color:'+(r.result<0?'#f3a79f':'#9fdcb8')+'">'+short(r.result)+'</b>. '+
  (function(){const g=sum(faltantes(R),x=>x.gap);return g?'<span style="color:#f3dfb8">Ojo: faltan gastos recurrentes por '+short(g)+' (sueldos, arriendo y otros que todos los meses están). Con ellos, el resultado estimado sería '+short(r.result-g)+'.</span>':R.cierre.complete?'El mes está '+pct(R.cierre.pct)+' asignado.':'<span style="color:#f3dfb8">Ojo: el mes está solo '+pct(R.cierre.pct)+' asignado; el resultado es parcial.</span>';})();
 const body=hero(text,'CIERRE DE '+R.label.toUpperCase(),cfg.note)+order.filter(k=>sec[k]!==false&&parts[k]).map(k=>parts[k](R)).join('');
 return shell(cfg.subject+' · '+cap,'Cierre de '+R.label+' · resultado '+short(r.result),'Cierre mensual<br>'+esc(cap),body,footer(R,'mensual'),{kicker:'INFORME MENSUAL · CIERRE'});
}

const api={CASH_START,SEMANAL_SECCIONES,MENSUAL_SECCIONES,defaults,computeSemanal,computeMensual,renderSemanal,renderMensual,money,short};
if(typeof module!=='undefined')module.exports=api;root.OCInformes=api;
})(typeof globalThis==='undefined'?this:globalThis);


  return { doPost: typeof doPost === 'function' ? doPost : null, doGet: typeof doGet === 'function' ? doGet : null, funciones: { inicializarDemo: typeof inicializarDemo === 'function' ? inicializarDemo : undefined, inicializarProduccionVacia: typeof inicializarProduccionVacia === 'function' ? inicializarProduccionVacia : undefined, estadoInicializacion: typeof estadoInicializacion === 'function' ? estadoInicializacion : undefined, inicializarOC_: typeof inicializarOC_ === 'function' ? inicializarOC_ : undefined, abrirPropio_: typeof abrirPropio_ === 'function' ? abrirPropio_ : undefined, valorCelda_: typeof valorCelda_ === 'function' ? valorCelda_ : undefined, letraOC_: typeof letraOC_ === 'function' ? letraOC_ : undefined, descripcionCampo_: typeof descripcionCampo_ === 'function' ? descripcionCampo_ : undefined, aplicarTipo_: typeof aplicarTipo_ === 'function' ? aplicarTipo_ : undefined, proteger_: typeof proteger_ === 'function' ? proteger_ : undefined, documentar_: typeof documentar_ === 'function' ? documentar_ : undefined, leerOC_: typeof leerOC_ === 'function' ? leerOC_ : undefined, actualizarReferenciasLibro_: typeof actualizarReferenciasLibro_ === 'function' ? actualizarReferenciasLibro_ : undefined, reglasLibro_: typeof reglasLibro_ === 'function' ? reglasLibro_ : undefined, refrescarReferenciasDemo: typeof refrescarReferenciasDemo === 'function' ? refrescarReferenciasDemo : undefined, refrescarReferenciasProduccion: typeof refrescarReferenciasProduccion === 'function' ? refrescarReferenciasProduccion : undefined, refrescarOC_: typeof refrescarOC_ === 'function' ? refrescarOC_ : undefined, validarDemo: typeof validarDemo === 'function' ? validarDemo : undefined, validarProduccion: typeof validarProduccion === 'function' ? validarProduccion : undefined, validarDatosOC_: typeof validarDatosOC_ === 'function' ? validarDatosOC_ : undefined, columnaOC_: typeof columnaOC_ === 'function' ? columnaOC_ : undefined, formulaOC_: typeof formulaOC_ === 'function' ? formulaOC_ : undefined, add: typeof add === 'function' ? add : undefined, demoId: typeof demoId === 'function' ? demoId : undefined, makeDemo: typeof makeDemo === 'function' ? makeDemo : undefined, reconcile: typeof reconcile === 'function' ? reconcile : undefined, position: typeof position === 'function' ? position : undefined, scenario: typeof scenario === 'function' ? scenario : undefined, analyze: typeof analyze === 'function' ? analyze : undefined, reports: typeof reports === 'function' ? reports : undefined, analytics: typeof analytics === 'function' ? analytics : undefined, doGet: typeof doGet === 'function' ? doGet : undefined, doPost: typeof doPost === 'function' ? doPost : undefined, ocJson_: typeof ocJson_ === 'function' ? ocJson_ : undefined, ocProperty_: typeof ocProperty_ === 'function' ? ocProperty_ : undefined, ocTable_: typeof ocTable_ === 'function' ? ocTable_ : undefined, ocProd_: typeof ocProd_ === 'function' ? ocProd_ : undefined, ocActor_: typeof ocActor_ === 'function' ? ocActor_ : undefined, ocConcept_: typeof ocConcept_ === 'function' ? ocConcept_ : undefined, ocInventory_: typeof ocInventory_ === 'function' ? ocInventory_ : undefined, ocMovement_: typeof ocMovement_ === 'function' ? ocMovement_ : undefined, ocAccounts_: typeof ocAccounts_ === 'function' ? ocAccounts_ : undefined, ocBootstrap_: typeof ocBootstrap_ === 'function' ? ocBootstrap_ : undefined, ocAccountsCached_: typeof ocAccountsCached_ === 'function' ? ocAccountsCached_ : undefined, ocValidateConcept_: typeof ocValidateConcept_ === 'function' ? ocValidateConcept_ : undefined, ocLiteral_: typeof ocLiteral_ === 'function' ? ocLiteral_ : undefined, ocCellValue_: typeof ocCellValue_ === 'function' ? ocCellValue_ : undefined, ocPatchRow_: typeof ocPatchRow_ === 'function' ? ocPatchRow_ : undefined, ocCellOut_: typeof ocCellOut_ === 'function' ? ocCellOut_ : undefined, ocClassify_: typeof ocClassify_ === 'function' ? ocClassify_ : undefined, ocSaveConcept_: typeof ocSaveConcept_ === 'function' ? ocSaveConcept_ : undefined, comprobarConexionCaja: typeof comprobarConexionCaja === 'function' ? comprobarConexionCaja : undefined, revisarEstructuraCaja: typeof revisarEstructuraCaja === 'function' ? revisarEstructuraCaja : undefined, prepararEstructuraCaja: typeof prepararEstructuraCaja === 'function' ? prepararEstructuraCaja : undefined, osHeaders_: typeof osHeaders_ === 'function' ? osHeaders_ : undefined, osTable_: typeof osTable_ === 'function' ? osTable_ : undefined, osDate_: typeof osDate_ === 'function' ? osDate_ : undefined, osClean_: typeof osClean_ === 'function' ? osClean_ : undefined, osRows_: typeof osRows_ === 'function' ? osRows_ : undefined, osFinance_: typeof osFinance_ === 'function' ? osFinance_ : undefined, osData_: typeof osData_ === 'function' ? osData_ : undefined, osEnsure_: typeof osEnsure_ === 'function' ? osEnsure_ : undefined, prepararSistemaOportunicars: typeof prepararSistemaOportunicars === 'function' ? prepararSistemaOportunicars : undefined, osAudit_: typeof osAudit_ === 'function' ? osAudit_ : undefined, osSave_: typeof osSave_ === 'function' ? osSave_ : undefined, osAccountSave_: typeof osAccountSave_ === 'function' ? osAccountSave_ : undefined, osDirection_: typeof osDirection_ === 'function' ? osDirection_ : undefined, prepararAjustesFinancieros: typeof prepararAjustesFinancieros === 'function' ? prepararAjustesFinancieros : undefined, osClaxo_: typeof osClaxo_ === 'function' ? osClaxo_ : undefined, sincronizarStockClaxo: typeof sincronizarStockClaxo === 'function' ? sincronizarStockClaxo : undefined, activarSincronizacionClaxo: typeof activarSincronizacionClaxo === 'function' ? activarSincronizacionClaxo : undefined, osClassifyLinks_: typeof osClassifyLinks_ === 'function' ? osClassifyLinks_ : undefined, osMoney_: typeof osMoney_ === 'function' ? osMoney_ : undefined, osBankDate_: typeof osBankDate_ === 'function' ? osBankDate_ : undefined, osNormalizeBank_: typeof osNormalizeBank_ === 'function' ? osNormalizeBank_ : undefined, osHash_: typeof osHash_ === 'function' ? osHash_ : undefined, osImport_: typeof osImport_ === 'function' ? osImport_ : undefined, configurarSistema: typeof configurarSistema === 'function' ? configurarSistema : undefined, migrarSistemaDefinitivo: typeof migrarSistemaDefinitivo === 'function' ? migrarSistemaDefinitivo : undefined, actualizarReportesSistema: typeof actualizarReportesSistema === 'function' ? actualizarReportesSistema : undefined, activarActualizacionesSistema: typeof activarActualizacionesSistema === 'function' ? activarActualizacionesSistema : undefined, finalizarYVerificarSistema: typeof finalizarYVerificarSistema === 'function' ? finalizarYVerificarSistema : undefined, diagnosticarValidacionesStock: typeof diagnosticarValidacionesStock === 'function' ? diagnosticarValidacionesStock : undefined, actualizarValidacionesSistema: typeof actualizarValidacionesSistema === 'function' ? actualizarValidacionesSistema : undefined, prepararEntradasBancos: typeof prepararEntradasBancos === 'function' ? prepararEntradasBancos : undefined, importarHojasBancos: typeof importarHojasBancos === 'function' ? importarHojasBancos : undefined, actualizarSistemaV4: typeof actualizarSistemaV4 === 'function' ? actualizarSistemaV4 : undefined, poblarFuentesBancariasExistentes: typeof poblarFuentesBancariasExistentes === 'function' ? poblarFuentesBancariasExistentes : undefined, gross: typeof gross === 'function' ? gross : undefined, unclassified: typeof unclassified === 'function' ? unclassified : undefined, fixedFromCaja: typeof fixedFromCaja === 'function' ? fixedFromCaja : undefined, carExpenses: typeof carExpenses === 'function' ? carExpenses : undefined, reconcileAccount: typeof reconcileAccount === 'function' ? reconcileAccount : undefined, osSlim_: typeof osSlim_ === 'function' ? osSlim_ : undefined, osLoad_: typeof osLoad_ === 'function' ? osLoad_ : undefined, osInventory_: typeof osInventory_ === 'function' ? osInventory_ : undefined, probarCarga: typeof probarCarga === 'function' ? probarCarga : undefined, osMpHeaders_: typeof osMpHeaders_ === 'function' ? osMpHeaders_ : undefined, osMpDay_: typeof osMpDay_ === 'function' ? osMpDay_ : undefined, osMpMe_: typeof osMpMe_ === 'function' ? osMpMe_ : undefined, osMpDirection_: typeof osMpDirection_ === 'function' ? osMpDirection_ : undefined, completarFechasMercadoPago: typeof completarFechasMercadoPago === 'function' ? completarFechasMercadoPago : undefined, completarDireccionesMercadoPago: typeof completarDireccionesMercadoPago === 'function' ? completarDireccionesMercadoPago : undefined, diagnosticoAutos: typeof diagnosticoAutos === 'function' ? diagnosticoAutos : undefined, diagnosticoVinculos: typeof diagnosticoVinculos === 'function' ? diagnosticoVinculos : undefined, ocExtra_: typeof ocExtra_ === 'function' ? ocExtra_ : undefined, ocToday_: typeof ocToday_ === 'function' ? ocToday_ : undefined, ocIsCash_: typeof ocIsCash_ === 'function' ? ocIsCash_ : undefined, ocMovRow_: typeof ocMovRow_ === 'function' ? ocMovRow_ : undefined, ocBump_: typeof ocBump_ === 'function' ? ocBump_ : undefined, ocSlimMov_: typeof ocSlimMov_ === 'function' ? ocSlimMov_ : undefined, ocQuickData_: typeof ocQuickData_ === 'function' ? ocQuickData_ : undefined, ocConfirmAmount_: typeof ocConfirmAmount_ === 'function' ? ocConfirmAmount_ : undefined, ocQuickValidate_: typeof ocQuickValidate_ === 'function' ? ocQuickValidate_ : undefined, ocQuick_: typeof ocQuick_ === 'function' ? ocQuick_ : undefined, ocQuickMatch_: typeof ocQuickMatch_ === 'function' ? ocQuickMatch_ : undefined, ocUnassign_: typeof ocUnassign_ === 'function' ? ocUnassign_ : undefined, ocFlipDirection_: typeof ocFlipDirection_ === 'function' ? ocFlipDirection_ : undefined, fijarSaldosIniciales: typeof fijarSaldosIniciales === 'function' ? fijarSaldosIniciales : undefined, ocIsAdminUser_: typeof ocIsAdminUser_ === 'function' ? ocIsAdminUser_ : undefined, ocManualValidate_: typeof ocManualValidate_ === 'function' ? ocManualValidate_ : undefined, ocManualAdd_: typeof ocManualAdd_ === 'function' ? ocManualAdd_ : undefined, ocManualVoid_: typeof ocManualVoid_ === 'function' ? ocManualVoid_ : undefined, osMpProfile_: typeof osMpProfile_ === 'function' ? osMpProfile_ : undefined, osMpRow_: typeof osMpRow_ === 'function' ? osMpRow_ : undefined, osMpSearch_: typeof osMpSearch_ === 'function' ? osMpSearch_ : undefined, osMpPull_: typeof osMpPull_ === 'function' ? osMpPull_ : undefined, traerPagosMercadoPago: typeof traerPagosMercadoPago === 'function' ? traerPagosMercadoPago : undefined, osMpDirections_: typeof osMpDirections_ === 'function' ? osMpDirections_ : undefined, activarPagosMercadoPago: typeof activarPagosMercadoPago === 'function' ? activarPagosMercadoPago : undefined, osMpProp_: typeof osMpProp_ === 'function' ? osMpProp_ : undefined, osMpSet_: typeof osMpSet_ === 'function' ? osMpSet_ : undefined, osMpRefresh_: typeof osMpRefresh_ === 'function' ? osMpRefresh_ : undefined, osMpFetch_: typeof osMpFetch_ === 'function' ? osMpFetch_ : undefined, osMpJson_: typeof osMpJson_ === 'function' ? osMpJson_ : undefined, osMpMeId_: typeof osMpMeId_ === 'function' ? osMpMeId_ : undefined, osMpSaveToken_: typeof osMpSaveToken_ === 'function' ? osMpSaveToken_ : undefined, osMpShift_: typeof osMpShift_ === 'function' ? osMpShift_ : undefined, osMpNum_: typeof osMpNum_ === 'function' ? osMpNum_ : undefined, osCsv_: typeof osCsv_ === 'function' ? osCsv_ : undefined, osMpPaymentEvent_: typeof osMpPaymentEvent_ === 'function' ? osMpPaymentEvent_ : undefined, osMpReportRows_: typeof osMpReportRows_ === 'function' ? osMpReportRows_ : undefined, osMpRepTime_: typeof osMpRepTime_ === 'function' ? osMpRepTime_ : undefined, osMpAccount_: typeof osMpAccount_ === 'function' ? osMpAccount_ : undefined, osMpFin_: typeof osMpFin_ === 'function' ? osMpFin_ : undefined, osMpIndex_: typeof osMpIndex_ === 'function' ? osMpIndex_ : undefined, osMpLastDay_: typeof osMpLastDay_ === 'function' ? osMpLastDay_ : undefined, osMpWrite_: typeof osMpWrite_ === 'function' ? osMpWrite_ : undefined, osMpPasted_: typeof osMpPasted_ === 'function' ? osMpPasted_ : undefined, osMpApply_: typeof osMpApply_ === 'function' ? osMpApply_ : undefined, osMpSearchRange_: typeof osMpSearchRange_ === 'function' ? osMpSearchRange_ : undefined, osMpBegin_: typeof osMpBegin_ === 'function' ? osMpBegin_ : undefined, osMpStart_: typeof osMpStart_ === 'function' ? osMpStart_ : undefined, osMpCheck_: typeof osMpCheck_ === 'function' ? osMpCheck_ : undefined, osMpSync_: typeof osMpSync_ === 'function' ? osMpSync_ : undefined, sincronizarMercadoPagoAuto: typeof sincronizarMercadoPagoAuto === 'function' ? sincronizarMercadoPagoAuto : undefined, activarSyncMercadoPago: typeof activarSyncMercadoPago === 'function' ? activarSyncMercadoPago : undefined, osContributions_: typeof osContributions_ === 'function' ? osContributions_ : undefined, limpiarFichasDuplicadas: typeof limpiarFichasDuplicadas === 'function' ? limpiarFichasDuplicadas : undefined, ocQuickRow_: typeof ocQuickRow_ === 'function' ? ocQuickRow_ : undefined, ocQuickEdit_: typeof ocQuickEdit_ === 'function' ? ocQuickEdit_ : undefined, ocQuickVoid_: typeof ocQuickVoid_ === 'function' ? ocQuickVoid_ : undefined, ocLiqExtra_: typeof ocLiqExtra_ === 'function' ? ocLiqExtra_ : undefined, ocLiqEnsure_: typeof ocLiqEnsure_ === 'function' ? ocLiqEnsure_ : undefined, ocLiqTable_: typeof ocLiqTable_ === 'function' ? ocLiqTable_ : undefined, ocLiqPeriod_: typeof ocLiqPeriod_ === 'function' ? ocLiqPeriod_ : undefined, ocLiqPersona_: typeof ocLiqPersona_ === 'function' ? ocLiqPersona_ : undefined, ocLiqComp_: typeof ocLiqComp_ === 'function' ? ocLiqComp_ : undefined, ocLiqRow_: typeof ocLiqRow_ === 'function' ? ocLiqRow_ : undefined, ocLiqData_: typeof ocLiqData_ === 'function' ? ocLiqData_ : undefined, ocLiqStamp_: typeof ocLiqStamp_ === 'function' ? ocLiqStamp_ : undefined, ocLiqId_: typeof ocLiqId_ === 'function' ? ocLiqId_ : undefined, ocLiqSave_: typeof ocLiqSave_ === 'function' ? ocLiqSave_ : undefined, ocLiqSeed_: typeof ocLiqSeed_ === 'function' ? ocLiqSeed_ : undefined, ocLiqVoid_: typeof ocLiqVoid_ === 'function' ? ocLiqVoid_ : undefined, ocLiqAllocate_: typeof ocLiqAllocate_ === 'function' ? ocLiqAllocate_ : undefined, ocRrhhDate_: typeof ocRrhhDate_ === 'function' ? ocRrhhDate_ : undefined, ocRrhhNum_: typeof ocRrhhNum_ === 'function' ? ocRrhhNum_ : undefined, ocRrhhSave_: typeof ocRrhhSave_ === 'function' ? ocRrhhSave_ : undefined, ocRrhhEvent_: typeof ocRrhhEvent_ === 'function' ? ocRrhhEvent_ : undefined, ocRrhhVoid_: typeof ocRrhhVoid_ === 'function' ? ocRrhhVoid_ : undefined, ocSociosExtra_: typeof ocSociosExtra_ === 'function' ? ocSociosExtra_ : undefined, ocSociosEnsure_: typeof ocSociosEnsure_ === 'function' ? ocSociosEnsure_ : undefined, ocSociosList_: typeof ocSociosList_ === 'function' ? ocSociosList_ : undefined, ocNegocio_: typeof ocNegocio_ === 'function' ? ocNegocio_ : undefined, ocSettings_: typeof ocSettings_ === 'function' ? ocSettings_ : undefined, ocSaveSettings_: typeof ocSaveSettings_ === 'function' ? ocSaveSettings_ : undefined, ocMovOwn_: typeof ocMovOwn_ === 'function' ? ocMovOwn_ : undefined, ocMovCanEdit_: typeof ocMovCanEdit_ === 'function' ? ocMovCanEdit_ : undefined, ocMovEdit_: typeof ocMovEdit_ === 'function' ? ocMovEdit_ : undefined, ocMovVoid_: typeof ocMovVoid_ === 'function' ? ocMovVoid_ : undefined, ocIsJT_: typeof ocIsJT_ === 'function' ? ocIsJT_ : undefined, ocSessionGuard_: typeof ocSessionGuard_ === 'function' ? ocSessionGuard_ : undefined, ocMovSplit_: typeof ocMovSplit_ === 'function' ? ocMovSplit_ : undefined, ocMovUnsplit_: typeof ocMovUnsplit_ === 'function' ? ocMovUnsplit_ : undefined, ocExtrasExtra_: typeof ocExtrasExtra_ === 'function' ? ocExtrasExtra_ : undefined, ocCartolaExtra_: typeof ocCartolaExtra_ === 'function' ? ocCartolaExtra_ : undefined, ocCartolaFingerprint_: typeof ocCartolaFingerprint_ === 'function' ? ocCartolaFingerprint_ : undefined, ocCartolaValidate_: typeof ocCartolaValidate_ === 'function' ? ocCartolaValidate_ : undefined, ocCartolaImport_: typeof ocCartolaImport_ === 'function' ? ocCartolaImport_ : undefined, ocMpActivityValidate_: typeof ocMpActivityValidate_ === 'function' ? ocMpActivityValidate_ : undefined, ocMpActivityMatch_: typeof ocMpActivityMatch_ === 'function' ? ocMpActivityMatch_ : undefined, ocMpActivityImport_: typeof ocMpActivityImport_ === 'function' ? ocMpActivityImport_ : undefined, ocCartolaSlim_: typeof ocCartolaSlim_ === 'function' ? ocCartolaSlim_ : undefined, ocCartolaVoid_: typeof ocCartolaVoid_ === 'function' ? ocCartolaVoid_ : undefined, ajustarCuentasScotiabank: typeof ajustarCuentasScotiabank === 'function' ? ajustarCuentasScotiabank : undefined, diagnosticarCartolas: typeof diagnosticarCartolas === 'function' ? diagnosticarCartolas : undefined, diagnosticarValidacionesMovimientos: typeof diagnosticarValidacionesMovimientos === 'function' ? diagnosticarValidacionesMovimientos : undefined, money: typeof money === 'function' ? money : undefined, short: typeof short === 'function' ? short : undefined, defaults: typeof defaults === 'function' ? defaults : undefined, normalize: typeof normalize === 'function' ? normalize : undefined, due: typeof due === 'function' ? due : undefined, dueMensual: typeof dueMensual === 'function' ? dueMensual : undefined, nextRunMensual: typeof nextRunMensual === 'function' ? nextRunMensual : undefined, nextRun: typeof nextRun === 'function' ? nextRun : undefined, prepare: typeof prepare === 'function' ? prepare : undefined, core: typeof core === 'function' ? core : undefined, periodOf: typeof periodOf === 'function' ? periodOf : undefined, cashOf: typeof cashOf === 'function' ? cashOf : undefined, flows: typeof flows === 'function' ? flows : undefined, salesOf: typeof salesOf === 'function' ? salesOf : undefined, compute: typeof compute === 'function' ? compute : undefined, delta: typeof delta === 'function' ? delta : undefined, kpi: typeof kpi === 'function' ? kpi : undefined, legend: typeof legend === 'function' ? legend : undefined, columns: typeof columns === 'function' ? columns : undefined, hbar: typeof hbar === 'function' ? hbar : undefined, chip: typeof chip === 'function' ? chip : undefined, semaforo: typeof semaforo === 'function' ? semaforo : undefined, flujo: typeof flujo === 'function' ? flujo : undefined, ventas: typeof ventas === 'function' ? ventas : undefined, caja: typeof caja === 'function' ? caja : undefined, inventario: typeof inventario === 'function' ? inventario : undefined, precios: typeof precios === 'function' ? precios : undefined, capital: typeof capital === 'function' ? capital : undefined, gastos: typeof gastos === 'function' ? gastos : undefined, headline: typeof headline === 'function' ? headline : undefined, render: typeof render === 'function' ? render : undefined, text: typeof text === 'function' ? text : undefined, build: typeof build === 'function' ? build : undefined, ocMailExtra_: typeof ocMailExtra_ === 'function' ? ocMailExtra_ : undefined, ocMailBuild_: typeof ocMailBuild_ === 'function' ? ocMailBuild_ : undefined, ocMailBuildNow_: typeof ocMailBuildNow_ === 'function' ? ocMailBuildNow_ : undefined, ocMailEnSupabase_: typeof ocMailEnSupabase_ === 'function' ? ocMailEnSupabase_ : undefined, ocMailProps_: typeof ocMailProps_ === 'function' ? ocMailProps_ : undefined, ocMailJson_: typeof ocMailJson_ === 'function' ? ocMailJson_ : undefined, ocMailConfig_: typeof ocMailConfig_ === 'function' ? ocMailConfig_ : undefined, ocMailNow_: typeof ocMailNow_ === 'function' ? ocMailNow_ : undefined, ocMailTrigger_: typeof ocMailTrigger_ === 'function' ? ocMailTrigger_ : undefined, ocMailEnsureTrigger_: typeof ocMailEnsureTrigger_ === 'function' ? ocMailEnsureTrigger_ : undefined, ocMailState_: typeof ocMailState_ === 'function' ? ocMailState_ : undefined, ocMailSave_: typeof ocMailSave_ === 'function' ? ocMailSave_ : undefined, ocMailActorEmail_: typeof ocMailActorEmail_ === 'function' ? ocMailActorEmail_ : undefined, ocMailSendNow_: typeof ocMailSendNow_ === 'function' ? ocMailSendNow_ : undefined, ocMailDeliver_: typeof ocMailDeliver_ === 'function' ? ocMailDeliver_ : undefined, enviarCorreosProgramados: typeof enviarCorreosProgramados === 'function' ? enviarCorreosProgramados : undefined, activarCorreosSemanales: typeof activarCorreosSemanales === 'function' ? activarCorreosSemanales : undefined, probarCorreoSemanal: typeof probarCorreoSemanal === 'function' ? probarCorreoSemanal : undefined, ocMailRedirect_: typeof ocMailRedirect_ === 'function' ? ocMailRedirect_ : undefined, ocIntegraciones_: typeof ocIntegraciones_ === 'function' ? ocIntegraciones_ : undefined, ocMailChannels_: typeof ocMailChannels_ === 'function' ? ocMailChannels_ : undefined, ocMailGmailCola_: typeof ocMailGmailCola_ === 'function' ? ocMailGmailCola_ : undefined, ocMailLarkInfo_: typeof ocMailLarkInfo_ === 'function' ? ocMailLarkInfo_ : undefined, ocLarkGet_: typeof ocLarkGet_ === 'function' ? ocLarkGet_ : undefined, ocLarkPut_: typeof ocLarkPut_ === 'function' ? ocLarkPut_ : undefined, ocLarkHosts_: typeof ocLarkHosts_ === 'function' ? ocLarkHosts_ : undefined, ocLarkSave_: typeof ocLarkSave_ === 'function' ? ocLarkSave_ : undefined, ocLarkStart_: typeof ocLarkStart_ === 'function' ? ocLarkStart_ : undefined, ocLarkToken_: typeof ocLarkToken_ === 'function' ? ocLarkToken_ : undefined, ocMailCallback_: typeof ocMailCallback_ === 'function' ? ocMailCallback_ : undefined, ocMailPage_: typeof ocMailPage_ === 'function' ? ocMailPage_ : undefined, ocLarkAccess_: typeof ocLarkAccess_ === 'function' ? ocLarkAccess_ : undefined, ocLarkSend_: typeof ocLarkSend_ === 'function' ? ocLarkSend_ : undefined, osWebAutos_: typeof osWebAutos_ === 'function' ? osWebAutos_ : undefined, osWebCar_: typeof osWebCar_ === 'function' ? osWebCar_ : undefined, osWebMatch_: typeof osWebMatch_ === 'function' ? osWebMatch_ : undefined, osWebFetch_: typeof osWebFetch_ === 'function' ? osWebFetch_ : undefined, osWebEnsure_: typeof osWebEnsure_ === 'function' ? osWebEnsure_ : undefined, revisarInventarioOficial: typeof revisarInventarioOficial === 'function' ? revisarInventarioOficial : undefined, osOficial_: typeof osOficial_ === 'function' ? osOficial_ : undefined, ocOwnTransferText_: typeof ocOwnTransferText_ === 'function' ? ocOwnTransferText_ : undefined, ocAutoTransferMarks_: typeof ocAutoTransferMarks_ === 'function' ? ocAutoTransferMarks_ : undefined, ocAutoTransfers_: typeof ocAutoTransfers_ === 'function' ? ocAutoTransfers_ : undefined, detectarTransferenciasPropias: typeof detectarTransferenciasPropias === 'function' ? detectarTransferenciasPropias : undefined, ocMergeVehicle_: typeof ocMergeVehicle_ === 'function' ? ocMergeVehicle_ : undefined, carCash: typeof carCash === 'function' ? carCash : undefined, carResult: typeof carResult === 'function' ? carResult : undefined, monthly: typeof monthly === 'function' ? monthly : undefined, breakeven: typeof breakeven === 'function' ? breakeven : undefined, stock: typeof stock === 'function' ? stock : undefined, recordPrices: typeof recordPrices === 'function' ? recordPrices : undefined, consignment: typeof consignment === 'function' ? consignment : undefined, ruleMatches: typeof ruleMatches === 'function' ? ruleMatches : undefined, resolveConcept: typeof resolveConcept === 'function' ? resolveConcept : undefined, progress: typeof progress === 'function' ? progress : undefined, commissions: typeof commissions === 'function' ? commissions : undefined, channelSpend: typeof channelSpend === 'function' ? channelSpend : undefined, taxCalendar: typeof taxCalendar === 'function' ? taxCalendar : undefined, cashPlan: typeof cashPlan === 'function' ? cashPlan : undefined, setup: typeof setup === 'function' ? setup : undefined, reset: typeof reset === 'function' ? reset : undefined, markup: typeof markup === 'function' ? markup : undefined, mount: typeof mount === 'function' ? mount : undefined, draw: typeof draw === 'function' ? draw : undefined, viewCars: typeof viewCars === 'function' ? viewCars : undefined, viewMonth: typeof viewMonth === 'function' ? viewMonth : undefined, summaryCard: typeof summaryCard === 'function' ? summaryCard : undefined, viewStock: typeof viewStock === 'function' ? viewStock : undefined, viewConsign: typeof viewConsign === 'function' ? viewConsign : undefined, ownerDialog: typeof ownerDialog === 'function' ? ownerDialog : undefined, printConsign: typeof printConsign === 'function' ? printConsign : undefined, viewRules: typeof viewRules === 'function' ? viewRules : undefined, ruleDialog: typeof ruleDialog === 'function' ? ruleDialog : undefined, viewComm: typeof viewComm === 'function' ? viewComm : undefined, commDialog: typeof commDialog === 'function' ? commDialog : undefined, viewChannels: typeof viewChannels === 'function' ? viewChannels : undefined, viewTaxes: typeof viewTaxes === 'function' ? viewTaxes : undefined, planDefaults: typeof planDefaults === 'function' ? planDefaults : undefined, viewFlow: typeof viewFlow === 'function' ? viewFlow : undefined, viewPersonal: typeof viewPersonal === 'function' ? viewPersonal : undefined, confirmInline: typeof confirmInline === 'function' ? confirmInline : undefined, engines: typeof engines === 'function' ? engines : undefined, level: typeof level === 'function' ? level : undefined, cuentas: typeof cuentas === 'function' ? cuentas : undefined, sinAsignar: typeof sinAsignar === 'function' ? sinAsignar : undefined, rotacion: typeof rotacion === 'function' ? rotacion : undefined, bruto: typeof bruto === 'function' ? bruto : undefined, computeSemanal: typeof computeSemanal === 'function' ? computeSemanal : undefined, computeMensual: typeof computeMensual === 'function' ? computeMensual : undefined, card: typeof card === 'function' ? card : undefined, bar: typeof bar === 'function' ? bar : undefined, shell: typeof shell === 'function' ? shell : undefined, footer: typeof footer === 'function' ? footer : undefined, hero: typeof hero === 'function' ? hero : undefined, wAlertas: typeof wAlertas === 'function' ? wAlertas : undefined, wCuentas: typeof wCuentas === 'function' ? wCuentas : undefined, wAsignar: typeof wAsignar === 'function' ? wAsignar : undefined, wRotacion: typeof wRotacion === 'function' ? wRotacion : undefined, wFichas: typeof wFichas === 'function' ? wFichas : undefined, wSemana: typeof wSemana === 'function' ? wSemana : undefined, wVentas: typeof wVentas === 'function' ? wVentas : undefined, wCaja: typeof wCaja === 'function' ? wCaja : undefined, renderSemanal: typeof renderSemanal === 'function' ? renderSemanal : undefined, mCierre: typeof mCierre === 'function' ? mCierre : undefined, mResultado: typeof mResultado === 'function' ? mResultado : undefined, mVentas: typeof mVentas === 'function' ? mVentas : undefined, mGastos: typeof mGastos === 'function' ? mGastos : undefined, mFlujo: typeof mFlujo === 'function' ? mFlujo : undefined, mStock: typeof mStock === 'function' ? mStock : undefined, mCapital: typeof mCapital === 'function' ? mCapital : undefined, mHistoria: typeof mHistoria === 'function' ? mHistoria : undefined, mCompromisos: typeof mCompromisos === 'function' ? mCompromisos : undefined, divergente: typeof divergente === 'function' ? divergente : undefined, agrupadas: typeof agrupadas === 'function' ? agrupadas : undefined, cascada: typeof cascada === 'function' ? cascada : undefined, comparativo: typeof comparativo === 'function' ? comparativo : undefined, analisis: typeof analisis === 'function' ? analisis : undefined, mKpis: typeof mKpis === 'function' ? mKpis : undefined, mAnalisis: typeof mAnalisis === 'function' ? mAnalisis : undefined, mTendencia: typeof mTendencia === 'function' ? mTendencia : undefined, renderMensual: typeof renderMensual === 'function' ? renderMensual : undefined } };
}
export const FUNCIONES = ["inicializarDemo","inicializarProduccionVacia","estadoInicializacion","inicializarOC_","abrirPropio_","valorCelda_","letraOC_","descripcionCampo_","aplicarTipo_","proteger_","documentar_","leerOC_","actualizarReferenciasLibro_","reglasLibro_","refrescarReferenciasDemo","refrescarReferenciasProduccion","refrescarOC_","validarDemo","validarProduccion","validarDatosOC_","columnaOC_","formulaOC_","add","demoId","makeDemo","reconcile","position","scenario","analyze","reports","analytics","doGet","doPost","ocJson_","ocProperty_","ocTable_","ocProd_","ocActor_","ocConcept_","ocInventory_","ocMovement_","ocAccounts_","ocBootstrap_","ocAccountsCached_","ocValidateConcept_","ocLiteral_","ocCellValue_","ocPatchRow_","ocCellOut_","ocClassify_","ocSaveConcept_","comprobarConexionCaja","revisarEstructuraCaja","prepararEstructuraCaja","osHeaders_","osTable_","osDate_","osClean_","osRows_","osFinance_","osData_","osEnsure_","prepararSistemaOportunicars","osAudit_","osSave_","osAccountSave_","osDirection_","prepararAjustesFinancieros","osClaxo_","sincronizarStockClaxo","activarSincronizacionClaxo","osClassifyLinks_","osMoney_","osBankDate_","osNormalizeBank_","osHash_","osImport_","configurarSistema","migrarSistemaDefinitivo","actualizarReportesSistema","activarActualizacionesSistema","finalizarYVerificarSistema","diagnosticarValidacionesStock","actualizarValidacionesSistema","prepararEntradasBancos","importarHojasBancos","actualizarSistemaV4","poblarFuentesBancariasExistentes","gross","unclassified","fixedFromCaja","carExpenses","reconcileAccount","osSlim_","osLoad_","osInventory_","probarCarga","osMpHeaders_","osMpDay_","osMpMe_","osMpDirection_","completarFechasMercadoPago","completarDireccionesMercadoPago","diagnosticoAutos","diagnosticoVinculos","ocExtra_","ocToday_","ocIsCash_","ocMovRow_","ocBump_","ocSlimMov_","ocQuickData_","ocConfirmAmount_","ocQuickValidate_","ocQuick_","ocQuickMatch_","ocUnassign_","ocFlipDirection_","fijarSaldosIniciales","ocIsAdminUser_","ocManualValidate_","ocManualAdd_","ocManualVoid_","osMpProfile_","osMpRow_","osMpSearch_","osMpPull_","traerPagosMercadoPago","osMpDirections_","activarPagosMercadoPago","osMpProp_","osMpSet_","osMpRefresh_","osMpFetch_","osMpJson_","osMpMeId_","osMpSaveToken_","osMpShift_","osMpNum_","osCsv_","osMpPaymentEvent_","osMpReportRows_","osMpRepTime_","osMpAccount_","osMpFin_","osMpIndex_","osMpLastDay_","osMpWrite_","osMpPasted_","osMpApply_","osMpSearchRange_","osMpBegin_","osMpStart_","osMpCheck_","osMpSync_","sincronizarMercadoPagoAuto","activarSyncMercadoPago","osContributions_","limpiarFichasDuplicadas","ocQuickRow_","ocQuickEdit_","ocQuickVoid_","ocLiqExtra_","ocLiqEnsure_","ocLiqTable_","ocLiqPeriod_","ocLiqPersona_","ocLiqComp_","ocLiqRow_","ocLiqData_","ocLiqStamp_","ocLiqId_","ocLiqSave_","ocLiqSeed_","ocLiqVoid_","ocLiqAllocate_","ocRrhhDate_","ocRrhhNum_","ocRrhhSave_","ocRrhhEvent_","ocRrhhVoid_","ocSociosExtra_","ocSociosEnsure_","ocSociosList_","ocNegocio_","ocSettings_","ocSaveSettings_","ocMovOwn_","ocMovCanEdit_","ocMovEdit_","ocMovVoid_","ocIsJT_","ocSessionGuard_","ocMovSplit_","ocMovUnsplit_","ocExtrasExtra_","ocCartolaExtra_","ocCartolaFingerprint_","ocCartolaValidate_","ocCartolaImport_","ocMpActivityValidate_","ocMpActivityMatch_","ocMpActivityImport_","ocCartolaSlim_","ocCartolaVoid_","ajustarCuentasScotiabank","diagnosticarCartolas","diagnosticarValidacionesMovimientos","money","short","defaults","normalize","due","dueMensual","nextRunMensual","nextRun","prepare","core","periodOf","cashOf","flows","salesOf","compute","delta","kpi","legend","columns","hbar","chip","semaforo","flujo","ventas","caja","inventario","precios","capital","gastos","headline","render","text","build","ocMailExtra_","ocMailBuild_","ocMailBuildNow_","ocMailEnSupabase_","ocMailProps_","ocMailJson_","ocMailConfig_","ocMailNow_","ocMailTrigger_","ocMailEnsureTrigger_","ocMailState_","ocMailSave_","ocMailActorEmail_","ocMailSendNow_","ocMailDeliver_","enviarCorreosProgramados","activarCorreosSemanales","probarCorreoSemanal","ocMailRedirect_","ocIntegraciones_","ocMailChannels_","ocMailGmailCola_","ocMailLarkInfo_","ocLarkGet_","ocLarkPut_","ocLarkHosts_","ocLarkSave_","ocLarkStart_","ocLarkToken_","ocMailCallback_","ocMailPage_","ocLarkAccess_","ocLarkSend_","osWebAutos_","osWebCar_","osWebMatch_","osWebFetch_","osWebEnsure_","revisarInventarioOficial","osOficial_","ocOwnTransferText_","ocAutoTransferMarks_","ocAutoTransfers_","detectarTransferenciasPropias","ocMergeVehicle_","carCash","carResult","monthly","breakeven","stock","recordPrices","consignment","ruleMatches","resolveConcept","progress","commissions","channelSpend","taxCalendar","cashPlan","setup","reset","markup","mount","draw","viewCars","viewMonth","summaryCard","viewStock","viewConsign","ownerDialog","printConsign","viewRules","ruleDialog","viewComm","commDialog","viewChannels","viewTaxes","planDefaults","viewFlow","viewPersonal","confirmInline","engines","level","cuentas","sinAsignar","rotacion","bruto","computeSemanal","computeMensual","card","bar","shell","footer","hero","wAlertas","wCuentas","wAsignar","wRotacion","wFichas","wSemana","wVentas","wCaja","renderSemanal","mCierre","mResultado","mVentas","mGastos","mFlujo","mStock","mCapital","mHistoria","mCompromisos","divergente","agrupadas","cascada","comparativo","analisis","mKpis","mAnalisis","mTendencia","renderMensual"];
