# Administración del permiso de cerrar expedientes

## Administrador

En **Gestión de usuarios → Usuarios** (`/users`), las cuentas con `expedients.manage_closure` acceden a una pantalla limitada a permisos de cierre. Buscar a la persona, activar o desactivar **Cerrar expedientes** y pulsar **Guardar** en su fila.

El cambio es individual, auditado y no concede reapertura, eliminación, administración de roles ni edición general de usuarios. La cuenta destinataria conserva los permisos de consulta de su rol; debe tener acceso a Expedientes para usar la acción desde esa vista. Recargar la vista del destinatario después de guardar.

## Superadmin

Conserva la administración completa. En **Usuarios → Permisos individuales** aparece **Autorizar solo cierre de expedientes**, separado de la autorización protegida que incluye cierre, reapertura y eliminación.

Las cuentas con acceso completo o con la autorización protegida anterior siguen siendo administradas por Superadmin. No se retiran automáticamente las autorizaciones existentes de Jeanpierre, Yuliza o Jessica.

## Publicación

El backend requiere `users/0008_user_can_close_expedients`. La migración agrega la marca individual y habilita `expedients.manage_closure` en el rol Administrador conservando sus permisos actuales. Antes de activar el backend del entorno destino ejecutar `python manage.py migrate` y comprobar `python manage.py migrate --check`, incluyendo cualquier otra migración pendiente del proyecto.

Las pruebas se realizaron con base aislada y copia local. No se aplicó esta migración a la base compartida durante la implementación.
