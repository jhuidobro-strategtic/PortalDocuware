import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import DocumentInvoiceDetails from './DocumentInvoiceDetails';
import type { DocumentDetail } from '../../types/list.types';
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: {language:'es'} }) }));
jest.mock('../../services/vehicleCostCenters', () => ({ fetchVehicleCostCenters: () => Promise.resolve([]) }));
jest.mock('../../components/AccountingAccountSelect', () => ({ __esModule:true, default: ({value,label,onChange,disabled}: any) => <input aria-label={label} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} /> }));
function Form() {
  const [details,setDetails] = useState([{detailid:1,accounting_code:'601',costCenter1:10}, {detailid:2,accounting_code:'602',costCenter1:20}] as DocumentDetail[]);
  return <><DocumentInvoiceDetails loading={false} details={details} centrosCostos={[]} centrosCostos2={[]} onDetailsChange={setDetails} disabled={false} onPlateNotFound={jest.fn()} /><output>{JSON.stringify(details.map(r=>r.costCenter1))}</output></>;
}
test('applies an account to all rows, keeps cost centers and restores individual editing', async () => {
  render(<Form />);
  await act(async () => { await Promise.resolve(); });
  fireEvent.click(screen.getByLabelText('Aplicar cuenta contable a todos los ítems'));
  expect(screen.getByLabelText('Cuenta contable, ítem 2')).toHaveValue('601');
  expect(screen.getByLabelText('Cuenta contable, ítem 2')).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Cuenta contable, ítem 1'), {target:{value:'603'}});
  expect(screen.getByLabelText('Cuenta contable, ítem 2')).toHaveValue('603');
  expect(screen.getByText('[10,20]')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Aplicar cuenta contable a todos los ítems'));
  fireEvent.change(screen.getByLabelText('Cuenta contable, ítem 2'), {target:{value:'604'}});
  expect(screen.getByLabelText('Cuenta contable, ítem 1')).toHaveValue('603');
});
