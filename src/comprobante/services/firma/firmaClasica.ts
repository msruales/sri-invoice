/**
 * Firma XAdES-BES clásica (Security Data, Banco Central): se arma el XML de la
 * firma como texto y se calculan los digest sobre el texto.
 */
import * as forge from 'node-forge';
import { CertificadoError } from '../../errores';
import { c14nCanonicalize } from './c14n';
import { ClavePrivada, DatosP12, Proveedor, validateCertificate } from './certificado';
import { bigIntToBase64, getRandomNumber, hexToBase64, sha1_base64 } from './utilidades';

function prepareCertificateData(certificate: forge.pki.Certificate, key: ClavePrivada) {
  const certificateX509_pem = forge.pki.certificateToPem(certificate);

  let certificateX509 = certificateX509_pem.substring(
    certificateX509_pem.indexOf('\n') + 1,
    certificateX509_pem.indexOf('\n-----END CERTIFICATE-----'),
  );

  certificateX509 = certificateX509
    .replace(/\r?\n|\r/g, '')
    .replace(/([^\0]{76})/g, '$1\n');

  const certificateX509_asn1 = forge.pki.certificateToAsn1(certificate);
  const certificateX509_der = forge.asn1.toDer(certificateX509_asn1).getBytes();
  const certificateX509_serialNumber = BigInt('0x' + certificate.serialNumber).toString();

  const exponent = hexToBase64(key.e.data[0].toString(16));
  const modules = bigIntToBase64(key.n);

  return {
    certificateX509,
    certificateX509_der,
    certificateX509_serialNumber,
    exponent,
    modules,
  };
}

export function _signStandard(xml: string, p12Data: DatosP12, provider: Proveedor): string {
  const { pkcs8Bags, issuerAttrs, certificate } = p12Data;

  const claves = pkcs8Bags[forge.pki.oids.pkcs8ShroudedKeyBag] ?? [];
  let pkcs8: forge.pkcs12.Bag | undefined;

  if (provider === 'BANCO_CENTRAL') {
    for (let i = 0; i < claves.length; i++) {
      const friendlyName = claves[i].attributes.friendlyName[0];
      if (/Signing Key/i.test(friendlyName)) {
        pkcs8 = claves[i];
      }
    }
  } else {
    pkcs8 = claves[0];
  }
  if (!pkcs8) {
    throw new CertificadoError(provider === 'BANCO_CENTRAL' ?
      'El certificado del Banco Central no contiene la clave "Signing Key"' :
      'El certificado .p12 no contiene la clave privada');
  }

  const currentDate = validateCertificate(certificate);
  const key: ClavePrivada = pkcs8.key ?? pkcs8.asn1;

  const issuerName = [...issuerAttrs]
    .reverse()
    .map((attr) => `${attr.shortName}=${attr.value}`)
    .join(', ')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const certData = prepareCertificateData(certificate, key);
  const hash_certificateX509_der = sha1_base64(certData.certificateX509_der);

  xml = xml.replace(/\t|\r/g, '');

  // Digest del comprobante sobre su forma canónica (C14N), como lo verifica el SRI.
  // Para un XML sin elementos vacíos coincide con el texto; con un elemento vacío
  // (<x/>, que C14N expande a <x></x>) el digest sobre el texto dejaba la firma inválida.
  const sha1_xml = sha1_base64(
    c14nCanonicalize(xml.replace(/<\?xml[^?]*\?>/i, '')),
    'utf8',
  );

  const namespaces =
    'xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:etsi="http://uri.etsi.org/01903/v1.3.2#"';

  const Certificate_number = getRandomNumber();
  const Signature_number = getRandomNumber();
  const SignedProperties_number = getRandomNumber();
  const SignedInfo_number = getRandomNumber();
  const SignedPropertiesID_number = getRandomNumber();
  const Reference_ID_number = getRandomNumber();
  const SignatureValue_number = getRandomNumber();
  const Object_number = getRandomNumber();

  const isoDateTime = currentDate.toISOString().slice(0, 19);

  let SignedProperties = '';
  SignedProperties +=
    '<etsi:SignedProperties Id="Signature' +
    Signature_number +
    '-SignedProperties' +
    SignedProperties_number +
    '">';
  SignedProperties += '<etsi:SignedSignatureProperties>';
  SignedProperties += '<etsi:SigningTime>';
  SignedProperties += isoDateTime;
  SignedProperties += '</etsi:SigningTime>';
  SignedProperties += '<etsi:SigningCertificate>';
  SignedProperties += '<etsi:Cert>';
  SignedProperties += '<etsi:CertDigest>';
  SignedProperties +=
    '<ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1">';
  SignedProperties += '</ds:DigestMethod>';
  SignedProperties += '<ds:DigestValue>';
  SignedProperties += hash_certificateX509_der;
  SignedProperties += '</ds:DigestValue>';
  SignedProperties += '</etsi:CertDigest>';
  SignedProperties += '<etsi:IssuerSerial>';
  SignedProperties += '<ds:X509IssuerName>';
  SignedProperties += issuerName;
  SignedProperties += '</ds:X509IssuerName>';
  SignedProperties += '<ds:X509SerialNumber>';
  SignedProperties += certData.certificateX509_serialNumber;
  SignedProperties += '</ds:X509SerialNumber>';
  SignedProperties += '</etsi:IssuerSerial>';
  SignedProperties += '</etsi:Cert>';
  SignedProperties += '</etsi:SigningCertificate>';
  SignedProperties += '</etsi:SignedSignatureProperties>';

  SignedProperties += '<etsi:SignedDataObjectProperties>';
  SignedProperties +=
    '<etsi:DataObjectFormat ObjectReference="#Reference-ID-' +
    Reference_ID_number +
    '">';
  SignedProperties += '<etsi:Description>';
  SignedProperties += 'contenido comprobante';
  SignedProperties += '</etsi:Description>';
  SignedProperties += '<etsi:MimeType>';
  SignedProperties += 'text/xml';
  SignedProperties += '</etsi:MimeType>';
  SignedProperties += '</etsi:DataObjectFormat>';
  SignedProperties += '</etsi:SignedDataObjectProperties>';
  SignedProperties += '</etsi:SignedProperties>';

  const sha1_SignedProperties = sha1_base64(
    SignedProperties.replace(
      '<etsi:SignedProperties',
      '<etsi:SignedProperties ' + namespaces,
    ),
  );

  let KeyInfo = '';
  KeyInfo += '<ds:KeyInfo Id="Certificate' + Certificate_number + '">';
  KeyInfo += '\n<ds:X509Data>';
  KeyInfo += '\n<ds:X509Certificate>\n';
  KeyInfo += certData.certificateX509;
  KeyInfo += '\n</ds:X509Certificate>';
  KeyInfo += '\n</ds:X509Data>';
  KeyInfo += '\n<ds:KeyValue>';
  KeyInfo += '\n<ds:RSAKeyValue>';
  KeyInfo += '\n<ds:Modulus>\n';
  KeyInfo += certData.modules;
  KeyInfo += '\n</ds:Modulus>';
  KeyInfo += '\n<ds:Exponent>\n';
  KeyInfo += certData.exponent;
  KeyInfo += '\n</ds:Exponent>';
  KeyInfo += '\n</ds:RSAKeyValue>';
  KeyInfo += '\n</ds:KeyValue>';
  KeyInfo += '\n</ds:KeyInfo>';

  const sha1_KeyInfo = sha1_base64(
    KeyInfo.replace('<ds:KeyInfo', '<ds:KeyInfo ' + namespaces),
  );

  let SignedInfo = '';
  SignedInfo +=
    '<ds:SignedInfo Id="Signature-SignedInfo' + SignedInfo_number + '">';
  SignedInfo +=
    '\n<ds:CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315">';
  SignedInfo += '</ds:CanonicalizationMethod>';
  SignedInfo +=
    '\n<ds:SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1">';
  SignedInfo += '</ds:SignatureMethod>';
  SignedInfo +=
    '\n<ds:Reference Id="SignedPropertiesID' +
    SignedPropertiesID_number +
    '" Type="http://uri.etsi.org/01903#SignedProperties" URI="#Signature' +
    Signature_number +
    '-SignedProperties' +
    SignedProperties_number +
    '">';
  SignedInfo +=
    '\n<ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1">';
  SignedInfo += '</ds:DigestMethod>';
  SignedInfo += '\n<ds:DigestValue>';
  SignedInfo += sha1_SignedProperties;
  SignedInfo += '</ds:DigestValue>';
  SignedInfo += '\n</ds:Reference>';
  SignedInfo += '\n<ds:Reference URI="#Certificate' + Certificate_number + '">';
  SignedInfo +=
    '\n<ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1">';
  SignedInfo += '</ds:DigestMethod>';
  SignedInfo += '\n<ds:DigestValue>';
  SignedInfo += sha1_KeyInfo;
  SignedInfo += '</ds:DigestValue>';
  SignedInfo += '\n</ds:Reference>';
  SignedInfo +=
    '\n<ds:Reference Id="Reference-ID-' +
    Reference_ID_number +
    '" URI="#comprobante">';
  SignedInfo += '\n<ds:Transforms>';
  SignedInfo +=
    '\n<ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature">';
  SignedInfo += '</ds:Transform>';
  SignedInfo += '\n</ds:Transforms>';
  SignedInfo +=
    '\n<ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1">';
  SignedInfo += '</ds:DigestMethod>';
  SignedInfo += '\n<ds:DigestValue>';
  SignedInfo += sha1_xml;
  SignedInfo += '</ds:DigestValue>';
  SignedInfo += '\n</ds:Reference>';
  SignedInfo += '\n</ds:SignedInfo>';

  const canonicalized_SignedInfo = SignedInfo.replace(
    '<ds:SignedInfo',
    '<ds:SignedInfo ' + namespaces,
  );
  const md = forge.md.sha1.create();
  md.update(canonicalized_SignedInfo, 'utf8');

  const signature = btoa(key.sign(md))
    .match(/.{1,76}/g)!
    .join('\n');

  let xades_bes = '';
  xades_bes +=
    '<ds:Signature ' + namespaces + ' Id="Signature' + Signature_number + '">';
  xades_bes += '\n' + SignedInfo;
  xades_bes +=
    '\n<ds:SignatureValue Id="SignatureValue' + SignatureValue_number + '">\n';
  xades_bes += signature;
  xades_bes += '\n</ds:SignatureValue>';
  xades_bes += '\n' + KeyInfo;
  xades_bes +=
    '\n<ds:Object Id="Signature' +
    Signature_number +
    '-Object' +
    Object_number +
    '">';
  xades_bes +=
    '<etsi:QualifyingProperties Target="#Signature' + Signature_number + '">';
  xades_bes += SignedProperties;
  xades_bes += '</etsi:QualifyingProperties>';
  xades_bes += '</ds:Object>';
  xades_bes += '</ds:Signature>';

  return xml.replace(/(<[^<]+)$/, xades_bes + '$1');
}
