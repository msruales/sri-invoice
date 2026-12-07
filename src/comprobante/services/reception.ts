import { callSoapOperation, getSoapClient } from './soapClient';
import { RespuestaRecepcion, SoapOptions } from './tipos';

/**
 * Envía el comprobante firmado al servicio de recepción del SRI.
 * Solo se reintenta la descarga del WSDL; el envío se hace una única vez y,
 * por defecto, sin timeout propio, para no duplicar ni cortar un comprobante
 * que el SRI sí recibió.
 */
export async function documentReception(
  stringXML: string,
  receptionUrl: string,
  options: SoapOptions = {},
): Promise<RespuestaRecepcion> {
  const base64XML = Buffer.from(stringXML).toString('base64');
  const client = await getSoapClient(receptionUrl, options);
  return callSoapOperation(client, 'validarComprobante', { xml: base64XML }, options.operationTimeoutMs);
}
