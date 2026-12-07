import { ValidacionSriError } from '../../errores';
import { CODIGO_ICE, CODIGO_IRBPNR, CODIGO_IVA, Impuesto } from '../impuesto/impuesto';

/** Tarifa del IRBPNR: USD 0.02 por botella plástica no retornable. */
export const TARIFA_IRBPNR = 0.02;

export interface OpcionesImpuesto {
  /** Valor ya calculado (ICE con tarifa específica, IRBPNR). */
  valor?: number;
  /** Base imponible distinta de la por defecto (IRBPNR: número de botellas). */
  baseImponible?: number;
}
import { arrayImpuestos } from '../data-impuestos';
import { formatDecimals, formatNumber, preciseCalculation } from '../../utils';

export interface IDetalleBase {
    descripcion: string;
    cantidad: number;
    precioUnitario: number;
    descuento?: number;
}

export class DetalleBase {
  private _descripcion: string;
  private _cantidad: number;
  private _precioUnitario: number;
  private _descuento = 0;
  private _precioTotalSinImpuesto: number | undefined;

  private _impuestos: Impuesto[] = [];

  constructor({
    descripcion,
    cantidad,
    descuento = 0,
    precioUnitario,
  }: IDetalleBase) {
    this._descripcion = descripcion;
    this._cantidad = cantidad;
    this._precioUnitario = precioUnitario;
    this._descuento = descuento;
  }

  get descripcion(): string {
    return this._descripcion;
  }

  get cantidad(): number {
    return this._cantidad;
  }

  get precioUnitario(): string {
    // El SRI admite hasta 6 decimales en el precio unitario
    return formatDecimals(this._precioUnitario);
  }

  get descuento(): string {
    return formatNumber(this._descuento);
  }

  /** Impuestos de la línea (solo lectura; se agregan con addImpuesto). */
  get impuestos(): readonly Impuesto[] {
    return this._impuestos;
  }

  /** Códigos del producto con su nombre de campo, para validar su longitud. */
  codigosProducto(): Array<[string, string | undefined]> {
    return [];
  }

  get precioTotalSinImpuesto(): number {
    // Evita doble redondeo: primero calcula bruto y redondea solo al final
    const subtotal = this._precioUnitario * this._cantidad;
    this._precioTotalSinImpuesto = preciseCalculation(subtotal - this._descuento);
    return this._precioTotalSinImpuesto;
  }

  /**
   * Agrega un impuesto a la línea (ficha técnica, tablas 16 a 18).
   * - IVA (2): tarifa en %; si no se indica, se toma de la tabla 17. Su base es
   *   precioTotalSinImpuesto + ICE de la línea, y se recalcula si luego se agrega ICE.
   * - ICE (3): tarifa ad valorem en %, o el valor ya calculado en opciones.valor
   *   para tarifas específicas (por unidad, litro o gramos de azúcar).
   * - IRBPNR (5): tarifa en USD por unidad (0.02 por defecto); la base es el número
   *   de botellas (por defecto la cantidad de la línea).
   */
  public addImpuesto(
    codigo: number,
    codigoPorcentaje: number,
    tarifa?: number,
    opciones: OpcionesImpuesto = {},
  ) {
    const cod = Number(codigo);
    const codPorcentaje = Number(codigoPorcentaje);
    if (
      this._impuestos.find(
        (impuesto) =>
          Number(impuesto.codigo) === cod && Number(impuesto.codigoPorcentaje) === codPorcentaje,
      )
    ) {
      throw new ValidacionSriError('El impuesto ya está aplicado');
    }

    const nuevo = new Impuesto();
    nuevo.codigo = cod;
    nuevo.codigoPorcentaje = codPorcentaje;

    if (cod === CODIGO_IRBPNR) {
      const tarifaPorUnidad = tarifa ?? TARIFA_IRBPNR;
      const unidades = opciones.baseImponible ?? this._cantidad;
      nuevo.tarifa = tarifaPorUnidad;
      nuevo.baseImponible = unidades;
      nuevo.valor = opciones.valor ?? preciseCalculation(unidades * tarifaPorUnidad);
    } else if (cod === CODIGO_ICE) {
      if (tarifa === undefined && opciones.valor === undefined) {
        throw new ValidacionSriError(`ICE ${codPorcentaje}: indique la tarifa ad valorem o el valor calculado`);
      }
      const base = opciones.baseImponible ?? this.precioTotalSinImpuesto;
      const valor = opciones.valor ?? preciseCalculation(base * Number(tarifa) / 100);
      const tarifaPorcentaje = tarifa ?? (base > 0 ? preciseCalculation((valor / base) * 100) : 0);
      nuevo.tarifa = tarifaPorcentaje / 100;
      nuevo.baseImponible = base;
      nuevo.valor = valor;
    } else {
      const deTabla = arrayImpuestos.find(
        (impuesto) => impuesto.codigo === cod && impuesto.codigoPorcentaje === codPorcentaje,
      );
      const tarifaPorcentaje = tarifa !== undefined ? tarifa : deTabla?.tarifa;
      if (tarifaPorcentaje === undefined) {
        throw new ValidacionSriError(
          `Impuesto desconocido (codigo ${cod}, codigoPorcentaje ${codPorcentaje}): indique la tarifa`,
        );
      }
      nuevo.tarifa = tarifaPorcentaje / 100;
      nuevo.baseImponible = this.precioTotalSinImpuesto;
      nuevo.valor = preciseCalculation(this.precioTotalSinImpuesto * (tarifaPorcentaje / 100));
    }

    this._impuestos = [...this._impuestos, nuevo];
    this.recalcularIva();
  }

  /** Base del IVA = precioTotalSinImpuesto + ICE de la línea (ficha técnica, RIDE punto 8). */
  private recalcularIva(): void {
    const ice = this._impuestos
      .filter((impuesto) => Number(impuesto.codigo) === CODIGO_ICE)
      .reduce((acc, impuesto) => acc + Number(impuesto.valor), 0);
    const base = preciseCalculation(this.precioTotalSinImpuesto + ice);
    this._impuestos
      .filter((impuesto) => Number(impuesto.codigo) === CODIGO_IVA)
      .forEach((iva) => {
        iva.baseImponible = base;
        iva.valor = preciseCalculation(base * Number(iva.tarifa));
      });
  }

  public tieneImpuestoBase(): boolean {
    return Boolean(
      this.impuestos.find(
        (impuesto) =>
          Number(impuesto.codigo) == 2 &&
                    Number(impuesto.codigoPorcentaje) == 0,
      ),
    );
  }
}
