import type { SupabaseClient } from "@supabase/supabase-js";
import { ANNUAL_LEAVE_WORKFLOW_CODE, type LeaveCompensationView } from "./compensation-shared";

// Yıllık İzin — "İzin Günü Karşılığı Ücret" gizli alanı (REBV-48, 2026-12-04).
//
// Ücreti ve formdaki ücret bilgi cümlesini yalnız talep sahibi + sürecin hassas alan
// görüntüleyicileri (workflow_content_viewers: İK Departmanı, Genel Müdür) görür; admin
// rolü yetki vermez. Ücret leave_requests'te DEĞİL, RLS korumalı ayrı tabloda durur
// (leave_request_compensations) → leave_requests'i okuyan hiçbir yere (takvim, liste,
// e-posta, ekip görünümü) karışmaz. Yazma yalnız onay ucundan (İK adımı, service role).
//
// Karar tek kaynaktan: DB public.can_view_sensitive_fields() (SECURITY INVOKER, kullanıcının
// oturumuyla çağrılır). Saklanan PDF (ve SharePoint kopyası) ücretlidir; yetkisiz
// görüntüleyene PDF uçları ücretsiz hali anlık üretir (lib/pdf/redacted-request-pdf.ts).
// SQL: sql/feature_leave_compensation_sensitive.sql

export { ANNUAL_LEAVE_WORKFLOW_CODE };

/** Oturumdaki kullanıcı talebin hassas alanlarını görebilir mi? Hata → false (kapalı kalır). */
export async function canViewSensitiveFields(
  userClient: SupabaseClient,
  requestId: string
): Promise<boolean> {
  const { data, error } = await userClient.rpc("can_view_sensitive_fields", {
    p_request_id: requestId,
  });
  if (error) {
    console.error("[leave-compensation] can_view_sensitive_fields failed:", error);
    return false;
  }
  return data === true;
}

/**
 * Yetkili görüntüleyen için ücret görünümünü döner; yetkisizse null.
 * Satırı kullanıcının oturumuyla okur (RLS de aynı kuralı uygular).
 */
export async function getLeaveCompensationView(
  userClient: SupabaseClient,
  requestId: string
): Promise<LeaveCompensationView | null> {
  if (!(await canViewSensitiveFields(userClient, requestId))) return null;

  const { data, error } = await userClient
    .from("leave_request_compensations")
    .select("wage_amount")
    .eq("request_id", requestId)
    .maybeSingle();
  if (error) {
    console.error("[leave-compensation] read failed:", error);
    return null;
  }
  const raw = (data as { wage_amount: number | string | null } | null)?.wage_amount;
  return { wage_amount: raw === null || raw === undefined ? null : Number(raw) };
}

/**
 * Detay uçları için: Yıllık İzin talebinde görüntüleyen yetkiliyse talep nesnesine
 * `leave_compensation` ekler (yerinde değiştirir). Yetkisizse alan hiç eklenmez.
 */
export async function attachLeaveCompensation(
  userClient: SupabaseClient,
  request: Record<string, unknown>,
  requestId: string,
  workflowCode: string | null
): Promise<void> {
  if (workflowCode !== ANNUAL_LEAVE_WORKFLOW_CODE) return;
  const view = await getLeaveCompensationView(userClient, requestId);
  if (view) request.leave_compensation = view;
}

/** Service role ile (PDF üretimi) ücret okuma — yetki kontrolü çağırandadır. */
export async function readLeaveCompensationForPdf(
  serviceClient: SupabaseClient,
  requestId: string
): Promise<LeaveCompensationView> {
  const { data, error } = await serviceClient
    .from("leave_request_compensations")
    .select("wage_amount")
    .eq("request_id", requestId)
    .maybeSingle();
  if (error) {
    // PDF'i düşürmek yerine ücretsiz bas; hata loglanır
    console.error("[leave-compensation] pdf read failed:", error);
    return { wage_amount: null };
  }
  const raw = (data as { wage_amount: number | string | null } | null)?.wage_amount;
  return { wage_amount: raw === null || raw === undefined ? null : Number(raw) };
}
