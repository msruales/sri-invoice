/**
 * Caché de clientes SOAP por URL de WSDL. Separada de soapClient.ts para que
 * clearSoapClientCache (API pública) no exponga los tipos del paquete soap.
 */
export const cacheClientes = new Map<string, Promise<unknown>>();

/**
 * Vacía la caché de clientes de esta librería (útil en tests).
 * La librería soap mantiene además su propia caché interna del WSDL.
 */
export function clearSoapClientCache(): void {
  cacheClientes.clear();
}
