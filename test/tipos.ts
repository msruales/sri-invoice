// Comprobaciones de tipos (no se ejecuta): `npm test` falla si estas líneas compilan sin error.
import { DetalleFactura, DetalleNotaCredito, Factura, InfoTributaria, NotaCredito } from '../src';

const infoTributaria = new InfoTributaria({ ambiente: '1', razonSocial: 'X', nombreComercial: 'X', ruc: '1790012345001', secuencial: 1, dirMatriz: 'Q' });
const comprador = { infoTributaria, fechaEmision: '01/12/2026', tipoIdentificacionComprador: '05' as const, razonSocialComprador: 'J', identificacionComprador: '1710034065', dirEstablecimiento: 'Q' };
const factura = new Factura({ ...comprador, direccionComprador: 'Q' });
const notaCredito = new NotaCredito({ ...comprador, fechaEmisionDocSustento: '01/12/2026', motivo: 'm' });
const detalleFactura = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 1 });
const detalleNota = new DetalleNotaCredito({ codigoInterno: '1', descripcion: 'p', cantidad: 1, precioUnitario: 1 });

factura.addDetalle(detalleFactura);
notaCredito.addDetalle(detalleNota);
// @ts-expect-error: una factura no admite detalles de nota de crédito
factura.addDetalle(detalleNota);
// @ts-expect-error: una nota de crédito no admite detalles de factura
notaCredito.addDetalle(detalleFactura);
// @ts-expect-error: los impuestos se agregan con addImpuesto, la lista es de solo lectura
detalleFactura.impuestos.push(detalleFactura.impuestos[0]);
