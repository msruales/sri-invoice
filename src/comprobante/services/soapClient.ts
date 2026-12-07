import { createClient, Client } from 'soap';

export interface SoapOptions {
  /** Timeout de la descarga del WSDL, en ms. */
  wsdlTimeoutMs?: number;
  /** Reintentos adicionales al descargar el WSDL (aún no se ha enviado nada al SRI). */
  wsdlRetries?: number;
  /** Espera inicial entre reintentos, en ms; se duplica en cada intento. */
  retryDelayMs?: number;
  /**
   * Timeout de la operación SOAP, en ms.
   * Recepción: sin límite por defecto, como antes, para no cortar un envío
   * que el SRI sí recibió. Autorización: 10 s por defecto.
   */
  operationTimeoutMs?: number;
  /** Reintentos adicionales de la consulta de autorización (solo lectura). */
  authorizationRetries?: number;
}

// Peor caso de la autorización con estos valores: WSDL 3 x 8 s + 1 s + 2 s,
// más consulta 2 x 10 s + 1 s ≈ 48 s, por debajo de los 60 s de una función HTTP.
const DEFAULT_OPTIONS = {
  wsdlTimeoutMs: 8000,
  wsdlRetries: 2,
  retryDelayMs: 1000,
  authorizationRetries: 1,
};

// Un cliente por URL de WSDL, reutilizado entre llamadas de la misma instancia.
// Se configura con las opciones de la primera llamada para esa URL.
const clientCache = new Map<string, Promise<Client>>();

export function resolveSoapOptions(options: SoapOptions = {}) {
  return { ...DEFAULT_OPTIONS, ...options };
}

export function soapSleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createClientOnce(url: string, timeoutMs: number): Promise<Client> {
  return new Promise((resolve, reject) => {
    createClient(url, { wsdl_options: { timeout: timeoutMs } }, (err: any, client: Client) => {
      if (err || !client) {
        reject(err ?? new Error(`No se pudo crear el cliente SOAP para ${url}`));
        return;
      }
      resolve(client);
    });
  });
}

/**
 * Devuelve un cliente SOAP para la URL del WSDL.
 * Descargar el WSDL no envía nada al SRI, así que se reintenta con espera exponencial.
 * Si falla, no se guarda en caché y la siguiente llamada vuelve a intentarlo.
 */
export function getSoapClient(url: string, options: SoapOptions = {}): Promise<Client> {
  const cached = clientCache.get(url);
  if (cached) return cached;

  const { wsdlTimeoutMs, wsdlRetries, retryDelayMs } = resolveSoapOptions(options);
  const clientPromise = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= wsdlRetries; attempt++) {
      try {
        return await createClientOnce(url, wsdlTimeoutMs);
      } catch (error) {
        lastError = error;
        if (attempt < wsdlRetries) await soapSleep(retryDelayMs * 2 ** attempt);
      }
    }
    throw lastError;
  })();

  clientCache.set(url, clientPromise);
  clientPromise.catch(() => clientCache.delete(url));
  return clientPromise;
}

/** Ejecuta una operación SOAP una sola vez; sin timeout si no se indica. */
export function callSoapOperation(
  client: Client,
  operation: string,
  params: Record<string, unknown>,
  timeoutMs?: number,
): Promise<any> {
  return new Promise((resolve, reject) => {
    const method = client[operation];
    if (typeof method !== 'function') {
      reject(new Error(`La operación SOAP ${operation} no existe en el WSDL`));
      return;
    }
    const requestOptions = timeoutMs ? { timeout: timeoutMs } : {};
    method.call(
      client,
      params,
      (err: any, result: unknown) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(result);
      },
      requestOptions,
    );
  });
}

/**
 * Vacía la caché de clientes de esta librería (útil en tests).
 * La librería soap mantiene además su propia caché interna del WSDL.
 */
export function clearSoapClientCache(): void {
  clientCache.clear();
}
