import {
  callSoapOperation,
  getSoapClient,
  resolveSoapOptions,
  soapSleep,
} from './soapClient';
import { RespuestaAutorizacion, SoapOptions } from './tipos';

const AUTHORIZATION_TIMEOUT_MS = 10000;

/**
 * Consulta la autorización de un comprobante por su clave de acceso.
 * Es una consulta sin efectos, así que también se reintenta la operación.
 */
export async function documentAuthorization(
  accessKey: string,
  authorizationUrl: string,
  options: SoapOptions = {},
): Promise<RespuestaAutorizacion> {
  const { retryDelayMs, authorizationRetries, operationTimeoutMs } = resolveSoapOptions(options);
  const timeoutMs = operationTimeoutMs ?? AUTHORIZATION_TIMEOUT_MS;
  const params = { claveAccesoComprobante: accessKey };

  const client = await getSoapClient(authorizationUrl, options);

  let lastError: unknown;
  for (let attempt = 0; attempt <= authorizationRetries; attempt++) {
    try {
      return await callSoapOperation(client, 'autorizacionComprobante', params, timeoutMs);
    } catch (error) {
      lastError = error;
      if (attempt < authorizationRetries) await soapSleep(retryDelayMs * 2 ** attempt);
    }
  }
  throw lastError;
}
