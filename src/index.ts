// API pública de sri-invoice. Importe siempre desde 'sri-invoice'.

// Comprobantes, detalles, pagos, impuestos, información tributaria y catálogos del SRI
export * from './comprobante/core';
export { NotaCredito } from './comprobante/core/nota-credito/notaCredito';
export type { INotaCredito } from './comprobante/core/nota-credito/notaCredito';
export type { IComprobanteElectronico } from './comprobante/core/comprobanteElectronico/comprobanteElectronico';
export type { OpcionesImpuesto } from './comprobante/core/detalle/detalleBase';

// Errores
export { CertificadoError, ErrorSriInvoice, ValidacionSriError } from './comprobante/errores';

// Firma y servicios web del SRI
export {
  clearSoapClientCache,
  documentAuthorization,
  documentReception,
  sign,
  signAnf,
  signLazzate,
  signUanataca,
} from './comprobante/services';
export type { Autorizacion, MensajeSri, RespuestaAutorizacion, RespuestaRecepcion, SoapOptions } from './comprobante/services';
export { getP12FromLocalFile, getP12FromUrl } from './comprobante/services/firma';
export type { OrigenP12 } from './comprobante/services/firma';

// Clave de acceso
export { generarCodigoNumerico } from './comprobante/utils';
