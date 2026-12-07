/**
 * Catálogos de la ficha técnica offline del SRI usados por la librería.
 * Un único lugar para los códigos, en vez de repetir uniones de texto.
 */

/** Tabla 4: 1 pruebas, 2 producción. */
export type Ambiente = '1' | '2';

/**
 * Tabla 3: 01 factura, 03 liquidación de compra, 04 nota de crédito,
 * 05 nota de débito, 06 guía de remisión, 07 comprobante de retención.
 */
export type CodigoDocumento = '01' | '03' | '04' | '05' | '06' | '07';

/**
 * Tipo de identificación del comprador: 04 RUC, 05 cédula, 06 pasaporte,
 * 07 consumidor final, 08 identificación del exterior.
 */
export type TipoIdentificacion = '04' | '05' | '06' | '07' | '08';

/**
 * Tabla 24, formas de pago: 01 sin utilización del sistema financiero,
 * 15 compensación de deudas, 16 tarjeta de débito, 17 dinero electrónico,
 * 18 tarjeta prepago, 19 tarjeta de crédito, 20 otros con utilización del
 * sistema financiero, 21 endoso de títulos.
 */
export type FormaPago = '01' | '15' | '16' | '17' | '18' | '19' | '20' | '21';
