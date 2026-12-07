import {
  callSoapOperation,
  getSoapClient,
  resolveSoapOptions,
  SoapOptions,
} from './soapClient';

/**
 * Envía el comprobante firmado al servicio de recepción del SRI.
 * Solo se reintenta la descarga del WSDL; el envío se hace una única vez para
 * no duplicar el comprobante si el SRI ya lo recibió.
 */
export async function documentReception(
  stringXML: string,
  receptionUrl: string,
  options: SoapOptions = {},
): Promise<any> {
  const { timeoutMs } = resolveSoapOptions(options);
  const base64XML = Buffer.from(stringXML).toString('base64');
  const client = await getSoapClient(receptionUrl, options);
  return callSoapOperation(client, 'validarComprobante', { xml: base64XML }, timeoutMs);
}
