import React, { useRef, useState } from 'react';
import { Alert, Badge, Button, Input, Label, Modal, ModalBody, ModalFooter, ModalHeader, Spinner } from 'reactstrap';
import { markPreOrderPayment } from './services';
import type { PreOrder, PreOrderPayment } from './types';

export function PreOrderPaymentStatus({ payment }: { payment?: PreOrderPayment | null }) {
  if (!payment) return <span className="text-muted">—</span>;
  return <div><Badge color={payment.is_paid ? 'success' : 'secondary'}>{payment.is_paid ? 'Pagado' : 'Pendiente'}</Badge>
    {payment.is_paid && payment.paid_at && <small className="d-block text-muted mt-1">{new Date(payment.paid_at).toLocaleDateString('es-PE')}</small>}
  </div>;
}

export const unpaidPreOrderPayment: PreOrderPayment = { is_paid: false, paid_amount: '0.00' };

export function PreOrderPaymentModal({ row, reverse = false, currencyLabel, onClose, onChanged }: {
  row: PreOrder; reverse?: boolean; currencyLabel: string; onClose: () => void; onChanged: (row: PreOrder) => void;
}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notes, setNotes] = useState('');
  const submitting = useRef(false);
  const data = row.order_data;
  const amount = data.total ? Number(data.total) : data.details.reduce((sum, line) => sum + Number(line.total ?? Number(line.quantity) * Number(line.unitPrice)), 0) + Number(data.tax_amount || 0);
  const save = async () => {
    if (submitting.current) return;
    submitting.current = true; setBusy(true); setError('');
    try { onChanged(await markPreOrderPayment(row.id, reverse, notes)); onClose(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'No fue posible registrar el pago.'); }
    finally { submitting.current = false; setBusy(false); }
  };
  return <Modal isOpen centered fade={false} toggle={busy ? undefined : onClose} backdrop={busy ? 'static' : true} keyboard={!busy}>
    <ModalHeader toggle={busy ? undefined : onClose}>{reverse ? 'Corregir marca de pago' : 'Marcar preorden como pagada'}</ModalHeader>
    <ModalBody>
      <p className="fw-semibold mb-1">{row.tracking_number || `Preorden #${row.id}`}</p><p>{row.supplier_name}</p>
      {error && <Alert color="danger" fade={false}>{error}</Alert>}
      {reverse ? <p>Se retirará la marca de pago de esta preorden. El movimiento quedará en su historial. Esta acción corrige el registro; no representa una devolución de dinero.</p>
        : <><p>Confirma el pago total de <strong>{currencyLabel} {amount.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>.</p>
          <p className="text-muted">No se requiere adjuntar constancia. Al vincular una factura del mismo importe neto y moneda, este pago se trasladará al expediente.</p></>}
      <Label htmlFor="preorder-payment-notes">{reverse ? 'Motivo de la corrección *' : 'Observaciones (opcional)'}</Label>
      <Input id="preorder-payment-notes" type="textarea" maxLength={2000} disabled={busy} value={notes} onChange={event => setNotes(event.target.value)} />
    </ModalBody>
    <ModalFooter><Button color="light" disabled={busy} onClick={onClose}>Cancelar</Button><Button color={reverse ? 'danger' : 'primary'} disabled={busy || (reverse && !notes.trim()) || (!reverse && (!Number.isFinite(amount) || amount <= 0))} onClick={() => void save()}>
      {busy ? <><Spinner size="sm" className="me-2" />Guardando…</> : reverse ? 'Confirmar corrección' : 'Confirmar pago total'}
    </Button></ModalFooter>
  </Modal>;
}
