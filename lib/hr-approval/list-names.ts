// Onay listeleri (Bekleyen Onaylar / Onay Geçmişi / ana sayfa) — İK Onay formlarının
// "Talep Konusu" sütunu: aday / çalışan adı ücret dışı bilgidir ve 2026-12-03'ten beri
// onay zincirine de gösterilir (lib/hr-approval/salary-visibility.ts). Detay tabloları
// RLS'te yalnız tam yetkiliye (İK + Genel Müdür) açık olduğundan liste select'inde ad
// boş gelir; burada yalnız ad kolonu service role ile tamamlanır.
//
// Sunucu-only. Çağıran öğeleri kullanıcının RLS'li oturumuyla okumuş olmalıdır
// (listede olan talep görüntüleyene zaten görünürdür).

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { ONBOARDING_APPROVAL_CODE, SEPARATION_APPROVAL_CODE } from "./forms";

type Wd = { code?: string | null } | { code?: string | null }[] | null | undefined;

interface ListRequest {
  id?: string;
  workflow_definition?: Wd;
  onboarding_approval_request?: unknown;
  separation_approval_request?: unknown;
}

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

export async function fillHrApprovalListNames(
  items: ReadonlyArray<{ request?: ListRequest | ListRequest[] | null }>
): Promise<void> {
  const onboarding = new Map<string, ListRequest>();
  const separation = new Map<string, ListRequest>();
  for (const item of items) {
    const req = one(item.request);
    if (!req?.id) continue;
    const code = one(req.workflow_definition)?.code;
    if (code === ONBOARDING_APPROVAL_CODE && !one(req.onboarding_approval_request)) onboarding.set(req.id, req);
    if (code === SEPARATION_APPROVAL_CODE && !one(req.separation_approval_request)) separation.set(req.id, req);
  }
  if (onboarding.size === 0 && separation.size === 0) return;

  const admin = createServiceRoleClient();
  const [onbRes, sepRes] = await Promise.all([
    onboarding.size
      ? admin.from("onboarding_approval_requests").select("request_id, candidate_name").in("request_id", [...onboarding.keys()])
      : Promise.resolve({ data: [], error: null }),
    separation.size
      ? admin.from("separation_approval_requests").select("request_id, employee_name").in("request_id", [...separation.keys()])
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (onbRes.error || sepRes.error) {
    console.error("[hr-approval/list-names] lookup failed:", onbRes.error ?? sepRes.error);
    return;
  }
  for (const row of (onbRes.data ?? []) as Array<{ request_id: string; candidate_name: string | null }>) {
    const req = onboarding.get(row.request_id);
    if (req) req.onboarding_approval_request = { candidate_name: row.candidate_name };
  }
  for (const row of (sepRes.data ?? []) as Array<{ request_id: string; employee_name: string | null }>) {
    const req = separation.get(row.request_id);
    if (req) req.separation_approval_request = { employee_name: row.employee_name };
  }
}
