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
