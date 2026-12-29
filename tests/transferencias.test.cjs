// Regla de transferencias entre cuentas propias (solo RUT de Oportuni Cars o Caja). Casos reales de BICE y Mercado Pago.
const test=require('node:test'),assert=require('node:assert');
const src=require('fs').readFileSync(require('path').join(__dirname,'../backend/desplegado/Carga.gs'),'utf8');
const ocOwnTransferText_=new Function(src.match(/function ocOwnTransferText_\(d,dir\)\{[\s\S]*?\n\}/)[0]+';return ocOwnTransferText_;')();
const cuentas=new Function(src.match(/const OC_CUENTAS_PROPIAS=\{[^}]*\};/)[0]+';return OC_CUENTAS_PROPIAS;')();
test('abono de un tercero «… a Oportuni Cars Spa Rut 78.331.651-K» no es transferencia propia',()=>{
 assert.equal(ocOwnTransferText_('Transferencia de Cliente Ejemplo Uno Rut 11.111.111-1 desde Banco BICE a Oportuni Cars Spa Rut 78.331.651-K a Cuenta Corriente de BICE, el 2026-12-26 a las 12:18:41.','ENTRADA'),false);
 assert.equal(ocOwnTransferText_('Abono por transferencia de Empresa Ejemplo Ltda Rut 76.000.000-0 desde Chile el 15/12/2026','ENTRADA'),false);
});
test('BICE → Mercado Pago de Oportuni sí es transferencia propia; pago a terceros no',()=>{
 assert.equal(ocOwnTransferText_('Transf. a terceros vía Internet a cuenta 2222222222 Mercado Pago, Oportuni Cars SpA, Rut 78.331.651-K, el 15-12-2026','SALIDA'),true);
 assert.equal(ocOwnTransferText_('Transf. via Internet a cuenta 1111111111 B.Chile Persona Ejemplo, 0111111111, desde OPORTUNI CARS SPA, 078331651K Ref: , el 15/12/2026','SALIDA'),false);
 assert.equal(ocOwnTransferText_('Transferencia de Oportuni Cars Spa Rut 78.331.651-K desde Mercado Pago a Oportuni Cars Spa Rut 78.331.651-K a Cuenta Corriente de BICE','ENTRADA'),true);
});
test('solo cuentas del RUT de Oportuni Cars o Caja (Scotiabank Personal no)',()=>{
 assert.deepEqual(Object.keys(cuentas).sort(),['CTA-BANCO-CHILE','CTA-CAJA','CTA-MERCADO-PAGO']);
});
