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
