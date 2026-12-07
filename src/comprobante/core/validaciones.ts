import { ValidacionSriError } from '../errores';

/**
 * Validaciones previas al XML según la ficha técnica offline del SRI (formatos 1.1.0).
 * Solo se revisan reglas que el SRI rechaza igualmente, para dar un error claro
 * antes de firmar y enviar.
 */
export class ValidadorComprobante {
  private readonly errores: string[] = [];

  maxLength(campo: string, valor: unknown, max: number): this {
    if (valor !== undefined && valor !== null && String(valor).length > max) {
      this.errores.push(`${campo} supera ${max} caracteres (${String(valor).length})`);
    }
    return this;
  }

  /** Texto obligatorio: no puede faltar ni estar vacío. */
  requerido(campo: string, valor: unknown): this {
    if (valor === undefined || valor === null || String(valor).trim() === '') {
      this.errores.push(`${campo} es obligatorio`);
    }
    return this;
  }

  regla(condicion: boolean, mensaje: string): this {
    if (!condicion) this.errores.push(mensaje);
    return this;
  }

  lanzarSiHayErrores(tipoComprobante: string): void {
    if (this.errores.length > 0) {
      throw new ValidacionSriError(
        `${tipoComprobante} inválida según la ficha técnica del SRI: ${this.errores.join('; ')}`,
        [...this.errores],
      );
    }
  }
}

export const CONSUMIDOR_FINAL_ID = '9999999999999';

/** Fecha dd/mm/aaaa que existe en el calendario (31/02/2025 no). */
export function esFechaValida(fecha: unknown): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(fecha ?? ''));
  if (!m) return false;
  const [dia, mes, anio] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(anio, mes - 1, dia);
  return d.getFullYear() === anio && d.getMonth() === mes - 1 && d.getDate() === dia;
}
