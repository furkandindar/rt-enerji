// İşe Giriş / İşten Çıkış ONAY formları — ücret görünürlüğü (şirket talebi, 2026-12-03).
//
// Ücret bilgileri — ve onları içeren ekler (CV/ücret skalası, hesap tablosu) ile PDF —
// yalnız İnsan Kaynakları (talep sahibi + workflow_initiators) ve Genel Müdür
// (workflow_content_viewers) tarafından görülür: DB public.can_view_request_content().
// Talebi gören diğerleri (onay zinciri, requests.view_all) formun ÜCRET DIŞI alanlarını
// görür. Detay tabloları RLS'te yine yalnız tam yetkililere açıktır; kısmi görünüm
// sunucuda service role ile okunup bu listeyle süzülerek verilir
// (lib/workflow/content-access.ts → applyRestrictedContentView).
//
// Görünür alanlar İZİN LİSTESİDİR: tabloya yeni kolon eklenirse, buraya bilinçli olarak
// eklenene kadar zincire gizli kalır. Client + server ortak (yan etkisiz).

import { ONBOARDING_APPROVAL_CODE, SEPARATION_APPROVAL_CODE } from "./forms";
import { SEPARATION_ENTITLEMENT_ROWS, SEPARATION_DEDUCTION_ROW } from "./separation-entitlements";

export interface PartialContentSpec {
  /** Tipe özel detay tablosu */
  table: string;
  /** Ücret dışı, onay zincirine gösterilen kolonlar */
  visibleFields: readonly string[];
}

const SEPARATION_PERIOD_FIELDS = [
  ...SEPARATION_ENTITLEMENT_ROWS.map((row) => `${row.key}_period`),
  `${SEPARATION_DEDUCTION_ROW.key}_period`,
];

export const HR_APPROVAL_PARTIAL_CONTENT: Readonly<Record<string, PartialContentSpec>> = {
  [ONBOARDING_APPROVAL_CODE]: {
    table: "onboarding_approval_requests",
    visibleFields: [
      "id",
      "request_id",
      "company_name",
      "project_name",
      "candidate_name",
      "candidate_title",
      "start_date",
      "request_reason",
      "replaced_employee_name",
      "info_note",
      "created_at",
      "updated_at",
    ],
  },
  [SEPARATION_APPROVAL_CODE]: {
    table: "separation_approval_requests",
    visibleFields: [
      "id",
      "request_id",
      "company_name",
      "project_name",
      "employee_name",
      "employee_title",
      "hire_date",
      "separation_date",
      "separation_reason",
      // Hak ediş satırlarının süresi (Gün/Ay/Yıl) görünür; TL karşılıkları gizli.
      ...SEPARATION_PERIOD_FIELDS,
      "created_at",
      "updated_at",
    ],
  },
};

/** Satırdan yalnız izin listesindeki alanları içeren yeni nesne döner. */
export function pickVisibleFields(
  row: Record<string, unknown>,
  visibleFields: readonly string[]
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of visibleFields) {
    if (key in row) out[key] = row[key];
  }
  return out;
}
