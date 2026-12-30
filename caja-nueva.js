(function(root){
'use strict';
// Caja cuadrada: desde la fecha de arranque cada cuenta parte de un saldo inicial y solo mueven el saldo los movimientos completos
// (fecha, ingreso/egreso, importe confirmado, concepto y, si es de auto, el auto). Lo anterior vive en la Caja histórica.
const ENT='ENTRADA',SAL='SALIDA';
const dirOk=m=>[ENT,SAL].includes(m.direction)&&!m.directionInferred;
const carOk=m=>!m.classification?.vehicleOperation||!!m.classification.vehicleId;
const isQuickOpen=m=>m.source==='ATAJO'&&!m.confirmed;
function missing(m){
 const out=[];
 if(!m.date)out.push('Fecha');
 if(!dirOk(m))out.push('Ingreso o egreso');
 if(!m.classification)out.push('Concepto');else if(!carOk(m))out.push('Auto');
 if(!Number.isFinite(m.amount)||!m.confirmed)out.push('Importe');
 return out;
}
const isComplete=m=>missing(m).length===0;
const signed=m=>(m.direction===ENT?1:-1)*m.amount;
const isNew=(m,start)=>!!m.date&&m.date>start;
const inRange=(m,start,mode)=>mode==='hist'?(!m.date||m.date<=start):isNew(m,start);
// Saldo de cada cuenta y saldo corrido después de cada movimiento completo (en orden de fecha).
function balances(accounts,movements,start,mode){
 const out={};
 accounts.forEach(a=>{
  const hist=mode==='hist',cut=hist?start:(a.cut||start);
  const rows=movements.map((m,i)=>({m,i})).filter(({m})=>m.accountId===a.id&&inRange(m,cut,mode)&&isComplete(m)).sort((x,y)=>x.m.date.localeCompare(y.m.date)||x.i-y.i);
  const running={};let acc=hist?0:a.opening;
  rows.forEach(({m})=>{if(acc!==null){acc+=signed(m);running[m.id]=acc;}});
  const pending=movements.filter(m=>m.accountId===a.id&&inRange(m,cut,mode)&&!isComplete(m)&&!isQuickOpen(m));
  out[a.id]={opening:a.opening,computed:acc,running,pending:{count:pending.length,sum:pending.reduce((s,m)=>s+(Number.isFinite(m.amount)?m.amount:0),0)}};
 });
 return out;
}
// Segundo factor: saldo inicial + TODOS los movimientos desde el corte (completos o no), para cruzarlo con el saldo real del banco/Mercado Pago.
function movementBalance(a,movements,start){
 if(a.opening===null||a.opening===undefined)return null;
 const cut=a.cut||start;let acc=a.opening,n=0,skipped=0;
 movements.filter(m=>m.accountId===a.id&&isNew(m,cut)).forEach(m=>{
  if((m.direction!==ENT&&m.direction!==SAL)||!Number.isFinite(m.amount)){skipped++;return;}
  acc+=m.direction===ENT?m.amount:-m.amount;n++;
 });
 return {value:acc,count:n,skipped};
}
const dayDiff=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
// Gasto registrado por atajo ↔ movimiento que llegó del banco o Mercado Pago: misma cuenta, importe y dirección, fecha cercana.
function findMatches(list){
 const used=new Set(),out=[];
 for(const q of list.filter(isQuickOpen)){
  const near=list.filter(x=>x.source!=='ATAJO'&&!x.classification&&!used.has(x.id)&&x.accountId===q.accountId&&x.amount===q.amount&&(!x.direction||x.direction===q.direction)&&x.date&&q.date&&dayDiff(x.date,q.date)>=-1&&dayDiff(x.date,q.date)<=5)
   .sort((a,b)=>Math.abs(dayDiff(a.date,q.date))-Math.abs(dayDiff(b.date,q.date)));
  if(near[0]){used.add(near[0].id);out.push({quick:q,target:near[0]});}
 }
 return out;
}
// ---------- Caja histórica por mes ----------
const monthOf=d=>String(d||'').slice(0,7);
const monthEnd=ym=>{const y=Number(ym.slice(0,4)),m=Number(ym.slice(5,7));return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);};
// Saldo de partida de la cartola (antes de su primera línea) y saldo real al cierre de un día, a partir de saldo_cartola.
function cartolaRows(a,movements){return movements.map((m,i)=>({m,i})).filter(({m})=>m.accountId===a.id&&m.date&&Number.isFinite(m.bankBalance)&&Number.isFinite(m.amount)&&(m.direction===ENT||m.direction===SAL)).sort((x,y)=>x.m.date.localeCompare(y.m.date)||x.i-y.i).map(x=>x.m);}
function cartolaOpening(rows){if(!rows.length)return null;const day=rows[0].date,same=rows.filter(m=>m.date===day),after=new Set(same.map(m=>m.bankBalance));
 const firsts=same.filter(m=>!after.has(m.bankBalance-signed(m)));const f=firsts[0]||same[0];return f.bankBalance-signed(f);}
function cartolaAt(rows,end){const prior=rows.filter(m=>m.date<=end);if(!prior.length)return rows.length?cartolaOpening(rows):null;
 const day=prior[prior.length-1].date,same=prior.filter(m=>m.date===day),prev=new Set(same.map(m=>m.bankBalance-signed(m)));
 const last=same.filter(m=>!prev.has(m.bankBalance));return (last[last.length-1]||same[same.length-1]).bankBalance;}
// Por cuenta, al cierre de un mes (o del corte): saldo calculado con lo completo, saldo real al que hay que llegar y lo pendiente del mes.
function histMonth(a,movements,ym,start){
 const end=ym?(monthEnd(ym)<start?monthEnd(ym):start):start,rows=cartolaRows(a,movements),from=ym?ym+'-01':'';
 // Cada mes se cierra solo: parte del saldo real de la cartola al cierre del mes anterior (si la hay), así un mes previo incompleto no lo arrastra.
 const prevReal=ym&&rows.length&&rows[0].date<from?cartolaAt(rows,(()=>{const d=new Date(from+'T00:00:00Z');d.setUTCDate(0);return d.toISOString().slice(0,10);})()):null;
 const base=prevReal!==null?prevReal:(rows.length?cartolaOpening(rows):0);
 const upto=movements.filter(m=>m.accountId===a.id&&m.date&&m.date<=end&&(prevReal===null||m.date>=from));
 const computed=base+upto.filter(isComplete).reduce((s,m)=>s+signed(m),0);
 const target=end===start&&a.opening!==null&&a.opening!==undefined?a.opening:(rows.length&&(rows[rows.length-1].date>end||monthOf(rows[rows.length-1].date)===monthOf(end))&&rows[0].date<=end?cartolaAt(rows,end):null);
 const inMonth=movements.filter(m=>m.accountId===a.id&&(ym?monthOf(m.date)===ym:(!m.date||m.date<=start)));
 const pend=inMonth.filter(m=>!isComplete(m)&&!isQuickOpen(m));
 return {end,computed,target,gap:target===null?null:target-computed,pending:{count:pend.length,sum:pend.reduce((s,m)=>s+(Number.isFinite(m.amount)?m.amount:0),0)},n:inMonth.length};
}
const api={missing,isComplete,balances,findMatches,isNew,inRange,movementBalance,histMonth,cartolaAt,cartolaOpening,cartolaRows,monthEnd};
if(typeof module!=='undefined')module.exports=api;
if(!root.document)return;

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number.isFinite(n)?new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n):'—';
const fmtDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v.slice(8,10)+'-'+v.slice(5,7)+'-'+v.slice(0,4):'Sin fecha';
let s,config,start,matched=false,mode='nueva';
function reset(){s=null;config=null;matched=false;document.querySelectorAll('[data-cn-dialog]').forEach(d=>d.remove());}
function setup(options={}){
 config=options;start=options.cashStart||'2026-10-15';matched=false;
 s={movements:(options.movements||[]).slice(),concepts:options.concepts||[],get inventory(){return typeof options.inventoryFn==='function'?options.inventoryFn():(options.inventory||[]);},tab:{nueva:'',hist:''},off:new Set(),sel:new Set(),bulk:{concept:'',car:''},editing:'',message:'',busy:false,checks:{},limit:80};
}
const snapshot=()=>s?{movements:s.movements,concepts:s.concepts}:null;
function replaceMovements(list){if(s)s.movements=list;}
function addMovements(list){if(!s)return;const ids=new Set(list.map(m=>m.id));s.movements=[...list,...s.movements.filter(m=>!ids.has(m.id))];}
function movementsBySource(src){return s?s.movements.filter(m=>m.source===src):[];}
function removeMovement(id){if(s)s.movements=s.movements.filter(m=>m.id!==id);}
const accountsInfo=()=>config?.accountsInfo?config.accountsInfo():[];
const carLabel=v=>[v.patente||'Sin patente',v.modelo].filter(Boolean).join(' · ');
function carIndex(){const seen={},map=new Map();s.inventory.forEach(v=>{let l=carLabel(v);if(seen[l])l+=' #'+v.id;seen[l]=1;map.set(l,v);});return map;}
// Acepta la etiqueta de la lista, la patente sola (con o sin guion/espacios) o un texto que identifique un único auto.
function carFind(text){const t=String(text||'').trim();if(!t)return null;const idx=carIndex();if(idx.has(t))return idx.get(t);const n=x=>String(x||'').toUpperCase().replace(/[^A-Z0-9]/g,'');const k=n(t.split('·')[0]);if(k.length>=5){const by=s.inventory.filter(v=>n(v.patente)===k);if(by.length===1)return by[0];}const low=t.toLowerCase(),hits=[...idx.entries()].filter(([l])=>l.toLowerCase().includes(low));return hits.length===1?hits[0][1]:null;}
function markup(m){mode=m==='hist'?'hist':'nueva';if(s){s.sel.clear();s.bulk={concept:'',car:''};}return '<section id="oc-caja-nueva" class="oc-card"></section>';}
function mount(parent){const el=parent.querySelector('#oc-caja-nueva');if(el&&s){draw(el);if(mode==='nueva')autoMatch(el);}}
function conceptsFor(m){return s.concepts.filter(c=>m.direction===ENT?['INGRESO','TRANSFERENCIA','APORTE_CAPITAL','PRESTAMO'].includes(c.nature):m.direction===SAL?c.nature!=='INGRESO':true);}
const realMp=a=>s&&s.mpBalance&&/mercado/i.test(a.name)?Number(s.mpBalance.saldo):null;
function totalLine(infos,bal){
 const shown=a=>/mercado/i.test(a.name)?(movementBalance(a,s.movements,start)||{}).value:bal[a.id]&&bal[a.id].computed,known=infos.filter(a=>!isOff(a.id)&&shown(a)!==null&&shown(a)!==undefined),total=known.reduce((t,a)=>t+shown(a),0);
 const sync=config.syncMercadoPago?`<button id="cn-mp" class="cn-sync${s.syncing?' spin':''}" title="Actualizar Mercado Pago" aria-label="Actualizar Mercado Pago" ${s.syncing?'disabled':''}>⟳</button>`:'';
 const mpBal=s.mpBalance&&s.mpBalance.at?`<small>${esc(fmtDate(String(s.mpBalance.at).slice(0,10)))} ${esc(String(s.mpBalance.at).slice(11,16))}</small>`:'';
 return `<p class="cn-total"><small>Saldo total</small> <strong>${known.length?money(total):'—'}</strong> ${sync} ${mpBal}</p>`;
}
async function syncMp(el){
 if(s.syncing)return;s.syncing=true;draw(el);
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 try{
  let r=await config.syncMercadoPago('iniciar'),added=r.agregados||0,done=r.completados||0,since=r.desde,hold=r.porLiberar||0,voided=r.anulados||0,bal=null,notes=[].concat(r.avisos||[]);
  for(let i=0;i<14&&r.fase==='reporte_pendiente';i++){
   s.message='Esperando el reporte de Mercado Pago ('+Math.min(100,(i+1)*7)+'%)…';draw(el);await wait(12000);
   r=await config.syncMercadoPago('revisar');added+=r.agregados||0;done+=r.completados||0;if(r.saldoMercadoPago)bal=r.saldoMercadoPago;if(r.avisos)notes=notes.concat(r.avisos);
  }
  s.movements=await config.reloadMovements();
  if(bal)s.mpBalance={saldo:bal.saldo,at:bal.at};
  s.message=(added?`Mercado Pago: ${added} movimiento${added===1?'':'s'} nuevo${added===1?'':'s'}`:'Mercado Pago al día')+(done?`, ${done} completado${done===1?'':'s'} (fecha o dirección)`:'')+(hold?` · ${hold} por liberar`:'')+(voided?` · ${voided} anulado${voided===1?'':'s'} (Mercado Pago los canceló)`:'')+(since?` · revisado desde ${fmtDate(since)}`:'')+'.'+(r.fase==='reporte_pendiente'?' El reporte de retiros y saldo aún no llega; aprieta de nuevo en unos minutos.':'')+(notes.length?' '+notes.join(' '):'');
 }catch(e){
  if(/^TOKEN:/.test(e.message)){s.message=e.message.replace(/^TOKEN:\s*/,'')+(config.isAdmin?'':' Pídele a Alex que registre el token.');if(config.isAdmin){s.syncing=false;draw(el);tokenDialog(el);return;}}
  else s.message=e.message;
 }
 s.syncing=false;draw(el);if(mode==='nueva')autoMatch(el);
}
function tokenDialog(el){
 const d=document.createElement('dialog');d.className='oc-dialog';d.dataset.cnDialog='';
 d.innerHTML=`<form><h2>Claves de Mercado Pago</h2><p><small>Se guardan solo en tu Google Apps Script; nunca vuelven a mostrarse. El Access Token es obligatorio; con Client ID y Secret el sistema renueva el token solo.</small></p><div class="oc-caja-form"><label>Access Token<input name="accessToken" type="password" autocomplete="off" required></label><label>Public Key (opcional)<input name="publicKey" autocomplete="off"></label><label>Client ID (opcional)<input name="clientId" autocomplete="off"></label><label>Client Secret (opcional)<input name="clientSecret" type="password" autocomplete="off"></label></div><p role="status"></p><button type="submit">Guardar y actualizar</button> <button type="button" id="cn-cancel">Cancelar</button></form>`;
 document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();d.querySelector('#cn-cancel').onclick=()=>d.close();
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const st=d.querySelector('[role=status]');st.textContent='Validando con Mercado Pago…';
  try{await config.saveMpToken(Object.fromEntries(new FormData(e.target)));d.close();if(el&&el.id==='oc-caja-nueva'){s.message='Token guardado.';draw(el);syncMp(el);}else alert('Claves guardadas.');}catch(err){st.textContent=err.message;}};
}
function movLine(a){
 if(!/mercado/i.test(a.name))return '';
 const mb=movementBalance(a,s.movements,start);if(!mb)return '';
 const real=realMp(a),diff=real===null?null:real-mb.value;
 return `<small class="cn-mov">Por movimientos desde ${esc(fmtDate(a.cut||start))}: <b>${money(mb.value)}</b> (${mb.count} mov.${mb.skipped?`, ${mb.skipped} sin dirección o importe`:''})${diff===null?'':` · diferencia con el real: <b class="${diff===0?'cn-ok':'cn-bad'}">${diff===0?'cuadra':money(diff)}</b>`}</small>`;
}
// Saldo de cada cuenta tal como lo muestra Caja y bancos: Mercado Pago = inicial + todos sus movimientos; el resto = inicial + movimientos completos.
function accountBalances(){
 if(!s)return [];
 const infos=accountsInfo(),bal=balances(infos,s.movements,start,'nueva');
 return infos.map(a=>{
  const b=bal[a.id]||{},mp=/mercado/i.test(a.name),mb=mp?movementBalance(a,s.movements,start):null;
  const value=mp?(mb?mb.value:null):(b.computed===undefined?null:b.computed);
  return {id:a.id,name:a.name,opening:a.opening,cut:a.cut||start,value,pending:b.pending||{count:0,sum:0}};
 });
}
// Cuentas que nacen con la caja cuadrada: no se muestran en Caja histórica.
const HIST_HIDDEN=/^(security empresa|banco (de )?chile|bice|banco bice)$/i;
const isOff=id=>!!(s&&s.off&&s.off.has(String(id)));
const cardAttr=a=>`class="cn-card ${isOff(a.id)?'cn-off':'cn-sel'}" data-acc="${esc(a.id)}" role="button" tabindex="0" aria-pressed="${isOff(a.id)?'false':'true'}" title="Filtrar por ${esc(a.name)}"`;
function accountCard(a,bl){
 if(mode==='hist'){
  const h=histMonth(a,s.movements,s.hm,start),ok=h.gap===0;
  return `<article ${cardAttr(a)}><small>${esc(a.name)}</small><strong>${money(h.computed)}</strong><small>Calculado al ${esc(fmtDate(h.end))}</small>
   <div class="cn-target${h.target===null?'':ok?' cn-ok':' cn-bad'}"><small>Saldo al que hay que llegar</small><b>${h.target===null?'Sin cartola de ese mes':money(h.target)}</b>${h.target===null?'':`<small>${ok?'✓ Cuadrado':'Diferencia '+money(h.gap)}</small>`}</div>
   ${h.pending.count?`<small class="oc-warn-text">${h.pending.count} por completar · ${money(h.pending.sum)}</small>`:'<small>Nada por completar</small>'}</article>`;
 }
 if(/mercado/i.test(a.name)){const mb=movementBalance(a,s.movements,start),real=realMp(a);return `<article ${cardAttr(a)}><small>${esc(a.name)}</small><strong>${mb?money(mb.value):'Sin saldo inicial'}</strong>${real!==null?`<small class="cn-mp-real${mb&&mb.value===real?' cn-ok':''}">${money(real)}</small>`:''}</article>`;}
 const pend=bl.pending.count?`<small class="oc-warn-text">${bl.pending.count} por completar · ${money(bl.pending.sum)}</small>`:'<small>Todo al día</small>';
 return `<article ${cardAttr(a)}><small>${esc(a.name)}</small><strong>${realMp(a)!==null?money(realMp(a)):bl.computed===null?'Sin saldo inicial':money(bl.computed)}</strong>${realMp(a)!==null?`<small>Saldo real de Mercado Pago al ${esc(fmtDate(String(s.mpBalance.at||'').slice(0,10)))} ${esc(String(s.mpBalance.at||'').slice(11,16))} · según lo clasificado ${bl.computed===null?'—':money(bl.computed)}</small>`:''}${pend}${movLine(a)}</article>`;
}
function controls(m){
 const c=m.classification,list=conceptsFor(m),vehicle=c?.vehicleOperation,miss=missing(m);
 return '<div class="cn-controls">'+
  (!dirOk(m)?`<span class="cn-q">${m.direction?'Sugerido: '+(m.direction===ENT?'ingreso':'egreso'):'¿Fue ingreso o egreso?'}</span><button data-dir="${m.id}" data-v="${ENT}">Fue ingreso</button><button data-dir="${m.id}" data-v="${SAL}">Fue egreso</button>`:'')+
  (dirOk(m)?`<select data-concept="${m.id}"><option value="">${c?esc(c.name):'Concepto por asignar'}</option>${list.filter(x=>x.id!==c?.id).map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>`:'')+
  (vehicle?`<input list="cn-cars" data-car="${m.id}" placeholder="Patente, marca o modelo" value="${esc(c.vehicleId?carLabel(s.inventory.find(v=>String(v.id)===String(c.vehicleId))||{}):'')}">`:'')+
  (miss.length===1&&miss[0]==='Importe'?`<button data-confirm="${m.id}">Importe correcto</button>`:'')+
  (c||m.confirmed?`<button data-unassign="${m.id}" class="cn-undo">Deshacer asignación</button>`:'')+'</div>';
}
const canFixQuick=m=>!!(config&&config.isAdmin&&config.quickEdit&&m.source==='ATAJO');
// Ingresado por personas (a mano o atajo): se corrige entero y se puede eliminar. Banco / Mercado Pago: nunca se elimina.
const isOwn=m=>m.source==='MANUAL'||m.source==='ATAJO'||m.origin==='MANUAL';
function gear(m){
 const open=s.gear===m.id,quickOpen=isQuickOpen(m),edit=!!config.editMovement;
 return `<div class="cn-gearbox"><button class="cn-gear" data-gear="${m.id}" title="Corregir movimiento" aria-label="Corregir movimiento">⚙</button>${open?`<span class="cn-flip">${quickOpen?'':`<button data-flip="${m.id}" data-v="${ENT}"${m.direction===ENT&&!m.directionInferred?' disabled':''}>Es ingreso</button><button data-flip="${m.id}" data-v="${SAL}"${m.direction===SAL&&!m.directionInferred?' disabled':''}>Es egreso</button>`}${edit?`<button data-medit="${m.id}">Editar…</button>`:''}${config.splitMovement&&!quickOpen&&Number(m.amount)>1?`<button data-msplit="${m.id}">Dividir pago</button>`:''}${config.unsplitMovement&&m.source==='DIVISION'?`<button data-munsplit="${esc(m.parentRef||'')}" class="cn-undo">Unir división</button>`:''}${edit&&isOwn(m)?`<button data-mvoid="${m.id}" class="cn-undo">Eliminar</button>`:''}</span>`:''}</div>`;
}
// ---------- Selección múltiple (solo del mismo signo) ----------
const signOf=m=>m.direction===ENT||m.direction===SAL?m.direction:'';
function selDir(){for(const id of s.sel){const m=s.movements.find(x=>x.id===id);if(m)return signOf(m);}return '';}
function pickable(m){const d=signOf(m);if(!d||m.saving)return false;const cur=selDir();return !cur||cur===d;}
function bulkBar(){
 const ms=[...s.sel].map(id=>s.movements.find(x=>x.id===id)).filter(Boolean);if(!ms.length)return '';
 const dir=selDir(),total=ms.reduce((a,m)=>a+(m.amount||0),0),list=conceptsFor(ms[0]).filter(c=>!['APORTE_CAPITAL','PRESTAMO'].includes(c.nature));
 const c=s.concepts.find(x=>x.id===s.bulk.concept),unconf=ms.filter(m=>!m.confirmed&&Number.isFinite(m.amount)).length;
 return `<div class="cn-bulk"><b>${ms.length} ${dir===ENT?'ingresos':'egresos'} seleccionados · ${money(total)}</b>
  <select id="cn-bulk-concept"><option value="">Concepto para todos…</option>${list.map(x=>`<option value="${esc(x.id)}"${x.id===s.bulk.concept?' selected':''}>${esc(x.name)}</option>`).join('')}</select>
  ${c&&c.vehicleOperation?`<input id="cn-bulk-car" list="cn-cars" placeholder="Auto (patente, marca o modelo)" value="${esc(s.bulk.car)}">`:''}
  <button id="cn-bulk-apply"${c&&!s.busy?'':' disabled'}>Asignar a los ${ms.length}</button>${unconf?`<button id="cn-bulk-confirm"${s.busy?' disabled':''}>Confirmar ${unconf} importe${unconf===1?'':'s'}</button>`:''}<button id="cn-bulk-clear" class="cn-undo">Quitar selección</button></div>`;
}
async function bulkApply(el,links){
 const c=s.concepts.find(x=>x.id===s.bulk.concept);if(!c||s.busy)return;
 if(['APORTE_CAPITAL','PRESTAMO'].includes(c.nature)&&!links){const first=s.movements.find(x=>s.sel.has(x.id));if(!first)return;
  if(c.nature==='APORTE_CAPITAL'&&first.direction===SAL){s.message='Un aporte de socio siempre es ingreso: los seleccionados son egresos.';draw(el);return;}
  linkDialog(el,{...first,classification:c,description:`${s.sel.size} movimientos seleccionados`},null,f=>bulkApply(el,f));return;}
 let v=null;if(c.vehicleOperation&&s.bulk.car.trim()){v=carFind(s.bulk.car);if(!v){s.message='Elige un auto de la lista (patente, marca o modelo).';draw(el);return;}}
 const ids=[...s.sel];s.busy=true;let n=0;
 for(const id of ids){const m=s.movements.find(x=>x.id===id);if(!m)continue;s.message=`Asignando ${n+1} de ${ids.length}…`;draw(el);
  try{const next={...root.OCCaja.classify(m,c,v?String(v.id):(m.classification?.vehicleId||null),s.inventory.map(x=>({...x,id:x.id}))),...(links||{})};
   const saved=await config.saveMovement(next);replace({...(saved||next),saving:false});n++;s.sel.delete(id);}
  catch(e){s.message=e.message+` (${n} de ${ids.length} asignados)`;s.err=s.message;break;}}
 s.busy=false;if(n===ids.length){s.message=`${n} movimiento${n===1?'':'s'} asignado${n===1?'':'s'} a «${c.name}»${v?' · '+carLabel(v):''}.`;s.bulk={concept:'',car:''};}draw(el);
}
async function bulkConfirm(el){
 const ids=[...s.sel];s.busy=true;let n=0;
 for(const id of ids){const m=s.movements.find(x=>x.id===id);if(!m||m.confirmed||!Number.isFinite(m.amount))continue;
  try{replace(await config.confirmAmount(m));n++;}catch(e){s.message=e.message;break;}}
 s.busy=false;if(!s.message||/^Guardado/.test(s.message))s.message=n+' importes confirmados.';draw(el);
}
function rowMarkup(m,bl,tab){
 const tone=m.direction===ENT&&!m.directionInferred?'oc-in':m.direction===SAL&&!m.directionInferred?'oc-out':'oc-unknown',miss=missing(m);
 const sign=m.direction===SAL?'−':m.direction===ENT?'+':'';
 const open=tab==='completar'||s.editing===m.id,quick=tab==='atajos';
 const right=quick?'':open?controls(m):`<div class="cn-controls"><button data-edit="${m.id}" class="cn-edit">Corregir</button></div>`;
 const run=tab==='movimientos'&&bl?.running[m.id]!==undefined?`<small class="cn-run">Saldo ${money(bl.running[m.id])}</small>`:'';
 const tag=quick?'<span class="oc-chip oc-chip-warn">Registrado · espera el movimiento real</span>':miss.length&&tab==='completar'?miss.map(x=>`<span class="oc-chip oc-chip-bad">Falta ${esc(x.toLowerCase())}</span>`).join(' '):'';
 const pick=pickable(m),on=s.sel.has(m.id);
 return `<article class="oc-caja-row oc-row-${tone}${m.saving?' oc-saving':''}${quick?' cn-gray':''}${on?' cn-picked':''}"><div>${quick?'':`<label class="cn-pick" title="${pick?'Seleccionar para tratar en conjunto':'Solo se agrupan movimientos del mismo signo (ingreso o egreso)'}"><input type="checkbox" data-pick="${m.id}"${on?' checked':''}${pick||on?'':' disabled'}></label>`}<small>${esc(m.account)} · ${fmtDate(m.date)}</small><h3>${esc(m.description)}</h3><strong class="oc-amount ${tone}">${sign}${money(m.amount)}</strong> ${tag}${m.classification?`<small>${esc(m.classification.name)}${m.classification.vehicleId?' · auto asignado':''}</small>`:''}${run}</div><div class="cn-side">${right}${gear(m)}</div></article>`;
}
// Caja (efectivo) solo se mueve con respaldo manual: al filtrar solo Caja, arriba va el recuadro para ingresarlo.
const isCashName=n=>/^\s*caja\s*$/i.test(String(n||''));
function cashOnly(infos){const on=infos.filter(a=>!isOff(a.id));return on.length===1&&isCashName(on[0].name)?on[0]:null;}
function cashBox(infos){
 const acc=cashOnly(infos);if(!acc||!(config.cashEntry||config.manualAdd&&config.isAdmin))return '';
 const today=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10),f=s.cashForm||{};
 const opts=s.concepts.filter(c=>!f.direction||(f.direction===ENT?['INGRESO','TRANSFERENCIA','APORTE_CAPITAL','PRESTAMO'].includes(c.nature):c.nature!=='INGRESO'));
 return `<form id="cn-cash" class="oc-card cn-cashbox"><h3>Ingreso manual a Caja</h3><p><small>La caja en efectivo solo se mueve con respaldo manual. Queda confirmado y suma al saldo al guardar.</small></p><div class="oc-caja-form">
  <label>Fecha<input name="date" type="date" required max="${today}" value="${esc(f.date||today)}"></label>
  <label>Ingreso o egreso<select name="direction" required><option value="">Elegir…</option><option value="${ENT}"${f.direction===ENT?' selected':''}>Ingreso</option><option value="${SAL}"${f.direction===SAL?' selected':''}>Egreso</option></select></label>
  <label>Monto<input name="amount" type="number" min="1" step="1" inputmode="numeric" required value="${esc(f.amount||'')}"></label>
  <label>Concepto<select name="conceptId"><option value="">Por asignar</option>${opts.map(c=>`<option value="${esc(c.id)}"${c.id===f.conceptId?' selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
  <label>Auto (si es de auto)<input name="car" list="cn-cars" placeholder="Patente, marca o modelo" value="${esc(f.car||'')}"></label>
  <label>Descripción / respaldo<input name="description" maxlength="120" required placeholder="Ej.: pago lavado efectivo, boleta 123" value="${esc(f.description||'')}"></label>
 </div><button type="submit"${s.busy?' disabled':''}>Registrar en Caja</button></form>`;
}
async function cashSubmit(el,form){
 const acc=cashOnly(accountsInfo());if(!acc||s.busy)return;
 const f=Object.fromEntries(new FormData(form));s.cashForm=f;
 const C=s.concepts.find(c=>c.id===f.conceptId),link=C&&['APORTE_CAPITAL','PRESTAMO'].includes(C.nature);
 if(C&&C.nature==='APORTE_CAPITAL'&&f.direction!==ENT){s.message='Un aporte de socio siempre es ingreso.';draw(el);return;}
 const carTxt=String(f.car||'').trim(),v=carTxt?carFind(carTxt):null;
 if(carTxt&&!v){s.message='Elige un auto de la lista (patente, marca o modelo).';draw(el);return;}
 if(C&&C.vehicleOperation&&!v){s.message='Ese concepto es de auto: indica la patente.';draw(el);return;}
 s.busy=true;s.message='Guardando en Caja…';draw(el);
 try{const rid='cash-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),vid=v&&C&&C.vehicleOperation?String(v.id):'',cid=link?'':(f.conceptId||'');
  const saved=config.cashEntry?[await config.cashEntry({accountId:acc.id,date:f.date,direction:f.direction,amount:Number(f.amount),conceptId:cid,vehicleId:vid,note:f.description})].filter(Boolean)
   :await config.manualAdd(acc.id,rid,[{date:f.date,direction:f.direction,amount:Number(f.amount),description:f.description,conceptId:cid,vehicleId:vid}]);
  addMovements(saved);s.cashForm=null;s.busy=false;s.err='';s.message='Registrado en Caja.';draw(el);
  if(link&&saved[0]){const m=s.movements.find(x=>x.id===saved[0].id)||saved[0];linkDialog(el,root.OCCaja.classify(m,C,null,s.inventory.map(x=>({...x,id:x.id}))));}
 }catch(e){s.busy=false;s.message=e.message;s.err=e.message;draw(el);}
}
// Encabezado de Caja histórica: hasta qué fecha, cuánto falta por completar y el selector de mes (con su estado de cuadre).
function histHead(infos){
 const ids=new Set(infos.map(a=>String(a.id))),mine=s.movements.filter(m=>ids.has(String(m.accountId))&&(!m.date||m.date<=start));
 const todoAll=mine.filter(m=>!isComplete(m)&&!isQuickOpen(m)).length;
 const months=[...new Set(mine.map(m=>monthOf(m.date)).filter(Boolean))].sort();
 const MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],lab=ym=>MES[Number(ym.slice(5,7))-1]+' '+ym.slice(0,4);
 const status=ym=>{const hs=infos.map(a=>histMonth(a,s.movements,ym,start)).filter(h=>h.n||h.target!==null);const pend=hs.reduce((x,h)=>x+h.pending.count,0),bad=hs.some(h=>h.target!==null&&h.gap!==0),unk=hs.some(h=>h.n&&h.target===null);
  const ref=hs.some(h=>h.target!==null);
  return pend?`${pend} por completar`:bad?'no cuadra':ref?'✓ cerrado':unk?'completo · sin saldo para comparar':'✓ cerrado';};
 return `<div class="cn-hist-head"><div><p class="oc-eyebrow">CAJA HISTÓRICA</p><h2>Hasta el ${esc(fmtDate(start))}</h2><p class="cn-hist-count"><b>${todoAll}</b> movimientos importados por completar</p></div>
  <label class="cn-month">Mes<select id="cn-hm"><option value="">Todos los meses</option>${months.map(ym=>`<option value="${ym}"${s.hm===ym?' selected':''}>${lab(ym)} · ${esc(status(ym))}</option>`).join('')}</select></label></div>`;
}
function draw(el){
 const hist=mode==='hist',infos=accountsInfo().filter(a=>!hist||!HIST_HIDDEN.test(a.name)),bal=balances(infos,s.movements,start,mode),histIds=new Set(infos.map(a=>String(a.id))),all=s.movements.filter(m=>inRange(m,start,mode)&&!isOff(m.accountId)&&(!hist||histIds.has(String(m.accountId)))&&(!hist||!s.hm||monthOf(m.date)===s.hm));
 const byDate=(a,b)=>(b.date||'').localeCompare(a.date||'');
 const todo=all.filter(m=>!isComplete(m)&&!isQuickOpen(m)).sort(byDate),done=all.filter(isComplete).sort(byDate),quick=all.filter(isQuickOpen).sort(byDate);
 const tabs=s.tab;if(!tabs[mode])tabs[mode]=todo.length?'completar':'movimientos';
 if(tabs[mode]==='completar'&&!todo.length&&done.length)tabs[mode]='movimientos';
 const tab=tabs[mode];
 const full=tab==='completar'?todo:tab==='atajos'?quick:done,list=searchFilter(full);
 const balOf=m=>bal[m.accountId];
 const needSetup=!hist&&infos.some(a=>a.opening===null);
 const completable=todo.filter(m=>{const x=missing(m);return x.length===1&&x[0]==='Importe';});
 const head=hist?histHead(infos):`<p class="oc-eyebrow">CAJA Y BANCOS · DESDE ${esc(fmtDate(start))}</p><h2>Saldo exacto, movimiento a movimiento.</h2><p>Los saldos iniciales al ${esc(fmtDate(start))} son definitivos. Un movimiento mueve el saldo cuando tiene fecha, ingreso o egreso, concepto, auto (si es de auto) e importe confirmado.</p>`;
 el.innerHTML=`${head}
 ${needSetup&&config.saveBalance?`<div class="oc-notice"><strong>Faltan saldos iniciales</strong><p>Se fijan una sola vez y no se pueden modificar.</p><button id="cn-setup">Fijar saldos iniciales</button></div>`:''}
 ${s.message?`<p role="status">${esc(s.message)}</p>`:''}
 ${hist?'':totalLine(infos,bal)}
 <div class="cn-cards">${infos.map(a=>accountCard(a,bal[a.id])).join('')||'<p>Sin cuentas.</p>'}</div>
 ${hist?'':cashBox(infos)}
 <div class="oc-tabs"><button class="oc-tab${tab==='completar'?' active':''}" data-cn-tab="completar">Por completar (${todo.length})</button><button class="oc-tab${tab==='movimientos'?' active':''}" data-cn-tab="movimientos">Movimientos (${done.length})</button>${quick.length||!hist?`<button class="oc-tab${tab==='atajos'?' active':''}" data-cn-tab="atajos">Registrados por atajo (${quick.length})</button>`:''}</div>
 ${tab==='completar'&&completable.length>1?`<p><button id="cn-confirm-all">Confirmar ${completable.length} importes ya completos</button></p>`:''}
 <datalist id="cn-cars">${[...carIndex().keys()].map(l=>`<option value="${esc(l)}"></option>`).join('')}</datalist>
 ${tab==='atajos'?'':bulkBar()||`<p class="cn-bulk-hint"><small>Marca la casilla de varios movimientos del mismo signo para asignarlos en conjunto${list.length?` · <button id="cn-pick-all" class="lq-link">seleccionar los ${Math.min(list.length,s.limit)} visibles del signo del primero</button>`:''}.</small></p>`}
 <div class="cn-findbar"><input id="cn-q" type="search" inputmode="search" placeholder="Buscar por monto (ej. 5000000 o 5.000.000) o por texto" value="${esc(s.q||'')}" autocomplete="off"> <small>${s.q?`${list.length} de ${full.length}`:`${full.length} movimientos`}</small>${list.length>s.limit?` <button id="cn-all">Ver todos (${list.length})</button>`:''}</div>
 <div class="oc-caja-list">${list.slice(0,s.limit).map(m=>rowMarkup(m,balOf(m),tab)).join('')||`<p>${s.q?'Ningún movimiento coincide con la búsqueda.':'Nada por aquí.'}</p>`}</div>
 ${list.length>s.limit?`<p><button id="cn-more">Mostrar más (${Math.min(100,list.length-s.limit)})</button> <button id="cn-all2">Ver todos (${list.length})</button></p>`:''}
 ${s.err?`<div class="cn-toast" role="alert"><b>No se guardó.</b> ${esc(s.err)} <button id="cn-err-x" aria-label="Cerrar">✕</button></div>`:''}`;
 wire(el);
}
// Buscador: con solo números busca por monto (todo monto que contenga esos dígitos); con texto busca en descripción, cuenta y concepto.
function searchFilter(list){
 const q=String(s&&s.q||'').trim();if(!q)return list;
 const digits=q.replace(/[$.\s]/g,'').replace(/,\d{1,2}$/,'');
 if(/^\d+$/.test(digits))return list.filter(m=>String(m.amount??'').includes(digits));
 const t=q.toLowerCase();return list.filter(m=>[m.description,m.account,m.classification&&m.classification.name].some(x=>String(x||'').toLowerCase().includes(t)));
}
function replace(m){s.movements=s.movements.map(x=>x.id===m.id?{...x,...m}:x);}
async function persist(el,next){
 const prev=s.movements.find(x=>x.id===next.id);if(!prev||prev.saving)return;
 const undo=config.applyLocal?config.applyLocal(next):()=>{};
 replace({...next,saving:true});draw(el);
 try{const saved=await config.saveMovement(next);replace({...(saved||next),saving:false});s.editing='';s.message='Guardado.';s.err='';}
 catch(e){
  // Si el movimiento cambió entre medio (otra pestaña, división, confirmación), se recarga y se reintenta una vez con la misma asignación.
  if(/cambi[oó]/i.test(String(e.message))&&config.reloadMovements){try{
   s.movements=await config.reloadMovements();const fresh=s.movements.find(x=>x.id===next.id);
   if(fresh){const retry={...fresh,classification:next.classification,status:next.status,activityId:next.activityId,forecastId:next.forecastId,prestamoId:next.prestamoId,loanComponent:next.loanComponent,socio:next.socio,...(next.directionInferred?{direction:next.direction,directionInferred:true}:{})};
    const saved=await config.saveMovement(retry);replace({...(saved||retry),saving:false});s.editing='';s.message='Guardado.';s.err='';draw(el);return;}
  }catch(e2){e=e2;}}
  undo();replace(prev);s.message=e.message;s.err=e.message;}
 draw(el);
}
async function run(el,m,fn){
 if(m.saving)return;replace({...m,saving:true});draw(el);
 try{const next=await fn();replace({...next,saving:false});s.editing='';s.message='Guardado.';}
 catch(e){replace(m);s.message=e.message;s.err=e.message;}
 draw(el);
}
function wire(el){
 const cf=el.querySelector('#cn-cash');if(cf){cf.onsubmit=e=>{e.preventDefault();cashSubmit(el,cf);};const dsel=cf.querySelector('[name=direction]');dsel.onchange=()=>{s.cashForm=Object.fromEntries(new FormData(cf));draw(el);};}
 el.querySelectorAll('[data-cn-tab]').forEach(b=>b.onclick=()=>{s.tab[mode]=b.dataset.cnTab;s.limit=80;draw(el);});
 const hm=el.querySelector('#cn-hm');if(hm)hm.onchange=()=>{s.hm=hm.value;s.tab.hist='';s.limit=80;s.sel.clear();draw(el);};
 const more=el.querySelector('#cn-more');if(more)more.onclick=()=>{s.limit+=100;draw(el);};
 ['#cn-all','#cn-all2'].forEach(id=>{const b=el.querySelector(id);if(b)b.onclick=()=>{s.limit=1e9;draw(el);};});
 const q=el.querySelector('#cn-q');if(q){q.oninput=()=>{s.q=q.value;const pos=q.selectionStart;draw(el);const n=el.querySelector('#cn-q');if(n){n.focus();try{n.setSelectionRange(pos,pos);}catch{}}};}
 const ex=el.querySelector('#cn-err-x');if(ex)ex.onclick=()=>{s.err='';draw(el);};
 const mp=el.querySelector('#cn-mp');if(mp)mp.onclick=()=>syncMp(el);
 const setupBtn=el.querySelector('#cn-setup');if(setupBtn)setupBtn.onclick=()=>setupDialog(el);
 el.querySelectorAll('[data-acc]').forEach(c=>{const tgl=()=>{const id=c.dataset.acc,ids=accountsInfo().map(a=>String(a.id));if(s.off.has(id))s.off.delete(id);else{s.off.add(id);if(ids.every(x=>s.off.has(x)))s.off.clear();}s.limit=80;draw(el);};c.onclick=tgl;c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tgl();}};});
 el.querySelectorAll('[data-gear]').forEach(b=>b.onclick=()=>{s.gear=s.gear===b.dataset.gear?'':b.dataset.gear;draw(el);});
 el.querySelectorAll('[data-flip]').forEach(b=>b.onclick=async()=>{
  const m=s.movements.find(x=>x.id===b.dataset.flip);if(!m||m.saving)return;s.gear='';s.message='Cambiando…';draw(el);
  try{await config.flipDirection(m,b.dataset.v);s.movements=await config.reloadMovements();s.message='Cambiado a '+(b.dataset.v===ENT?'ingreso':'egreso')+'.';}catch(e){s.message=e.message;}
  draw(el);
 });
 el.querySelectorAll('[data-qfix]').forEach(b=>b.onclick=()=>{const m=s.movements.find(x=>x.id===b.dataset.qfix);s.gear='';if(m)quickDialog(el,m);});
 el.querySelectorAll('[data-qvoid]').forEach(b=>b.onclick=async()=>{
  const m=s.movements.find(x=>x.id===b.dataset.qvoid);s.gear='';if(!m||m.saving)return;
  if(!confirm('¿Anular este atajo? Deja de contar y desaparece de la caja.')){draw(el);return;}
  try{await config.quickVoid(m);removeMovement(m.id);s.message='Atajo anulado.';}catch(e){s.message=e.message;}
  draw(el);
 });
 el.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>{const m=s.movements.find(x=>x.id===b.dataset.dir);run(el,m,async()=>config.setDirection(m,b.dataset.v));});
 el.querySelectorAll('[data-concept]').forEach(b=>b.onchange=()=>{
  if(!b.value)return;const m=s.movements.find(x=>x.id===b.dataset.concept),c=s.concepts.find(x=>x.id===b.value);
  try{const next=root.OCCaja.classify(m,c,m.classification?.vehicleId||null,s.inventory.map(v=>({...v,id:v.id})));
   if(['APORTE_CAPITAL','PRESTAMO'].includes(c.nature)){if(c.nature==='APORTE_CAPITAL'&&next.direction!=='ENTRADA'){if(mode!=='hist'&&next.direction===SAL){b.value='';s.message='Un aporte de socio siempre es ingreso: este movimiento es egreso.';draw(el);return;}next.direction='ENTRADA';next.directionInferred=true;}linkDialog(el,next,b);return;}
   persist(el,next);}catch(e){s.message=e.message;draw(el);}
 });
 el.querySelectorAll('[data-car]').forEach(b=>b.onchange=()=>{
  const v=carFind(b.value);if(!v){s.message='Elige un auto de la lista (patente, marca o modelo).';draw(el);return;}
  const m=s.movements.find(x=>x.id===b.dataset.car);try{persist(el,root.OCCaja.assignVehicle(m,v.id,s.inventory));}catch(e){s.message=e.message;draw(el);}
 });
 el.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{s.editing=b.dataset.edit;draw(el);});
 el.querySelectorAll('[data-pick]').forEach(x=>x.onchange=()=>{if(x.checked)s.sel.add(x.dataset.pick);else s.sel.delete(x.dataset.pick);draw(el);});
 const pa=el.querySelector('#cn-pick-all');if(pa)pa.onclick=()=>{const rows=[...el.querySelectorAll('[data-pick]')].map(x=>s.movements.find(m=>m.id===x.dataset.pick)).filter(Boolean);const d=signOf(rows.find(m=>signOf(m))||{});rows.filter(m=>signOf(m)===d&&!m.saving).forEach(m=>s.sel.add(m.id));draw(el);};
 const bc=el.querySelector('#cn-bulk-concept');if(bc)bc.onchange=()=>{s.bulk.concept=bc.value;draw(el);};
 const bcar=el.querySelector('#cn-bulk-car');if(bcar)bcar.onchange=()=>{s.bulk.car=bcar.value;};
 const ba=el.querySelector('#cn-bulk-apply');if(ba)ba.onclick=()=>{if(bcar)s.bulk.car=bcar.value;bulkApply(el);};
 const bf=el.querySelector('#cn-bulk-confirm');if(bf)bf.onclick=()=>bulkConfirm(el);
 const bx=el.querySelector('#cn-bulk-clear');if(bx)bx.onclick=()=>{s.sel.clear();s.bulk={concept:'',car:''};draw(el);};
 el.querySelectorAll('[data-msplit]').forEach(b=>b.onclick=()=>{const m=s.movements.find(x=>x.id===b.dataset.msplit);s.gear='';if(m)splitDialog(el,m);else draw(el);});
 el.querySelectorAll('[data-munsplit]').forEach(b=>b.onclick=async()=>{
  const pid=b.dataset.munsplit;s.gear='';if(!pid)return;
  if(!confirm('¿Unir de nuevo esta división? Las partes se eliminan (con su concepto y auto) y vuelve el movimiento original.')){draw(el);return;}
  try{const r=await config.unsplitMovement(pid);r.removed.forEach(id=>{removeMovement(id);s.sel.delete(id);});if(r.parent)addMovements([r.parent]);s.message='División deshecha: volvió el movimiento original.';}catch(e){s.message=e.message;}
  draw(el);
 });
 el.querySelectorAll('[data-medit]').forEach(b=>b.onclick=()=>{const m=s.movements.find(x=>x.id===b.dataset.medit);s.gear='';if(m)editDialog(el,m);else draw(el);});
 el.querySelectorAll('[data-mvoid]').forEach(b=>b.onclick=async()=>{
  const m=s.movements.find(x=>x.id===b.dataset.mvoid);s.gear='';if(!m||m.saving)return;
  if(!confirm('¿Eliminar este movimiento ingresado a mano? Deja de contar en las cajas.')){draw(el);return;}
  try{await config.voidMovement(m);removeMovement(m.id);s.sel.delete(m.id);s.message='Movimiento eliminado.';}catch(e){s.message=e.message;}
  draw(el);
 });
 el.querySelectorAll('[data-unassign]').forEach(b=>b.onclick=()=>{const m=s.movements.find(x=>x.id===b.dataset.unassign);if(!m||!config.unassign)return;if(!confirm('¿Deshacer la asignación de este movimiento? Vuelve a «Por completar» y deja de contar en el saldo.'))return;s.editing='';run(el,m,()=>config.unassign(m));});
 el.querySelectorAll('[data-confirm]').forEach(b=>b.onclick=()=>{const m=s.movements.find(x=>x.id===b.dataset.confirm);run(el,m,()=>config.confirmAmount(m));});
 const all=el.querySelector('#cn-confirm-all');
 if(all)all.onclick=async()=>{
  const rows=s.movements.filter(m=>inRange(m,start,mode)&&!isQuickOpen(m)).filter(m=>{const x=missing(m);return x.length===1&&x[0]==='Importe';}).slice(0,60);
  s.busy=true;let n=0;
  for(const m of rows){try{const cur=s.movements.find(x=>x.id===m.id);replace(await config.confirmAmount(cur));n++;}catch(e){s.message=e.message;break;}}
  s.busy=false;if(!s.message)s.message=n+' importes confirmados.';draw(el);
 };
 el.querySelectorAll('.oc-saving button,.oc-saving select,.oc-saving input').forEach(b=>b.disabled=true);
}
// Macheo automático al abrir: cada gasto registrado por atajo se une al movimiento real equivalente.
async function autoMatch(el){
 if(matched||!config?.quickMatch)return;matched=true;
 const pairs=findMatches(s.movements);let n=0;
 for(const {quick,target} of pairs){
  try{const next=await config.quickMatch(quick,target);
   const t=s.movements.find(x=>x.id===target.id);
   s.movements=s.movements.filter(x=>x.id!==quick.id).map(x=>x.id===target.id?{...x,version:Number(next.version||x.version+1),direction:quick.direction,directionInferred:false,confirmed:true,classification:quick.classification,status:quick.status}:x);
   if(t)n++;}catch(e){break;}
 }
 if(n){s.message=n+' gastos registrados por atajo se machearon con su movimiento.';if(el.isConnected)draw(el);}
}
// Corregir un atajo mal ingresado (solo administrador): fecha, monto, ingreso/egreso, cuenta, concepto, auto y comentario.
// Aportes y préstamos (solo Caja histórica): piden el socio o el préstamo antes de guardar.
// El aporte siempre es un ingreso y el socio sale de la lista cerrada de Configuración → Socios.
// Nombre de la contraparte desde la glosa del banco («de NOMBRE Rut…» o «cuenta N Banco, NOMBRE, Rut…»).
function guessParty(t){t=String(t||'');let m=/de\s+(.+?)\s+Rut\b/i.exec(t)||/cuenta\s+\d+\s+[^,]+,\s*([^,]+),/i.exec(t);return m?m[1].replace(/\.$/,'').trim().slice(0,120):'';}
// Préstamo: qué componentes calzan con el sentido del préstamo y si entró o salió la plata (igual que valida el servidor).
function loanParts(loan,dir){const all=[['DESEMBOLSO','Desembolso (entra o sale el préstamo)'],['AMORTIZACION','Devolución de principal'],['INTERES','Interés']];
 if(!loan||!loan.sentido||!dir)return all;const inn=x=>loan.sentido==='RECIBIDO'?x==='DESEMBOLSO':x!=='DESEMBOLSO';
 return all.filter(([k])=>(inn(k)?ENT:SAL)===dir);}
async function linkDialog(el,next,select,onDone){
 const c=next.classification||{},aporte=c.nature==='APORTE_CAPITAL',loans=config.loans||[];
 let socios=[];if(aporte){try{socios=(await root.OCConfig?.socios()||[]).filter(x=>x.habilitado!=='NO').map(x=>x.nombre);}catch(e){s.message=e.message;draw(el);if(select)select.value='';return;}}
 const guess=socios.find(n=>n.toLowerCase()===String(next.socio||'').trim().toLowerCase())||socios.find(n=>String(next.description||'').toLowerCase().includes(n.toLowerCase()))||'';
 const opt=(rows,cur)=>'<option value="">Elegir…</option>'+rows.map(([v,l])=>`<option value="${esc(v)}"${v===cur?' selected':''}>${esc(l)}</option>`).join('');
 const lone=loans.length===1?String(loans[0].prestamo_id):'',curLoan=next.prestamoId||lone;
 const d=document.createElement('dialog');d.className='oc-dialog';d.dataset.cnDialog='';
 d.innerHTML=`<form><h2>${aporte?'Aporte de capital':'Préstamo'}</h2><p>${onDone?esc(next.description||''):`${esc(fmtDate(next.date))} · ${esc(next.description||'')} · <b>${money(next.amount)}</b>`} · ${next.direction===ENT?'ingreso':next.direction===SAL?'egreso':'sin sentido'}</p><div class="oc-caja-form">${aporte
  ?(socios.length?`<label>Socio<select name="socio" required>${opt(socios.map(n=>[n,n]),guess)}</select></label><p><small>Queda registrado como ingreso.</small></p>`:'<p>No hay socios creados. Agrégalos en Configuración → Socios.</p>')
  :`<label>Préstamo<select name="prestamoId" required>${opt(loans.map(l=>[String(l.prestamo_id),(l.nombre||String(l.prestamo_id))+(l.sentido?' · '+(l.sentido==='RECIBIDO'?'recibido':'otorgado'):'')]).concat(config.createLoan?[['__new','＋ Crear préstamo nuevo…']]:[]),curLoan||(loans.length?'':'__new'))}</select></label>
   <fieldset id="cn-newloan" hidden><legend>Préstamo nuevo</legend>
    <label>Nombre / contraparte<input name="nl_nombre" maxlength="120" value="${esc(guessParty(next.description))}"></label>
    <label>Tipo<select name="nl_sentido"><option value="RECIBIDO"${next.direction!==SAL?' selected':''}>Recibido (nos prestan)</option><option value="OTORGADO"${next.direction===SAL?' selected':''}>Otorgado (prestamos nosotros)</option></select></label>
    <label>Vencimiento (opcional)<input name="nl_vence" type="date"></label>
    <p><small>Parte en $0 el día anterior a este movimiento; este movimiento queda como su desembolso.</small></p>
   </fieldset>
   <label>Componente<select name="loanComponent" required></select></label>`}
 </div><p role="status"></p><button type="submit"${!aporte&&!loans.length||aporte&&!socios.length?' disabled':''}>Guardar</button> <button type="button" id="cn-cancel">Cancelar</button></form>`;
 const close=()=>{if(select)select.value='';d.close();};
 document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();d.querySelector('#cn-cancel').onclick=close;
 const lSel=d.querySelector('[name=prestamoId]'),cSel=d.querySelector('[name=loanComponent]'),nl=d.querySelector('#cn-newloan'),nlS=d.querySelector('[name=nl_sentido]');
 if(nlS)nlS.onchange=()=>paintParts();
 const paintParts=()=>{if(!cSel)return;const isNew=lSel.value==='__new';if(nl)nl.hidden=!isNew;const loan=isNew?{sentido:nlS.value}:loans.find(l=>String(l.prestamo_id)===lSel.value),parts=loanParts(loan,next.direction),cur=cSel.value||next.loanComponent;
  cSel.innerHTML=opt(parts,parts.length===1?parts[0][0]:cur);if(parts.length===1)cSel.value=parts[0][0];};
 if(lSel){lSel.onchange=paintParts;paintParts();}
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target)),st=d.querySelector('[role=status]'),btn=d.querySelector('[type=submit]');
  if(aporte)f.socio=String(f.socio||'').trim();if(aporte&&!f.socio){st.textContent='Indica el socio.';return;}
  if(!aporte&&(!f.prestamoId||!f.loanComponent)){st.textContent='Elige el préstamo y el componente.';return;}
  if(!aporte&&f.prestamoId==='__new'){
   const nombre=String(f.nl_nombre||'').trim();if(!nombre){st.textContent='Ponle nombre al préstamo (contraparte).';return;}
   const day=String(next.date||'').slice(0,10),prev=/^\d{4}-\d{2}-\d{2}$/.test(day)?new Date(Date.parse(day)-864e5).toISOString().slice(0,10):new Date().toISOString().slice(0,10);
   btn.disabled=true;st.textContent='Creando préstamo…';
   try{const loan=await config.createLoan({nombre,sentido:f.nl_sentido,saldo_inicial:0,fecha_saldo:prev,fecha_vencimiento:f.nl_vence||''});
    if(!loans.some(l=>String(l.prestamo_id)===String(loan.prestamo_id)))loans.push({prestamo_id:loan.prestamo_id,nombre:loan.nombre,sentido:loan.sentido});
    config.loans=loans;f.prestamoId=String(loan.prestamo_id);}
   catch(err){st.textContent=err.message;btn.disabled=false;return;}}
  ['nl_nombre','nl_sentido','nl_vence'].forEach(k=>delete f[k]);
  d.close();if(onDone)onDone(f);else persist(el,{...next,...f});};
}
// Editar todo lo editable: lo ingresado por personas entero; lo del banco / Mercado Pago solo ingreso-egreso, concepto y auto.
// Dividir pago.
// · «Separar comisión» (ingresos): el movimiento trae el monto BRUTO pero a la cuenta llega el LÍQUIDO.
//   Queda «Entra bruto» (la venta) + «Sale comisión» (gasto) = llega líquido. El saldo pasa a ser el líquido.
// · «Dividir en partes»: N partes que suman el monto; cada una dice si entra o sale. La última se completa sola
//   (si lo que falta queda al revés, cambia sola de sentido).
function splitDialog(el,m){
 const total=Number(m.amount),isIn=m.direction!==SAL;
 const comDefault=m.commission>0&&m.commission<total?m.commission:(m.net>0&&m.net<total?total-m.net:0);
 const d=document.createElement('dialog');d.className='oc-dialog';d.dataset.cnDialog='';
 d.innerHTML=`<form><h2>Dividir pago</h2><p>${esc(m.account)} · ${esc(fmtDate(m.date))} · ${esc(m.description)} · <b>${isIn?'entra':'sale'} ${money(total)}</b></p>
  ${isIn?`<fieldset class="cn-sp-mode"><label><input type="radio" name="spmode" value="comision"${comDefault||/mercado/i.test(m.account)?' checked':''}> Separar comisión (link de pago)</label> <label><input type="radio" name="spmode" value="partes"${comDefault||/mercado/i.test(m.account)?'':' checked'}> Dividir en partes</label></fieldset>`:''}
  <div id="cn-sp-com"${isIn?'':' hidden'}>
   <p><small>El movimiento muestra el monto <b>bruto</b> (lo que pagó el cliente), pero a la cuenta llega el <b>líquido</b>. Se reemplaza por dos movimientos: la venta, que entra completa, y la comisión, que sale como gasto. El saldo de la cuenta queda con el líquido.</small></p>
   <div class="oc-caja-form"><label>Comisión que se fue<input id="cn-sp-c" type="number" min="1" step="1" inputmode="numeric" value="${comDefault||''}"></label></div>
   <table class="cn-sp-res"><tr><td>✂ 1/2 · Venta (bruto)</td><td>entra</td><td class="num" id="cn-sp-r1">${money(total)}</td></tr>
    <tr><td>✂ 2/2 · Comisión</td><td>sale</td><td class="num" id="cn-sp-r2"></td></tr>
    <tr><th>Llega líquido a la cuenta</th><th></th><th class="num" id="cn-sp-r3"></th></tr></table>
   ${m.net>0?`<p><small>Mercado Pago informa que llegó ${money(m.net)}${m.commission>0?` (comisión ${money(m.commission)})`:''}.</small></p>`:''}
  </div>
  <div id="cn-sp-gen"${isIn?' hidden':''}>
   <p><small>Se reemplaza por varias partes («✂ 1/3», «✂ 2/3»…) que se asignan por separado. Cada parte dice si <b>entra</b> o <b>sale</b>; en total deben dar lo mismo que el movimiento. La última se completa sola.</small></p>
   <div class="oc-caja-form"><label>¿En cuántas partes?<input id="cn-sp-n" type="number" min="2" max="20" step="1" value="2"></label></div>
   <div id="cn-sp-parts" class="oc-caja-form"></div>
  </div>
  <p id="cn-sp-sum"></p><p><small>Se puede deshacer con «Unir división».</small></p><p role="status"></p>
  <button type="submit">Dividir</button> <button type="button" id="cn-cancel">Cancelar</button></form>`;
 document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();d.querySelector('#cn-cancel').onclick=()=>d.close();
 const $=q=>d.querySelector(q),box=$('#cn-sp-parts'),nIn=$('#cn-sp-n'),sumEl=$('#cn-sp-sum'),btn=$('[type=submit]'),cIn=$('#cn-sp-c');
 const mode=()=>isIn?(d.querySelector('[name=spmode]:checked')||{}).value:'partes';
 const dirTxt=sg=>(sg>0)===isIn?'entra':'sale';
 const inputs=()=>[...box.querySelectorAll('input')],sels=()=>[...box.querySelectorAll('select')];
 const sign=i=>sels()[i].value==='-'?-1:1;
 const signed=()=>inputs().map((x,i)=>sign(i)*(Number(x.value)||0));
 let parts=null;
 const paint=()=>{
  $('#cn-sp-com').hidden=mode()!=='comision';$('#cn-sp-gen').hidden=mode()!=='partes';
  if(mode()==='comision'){
   const c=Number(cIn.value),ok=Number.isSafeInteger(c)&&c>0&&c<total;
   $('#cn-sp-r2').textContent=ok?money(c):'—';$('#cn-sp-r3').textContent=ok?money(total-c):'—';
   parts=ok?[total,-c]:null;
   sumEl.innerHTML=ok?(m.net>0&&total-c!==m.net?`<b class="cn-bad">· ojo: Mercado Pago dice que llegó ${money(m.net)}, no ${money(total-c)}</b>`:'<b class="cn-ok">· listo</b>'):'<b class="cn-bad">· escribe la comisión (mayor que cero y menor que el monto)</b>';
  }else{
   const xs=inputs();if(!xs.length){parts=null;btn.disabled=true;return;}
   const last=xs.length-1,rest=xs.slice(0,-1).reduce((a,x,i)=>a+sign(i)*(Number(x.value)||0),0),falta=total-rest;
   sels()[last].value=falta<0?'-':'+';xs[last].value=String(Math.abs(falta));
   const sg=signed(),ok=xs.every(x=>Number.isSafeInteger(Number(x.value))&&Number(x.value)>0)&&sg.some(v=>v>0);
   box.querySelectorAll('.cn-sp-dir').forEach((t,i)=>t.textContent=dirTxt(sg[i]||1));
   parts=ok?sg:null;
   const ent=sg.filter(v=>v>0).reduce((a,b)=>a+b,0),sal=-sg.filter(v=>v<0).reduce((a,b)=>a+b,0);
   sumEl.innerHTML=`${isIn?'Entra':'Sale'} ${money(ent)}${sal?` · ${isIn?'sale':'entra'} ${money(sal)}`:''} = ${money(total)} ${ok?'<b class="cn-ok">· cuadra</b>':'<b class="cn-bad">· cada parte debe ser mayor que cero</b>'}`;
  }
  btn.disabled=!parts;};
 const build=()=>{const n=Math.max(2,Math.min(20,Math.floor(Number(nIn.value)||2))),each=Math.floor(total/n);
  const ent=isIn?'+':'-',sal=isIn?'-':'+';
  box.innerHTML=Array.from({length:n},(_,i)=>`<label>Parte ${i+1}${i===n-1?' (se completa sola)':''}<span class="cn-sp-row"><select aria-label="Parte ${i+1}: entra o sale"${i===n-1?' disabled':''}><option value="${ent}">Entra</option><option value="${sal}">Sale</option></select><input type="number" min="1" step="1" inputmode="numeric" value="${each}"${i===n-1?' readonly':''}></span></label>`).join('');
  inputs().slice(0,-1).forEach(x=>x.oninput=paint);sels().forEach(x=>x.onchange=paint);paint();};
 nIn.oninput=build;cIn.oninput=paint;d.querySelectorAll('[name=spmode]').forEach(r=>r.onchange=paint);build();
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();paint();const st=$('[role=status]');if(!parts)return;
  btn.disabled=true;st.textContent='Dividiendo…';
  try{const kids=await config.splitMovement(m,parts,mode());removeMovement(m.id);s.sel.delete(m.id);addMovements(kids);d.close();
   s.message=mode()==='comision'?`Separado: entra la venta ${money(total)} y sale la comisión ${money(-parts[1])}. Asigna la comisión como gasto.`:`Pago dividido en ${kids.length} partes: asígnalas como cualquier movimiento.`;draw(el);}
  catch(err){st.textContent=err.message;btn.disabled=false;}};
}
function editDialog(el,m){
 const own=isOwn(m),c=m.classification,acc=accountsInfo(),carOf=id=>{const v=s.inventory.find(x=>String(x.id)===String(id));return v?carLabel(v):'';};
 const opts=s.concepts;
 const d=document.createElement('dialog');d.className='oc-dialog';d.dataset.cnDialog='';
 d.innerHTML=`<form><h2>Editar movimiento</h2>${own?'<p><small>Ingresado a mano o por atajo: puedes corregir todos los datos.</small></p>':`<p><small>Viene de ${esc(m.account)}: cuenta, fecha, monto y descripción son del banco y no se cambian.</small></p><p><b>${esc(m.account)} · ${esc(fmtDate(m.date))} · ${money(m.amount)}</b><br>${esc(m.description)}</p>`}<div class="oc-caja-form">
  ${own?`<label>Fecha<input name="date" type="date" required value="${esc(m.date||'')}"></label>
  <label>Monto<input name="amount" type="number" min="1" step="1" required value="${esc(m.amount??'')}"></label>
  <label>Cuenta<select name="accountId">${acc.map(a=>`<option value="${esc(a.id)}"${a.id===m.accountId?' selected':''}>${esc(a.name)}</option>`).join('')}</select></label>
  <label>Descripción<input name="description" maxlength="200" required value="${esc(m.description||'')}"></label>`:''}
  <label>Ingreso o egreso<select name="direction"><option value="">Elegir…</option><option value="${SAL}"${m.direction===SAL?' selected':''}>Egreso</option><option value="${ENT}"${m.direction===ENT?' selected':''}>Ingreso</option></select></label>
  <label>Concepto<select name="conceptId"><option value="">Por asignar</option>${opts.map(x=>`<option value="${esc(x.id)}"${c&&c.id===x.id?' selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
  <label>Auto (si es de auto)<input name="car" list="cn-cars" placeholder="Patente, marca o modelo" value="${esc(c&&c.vehicleId?carOf(c.vehicleId):'')}"></label>
 </div><p role="status"></p><button type="submit">Guardar</button> <button type="button" id="cn-cancel">Cancelar</button></form>`;
 document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();d.querySelector('#cn-cancel').onclick=()=>d.close();
 d.querySelector('form').onsubmit=async e=>{
  e.preventDefault();const st=d.querySelector('[role=status]'),f=Object.fromEntries(new FormData(e.target)),btn=d.querySelector('[type=submit]');
  if(!f.direction){st.textContent='Indica si fue ingreso o egreso.';return;}
  const carTxt=String(f.car||'').trim(),v=carTxt?carFind(carTxt):null;
  if(carTxt&&!v){st.textContent='Elige un auto de la lista (patente, marca o modelo).';return;}
  btn.disabled=true;st.textContent='Guardando…';
  const C=s.concepts.find(x=>x.id===f.conceptId),link=C&&['APORTE_CAPITAL','PRESTAMO'].includes(C.nature)&&!(c&&c.id===C.id);
  if(link&&C.nature==='APORTE_CAPITAL'&&f.direction!==ENT){st.textContent='Un aporte de socio siempre es ingreso.';btn.disabled=false;return;}
  try{// Aporte o préstamo nuevo: se guarda lo demás con el concepto actual y luego se pide socio o préstamo (lo exige el servidor).
   const next=await config.editMovement(m,{date:f.date,amount:f.amount===undefined?undefined:Number(f.amount),accountId:f.accountId,description:f.description,direction:f.direction,conceptId:link?(c?c.id:''):f.conceptId,vehicleId:link?(c&&c.vehicleId?String(c.vehicleId):''):(v?String(v.id):'')});
   if(next)replace(next);d.close();
   if(link){const cur=s.movements.find(x=>x.id===m.id)||next||m;linkDialog(el,root.OCCaja.classify(cur,C,null,s.inventory.map(x=>({...x,id:x.id}))));return;}
   s.message='Movimiento corregido.';draw(el);if(mode==='nueva'&&own){matched=false;autoMatch(el);}}
  catch(err){st.textContent=err.message;btn.disabled=false;}
 };
}
function quickDialog(el,m){
 const c=m.classification,acc=accountsInfo(),carOf=id=>{const v=s.inventory.find(x=>String(x.id)===String(id));return v?carLabel(v):'';};
 const note=String(m.description||'').split(' · ').slice(c&&c.vehicleId?2:1).join(' · ');
 const d=document.createElement('dialog');d.className='oc-dialog';d.dataset.cnDialog='';
 d.innerHTML=`<form><h2>Corregir atajo</h2><div class="oc-caja-form">
  <label>Fecha<input name="date" type="date" required value="${esc(m.date||'')}"></label>
  <label>Monto<input name="amount" type="number" min="1" step="1" required value="${esc(m.amount??'')}"></label>
  <label>Ingreso o egreso<select name="direction"><option value="${SAL}"${m.direction===SAL?' selected':''}>Egreso</option><option value="${ENT}"${m.direction===ENT?' selected':''}>Ingreso</option></select></label>
  <label>Cuenta<select name="accountId">${acc.map(a=>`<option value="${esc(a.id)}"${a.id===m.accountId?' selected':''}>${esc(a.name)}</option>`).join('')}</select></label>
  <label>Concepto<select name="conceptId"><option value="">Por asignar</option>${s.concepts.filter(x=>!['APORTE_CAPITAL','PRESTAMO','TRANSFERENCIA'].includes(x.nature)).map(x=>`<option value="${esc(x.id)}"${c&&c.id===x.id?' selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
  <label>Auto (si es de auto)<input name="car" list="cn-cars" placeholder="Patente, marca o modelo" value="${esc(c&&c.vehicleId?carOf(c.vehicleId):'')}"></label>
  <label>Comentario<input name="note" maxlength="120" value="${esc(note)}"></label>
 </div><p role="status"></p><button type="submit">Guardar corrección</button> <button type="button" id="cn-cancel">Cancelar</button></form>`;
 document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();d.querySelector('#cn-cancel').onclick=()=>d.close();
 d.querySelector('form').onsubmit=async e=>{
  e.preventDefault();const st=d.querySelector('[role=status]'),f=Object.fromEntries(new FormData(e.target)),btn=d.querySelector('[type=submit]');
  const carTxt=String(f.car||'').trim(),v=carTxt?carFind(carTxt):null;
  if(carTxt&&!v){st.textContent='Elige un auto de la lista (patente, marca o modelo).';return;}
  btn.disabled=true;st.textContent='Guardando…';
  try{const next=await config.quickEdit(m,{date:f.date,amount:Number(f.amount),direction:f.direction,accountId:f.accountId,conceptId:f.conceptId,vehicleId:v?String(v.id):'',note:f.note});
   if(next)replace(next);d.close();s.message='Atajo corregido.';draw(el);if(mode==='nueva'){matched=false;autoMatch(el);}}
  catch(err){st.textContent=err.message;btn.disabled=false;}
 };
}
function setupDialog(el){
 const infos=accountsInfo(),defaults=a=>a.opening!==null?a.opening:/mercado/i.test(a.name)?3402265:/^caja\b/i.test(a.name)?5040000:0;
 const d=document.createElement('dialog');d.className='oc-dialog';d.dataset.cnDialog='';
 d.innerHTML=`<form><h2>Saldos iniciales al cierre del ${esc(fmtDate(start))}</h2><div class="oc-caja-form">${infos.map(a=>`<label>${esc(a.name)}<input name="${esc(a.id)}" type="number" step="1" required value="${defaults(a)}"></label>`).join('')}</div><p role="status"></p><button type="submit">Guardar saldos</button> <button type="button" id="cn-cancel">Cancelar</button></form>`;
 document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();d.querySelector('#cn-cancel').onclick=()=>d.close();
 d.querySelector('form').onsubmit=async e=>{
  e.preventDefault();const status=d.querySelector('[role=status]'),f=new FormData(e.target);
  try{for(const a of infos){status.textContent='Guardando '+a.name+'…';const cur=accountsInfo().find(x=>x.id===a.id);await config.saveBalance(a.id,Number(f.get(a.id)),start,cur.version);}
   d.close();s.message='Saldos iniciales guardados.';draw(el);}
  catch(err){status.textContent=err.message;}
 };
}
function upsertConcept(c){if(!s)return;const i=s.concepts.findIndex(x=>x.id===c.id);if(i>=0)s.concepts[i]=c;else s.concepts.push(c);}
root.OCCajaNueva={...api,upsertConcept,accountBalances,tokenDialog:el=>tokenDialog(el),setup,reset,markup,mount,snapshot,replaceMovements,addMovements,movementsBySource,removeMovement};
})(typeof globalThis==='undefined'?this:globalThis);
