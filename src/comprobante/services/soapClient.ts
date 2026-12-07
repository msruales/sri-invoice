import { createClient, Client } from 'soap';

export interface SoapOptions {
  /** Tiempo máximo por petición HTTP (WSDL u operación), en ms. */
  timeoutMs?: number;
  /** Reintentos adicionales al descargar el WSDL (el comprobante aún no se ha enviado). */
  retries?: number;
  /** Espera inicial entre reintentos, en ms; se duplica en cada intento. */
  retryDelayMs?: number;
}

const DEFAULT_OPTIONS: Required<SoapOptions> = {
  timeoutMs: 15000,
  retries: 2,
  retryDelayMs: 1000,
};

// Un cliente por URL de WSDL, reutilizado entre llamadas de la misma instancia.
const clientCache = new Map<string, Promise<Client>>();

function withDefaults(options: SoapOptions = {}): Required<SoapOptions> {
  return { ...DEFAULT_OPTIONS, ...options };
}

function sleep(ms: number) {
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

  const { timeoutMs, retries, retryDelayMs } = withDefaults(options);
  const clientPromise = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await createClientOnce(url, timeoutMs);
      } catch (error) {
        lastError = error;
        if (attempt < retries) await sleep(retryDelayMs * 2 ** attempt);
      }
    }
    throw lastError;
  })();

  clientCache.set(url, clientPromise);
  clientPromise.catch(() => clientCache.delete(url));
  return clientPromise;
}

/** Ejecuta una operación SOAP una sola vez, con timeout. */
export function callSoapOperation(
  client: Client,
  operation: string,
  params: Record<string, unknown>,
  timeoutMs: number,
): Promise<any> {
  return new Promise((resolve, reject) => {
    const method = client[operation];
    if (typeof method !== 'function') {
      reject(new Error(`La operación SOAP ${operation} no existe en el WSDL`));
      return;
    }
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
      { timeout: timeoutMs },
    );
  });
}

/** Vacía la caché de clientes (útil en tests o si cambia el WSDL). */
export function clearSoapClientCache(): void {
  clientCache.clear();
}

export { withDefaults as resolveSoapOptions, sleep as soapSleep };
