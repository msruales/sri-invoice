import { CodigoDocumento } from '../catalogos';
import { DetailNoteCredit, NoteCredit } from '../types';
import {
  ComprobanteElectronico,
  IComprobanteElectronico,
  withCodDoc,
} from '../comprobanteElectronico/comprobanteElectronico';
import { DetalleNotaCredito } from '../detalle/detalleNotaCredito';
import { formatNumber, preciseCalculation } from '../../utils';
import { detalleXml, infoTributariaXml } from '../xml/secciones';
import { esFechaValida, ValidadorComprobante } from '../validaciones';

export interface INotaCredito extends IComprobanteElectronico {
    rise?: string;
    /*
    FACTURA 01 LIQUIDACIÓN DE COMPRA DEBIENES Y PRESTACIÓN DE SERVICIOS 03 NOTA DE CRÉDITO 04 NOTA DE DÉBITO 05 GUÍA DE REMISIÓN 06 COMPROBANTE DE RETENCIÓN 07
    */
    codDocModificado?: CodigoDocumento;
    numDocModificado?: string;
    fechaEmisionDocSustento: string;
    motivo: string;
}

export class NotaCredito extends ComprobanteElectronico<DetalleNotaCredito> {
  private contribuyenteEspecial?: number | null;

  protected rise?: string;
  protected codDocModificado: CodigoDocumento;
  protected numDocModificado?: string;
  protected fechaEmisionDocSustento: string;
  protected motivo: string;

  constructor({
    infoTributaria,
    fechaEmision,
    dirEstablecimiento,
    tipoIdentificacionComprador,
    razonSocialComprador,
    identificacionComprador,
    contribuyenteEspecial,
    obligadoContabilidad = false,
    rise,
    codDocModificado = '01',
    numDocModificado,
    fechaEmisionDocSustento,
    moneda = 'DOLAR',
    motivo,
    correoComprador,
    telefonoComprador,
    rucProveedor,
    camposAdicionales,
    codigoNumerico,
  }: INotaCredito) {
    super({
      correoComprador,
      telefonoComprador,
      moneda,
      dirEstablecimiento,
      fechaEmision,
      contribuyenteEspecial,
      // Copia con codDoc propio: no se muta el InfoTributaria del llamador
      infoTributaria: withCodDoc(infoTributaria, '04'),
      identificacionComprador,
      tipoIdentificacionComprador,
      razonSocialComprador,
      obligadoContabilidad,
      rucProveedor,
      camposAdicionales,
      codigoNumerico,
    });
    this.contribuyenteEspecial = contribuyenteEspecial;
    this.correoComprador = correoComprador;
    this.telefonoComprador = telefonoComprador;
    this.codDocModificado = codDocModificado;
    this.rise = rise;
    this.numDocModificado = numDocModificado;
    this.fechaEmisionDocSustento = fechaEmisionDocSustento;
    this.motivo = motivo;
  }

  get totalDescuento(): string {
    const totalDescuento = this.detalles.reduce((acc, detalle) => {
      return preciseCalculation(acc + Number(detalle.descuento));
    }, 0);
    return formatNumber(totalDescuento);
  }

  get valorModificacion(): string {
    const concatImpuestos = this.concatImpuestos();

    const sumaImpuestos = concatImpuestos.reduce(
      (acc, impuesto) => preciseCalculation(acc + Number(impuesto.valor)),
      0,
    );

    const total = preciseCalculation(Number(this.totalSinImpuestos) + sumaImpuestos);
    return formatNumber(total);
  }

  protected contenidoXml(claveAcceso: string): NoteCredit {
    return {
      notaCredito: {
        '@id': 'comprobante',
        '@version': '1.1.0',
        'infoTributaria': infoTributariaXml(this.infoTributaria, claveAcceso),
        'infoNotaCredito': {
          fechaEmision: this.fechaEmision,
          dirEstablecimiento: this.dirEstablecimiento,
          tipoIdentificacionComprador: this.tipoIdentificacionComprador,
          razonSocialComprador: this.razonSocialComprador,
          identificacionComprador: this.identificacionComprador,
          contribuyenteEspecial: this.contribuyenteEspecial,
          obligadoContabilidad: this.obligadoContabilidad,
          rise: this.rise,
          codDocModificado: this.codDocModificado,
          numDocModificado: this.numDocModificado,
          fechaEmisionDocSustento: this.fechaEmisionDocSustento,
          totalSinImpuestos: this.totalSinImpuestos,
          valorModificacion: this.valorModificacion,
          moneda: this.moneda,
          totalConImpuestos: {
            totalImpuesto: this.calcTotalConImpuestos().map((data) => ({
              codigo: data.codigo,
              codigoPorcentaje: data.codigoPorcentaje,
              baseImponible: data.baseImponible,
              valor: data.valor,
            })),
          },
          motivo: this.motivo,
        },
        'detalles': {
          detalle: this.detalles.map((detalle) => detalleXml(detalle) as unknown as DetailNoteCredit),
        },
        'infoAdicional': this.construirInfoAdicional(),
      },
    };
  }

  protected validar(): void {
    this.validarComun(new ValidadorComprobante())
      .regla(
        this.tipoIdentificacionComprador !== '07',
        'la nota de crédito no admite consumidor final (07); identifique al comprador',
      )
      .requerido('motivo', this.motivo)
      .maxLength('motivo', this.motivo, 300)
      .regla(/^\d{3}-\d{3}-\d{9}$/.test(String(this.numDocModificado ?? '')),
        'numDocModificado es obligatorio con el formato 001-001-000000001')
      .regla(esFechaValida(this.fechaEmisionDocSustento), 'fechaEmisionDocSustento debe ser una fecha dd/mm/aaaa válida')
      .maxLength('contribuyenteEspecial', this.contribuyenteEspecial, 13)
      .lanzarSiHayErrores('Nota de crédito');
  }

}
