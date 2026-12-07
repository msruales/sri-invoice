import { Ambiente, CodigoDocumento } from '../core/catalogos';
import { createHmac } from 'crypto';

export type GenerateAccessKey = {
  date: string;
  /*
  FACTURA 01
  LIQUIDACIÓN DE COMPRA DE
  BIENES Y PRESTACIÓN DE
  SERVICIOS 03
  NOTA DE CRÉDITO 04
  NOTA DE DÉBITO 05
  GUÍA DE REMISIÓN 06
  COMPROBANTE DE RETENCIÓN 07
  */
  codDoc: CodigoDocumento;
  ruc: string;
  environment: Ambiente;
  establishment: string;
  emissionPoint: string;
  sequential: string;
  /** Código numérico de 8 dígitos; si no se indica, se genera al azar. */
  numericCode?: string;
};

/**
 * Código numérico de 8 dígitos determinista (HMAC-SHA256 con un secreto del emisor).
 * La ficha técnica deja el algoritmo a criterio del emisor. Con el mismo secreto y
 * los mismos datos del comprobante se obtiene siempre la misma clave de acceso, así
 * un reintento no genera una clave nueva para el mismo secuencial.
 */
export function generarCodigoNumerico(secreto: string, partes: Array<string | number>): string {
  if (!secreto) throw new Error('generarCodigoNumerico: falta el secreto');
  const hmac = createHmac('sha256', secreto).update(partes.join('|')).digest();
  return String(hmac.readUInt32BE(0) % 100000000).padStart(8, '0');
}

export function generateAccessKey(accessKeyData: GenerateAccessKey) {
  let accessKey = '';
  accessKey += formatDateToDDMMYYYY(accessKeyData.date); // Fecha de emisión
  accessKey += accessKeyData.codDoc; // Tipo de comprobante
  accessKey += accessKeyData.ruc; // Número de RUC
  accessKey += accessKeyData.environment; // Tipo de ambiente
  accessKey += accessKeyData.establishment; // Establecimiento
  accessKey += accessKeyData.emissionPoint; // Punto de emision
  accessKey += accessKeyData.sequential; // Secuencial
  if (accessKeyData.numericCode !== undefined && !/^\d{8}$/.test(accessKeyData.numericCode)) {
    throw new Error('El código numérico de la clave de acceso debe tener 8 dígitos');
  }
  accessKey += accessKeyData.numericCode ?? generateRandomEightDigitNumber(); // Código numérico
  accessKey += '1'; // Tipo de emisión
  accessKey += generateVerificatorDigit(accessKey); // Dígito verificador
  return accessKey;
}

function formatDateToDDMMYYYY(dateIn: string) {
  const [dayIn, monthIn, yearIn] = dateIn.split('/').map(Number);
  const date = new Date(yearIn, monthIn - 1, dayIn);

  const day = date.getDate();
  const month = date.getMonth() + 1; // getMonth() returns 0-11
  const year = date.getFullYear();

  // Pad day and month with a leading zero if they are less than 10
  const finalDay = day < 10 ? '0' + day : day;
  const finalMonth = month < 10 ? '0' + month : month;

  return `${finalDay}${finalMonth}${year}`;
}

function generateRandomEightDigitNumber(): number {
  const min = 10000000;
  const max = 99999999;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateVerificatorDigit(accessKey: string) {
  let result = 0;
  let addition = 0;
  let multiple = 7;
  for (let i = 0; i < accessKey.length; i++) {
    addition += parseInt(accessKey.charAt(i)) * multiple;
    multiple > 2 ? multiple-- : (multiple = 7);
  }
  result = 11 - (addition % 11);
  result === 10 ? (result = 1) : (result = result);
  result === 11 ? (result = 0) : (result = result);
  return result;
}
