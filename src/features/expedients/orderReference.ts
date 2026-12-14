interface OrderReference {
  orderNo?: string | null;
  tipoorden?: string | null;
}

export function expedientOrderReference(order?: OrderReference | null) {
  if (!order) return { type: "", series: "", number: "", label: "" };
  const raw = String(order.orderNo || "").trim();
  const match = /^(OC|OS)\s*[-/\u2010-\u2015]\s*(\d{4})\s*[-/\u2010-\u2015]\s*(.+)$/i.exec(raw);
  const type = match?.[1].toUpperCase() || ({ C: "OC", S: "OS" }[String(order.tipoorden).toUpperCase()] || "");
  const series = match?.[2] || "";
  const suffix = match?.[3].trim() || "";
  const pending = !raw || /^X+$/i.test(suffix);
  const number = pending ? "Pendiente de numeración" : suffix || raw;
  const label = pending ? [type, series, "Pendiente de numeración"].filter(Boolean).join(" · ") : raw;
  return { type, series, number, label };
}

// Closing/reopening changes state, not the invoice or purchase-order association.
// Keep those relations until the subsequent authoritative list refresh succeeds.
export function mergeExpedientClosure<T extends {
  ordencompraid?: number | null; ordencompra?: object | null;
  facturaid?: number | null; factura?: object | null;
}>(current: T, patch?: Partial<T> | null): T {
  return { ...current, ...patch,
    ordencompraid: current.ordencompraid ?? patch?.ordencompraid,
    ordencompra: current.ordencompra ?? patch?.ordencompra,
    facturaid: current.facturaid ?? patch?.facturaid,
    factura: current.factura ?? patch?.factura,
  };
}
