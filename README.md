# Proyecto de Facturación Electrónica

Este proyecto implementa un sistema de facturación electrónica utilizando TypeScript. Proporciona clases y métodos para generar facturas electrónicas, gestionar pagos y calcular impuestos.

## Características

- Generación de facturas electrónicas en formato XML.
- Gestión de pagos y validación de importes.
- Cálculo de impuestos y descuentos con **precisión decimal**.
- Formateo de números y manejo de datos tributarios.
- **Tolerancia automática** para diferencias menores de redondeo (≤0.01).
- **Sistema de logging** integrado para debugging.
- **Suite de tests automatizados** para garantizar calidad.

## Instalación

```bash
npm install github:msruales/sri-invoice#v1.1.0
```

Requiere Node.js 18 o superior.

## Ejemplo

```ts
import {
  DetalleFactura, Factura, InfoTributaria, Pago,
  sign, documentReception, documentAuthorization, generarCodigoNumerico,
  ValidacionSriError, CertificadoError,
} from 'sri-invoice';

const infoTributaria = new InfoTributaria({
  ambiente: '1',                    // 1 pruebas, 2 producción
  razonSocial: 'MI EMPRESA S.A.',
  nombreComercial: 'MI EMPRESA',
  ruc: '1790012345001',
  codEstablecimiento: '001',
  codPtoEmision: '001',
  secuencial: 125,
  dirMatriz: 'Av. Amazonas N1-23, Quito',
});

const factura = new Factura({
  infoTributaria,
  fechaEmision: '07/12/2026',       // dd/mm/aaaa
  dirEstablecimiento: 'Av. Amazonas N1-23, Quito',
  tipoIdentificacionComprador: '05',
  razonSocialComprador: 'JUAN PÉREZ',
  identificacionComprador: '1710034065',
  direccionComprador: 'Quito',
  correoComprador: 'juan@correo.com',
  // Opcional: clave de acceso estable para reintentos seguros
  codigoNumerico: generarCodigoNumerico(process.env.CLAVE_ACCESO_SECRETO!, ['1790012345001', '01', '001', '001', 125, '07/12/2026', '1']),
});

const detalle = new DetalleFactura({ codigoPrincipal: 'P001', descripcion: 'Producto', cantidad: 2, precioUnitario: 10.5 });
detalle.addImpuesto(2, 4, 15);      // IVA 15 %
factura.addDetalle(detalle);
factura.addPago(new Pago({ formaPago: '01', total: Number(factura.importeTotal) }));

try {
  const { invoiceXml, accessKey } = factura.generateComprobanteXml();
  const firmado = await sign(certificadoP12, 'clave-del-p12', invoiceXml);   // Buffer, Uint8Array, ArrayBuffer o URL
  const recepcion = await documentReception(firmado, 'https://celcer.sri.gob.ec/comprobantes-electronicos-ws/RecepcionComprobantesOffline?wsdl');
  const autorizacion = await documentAuthorization(accessKey, 'https://celcer.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline?wsdl');
} catch (error) {
  if (error instanceof ValidacionSriError) console.log(error.errores);   // datos que no cumplen la ficha técnica
  if (error instanceof CertificadoError) console.log(error.message);    // contraseña, vigencia o contenido del .p12
}
```

Impuestos: `addImpuesto(codigo, codigoPorcentaje, tarifa?, { valor?, baseImponible? })`. Usa `2` para IVA (tabla 17), `3` para ICE (ad valorem con tarifa, o específico con `valor`) y `5` para IRBPNR (0.02 por botella). La base del IVA incluye el ICE.

## Desarrollo y Testing

### Compilar el proyecto
```bash
npm run build
```

### Ejecutar tests
```bash
npm test
```

`npm test` compila, comprueba los tipos (`test/tipos.ts`) y ejecuta Jest:

- **`test/comprobantes.test.js`**: cálculos, XML y validaciones de factura y nota de crédito.
- **`test/firma.test.js`**: firma XAdES con un certificado generado (digest, firma RSA, hora de firma en varias zonas horarias y formatos del `.p12`).

GitHub Actions (`.github/workflows/ci.yml`) ejecuta lo mismo en cada pull request.

### Herramientas de desarrollo incluidas

- **`debug-factura.js`**: Herramienta para debugging de facturas específicas
- **`logger-factura.js`**: Sistema de logging para capturar y analizar errores

### Funcionalidades de precisión

- **Cálculos con precisión decimal**: Evita errores de punto flotante
- **Tolerancia automática**: Acepta diferencias ≤0.01 centavos por redondeo
- **Validación robusta**: Rechaza diferencias significativas (>0.01)
- **Logging detallado**: Captura datos de entrada y cálculos paso a paso

## Versiones

Los consumidores instalan la librería desde GitHub **por tag**, no por rama:

```json
"sri-invoice": "github:msruales/sri-invoice#v1.1.0"
```

Para publicar una versión:

1. Actualizar `version` en `package.json` y agregar la entrada en `CHANGELOG.md`.
2. Mergear a `main` con el CI en verde.
3. Crear y subir el tag desde `main`: `git tag v1.1.0 && git push origin v1.1.0`.
4. En el proyecto que la usa, cambiar la dependencia a `#v1.1.0` y ejecutar `npm install sri-invoice`.

## Actualización del Paquete

### Publicar nuevos cambios

Este paquete incluye scripts automatizados para facilitar la publicación de nuevas versiones:

#### 1. Actualización de versión patch (para correcciones de bugs)
```bash
npm run publish:patch
```

#### 2. Actualización de versión minor (para nuevas funcionalidades)
```bash
npm run publish:minor
```

#### 3. Actualización de versión major (para cambios que rompen compatibilidad)
```bash
npm run publish:major
```

### Proceso manual paso a paso

Si prefieres controlar el proceso manualmente:

1. **Ejecutar tests** para asegurar que todo funciona:
   ```bash
   npm test
   ```

2. **Actualizar la versión** en package.json:
   ```bash
   # Para patch (1.0.8 → 1.0.9)
   npm version patch
   
   # Para minor (1.0.8 → 1.1.0)
   npm version minor
   
   # Para major (1.0.8 → 2.0.0)
   npm version major
   ```

3. **Publicar al registro de npm**:
   ```bash
   npm publish
   ```

### Notas importantes

- Los tests se ejecutan automáticamente antes de cada publicación (`prepublishOnly`)
- El comando `npm version` actualiza automáticamente el package.json y crea un git tag
- Asegúrate de estar autenticado en npm: `npm login`
- Verifica que tengas permisos de publicación en el paquete

### Verificar la publicación

Después de publicar, puedes verificar que la nueva versión esté disponible:

```bash
npm view sri-invoice versions --json
```
