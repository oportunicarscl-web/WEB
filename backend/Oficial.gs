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
// - Si la página no responde o no trae autos, no se cambia nada.
const OC_WEB_BASE='https://oportunicars.cl';
const OC_WEB_COLS=['web_id','web_url','web_crm_id','web_presente','web_estado','web_actualizado_at','web_titulo','web_transmision','web_combustible','web_carroceria',
 'claxo_precio','claxo_kilometraje','claxo_imagen_url'];
const OC_WEB_BRANDS=['mercedes benz','mercedes-benz','great wall','land rover','alfa romeo','aston martin','rolls royce','kia motors','mini cooper'];

// ---------- Lectura y análisis de la página (funciones puras, probadas en tests) ----------
function osWebDecode_(s){
 return String(s||'').replace(/&#x([0-9a-f]+);/gi,(m,h)=>String.fromCharCode(parseInt(h,16))).replace(/&#(\d+);/g,(m,d)=>String.fromCharCode(Number(d)))
  .replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
}
// Texto visible, una línea por bloque (sin scripts ni estilos).
function osWebText_(html){
 return osWebDecode_(String(html||'').replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ')
  .replace(/<(br|\/p|\/div|\/h\d|\/li|\/span|\/dt|\/dd|\/td|\/th|\/a|\/button)[^>]*>/gi,'\n').replace(/<[^>]+>/g,' '))
  .split('\n').map(l=>l.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n');
}
// Códigos de los autos publicados en /stock: claxo-<id> o manual-<id>.
function osWebSlugs_(html){
 const out=[],seen={},re=/\/autos\/((claxo|manual)-([a-z0-9]{6,40}))(?=["'?#\/\s\\])/gi;let m;
 while((m=re.exec(String(html||'')))){const slug=m[1].toLowerCase();if(!seen[slug]){seen[slug]=1;out.push({slug:slug,kind:m[2].toLowerCase(),key:m[3].toLowerCase()});}}
 return out;
}
const osWebNum_=s=>{const n=Number(String(s||'').replace(/[^\d]/g,''));return isFinite(n)&&n>0?n:'';};
// Busca un valor en el JSON que Next.js deja en la página (self.__next_f / __NEXT_DATA__), probando varios nombres de campo.
function osWebJson_(html,keys){
 const src=String(html||'').replace(/\\\\"/g,'"').replace(/\\"/g,'"');
 for(let i=0;i<keys.length;i++){const re=new RegExp('"'+keys[i]+'"\\s*:\\s*("([^"]{1,200})"|(-?\\d+(?:\\.\\d+)?))','i'),m=re.exec(src);if(m)return m[2]!==undefined?osWebDecode_(m[2]):m[3];}
 return '';
}
// Valor que sigue a una etiqueta visible («Año», «Kilometraje», «Transmisión»…), en la misma línea o en la siguiente.
function osWebLabel_(text,labels){
 const lines=text.split('\n');
 for(let i=0;i<lines.length;i++){for(let k=0;k<labels.length;k++){const L=labels[k],l=lines[i];
  const same=new RegExp('^'+L+'\\s*:?\\s*(.+)$','i').exec(l);if(same&&same[1].trim())return same[1].trim();
  if(new RegExp('^'+L+'\\s*:?$','i').test(l)&&lines[i+1])return lines[i+1].trim();}}
 return '';
}
// Separa «Mercedes Benz Clase GLC 220D 2020» en marca, modelo y versión (marcas de dos palabras incluidas).
function osWebSplitTitle_(title){
 let t=String(title||'').replace(/\s+—\s+OportuniCars.*$/i,'').replace(/\s+-\s+OportuniCars.*$/i,'').trim(),anio='';
 const y=/\s((?:19|20)\d{2})$/.exec(t);if(y){anio=Number(y[1]);t=t.slice(0,y.index).trim();}
 const low=t.toLowerCase(),multi=OC_WEB_BRANDS.find(b=>low.indexOf(b+' ')===0);
 const words=t.split(' '),nb=multi?multi.split(/[\s-]/).length:1,marca=words.slice(0,nb).join(' '),rest=words.slice(nb);
 // «Clase GLC» es el modelo completo en Mercedes; en el resto, el modelo es la primera palabra.
 const nm=/^clase$/i.test(rest[0]||'')&&rest[1]?2:1;
 return {marca:marca,modelo:rest.slice(0,nm).join(' '),version:rest.slice(nm).join(' '),anio:anio,titulo:t};
}
// Ficha de un auto a partir del HTML de /autos/<slug>.
function osWebParse_(html,slug){
 const h=String(html||''),text=osWebText_(h),tm=/<title[^>]*>([\s\S]*?)<\/title>/i.exec(h),title=osWebDecode_(tm?tm[1]:'').trim();
 const t=osWebSplitTitle_(title);
 const marca=osWebJson_(h,['brand','marca','make'])||t.marca,modelo=osWebJson_(h,['model','modelo'])||t.modelo;
 const version=osWebJson_(h,['version','trim','versionName'])||t.version;
 const anio=osWebNum_(osWebJson_(h,['year','anio','año']))||osWebNum_(osWebLabel_(text,['Año']))||t.anio;
 const km=osWebNum_(osWebJson_(h,['mileage','kilometers','km','kilometraje']))||osWebNum_(osWebLabel_(text,['Kilometraje','Kilómetros','Km']));
 // Precio: el primer «$…» de la ficha que no sea cuota mensual (la cuota lleva «/mes»).
 let precio=osWebNum_(osWebJson_(h,['price','precio','listPrice']));
 if(!precio){const re=/\$\s?([\d.]{6,})(?!\s*\/\s*mes)(?![\d.])/g;let m;while((m=re.exec(text))){const after=text.slice(m.index,m.index+m[0].length+8);if(!/\/\s*mes/i.test(after)){precio=osWebNum_(m[1]);break;}}}
 const patente=String(osWebJson_(h,['licensePlate','plate','patente','ppu'])||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
 // Fotos del CRM (pueden venir codificadas dentro de /_next/image?url=…).
 const flat=h.replace(/%3A/gi,':').replace(/%2F/gi,'/'),pr=/(https?:\/\/[a-z0-9.-]+)\/api\/v1\/vehicles\/(\d+)\/photo\/([a-z0-9]+\.(?:jpg|jpeg|png|webp))/gi,photos=[];let p,crm='';
 while((p=pr.exec(flat))){const u=p[1]+'/api/v1/vehicles/'+p[2]+'/photo/'+p[3];crm=crm||p[2];if(photos.indexOf(u)<0)photos.push(u);}
 const estado=/\bvendido\b/i.test(text)&&!/disponible/i.test(text)?'VENDIDO':/\breservado\b/i.test(text)?'RESERVADO':'DISPONIBLE';
 return {slug:slug,url:OC_WEB_BASE+'/autos/'+slug,titulo:t.titulo||title,marca:String(marca||'').trim(),modelo:String(modelo||'').trim(),version:String(version||'').trim(),
  anio:anio,kilometraje:km,precio:precio,patente:patente,imagen:photos[0]||'',fotos:photos.length,crm:crm,estado:estado,
  color:osWebLabel_(text,['Color']),transmision:osWebLabel_(text,['Transmisión','Transmision']),combustible:osWebLabel_(text,['Combustible','Motor']),carroceria:osWebLabel_(text,['Carrocería','Carroceria'])};
}
const osWebNorm_=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'');
// Ficha existente para un auto «manual-»: misma patente, o una sola coincidencia por marca + año + km (±3 % o 2.000 km).
function osWebMatch_(car,rows){
 const free=rows.filter(r=>!String(r.web_id||'').trim());
 if(car.patente){const byPlate=free.filter(r=>osWebNorm_(r.patente)===osWebNorm_(car.patente));if(byPlate.length===1)return byPlate[0];}
 if(!car.anio||!car.kilometraje||!car.marca)return null;
 const brand=osWebNorm_(car.marca).slice(0,5),tol=Math.max(2000,car.kilometraje*0.03);
 const c=free.filter(r=>Number(r.anio)===Number(car.anio)&&osWebNorm_(r.marca).slice(0,5)===brand&&Math.abs((Number(r.kilometraje)||0)-car.kilometraje)<=tol);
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
 const slugs=osWebSlugs_(list.getContentText());if(!slugs.length||slugs.length>2000)throw Error('La página oficial no trajo autos; inventario conservado.');
 const resp=UrlFetchApp.fetchAll(slugs.map(s=>({url:OC_WEB_BASE+'/autos/'+s.slug,muteHttpExceptions:true,followRedirects:true,headers:{'User-Agent':'Mozilla/5.0 (OportunicarsAdmin)'}})));
 const cars=[],fallas=[];
 slugs.forEach((s,i)=>{const r=resp[i];if(r.getResponseCode()!==200){fallas.push(s.slug+' ('+r.getResponseCode()+')');return;}const c=osWebParse_(r.getContentText(),s.slug);c.kind=s.kind;c.key=s.key;cars.push(c);});
 if(!cars.length)throw Error('No se pudo leer ninguna ficha de la página oficial; inventario conservado.');
 if(!opt.dryRun)osWebEnsure_();
 const t=ocTable_('OC_MAESTROS_ID','VEHICULOS'),prod=t.rows.filter(ocProd_),now=new Date().toISOString(),plan=[],seenIds={};
 cars.forEach(c=>{
  let row=null,how='';
  row=prod.find(r=>String(r.web_id||'')===c.slug);if(row)how='ya enlazado';
  if(!row&&c.kind==='claxo'){row=prod.find(r=>String(r.vehiculo_id)===c.key);if(row)how='mismo id de Claxo';}
  if(!row){row=osWebMatch_(c,prod);if(row)how=c.patente?'misma patente':'marca + año + km';}
  plan.push({web:c.slug,titulo:c.titulo,precio:c.precio,km:c.kilometraje,ficha:row?String(row.vehiculo_id):'NUEVA',como:how||'nueva ficha'});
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
 if(opt.dryRun)return {publicados:slugs.length,leidos:cars.length,fallas:fallas,plan:plan,ejemplo:cars[0]};
 // Lo que estaba en la web y ya no aparece: no publicado (no se borra ni se marca vendido).
 let retirados=0;prod.filter(r=>String(r.web_presente)==='SI'&&!seenIds[String(r.vehiculo_id)]).forEach(r=>{ocPatchRow_(t,r._row,{web_presente:'NO',web_actualizado_at:now});retirados++;});
 const props=PropertiesService.getScriptProperties();
 if(!props.getProperty('OC_CLAXO_ULTIMA_REAL'))props.setProperty('OC_CLAXO_ULTIMA_REAL',props.getProperty('OC_CLAXO_LAST_SYNC')||'');
 props.setProperty('OC_WEB_LAST_SYNC',now);props.setProperty('OC_CLAXO_LAST_SYNC',now); // la web muestra esta fecha como «última sincronización»
 if(typeof osAudit_==='function')osAudit_({id:'SISTEMA_WEB'},'SYNC_WEB','VEHICULOS','oportunicars.cl',{publicados:slugs.length,leidos:cars.length,nuevos:plan.filter(p=>p.ficha==='NUEVA').length,retirados:retirados,fallas:fallas});
 return {fuente:'oportunicars.cl',total:cars.length,added:plan.filter(p=>p.ficha==='NUEVA').length,updated:plan.filter(p=>p.ficha!=='NUEVA').length,retirados:retirados,fallas:fallas,at:now};
}
