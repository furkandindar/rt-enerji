import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

// İçerik kısıtlı süreçler (workflow_definitions.content_restricted — bugün İşe Giriş
// Onay ve İşten Çıkış Onay): talebin TAM İÇERİĞİNİ (detay formu, ekler, PDF) yalnız
// talep sahibi, süreci başlatabilenler (workflow_initiators — İK) ve
// workflow_content_viewers (Genel Müdür) görür — admin rolü tam içerik yetkisi vermez.
// Talebi gören diğerleri (onay zinciri, admin) 2026-12-03'ten beri formun ÜCRET DIŞI
// alanlarını görür (kısmi görünüm, lib/hr-approval/salary-visibility.ts); ekler ve PDF
// ücret içerdiği için onlara kapalı kalır. Kısmi görünüm tanımı olmayan bir içerik
// kısıtlı süreçte içerik tamamen gizlenir.
//
// Karar tek kaynaktan: DB public.can_view_request_content() (SECURITY INVOKER,
// kullanıcının oturumuyla çağrılır). Detay tabloları, ek kayıtları ve Storage PDF'i
// RLS ile de korunur (kısmi görünüm RLS'i açmaz: sunucu süzerek verir); bu modül
// service role ile okuyan/sunan uçlar içindir.
// SQL: sql/feature_content_restricted_workflows.sql

import { HR_APPROVAL_PARTIAL_CONTENT, pickVisibleFields } from "@/lib/hr-approval/salary-visibility";

export { RESTRICTED_CONTENT_MESSAGE } from "./content-access-shared";

export interface ContentAccess {
  restricted: boolean;
  canView: boolean;
}

/**
 * Talep içerik kısıtlı bir süreçteyse oturumdaki kullanıcının içeriği görüp
 * göremeyeceğini döner. Kısıtsız süreçlerde her zaman `canView: true` (bu modül
 * başka bir yetki kontrolünün yerini tutmaz). Hata durumunda kapalı kalır.
 *
 * @param userClient Kullanıcı oturumlu client (RPC auth.uid() okur).
 */
export async function getRequestContentAccess(
  userClient: SupabaseClient,
  requestId: string
): Promise<ContentAccess> {
  const { data: head, error: headError } = await createServiceRoleClient()
    .from("requests")
    .select("workflow_definition:workflow_definitions(content_restricted)")
    .eq("id", requestId)
    .maybeSingle();

  if (headError) {
    console.error("[content-access] restricted lookup failed:", headError);
    return { restricted: true, canView: false };
  }

  const wd = (head as { workflow_definition?: { content_restricted?: boolean } | { content_restricted?: boolean }[] | null } | null)
    ?.workflow_definition;
  const restricted = Array.isArray(wd) ? !!wd[0]?.content_restricted : !!wd?.content_restricted;
  if (!restricted) return { restricted: false, canView: true };

  const { data, error } = await userClient.rpc("can_view_request_content", {
    p_request_id: requestId,
  });
  if (error) {
    console.error("[content-access] can_view_request_content failed:", error);
    return { restricted: true, canView: false };
  }
  return { restricted: true, canView: data === true };
}

/**
 * Service role ile okunmuş talep nesnesinden içeriği çıkarır (yerinde değiştirir):
 * tipe özel detay ilişkisi, PDF/SharePoint yolları. UI `content_hidden` ile
 * içerik yerine bilgi notu gösterir ve PDF düğmelerini gizler.
 */
export function redactRequestContent(
  request: Record<string, unknown>,
  typeJoinKey: string | null
): void {
  if (typeJoinKey && typeJoinKey in request) request[typeJoinKey] = null;
  request.pdf_path = null;
  request.sharepoint_web_url = null;
  request.content_hidden = true;
}

/**
 * Tam içerik yetkisi olmayan (ama talebi RLS'te gören) görüntüleyen için talep nesnesini
 * hazırlar (yerinde değiştirir). Süreç kısmi görünüm tanımlıysa (İK Onay formları) detay
 * satırı service role ile okunur ve yalnız ücret dışı alanlar bırakılır; PDF/SharePoint
 * yolları kaldırılır, UI `salary_hidden` ile ücret alanlarını "gizli" gösterir ve PDF/ek
 * düğmelerini gizler. Tanım yoksa içerik tamamen gizlenir (redactRequestContent).
 *
 * Çağıran, talebin görüntüleyene RLS'te görünür olduğunu doğrulamış olmalıdır.
 */
export async function applyRestrictedContentView(
  request: Record<string, unknown>,
  requestId: string,
  workflowCode: string | null,
  typeJoinKey: string | null
): Promise<void> {
  const spec = workflowCode ? HR_APPROVAL_PARTIAL_CONTENT[workflowCode] : undefined;
  if (!spec || !typeJoinKey) {
    redactRequestContent(request, typeJoinKey);
    return;
  }

  // RLS'li okumada detay satırı gelmez (yalnız tam yetkiliye açık); service role ile oku.
  const existing = request[typeJoinKey];
  let row = (Array.isArray(existing) ? existing[0] : existing) as Record<string, unknown> | null | undefined;
  if (!row) {
    const { data, error } = await createServiceRoleClient()
      .from(spec.table)
      .select("*")
      .eq("request_id", requestId)
      .maybeSingle();
    if (error) {
      console.error("[content-access] partial content lookup failed:", error);
      redactRequestContent(request, typeJoinKey);
      return;
    }
    row = data as Record<string, unknown> | null;
  }

  request[typeJoinKey] = row ? pickVisibleFields(row, spec.visibleFields) : null;
  request.pdf_path = null;
  request.sharepoint_web_url = null;
  request.salary_hidden = true;
}
