import type { SupabaseClient } from "@supabase/supabase-js";
import { generateRequestPDF } from "./generate-request-pdf";
import { mergeAttachments } from "./merge-attachments";
import { downloadRequestPDF } from "@/lib/storage/upload-request-pdf";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { ANNUAL_LEAVE_WORKFLOW_CODE, canViewSensitiveFields } from "@/lib/leave/compensation";

// Saklanan PDF hassas alanlarla basılır (Yıllık İzin ücreti, REBV-48; SharePoint kopyası da
// ücretli — kullanıcı kararı 2026-12-04). Saklanan dosyayı sunan uçlar (/pdf, /pdf/preview)
// yetkisiz görüntüleyene dosyayı değil, aynı üretim hattının ücretsiz halini anlık verir.

/** Saklanan PDF'i bu görüntüleyene vermek ücret sızdırır mı? */
export async function mustServeRedactedPdf(
  userClient: SupabaseClient,
  requestId: string,
  workflowCode: string | null | undefined
): Promise<boolean> {
  if (workflowCode !== ANNUAL_LEAVE_WORKFLOW_CODE) return false;
  return !(await canViewSensitiveFields(userClient, requestId));
}

/**
 * Görüntüleyene verilecek PDF: yetkiliyse saklanan dosya, değilse saklananla aynı hattan
 * (üretim + ek birleştirme) hassas alansız anlık render. Yetki (authorizePdfAccess)
 * çağırandadır; okuma service role ile (saklanan dosya için mevcut gerekçeyle aynı).
 */
export async function loadRequestPdfForViewer(
  userClient: SupabaseClient,
  requestId: string,
  pdfPath: string,
  workflowCode: string | null | undefined
): Promise<Uint8Array<ArrayBuffer>> {
  const serviceClient = createServiceRoleClient();
  if (await mustServeRedactedPdf(userClient, requestId, workflowCode)) {
    const pdf = await generateRequestPDF({ requestId, supabase: serviceClient, includeSensitive: false });
    return new Uint8Array(await mergeAttachments(pdf, requestId, serviceClient));
  }
  const blob = await downloadRequestPDF(pdfPath, serviceClient);
  return new Uint8Array(await blob.arrayBuffer());
}
