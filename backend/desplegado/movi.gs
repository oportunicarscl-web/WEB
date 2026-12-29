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

