import type { DocumentDetail } from "../../documents/types/list.types";
import { matchOrderInvoiceDetails } from "../../documents/services/matchOrderInvoiceDetails";

interface OrderLine { descriptionItem: string; quantity: number; unitPrice: string;
  centro_costo_1_code?: string | null; centro_costo_2_code?: string | null; }
interface CostCodes { costCenter1?: string; costCenter2?: string; }
const descriptionKey = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleUpperCase("es-PE");

export const resolvePurchaseOrderCostCenters = (lines: OrderLine[], invoiceDetails: DocumentDetail[]): CostCodes[] => {
  const matches = matchOrderInvoiceDetails(lines, invoiceDetails);
  return lines.map((line, index) => {
    const exact = matches[index];
    if (exact) return { costCenter1: line.centro_costo_1_code || exact.centro_costo_1?.centrocodigo,
      costCenter2: line.centro_costo_2_code || exact.centro_costo_2?.centrocodigo };
    const descriptionMatches = invoiceDetails.filter((invoice) => descriptionKey(invoice.description) === descriptionKey(line.descriptionItem));
    const priceMatches = descriptionMatches.filter((invoice) => Number(invoice.unit_value).toFixed(2) === Number(line.unitPrice).toFixed(2));
    const candidates = priceMatches.length ? priceMatches : descriptionMatches;
    const sharedCode = (field: "centro_costo_1" | "centro_costo_2") => {
      const codes = new Set(candidates.map((invoice) => invoice[field]?.centrocodigo?.trim() || ""));
      return codes.size === 1 ? [...codes][0] || undefined : undefined;
    };
    // A bulk assignment is safe to recover only when every candidate shares that code.
    return { costCenter1: line.centro_costo_1_code || sharedCode("centro_costo_1"),
      costCenter2: line.centro_costo_2_code || sharedCode("centro_costo_2") };
  });
};
