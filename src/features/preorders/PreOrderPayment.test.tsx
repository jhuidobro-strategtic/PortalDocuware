import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PreOrderPaymentModal } from './PreOrderPayment';
import { markPreOrderPayment } from './services';
import type { PreOrder } from './types';
import { hasPermission } from '../../helpers/portal-access';
jest.mock('./services', () => ({ markPreOrderPayment: jest.fn() }));
jest.mock('../../helpers/portal-access', () => ({ hasPermission: jest.fn() }));
const row = { id: 8, status: 'WAITING_INVOICE', tracking_number: 'PRE-2026-8', supplier_name: 'Proveedor de prueba', order_data: { total: '118', details: [] }, payment: {is_paid:false,paid_amount:'0.00'} } as unknown as PreOrder;
beforeEach(() => { jest.clearAllMocks(); (hasPermission as jest.Mock).mockReturnValue(true); Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { randomUUID: () => 'request-test' } }); });
test('registers the remaining total with an optional receipt and an idempotency key', async () => {
  (markPreOrderPayment as jest.Mock).mockResolvedValue({...row,payment:{is_paid:true,paid_amount:'118.00'}});
  const changed=jest.fn(); const close=jest.fn();render(<PreOrderPaymentModal row={row} currencyLabel="PEN" onClose={close} onChanged={changed} />);
  expect(screen.getAllByText('PEN 118.00').length).toBeGreaterThan(0);expect(document.querySelector('input[type=file]')).not.toBeRequired();
  fireEvent.click(screen.getByRole('button',{name:'Registrar abono'}));
  await waitFor(()=>expect(changed).toHaveBeenCalledTimes(1));expect(close).toHaveBeenCalledTimes(1);
  expect(markPreOrderPayment).toHaveBeenCalledWith(8,false,'',expect.objectContaining({amount:'118.00',requestKey:'request-test'}));
});

test('sends a partial amount with its receipt and prevents excess payments', async () => {
  (markPreOrderPayment as jest.Mock).mockResolvedValue(row);
  render(<PreOrderPaymentModal row={row} currencyLabel="PEN" onClose={jest.fn()} onChanged={jest.fn()} />);
  const input = screen.getByLabelText('Importe a abonar *');
  fireEvent.change(input, { target: { value: '119' } });
  expect(screen.getByRole('button', {name:'Registrar abono'})).toBeDisabled();
  fireEvent.change(input, { target: { value: '59.00' } });
  const file = new File(['%PDF-1.4'], 'banco.pdf', {type:'application/pdf'});
  fireEvent.change(screen.getByLabelText('Constancia de pago (PDF, hasta 10 MB)'), {target:{files:[file]}});
  fireEvent.click(screen.getByRole('button', {name:'Registrar abono'}));
  await waitFor(() => expect(markPreOrderPayment).toHaveBeenCalledWith(8,false,'',expect.objectContaining({amount:'59.00',receipt:file})));
});

test('a reader can inspect payments but cannot record one', () => {
  (hasPermission as jest.Mock).mockReturnValue(false);
  render(<PreOrderPaymentModal row={row} currencyLabel="PEN" onClose={jest.fn()} onChanged={jest.fn()} />);
  expect(screen.queryByLabelText('Importe a abonar *')).not.toBeInTheDocument();
  expect(screen.getByRole('button', {name:'Registrar abono'})).toBeDisabled();
});
test('reversal requires a reason and preserves the dialog after an API rejection', async () => {
  (markPreOrderPayment as jest.Mock).mockRejectedValue(new Error('La preorden ya fue convertida'));
  const close=jest.fn();render(<PreOrderPaymentModal row={row} reverse currencyLabel="PEN" onClose={close} onChanged={jest.fn()} />);
  const save=screen.getByRole('button',{name:'Confirmar corrección'});expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Motivo de la corrección *'),{target:{value:'Marcado por error'}});fireEvent.click(save);
  expect(await screen.findByText('La preorden ya fue convertida')).toBeInTheDocument();expect(close).not.toHaveBeenCalled();
});
