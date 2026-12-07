/**
 * Firma XAdES-BES moderna (Uanataca, Lazzate, ANF): digest sobre XML
 * canonicalizado (C14N) e IDs con UUID.
 */
import * as forge from 'node-forge';
import { CertificadoError } from '../../errores';
import { c14nCanonicalize } from './c14n';
import { ClavePrivada, DatosP12, validateCertificate } from './certificado';
import { generateUUID, getHashSha1, signData } from './utilidades';

function normalizeIssuerAttributeShortName(shortName: string): string {
  if (shortName === 'E') {
    return 'EMAILADDRESS';
  }
  return shortName;
}

function extractIssuerData(certificate: forge.pki.Certificate): string {
  return [...certificate.issuer.attributes].reverse()
    .filter((attr) => attr.shortName || attr.type)
    .map((attr) => {
      if (attr.shortName) {
        const normalizedShortName = normalizeIssuerAttributeShortName(attr.shortName);
        return `${normalizedShortName}=${attr.value}`;
      } else {
        return `${attr.type}=${attr.value}`;
      }
    })
    .join(',');
}

/** Escapa un texto para ponerlo dentro de un elemento XML. */
function escaparTexto(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function extractX509Data(certificate: forge.pki.Certificate) {
  const serialNumber = new forge.jsbn.BigInteger(
    Array.from(Buffer.from(certificate.serialNumber, 'hex'))
  ).toString();

  const issuerName = escaparTexto(extractIssuerData(certificate));

  const certificateAsAsn1 = forge.pki.certificateToAsn1(certificate);
  const contentAsDer = forge.asn1.toDer(certificateAsAsn1);
  const contentHash = forge.util.encode64(
    forge.sha1.create().update(contentAsDer.bytes()).digest().bytes()
  );
  const content = forge.util.encode64(contentAsDer.bytes());

  return {
    content,
    contentHash,
    issuerName,
    serialNumber
  };
}

function extractPrivateKeyData(privateKey: ClavePrivada) {
  let modulusHex = privateKey.n.toString(16);
  let exponentHex = privateKey.e.toString(16);

  // Pad to even length (required for proper hex-to-bytes conversion)
  if (modulusHex.length % 2 !== 0) modulusHex = '0' + modulusHex;
  if (exponentHex.length % 2 !== 0) exponentHex = '0' + exponentHex;

  const modulus = Buffer.from(modulusHex, 'hex').toString('base64');
  const exponent = Buffer.from(exponentHex, 'hex').toString('base64');
  return { modulus, exponent };
}

/**
 * Fecha y hora de firma en hora local con su desfase (p. ej. 2026-12-07T15:20:00-05:00).
 * Antes se usaba la hora UTC con el desfase local, lo que fuera de UTC dejaba la firma
 * en el futuro (en Ecuador, 5 horas) y el SRI respondía 39 FIRMA INVALIDA.
 */
function getDate(): string {
  const now = new Date();
  const offsetMinutes = -now.getTimezoneOffset(); // positivo al este de UTC
  const local = new Date(now.getTime() + offsetMinutes * 60000);
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = String(Math.floor(abs / 60)).padStart(2, '0');
  const minutes = String(abs % 60).padStart(2, '0');
  return `${local.toISOString().slice(0, 19)}${sign}${hours}:${minutes}`;
}

// Firma moderna con C14N real (Uanataca, Lazzate, etc.)
export function _signModern(xml: string, p12Data: DatosP12): string {
  const { pkcs8Bags, certificate } = p12Data;

  // Para Uanataca usar la primera clave disponible
  const pkcs8 = pkcs8Bags[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0];
  if (!pkcs8) {
    throw new CertificadoError('El certificado .p12 no contiene la clave privada');
  }
  validateCertificate(certificate);
  const privateKey: ClavePrivada = pkcs8.key ?? pkcs8.asn1;

  // Extraer datos del certificado
  const { exponent: certificateExponent, modulus: certificateModulus } = extractPrivateKeyData(privateKey);
  const { issuerName: x509IssuerName, serialNumber: x509SerialNumber, content: certificateContent, contentHash: x509Hash } = extractX509Data(certificate);

  const signingTime = getDate();

  // IDs
  const docTagId = 'comprobante';
  const docTagRefId = `DocumentRef-${generateUUID()}`;
  const keyInfoTagId = `Certificate-${generateUUID()}`;
  const keyInfoRefTagId = `CertificateRef-${generateUUID()}`;
  const signedInfoTagId = `SignedInfo-${generateUUID()}`;
  const signedPropertiesRefTagId = `SignedPropertiesRef-${generateUUID()}`;
  const signedPropertiesTagId = `SignedProperties-${generateUUID()}`;
  const signatureTagId = `Signature-${generateUUID()}`;
  const signatureObjectTagId = `SignatureObject-${generateUUID()}`;
  const signatureValueTagId = `SignatureValue-${generateUUID()}`;

  // Namespaces
  const nsDs = 'http://www.w3.org/2000/09/xmldsig#';
  const nsXades = 'http://uri.etsi.org/01903/v1.3.2#';

  // Build KeyInfo tag
  const keyInfoTag = `<ds:KeyInfo Id="${keyInfoTagId}"><ds:X509Data><ds:X509Certificate>${certificateContent}</ds:X509Certificate></ds:X509Data><ds:KeyValue><ds:RSAKeyValue><ds:Modulus>${certificateModulus}</ds:Modulus><ds:Exponent>${certificateExponent}</ds:Exponent></ds:RSAKeyValue></ds:KeyValue></ds:KeyInfo>`;

  // Build SignedProperties tag
  const signedPropertiesTag = `<xades:SignedProperties Id="${signedPropertiesTagId}"><xades:SignedSignatureProperties><xades:SigningTime>${signingTime}</xades:SigningTime><xades:SigningCertificate><xades:Cert><xades:CertDigest><ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"/><ds:DigestValue>${x509Hash}</ds:DigestValue></xades:CertDigest><xades:IssuerSerial><ds:X509IssuerName>${x509IssuerName}</ds:X509IssuerName><ds:X509SerialNumber>${x509SerialNumber}</ds:X509SerialNumber></xades:IssuerSerial></xades:Cert></xades:SigningCertificate></xades:SignedSignatureProperties><xades:SignedDataObjectProperties><xades:DataObjectFormat ObjectReference="#${docTagRefId}"><xades:Description>Firma digital</xades:Description><xades:MimeType>text/xml</xades:MimeType><xades:Encoding>UTF-8</xades:Encoding></xades:DataObjectFormat></xades:SignedDataObjectProperties></xades:SignedProperties>`;

  // Calculate hashes with C14N canonicalization
  const docHash = getHashSha1(c14nCanonicalize(xml));
  const signedPropertiesTagHash = getHashSha1(c14nCanonicalize(signedPropertiesTag, {
    inheritedNamespaces: [
      { prefix: 'xades', uri: nsXades },
      { prefix: 'ds', uri: nsDs }
    ]
  }));
  const keyInfoTagHash = getHashSha1(c14nCanonicalize(keyInfoTag, {
    inheritedNamespaces: [
      { prefix: 'ds', uri: nsDs }
    ]
  }));

  // Build SignedInfo tag
  const signedInfoTag = `<ds:SignedInfo Id="${signedInfoTagId}"><ds:CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/><ds:SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1"/><ds:Reference Id="${docTagRefId}" URI="#${docTagId}"><ds:Transforms><ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/></ds:Transforms><ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"/><ds:DigestValue>${docHash}</ds:DigestValue></ds:Reference><ds:Reference Id="${signedPropertiesRefTagId}" Type="http://uri.etsi.org/01903#SignedProperties" URI="#${signedPropertiesTagId}"><ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"/><ds:DigestValue>${signedPropertiesTagHash}</ds:DigestValue></ds:Reference><ds:Reference Id="${keyInfoRefTagId}" URI="#${keyInfoTagId}"><ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"/><ds:DigestValue>${keyInfoTagHash}</ds:DigestValue></ds:Reference></ds:SignedInfo>`;

  // Sign the SignedInfo
  const signedSignedInfoTag = signData(c14nCanonicalize(signedInfoTag, {
    inheritedNamespaces: [
      { prefix: 'ds', uri: nsDs }
    ]
  }), privateKey);

  // Build final Signature tag
  const signatureTag = `<ds:Signature xmlns:ds="${nsDs}" Id="${signatureTagId}">${signedInfoTag}<ds:SignatureValue Id="${signatureValueTagId}">${signedSignedInfoTag}</ds:SignatureValue>${keyInfoTag}<ds:Object Id="${signatureObjectTagId}"><xades:QualifyingProperties xmlns:xades="${nsXades}" Target="#${signatureTagId}">${signedPropertiesTag}</xades:QualifyingProperties></ds:Object></ds:Signature>`;

  // Insert signature before closing tag
  const rootTagMatch = xml.match(/<\/([a-zA-Z]+)>\s*$/);
  if (rootTagMatch) {
    const closingTag = rootTagMatch[0];
    return xml.replace(closingTag, `${signatureTag}${closingTag}`);
  }

  return xml.replace(/(<[^<]+)$/, signatureTag + '$1');
}
