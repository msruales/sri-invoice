export function formatNumber(baseImponible: number): string {
  return preciseCalculation(baseImponible).toFixed(2);
}

/**
 * Redondea a 2 decimales, mitad hacia arriba (2.055 -> 2.06, -2.055 -> -2.06).
 * Se pasa por 15 cifras significativas para descartar el ruido binario
 * (13.70 * 0.15 = 2.0549999999999997 debe redondear como 2.055).
 */
export function preciseCalculation(value: number): number {
  const numero = Number(value);
  if (!Number.isFinite(numero)) return numero;
  const signo = numero < 0 ? -1 : 1;
  const limpio = Math.abs(numero).toPrecision(15);
  const centavos = Math.round(Number(`${limpio}e2`));
  return signo * Number(`${centavos}e-2`);
}

/** Cantidad con hasta 6 decimales y sin ruido de coma flotante (3 -> '3', 0.1+0.2 -> '0.3'). */
export function formatCantidad(cantidad: number): string {
  return String(Number(Number(cantidad).toFixed(6)));
}

// Tarifa (fracción, ej. 0.14) a porcentaje (ej. '14') sin ruido de coma flotante
export function formatTarifa(tarifa: number | string): string {
  return String(Number((Number(tarifa) * 100).toFixed(4)));
}

// Hasta 6 decimales (máximo permitido por el SRI), mínimo 2: 0.125 -> '0.125', 10 -> '10.00'
export function formatDecimals(value: number, maxDecimals = 6): string {
  const fixed = Number(value).toFixed(maxDecimals);
  const trimmed = fixed.replace(/0+$/, '');
  const [int, dec = ''] = trimmed.split('.');
  return `${int}.${dec.padEnd(2, '0')}`;
}
