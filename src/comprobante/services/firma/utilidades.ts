/**
 * Funciones auxiliares de la firma: hashes, base64, normalización e IDs.
 */
import * as forge from 'node-forge';
import * as crypto from 'crypto';

export function sha1_base64(txt: string, encoding?: forge.Encoding): string {
  const md = forge.md.sha1.create();
  md.update(txt, encoding);
  const HASH = md.digest().toHex();
  const BUFFER = Buffer.from(HASH, 'hex');
  return BUFFER.toString('base64');
}

export function getHashSha1(data: string): string {
  return forge.util.encode64(forge.sha1.create().update(data, 'utf8').digest().bytes());
}

export function signData(data: string, privateKey: forge.pki.rsa.PrivateKey): string {
  return forge.util.encode64(privateKey.sign(forge.sha1.create().update(data, 'utf8')));
}

export function hexToBase64(hexStr: string): string {
  hexStr = hexStr.padStart(hexStr.length + (hexStr.length % 2), '0');
  const BYTES = hexStr.match(/.{2}/g)!.map((byte) => parseInt(byte, 16));
  return btoa(String.fromCharCode(...BYTES));
}

export function bigIntToBase64(bigint: forge.jsbn.BigInteger): string {
  const HEXSTRING = bigint.toString(16);
  const HEXPAIRS = HEXSTRING.match(/\w{2}/g);
  const BYTES = HEXPAIRS!.map((pair) => parseInt(pair, 16));
  const BYTESTRING = String.fromCharCode(...BYTES);
  const BASE64 = btoa(BYTESTRING);
  return BASE64.match(/.{1,76}/g)!.join('\n');
}

export function getRandomNumber(min = 990, max = 9999): number {
  return Math.floor(Math.random() * (max - min + 1) + min);
}

export function generateUUID(): string {
  return crypto.randomUUID();
}

export function normalizeXml(xml: string): string {
  return xml
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(?<=>)(\r?\n)|(\r?\n)(?=<\/)/g, '')
    .trim()
    .replace(/(?<=>)(\s*)/g, '');
}
