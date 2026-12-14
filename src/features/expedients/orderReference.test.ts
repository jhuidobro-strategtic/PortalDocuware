import { expedientOrderReference, mergeExpedientClosure } from './orderReference';

test.each(['OC', 'OS'])('conserva tipo, serie y ceros del número de %s para Excel', type => {
  expect(expedientOrderReference({ orderNo: `${type}-2026-00010` })).toEqual({
    type, series: '2026', number: '00010', label: `${type}-2026-00010`,
  });
});

test('no vacía las tres columnas cuando falta el correlativo definitivo', () => {
  expect(expedientOrderReference({ orderNo: 'OC-2026-XXXX', tipoorden: 'C' })).toEqual({
    type: 'OC', series: '2026', number: 'Pendiente de numeración', label: 'OC · 2026 · Pendiente de numeración',
  });
  expect(expedientOrderReference({ orderNo: '', tipoorden: 'S' }).type).toBe('OS');
});

test('admite separadores históricos y conserva referencias no convencionales', () => {
  expect(expedientOrderReference({ orderNo: 'os / 2026 / 0032' })).toMatchObject({ type: 'OS', series: '2026', number: '0032' });
  expect(expedientOrderReference({ orderNo: 'OC-LEGACY', tipoorden: 'C' })).toMatchObject({ type: 'OC', number: 'OC-LEGACY' });
});

test('un expediente sin orden no recibe numeración inventada', () => {
  expect(expedientOrderReference(null)).toEqual({ type: '', series: '', number: '', label: '' });
});

test('cerrar con respuesta parcial conserva la orden en pantalla y al exportar', () => {
  const current: {
    ordencompraid: number | null; ordencompra: { orderNo: string; tipoorden: string } | null;
    facturaid: number; factura: { documentserial: string; documentnumber: string } | null;
    estado: boolean; lock_exp: boolean;
  } = { ordencompraid: 63, ordencompra: { orderNo: 'OC-2026-0019', tipoorden: 'C' },
    facturaid: 100, factura: { documentserial: 'F001', documentnumber: '123' }, estado: true, lock_exp: false };
  const closed = mergeExpedientClosure(current, { estado: false, lock_exp: true, ordencompra: null, ordencompraid: null, factura: null });
  expect(closed.estado).toBe(false);
  expect(closed.lock_exp).toBe(true);
  expect(closed.ordencompraid).toBe(63);
  expect(closed.factura).toEqual(current.factura);
  expect(expedientOrderReference(closed.ordencompra)).toMatchObject({ type: 'OC', series: '2026', number: '0019' });
});
