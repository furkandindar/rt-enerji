// SharePoint PDF upload — business logic.
// Verilen PDF buffer'ını SharePoint'e yükler, requests + sharepoint_sync_queue
// tablolarını günceller. Hata durumunda exception YUTAR — caller akışı bloklanmaz.

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  deleteSharePointItem,
  ensureFolderPath,
  resolveSharePointDrive,
  resolveSharePointSite,
  uploadFileToSharePoint,
} from "@/lib/msgraph/sharepoint";
import type { Database } from "@/lib/database.types";

type RequestStatus = Database["public"]["Enums"]["request_status"];

// ============================================================================
// Types
// ============================================================================

export interface UploadPdfToSharePointParams {
  queueId: string;          // sharepoint_sync_queue.id (status update'leri için)
  requestId: string;        // requests.id
  pdfBuffer: Buffer;
  fileName: string;         // arşiv dosya adı (enqueue anında dondurulmuş)
  folderPath: string;       // arşiv klasör yolu, root dahil (dondurulmuş)
}

export interface UploadResult {
  success: boolean;
  /** Kayıt o an başka bir işlem tarafından yükleniyor; bu çağrı hiçbir şey yapmadı. */
  skipped?: boolean;
  itemId?: string;
  webUrl?: string;
  fullPath?: string;
  error?: string;
}

// ============================================================================
// Public API
// ============================================================================

/**
 * SharePoint'e yükler ve queue/requests tablolarını günceller.
 * Hiçbir koşulda throw etmez — caller'ın bloklanmaması gerekir.
 *
 * Akış:
 *  1. queue kaydını SAHİPLEN: sync_status='processing', attempt_count++ — yalnız kayıt
 *     o an başka bir işlemde değilse (koşullu UPDATE). Sahiplenemeyen çağrı hiçbir şey
 *     yazmadan `skipped` döner. Neden: kuyruğa girişteki fire-and-forget yükleme
 *     sunucusuz ortamda dondurulup cron çağrısıyla aynı anda devam edebiliyordu; iki
 *     PUT çakışınca kaybeden 409 alıp başarılı yüklemenin durumunu 'failed'e eziyordu
 *     (2026-12-17 incelemesi, 4 talep).
 *  2. Graph: site & drive resolve, klasör ensure, dosya upload
 *  3. requests: sharepoint_path / item_id / web_url / sync_status='success'
 *  4. queue: sync_status='success', completed_at
 *  5. Yol değiştiyse (statü geçişi) eskiyen SharePoint kopyası silinir —
 *     "önce yeni yükle, sonra eskiyi temizle"; silme hatası sync'i düşürmez.
 *
 * Başarısızlıkta:
 *  - queue: sync_status='failed', last_error (yalnız kaydı hâlâ bu deneme tutuyorsa)
 *  - requests: sharepoint_sync_status='failed', sharepoint_last_error — yalnız bu
 *    deneme başladıktan sonra başka bir yükleme başarıyla bitmediyse (eski hata
 *    yeni başarıyı ezmez)
 */
export async function uploadPdfToSharePoint(
  params: UploadPdfToSharePointParams
): Promise<UploadResult> {
  const { queueId, requestId, pdfBuffer, fileName, folderPath } = params;
  const supabaseAdmin = createServiceRoleClient();

  const claim = await claimQueueEntry(queueId);
  if (!claim) {
    console.log(
      `[sharepoint-upload] skip — queueId=${queueId} başka bir işlemde requestId=${requestId}`
    );
    return { success: false, skipped: true, error: "Kayıt başka bir işlem tarafından yükleniyor" };
  }

  try {
    const siteUrl = requireEnv("SHAREPOINT_SITE_URL");
    const libraryName = process.env.SHAREPOINT_LIBRARY_NAME ?? "Documents";

    const siteId = await resolveSharePointSite(siteUrl);
    const driveId = await resolveSharePointDrive(siteId, libraryName);

    await ensureFolderPath(driveId, folderPath);

    const item = await uploadFileToSharePoint({
      driveId,
      folderPath,
      fileName,
      buffer: pdfBuffer,
      contentType: "application/pdf",
    });

    const fullPath = `${folderPath}/${fileName}`;

    // Önceki item id'yi yeni değer ÜZERİNE YAZILMADAN önce oku — yol
    // değiştiyse (aynı yola PUT aynı id'yi döndürür, farklı yol yeni id
    // üretir) eski kopyayı aşağıda temizleyeceğiz.
    const { data: prev } = await supabaseAdmin
      .from("requests")
      .select("sharepoint_item_id")
      .eq("id", requestId)
      .maybeSingle();

    await supabaseAdmin
      .from("requests")
      .update({
        sharepoint_path: fullPath,
        sharepoint_item_id: item.id,
        sharepoint_web_url: item.webUrl,
        sharepoint_sync_status: "success",
        sharepoint_synced_at: new Date().toISOString(),
        sharepoint_last_error: null,
      })
      .eq("id", requestId);

    await supabaseAdmin
      .from("sharepoint_sync_queue")
      .update({
        sync_status: "success",
        completed_at: new Date().toISOString(),
        last_error: null,
      })
      .eq("id", queueId);

    // Eskiyen kopya temizliği — yeni yükleme başarıyla tamamlandıktan SONRA.
    // Silme başarısız olursa yalnız log'lanır: sync başarılı sayılır, en kötü
    // ihtimalle eski kopya kalır (yeni belge asla kaybolmaz).
    if (prev?.sharepoint_item_id && prev.sharepoint_item_id !== item.id) {
      try {
        await deleteSharePointItem(driveId, prev.sharepoint_item_id);
        console.log(
          `[sharepoint-upload] eskiyen kopya silindi requestId=${requestId} itemId=${prev.sharepoint_item_id}`
        );
      } catch (delErr) {
        console.error(
          `[sharepoint-upload] eskiyen kopya silinemedi requestId=${requestId} itemId=${prev.sharepoint_item_id}:`,
          delErr
        );
      }
    }

    return {
      success: true,
      itemId: item.id,
      webUrl: item.webUrl,
      fullPath,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[sharepoint-upload] requestId=${requestId} hata:`, message);

    // Bu deneme başladıktan sonra başka bir yükleme başarıyla bittiyse (synced_at
    // daha yeni) talebin durumunu 'failed'e çekme.
    await supabaseAdmin
      .from("requests")
      .update({
        sharepoint_sync_status: "failed",
        sharepoint_last_error: message,
      })
      .eq("id", requestId)
      .or(`sharepoint_synced_at.is.null,sharepoint_synced_at.lt."${claim.startedAt}"`);

    // Kayıt bayatlayıp başka bir işlemce yeniden sahiplenildiyse (attempt_count
    // değişti) onun sonucunu ezme.
    await supabaseAdmin
      .from("sharepoint_sync_queue")
      .update({
        sync_status: "failed",
        last_error: message,
      })
      .eq("id", queueId)
      .eq("attempt_count", claim.attemptCount);

    return { success: false, error: message };
  }
}

// ============================================================================
// Helpers
// ============================================================================

/** Bu kadar süredir 'processing' kalan kayıt öksüz sayılır (işlem öldü) ve yeniden sahiplenilebilir. */
const PROCESSING_STALE_MS = 10 * 60 * 1000;

/**
 * Kuyruk kaydını bu çağrı adına sahiplenir: 'processing' + attempt_count++.
 * Koşullu UPDATE — kayıt taze bir 'processing' durumundaysa ya da arada
 * attempt_count değiştiyse 0 satır döner ve null verilir (başka işlem yüklüyor).
 * Eşzamanlı iki çağrıda Postgres satır kilidi ikincisini birincinin commit'ini
 * beklemeye alır; koşul yeni satır üzerinde yeniden değerlendirilir ve tutmaz.
 */
async function claimQueueEntry(
  queueId: string
): Promise<{ attemptCount: number; startedAt: string } | null> {
  const supabaseAdmin = createServiceRoleClient();
  const { data: current, error: readErr } = await supabaseAdmin
    .from("sharepoint_sync_queue")
    .select("attempt_count")
    .eq("id", queueId)
    .single();
  if (readErr || !current) {
    console.error(
      `[sharepoint-upload] queue okunamadı queueId=${queueId}:`,
      readErr?.message ?? "kayıt yok"
    );
    return null;
  }

  const previousAttempts = current.attempt_count ?? 0;
  const startedAt = new Date().toISOString();
  const staleBefore = new Date(Date.now() - PROCESSING_STALE_MS).toISOString();

  const { data: claimed, error: claimErr } = await supabaseAdmin
    .from("sharepoint_sync_queue")
    .update({
      sync_status: "processing",
      attempt_count: previousAttempts + 1,
      last_attempt_at: startedAt,
    })
    .eq("id", queueId)
    .eq("attempt_count", previousAttempts)
    .or(`sync_status.neq.processing,last_attempt_at.is.null,last_attempt_at.lt."${staleBefore}"`)
    .select("id");
  if (claimErr) {
    console.error(
      `[sharepoint-upload] queue sahiplenilemedi queueId=${queueId}:`,
      claimErr.message
    );
    return null;
  }
  if (!claimed || claimed.length === 0) return null;

  return { attemptCount: previousAttempts + 1, startedAt };
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`[sharepoint-upload] ${name} env değişkeni tanımlı değil.`);
  }
  return value;
}

// Type guard for RequestStatus — used externally if needed
export function isValidRequestStatus(value: string): value is RequestStatus {
  const valid: RequestStatus[] = [
    "DRAFT", "PENDING", "APPROVED", "AWAITING_COMPLETION",
    "COMPLETED", "REJECTED", "CANCELLED", "REVISION_REQUESTED",
  ];
  return valid.includes(value as RequestStatus);
}
