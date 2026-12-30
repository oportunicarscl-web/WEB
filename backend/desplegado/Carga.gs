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
