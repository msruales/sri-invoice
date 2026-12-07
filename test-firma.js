// Test de firma XAdES (ruta moderna: Uanataca / Lazzate / ANF) con caracteres especiales.
// Genera un certificado de prueba, firma una factura y verifica de forma independiente
// el digest del comprobante y la firma RSA del SignedInfo.
const forge = require('node-forge');
const crypto = require('crypto');
const { Factura, DetalleFactura, InfoTributaria, Pago, sign } = require('./dist');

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
  const b64 = forge.util.encode64(forge.asn1.toDer(p12).getBytes());
  return { url: `data:application/x-pkcs12;base64,${b64}`, publicKeyPem: forge.pki.publicKeyToPem(keys.publicKey) };
}

// C14N mínima para este XML (sin namespaces ni comentarios): decodifica y vuelve a escapar
// el texto según la especificación, independiente de la implementación de la librería.
function canonicalizarTexto(xml) {
  const decode = (v) => v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  return xml.replace(/>([^<]+)</g, (_, texto) => '>' + decode(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '<');
}

(async () => {
  let fallos = 0;
  const { url, publicKeyPem } = certificadoDePrueba();
  const factura = new Factura({
    infoTributaria: new InfoTributaria({ ambiente: '1', razonSocial: 'B&B <Comercial> S.A.', nombreComercial: 'B&B', ruc: '1790012345001', secuencial: 1, dirMatriz: 'Av. 10 & "Principal"' }),
    fechaEmision: '01/12/2025', dirEstablecimiento: 'Quito', tipoIdentificacionComprador: '05', razonSocialComprador: "O'Brien & Hijos",
    identificacionComprador: '1712345678', direccionComprador: 'Calle > 5', observaciones: 'Vehiculo PVP < 20000 & más',
  });
  const d = new DetalleFactura({ codigoPrincipal: 'A&1', descripcion: 'Vehiculo PVP < 20000', cantidad: 1, precioUnitario: 10 });
  d.addImpuesto(2, 4, 15);
  factura.addDetalle(d);
  factura.addPago(new Pago({ formaPago: '01', total: 11.5 }));
  const { invoiceXml } = factura.generateComprobanteXml();
  const firmado = await sign(url, 'clave', invoiceXml);

  // 1. Digest del comprobante (referencia #comprobante, transformación enveloped-signature)
  const sinFirma = firmado.replace(/<ds:Signature[\s\S]*<\/ds:Signature>/, '').replace(/<\?xml[^?]*\?>/, '');
  const digestEsperado = crypto.createHash('sha1').update(canonicalizarTexto(sinFirma), 'utf8').digest('base64');
  const digestFirmado = firmado.match(/URI="#comprobante">[\s\S]*?<ds:DigestValue>([^<]+)<\/ds:DigestValue>/)[1];
  if (digestEsperado !== digestFirmado) { fallos++; console.log(`❌ Digest del comprobante: esperado ${digestEsperado}, firmado ${digestFirmado}`); }
  else console.log('✅ Digest del comprobante correcto con &, <, >, comillas y apóstrofes');

  // 2. Firma RSA-SHA1 del SignedInfo canónico (hereda xmlns:ds de ds:Signature)
  const signedInfo = firmado.match(/<ds:SignedInfo[\s\S]*?<\/ds:SignedInfo>/)[0]
    .replace('<ds:SignedInfo', '<ds:SignedInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#"')
    .replace(/<(ds:\w+)([^>]*)\/>/g, '<$1$2></$1>');
  const valor = firmado.match(/<ds:SignatureValue[^>]*>([^<]+)<\/ds:SignatureValue>/)[1].replace(/\s/g, '');
  const ok = crypto.createVerify('RSA-SHA1').update(signedInfo, 'utf8').verify(publicKeyPem, valor, 'base64');
  if (!ok) { fallos++; console.log('❌ La firma RSA del SignedInfo no verifica'); }
  else console.log('✅ Firma RSA del SignedInfo verificada con la clave pública');

  // 3. La hora de firma representa el instante actual en cualquier zona horaria (TZ)
  const signingTime = firmado.match(/<xades:SigningTime>([^<]+)<\/xades:SigningTime>/)[1];
  const desfase = Math.abs(Date.parse(signingTime) - Date.now());
  if (!/[+-]\d{2}:\d{2}$/.test(signingTime) || desfase > 120000) { fallos++; console.log(`❌ SigningTime ${signingTime} (TZ=${process.env.TZ || 'local'}) difiere ${Math.round(desfase / 60000)} min de la hora actual`); }
  else console.log(`✅ SigningTime correcto en TZ=${process.env.TZ || 'local'}: ${signingTime}`);

  // 4. El .p12 también puede pasarse como contenido (Buffer, Uint8Array o ArrayBuffer)
  const p12Buffer = Buffer.from(url.split(',')[1], 'base64');
  for (const [nombre, origen] of [['Buffer', p12Buffer], ['Uint8Array', new Uint8Array(p12Buffer)], ['ArrayBuffer', p12Buffer.buffer.slice(p12Buffer.byteOffset, p12Buffer.byteOffset + p12Buffer.byteLength)]]) {
    const firmadoContenido = await sign(origen, 'clave', invoiceXml);
    const digest = firmadoContenido.match(/URI="#comprobante">[\s\S]*?<ds:DigestValue>([^<]+)<\/ds:DigestValue>/)[1];
    if (digest !== digestEsperado) { fallos++; console.log(`❌ Firma con el .p12 como ${nombre}: digest distinto`); }
    else console.log(`✅ Firma con el .p12 como ${nombre}`);
  }
  for (const [nombre, origen] of [['Buffer vacío', Buffer.alloc(0)], ['número', 123]]) {
    try { await sign(origen, 'clave', invoiceXml); fallos++; console.log(`❌ ${nombre}: debió fallar`); }
    catch (e) { console.log(`✅ ${nombre} rechazado: ${e.message}`); }
  }

  if (fallos) { console.log(`\n⚠️  ${fallos} verificación(es) de firma fallaron`); process.exit(1); }
  console.log('\n🎉 Firma verificada');
})().catch((e) => { console.error('❌', e); process.exit(1); });
