/** Tipos de las opciones y respuestas de los servicios web del SRI (esquema offline). */

export interface SoapOptions {
  /** Timeout de la descarga del WSDL, en ms. */
  wsdlTimeoutMs?: number;
  /** Reintentos adicionales al descargar el WSDL (aún no se ha enviado nada al SRI). */
  wsdlRetries?: number;
  /** Espera inicial entre reintentos, en ms; se duplica en cada intento. */
  retryDelayMs?: number;
  /**
   * Timeout de la operación SOAP, en ms.
   * Recepción: sin límite por defecto, como antes, para no cortar un envío
   * que el SRI sí recibió. Autorización: 10 s por defecto.
   */
  operationTimeoutMs?: number;
  /** Reintentos adicionales de la consulta de autorización (solo lectura). */
  authorizationRetries?: number;
}


/** Mensaje del SRI (error, advertencia o información). */
export interface MensajeSri {
  identificador: string;
  mensaje: string;
  informacionAdicional?: string;
  tipo?: 'ERROR' | 'ADVERTENCIA' | 'INFORMATIVO' | string;
}

type UnoOVarios<T> = T | T[];

/** Respuesta de RecepcionComprobantesOffline.validarComprobante. */
export interface RespuestaRecepcion {
  RespuestaRecepcionComprobante: {
    estado: 'RECIBIDA' | 'DEVUELTA' | string;
    comprobantes: null | {
      comprobante: UnoOVarios<{
        claveAcceso: string;
        mensajes: null | { mensaje: UnoOVarios<MensajeSri> };
      }>;
    };
  };
}

/** Una autorización dentro de RespuestaAutorizacion. */
export interface Autorizacion {
  estado: 'AUTORIZADO' | 'NO AUTORIZADO' | 'EN PROCESO' | string;
  numeroAutorizacion?: string;
  fechaAutorizacion?: string;
  ambiente?: string;
  /** XML del comprobante autorizado. */
  comprobante?: string;
  mensajes: null | { mensaje: UnoOVarios<MensajeSri> };
}

/** Respuesta de AutorizacionComprobantesOffline.autorizacionComprobante. */
export interface RespuestaAutorizacion {
  RespuestaAutorizacionComprobante: {
    claveAccesoConsultada: string;
    numeroComprobantes: string;
    autorizaciones: null | { autorizacion: UnoOVarios<Autorizacion> };
  };
}
