/**
 * Errores de la librería. Todos heredan de ErrorSriInvoice, así un integrador
 * puede distinguir la causa con instanceof sin depender del texto del mensaje.
 */
export class ErrorSriInvoice extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Los datos del comprobante no cumplen la ficha técnica del SRI. */
export class ValidacionSriError extends ErrorSriInvoice {
  constructor(message: string, readonly errores: string[] = [message]) {
    super(message);
  }
}

/** Problema con el certificado .p12: contraseña, vigencia o contenido. */
export class CertificadoError extends ErrorSriInvoice {}
