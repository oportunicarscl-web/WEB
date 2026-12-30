// Dividir pago con partes de sentido contrario (comisión de link de pago dentro de un ingreso).
const test=require('node:test'),assert=require('node:assert');
const src=require('fs').readFileSync(require('path').join(__dirname,'../backend/desplegado/Carga.gs'),'utf8');
const fn=src.match(/function ocMovSplit_\(p,actor\)\{[\s\S]*?\n\}/)[0];
function correr(mov,parts,mode){
 const added=[],headers=['movimiento_id','cuenta_id','fecha_operacion','moneda','direccion','monto','descripcion','referencia','hash_origen','ambiente','estado_registro','origen','monto_confirmado','incluir_en_saldo','estado_importacion','concepto_id','concepto_nombre','naturaleza','estado_clasificacion','observacion','version','created_at','created_by','updated_at','updated_by'];
 const t={headers,rows:[],sheet:{getLastRow:()=>10}};
 const env={ocTable_:()=>({...t,rows:[]}),ocMovRow_:()=>mov,Utilities:{getUuid:()=>'abcd-1234'},osAudit_:()=>{},ocPatchRow_:(tt,row,o)=>{if(row===11)added.push(o);},ocBump_:(r,a,p)=>p,ocSlimMov_:x=>x};
 const f=new Function(...Object.keys(env),fn+';return ocMovSplit_;')(...Object.values(env));
 // ocPatchRow_ recibe siempre getLastRow()+1 = 11 para filas nuevas; la del original es _row 5
 const r=f({id:mov.movimiento_id,expectedVersion:1,parts,mode},{id:'u1'});return {r,added};
}
const base={movimiento_id:'MP-1',_row:5,version:1,cuenta_id:'CTA-MERCADO-PAGO',fecha_operacion:'2026-12-29',direccion:'ENTRADA',monto:100000,descripcion:'Link de pago',monto_confirmado:'SI',incluir_en_saldo:'SI',concepto_id:'VENTA',concepto_nombre:'Venta',naturaleza:'INGRESO'};
test('ingreso neto 100.000 → venta +103.000 y comisión −3.000 (sale); el saldo no cambia',()=>{
 const {r}=correr({...base},[-3000,103000]);
 const k=r.children;assert.equal(k.length,2);
 assert.deepEqual(k.map(x=>[x.direccion,x.monto]),[['SALIDA',3000],['ENTRADA',103000]]);
 assert.equal(k.reduce((s,x)=>s+(x.direccion==='ENTRADA'?x.monto:-x.monto),0),100000);
 assert.equal(k[0].concepto_id,'');assert.equal(k[0].estado_clasificacion,'PENDIENTE'); // la comisión se asigna aparte
 assert.equal(k[1].concepto_id,'VENTA'); // la parte en el mismo sentido conserva el concepto
});
test('partes del mismo signo siguen funcionando igual',()=>{
 const {r}=correr({...base},[40000,60000]);assert.deepEqual(r.children.map(x=>[x.direccion,x.monto]),[['ENTRADA',40000],['ENTRADA',60000]]);
});
test('rechaza sumas que no cuadran, partes en cero o todas en sentido contrario',()=>{
 assert.throws(()=>correr({...base},[-3000,100000]),/sumar exactamente/);
 assert.throws(()=>correr({...base},[0,100000]),/distinto de cero/);
 assert.throws(()=>correr({...base},[-50000,-50000]),/mismo sentido/);
 assert.throws(()=>correr({...base,direccion:''},[-3000,103000]),/ingreso o egreso/);
});
test('separar comisión: bruto 1.681.426 con comisión 181.426 → entra 1.681.426 y sale 181.426; llega 1.500.000',()=>{
 const {r}=correr({...base,monto:1681426,concepto_id:'',naturaleza:''},[1681426,-181426],'comision');
 assert.deepEqual(r.children.map(x=>[x.direccion,x.monto]),[['ENTRADA',1681426],['SALIDA',181426]]);
 assert.equal(r.children.reduce((s,x)=>s+(x.direccion==='ENTRADA'?x.monto:-x.monto),0),1500000);
 assert.match(r.children[1].descripcion,/Comisión/);
 assert.throws(()=>correr({...base,monto:1681426},[1681426,-1681426],'comision'),/menor que/);
 assert.throws(()=>correr({...base,direccion:'SALIDA'},[100000,-3000],'comision'),/solo para ingresos/);
});
