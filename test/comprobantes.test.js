// Tests de cálculo, XML y validaciones de los comprobantes (Jest)
const { preciseCalculation, formatNumber } = require('../dist/comprobante/utils/formatNumber');
const { Factura } = require('../dist/comprobante/core/factura/factura');
const { NotaCredito } = require('../dist/comprobante/core/nota-credito/notaCredito');
const { DetalleFactura } = require('../dist/comprobante/core/detalle/detalleFactura');
const { DetalleNotaCredito } = require('../dist/comprobante/core/detalle/detalleNotaCredito');
const { Pago } = require('../dist/comprobante/core/pago/pago');

// ========================================
// TEST 1: Función de precisión decimal
// ========================================
test('Función preciseCalculation maneja decimales correctamente', () => {
  const resultado1 = preciseCalculation(0.1 + 0.2);
  if (resultado1 !== 0.3) {
    throw new Error(`Esperado 0.3, obtenido ${resultado1}`);
  }
  
  const resultado2 = preciseCalculation(1.25 * 128);
  if (resultado2 !== 160) {
    throw new Error(`Esperado 160, obtenido ${resultado2}`);
  }
  
  const resultado3 = preciseCalculation(0.7 * 120);
  if (resultado3 !== 84) {
    throw new Error(`Esperado 84, obtenido ${resultado3}`);
  }
});

// ========================================
// TEST 2: Función formatNumber
// ========================================
test('Función formatNumber formatea correctamente', () => {
  const resultado1 = formatNumber(123.456789);
  if (resultado1 !== '123.46') {
    throw new Error(`Esperado '123.46', obtenido '${resultado1}'`);
  }
  
  const resultado2 = formatNumber(0.1 + 0.2);
  if (resultado2 !== '0.30') {
    throw new Error(`Esperado '0.30', obtenido '${resultado2}'`);
  }
});

// ========================================
// TEST 3: Detalle de factura - cálculos básicos
// ========================================
test('DetalleFactura calcula precios correctamente', () => {
  const detalle = new DetalleFactura({
    descripcion: 'Producto Test',
    cantidad: 10,
    precioUnitario: 1.25,
    descuento: 2.5,
    codigoPrincipal: 'TEST001'
  });
  
  const esperado = preciseCalculation(10 * 1.25 - 2.5); // 10.0
  if (Number(detalle.precioTotalSinImpuesto) !== esperado) {
    throw new Error(`Esperado ${esperado}, obtenido ${detalle.precioTotalSinImpuesto}`);
  }
});

// ========================================
// TEST 4: Detalle con impuestos
// ========================================
test('DetalleFactura calcula impuestos correctamente', () => {
  const detalle = new DetalleFactura({
    descripcion: 'Producto con IVA',
    cantidad: 5,
    precioUnitario: 2.0,
    descuento: 0,
    codigoPrincipal: 'IVA001'
  });
  
  detalle.addImpuesto(2, 3, 15); // IVA 15%
  
  const baseEsperada = 10.0; // 5 * 2.0 - 0
  const ivaEsperado = preciseCalculation(baseEsperada * 0.15); // 1.5
  
  if (Number(detalle.precioTotalSinImpuesto) !== baseEsperada) {
    throw new Error(`Base esperada ${baseEsperada}, obtenida ${detalle.precioTotalSinImpuesto}`);
  }
  
  if (detalle.impuestos.length !== 1) {
    throw new Error(`Esperado 1 impuesto, obtenidos ${detalle.impuestos.length}`);
  }
  
  if (Number(detalle.impuestos[0].valor) !== ivaEsperado) {
    throw new Error(`IVA esperado ${ivaEsperado}, obtenido ${detalle.impuestos[0].valor}`);
  }
});

// ========================================
// TEST 5: Factura completa sin errores
// ========================================
test('Factura completa se calcula sin errores de precisión', () => {
  const factura = new Factura({
    infoTributaria: {
      ambiente: 1,
      tipoEmision: 1,
      razonSocial: 'Test Company',
      ruc: '1234567890001',
      dirMatriz: 'Dirección Test',
      codEstablecimiento: '001',
      codPtoEmision: '001',
      secuencial: '000000001'
    },
    fechaEmision: '01/01/2024',
    razonSocialComprador: 'Cliente Test',
    identificacionComprador: '1234567890',
    direccionComprador: 'Dirección',
    tipoIdentificacionComprador: '05'
  });
  
  // Agregar detalle
  const detalle = new DetalleFactura({
    descripcion: 'Producto Test',
    cantidad: 8,
    precioUnitario: 1.25,
    descuento: 0.50,
    codigoPrincipal: 'TEST'
  });
  factura.addDetalle(detalle);
  
  // Agregar pago exacto
  const totalEsperado = Number(factura.importeTotal);
  factura.addPago({ total: totalEsperado, formaPago: '01' });
  
  // Verificar que no lanza error
  factura.checkPago(); // Si no lanza error, el test pasa
});

// ========================================
// TEST 6: Tolerancia en checkPago
// ========================================
test('checkPago acepta diferencias dentro de tolerancia', () => {
  const factura = new Factura({
    infoTributaria: {
      ambiente: 1,
      tipoEmision: 1,
      razonSocial: 'Test Company',
      ruc: '1234567890001',
      dirMatriz: 'Dirección Test',
      codEstablecimiento: '001',
      codPtoEmision: '001',
      secuencial: '000000001'
    },
    fechaEmision: '01/01/2024',
    razonSocialComprador: 'Cliente Test',
    identificacionComprador: '1234567890',
    direccionComprador: 'Dirección',
    tipoIdentificacionComprador: '05'
  });
  
  const detalle = new DetalleFactura({
    descripcion: 'Producto',
    cantidad: 1,
    precioUnitario: 10.0,
    descuento: 0,
    codigoPrincipal: 'TOL001'
  });
  factura.addDetalle(detalle);
  
  // Pago con diferencia mínima (dentro de tolerancia)
  const totalCalculado = Number(factura.importeTotal);
  factura.addPago({ total: totalCalculado - 0.005, formaPago: '01' }); // 0.005 < 0.01
  
  factura.checkPago(); // No debería lanzar error
});

// ========================================
// TEST 6.1: Límite exacto de tolerancia
// ========================================
test('checkPago acepta diferencia exacta de 0.01', () => {
  const factura = new Factura({
    infoTributaria: {
      ambiente: 1,
      tipoEmision: 1,
      razonSocial: 'Test Company',
      ruc: '1234567890001',
      dirMatriz: 'Dirección Test',
      codEstablecimiento: '001',
      codPtoEmision: '001',
      secuencial: '000000001'
    },
    fechaEmision: '01/01/2024',
    razonSocialComprador: 'Cliente Test',
    identificacionComprador: '1234567890',
    direccionComprador: 'Dirección',
    tipoIdentificacionComprador: '05'
  });

  const detalle = new DetalleFactura({
    descripcion: 'Producto',
    cantidad: 1,
    precioUnitario: 10.0,
    descuento: 0,
    codigoPrincipal: 'TOL002'
  });
  factura.addDetalle(detalle);

  const totalCalculado = Number(factura.importeTotal);
  factura.addPago({ total: totalCalculado - 0.01, formaPago: '01' });

  factura.checkPago(); // No debería lanzar error
});

// ========================================
// TEST 7: checkPago rechaza diferencias grandes
// ========================================
test('checkPago rechaza diferencias mayores a tolerancia', () => {
  const factura = new Factura({
    infoTributaria: {
      ambiente: 1,
      tipoEmision: 1,
      razonSocial: 'Test Company',
      ruc: '1234567890001',
      dirMatriz: 'Dirección Test',
      codEstablecimiento: '001',
      codPtoEmision: '001',
      secuencial: '000000001'
    },
    fechaEmision: '01/01/2024',
    razonSocialComprador: 'Cliente Test',
    identificacionComprador: '1234567890',
    direccionComprador: 'Dirección',
    tipoIdentificacionComprador: '05'
  });
  
  const detalle = new DetalleFactura({
    descripcion: 'Producto',
    cantidad: 1,
    precioUnitario: 10.0,
    descuento: 0,
    codigoPrincipal: 'ERR001'
  });
  factura.addDetalle(detalle);
  
  // Pago con diferencia grande (fuera de tolerancia)
  const totalCalculado = Number(factura.importeTotal);
  factura.addPago({ total: totalCalculado - 0.05, formaPago: '01' }); // 0.05 > 0.01
  
  let errorLanzado = false;
  try {
    factura.checkPago();
  } catch (error) {
    errorLanzado = true;
    if (!error.message.includes('no coincide')) {
      throw new Error(`Error inesperado: ${error.message}`);
    }
  }
  
  if (!errorLanzado) {
    throw new Error('Debería haber lanzado error por diferencia mayor a tolerancia');
  }
});

// ========================================
// TEST 8: Factura completa CON IVA - Caso realista
// ========================================
test('Factura completa con IVA calcula correctamente totales', () => {
  const factura = new Factura({
    infoTributaria: {
      ambiente: 1,
      tipoEmision: 1,
      razonSocial: 'Empresa Test S.A.',
      ruc: '1234567890001',
      dirMatriz: 'Av. Principal 123',
      codEstablecimiento: '001',
      codPtoEmision: '001',
      secuencial: '000000001'
    },
    fechaEmision: '12/01/2024',
    razonSocialComprador: 'Cliente Premium',
    identificacionComprador: '0987654321',
    direccionComprador: 'Calle Secundaria 456',
    tipoIdentificacionComprador: '05'
  });
  
  // Producto 1: Con IVA 15%
  const detalle1 = new DetalleFactura({
    descripcion: 'Laptop HP Pavilion',
    cantidad: 2,
    precioUnitario: 750.00,
    descuento: 50.00, // Descuento total
    codigoPrincipal: 'LAP001'
  });
  detalle1.addImpuesto(2, 3, 15); // IVA 15%
  factura.addDetalle(detalle1);
  
  // Producto 2: Con IVA 15%
  const detalle2 = new DetalleFactura({
    descripcion: 'Mouse Inalámbrico',
    cantidad: 3,
    precioUnitario: 25.99,
    descuento: 2.97, // 3 * 0.99 descuento
    codigoPrincipal: 'MOU001'
  });
  detalle2.addImpuesto(2, 3, 15); // IVA 15%
  factura.addDetalle(detalle2);
  
  // Verificar cálculos paso a paso
  // Detalle 1: (2 * 750.00) - 50.00 = 1450.00 base
  // IVA Detalle 1: 1450.00 * 0.15 = 217.50
  // Detalle 2: (3 * 25.99) - 2.97 = 75.00 base
  // IVA Detalle 2: 75.00 * 0.15 = 11.25
  
  const baseEsperada1 = preciseCalculation(2 * 750.00 - 50.00); // 1450.00
  const ivaEsperado1 = preciseCalculation(baseEsperada1 * 0.15); // 217.50
  
  const baseEsperada2 = preciseCalculation(3 * 25.99 - 2.97); // 75.00
  const ivaEsperado2 = preciseCalculation(baseEsperada2 * 0.15); // 11.25
  
  const totalSinImpuestosEsperado = baseEsperada1 + baseEsperada2; // 1525.00
  const totalIvaEsperado = ivaEsperado1 + ivaEsperado2; // 228.75
  const importeTotalEsperado = totalSinImpuestosEsperado + totalIvaEsperado; // 1753.75
  
  // Verificar totales de la factura
  if (Number(factura.totalSinImpuestos) !== totalSinImpuestosEsperado) {
    throw new Error(`Total sin impuestos esperado ${totalSinImpuestosEsperado}, obtenido ${factura.totalSinImpuestos}`);
  }
  
  if (Number(factura.importeTotal) !== importeTotalEsperado) {
    throw new Error(`Importe total esperado ${importeTotalEsperado}, obtenido ${factura.importeTotal}`);
  }
  
  // Agregar pago exacto
  factura.addPago({ total: Number(factura.importeTotal), formaPago: '20' });
  
  // Verificar que acepta el pago
  factura.checkPago(); // Si no lanza error, el test pasa
  
  console.log(`✅ Factura con IVA calculada correctamente:`);
  console.log(`  - Base imponible: $${factura.totalSinImpuestos}`);
  console.log(`  - IVA total: $${preciseCalculation(Number(factura.importeTotal) - Number(factura.totalSinImpuestos))}`);
  console.log(`  - Total final: $${factura.importeTotal}`);
});

// ========================================
// TEST 9: Nota de crédito usa la misma base de cálculo que factura
// ========================================
test('NotaCredito calcula valorModificacion igual que factura con descuentos e IVA', () => {
  const infoTributaria = {
    ambiente: 1,
    tipoEmision: 1,
    razonSocial: 'Empresa Test S.A.',
    ruc: '1234567890001',
    dirMatriz: 'Av. Principal 123',
    codEstablecimiento: '001',
    codPtoEmision: '001',
    secuencial: '000000002'
  };

  const factura = new Factura({
    infoTributaria: {...infoTributaria, secuencial: '000000001'},
    fechaEmision: '12/01/2024',
    razonSocialComprador: 'Cliente Premium',
    identificacionComprador: '0987654321',
    direccionComprador: 'Calle Secundaria 456',
    tipoIdentificacionComprador: '05'
  });

  const notaCredito = new NotaCredito({
    infoTributaria,
    fechaEmision: '12/01/2024',
    dirEstablecimiento: 'Sucursal Centro',
    razonSocialComprador: 'Cliente Premium',
    identificacionComprador: '0987654321',
    tipoIdentificacionComprador: '05',
    codDocModificado: '01',
    numDocModificado: '001-001-000000001',
    fechaEmisionDocSustento: '12/01/2024',
    motivo: 'Anulación total'
  });

  const facturaDetalle = new DetalleFactura({
    descripcion: 'Producto con descuento',
    cantidad: 3,
    precioUnitario: 25.99,
    descuento: 2.97,
    codigoPrincipal: 'MOU001'
  });
  facturaDetalle.addImpuesto(2, 3, 15);
  factura.addDetalle(facturaDetalle);

  const notaDetalle = new DetalleNotaCredito({
    descripcion: 'Producto con descuento',
    cantidad: 3,
    precioUnitario: 25.99,
    descuento: 2.97,
    codigoInterno: 'MOU001'
  });
  notaDetalle.addImpuesto(2, 3, 15);
  notaCredito.addDetalle(notaDetalle);

  const baseEsperada = preciseCalculation(3 * 25.99 - 2.97); // 75.00
  const ivaEsperado = preciseCalculation(baseEsperada * 0.15); // 11.25
  const totalEsperado = preciseCalculation(baseEsperada + ivaEsperado); // 86.25

  if (Number(notaCredito.totalSinImpuestos) !== baseEsperada) {
    throw new Error(`Total sin impuestos esperado ${baseEsperada}, obtenido ${notaCredito.totalSinImpuestos}`);
  }

  if (Number(factura.importeTotal) !== totalEsperado) {
    throw new Error(`Importe total factura esperado ${totalEsperado}, obtenido ${factura.importeTotal}`);
  }

  if (Number(notaCredito.valorModificacion) !== Number(factura.importeTotal)) {
    throw new Error(`Nota de crédito ${notaCredito.valorModificacion} no coincide con factura ${factura.importeTotal}`);
  }
});

// ========================================
// TESTS 11-17: regresiones de XML
// ========================================
const { InfoTributaria } = require('../dist/comprobante/core/info-tributaria/infoTributaria');

function nuevaInfoTributaria(extra = {}) {
  return new InfoTributaria({
    ambiente: '1', razonSocial: 'EMISOR', ruc: '1790012345001',
    nombreComercial: 'EMISOR', secuencial: 1, dirMatriz: 'Quito', ...extra,
  });
}

function baseComprobante(infoTributaria, extra = {}) {
  return {
    infoTributaria, fechaEmision: '01/12/2025', dirEstablecimiento: 'Quito',
    tipoIdentificacionComprador: '05', razonSocialComprador: 'Juan',
    identificacionComprador: '1712345678', direccionComprador: 'Quito', ...extra,
  };
}

function facturaSimple(extra = {}, infoExtra = {}, tarifa = 15, totalPago = 11.5) {
  const f = new Factura(baseComprobante(nuevaInfoTributaria(infoExtra), extra));
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  d.addImpuesto(2, 4, tarifa);
  f.addDetalle(d);
  f.addPago(new Pago({ formaPago: '01', total: totalPago }));
  return f;
}

test('contribuyenteEspecial llega al XML de factura y nota de crédito', () => {
  const xml = facturaSimple({ contribuyenteEspecial: 5368 }).generateComprobanteXml().invoiceXml;
  if (!xml.includes('<contribuyenteEspecial>5368</contribuyenteEspecial>')) {
    throw new Error('Falta contribuyenteEspecial en factura');
  }
  const nc = new NotaCredito({
    ...baseComprobante(nuevaInfoTributaria(), { contribuyenteEspecial: 5368 }),
    fechaEmisionDocSustento: '01/12/2025', motivo: 'm', numDocModificado: '001-002-000000001',
  });
  const nd = new DetalleNotaCredito({ codigoInterno: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  nd.addImpuesto(2, 4, 15);
  nc.addDetalle(nd);
  if (!nc.generateComprobanteXml().invoiceXml.includes('<contribuyenteEspecial>5368</contribuyenteEspecial>')) {
    throw new Error('Falta contribuyenteEspecial en nota de crédito');
  }
});

test('addImpuesto sin tarifa usa la tarifa de la tabla (IVA 15% sobre 100 = 15.00)', () => {
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 100 });
  d.addImpuesto(2, 4);
  if (d.impuestos[0].valor !== '15.00') throw new Error(`IVA esperado 15.00, obtenido ${d.impuestos[0].valor}`);
  const d2 = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 100 });
  d2.addImpuesto(2, 8);
  if (d2.impuestos[0].valor !== '8.00') throw new Error(`IVA 8% esperado 8.00, obtenido ${d2.impuestos[0].valor}`);
});

test('addImpuesto con impuesto desconocido y sin tarifa lanza error', () => {
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  let lanzo = false;
  try { d.addImpuesto(3, 9999); } catch (e) { lanzo = true; }
  if (!lanzo) throw new Error('Debió lanzar error');
  d.addImpuesto(3, 9999, 10); // con tarifa explícita sí se acepta
  if (d.impuestos.length !== 1) throw new Error('Debió agregar el impuesto personalizado');
});

test('tarifa en XML sin ruido de coma flotante', () => {
  const xml = facturaSimple({}, {}, 14, 11.4).generateComprobanteXml().invoiceXml;
  if (!/<tarifa>14<\/tarifa>/.test(xml)) throw new Error('Se esperaba <tarifa>14</tarifa>');
  if (/14\.0000/.test(xml)) throw new Error('Tarifa con ruido de coma flotante');
});

test('NotaCredito emite RIMPE y agenteRetencion como la factura', () => {
  const info = nuevaInfoTributaria({ contribuyenteRIMPE: 'CONTRIBUYENTE RÉGIMEN RIMPE', agenteRetencion: 1 });
  const nc = new NotaCredito({
    ...baseComprobante(info), fechaEmisionDocSustento: '01/12/2025', motivo: 'm',
    numDocModificado: '001-002-000000001',
  });
  const nd = new DetalleNotaCredito({ codigoInterno: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  nd.addImpuesto(2, 4, 15);
  nc.addDetalle(nd);
  const xml = nc.generateComprobanteXml().invoiceXml;
  if (!xml.includes('<contribuyenteRimpe>CONTRIBUYENTE RÉGIMEN RIMPE</contribuyenteRimpe>')) throw new Error('Falta contribuyenteRimpe');
  if (!xml.includes('<agenteRetencion>1</agenteRetencion>')) throw new Error('Falta agenteRetencion');
});

test('Reutilizar un InfoTributaria no cambia el codDoc de otros comprobantes', () => {
  const info = nuevaInfoTributaria();
  const f = new Factura(baseComprobante(info));
  new NotaCredito({ ...baseComprobante(info), fechaEmisionDocSustento: '01/12/2025', motivo: 'm' });
  if (info.codDoc !== '01') throw new Error(`El InfoTributaria original fue mutado: ${info.codDoc}`);
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  d.addImpuesto(2, 4, 15);
  f.addDetalle(d);
  f.addPago(new Pago({ formaPago: '01', total: 11.5 }));
  const { invoiceXml, accessKey } = f.generateComprobanteXml();
  if (!invoiceXml.includes('<codDoc>01</codDoc>') || accessKey.slice(8, 10) !== '01') {
    throw new Error('La factura salió con codDoc distinto de 01');
  }
});

test('totalConImpuestos emite la tarifa en porcentaje (15, no 0.15)', () => {
  const xml = facturaSimple().generateComprobanteXml().invoiceXml;
  const total = xml.match(/<totalConImpuestos>[\s\S]*<\/totalConImpuestos>/)[0];
  if (!/<tarifa>15<\/tarifa>/.test(total)) throw new Error(`totalConImpuestos: ${total}`);
  if (/<tarifa>0\.15<\/tarifa>/.test(xml)) throw new Error('Quedó una tarifa en fracción');
});

test('infoTributaria respeta el orden de la ficha (regimenMicroempresas, agenteRetencion, contribuyenteRimpe)', () => {
  const xml = facturaSimple({}, {
    regimenMicroempresas: 'CONTRIBUYENTE RÉGIMEN MICROEMPRESAS',
    agenteRetencion: 1, contribuyenteRIMPE: 'CONTRIBUYENTE RÉGIMEN RIMPE',
  }).generateComprobanteXml().invoiceXml;
  const a = xml.indexOf('<regimenMicroempresas>'), b = xml.indexOf('<agenteRetencion>'), c = xml.indexOf('<contribuyenteRimpe>');
  if (!(xml.indexOf('</dirMatriz>') < a && a < b && b < c && c < xml.indexOf('</infoTributaria>'))) {
    throw new Error(`Orden incorrecto: ${a}, ${b}, ${c}`);
  }
});

function esperaError(fn, texto) {
  try { fn(); } catch (e) {
    if (!e.message.includes(texto)) throw new Error(`Mensaje inesperado: ${e.message}`);
    return;
  }
  throw new Error(`Debió fallar con "${texto}"`);
}

test('Valida consumidor final, longitudes y RUC antes de generar el XML', () => {
  esperaError(() => facturaSimple({ tipoIdentificacionComprador: '07', identificacionComprador: '1712345678' })
    .generateComprobanteXml(), 'consumidor final');
  facturaSimple({ tipoIdentificacionComprador: '07', identificacionComprador: '9999999999999' }).generateComprobanteXml();
  esperaError(() => facturaSimple({ razonSocialComprador: 'x'.repeat(301) }).generateComprobanteXml(), 'razonSocialComprador supera 300');
  esperaError(() => facturaSimple({}, { ruc: '123' }).generateComprobanteXml(), 'ruc debe tener 13');
  const f = new Factura(baseComprobante(nuevaInfoTributaria()));
  const d = new DetalleFactura({ codigoPrincipal: 'C'.repeat(26), descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  d.addImpuesto(2, 4, 15); f.addDetalle(d); f.addPago(new Pago({ formaPago: '01', total: 11.5 }));
  esperaError(() => f.generateComprobanteXml(), 'codigoPrincipal supera 25');
});

test('Nota de crédito no admite consumidor final', () => {
  const nc = new NotaCredito({
    ...baseComprobante(nuevaInfoTributaria(), { tipoIdentificacionComprador: '07', identificacionComprador: '9999999999999' }),
    fechaEmisionDocSustento: '01/12/2025', motivo: 'm', numDocModificado: '001-002-000000001',
  });
  const nd = new DetalleNotaCredito({ codigoInterno: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  nd.addImpuesto(2, 4, 15); nc.addDetalle(nd);
  esperaError(() => nc.generateComprobanteXml(), 'no admite consumidor final');
});

test('Redondeo mitad hacia arriba en centavos (13.70 x 15% = 2.06; 0.725 x 3 = 2.18)', () => {
  const casos = [[13.70 * 0.15, 2.06], [0.725 * 3, 2.18], [1.005, 1.01], [2.675, 2.68], [-1.005, -1.01], [10, 10], [0.1 + 0.2, 0.3]];
  for (const [entrada, esperado] of casos) {
    if (preciseCalculation(entrada) !== esperado) throw new Error(`${entrada} -> ${preciseCalculation(entrada)}, esperado ${esperado}`);
  }
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 13.70 });
  d.addImpuesto(2, 4, 15);
  if (d.impuestos[0].valor !== '2.06') throw new Error(`IVA de 13.70 al 15% = ${d.impuestos[0].valor}`);
});

test('totalConImpuestos agrupa por codigo + codigoPorcentaje + tarifa', () => {
  const f = new Factura(baseComprobante(nuevaInfoTributaria()));
  const a = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'a', cantidad: 1, precioUnitario: 10 });
  a.addImpuesto(2, 4, 15);
  const b = new DetalleFactura({ codigoPrincipal: '2', descripcion: 'b', cantidad: 1, precioUnitario: 10 });
  b.addImpuesto(3, 4, 10);
  f.addDetalle(a); f.addDetalle(b);
  const grupos = f.calcTotalConImpuestos();
  if (grupos.length !== 2) throw new Error(`Se esperaban 2 grupos, hay ${grupos.length}`);
});

test('importeTotal incluye la propina y se valida el 10%', () => {
  const f = facturaSimple({ propina: 1 }, {}, 15, 12.5);
  const xml = f.generateComprobanteXml().invoiceXml;
  if (!xml.includes('<importeTotal>12.50</importeTotal>')) throw new Error('importeTotal sin propina');
  esperaError(() => facturaSimple({ propina: 5 }, {}, 15, 16.5).generateComprobanteXml(), 'propina no puede superar');
});

test('cantidad sin ruido de coma flotante y pago con unidadTiempo null', () => {
  const f = new Factura(baseComprobante(nuevaInfoTributaria()));
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 0.1 + 0.2, precioUnitario: 10 });
  d.addImpuesto(2, 0);
  f.addDetalle(d);
  f.addPago(new Pago({ formaPago: '01', total: 3, unidadTiempo: null }));
  const xml = f.generateComprobanteXml().invoiceXml;
  if (!xml.includes('<cantidad>0.3</cantidad>')) throw new Error('cantidad con ruido');
});

test('Descuento NaN (Number(undefined)) da un error claro, no un XML con NaN', () => {
  const f = new Factura(baseComprobante(nuevaInfoTributaria()));
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10, descuento: Number(undefined) });
  d.addImpuesto(2, 4, 15); f.addDetalle(d); f.addPago(new Pago({ formaPago: '01', total: 11.5 }));
  esperaError(() => f.generateComprobanteXml(), 'descuento no es un número válido');
});

test('ICE ad valorem: la base del IVA incluye el ICE, en cualquier orden (ejemplo de la ficha)', () => {
  for (const orden of ['ice-primero', 'iva-primero']) {
    const d = new DetalleFactura({ codigoPrincipal: 'V1', descripcion: 'Vehículo', cantidad: 1, precioUnitario: 295000 });
    if (orden === 'ice-primero') { d.addImpuesto(3, 3073, 5); d.addImpuesto(2, 4, 15); }
    else { d.addImpuesto(2, 4, 15); d.addImpuesto(3, 3073, 5); }
    const ice = d.impuestos.find(i => i.codigo === '3'), iva = d.impuestos.find(i => i.codigo === '2');
    if (ice.valor !== '14750.00' || ice.baseImponible !== '295000.00') throw new Error(`${orden} ICE ${ice.baseImponible}/${ice.valor}`);
    if (iva.baseImponible !== '309750.00' || iva.valor !== '46462.50') throw new Error(`${orden} IVA ${iva.baseImponible}/${iva.valor}`);
  }
});

test('ICE específico con valor calculado y factura con ICE + IRBPNR cuadra', () => {
  const f = new Factura(baseComprobante(nuevaInfoTributaria()));
  const licor = new DetalleFactura({ codigoPrincipal: 'L1', descripcion: 'Licor 750ml', cantidad: 2, precioUnitario: 20 });
  licor.addImpuesto(3, 3031, undefined, { valor: 6.4 });
  licor.addImpuesto(2, 4, 15);
  const agua = new DetalleFactura({ codigoPrincipal: 'A1', descripcion: 'Agua botella', cantidad: 10, precioUnitario: 0.5 });
  agua.addImpuesto(2, 4, 15);
  agua.addImpuesto(5, 5001);
  f.addDetalle(licor); f.addDetalle(agua);
  // licor: 40 + ICE 6.40 -> IVA 15% de 46.40 = 6.96 ; agua: 5.00 -> IVA 0.75, IRBPNR 10 x 0.02 = 0.20
  const total = 40 + 6.4 + 6.96 + 5 + 0.75 + 0.2;
  f.addPago(new Pago({ formaPago: '01', total }));
  const xml = f.generateComprobanteXml().invoiceXml;
  if (!xml.includes(`<importeTotal>${total.toFixed(2)}</importeTotal>`)) throw new Error('importeTotal ' + xml.match(/<importeTotal>[^<]*/)[0]);
  if (!/<codigo>5<\/codigo>\s*<codigoPorcentaje>5001<\/codigoPorcentaje>\s*<tarifa>0.02<\/tarifa>\s*<baseImponible>10.00<\/baseImponible>\s*<valor>0.20<\/valor>/.test(xml)) throw new Error('IRBPNR mal formado');
  if (!/<codigo>3<\/codigo>\s*<codigoPorcentaje>3031<\/codigoPorcentaje>\s*<tarifa>16<\/tarifa>/.test(xml)) throw new Error('tarifa efectiva del ICE específico');
  const tci = xml.match(/<totalConImpuestos>[\s\S]*?<\/totalConImpuestos>/)[0];
  if ((tci.match(/<totalImpuesto>/g) || []).length !== 3) throw new Error('totalConImpuestos: ' + tci);
  if (!/<baseImponible>51.40<\/baseImponible>\s*<tarifa>15<\/tarifa>\s*<valor>7.71<\/valor>/.test(tci)) throw new Error('IVA total: ' + tci);
});

test('ICE sin tarifa ni valor lanza error claro', () => {
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  esperaError(() => d.addImpuesto(3, 3610), 'indique la tarifa ad valorem o el valor');
});

test('Nota de crédito con ICE: base del IVA incluye ICE', () => {
  const nc = new NotaCredito({ ...baseComprobante(nuevaInfoTributaria()), fechaEmisionDocSustento: '01/12/2025', motivo: 'dev', numDocModificado: '001-002-000000001' });
  const d = new DetalleNotaCredito({ codigoInterno: 'P1', descripcion: 'Perfume', cantidad: 1, precioUnitario: 100 });
  d.addImpuesto(3, 3610, 20); d.addImpuesto(2, 4, 15); nc.addDetalle(d);
  const xml = nc.generateComprobanteXml().invoiceXml;
  if (!xml.includes('<valorModificacion>138.00</valorModificacion>')) throw new Error(xml.match(/<valorModificacion>[^<]*/)[0]);
});

test('RUC Proveedor (Anexo 26), campos adicionales (Anexo 24) y placa (Anexo 25)', () => {
  const f = facturaSimple({
    rucProveedor: '1003748488001', placa: 'PCM0123', observaciones: 'obs',
    camposAdicionales: [{ nombre: 'Gran Contribuyente', valor: 'Resolución NAC-DGERCGC26-00000001' }],
  });
  const xml = f.generateComprobanteXml().invoiceXml;
  if (!xml.includes('<campoAdicional nombre="RUC Proveedor">1003748488001</campoAdicional>')) throw new Error('falta RUC Proveedor');
  if (!xml.includes('<campoAdicional nombre="Gran Contribuyente">Resolución NAC-DGERCGC26-00000001</campoAdicional>')) throw new Error('falta campo libre');
  if (!/<moneda>DOLAR<\/moneda>\s*<placa>PCM0123<\/placa>\s*<pagos>/.test(xml)) throw new Error('placa fuera de lugar');
  const nc = new NotaCredito({ ...baseComprobante(nuevaInfoTributaria(), { rucProveedor: '1003748488001' }), fechaEmisionDocSustento: '01/12/2025', motivo: 'm', numDocModificado: '001-002-000000001' });
  const nd = new DetalleNotaCredito({ codigoInterno: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 }); nd.addImpuesto(2, 4, 15); nc.addDetalle(nd);
  if (!nc.generateComprobanteXml().invoiceXml.includes('nombre="RUC Proveedor">1003748488001<')) throw new Error('NC sin RUC Proveedor');
  esperaError(() => facturaSimple({ rucProveedor: '123' }).generateComprobanteXml(), 'rucProveedor debe tener 13');
  esperaError(() => facturaSimple({ placa: 'ABC 123' }).generateComprobanteXml(), 'placa');
  esperaError(() => facturaSimple({ camposAdicionales: Array.from({ length: 16 }, (_, i) => ({ nombre: 'c' + i, valor: 'v' })) }).generateComprobanteXml(), 'máximo 15');
  // sin campos: no se emite infoAdicional
  const sin = new Factura({ ...baseComprobante(nuevaInfoTributaria()) });
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 }); d.addImpuesto(2, 4, 15); sin.addDetalle(d);
  sin.addPago(new Pago({ formaPago: '01', total: 11.5 }));
  if (sin.generateComprobanteXml().invoiceXml.includes('infoAdicional')) throw new Error('infoAdicional vacío emitido');
});

test('Clave de acceso estable: se calcula una vez y es determinista con codigoNumerico', () => {
  const { generarCodigoNumerico } = require('../dist');
  const f = facturaSimple();
  if (f.accessKey !== f.accessKey) throw new Error('la clave cambia en cada lectura');
  const codigo = generarCodigoNumerico('secreto', ['1790012345001', '01', '001', '002', 1, '01/12/2025', '1']);
  if (!/^\d{8}$/.test(codigo)) throw new Error('código numérico inválido: ' + codigo);
  if (codigo !== generarCodigoNumerico('secreto', ['1790012345001', '01', '001', '002', 1, '01/12/2025', '1'])) throw new Error('no es determinista');
  if (codigo === generarCodigoNumerico('otro', ['1790012345001', '01', '001', '002', 1, '01/12/2025', '1'])) throw new Error('no depende del secreto');
  const a = facturaSimple({ codigoNumerico: codigo }).generateComprobanteXml().accessKey;
  const b = facturaSimple({ codigoNumerico: codigo }).generateComprobanteXml().accessKey;
  if (a !== b || a.slice(39, 47) !== codigo) throw new Error(`claves ${a} / ${b}`);
  esperaError(() => facturaSimple({ codigoNumerico: '123' }).generateComprobanteXml(), '8 dígitos');
});

test('precioUnitario admite hasta 6 decimales y mantiene 2 mínimo', () => {
  const mk = (p) => new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: p }).precioUnitario;
  if (mk(0.125) !== '0.125') throw new Error(`0.125 -> ${mk(0.125)}`);
  if (mk(10) !== '10.00') throw new Error(`10 -> ${mk(10)}`);
  if (mk(1.5) !== '1.50') throw new Error(`1.5 -> ${mk(1.5)}`);
  if (mk(0.123456) !== '0.123456') throw new Error(`0.123456 -> ${mk(0.123456)}`);
});

describe('Validaciones que protegen la clave de acceso', () => {
  test.each([
    ['secuencial negativo', { secuencial: -3 }, 'secuencial debe ser un entero'],
    ['secuencial decimal', { secuencial: 3.7 }, 'secuencial debe ser un entero'],
    ['secuencial de más de 9 dígitos', { secuencial: 1e12 }, 'secuencial debe ser un entero'],
    ['secuencial cero', { secuencial: 0 }, 'secuencial debe ser un entero'],
    ['establecimiento de 1 dígito', { codEstablecimiento: '1' }, 'codEstablecimiento debe tener 3 dígitos'],
    ['punto de emisión con letras', { codPtoEmision: 'ABC' }, 'codPtoEmision debe tener 3 dígitos'],
    ['razón social vacía', { razonSocial: '  ' }, 'razonSocial es obligatorio'],
  ])('rechaza %s', (_caso, info, mensaje) => {
    esperaError(() => facturaSimple({}, info).generateComprobanteXml(), mensaje);
  });

  test('rechaza fechas que no existen (31/02)', () => {
    esperaError(() => facturaSimple({ fechaEmision: '31/02/2025' }).generateComprobanteXml(), 'Formato de fecha invalido');
  });

  test('rechaza una factura sin pagos y un pago que no cuadra, junto con otros errores', () => {
    const sinPagos = new Factura(baseComprobante(nuevaInfoTributaria()));
    const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
    d.addImpuesto(2, 4, 15);
    sinPagos.addDetalle(d);
    esperaError(() => sinPagos.generateComprobanteXml(), 'debe tener al menos una forma de pago');
    // el error de pago ya no oculta los demás: se informan juntos
    let mensaje = '';
    try {
      facturaSimple({ razonSocialComprador: '' }, {}, 15, 99).generateComprobanteXml();
    } catch (e) {
      mensaje = e.message;
    }
    expect(mensaje).toContain('no coincide con el importe total');
    expect(mensaje).toContain('razonSocialComprador es obligatorio');
  });

  test('la nota de crédito exige numDocModificado y fechaEmisionDocSustento válidos', () => {
    const nc = (extra) => {
      const n = new NotaCredito({ ...baseComprobante(nuevaInfoTributaria()), fechaEmisionDocSustento: '01/12/2025', motivo: 'm', numDocModificado: '001-002-000000001', ...extra });
      const det = new DetalleNotaCredito({ codigoInterno: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
      det.addImpuesto(2, 4, 15);
      n.addDetalle(det);
      return n;
    };
    nc({}).generateComprobanteXml();
    esperaError(() => nc({ numDocModificado: undefined }).generateComprobanteXml(), 'numDocModificado es obligatorio');
    esperaError(() => nc({ numDocModificado: '1-2-3' }).generateComprobanteXml(), 'numDocModificado es obligatorio');
    esperaError(() => nc({ fechaEmisionDocSustento: '31/02/2025' }).generateComprobanteXml(), 'fechaEmisionDocSustento');
  });
});
