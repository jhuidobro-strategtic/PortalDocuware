import React, { useRef, useState } from 'react';
import { Alert, Badge, Button, Input, Label, Modal, ModalBody, ModalFooter, ModalHeader, Spinner, Table } from 'reactstrap';
import { hasPermission } from '../../helpers/portal-access';
import { markPreOrderPayment } from './services';
import type { PreOrder, PreOrderPayment } from './types';

const money = (value: string | number) => Number(value).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function PreOrderPaymentStatus({ payment }: { payment?: PreOrderPayment | null }) {
  if (!payment) return <span className="text-muted">—</span>;
  const advance = !payment.is_paid && Number(payment.paid_amount) > 0;
  return <div><Badge color={payment.is_paid ? 'success' : advance ? 'warning' : 'secondary'}>{payment.financial_status || (payment.is_paid ? 'Pagado' : advance ? 'Adelanto' : 'Pendiente')}</Badge>
    {Number(payment.paid_amount) > 0 && <small className="d-block text-muted mt-1">Abonado: {money(payment.paid_amount)}{advance && payment.remaining_amount !== undefined && <> · Pendiente: {money(payment.remaining_amount)}</>}</small>}
    {payment.pending_invoice && <small className="d-block text-muted">Pendiente de factura</small>}
    {Number(payment.credit_applied_amount || 0) > 0 && <small className="d-block text-muted">Saldo a favor aplicado: {money(payment.credit_applied_amount || 0)}</small>}
    {payment.managed_in_expedient && <small className="d-block text-muted">Actualizado desde expediente #{payment.expedient_id}</small>}
  </div>;
}
export const unpaidPreOrderPayment: PreOrderPayment = { is_paid: false, paid_amount: '0.00' };

export function PreOrderPaymentModal({ row, reverse = false, currencyLabel, onClose, onChanged }: {
  row: PreOrder; reverse?: boolean; currencyLabel: string; onClose: () => void; onChanged: (row: PreOrder) => void;
}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notes, setNotes] = useState('');
  const data = row.order_data;
  const total = data.total ? Number(data.total) : data.details.reduce((sum, line) => sum + Number(line.total ?? Number(line.quantity) * Number(line.unitPrice)), 0) + Number(data.tax_amount || 0);
  const remaining = Number(row.payment?.remaining_amount ?? Math.max(0, total - Number(row.payment?.paid_amount || 0)));
  const [amount, setAmount] = useState(remaining.toFixed(2)); const [receipt, setReceipt] = useState<File | null>(null);
  const [paymentId, setPaymentId] = useState(''); const [attachOnly, setAttachOnly] = useState(false);
  const submitting = useRef(false); const requestKey = useRef(crypto.randomUUID());
  const active = (row.payment?.movements || []).filter(p => !p.reversed_at);
  const canPay = hasPermission('preorders.pay');
  const save = async () => {
    if (submitting.current) return;
    if (receipt && (receipt.size > 10 * 1024 * 1024 || !receipt.name.toLowerCase().endsWith('.pdf'))) { setError('Adjunte una constancia PDF de hasta 10 MB.'); return; }
    submitting.current = true; setBusy(true); setError('');
    try {
      onChanged(await markPreOrderPayment(row.id, reverse, notes, {
        ...(reverse ? {} : attachOnly ? { action: 'receipt' as const } : { amount, requestKey: requestKey.current }),
        receipt, paymentId: paymentId ? Number(paymentId) : undefined,
      })); onClose();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'No fue posible registrar el pago.'); }
    finally { submitting.current = false; setBusy(false); }
  };
  const canSave = reverse ? !!notes.trim() : canPay && (attachOnly ? !!receipt && !!paymentId : Number(amount) > 0 && Number(amount) <= remaining);
  return <Modal isOpen size="lg" centered fade={false} toggle={busy ? undefined : onClose} backdrop={busy ? 'static' : true} keyboard={!busy}>
    <ModalHeader toggle={busy ? undefined : onClose}>{reverse ? 'Corregir pago de preorden' : 'Pagos y adelantos de preorden'}</ModalHeader>
    <ModalBody>
      <p className="fw-semibold mb-1">{row.tracking_number || `Preorden #${row.id}`}</p><p>{row.supplier_name}</p>
      {error && <Alert color="danger" fade={false}>{error}</Alert>}
      <div className="row g-3 mb-3"><div className="col-sm-4">Total<strong className="d-block">{currencyLabel} {money(total)}</strong></div><div className="col-sm-4">Abonado<strong className="d-block">{currencyLabel} {money(row.payment?.paid_amount || 0)}</strong></div><div className="col-sm-4">Pendiente<strong className="d-block">{currencyLabel} {money(remaining)}</strong></div></div>
      <PreOrderPaymentStatus payment={row.payment} />
      {row.payment?.managed_in_expedient && <Alert color="info" fade={false} className="mt-3">El resumen muestra el pago actual del expediente #{row.payment.expedient_id}. Los movimientos de abajo corresponden a los adelantos registrados antes de generar la OC/OS. Abono original de la preorden: {currencyLabel} {money(row.payment.preorder_paid_amount || 0)}.</Alert>}
      {!!row.payment?.movements?.length && <Table responsive className="mt-3 align-middle"><thead><tr><th>Fecha / registrado por</th><th>Importe</th><th>Constancia</th><th>Estado</th></tr></thead><tbody>{row.payment.movements.map(p => <tr key={p.id}>
        <td>{new Date(p.created_at).toLocaleString('es-PE')}<small className="d-block text-muted">{p.created_by_name}</small>{p.notes && <small className="d-block">{p.notes}</small>}</td><td>{currencyLabel} {money(p.amount)}</td><td>{p.receipt_url ? <a href={p.receipt_url} target="_blank" rel="noreferrer">Ver constancia PDF</a> : 'Sin constancia'}</td><td>{p.reversed_at ? <span title={p.reversal_reason}>Revertido</span> : 'Vigente'}</td>
      </tr>)}</tbody></Table>}
      {reverse ? <><p>La corrección conserva el historial y las constancias. No representa una devolución de dinero.</p><Label htmlFor="preorder-payment-id">Pago a corregir</Label><Input id="preorder-payment-id" type="select" value={paymentId} disabled={busy} onChange={e => setPaymentId(e.target.value)}><option value="">Todos los pagos vigentes</option>{active.map(p => <option key={p.id} value={p.id}>{currencyLabel} {money(p.amount)} · {new Date(p.created_at).toLocaleString('es-PE')}</option>)}</Input></>
      : canPay && row.status === 'WAITING_INVOICE' && <>
        {!!active.some(p => !p.receipt_url) && <Label className="d-flex gap-2 mt-3"><Input type="checkbox" checked={attachOnly} disabled={busy} onChange={e => { setAttachOnly(e.target.checked); setPaymentId(''); }} />Adjuntar constancia a un pago ya registrado</Label>}
        {attachOnly ? <><Label htmlFor="preorder-payment-id">Pago sin constancia</Label><Input id="preorder-payment-id" type="select" value={paymentId} disabled={busy} onChange={e => setPaymentId(e.target.value)}><option value="">Seleccione un pago</option>{active.filter(p => !p.receipt_url).map(p => <option key={p.id} value={p.id}>{currencyLabel} {money(p.amount)} · {new Date(p.created_at).toLocaleString('es-PE')}</option>)}</Input></>
          : remaining > 0 && <><Label htmlFor="preorder-payment-amount" className="mt-3">Importe a abonar *</Label><Input id="preorder-payment-amount" type="number" min="0.01" max={remaining} step="0.01" value={amount} disabled={busy} onChange={e => setAmount(e.target.value)} /></>}
        {(attachOnly || remaining > 0) && <><Label htmlFor="preorder-payment-receipt" className="mt-3">Constancia de pago (PDF, hasta 10 MB)</Label><Input id="preorder-payment-receipt" type="file" accept="application/pdf,.pdf" disabled={busy} onChange={e => setReceipt(e.target.files?.[0] || null)} /><p className="text-muted mt-2">La constancia bancaria acredita el abono. La factura se vincula por separado para generar la OC/OS y el expediente, conservando los pagos y el saldo pendiente.</p></>}
      </>}
      {(reverse || (canPay && (remaining > 0 || attachOnly))) && <><Label htmlFor="preorder-payment-notes">{reverse ? 'Motivo de la corrección *' : 'Observaciones (opcional)'}</Label><Input id="preorder-payment-notes" type="textarea" maxLength={2000} disabled={busy} value={notes} onChange={e => setNotes(e.target.value)} /></>}
    </ModalBody>
    <ModalFooter><Button color="light" disabled={busy} onClick={onClose}>Cerrar</Button>{row.status === 'WAITING_INVOICE' && <Button color={reverse ? 'danger' : 'primary'} disabled={busy || !canSave} onClick={() => void save()}>
      {busy ? <><Spinner size="sm" className="me-2" />Guardando…</> : reverse ? 'Confirmar corrección' : attachOnly ? 'Guardar constancia' : 'Registrar abono'}
    </Button>}</ModalFooter>
  </Modal>;
}
