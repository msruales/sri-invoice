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

  regla(condicion: boolean, mensaje: string): this {
    if (!condicion) this.errores.push(mensaje);
    return this;
  }

  lanzarSiHayErrores(tipoComprobante: string): void {
    if (this.errores.length > 0) {
      throw new Error(
        `${tipoComprobante} inválida según la ficha técnica del SRI: ${this.errores.join('; ')}`,
      );
    }
  }
}

export const CONSUMIDOR_FINAL_ID = '9999999999999';
