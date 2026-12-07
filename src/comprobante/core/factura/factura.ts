import { DetalleFactura, Pago } from '../';
import { DetailInvoice, Invoice } from '../types';
import { formatNumber, preciseCalculation } from '../../utils';
import { detalleXml, infoTributariaXml } from '../xml/secciones';
import { ValidadorComprobante } from '../validaciones';
import { ValidacionSriError } from '../../errores';
import {
  ComprobanteElectronico,
  IComprobanteElectronico,
  withCodDoc,
} from '../comprobanteElectronico/comprobanteElectronico';

export interface IFactura extends IComprobanteElectronico {
    direccionComprador: string;
    propina?: number;
    observaciones?: string;
    /** Placa del vehículo, sin espacios (Anexo 25: transporte comercial). */
    placa?: string;
}

export class Factura extends ComprobanteElectronico<DetalleFactura> {
  private contribuyenteEspecial?: number | null;
  private direccionComprador: string;
  private observaciones?: string;
  private placa?: string;

  private _propina = 0.0;
  private pagos: Pago[] = [];

  constructor({
    infoTributaria,
    fechaEmision,
    contribuyenteEspecial,
    razonSocialComprador,
    identificacionComprador,
    direccionComprador,
    correoComprador,
    telefonoComprador,
    observaciones,
    obligadoContabilidad = false,
    tipoIdentificacionComprador,
    propina = 0.0,
    moneda = 'DOLAR',
    dirEstablecimiento,
    placa,
    rucProveedor,
    camposAdicionales,
    codigoNumerico,
  }: IFactura) {
    super({
      moneda,
      correoComprador,
      telefonoComprador,
      dirEstablecimiento,
      fechaEmision,
      contribuyenteEspecial,
      // Copia con codDoc propio: no se muta el InfoTributaria del llamador
      infoTributaria: withCodDoc(infoTributaria, '01'),
      identificacionComprador,
      tipoIdentificacionComprador,
      razonSocialComprador,
      obligadoContabilidad,
      rucProveedor,
      camposAdicionales,
      codigoNumerico,
    });

    this.placa = placa;
    this.contribuyenteEspecial = contribuyenteEspecial;
    this.direccionComprador = direccionComprador;
    this._propina = propina;
    this.observaciones = observaciones;
  }

  protected observacionesInfoAdicional(): string | undefined {
    return this.observaciones;
  }

  get totalDescuento(): string {
    const totalDescuento = this.detalles.reduce((acc, detalle) => {
      return preciseCalculation(acc + Number(detalle.descuento));
    }, 0);
    return formatNumber(totalDescuento);
  }

  /**
   * Error si la suma de los pagos difiere del importe total en más de 0.01
   * (tolerancia de redondeo aceptada por el SRI); undefined si cuadra.
   */
  errorDePago(): string | undefined {
    const totalPago = this.pagos.reduce((acc, pago) => {
      return preciseCalculation(acc + Number(pago.total));
    }, 0);
    const importeTotal = preciseCalculation(Number(this.importeTotal));
    const diferencia = Math.abs(importeTotal - totalPago);
    if (diferencia > 0.01) {
      return `El pago (${totalPago}) no coincide con el importe total (${importeTotal}). Diferencia: ${diferencia.toFixed(4)}`;
    }
    return undefined;
  }

  /** Lanza un error si los pagos no cuadran con el importe total. */
  checkPago(): void {
    const error = this.errorDePago();
    if (error) throw new ValidacionSriError(error);
  }

  addPago(pago: Pago) {
    this.pagos.push(pago);
  }

  get propina(): string {
    return formatNumber(this._propina);
  }

  get importeTotal(): string {
    const concatImpuestos = this.concatImpuestos();

    const sumaImpuestos = concatImpuestos.reduce(
      (acc, impuesto) => preciseCalculation(acc + Number(impuesto.valor)),
      0,
    );

    // Ficha técnica: VALOR TOTAL = Subtotal + ICE + IRBPNR + IVA + Propina
    const total = preciseCalculation(
      Number(this.totalSinImpuestos) + sumaImpuestos + Number(this._propina || 0),
    );
    return formatNumber(total);
  }

  protected contenidoXml(claveAcceso: string): Invoice {
    return {
      factura: {
        '@id': 'comprobante',
        '@version': '1.1.0',
        'infoTributaria': infoTributariaXml(this.infoTributaria, claveAcceso),
        'infoFactura': {
          fechaEmision: this.fechaEmision,
          dirEstablecimiento: this.dirEstablecimiento,
          contribuyenteEspecial: this.contribuyenteEspecial,
          obligadoContabilidad: this.obligadoContabilidad,
          tipoIdentificacionComprador: this.tipoIdentificacionComprador,
          razonSocialComprador: this.razonSocialComprador,
          identificacionComprador: this.identificacionComprador,
          direccionComprador: this.direccionComprador,
          totalSinImpuestos: this.totalSinImpuestos,
          totalDescuento: this.totalDescuento,
          totalConImpuestos: {
            totalImpuesto: this.calcTotalConImpuestos().map((data) => ({
              codigo: data.codigo,
              codigoPorcentaje: data.codigoPorcentaje,
              descuentoAdicional: '0',
              baseImponible: data.baseImponible,
              tarifa: data.tarifaXml(),
              valor: data.valor,
            })),
          },
          propina: this.propina,
          importeTotal: this.importeTotal,
          moneda: this.moneda,
          placa: this.placa,
          pagos: {
            pago: this.pagos.map((pago) => ({
              formaPago: pago.formaPago,
              total: pago.total,
              plazo: pago.plazo,
              unidadTiempo: pago.unidadTiempo,
            })),
          },
        },
        'detalles': {
          detalle: this.detalles.map((detalle) => detalleXml(detalle) as unknown as DetailInvoice),
        },
        'infoAdicional': this.construirInfoAdicional(this.observaciones),
      },
    };
  }

  protected validar(): void {
    const errorDePago = this.errorDePago();
    this.validarComun(new ValidadorComprobante())
      .regla(this.pagos.length > 0, 'debe tener al menos una forma de pago')
      .regla(!errorDePago, errorDePago ?? '')
      .regla(
        this.pagos.every((pago) => Number.isFinite(Number(pago.total))),
        'el total de un pago no es un número válido',
      )
      .regla(
        this.placa === undefined || /^[A-Z0-9]{1,20}$/.test(String(this.placa)),
        'placa: solo letras mayúsculas y números, sin espacios (p. ej. ABC0123)',
      )
      .maxLength('direccionComprador', this.direccionComprador, 300)
      .maxLength('observaciones', this.observaciones, 300)
      .maxLength('contribuyenteEspecial', this.contribuyenteEspecial, 13)
      .regla(
        !Number.isFinite(Number(this.totalSinImpuestos)) ||
          Number(this._propina || 0) <= preciseCalculation(Number(this.totalSinImpuestos) * 0.1),
        'la propina no puede superar el 10% del subtotal',
      )
      .regla(
        this.pagos.every((pago) => (pago.unidadTiempo ?? '').length <= 10),
        'unidadTiempo de pago supera 10 caracteres',
      )
      .lanzarSiHayErrores('Factura');
  }

}
