# Ajustes del cliente 44–47

## 44. Preórdenes

Editar o completar una preorden muestra Cuenta contable con el catálogo contable existente. Cada una de las columnas Cuenta contable, Centro de Costo 1 y Centro de Costo 2 tiene «Aplicar a todos». Activarlo copia el valor de la primera línea; cambiar cualquier fila mientras está activo actualiza todas. Las líneas agregadas heredan los valores masivos. Desactivarlo permite cambios individuales.

El backend valida la existencia de cuentas y centros; conserva los valores al guardar, editar y convertir la preorden a OC/OS. Los datos originales permanecen en `preorder.order_data`; la orden definitiva los guarda en `purchaseorderdetail.accounting_code`, `centro_costo_1_id` y `centro_costo_2_id`. No se reemplaza automáticamente la clasificación de los detalles de la factura.

El catálogo de Centro de costos 1 ya devuelve todos sus registros. La ampliación queda pendiente por indicación del usuario, hasta recibir nuevos códigos y nombres.

## 45. Consulta SUNAT

La columna Código del ítem fue retirada previamente de la generación de orden después de consultar SUNAT y del panel de consulta. No se elimina el dato histórico de la base.

## 46. Solo aprobador

La migración `users.0009_approval_only_role` crea idempotentemente el rol SOLO APROBADOR. Aparece en Usuarios y Roles mediante el listado existente; no cambia el rol de usuarios actuales.

Asignar el rol al usuario y configurar además su nivel de firma Junior o Senior. El rol permite consultar y firmar órdenes/preórdenes asignadas. El Junior puede rechazar una orden y el Senior asignado anularla según las reglas existentes. La visibilidad de órdenes, historial y documentos se restringe desde el backend. No concede creación, edición, eliminación, cierre de expedientes ni administración de usuarios. Sus permisos se pueden revisar en `/users/roles`.

## 47. Excel de expedientes

En la hoja Expedientes, `OC-2026-0001` se exporta como ORDEN `OC`, SERIE `2026`, NUMERO `0001`; OS sigue la misma regla. Se conservan los ceros iniciales como texto. Se retiran las columnas separadas de serie y número de factura de esa posición; el comprobante permanece en Documento (Serie - Numero). Sin una numeración definitiva OC/OS válida, las tres columnas quedan vacías. No se inventan datos ni se usa la serie de una NC/ND como número de orden.

Condición de pago sigue entre Documento (Serie - Numero) y Expediente. El archivo conserva estilos, formatos numéricos y las demás hojas.

## Validación y puesta en producción

Pruebas de API cubren persistencia, edición, conversión, rechazo de cuentas inexistentes, creación idempotente del rol, firma, restricciones de lectura y denegación de creación/eliminación. Verificación real local en navegador: tres campos masivos, nueva línea, guardado de tres líneas, rol visible y descarga del Excel de 31 expedientes con 42 columnas. TypeScript y detección de migraciones sin diferencias.

La base SQLite local está actualizada. Para la base compartida se deben aplicar las migraciones pendientes mediante el procedimiento de despliegue, incluyendo `documents.0017_purchaseorderdetail_accounting_code_and_more` y `users.0009_approval_only_role`. No se aplicaron estas migraciones a producción ni se publicó este ajuste.

### Prueba manual

1. Abrir `/pre-orders`, editar una preorden del propio usuario que aún no tenga firma Senior.
2. Agregar al menos dos detalles. Elegir una cuenta y activar Aplicar a todos; repetir para ambos centros de costos. Cambiar un valor y comprobar que todas las filas se actualizan.
3. Guardar y volver a editar: los valores deben permanecer. Firmar y vincular la factura para validar la conversión.
4. Como Superadmin, abrir Usuarios: asignar Solo aprobador y nivel Junior/Senior a un usuario de prueba. Asignarle una orden y entrar con ese usuario: debe verla y firmarla, sin crear ni editar órdenes ni consultar las ajenas.
5. Exportar Excel desde Expedientes: revisar columnas B/C/D y comprobar que una OC-2026-0001 se divide en OC / 2026 / 0001. Revisar Documento y Condición de pago.
