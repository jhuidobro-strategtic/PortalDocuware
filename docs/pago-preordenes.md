# Pago total de preórdenes

## Flujo

1. En Generación de órdenes (`/purchase-order-details`) o Pre-Órdenes (`/pre-orders`), localizar una preorden firmada por Senior y pendiente de comprobante.
2. En el menú de acciones, elegir **Marcar preorden como pagada** y confirmar el importe total. No se requiere adjuntar archivo. Se guarda fecha, usuario, importe e historial.
3. La columna **Pagado** y el filtro **Pago de preorden** se encuentran en ambas vistas. Los Excel incluyen la marca, fecha e importe. Al cambiar de vista o volver a una pestaña se consultan los datos actualizados.
4. Al vincular la factura, el pago se traslada al expediente con su fecha y usuario originales. No se registra otro desembolso. La conversión exige que el importe neto y la moneda de la factura coincidan con el pago total de la preorden.
5. Para corregir una marca equivocada antes de vincular el comprobante, usar **Corregir marca de pago**, con motivo obligatorio. Se conserva el historial; esta corrección no representa una devolución de dinero.

## Permisos

- `preorders.pay`: registrar el pago total de una preorden.
- `preorders.reverse_payment`: corregir la marca antes de su conversión.
- Los Superadmin tienen ambos permisos. Para otras cuentas deben asignarse en Roles y permisos o Permisos individuales.
- El permiso no amplía la visibilidad de registros. La cuenta debe ser creadora/firmante de la preorden, o disponer además de `preorders.all`.
- No se puede marcar una preorden sin firma Senior, ni corregirla después de convertirla. Una preorden con pago registrado no puede anularse desde Pre-Órdenes hasta corregir la marca.

## Base de datos y publicación

El cambio requiere la migración del backend:

`python manage.py migrate documents 0016_preorder_payments`

Debe ejecutarse contra la base del entorno de destino antes de activar la versión que consulta los nuevos campos. Verificar con `python manage.py migrate --check` para evitar errores por columnas pendientes. Las pruebas se realizaron en SQLite aislado y en la copia local; la base compartida no se modificó para este ajuste.

## Validación

Pruebas del backend: permisos, asignación, importes, estados, duplicados, corrección con motivo, filtros, compatibilidad con códigos de moneda numéricos y traslado único al expediente. Pruebas del frontend: confirmación sin archivo, errores, corrección, filtros, exportación y tipos TypeScript. Se comprobó el recorrido completo en navegador local con API real, Excel y revisión de escritorio/móvil.
