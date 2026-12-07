/**
 * Obtención del contenido del .p12 (descarga o contenido directo). Sin tipos de
 * node-forge: es parte de la API pública y no debe exigirlos a los consumidores.
 */
import { readFileSync } from 'fs';
import { CertificadoError } from '../../errores';

/** URL del .p12 (http, https o data:) o su contenido. */
export type OrigenP12 = string | ArrayBuffer | ArrayBufferView;

export async function getP12FromUrl(url: string, httpsAgent?: unknown): Promise<ArrayBuffer> {
  try {
    const response = await fetch(url, { agent: httpsAgent } as RequestInit);

    if (!response.ok) {
      throw new CertificadoError(`HTTP Error ${response.status}: ${response.statusText}`);
    }

    return await response.arrayBuffer();
  } catch (error) {
    if (error instanceof CertificadoError) throw error;
    throw new CertificadoError(`No se pudo descargar el certificado: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function getP12FromLocalFile(path: string): ArrayBuffer {
  const file = readFileSync(path);
  const buffer = file.buffer.slice(
    file.byteOffset,
    file.byteOffset + file.byteLength,
  );
  return buffer;
}

/**
 * Certificado .p12 a partir de cualquiera de las formas admitidas:
 * - URL (http, https o data:) desde la que se descarga, como hasta ahora;
 * - contenido del archivo: Buffer, Uint8Array o ArrayBuffer (p. ej. Buffer.from(base64, 'base64')).
 */
export async function obtenerP12(origen: OrigenP12): Promise<ArrayBuffer> {
  if (typeof origen === 'string') {
    return getP12FromUrl(origen);
  }
  if (origen instanceof ArrayBuffer) {
    if (origen.byteLength === 0) throw new CertificadoError('El certificado .p12 está vacío');
    return origen;
  }
  if (ArrayBuffer.isView(origen)) {
    if (origen.byteLength === 0) throw new CertificadoError('El certificado .p12 está vacío');
    return origen.buffer.slice(origen.byteOffset, origen.byteOffset + origen.byteLength);
  }
  throw new CertificadoError('Certificado inválido: indique una URL o el contenido del .p12 (Buffer)');
}
