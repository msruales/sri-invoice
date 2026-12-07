export function formatNumber(baseImponible: number): string {
  // Redondear a 2 decimales para evitar problemas de precisión
  const rounded = Math.round((baseImponible + Number.EPSILON) * 100) / 100;
  return rounded.toFixed(2).replace(',', '.');
}

// Función auxiliar para cálculos precisos
export function preciseCalculation(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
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
