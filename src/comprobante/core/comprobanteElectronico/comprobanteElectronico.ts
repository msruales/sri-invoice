import { ValidacionSriError } from '../../errores';
import { TipoIdentificacion } from '../catalogos';
import { InfoTributaria } from '../info-tributaria/infoTributaria';
import { Impuesto } from '../impuesto/impuesto';
import { DetalleBase } from '../detalle/detalleBase';
import { formatNumber, generateAccessKey, preciseCalculation } from '../../utils';
import { ExpandObject } from 'xmlbuilder2/lib/interfaces';
import { documentoXml } from '../xml/secciones';
import { CONSUMIDOR_FINAL_ID, esFechaValida, ValidadorComprobante } from '../validaciones';

export interface IComprobanteElectronico {
    infoTributaria: InfoTributaria;
    fechaEmision: string;
    dirEstablecimiento: string;
    /*
  RUC 04
  CÉDULA 05
  PASAPORTE 06
  VENTA A CONSUMIDOR FINAL* 07
  IDENTIFICACIÓN DELEXTERIOR* 08
  */
    tipoIdentificacionComprador: TipoIdentificacion;
    razonSocialComprador: string;
    identificacionComprador: string;
    contribuyenteEspecial?: number | null;
    obligadoContabilidad?: boolean;
    moneda?: string;
    correoComprador?: string;
    telefonoComprador?: string;
    /**
     * RUC del proveedor del sistema de facturación (ficha técnica, Anexo 26).
     * Se emite como campoAdicional nombre="RUC Proveedor".
     */
    rucProveedor?: string;
    /**
     * Código numérico (8 dígitos) de la clave de acceso. Si no se indica se genera
     * al azar. Use generarCodigoNumerico() para que los reintentos repitan la clave.
     */
    codigoNumerico?: string;
    /** Campos adicionales libres (p. ej. "Gran Contribuyente", Anexo 24). */
    camposAdicionales?: CampoAdicional[];
}

export interface CampoAdicional {
    nombre: string;
    valor: string;
}

/** Máximo de campos adicionales en infoAdicional (ficha técnica 9.10). */
export const MAX_CAMPOS_ADICIONALES = 15;

/**
 * Copia superficial del InfoTributaria con otro codDoc, sin mutar el original.
 * Funciona con instancias de la clase y con objetos planos.
 */
export function withCodDoc(
  infoTributaria: InfoTributaria,
  codDoc: InfoTributaria['codDoc'],
): InfoTributaria {
  const copy: InfoTributaria = Object.assign(
    Object.create(Object.getPrototypeOf(infoTributaria)),
    infoTributaria,
  );
  copy.codDoc = codDoc;
  return copy;
}

/**
 * Base de los comprobantes. TDetalle es el tipo de detalle que admite cada
 * comprobante (DetalleFactura, DetalleNotaCredito).
 */
export abstract class ComprobanteElectronico<TDetalle extends DetalleBase = DetalleBase> {
  protected infoTributaria: InfoTributaria;
  protected fechaEmision: string;
  protected dirEstablecimiento?: string;
  protected razonSocialComprador: string;
  protected identificacionComprador: string;
  protected tipoIdentificacionComprador: TipoIdentificacion;
  protected moneda = 'DOLAR';
  protected _obligadoContabilidad = false;

  detalles: TDetalle[] = [];

  protected _accessKey = '';

  protected correoComprador: string | undefined;
  protected telefonoComprador?: string;
  protected rucProveedor?: string;
  protected codigoNumerico?: string;
  protected camposAdicionales: CampoAdicional[] = [];

  constructor({
    infoTributaria,
    fechaEmision,
    razonSocialComprador,
    identificacionComprador,
    tipoIdentificacionComprador,
    dirEstablecimiento,
    moneda = 'DOLAR',
    obligadoContabilidad = false,
    telefonoComprador,
    correoComprador,
    rucProveedor,
    camposAdicionales = [],
    codigoNumerico,
  }: IComprobanteElectronico) {
    this.infoTributaria = infoTributaria;
    this.fechaEmision = fechaEmision;
    this.dirEstablecimiento = dirEstablecimiento;
    this.razonSocialComprador = razonSocialComprador;
    this.identificacionComprador = identificacionComprador;
    this.tipoIdentificacionComprador = tipoIdentificacionComprador;
    this.moneda = moneda;
    this._obligadoContabilidad = obligadoContabilidad;
    this.correoComprador = correoComprador;
    this.telefonoComprador = telefonoComprador;
    this.rucProveedor = rucProveedor;
    this.camposAdicionales = camposAdicionales;
    this.codigoNumerico = codigoNumerico;
  }

  get obligadoContabilidad(): 'SI' | 'NO' {
    return this._obligadoContabilidad ? 'SI' : 'NO';
  }

  get totalSinImpuestos(): string {
    const total = this.detalles.reduce((acc, detalle) => {
      return preciseCalculation(acc + Number(detalle.precioTotalSinImpuesto));
    }, 0);
    return formatNumber(total);
  }

  /** Clave de acceso; se calcula una sola vez por comprobante. */
  get accessKey(): string {
    if (this._accessKey) return this._accessKey;
    this.checkDate();
    const accessKey = generateAccessKey({
      date: this.fechaEmision,
      codDoc: this.infoTributaria.codDoc,
      ruc: this.infoTributaria.ruc,
      environment: this.infoTributaria.ambiente,
      establishment: this.infoTributaria.codEstablecimiento,
      emissionPoint: this.infoTributaria.codPtoEmision,
      sequential: this.infoTributaria.secuencial,
      numericCode: this.codigoNumerico,
    });
    this._accessKey = accessKey;
    return accessKey;
  }

  concatImpuestos(): Impuesto[] {
    // Concatenar todos los impuestos de los detalles, creando una copia para evitar referencias
    return this.detalles.flatMap((detalle) =>
      detalle.impuestos.map((impuesto) => {
        const newImpuesto = new Impuesto();
        newImpuesto.tarifa = Number(impuesto.tarifa);
        newImpuesto.codigo = Number(impuesto.codigo);
        newImpuesto.codigoPorcentaje = Number(impuesto.codigoPorcentaje);
        newImpuesto.baseImponible = Number(impuesto.baseImponible);
        newImpuesto.valor = Number(impuesto.valor);
        return newImpuesto;
      }),
    );
  }

  calcTotalConImpuestos(): Impuesto[] {
    const concatImpuesto = this.concatImpuestos();
    // Agrupar por impuesto (codigo + codigoPorcentaje + tarifa) y sumar sus valores
    return concatImpuesto.reduce((acc: Impuesto[], impuesto) => {
      const impuestoExistente = acc.find(
        (item) =>
          item.codigo === impuesto.codigo &&
          item.codigoPorcentaje === impuesto.codigoPorcentaje &&
          item.tarifa === impuesto.tarifa,
      );

      if (impuestoExistente) {
        // Si el impuesto ya existe, sumar baseImponible y valor al existente
        impuestoExistente.baseImponible = preciseCalculation(
          Number(impuestoExistente.baseImponible) +
          Number(impuesto.baseImponible)
        );
        impuestoExistente.valor = preciseCalculation(
          Number(impuestoExistente.valor) + Number(impuesto.valor)
        );
      } else {
        // Si no existe, agregar una copia del nuevo impuesto
        const newImpuesto = new Impuesto();
        newImpuesto.tarifa = Number(impuesto.tarifa);
        newImpuesto.codigo = Number(impuesto.codigo);
        newImpuesto.codigoPorcentaje = Number(impuesto.codigoPorcentaje);
        newImpuesto.baseImponible = Number(impuesto.baseImponible);
        newImpuesto.valor = Number(impuesto.valor);
        acc.push(newImpuesto);
      }
      return acc;
    }, []);
  }

  addDetalle(detalle: TDetalle): void {
    this.detalles.push(detalle);
  }

  checkDate(): void {
    const fechaEmision = this.fechaEmision;
    const regex = /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[012])\/20[0-9]{2}$/;

    if (!regex.test(fechaEmision) || !esFechaValida(fechaEmision)) {
      throw new ValidacionSriError('Formato de fecha invalido');
    }
  }

  /**
   * Campos de infoAdicional: teléfono, email, observaciones, campos libres y
   * RUC Proveedor (Anexo 26). Devuelve undefined si no hay ninguno.
   */
  protected construirInfoAdicional(observaciones?: string) {
    const campos = [
      this.telefonoComprador && { '@nombre': 'Telefono', '#': this.telefonoComprador },
      this.correoComprador && { '@nombre': 'Email', '#': this.correoComprador },
      observaciones && { '@nombre': 'Observaciones', '#': observaciones },
      ...this.camposAdicionales.map((campo) => ({ '@nombre': campo.nombre, '#': campo.valor })),
      this.rucProveedor && { '@nombre': 'RUC Proveedor', '#': this.rucProveedor },
    ].filter(Boolean) as { '@nombre': string; '#': string }[];
    return campos.length > 0 ? { campoAdicional: campos } : undefined;
  }

  /** Reglas de la ficha técnica comunes a factura y nota de crédito. */
  protected validarComun(v: ValidadorComprobante): ValidadorComprobante {
    const it = this.infoTributaria;
    v.regla(/^\d{13}$/.test(String(it.ruc)), 'ruc debe tener 13 dígitos')
      // La serie y el secuencial forman la clave de acceso: deben tener la longitud exacta
      .regla(/^\d{3}$/.test(String(it.codEstablecimiento)), 'codEstablecimiento debe tener 3 dígitos (p. ej. 001)')
      .regla(/^\d{3}$/.test(String(it.codPtoEmision)), 'codPtoEmision debe tener 3 dígitos (p. ej. 001)')
      .regla(/^\d{9}$/.test(String(it.secuencial)) && Number(it.secuencial) > 0,
        'secuencial debe ser un entero entre 1 y 999999999')
      .regla(Number(it.tipoEmision) === 1, 'tipoEmision debe ser 1 (emisión normal)')
      .regla(/^\d{49}$/.test(this._accessKey), 'la clave de acceso generada no tiene 49 dígitos')
      .requerido('razonSocial', it.razonSocial)
      .requerido('dirMatriz', it.dirMatriz)
      .requerido('razonSocialComprador', this.razonSocialComprador)
      .requerido('identificacionComprador', this.identificacionComprador)
      .maxLength('razonSocial', it.razonSocial, 300)
      .maxLength('nombreComercial', it.nombreComercial, 300)
      .maxLength('dirMatriz', it.dirMatriz, 300)
      .maxLength('agenteRetencion', it.agenteRetencion, 8)
      .maxLength('dirEstablecimiento', this.dirEstablecimiento, 300)
      .maxLength('razonSocialComprador', this.razonSocialComprador, 300)
      .maxLength('identificacionComprador', this.identificacionComprador, 20)
      .maxLength('correoComprador', this.correoComprador, 300)
      .maxLength('telefonoComprador', this.telefonoComprador, 300)
      .regla(this.detalles.length > 0, 'debe tener al menos un detalle')
      .regla(
        this.rucProveedor === undefined || /^\d{13}$/.test(String(this.rucProveedor)),
        'rucProveedor debe tener 13 dígitos',
      );

    const infoAdicional = this.construirInfoAdicional(this.observacionesInfoAdicional());
    const campos = infoAdicional?.campoAdicional ?? [];
    v.regla(
      campos.length <= MAX_CAMPOS_ADICIONALES,
      `infoAdicional admite máximo ${MAX_CAMPOS_ADICIONALES} campos (hay ${campos.length})`,
    );
    this.camposAdicionales.forEach((campo, i) => {
      v.regla(Boolean(campo?.nombre && String(campo.nombre).trim()), `campo adicional ${i + 1}: nombre vacío`)
        .regla(Boolean(campo?.valor !== undefined && String(campo.valor).trim()), `campo adicional ${i + 1}: valor vacío`)
        .maxLength(`campo adicional ${i + 1}: nombre`, campo?.nombre, 300)
        .maxLength(`campo adicional ${i + 1}: valor`, campo?.valor, 300);
    });

    if (this.tipoIdentificacionComprador === '07') {
      v.regla(
        this.identificacionComprador === CONSUMIDOR_FINAL_ID,
        `consumidor final (07) requiere identificacionComprador ${CONSUMIDOR_FINAL_ID}`,
      );
    }

    this.detalles.forEach((detalle, i) => {
      const n = `detalle ${i + 1}`;
      const numeroValido = (valor: unknown) => Number.isFinite(Number(valor)) && Number(valor) >= 0;
      v.regla(numeroValido(detalle.cantidad), `${n}: cantidad no es un número válido`)
        .regla(numeroValido(detalle.precioUnitario), `${n}: precioUnitario no es un número válido`)
        .regla(numeroValido(detalle.descuento), `${n}: descuento no es un número válido`)
        .requerido(`${n}: descripcion`, detalle.descripcion)
        .maxLength(`${n}: descripcion`, detalle.descripcion, 300);
      detalle.codigosProducto().forEach(([campo, valor]) => v.maxLength(`${n}: ${campo}`, valor, 25));
    });
    return v;
  }


  /**
   * XML del comprobante (sin firmar) y su clave de acceso: arma el contenido,
   * valida las reglas del SRI y lo serializa.
   */
  generateComprobanteXml(): { invoiceXml: string; accessKey: string } {
    const accessKey = this.accessKey;
    const contenido = this.contenidoXml(accessKey);
    this.validar();
    return { invoiceXml: documentoXml(contenido), accessKey };
  }

  /** Objeto del comprobante para el XML (raíz, secciones y detalles). */
  protected abstract contenidoXml(claveAcceso: string): ExpandObject;

  /** Valida las reglas de la ficha técnica; lanza un error con todos los problemas. */
  protected abstract validar(): void;

  /** Observaciones para infoAdicional; las subclases que las admiten la sobrescriben. */
  protected observacionesInfoAdicional(): string | undefined {
    return undefined;
  }
}
