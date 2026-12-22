import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ExpedientAdjustments, { FinancialSummary } from "../components/ExpedientAdjustments";
import DirectExpedientInbox from "../components/DirectExpedientInbox";
import OrderCreditManager from "../../supplier-credits/OrderCreditManager";
import CreditReservationPicker from "../../supplier-credits/CreditReservationPicker";
import moment from "moment";
import JSZip from "jszip";
import { PDFDocument, PDFPage } from "pdf-lib";
import Select from "react-select";
import {
  Button,
  Card,
  CardBody,
  Container,
  Input,
  InputGroup,
  InputGroupText,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Offcanvas, OffcanvasBody, OffcanvasHeader,
  Spinner,
  Table,
} from "reactstrap";
import { useTranslation } from "react-i18next";
import AppPagination from "../../../components/common/Pagination";
import BreadCrumb from "../../../components/common/BreadCrumb";
import FloatingAlerts, {
  FloatingAlertItem,
} from "../../../components/common/FloatingAlerts";
import { useDocumentDeletionPolicy } from "../../purchase-orders/services/useDocumentDeletionPolicy";
import { hasPermission } from "../../../helpers/portal-access";
import AttachmentOrderList, { arrangeAttachments } from "../../../components/common/AttachmentOrderList";
import TableActionsMenu from "../../../components/common/TableActionsMenu";
import { API_BASE_URL, buildApiUrl } from "../../../helpers/api-url";
import { getApiErrorMessage } from "../../../helpers/api-error-message";
import { expedientOrderReference, mergeExpedientClosure } from "../orderReference";
import { getNumberLocale } from "../../../common/locale";
import { fetchExpedientInvoiceDetails } from "../invoiceDetailsExport";
import { styleExcelWorksheet } from "../../../helpers/excel-styles";
import { accountingExportHeaders, accountingExportValues, documentExportCode, noteReferenceExportHeaders, noteReferenceExportValues } from "../accountingExport";
import { downloadBlob } from "../../../helpers/download-blob";
import { matchesDateRange, matchesName } from "../../../helpers/document-list-filters";
import "./Expedients.css";

interface ExpedientDocumentType {
  tipoid: number;
  tipo: string;
}

interface ExpedientCatalogItem {
  id: number;
  tipo_catalogo: string;
  codigo: string;
  descripcion: string;
  estado: boolean;
  fecha_creacion: string;
  fecha_modificacion: string | null;
}

interface ExpedientSupplierReference {
  supplierid: number;
  supplierno?: string;
  suppliername?: string;
}

interface ExpedientInvoice {
  sourceKind?: "BOLETA" | "RH" | "";
  withholdingamount?: string;
  accounting_adjustment?: Partial<import("../../documents/services/accounting").AccountingAdjustment>;
  documentid: number;
  documenttype: ExpedientDocumentType | null;
  documentserial: string;
  documentnumber: string;
  suppliernumber: string;
  suppliername: string;
  documentdate: string;
  amount: string;
  taxamount: string;
  totalamount: string;
  documenturl: string;
  notes: string;
  currency: string;
  driver: string | null;
  status: boolean;
  created_by: number | null;
  created_at: string;
  updated_by: number | null;
  updated_at: string | null;
}

interface ExpedientPurchaseOrderDetail {
  purchaseDetailID: number;
  descriptionItem: string;
  quantity: number;
  unitPrice: string;
  total: string;
  createdBy: number | null;
  createAt: string;
  updatedBy: number | null;
  updatedAt: string | null;
  purchaseOrderID: number;
}

interface ExpedientPurchaseOrder {
  hasSeniorApproval?: boolean;
  isCancelled?: boolean;
  approvalStatus?: string;
  approvals?: unknown[];
  purchaseOrderID: number;
  orderNo: string;
  supplierID: ExpedientSupplierReference | number | null;
  documentAssociatedType: ExpedientDocumentType | null;
  documentAssociatedNo: string;
  paymentCondition: ExpedientCatalogItem | number | null;
  currency: ExpedientCatalogItem | number | null;
  guideNo: string;
  store: ExpedientCatalogItem | number | null;
  purchaseState: ExpedientCatalogItem | number | null;
  createdBy: number | null;
  createAt: string;
  updatedBy: number | null;
  updatedAt: string | null;
  details: ExpedientPurchaseOrderDetail[];
}

interface ExpedientDocument {
  ordering_category?: string;
  expedientedocid: number;
  expedienteid: number;
  tipodocumentoid: number;
  filename: string;
  file_url?: string;
  filepath: string;
  estado: boolean;
  createdby: number | null;
  createat: string;
  updatedby: number | null;
  updatedat: string | null;
}

interface Expedient {
  direct_admission?: { id: number; status: string; reason: string; created_at: string } | null;
  financial_summary?: FinancialSummary;
  adjustments_data?: { id: number; kind: string; reference: string; invoice_reference: string; currency: string; amount: string; net_amount: string; reason: string; status: string; created_at: string }[];
  attachment_order?: string[];
  attachment_standard?: string[];
  paid_at?: string | null;
  paid_by?: number | null;
  closed_by?: number | null;
  closed_at?: string | null;
  reference_code?: string | null;
  adjustment_note_data?: { documentid: number; kind: string; documenttype_id: number; series: string; number: string } | null;
  expedienteid: number;
  facturaid: number | null;
  factura?: ExpedientInvoice | null;
  ordencompraid: number | null;
  ordencompra?: ExpedientPurchaseOrder | null;
  estado: boolean;
  lock_exp?: boolean | null;
  createdby: number | null;
  createat: string;
  updatedby: number | null;
  updatedat: string | null;
  expediente_documentos: ExpedientDocument[];
}

interface SessionUser {
  id: number | null;
  token: string;
}

interface ExpedientDocumentPendingDelete {
  expedientId: number;
  expedientDocument: ExpedientDocument;
}

interface ExpedientUploadTypeOption {
  value: string;
  label: string;
}

const ITEMS_PER_PAGE = 10;
const DEFAULT_UPLOAD_DOCUMENT_TYPE = 3;
const EXPEDIENT_UPLOAD_TYPE_OPTIONS = [
  { id: 1, labelKey: "Invoice" },
  { id: 2, labelKey: "Purchase Order" },
  { id: 3, labelKey: "Supporting Document" },
];

const uploadDocumentTypeSelectStyles = {
  control: (base: Record<string, unknown>, state: { isFocused: boolean }) => ({
    ...base,
    minHeight: "56px",
    borderRadius: "18px",
    borderColor: state.isFocused ? "#8ea4cb" : "#d7dfed",
    boxShadow: state.isFocused
      ? "0 0 0 0.22rem rgba(64, 81, 137, 0.12)"
      : "none",
    backgroundColor: "#ffffff",
    paddingInline: "0.15rem",
  }),
  valueContainer: (base: Record<string, unknown>) => ({
    ...base,
    paddingInline: "0.6rem",
  }),
  placeholder: (base: Record<string, unknown>) => ({
    ...base,
    color: "#98a2b3",
  }),
  indicatorSeparator: () => ({
    display: "none",
  }),
  dropdownIndicator: (base: Record<string, unknown>) => ({
    ...base,
    color: "#667085",
  }),
  menu: (base: Record<string, unknown>) => ({
    ...base,
    zIndex: 9999,
    borderRadius: "16px",
    overflow: "hidden",
    boxShadow: "0 18px 42px rgba(15, 23, 42, 0.16)",
  }),
  menuPortal: (base: Record<string, unknown>) => ({
    ...base,
    zIndex: 9999,
  }),
};

const matchesSearchValue = (value: unknown, term: string): boolean => {
  if (value === null || value === undefined) {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some((item) => matchesSearchValue(item, term));
  }

  if (typeof value === "object") {
    return Object.values(value).some((item) => matchesSearchValue(item, term));
  }

  const normalizedValue = String(value).toLowerCase();
  if (normalizedValue.includes(term)) {
    return true;
  }

  if (typeof value === "string") {
    const parsedDate = moment(value, moment.ISO_8601, true);
    if (parsedDate.isValid()) {
      return parsedDate.format("DD/MM/YYYY HH:mm").toLowerCase().includes(term);
    }
  }

  return false;
};

const getExpedientMediaUrl = (filePath?: string) => {
  const normalizedPath = String(filePath || "").trim().replace(/^\/+/, "");

  if (!normalizedPath) {
    return "";
  }

  const mediaPath = normalizedPath.startsWith("media/")
    ? normalizedPath
    : `media/${normalizedPath}`;

  return new URL(`../${mediaPath}`, API_BASE_URL).toString();
};

const getExpedientDocumentUrl = (
  document: Pick<ExpedientDocument, "file_url" | "filepath">
) => String(document.file_url || "").trim() || getExpedientMediaUrl(document.filepath);

const getExpedientDocumentFetchUrls = (
  document: Pick<ExpedientDocument, "file_url" | "filepath">
) => {
  const primaryUrl = String(document.file_url || "").trim();
  if (primaryUrl) {
    return [primaryUrl];
  }

  const fallbackUrl = getExpedientMediaUrl(document.filepath);

  return [fallbackUrl].filter(
    (candidate, index, candidates) => candidate && candidates.indexOf(candidate) === index
  );
};

const getPaymentStatus = (expedient: Expedient) => expedient.financial_summary?.payment_status || (expedient.paid_at ? "Pagado" : "Pendiente de pago");

const getExpedientStatusMeta = (expedient: Expedient) =>
  getPaymentStatus(expedient) === "Pagado"
    ? {
        label: getPaymentStatus(expedient),
        className:
          "badge rounded-pill bg-success-subtle text-success border border-success-subtle px-3 py-2 d-inline-flex align-items-center gap-1",
        icon: "ri-checkbox-circle-line",
      }
    : {
        label: getPaymentStatus(expedient),
        className:
          "badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-2 d-inline-flex align-items-center gap-1",
        icon: "ri-time-line",
      };

const isExpedientClosed = (
  expedient?: Pick<Expedient, "expedienteid" | "estado" | "lock_exp"> | null,
  locallyClosedExpedientIds?: Set<number>
) =>
  Boolean(
    expedient &&
      (expedient.lock_exp ||
        !expedient.estado ||
        locallyClosedExpedientIds?.has(expedient.expedienteid))
  );

const getInvoiceCode = (invoice?: ExpedientInvoice | null) =>
  [invoice?.documentserial, invoice?.documentnumber].filter(Boolean).join("-");

const getPurchaseOrderSupplierLabel = (
  purchaseOrder?: ExpedientPurchaseOrder | null
) => {
  if (!purchaseOrder || !purchaseOrder.supplierID) {
    return "";
  }

  if (typeof purchaseOrder.supplierID === "number") {
    return String(purchaseOrder.supplierID);
  }

  return (
    [purchaseOrder.supplierID.supplierno, purchaseOrder.supplierID.suppliername]
      .filter(Boolean)
      .join(" - ") || String(purchaseOrder.supplierID.supplierid)
  );
};

const getRegisteredDocumentTypeLabel = (
  file: ExpedientDocument,
  expedient: Expedient,
  t: (key: string) => string
) => {
  if (expedient.adjustment_note_data?.documenttype_id === file.tipodocumentoid) {
    return expedient.adjustment_note_data.kind === "NC" ? "Nota de crédito" : "Nota de débito";
  }
  if (file.tipodocumentoid === 1) {
    return expedient.factura?.documenttype?.tipo || t("Invoice");
  }

  if (file.tipodocumentoid === 2) {
    return t("Purchase Order");
  }

  if (file.tipodocumentoid === 3) {
    return t("Supporting Document");
  }

  return `${t("Type")} #${file.tipodocumentoid}`;
};

const formatAmount = (
  value: string | number | null | undefined,
  locale: string
) =>
  Number(value || 0).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const revokeObjectUrl = (value: string) => {
  if (value.startsWith("blob:")) {
    URL.revokeObjectURL(value);
  }
};

const triggerPdfDownload = (blobUrl: string, fileName: string) => {
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const sanitizeFileNamePart = (value: unknown, fallback = "-") => {
  const normalizedValue = String(value ?? "")
    .trim()
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ");

  return normalizedValue || fallback;
};

const buildBulkExpedientPdfFileName = (expedient: Expedient) => {
  const invoice = expedient.factura;
  const invoiceDate = moment(invoice?.documentdate, ["YYYY-MM-DD", "YYYY/MM/DD"], true);
  const formattedInvoiceDate = invoiceDate.isValid()
    ? invoiceDate.format("DD-MM-YYYY")
    : sanitizeFileNamePart(invoice?.documentdate, `Expediente-${expedient.expedienteid}`);

  const fileNameParts = [
    formattedInvoiceDate,
    sanitizeFileNamePart(invoice?.suppliernumber),
    sanitizeFileNamePart(invoice?.documentserial),
    sanitizeFileNamePart(invoice?.documentnumber),
    sanitizeFileNamePart(invoice?.suppliername),
  ].filter(Boolean);

  if (fileNameParts.length < 5) {
    return `expediente-${expedient.expedienteid}-documentos.pdf`;
  }

  return `${fileNameParts.join("-")}.pdf`;
};

const buildMultiExpedientsZipFileName = () =>
  `expedientes-seleccionados-${moment().format("DD-MM-YYYY-HHmmss")}.zip`;

const hasExpedientDownloadablePdfs = (expedient: Expedient) =>
  expedient.expediente_documentos.some((file) =>
    /\.pdf$/i.test(file.filename || file.file_url || file.filepath || "")
  );

const buildMergedExpedientPdfBlob = async (
  expedient: Expedient,
  t: (key: string) => string
) => {
  const pdfFiles = expedient.expediente_documentos.filter((file) =>
    /\.pdf$/i.test(file.filename || file.file_url || file.filepath || "")
  );

  if (!pdfFiles.length) {
    throw new Error(t("No PDF files are available to merge."));
  }

  const mergedPdf = await PDFDocument.create();

  for (const file of pdfFiles) {
    const fetchCandidates = getExpedientDocumentFetchUrls(file);
    let sourcePdf: PDFDocument | null = null;

    for (const candidateUrl of fetchCandidates) {
      try {
        const response = await fetch(candidateUrl, { method: "GET" });

        if (!response.ok) {
          continue;
        }

        const sourceBytes = await response.arrayBuffer();
        sourcePdf = await PDFDocument.load(sourceBytes);
        break;
      } catch {
        // Try the next available URL for this document.
      }
    }

    if (!sourcePdf) {
      throw new Error(
        t("Unable to generate the combined PDF.") +
          ` (${file.filename || file.file_url || file.filepath})`
      );
    }

    const copiedPages = await mergedPdf.copyPages(
      sourcePdf,
      sourcePdf.getPageIndices()
    );

    copiedPages.forEach((page: PDFPage) => mergedPdf.addPage(page));
  }

  if (mergedPdf.getPageCount() === 0) {
    throw new Error(t("No PDF files are available to merge."));
  }

  const mergedBytes = await mergedPdf.save();

  return new Blob([new Uint8Array(mergedBytes)], {
    type: "application/pdf",
  });
};

const buildUniqueZipEntryName = (
  usedNames: Set<string>,
  proposedName: string,
  fallbackId: number
) => {
  const trimmedName = proposedName.trim() || `expediente-${fallbackId}.pdf`;
  const dotIndex = trimmedName.lastIndexOf(".");
  const baseName =
    dotIndex > 0 ? trimmedName.slice(0, dotIndex) : trimmedName;
  const extension = dotIndex > 0 ? trimmedName.slice(dotIndex) : ".pdf";
  let nextName = trimmedName;
  let duplicateIndex = 2;

  while (usedNames.has(nextName.toLowerCase())) {
    nextName = `${baseName} (${duplicateIndex})${extension}`;
    duplicateIndex += 1;
  }

  usedNames.add(nextName.toLowerCase());
  return nextName;
};

const getCurrentSessionUser = (): SessionUser => {
  try {
    const authUser = sessionStorage.getItem("authUser");
    if (!authUser) {
      return { id: null, token: "" };
    }

    const parsedUser = JSON.parse(authUser);
    const sessionData = parsedUser?.data || {};
    const parsedId = Number(
      sessionData?.userID ?? sessionData?.id ?? sessionData?.profileID ?? ""
    );

    return {
      id: Number.isFinite(parsedId) ? parsedId : null,
      token: parsedUser?.token ?? "",
    };
  } catch {
    return { id: null, token: "" };
  }
};

const fetchExpedientsData = async (
  t: (key: string) => string
): Promise<Expedient[]> => {
  const response = await fetch(buildApiUrl("expedientes/"));
  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success || !Array.isArray(payload?.data)) {
    throw new Error(payload?.message || t("Error loading expedients"));
  }

  return payload.data as Expedient[];
};

const formatFileSize = (size: number, t: (key: string) => string) => {
  if (!Number.isFinite(size) || size <= 0) {
    return t("Unknown size");
  }

  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  }

  return `${Math.max(size / 1024, 0.1).toFixed(1)} KB`;
};

const Expedients = () => {
  const allowsDeletion = useDocumentDeletionPolicy();
  const { t, i18n } = useTranslation();
  const [expedients, setExpedients] = useState<Expedient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [entryFilter, setEntryFilter] = useState("");
  const [paymentStateFilter, setPaymentStateFilter] = useState("");
  const [dateFrom, setDateFrom] = useState(""); const [dateTo, setDateTo] = useState("");
  const [exporting, setExporting] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedExpedientIds, setSelectedExpedientIds] = useState<Set<number>>(
    new Set()
  );
  const [selectedExpedient, setSelectedExpedient] = useState<Expedient | null>(null);
  const [selectedPreviewDocument, setSelectedPreviewDocument] =
    useState<ExpedientDocument | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [bulkDownloading, setBulkDownloading] = useState(false);
  const [bulkSelectedDownloading, setBulkSelectedDownloading] = useState(false);
  const [bulkDownloadError, setBulkDownloadError] = useState<string | null>(
    null
  );
  const [floatingAlerts, setFloatingAlerts] = useState<FloatingAlertItem[]>([]);
  const [isUploadPanelOpen, setIsUploadPanelOpen] = useState(false);
  const [uploadDocumentType, setUploadDocumentType] = useState(
    String(DEFAULT_UPLOAD_DOCUMENT_TYPE)
  );
  const [selectedUploadFile, setSelectedUploadFile] = useState<File | null>(null);
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [expedientToClose, setExpedientToClose] = useState<Expedient | null>(null);
  const [expedientAction, setExpedientAction] = useState<"close" | "reopen">("close");
  const [closingExpedient, setClosingExpedient] = useState(false);
  const [documentPendingDelete, setDocumentPendingDelete] =
    useState<ExpedientDocumentPendingDelete | null>(null);
  const [documentDeleteError, setDocumentDeleteError] = useState("");
  const [deletingDocumentId, setDeletingDocumentId] = useState<number | null>(
    null
  );
  const [locallyClosedExpedientIds, setLocallyClosedExpedientIds] = useState<
    Set<number>
  >(new Set());
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const numberLocale = getNumberLocale(i18n.language);
  const sessionUser = getCurrentSessionUser();
  const [paymentTarget, setPaymentTarget] = useState<Expedient | null>(null);
  const [paymentPreview, setPaymentPreview] = useState<FinancialSummary | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const paymentRequestKey = useRef('');
  const [loadingPaymentPreview, setLoadingPaymentPreview] = useState(false);
  const paymentPreviewId = paymentTarget?.expedienteid;
  useEffect(() => {
    setPaymentPreview(null);
    setPaymentAmount(''); paymentRequestKey.current = crypto.randomUUID();
    if (!paymentPreviewId) { setLoadingPaymentPreview(false); return; }
    const controller = new AbortController(); setLoadingPaymentPreview(true); setPaymentError("");
    void fetch(buildApiUrl(`expedientes/${paymentPreviewId}/payment/`), { signal: controller.signal }).then(async response => {
      const result = await response.json();
      if (!response.ok || !result.financial_summary) throw new Error(result.detail || "No fue posible consultar el desembolso actual.");
      if (!controller.signal.aborted) setPaymentPreview(result.financial_summary);
    }).catch(failure => { if (!controller.signal.aborted) setPaymentError(failure.message); }).finally(() => { if (!controller.signal.aborted) setLoadingPaymentPreview(false); });
    return () => controller.abort();
  }, [paymentPreviewId]);
  const [adjustmentTarget, setAdjustmentTarget] = useState<Expedient | null>(null);
  const [adjustmentBusy, setAdjustmentBusy] = useState(false);
  const [paymentPassword, setPaymentPassword] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const uploadTypeOptions = useMemo<ExpedientUploadTypeOption[]>(
    () =>
      EXPEDIENT_UPLOAD_TYPE_OPTIONS.map((option) => ({
        value: String(option.id),
        label: t(option.labelKey),
      })),
    [t]
  );
  const selectedUploadTypeOption =
    uploadTypeOptions.find((option) => option.value === uploadDocumentType) ||
    null;
  const isSelectedExpedientClosed = isExpedientClosed(
    selectedExpedient,
    locallyClosedExpedientIds
  );

  const handleRemoveFloatingAlert = (id: FloatingAlertItem["id"]) => {
    setFloatingAlerts((currentAlerts) =>
      currentAlerts.filter((alert) => alert.id !== id)
    );
  };

  const syncExpedientsCollection = useCallback((nextExpedients: Expedient[]) => {
    setExpedients(nextExpedients);
    setSelectedExpedientIds((currentSelectedIds) => {
      const availableIds = new Set(
        nextExpedients.map((expedient) => expedient.expedienteid)
      );
      const nextSelectedIds = new Set<number>();

      currentSelectedIds.forEach((id) => {
        if (availableIds.has(id)) {
          nextSelectedIds.add(id);
        }
      });

      return nextSelectedIds;
    });
    setSelectedExpedient((currentSelected) =>
      currentSelected
        ? nextExpedients.find(
            (expedient) =>
              expedient.expedienteid === currentSelected.expedienteid
          ) || null
        : null
    );
  }, []);

  const pushFloatingAlert = (
    type: FloatingAlertItem["type"],
    message: string
  ) => {
    setFloatingAlerts((currentAlerts) => [
      ...currentAlerts,
      {
        id: `${Date.now()}-${Math.random()}`,
        type,
        message,
        autoDismissMs: 4200,
      },
    ]);
  };

  const dismissPayment = () => {
    setPaymentTarget(null);
    setPaymentPassword("");
    setPaymentError("");
  };

  const refreshCreditBalances = async () => {
    try {
      const rows = await fetchExpedientsData(t); syncExpedientsCollection(rows);
      setAdjustmentTarget(current => current ? rows.find(row => row.expedienteid === current.expedienteid) || null : null);
    } catch { pushFloatingAlert("warning", "El movimiento se guardó. Recargue la lista para actualizar los saldos."); }
  };

  const confirmPayment = async () => {
    if (!paymentTarget || !sessionUser.id || !paymentPassword || confirmingPayment || !paymentPreview || loadingPaymentPreview) return;
    setConfirmingPayment(true);
    setPaymentError("");
    try {
      const response = await fetch(buildApiUrl(`expedientes/${paymentTarget.expedienteid}/payment/`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: sessionUser.id, password: paymentPassword, expected_cash_amount: paymentPreview.cash_due || paymentPreview.balance,
          amount: paymentAmount || paymentPreview.cash_due || paymentPreview.balance, request_key: paymentRequestKey.current }),
      });
      const result = await response.json();
      if (!response.ok || !result.financial_summary) {
        throw new Error(result.detail || "No se pudo confirmar el pago.");
      }
      const payment = { paid_at: result.paid_at, paid_by: result.paid_by, financial_summary: result.financial_summary };
      setExpedients((rows) => rows.map((row) =>
        row.expedienteid === paymentTarget.expedienteid ? { ...row, ...payment } : row
      ));
      setSelectedExpedient((row) =>
        row?.expedienteid === paymentTarget.expedienteid ? { ...row, ...payment } : row
      );
      dismissPayment();
      pushFloatingAlert("success", "Pago confirmado.");
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : "No se pudo confirmar el pago.");
      setPaymentPassword("");
    } finally {
      setConfirmingPayment(false);
    }
  };

  const resetUploadState = useCallback(() => {
    setUploadDocumentType(String(DEFAULT_UPLOAD_DOCUMENT_TYPE));
    setSelectedUploadFile(null);
    setUploadingDocument(false);
    setIsUploadPanelOpen(false);

    if (uploadInputRef.current) {
      uploadInputRef.current.value = "";
    }
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setPreviewError(null);
    setPreviewLoading(false);
    setBulkDownloadError(null);
    setBulkDownloading(false);
    setDocumentPendingDelete(null);
    setDeletingDocumentId(null);
    resetUploadState();
    setPreviewBlobUrl((currentUrl) => {
      if (currentUrl) {
        revokeObjectUrl(currentUrl);
      }
      return "";
    });
    setSelectedPreviewDocument(null);
    setSelectedExpedient(null);
  }, [resetUploadState]);

  useEffect(() => {
    document.title = `${t("Expedient List")} | Docuware`;
  }, [t]);

  useEffect(() => {
    const fetchExpedients = async () => {
      try {
        setLoading(true);
        setError(null);
        setExpedients(await fetchExpedientsData(t));
      } catch (fetchError) {
        const message =
          fetchError instanceof Error
            ? fetchError.message
            : t("Error loading expedients");
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    fetchExpedients();
  }, [t]);

  const filteredExpedients = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return expedients.filter((expedient) => {
      if (paymentStateFilter && getPaymentStatus(expedient) !== paymentStateFilter) return false;
      if ((entryFilter === "WITH_ORDER" && !expedient.ordencompraid) || (entryFilter === "WITHOUT_ORDER" && expedient.ordencompraid)) return false;
      if (!matchesDateRange(expedient.factura?.documentdate, dateFrom, dateTo) ||
          !matchesName([expedient.factura?.suppliername, getPurchaseOrderSupplierLabel(expedient.ordencompra)], nameFilter)) return false;
      if (!term) return true;
      const statusLabel = getPaymentStatus(expedient);

      return (
        matchesSearchValue(expedient, term) ||
        statusLabel.toLowerCase().includes(term)
      );
    });
  }, [expedients, searchTerm, nameFilter, dateFrom, dateTo, entryFilter, paymentStateFilter]);

  const exportExcel = async () => {
    setExporting(true);
    try {
      const { Workbook } = await import("exceljs");
      const workbook = new Workbook(); const sheet = workbook.addWorksheet("Expedientes");
      sheet.addRow(["Fecha De Orden", "ORDEN", "SERIE", "NUMERO", "MONEDA", "Monto", "Ruc", "Razón Social", "Fecha Documento", "Tipo Documento", "Documento (Serie - Numero)", "CONDICIÓN DE PAGO",
        "Expediente", "Código de documento", "Subtotal", "IGV", "Estado", "Fecha de registro", "Documentos", ...accountingExportHeaders,
        "ND aprobadas", "NC aprobadas", "Total ajustado", "Neto ajustado", "Pagos registrados", "Saldo pendiente / a favor", "Ajustes pendientes",
        "Saldo aplicado de otros documentos", "Saldo transferido", "Dinero devuelto por proveedor", "Reservado para este pago", "Desembolso pendiente", "Origen del expediente", "Motivo sin OC/OS", ...noteReferenceExportHeaders]);
      filteredExpedients.forEach((item) => {
        const invoice = item.factura;
        const paymentCondition = item.ordencompra?.paymentCondition;
        const paymentLabel = paymentCondition && typeof paymentCondition === "object" ? (paymentCondition.descripcion || "").trim().toUpperCase() : "";
        const orderReference = expedientOrderReference(item.ordencompra);
        const series = invoice?.documentserial || item.adjustment_note_data?.series || "";
        const number = invoice?.documentnumber || item.adjustment_note_data?.number || "";
        const documentType = invoice?.documenttype?.tipo ||
          ({ CREDIT: "Nota de crédito", NC: "Nota de crédito", DEBIT: "Nota de débito", ND: "Nota de débito" } as Record<string, string>)[item.adjustment_note_data?.kind || ""] || invoice?.sourceKind || "";
        sheet.addRow([item.ordencompra?.createAt ? moment(item.ordencompra.createAt).format("DD/MM/YYYY") : "",
          orderReference.type, orderReference.series, orderReference.number, invoice?.currency || "", invoice ? Number(invoice.totalamount) : null,
          invoice?.suppliernumber || "", invoice?.suppliername || getPurchaseOrderSupplierLabel(item.ordencompra),
          invoice?.documentdate ? moment(invoice.documentdate).format("DD/MM/YYYY") : "", documentType, [series, number].filter(Boolean).join(" - "), paymentLabel,
          item.expedienteid, documentExportCode(invoice, item.adjustment_note_data?.kind), invoice ? Number(invoice.amount) : null, invoice ? Number(invoice.taxamount) : null, getPaymentStatus(item),
          moment(item.createat).format("DD/MM/YYYY HH:mm"), item.expediente_documentos?.length || 0, ...accountingExportValues(invoice),
          ...["approved_debits", "approved_credits", "adjusted_total", "adjusted_net", "settled_amount", "balance", "pending_adjustments", "credit_received", "credit_transferred", "credit_refunded", "reserved_for_payment", "cash_due"].map(key => item.financial_summary ? Number(item.financial_summary[key as keyof FinancialSummary] || 0) : null), item.ordencompraid ? "Con OC/OS" : "Sin OC/OS", item.direct_admission?.reason || "", ...noteReferenceExportValues(item)]);
      });
      sheet.getRow(1).font = { bold: true }; sheet.views = [{ state: "frozen", ySplit: 1 }];
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } }; sheet.columns.forEach((column) => { column.width = 23; });
      [2, 3, 4, 7, 14].forEach((column) => { sheet.getColumn(column).numFmt = "@"; });
      [6, 15, 16, 23, 24, 25, 26, 27].forEach((column) => { sheet.getColumn(column).numFmt = '#,##0.00'; });
      [20, 21].forEach((column) => { sheet.getColumn(column).numFmt = '0.00%'; });
      [8, 11].forEach((column) => { sheet.getColumn(column).width = 38; });
      const invoiceDetails = await fetchExpedientInvoiceDetails(filteredExpedients.flatMap((item) => item.factura ? [item.factura] : []));
      const detailsSheet = workbook.addWorksheet("Detalle de documentos");
      detailsSheet.addRow(["Expediente", "Código de documento", "Serie", "Número", "Fecha de documento", "Proveedor", "RUC", "OC/OS / Nota", "Código del ítem (proveedor)", "Cuenta contable", "Código centro de costo 1", "Código centro de costo 2", "Descripción", "Unidad", "Cantidad", "Valor unitario", "IGV", "Valor de venta", "Total con IGV", "Moneda", ...accountingExportHeaders.map((header) => `${header} del comprobante`), "Origen del expediente", "Motivo sin OC/OS", ...noteReferenceExportHeaders]);
      filteredExpedients.forEach((item) => {
        const invoice = item.factura;
        if (!invoice) return;
        (invoiceDetails.get(invoice.documentid) || []).forEach((detail) => {
          detailsSheet.addRow([item.expedienteid, documentExportCode(invoice), invoice.documentserial, invoice.documentnumber, moment(invoice.documentdate).format("DD/MM/YYYY"),
            invoice.suppliername, invoice.suppliernumber, item.ordencompra?.orderNo || item.reference_code || "", detail.item_code || "", detail.accounting_code || "", detail.centro_costo_1?.centrocodigo || "", detail.centro_costo_2?.centrocodigo || "", detail.description || "",
            detail.unit_measure_description || "", Number(detail.quantity), Number(detail.unit_value), Number(detail.tax_value),
            Number(detail.total_value), Number(detail.total_value) + Number(detail.tax_value), invoice.currency || "", ...accountingExportValues(invoice), item.ordencompraid ? "Con OC/OS" : "Sin OC/OS", item.direct_admission?.reason || "", ...noteReferenceExportValues(item)]);
        });
      });
      detailsSheet.getRow(1).font = { bold: true }; detailsSheet.views = [{ state: "frozen", ySplit: 1 }];
      detailsSheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: detailsSheet.columnCount } }; detailsSheet.columns.forEach((column) => { column.width = 24; });
      [2, 3, 4, 7, 9, 10, 11, 12].forEach((column) => { detailsSheet.getColumn(column).numFmt = "@"; });
      detailsSheet.getColumn(13).width = 65;
      detailsSheet.getColumn(15).numFmt = "0.######"; [16, 17, 18, 19, 24, 25, 26, 27, 28].forEach((column) => { detailsSheet.getColumn(column).numFmt = "#,##0.00"; });
      [21, 22].forEach((column) => { detailsSheet.getColumn(column).numFmt = "0.00%"; });
      styleExcelWorksheet(sheet, { widths: [19, 23, 14, 18, 15, 20, 19, 45, 20, 29, 32, 24, 15, 20, 20, 20, 25, 25, 16, 20, 20, 36, 22, 22, 22, 25, 22, 30], statusColumn: 17 });
      styleExcelWorksheet(detailsSheet, { widths: [15, 20, 14, 18, 20, 45, 19, 23, 24, 24, 24, 24, 64, 18, 18, 22, 20, 22, 22, 15, 24, 24, 36, 24, 24, 24, 27, 24, 32] });
      detailsSheet.getCell("U1").note = "Los descuentos y el neto son importes del comprobante completo, repetidos por ítem. No sume estas columnas por línea; use la hoja Expedientes.";
      [29, 30, 31, 32, 33, 34, 36, 37, 38, 39, 40].forEach(column => { sheet.getColumn(column).numFmt = "#,##0.00"; });
      const adjustmentsSheet = workbook.addWorksheet("Ajustes NC ND");
      adjustmentsSheet.addRow(["Expediente", "OC/OS original", "Documento afectado", "Tipo", "Documento", "Moneda", "Importe", "Neto", "Estado del ajuste", "Motivo", "Fecha de registro"]);
      filteredExpedients.forEach(item => (item.adjustments_data || []).forEach(adjustment => {
        adjustmentsSheet.addRow([item.expedienteid, item.ordencompra?.orderNo || "", adjustment.invoice_reference, adjustment.kind, adjustment.reference,
          adjustment.currency, Number(adjustment.amount), Number(adjustment.net_amount), ({ PENDING: "Pendiente", JR_SIGNED: "Firmado Junior · pendiente Senior", APPROVED: "Aprobado", REJECTED: "Rechazado" } as Record<string, string>)[adjustment.status] || adjustment.status, adjustment.reason, moment(adjustment.created_at).format("DD/MM/YYYY HH:mm")]);
      }));
      [7, 8].forEach(column => { adjustmentsSheet.getColumn(column).numFmt = "#,##0.00"; });
      styleExcelWorksheet(adjustmentsSheet, { widths: [16, 26, 28, 14, 26, 16, 22, 22, 32, 55, 26], statusColumn: 9 });
      await downloadBlob(new Blob([await workbook.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Expedientes_${moment().format("YYYYMMDD")}.xlsx`);
    } catch (failure) { setFloatingAlerts((previous) => [...previous.filter((alert) => alert.id !== "exp-export-error"), { id: "exp-export-error", type: "danger", message: failure instanceof Error ? failure.message : "No fue posible exportar los expedientes." }]); }
    finally { setExporting(false); }
  };

  const totalPages = Math.max(
    1,
    Math.ceil(filteredExpedients.length / ITEMS_PER_PAGE)
  );

  const paginatedExpedients = filteredExpedients.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );
  const selectablePaginatedExpedients = useMemo(
    () =>
      paginatedExpedients.filter((expedient) =>
        hasExpedientDownloadablePdfs(expedient)
      ),
    [paginatedExpedients]
  );
  const selectedExpedients = useMemo(
    () =>
      expedients.filter((expedient) =>
        selectedExpedientIds.has(expedient.expedienteid)
      ),
    [expedients, selectedExpedientIds]
  );
  const hasSelectedExpedients = selectedExpedients.length > 0;
  const areAllCurrentPageExpedientsSelected =
    selectablePaginatedExpedients.length > 0 &&
    selectablePaginatedExpedients.every((expedient) =>
      selectedExpedientIds.has(expedient.expedienteid)
    );

  const handleToggleExpedientSelection = (expedientId: number) => {
    setSelectedExpedientIds((currentSelectedIds) => {
      const nextSelectedIds = new Set(currentSelectedIds);

      if (nextSelectedIds.has(expedientId)) {
        nextSelectedIds.delete(expedientId);
      } else {
        nextSelectedIds.add(expedientId);
      }

      return nextSelectedIds;
    });
  };

  const handleToggleCurrentPageSelection = () => {
    if (!selectablePaginatedExpedients.length) {
      return;
    }

    setSelectedExpedientIds((currentSelectedIds) => {
      const nextSelectedIds = new Set(currentSelectedIds);

      if (areAllCurrentPageExpedientsSelected) {
        selectablePaginatedExpedients.forEach((expedient) => {
          nextSelectedIds.delete(expedient.expedienteid);
        });
      } else {
        selectablePaginatedExpedients.forEach((expedient) => {
          nextSelectedIds.add(expedient.expedienteid);
        });
      }

      return nextSelectedIds;
    });
  };

  const handleClearSelectedExpedients = () => {
    setSelectedExpedientIds(new Set());
  };

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  useEffect(() => {
    if (!selectedExpedient) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleCloseDrawer();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [handleCloseDrawer, selectedExpedient]);

  useEffect(() => {
    setPreviewError(null);
    setSelectedPreviewDocument(null);
    setBulkDownloadError(null);
    resetUploadState();
  }, [resetUploadState, selectedExpedient?.expedienteid]);

  useEffect(() => {
    if (isSelectedExpedientClosed && isUploadPanelOpen) {
      resetUploadState();
    }
  }, [isSelectedExpedientClosed, isUploadPanelOpen, resetUploadState]);

  const handleUploadFileChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const nextFile = event.target.files?.[0] ?? null;

    if (!nextFile) {
      setSelectedUploadFile(null);
      return;
    }

    const isPdf =
      nextFile.type === "application/pdf" ||
      /\.pdf$/i.test(nextFile.name || "");

    if (!isPdf) {
      setSelectedUploadFile(null);
      if (uploadInputRef.current) {
        uploadInputRef.current.value = "";
      }
      pushFloatingAlert("warning", t("Only PDF files are allowed."));
      return;
    }

    setSelectedUploadFile(nextFile);
  };

  const handleUploadDocument = async () => {
    if (!selectedExpedient || uploadingDocument) {
      return;
    }

    if (isExpedientClosed(selectedExpedient, locallyClosedExpedientIds)) {
      resetUploadState();
      return;
    }

    const documentTypeId = Number(uploadDocumentType);

    if (!documentTypeId || !selectedUploadFile) {
      pushFloatingAlert(
        "warning",
        t("Please select a document type and a PDF file.")
      );
      return;
    }

    if (!sessionUser.id) {
      pushFloatingAlert(
        "danger",
        t("Unable to identify the signed-in user to complete Created by.")
      );
      return;
    }

    setUploadingDocument(true);

    try {
      const payload = new FormData();
      payload.append("tipodocumentoid", String(documentTypeId));
      payload.append("file", selectedUploadFile);
      payload.append("createdby", String(sessionUser.id));

      const response = await fetch(
        buildApiUrl(`expedientes/${selectedExpedient.expedienteid}/documentos/`),
        {
          method: "POST",
          headers: sessionUser.token
            ? {
                Authorization: `Bearer ${sessionUser.token}`,
              }
            : undefined,
          body: payload,
        }
      );
      const responseData = await response.json().catch(() => null);

      if (!response.ok || responseData?.success === false) {
        throw new Error(
          responseData?.message || t("Unable to upload the document to this expedient.")
        );
      }

      try {
        const updatedExpedients = await fetchExpedientsData(t);
        syncExpedientsCollection(updatedExpedients);
      } catch {
        // The upload already succeeded. Keep the current state if the refresh fails.
      }

      setSelectedPreviewDocument(null);
      resetUploadState();
      pushFloatingAlert("success", t("Document uploaded successfully."));
    } catch (uploadError) {
      const message =
        uploadError instanceof Error
          ? uploadError.message
          : t("Unable to upload the document to this expedient.");
      pushFloatingAlert("danger", message);
    } finally {
      setUploadingDocument(false);
    }
  };

  const handleOpenCloseExpedientModal = (expedient: Expedient, action: "close" | "reopen" = "close") => {
    const closed = isExpedientClosed(expedient, locallyClosedExpedientIds);
    if (action === "close" ? closed : !closed || expedient.closed_by !== sessionUser.id) return;
    setExpedientAction(action);
    setExpedientToClose(expedient);
  };

  const handleOpenDeleteDocumentModal = (
    expedientId: number,
    expedientDocument: ExpedientDocument
  ) => {
    if (deletingDocumentId !== null) {
      return;
    }

    setDocumentDeleteError("");
    setDocumentPendingDelete({
      expedientId,
      expedientDocument,
    });
  };

  const handleCloseDeleteDocumentModal = () => {
    if (deletingDocumentId !== null) {
      return;
    }

    setDocumentPendingDelete(null);
    setDocumentDeleteError("");
  };

  const removeDeletedDocumentFromState = useCallback(
    (expedientId: number, expedientDocumentId: number) => {
      setExpedients((currentExpedients) =>
        currentExpedients.map((expedient) =>
          expedient.expedienteid === expedientId
            ? {
                ...expedient,
                expediente_documentos: expedient.expediente_documentos.filter(
                  (documentItem) =>
                    documentItem.expedientedocid !== expedientDocumentId
                ),
              }
            : expedient
        )
      );

      setSelectedExpedient((currentSelected) =>
        currentSelected?.expedienteid === expedientId
          ? {
              ...currentSelected,
              expediente_documentos:
                currentSelected.expediente_documentos.filter(
                  (documentItem) =>
                    documentItem.expedientedocid !== expedientDocumentId
                ),
            }
          : currentSelected
      );
    },
    []
  );

  const handleCloseCloseExpedientModal = () => {
    if (closingExpedient) {
      return;
    }

    setExpedientToClose(null);
  };

  const handleConfirmCloseExpedient = async () => {
    if (!expedientToClose || closingExpedient) {
      return;
    }

    if (!sessionUser.id) {
      pushFloatingAlert(
        "danger",
        t("Unable to identify the signed-in user to close this expedient.")
      );
      return;
    }

    setClosingExpedient(true);

    try {
      const response = await fetch(buildApiUrl("locked_expediente/"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sessionUser.token
            ? { Authorization: `Bearer ${sessionUser.token}` }
            : {}),
        },
        body: JSON.stringify({
          expedienteid: expedientToClose.expedienteid,
          updatedby: sessionUser.id,
          userID: sessionUser.id,
          action: expedientAction,
        }),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok || payload?.success === false) {
        throw new Error(payload?.message || t("Unable to close this expedient."));
      }

      setLocallyClosedExpedientIds((currentIds) => {
        const nextIds = new Set(currentIds);
        if (expedientAction === "close") nextIds.add(expedientToClose.expedienteid);
        else nextIds.delete(expedientToClose.expedienteid);
        return nextIds;
      });
      syncExpedientsCollection(
        expedients.map((expedient) =>
          expedient.expedienteid === expedientToClose.expedienteid
            ? mergeExpedientClosure(expedient, payload.data)
            : expedient
        )
      );
      resetUploadState();

      try {
        const updatedExpedients = await fetchExpedientsData(t);
        syncExpedientsCollection(updatedExpedients);
      } catch {
        // Keep the optimistic lock if the refresh cannot be completed right away.
      }

      setExpedientToClose(null);
      pushFloatingAlert(
        "success",
        payload?.message || (expedientAction === "reopen" ? "Expediente reabierto correctamente." : t("Expedient closed successfully."))
      );
    } catch (closeError) {
      const message =
        closeError instanceof Error
          ? closeError.message
          : t("Unable to close this expedient.");
      pushFloatingAlert("danger", message);
    } finally {
      setClosingExpedient(false);
    }
  };

  const handleConfirmDeleteDocument = async () => {
    if (!documentPendingDelete || deletingDocumentId !== null) {
      return;
    }

    const { expedientId, expedientDocument } = documentPendingDelete;

    setDocumentDeleteError("");
    setDeletingDocumentId(expedientDocument.expedientedocid);

    try {
      const response = await fetch(
        buildApiUrl(
          `expedientes/documentos/${expedientDocument.expedientedocid}`
        ),
        {
          method: "DELETE",
          headers: sessionUser.token
            ? {
                Authorization: `Bearer ${sessionUser.token}`,
              }
            : undefined,
        }
      );
      const payload = await response.json().catch(() => null);

      if (!response.ok || payload?.success === false) {
        throw new Error(
          getApiErrorMessage(payload, t("Unable to delete the selected expedient document."))
        );
      }

      if (
        selectedPreviewDocument?.expedientedocid ===
        expedientDocument.expedientedocid
      ) {
        setSelectedPreviewDocument(null);
        setPreviewLoading(false);
        setPreviewError(null);
        setPreviewBlobUrl((currentUrl) => {
          if (currentUrl) {
            revokeObjectUrl(currentUrl);
          }

          return "";
        });
      }

      removeDeletedDocumentFromState(
        expedientId,
        expedientDocument.expedientedocid
      );
      setDocumentPendingDelete(null);
      pushFloatingAlert(
        "success",
        payload?.message || t("The registered document was deleted successfully.")
      );
    } catch (deleteError) {
      const message =
        deleteError instanceof Error
          ? deleteError.message
          : t("Unable to delete the selected expedient document.");
      setDocumentDeleteError(message);
    } finally {
      setDeletingDocumentId(null);
    }
  };

  const handleBulkDownload = async () => {
    if (!selectedExpedient?.expediente_documentos?.length || bulkDownloading) {
      return;
    }

    setBulkDownloading(true);
    setBulkDownloadError(null);

    try {
      const mergedBlob = await buildMergedExpedientPdfBlob(selectedExpedient, t);
      const mergedBlobUrl = URL.createObjectURL(mergedBlob);
      const fileName = buildBulkExpedientPdfFileName(selectedExpedient);

      triggerPdfDownload(mergedBlobUrl, fileName);

      window.setTimeout(() => {
        revokeObjectUrl(mergedBlobUrl);
      }, 1500);
    } catch (downloadError) {
      const message =
        downloadError instanceof Error
          ? downloadError.message
          : t("Unable to generate the combined PDF.");
      setBulkDownloadError(message);
    } finally {
      setBulkDownloading(false);
    }
  };

  const handleBulkDownloadSelectedExpedients = async () => {
    if (bulkSelectedDownloading) {
      return;
    }

    if (!selectedExpedients.length) {
      pushFloatingAlert("info", t("Select at least one expedient to download."));
      return;
    }

    const downloadableExpedients = selectedExpedients.filter((expedient) =>
      hasExpedientDownloadablePdfs(expedient)
    );

    if (!downloadableExpedients.length) {
      pushFloatingAlert("danger", t("No selected expedients contain PDF files."));
      return;
    }

    setBulkSelectedDownloading(true);

    try {
      const zip = new JSZip();
      const usedEntryNames = new Set<string>();

      for (const expedient of downloadableExpedients) {
        const expedientBlob = await buildMergedExpedientPdfBlob(expedient, t);
        const expedientBytes = await expedientBlob.arrayBuffer();
        const zipEntryName = buildUniqueZipEntryName(
          usedEntryNames,
          buildBulkExpedientPdfFileName(expedient),
          expedient.expedienteid
        );

        zip.file(zipEntryName, expedientBytes);
      }

      if (Object.keys(zip.files).length === 0) {
        throw new Error(t("No selected expedients contain PDF files."));
      }

      const zipBlob = await zip.generateAsync({
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: {
          level: 6,
        },
      });
      const zipBlobUrl = URL.createObjectURL(zipBlob);

      triggerPdfDownload(zipBlobUrl, buildMultiExpedientsZipFileName());

      window.setTimeout(() => {
        revokeObjectUrl(zipBlobUrl);
      }, 1500);

      pushFloatingAlert(
        "success",
        t("The selected expedients were downloaded successfully.")
      );
    } catch (downloadError) {
      const message =
        downloadError instanceof Error
          ? downloadError.message
          : t("Unable to download the selected expedients.");
      pushFloatingAlert("danger", message);
    } finally {
      setBulkSelectedDownloading(false);
    }
  };

  useEffect(() => {
    if (!selectedPreviewDocument) {
      setPreviewLoading(false);
      setPreviewError(null);
      setPreviewBlobUrl((currentUrl) => {
        if (currentUrl) {
          revokeObjectUrl(currentUrl);
        }
        return "";
      });
      return;
    }

    const previewUrl = getExpedientDocumentUrl(selectedPreviewDocument);

    if (!previewUrl) {
      setPreviewError(t("Unable to load the selected PDF preview."));
      setPreviewLoading(false);
      return;
    }

    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewBlobUrl((currentUrl) => {
      if (currentUrl && currentUrl !== previewUrl) {
        revokeObjectUrl(currentUrl);
      }
      return previewUrl;
    });
    setPreviewLoading(false);
  }, [selectedPreviewDocument, t]);

  return (
    <div className="page-content">
      <Container fluid>
        <FloatingAlerts
          alerts={floatingAlerts}
          onRemove={handleRemoveFloatingAlert}
        />
        <BreadCrumb title="Expedient List" pageTitle="Expedients" />
        {(hasPermission("expedients.send_without_order") || hasPermission("expedients.approve_without_order")) && <DirectExpedientInbox onChanged={() => void refreshCreditBalances()} />}

        <Card className="border-0 shadow-sm">
          <CardBody>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4 expedients-toolbar">
              <div>
                <h5 className="mb-1">{t("Expedient List")}</h5>
                <p className="text-muted mb-0">
                  {t("Latest registered expedients.")}
                </p>
              </div>

              <div className="d-flex flex-wrap align-items-center justify-content-end gap-2 expedients-toolbar-actions">
                {hasSelectedExpedients ? (
                  <Button
                    color="light"
                    onClick={handleClearSelectedExpedients}
                    disabled={bulkSelectedDownloading}
                  >
                    {t("Clear selection")}
                  </Button>
                ) : null}

                <Button
                  color="primary"
                  className="d-inline-flex align-items-center gap-2"
                  onClick={handleBulkDownloadSelectedExpedients}
                  disabled={!hasSelectedExpedients || bulkSelectedDownloading}
                >
                  {bulkSelectedDownloading ? (
                    <>
                      <span className="spinner-border spinner-border-sm" role="status" />
                      <span>{t("Downloading selected...")}</span>
                    </>
                  ) : (
                    <>
                      <i className="ri-download-2-line" />
                      <span>
                        {t("Download selected")}
                        {hasSelectedExpedients
                          ? ` (${selectedExpedients.length})`
                          : ""}
                      </span>
                    </>
                  )}
                </Button>

                <Button color="success" disabled={loading || exporting || !filteredExpedients.length} onClick={exportExcel}>
                  {exporting ? <Spinner size="sm" className="me-2" /> : <i className="ri-file-excel-2-line me-2" />}Exportar Excel
                </Button>
                <InputGroup className="expedients-toolbar-search">
                  <InputGroupText>
                    <i className="ri-search-line" />
                  </InputGroupText>
                  <Input
                    placeholder={t("Search expedients...")}
                    value={searchTerm}
                    onChange={(event) => {
                      setSearchTerm(event.target.value);
                      setCurrentPage(1);
                    }}
                  />
                </InputGroup>
              </div>
            </div>

            <div className="d-flex flex-wrap align-items-end gap-3 mb-3">
              <div><Label htmlFor="exp-name">Nombre del proveedor</Label><Input id="exp-name" placeholder="Buscar por nombre..." value={nameFilter} onChange={(event) => { setNameFilter(event.target.value); setCurrentPage(1); }} /></div>
              <div><Label htmlFor="exp-entry-type">Origen</Label><Input id="exp-entry-type" type="select" value={entryFilter} onChange={event => { setEntryFilter(event.target.value); setCurrentPage(1); }}><option value="">Todos</option><option value="WITH_ORDER">Con OC/OS</option><option value="WITHOUT_ORDER">Sin OC/OS</option></Input></div>
              <div><Label htmlFor="exp-payment-state">Estado de pago</Label><Input id="exp-payment-state" type="select" value={paymentStateFilter} onChange={event => { setPaymentStateFilter(event.target.value); setCurrentPage(1); }}><option value="">Todos</option>{['Pendiente de pago', 'Adelanto', 'Pagado', 'Saldo a favor'].map(state => <option key={state} value={state}>{state}</option>)}</Input></div>
              <div><Label htmlFor="exp-date-from">Fecha de factura desde</Label><Input id="exp-date-from" type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => { setDateFrom(event.target.value); setCurrentPage(1); }} /></div>
              <div><Label htmlFor="exp-date-to">Fecha de factura hasta</Label><Input id="exp-date-to" type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => { setDateTo(event.target.value); setCurrentPage(1); }} /></div>
              {(nameFilter || dateFrom || dateTo || searchTerm || entryFilter || paymentStateFilter) && <Button color="light" onClick={() => { setNameFilter(""); setDateFrom(""); setDateTo(""); setSearchTerm(""); setEntryFilter(""); setPaymentStateFilter(''); setCurrentPage(1); }}>Limpiar filtros</Button>}
            </div>
            {dateFrom && dateTo && dateFrom > dateTo && <div className="alert alert-warning" role="alert">La fecha inicial debe ser anterior o igual a la fecha final.</div>}
            {loading && (
              <div className="text-center my-5">
                <Spinner color="primary" />
              </div>
            )}

            {!loading && error && (
              <div className="text-center py-5">
                <div className="mb-2 text-danger">
                  <i className="ri-error-warning-line fs-2" />
                </div>
                <h6 className="mb-1">{t("Error loading expedients")}</h6>
                <p className="text-muted mb-0">{error}</p>
              </div>
            )}

            {!loading && !error && (
              <>
                <div className="table-responsive">
                  <Table
                    className="table align-middle mb-0"
                    style={{ minWidth: "1760px" }}
                  >
                    <thead className="table-light">
                      <tr>
                        <th
                          className="text-center expedients-registered-documents-column"
                          style={{ minWidth: "120px" }}
                        >
                          {t("Registered Documents")}
                        </th>
                        <th className="text-center" style={{ minWidth: "56px" }}>
                          <Input
                            type="checkbox"
                            checked={areAllCurrentPageExpedientsSelected}
                            disabled={!selectablePaginatedExpedients.length}
                            onChange={handleToggleCurrentPageSelection}
                          />
                        </th>
                        <th className="text-center" style={{ minWidth: "150px" }}>
                          {t("Invoice ID")}
                        </th>                        
                        <th className="text-center" style={{ minWidth: "170px" }}>
                          OC/OS / Nota
                        </th>
                        <th className="text-center" style={{ minWidth: "260px" }}>
                          {t("Supplier")}
                        </th>
                        <th className="text-center" style={{ minWidth: "130px" }}>
                          {t("Issue Date")}
                        </th>
                        <th className="text-center" style={{ minWidth: "130px" }}>
                          {t("Total")}
                        </th>
                        <th className="text-center" style={{ minWidth: "150px" }}>
                          {t("Status")}
                        </th>
                        <th className="text-center" style={{ minWidth: "160px" }}>
                          {t("Created")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedExpedients.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="text-center py-4">
                            {t("No registered expedients were found.")}
                          </td>
                        </tr>
                      ) : (
                        paginatedExpedients.map((expedient) => {
                          const isExpedientClosedByStatus = isExpedientClosed(
                            expedient,
                            locallyClosedExpedientIds
                          );
                          const statusMeta = getExpedientStatusMeta(expedient);
                          const invoiceCode = getInvoiceCode(expedient.factura);
                          const purchaseOrderSupplier = getPurchaseOrderSupplierLabel(
                            expedient.ordencompra
                          );

                          return (
                            <tr key={expedient.expedienteid}>
                              <td
                                className="text-center expedients-registered-documents-cell"
                                style={{ whiteSpace: "normal" }}
                              >
                                <div className="d-flex justify-content-center">
                                  <TableActionsMenu
                                    disabled={
                                      closingExpedient &&
                                      expedientToClose?.expedienteid ===
                                        expedient.expedienteid
                                    }
                                    items={[
                                      {
                                        id: `view-documents-${expedient.expedienteid}`,
                                        label: t("View documents"),
                                        icon: "ri-file-list-3-line",
                                        tone: "primary",
                                        hidden:
                                          !expedient.expediente_documentos?.length,
                                        onClick: () => setSelectedExpedient(expedient),
                                      },
                                      {
                                        id: `pay-expedient-${expedient.expedienteid}`,
                                        label: "Marcar como pagado",
                                        icon: "ri-check-double-line",
                                        tone: "primary",
                                        hidden: (expedient.financial_summary ? Number(expedient.financial_summary.balance) <= 0 : Boolean(expedient.paid_at)) || !sessionUser.id || !hasPermission("expedients.pay"),
                                        disabled: Boolean(expedient.financial_summary?.pending_adjustments),
                                        onClick: () => setPaymentTarget(expedient),
                                      },
                                      {
                                        id: `reopen-expedient-${expedient.expedienteid}`,
                                        label: "Reabrir expediente",
                                        icon: "ri-folder-open-line",
                                        tone: "primary",
                                        hidden: !hasPermission("expedients.reopen") || !isExpedientClosedByStatus,
                                        onClick: () => handleOpenCloseExpedientModal(expedient, "reopen"),
                                      },
                                      {
                                        id: `adjustments-${expedient.expedienteid}`,
                                        label: "Ajustes NC / ND",
                                        icon: "ri-exchange-dollar-line",
                                        hidden: (!expedient.ordencompraid && !expedient.direct_admission) || !expedient.facturaid || !hasPermission("expedients.read"),
                                        onClick: () => setAdjustmentTarget(expedient),
                                      },
                                      {
                                        id: `close-expedient-${expedient.expedienteid}`,
                                        label: t("Close Expedient"),
                                        icon: "ri-folder-close-line",
                                        tone: "danger",
                                        hidden: !hasPermission("expedients.close"),
                                        disabled: isExpedientClosedByStatus,
                                        onClick: () =>
                                          handleOpenCloseExpedientModal(expedient),
                                      },
                                    ]}
                                  />
                                </div>
                              </td>
                              <td className="text-center">
                                <Input
                                  type="checkbox"
                                  checked={selectedExpedientIds.has(
                                    expedient.expedienteid
                                  )}
                                  disabled={!hasExpedientDownloadablePdfs(expedient)}
                                  onChange={() =>
                                    handleToggleExpedientSelection(
                                      expedient.expedienteid
                                    )
                                  }
                                />
                              </td>
                              <td style={{ whiteSpace: "normal" }} className="text-center">
                                <div className="fw-semibold">
                                  #
                                  {expedient.facturaid ??
                                    expedient.factura?.documentid ??
                                    "-"}
                                </div>
                                <div className="text-muted small">
                                  {invoiceCode || "-"}
                                </div>
                              </td>
                              <td style={{ whiteSpace: "normal" }} className="text-center">
                                <div className="fw-semibold">
                                  {expedientOrderReference(expedient.ordencompra).label || expedient.reference_code ||
                                    (expedient.ordencompraid
                                      ? `#${expedient.ordencompraid}`
                                      : "Sin OC/OS")}
                                </div>
                                {expedient.adjustment_note_data && <div className="text-muted small">{expedient.adjustment_note_data.kind} original: {expedient.adjustment_note_data.series}-{expedient.adjustment_note_data.number}</div>}
                                {expedient.ordencompra && (
                                  <>
                                    <div className="text-muted small">
                                      {expedient.ordencompra.documentAssociatedNo || "-"}
                                    </div>
                                    <div className="text-muted small">
                                      {expedient.ordencompra.guideNo || "-"}
                                    </div>
                                  </>
                                )}
                              </td>
                              <td style={{ whiteSpace: "normal" }}>
                                <div className="fw-semibold">
                                  {expedient.factura?.suppliername ||
                                    purchaseOrderSupplier ||
                                    "-"}
                                </div>
                                <div className="text-muted small">
                                  {expedient.factura?.suppliernumber || "-"}
                                </div>
                              </td>
                              <td className="text-center">
                                {expedient.factura?.documentdate ? (
                                  <div className="fw-semibold">
                                    {moment(expedient.factura.documentdate).format(
                                      "DD/MM/YYYY"
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-muted">-</span>
                                )}
                              </td>
                              <td className="text-end">
                                {expedient.factura ? (
                                  <>
                                    <div className="fw-semibold">
                                      {formatAmount(
                                        expedient.financial_summary?.adjusted_total || expedient.factura.totalamount,
                                        numberLocale
                                      )}
                                    </div>
                                    <div className="text-muted small">
                                      {expedient.factura.currency || "-"}
                                    </div>
                                    {expedient.financial_summary && <div className="text-muted small">Saldo: {formatAmount(expedient.financial_summary.balance, numberLocale)}{expedient.financial_summary.pending_adjustments > 0 && ` · ${expedient.financial_summary.pending_adjustments} ajuste(s) pendiente(s)`}</div>}
                                  </>
                                ) : (
                                  <span className="text-muted">-</span>
                                )}
                              </td>                              
                              <td className="text-center">
                                <span className={statusMeta.className}>
                                  <i className={statusMeta.icon} />
                                  <span>{statusMeta.label}</span>
                                </span>
                              </td>
                              <td>
                                <div className="fw-semibold">
                                  {moment(expedient.createat).format(
                                    "DD/MM/YYYY HH:mm"
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </div>

                {totalPages > 1 && (
                  <div className="d-flex justify-content-center mt-4">
                    <AppPagination
                      currentPage={currentPage}
                      totalPages={totalPages}
                      totalItems={filteredExpedients.length}
                      itemsPerPage={ITEMS_PER_PAGE}
                      onPageChange={setCurrentPage}
                    />
                  </div>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </Container>

      <Offcanvas isOpen={Boolean(adjustmentTarget)} direction="end" style={{ width: "min(1200px, 96vw)" }} toggle={adjustmentBusy ? undefined : () => setAdjustmentTarget(null)} keyboard={!adjustmentBusy} backdrop>
        <OffcanvasHeader toggle={adjustmentBusy ? undefined : () => setAdjustmentTarget(null)}>Ajustes NC / ND · {adjustmentTarget?.ordencompra?.orderNo}</OffcanvasHeader>
        <OffcanvasBody>{adjustmentTarget && <><ExpedientAdjustments key={adjustmentTarget.expedienteid} expedientId={adjustmentTarget.expedienteid} invoiceReference={getInvoiceCode(adjustmentTarget.factura)} closed={isExpedientClosed(adjustmentTarget, locallyClosedExpedientIds)} onBusyChange={setAdjustmentBusy} onChanged={() => { void fetchExpedientsData(t).then(syncExpedientsCollection).catch(() => setFloatingAlerts(previous => [...previous, { id: "adjustment-refresh", type: "warning", message: "El ajuste se guardó. Recargue la lista para actualizar el saldo." }])); }} />{(adjustmentTarget.ordencompraid || adjustmentTarget.direct_admission) && <OrderCreditManager orderId={adjustmentTarget.ordencompraid || undefined} expedientId={adjustmentTarget.expedienteid} ruc={adjustmentTarget.factura?.suppliernumber || ""} currency={adjustmentTarget.factura?.currency || ""} locked={(Boolean(adjustmentTarget.paid_at) && Number(adjustmentTarget.financial_summary?.balance || "0") <= 0) || isExpedientClosed(adjustmentTarget, locallyClosedExpedientIds)} onBusyChange={setAdjustmentBusy} onChanged={() => void refreshCreditBalances()} />}</>}</OffcanvasBody>
      </Offcanvas>

      <div
        className={`expedient-drawer-backdrop ${
          selectedExpedient ? "is-visible" : ""
        }`}
        onClick={handleCloseDrawer}
      />

      <aside
        className={`expedient-drawer ${selectedExpedient ? "is-open" : ""}`}
        aria-hidden={!selectedExpedient}
      >
        <div className="expedient-drawer-shell">
          <div className="expedient-drawer-header">
            <div>
              <span className="expedient-drawer-kicker">
                {t("Registered Documents")}
              </span>
              <h4 className="mb-1">
                {selectedExpedient?.reference_code || t("Expedient #{{id}}", {
                  id: selectedExpedient?.expedienteid ?? "-",
                })}
              </h4>
              <p className="text-muted mb-0">
                {selectedExpedient
                  ? t("{{count}} files linked to this expedient.", {
                      count: selectedExpedient.expediente_documentos.length,
                    })
                  : ""}
              </p>
            </div>

            <div className="expedient-drawer-header-actions">
              {!!selectedExpedient?.expediente_documentos?.length && (
                <Button
                  color="primary"
                  className="expedient-bulk-download-button"
                  onClick={handleBulkDownload}
                  disabled={bulkDownloading}
                >
                  {bulkDownloading ? (
                    <Spinner size="sm" className="me-2" />
                  ) : (
                    <i className="ri-download-2-line me-2" />
                  )}
                  {bulkDownloading ? t("Preparing PDF...") : t("Bulk download")}
                </Button>
              )}

              <Button
                color="light"
                className="expedient-upload-toggle-button"
                onClick={() => setIsUploadPanelOpen((current) => !current)}
                disabled={uploadingDocument || isSelectedExpedientClosed || !hasPermission("expedients.attach")}
              >
                <i
                  className={`${
                    isUploadPanelOpen ? "ri-close-line" : "ri-upload-2-line"
                  } me-2`}
                />
                {isUploadPanelOpen ? t("Hide uploader") : t("Upload document")}
              </Button>

              <button
                type="button"
                className="expedient-drawer-close"
                onClick={handleCloseDrawer}
                aria-label={t("Close")}
              >
                <i className="ri-close-line" />
              </button>
            </div>
          </div>

          <div className="expedient-drawer-body">
            {bulkDownloadError && (
              <div className="expedient-drawer-alert" role="alert">
                <i className="ri-error-warning-line" />
                <span>{bulkDownloadError}</span>
              </div>
            )}

            {selectedExpedient &&
              isUploadPanelOpen &&
              !isSelectedExpedientClosed && (
              <div className="expedient-upload-panel">
                <div className="expedient-upload-panel-header">
                  <div>
                    <span className="expedient-upload-panel-kicker">
                      {t("New document")}
                    </span>
                    <h6 className="mb-1">{t("Upload PDF")}</h6>
                    <p className="text-muted mb-0">
                      {t(
                        "Choose the type and PDF file to attach it to this expedient."
                      )}
                    </p>
                  </div>
                </div>

                <div className="expedient-upload-grid">
                  <div className="expedient-upload-field">
                    <label className="expedient-upload-label">
                      {t("Document Type")}
                    </label>
                    <Select
                      value={selectedUploadTypeOption}
                      options={uploadTypeOptions}
                      onChange={(selected: ExpedientUploadTypeOption | null) =>
                        setUploadDocumentType(
                          selected?.value || String(DEFAULT_UPLOAD_DOCUMENT_TYPE)
                        )
                      }
                      placeholder={t("Search document type...")}
                      isSearchable
                      isClearable={false}
                      noOptionsMessage={() => t("No results")}
                      classNamePrefix="expedient-upload-select"
                      styles={uploadDocumentTypeSelectStyles}
                      menuPortalTarget={document.body}
                      isDisabled={uploadingDocument || isSelectedExpedientClosed}
                    />
                  </div>

                  <div className="expedient-upload-field expedient-upload-field-file">
                    <label className="expedient-upload-label">
                      {t("PDF File")}
                    </label>
                    <input
                      ref={uploadInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      className="d-none"
                      onChange={handleUploadFileChange}
                    />
                    <button
                      type="button"
                      className="expedient-upload-dropzone"
                      onClick={() => uploadInputRef.current?.click()}
                      disabled={uploadingDocument || isSelectedExpedientClosed}
                    >
                      <span className="expedient-upload-dropzone-icon">
                        <i className="ri-file-upload-line" />
                      </span>
                      <span className="expedient-upload-dropzone-copy">
                        <strong>
                          {selectedUploadFile
                            ? selectedUploadFile.name
                            : t("Select a PDF file")}
                        </strong>
                        <small>
                          {selectedUploadFile
                            ? `${formatFileSize(selectedUploadFile.size, t)}`
                            : t("Click here to browse and attach the file.")}
                        </small>
                      </span>
                    </button>
                  </div>

                  <div className="expedient-upload-actions">
                    <Button
                      color="primary"
                      className="expedient-upload-submit-button"
                      onClick={handleUploadDocument}
                      disabled={uploadingDocument || isSelectedExpedientClosed}
                    >
                      {uploadingDocument ? (
                        <>
                          <Spinner size="sm" className="me-2" />
                          {t("Uploading...")}
                        </>
                      ) : (
                        <>
                          <i className="ri-upload-cloud-2-line me-2" />
                          {t("Upload document")}
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {selectedExpedient?.expediente_documentos?.length ? (
              <div className="expedient-drawer-list">
                <AttachmentOrderList key={selectedExpedient.expedienteid}
                  items={selectedExpedient.expediente_documentos} order={selectedExpedient.attachment_order}
                  standard={selectedExpedient.attachment_standard} category={(file) => file.ordering_category || "support"}
                  itemKey={(file) => String(file.expedientedocid)} itemName={(file) => file.filename || "Documento"}
                  endpoint={`expedientes/${selectedExpedient.expedienteid}/attachment-order/`}
                  canReorder={!isSelectedExpedientClosed && hasPermission("expedients.reorder_documents")}
                  onSaved={(order, standard) => {
                    const update = (row: Expedient): Expedient => row.expedienteid !== selectedExpedient.expedienteid ? row : {
                      ...row,
                      attachment_order: order,
                      attachment_standard: standard ?? row.attachment_standard,
                      expediente_documentos: arrangeAttachments(row.expediente_documentos, order, (file) => String(file.expedientedocid), standard ?? row.attachment_standard, (file) => file.ordering_category || "support"),
                    };
                    setExpedients((rows) => rows.map(update));
                    setSelectedExpedient((row) => row ? update(row) : row);
                  }}
                  render={(file, index) => {
                  const fileUrl = getExpedientDocumentUrl(file);
                  const isPreviewActive =
                    selectedPreviewDocument?.expedientedocid === file.expedientedocid;
                  const documentTypeLabel = getRegisteredDocumentTypeLabel(
                    file,
                    selectedExpedient,
                    t
                  );

                  return (
                    <React.Fragment key={file.expedientedocid}>
                      <div
                        className={`expedient-document-card ${
                          isPreviewActive ? "is-active" : ""
                        }`}
                        style={{ animationDelay: `${index * 70}ms` }}
                      >
                        <div className="expedient-document-card-icon">
                          <i className="ri-file-pdf-line" />
                        </div>

                        <div className="expedient-document-card-content">
                          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                            <h6 className="mb-0 text-body">{file.filename}</h6>
                            <span className="badge rounded-pill bg-light text-body border">
                              {documentTypeLabel}
                            </span>
                          </div>

                          <div className="text-muted small mb-2">
                            {moment(file.createat).format("DD/MM/YYYY HH:mm")}
                          </div>

                          <div className="expedient-document-card-footer">
                            <span className="expedient-document-card-path">
                              {file.file_url || "-"}
                            </span>
                            <div className="expedient-document-card-actions">
                              <button
                                type="button"
                                className={`expedient-document-icon-button ${
                                  isPreviewActive ? "is-active" : ""
                                }`}
                                onClick={() =>
                                  setSelectedPreviewDocument((currentDocument) =>
                                    currentDocument?.expedientedocid ===
                                    file.expedientedocid
                                      ? null
                                      : file
                                  )
                                }
                                aria-label={t("Preview PDF")}
                                title={t("Preview PDF")}
                              >
                                <i className="ri-eye-line" />
                              </button>
                              <a
                                href={fileUrl || undefined}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="expedient-document-card-link"
                              >
                                <i className="ri-external-link-line" />
                                {t("Open PDF")}
                              </a>
                              {hasPermission('expedients.remove_attachment') && !isSelectedExpedientClosed && !selectedExpedient.paid_at && !selectedExpedient.ordencompra?.isCancelled && !selectedExpedient.ordencompra?.hasSeniorApproval && (!selectedExpedient.ordencompra?.approvalStatus || selectedExpedient.ordencompra.approvalStatus === 'PENDING') && !selectedExpedient.ordencompra?.approvals?.length && allowsDeletion(
                                Number(file.tipodocumentoid) === 1 ? 'invoice' : Number(file.tipodocumentoid) === 2 ? 'order' : Number(file.tipodocumentoid) === 7 ? 'credit' : Number(file.tipodocumentoid) === 8 ? 'debit' : 'support'
                              ) && (                              <button
                                type="button"
                                className="expedient-document-delete-button"
                                onClick={() =>
                                  handleOpenDeleteDocumentModal(
                                    selectedExpedient.expedienteid,
                                    file
                                  )
                                }
                                disabled={
                                  deletingDocumentId === file.expedientedocid
                                }
                                aria-label={t("Delete")}
                                title={t("Delete")}
                              >
                                {deletingDocumentId === file.expedientedocid ? (
                                  <Spinner size="sm" />
                                ) : (
                                  <i className="ri-delete-bin-line" />
                                )}
                              </button>)}
                            </div>
                          </div>
                        </div>
                      </div>

                      {isPreviewActive && (
                        <div className="expedient-inline-preview">
                          <div className="expedient-inline-preview-header">
                            <div>
                              <h6 className="mb-1">{t("PDF Preview")}</h6>
                              <p className="text-muted mb-0">{file.filename}</p>
                            </div>

                            <button
                              type="button"
                              className="expedient-preview-close"
                              onClick={() => setSelectedPreviewDocument(null)}
                              aria-label={t("Close preview")}
                            >
                              <i className="ri-close-line" />
                            </button>
                          </div>

                          <div className="expedient-preview-surface">
                            {previewLoading ? (
                              <div className="expedient-preview-loading">
                                <Spinner color="primary" />
                                <p className="mb-0">{t("Loading PDF preview...")}</p>
                              </div>
                            ) : previewBlobUrl ? (
                              <iframe
                                key={`${file.expedientedocid}-${previewBlobUrl}`}
                                src={previewBlobUrl}
                                title={file.filename}
                                className="expedient-preview-iframe"
                              />
                            ) : previewError ? (
                              <div className="expedient-preview-empty">
                                <i className="ri-file-warning-line" />
                                <p className="mb-2">{previewError}</p>
                                <a
                                  href={fileUrl || undefined}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-sm btn-primary"
                                >
                                  <i className="ri-external-link-line me-1" />
                                  {t("Open PDF")}
                                </a>
                              </div>
                            ) : (
                              <div className="expedient-preview-empty">
                                <i className="ri-eye-line" />
                                <p className="mb-0">
                                  {t("Use the eye icon to preview the PDF here.")}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                }} />
              </div>
            ) : (
              <div className="expedient-drawer-empty">
                <i className="ri-file-warning-line" />
                <h6 className="mb-1">{t("No files attached")}</h6>
                <p className="text-muted mb-0">
                  {t("No registered documents are available for this expedient.")}
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>

      <Modal isOpen={!!paymentTarget} toggle={confirmingPayment ? undefined : dismissPayment}
        backdrop={confirmingPayment ? "static" : true} keyboard={!confirmingPayment} centered>
        <form onSubmit={(event) => { event.preventDefault(); void confirmPayment(); }}>
          <ModalHeader toggle={confirmingPayment ? undefined : dismissPayment}>Registrar pago o adelanto</ModalHeader>
          <ModalBody>
            <p>Confirma el pago del expediente {paymentTarget?.expedienteid} con tu contraseña.</p>
            {paymentTarget && <>
              <CreditReservationPicker ruc={paymentTarget.factura?.suppliernumber || ""} currency={paymentTarget.factura?.currency || ""} />
              {loadingPaymentPreview ? <p><Spinner tag="span" size="sm" /> Consultando desembolso actual…</p> : paymentPreview && <>
                <p>Saldo reservado para aplicar: <strong>{formatAmount(paymentPreview.reserved_for_payment || "0", numberLocale)}</strong></p>
                <p>Desembolso pendiente: <strong>{formatAmount(paymentPreview.cash_due || paymentPreview.balance, numberLocale)}</strong></p>
                {Number(paymentPreview.cash_due || paymentPreview.balance) > 0 && <><Label for="expedient-payment-amount">Importe a abonar</Label><Input id="expedient-payment-amount" type="number" min="0.01" max={paymentPreview.cash_due || paymentPreview.balance} step="0.01" value={paymentAmount || paymentPreview.cash_due || paymentPreview.balance} onChange={event => setPaymentAmount(event.target.value)} disabled={confirmingPayment} /><small className="d-block text-muted mb-3">Puede abonar una parte y registrar el resto después. Las constancias se adjuntan desde los documentos del expediente.</small></>}
                {paymentPreview.pending_adjustments > 0 && <p className="text-warning">Complete la aprobación o rechazo de los ajustes pendientes antes de pagar.</p>}
              </>}
              <small className="text-muted d-block mb-3">Los importes se vuelven a validar en el servidor al confirmar el pago.</small>
            </>}
            <Label for="expedient-payment-password">Contraseña</Label>
            <Input id="expedient-payment-password" type="password" autoComplete="current-password"
              value={paymentPassword} onChange={(event) => setPaymentPassword(event.target.value)}
              required disabled={confirmingPayment} />
            {paymentError && <p className="text-danger mt-2 mb-0" role="alert">{paymentError}</p>}
          </ModalBody>
          <ModalFooter>
            <Button type="button" color="light" disabled={confirmingPayment} onClick={dismissPayment}>Cancelar</Button>
            <Button type="submit" color="primary" disabled={!paymentPassword || confirmingPayment || loadingPaymentPreview || !paymentPreview || Boolean(paymentPreview.pending_adjustments)}>
              {confirmingPayment ? "Confirmando…" : "Confirmar pago"}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      <Modal
        isOpen={!!documentPendingDelete}
        toggle={deletingDocumentId !== null ? undefined : handleCloseDeleteDocumentModal}
        backdrop={deletingDocumentId !== null ? "static" : true}
        keyboard={deletingDocumentId === null}
        centered
      >
        <ModalHeader
          toggle={
            deletingDocumentId !== null ? undefined : handleCloseDeleteDocumentModal
          }
        >
          {t("Delete")}
        </ModalHeader>
        <ModalBody>
          <p className="mb-2 fw-semibold">{t("Are you sure?")}</p>
          <p className="text-muted mb-0">
            {t("Are you sure you want to delete the registered document {{name}}?", {
              name: documentPendingDelete?.expedientDocument.filename || "-",
            })}
          </p>
          {documentDeleteError && (
            <div className="alert alert-danger mt-3 mb-0" role="alert" style={{ whiteSpace: "pre-line" }}>
              {documentDeleteError}
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            color="light"
            onClick={handleCloseDeleteDocumentModal}
            disabled={deletingDocumentId !== null}
          >
            {t("Cancel")}
          </Button>
          <Button
            color="danger"
            onClick={handleConfirmDeleteDocument}
            disabled={deletingDocumentId !== null}
          >
            {deletingDocumentId !== null ? (
              <>
                <Spinner size="sm" className="me-2" />
                {t("Processing...")}
              </>
            ) : (
              t("Confirm")
            )}
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        isOpen={!!expedientToClose}
        toggle={closingExpedient ? undefined : handleCloseCloseExpedientModal}
        backdrop={closingExpedient ? "static" : true}
        keyboard={!closingExpedient}
        centered
      >
        <ModalHeader
          toggle={closingExpedient ? undefined : handleCloseCloseExpedientModal}
        >
          {expedientAction === "reopen" ? "Reabrir expediente" : t("Close Expedient")}
        </ModalHeader>
        <ModalBody>
          <p className="mb-2 fw-semibold">{t("Are you sure?")}</p>
          <p className="text-muted mb-0">
            {expedientAction === "reopen" ? `¿Desea reabrir el expediente #${expedientToClose?.expedienteid}? Podrá anexar nuevos documentos, incluidas notas de crédito y débito.` : t("Are you sure you want to close expedient #{{id}}?", {
              id: expedientToClose?.expedienteid ?? "-",
            })}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button
            color="light"
            onClick={handleCloseCloseExpedientModal}
            disabled={closingExpedient}
          >
            {t("Cancel")}
          </Button>
          <Button
            color={expedientAction === "reopen" ? "primary" : "danger"}
            onClick={handleConfirmCloseExpedient}
            disabled={closingExpedient}
          >
            {closingExpedient ? (
              <>
                <Spinner size="sm" className="me-2" />
                {t("Processing...")}
              </>
            ) : (
              t("Confirm")
            )}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
};

export default Expedients;
