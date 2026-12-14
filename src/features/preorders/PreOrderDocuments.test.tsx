import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PreOrderDocuments from './PreOrderDocuments';
import { hasPermission } from '../../helpers/portal-access';
import type { PreOrder } from './types';

jest.mock('../../helpers/portal-access', () => ({ hasPermission: jest.fn() }));
jest.mock('../purchase-orders/services/useDocumentDeletionPolicy', () => ({ useDocumentDeletionPolicy: () => () => true }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const row = {
  id: 7, creator_id: 10, junior_id: 20, senior_id: 30, status: 'PENDING', source_kind: 'COTIZACION',
  attachment_order: [], files: [
    { id: 1, filename: 'Primero.pdf', url: '', created_at: '' },
    { id: 2, filename: 'Segundo.pdf', url: '', created_at: '' },
  ],
} as unknown as PreOrder;
const request = jest.fn();
beforeEach(() => {
  request.mockReset(); global.fetch = request;
  (hasPermission as jest.Mock).mockImplementation((key: string) => key === 'preorders.reorder_documents');
});

test('guarda la secuencia elegida y la muestra al volver a abrir', async () => {
  request.mockResolvedValue({ ok: true, json: async () => ({ attachment_order: ['2', '1'] }) });
  const changed = jest.fn();
  const { rerender } = render(<PreOrderDocuments row={row} userId={10} onChanged={changed} />);
  fireEvent.click(screen.getByRole('button', { name: 'Ordenar documentos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Bajar Primero.pdf' }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar orden' }));
  await waitFor(() => expect(changed).toHaveBeenCalled());
  expect(request.mock.calls[0][1]).toMatchObject({ method: 'PATCH', body: JSON.stringify({ order: ['2', '1'] }) });
  const saved = changed.mock.calls[0][0];
  expect(saved.files.map((file: { id: number }) => file.id)).toEqual([2, 1]);
  rerender(<PreOrderDocuments row={saved} userId={10} onChanged={changed} />);
  expect(screen.getAllByRole('heading').map(item => item.textContent)).toEqual(['Segundo.pdf', 'Primero.pdf']);
});

test('oculta la opción sin permiso o cuando la preorden está convertida', () => {
  (hasPermission as jest.Mock).mockReturnValue(false);
  const { rerender } = render(<PreOrderDocuments row={row} userId={10} onChanged={jest.fn()} />);
  expect(screen.queryByRole('button', { name: 'Ordenar documentos' })).not.toBeInTheDocument();
  (hasPermission as jest.Mock).mockReturnValue(true);
  rerender(<PreOrderDocuments row={{ ...row, status: 'CONVERTED' }} userId={10} onChanged={jest.fn()} />);
  expect(screen.queryByRole('button', { name: 'Ordenar documentos' })).not.toBeInTheDocument();
});

test('muestra el rechazo del backend sin cambiar la secuencia guardada', async () => {
  request.mockResolvedValue({ ok: false, json: async () => ({ detail: 'Los documentos cambiaron. Reabra la lista.' }) });
  const changed = jest.fn();
  render(<PreOrderDocuments row={row} userId={10} onChanged={changed} />);
  fireEvent.click(screen.getByRole('button', { name: 'Ordenar documentos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Bajar Primero.pdf' }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar orden' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Los documentos cambiaron');
  expect(changed).not.toHaveBeenCalled();
});
