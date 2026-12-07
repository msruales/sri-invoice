/**
 * Serialización a XML de las secciones comunes de los comprobantes. Funciones
 * puras: reciben el modelo y devuelven el objeto que xmlbuilder2 convierte en XML.
 */
import { create } from 'xmlbuilder2';
import { ExpandObject } from 'xmlbuilder2/lib/interfaces';
import { InfoTributaria } from '../info-tributaria/infoTributaria';
import { DetalleBase } from '../detalle/detalleBase';
import { TaxInfo } from '../types';
import { formatCantidad, formatNumber } from '../../utils';

/** Sección infoTributaria, en el orden de la ficha técnica. */
export function infoTributariaXml(info: InfoTributaria, claveAcceso: string): TaxInfo {
  return {
    ambiente: info.ambiente,
    tipoEmision: info.tipoEmision,
    razonSocial: info.razonSocial,
    nombreComercial: info.nombreComercial,
    ruc: info.ruc,
    claveAcceso,
    codDoc: info.codDoc,
    estab: info.codEstablecimiento,
    ptoEmi: info.codPtoEmision,
    secuencial: info.secuencial,
    dirMatriz: info.dirMatriz,
    // Orden de la ficha: regimenMicroempresas, agenteRetencion, contribuyenteRimpe
    regimenMicroempresas: info.regimenMicroempresas,
    agenteRetencion: info.agenteRetencion,
    contribuyenteRimpe: info.contribuyenteRimpe,
  };
}

/**
 * Un detalle con sus impuestos. Los códigos del producto (codigoPrincipal y
 * codigoAuxiliar en la factura, codigoInterno y codigoAdicional en la nota de
 * crédito) los aporta cada tipo de detalle.
 */
export function detalleXml(detalle: DetalleBase) {
  return {
    ...Object.fromEntries(detalle.codigosProducto()),
    descripcion: detalle.descripcion,
    cantidad: formatCantidad(detalle.cantidad),
    precioUnitario: detalle.precioUnitario,
    descuento: detalle.descuento,
    precioTotalSinImpuesto: formatNumber(detalle.precioTotalSinImpuesto),
    impuestos: {
      impuesto: detalle.impuestos.map((impuesto) => ({
        codigo: impuesto.codigo,
        codigoPorcentaje: impuesto.codigoPorcentaje,
        tarifa: impuesto.tarifaXml(),
        baseImponible: impuesto.baseImponible,
        valor: impuesto.valor,
      })),
    },
  };
}

/**
 * Quita los textos vacíos para no emitir elementos vacíos (<x/>): un campo
 * opcional sin valor se omite. Los obligatorios vacíos los rechaza la validación.
 */
function sinVacios(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(sinVacios);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor)
      .filter(([, v]) => !(typeof v === 'string' && v.trim() === ''))
      .map(([k, v]) => [k, sinVacios(v)]));
  }
  return valor;
}

/** Documento XML con su declaración (UTF-8). */
export function documentoXml(contenido: ExpandObject): string {
  const xml = create(sinVacios(contenido) as ExpandObject).end({ prettyPrint: true, headless: true });
  return `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
}
