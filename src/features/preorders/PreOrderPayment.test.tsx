import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PreOrderPaymentModal } from './PreOrderPayment';
import { markPreOrderPayment } from './services';
import type { PreOrder } from './types';
jest.mock('./services', () => ({ markPreOrderPayment: jest.fn() }));
const row = { id: 8, tracking_number: 'PRE-2026-8', supplier_name: 'Proveedor de prueba', order_data: { total: '118', details: [] }, payment: {is_paid:false,paid_amount:'0.00'} } as unknown as PreOrder;
beforeEach(() => jest.clearAllMocks());
test('confirms the total without requiring or uploading a file', async () => {
  (markPreOrderPayment as jest.Mock).mockResolvedValue({...row,payment:{is_paid:true,paid_amount:'118.00'}});
  const changed=jest.fn(); const close=jest.fn();render(<PreOrderPaymentModal row={row} currencyLabel="PEN" onClose={close} onChanged={changed} />);
  expect(screen.getByText('PEN 118.00')).toBeInTheDocument();expect(document.querySelector('input[type=file]')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Confirmar pago total'}));
  await waitFor(()=>expect(changed).toHaveBeenCalledTimes(1));expect(close).toHaveBeenCalledTimes(1);
  expect(markPreOrderPayment).toHaveBeenCalledWith(8,false,'');
});
test('reversal requires a reason and preserves the dialog after an API rejection', async () => {
  (markPreOrderPayment as jest.Mock).mockRejectedValue(new Error('La preorden ya fue convertida'));
  const close=jest.fn();render(<PreOrderPaymentModal row={row} reverse currencyLabel="PEN" onClose={close} onChanged={jest.fn()} />);
  const save=screen.getByRole('button',{name:'Confirmar corrección'});expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Motivo de la corrección *'),{target:{value:'Marcado por error'}});fireEvent.click(save);
  expect(await screen.findByText('La preorden ya fue convertida')).toBeInTheDocument();expect(close).not.toHaveBeenCalled();
});
