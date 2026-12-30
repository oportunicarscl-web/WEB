(function(root){
'use strict';
// Configuración extra: Socios (lista cerrada para los aportes), aportes sin socio y Conceptos de caja (crear/editar).
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Number.isFinite(n)?new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n):'—';
const fmtDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v.slice(8,10)+'-'+v.slice(5,7)+'-'+v.slice(0,4):'Sin fecha';
const norm=v=>String(v||'').trim().toLowerCase();
// Socio sugerido para un aporte: el ya escrito o un nombre que aparezca en la descripción (TUTU = Gonzalo).
function suggest(m,socios,alias={tutu:'gonzalo'}){
 const names=socios.map(x=>x.nombre),hit=n=>names.find(x=>norm(x)===norm(n));
 if(m.socio&&hit(m.socio))return hit(m.socio);
 const d=norm(m.description);
 for(const n of names)if(d.includes(norm(n)))return n;
 for(const [a,n] of Object.entries(alias))if(d.includes(a)&&hit(n))return hit(n);
 return '';
}
const api={suggest};
if(typeof module!=='undefined')module.exports=api;
if(!root.document)return;

let config=null,s=null,cache=null,pending=null;
function reset(){config=null;s=null;cache=null;pending=null;document.querySelectorAll('[data-cf-dialog]').forEach(d=>d.remove());}
function setup(options={}){config=options;s={message:'',busy:false,picks:{}};}
// Lista de socios (una sola consulta; la reutilizan Caja histórica y esta vista).
async function socios(force){
 if(!config?.call)return [];
 if(cache&&!force)return cache;
 if(!pending)pending=config.call('socios',{}).then(r=>{cache=r||[];pending=null;return cache;},e=>{pending=null;throw e;});
 return pending;
}
function markup(){return '<div id="oc-config-extra"></div>';}
function mount(parent){const el=parent.querySelector('#oc-config-extra');if(!el||!s)return;draw(el);if(!cache)socios().then(()=>draw(el),e=>{s.message=e.message;draw(el);});if(config.isAdmin&&!s.integ&&!s.iloading){s.iloading=true;loadInteg(el).finally(()=>{s.iloading=false;});}}
const concepts=()=>root.OCCajaNueva?.snapshot()?.concepts||[];
// Mismo criterio que el Resumen (system-core): aportes de capital que son ingreso, con monto, en la caja.
const aportes=()=>(root.OCCajaNueva?.snapshot()?.movements||[]).filter(m=>m.classification?.nature==='APORTE_CAPITAL'&&m.direction==='ENTRADA'&&Number.isFinite(m.amount));
const NAT={GASTO:'Gasto',COSTO:'Costo',INGRESO:'Ingreso',TRANSFERENCIA:'Transferencia',APORTE_CAPITAL:'Aporte de capital',PRESTAMO:'Préstamo'};
function draw(el){
 const list=cache||[],names=new Set(list.map(x=>norm(x.nombre))),ap=aportes(),bad=ap.filter(m=>!names.has(norm(m.socio)));
 const by={};ap.filter(m=>names.has(norm(m.socio))).forEach(m=>{const k=list.find(x=>norm(x.nombre)===norm(m.socio)).nombre;by[k]=(by[k]||0)+m.amount;});
 el.innerHTML=`${s.message?`<p role="status">${esc(s.message)}</p>`:''}
 ${config.isAdmin?integ():''}
 <section class="oc-card"><h2>Socios</h2><p>Lista cerrada para asignar los aportes de capital (siempre ingresos).</p>
  ${cache?`<div class="oc-table-scroll"><table class="lq-table"><thead><tr><th>Socio</th><th>Aportado (caja)</th><th>Estado</th><th></th></tr></thead><tbody>${list.map(x=>`<tr><td><b>${esc(x.nombre)}</b></td><td>${money(by[x.nombre]||0)}</td><td>${x.habilitado==='NO'?'Deshabilitado':'Activo'}</td><td><button data-cf-socio="${esc(x.socio_id)}">Editar</button></td></tr>`).join('')||'<tr><td colspan="4">Aún no hay socios.</td></tr>'}</tbody></table></div>
  <p><button id="cf-socio-new"${s.busy?' disabled':''}>Agregar socio</button></p>`:'<p>Cargando socios…</p>'}
 </section>
 ${cache&&bad.length?`<section class="oc-card"><h2>Aportes sin socio (${bad.length})</h2><p>Aportes de capital cuyo socio está vacío o no está en la lista. Elige el socio de cada uno (viene sugerido desde la descripción).</p>
  <div class="oc-table-scroll"><table class="lq-table"><thead><tr><th>Fecha</th><th>Cuenta</th><th>Descripción</th><th>Monto</th><th>Socio</th></tr></thead><tbody>
  ${bad.map(m=>{const pick=s.picks[m.id]??suggest(m,list);return `<tr><td>${esc(fmtDate(m.date))}</td><td>${esc(m.account)}</td><td>${esc(m.description)}${m.socio?` <small>(«${esc(m.socio)}»)</small>`:''}</td><td>${money(m.amount)}</td><td><select data-cf-pick="${esc(m.id)}"><option value="">Elegir…</option>${list.filter(x=>x.habilitado!=='NO').map(x=>`<option${x.nombre===pick?' selected':''}>${esc(x.nombre)}</option>`).join('')}</select></td></tr>`;}).join('')}
  </tbody></table></div><p><button id="cf-apply"${s.busy?' disabled':''}>Guardar socios elegidos</button></p></section>`:''}
 ${parkingCard()}
 <section class="oc-card"><h2>Conceptos de caja</h2><p>Los conceptos con que se clasifican los movimientos en Caja y bancos y Caja histórica.</p>
  <div class="oc-table-scroll"><table class="lq-table"><thead><tr><th>Concepto</th><th>Categoría</th><th>Qué es</th><th>Costo</th><th>Auto</th><th></th></tr></thead><tbody>
  ${concepts().map(c=>`<tr><td><b>${esc(c.name)}</b>${c.recurring?' <small>· recurrente</small>':''}</td><td>${esc(c.category)}</td><td>${esc(NAT[c.nature]||c.nature)}</td><td>${esc(c.cost==='NO_APLICA'?'—':c.cost==='FIJO'?'Fijo':'Variable')}</td><td>${esc(c.vehicleOperation||'—')}</td><td>${config.canManage?`<button data-cf-concept="${esc(c.id)}">Editar</button>`:''}</td></tr>`).join('')}
  </tbody></table></div>${config.canManage?`<p><button id="cf-concept-new">Crear concepto</button></p>`:'<p><small>Solo Gerencia o Administración edita conceptos.</small></p>'}</section>`;
 wire(el);
}
// Costo de estacionamiento: sobre N días de inventario, cada día extra suma el valor por día al costo del auto.
// ---- Claves e integraciones (solo Alex): todo lo que cambia si se rota una clave, en un solo lugar. Los secretos nunca se muestran.
const chipI=(ok,yes,no,warn)=>'<span class="oc-chip '+(ok?'oc-chip-ok':warn?'oc-chip-warn':'oc-chip-bad')+'">'+esc(ok?yes:no)+'</span>';
const fmtAt=v=>{const d=v?new Date(v):null;return d&&!isNaN(d)?d.toLocaleString('es-CL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'nunca';};
const saved=(has,endv)=>has?'guardada ····'+endv+' · escribe para reemplazar':'sin guardar';
function integ(){
 const d=s.integ,busy=s.ibusy?' disabled':'';
 if(!d)return `<section class="oc-card" id="cf-integ"><h2>Claves e integraciones</h2><p>${s.ierror?esc(s.ierror):'Cargando estado de las conexiones…'}</p></section>`;
 const mp=d.mp||{},lk=d.lark||{},gm=d.gmail||{},larkOk=lk.connected&&lk.hasSecret&&lk.appId,gmOk=!gm.queue||gm.polling;
 return `<section class="oc-card" id="cf-integ"><h2>Claves e integraciones</h2>
 <p>Si cambia una clave, se reemplaza aquí. Los secretos quedan guardados en el sistema y nunca vuelven a mostrarse (solo sus 4 últimos caracteres).</p>
 ${s.imsg?`<p role="status"${s.itone==='bad'?' style="color:#922b24"':''}>${esc(s.imsg)}</p>`:''}
 <h3>Correos</h3>
 <p>Canal elegido: <b>${d.canal==='LARK'?'Lark Mail':'Gmail'}</b> · Gmail ${chipI(gmOk,'operativo','sin activar')} · Lark ${chipI(larkOk,'conectado'+(lk.account?' ('+lk.account+')':''),lk.appId?'falta conectar la cuenta':'sin configurar',lk.appId)}
 ${!gmOk&&!larkOk?'<br><b style="color:#922b24">⚠ Ningún canal puede enviar: los correos programados no saldrán.</b>':(!gmOk||!larkOk)?'<br><small>Si el canal elegido no puede enviar, el correo sale automáticamente por el otro.</small>':''}
 · <a href="?vista=correos">Cambiar canal y destinatarios en Correos</a></p>
 <h4>Lark Mail</h4>
 <form id="cf-lark" class="oc-caja-form">
  <label>App ID<input name="appId" autocomplete="off" value="${esc(lk.appId||'')}" placeholder="cli_…"></label>
  <label>App Secret<input name="appSecret" type="password" autocomplete="off" placeholder="${esc(saved(lk.hasSecret,lk.secretEnd))}"></label>
  <label>Región<select name="domain"><option value="larksuite"${lk.domain!=='feishu'?' selected':''}>Lark (larksuite.com)</option><option value="feishu"${lk.domain==='feishu'?' selected':''}>Feishu (feishu.cn)</option></select></label>
  <p><button type="submit"${busy}>Guardar credenciales de Lark</button> <button type="button" id="cf-lark-conn"${busy}${lk.appId&&lk.hasSecret?'':' disabled title="Guarda primero App ID y App Secret"'}>${lk.connected?'Reconectar cuenta Lark':'Conectar cuenta Lark'}</button> <button type="button" id="cf-integ-re"${busy}>Comprobar</button></p>
 </form>
 <p><small>En la app de Lark (open.larksuite.com › tu app › Seguridad › Redirect URLs) debe estar esta dirección: <code>${esc(lk.redirectUri||'')}</code> <button type="button" id="cf-lark-copy">Copiar</button>. Permisos: <code>${esc(lk.scope||'')}</code>.${lk.connectedAt?' Conectada el '+esc(fmtAt(lk.connectedAt))+'.':''}</small></p>
 <h4>Gmail (oportunicars.cl@gmail.com)</h4>
 <p>Última revisión de la cola: <b>${esc(fmtAt(gm.lastPoll))}</b>${gm.sender?' · remitente '+esc(gm.sender):''}.<br><small>Gmail envía a través de Apps Script con la clave de respaldo. Si esa clave cambia: en Supabase › SQL ejecuta <code>select valor from app.config where clave='respaldo';</code>, pégala en Apps Script › Configuración › Propiedades como <code>OC_RESPALDO_SECRETO</code> y ejecuta <code>activarRespaldoSupabase</code> con la cuenta oportunicars.cl@gmail.com.${gm.editorUrl?' <a href="'+esc(gm.editorUrl)+'" target="_blank" rel="noopener">Abrir Apps Script</a>':''}</small></p>
 <h3>Mercado Pago</h3>
 <p>Access Token ${chipI(mp.token,'guardado ····'+mp.tokenEnd,'falta')} · renovación automática ${chipI(mp.renovable,'activa','sin Client ID/Secret',mp.token)} · última sincronización <b>${esc(fmtAt(mp.lastSync))}</b></p>
 <form id="cf-mp" class="oc-caja-form">
  <label>Access Token<input name="accessToken" type="password" autocomplete="off" placeholder="${esc(saved(mp.token,mp.tokenEnd))}"></label>
  <label>Public Key<input name="publicKey" autocomplete="off" placeholder="${esc(saved(mp.publicKey,mp.publicKeyEnd))}"></label>
  <label>Client ID<input name="clientId" autocomplete="off" placeholder="${esc(saved(mp.clientId,mp.clientIdEnd))}"></label>
  <label>Client Secret<input name="clientSecret" type="password" autocomplete="off" placeholder="${esc(saved(mp.clientSecret,''))}"></label>
  <p><button type="submit"${busy}>Guardar claves de Mercado Pago</button> <small>El Access Token se valida con Mercado Pago antes de guardar. Están en mercadopago.cl › Tus integraciones › Credenciales de producción.</small></p>
 </form></section>`;
}
async function loadInteg(el){if(!config.isAdmin)return;try{s.integ=await config.call('integraciones',{});s.ierror='';}catch(e){s.ierror='No se pudo leer el estado: '+e.message;}draw(el);}
function wireInteg(el){
 const done=(msg,tone)=>{s.ibusy=false;s.imsg=msg;s.itone=tone||'';loadInteg(el);};
 const lf=el.querySelector('#cf-lark');if(lf)lf.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(lf));
  if(!f.appId){s.imsg='Falta el App ID.';s.itone='bad';draw(el);return;}if(!f.appSecret&&!(s.integ&&s.integ.lark&&s.integ.lark.hasSecret)){s.imsg='Falta el App Secret.';s.itone='bad';draw(el);return;}
  s.ibusy=true;s.imsg='Guardando…';draw(el);try{await config.call('mailLarkSave',{appId:f.appId.trim(),appSecret:(f.appSecret||'').trim(),domain:f.domain});done('Credenciales de Lark guardadas. Ahora pulsa «Conectar cuenta Lark».');}catch(err){done(err.message,'bad');}};
 const lc=el.querySelector('#cf-lark-conn');if(lc)lc.onclick=async()=>{const w=window.open('about:blank','_blank');s.ibusy=true;draw(el);
  try{const r=await config.call('mailLarkStart',{redirect:(root.OCGoogleConfig&&root.OCGoogleConfig.endpoint)||''});if(!r.url)throw Error('No llegó el enlace de autorización.');if(w)w.location=r.url;else location.assign(r.url);s.ibusy=false;s.imsg='Acepta en la pestaña de Lark y luego pulsa «Comprobar».';draw(el);}catch(err){if(w)w.close();done(err.message,'bad');}};
 const re=el.querySelector('#cf-integ-re');if(re)re.onclick=()=>{s.imsg='';s.integ=null;draw(el);loadInteg(el);};
 const cp=el.querySelector('#cf-lark-copy');if(cp)cp.onclick=()=>{try{navigator.clipboard.writeText((s.integ.lark||{}).redirectUri||'');cp.textContent='Copiada';}catch(e){}};
 const mf=el.querySelector('#cf-mp');if(mf)mf.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(mf));
  if(!f.accessToken){s.imsg='Para reemplazar claves de Mercado Pago escribe el Access Token (es el que se valida); los demás campos son opcionales.';s.itone='bad';draw(el);return;}
  s.ibusy=true;s.imsg='Validando con Mercado Pago…';draw(el);try{const r=await config.call('saveMpToken',f);done('Claves de Mercado Pago guardadas'+(r&&r.cuenta?' (cuenta '+r.cuenta+')':'')+'.');}catch(err){done(err.message,'bad');}};
}
function parkingCard(){
 const st=config.store?.settings?config.store.settings():{},days=st.parkingDays??30,rate=st.parkingRate??1;
 return `<section class="oc-card"><h2>Costo de estacionamiento</h2><p>Cada auto con más de <b>${esc(days)}</b> días en inventario suma <b>${money(Number(rate))}</b> por día extra a su costo (stock al costo y margen).</p>
  ${config.canManage?`<form id="cf-park" class="oc-caja-form"><label>Días sin costo<input name="parkingDays" type="number" min="0" step="1" required value="${esc(days)}"></label><label>Valor por día extra (CLP)<input name="parkingRate" type="number" min="0" step="1" required value="${esc(rate)}"></label><p><button type="submit"${s.busy?' disabled':''}>Guardar</button></p></form>`:''}</section>`;
}
function dialog(html){const d=document.createElement('dialog');d.className='oc-dialog';d.dataset.cfDialog='';d.innerHTML=html;document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();const c=d.querySelector('[data-cf-cancel]');if(c)c.onclick=()=>d.close();return d;}
function socioDialog(el,x){
 const d=dialog(`<form><h2>${x?'Editar':'Agregar'} socio</h2><div class="oc-caja-form"><label>Nombre<input name="nombre" required maxlength="60" value="${esc(x?.nombre||'')}"></label>
  <label>Estado<select name="habilitado"><option value="SI">Activo</option><option value="NO"${x?.habilitado==='NO'?' selected':''}>Deshabilitado</option></select></label></div>
  ${x?'<p><small>Cambiar el nombre no cambia los aportes ya asignados con el nombre anterior: quedarán en «Aportes sin socio» para reasignarlos.</small></p>':''}
  <p role="status"></p><button type="submit">Guardar</button> <button type="button" data-cf-cancel>Cancelar</button></form>`);
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target)),b=e.target.querySelector('[type=submit]');b.disabled=true;
  try{cache=await config.call('socioSave',{expectedVersion:x?x.version:0,record:{socio_id:x?.socio_id||'',nombre:f.nombre,habilitado:f.habilitado}});d.close();s.message='Socio guardado.';draw(el);}
  catch(err){d.querySelector('[role=status]').textContent=err.message;b.disabled=false;}};
}
async function applyPicks(el){
 const list=cache||[],names=new Set(list.map(x=>norm(x.nombre)));
 const rows=aportes().filter(m=>!names.has(norm(m.socio))).map(m=>[m,s.picks[m.id]??suggest(m,list)]).filter(([,p])=>p);
 if(!rows.length){s.message='Elige al menos un socio.';draw(el);return;}
 if(!config.saveMovement){s.message='Falta la conexión con Google.';draw(el);return;}
 s.busy=true;let n=0;
 for(const [m,p] of rows){s.message=`Guardando ${n+1} de ${rows.length}…`;draw(el);
  try{const saved=await config.saveMovement({...m,socio:p});root.OCCajaNueva?.addMovements([saved]);n++;}catch(e){s.message=e.message+` (${n} guardados)`;break;}}
 s.busy=false;if(n===rows.length)s.message=`${n} aporte${n===1?'':'s'} asignado${n===1?'':'s'}.`;s.picks={};draw(el);
}
function conceptDialog(el,original){
 const c=original||{name:'',category:'',nature:'GASTO',cost:'FIJO',recurring:false,vehicleOperation:''};
 const sel=(name,cur,values)=>`<select name="${name}">${values.map(([v,l])=>`<option value="${v}"${cur===v?' selected':''}>${l}</option>`).join('')}</select>`;
 const d=dialog(`<form><h2>${original?'Editar':'Crear'} concepto</h2><div class="oc-caja-form">
  <label>Nombre<input name="name" required maxlength="100" value="${esc(c.name)}"></label><label>Categoría<input name="category" required maxlength="80" value="${esc(c.category)}"></label>
  <label>Qué es${sel('nature',c.nature,Object.entries(NAT))}</label><label>Tipo de costo${sel('cost',c.cost,[['FIJO','Fijo'],['VARIABLE','Variable'],['NO_APLICA','No aplica']])}</label>
  <label>Se asigna a un auto${sel('op',c.vehicleOperation,[['','No se asigna a un auto'],['COSTO_AUTO','Costo del auto (lavado, combustible…)'],['ARREGLO','Arreglo'],['COMPRA','Compra'],['VENTA','Venta']])}</label>
  <label><input type="checkbox" name="recurring"${c.recurring?' checked':''}> Pago recurrente</label></div>
  <p role="status"></p><button type="submit">Guardar</button> <button type="button" data-cf-cancel>Cancelar</button></form>`);
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),b=e.target.querySelector('[type=submit]');b.disabled=true;
  try{const op=f.get('op')||'';
   const next={id:original?.id||(crypto.randomUUID?crypto.randomUUID():String(Date.now())),name:String(f.get('name')).trim(),category:String(f.get('category')).trim(),nature:op==='VENTA'?'INGRESO':op?'COSTO':f.get('nature'),cost:f.get('cost'),vehicleOperation:op,recurring:f.has('recurring'),version:(original?.version||0)+1};
   if(concepts().some(x=>x.id!==next.id&&norm(x.name)===norm(next.name)))throw Error('Ese concepto ya existe.');
   const saved=await config.saveConcept(next);root.OCCajaNueva?.upsertConcept(saved||next);d.close();s.message='Concepto guardado.';draw(el);}
  catch(err){d.querySelector('[role=status]').textContent=err.message;b.disabled=false;}};
}
function wire(el){
 wireInteg(el);
 const nw=el.querySelector('#cf-socio-new');if(nw)nw.onclick=()=>socioDialog(el,null);
 el.querySelectorAll('[data-cf-socio]').forEach(b=>b.onclick=()=>socioDialog(el,(cache||[]).find(x=>x.socio_id===b.dataset.cfSocio)));
 el.querySelectorAll('[data-cf-pick]').forEach(x=>x.onchange=()=>{s.picks[x.dataset.cfPick]=x.value;});
 const ap=el.querySelector('#cf-apply');if(ap)ap.onclick=()=>applyPicks(el);
 const pk=el.querySelector('#cf-park');if(pk)pk.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(pk));s.busy=true;s.message='Guardando…';draw(el);
  try{const r=await config.call('saveSettings',{parkingDays:Number(f.parkingDays),parkingRate:Number(f.parkingRate)});config.store?.setSettings(r);s.message='Costo de estacionamiento guardado: se aplica a todos los autos.';}catch(err){s.message=err.message;}
  s.busy=false;draw(el);};
 const nc=el.querySelector('#cf-concept-new');if(nc)nc.onclick=()=>conceptDialog(el,null);
 el.querySelectorAll('[data-cf-concept]').forEach(b=>b.onclick=()=>conceptDialog(el,concepts().find(c=>c.id===b.dataset.cfConcept)));
}
root.OCConfig={...api,setup,reset,markup,mount,socios};
})(typeof globalThis==='undefined'?this:globalThis);
