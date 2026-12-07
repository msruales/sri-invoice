/**
 * Lectura del certificado .p12: origen (URL o contenido), datos y proveedor.
 */
import * as forge from 'node-forge';
import { readFileSync } from 'fs';

/** URL del .p12 (http, https o data:) o su contenido. */
export type OrigenP12 = string | ArrayBuffer | ArrayBufferView;

export type Proveedor = 'BANCO_CENTRAL' | 'SECURITY_DATA' | 'UANATACA' | 'LAZZATE' | 'ANF';

/** Clave privada RSA tal como la entrega node-forge desde el .p12. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ClavePrivada = any;

export interface DatosP12 {
  p12: forge.pkcs12.Pkcs12Pfx;
  pkcs8Bags: { [key: string]: forge.pkcs12.Bag[] | undefined };
  certBag: forge.pkcs12.Bag[];
  cert: forge.pkcs12.Bag;
  friendlyName: string;
  issuerAttrs: forge.pki.CertificateField[];
  certificate: forge.pki.Certificate;
}

export async function getP12FromUrl(url: string, httpsAgent?: unknown): Promise<ArrayBuffer> {
  try {
    const response = await fetch(url, { agent: httpsAgent } as RequestInit);

    if (!response.ok) {
      throw new Error(`HTTP Error ${response.status}: ${response.statusText}`);
    }

    return await response.arrayBuffer();
  } catch (error) {
    console.error('Fetch failed:', error);
    throw error;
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
    if (origen.byteLength === 0) throw new Error('El certificado .p12 está vacío');
    return origen;
  }
  if (ArrayBuffer.isView(origen)) {
    if (origen.byteLength === 0) throw new Error('El certificado .p12 está vacío');
    return origen.buffer.slice(origen.byteOffset, origen.byteOffset + origen.byteLength);
  }
  throw new Error('Certificado inválido: indique una URL o el contenido del .p12 (Buffer)');
}

export function extractP12Data(arrayBuffer: ArrayBuffer, password: string): DatosP12 {
  const arrayUint8 = new Uint8Array(arrayBuffer);
  const der = forge.util.decode64(forge.util.binary.base64.encode(arrayUint8));
  const asn1 = forge.asn1.fromDer(der);
  const p12 = forge.pkcs12.pkcs12FromAsn1(asn1, password);

  const pkcs8Bags = p12.getBags({
    bagType: forge.pki.oids.pkcs8ShroudedKeyBag,
  });

  const certBags = p12.getBags({
    bagType: forge.pki.oids.certBag,
  });

  const certBag = certBags[forge.pki.oids.certBag] ?? [];
  if (certBag.length === 0) {
    throw new Error('El certificado .p12 no contiene certificados');
  }
  const friendlyName = certBag[1]?.attributes?.friendlyName?.[0] || '';

  const cert = certBag.reduce((prev, curr) => {
    return curr.cert!.extensions.length > prev.cert!.extensions.length ?
      curr :
      prev;
  });

  const issuerAttrs = cert.cert!.issuer.attributes;

  return {
    p12,
    pkcs8Bags,
    certBag,
    cert,
    friendlyName,
    issuerAttrs,
    certificate: cert.cert!,
  };
}

export function detectProvider(friendlyName: string, issuerAttrs: forge.pki.CertificateField[]): Proveedor {
  if (/BANCO CENTRAL/i.test(friendlyName)) {
    return 'BANCO_CENTRAL';
  }
  if (/SECURITY DATA/i.test(friendlyName)) {
    return 'SECURITY_DATA';
  }

  const issuerString = issuerAttrs.map(attr => attr.value).join(' ');
  if (/UANATACA/i.test(issuerString)) {
    return 'UANATACA';
  }
  if (/LAZZATE/i.test(issuerString)) {
    return 'LAZZATE';
  }
  if (/ANF/i.test(issuerString)) {
    return 'ANF';
  }

  return 'SECURITY_DATA';
}

export function validateCertificate(certificate: forge.pki.Certificate): Date {
  const notBefore = certificate.validity['notBefore'];
  const notAfter = certificate.validity['notAfter'];
  const currentDate = new Date();

  if (currentDate < notBefore || currentDate > notAfter) {
    throw new Error('Invalid certificate, certificate has expired');
  }

  return currentDate;
}
