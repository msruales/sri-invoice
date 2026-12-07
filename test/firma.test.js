// Firma XAdES (ruta moderna: Uanataca / Lazzate / ANF) con caracteres especiales.
// Genera un certificado de prueba, firma una factura y verifica de forma
// independiente el digest del comprobante, la firma RSA y la hora de firma.
const forge = require('node-forge');
const crypto = require('crypto');
const { Factura, DetalleFactura, InfoTributaria, Pago, sign } = require('../dist');

function certificadoDePrueba() {
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '0a1b2c3d4e';
  cert.validity.notBefore = new Date(Date.now() - 864e5);
  cert.validity.notAfter = new Date(Date.now() + 864e7);
  cert.setSubject([{ name: 'commonName', value: 'PRUEBA' }, { shortName: 'C', value: 'EC' }]);
  cert.setIssuer([{ name: 'commonName', value: 'UANATACA CA2 PRUEBA' }, { shortName: 'C', value: 'EC' }]);
  cert.setExtensions([{ name: 'basicConstraints', cA: false }, { name: 'keyUsage', digitalSignature: true }]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], 'clave', { algorithm: '3des' });
  const der = forge.asn1.toDer(p12).getBytes();
  return { p12: Buffer.from(der, 'binary'), publicKeyPem: forge.pki.publicKeyToPem(keys.publicKey) };
}

// C14N mínima para este XML (sin namespaces ni comentarios), independiente de la librería.
function canonicalizarTexto(xml) {
  const decode = (v) => v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  return xml.replace(/>([^<]+)</g, (_, texto) => '>' + decode(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '<');
}

function facturaConCaracteresEspeciales() {
  const factura = new Factura({
    infoTributaria: new InfoTributaria({ ambiente: '1', razonSocial: 'B&B <Comercial> S.A.', nombreComercial: 'B&B', ruc: '1790012345001', secuencial: 1, dirMatriz: 'Av. 10 & "Principal"' }),
    fechaEmision: '01/12/2025', dirEstablecimiento: 'Quito', tipoIdentificacionComprador: '05', razonSocialComprador: "O'Brien & Hijos",
    identificacionComprador: '1712345678', direccionComprador: 'Calle > 5', observaciones: 'Vehiculo PVP < 20000 & más',
  });
  const d = new DetalleFactura({ codigoPrincipal: 'A&1', descripcion: 'Vehiculo PVP < 20000', cantidad: 1, precioUnitario: 10 });
  d.addImpuesto(2, 4, 15);
  factura.addDetalle(d);
  factura.addPago(new Pago({ formaPago: '01', total: 11.5 }));
  return factura.generateComprobanteXml().invoiceXml;
}

const digestDelComprobante = (firmado) => firmado.match(/URI="#comprobante">[\s\S]*?<ds:DigestValue>([^<]+)<\/ds:DigestValue>/)[1];

describe('firma XAdES moderna', () => {
  const { p12, publicKeyPem } = certificadoDePrueba();
  const xml = facturaConCaracteresEspeciales();
  const zonaOriginal = process.env.TZ;
  let firmado;

  beforeAll(async () => {
    firmado = await sign(p12, 'clave', xml);
  });
  afterAll(() => {
    process.env.TZ = zonaOriginal;
  });

  test('el digest del comprobante es correcto con &, <, >, comillas y apóstrofes', () => {
    const sinFirma = firmado.replace(/<ds:Signature[\s\S]*<\/ds:Signature>/, '').replace(/<\?xml[^?]*\?>/, '');
    const esperado = crypto.createHash('sha1').update(canonicalizarTexto(sinFirma), 'utf8').digest('base64');
    expect(digestDelComprobante(firmado)).toBe(esperado);
  });

  test('la firma RSA del SignedInfo verifica con la clave pública', () => {
    const signedInfo = firmado.match(/<ds:SignedInfo[\s\S]*?<\/ds:SignedInfo>/)[0]
      .replace('<ds:SignedInfo', '<ds:SignedInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#"')
      .replace(/<(ds:\w+)([^>]*)\/>/g, '<$1$2></$1>');
    const valor = firmado.match(/<ds:SignatureValue[^>]*>([^<]+)<\/ds:SignatureValue>/)[1].replace(/\s/g, '');
    expect(crypto.createVerify('RSA-SHA1').update(signedInfo, 'utf8').verify(publicKeyPem, valor, 'base64')).toBe(true);
  });

  test.each(['UTC', 'America/Guayaquil', 'Asia/Kolkata'])('la hora de firma es el instante actual en TZ=%s', async (zona) => {
    process.env.TZ = zona;
    const resultado = await sign(p12, 'clave', xml);
    const signingTime = resultado.match(/<xades:SigningTime>([^<]+)<\/xades:SigningTime>/)[1];
    expect(signingTime).toMatch(/[+-]\d{2}:\d{2}$/);
    expect(Math.abs(Date.parse(signingTime) - Date.now())).toBeLessThan(120000);
  });

  test.each([
    ['Buffer', (b) => b],
    ['Uint8Array', (b) => new Uint8Array(b)],
    ['ArrayBuffer', (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)],
  ])('acepta el .p12 como %s', async (_nombre, convertir) => {
    const resultado = await sign(convertir(p12), 'clave', xml);
    expect(digestDelComprobante(resultado)).toBe(digestDelComprobante(firmado));
  });

  test('acepta el .p12 como data URL', async () => {
    const resultado = await sign(`data:application/x-pkcs12;base64,${p12.toString('base64')}`, 'clave', xml);
    expect(digestDelComprobante(resultado)).toBe(digestDelComprobante(firmado));
  });

  test.each([
    ['un Buffer vacío', Buffer.alloc(0), 'está vacío'],
    ['un número', 123, 'Certificado inválido'],
  ])('rechaza %s', async (_nombre, origen, mensaje) => {
    await expect(sign(origen, 'clave', xml)).rejects.toThrow(mensaje);
  });
});
