const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve('../backend/Oficial.gs'),'utf8'),ctx);
const img=(id,h)=>'/_next/image?url=https%3A%2F%2Fnorthsystem-northsystem-api-prod.xsznoh.easypanel.host%2Fapi%2Fv1%2Fvehicles%2F'+id+'%2Fphoto%2F'+h+'.jpg&amp;w=1920&amp;q=75';
const stock=`<html><body><h1>22 autos</h1><a href="/autos/manual-e81363dc0689"><img src="${img(3589717,'2670388df51b48d1b062bc518659d267')}"><h3>Ford F-150</h3><p>2020 · 142.000 km</p><b>$25.980.000</b><small>$556.123/mes</small></a>
<a href="/autos/claxo-6a145b53e0bff216c506630a">Honda Ridgeline</a><a href="/autos/claxo-6a145b53e0bff216c506630a">otra vez</a><a href="/stock">Stock</a></body></html>`;
const ficha=`<html><head><title>Honda Ridgeline 3.5 RT AWD 2014 — OportuniCars</title></head><body><script>self.__next_f.push([1,"..."])</script>
<span>Disponible en Las Condes</span><h1>Honda Ridgeline</h1><p>3.5 RT AWD</p><div><b>$10.980.000</b></div><p>$235.036/mes</p>
<dl><dt>Año</dt><dd>2014</dd><dt>Kilometraje</dt><dd>251.500 km</dd><dt>Transmisión</dt><dd>Automática</dd><dt>Motor</dt><dd>Bencina</dd><dt>Carrocería</dt><dd>Camioneta</dd><dt>Color</dt><dd>Gris</dd></dl>
<img src="${img(3492054,'18ea233072924a77bf221ae91a82bdde')}"><img src="${img(3492054,'6d10a6b0c906442ea473b79a6039ba41')}"></body></html>`;
test('Stock oficial: códigos claxo- y manual- sin repetir',()=>{
 const s=ctx.osWebSlugs_(stock);assert.deepEqual(JSON.parse(JSON.stringify(s.map(x=>x.slug))),['manual-e81363dc0689','claxo-6a145b53e0bff216c506630a']);assert.equal(s[1].key,'6a145b53e0bff216c506630a');
});
test('Ficha oficial: marca, modelo, versión, año, km, precio (no la cuota), foto del CRM y datos técnicos',()=>{
 const c=ctx.osWebParse_(ficha,'claxo-6a145b53e0bff216c506630a');
 assert.deepEqual([c.marca,c.modelo,c.version,c.anio,c.kilometraje,c.precio],['Honda','Ridgeline','3.5 RT AWD',2014,251500,10980000]);
 assert.equal(c.imagen,'https://northsystem-northsystem-api-prod.xsznoh.easypanel.host/api/v1/vehicles/3492054/photo/18ea233072924a77bf221ae91a82bdde.jpg');
 assert.deepEqual([c.fotos,c.crm,c.estado,c.transmision,c.combustible,c.carroceria,c.color],[2,'3492054','DISPONIBLE','Automática','Bencina','Camioneta','Gris']);
});
test('Títulos con marcas de dos palabras y Clase de Mercedes',()=>{
 const m=ctx.osWebSplitTitle_('Mercedes Benz Clase GLC 220D DIESEL 4MATIC 2020 — OportuniCars');
 assert.deepEqual([m.marca,m.modelo,m.version,m.anio],['Mercedes Benz','Clase GLC','220D DIESEL 4MATIC',2020]);
 const g=ctx.osWebSplitTitle_('Great Wall Poer ELITE 4X4 2.0 2023');assert.deepEqual([g.marca,g.modelo,g.version],['Great Wall','Poer','ELITE 4X4 2.0']);
});
test('JSON de Next.js tiene prioridad cuando trae patente y campos explícitos',()=>{
 const c=ctx.osWebParse_('<title>Ford F-150 2020 — OportuniCars</title><script>self.__next_f.push([1,"{\\"brand\\":\\"Ford\\",\\"model\\":\\"F-150\\",\\"licensePlate\\":\\"lk-ty 52\\",\\"price\\":25980000,\\"mileage\\":142000}"])</script>','manual-e81363dc0689');
 assert.deepEqual([c.marca,c.modelo,c.patente,c.precio,c.kilometraje],['Ford','F-150','LKTY52',25980000,142000]);
});
test('Unión de autos «manual-»: patente o una sola coincidencia segura',()=>{
 const rows=[{vehiculo_id:'103',marca:'Mercedes Benz',anio:2013,kilometraje:112000,patente:'FSKR79'},{vehiculo_id:'x',marca:'Ford',anio:2020,kilometraje:141000},{vehiculo_id:'y',marca:'Ford',anio:2019,kilometraje:141000},{vehiculo_id:'z',marca:'Ford',anio:2020,kilometraje:90000,web_id:'manual-otro'}];
 assert.equal(ctx.osWebMatch_({marca:'Ford',anio:2020,kilometraje:142000},rows).vehiculo_id,'x');
 assert.equal(ctx.osWebMatch_({patente:'FSKR79'},rows).vehiculo_id,'103');
 assert.equal(ctx.osWebMatch_({marca:'Ford',anio:2020,kilometraje:142000},rows.concat([{vehiculo_id:'w',marca:'FORD',anio:2020,kilometraje:143000}])),null);
});
