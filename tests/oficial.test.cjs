const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve('../backend/Oficial.gs'),'utf8'),ctx);
const J=x=>JSON.parse(JSON.stringify(x));
const foto=(id,h)=>({g:'https://northsystem-northsystem-api-prod.xsznoh.easypanel.host/api/v1/vehicles/'+id+'/photo/'+h+'.jpg',t:'x'});
const autos=[{slug:'manual-e81363dc0689',marca:'Ford',modelo:'F-150',version:'5.0 CC LARIAT LUXURY AT 4X4',anio:2020,km:142000,precio:25980000,precioAntes:null,transmision:null,combustible:'Bencina',tipo:null,color:'AZUL',descripcion:'línea "con comillas" y [corchetes]\n',vendido:'$undefined',fotos:[foto(3589717,'2670388df51b48d1b062bc518659d267')]},
 {slug:'claxo-6adfbbc0755387ba7db4b7a0',marca:'Volkswagen',modelo:'Polo 1.0 TSI AT',version:'1.0 TSI AT',anio:2024,km:35900,precio:14480000,transmision:'Automática',combustible:'Bencina',tipo:'Hatchback',color:'Blanco',vendido:'$undefined',fotos:[]},
 {slug:'manual-490b06878fbe',marca:'Honda',modelo:'CR-V',version:null,anio:2013,km:85200,precio:9980000,vendido:true,fotos:[]}];
// Igual que Next.js: el JSON va como texto escapado dentro de self.__next_f.push([1,"..."]) y puede venir partido en varios push.
const payload='1:"$Sreact.fragment"\n18:["$","$L18",null,{"autos":'+JSON.stringify(autos)+',"total":31}]\n';
const cut=Math.floor(payload.length/2);
const html='<html><body><a href="/autos/manual-e81363dc0689">x</a><script>self.__next_f.push([1,'+JSON.stringify(payload.slice(0,cut))+'])</script><script>self.__next_f.push([1,'+JSON.stringify(payload.slice(cut))+'])</script></body></html>';
test('Lista embebida de /stock, aunque venga partida en varios push',()=>{
 const l=ctx.osWebAutos_(html);assert.equal(l.length,3);assert.equal(l[0].descripcion,'línea "con comillas" y [corchetes]\n');
 assert.equal(ctx.osWebAutos_('<html>sin datos</html>'),null);
});
test('Auto normalizado: versión separada del modelo, foto e id del CRM, vendido de la vitrina',()=>{
 const [f,p,h]=ctx.osWebAutos_(html).map(ctx.osWebCar_);
 assert.deepEqual(J([f.kind,f.key,f.marca,f.modelo,f.version,f.anio,f.kilometraje,f.precio,f.crm,f.estado,f.transmision]),['manual','e81363dc0689','Ford','F-150','5.0 CC LARIAT LUXURY AT 4X4',2020,142000,25980000,'3589717','DISPONIBLE','']);
 assert.equal(f.imagen,'https://northsystem-northsystem-api-prod.xsznoh.easypanel.host/api/v1/vehicles/3589717/photo/2670388df51b48d1b062bc518659d267.jpg');
 assert.deepEqual(J([p.kind,p.key,p.modelo,p.version,p.carroceria]),['claxo','6adfbbc0755387ba7db4b7a0','Polo','1.0 TSI AT','Hatchback']);
 assert.equal(h.estado,'VENDIDO');assert.equal(ctx.osWebCar_({slug:'otro-xx'}),null);
});
test('Unión de autos «manual-»: patente o una sola coincidencia segura',()=>{
 const rows=[{vehiculo_id:'103',marca:'Mercedes Benz',anio:2013,kilometraje:112000,patente:'FSKR79'},{vehiculo_id:'x',marca:'Ford',anio:2020,kilometraje:141000},{vehiculo_id:'y',marca:'Ford',anio:2019,kilometraje:141000},{vehiculo_id:'z',marca:'Ford',anio:2020,kilometraje:90000,web_id:'manual-otro'}];
 assert.equal(ctx.osWebMatch_({marca:'Ford',anio:2020,kilometraje:142000},rows).vehiculo_id,'x');
 assert.equal(ctx.osWebMatch_({patente:'FSKR79'},rows).vehiculo_id,'103');
 assert.equal(ctx.osWebMatch_({marca:'Ford',anio:2020,kilometraje:142000},rows.concat([{vehiculo_id:'w',marca:'FORD',anio:2020,kilometraje:143000}])),null);
 assert.equal(ctx.osWebMatch_({marca:'KIA MOTORS',anio:2015,kilometraje:129700},[{vehiculo_id:'k',marca:'Kia',anio:2015,kilometraje:130000}]).vehiculo_id,'k');
});
