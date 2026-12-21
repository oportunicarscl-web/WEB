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
