// Errores tipados de la librería: el integrador distingue la causa con instanceof.
const forge = require('node-forge');
const { Factura, DetalleFactura, InfoTributaria, Pago, sign, ValidacionSriError, CertificadoError, ErrorSriInvoice } = require('../dist');

const factura = (extra = {}) => {
  const f = new Factura({
    infoTributaria: new InfoTributaria({ ambiente: '1', razonSocial: 'X', nombreComercial: 'X', ruc: '1790012345001', secuencial: 1, dirMatriz: 'Q' }),
    fechaEmision: '01/12/2025', dirEstablecimiento: 'Q', tipoIdentificacionComprador: '05', razonSocialComprador: 'J',
    identificacionComprador: '1712345678', direccionComprador: 'Q', ...extra,
  });
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  d.addImpuesto(2, 4, 15);
  f.addDetalle(d);
  f.addPago(new Pago({ formaPago: '01', total: 11.5 }));
  return f;
};

function p12({ desde, hasta, emisor = 'UANATACA CA2' }) {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const c = forge.pki.createCertificate();
  c.publicKey = keys.publicKey;
  c.serialNumber = '01';
  c.validity.notBefore = desde;
  c.validity.notAfter = hasta;
  c.setSubject([{ name: 'commonName', value: 'X' }]);
  c.setIssuer([{ name: 'commonName', value: emisor }]);
  c.sign(keys.privateKey, forge.md.sha256.create());
  const asn1 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [c], 'clave', { algorithm: '3des' });
  return Buffer.from(forge.asn1.toDer(asn1).getBytes(), 'binary');
}

const dia = 864e5;

test('ValidacionSriError lista todos los problemas', () => {
  const error = (() => {
    try {
      factura({ razonSocialComprador: '', identificacionComprador: '' }).generateComprobanteXml();
    } catch (e) {
      return e;
    }
  })();
  expect(error).toBeInstanceOf(ValidacionSriError);
  expect(error).toBeInstanceOf(ErrorSriInvoice);
  expect(error.errores).toEqual(expect.arrayContaining(['razonSocialComprador es obligatorio', 'identificacionComprador es obligatorio']));
});

test('addImpuesto inválido lanza ValidacionSriError', () => {
  const d = new DetalleFactura({ codigoPrincipal: '1', descripcion: 'p', cantidad: 1, precioUnitario: 10 });
  expect(() => d.addImpuesto(3, 3610)).toThrow(ValidacionSriError);
});

describe('CertificadoError', () => {
  const xml = factura().generateComprobanteXml().invoiceXml;
  test.each([
    ['contraseña incorrecta', () => sign(p12({ desde: new Date(Date.now() - dia), hasta: new Date(Date.now() + dia) }), 'otra', xml), 'Invalid password'],
    ['certificado vencido', () => sign(p12({ desde: new Date(Date.now() - 2 * dia), hasta: new Date(Date.now() - dia) }), 'clave', xml), 'has expired'],
    ['certificado aún no vigente', () => sign(p12({ desde: new Date(Date.now() + dia), hasta: new Date(Date.now() + 2 * dia) }), 'clave', xml), 'not valid yet'],
    ['.p12 vacío', () => sign(Buffer.alloc(0), 'clave', xml), 'está vacío'],
  ])('%s', async (_caso, firmar, mensaje) => {
    const error = await firmar().catch((e) => e);
    expect(error).toBeInstanceOf(CertificadoError);
    expect(error.message).toContain(mensaje);
  });
});

test('el emisor del certificado se escapa en el XML y el certificado no se modifica', async () => {
  const xml = factura().generateComprobanteXml().invoiceXml;
  const firmado = await sign(p12({ desde: new Date(Date.now() - dia), hasta: new Date(Date.now() + dia), emisor: 'UANATACA & <CA>' }), 'clave', xml);
  expect(firmado).toContain('UANATACA &amp; &lt;CA&gt;');
  expect(firmado).not.toContain('UANATACA & <CA>');
});
