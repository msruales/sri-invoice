# Changelog

## 1.1.0

Alineación con la ficha técnica offline del SRI (v2.34), correcciones de cálculo y de firma, y mejoras de diseño. Todo se validó contra el ambiente de pruebas del SRI.

### Correcciones
- `contribuyenteEspecial` no llegaba al XML.
- `addImpuesto` sin tarifa calculaba el IVA 100 veces menor.
- Un impuesto desconocido sin tarifa se ignoraba en silencio; ahora lanza un error.
- La nota de crédito no emitía `agenteRetencion`, `contribuyenteRimpe` ni `regimenMicroempresas`.
- `Factura` y `NotaCredito` mutaban el `InfoTributaria` recibido.
- `<tarifa>` salía con ruido de coma flotante (`14.000000000000002`) o en fracción (`0.15`).
- Redondeo a centavos: la mitad ahora va hacia arriba y sin ruido binario (13.70 × 15% = 2.06).
- `totalConImpuestos` agrupa por código, código de porcentaje y tarifa.
- `importeTotal` incluye la propina.
- `cantidad` sale sin ruido de coma flotante.
- La firma Uanataca/Lazzate/ANF salía inválida cuando el XML tenía `&`, `<` o `>` (doble escape en C14N).
- La hora de firma salía adelantada fuera de UTC (5 horas en Ecuador).
- La clave de acceso cambiaba en cada lectura de `accessKey`.

### Nuevo
- `precioUnitario` admite hasta 6 decimales.
- ICE (ad valorem o específico con `valor`; la base del IVA incluye el ICE) e IRBPNR.
- Anexos de la ficha técnica:
  - Anexo 26: `rucProveedor`.
  - Anexo 24: `camposAdicionales` (máximo 15).
  - Anexo 25: `placa`.
- Validaciones previas al XML: RUC, longitudes, consumidor final, números válidos y propina ≤ 10% del subtotal.
- `sign()` acepta el `.p12` como URL o como contenido (`Buffer`, `Uint8Array`, `ArrayBuffer`).
- Código numérico determinista para la clave de acceso: `codigoNumerico` y `generarCodigoNumerico`.
- Cliente SOAP reutilizado, con reintentos de la descarga del WSDL y timeouts.
- `DetalleNotaCredito` y los catálogos (`Ambiente`, `CodigoDocumento`, `TipoIdentificacion`, `FormaPago`) se exportan.

### Robustez (revisión independiente)
- Validaciones que protegen la clave de acceso: serie de 3 dígitos, secuencial entero de 1 a 9 dígitos, fechas reales, clave de 49 dígitos, campos obligatorios no vacíos y al menos una forma de pago.
- La nota de crédito exige `numDocModificado` (001-001-000000001) y una `fechaEmisionDocSustento` válida.
- La firma clásica (Security Data / BCE) calcula el digest sobre C14N: un campo vacío ya no deja la firma inválida. Los textos vacíos se omiten del XML.
- `X509IssuerName` se escapa y ya no se modifica el certificado.
- Errores tipados: `ValidacionSriError` (con `errores[]`), `CertificadoError` y `ErrorSriInvoice`.
- Tipos de las respuestas del SRI y API pública completa, sin exigir tipos de `node-forge` ni de `soap`.
- `package.json`: `files`, `engines` y `exports`. Se quitan dependencias sin uso.

### Interno
- La firma pasa a TypeScript en `services/firma/`, con módulos separados para la firma clásica y la moderna.
- `ComprobanteElectronico<TDetalle>` es genérica y abstracta. Las secciones del XML (`core/xml/`) quedan separadas del modelo.
- Tests con Jest, chequeo de tipos (`test/tipos.ts`) y CI en GitHub Actions.
- Se eliminan el código muerto (`signing.ts`, `cancel.ts`) y el JS compilado viejo de `src/`.
