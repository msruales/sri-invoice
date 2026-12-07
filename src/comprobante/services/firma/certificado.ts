/**
 * Datos del certificado .p12 (clave, certificado, emisor) y detección del proveedor.
 */
import * as forge from 'node-forge';
import { CertificadoError } from '../../errores';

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

export function extractP12Data(arrayBuffer: ArrayBuffer, password: string): DatosP12 {
  const arrayUint8 = new Uint8Array(arrayBuffer);
  const der = forge.util.decode64(forge.util.binary.base64.encode(arrayUint8));
  const asn1 = forge.asn1.fromDer(der);
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, password);
  } catch (error) {
    // Contraseña incorrecta o archivo dañado (mismo mensaje que node-forge)
    throw new CertificadoError(error instanceof Error ? error.message : String(error));
  }

  const pkcs8Bags = p12.getBags({
    bagType: forge.pki.oids.pkcs8ShroudedKeyBag,
  });

  const certBags = p12.getBags({
    bagType: forge.pki.oids.certBag,
  });

  const certBag = certBags[forge.pki.oids.certBag] ?? [];
  if (certBag.length === 0) {
    throw new CertificadoError('El certificado .p12 no contiene certificados');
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

  if (currentDate > notAfter) {
    throw new CertificadoError('Invalid certificate, certificate has expired');
  }
  if (currentDate < notBefore) {
    throw new CertificadoError('Invalid certificate, certificate is not valid yet');
  }

  return currentDate;
}
