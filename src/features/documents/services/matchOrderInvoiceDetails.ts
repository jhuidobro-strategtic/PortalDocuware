import type { DocumentDetail } from "../types/list.types";

export interface InvoiceOrderLine { descriptionItem: string; quantity: string | number; unitPrice: string; }
const descriptionKey = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleUpperCase("es-PE");
const sameItem = (line: InvoiceOrderLine, invoice: DocumentDetail) =>
  descriptionKey(invoice.description) === descriptionKey(line.descriptionItem) &&
  Number(invoice.unit_value).toFixed(2) === Number(line.unitPrice).toFixed(2);

export function matchOrderInvoiceDetails(lines: InvoiceOrderLine[], saved: DocumentDetail[]): (DocumentDetail | undefined)[] {
  const remaining = new Set(saved.map((_, index) => index));
  const matches = lines.map(line => {
    const candidates = [...remaining].filter(index => sameItem(line, saved[index]) &&
      Number(saved[index].quantity) === Number(line.quantity));
    if (candidates.length !== 1) return undefined;
    remaining.delete(candidates[0]);
    return saved[candidates[0]];
  });
  // Old imports stored integer quantities. Recover only a complete, unique,
  // one-to-one correspondence; never infer the vehicle from the row position.
  if (lines.length === saved.length) {
    const unresolved = lines.map((_, index) => index).filter(index => !matches[index]);
    const candidates = unresolved.map(index => [...remaining].filter(candidate => {
      const quantity = Number(saved[candidate].quantity), original = Number(lines[index].quantity);
      return sameItem(lines[index], saved[candidate]) && Number.isInteger(quantity) &&
        Number.isFinite(original) && quantity > 0 && original > quantity && Math.floor(original) === quantity;
    }));
    if (candidates.every(items => items.length === 1) &&
      new Set(candidates.map(items => items[0])).size === unresolved.length) {
      unresolved.forEach((index, position) => { matches[index] = saved[candidates[position][0]]; });
    }
  }
  return matches;
}
