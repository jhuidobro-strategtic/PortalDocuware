/** @jest-environment node */
import type { DocumentDetail } from "../../documents/types/list.types";
import { resolvePurchaseOrderCostCenters } from "./purchaseOrderCostCenters";

const invoice = (quantity: number, first: string | null, second = "930000000") => ({
  description: "GAS NATURAL LICUADO", quantity, unit_value: "2.57",
  centro_costo_1: first ? { centroid: 1, centrocodigo: first, descripcion: "Vehículo" } : null,
  centro_costo_2: { centroid: 2, centrocodigo: second, descripcion: "Transportes" },
} as DocumentDetail);
const line = (quantity: number) => ({ descriptionItem: "GAS NATURAL LICUADO", quantity, unitPrice: "2.57" });

test("bulk cost centers remain visible when historical invoice quantities were truncated", () => {
  const codes = resolvePurchaseOrderCostCenters([line(6.63), line(1.42)], [invoice(6, "02TN00027"), invoice(1, "02TN00027")]);
  expect(codes).toEqual(Array(2).fill({ costCenter1: "02TN00027", costCenter2: "930000000" }));
});
test("exact rows keep distinct cost centers even when reordered", () => {
  expect(resolvePurchaseOrderCostCenters([line(2), line(1)], [invoice(1, "FIRST"), invoice(2, "SECOND")]))
    .toEqual([{ costCenter1: "SECOND", costCenter2: "930000000" }, { costCenter1: "FIRST", costCenter2: "930000000" }]);
});
test("ambiguous rows never borrow a different vehicle's cost center", () => {
  expect(resolvePurchaseOrderCostCenters([line(1.42)], [invoice(1, "FIRST"), invoice(1, "SECOND")]))
    .toEqual([{ costCenter1: undefined, costCenter2: "930000000" }]);
});
test("a partially empty assignment is not treated as a shared code", () => {
  expect(resolvePurchaseOrderCostCenters([line(1.42)], [invoice(1, "FIRST"), invoice(2, null)])[0].costCenter1).toBeUndefined();
});
test("different descriptions do not share unrelated cost centers", () => {
  expect(resolvePurchaseOrderCostCenters([{ ...line(1), descriptionItem: "Otro servicio" }], [invoice(1, "FIRST")]))
    .toEqual([{ costCenter1: undefined, costCenter2: undefined }]);
});

test("F003-6535 recovers unique centers despite historical truncated quantities and row order", () => {
  const quantities = [211.37, 4.69, 288.72, 302.77, 308.62, 296.02, 301.60];
  const codes = ['03TN00111', '03TN00101', '03TN00101', '03TN00097', '03TN00096', '03TN00102', '03TN00098'];
  const saved = quantities.map((q, index) => invoice(Math.floor(q), codes[index])).reverse();
  expect(resolvePurchaseOrderCostCenters(quantities.map(line), saved).map(item => item.costCenter1)).toEqual(codes);
});

test("stored order centers take priority and work without invoice details", () => {
  expect(resolvePurchaseOrderCostCenters([{ ...line(1), centro_costo_1_code: 'SNAPSHOT1', centro_costo_2_code: 'SNAPSHOT2' }], []))
    .toEqual([{ costCenter1: 'SNAPSHOT1', costCenter2: 'SNAPSHOT2' }]);
});

test("duplicate exact lines with different vehicles remain ambiguous", () => {
  expect(resolvePurchaseOrderCostCenters([line(1)], [invoice(1, 'FIRST'), invoice(1, 'SECOND')])[0].costCenter1).toBeUndefined();
});
