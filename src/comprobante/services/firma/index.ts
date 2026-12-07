/**
 * Firma electrónica de comprobantes (XAdES-BES) con detección del proveedor
 * del certificado.
 */
import { detectProvider, extractP12Data } from './certificado';
import { obtenerP12, OrigenP12 } from './origenP12';
import { _signStandard } from './firmaClasica';
import { _signModern } from './firmaModerna';
import { normalizeXml } from './utilidades';

export { getP12FromLocalFile, getP12FromUrl, OrigenP12 } from './origenP12';

/**
 * Firma el comprobante. p12Path puede ser la URL del .p12 o su contenido
 * (Buffer, Uint8Array o ArrayBuffer).
 */
async function sign(p12Path: OrigenP12, p12Password: string, xmlIn: string): Promise<string> {
  const arrayBuffer = await obtenerP12(p12Path);
  let xml = normalizeXml(xmlIn);

  // Extraer datos del certificado P12
  const p12Data = extractP12Data(arrayBuffer, p12Password);

  // Detectar proveedor automáticamente
  const provider = detectProvider(p12Data.friendlyName, p12Data.issuerAttrs);

  // Redirigir a la función de firma correspondiente
  if (provider === 'UANATACA' || provider === 'LAZZATE' || provider === 'ANF') {
    return _signModern(xml, p12Data);
  }

  // Para BANCO_CENTRAL y SECURITY_DATA usar la firma estándar
  return _signStandard(xml, p12Data, provider);
}

// Función específica para Uanataca (exportada por compatibilidad)
async function signUanataca(p12Path: OrigenP12, p12Password: string, xmlIn: string): Promise<string> {
  const arrayBuffer = await obtenerP12(p12Path);
  let xml = normalizeXml(xmlIn);
  const p12Data = extractP12Data(arrayBuffer, p12Password);
  return _signModern(xml, p12Data);
}

// Función específica para Lazzate (exportada por compatibilidad)
async function signLazzate(p12Path: OrigenP12, p12Password: string, xmlIn: string): Promise<string> {
  const arrayBuffer = await obtenerP12(p12Path);
  let xml = normalizeXml(xmlIn);
  const p12Data = extractP12Data(arrayBuffer, p12Password);
  return _signModern(xml, p12Data);
}

// Función específica para ANF (exportada por compatibilidad)
async function signAnf(p12Path: OrigenP12, p12Password: string, xmlIn: string): Promise<string> {
  const arrayBuffer = await obtenerP12(p12Path);
  let xml = normalizeXml(xmlIn);
  const p12Data = extractP12Data(arrayBuffer, p12Password);
  return _signModern(xml, p12Data);
}

export { sign, signUanataca, signLazzate, signAnf };
