// Firma XAdES clásica (Security Data / Banco Central): digest sobre C14N,
// incluso con elementos vacíos y caracteres especiales.
const forge = require('node-forge');
const crypto = require('crypto');
const { Factura, DetalleFactura, InfoTributaria, Pago, sign } = require('../dist');
const { c14nCanonicalize } = require('../dist/comprobante/services/firma/c14n');

function certificadoSecurityData() {
  const firmar = (keys, cn, issuer, firmante, serial) => {
    const c = forge.pki.createCertificate();
    c.publicKey = keys.publicKey;
    c.serialNumber = serial;
    c.validity.notBefore = new Date(Date.now() - 864e5);
    c.validity.notAfter = new Date(Date.now() + 864e7);
    c.setSubject([{ name: 'commonName', value: cn }, { shortName: 'C', value: 'EC' }]);
    c.setIssuer(issuer);
    c.setExtensions([{ name: 'basicConstraints', cA: false }, { name: 'keyUsage', digitalSignature: true }]);
    c.sign(firmante, forge.md.sha256.create());
    return c;
  };
  const ca = forge.pki.rsa.generateKeyPair(2048);
  const usuario = forge.pki.rsa.generateKeyPair(2048);
  const issuer = [{ name: 'commonName', value: 'AUTORIDAD DE CERTIFICACION SUBCA-2 SECURITY DATA' }, { shortName: 'C', value: 'EC' }];
  const certs = [firmar(usuario, 'FIRMANTE', issuer, ca.privateKey, '0a1b2c'), firmar(ca, 'CA', issuer, ca.privateKey, '01')];
  const p12 = forge.pkcs12.toPkcs12Asn1(usuario.privateKey, certs, 'clave', { algorithm: '3des', friendlyName: 'SECURITY DATA' });
  return { p12: Buffer.from(forge.asn1.toDer(p12).getBytes(), 'binary'), publicKeyPem: forge.pki.publicKeyToPem(usuario.publicKey) };
}

function factura(nombreComercial) {
  const f = new Factura({
    infoTributaria: new InfoTributaria({ ambiente: '1', razonSocial: 'B&B <S.A.>', nombreComercial, ruc: '1790012345001', secuencial: 1, dirMatriz: 'Quito' }),
    fechaEmision: '01/12/2025', dirEstablecimiento: 'Quito', tipoIdentificacionComprador: '05', razonSocialComprador: "O'Brien & Hijos",
    identificacionComprador: '1712345678', direccionComprador: 'Calle > 5',
  });
  const d = new DetalleFactura({ codigoPrincipal: 'A', descripcion: 'Producto "especial"', cantidad: 1, precioUnitario: 10 });
  d.addImpuesto(2, 4, 15);
  f.addDetalle(d);
  f.addPago(new Pago({ formaPago: '01', total: 11.5 }));
  return f.generateComprobanteXml().invoiceXml;
}

describe('firma XAdES clásica (Security Data)', () => {
  const { p12, publicKeyPem } = certificadoSecurityData();

  test.each([
    ['con todos los campos', 'B&B'],
    ['con un campo opcional vacío', ''],
  ])('el digest del comprobante coincide con su forma canónica %s', async (_caso, nombreComercial) => {
    const firmado = await sign(p12, 'clave', factura(nombreComercial));
    expect(firmado).toContain('xmlns:etsi="http://uri.etsi.org/01903/v1.3.2#"');
    expect(firmado).not.toMatch(/<nombreComercial\/>/);
    const sinFirma = firmado.replace(/<ds:Signature[\s\S]*<\/ds:Signature>/, '');
    const esperado = crypto.createHash('sha1').update(c14nCanonicalize(sinFirma), 'utf8').digest('base64');
    expect(firmado.match(/URI="#comprobante">[\s\S]*?<ds:DigestValue>([^<]+)/)[1]).toBe(esperado);
  });

  test('la firma RSA del SignedInfo verifica con la clave pública', async () => {
    const firmado = await sign(p12, 'clave', factura('B&B'));
    const signedInfo = firmado.match(/<ds:SignedInfo[\s\S]*?<\/ds:SignedInfo>/)[0]
      .replace('<ds:SignedInfo', '<ds:SignedInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:etsi="http://uri.etsi.org/01903/v1.3.2#"');
    const valor = firmado.match(/<ds:SignatureValue[^>]*>([^<]+)<\/ds:SignatureValue>/)[1].replace(/\s/g, '');
    expect(crypto.createVerify('RSA-SHA1').update(signedInfo, 'utf8').verify(publicKeyPem, valor, 'base64')).toBe(true);
  });
});
