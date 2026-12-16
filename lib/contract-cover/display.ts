// Sözleşme Kapağı — ekran / e-posta / PDF ortak tipleri ve biçimlendiricileri.
// react-pdf bağımlılığı yok (client'a taşınabilir).

import type { Tables } from "@/lib/database.types";
import { formatMoney } from "@/lib/currency";
import { formatDateOnlyLong } from "@/lib/hr-approval/display";
import {
  contractTypeLabels,
  paymentMethodLabels,
  pricingTypeLabels,
  type ContractType,
  type PaymentMethod,
  type PricingType,
} from "./constants";
import type { PaymentScheduleRow } from "./forms";

export type ContractCoverRecord = Tables<"contract_cover_requests"> & {
  company?: {
    id: string;
    name: string;
    /** Şirketin kaşesi (detay select'inde gelir; GM imza kanvasının arka planı) */
    stamps?: Array<{ id: string; width: number; height: number; is_active: boolean }> | null;
  } | null;
};

/** GM adımında kaşe + imza basılmış belge (contract_cover_requests.stamped_documents) */
export type StampedDocumentKind = "contact_form" | "contract" | "contract_annex";

export interface StampedDocument {
  kind: StampedDocumentKind;
  attachment_id: string | null;
  file_name: string;
  path: string;
  pages: number;
}

export const stampedDocumentLabels: Record<StampedDocumentKind, string> = {
  contact_form: "İletişim Formu",
  contract: "Sözleşme",
  contract_annex: "Sözleşme Eki",
};

/** jsonb → liste (bozuk girişler atılır) */
export function readStampedDocuments(raw: unknown): StampedDocument[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (d): d is StampedDocument =>
      !!d && typeof d === "object" && typeof (d as StampedDocument).path === "string" &&
      typeof (d as StampedDocument).kind === "string"
  );
}

/** Şirketin aktif kaşesi (yoksa null) */
export function activeCompanyStamp(r: ContractCoverRecord | null | undefined) {
  return r?.company?.stamps?.find((s) => s.is_active) ?? null;
}

export { formatDateOnlyLong };

export const yesNo = (v: boolean | null | undefined): string => (v === true ? "Evet" : v === false ? "Hayır" : "-");
export const varYok = (v: boolean | null | undefined): string => (v === true ? "Var" : v === false ? "Yok" : "-");

export function formatContractAmount(r: Pick<ContractCoverRecord, "contract_amount" | "contract_currency">): string {
  return r.contract_amount === null || r.contract_amount === undefined
    ? "-"
    : formatMoney(Number(r.contract_amount), r.contract_currency);
}

export function formatContractType(r: Pick<ContractCoverRecord, "contract_type" | "contract_type_other">): string {
  const label = contractTypeLabels[r.contract_type as ContractType] ?? r.contract_type;
  return r.contract_type === "OTHER" && r.contract_type_other ? `${label}: ${r.contract_type_other}` : label;
}

export const formatPricingType = (v: string | null | undefined): string =>
  (v && pricingTypeLabels[v as PricingType]) || "-";

export const formatPaymentMethod = (v: string | null | undefined): string =>
  (v && paymentMethodLabels[v as PaymentMethod]) || "-";

/** jsonb → satırlar (bozuk satırlar atılır) */
export function readPaymentSchedule(raw: unknown): PaymentScheduleRow[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .filter((r) => typeof r.due_date === "string")
    .map((r) => ({
      due_date: r.due_date as string,
      amount: typeof r.amount === "number" ? r.amount : null,
      description: typeof r.description === "string" ? r.description : null,
    }));
}

/** Damga vergisi payları: "Bizim %50 · Karşı taraf %50" */
export function formatStampDutyShare(companyPct: number | string | null | undefined): string {
  const ours = Number(companyPct ?? 50);
  if (!Number.isFinite(ours)) return "-";
  const fmt = (n: number) => `%${n.toLocaleString("tr-TR", { maximumFractionDigits: 2 })}`;
  return `Bizim ${fmt(ours)} · Karşı taraf ${fmt(100 - ours)}`;
}

/** Damga vergisi tutarının taraflara bölünmesi (para birimi TL) */
export function splitStampDuty(
  amount: number | string | null | undefined,
  companyPct: number | string | null | undefined
): { ours: number; theirs: number } | null {
  if (amount === null || amount === undefined || amount === "") return null;
  const total = Number(amount);
  const pct = Number(companyPct ?? 50);
  if (!Number.isFinite(total) || !Number.isFinite(pct)) return null;
  const ours = Math.round(total * pct) / 100;
  return { ours, theirs: Math.round((total - ours) * 100) / 100 };
}

/** Taraflar satırı: "<Şirket> — <Karşı taraf>" */
export function formatParties(r: Pick<ContractCoverRecord, "counterparty_name" | "contact_legal_name"> & {
  company?: { name: string } | null;
}): string {
  const ours = r.contact_legal_name || r.company?.name || "-";
  return `${ours} — ${r.counterparty_name || "-"}`;
}
