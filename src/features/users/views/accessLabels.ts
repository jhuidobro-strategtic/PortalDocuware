export const modules: Record<string, string> = {
  credits: "Saldos a favor de proveedores",
  reference: "Catálogos de consulta", documents: "Documentos e importaciones",
  orders: "Órdenes de compra y servicio", preorders: "Preórdenes", expedients: "Expedientes",
  suppliers: "Proveedores", vehicles: "Vehículos y conductores", schedule: "Programación diaria",
  travel: "Gastos de viaje",
};
export const isProtectedPermission = (key: string) => key === "expedients.close" || key === "expedients.reopen" || key.endsWith(".delete") || key.endsWith(".remove_attachment");
const actions: Record<string, string> = {
  manage_closure: "Administrar permisos de cierre por usuario",
  send_without_order: "Enviar facturas a aprobación sin OC/OS", approve_without_order: "Aprobar envíos sin OC/OS según asignación",
  reserve: "Reservar saldos a favor", reverse: "Liberar o revertir aplicaciones y devoluciones", refund: "Registrar devolución recibida del proveedor",
  configure_order: "Configurar orden y protección de documentos",
  reorder_documents: "Reordenar documentos y restablecer el estándar",
  read: "Consultar", edit: "Editar", delete: "Eliminar", report: "Consultar reportes y exportar",
  import: "Importar comprobantes", import_read: "Consultar lotes", import_retry: "Reintentar importaciones",
  import_review: "Revisar comprobantes importados", create: "Crear", sign: "Firmar según facultad y asignación",
  reject: "Rechazar", cancel: "Anular", link: "Vincular comprobante", status: "Cambiar estado operativo",
  replace_invoice: "Sustituir factura comercial", attach: "Adjuntar archivos",
  remove_attachment: "Eliminar documentos adjuntos", link_note: "Vincular notas de ajuste",
  approve_adjustment: "Aprobar o rechazar NC/ND según firmantes asignados",
  close: "Cerrar", reopen: "Reabrir según la regla de cierre", pay: "Marcar como pagado",
  configure: "Configurar gastos de viaje", schedule: "Programar viajes", request: "Gestionar solicitudes",
  approve: "Cambiar estado de solicitudes", advance: "Gestionar anticipos", voucher: "Gestionar comprobantes",
  all: "Acceder a todos los viajes y solicitudes",
};

export const permissionLabel = (key: string) =>
  key === "preorders.pay" ? "Registrar pagos, adelantos y constancias de preórdenes" :
  key === "expedients.pay" ? "Registrar pagos y adelantos de expedientes" :
  key === "preorders.reverse_payment" ? "Corregir pagos y adelantos de preórdenes" :
  key === "preorders.all" ? "Consultar todas las preórdenes" : actions[key.split(".")[1]] ?? key;

export const roleNames: Record<string, string> = {
  SUPERADMIN: "Superadmin", ADMINISTRADOR: "Administrador",
  "GESTOR DE DOCUMENTOS": "Gestor de documentos", TRANSPORTISTA: "Transportista", "SOLO APROBADOR": "Solo aprobador",
};
export const roleName = (name: string) => roleNames[name.trim().toUpperCase()] ?? name;
export const searchable = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
