import {
  callSoapOperation,
  getSoapClient,
  resolveSoapOptions,
  soapSleep,
  SoapOptions,
} from './soapClient';

/**
 * Consulta la autorización de un comprobante por su clave de acceso.
 * Es una consulta sin efectos, así que también se reintenta la operación.
 */
export async function documentAuthorization(
  accessKey: string,
  authorizationUrl: string,
  options: SoapOptions = {},
): Promise<any> {
  const { timeoutMs, retries, retryDelayMs } = resolveSoapOptions(options);
  const params = { claveAccesoComprobante: accessKey };

  const client = await getSoapClient(authorizationUrl, options);

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await callSoapOperation(client, 'autorizacionComprobante', params, timeoutMs);
    } catch (error) {
      lastError = error;
      if (attempt < retries) await soapSleep(retryDelayMs * 2 ** attempt);
    }
  }
  throw lastError;
}
