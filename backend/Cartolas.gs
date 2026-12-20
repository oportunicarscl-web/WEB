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

// ---- Transferencias entre cuentas propias: se detectan solas ----
// Regla: la contraparte del movimiento es Oportuni Cars (nombre o RUT 78.331.651-K), sin contar el «desde OPORTUNI CARS SPA, 078331651K»
// que BICE pone como origen en todas las transferencias salientes. Si se encuentra, también se marca su contraparte en la otra cuenta
// propia (mismo monto, sentido contrario, ±3 días, sin concepto). Solo toca movimientos sin concepto; nunca reclasifica lo ya asignado.
function ocOwnTransferText_(d){const s=String(d||'').replace(/desde\s+OPORTUNI\s+CARS\s+SPA\.?,?\s*0?78\.?331\.?651-?K/ig,' ');return /oportuni\s*cars|78\.?331\.?651-?k/i.test(s);}
function ocAutoTransfers_(actor){
 actor=actor||{id:'SISTEMA_TRANSFERENCIAS'};
 const cs=ocTable_('OC_MAESTROS_ID','CONCEPTOS_CAJA').rows.filter(c=>c.concepto_id==='TRANSFERENCIA'&&c.habilitado==='SI');if(cs.length!==1)return {marcados:0,ids:[]};
 const c=ocConcept_(cs[0]),fin=ocTable_('OC_FINANZAS_ID','MOVIMIENTOS_BANCARIOS');
 const day=r=>Date.parse(osDate_(osClean_(r).fecha_operacion)||'');
 const free=fin.rows.filter(r=>ocProd_(r)&&!String(r.concepto_id||'').trim()&&['ENTRADA','SALIDA'].indexOf(r.direccion)>=0&&Number(r.monto)>0);
 const mark={},seeds=free.filter(r=>ocOwnTransferText_(r.descripcion));
 seeds.forEach(r=>{mark[r.movimiento_id]=r;});
 seeds.forEach(a=>{const da=day(a);const b=free.find(x=>!mark[x.movimiento_id]&&x.cuenta_id!==a.cuenta_id&&x.direccion!==a.direccion&&Number(x.monto)===Number(a.monto)&&Math.abs(day(x)-da)<=3*864e5);if(b)mark[b.movimiento_id]=b;});
 const ids=Object.keys(mark);
 ids.forEach(id=>{const r=mark[id];ocPatchRow_(fin,r._row,ocBump_(r,actor,{concepto_id:c.id,concepto_nombre:c.name,concepto_version:c.version,categoria:c.category,naturaleza:c.nature,tipo_costo:c.cost,recurrente:c.recurring?'SI':'NO',operacion_auto:'',vehiculo_id:'',estado_clasificacion:'CLASIFICADO'}));});
 if(ids.length&&typeof osAudit_==='function')osAudit_(actor,'TRANSFERENCIA_AUTOMATICA','MOVIMIENTOS_BANCARIOS',ids.join(',').slice(0,900),{marcados:ids.length});
 return {marcados:ids.length,ids:ids};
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
