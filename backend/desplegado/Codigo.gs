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
