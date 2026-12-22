import AttachmentOrderList, { arrangeAttachments } from "../../components/common/AttachmentOrderList";
import { hasPermission } from "../../helpers/portal-access";
import OrderDocumentItem from "../purchase-orders/components/OrderDocumentItem";
import { useDocumentDeletionPolicy } from "../purchase-orders/services/useDocumentDeletionPolicy";
import { removePreOrderFile } from "./services";
import type { PreOrder } from "./types";

interface Props {
  row: PreOrder;
  userId: number;
  onChanged: (row: PreOrder) => void;
  onBusyChange?: (busy: boolean) => void;
  busy?: boolean;
}

export default function PreOrderDocuments({ row, userId, onChanged, onBusyChange, busy = false }: Props) {
  const allowsDeletion = useDocumentDeletionPolicy();
  const canReorder = !busy && hasPermission("preorders.reorder_documents") &&
    !["CONVERTED", "CANCELLED"].includes(row.status) && !row.converted_order_id &&
    (hasPermission("preorders.all") || [row.creator_id, row.junior_id, row.senior_id].includes(userId));
  const canDelete = !busy && hasPermission("preorders.remove_attachment") && allowsDeletion("support") &&
    ["DRAFT", "PENDING", "REJECTED"].includes(row.status) && !row.junior_signed_at &&
    !row.approved_at && !row.converted_order_id;
  return <><AttachmentOrderList
    items={row.files} order={row.attachment_order || []}
    itemKey={(file) => String(file.id)} itemName={(file) => file.filename}
    endpoint={`pre-orders/${row.id}/attachment-order/`} canReorder={canReorder} onBusyChange={onBusyChange}
    onSaved={(order) => onChanged({ ...row, attachment_order: order,
      files: arrangeAttachments([...row.files].sort((a, b) => a.id - b.id), order, file => String(file.id)) })}
    render={(file, index) => <OrderDocumentItem name={file.filename} type={row.source_kind}
      url={file.url} createdAt={file.created_at} initiallyOpen={index === 0}
      onDelete={canDelete ? async () => onChanged(await removePreOrderFile(row.id, file.id)) : undefined}
      onDeleteBusyChange={onBusyChange} />}
  />{row.payment?.movements?.filter(payment => payment.receipt_url).map(payment => <OrderDocumentItem key={`payment-${payment.id}`}
    name={`Constancia de pago · ${payment.amount}${payment.reversed_at ? ' · Revertido' : ''}`} type="Constancia bancaria"
    url={payment.receipt_url} createdAt={payment.created_at} initiallyOpen={false} />)}</>;
}
