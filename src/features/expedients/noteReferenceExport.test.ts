import { noteReferenceExportHeaders, noteReferenceExportValues } from './accountingExport';

test('distingue el correlativo interno de la numeración original en el Excel', () => {
  const values = noteReferenceExportValues({ reference_code: 'NC-2026-0001',
    adjustment_note_data: { series: 'E001', number: '000126' } });
  expect(Object.fromEntries(noteReferenceExportHeaders.map((key, index) => [key, values[index]]))).toEqual({
    'Referencia interna NC/ND': 'NC-2026-0001', 'NC/ND original (Serie - Número)': 'E001 - 000126',
  });
});

test('no crea una referencia de nota para expedientes ordinarios', () => {
  expect(noteReferenceExportValues({})).toEqual(['', '']);
});
